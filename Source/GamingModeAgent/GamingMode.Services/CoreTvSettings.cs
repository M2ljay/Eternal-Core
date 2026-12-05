using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/CORE-HEALTH.md, "Set it from the TV"): the settings Health and Home Assistant used to
// send to the desktop app, set from the Core Dashboard with the controller and Steam's on-screen keyboard instead:
// - the home server Health reads core-status.json from (Server backup, Restore check, Server drive, RomM);
// - each automation on or off, sleep after streaming (on/off, minutes), the Home Assistant bridge (on/off, its broker's
//   address, port, user name and password).
// Every value is checked here before the agent saves it (pure: Source/CoreHealth.Tests, TvSettingsTests.cs). Nothing a
// value names is contacted by the check itself.
internal static class CoreTvSettings
{
	internal const int MaxText = 200, MaxUser = 64, MaxPassword = 256;

	private static bool HasControl(string text) => text.Any(c => char.IsControl(c));

	// The home server: anything CoreHealthPolicy.StatusUrl reads ("serverv3", an IP, "name:port", an http(s) URL).
	// Empty clears it. Answers the value to save (trimmed) or not ok.
	internal static (bool Ok, string? Value) Server(string? input)
	{
		string text = (input ?? "").Trim();
		if (text.Length == 0) return (true, null);
		if (text.Length > MaxText || HasControl(text) || text.Contains(' ')) return (false, null);
		return CoreHealthPolicy.StatusUrl(text) is null ? (false, null) : (true, text);
	}

	internal static bool? Bool(string? value) => value switch { "true" => true, "false" => false, _ => null };

	internal static int? Minutes(string? value) =>
		int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out int minutes) && minutes is >= 1 and <= 120 ? minutes : null;

	internal static int? Port(string? value) =>
		int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out int port) && port is >= 1 and <= 65535 ? port : null;

	// The broker: a host name or an IP address only (HomeAssistantBridgePolicy.CleanHost). Empty is refused: the
	// bridge needs one (turn the bridge off instead).
	internal static (bool Ok, string? Host) BrokerHost(string? input)
	{
		string text = (input ?? "").Trim();
		if (text.Length == 0 || text.Length > MaxText || HasControl(text)) return (false, null);
		string? host = HomeAssistantBridgePolicy.CleanHost(text);
		return host is null ? (false, null) : (true, host);
	}

	// The broker's user name: printable, no spaces at either end, at most MaxUser. Empty clears it.
	internal static (bool Ok, string? User) BrokerUser(string? input)
	{
		string text = (input ?? "").Trim();
		if (text.Length == 0) return (true, null);
		return text.Length > MaxUser || HasControl(text) ? (false, null) : (true, text);
	}

	// The password is kept exactly as typed (DPAPI-sealed by CoreSecretStore); never trimmed, never echoed. Empty clears.
	internal static (bool Ok, string? Password) BrokerPassword(string? input)
	{
		string text = input ?? "";
		if (text.Length == 0) return (true, null);
		return text.Length > MaxPassword || HasControl(text) ? (false, null) : (true, text);
	}

	// One automation on or off. The saved list may be null (the defaults run): the defaults are written out then, so
	// the switch sticks. Unknown ids change nothing. Answers the normalised list to save.
	internal static (bool Ok, List<CoreAutomationRule> Rules) Toggle(IEnumerable<CoreAutomationRule?>? saved, string? id, bool enabled)
	{
		List<CoreAutomationRule> rules = CoreAutomations.Normalize(saved).Select(rule => rule.Copy()).ToList();
		CoreAutomationRule? rule = rules.FirstOrDefault(candidate => string.Equals(candidate.Id, id, StringComparison.Ordinal));
		if (rule is null) return (false, rules);
		rule.Enabled = enabled;
		return (true, CoreAutomations.Normalize(rules));
	}
}
