using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): Windows updates and driver updates from the TV. Everything here is
// pure (Source/WindowsUpdates.Tests runs it on Linux): what Windows Update offers, sorted into Windows updates, the
// graphics driver and other drivers; which may be installed how; the job's steps and states; never during a game; when
// to restart. The Windows Update Agent calls and the SYSTEM task are in WindowsUpdates.Windows.cs and
// Shared/WindowsUpdateHelper*.cs; the endpoints in MarkIIIHost.WindowsUpdates.cs.

internal enum WuKind { Windows, GraphicsDriver, Driver }

// How Core may install on this PC:
// - Agent: the agent itself runs elevated (UAC off): it runs the helper script directly.
// - Helper: Core's SYSTEM task is registered (WindowsUpdateHelper): every update, one by one, drivers, restore points.
// - WindowsOnly: neither. Core can still list everything, and asks Windows' own update service to download and install
//   the Windows updates it would install anyway; drivers and single updates wait for the task.
internal enum WuAccess { WindowsOnly, Helper, Agent }

// What Windows Update says about one update (IUpdate / IWindowsDriverUpdate), read in WindowsUpdates.Windows.cs.
internal sealed record WuRaw
{
	public string Id { get; init; } = "";
	public string Title { get; init; } = "";
	public int Type { get; init; } = 1; // UpdateType: 1 software, 2 driver
	public IReadOnlyList<string> Categories { get; init; } = Array.Empty<string>();
	public long MaxBytes { get; init; }
	public bool Downloaded { get; init; }
	public bool Installed { get; init; }
	public bool RebootRequired { get; init; }
	public bool BrowseOnly { get; init; }
	public int RebootBehavior { get; init; } // InstallationBehavior.RebootBehavior: 0 never, 1 always, 2 can request
	public string? DriverClass { get; init; }
	public string? DriverProvider { get; init; }
	public string? DriverManufacturer { get; init; }
	public string? DriverModel { get; init; }
	public string? DriverHardwareId { get; init; }
	public IReadOnlyList<string> Kbs { get; init; } = Array.Empty<string>();
	// 3.4.6: the offered driver's date (DriverVerDate, yyyy-MM-dd) and the driver the matching device runs now (read by the
	// helper's driver search), so an offer that is not newer than what is installed is left out (DriverAge).
	public string? DriverDate { get; init; }
	public string? InstalledDriverVersion { get; init; }
	public string? InstalledDriverDate { get; init; }
}

// One row the TV shows. Category: security, quality, feature, definitions, optional, graphics, driver.
internal sealed record WuItem(string Id, WuKind Kind, string Category, string Title, string? Month, string? Kb, long Bytes,
	bool Downloaded, bool Optional, bool Restart, string? Provider, string? Version, string? Device);

internal static class WindowsUpdateClassifier
{
	private static readonly Regex Guid = new(@"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$", RegexOptions.CultureInvariant);
	private static readonly Regex MonthAtStart = new(@"^(\d{4})-(\d{2})\b", RegexOptions.CultureInvariant);
	private static readonly Regex KbInTitle = new(@"\(?\bKB(\d{6,8})\)?", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
	private static readonly Regex VersionAtEnd = new(@"(\d+(?:\.\d+){1,4})\s*$", RegexOptions.CultureInvariant);
	private static readonly string[] GraphicsVendors = { "NVIDIA", "Advanced Micro Devices", "AMD", "Intel", "ATI Technologies", "Qualcomm" };

	internal static bool ValidId(string? id) => id is not null && Guid.IsMatch(id);

	internal static string Clean(string? text, int max = 120)
	{
		string value = Regex.Replace(text ?? "", @"[\u0000-\u001f\u007f]", " ");
		value = Regex.Replace(value, @"\s+", " ").Trim();
		return value.Length > max ? value[..(max - 1)].TrimEnd() + "…" : value;
	}

	// A driver is the graphics driver when Windows files it under the Display class (WUA DriverClass "Display"), or, when
	// the class is missing, its title says Display and it comes from a graphics vendor. NVIDIA's HD Audio or USB-C
	// drivers (class MEDIA, USB...) are other drivers.
	internal static bool IsGraphics(WuRaw raw)
	{
		if (raw.Type != 2) return false;
		if (!string.IsNullOrWhiteSpace(raw.DriverClass)) return raw.DriverClass.Trim().Equals("Display", StringComparison.OrdinalIgnoreCase);
		string vendor = (raw.DriverProvider ?? raw.DriverManufacturer ?? raw.Title).Trim();
		return Regex.IsMatch(raw.Title, @"\bDisplay\b", RegexOptions.IgnoreCase) && GraphicsVendors.Any(name => vendor.Contains(name, StringComparison.OrdinalIgnoreCase));
	}

	internal static WuKind Kind(WuRaw raw) => raw.Type == 2 ? (IsGraphics(raw) ? WuKind.GraphicsDriver : WuKind.Driver) : WuKind.Windows;

	internal static string Category(WuRaw raw)
	{
		WuKind kind = Kind(raw);
		if (kind == WuKind.GraphicsDriver) return "graphics";
		if (kind == WuKind.Driver) return "driver";
		bool has(string name) => raw.Categories.Any(category => category.Equals(name, StringComparison.OrdinalIgnoreCase));
		if (has("Upgrades")) return "feature";
		if (has("Definition Updates")) return "definitions";
		if (raw.BrowseOnly || raw.Title.Contains("Preview", StringComparison.OrdinalIgnoreCase)) return "optional";
		if (has("Security Updates") || raw.Title.Contains("Cumulative Update", StringComparison.OrdinalIgnoreCase)) return "security";
		return "quality";
	}

	internal static string? Month(string title)
	{
		Match match = MonthAtStart.Match(title.Trim());
		return match.Success && int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture) is >= 1 and <= 12 ? match.Groups[1].Value + "-" + match.Groups[2].Value : null;
	}

	internal static string? Kb(WuRaw raw)
	{
		string? listed = raw.Kbs.FirstOrDefault(kb => Regex.IsMatch(kb ?? "", @"^\d{6,8}$"));
		if (listed is not null) return "KB" + listed;
		Match match = KbInTitle.Match(raw.Title);
		return match.Success ? "KB" + match.Groups[1].Value : null;
	}

	// "2026-11 Cumulative Update for Windows 11 Version 24H2 for x64-based Systems (KB5046617)" ->
	// "Cumulative Update for Windows 11 Version 24H2". The TV's headline is built from the category (healthy wording in
	// 12 languages); this plain title is the line under it.
	internal static string PlainTitle(string title)
	{
		string value = KbInTitle.Replace(title ?? "", "");
		value = MonthAtStart.Replace(value.Trim(), "");
		value = Regex.Replace(value, @"\s+for\s+(?:x64|x86|ARM64|AMD64)-based\s+Systems", "", RegexOptions.IgnoreCase);
		value = Regex.Replace(value, @"\(\s*\)", "");
		value = value.Trim(' ', '-', '–', ',');
		return Clean(value);
	}

	// Driver titles read "NVIDIA - Display - 32.0.15.6614": the provider and the version.
	internal static (string? Provider, string? Version) DriverParts(WuRaw raw)
	{
		string? provider = string.IsNullOrWhiteSpace(raw.DriverProvider) ? null : Clean(raw.DriverProvider, 60);
		string[] parts = raw.Title.Split(" - ", StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
		if (provider is null && parts.Length >= 2) provider = Clean(parts[0], 60);
		Match version = VersionAtEnd.Match(raw.Title);
		return (provider, version.Success ? version.Groups[1].Value : null);
	}

	// 3.4.6: a driver offer that is not newer than the device's installed driver (Vonn's Realtek Ethernet offer was a 2015
	// driver, older than the one installed).
	internal static bool OlderThanInstalled(WuRaw raw) =>
		raw.Type == 2 && DriverAge.NotNewer(DriverParts(raw).Version, raw.DriverDate, raw.InstalledDriverVersion, raw.InstalledDriverDate);

	// Only updates still to install, with a valid ID; at most 100, Windows updates first, then drivers. 3.4.6: never a
	// driver older than (or the same as) the one installed.
	internal static IReadOnlyList<WuItem> Items(IEnumerable<WuRaw> raws)
	{
		var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		var items = new List<WuItem>();
		foreach (WuRaw raw in raws)
		{
			if (!ValidId(raw.Id) || raw.Installed || OlderThanInstalled(raw) || !seen.Add(raw.Id)) continue;
			WuKind kind = Kind(raw);
			(string? provider, string? version) = kind == WuKind.Windows ? (null, null) : DriverParts(raw);
			items.Add(new WuItem(raw.Id.ToLowerInvariant(), kind, Category(raw), PlainTitle(raw.Title), Month(raw.Title), Kb(raw), Math.Max(0, raw.MaxBytes),
				raw.Downloaded, raw.BrowseOnly, raw.RebootRequired || raw.RebootBehavior != 0, provider, version,
				string.IsNullOrWhiteSpace(raw.DriverModel) ? null : Clean(raw.DriverModel, 80)));
		}
		return items.OrderBy(item => item.Kind == WuKind.Windows ? 0 : item.Kind == WuKind.Driver ? 1 : 2)
			.ThenBy(item => CategoryOrder(item.Category)).ThenBy(item => item.Title, StringComparer.OrdinalIgnoreCase).Take(100).ToList();
	}

	private static int CategoryOrder(string category) => category switch
	{
		"security" => 0, "quality" => 1, "definitions" => 2, "optional" => 3, "feature" => 4, _ => 5,
	};

	// Install all: the Windows updates a console should just have (security, quality, Defender), never a feature update,
	// an optional one or any driver: those are chosen one at a time.
	internal static bool InAll(WuItem item) => item.Kind == WuKind.Windows && item.Category is "security" or "quality" or "definitions";
}

internal sealed record WuStep(string Op, IReadOnlyList<string> Ids, bool RestorePoint, WuKind Kind);

internal static class WindowsUpdateRules
{
	// What the user may press on this PC for this row.
	internal static bool CanInstall(WuItem item, WuAccess access) =>
		access != WuAccess.WindowsOnly || WindowsUpdateClassifier.InAll(item);

	// Health's permission row: "ready" once Core may install everything, "needed" while only Windows' usual set can go.
	// 3.4.6: also "needed" while the registered task still runs an older script than this Core's (Quiet Windows' Apply
	// registers the current one); an unknown version counts as current.
	internal static string PermissionState(WuAccess access, int? helperVersion = null) =>
		access == WuAccess.WindowsOnly || access == WuAccess.Helper && !HelperCurrent(helperVersion) ? "needed" : "ready";

	// 3.4.8: a script from version 4 on updates itself to this Core's on its next run (WindowsUpdateHelper.SelfUpdatingSince).
	internal static bool HelperCurrent(int? registered) => registered is null || registered >= global::Playhub.Shared.WindowsUpdateHelper.SelfUpdatingSince;

	// 3.4.6: AMD's installer never starts while Windows waits for a restart (it would install over a half-finished
	// update), nor through a task registered before 3.4.6 (that script runs AMD's package directly, which does not install).
	internal static string? AmdGate(bool restartPending, WuAccess access, int? helperVersion) =>
		restartPending ? "restart-pending" : access == WuAccess.Helper && !HelperCurrent(helperVersion) ? "helper-outdated" : null;

	// Never during a game (the gate every start goes through), nor while Core streams to another device.
	internal static string? Blocked(bool gameRunning, bool streaming, bool busy) =>
		busy ? "busy" : gameRunning ? "game-running" : streaming ? "streaming" : null;

	// The steps for what was pressed. `all`: Install all; otherwise exactly one row (drivers are approved one at a time,
	// and a graphics driver gets a restore point first). Answers an error code instead when it cannot be done.
	internal static (IReadOnlyList<WuStep> Steps, string? Error) Plan(IReadOnlyList<WuItem> items, bool all, string? id, WuAccess access)
	{
		var none = Array.Empty<WuStep>();
		if (all)
		{
			List<WuItem> chosen = items.Where(WindowsUpdateClassifier.InAll).ToList();
			if (chosen.Count == 0) return (none, "nothing");
			if (access == WuAccess.WindowsOnly) return (new[] { new WuStep("windows", chosen.Select(item => item.Id).ToList(), false, WuKind.Windows) }, null);
			return (new[] { new WuStep("install", chosen.Select(item => item.Id).ToList(), false, WuKind.Windows) }, null);
		}
		WuItem? item = items.FirstOrDefault(candidate => string.Equals(candidate.Id, id, StringComparison.OrdinalIgnoreCase));
		if (item is null) return (none, "changed");
		if (!CanInstall(item, access)) return (none, "needs-permission");
		if (access == WuAccess.WindowsOnly) return (new[] { new WuStep("windows", new[] { item.Id }, false, WuKind.Windows) }, null);
		return (new[] { new WuStep("install", new[] { item.Id }, item.Kind == WuKind.GraphicsDriver, item.Kind) }, null);
	}

	// HRESULTs Windows Update answers, as the TV's one-sentence codes. Anything else: "failed".
	internal static string ErrorCode(int hresult) => unchecked((uint)hresult) switch
	{
		0x80240044 or 0x80070005 => "needs-permission",
		0x8024402C or 0x80072EE7 or 0x80072EFD or 0x80072EFE or 0x8024401C or 0x80244022 or 0x8024A10A or 0x80240438 => "offline",
		0x80070070 or 0x8007000E => "disk-full",
		0x80240016 or 0x8024A000 => "busy",
		0x8024001E or 0x80240017 => "changed",
		_ => "failed",
	};
}

// The job, step by step. Stages: idle, working, paused (a game started: the next step waits for it to end),
// done, restart (done, Windows wants a restart), failed.
internal sealed record WuJob
{
	public string Stage { get; init; } = "idle";
	public IReadOnlyList<WuStep> Steps { get; init; } = Array.Empty<WuStep>();
	public int Index { get; init; }
	public double Progress { get; init; }
	public string? Current { get; init; }
	public string? Error { get; init; }
	public bool Restart { get; init; }
	public IReadOnlyList<string> Installed { get; init; } = Array.Empty<string>();
	public IReadOnlyList<string> Failed { get; init; } = Array.Empty<string>();
	public DateTimeOffset? At { get; init; }

	public bool Active => Stage is "working" or "paused";
	public WuStep? Step => Index >= 0 && Index < Steps.Count ? Steps[Index] : null;
}

internal sealed record WuStepOutcome(bool Ok, bool Restart, IReadOnlyList<string> Installed, IReadOnlyList<string> Failed, string? Error);

internal static class WindowsUpdateMachine
{
	internal static WuJob Start(IReadOnlyList<WuStep> steps, DateTimeOffset now) =>
		steps.Count == 0 ? new WuJob { Stage = "failed", Error = "nothing", At = now } : new WuJob { Stage = "working", Steps = steps, Index = 0, At = now };

	// Between steps only: a game that starts pauses what has not started yet; the one running finishes in the background
	// (Windows cannot stop an install halfway safely). It goes on by itself when the game ends.
	internal static WuJob BetweenSteps(WuJob job, bool gameRunning) =>
		job.Stage == "working" && gameRunning ? job with { Stage = "paused" } : job.Stage == "paused" && !gameRunning ? job with { Stage = "working" } : job;

	internal static WuJob Progress(WuJob job, double progress, string? current) =>
		job.Stage != "working" ? job : job with { Progress = Math.Clamp((job.Index + Math.Clamp(progress, 0, 1)) / Math.Max(1, job.Steps.Count), 0, 1), Current = current };

	internal static WuJob StepDone(WuJob job, WuStepOutcome outcome, DateTimeOffset now)
	{
		if (!job.Active) return job;
		var installed = job.Installed.Concat(outcome.Installed).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
		var failed = job.Failed.Concat(outcome.Failed).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
		bool restart = job.Restart || outcome.Restart;
		if (!outcome.Ok)
			return job with { Stage = "failed", Error = outcome.Error ?? "failed", Installed = installed, Failed = failed, Restart = restart, Current = null, At = now };
		int next = job.Index + 1;
		if (next < job.Steps.Count)
			return job with { Index = next, Installed = installed, Failed = failed, Restart = restart, Progress = (double)next / job.Steps.Count, Current = null, At = now };
		return job with { Stage = restart ? "restart" : "done", Index = next, Installed = installed, Failed = failed, Restart = restart, Progress = 1, Current = null, At = now };
	}

	// The helper's per-update results (ResultCode 2 succeeded, 3 succeeded with errors, 4 failed, 5 aborted): which
	// went in and what to say if one did not.
	// 3.4.6: an update Windows says needs a restart (the install's own answer) asks for one too.
	internal static WuStepOutcome Outcome(WuHelperStatus status)
	{
		var installed = status.Results.Where(result => result.Code is 2 or 3 && WindowsUpdateClassifier.ValidId(result.Id)).Select(result => result.Id.ToLowerInvariant()).ToList();
		var failedResults = status.Results.Where(result => result.Code is 4 or 5).ToList();
		var failed = failedResults.Where(result => WindowsUpdateClassifier.ValidId(result.Id)).Select(result => result.Id.ToLowerInvariant()).ToList();
		bool restart = status.Restart || status.Results.Any(result => result.Restart && result.Code is 2 or 3);
		if (status.Stage == "failed")
			return new(false, restart, installed, failed, status.Error is "restore-point" or "no-previous" or "no-device" or "bad-request" or "signature" or "offline" or "restart-pending" or "disk-full" or "timeout" ? status.Error
				: failedResults.Count > 0 ? WindowsUpdateRules.ErrorCode(failedResults[0].HResult) : "failed");
		if (failedResults.Count > 0)
			return new(false, restart, installed, failed, WindowsUpdateRules.ErrorCode(failedResults[0].HResult));
		return new(true, restart, installed, failed, null);
	}

	// 3.4.6 (TV: "installed 0" for a Defender update that did install): what really happened, after the step. An update
	// asked for with no install result (Windows had already installed it, or no longer knows it) counts as installed once
	// the next search no longer offers it (`stillOffered`: the ids still waiting; null when that search failed, then
	// nothing is assumed). A restart is asked for when the step said so, when Windows' own markers say so (`restartPending`,
	// WindowsRestartSignals), or when an update that went in was listed as "needs a restart".
	internal static WuStepOutcome Reconcile(WuStepOutcome outcome, IReadOnlyList<string> requested, IReadOnlyCollection<string>? stillOffered, IReadOnlyList<WuItem> items, bool restartPending)
	{
		var installed = outcome.Installed.ToList();
		if (stillOffered is not null)
			foreach (string id in requested.Where(WindowsUpdateClassifier.ValidId).Select(id => id.ToLowerInvariant()))
				if (!installed.Contains(id, StringComparer.OrdinalIgnoreCase) && !outcome.Failed.Contains(id, StringComparer.OrdinalIgnoreCase) && !stillOffered.Contains(id, StringComparer.OrdinalIgnoreCase))
					installed.Add(id);
		bool listedRestart = items.Any(item => item.Restart && installed.Contains(item.Id, StringComparer.OrdinalIgnoreCase));
		return outcome with { Installed = installed, Restart = outcome.Restart || restartPending || listedRestart };
	}
}

// 3.4.6: Windows wants a restart. The markers Windows Update and servicing leave in HKLM (readable without administrator
// rights): Windows Update's RebootRequired key, servicing's RebootPending key, and files Windows replaces at the next start
// (Session Manager's PendingFileRenameOperations, pairs of source and target; an empty list means nothing waits).
//
// 3.4.9 (TV: "AMD Software not started (restart-pending)" right after update night's restart): many programs re-add
// PendingFileRenameOperations entries at every start, nearly always deletions of their own temporary files (a pair whose
// target is empty). 3.4.6 counted any entry, so Windows "waited for a restart" forever. Now an entry counts only when it
// replaces or moves a file into a place a Windows or driver install depends on: the target (after "!" and "\??\") lies
// under Windows\System32 (the DriverStore is inside it), Windows\SysWOW64, or AMD's install folders. Deletions and moves
// anywhere else are listed in the reading (agent.log) but never make a restart pending. The same rule serves the AMD
// gate, the restart offer, update night's offer and Health: none of them is about another program's temporary files.
internal sealed record PendingRename(string Source, string Target, bool ReplaceExisting)
{
	internal bool Deletion => Target.Length == 0;
}

internal sealed record RestartReading(bool Pending, string Signal, int Renames, int RenamesThatMatter)
{
	internal static readonly RestartReading None = new(false, "none", 0, 0);
}

internal static class WindowsRestartSignals
{
	private static readonly Regex SystemFolder = new(@"^(?:[A-Za-z]:\\Windows|\\SystemRoot)\\(?:System32|SysWOW64)\\", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
	private static readonly Regex AmdFolder = new(@"^[A-Za-z]:\\Program Files(?: \(x86\))?\\(?:AMD|ATI Technologies)\\", RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

	// Session Manager's value as pairs: source, then target. A target that starts with "!" replaces an existing file
	// (MOVEFILE_REPLACE_EXISTING); an empty target deletes the source. Paths carry the NT prefix "\??\" (or "\\?\"),
	// which is removed. A list with an odd count ends with a source whose target was lost: a deletion.
	internal static IReadOnlyList<PendingRename> Pairs(IReadOnlyList<string?>? value)
	{
		var pairs = new List<PendingRename>();
		if (value is null) return pairs;
		for (int i = 0; i < value.Count; i += 2)
		{
			string source = DosPath(value[i]);
			string target = i + 1 < value.Count ? (value[i + 1] ?? "").Trim() : "";
			bool replace = target.StartsWith('!');
			target = DosPath(replace ? target[1..] : target);
			if (source.Length == 0 && target.Length == 0) continue;
			pairs.Add(new PendingRename(source, target, replace));
		}
		return pairs;
	}

	internal static string DosPath(string? path)
	{
		string text = (path ?? "").Trim();
		if (text.StartsWith(@"\??\", StringComparison.Ordinal) || text.StartsWith(@"\\?\", StringComparison.Ordinal)) text = text[4..];
		return text;
	}

	// Where a rename's target lands: "System32" (System32, its DriverStore, SysWOW64), "AMD" (AMD's install folders),
	// or null for anywhere else (and for every deletion).
	internal static string? Matters(PendingRename rename)
	{
		if (rename.Deletion) return null;
		if (SystemFolder.IsMatch(rename.Target)) return "System32";
		if (AmdFolder.IsMatch(rename.Target)) return "AMD";
		return null;
	}

	internal static RestartReading Read(bool updateRebootRequired, bool servicingRebootPending, IReadOnlyList<string?>? pendingRenames)
	{
		IReadOnlyList<PendingRename> pairs = Pairs(pendingRenames);
		var matter = pairs.Select(pair => (Pair: pair, Where: Matters(pair))).Where(entry => entry.Where is not null).ToList();
		var signals = new List<string>();
		if (updateRebootRequired) signals.Add("Windows Update RebootRequired");
		if (servicingRebootPending) signals.Add("servicing RebootPending");
		if (matter.Count > 0)
		{
			string where = string.Join(", ", matter.GroupBy(entry => entry.Where).Select(group => $"{group.Count()} under {group.Key}"));
			signals.Add($"renames ({where}; first {matter[0].Pair.Target})");
		}
		if (signals.Count > 0) return new RestartReading(true, string.Join(" + ", signals), pairs.Count, matter.Count);
		if (pairs.Count == 0) return RestartReading.None;
		int deletions = pairs.Count(pair => pair.Deletion);
		return new RestartReading(false, $"none ({pairs.Count} rename entries ignored: {deletions} deletions, {pairs.Count - deletions} elsewhere)", pairs.Count, 0);
	}

	internal static bool Pending(bool updateRebootRequired, bool servicingRebootPending, IReadOnlyList<string?>? pendingRenames) =>
		Read(updateRebootRequired, servicingRebootPending, pendingRenames).Pending;

	// A restart Core's own job asked for is remembered (WuMemory.RestartNeededAt) until the PC has started since.
	internal static bool StillNeeded(DateTimeOffset? neededAt, DateTimeOffset bootedAt) => neededAt is { } at && at > bootedAt;

	// 3.4.9: the AMD gate's whole notion of "a restart is pending": Windows' markers as read above, or a restart Core's own
	// job asked for that has not happened yet. The signal is what agent.log names.
	internal static RestartReading ForDriverInstall(RestartReading windows, DateTimeOffset? neededAt, DateTimeOffset bootedAt) =>
		StillNeeded(neededAt, bootedAt)
			? new RestartReading(true, windows.Pending ? windows.Signal + " + Core's last job" : "Core's last job", windows.Renames, windows.RenamesThatMatter)
			: windows;
}

// 3.4.6: Windows ranks drivers by date, then version. An offer is not newer when its date is before the installed
// driver's, or the same date with a version that is not higher; without dates, a version that is not higher. Nothing is
// known about the installed driver: the offer stays.
internal static class DriverAge
{
	internal static bool NotNewer(string? offeredVersion, string? offeredDate, string? installedVersion, string? installedDate)
	{
		DateTime? date(string? text) => DateTime.TryParseExact(text ?? "", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out DateTime value) ? value : null;
		bool version(string? text) => Regex.IsMatch(text ?? "", @"^\d+(?:\.\d+){1,3}$");
		DateTime? offered = date(offeredDate), installed = date(installedDate);
		if (offered is { } o && installed is { } i)
		{
			if (o != i) return o < i;
			return version(offeredVersion) && version(installedVersion) && CompareVersions(offeredVersion!, installedVersion!) <= 0;
		}
		return version(offeredVersion) && version(installedVersion) && CompareVersions(offeredVersion!, installedVersion!) <= 0;
	}

	internal static int CompareVersions(string a, string b)
	{
		long[] parse(string text) => text.Split('.').Select(part => long.TryParse(part, NumberStyles.None, CultureInfo.InvariantCulture, out long n) ? n : 0).Concat(new long[] { 0, 0, 0, 0 }).Take(4).ToArray();
		long[] x = parse(a), y = parse(b);
		for (int k = 0; k < 4; k++) if (x[k] != y[k]) return x[k].CompareTo(y[k]);
		return 0;
	}
}

// What the helper writes (status.json). Read only when its nonce is the one Core sent.
// 3.4.6: Restart (Windows' answer for that update), Already (installed before Core asked), Gone (Windows Update no longer
// knows it; code 0, neither in nor failed until the next search says).
internal sealed record WuHelperResult(string Id, int Code, int HResult, bool Restart = false, bool Already = false, bool Gone = false);

// 3.4.6: what AMD's installer did (install-amd, or the rollback's previous package): how the package was unpacked (tar or
// package), Setup.exe's exit code, the ResultCode in AMD's result log, the logs, and why it failed.
internal sealed record WuAmdResult(string? Reason, int? ExitCode, int? ResultCode, string? ExtractedBy, string? Log, string? Detail, string? Reports);

// 3.4.8: when the agent stops waiting for a helper run (WuHelperRunner). The status file counts as moving only when its
// write time or its own timestamp moves (the helper writes it at every step, and every 15 seconds while AMD's installer
// or its download runs); reading the same file again is not progress. Nothing for 2 minutes: the helper did not start.
// Silent and the helper no longer running (the task's state, or the elevated agent's own child): it stopped without a
// last word, so after 3 minutes the job fails instead of waiting. Silent for an hour while the helper is not known to be
// running: failed. A helper known to be running is waited for (one Windows Update download can take longer than an hour
// with nothing to report; the task's own 4-hour limit stops a hung one, which then counts as stopped), 4.5 hours at most.
internal sealed class WuHelperWatch
{
	internal static readonly TimeSpan StartLimit = TimeSpan.FromMinutes(2);
	internal static readonly TimeSpan StoppedLimit = TimeSpan.FromMinutes(3);
	internal static readonly TimeSpan SilentLimit = TimeSpan.FromHours(1);
	internal static readonly TimeSpan TotalLimit = TimeSpan.FromHours(4.5);

	private string? _marker;

	internal WuHelperWatch(DateTimeOffset started) { Started = started; LastChange = started; }

	internal DateTimeOffset Started { get; }
	internal DateTimeOffset LastChange { get; private set; }
	internal bool Seen { get; private set; }

	// The status file's write time and the helper's own timestamp ("at"); null when there is no status for this run.
	internal static string? Marker(DateTime? writeTimeUtc, string? at) => writeTimeUtc is { } time ? time.Ticks.ToString(CultureInfo.InvariantCulture) + "|" + (at ?? "") : null;

	// True when the status moved since the last poll.
	internal bool Observe(string? marker, DateTimeOffset now)
	{
		if (marker is null || marker == _marker) return false;
		_marker = marker;
		Seen = true;
		LastChange = now;
		return true;
	}

	// Whether to ask if the helper still runs (that costs a Task Scheduler call: only once the status has been quiet).
	internal bool WantsRunningState(DateTimeOffset now) => now - LastChange > StoppedLimit;

	// Null: keep waiting. Otherwise the error the job fails with. `running`: null when unknown.
	internal string? Verdict(DateTimeOffset now, bool? running)
	{
		TimeSpan quiet = now - LastChange;
		if (!Seen && (now - Started > StartLimit || running == false && now - Started > TimeSpan.FromSeconds(30))) return "helper-not-started";
		if (now - Started > TotalLimit) return "failed";
		if (Seen && running == false && quiet > StoppedLimit) return "failed";
		if (running != true && quiet > SilentLimit) return "failed";
		return null;
	}
}

internal sealed record WuHelperStatus(string Nonce, string Op, string Stage, double Progress, string? Current, IReadOnlyList<WuHelperResult> Results, bool Restart, string? Error, int Helper)
{
	// search-drivers: the drivers Windows Update offers while the exclusion was lifted for that search.
	public IReadOnlyList<WuRaw> Drivers { get; init; } = Array.Empty<WuRaw>();
	public WuAmdResult? Amd { get; init; }
	public string? At { get; init; }
}

internal static class WindowsUpdateHelperProtocol
{
	internal static readonly string[] Ops = { "install", "restore-point", "rollback-graphics", "search-drivers", "install-amd" };

	internal static string NewNonce() => System.Guid.NewGuid().ToString("N");

	// `drivers`: the ids are drivers the user approved; the helper lifts Quiet Windows' driver exclusion around them only.
	// `url`: install-amd's installer (AmdAdrenalin.ValidDownloadUrl only; the helper checks it again and checks AMD's
	// signature on the file before it runs it).
	internal static string Request(string op, IReadOnlyList<string> ids, string nonce, bool restorePoint = false, string? provider = null, bool drivers = false, string? url = null)
	{
		if (!Ops.Contains(op)) throw new ArgumentException("Unknown operation.", nameof(op));
		if (!Regex.IsMatch(nonce, "^[0-9a-f]{32}$")) throw new ArgumentException("Bad nonce.", nameof(nonce));
		var body = new Dictionary<string, object?>
		{
			["op"] = op, ["nonce"] = nonce, ["ids"] = ids.Where(WindowsUpdateClassifier.ValidId).Take(50).ToArray(), ["restorePoint"] = restorePoint, ["drivers"] = drivers,
		};
		if (provider is not null) body["provider"] = provider;
		if (url is not null)
		{
			if (!AmdAdrenalin.ValidDownloadUrl(url)) throw new ArgumentException("Not an AMD driver download.", nameof(url));
			body["url"] = url;
		}
		return JsonSerializer.Serialize(body);
	}

	// A graphics vendor name the helper accepts for a rollback (it filters Display devices by it).
	internal static string? Provider(string? provider)
	{
		string text = (provider ?? "").Trim();
		return Regex.IsMatch(text, @"^[A-Za-z0-9 .,()&-]{2,60}$") ? text : null;
	}

	// Null when unreadable or not for this nonce. A failure the helper reports before it could read the nonce (an
	// unreadable request) comes back with an empty nonce and counts for whichever request is waiting.
	// 3.4.6: the last job (last-job.json, any nonce): kept for Health and the log, never overwritten by a driver search.
	internal static WuHelperStatus? ParseLastJob(string? json) => Parse(json, null);

	internal static WuHelperStatus? Parse(string? json, string? nonce)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) return null;
			string text(string name) => root.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
			string got = text("nonce"), stage = text("stage");
			if (stage is not ("running" or "done" or "failed")) return null;
			if (nonce is not null && got != nonce && !(got.Length == 0 && stage == "failed")) return null;
			double progress = root.TryGetProperty("progress", out JsonElement p) && p.ValueKind == JsonValueKind.Number ? Math.Clamp(p.GetDouble(), 0, 1) : 0;
			var results = new List<WuHelperResult>();
			if (root.TryGetProperty("results", out JsonElement list))
			{
				IEnumerable<JsonElement> entries = list.ValueKind == JsonValueKind.Array ? list.EnumerateArray() : list.ValueKind == JsonValueKind.Object ? new[] { list } : Array.Empty<JsonElement>();
				foreach (JsonElement entry in entries.Take(100))
				{
					if (entry.ValueKind != JsonValueKind.Object) continue;
					string id = entry.TryGetProperty("id", out JsonElement i) && i.ValueKind == JsonValueKind.String ? i.GetString() ?? "" : "";
					int code = entry.TryGetProperty("code", out JsonElement c) && c.ValueKind == JsonValueKind.Number && c.TryGetInt32(out int cv) ? cv : 4;
					int hresult = entry.TryGetProperty("hresult", out JsonElement h) && h.ValueKind == JsonValueKind.Number && h.TryGetInt32(out int hv) ? hv : 0;
					bool flag(string name) => entry.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.True;
					results.Add(new WuHelperResult(id, code, hresult, flag("restart"), flag("already"), flag("gone")));
				}
			}
			bool restart = root.TryGetProperty("restart", out JsonElement r) && r.ValueKind == JsonValueKind.True;
			int helper = root.TryGetProperty("helper", out JsonElement v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out int hv2) ? hv2 : 0;
			string error = text("error"), current = text("current");
			var drivers = new List<WuRaw>();
			if (root.TryGetProperty("drivers", out JsonElement driverList))
			{
				IEnumerable<JsonElement> entries = driverList.ValueKind == JsonValueKind.Array ? driverList.EnumerateArray() : driverList.ValueKind == JsonValueKind.Object ? new[] { driverList } : Array.Empty<JsonElement>();
				foreach (JsonElement entry in entries.Take(100))
				{
					if (entry.ValueKind != JsonValueKind.Object) continue;
					string field(string name) => entry.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() ?? "" : "";
					string id = field("id");
					if (!WindowsUpdateClassifier.ValidId(id)) continue;
					long bytes = entry.TryGetProperty("bytes", out JsonElement b) && b.ValueKind == JsonValueKind.Number && b.TryGetInt64(out long bv) ? bv : 0;
					int reboot = entry.TryGetProperty("reboot", out JsonElement rb) && rb.ValueKind == JsonValueKind.Number && rb.TryGetInt32(out int rv) ? rv : 0;
					string? opt(string name) => field(name) is { Length: > 0 } value ? value : null;
					drivers.Add(new WuRaw { Id = id, Title = field("title"), Type = 2, MaxBytes = bytes, RebootBehavior = reboot, DriverClass = opt("driverClass"),
						DriverProvider = opt("provider"), DriverManufacturer = opt("manufacturer"), DriverModel = opt("model"), Categories = new[] { "Drivers" },
						DriverHardwareId = opt("hardwareId"), DriverDate = opt("date"), InstalledDriverVersion = opt("installedVersion"), InstalledDriverDate = opt("installedDate") });
				}
			}
			WuAmdResult? amd = null;
			if (root.TryGetProperty("amd", out JsonElement a) && a.ValueKind == JsonValueKind.Object)
			{
				string? s(string name) => a.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String && value.GetString() is { Length: > 0 } got2 ? WindowsUpdateClassifier.Clean(got2, 260) : null;
				int? n(string name) => a.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : null;
				amd = new WuAmdResult(s("reason"), n("exitCode"), n("resultCode"), s("extractedBy"), s("log"), s("detail"), s("reports"));
			}
			return new WuHelperStatus(got, text("op"), stage, progress, current.Length == 0 ? null : current, results, restart, error.Length == 0 ? null : error, helper)
				{ Drivers = drivers, Amd = amd, At = text("at") is { Length: > 0 } at ? at : null };
		}
		catch (JsonException) { return null; }
	}
}

// Drivers, Core only (Vonn, 3.4.5; docs/eternal/WINDOWS-UPDATES.md): Quiet Windows keeps Windows Update from offering or
// installing drivers by itself. Core lifts that only around a driver search it asked for or a driver install the user
// approved, inside the SYSTEM helper, and puts the values back right after, even when the step fails; a run that was
// killed is undone by the next run or at the next boot. The helper's PowerShell does it (Shared/WindowsUpdateHelper.cs:
// LiftDrivers / RestoreDrivers); this is the same state machine in C#, so its rules are tested (WindowsUpdates.Tests).
// The marker holds the values from before the lift (absent values as null) and is written before anything changes.
internal interface IDriverPolicyStore
{
	int? Read(string name);
	void Write(string name, int value);
	void Delete(string name);
	string? Marker { get; set; }
}

internal static class DriverPolicyLift
{
	// The values Quiet Windows writes (CouchHardening.cs), what lets drivers through, and what keeps them out.
	internal static readonly (string Name, int Open, int Closed)[] Policy =
	{
		("ExcludeWUDriversInQualityUpdate", 0, 1),
		("SearchOrderConfig", 1, 0),
	};

	internal static bool Lifted(IDriverPolicyStore store) => store.Marker is not null;

	// Before a driver search or an approved driver install. A marker already there (an earlier lift not undone yet) is
	// kept: it holds the true values from before, never the lifted ones. Only values that exist are changed (no policy:
	// drivers were never kept out, nothing to lift).
	internal static void Lift(IDriverPolicyStore store)
	{
		if (store.Marker is null)
			store.Marker = JsonSerializer.Serialize(new { values = Policy.Select(entry => new { name = entry.Name, value = store.Read(entry.Name) }).ToArray() });
		foreach ((string name, int open, _) in Policy)
			if (store.Read(name) is not null) store.Write(name, open);
	}

	// Right after the step (success or failure), at every helper start and at boot. Puts back exactly what was there (a
	// value that did not exist is deleted again). An unreadable marker closes every value that exists (drivers out) rather
	// than leaving them open. Then the marker goes.
	internal static void Restore(IDriverPolicyStore store)
	{
		string? marker = store.Marker;
		if (marker is null) return;
		Dictionary<string, int?>? saved = null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(marker);
			if (document.RootElement.TryGetProperty("values", out JsonElement values) && values.ValueKind == JsonValueKind.Array)
			{
				saved = new Dictionary<string, int?>(StringComparer.Ordinal);
				foreach (JsonElement entry in values.EnumerateArray())
					if (entry.TryGetProperty("name", out JsonElement name) && name.ValueKind == JsonValueKind.String)
						saved[name.GetString()!] = entry.TryGetProperty("value", out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : null;
			}
		}
		catch (JsonException) { saved = null; }
		foreach ((string name, _, int closed) in Policy)
		{
			if (saved is null) { if (store.Read(name) is not null) store.Write(name, closed); continue; }
			if (saved.TryGetValue(name, out int? before) && before is int value) store.Write(name, value);
			else store.Delete(name);
		}
		store.Marker = null;
	}

	// One driver step: lift, run, restore, whatever the step does (it may throw).
	internal static T Around<T>(IDriverPolicyStore store, Func<T> step)
	{
		Restore(store);
		Lift(store);
		try { return step(); }
		finally { Restore(store); }
	}
}

// When to restart after updates: never during a game; "now" waits for the game to end; "tonight" is update night's
// 5:00 restart (UpdateNight.cs), which the agent already runs and which also retries until 7:00.
internal enum WuRestartAction { None, Offer, RestartNow, Wait }

internal static class WindowsRestartPolicy
{
	internal static WuRestartAction Decide(bool restartNeeded, string? choice, bool gameRunning, DateTimeOffset? tonight)
	{
		if (!restartNeeded) return WuRestartAction.None;
		if (choice == "now") return gameRunning ? WuRestartAction.Wait : WuRestartAction.RestartNow;
		if (tonight is not null) return WuRestartAction.None;
		return WuRestartAction.Offer;
	}
}

// What Core remembers between runs (%APPDATA%\GamingMode\windows-updates.json): the last check, and the graphics
// driver Core installed (so it can offer to go back to the previous one).
internal sealed record WuMemory
{
	public DateTimeOffset? LastCheck { get; init; }
	public WuGraphicsInstall? Graphics { get; init; }
	public string? RestartChoice { get; init; }
	// 3.4.6: when a job of Core's ended wanting a restart (cleared once the PC has started since: WindowsRestartSignals).
	public DateTimeOffset? RestartNeededAt { get; init; }
}

internal sealed record WuGraphicsInstall(string Title, string? Provider, string? Version, DateTimeOffset At);

internal static class WuMemoryStore
{
	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

	internal static WuMemory Load(string path)
	{
		try { return File.Exists(path) ? JsonSerializer.Deserialize<WuMemory>(File.ReadAllText(path), Json) ?? new() : new(); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return new(); }
	}

	internal static void Save(string path, WuMemory memory)
	{
		global::Playhub.Shared.AtomicFile.WriteAllText(path, JsonSerializer.Serialize(memory, Json));
	}

	// Rollback is offered for a graphics driver Core installed in the last 30 days.
	internal static bool OfferRollback(WuMemory memory, DateTimeOffset now) =>
		memory.Graphics is { } graphics && WindowsUpdateHelperProtocol.Provider(graphics.Provider) is not null && now - graphics.At < TimeSpan.FromDays(30) && now >= graphics.At;
}
