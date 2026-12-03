using System.Collections.Generic;

namespace Playhub.Shared;

// Gauntlet's switches for a Core-managed loader (Gauntlet ETERNAL.md, "Policy switches"). Set by Playhub-DeckyHost on
// every loader it starts, so every way Core starts Decky (autostart script, the app, the agent) carries them. A value
// already in the environment is kept: someone testing a loader by hand can still turn one off. DECKY_STORE_URL stays
// unset (Core has its own plugin store; Gauntlet's store button is hidden instead). Upstream Decky ignores them.
public static class GauntletSwitches
{
	public static readonly IReadOnlyList<KeyValuePair<string, string>> Values = new[]
	{
		new KeyValuePair<string, string>("DECKY_CORE_MANAGED", "1"),
		new KeyValuePair<string, string>("DECKY_QUIET_DEVELOPER", "1"),
		new KeyValuePair<string, string>("DECKY_HIDE_STORE", "1"),
	};

	public static void Apply(IDictionary<string, string?> environment)
	{
		foreach ((string name, string value) in Values)
			if (!environment.TryGetValue(name, out string? existing) || string.IsNullOrWhiteSpace(existing)) environment[name] = value;
	}
}
