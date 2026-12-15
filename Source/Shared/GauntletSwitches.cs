using System.Collections.Generic;

namespace Playhub.Shared;

// Gauntlet's switches for a Core-managed loader (Gauntlet ETERNAL.md, "Policy switches"). Set by Playhub-DeckyHost on
// every loader it starts, so every way Core starts Decky (autostart script, the app, the agent) carries them. A value
// already in the environment is kept: someone testing a loader by hand can still turn one off. DECKY_STORE_URL stays
// unset (Core has its own plugin store; Gauntlet's store button is hidden instead). Upstream Decky ignores them.
// 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): plugin containment in record mode, said
// explicitly (Gauntlet's default today, but Core decides): the start ledger and the report are written, every plugin
// loads, Health shows what would have been held back. "on" comes after a week of clean ledgers on the TV.
// DECKY_ESSENTIAL_PLUGINS stays unset: Gauntlet already counts Core's plugin (gaming-mode) as essential, and making the
// companions essential would keep a broken companion loading in safe start, so a loop it causes would go on to a stand
// down that holds Core's plugin back too. DECKY_HOME stays unset: the home folder move is off this release.
public static class GauntletSwitches
{
	public const string Containment = "record";

	public static readonly IReadOnlyList<KeyValuePair<string, string>> Values = new[]
	{
		new KeyValuePair<string, string>("DECKY_CORE_MANAGED", "1"),
		new KeyValuePair<string, string>("DECKY_QUIET_DEVELOPER", "1"),
		new KeyValuePair<string, string>("DECKY_HIDE_STORE", "1"),
		new KeyValuePair<string, string>("DECKY_CONTAINMENT", Containment),
	};

	public static void Apply(IDictionary<string, string?> environment)
	{
		foreach ((string name, string value) in Values)
			if (!environment.TryGetValue(name, out string? existing) || string.IsNullOrWhiteSpace(existing)) environment[name] = value;
	}
}
