using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.4.27 (QUEUE-3.4.15 AV2, Vonn's TV pass on 3.4.26: "the controller wakes the PC but not the TV").
//
// agent.log showed why: on every resume the agent sent its nine Wake-on-LAN packets about 0.4 s after Windows said it
// had resumed, all within 360 ms ("TV: Wake-on-LAN sent (9 packets)"). The network adapter is still coming back then
// (an Ethernet link takes a few seconds to renegotiate), so the packets left nowhere and the C9 stayed off. Now:
// - the magic packet goes out in rounds spread over about ten seconds (Schedule), so the rounds after the link is up
//   reach the TV; each round goes to the limited broadcast (ports 9 and 7), the TV's subnet's directed broadcast and
//   the TV's own last address (a directed packet works while Windows still holds the TV's ARP entry);
// - one log line per round (WakeAttemptLine): when, how many packets left. No key, no MAC;
// - the rounds run beside the existing reconnect (TvController.WakeAndSwitchAsync goes on to its input-switch loop at
//   once) and stop as soon as the TV has answered;
// - the TV's MAC is learnt while the TV is on (MacToLearn): after any session the TV accepted with the saved pairing,
//   the PC's ARP entry for the TV's address is read and saved in config.json beside the TV's address (TvSettings),
//   never in tv-pairing.json. The pairing key is never read here.
// Pure, platform-neutral: tests in MarkIII.Tests (Core3427QamTests.cs).
internal static class TvWake
{
	// When each round goes out, from the start of the wake (about ten seconds in all).
	internal static readonly TimeSpan[] Schedule =
	{
		TimeSpan.Zero, TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(2), TimeSpan.FromSeconds(3.5),
		TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(7.5), TimeSpan.FromSeconds(10),
	};

	internal readonly record struct WakeTarget(string Kind, IPEndPoint EndPoint);

	// The places one round is sent to. Kinds: "broadcast" (255.255.255.255, ports 9 and 7), "subnet" (the TV's subnet's
	// directed broadcast, from prefixLength; a /24 when the PC's interface on that subnet is not known) and "tv" (the TV's
	// last address, port 9).
	internal static IReadOnlyList<WakeTarget> Targets(string? tvAddress, int? prefixLength = null)
	{
		var targets = new List<WakeTarget>
		{
			new("broadcast", new IPEndPoint(IPAddress.Broadcast, LgWebOsProtocol.WakeOnLanPort)),
			new("broadcast", new IPEndPoint(IPAddress.Broadcast, 7)),
		};
		if (IPAddress.TryParse(tvAddress?.Trim(), out IPAddress? tv) && tv.AddressFamily == AddressFamily.InterNetwork)
		{
			if (DirectedBroadcast(tv, prefixLength ?? 24) is { } subnet && !subnet.Equals(IPAddress.Broadcast))
				targets.Add(new("subnet", new IPEndPoint(subnet, LgWebOsProtocol.WakeOnLanPort)));
			targets.Add(new("tv", new IPEndPoint(tv, LgWebOsProtocol.WakeOnLanPort)));
		}
		return targets;
	}

	// The directed broadcast of address's subnet (prefixLength 8..30), or null.
	internal static IPAddress? DirectedBroadcast(IPAddress address, int prefixLength)
	{
		if (address.AddressFamily != AddressFamily.InterNetwork || prefixLength < 8 || prefixLength > 30) return null;
		byte[] bytes = address.GetAddressBytes();
		uint value = (uint)(bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 | bytes[3]);
		uint broadcast = value | (uint.MaxValue >> prefixLength);
		return new IPAddress(new[] { (byte)(broadcast >> 24), (byte)(broadcast >> 16), (byte)(broadcast >> 8), (byte)broadcast });
	}

	// One line per round. Nothing secret: the round, when it went, how many packets left.
	internal static string WakeAttemptLine(int round, int rounds, TimeSpan at, int sent, int targets) =>
		$"TV wake: Wake-on-LAN attempt {round}/{rounds} at +{at.TotalSeconds.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture)} s: {sent} of {targets} packets sent.";

	// Sends the rounds of Schedule. send answers whether one packet left; delay waits (tests pass their own). Stops when
	// cancellation is requested (the TV answered, or the wake's deadline). Answers how many rounds went out.
	internal static async Task<int> SendRoundsAsync(byte[] mac, IReadOnlyList<WakeTarget> targets,
		Func<byte[], IPEndPoint, CancellationToken, Task<bool>> send, Func<TimeSpan, CancellationToken, Task> delay,
		Action<string> log, CancellationToken cancellation, IReadOnlyList<TimeSpan>? schedule = null)
	{
		schedule ??= Schedule;
		byte[] packet = LgWebOsProtocol.MagicPacket(mac);
		TimeSpan elapsed = TimeSpan.Zero;
		int rounds = 0;
		for (int index = 0; index < schedule.Count; index++)
		{
			TimeSpan wait = schedule[index] - elapsed;
			try
			{
				if (wait > TimeSpan.Zero) await delay(wait, cancellation).ConfigureAwait(false);
			}
			catch (OperationCanceledException) { break; }
			if (cancellation.IsCancellationRequested) break;
			elapsed = schedule[index];
			int sent = 0;
			foreach (WakeTarget target in targets)
			{
				try { if (await send(packet, target.EndPoint, cancellation).ConfigureAwait(false)) sent++; }
				catch (OperationCanceledException) { break; }
				catch (Exception) { /* The adapter may still be down; the next round tries again. */ }
			}
			rounds++;
			log(WakeAttemptLine(index + 1, schedule.Count, schedule[index], sent, targets.Count));
		}
		return rounds;
	}

	// The MAC to save after a session the TV accepted: the one the PC's ARP table holds for the TV's address, when it is
	// valid and differs from the saved one (none saved, an invalid one, or the TV now on another interface). Null: keep.
	internal static string? MacToLearn(string? saved, byte[]? found)
	{
		if (found is not { Length: 6 }) return null;
		string formatted = LgWebOsProtocol.FormatMac(found);
		if (!LgWebOsProtocol.TryParseMac(formatted, out _)) return null;
		if (LgWebOsProtocol.TryParseMac(saved, out byte[] current) && LgWebOsProtocol.FormatMac(current) == formatted) return null;
		return formatted;
	}

	// The prefix length of the PC's own IPv4 address on the TV's subnet, or null (then Targets assumes a /24).
	internal static int? LocalPrefix(string? tvAddress)
	{
		try
		{
			if (!IPAddress.TryParse(tvAddress?.Trim(), out IPAddress? tv) || tv.AddressFamily != AddressFamily.InterNetwork) return null;
			foreach (var adapter in System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces())
			{
				if (adapter.OperationalStatus != System.Net.NetworkInformation.OperationalStatus.Up) continue;
				foreach (var unicast in adapter.GetIPProperties().UnicastAddresses)
				{
					if (unicast.Address.AddressFamily != AddressFamily.InterNetwork) continue;
					int prefix = unicast.PrefixLength;
					if (prefix < 8 || prefix > 30) continue;
					if (SameSubnet(unicast.Address, tv, prefix)) return prefix;
				}
			}
		}
		catch (Exception) { /* Unknown: a /24. */ }
		return null;
	}

	internal static bool SameSubnet(IPAddress a, IPAddress b, int prefixLength) =>
		DirectedBroadcast(a, prefixLength) is { } x && DirectedBroadcast(b, prefixLength) is { } y && x.Equals(y);

	// How often the MAC is looked up again while the TV is on (each lookup is one ARP read).
	internal static readonly TimeSpan MacRecheck = TimeSpan.FromMinutes(10);
}
