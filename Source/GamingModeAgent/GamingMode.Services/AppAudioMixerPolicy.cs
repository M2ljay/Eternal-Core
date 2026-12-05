using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the per-app mixer's rules (AppAudioMixer.cs reads and sets Windows' audio sessions). Pure; tested on
// Linux in Source/WindowsUpdates.Tests. One row per app (a process can own several sessions: they move together), the
// name a person recognises (the program's description, else its file name without .exe), volumes as 0-100.
internal sealed record AppAudioSessionRead(int ProcessId, string? ProcessName, string? Description, float Volume, bool Muted, bool System, int State);

internal sealed record AppAudioRow(int ProcessId, string Name, int Volume, bool Muted, bool System);

internal static class AppAudioMixerPolicy
{
	internal static int Percent(float level) => (int)Math.Round(Math.Clamp(float.IsFinite(level) ? level : 0, 0, 1) * 100, MidpointRounding.AwayFromZero);

	internal static float Level(int percent) => Math.Clamp(percent, 0, 100) / 100f;

	internal static bool ValidPercent(string? text, out int percent) =>
		int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out percent) && percent is >= 0 and <= 100;

	internal static bool ValidProcessId(string? text, out int pid) =>
		int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out pid) && pid > 0;

	internal static string Name(string? description, string? processName, bool system)
	{
		if (system) return "System sounds";
		string clean(string? value) => Regex.Replace(value ?? "", @"[\u0000-\u001f\u007f]", "").Trim();
		string text = clean(description);
		if (text.Length == 0) text = clean(processName);
		if (text.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) text = text[..^4];
		if (text.Length == 0) text = "?";
		return text.Length > 48 ? text[..47] + "…" : text;
	}

	// Active (1) and inactive (0) sessions; expired ones (2) are gone. Grouped by process: the loudest level and muted only
	// when every session is. The system sounds session comes last, apps by name.
	internal static IReadOnlyList<AppAudioRow> Rows(IEnumerable<AppAudioSessionRead> sessions) =>
		sessions.Where(session => session.State is 0 or 1 && (session.ProcessId > 0 || session.System))
			.GroupBy(session => session.System ? 0 : session.ProcessId)
			.Select(group =>
			{
				AppAudioSessionRead first = group.First();
				return new AppAudioRow(first.System ? 0 : first.ProcessId, Name(first.Description, first.ProcessName, first.System),
					group.Max(session => Percent(session.Volume)), group.All(session => session.Muted), first.System);
			})
			.OrderBy(row => row.System ? 1 : 0).ThenBy(row => row.Name, StringComparer.CurrentCultureIgnoreCase).Take(40).ToList();
}
