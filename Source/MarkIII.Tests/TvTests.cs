using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using GamingMode.Models;
using GamingMode.Services;

// Eternal Core Mark III tests: TV protocol, TV controller against a fake TV.
static class TvTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		// 3.4.11: pairing from the TV (TvPairFromTv.cs): which address is used and saved, and the MAC saved after pairing.
		{
			var none = Array.Empty<LgWebOsProtocol.DiscoveredTv>();
			var one = new[] { new LgWebOsProtocol.DiscoveredTv("192.168.1.50", "[LG] webOS TV OLED65") };
			var two = new[] { new LgWebOsProtocol.DiscoveredTv("192.168.1.60", "Bedroom"), new LgWebOsProtocol.DiscoveredTv("192.168.1.50", "Living room") };
			Check(TvPairFromTv.ChooseAddress(null, none) is { Found: false, Save: false, Address: null }, "pair from TV: no address and no TV on the network: not found");
			Check(TvPairFromTv.ChooseAddress("  ", one) is { Found: true, Save: true, Address: "192.168.1.50", Name: "[LG] webOS TV OLED65" }, "pair from TV: no address: the TV the network answers with is used and saved");
			Check(TvPairFromTv.ChooseAddress(null, two) is { Save: true, Address: "192.168.1.60" }, "pair from TV: several TVs and none saved: the first, as the desktop app does");
			Check(TvPairFromTv.ChooseAddress("192.168.1.50", two) is { Save: false, Address: "192.168.1.50", Name: "Living room" }, "pair from TV: a saved address the network answers at is kept");
			Check(TvPairFromTv.ChooseAddress("192.168.1.50", none) is { Found: true, Save: false, Address: "192.168.1.50" }, "pair from TV: nothing answers (SSDP blocked, TV off): the saved address is kept");
			Check(TvPairFromTv.ChooseAddress("192.168.1.44", new[] { new LgWebOsProtocol.DiscoveredTv("192.168.1.50", "") }) is { Save: true, Address: "192.168.1.50", Name: null },
				"pair from TV: the saved address is gone and exactly one LG TV answers: it moved, its new address is saved");
			Check(TvPairFromTv.ChooseAddress("192.168.1.44", two) is { Save: false, Address: "192.168.1.44" }, "pair from TV: the saved address is gone and several TVs answer: the saved one stays (never guess)");
			Check(TvPairFromTv.MacToSave(null, "a8:23:fe:01:02:03") == "A8:23:FE:01:02:03" && TvPairFromTv.MacToSave("bad", "A8-23-FE-01-02-03") == "A8:23:FE:01:02:03",
				"pair from TV: the MAC the pairing read is saved when none valid is saved");
			Check(TvPairFromTv.MacToSave("A8:23:FE:01:02:03", "11:22:33:44:55:66") is null && TvPairFromTv.MacToSave(null, null) is null && TvPairFromTv.MacToSave(null, "nope") is null,
				"pair from TV: a saved MAC is never replaced, and nothing invalid is saved");
		}
		// TV protocol
		{
			Check(LgWebOsProtocol.TryParseMac("a8:23:fe:01:02:03", out var mac) && LgWebOsProtocol.FormatMac(mac) == "A8:23:FE:01:02:03", "MAC with colons parses and formats");
			Check(LgWebOsProtocol.TryParseMac("A8-23-FE-01-02-03", out _) && LgWebOsProtocol.TryParseMac("a823.fe01.0203", out _) && LgWebOsProtocol.TryParseMac("A823FE010203", out _), "MAC dash, dot and bare forms parse");
			Check(!LgWebOsProtocol.TryParseMac("", out _) && !LgWebOsProtocol.TryParseMac("A8:23:FE:01:02", out _) && !LgWebOsProtocol.TryParseMac("zz:23:fe:01:02:03", out _)
				&& !LgWebOsProtocol.TryParseMac("00:00:00:00:00:00", out _) && !LgWebOsProtocol.TryParseMac("ff:ff:ff:ff:ff:ff", out _), "invalid, zero and broadcast MACs are refused");
			byte[] packet = LgWebOsProtocol.MagicPacket(mac);
			bool body = true;
			for (int i = 0; i < 16; i++) body &= packet.Skip(6 + i * 6).Take(6).SequenceEqual(mac);
			Check(packet.Length == 102 && packet.Take(6).All(b => b == 0xFF) && body, "Wake-on-LAN packet: 6 x FF then the MAC 16 times");

			Check(LgWebOsProtocol.NormalizeInput("HDMI 2") == "HDMI_2" && LgWebOsProtocol.NormalizeInput("hdmi2") == "HDMI_2"
				&& LgWebOsProtocol.NormalizeInput("HDMI_2") == "HDMI_2" && LgWebOsProtocol.NormalizeInput("2") == "HDMI_2" && LgWebOsProtocol.NormalizeInput("HDMI-4") == "HDMI_4", "HDMI input names normalise");
			Check(LgWebOsProtocol.NormalizeInput("HDMI 5") is null && LgWebOsProtocol.NormalizeInput("AV1") is null && LgWebOsProtocol.NormalizeInput(null) is null, "unknown inputs are refused");
			Check(LgWebOsProtocol.InputAppId("HDMI_2") == "com.webos.app.hdmi2", "HDMI 2 is shown by com.webos.app.hdmi2");

			Check(LgWebOsProtocol.ShouldTurnOff("com.webos.app.hdmi2", "HDMI_2") && LgWebOsProtocol.ShouldTurnOff("COM.WEBOS.APP.HDMI2", "hdmi 2"), "off: TV showing Core's HDMI 2");
			foreach (string? other in new[] { "netflix", "com.webos.app.hdmi1", "com.webos.app.livetv", "youtube.leanback.v4", "", null, "com.webos.app.hdmi22" })
				Check(!LgWebOsProtocol.ShouldTurnOff(other, "HDMI_2"), $"left on: TV showing \"{other ?? "null"}\"");

			using (var withKey = JsonDocument.Parse(LgWebOsProtocol.RegisterMessage("register_1", "secret-key")))
			using (var withoutKey = JsonDocument.Parse(LgWebOsProtocol.RegisterMessage("register_2", null)))
			{
				var payload = withKey.RootElement.GetProperty("payload");
				Check(withKey.RootElement.GetProperty("type").GetString() == "register" && payload.GetProperty("client-key").GetString() == "secret-key"
					&& payload.GetProperty("pairingType").GetString() == "PROMPT", "register carries the stored key and asks for a prompt");
				var manifest = payload.GetProperty("manifest");
				Check(manifest.GetProperty("signatures")[0].GetProperty("signature").GetString()!.StartsWith("eyJhbGdvcml0aG0i", StringComparison.Ordinal)
					&& manifest.GetProperty("permissions").EnumerateArray().Any(p => p.GetString() == "CONTROL_INPUT_TV")
					&& manifest.GetProperty("permissions").EnumerateArray().Any(p => p.GetString() == "READ_RUNNING_APPS")
					&& manifest.GetProperty("signed").GetProperty("localizedAppNames").GetProperty("ko-KR").GetString() == "리모컨 앱", "register sends LG's signed manifest with input and app-status permissions");
				Check(!withoutKey.RootElement.GetProperty("payload").TryGetProperty("client-key", out _), "first pairing sends no key");
			}
			using (var input = JsonDocument.Parse(LgWebOsProtocol.SwitchInputMessage("core_1", "hdmi 2")))
				Check(input.RootElement.GetProperty("uri").GetString() == "ssap://tv/switchInput" && input.RootElement.GetProperty("payload").GetProperty("inputId").GetString() == "HDMI_2"
					&& input.RootElement.GetProperty("id").GetString() == "core_1", "switch input request");
			using (var off = JsonDocument.Parse(LgWebOsProtocol.TurnOffMessage("core_2")))
				Check(off.RootElement.GetProperty("uri").GetString() == "ssap://system/turnOff" && off.RootElement.GetProperty("type").GetString() == "request", "turn off request");
			using (var fg = JsonDocument.Parse(LgWebOsProtocol.ForegroundAppMessage("core_3")))
				Check(fg.RootElement.GetProperty("uri").GetString() == "ssap://com.webos.applicationManager/getForegroundAppInfo", "foreground app request");
			// 3.4.15: the volume and picture messages.
			using var setVolume = JsonDocument.Parse(LgWebOsProtocol.SetVolumeMessage("v1", 250));
			Check(setVolume.RootElement.GetProperty("uri").GetString() == "ssap://audio/setVolume" && setVolume.RootElement.GetProperty("payload").GetProperty("volume").GetInt32() == 100, "set volume request, clamped");
			Check(LgWebOsProtocol.SetPictureModeMessage("p1", "cinema\"x") is null && LgWebOsProtocol.SetPictureModeMessage("p1", "FilmMaker") is { } film
				&& JsonDocument.Parse(film).RootElement.GetProperty("payload").GetProperty("settings").GetProperty("pictureMode").GetString() == "filmMaker", "picture mode: only the known modes, in webOS's spelling");
			Check(LgWebOsProtocol.ParseVolume("{\"type\":\"response\",\"id\":\"a\",\"payload\":{\"returnValue\":true,\"volume\":-3}}").Volume == 0
				&& LgWebOsProtocol.ParseVolume("{\"payload\":{\"returnValue\":true,\"scenario\":\"external\"}}").Volume is null && LgWebOsProtocol.ParseVolume("nope").Volume is null, "volume replies: clamped, missing and unreadable");
			Check(LgWebOsProtocol.ParsePicture("{\"payload\":{\"settings\":{\"pictureMode\":\"game\",\"backlight\":\"60\"}}}") is { Mode: "game", Backlight: 60, OledLight: null }, "picture replies: an LCD's backlight");
			// 3.4.22 (Z6): the picture mode asked on its own, after a combined read with no mode.
			using (var single = JsonDocument.Parse(LgWebOsProtocol.GetPictureModeMessage("p2")))
				Check(single.RootElement.GetProperty("uri").GetString() == "ssap://settings/getSystemSettings"
					&& single.RootElement.GetProperty("payload").GetProperty("keys").GetArrayLength() == 1
					&& single.RootElement.GetProperty("payload").GetProperty("keys")[0].GetString() == "pictureMode", "picture mode read: the mode key alone");
			Check(LgWebOsProtocol.ParsePicture("{\"payload\":{\"returnValue\":false,\"errorText\":\"Some keys are not allowed\"}}").Mode is null, "a refused read has no mode");

			var registered = LgWebOsProtocol.ParseReply("""{"type":"registered","id":"register_0","payload":{"client-key":"abc123"}}""");
			var prompt = LgWebOsProtocol.ParseReply("""{"type":"response","id":"register_0","payload":{"pairingType":"PROMPT","returnValue":true}}""");
			var rejected = LgWebOsProtocol.ParseReply("""{"type":"error","id":"register_0","error":"403 User rejected pairing","payload":{}}""");
			var foreground = LgWebOsProtocol.ParseReply("""{"type":"response","id":"core_3","payload":{"returnValue":true,"appId":"com.webos.app.hdmi2","processId":"","windowId":""}}""");
			Check(registered.Type == "registered" && registered.ClientKey == "abc123", "registered reply yields the key");
			Check(prompt.PairingType == "PROMPT" && prompt.ReturnValue == true, "prompt reply is recognised");
			Check(rejected.Type == "error" && rejected.Error!.Contains("403"), "rejected pairing is an error");
			Check(foreground.AppId == "com.webos.app.hdmi2" && foreground.Id == "core_3", "foreground reply yields the app id");
			var power = LgWebOsProtocol.ParseReply("""{"type":"response","id":"core_4","payload":{"returnValue":true,"state":"Active Standby","processing":"Request Active Standby"}}""");
			Check(power.PowerState == "Active Standby" && LgWebOsProtocol.TvInUse(power.PowerState) == false, "power state reply: Quick Start+ standby is not in use");
			Check(LgWebOsProtocol.TvInUse("Active") == true && LgWebOsProtocol.TvInUse("Screen Off") == true && LgWebOsProtocol.TvInUse("Suspend") == false
				&& LgWebOsProtocol.TvInUse(null) is null && LgWebOsProtocol.TvInUse("Something New") is null, "power states map to in use / not in use / unknown");
			Check(LgWebOsProtocol.ParseReply("not json").Type == "invalid", "garbage replies do not throw");

			// 3.4.25 (AL1): picture writes through the settings service (the alert method of bscpylgtv's luna_request).
			using (var alert = JsonDocument.Parse(LgWebOsProtocol.LunaBrightnessMessage("a1", 140)))
			{
				JsonElement root = alert.RootElement, payload = root.GetProperty("payload");
				Check(root.GetProperty("type").GetString() == "request" && root.GetProperty("id").GetString() == "a1"
					&& root.GetProperty("uri").GetString() == "ssap://system.notifications/createAlert", "luna: brightness goes out as a createAlert request");
				Check(payload.GetProperty("message").GetString() == " " && payload.GetProperty("buttons").GetArrayLength() == 1
					&& payload.GetProperty("buttons")[0].GetProperty("label").GetString() == ""
					&& payload.GetProperty("buttons")[0].GetProperty("onClick").GetString() == "luna://com.webos.settingsservice/setSystemSettings",
					"luna: a blank message and one unlabelled button whose onClick is the settings service");
				bool same = true;
				foreach (JsonElement handler in new[] { payload.GetProperty("buttons")[0], payload.GetProperty("onclose"), payload.GetProperty("onfail") })
				{
					JsonElement parameters = handler.GetProperty("params");
					same &= parameters.GetProperty("category").GetString() == "picture" && parameters.GetProperty("settings").GetProperty("oledLight").GetInt32() == 100
						&& parameters.GetProperty("settings").EnumerateObject().Count() == 1;
				}
				Check(same && payload.GetProperty("onclose").GetProperty("uri").GetString() == "luna://com.webos.settingsservice/setSystemSettings"
					&& payload.GetProperty("onfail").GetProperty("uri").GetString() == "luna://com.webos.settingsservice/setSystemSettings",
					"luna: button, onclose and onfail carry { category: picture, settings: { oledLight } } (a number, clamped)");
			}
			using (var back = JsonDocument.Parse(LgWebOsProtocol.LunaBrightnessMessage("a2", 33, oled: false)))
				Check(back.RootElement.GetProperty("payload").GetProperty("onclose").GetProperty("params").GetProperty("settings").GetProperty("backlight").GetInt32() == 33,
					"luna: a backlight TV gets backlight");
			using (var close = JsonDocument.Parse(LgWebOsProtocol.CloseAlertMessage("a3", "alert-7")))
				Check(close.RootElement.GetProperty("uri").GetString() == "ssap://system.notifications/closeAlert"
					&& close.RootElement.GetProperty("payload").GetProperty("alertId").GetString() == "alert-7", "luna: the closeAlert follow-up names the alert createAlert answered");
			Check(LgWebOsProtocol.ParseAlertId("{\"type\":\"response\",\"id\":\"a1\",\"payload\":{\"returnValue\":true,\"alertId\":\"com.webos.service.apiadapter-1\"}}") == "com.webos.service.apiadapter-1"
				&& LgWebOsProtocol.ParseAlertId("{\"type\":\"error\",\"id\":\"a1\",\"error\":\"401 insufficient permissions\",\"payload\":{}}") is null
				&& LgWebOsProtocol.ParseAlertId("nope") is null, "luna: the alert id is read from createAlert's answer, none from a refusal");
			Check(LgWebOsProtocol.LunaPictureModeMessage("a4", "hdrGame") is { } hdrMode
				&& JsonDocument.Parse(hdrMode).RootElement.GetProperty("payload").GetProperty("onclose").GetProperty("params").GetProperty("settings").GetProperty("pictureMode").GetString() == "hdrGame"
				&& LgWebOsProtocol.LunaPictureModeMessage("a4", "x\"}") is null && LgWebOsProtocol.LunaPictureModeMessage("a4", "hdrNope") is null,
				"luna: picture mode only for a known mode or its HDR form");
			Check(LgWebOsProtocol.PictureModeFor("game", true) == "hdrGame" && LgWebOsProtocol.PictureModeFor("filmMaker", true) == "hdrFilmMaker" && LgWebOsProtocol.PictureModeFor("cinema", false) == "cinema",
				"picture mode: HDR spelling while the PC sends HDR");
			Check(LgWebOsProtocol.DisplayPictureMode("hdrGame") == "game" && LgWebOsProtocol.DisplayPictureMode("dolbyHdrCinema") == "cinema" && LgWebOsProtocol.DisplayPictureMode("hdrEffect") == "hdrEffect"
				&& LgWebOsProtocol.DisplayPictureMode("expert1") == "expert1", "picture mode: the TV's HDR modes read back as Quick Access names them");
			Check(LgWebOsProtocol.IsPermissionRefusal(LgWebOsProtocol.ParseReply("{\"type\":\"error\",\"id\":\"x\",\"error\":\"401 insufficient permissions\",\"payload\":{}}"))
				&& !LgWebOsProtocol.IsPermissionRefusal(LgWebOsProtocol.ParseReply("{\"type\":\"response\",\"id\":\"x\",\"payload\":{\"returnValue\":false,\"errorText\":\"Some keys are not allowed\"}}"))
				&& !LgWebOsProtocol.IsPermissionRefusal(LgWebOsProtocol.ParseReply("{\"type\":\"response\",\"id\":\"x\",\"payload\":{\"returnValue\":true}}")),
				"a 401 is a permission refusal; a key the TV does not know is not");

			string search = Encoding.ASCII.GetString(LgWebOsProtocol.SsdpSearchRequest());
			Check(search.StartsWith("M-SEARCH * HTTP/1.1\r\n") && search.Contains("ST: urn:lge-com:service:webos-second-screen:1\r\n") && search.EndsWith("\r\n\r\n"), "SSDP search for webOS second screen");
			var tv = LgWebOsProtocol.ParseSsdpReply("HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=1800\r\nST: urn:lge-com:service:webos-second-screen:1\r\nUSN: uuid:x::urn:lge-com:service:webos-second-screen:1\r\nDLNADeviceName.lge.com: %5BLG%5D%20webOS%20TV%20OLED55C9\r\n\r\n", "192.168.1.50");
			Check(tv is { Address: "192.168.1.50", Name: "[LG] webOS TV OLED55C9" }, "SSDP reply from a C9 is found with its name");
			Check(LgWebOsProtocol.ParseSsdpReply("HTTP/1.1 200 OK\r\nST: urn:schemas-upnp-org:device:MediaRenderer:1\r\nSERVER: Linux UPnP\r\n\r\n", "192.168.1.9") is null, "other UPnP devices are ignored");
		}
		// 3.4.25 (AL1): slider writes coalesced, one in flight plus the latest value.
		{
			var written = new List<int>();
			var release = new TaskCompletionSource();
			var writer = new LatestValueWriter<int>(async value => { lock (written) written.Add(value); if (written.Count == 1) await release.Task; return value; },
				spacing: TimeSpan.Zero);
			var first = writer.Submit(10);
			var burst = Enumerable.Range(11, 30).Select(writer.Submit).ToList();
			release.SetResult();
			int firstAnswer = await first.WaitAsync(TimeSpan.FromSeconds(5));
			int[] answers = await Task.WhenAll(burst).WaitAsync(TimeSpan.FromSeconds(5));
			Check(written.SequenceEqual(new[] { 10, 40 }), $"debounce: a drag of 31 ticks during one write sends the first and the latest only ({string.Join(",", written)})");
			Check(firstAnswer == 10 && answers.All(answer => answer == 40), "debounce: every replaced tick gets the answer of the write that carried the latest value");
			long clock = 0;
			var waits = new List<TimeSpan>();
			var spaced = new LatestValueWriter<int>(value => Task.FromResult(value), TimeSpan.FromMilliseconds(130), () => clock, wait => { waits.Add(wait); clock += (long)wait.TotalMilliseconds; return Task.CompletedTask; });
			await spaced.Submit(1);
			clock += 20;
			await spaced.Submit(2);
			Check(waits.Count == 1 && waits[0] == TimeSpan.FromMilliseconds(110), "debounce: the next write starts no sooner than 130 ms after the previous one");
			var failing = new LatestValueWriter<int>(_ => throw new InvalidOperationException("boom"), TimeSpan.Zero);
			bool threw = false;
			try { await failing.Submit(1).WaitAsync(TimeSpan.FromSeconds(5)); } catch (InvalidOperationException) { threw = true; }
			var after = new LatestValueWriter<int>(v => Task.FromResult(v), TimeSpan.Zero);
			Check(threw && await after.Submit(5).WaitAsync(TimeSpan.FromSeconds(5)) == 5, "debounce: a failed write reaches its callers and does not wedge the writer");
		}
		// TV controller against a fake TV. Budgets are generous: on Windows a refused loopback
		// connection (the fake TV has no port 3001) takes about two seconds before the fallback.
		{
			await using var fake = new FakeTv();
			var settings = new TvSettings { Enabled = true, Address = "127.0.0.1", MacAddress = "A8:23:FE:01:02:03", CoreInput = "HDMI_2" };
			var pairing = new MemoryPairing();
			var log = new List<string>();
			var controller = new TvController(() => settings, pairing, line => { lock (log) log.Add(line); }, _ => new byte[] { 1, 2, 3, 4, 5, 6 }, fake.Port);

			bool prompted = false;
			var paired = await controller.PairAsync(() => prompted = true, CancellationToken.None);
			Check(paired.Outcome == TvOutcome.Done && prompted && pairing.ClientKey == FakeTv.Key, "pairing waits for the prompt and stores the key");
			Check(paired.MacAddress is null, "a saved MAC is not replaced by the network lookup");
			settings.MacAddress = null;
			var pairedAgain = await controller.PairAsync(null, CancellationToken.None);
			Check(pairedAgain.MacAddress == "01:02:03:04:05:06", "pairing reads the MAC from the network when none is saved");
			settings.MacAddress = "A8:23:FE:01:02:03";

			fake.Foreground = "netflix";
			var keep = await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(keep.Outcome == TvOutcome.SkippedOtherInput && !fake.TurnedOff, "sleep: TV showing Netflix stays on");
			fake.Foreground = "com.webos.app.hdmi1";
			keep = await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(keep.Outcome == TvOutcome.SkippedOtherInput && !fake.TurnedOff, "sleep: TV on another HDMI stays on");
			fake.Foreground = "com.webos.app.hdmi2";
			var off = await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(off.Outcome == TvOutcome.Done && fake.TurnedOff, "sleep: TV showing Core's HDMI 2 is turned off");

			fake.TurnedOff = false; fake.Foreground = "youtube.leanback.v4"; fake.PowerState = "Active";
			var wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(wake.Outcome == TvOutcome.LeftOnInUse && fake.SwitchedTo is null, "wake: a TV already on (YouTube) is left alone");
			fake.PowerState = "Screen Off";
			wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(wake.Outcome == TvOutcome.LeftOnInUse && fake.SwitchedTo is null, "wake: a TV playing sound with its screen off is left alone");
			fake.PowerState = "Active Standby";
			wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(wake.Outcome == TvOutcome.Done && fake.SwitchedTo == "HDMI_2", "wake: a TV in standby is switched to Core's HDMI 2");
			fake.SwitchedTo = null; fake.Foreground = "youtube.leanback.v4"; fake.PowerState = null;
			wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(wake.Outcome == TvOutcome.Done && fake.SwitchedTo == "HDMI_2", "wake: an unknown power state counts as off");
			fake.PowerState = "Active Standby";
			fake.SwitchedTo = null; fake.Foreground = "com.webos.app.hdmi2";
			wake = await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(wake.Outcome == TvOutcome.Done && fake.SwitchedTo is null, "wake: no switch when the TV already shows Core");

			settings.TurnOffWithCore = false;
			fake.TurnedOff = false;
			Check((await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None)).Outcome == TvOutcome.Disabled && !fake.TurnedOff, "turn-off setting off: nothing is sent");
			settings.TurnOffWithCore = true; settings.Enabled = false;
			Check((await controller.WakeAndSwitchAsync(TimeSpan.FromSeconds(5), CancellationToken.None)).Outcome == TvOutcome.Disabled, "TV control off: wake does nothing");
			settings.Enabled = true;

			fake.AcceptKey = false;
			var stale = await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(stale.Outcome == TvOutcome.NotPaired && !fake.TurnedOff, "a key the TV no longer accepts is reported as not paired");
			fake.AcceptKey = true;

			// 3.4.15 (QUEUE-3.4.15 items 27, 28): the TV's own volume, picture mode and OLED light from Quick Access.
			var audio = await controller.GetAudioAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(audio is { Outcome: TvOutcome.Done, Volume: 12, Muted: false }, "quick access: the TV's own volume is read (webOS 5 volumeStatus)");
			fake.VolumeStatusShape = false; fake.Muted = true;
			audio = await controller.GetAudioAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(audio is { Volume: 12, Muted: true }, "quick access: the older top-level volume and muted are read too");
			audio = await controller.SetVolumeAsync(140, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(audio is { Outcome: TvOutcome.Done, Volume: 100 } && fake.Volume == 100, "quick access: volume is set (clamped to 100) and read back from the TV");
			audio = await controller.SetVolumeAsync(23, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(audio.Volume == 23 && fake.Volume == 23, "quick access: the slider drives the TV's volume");
			var picture = await controller.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Mode: "cinema", OledLight: 80 }, "quick access: picture mode and OLED light are read");
			picture = await controller.SetPictureModeAsync("GAME", TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Mode: "game" } && fake.PictureMode == "game", "quick access: Game Optimizer's picture mode is set");
			string before = fake.PictureMode;
			picture = await controller.SetPictureModeAsync("hacked\"}", TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture.Outcome == TvOutcome.Failed && fake.PictureMode == before, "quick access: an unknown picture mode is refused before the TV is asked");
			picture = await controller.SetOledLightAsync(45, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, OledLight: 45 } && fake.OledLight == "45", "quick access: OLED light is set");
			// 3.4.23 (AC12): a webOS 22+ OLED refuses "oledLight" (its pixel brightness is "backlight"): the brightness is set
			// through "backlight" instead, and that key is used first from then on.
			fake.RefuseOledLight = true;
			picture = await controller.SetOledLightAsync(30, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Backlight: 30, OledLight: null } && fake.Backlight == "30" && fake.OledLight == "45", "quick access: brightness falls back to backlight on a TV that refuses oledLight");
			int refusedBefore = fake.OledLightRefusals;
			picture = await controller.SetOledLightAsync(35, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Backlight: 35 } && fake.OledLightRefusals == refusedBefore, "quick access: the learnt brightness key is tried first");
			fake.RefuseOledLight = false;
			// 3.4.24 (AD4, tour 3.4.23: no TV brightness slider): a TV that refuses the combined read (here a backlight model
			// refusing "oledLight") still reports its brightness: the key is asked on its own.
			fake.PictureKeys = new[] { "pictureMode", "backlight" };
			fake.Backlight = "64";
			picture = await controller.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Mode: "game", Backlight: 64, OledLight: null }, "quick access: brightness read alone when the TV refuses the combined read (backlight)");
			fake.PictureKeys = new[] { "pictureMode", "oledLight" };
			picture = await controller.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, OledLight: 45, Backlight: null }, "quick access: brightness read alone when the TV refuses the combined read (oledLight)");
			fake.PictureKeys = null;
			Check(LgWebOsProtocol.GetPictureKeyMessage("p3", "pictureMode") is null && LgWebOsProtocol.GetPictureKeyMessage("p3", "backlight") is { } alone && alone.Contains("\"backlight\""), "picture replies: only a brightness key is asked alone");

			// 3.4.25 (AL1, agent.log 8 Dec): a webOS 4+ TV answers every direct picture write "401 insufficient permissions".
			// Brightness and picture mode go through the settings service (createAlert, then closeAlert at once); the 401 is
			// remembered for the pairing, so later writes go straight there.
			var c9 = new TvController(() => settings, pairing, line => { lock (log) log.Add(line); }, null, fake.Port);
			fake.Refuse401 = true;
			fake.Backlight = "50";
			int directBefore = fake.DirectWrites;
			picture = await c9.SetOledLightAsync(62, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, OledLight: 62, Path: "tv" } && fake.OledLight == "62" && fake.Backlight == "50",
				$"luna: a 401 TV takes the brightness through the settings service, as oledLight (C9) [{picture}]");
			Check(fake.Alerts == 1 && fake.ClosedAlerts == 1 && fake.OpenAlerts == 0, "luna: the alert is closed (nothing left on screen)");
			int directAfterFirst = fake.DirectWrites;
			Check(directAfterFirst - directBefore == 1, "luna: a 401 is not retried with the other key");
			picture = await c9.SetOledLightAsync(64, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, OledLight: 64 } && fake.DirectWrites == directAfterFirst && fake.Alerts == 2,
				"luna: the 401 is remembered; the next write goes straight to the settings service");
			picture = await c9.SetPictureModeAsync("cinema", TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Mode: "cinema" } && fake.PictureMode == "cinema" && fake.DirectWrites == directAfterFirst && fake.OpenAlerts == 0,
				"luna: the picture mode goes through the settings service too");
			// The slider dragged: the writes coalesce, the TV gets far fewer than the ticks, and the last value wins.
			int alertsBefore = fake.Alerts;
			var ticks = Enumerable.Range(1, 24).Select(i => c9.SetOledLightAsync(i * 4, TimeSpan.FromSeconds(10), CancellationToken.None)).ToList();
			var settled = await Task.WhenAll(ticks).WaitAsync(TimeSpan.FromSeconds(20));
			Check(fake.OledLight == "96" && settled[^1].OledLight == 96 && fake.Alerts - alertsBefore <= 4,
				$"debounce: 24 slider ticks reach the TV as {fake.Alerts - alertsBefore} writes and end on the last value");
			lock (log) Check(log.Count(line => line.Contains("401", StringComparison.Ordinal)) == 1, "luna: the 401 is logged once, not per tick");
			// HDR on: the mode in the TV's HDR spelling, shown back as Quick Access names it.
			var hdrController = new TvController(() => settings, pairing, line => { lock (log) log.Add(line); }, null, fake.Port, hdr: () => true);
			picture = await hdrController.SetPictureModeAsync("game", TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Mode: "game" } && fake.PictureMode == "hdrGame", "luna: with HDR on, Game is sent as hdrGame");
			picture = await hdrController.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture.Mode == "game", "picture read: hdrGame reads back as Game");
			fake.PictureMode = "game";
			// A TV that refuses the alert too: the slider drives Windows' SDR content brightness (HDR on) and says so.
			var sdr = new FakeSdr { Current = 30 };
			var sdrLog = new List<string>();
			var refusing = new TvController(() => settings, pairing, line => { lock (sdrLog) sdrLog.Add(line); }, null, fake.Port, sdr: sdr, brightnessSpacing: TimeSpan.Zero);
			fake.RefuseAlerts = true;
			picture = await refusing.SetOledLightAsync(70, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Path: "windows-sdr", SdrLevel: 70, OledLight: null } && sdr.Current == 70 && refusing.BrightnessPath == "windows-sdr",
				$"fallback: a TV that refuses every path hands the slider to Windows' SDR brightness [{picture}]");
			int alertsRefused = fake.Alerts;
			picture = await refusing.SetOledLightAsync(20, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Path: "windows-sdr", SdrLevel: 20 } && fake.Alerts == alertsRefused, "fallback: remembered; the TV is not asked again for this pairing");
			picture = await refusing.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Path: "windows-sdr", SdrLevel: 20 }, "fallback: the picture read reports the live path and Windows' level");
			sdr.Current = null;
			picture = await refusing.SetOledLightAsync(25, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture.Outcome == TvOutcome.Failed && picture.Path is null, "fallback: HDR off (Windows has no SDR slider): the write fails, no path is claimed");
			fake.RefuseAlerts = false;
			// The TV not answering at all: Windows' SDR brightness at once, and the TV is not waited for again on every tick.
			sdr.Current = 40;
			long now = 0;
			string address = settings.Address!;
			var awaySettings = new TvSettings { Enabled = true, Address = "127.0.0.2", MacAddress = settings.MacAddress, CoreInput = "HDMI_2" };
			var away = new TvController(() => awaySettings, pairing, _ => { }, null, fake.Port, sdr: sdr, nowMs: () => now, brightnessSpacing: TimeSpan.Zero);
			picture = await away.SetOledLightAsync(55, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Path: "windows-sdr", SdrLevel: 55 } && sdr.Current == 55, "fallback: an unreachable TV hands the slider to Windows' SDR brightness");
			var started = System.Diagnostics.Stopwatch.StartNew();
			picture = await away.SetOledLightAsync(57, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Path: "windows-sdr", SdrLevel: 57 } && started.ElapsedMilliseconds < 500, "fallback: within 15 s the unreachable TV is not waited for again");
			picture = await away.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Path: "windows-sdr", SdrLevel: 57 }, "fallback: the read reports Windows' level while the TV is away");
			awaySettings.Address = address; now += (long)TvController.TvRetryAfter.TotalMilliseconds + 1;
			picture = await away.SetOledLightAsync(48, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(picture is { Outcome: TvOutcome.Done, Path: "tv", OledLight: 48 } && fake.OledLight == "48" && sdr.Current == 57, "fallback: the TV back after 15 s takes the slider again");
			// Pairing again forgets the refusals: a new pairing may grant what the old one was refused.
			var repaired = await c9.PairAsync(null, CancellationToken.None);
			fake.Refuse401 = false;
			int directBeforeRepair = fake.DirectWrites;
			picture = await c9.SetOledLightAsync(51, TimeSpan.FromSeconds(10), CancellationToken.None);
			Check(repaired.Outcome == TvOutcome.Done && picture is { Outcome: TvOutcome.Done } && fake.DirectWrites == directBeforeRepair + 1, "pairing again: the direct write is tried again");

			pairing.Clear();
			Check((await controller.GetAudioAsync(TimeSpan.FromSeconds(5), CancellationToken.None)).Outcome == TvOutcome.NotPaired, "quick access: unpaired, the TV's volume is not asked");
			Check((await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(10), CancellationToken.None)).Outcome == TvOutcome.NotPaired, "unpaired: nothing is sent");
			settings.Address = "127.0.0.2";
			pairing.Save(FakeTv.Key, null);
			var unreachable = await controller.TurnOffIfShowingCoreAsync(TimeSpan.FromSeconds(2), CancellationToken.None);
			Check(unreachable.Outcome is TvOutcome.Unreachable, "an unreachable TV is reported, not thrown");
			lock (log) Check(log.Count > 0 && log.All(line => !line.Contains(FakeTv.Key, StringComparison.Ordinal)), "the client key never appears in the log");
		}
		await An10Tests(Check);
	}

	// 3.4.26 (AN10, Vonn 8 Dec 23:20: the alert route "succeeded" and the C9's OLED Light did not move): every write is read
	// back; a route that leaves the value where it was is failed for the pairing and the next route is tried; the route that
	// moved it is remembered; nothing moving it hands the slider to Windows' SDR brightness; the brightness test reports.
	private static async Task An10Tests(Action<bool, string> Check)
	{
		// The pointer socket only on the TV itself, never a step down from wss, only OK pressed.
		Check(LgWebOsProtocol.SafePointerSocket("wss://192.168.1.50:3001/resources/abc/netinput.pointer.sock", "192.168.1.50", true) is { Scheme: "wss" }, "AN10 pointer: the TV's own wss socket is used");
		Check(LgWebOsProtocol.SafePointerSocket("ws://192.168.1.50:3000/resources/abc/netinput.pointer.sock", "192.168.1.50", true) is null, "AN10 pointer: a secure session never steps down to ws");
		Check(LgWebOsProtocol.SafePointerSocket("ws://192.168.1.50:3000/x", "192.168.1.50", false) is not null, "AN10 pointer: ws on a plain session");
		Check(LgWebOsProtocol.SafePointerSocket("wss://10.0.0.9:3001/x", "192.168.1.50", true) is null, "AN10 pointer: another host is refused");
		Check(LgWebOsProtocol.SafePointerSocket("wss://user@192.168.1.50:3001/x", "192.168.1.50", true) is null, "AN10 pointer: user info is refused");
		Check(LgWebOsProtocol.SafePointerSocket("https://192.168.1.50:3001/x", "192.168.1.50", true) is null, "AN10 pointer: only ws/wss");
		Check(LgWebOsProtocol.ParsePointerSocketPath("{\"type\":\"response\",\"id\":\"a\",\"payload\":{\"returnValue\":true,\"socketPath\":\"wss://x/y\"}}") == "wss://x/y", "AN10 pointer: socketPath read from the reply");
		Check(LgWebOsProtocol.PointerButtonFrame("ENTER") == "type:button\nname:ENTER\n\n", "AN10 pointer: the OK frame");
		bool home = false;
		try { LgWebOsProtocol.PointerButtonFrame("HOME"); } catch (ArgumentException) { home = true; }
		Check(home, "AN10 pointer: nothing but OK is ever pressed");

		await using var fake = new FakeTv();
		var settings = new TvSettings { Enabled = true, Address = "127.0.0.1", MacAddress = "A8:23:FE:01:02:03", CoreInput = "HDMI_2" };
		var pairing = new MemoryPairing();
		pairing.Save(FakeTv.Key, null);
		var log = new List<string>();
		Func<TimeSpan, CancellationToken, Task> quick = (wait, cancellation) => Task.Delay(TimeSpan.FromMilliseconds(Math.Min(wait.TotalMilliseconds, 40)), cancellation);
		TvController Make(FakeSdr? sdr = null) => new(() => settings, pairing, line => { lock (log) log.Add(line); }, null, fake.Port, sdr: sdr, brightnessSpacing: TimeSpan.Zero, pause: quick);
		bool Logged(string text) { lock (log) return log.Any(line => line.Contains(text, StringComparison.Ordinal)); }

		// The C9 as agent.log describes it: 401 on every direct write, brightness read through "backlight", an "oledLight" the
		// settings service would take without changing the picture, and an alert that applies only when its button is pressed.
		fake.Refuse401 = true; fake.OledLightBogus = true; fake.Backlight = "50"; fake.AlertApply = FakeAlertApply.OnPress;
		var sdr = new FakeSdr { Current = 30 };
		var c9 = Make(sdr);
		var picture = await c9.SetOledLightAsync(62, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Outcome: TvOutcome.Done, Path: "tv", Backlight: 62, OledLight: null } && fake.Backlight == "62" && sdr.Current == 30,
			$"AN10: the C9's brightness moves through the pressed alert, written and read back as backlight [{picture}]");
		Check(fake.PointerPresses == 1 && fake.OpenAlerts == 0 && c9.ProvenBrightnessRoute == "alert-press", "AN10: one OK press, nothing left on screen, alert-press proven");
		Check(Logged("brightness through alert-close did not apply: before 50, after 50, wanted 62"), "AN10: the alert that did nothing is logged with its before/after values");
		Check(Logged("\"backlight\" (alert-press); read back 62"), "AN10: the proven route and key are logged");
		int alerts = fake.Alerts, direct = fake.DirectWrites, presses = fake.PointerPresses;
		picture = await c9.SetOledLightAsync(64, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Backlight: 64 } && fake.Alerts == alerts + 1 && fake.PointerPresses == presses + 1 && fake.DirectWrites == direct,
			"AN10: the proven route is remembered for the pairing: one pressed alert, no direct write");
		picture = await c9.SetOledLightAsync(64, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Outcome: TvOutcome.Done, Backlight: 64 } && fake.Alerts == alerts + 1, "AN10: the value already there: nothing is sent");
		// The picture mode on a TV whose mode read gives nothing: the route the brightness proved goes first.
		fake.ModeReadFails = true;
		alerts = fake.Alerts; presses = fake.PointerPresses;
		picture = await c9.SetPictureModeAsync("cinema", TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Outcome: TvOutcome.Done, Mode: "cinema" } && fake.PictureMode == "cinema" && fake.Alerts == alerts + 1 && fake.PointerPresses == presses + 1,
			"AN10: an unreadable picture mode goes through the proven brightness route");
		fake.ModeReadFails = false;

		// The proven route stops working (the firmware changes): every route is tried, nothing moves, Windows' SDR brightness.
		fake.AlertApply = FakeAlertApply.Never;
		picture = await c9.SetOledLightAsync(70, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Outcome: TvOutcome.Done, Path: "windows-sdr", SdrLevel: 70 } && sdr.Current == 70 && fake.Backlight == "64" && c9.BrightnessPath == "windows-sdr",
			$"AN10: alerts that never apply: the slider falls back to Windows' SDR brightness [{picture}]");
		Check(Logged("no write route moved the TV's brightness"), "AN10: the fallback is logged");
		Check(fake.OpenAlerts == 0, "AN10: no alert left on screen after the failed routes");
		alerts = fake.Alerts;
		picture = await c9.SetOledLightAsync(72, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "windows-sdr", SdrLevel: 72 } && fake.Alerts == alerts, "AN10: remembered: the TV is not asked again for this pairing");
		picture = await c9.GetPictureAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "windows-sdr", SdrLevel: 72 }, "AN10: the read names Windows' SDR path, so the slider is labelled");

		// The test action: nothing moves it.
		var report = await c9.TestBrightnessAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(report is { Outcome: TvOutcome.Done, Level: 64, ReadKey: "backlight", Working: null, Path: "windows-sdr" } && report.Steps.Count == 3
			&& report.Steps.All(step => !step.Moved) && report.Steps[0].Detail?.Contains("401") == true && fake.Backlight == "64",
			$"AN10 test: no route moves it; the report says so and names the SDR path [{string.Join("; ", report.Steps)}]");
		Check(Logged("brightness test: no route moved the TV's brightness"), "AN10 test: the verdict is logged");
		// The test action: the pressed alert moves it, and the test puts the brightness back and hands the slider back.
		fake.AlertApply = FakeAlertApply.OnPress;
		report = await c9.TestBrightnessAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		var press = report.Steps.FirstOrDefault(step => step.Route == "alert-press");
		Check(report is { Outcome: TvOutcome.Done, Working: "alert-press", Path: "tv" } && press is { Moved: true, Restored: true, Before: 64, After: 69, Key: "backlight" }
			&& !report.Steps.First(step => step.Route == "alert-close").Moved && fake.Backlight == "64",
			$"AN10 test: alert-press steps the brightness by 5 and back [{string.Join("; ", report.Steps)}]");
		Check(Logged("brightness test: alert-press (\"backlight\") moved it from 64 to 69 and back") && Logged("brightness test: alert-press works"), "AN10 test: each route and the verdict in agent.log");
		picture = await c9.SetOledLightAsync(58, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "tv", Backlight: 58 } && fake.Backlight == "58", "AN10 test: the test's verdict is the slider's route");
		// Near the top, the test steps down.
		fake.Backlight = "98";
		report = await c9.TestBrightnessAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(report.Steps.Any(step => step is { Moved: true, After: 93 }) && fake.Backlight == "98", "AN10 test: from 96 up it steps down by 5");

		// An alert whose close (after a pause, not at once) runs "onclose": alert-close is proven, no OK is pressed.
		fake.AlertApply = FakeAlertApply.OnClose; fake.Backlight = "40";
		var closing = Make();
		presses = fake.PointerPresses;
		picture = await closing.SetOledLightAsync(45, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "tv", Backlight: 45 } && closing.ProvenBrightnessRoute == "alert-close" && fake.PointerPresses == presses, "AN10: an alert applied on close proves alert-close");

		// A direct write the TV answers "true" without applying it counts as failed too.
		fake.Refuse401 = false; fake.DirectSilent = true; fake.Backlight = "40";
		var silent = Make();
		direct = fake.DirectWrites;
		picture = await silent.SetOledLightAsync(47, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "tv", Backlight: 47 } && fake.DirectWrites == direct + 2 && silent.ProvenBrightnessRoute == "alert-close",
			"AN10: a direct write that answers true but changes nothing is read back and the next route is used");
		fake.DirectSilent = false; fake.Refuse401 = true;

		// The pointer socket answered with another host's address: nothing is connected, the route fails.
		fake.AlertApply = FakeAlertApply.OnPress; fake.PointerHost = "10.9.8.7"; fake.Backlight = "40";
		var elsewhere = Make(new FakeSdr { Current = 10 });
		int connections = fake.PointerConnections;
		picture = await elsewhere.SetOledLightAsync(50, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(picture is { Path: "windows-sdr" } && fake.PointerConnections == connections && fake.Backlight == "40", "AN10 pointer: a socket address that is not the TV's is never connected");
		fake.PointerHost = null;

		// Pairing again forgets every failed route.
		var repaired = await elsewhere.PairAsync(null, CancellationToken.None);
		picture = await elsewhere.SetOledLightAsync(52, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(repaired.Outcome == TvOutcome.Done && picture is { Path: "tv", Backlight: 52 } && elsewhere.ProvenBrightnessRoute == "alert-press", "AN10: pairing again retries every route");

		// Stream mode holds the TV: the test sends nothing.
		var held = new TvController(() => settings, pairing, _ => { }, null, fake.Port, hold: () => "streaming", pause: quick);
		alerts = fake.Alerts;
		report = await held.TestBrightnessAsync(TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(report.Outcome == TvOutcome.StreamMode && report.Steps.Count == 0 && fake.Alerts == alerts, "AN10 test: Stream mode holds the TV");
		lock (log) Check(log.All(line => !line.Contains(FakeTv.Key, StringComparison.Ordinal) && !line.Contains("netinput", StringComparison.Ordinal)), "AN10: neither the key nor the socket address is logged");
	}
}

internal enum FakeAlertApply { OnClose, OnPress, Never }

internal sealed class FakeSdr : ISdrBrightness
{
	internal int? Current { get; set; }
	public int? Level() => Current;
	public bool SetLevel(int level) { if (Current is null) return false; Current = level; return true; }
}

internal sealed class MemoryPairing : ITvPairingStore
{
	public string? ClientKey { get; private set; }
	public string? CertificateSha256 { get; private set; }
	public void Save(string clientKey, string? certificateSha256) { ClientKey = clientKey; CertificateSha256 = certificateSha256; }
	public void Clear() { ClientKey = null; CertificateSha256 = null; }
}

internal sealed class FakeTv : IAsyncDisposable
{
	internal const string Key = "0123456789abcdef0123456789abcdef";
	private HttpListener _listener = new();
	private readonly CancellationTokenSource _stop = new();
	private readonly Task _loop;
	internal int Port { get; }
	internal volatile string Foreground = "com.webos.app.hdmi2";
	internal volatile bool TurnedOff;
	internal volatile string? SwitchedTo;
	internal volatile bool AcceptKey = true;
	internal volatile string? PowerState = "Active Standby";
	// 3.4.15: the TV's own volume and picture settings (webOS 5+ answers getVolume inside "volumeStatus").
	internal volatile int Volume = 12;
	internal volatile bool Muted;
	internal volatile bool VolumeStatusShape = true;
	internal volatile string PictureMode = "cinema";
	internal volatile string OledLight = "80";
	// 3.4.23 (AC12): a newer model that takes only "backlight" for its brightness.
	internal volatile bool RefuseOledLight;
	internal volatile string Backlight = "50";
	internal volatile int OledLightRefusals;
	// 3.4.24 (AD4): a TV that refuses a picture read naming a key that is not its own (the whole read, as webOS does);
	// null: every key is answered.
	internal volatile string[]? PictureKeys;
	// 3.4.25 (AL1): a webOS 4+ TV (401 on every direct picture write), its alerts (createAlert/closeAlert, whose "onclose"
	// handler the TV runs: here the settings it names are applied), and one that refuses alerts too.
	internal volatile bool Refuse401;
	internal volatile bool RefuseAlerts;
	internal int DirectWrites, Alerts, ClosedAlerts;
	private readonly System.Collections.Concurrent.ConcurrentDictionary<string, JsonObject> _alerts = new();
	// 3.4.26 (AN10): when an alert's luna call runs (closeAlert's "onclose", the button's "onClick" pressed with OK on the
	// pointer socket, or never: the C9 in agent.log 8 Dec), a C9 "oledLight" the settings service stores without effect
	// (reads of it give nothing), a direct write answered true that changes nothing, a mode read that gives nothing, and
	// the pointer socket's address (PointerHost: another host's).
	internal volatile FakeAlertApply AlertApply = FakeAlertApply.OnClose;
	internal volatile bool OledLightBogus, DirectSilent, ModeReadFails;
	internal volatile string? BogusOledLight, PointerHost;
	internal int PointerPresses, PointerConnections;
	private string? _lastAlert;
	internal int OpenAlerts => _alerts.Count;

	internal FakeTv()
	{
		for (int attempt = 0; ; attempt++)
		{
			int port = Random.Shared.Next(20000, 60000);
			// A failed Start disposes the listener on Windows, so each attempt gets a fresh one.
			if (attempt > 0) _listener = new HttpListener();
			_listener.Prefixes.Add($"http://127.0.0.1:{port}/");
			try { _listener.Start(); Port = port; break; }
			catch (HttpListenerException) when (attempt < 20) { try { _listener.Close(); } catch { } }
		}
		_loop = Task.Run(LoopAsync);
	}

	private async Task LoopAsync()
	{
		while (!_stop.IsCancellationRequested)
		{
			HttpListenerContext context;
			try { context = await _listener.GetContextAsync(); } catch { return; }
			_ = Task.Run(() => ServeAsync(context));
		}
	}

	private async Task ServeAsync(HttpListenerContext context)
	{
		if (!context.Request.IsWebSocketRequest) { context.Response.StatusCode = 400; context.Response.Close(); return; }
		WebSocket socket = (await context.AcceptWebSocketAsync(null)).WebSocket;
		var buffer = new byte[65536];
		if (context.Request.Url?.AbsolutePath == "/pointer") { await ServePointerAsync(socket, buffer); return; }
		try
		{
			while (socket.State == WebSocketState.Open)
			{
				var result = await socket.ReceiveAsync(buffer, _stop.Token);
				if (result.MessageType == WebSocketMessageType.Close) break;
				var message = JsonNode.Parse(Encoding.UTF8.GetString(buffer, 0, result.Count))!.AsObject();
				string id = message["id"]!.GetValue<string>();
				string type = message["type"]!.GetValue<string>();
				if (type == "register")
				{
					string? key = message["payload"]?["client-key"]?.GetValue<string>();
					if (key == Key && AcceptKey) { await Send(socket, new JsonObject { ["type"] = "registered", ["id"] = id, ["payload"] = new JsonObject { ["client-key"] = Key } }); continue; }
					await Send(socket, new JsonObject { ["type"] = "response", ["id"] = id, ["payload"] = new JsonObject { ["pairingType"] = "PROMPT", ["returnValue"] = true } });
					if (key is null)
					{
						await Task.Delay(150);
						await Send(socket, new JsonObject { ["type"] = "registered", ["id"] = id, ["payload"] = new JsonObject { ["client-key"] = Key } });
					}
					continue;
				}
				string uri = message["uri"]!.GetValue<string>();
				JsonObject payload = new() { ["returnValue"] = true };
				if (uri == "ssap://com.webos.service.networkinput/getPointerInputSocket") payload["socketPath"] = $"ws://{PointerHost ?? "127.0.0.1"}:{Port}/pointer";
				if (uri == "ssap://com.webos.applicationManager/getForegroundAppInfo") payload["appId"] = Foreground;
				else if (uri == "ssap://com.webos.service.tvpower/power/getPowerState")
				{
					if (PowerState is null) { await Send(socket, new JsonObject { ["type"] = "error", ["id"] = id, ["error"] = "404 no such service or method", ["payload"] = new JsonObject() }); continue; }
					payload["state"] = PowerState;
				}
				else if (uri == "ssap://system/turnOff") TurnedOff = true;
				else if (uri == "ssap://tv/switchInput") { SwitchedTo = message["payload"]!["inputId"]!.GetValue<string>(); Foreground = "com.webos.app.hdmi" + SwitchedTo[^1]; }
				else if (uri == "ssap://audio/getVolume")
				{
					if (VolumeStatusShape) payload["volumeStatus"] = new JsonObject { ["volume"] = Volume, ["muteStatus"] = Muted };
					else { payload["volume"] = Volume; payload["muted"] = Muted; }
				}
				else if (uri == "ssap://audio/setVolume") Volume = message["payload"]!["volume"]!.GetValue<int>();
				else if (uri == "ssap://settings/getSystemSettings")
				{
					string[] asked = (message["payload"]?["keys"]?.AsArray() ?? new JsonArray()).Select(node => node?.GetValue<string>() ?? "").ToArray();
					if (PictureKeys is { } own && asked.Any(key => !own.Contains(key)))
					{
						await Send(socket, new JsonObject { ["type"] = "response", ["id"] = id, ["payload"] = new JsonObject { ["returnValue"] = false, ["errorText"] = "Some keys are not allowed" } });
						continue;
					}
					var values = new JsonObject();
					foreach (string key in asked.Length > 0 ? asked : new[] { "pictureMode", "oledLight" })
						if (key == "pictureMode") { if (!ModeReadFails) values["pictureMode"] = PictureMode; }
						else if (key == "oledLight") { if (!OledLightBogus && !RefuseOledLight) values["oledLight"] = OledLight; }
						else if (key == "backlight") values["backlight"] = Backlight;
					payload["settings"] = values;
				}
				else if (uri == "ssap://system.notifications/createAlert")
				{
					if (RefuseAlerts) { await Send(socket, new JsonObject { ["type"] = "error", ["id"] = id, ["error"] = "401 insufficient permissions", ["payload"] = new JsonObject() }); continue; }
					int n = Interlocked.Increment(ref Alerts);
					string alertId = "com.webos.service.apiadapter-" + n;
					_alerts[alertId] = message["payload"]!.AsObject();
					_lastAlert = alertId;
					payload["alertId"] = alertId;
				}
				else if (uri == "ssap://system.notifications/closeAlert")
				{
					string alertId = message["payload"]!["alertId"]!.GetValue<string>();
					if (!_alerts.TryRemove(alertId, out JsonObject? alert)) { payload["returnValue"] = false; payload["errorText"] = "no such alert"; }
					else
					{
						Interlocked.Increment(ref ClosedAlerts);
						if (AlertApply == FakeAlertApply.OnClose) ApplyLuna(alert["onclose"]!["uri"]!.GetValue<string>(), alert["onclose"]!["params"]!.AsObject());
					}
				}
				else if (uri == "ssap://settings/setSystemSettings")
				{
					Interlocked.Increment(ref DirectWrites);
					if (Refuse401) { await Send(socket, new JsonObject { ["type"] = "error", ["id"] = id, ["error"] = "401 insufficient permissions", ["payload"] = new JsonObject() }); continue; }
					if (DirectSilent) { await Send(socket, new JsonObject { ["type"] = "response", ["id"] = id, ["payload"] = payload }); continue; }
					JsonObject wanted = message["payload"]!["settings"]!.AsObject();
					if (wanted["pictureMode"] is JsonNode mode) PictureMode = mode.GetValue<string>();
					if (wanted["oledLight"] is JsonNode light)
					{
						if (RefuseOledLight)
						{
							OledLightRefusals++;
							await Send(socket, new JsonObject { ["type"] = "response", ["id"] = id, ["payload"] = new JsonObject { ["returnValue"] = false, ["errorText"] = "Some keys are not allowed" } });
							continue;
						}
						OledLight = light.GetValue<string>();
					}
					if (wanted["backlight"] is JsonNode back) Backlight = back.GetValue<string>();
				}
				await Send(socket, new JsonObject { ["type"] = "response", ["id"] = id, ["payload"] = payload });
			}
		}
		catch { }
	}

	// The settings service as the alert's handler calls it.
	private void ApplyLuna(string uri, JsonObject parameters)
	{
		if (uri != "luna://com.webos.settingsservice/setSystemSettings" || parameters["category"]?.GetValue<string>() != "picture") return;
		JsonObject wanted = parameters["settings"]!.AsObject();
		string Number(JsonNode node) => node.GetValue<int>().ToString(System.Globalization.CultureInfo.InvariantCulture);
		if (wanted["pictureMode"] is JsonNode mode) PictureMode = mode.GetValue<string>();
		if (wanted["oledLight"] is JsonNode light) { if (OledLightBogus) BogusOledLight = Number(light); else OledLight = Number(light); }
		if (wanted["backlight"] is JsonNode back) Backlight = Number(back);
	}

	// The pointer input socket: OK presses the button of the alert on screen (the last one created), which runs its onClick.
	private async Task ServePointerAsync(WebSocket socket, byte[] buffer)
	{
		Interlocked.Increment(ref PointerConnections);
		try
		{
			while (socket.State == WebSocketState.Open)
			{
				var result = await socket.ReceiveAsync(buffer, _stop.Token);
				if (result.MessageType == WebSocketMessageType.Close) break;
				string frame = Encoding.UTF8.GetString(buffer, 0, result.Count);
				if (frame != "type:button\nname:ENTER\n\n") continue;
				Interlocked.Increment(ref PointerPresses);
				if (_lastAlert is { } shown && _alerts.TryRemove(shown, out JsonObject? alert) && AlertApply == FakeAlertApply.OnPress)
				{
					JsonObject button = alert["buttons"]![0]!.AsObject();
					ApplyLuna(button["onClick"]!.GetValue<string>(), button["params"]!.AsObject());
				}
			}
		}
		catch { }
	}

	private static Task Send(WebSocket socket, JsonObject message) =>
		socket.SendAsync(Encoding.UTF8.GetBytes(message.ToJsonString()), WebSocketMessageType.Text, true, CancellationToken.None);

	public async ValueTask DisposeAsync()
	{
		_stop.Cancel();
		try { _listener.Stop(); } catch { }
		try { await _loop.WaitAsync(TimeSpan.FromSeconds(2)); } catch { }
		_listener.Close();
	}
}
