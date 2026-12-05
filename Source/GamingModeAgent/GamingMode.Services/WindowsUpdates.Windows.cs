using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): the thin Windows half of WindowsUpdates.cs. Kept small on purpose;
// every decision is in the pure file. Nothing here shows a window: COM in-process, child processes with CreateNoWindow,
// the SYSTEM task in session 0.
internal static class WuaReader
{
	// Windows Update Agent search: any user may search (no elevation). Three searches: Windows updates Windows would
	// install, optional ones, and drivers. Online, so the list is today's. On its own STA thread, time-boxed.
	internal static (IReadOnlyList<WuRaw>? Updates, string? Error) Search(TimeSpan timeout)
	{
		(IReadOnlyList<WuRaw>? updates, string? error) result = (null, "timeout");
		var thread = new Thread(() =>
		{
			try
			{
				Type? type = Type.GetTypeFromProgID("Microsoft.Update.Session");
				if (type is null) { result = (null, "unavailable"); return; }
				dynamic session = Activator.CreateInstance(type)!;
				session.ClientApplicationID = "Core";
				dynamic searcher = session.CreateUpdateSearcher();
				searcher.Online = true;
				var all = new List<WuRaw>();
				foreach (string criteria in new[] { "IsInstalled=0 and IsHidden=0 and Type='Software' and BrowseOnly=0", "IsInstalled=0 and IsHidden=0 and Type='Software' and BrowseOnly=1", "IsInstalled=0 and IsHidden=0 and Type='Driver'" })
				{
					dynamic found = searcher.Search(criteria);
					dynamic updates = found.Updates;
					int count = updates.Count;
					for (int i = 0; i < count && all.Count < 300; i++) all.Add(Read(updates.Item(i)));
				}
				result = (all, null);
			}
			catch (System.Runtime.InteropServices.COMException error) { result = (null, WindowsUpdateRules.ErrorCode(error.HResult)); }
			catch (Exception) { result = (null, "failed"); }
		});
		thread.SetApartmentState(ApartmentState.STA);
		thread.IsBackground = true;
		thread.Start();
		return thread.Join(timeout) ? result : (null, "timeout");
	}

	private static T? Try<T>(Func<T> read) { try { return read(); } catch (Exception) { return default; } }

	private static WuRaw Read(dynamic update)
	{
		var categories = new List<string>();
		try { dynamic list = update.Categories; int n = list.Count; for (int i = 0; i < n; i++) categories.Add((string)list.Item(i).Name); } catch (Exception) { }
		var kbs = new List<string>();
		try { dynamic list = update.KBArticleIDs; int n = list.Count; for (int i = 0; i < n; i++) kbs.Add((string)list.Item(i)); } catch (Exception) { }
		int type = Try(() => (int)update.Type);
		return new WuRaw
		{
			Id = Try(() => (string)update.Identity.UpdateID) ?? "",
			Title = Try(() => (string)update.Title) ?? "",
			Type = type == 0 ? 1 : type,
			Categories = categories,
			MaxBytes = Try(() => Convert.ToInt64((object)update.MaxDownloadSize)),
			Downloaded = Try(() => (bool)update.IsDownloaded),
			Installed = Try(() => (bool)update.IsInstalled),
			RebootRequired = Try(() => (bool)update.RebootRequired),
			BrowseOnly = Try(() => (bool)update.BrowseOnly),
			RebootBehavior = Try(() => (int)update.InstallationBehavior.RebootBehavior),
			DriverClass = type == 2 ? Try(() => (string)update.DriverClass) : null,
			DriverProvider = type == 2 ? Try(() => (string)update.DriverProvider) : null,
			DriverManufacturer = type == 2 ? Try(() => (string)update.DriverManufacturer) : null,
			DriverModel = type == 2 ? Try(() => (string)update.DriverModel) : null,
			DriverHardwareId = type == 2 ? Try(() => (string)update.DriverHardwareID) : null,
			Kbs = kbs,
		};
	}
}

internal static class WuAccessProbe
{
	internal static bool AgentElevated()
	{
		try { using var identity = WindowsIdentity.GetCurrent(); return new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator); }
		catch (Exception) { return false; }
	}

	internal static WuAccess Detect() => AgentElevated() ? WuAccess.Agent : WindowsUpdateHelperWindows.IsInstalled() ? WuAccess.Helper : WuAccess.WindowsOnly;
}

// Runs one helper request: through the SYSTEM task, or, when the agent itself is elevated, the same script as a hidden
// child process. Polls status.json until the helper says done or failed.
internal static class WuHelperRunner
{
	// 3.4.10: one helper run at a time. The task ignores a second start while it runs (IgnoreNew) and every run shares one
	// request file, so a controller-wake run (docs/eternal/CONTROLLER-WAKE.md), a driver search and an install wait their
	// turn instead of overwriting each other's request.
	private static readonly SemaphoreSlim Gate = new(1, 1);

	internal static async Task<WuHelperStatus> RunAsync(string requestJson, string nonce, WuAccess access, Action<WuHelperStatus> progress, CancellationToken cancellation)
	{
		await Gate.WaitAsync(cancellation).ConfigureAwait(false);
		try { return await RunOneAsync(requestJson, nonce, access, progress, cancellation).ConfigureAwait(false); }
		finally { Gate.Release(); }
	}

	private static async Task<WuHelperStatus> RunOneAsync(string requestJson, string nonce, WuAccess access, Action<WuHelperStatus> progress, CancellationToken cancellation)
	{
		string request = WindowsUpdateHelperWindows.RequestPath(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));
		Directory.CreateDirectory(Path.GetDirectoryName(request)!);
		// 3.4.6: this release's signed helper script beside the request (HelperSelfUpdate): the task runs it only when the
		// signature checks against the key it carries and the version is not older than what it accepted before. An
		// unsigned build offers nothing (and removes an offer it cannot stand behind).
		try
		{
			string folder = Path.GetDirectoryName(request)!;
			string signed = Path.Combine(folder, HelperSelfUpdate.SignedFileName), signature = Path.Combine(folder, HelperSelfUpdate.SignatureFileName);
			if (HelperSelfUpdate.Offer() is { } offer)
			{
				AtomicFile.WriteAllBytes(signed, offer.Payload);
				AtomicFile.WriteAllText(signature, offer.Signature);
			}
			else { File.Delete(signed); File.Delete(signature); }
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		cancellation.ThrowIfCancellationRequested();
		AtomicFile.WriteAllText(request, requestJson);
		Process? direct = null;
		try
		{
			if (access == WuAccess.Agent)
			{
				string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
				direct = Process.Start(new ProcessStartInfo(powershell, WindowsUpdateHelper.Arguments(request)) { UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden });
				if (direct is null) return Failed(nonce, "helper-not-started");
				try { direct.PriorityClass = ProcessPriorityClass.BelowNormal; } catch (Exception) { }
			}
			else if (!WindowsUpdateHelperWindows.Run()) return Failed(nonce, "helper-not-started");
			string status = WindowsUpdateHelperWindows.StatusPath();
			DateTimeOffset started = DateTimeOffset.Now;
			// 3.4.8: progress is a status that moved (WuHelperWatch), not a status that is still there.
			var watch = new WuHelperWatch(started);
			(DateTimeOffset At, bool? Running)? taskState = null;
			while (true)
			{
				await Task.Delay(TimeSpan.FromSeconds(2), cancellation).ConfigureAwait(false);
				WuHelperStatus? read = null;
				DateTime? written = null;
				// Only a status written for this run (a file left by an earlier run is never read as this one's answer).
				try
				{
					if (File.Exists(status) && File.GetLastWriteTimeUtc(status) is var time && time >= started.UtcDateTime.AddSeconds(-2))
					{
						read = WindowsUpdateHelperProtocol.Parse(await File.ReadAllTextAsync(status, cancellation).ConfigureAwait(false), nonce);
						if (read is not null) written = time;
					}
				}
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
				DateTimeOffset now = DateTimeOffset.Now;
				if (read is not null)
				{
					if (watch.Observe(WuHelperWatch.Marker(written, read.At), now)) progress(read);
					if (read.Stage is "done" or "failed") return read;
				}
				bool? running = null;
				if (direct is not null) running = !direct.HasExited;
				else if (watch.WantsRunningState(now))
				{
					if (taskState is not { } known || now - known.At > TimeSpan.FromSeconds(30)) taskState = (now, WindowsUpdateHelperWindows.TaskRunning());
					running = taskState.Value.Running;
				}
				if (watch.Verdict(now, running) is { } verdict) return Failed(nonce, verdict);
			}
		}
		finally { direct?.Dispose(); }
	}

	private static WuHelperStatus Failed(string nonce, string error) => new(nonce, "", "failed", 0, null, Array.Empty<WuHelperResult>(), false, error, 0);
}

// Without the task: Windows' own update service downloads and installs what it would install anyway (UsoClient, hidden;
// the same thing Settings > Windows Update asks it to do, which needs no administrator rights).
internal static class UsoRunner
{
	internal static bool Start()
	{
		string uso = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "UsoClient.exe");
		if (!File.Exists(uso)) return false;
		foreach (string verb in new[] { "StartScan", "StartDownload", "StartInstall" })
		{
			try
			{
				using Process? process = Process.Start(new ProcessStartInfo(uso, verb) { UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden });
				if (process is null) return false;
				process.WaitForExit(60000);
			}
			catch (Exception error) when (error is System.ComponentModel.Win32Exception or InvalidOperationException) { return false; }
		}
		return true;
	}
}
