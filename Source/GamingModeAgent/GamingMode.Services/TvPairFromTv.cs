using System;
using System.Collections.Generic;
using System.Linq;

namespace GamingMode.Services;

// Eternal Core 3.4.11 (3.4.10 tour 66: Health said "Pair the TV on the PC", but nothing in Core may need the desktop):
// pairing the LG TV from the TV. The same pairing the desktop app's LG webOS card does (TvController.PairAsync, the TV
// shows its own accept prompt), in two steps so Core can say "Accept the prompt on your TV" at the right moment:
//   1. find  (POST /tv/find): the TV's address. A saved address is kept; with none, the LG TV the network answers with
//      (SSDP, LgWebOsClient.DiscoverAsync) is saved, as the desktop app's "Find the TV" does. A saved address the
//      network no longer answers at, while exactly one other LG TV answers, is replaced by it (the TV got a new address
//      from the router). Several TVs and none saved: the first, as the desktop app does.
//   2. pair  (POST /tv/pair-here): TvController.PairAsync; on success the TV's MAC address (read from the network by the
//      pairing) is saved when none is, so Wake-on-LAN works without the desktop app.
// Pure here; MarkIIIHost.TvPairing.cs does the I/O.
internal static class TvPairFromTv
{
	internal readonly record struct AddressChoice(string? Address, string? Name, bool Save, bool Found);

	internal static AddressChoice ChooseAddress(string? saved, IReadOnlyList<LgWebOsProtocol.DiscoveredTv> found)
	{
		string? current = string.IsNullOrWhiteSpace(saved) ? null : saved.Trim();
		var answered = found.Where(tv => !string.IsNullOrWhiteSpace(tv.Address)).ToList();
		if (current is null)
			return answered.Count == 0 ? new(null, null, false, false) : new(answered[0].Address, Named(answered[0]), true, true);
		LgWebOsProtocol.DiscoveredTv? same = answered.Cast<LgWebOsProtocol.DiscoveredTv?>().FirstOrDefault(tv => string.Equals(tv!.Value.Address, current, StringComparison.OrdinalIgnoreCase));
		if (same is { } here) return new(current, Named(here), false, true);
		if (answered.Count == 1) return new(answered[0].Address, Named(answered[0]), true, true);
		// The network did not answer for it (SSDP is often blocked, or the TV is off): the saved address stays.
		return new(current, null, false, true);
	}

	// The MAC address to save after a pairing: the one the pairing read, only when none valid is saved.
	internal static string? MacToSave(string? saved, string? fromPairing) =>
		!LgWebOsProtocol.TryParseMac(saved, out _) && LgWebOsProtocol.TryParseMac(fromPairing, out byte[] mac) ? LgWebOsProtocol.FormatMac(mac) : null;

	private static string? Named(LgWebOsProtocol.DiscoveredTv tv) => string.IsNullOrWhiteSpace(tv.Name) ? null : tv.Name.Trim();
}
