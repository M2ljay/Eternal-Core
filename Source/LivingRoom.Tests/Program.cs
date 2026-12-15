// Eternal Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md): settings per game (apply, put back, crash, wake), sleep
// with a game running, Boot into Core, and the agent's wiring read from its sources. Linux: dotnet run -c Release.
using System.Text.Json;
using GamingMode.Services;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

PerGameTests.Run(Check);
SleepTests.Run(Check);
BootTests.Run(Check);
WiringTests.Run(Check);
TimingsTests.Run(Check);
Console.WriteLine($"ALL PASS ({passed} checks)");
return 0;

static class Fixtures
{
	internal static Dictionary<string, string?> Body(params (string Key, string? Value)[] items) => items.ToDictionary(item => item.Key, item => item.Value);
	internal static readonly DateTimeOffset Now = new(2026, 12, 13, 21, 0, 0, TimeSpan.FromHours(1));
	internal const string Tv = "{0.0.0.00000000}.{11111111-1111-1111-1111-111111111111}";
	internal const string Headset = "{0.0.0.00000000}.{22222222-2222-2222-2222-222222222222}";
	// The LG C9 on the RX 9070 XT: 4K at 120 and 60 (59.94 reported as 59), 1440p and 1080p at 120.
	internal static readonly (int, int, int)[] C9 = { (3840, 2160, 120), (3840, 2160, 60), (3840, 2160, 59), (2560, 1440, 120), (1920, 1080, 120), (1920, 1080, 60) };
	internal static LivingObserved Seen(LivingMode? display, string? audio, int tvVolume = 30, int headsetVolume = 70, bool outputs = true) =>
		new(display, display is null ? Array.Empty<(int, int, int)>() : C9, audio,
			outputs ? new[] { Tv, Headset } : Array.Empty<string>(),
			outputs ? new Dictionary<string, int> { [Tv] = tvVolume, [Headset] = headsetVolume } : new Dictionary<string, int>());
	internal static readonly LivingMode K120 = new(3840, 2160, 120), K60 = new(3840, 2160, 60), P1440 = new(2560, 1440, 120);
	internal static QuickSettingsState With(QuickSettingsState state, uint appId, params (string, string?)[] fields) =>
		QuickSettingsPolicy.Update(state, QuickSettingsPolicy.ParseGame(Body(new[] { ("appId", (string?)appId.ToString()), ("enabled", "true") }.Concat(fields).ToArray())).Request!, "Game " + appId);
}
