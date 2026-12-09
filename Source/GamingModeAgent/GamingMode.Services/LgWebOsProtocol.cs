using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace GamingMode.Services;

// Eternal Core Mark III: the pure half of LG webOS TV control (no sockets, no Windows).
//
// The TV (an LG C9, webOS 4.5) is controlled over the network:
// - on: a Wake-on-LAN magic packet to the TV's MAC address (needs "Turn on via Wi-Fi" /
//   "Mobile TV On" and Quick Start+ on the TV);
// - input, power off and "what is on screen": LG's SSAP JSON messages over a websocket,
//   wss://<tv>:3001 (port 3000 is the unencrypted fallback older firmware still offers).
// The first connection shows a pairing prompt on the TV; accepting it with the remote
// returns a client key that later connections present.
//
// Written for Eternal Core (MIT). The message shapes are LG's public second-screen
// protocol. The signed manifest below is LG's own remote-app manifest, a data constant
// that every open client sends so the TV grants the standard permissions; the copy here
// follows LGWebOSRemote (MIT, (c) 2017 Karl Lattimer, github.com/klattimer/LGWebOSRemote).
internal static class LgWebOsProtocol
{
	internal const int SecurePort = 3001;
	internal const int PlainPort = 3000;
	internal const int WakeOnLanPort = 9;
	internal const string DefaultCoreInput = "HDMI_2";
	internal const string SwitchInputUri = "ssap://tv/switchInput";
	internal const string ForegroundAppUri = "ssap://com.webos.applicationManager/getForegroundAppInfo";
	internal const string TurnOffUri = "ssap://system/turnOff";
	internal const string PowerStateUri = "ssap://com.webos.service.tvpower/power/getPowerState";
	// Eternal Core 3.4.15 (QUEUE-3.4.15 items 27, 28): the TV's own volume, picture mode and OLED light from Quick Access.
	internal const string GetVolumeUri = "ssap://audio/getVolume";
	internal const string SetVolumeUri = "ssap://audio/setVolume";
	internal const string GetSystemSettingsUri = "ssap://settings/getSystemSettings";
	internal const string SetSystemSettingsUri = "ssap://settings/setSystemSettings";
	// The picture modes Quick Access offers (webOS names; the C9's Game, Cinema and Filmmaker modes). Anything else the TV
	// reports is shown as it is but never sent.
	internal static readonly string[] PictureModes = ["game", "cinema", "filmMaker", "standard", "vivid"];
	internal const string SsdpAddress = "239.255.255.250";
	internal const int SsdpPort = 1900;
	internal const string SsdpSearchTarget = "urn:lge-com:service:webos-second-screen:1";

	// ---------- MAC address and Wake-on-LAN ----------

	// Accepts AA:BB:CC:DD:EE:FF, AA-BB-CC-DD-EE-FF, AABB.CCDD.EEFF and AABBCCDDEEFF.
	internal static bool TryParseMac(string? text, out byte[] mac)
	{
		mac = Array.Empty<byte>();
		if (string.IsNullOrWhiteSpace(text)) return false;
		var hex = new StringBuilder(12);
		foreach (char c in text.Trim())
		{
			if (Uri.IsHexDigit(c)) hex.Append(c);
			else if (c is not (':' or '-' or '.' or ' ')) return false;
		}
		if (hex.Length != 12) return false;
		var bytes = new byte[6];
		for (int i = 0; i < 6; i++)
			bytes[i] = byte.Parse(hex.ToString(i * 2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
		// All-zero and broadcast addresses are not a TV.
		if (Array.TrueForAll(bytes, b => b == 0) || Array.TrueForAll(bytes, b => b == 0xFF)) return false;
		mac = bytes;
		return true;
	}

	internal static string FormatMac(byte[] mac)
	{
		if (mac.Length != 6) throw new ArgumentException("A MAC address has six bytes.", nameof(mac));
		return string.Join(":", Array.ConvertAll(mac, b => b.ToString("X2", CultureInfo.InvariantCulture)));
	}

	// Six 0xFF bytes followed by the MAC sixteen times: 102 bytes.
	internal static byte[] MagicPacket(byte[] mac)
	{
		if (mac.Length != 6) throw new ArgumentException("A MAC address has six bytes.", nameof(mac));
		var packet = new byte[102];
		for (int i = 0; i < 6; i++) packet[i] = 0xFF;
		for (int repeat = 0; repeat < 16; repeat++) Buffer.BlockCopy(mac, 0, packet, 6 + repeat * 6, 6);
		return packet;
	}

	// ---------- HDMI inputs ----------

	// "HDMI 2", "hdmi2", "HDMI_2", "HDMI-2" and "2" all mean HDMI_2. webOS TVs have up to four.
	internal static string? NormalizeInput(string? text)
	{
		if (string.IsNullOrWhiteSpace(text)) return null;
		string value = text.Trim().ToUpperInvariant().Replace(" ", "").Replace("-", "").Replace("_", "");
		if (value.StartsWith("HDMI", StringComparison.Ordinal)) value = value[4..];
		return value.Length == 1 && value[0] is >= '1' and <= '4' ? "HDMI_" + value : null;
	}

	internal static int InputNumber(string input) => NormalizeInput(input) is { } normalized ? normalized[^1] - '0' : 0;

	// webOS shows an HDMI input through an app whose id ends in the input number.
	internal static string InputAppId(string input)
	{
		int number = InputNumber(input);
		if (number == 0) throw new ArgumentException("Not an HDMI input.", nameof(input));
		return "com.webos.app.hdmi" + number.ToString(CultureInfo.InvariantCulture);
	}

	internal static bool ForegroundIsInput(string? foregroundAppId, string input)
	{
		if (string.IsNullOrWhiteSpace(foregroundAppId) || InputNumber(input) == 0) return false;
		return string.Equals(foregroundAppId.Trim(), InputAppId(input), StringComparison.OrdinalIgnoreCase);
	}

	// The off rule: Core turns the TV off only while the TV shows Core's input. Anything
	// else (an app, live TV, another HDMI, or an unknown answer) leaves the TV alone, so
	// Core going to sleep never cuts off something someone else is watching.
	internal static bool ShouldTurnOff(string? foregroundAppId, string coreInput) => ForegroundIsInput(foregroundAppId, coreInput);

	// ---------- SSAP messages ----------

	internal static string RegisterMessage(string id, string? clientKey)
	{
		var payload = new JsonObject
		{
			["forcePairing"] = false,
			["pairingType"] = "PROMPT",
			["manifest"] = JsonNode.Parse(Manifest),
		};
		if (!string.IsNullOrWhiteSpace(clientKey)) payload["client-key"] = clientKey;
		return new JsonObject { ["type"] = "register", ["id"] = id, ["payload"] = payload }.ToJsonString();
	}

	internal static string RequestMessage(string id, string uri, JsonObject? payload = null)
	{
		var message = new JsonObject { ["type"] = "request", ["id"] = id, ["uri"] = uri };
		if (payload is not null) message["payload"] = payload;
		return message.ToJsonString();
	}

	internal static string SwitchInputMessage(string id, string input) =>
		RequestMessage(id, SwitchInputUri, new JsonObject { ["inputId"] = NormalizeInput(input) ?? throw new ArgumentException("Not an HDMI input.", nameof(input)) });

	internal static string ForegroundAppMessage(string id) => RequestMessage(id, ForegroundAppUri);

	internal static string TurnOffMessage(string id) => RequestMessage(id, TurnOffUri);

	internal static string PowerStateMessage(string id) => RequestMessage(id, PowerStateUri);

	internal static string GetVolumeMessage(string id) => RequestMessage(id, GetVolumeUri);

	internal static string SetVolumeMessage(string id, int volume) => RequestMessage(id, SetVolumeUri, new JsonObject { ["volume"] = ClampPercent(volume) });

	internal static string GetPictureMessage(string id) =>
		RequestMessage(id, GetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["keys"] = new JsonArray("pictureMode", "oledLight", "backlight") });

	// 3.4.22 (Z6): the picture mode alone. Some webOS models refuse the whole read when one key is not theirs ("backlight" on
	// an OLED, "oledLight" on an LCD), so the mode is asked again on its own when the first read had none.
	internal static string GetPictureModeMessage(string id) =>
		RequestMessage(id, GetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["keys"] = new JsonArray("pictureMode") });

	// 3.4.24 (AD4, tour 3.4.23: Quick Access > Core showed TV volume but no TV brightness): the brightness key alone
	// ("oledLight" or "backlight"). A TV that refuses the combined read for the key that is not its own answers this one.
	internal static string? GetPictureKeyMessage(string id, string key) =>
		key is "oledLight" or "backlight" ? RequestMessage(id, GetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["keys"] = new JsonArray(key) }) : null;

	// Picture mode: only one of PictureModes. Null for anything else (the caller answers "invalid" and sends nothing).
	internal static string? SetPictureModeMessage(string id, string? mode) =>
		NormalizePictureMode(mode) is { } known ? RequestMessage(id, SetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["settings"] = new JsonObject { ["pictureMode"] = known } }) : null;

	// OLED light (an OLED's brightness; "backlight" on an LCD): 0 to 100.
	internal static string SetOledLightMessage(string id, int level, bool oled = true) =>
		RequestMessage(id, SetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["settings"] = new JsonObject { [oled ? "oledLight" : "backlight"] = ClampPercent(level).ToString(CultureInfo.InvariantCulture) } });

	// ---------- 3.4.25 (AL1): picture writes through the TV's settings service ----------
	// webOS 4 and later answer ssap://settings/setSystemSettings with "401 insufficient permissions" for any third-party
	// client, whatever the manifest asks. The open LG clients (aiopylgtv and its fork bscpylgtv, "luna_request";
	// ColorControl; LGTV Companion) reach the settings service another way: a notification alert whose button and close
	// handlers name a luna:// URI. Closing the alert at once (closeAlert with the alertId createAlert answered) runs the
	// "onclose" handler, so the TV calls luna://com.webos.settingsservice/setSystemSettings itself and nothing stays on
	// screen. The handler's answer is not passed back: success here means the alert was created and closed.
	// WRITE_NOTIFICATION_ALERT is in the signed manifest below, which createAlert needs.
	internal const string CreateAlertUri = "ssap://system.notifications/createAlert";
	internal const string CloseAlertUri = "ssap://system.notifications/closeAlert";
	internal const string LunaSetSystemSettingsUri = "luna://com.webos.settingsservice/setSystemSettings";

	// The alert payload as bscpylgtv's luna_request builds it: a blank message, one unlabelled button whose onClick is the
	// luna URI with its params, and the same call as "onclose" and "onfail". Each handler gets its own copy of params.
	internal static string LunaAlertMessage(string id, string lunaUri, JsonObject parameters)
	{
		if (!lunaUri.StartsWith("luna://", StringComparison.Ordinal)) throw new ArgumentException("Not a luna URI.", nameof(lunaUri));
		JsonNode Copy() => JsonNode.Parse(parameters.ToJsonString())!;
		var payload = new JsonObject
		{
			["message"] = " ",
			["buttons"] = new JsonArray(new JsonObject { ["label"] = "", ["onClick"] = lunaUri, ["params"] = Copy() }),
			["onclose"] = new JsonObject { ["uri"] = lunaUri, ["params"] = Copy() },
			["onfail"] = new JsonObject { ["uri"] = lunaUri, ["params"] = Copy() },
		};
		return RequestMessage(id, CreateAlertUri, payload);
	}

	internal static string CloseAlertMessage(string id, string alertId) =>
		string.IsNullOrWhiteSpace(alertId) ? throw new ArgumentException("No alert id.", nameof(alertId))
			: RequestMessage(id, CloseAlertUri, new JsonObject { ["alertId"] = alertId });

	// Brightness through the settings service: { category: "picture", settings: { oledLight | backlight: 0..100 } }. A number
	// here (bscpylgtv's set_settings sends numbers); the ssap write above keeps the string it has always sent.
	internal static string LunaBrightnessMessage(string id, int level, bool oled = true) =>
		LunaAlertMessage(id, LunaSetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["settings"] = new JsonObject { [oled ? "oledLight" : "backlight"] = ClampPercent(level) } });

	// Picture mode through the settings service, already in the TV's spelling for the signal shown (PictureModeFor). Only a
	// known mode or its HDR form is sent; anything else is null.
	internal static string? LunaPictureModeMessage(string id, string? tvMode) =>
		tvMode is { Length: > 0 and <= 40 } && NormalizePictureMode(DisplayPictureMode(tvMode)) is not null
			? LunaAlertMessage(id, LunaSetSystemSettingsUri, new JsonObject { ["category"] = "picture", ["settings"] = new JsonObject { ["pictureMode"] = tvMode } })
			: null;

	// createAlert's answer: { returnValue: true, alertId: "..." }. Null when the TV refused or sent none.
	internal static string? ParseAlertId(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			return document.RootElement.TryGetProperty("payload", out JsonElement payload) && payload.ValueKind == JsonValueKind.Object
				&& payload.TryGetProperty("alertId", out JsonElement alert) && alert.ValueKind == JsonValueKind.String && alert.GetString() is { Length: > 0 and <= 200 } id ? id : null;
		}
		catch (JsonException) { return null; }
	}

	// ---------- 3.4.26 (AN10): pressing the alert's button ----------
	// 3.4.25's alert was created and closed at once and reported success, but the C9 (agent.log 8 Dec 23:20) changed nothing
	// and showed nothing. One route the open clients describe for firmware where closeAlert does not run "onclose": leave
	// the alert up and press its only button with the remote's OK through the pointer input socket, which runs "onClick".
	// The socket's address comes from getPointerInputSocket ({ socketPath: "wss://<tv>:3001/resources/.../netinput.pointer.sock" });
	// frames on it are plain text ("type:button\nname:ENTER\n\n").
	internal const string PointerInputSocketUri = "ssap://com.webos.service.networkinput/getPointerInputSocket";

	internal static string PointerSocketMessage(string id) => RequestMessage(id, PointerInputSocketUri);

	internal static string? ParsePointerSocketPath(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			return document.RootElement.TryGetProperty("payload", out JsonElement payload) && payload.ValueKind == JsonValueKind.Object
				&& payload.TryGetProperty("socketPath", out JsonElement path) && path.ValueKind == JsonValueKind.String && path.GetString() is { Length: > 0 and <= 400 } text ? text : null;
		}
		catch (JsonException) { return null; }
	}

	// The pointer socket only on the paired TV itself: ws or wss, no user info, its host the TV's address; a secure session
	// never steps down to ws. Null for anything else (nothing is sent).
	internal static Uri? SafePointerSocket(string? path, string? tvAddress, bool secureSession)
	{
		if (string.IsNullOrWhiteSpace(path) || !IPAddress.TryParse(tvAddress?.Trim(), out IPAddress? tv)) return null;
		if (!Uri.TryCreate(path.Trim(), UriKind.Absolute, out Uri? uri)) return null;
		if (uri.Scheme != "wss" && (uri.Scheme != "ws" || secureSession)) return null;
		if (uri.UserInfo.Length > 0 || !IPAddress.TryParse(uri.Host.Trim('[', ']'), out IPAddress? host) || !host.Equals(tv)) return null;
		return uri;
	}

	// One button frame. Only OK (ENTER) is ever pressed: it is the alert's own button, nothing else.
	internal static string PointerButtonFrame(string name) =>
		name == "ENTER" ? "type:button\nname:ENTER\n\n" : throw new ArgumentException("Only ENTER is pressed.", nameof(name));

	// "401 insufficient permissions": the TV refuses the call to this client for good (not a wrong key or a busy TV).
	internal static bool IsPermissionRefusal(SsapReply reply) =>
		reply.ReturnValue != true && reply.Error is { } error && error.TrimStart().StartsWith("401", StringComparison.Ordinal);

	// While the TV shows an HDR signal its picture modes are the HDR set (hdrGame, hdrCinema, hdrFilmMaker, hdrStandard,
	// hdrVivid: bscpylgtv's set_current_picture_mode list), so the mode chosen in Quick Access is sent in that spelling.
	internal static string PictureModeFor(string knownMode, bool hdr) =>
		hdr ? "hdr" + char.ToUpperInvariant(knownMode[0]) + knownMode[1..] : knownMode;

	// The other way: the TV's mode as Quick Access names it ("hdrGame" and "dolbyHdrGame" are Game). Unknown modes unchanged.
	internal static string DisplayPictureMode(string mode)
	{
		string trimmed = mode.Trim();
		foreach (string prefix in new[] { "dolbyHdr", "hdr" })
			if (trimmed.Length > prefix.Length && trimmed.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
			{
				string rest = char.ToLowerInvariant(trimmed[prefix.Length]) + trimmed[(prefix.Length + 1)..];
				return NormalizePictureMode(rest) ?? trimmed;
			}
		return trimmed;
	}

	internal static string? NormalizePictureMode(string? mode)
	{
		if (string.IsNullOrWhiteSpace(mode)) return null;
		foreach (string known in PictureModes) if (string.Equals(known, mode.Trim(), StringComparison.OrdinalIgnoreCase)) return known;
		return null;
	}

	internal static int ClampPercent(int value) => Math.Clamp(value, 0, 100);

	// The TV's audio state from a getVolume reply: { volume, muted } at the top of the payload (webOS 4.x) or inside
	// "volumeStatus" (webOS 5 and later). Null volume when the reply holds none (a TV on an external sound system).
	internal readonly record struct TvVolume(int? Volume, bool? Muted);
	internal static TvVolume ParseVolume(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			if (!document.RootElement.TryGetProperty("payload", out JsonElement payload) || payload.ValueKind != JsonValueKind.Object) return new(null, null);
			JsonElement source = payload.TryGetProperty("volumeStatus", out JsonElement status) && status.ValueKind == JsonValueKind.Object ? status : payload;
			int? volume = source.TryGetProperty("volume", out JsonElement v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out int level) ? ClampPercent(level) : null;
			bool? muted = source.TryGetProperty("muted", out JsonElement m) && m.ValueKind is JsonValueKind.True or JsonValueKind.False ? m.GetBoolean()
				: source.TryGetProperty("muteStatus", out JsonElement ms) && ms.ValueKind is JsonValueKind.True or JsonValueKind.False ? ms.GetBoolean() : null;
			return new(volume, muted);
		}
		catch (JsonException) { return new(null, null); }
	}

	// The picture settings from a getSystemSettings reply: { settings: { pictureMode, oledLight, backlight } }.
	internal readonly record struct TvPicture(string? Mode, int? OledLight, int? Backlight);
	internal static TvPicture ParsePicture(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			if (!document.RootElement.TryGetProperty("payload", out JsonElement payload) || payload.ValueKind != JsonValueKind.Object
				|| !payload.TryGetProperty("settings", out JsonElement settings) || settings.ValueKind != JsonValueKind.Object) return new(null, null, null);
			static int? Level(JsonElement owner, string name)
			{
				if (!owner.TryGetProperty(name, out JsonElement value)) return null;
				if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int n)) return ClampPercent(n);
				if (value.ValueKind == JsonValueKind.String && int.TryParse(value.GetString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out int s)) return ClampPercent(s);
				return null;
			}
			string? mode = settings.TryGetProperty("pictureMode", out JsonElement pm) && pm.ValueKind == JsonValueKind.String ? pm.GetString() : null;
			return new(mode is { Length: > 0 and <= 40 } ? mode : null, Level(settings, "oledLight"), Level(settings, "backlight"));
		}
		catch (JsonException) { return new(null, null, null); }
	}

	// getPowerState "state": is someone using the TV? "Screen Off" (picture off, sound on)
	// and "Screen Saver" count as in use. "Active Standby" is the Quick Start+ standby,
	// where the TV still answers on the network. Anything unknown: null.
	internal static bool? TvInUse(string? powerState) => powerState?.Trim().ToLowerInvariant() switch
	{
		"active" or "screen off" or "screen saver" => true,
		"active standby" or "suspend" or "power off" => false,
		_ => null
	};

	internal readonly record struct SsapReply(string Type, string? Id, string? ClientKey, string? PairingType,
		bool? ReturnValue, string? AppId, string? Error, string? PowerState = null);

	internal static SsapReply ParseReply(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) return new("invalid", null, null, null, null, null, "not an object");
			string type = String(root, "type") ?? "";
			string? id = String(root, "id");
			string? error = String(root, "error");
			string? clientKey = null, pairing = null, appId = null, powerState = null;
			bool? ok = null;
			if (root.TryGetProperty("payload", out JsonElement payload) && payload.ValueKind == JsonValueKind.Object)
			{
				clientKey = String(payload, "client-key");
				pairing = String(payload, "pairingType");
				appId = String(payload, "appId");
				powerState = String(payload, "state");
				if (payload.TryGetProperty("returnValue", out JsonElement value) && value.ValueKind is JsonValueKind.True or JsonValueKind.False)
					ok = value.GetBoolean();
				error ??= String(payload, "errorText");
			}
			return new(type, id, clientKey, pairing, ok, appId, error, powerState);
		}
		catch (JsonException) { return new("invalid", null, null, null, null, null, "unreadable"); }
	}

	private static string? String(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

	// ---------- SSDP discovery ----------

	internal static byte[] SsdpSearchRequest() => Encoding.ASCII.GetBytes(
		"M-SEARCH * HTTP/1.1\r\n" +
		"HOST: " + SsdpAddress + ":" + SsdpPort.ToString(CultureInfo.InvariantCulture) + "\r\n" +
		"MAN: \"ssdp:discover\"\r\n" +
		"MX: 2\r\n" +
		"ST: " + SsdpSearchTarget + "\r\n\r\n");

	internal readonly record struct DiscoveredTv(string Address, string Name);

	// A webOS answer names the second-screen service, or LG/webOS in SERVER. The address is
	// the sender's; the friendly name comes from LG's DLNADeviceName header when present.
	internal static DiscoveredTv? ParseSsdpReply(string reply, string senderAddress)
	{
		if (string.IsNullOrWhiteSpace(reply) || string.IsNullOrWhiteSpace(senderAddress)) return null;
		var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
		string[] lines = reply.Replace("\r\n", "\n").Split('\n');
		if (lines.Length == 0 || !lines[0].StartsWith("HTTP/1.1 200", StringComparison.OrdinalIgnoreCase)) return null;
		foreach (string line in lines)
		{
			int colon = line.IndexOf(':');
			if (colon <= 0) continue;
			headers[line[..colon].Trim()] = line[(colon + 1)..].Trim();
		}
		bool webOs = (headers.TryGetValue("ST", out string? st) && st.Contains("webos-second-screen", StringComparison.OrdinalIgnoreCase))
			|| (headers.TryGetValue("USN", out string? usn) && usn.Contains("webos-second-screen", StringComparison.OrdinalIgnoreCase))
			|| (headers.TryGetValue("SERVER", out string? server) && server.Contains("WebOS", StringComparison.OrdinalIgnoreCase));
		if (!webOs) return null;
		string name = headers.TryGetValue("DLNADeviceName.lge.com", out string? dlna) && dlna.Length > 0
			? Uri.UnescapeDataString(dlna) : "LG webOS TV";
		return new(senderAddress, name.Length > 80 ? name[..80] : name);
	}

	// ---------- Manifest ----------

	private const string Manifest = """
	{"manifestVersion":1,"appVersion":"1.1",
	 "signed":{"created":"20140509","appId":"com.lge.test","vendorId":"com.lge",
	  "localizedAppNames":{"":"LG Remote App","ko-KR":"리모컨 앱","zxx-XX":"ЛГ Rэmotэ AПП"},
	  "localizedVendorNames":{"":"LG Electronics"},
	  "permissions":["TEST_SECURE","CONTROL_INPUT_TEXT","CONTROL_MOUSE_AND_KEYBOARD","READ_INSTALLED_APPS","READ_LGE_SDX","READ_NOTIFICATIONS","SEARCH","WRITE_SETTINGS","WRITE_NOTIFICATION_ALERT","CONTROL_POWER","READ_CURRENT_CHANNEL","READ_RUNNING_APPS","READ_UPDATE_INFO","UPDATE_FROM_REMOTE_APP","READ_LGE_TV_INPUT_EVENTS","READ_TV_CURRENT_TIME"],
	  "serial":"2f930e2d2cfe083771f68e4fe7bb07"},
	 "permissions":["LAUNCH","LAUNCH_WEBAPP","APP_TO_APP","CLOSE","TEST_OPEN","TEST_PROTECTED","CONTROL_AUDIO","CONTROL_DISPLAY","CONTROL_INPUT_JOYSTICK","CONTROL_INPUT_MEDIA_RECORDING","CONTROL_INPUT_MEDIA_PLAYBACK","CONTROL_INPUT_TV","CONTROL_POWER","READ_APP_STATUS","READ_CURRENT_CHANNEL","READ_INPUT_DEVICE_LIST","READ_NETWORK_STATE","READ_RUNNING_APPS","READ_TV_CHANNEL_LIST","WRITE_NOTIFICATION_TOAST","READ_POWER_STATE","READ_COUNTRY_INFO","READ_SETTINGS","CONTROL_TV_SCREEN","CONTROL_TV_STANBY","CONTROL_FAVORITE_GROUP","CONTROL_USER_INFO","CHECK_BLUETOOTH_DEVICE","CONTROL_BLUETOOTH","CONTROL_TIMER_INFO","STB_INTERNAL_CONNECTION","CONTROL_RECORDING","READ_RECORDING_STATE","WRITE_RECORDING_LIST","READ_RECORDING_LIST","READ_RECORDING_SCHEDULE","WRITE_RECORDING_SCHEDULE","READ_STORAGE_DEVICE_LIST","READ_TV_PROGRAM_INFO","CONTROL_BOX_CHANNEL","READ_TV_ACR_AUTH_TOKEN","READ_TV_CONTENT_STATE","READ_TV_CURRENT_TIME","ADD_LAUNCHER_CHANNEL","SET_CHANNEL_SKIP","RELEASE_CHANNEL_SKIP","CONTROL_CHANNEL_BLOCK","DELETE_SELECT_CHANNEL","CONTROL_CHANNEL_GROUP","SCAN_TV_CHANNELS","CONTROL_TV_POWER","CONTROL_WOL"],
	 "signatures":[{"signatureVersion":1,"signature":"eyJhbGdvcml0aG0iOiJSU0EtU0hBMjU2Iiwia2V5SWQiOiJ0ZXN0LXNpZ25pbmctY2VydCIsInNpZ25hdHVyZVZlcnNpb24iOjF9.hrVRgjCwXVvE2OOSpDZ58hR+59aFNwYDyjQgKk3auukd7pcegmE2CzPCa0bJ0ZsRAcKkCTJrWo5iDzNhMBWRyaMOv5zWSrthlf7G128qvIlpMT0YNY+n/FaOHE73uLrS/g7swl3/qH/BGFG2Hu4RlL48eb3lLKqTt2xKHdCs6Cd4RMfJPYnzgvI4BNrFUKsjkcu+WD4OO2A27Pq1n50cMchmcaXadJhGrOqH5YmHdOCj5NSHzJYrsW0HPlpuAx/ECMeIZYDh6RMqaFM2DXzdKX9NmmyqzJ3o/0lkk/N97gfVRLW5hA29yeAwaCViZNCP8iC9aO0q9fQojoa7NQnAtw=="}]}
	""";
}
