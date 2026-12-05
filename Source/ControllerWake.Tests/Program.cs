// Eternal Core 3.4.10 tests (Linux-runnable): wake the PC with any controller (docs/eternal/CONTROLLER-WAKE.md).
// Exit code 0 means every check passed.
using System.Text.Json;
using GamingMode.Services;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

static WakeDevice D(string id, string? parent, string? cls = null, string? service = null, string? name = null, string[]? hw = null, string[]? compat = null) =>
	new(id, parent, hw ?? new[] { id.Split('\\')[0] + "\\" + id.Split('\\')[1] }, compat ?? Array.Empty<string>(), cls, service, name);

const string Root = @"USB\ROOT_HUB30\4&1A2B3C4D&0&0";
const string Hub = @"USB\VID_05E3&PID_0610\5&2B3C4D5E&0&3";
const string Puck = @"USB\VID_28DE&PID_1304\A1B2C3D4E5";
const string PuckIf = @"USB\VID_28DE&PID_1304&MI_00\7&11111111&0&0000";
const string PuckHid = @"HID\VID_28DE&PID_1304&MI_00\8&22222222&0&0000";
const string Adapter = @"USB\VID_045E&PID_02FE\6&33333333&0&1";
const string Wired = @"USB\VID_045E&PID_0B12\3039363431313739383236";
const string WiredHid = @"HID\VID_045E&PID_0B12&IG_00\9&44444444&0&0000";
const string Radio = @"USB\VID_8087&PID_0029\5&55555555&0&10";
const string Brb = @"BTH\MS_BTHBRB\7&66666666&0&1";
const string DsLink = @"BTHENUM\{00001124-0000-1000-8000-00805F9B34FB}_VID&0002054C_PID&0CE6\8&77777777&0&A0B1C2D3E4F5_C00000000";
const string DsHid = @"HID\{00001124-0000-1000-8000-00805F9B34FB}_VID&0002054C_PID&0CE6&COL01\9&88888888&0&0000";
const string Virtual = @"HID\VID_28DE&PID_11FF&IG_00\1&99999999&0&0000";
const string Keyboard = @"USB\VID_046D&PID_C31C\6&AAAAAAAA&0&2";
const string KeyboardHid = @"HID\VID_046D&PID_C31C&MI_00\7&BBBBBBBB&0&0000";
const string Index = @"USB\VID_28DE&PID_2000\LHR-00000000";
const string Mouse = @"USB\VID_045E&PID_07B2\6&CCCCCCCC&0&4";

var tree = new List<WakeDevice>
{
	D(Root, @"PCI\VEN_1022&DEV_15B6\4&0", "USB", "USBHUB3", "USB Root Hub (USB 3.0)"),
	D(Hub, Root, "USB", "USBHUB3", "Generic SuperSpeed USB Hub", compat: new[] { @"USB\Class_09&SubClass_00&Prot_03" }),
	D(Puck, Hub, "USB", "usbccgp", "USB Composite Device"),
	D(PuckIf, Puck, "HIDClass", "HidUsb", "USB Input Device"),
	D(PuckHid, PuckIf, "HIDClass", null, "HID-compliant vendor-defined device", compat: new[] { "HID_DEVICE_UP:FF00_U:0001", "HID_DEVICE" }),
	D(Adapter, Root, "XboxComposite", "mt7612US", "Xbox Wireless Adapter for Windows"),
	D(Wired, Hub, "XnaComposite", "xboxgip", "Xbox Gaming Device"),
	D(WiredHid, Wired, "HIDClass", null, "HID-compliant game controller", compat: new[] { "HID_DEVICE_UP:0001_U:0005" }),
	D(Radio, Root, "Bluetooth", "BTHUSB", "Intel(R) Wireless Bluetooth(R)", compat: new[] { @"USB\Class_E0&SubClass_01&Prot_01" }),
	D(Brb, Radio, "System", "BthEnum", "Microsoft Bluetooth Enumerator"),
	D(DsLink, Brb, "HIDClass", "HidBth", "Bluetooth HID Device", hw: new[] { @"BTHENUM\{00001124-0000-1000-8000-00805f9b34fb}_VID&0002054c_PID&0ce6" }),
	D(DsHid, DsLink, "HIDClass", null, "Wireless Controller", hw: new[] { @"HID\{00001124-0000-1000-8000-00805f9b34fb}_VID&0002054c_PID&0ce6&Col01" }, compat: new[] { "HID_DEVICE_UP:0001_U:0005" }),
	D(Virtual, @"ROOT\VHUSB\0000", "HIDClass", null, "Steam Virtual Gamepad", compat: new[] { "HID_DEVICE_UP:0001_U:0005" }),
	D(Keyboard, Hub, "USB", "usbccgp", "USB Composite Device"),
	D(KeyboardHid, Keyboard, "HIDClass", "HidUsb", "USB Input Device", compat: new[] { "HID_DEVICE_UP:0001_U:0006" }),
	D(Index, Hub, "USB", "usbccgp", "Valve Index HMD"),
	D(Mouse, Root, "HIDClass", "HidUsb", "Microsoft mouse"),
};

// ---------- the device tree ----------
WakePlan plan = ControllerWakePlanner.Plan(tree);
var ids = plan.Candidates.Select(c => c.InstanceId).ToHashSet(StringComparer.OrdinalIgnoreCase);
Check(ids.SetEquals(new[] { Puck, PuckIf, Adapter, Wired, Radio }), "plan: the Puck (device and interface), the Xbox adapter, the wired Xbox pad and the Bluetooth radio");
Check(!ids.Contains(Hub) && !ids.Contains(Root) && plan.Hubs.Contains(Hub), "plan: hubs are never armed (Windows would wake on plug and unplug); they are reported");
Check(!ids.Contains(Keyboard) && !ids.Contains(Mouse) && !ids.Contains(Index), "plan: keyboards, Microsoft mice and Valve's VR headset are not controllers");
Check(!ids.Any(id => id.StartsWith(@"HID\", StringComparison.OrdinalIgnoreCase) || id.StartsWith(@"BTH", StringComparison.OrdinalIgnoreCase)), "plan: only USB nodes are asked for (the helper takes nothing else)");
Check(plan.Candidates.Single(c => c.InstanceId == Puck) is { Role: WakeRole.Receiver, Name: "Steam Controller Puck", Key: "28DE:1304" }, "plan: the 2026 Puck is a receiver, by VID:PID");
Check(plan.Candidates.Single(c => c.InstanceId == Adapter).Role == WakeRole.Receiver && plan.Candidates.Single(c => c.InstanceId == Radio).Role == WakeRole.BluetoothRadio, "plan: roles");
Check(plan.Paths.Count == 4, "plan: four ways to wake (Puck, adapter, wired pad, Bluetooth pad); the virtual pad is none");
Check(plan.Paths.Single(p => p.Connection == "bluetooth") is { Name: "Wireless Controller", Key: "054C:0CE6" } bt && bt.Ids.SequenceEqual(new[] { Radio }), "plan: a Bluetooth controller's way is the radio");
Check(plan.Paths.Single(p => p.Ids.Contains(Puck)) is { Connection: "receiver" } puck && puck.Ids.Contains(PuckIf), "plan: the Puck is one path with its interface");
Check(plan.Paths.Single(p => p.Ids.Contains(Wired)) is { Connection: "usb" }, "plan: the wired pad is a USB path");
Check(plan.Fingerprint == string.Join("|", ids.Select(i => i.ToUpperInvariant()).OrderBy(i => i, StringComparer.Ordinal)), "plan: the fingerprint is the sorted ids");

// The same Puck with its controller asleep (no HID collection seen as a controller) is still armed.
WakePlan alone = ControllerWakePlanner.Plan(new[] { tree[0], tree[1], tree[2], tree[3] });
Check(alone.Candidates.Select(c => c.InstanceId).ToHashSet().SetEquals(new[] { Puck, PuckIf }) && alone.Paths.Single().Connection == "receiver", "plan: a receiver is armed with no controller connected");
// The 2015 receiver, a DualSense on a cable (vendor rule), a Switch Pro pad.
WakePlan others = ControllerWakePlanner.Plan(new[]
{
	tree[0], D(@"USB\VID_28DE&PID_1142\1", Root, "HIDClass", "HidUsb", "USB Input Device"), D(@"USB\VID_054C&PID_0CE6\2", Root, "USB", "usbccgp", "USB Composite Device"),
	D(@"USB\VID_057E&PID_2009\3", Root, "HIDClass", "HidUsb", "USB Input Device"), D(@"USB\VID_2DC8&PID_3106\4", Root, "HIDClass", "HidUsb", "USB Input Device"),
});
Check(others.Paths.Count == 4 && others.Candidates.Single(c => c.Key == "28DE:1142").Role == WakeRole.Receiver && others.Candidates.Single(c => c.Key == "2DC8:3106").Name == "8BitDo controller",
	"plan: the 2015 Steam Controller receiver, Sony, Nintendo and 8BitDo by vendor");
// A Bluetooth pad with no radio in the tree is a path with nothing to arm.
WakePlan orphan = ControllerWakePlanner.Plan(new[] { tree[11] with { ParentId = null } });
Check(orphan.Candidates.Count == 0 && orphan.Paths.Count == 0, "plan: a lone HID collection with nothing above it is virtual");
Check(ControllerWakePlanner.Plan(Array.Empty<WakeDevice>()) is { Candidates.Count: 0, Paths.Count: 0 }, "plan: an empty tree");
// A loop in a broken tree ends.
WakePlan loop = ControllerWakePlanner.Plan(new[] { D(@"USB\VID_054C&PID_0CE6\A", @"USB\VID_054C&PID_0CE6\B"), D(@"USB\VID_054C&PID_0CE6\B", @"USB\VID_054C&PID_0CE6\A") });
Check(loop.Candidates.Count == 2, "plan: a parent loop does not hang");

// ---------- the request ----------
string nonce = new('a', 32);
using (JsonDocument request = JsonDocument.Parse(ControllerWakeProtocol.Request(nonce, "arm", new[] { Puck, Puck.ToLowerInvariant(), @"HID\VID_1\X", @"USB\X'; Remove-Item C:\", "USB\\A\nB", Radio })))
{
	var sent = request.RootElement.GetProperty("devices").EnumerateArray().Select(e => e.GetString()).ToList();
	Check(request.RootElement.GetProperty("op").GetString() == "controller-wake" && request.RootElement.GetProperty("mode").GetString() == "arm" && sent.SequenceEqual(new[] { Puck, Radio }),
		"request: USB ids only, no quotes or control characters, duplicates once");
}
bool refused = false;
try { ControllerWakeProtocol.Request(nonce, "delete", Array.Empty<string>()); } catch (ArgumentException) { refused = true; }
Check(refused, "request: only arm or disarm");
refused = false;
try { ControllerWakeProtocol.Request("x", "arm", Array.Empty<string>()); } catch (ArgumentException) { refused = true; }
Check(refused, "request: a nonce is 32 hex digits");
Check(ControllerWakeProtocol.Request(nonce, "arm", Enumerable.Range(0, 100).Select(i => @"USB\VID_054C&PID_0CE6\" + i)).Split(@"USB\\").Length - 1 == 64, "request: at most 64 devices");
Check(ControllerWakeProtocol.HelperOutdated("bad-request", 6) && !ControllerWakeProtocol.HelperOutdated("bad-request", 7) && !ControllerWakeProtocol.HelperOutdated("failed", 6) && !ControllerWakeProtocol.HelperOutdated("bad-request", 0),
	"request: a helper before 7 refuses the job as bad-request: outdated");

// ---------- the helper's record ----------
string Record(params (string Id, bool P, bool A)[] devices) => JsonSerializer.Serialize(new
{
	helper = 7, at = "2026-12-05T14:51:00Z", mode = "arm", programmable = 9, core = new[] { Puck, "bad id" }, lastWake = "Device -USB Composite Device\u0007", lastWakeAt = "2026-12-05T14:50:02Z",
	devices = devices.Select(d => new { id = d.Id, programmable = d.P, armed = d.A, core = d.A }).Append(new { id = "C:\\x", programmable = true, armed = true, core = true }),
});
WakeReport? report = WakeReport.Parse(Record((Puck, true, true), (PuckIf, true, true), (Adapter, false, false), (Wired, true, true), (Radio, false, false)));
Check(report is { Helper: 7, Mode: "arm", Programmable: 9 } && report.Devices.Count == 5 && report.Core.SequenceEqual(new[] { Puck }), "record: read; ids that are not USB ids are dropped");
Check(report!.LastWakeSource == "Device -USB Composite Device" && report.LastWakeAt == new DateTimeOffset(2026, 12, 5, 14, 50, 2, TimeSpan.Zero), "record: the last wake source, cleaned");
Check(WakeReport.Parse("{\"mode\":\"format\"}") is null && WakeReport.Parse("not json") is null && WakeReport.Parse(null) is null, "record: anything else is no record");
Check(WakeReport.Parse("{\"mode\":\"arm\",\"devices\":{\"id\":\"" + Puck.Replace("\\", "\\\\") + "\",\"armed\":true}}")!.Devices.Single().Armed, "record: PowerShell's one-element array (an object)");

// ---------- sleep ----------
var caps = new byte[76]; caps[5] = 1;
Check(SleepCapabilities.FromBuffer(caps) is { S3: true, ModernStandby: false, Kind: "s3" }, "sleep: S3 from SYSTEM_POWER_CAPABILITIES byte 5");
caps[5] = 0; caps[20] = 1;
Check(SleepCapabilities.FromBuffer(caps) is { ModernStandby: true, Kind: "modern-standby" } && SleepCapabilities.FromBuffer(new byte[4]) is null, "sleep: Modern Standby from AoAc (byte 20)");

// ---------- the status ----------
var s3 = new SleepCapabilities(true, false);
ControllerWakeInputs Inputs(WakeReport? r) => new() { Enabled = true, Access = ControllerWakeAccess.Helper, Sleep = s3, Plan = plan, Report = r };
ControllerWakeView view = ControllerWakePolicy.Evaluate(Inputs(report));
// The adapter: not programmable, Puck and wired pad armed: armed 2, Bluetooth listed.
Check(view.State == "armed" && view.Level == "ok" && view.Armed == 2 && view.Bluetooth.SequenceEqual(new[] { "Wireless Controller" }), "status: armed 2 (Puck, wired pad); the Bluetooth pad is named");
Check(view.Paths.Single(p => p.Name == "Xbox Wireless Adapter") is { Armed: false, Programmable: false }, "status: the adapter Windows offers no wake for is shown as such");
WakeReport notArmed = report with { Devices = report.Devices.Select(d => d.Id == Wired ? d with { Armed = false } : d).ToList() };
Check(ControllerWakePolicy.Evaluate(Inputs(notArmed)) is { State: "not-armed", Level: "attention", Fix: ControllerWakePolicy.ArmAction }, "status: a connected controller Windows could let wake the PC but doesn't: attention, Core's fix");
WakeReport none = report with { Devices = report.Devices.Select(d => d with { Programmable = false, Armed = false }).ToList() };
Check(ControllerWakePolicy.Evaluate(Inputs(none)) is { State: "bios", Level: "attention", Fix: null }, "status: S3 and no wake offered for any USB controller or receiver: the BIOS step");
Check(ControllerWakePolicy.Evaluate(Inputs(none) with { Sleep = new SleepCapabilities(false, true) }) is { State: "modern-standby", Level: "info" }, "status: Modern Standby: Windows decides, no BIOS claim");
WakePlan btOnly = ControllerWakePlanner.Plan(tree.Where(d => d.InstanceId is Root or Radio or Brb or DsLink or DsHid).ToList());
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { Plan = btOnly }) is { State: "bluetooth-only", Level: "info" }, "status: only a Bluetooth pad and the radio can't wake: the plain sentence");
WakeReport radioArmed = report with { Devices = report.Devices.Select(d => d.Id == Radio ? d with { Programmable = true, Armed = true } : d).ToList() };
Check(ControllerWakePolicy.Evaluate(Inputs(radioArmed) with { Plan = btOnly }) is { State: "armed", Armed: 1 }, "status: a radio Windows lets wake the PC counts");
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { Enabled = false }).State == "off", "status: off");
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { Access = ControllerWakeAccess.None }).State == "permission", "status: without Core's helper task");
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { HelperOutdated = true }).State == "helper-outdated", "status: an older helper");
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { Sleep = new SleepCapabilities(false, false) }).State == "no-sleep", "status: a PC with no sleep");
Check(ControllerWakePolicy.Evaluate(Inputs(null)).State == "checking" && ControllerWakePolicy.Evaluate(Inputs(null) with { LastError = "failed" }) is { State: "failed", Fix: ControllerWakePolicy.ArmAction }, "status: before the first answer; a failed run offers Try again");
Check(ControllerWakePolicy.Evaluate(Inputs(report) with { Plan = WakePlan.Empty }).State == "no-devices", "status: nothing connected");

// ---------- when to ask ----------
DateTimeOffset t = new(2026, 12, 5, 15, 0, 0, TimeSpan.Zero);
Check(!ControllerWakePolicy.Due(true, plan, report, null, null, t) && ControllerWakePolicy.Due(true, plan, report, null, t.AddSeconds(-1), t), "due: the first run waits for its time after the start");
Check(!ControllerWakePolicy.Due(true, plan, report, t.AddHours(-1), null, t) && ControllerWakePolicy.Due(true, plan, report, t.AddHours(-6), null, t), "due: every six hours");
WakePlan plugged = ControllerWakePlanner.Plan(tree.Append(D(@"USB\VID_054C&PID_0CE6\NEW", Hub, "USB", "usbccgp", "DualSense")).ToList());
Check(ControllerWakePolicy.Due(true, plugged, report, t.AddMinutes(-3), null, t) && !ControllerWakePolicy.Due(true, plugged, report, t.AddMinutes(-1), null, t), "due: a new controller or receiver (device arrival), at most every two minutes");
Check(!ControllerWakePolicy.Due(true, WakePlan.Empty, report, t.AddDays(-1), null, t), "due: nothing to arm");
Check(ControllerWakePolicy.Due(false, plan, report, null, null, t) && !ControllerWakePolicy.Due(false, plan, report, t.AddMinutes(-1), null, t), "due: off: what Core armed is undone once");

// ---------- 3.4.10: the PC clock (docs/eternal/CLOCK.md) ----------
DateTimeOffset T1 = new(2026, 12, 5, 15, 0, 0, 250, TimeSpan.Zero);
byte[] sntpRequest = Sntp.Request(T1);
Check(sntpRequest.Length == 48 && sntpRequest[0] == 0x23 && Math.Abs((Sntp.Read(sntpRequest, 40) - T1).TotalMilliseconds) < 1, "clock: an SNTP v4 client request carrying our send time");
byte[] Reply(TimeSpan pcBehind, TimeSpan rtt, byte first = 0x24, byte stratum = 2, bool echo = true)
{
	var reply = new byte[48]; reply[0] = first; reply[1] = stratum;
	if (echo) Array.Copy(sntpRequest, 40, reply, 24, 8);
	DateTimeOffset serverReceive = T1 + pcBehind + TimeSpan.FromTicks(rtt.Ticks / 2);
	Sntp.Write(reply, 32, serverReceive); Sntp.Write(reply, 40, serverReceive.AddMilliseconds(1));
	return reply;
}
TimeSpan? sntp = Sntp.Offset(Reply(TimeSpan.FromMinutes(2), TimeSpan.FromMilliseconds(40)), sntpRequest, T1.AddMilliseconds(41));
Check(sntp is { } behind && Math.Abs(behind.TotalSeconds - 120) < 0.01, "clock: SNTP offset ((T2-T1)+(T3-T4))/2: a PC 2 minutes behind reads +120 s");
Check(Sntp.Offset(Reply(TimeSpan.FromSeconds(-45), TimeSpan.FromMilliseconds(20)), sntpRequest, T1.AddMilliseconds(21)) is { } ahead && Math.Abs(ahead.TotalSeconds + 45) < 0.01, "clock: a PC 45 seconds ahead reads -45 s");
Check(Sntp.Offset(Reply(TimeSpan.Zero, TimeSpan.Zero, echo: false), sntpRequest, T1) is null, "clock: a reply that does not echo our transmit time is not ours");
Check(Sntp.Offset(Reply(TimeSpan.Zero, TimeSpan.Zero, first: 0xE4), sntpRequest, T1) is null && Sntp.Offset(Reply(TimeSpan.Zero, TimeSpan.Zero, stratum: 0), sntpRequest, T1) is null
	&& Sntp.Offset(Reply(TimeSpan.Zero, TimeSpan.Zero, first: 0x23), sntpRequest, T1) is null && Sntp.Offset(new byte[20], sntpRequest, T1) is null && Sntp.Offset(null, sntpRequest, T1) is null,
	"clock: unsynchronized (leap 3), kiss-of-death (stratum 0), not a server reply, short or no packet: no reading");
Check(Sntp.Offset(Reply(TimeSpan.Zero, TimeSpan.Zero), sntpRequest, T1.AddSeconds(11)) is null, "clock: a reply after 10 seconds is not trusted");
Check(Sntp.Read(new byte[] { 0, 0, 0, 0, 0, 0, 0, 0 }, 0).Year == 2036, "clock: NTP era 1 (after 2036) reads forward");
Check(HttpDateClock.Offset("Sat, 05 Dec 2026 15:02:00 GMT", new DateTimeOffset(2026, 12, 5, 15, 0, 0, TimeSpan.Zero), new DateTimeOffset(2026, 12, 5, 15, 0, 1, TimeSpan.Zero)) is { } date
	&& Math.Abs(date.TotalSeconds - 120) < 0.01, "clock: HTTP Date against the request's middle, plus half a second for truncation");
Check(HttpDateClock.Offset("yesterday", T1, T1) is null && HttpDateClock.Offset(null, T1, T1) is null && HttpDateClock.Offset("Sat, 05 Dec 2026 15:02:00 GMT", T1, T1.AddSeconds(12)) is null, "clock: no or bad Date header, or a slow request: no reading");
Check(PcClockPolicy.Describe(TimeSpan.FromSeconds(120)) == "2 minutes behind" && PcClockPolicy.Describe(TimeSpan.FromSeconds(-45)) == "45 seconds ahead" && PcClockPolicy.Describe(TimeSpan.FromSeconds(1)) == "1 second behind"
	&& PcClockPolicy.Describe(TimeSpan.FromHours(-3)) == "3 hours ahead" && PcClockPolicy.Describe(TimeSpan.FromDays(2)) == "2 days behind", "clock: plain words");
Check(!PcClockPolicy.Off(TimeSpan.FromSeconds(30)) && PcClockPolicy.Off(TimeSpan.FromSeconds(31)) && PcClockPolicy.Off(TimeSpan.FromSeconds(-31)) && !PcClockPolicy.Off(null), "clock: more than 30 seconds either way is off");
var good = new ClockReading(t, TimeSpan.FromSeconds(2), "sntp", null);
var off = new ClockReading(t, TimeSpan.FromSeconds(121), "https", null);
var offline = new ClockReading(t, null, "none", "sntp-unreachable; https-unreachable");
Check(PcClockPolicy.Evaluate(good, true, null) is { State: "ok", Level: "ok", OffsetSeconds: 2, Fix: null }, "clock: within 30 s: green");
Check(PcClockPolicy.Evaluate(off, true, null) is { State: "off", Level: "attention", OffsetSeconds: 121, Fix: PcClockPolicy.SyncAction }, "clock: off: attention with Sync now");
Check(PcClockPolicy.Evaluate(off, true, "clock-sync") is { State: "sync-failed", Fix: PcClockPolicy.SyncAction } && PcClockPolicy.Evaluate(off, false, null) is { State: "off-permission", Fix: null }, "clock: a failed resync keeps Sync now; without the helper, the step");
Check(PcClockPolicy.Evaluate(offline, true, null) is { State: "unknown", Level: "info" } && PcClockPolicy.Evaluate(null, true, null).State == "checking", "clock: offline is information, never a problem");
Check(PcClockPolicy.MeasureDue(null, null, t) && !PcClockPolicy.MeasureDue(good, null, t.AddMinutes(29)) && PcClockPolicy.MeasureDue(good, null, t.AddMinutes(30))
	&& PcClockPolicy.MeasureDue(offline, null, t.AddMinutes(5)) && !PcClockPolicy.MeasureDue(good, t.AddMinutes(1), t), "clock: measured every 30 minutes, offline every 5, or when asked");
Check(PcClockPolicy.SyncWanted(off, false, null, t) && !PcClockPolicy.SyncWanted(off, false, t.AddMinutes(-10), t) && PcClockPolicy.SyncWanted(off, false, t.AddMinutes(-31), t)
	&& !PcClockPolicy.SyncWanted(good, false, null, t) && PcClockPolicy.SyncWanted(good, true, t.AddMinutes(-1), t), "clock: resync when off (at most every 30 minutes) or after a start or resume");
Check(ClockSyncRecord.Parse("{\"helper\":7,\"at\":\"2026-12-05T15:00:00Z\",\"startBefore\":\"Manual\",\"server\":\"time.windows.com,0x9\",\"type\":\"NTP\",\"changed\":\"start\",\"resync\":0}")
	is { Helper: 7, StartBefore: "Manual", Resync: 0 } record && record.Changed.SequenceEqual(new[] { "start" }) && ClockSyncRecord.Parse("[]") is null, "clock: the helper's record (one-element array as a string)");

Console.WriteLine($"{passed} checks passed.");
