using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using GamingMode.Services;

// Eternal Core 3.4.27 (QUEUE-3.4.15 AV2): the TV wakes with the PC. Wake-on-LAN in rounds over about ten seconds
// (TvWake.cs), to the broadcast, the TV's subnet and the TV's last address, one log line per round with nothing secret;
// the rounds run beside the reconnect and stop once the TV answers; the MAC is learnt while the TV is on and saved
// through the host's TV settings (config.json), never the pairing file.
static class Core3427QamTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		Plan(Check);
		await Rounds(Check);
		Learning(Check);
		await Controller(Check);
		Sources(Check);
	}

	static void Plan(Action<bool, string> Check)
	{
		TimeSpan[] schedule = TvWake.Schedule;
		Check(schedule.Length >= 5 && schedule[0] == TimeSpan.Zero, "AV2 wake: at least five rounds, the first at once");
		Check(schedule.Zip(schedule.Skip(1)).All(pair => pair.Second > pair.First), "AV2 wake: the rounds are spread out in order");
		Check(schedule[^1] >= TimeSpan.FromSeconds(8) && schedule[^1] <= TimeSpan.FromSeconds(12), "AV2 wake: the rounds cover about ten seconds");
		Check(schedule[^1] < TvController.WakeRoundsLimit, "AV2 wake: every round fits inside the rounds' own limit");

		var targets = TvWake.Targets("192.168.1.50");
		Check(targets.Count == 4, "AV2 wake: four places per round with the TV's address known");
		Check(targets.Count(t => t.Kind == "broadcast") == 2 && targets.Any(t => t.EndPoint.Equals(new IPEndPoint(IPAddress.Broadcast, 9)))
			&& targets.Any(t => t.EndPoint.Equals(new IPEndPoint(IPAddress.Broadcast, 7))), "AV2 wake: the limited broadcast on ports 9 and 7");
		Check(targets.Any(t => t.Kind == "subnet" && t.EndPoint.Equals(new IPEndPoint(IPAddress.Parse("192.168.1.255"), 9))), "AV2 wake: the TV's subnet's directed broadcast (a /24 by default)");
		Check(targets.Any(t => t.Kind == "tv" && t.EndPoint.Equals(new IPEndPoint(IPAddress.Parse("192.168.1.50"), 9))), "AV2 wake: directed to the TV's last address");
		Check(TvWake.Targets("10.0.5.20", 22).Any(t => t.Kind == "subnet" && t.EndPoint.Address.Equals(IPAddress.Parse("10.0.7.255"))), "AV2 wake: the subnet broadcast follows the PC's prefix (/22)");
		Check(TvWake.Targets(null).Count == 2 && TvWake.Targets("not an address").Count == 2 && TvWake.Targets("fe80::1").Count == 2, "AV2 wake: without an IPv4 address, the broadcast alone");
		Check(TvWake.DirectedBroadcast(IPAddress.Parse("192.168.1.50"), 4) is null && TvWake.DirectedBroadcast(IPAddress.Parse("192.168.1.50"), 31) is null, "AV2 wake: odd prefixes are refused");
		Check(TvWake.SameSubnet(IPAddress.Parse("192.168.1.2"), IPAddress.Parse("192.168.1.50"), 24) && !TvWake.SameSubnet(IPAddress.Parse("192.168.2.2"), IPAddress.Parse("192.168.1.50"), 24), "AV2 wake: subnet match");

		string line = TvWake.WakeAttemptLine(2, 7, TimeSpan.FromSeconds(1), 3, 4);
		Check(line == "TV wake: Wake-on-LAN attempt 2/7 at +1.0 s: 3 of 4 packets sent.", "AV2 wake: one plain line per attempt (" + line + ")");
	}

	static async Task Rounds(Action<bool, string> Check)
	{
		byte[] mac = { 0xA8, 0x23, 0xFE, 0x01, 0x02, 0x03 };
		var targets = TvWake.Targets("192.168.1.50");
		var log = new List<string>();
		var sent = new List<(TimeSpan At, IPEndPoint To, int Length)>();
		TimeSpan clock = TimeSpan.Zero;
		int round = 0;
		// The adapter is down for the first two rounds (every send fails), then up.
		Task<bool> Send(byte[] packet, IPEndPoint to, CancellationToken _)
		{
			if (round < 2) throw new System.Net.Sockets.SocketException(10051);
			sent.Add((clock, to, packet.Length));
			return Task.FromResult(true);
		}
		Task Delay(TimeSpan wait, CancellationToken _) { clock += wait; round++; return Task.CompletedTask; }
		int rounds = await TvWake.SendRoundsAsync(mac, targets, Send, Delay, log.Add, CancellationToken.None);
		Check(rounds == TvWake.Schedule.Length && log.Count == rounds, $"AV2 wake: every round goes out and is logged once ({rounds} rounds, {log.Count} lines)");
		Check(log[0].EndsWith("0 of 4 packets sent.") && log[2].EndsWith("4 of 4 packets sent."), "AV2 wake: a round sent while the adapter is down is logged as such, the next rounds go out");
		Check(sent.All(s => s.Length == 102) && sent.Count == 4 * (rounds - 2), "AV2 wake: each packet is the 102-byte magic packet");
		Check(clock == TvWake.Schedule[^1], "AV2 wake: the rounds end at the schedule's last offset");
		Check(log.All(l => !l.Contains("A8:23", StringComparison.OrdinalIgnoreCase) && !l.Contains("a823", StringComparison.OrdinalIgnoreCase) && !l.Contains(FakeTv.Key)),
			"AV2 wake: the log carries no MAC and no key");

		using var stop = new CancellationTokenSource();
		var stopped = new List<string>();
		int calls = 0;
		Task StopDelay(TimeSpan wait, CancellationToken token) { if (++calls == 3) stop.Cancel(); token.ThrowIfCancellationRequested(); return Task.CompletedTask; }
		int early = await TvWake.SendRoundsAsync(mac, targets, (_, _, _) => Task.FromResult(true), StopDelay, stopped.Add, stop.Token);
		Check(early == 3 && stopped.Count == 3, $"AV2 wake: the rounds stop when the TV has answered ({early})");
	}

	static void Learning(Action<bool, string> Check)
	{
		byte[] found = { 0xA8, 0x23, 0xFE, 0x01, 0x02, 0x03 };
		Check(TvWake.MacToLearn(null, found) == "A8:23:FE:01:02:03" && TvWake.MacToLearn("garbage", found) == "A8:23:FE:01:02:03", "AV2 MAC: learnt when none valid is saved");
		Check(TvWake.MacToLearn("a8-23-fe-01-02-03", found) is null, "AV2 MAC: the same MAC in another spelling is kept");
		Check(TvWake.MacToLearn("11:22:33:44:55:66", found) == "A8:23:FE:01:02:03", "AV2 MAC: the TV on another interface (Wi-Fi to Ethernet): the one answering now is saved");
		Check(TvWake.MacToLearn(null, null) is null && TvWake.MacToLearn(null, new byte[5]) is null && TvWake.MacToLearn(null, new byte[6]) is null
			&& TvWake.MacToLearn(null, Enumerable.Repeat((byte)0xFF, 6).ToArray()) is null, "AV2 MAC: nothing invalid is saved");
	}

	static async Task Controller(Action<bool, string> Check)
	{
		await using var fake = new FakeTv();
		var settings = new TvSettings { Enabled = true, Address = "127.0.0.1", MacAddress = null, CoreInput = "HDMI_2" };
		var pairing = new MemoryPairing();
		var log = new List<string>();
		var wakes = new List<(byte[] Mac, string? Address, CancellationToken Stop)>();
		var learnt = new List<string>();
		long now = 0;
		var controller = new TvController(() => settings, pairing, line => { lock (log) log.Add(line); }, _ => new byte[] { 0xA8, 0x23, 0xFE, 0x01, 0x02, 0x03 }, fake.Port,
			nowMs: () => now,
			wake: (mac, address, stop) => { lock (wakes) wakes.Add((mac, address, stop)); return Task.Delay(Timeout.Infinite, stop).ContinueWith(_ => { }); },
			learnMac: mac => { lock (learnt) learnt.Add(mac); settings.MacAddress = mac; });
		var paired = await controller.PairAsync(null, CancellationToken.None);
		Check(paired.Outcome == TvOutcome.Done, "AV2: the fake TV pairs");
		fake.PowerState = "Active";
		await controller.GetAudioAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		for (int i = 0; i < 50 && learnt.Count == 0; i++) await Task.Delay(20);
		Check(learnt.SequenceEqual(new[] { "A8:23:FE:01:02:03" }), "AV2 MAC: learnt after a session the TV accepted, and saved through the host");
		Check(log.Any(l => l.StartsWith("TV: MAC address learnt while the TV was on", StringComparison.Ordinal)) && !log.Any(l => l.Contains("A8:23")), "AV2 MAC: one line, without the MAC");
		await controller.GetAudioAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		await Task.Delay(50);
		Check(learnt.Count == 1, "AV2 MAC: not looked up again within the recheck interval");

		fake.PowerState = "Active Standby"; fake.Foreground = "com.webos.app.hdmi1"; fake.SwitchedTo = null;
		var wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(wake.Outcome == TvOutcome.Done && fake.SwitchedTo == "HDMI_2", "AV2: wake still switches the TV to Core's input (the existing reconnect)");
		Check(wakes.Count == 1 && LgWebOsProtocol.FormatMac(wakes[0].Mac) == "A8:23:FE:01:02:03" && wakes[0].Address == "127.0.0.1", "AV2: wake sends the rounds with the learnt MAC and the TV's last address");
		for (int i = 0; i < 50 && !wakes[0].Stop.IsCancellationRequested; i++) await Task.Delay(20);
		Check(wakes[0].Stop.IsCancellationRequested, "AV2: the rounds stop once the TV has answered");

		fake.PowerState = "Active"; fake.Foreground = "youtube.leanback.v4";
		wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(wake.Outcome == TvOutcome.LeftOnInUse && wakes.Count == 1, "AV2: a TV already on and in use gets no Wake-on-LAN");

		settings.MacAddress = null; pairing.Clear(); fake.PowerState = null;
		var unpaired = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(5), CancellationToken.None);
		Check(unpaired.Outcome == TvOutcome.NotPaired && wakes.Count == 1 && log.Any(l => l.Contains("no valid MAC address saved")), "AV2: no MAC saved: no rounds, said once in the log");
	}

	static void Sources(Action<bool, string> Check)
	{
		string services = Path.Combine("..", "GamingModeAgent", "GamingMode.Services");
		// The code lines only (its comments say where the MAC is not stored).
		string wake = string.Join("\n", File.ReadAllLines(Path.Combine(services, "TvWake.cs")).Where(l => !l.TrimStart().StartsWith("//", StringComparison.Ordinal)));
		string control = File.ReadAllText(Path.Combine(services, "TvControl.cs"));
		string host = File.ReadAllText(Path.Combine(services, "MarkIIIHost.cs"));
		Check(!wake.Contains("tv-pairing", StringComparison.Ordinal) && !wake.Contains("ClientKey", StringComparison.Ordinal) && !wake.Contains("File.", StringComparison.Ordinal), "AV2: the wake code never touches the pairing file or key");
		Check(control.Contains("StartWakeRounds(settings, cancellation)") && !control.Contains("Wake-on-LAN sent ({sent} packets)"), "AV2: resume uses the rounds, not the old 360 ms burst");
		Check(host.Contains("learnMac: mac => SaveTv(settings => settings.MacAddress = mac)"), "AV2: the learnt MAC is saved in the TV settings (config.json)");
	}
}
