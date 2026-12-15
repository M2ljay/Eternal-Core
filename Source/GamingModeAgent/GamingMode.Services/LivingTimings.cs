using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace GamingMode.Services;

// Eternal Core 3.5.7, living-room timings (docs/eternal/LIVING-ROOM.md "3.5.7 Timings"; ROADMAP milestone 5's gate: "a
// cold boot and a mid-game sleep and wake each reach a usable screen within the baseline targets, with no Windows window
// seen"). The pure half, tested on Linux (Source/LivingRoom.Tests); the sampling is LivingTimings.Windows.cs, the wiring
// AgentHost (boot) and MarkIIIHost.LivingRoom.cs (wake and the route).
//
// What is recorded, per event, in %APPDATA%\GamingMode\living-timings.json (the last LivingTimingPolicy.Keep):
// - boot (a cold boot: the agent started within ColdBootMaxUptimeMs of Windows starting): Windows' start to the boot
//   frame (the agent's splash, BootHandoffWriter's cue), the boot frame to the hand-off to Big Picture, and which Windows
//   UI was in the foreground at any sample between the agent's start and a few seconds after the hand-off. The plugin's
//   UI Tour adds its own boot frame to Home (core3502M1.bootToHome) to report Windows' start to Home.
// - wake (Windows resumed with a game noted before sleep): the resume to the game in front again, the outcome, and which
//   Windows UI was in the foreground at any sample until a few seconds after.
// Nothing here measures power-on to Windows' start (the firmware's time is in no log).
internal sealed record LivingTiming(string Kind, DateTimeOffset At, long? WindowsStartToFrameMs = null, long? FrameToBigPictureMs = null,
	long? ResumeToGameMs = null, string? Outcome = null, IReadOnlyList<string>? WindowsUi = null);

internal sealed record LivingTimingFile(IReadOnlyList<LivingTiming> Records);

internal static class LivingTimingPolicy
{
	internal const string FileName = "living-timings.json";
	internal const int Keep = 12;
	internal const long ColdBootMaxUptimeMs = 10 * 60_000;
	internal static readonly TimeSpan SampleEvery = TimeSpan.FromMilliseconds(200);
	internal static readonly TimeSpan BootWatchLimit = TimeSpan.FromSeconds(120);
	internal static readonly TimeSpan WakeWatchLimit = TimeSpan.FromSeconds(60);
	// How long the foreground is still watched after the screen was reached (the hand-off, the game in front).
	internal static readonly TimeSpan AfterReached = TimeSpan.FromSeconds(6);
	internal const int MaxLabels = 8;

	private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull, WriteIndented = true };

	// The agent started this long after Windows did (GetTickCount64 at its start): a cold boot only when it is short.
	internal static bool IsColdBoot(long uptimeAtAgentStartMs) => uptimeAtAgentStartMs >= 0 && uptimeAtAgentStartMs <= ColdBootMaxUptimeMs;

	// Which Windows UI a foreground window is, from its class and its process's image name; null for anything else
	// (Core's splash, Big Picture, a game, Steam's own windows). Only what a console must never show is named.
	internal static string? WindowsUi(string? className, string? processName)
	{
		string cls = className ?? "", process = (processName ?? "").ToLowerInvariant();
		if (process.EndsWith(".exe", StringComparison.Ordinal)) process = process[..^4];
		if (process == "logonui") return "sign-in";
		if (process == "lockapp") return "lock-screen";
		if (process == "consent") return "uac";
		if (process is "startmenuexperiencehost" or "searchhost" or "searchapp") return "start-menu";
		if (process == "shellexperiencehost") return "action-center";
		if (process == "taskmgr") return "task-manager";
		if (process == "systemsettings") return "settings";
		if (cls is "Progman" or "WorkerW") return "desktop";
		if (cls is "Shell_TrayWnd" or "Shell_SecondaryTrayWnd" or "NotifyIconOverflowWindow") return "taskbar";
		if (cls == "CabinetWClass") return "file-explorer";
		if (process == "explorer" && cls == "#32770") return "explorer-dialog";
		if (process == "werfault") return "error-report";
		return null;
	}

	internal static IReadOnlyList<string> Seen(IReadOnlyList<string> seen, string? label) =>
		label is null || seen.Contains(label) || seen.Count >= MaxLabels ? seen : seen.Append(label).ToList();

	internal static IReadOnlyList<LivingTiming> Append(IReadOnlyList<LivingTiming> records, LivingTiming record) =>
		records.Append(record).OrderBy(item => item.At).TakeLast(Keep).ToList();

	// Boot: the boot frame's and the hand-off's times (unix ms), Windows' start (unix ms, now minus GetTickCount64).
	internal static LivingTiming Boot(DateTimeOffset at, long windowsStartUnixMs, long? frameUnixMs, long? handedOffUnixMs, IReadOnlyList<string> seen)
	{
		long? start = frameUnixMs is long frame && frame >= windowsStartUnixMs ? frame - windowsStartUnixMs : null;
		long? handOff = frameUnixMs is long f && handedOffUnixMs is long h && h >= f ? h - f : null;
		return new("boot", at, WindowsStartToFrameMs: start, FrameToBigPictureMs: handOff, Outcome: handedOffUnixMs is null ? "no-hand-off" : "big-picture", WindowsUi: seen);
	}

	// Wake: the resume to the game in front (null when it never came to the front), and how the wake ended.
	internal static LivingTiming Wake(DateTimeOffset at, long? resumeToFrontMs, string outcome, IReadOnlyList<string> seen) =>
		new("wake", at, ResumeToGameMs: resumeToFrontMs is >= 0 ? resumeToFrontMs : null, Outcome: outcome, WindowsUi: seen);

	internal static string Serialize(IReadOnlyList<LivingTiming> records) => JsonSerializer.Serialize(new LivingTimingFile(records), Json);

	internal static IReadOnlyList<LivingTiming> Parse(string? text)
	{
		if (string.IsNullOrWhiteSpace(text)) return Array.Empty<LivingTiming>();
		try
		{
			LivingTimingFile? file = JsonSerializer.Deserialize<LivingTimingFile>(text, Json);
			return file?.Records?.Where(item => item is { Kind: "boot" or "wake" }).TakeLast(Keep).ToList() ?? (IReadOnlyList<LivingTiming>)Array.Empty<LivingTiming>();
		}
		catch (JsonException) { return Array.Empty<LivingTiming>(); }
	}

	// The record added to the file at `path` (read, append, written atomically). A failure only loses this record.
	internal static bool Record(string path, LivingTiming record)
	{
		try
		{
			IReadOnlyList<LivingTiming> records = File.Exists(path) ? Parse(File.ReadAllText(path)) : Array.Empty<LivingTiming>();
			Directory.CreateDirectory(Path.GetDirectoryName(path)!);
			global::Playhub.Shared.AtomicFile.WriteAllText(path, Serialize(Append(records, record)));
			return true;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
	}

	// One line for agent.log.
	internal static string Describe(LivingTiming record)
	{
		string ui = record.WindowsUi is { Count: > 0 } seen ? "Windows UI seen: " + string.Join(", ", seen) : "no Windows UI seen";
		return record.Kind == "boot"
			? $"Living room timings: cold boot, Windows start to boot frame {Ms(record.WindowsStartToFrameMs)}, boot frame to Big Picture {Ms(record.FrameToBigPictureMs)}; {ui}."
			: $"Living room timings: wake ({record.Outcome}), resume to the game in front {Ms(record.ResumeToGameMs)}; {ui}.";
	}

	private static string Ms(long? value) => value is long ms ? ms.ToString(System.Globalization.CultureInfo.InvariantCulture) + " ms" : "n/a";
}
