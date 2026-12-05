using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): wake the PC with any controller. Everything here is pure
// (Source/ControllerWake.Tests runs it on Linux): which devices of Windows' device tree let a controller wake the PC,
// what the SYSTEM helper is asked to do, how its answer is read, and the one-line status and Health row. The device
// tree and the sleep capabilities are read in ControllerWake.Windows.cs; the endpoints and the schedule are
// MarkIIIHost.ControllerWake.cs; the privileged half is the helper's "controller-wake" job (Shared/WindowsUpdateHelper.cs).
//
// What Windows documents, and what follows from it here:
// - Device Manager's "Allow this device to wake the computer" is the device's WMI GUID_POWER_DEVICE_WAKE_ENABLE block
//   (MSPower_DeviceWakeEnable); with it on, the driver sends IRP_MN_WAIT_WAKE. Only devices whose driver offers that
//   block can be armed, so the helper changes nothing else.
// - A USB leaf device armed for wake makes the USB stack arm the host controller, but not the hubs in between; a hub is
//   armed only for wake on plug and unplug. So Core arms the controller's or receiver's own USB nodes and never a hub
//   (a hub armed for wake would wake the PC when anything is plugged in or out).
// - Bluetooth: wake from S3 needs a radio that stays powered and supports remote wake (optional in the Bluetooth stack);
//   a radio without a Power Management tab is unlikely to. Core arms the radio when Windows offers wake for it, and says
//   plainly when it doesn't.

// One present device from the device tree (SetupAPI / CfgMgr32): its instance ID, its parent's, and what identifies it.
internal sealed record WakeDevice(string InstanceId, string? ParentId, IReadOnlyList<string> HardwareIds, IReadOnlyList<string> CompatibleIds, string? Class, string? Service, string? Name);

internal enum WakeRole { Controller, Receiver, BluetoothRadio }

// A device the helper is asked to arm.
internal sealed record WakeCandidate(string InstanceId, WakeRole Role, string Name, string Key);

// One way a controller can wake the PC: a USB controller, a receiver (with or without a controller connected), or a
// Bluetooth controller through the radio. Ids are the candidates that serve it (the nearest USB nodes, or the radio).
internal sealed record WakePath(string Name, string Key, string Connection, IReadOnlyList<string> Ids);

internal sealed record WakePlan(IReadOnlyList<WakeCandidate> Candidates, IReadOnlyList<WakePath> Paths, IReadOnlyList<string> Hubs)
{
	internal static readonly WakePlan Empty = new(Array.Empty<WakeCandidate>(), Array.Empty<WakePath>(), Array.Empty<string>());

	// The candidates' ids, sorted: a new controller or receiver changes it (device arrival).
	public string Fingerprint => string.Join("|", Candidates.Select(candidate => candidate.InstanceId.ToUpperInvariant()).OrderBy(id => id, StringComparer.Ordinal));
}

internal static class ControllerWakeCatalog
{
	private static readonly Regex VidPid = new(@"VID[_&](?:[0-9A-F]{4})?([0-9A-F]{4})[_&]PID[_&]([0-9A-F]{4})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

	// Receivers by VID:PID. Valve: the 2015 Steam Controller's receiver (28DE:1142) and the 2026 Steam Controller Puck
	// (28DE:1304, as Linux lists it; its controller over USB-C is 28DE:1302). Microsoft: the Xbox Wireless Adapter for
	// Windows (02E6, and 02FE for the smaller 2017 one) and the Xbox 360 wireless receiver (0719). Sony's DualShock 4 USB
	// Wireless Adaptor (0BA0). 8BitDo's receivers count by 8BitDo's vendor ID (below); their product IDs are not published.
	internal static readonly IReadOnlyDictionary<string, string> Receivers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
	{
		["28DE:1142"] = "Steam Controller receiver",
		["28DE:1304"] = "Steam Controller Puck",
		["045E:02E6"] = "Xbox Wireless Adapter",
		["045E:02FE"] = "Xbox Wireless Adapter",
		["045E:0719"] = "Xbox 360 wireless receiver",
		["054C:0BA0"] = "DualShock 4 wireless adaptor",
	};

	// Controllers over USB by VID:PID (Valve's only: other Valve hardware, such as VR headsets and their dongles, is not
	// armed). Microsoft's vendor ID also covers keyboards and mice, so Microsoft counts by these product IDs or by the Xbox
	// controller drivers (xusb22, xboxgip, dc1-controller) and classes.
	internal static readonly IReadOnlyDictionary<string, string> Controllers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
	{
		["28DE:1102"] = "Steam Controller",
		["28DE:1302"] = "Steam Controller",
		["045E:028E"] = "Xbox 360 Controller",
		["045E:02D1"] = "Xbox One Controller",
		["045E:02DD"] = "Xbox One Controller",
		["045E:02E3"] = "Xbox Elite Controller",
		["045E:02EA"] = "Xbox One Controller",
		["045E:0B00"] = "Xbox Elite Controller Series 2",
		["045E:0B12"] = "Xbox Wireless Controller",
		["045E:0B13"] = "Xbox Wireless Controller",
		["045E:0B20"] = "Xbox Wireless Controller",
		["045E:0B22"] = "Xbox Elite Controller Series 2",
	};

	// Vendors whose every USB device here is a controller or a receiver (Sony, 8BitDo, Nintendo). Valve and Microsoft
	// count only by product ID (above) or, for any vendor, by a game controller HID collection below them.
	internal static readonly IReadOnlyDictionary<string, string> ControllerVendors = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
	{
		["054C"] = "PlayStation controller",
		["2DC8"] = "8BitDo controller",
		["057E"] = "Nintendo controller",
	};

	private static readonly string[] XboxServices = { "xusb22", "xboxgip", "dc1-controller", "xinputhid" };
	private static readonly string[] XboxClasses = { "XnaComposite", "XboxComposite" };

	internal static string? Key(IEnumerable<string> ids)
	{
		foreach (string id in ids)
			if (VidPid.Match(id) is { Success: true } match)
				return (match.Groups[1].Value + ":" + match.Groups[2].Value).ToUpperInvariant();
		return null;
	}

	internal static string? Key(WakeDevice device) => Key(device.HardwareIds.Prepend(device.InstanceId));

	internal static bool IsUsb(WakeDevice device) => device.InstanceId.StartsWith(@"USB\", StringComparison.OrdinalIgnoreCase);

	// A USB hub (root hubs included): never armed (Windows would wake on plug and unplug).
	internal static bool IsHub(WakeDevice device) =>
		device.InstanceId.StartsWith(@"USB\ROOT_HUB", StringComparison.OrdinalIgnoreCase)
		|| device.Service is { } service && (service.StartsWith("usbhub", StringComparison.OrdinalIgnoreCase) || service.Equals("USBHUB3", StringComparison.OrdinalIgnoreCase))
		|| device.CompatibleIds.Any(id => id.StartsWith(@"USB\Class_09", StringComparison.OrdinalIgnoreCase));

	internal static bool IsBluetoothRadio(WakeDevice device) =>
		string.Equals(device.Class, "Bluetooth", StringComparison.OrdinalIgnoreCase) && (IsUsb(device) || device.InstanceId.StartsWith(@"PCI\", StringComparison.OrdinalIgnoreCase))
		|| device.CompatibleIds.Any(id => id.StartsWith(@"USB\Class_E0&SubClass_01&Prot_01", StringComparison.OrdinalIgnoreCase));

	// A node that is a Bluetooth link to a remote device (classic HID over BTHENUM, or Bluetooth LE).
	internal static bool IsBluetoothLink(WakeDevice device) =>
		device.InstanceId.StartsWith(@"BTHENUM\", StringComparison.OrdinalIgnoreCase)
		|| device.InstanceId.StartsWith(@"BTHLE\", StringComparison.OrdinalIgnoreCase)
		|| device.InstanceId.StartsWith(@"BTHLEDEVICE\", StringComparison.OrdinalIgnoreCase)
		|| device.InstanceId.StartsWith(@"BTHHFENUM\", StringComparison.OrdinalIgnoreCase);

	// A game controller as Windows lists it: a HID gamepad (usage page 1, usage 5), joystick (4) or multi-axis (8)
	// collection, an XInput device ("IG_" in its hardware ID), a known Valve controller, or an Xbox controller driver.
	internal static bool IsControllerNode(WakeDevice device)
	{
		if (device.CompatibleIds.Any(id => id.Contains("HID_DEVICE_UP:0001_U:0005", StringComparison.OrdinalIgnoreCase)
			|| id.Contains("HID_DEVICE_UP:0001_U:0004", StringComparison.OrdinalIgnoreCase)
			|| id.Contains("HID_DEVICE_UP:0001_U:0008", StringComparison.OrdinalIgnoreCase))) return true;
		if (device.HardwareIds.Any(id => id.Contains("&IG_", StringComparison.OrdinalIgnoreCase))) return true;
		if (device.InstanceId.StartsWith(@"HID\", StringComparison.OrdinalIgnoreCase) && Key(device) is { } key && (Controllers.ContainsKey(key) || Receivers.ContainsKey(key))) return true;
		return IsXbox(device);
	}

	internal static bool IsXbox(WakeDevice device) =>
		device.Service is { } service && XboxServices.Contains(service, StringComparer.OrdinalIgnoreCase)
		|| device.Class is { } kind && XboxClasses.Contains(kind, StringComparer.OrdinalIgnoreCase);

	// A USB node that is a controller or receiver by itself (no HID child needed: a receiver with its controller off, the
	// Xbox adapter whose controllers are not HID).
	internal static (WakeRole Role, string Name)? KnownUsb(WakeDevice device)
	{
		if (!IsUsb(device) || IsHub(device)) return null;
		string? key = Key(device);
		if (key is not null && Receivers.TryGetValue(key, out string? receiver)) return (WakeRole.Receiver, receiver);
		if (key is not null && Controllers.TryGetValue(key, out string? controller)) return (WakeRole.Controller, controller);
		if (key is not null && ControllerVendors.TryGetValue(key.Split(':')[0], out string? vendor)) return (WakeRole.Controller, vendor);
		if (IsXbox(device)) return (WakeRole.Controller, "Xbox controller");
		return null;
	}

	internal static string Clean(string? text, int max = 60)
	{
		string value = new((text ?? "").Where(character => !char.IsControl(character)).ToArray());
		value = value.Trim();
		return value.Length > max ? value[..max] : value;
	}
}

internal static class ControllerWakePlanner
{
	internal const int MaxCandidates = 64;

	internal static WakePlan Plan(IReadOnlyList<WakeDevice> tree)
	{
		var byId = new Dictionary<string, WakeDevice>(StringComparer.OrdinalIgnoreCase);
		foreach (WakeDevice device in tree) if (device.InstanceId.Length > 0) byId[device.InstanceId] = device;
		var candidates = new Dictionary<string, WakeCandidate>(StringComparer.OrdinalIgnoreCase);
		var paths = new List<WakePath>();
		var hubs = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);

		IEnumerable<WakeDevice> Ancestors(WakeDevice device)
		{
			var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { device.InstanceId };
			string? parent = device.ParentId;
			for (int depth = 0; depth < 16 && parent is not null && byId.TryGetValue(parent, out WakeDevice? up) && seen.Add(up.InstanceId); depth++)
			{
				yield return up;
				parent = up.ParentId;
			}
		}

		void Add(WakeDevice device, WakeRole role, string name)
		{
			string key = ControllerWakeCatalog.Key(device) ?? "";
			if (candidates.TryGetValue(device.InstanceId, out WakeCandidate? known))
			{
				// A receiver stays a receiver when one of its controllers also reaches it.
				if (known.Role != WakeRole.Receiver && role == WakeRole.Receiver) candidates[device.InstanceId] = known with { Role = role, Name = name };
				return;
			}
			candidates[device.InstanceId] = new WakeCandidate(device.InstanceId, role, ControllerWakeCatalog.Clean(name), key);
		}

		// 1. Every controller Windows lists: the USB nodes between it and the first hub, or the Bluetooth radio.
		foreach (WakeDevice device in tree.Where(ControllerWakeCatalog.IsControllerNode))
		{
			// The USB node of an Xbox driver is a controller itself; its own node counts as the first step of the path.
			var chain = new List<WakeDevice>();
			if (ControllerWakeCatalog.IsUsb(device)) chain.Add(device);
			chain.AddRange(Ancestors(device));
			bool bluetooth = chain.Any(ControllerWakeCatalog.IsBluetoothLink) || ControllerWakeCatalog.IsBluetoothLink(device);
			string name = ControllerWakeCatalog.Clean(device.Name) is { Length: > 0 } own ? own : "Game controller";
			string key = ControllerWakeCatalog.Key(device) ?? chain.Select(ControllerWakeCatalog.Key).FirstOrDefault(found => found is not null) ?? "";
			if (bluetooth)
			{
				WakeDevice? radio = chain.FirstOrDefault(ControllerWakeCatalog.IsBluetoothRadio);
				if (radio is null) { paths.Add(new WakePath(name, key, "bluetooth", Array.Empty<string>())); continue; }
				Add(radio, WakeRole.BluetoothRadio, ControllerWakeCatalog.Clean(radio.Name) is { Length: > 0 } radioName ? radioName : "Bluetooth radio");
				paths.Add(new WakePath(name, key, "bluetooth", new[] { radio.InstanceId }));
				continue;
			}
			var usb = new List<WakeDevice>();
			foreach (WakeDevice step in chain)
			{
				if (ControllerWakeCatalog.IsHub(step)) { hubs.Add(step.InstanceId); break; }
				if (ControllerWakeCatalog.IsUsb(step)) usb.Add(step);
			}
			// No USB node above it: a virtual controller (Steam's own, a remapper) that nothing physical can press.
			if (usb.Count == 0) continue;
			WakeDevice? receiver = usb.FirstOrDefault(step => ControllerWakeCatalog.KnownUsb(step) is { Role: WakeRole.Receiver });
			string connection = receiver is null ? "usb" : "receiver";
			foreach (WakeDevice step in usb)
				Add(step, receiver is null ? WakeRole.Controller : WakeRole.Receiver, receiver is null ? name : ControllerWakeCatalog.KnownUsb(receiver)!.Value.Name);
			string pathName = receiver is not null ? ControllerWakeCatalog.KnownUsb(receiver)!.Value.Name : name;
			paths.Add(new WakePath(pathName, receiver is not null ? ControllerWakeCatalog.Key(receiver) ?? key : key, connection, usb.Select(step => step.InstanceId).ToList()));
		}

		// 2. Receivers and USB controllers known by VID:PID, also with no controller connected (a sleeping pad's receiver).
		foreach (WakeDevice device in tree)
		{
			if (ControllerWakeCatalog.KnownUsb(device) is not { } known) continue;
			// Only the top USB node of a composite device stands for it as a path; its interfaces join that path's ids.
			if (device.ParentId is { } parentId && byId.TryGetValue(parentId, out WakeDevice? parent) && ControllerWakeCatalog.IsUsb(parent) && !ControllerWakeCatalog.IsHub(parent)
				&& ControllerWakeCatalog.Key(parent) == ControllerWakeCatalog.Key(device)) { Add(device, known.Role, known.Name); continue; }
			Add(device, known.Role, known.Name);
			var ids = new List<string> { device.InstanceId };
			ids.AddRange(tree.Where(child => string.Equals(child.ParentId, device.InstanceId, StringComparison.OrdinalIgnoreCase) && ControllerWakeCatalog.IsUsb(child) && !ControllerWakeCatalog.IsHub(child)).Select(child => child.InstanceId));
			foreach (string id in ids.Skip(1)) if (byId.TryGetValue(id, out WakeDevice? child)) Add(child, known.Role, known.Name);
			string key = ControllerWakeCatalog.Key(device) ?? "";
			if (paths.Any(path => path.Ids.Intersect(ids, StringComparer.OrdinalIgnoreCase).Any())) continue;
			paths.Add(new WakePath(known.Name, key, known.Role == WakeRole.Receiver ? "receiver" : "usb", ids));
		}

		// One path per receiver or controller node set: two controllers on one receiver are one way to wake the PC.
		var merged = new List<WakePath>();
		foreach (WakePath path in paths)
		{
			int at = merged.FindIndex(other => path.Ids.Count > 0 && other.Ids.Intersect(path.Ids, StringComparer.OrdinalIgnoreCase).Any());
			if (at < 0) { merged.Add(path); continue; }
			WakePath other = merged[at];
			// A receiver's name wins over a controller collection's.
			merged[at] = other with { Ids = other.Ids.Union(path.Ids, StringComparer.OrdinalIgnoreCase).ToList(), Name = other.Connection == "receiver" || path.Connection != "receiver" ? other.Name : path.Name, Connection = other.Connection == "receiver" || path.Connection == "receiver" ? "receiver" : other.Connection };
		}
		var list = candidates.Values.OrderBy(candidate => candidate.Role).ThenBy(candidate => candidate.InstanceId, StringComparer.OrdinalIgnoreCase).Take(MaxCandidates).ToList();
		return new WakePlan(list, merged, hubs.ToList());
	}
}

// What the helper is asked to do. Only USB device instance IDs (letters, digits and &_.#{}- after USB\), at most 64;
// the helper checks them again and changes only devices Windows lists as wake-programmable.
internal static class ControllerWakeProtocol
{
	internal const string Op = "controller-wake";
	internal const string RecordFileName = "controller-wake.json";
	// The first helper script that knows the job; an older one refuses it as bad-request.
	internal const int MinHelper = 7;
	private static readonly Regex Id = new(@"^USB\\[A-Za-z0-9&_.#{}\\-]{3,200}$", RegexOptions.CultureInvariant);

	internal static bool ValidId(string? id) => id is not null && Id.IsMatch(id);

	internal static string Request(string nonce, string mode, IEnumerable<string> ids)
	{
		if (!Regex.IsMatch(nonce, "^[0-9a-f]{32}$", RegexOptions.CultureInvariant)) throw new ArgumentException("Bad nonce.", nameof(nonce));
		if (mode is not ("arm" or "disarm")) throw new ArgumentException("Bad mode.", nameof(mode));
		var body = new Dictionary<string, object?>
		{
			["op"] = Op, ["nonce"] = nonce, ["mode"] = mode, ["devices"] = ids.Where(ValidId).Distinct(StringComparer.OrdinalIgnoreCase).Take(ControllerWakePlanner.MaxCandidates).ToArray(),
		};
		return JsonSerializer.Serialize(body);
	}

	// The helper's answer to a refused job: an older script (before MinHelper) refuses the unknown op as bad-request; the
	// task's own embedded copy (an unsigned build, which offers no signed script) refuses it as signed-only.
	internal static bool HelperOutdated(string? error, int helper) => error == "signed-only" || error == "bad-request" && helper is > 0 and < MinHelper;
}

internal sealed record WakeDeviceState(string Id, bool Programmable, bool Armed, bool Core, string? Error);

// The helper's record (%ProgramData%\Core\WindowsUpdates\controller-wake.json, readable by users): what it found and
// did on its last run, the devices it turned wake on for itself ("core", so turning the setting off undoes only those),
// how many devices on the PC Windows offers wake for at all, and the last wake source Windows logged.
internal sealed record WakeReport(int Helper, DateTimeOffset? At, string Mode, IReadOnlyList<WakeDeviceState> Devices, IReadOnlyList<string> Core, int Programmable, string? LastWakeSource, DateTimeOffset? LastWakeAt)
{
	internal static WakeReport? Parse(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) return null;
			string? text(JsonElement element, string name) => element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
			bool flag(JsonElement element, string name) => element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.True;
			int number(JsonElement element, string name) => element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int got) ? got : 0;
			IEnumerable<JsonElement> list(string name) => root.TryGetProperty(name, out JsonElement value)
				? value.ValueKind == JsonValueKind.Array ? value.EnumerateArray() : value.ValueKind is JsonValueKind.Object or JsonValueKind.String ? new[] { value } : Array.Empty<JsonElement>()
				: Array.Empty<JsonElement>();
			DateTimeOffset? when(string? value) => DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out DateTimeOffset at) ? at : null;
			string mode = text(root, "mode") ?? "";
			if (mode is not ("arm" or "disarm")) return null;
			var devices = new List<WakeDeviceState>();
			foreach (JsonElement entry in list("devices").Take(ControllerWakePlanner.MaxCandidates))
			{
				if (entry.ValueKind != JsonValueKind.Object || text(entry, "id") is not { } id || !ControllerWakeProtocol.ValidId(id)) continue;
				devices.Add(new WakeDeviceState(id, flag(entry, "programmable"), flag(entry, "armed"), flag(entry, "core"), text(entry, "error") is { Length: > 0 } error ? ControllerWakeCatalog.Clean(error, 40) : null));
			}
			var core = list("core").Where(entry => entry.ValueKind == JsonValueKind.String).Select(entry => entry.GetString()!).Where(ControllerWakeProtocol.ValidId).Take(256).ToList();
			string? source = text(root, "lastWake") is { Length: > 0 } wake ? ControllerWakeCatalog.Clean(wake, 80) : null;
			return new WakeReport(number(root, "helper"), when(text(root, "at")), mode, devices, core, Math.Max(0, number(root, "programmable")), source, when(text(root, "lastWakeAt")));
		}
		catch (JsonException) { return null; }
	}

	internal WakeDeviceState? For(string id) => Devices.FirstOrDefault(device => string.Equals(device.Id, id, StringComparison.OrdinalIgnoreCase));
}

// GetPwrCapabilities (SYSTEM_POWER_CAPABILITIES, winnt.h): SystemS3 is byte 5, AoAc (Modern Standby, S0 low power
// idle) byte 20. The same answer `powercfg /a` starts from.
internal sealed record SleepCapabilities(bool S3, bool ModernStandby)
{
	internal static SleepCapabilities? FromBuffer(byte[]? buffer) =>
		buffer is { Length: >= 21 } ? new SleepCapabilities(buffer[5] != 0, buffer[20] != 0) : null;

	public string Kind => ModernStandby ? "modern-standby" : S3 ? "s3" : "none";
}

internal enum ControllerWakeAccess { None, Helper }

internal sealed record ControllerWakeInputs
{
	public bool Enabled { get; init; } = true;
	public ControllerWakeAccess Access { get; init; }
	public bool HelperOutdated { get; init; }
	public SleepCapabilities? Sleep { get; init; }
	public WakePlan Plan { get; init; } = WakePlan.Empty;
	public WakeReport? Report { get; init; }
	public string? LastError { get; init; }
}

internal sealed record WakePathView(string Name, string Connection, bool Armed, bool Programmable);

// The one-line status (Settings > Controller) and the Health row. Level: "ok", "info" or "attention".
internal sealed record ControllerWakeView(string State, string Level, int Armed, IReadOnlyList<WakePathView> Paths, string Sleep, IReadOnlyList<string> Bluetooth)
{
	public string? Fix { get; init; }
}

internal static class ControllerWakePolicy
{
	internal const string ArmAction = "controller-wake-arm";
	internal static readonly TimeSpan RearmEvery = TimeSpan.FromHours(6);
	internal static readonly TimeSpan AfterStart = TimeSpan.FromSeconds(90);
	internal static readonly TimeSpan AfterResume = TimeSpan.FromSeconds(60);

	internal static ControllerWakeView Evaluate(ControllerWakeInputs input)
	{
		string sleep = input.Sleep?.Kind ?? "unknown";
		IReadOnlyList<WakePathView> paths = input.Plan.Paths.Select(path =>
		{
			bool armed = input.Report is { } report && path.Ids.Any(id => report.For(id) is { Armed: true });
			bool programmable = input.Report is { } read && path.Ids.Any(id => read.For(id) is { Programmable: true });
			return new WakePathView(path.Name, path.Connection, armed, programmable);
		}).ToList();
		int armedCount = paths.Count(path => path.Armed);
		var bluetooth = input.Plan.Paths.Where(path => path.Connection == "bluetooth").Select(path => path.Name).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
		ControllerWakeView View(string state, string level, string? fix = null) => new(state, level, armedCount, paths, sleep, bluetooth) { Fix = fix };

		if (!input.Enabled) return View("off", "info");
		if (input.Sleep is { S3: false, ModernStandby: false }) return View("no-sleep", "info");
		if (input.Access == ControllerWakeAccess.None) return View("permission", "info");
		if (input.HelperOutdated) return View("helper-outdated", "info");
		if (input.Plan.Paths.Count == 0) return View("no-devices", "info");
		if (input.Report is null) return View(input.LastError is null ? "checking" : "failed", input.LastError is null ? "info" : "attention", input.LastError is null ? null : ArmAction);

		var usb = paths.Where(path => path.Connection != "bluetooth").ToList();
		// A connected USB controller or receiver Windows offers wake for, but which is not armed: Core can fix it.
		if (usb.Any(path => path.Programmable && !path.Armed)) return View("not-armed", "attention", ArmAction);
		// USB controllers or receivers, and Windows offers wake for none of them.
		if (usb.Count > 0 && usb.All(path => !path.Programmable))
			// Modern Standby: the Power Management setting does not decide wake from it (Windows: input wakes the PC).
			return input.Sleep?.ModernStandby == true ? View("modern-standby", "info") : View("bios", "attention");
		if (armedCount > 0) return View("armed", "ok");
		// Only Bluetooth controllers, and the radio can't wake the PC.
		return View("bluetooth-only", "info");
	}

	// Whether the agent should ask the helper now. Device arrival (a candidate not in the last report), the setting
	// changed, a resume or a Windows update asked for it (dueAt), or six hours since the last run.
	internal static bool Due(bool enabled, WakePlan plan, WakeReport? report, DateTimeOffset? lastRun, DateTimeOffset? dueAt, DateTimeOffset now)
	{
		if (dueAt is { } at && now >= at) return true;
		if (!enabled) return report is { } last && last.Core.Count > 0 && last.Mode == "arm" && plan.Candidates.Count > 0 && lastRun is null;
		if (plan.Candidates.Count == 0) return false;
		if (lastRun is null) return false;
		if (report is null || plan.Candidates.Any(candidate => report.For(candidate.InstanceId) is null)) return now - lastRun.Value >= TimeSpan.FromMinutes(2);
		return now - lastRun.Value >= RearmEvery;
	}
}
