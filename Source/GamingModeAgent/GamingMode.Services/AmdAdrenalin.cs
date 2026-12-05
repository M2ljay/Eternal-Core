using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md, "AMD Software: Adrenalin Edition"): Windows Update carries only
// AMD's base WHQL graphics driver, often older and without AMD Software. For an AMD card Core also looks at AMD's own
// releases and offers the newer of the two in the Graphics driver group, never both. Pure here (Source/WindowsUpdates.Tests):
// where AMD's release notes are, what they say, which version is newer for this card, which entry to show, and the
// download URL the SYSTEM helper accepts. The fetch is in AmdAdrenalin.Windows.cs; the install in the helper's script.
//
// Source: AMD's published release notes, https://www.amd.com/en/resources/support-articles/release-notes/RN-RAD-WIN-<yy>-<m>-<n>.html
// (one page per Adrenalin release; it names the version, the "Windows Driver Store version" of each driver it packs and
// the installer at https://drivers.amd.com/drivers/...exe, which AMD only serves with an amd.com Referer). AMD has no
// documented version API; these pages are AMD's own and have kept this address scheme since 2023.
internal sealed record AmdReleaseNotes(string Version, string DownloadUrl, IReadOnlyList<string> StoreVersions, string PageUrl);

internal sealed record AmdOffer(string Id, string Version, string StoreVersion, string DownloadUrl, string PageUrl)
{
	public string Title => "AMD Software: Adrenalin Edition " + Version;
}

// 3.4.8: how long a lookup of AMD's release notes is kept. A release that was found: a day (AMD's pages change at most a
// few times a month). Nothing found (no network yet at a cold boot, AMD's site down): 20 minutes only, and Check again
// on the TV forgets it at once, so a boot before the network never hides AMD's driver for a day.
internal static class AmdReleaseCache
{
	internal static readonly TimeSpan Found = TimeSpan.FromDays(1);
	internal static readonly TimeSpan Missed = TimeSpan.FromMinutes(20);

	internal static bool Fresh(DateTimeOffset at, bool found, DateTimeOffset now) => now >= at && now - at < (found ? Found : Missed);

	// Check again forgets a miss only (a release found today stays: at most one lookup of AMD's site a day).
	internal static bool ForgetOnCheckAgain(bool found) => !found;
}

internal static class AmdAdrenalin
{
	internal const string Referer = "https://www.amd.com/";
	internal const string Provider = "Advanced Micro Devices";
	// AMD's installer, silent: -INSTALL (no screen output), -OUTPUT detail (progress to its log). No -boot: Core restarts
	// as for every driver (never during a game). No factory reset: the previous driver stays for Go back.
	internal const string InstallArguments = "-INSTALL -OUTPUT detail";
	private static readonly Regex Download = new(@"https://drivers\.amd\.com/drivers/[A-Za-z0-9._\-]{8,120}\.exe", RegexOptions.CultureInvariant);
	private static readonly Regex StoreVersion = new(@"Windows Driver Store [Vv]ersion\s*:?\s*(\d{2}\.\d{1,2}\.\d{4,6}\.\d{1,6})", RegexOptions.CultureInvariant);
	private static readonly Regex Version = new(@"Adrenalin Edition\s+(\d{2}\.\d{1,2}\.\d{1,2})", RegexOptions.CultureInvariant);

	internal static bool ValidDownloadUrl(string? url) => url is not null && Download.IsMatch(url) && Download.Match(url).Value == url;

	internal static bool IsAmdDevice(string? matchingDeviceId) =>
		matchingDeviceId is not null && matchingDeviceId.Contains("VEN_1002", StringComparison.OrdinalIgnoreCase);

	// The release notes pages to try, newest first: this month and the `months` before, releases .1 to .3 each.
	internal static IReadOnlyList<string> CandidatePages(DateTimeOffset now, int months = 4)
	{
		var pages = new List<string>();
		for (int back = 0; back <= months; back++)
		{
			DateTimeOffset month = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, now.Offset).AddMonths(-back);
			for (int n = 3; n >= 1; n--)
				pages.Add($"https://www.amd.com/en/resources/support-articles/release-notes/RN-RAD-WIN-{month.Year % 100}-{month.Month}-{n}.html");
		}
		return pages;
	}

	internal static AmdReleaseNotes? Parse(string? html, string pageUrl)
	{
		if (string.IsNullOrEmpty(html) || html.Length > 4 * 1024 * 1024) return null;
		Match version = Version.Match(html), download = Download.Match(html);
		if (!version.Success || !download.Success) return null;
		var stores = StoreVersion.Matches(html).Select(match => match.Groups[1].Value).Distinct().ToList();
		if (stores.Count == 0) return null;
		return new AmdReleaseNotes(version.Groups[1].Value, download.Value, stores, pageUrl);
	}

	// Four-part versions (32.0.31041.3013). Unreadable parts count as 0.
	internal static int Compare(string? a, string? b)
	{
		int[] parse(string? text) => (text ?? "").Split('.').Select(part => int.TryParse(part, NumberStyles.None, CultureInfo.InvariantCulture, out int n) ? n : 0).Concat(new[] { 0, 0, 0, 0 }).Take(4).ToArray();
		int[] x = parse(a), y = parse(b);
		for (int i = 0; i < 4; i++) if (x[i] != y[i]) return x[i].CompareTo(y[i]);
		return 0;
	}

	// AMD packs one driver per GPU generation (32.0.3xxxx for one, 32.0.2xxxx for an older one): only the build of the
	// installed driver's own line counts, and only when it is newer.
	internal static string? NewerFor(string? installed, AmdReleaseNotes notes)
	{
		if (string.IsNullOrWhiteSpace(installed)) return null;
		int line(string version) => version.Split('.') is { Length: >= 3 } parts && int.TryParse(parts[2], out int build) ? build / 10000 : -1;
		int mine = line(installed);
		return notes.StoreVersions.Where(store => line(store) == mine && Compare(store, installed) > 0).OrderByDescending(store => store, Comparer<string>.Create(Compare)).FirstOrDefault();
	}

	internal static AmdOffer? Offer(string? installed, AmdReleaseNotes? notes)
	{
		if (notes is null || !ValidDownloadUrl(notes.DownloadUrl)) return null;
		string? store = NewerFor(installed, notes);
		return store is null ? null : new AmdOffer(Id(notes.Version), notes.Version, store, notes.DownloadUrl, notes.PageUrl);
	}

	// A stable GUID-shaped id for an Adrenalin version (the endpoints take update ids).
	internal static string Id(string version)
	{
		byte[] hash = MD5.HashData(Encoding.UTF8.GetBytes("core-amd-adrenalin:" + version));
		hash[6] = (byte)((hash[6] & 0x0F) | 0x30);
		hash[8] = (byte)((hash[8] & 0x3F) | 0x80);
		return new Guid(hash).ToString("D");
	}

	// The Graphics driver group shows one entry: Adrenalin when it is at least as new as Windows Update's AMD driver,
	// else Windows Update's. A Windows Update graphics driver from another vendor stays as it is.
	internal static IReadOnlyList<WuItem> Choose(IReadOnlyList<WuItem> items, AmdOffer? offer)
	{
		if (offer is null) return items;
		WuItem? amdUpdate = items.FirstOrDefault(item => item.Kind == WuKind.GraphicsDriver && (item.Provider ?? "").Contains("Advanced Micro Devices", StringComparison.OrdinalIgnoreCase) || item.Kind == WuKind.GraphicsDriver && (item.Provider ?? "").StartsWith("AMD", StringComparison.OrdinalIgnoreCase));
		if (amdUpdate is not null && Compare(amdUpdate.Version, offer.StoreVersion) > 0) return items;
		var entry = new WuItem(offer.Id, WuKind.GraphicsDriver, "graphics", offer.Title, null, null, 0, false, false, true, "AMD", offer.Version, null);
		return items.Where(item => item != amdUpdate).Append(entry).ToList();
	}

	internal static bool IsOffer(string? id, AmdOffer? offer) => offer is not null && string.Equals(id, offer.Id, StringComparison.OrdinalIgnoreCase);
}
