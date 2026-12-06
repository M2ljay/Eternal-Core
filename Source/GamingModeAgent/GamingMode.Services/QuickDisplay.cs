using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace GamingMode.Services;

// Eternal Core 3.4.15 (QUEUE-3.4.15 item 27, Vonn's decision): Quick Access > Core's display mode, Windows' variable
// refresh rate switch and Do not disturb. Pure here (Source/CoreHealth.Tests, QuickDisplayTests): which of the TV-first
// modes the display offers, which one it is in, the request checks and the VRR registry value. The Windows calls are in
// ConsoleGuards.Windows.cs (WindowsDisplays.PrimaryModes, SetPrimaryMode, SetVrr) and MarkIIIHost.QuickDisplay.cs.
internal sealed record DisplayModeChoice(string Id, int Width, int Height, int RefreshHz);

internal sealed record QuickDisplayRequest(string? Mode, bool? Vrr);

internal static class QuickDisplayPolicy
{
	// TV-first, in the order Quick Access shows them. A choice is offered only when the display lists that size at that
	// refresh (within 1 Hz: Windows reports 119 and 59 for 119.88 and 59.94).
	internal static readonly DisplayModeChoice[] Choices =
	[
		new("4k120", 3840, 2160, 120),
		new("4k60", 3840, 2160, 60),
		new("1440p120", 2560, 1440, 120),
		new("1080p120", 1920, 1080, 120),
	];

	internal static bool Matches(DisplayModeChoice choice, int width, int height, int refreshHz) =>
		choice.Width == width && choice.Height == height && Math.Abs(choice.RefreshHz - refreshHz) <= 1;

	// The choices the display can show, each with the exact refresh the display lists (the highest within the 1 Hz).
	internal static IReadOnlyList<DisplayModeChoice> Offered(IEnumerable<(int Width, int Height, int RefreshHz)> supported)
	{
		var modes = supported.ToList();
		var offered = new List<DisplayModeChoice>();
		foreach (DisplayModeChoice choice in Choices)
		{
			var hits = modes.Where(mode => Matches(choice, mode.Width, mode.Height, mode.RefreshHz)).ToList();
			if (hits.Count > 0) offered.Add(choice with { RefreshHz = hits.Max(mode => mode.RefreshHz) });
		}
		return offered;
	}

	// The choice the display is in now, or null (another mode: shown as it is, none selected).
	internal static string? Current(int width, int height, int refreshHz) =>
		Choices.FirstOrDefault(choice => Matches(choice, width, height, refreshHz))?.Id;

	internal static (QuickDisplayRequest? Request, string? Error) ParseSet(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Count == 0) return (null, "bad-request");
		string? mode = null; bool? vrr = null;
		foreach ((string key, string? value) in body)
		{
			switch (key)
			{
				case "mode":
					if (value is null || !Choices.Any(choice => choice.Id == value)) return (null, "bad-request");
					mode = value;
					break;
				case "vrr":
					if (value is not ("true" or "false")) return (null, "bad-request");
					vrr = value == "true";
					break;
				default: return (null, "bad-request");
			}
		}
		return (new QuickDisplayRequest(mode, vrr), null);
	}

	// Windows' own "Variable refresh rate" switch (Settings > Display > Graphics), per user:
	// HKCU\Software\Microsoft\DirectX\UserGpuPreferences "DirectXUserGlobalSettings" = "VRROptimizeEnable=1;SwapEffectUpgradeEnable=1;".
	// Every other entry is kept as it was; only VRROptimizeEnable is written.
	internal static string VrrSetting(string? existing, bool on)
	{
		var parts = (existing ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
			.Where(part => !part.StartsWith("VRROptimizeEnable=", StringComparison.OrdinalIgnoreCase)).ToList();
		parts.Insert(0, "VRROptimizeEnable=" + (on ? "1" : "0"));
		return string.Join(";", parts) + ";";
	}

	internal static bool? VrrOn(string? existing)
	{
		if (string.IsNullOrEmpty(existing)) return null;
		foreach (string part in existing.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
			if (part.StartsWith("VRROptimizeEnable=", StringComparison.OrdinalIgnoreCase)) return part.EndsWith("=1", StringComparison.Ordinal);
		return null;
	}

	// The answer Quick Access reads: { modes: [{id, width, height, refreshHz}], mode, width, height, refreshHz, vrr }.
	internal static object View(IReadOnlyList<DisplayModeChoice> offered, (int Width, int Height, int RefreshHz)? now, bool? vrr) => new
	{
		modes = offered.Select(choice => new { id = choice.Id, width = choice.Width, height = choice.Height, refreshHz = choice.RefreshHz }).ToArray(),
		mode = now is { } current ? Current(current.Width, current.Height, current.RefreshHz) : null,
		width = now?.Width, height = now?.Height, refreshHz = now?.RefreshHz,
		vrr,
	};
}
