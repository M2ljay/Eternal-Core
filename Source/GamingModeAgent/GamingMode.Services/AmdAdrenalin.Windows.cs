using System;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the Windows half of AmdAdrenalin.cs. The installed AMD display driver from the registry (readable
// by any user), and AMD's newest Adrenalin release notes over HTTPS, at most once a day. Any failure is quiet: the
// Graphics driver group then shows what Windows Update offers, and the agent's log says so once a day.
internal static class AmdGpuInfo
{
	private const string DisplayClass = @"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";

	// The first AMD display adapter's driver version (32.0.31041.3013), or null when there is none.
	internal static string? InstalledDriverVersion()
	{
		try
		{
			using RegistryKey? root = Registry.LocalMachine.OpenSubKey(DisplayClass);
			if (root is null) return null;
			foreach (string name in root.GetSubKeyNames().Where(name => name.Length == 4 && name.All(char.IsDigit)))
			{
				try
				{
					using RegistryKey? adapter = root.OpenSubKey(name);
					if (adapter?.GetValue("MatchingDeviceId") is string id && AmdAdrenalin.IsAmdDevice(id) && adapter.GetValue("DriverVersion") is string version && version.Length > 0)
						return version;
				}
				catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException) { }
			}
		}
		catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException) { }
		return null;
	}
}

internal static class AmdReleaseSource
{
	private static readonly HttpClient Client = CreateClient();
	private static readonly SemaphoreSlim Gate = new(1, 1);
	private static (DateTimeOffset At, AmdReleaseNotes? Notes)? _cache;
	private static DateTimeOffset? _missLogged;

	private static HttpClient CreateClient()
	{
		var client = new HttpClient { Timeout = TimeSpan.FromSeconds(12) };
		// A generic browser client name: AMD's site refuses requests without one. Nothing about the user is sent.
		client.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
		client.DefaultRequestHeaders.TryAddWithoutValidation("Referer", AmdAdrenalin.Referer);
		return client;
	}

	// 3.4.8: Check again on the TV forgets a lookup that found nothing (AmdReleaseCache).
	internal static void Invalidate()
	{
		if (!Gate.Wait(0)) return; // a lookup is running now: it is fresh anyway
		try { if (_cache is { } cached && AmdReleaseCache.ForgetOnCheckAgain(cached.Notes is not null)) _cache = null; }
		finally { Gate.Release(); }
	}

	// The newest release notes AMD has published (or null), tried newest first; a release is kept for a day, a miss for
	// 20 minutes (AmdReleaseCache).
	internal static async Task<AmdReleaseNotes?> LatestAsync(Action<string> log, CancellationToken cancellation)
	{
		await Gate.WaitAsync(cancellation).ConfigureAwait(false);
		try
		{
			if (_cache is { } cached && AmdReleaseCache.Fresh(cached.At, cached.Notes is not null, DateTimeOffset.Now)) return cached.Notes;
			AmdReleaseNotes? found = null;
			int failures = 0;
			foreach (string page in AmdAdrenalin.CandidatePages(DateTimeOffset.Now))
			{
				try
				{
					using HttpResponseMessage response = await Client.GetAsync(page, cancellation).ConfigureAwait(false);
					if (!response.IsSuccessStatusCode) continue;
					found = AmdAdrenalin.Parse(await response.Content.ReadAsStringAsync(cancellation).ConfigureAwait(false), page);
					if (found is not null) break;
				}
				catch (Exception error) when (error is HttpRequestException or TaskCanceledException) { if (++failures >= 3) break; }
			}
			_cache = (DateTimeOffset.Now, found);
			// One line a day for a miss (it is retried every 20 minutes), one per lookup for a release.
			if (found is not null) log($"Windows updates: AMD's newest Adrenalin release is {found.Version}.");
			else if (_missLogged is not { } logged || DateTimeOffset.Now - logged >= TimeSpan.FromDays(1) || DateTimeOffset.Now < logged)
			{
				_missLogged = DateTimeOffset.Now;
				log("Windows updates: AMD's release notes could not be read; the Graphics driver group shows Windows Update's driver until they can.");
			}
			return found;
		}
		finally { Gate.Release(); }
	}
}
