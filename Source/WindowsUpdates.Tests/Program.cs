// Eternal Core 3.4.5 tests (Linux-runnable): Windows updates from the TV (docs/eternal/WINDOWS-UPDATES.md) and the UI
// Tour's compact zip. Exit code 0 means every check passed.
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using GamingMode.Services;
using Playhub.Shared;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

DateTimeOffset now = new(2026, 12, 4, 21, 0, 0, TimeSpan.FromHours(-5));
const string IdA = "0b9a3b5e-1111-4c1e-9d0a-000000000001", IdB = "0b9a3b5e-1111-4c1e-9d0a-000000000002", IdC = "0b9a3b5e-1111-4c1e-9d0a-000000000003",
	IdD = "0b9a3b5e-1111-4c1e-9d0a-000000000004", IdE = "0b9a3b5e-1111-4c1e-9d0a-000000000005", IdF = "0b9a3b5e-1111-4c1e-9d0a-000000000006", IdG = "0b9a3b5e-1111-4c1e-9d0a-000000000007";

var cumulative = new WuRaw { Id = IdA, Title = "2026-11 Cumulative Update for Windows 11 Version 24H2 for x64-based Systems (KB5046617)", Categories = new[] { "Security Updates" }, MaxBytes = 812_000_000, RebootBehavior = 1 };
var defender = new WuRaw { Id = IdB, Title = "Security Intelligence Update for Microsoft Defender Antivirus - KB2267602 (Version 1.421.123.0)", Categories = new[] { "Definition Updates" }, MaxBytes = 60_000_000 };
var preview = new WuRaw { Id = IdC, Title = "2026-11 Cumulative Update Preview for Windows 11 Version 24H2 for x64-based Systems (KB5046740)", Categories = new[] { "Updates" }, BrowseOnly = true, RebootBehavior = 1 };
var nvidia = new WuRaw { Id = IdD, Type = 2, Title = "NVIDIA - Display - 32.0.15.6614", DriverClass = "Display", DriverProvider = "NVIDIA", DriverModel = "NVIDIA GeForce RTX 4080", MaxBytes = 900_000_000, Categories = new[] { "Drivers" } };
var nvAudio = new WuRaw { Id = IdE, Type = 2, Title = "NVIDIA - MEDIA - 1.4.2.6", DriverClass = "MEDIA", DriverProvider = "NVIDIA", Categories = new[] { "Drivers" } };
var feature = new WuRaw { Id = IdF, Title = "Windows 11, version 25H2", Categories = new[] { "Upgrades" }, MaxBytes = 4_000_000_000 };
var amdNoClass = new WuRaw { Id = IdG, Type = 2, Title = "Advanced Micro Devices, Inc. - Display - 31.0.21023.2010", DriverManufacturer = "Advanced Micro Devices, Inc." };

// ---------- classification ----------
Check(WindowsUpdateClassifier.Kind(cumulative) == WuKind.Windows && WindowsUpdateClassifier.Category(cumulative) == "security", "classify: monthly cumulative is a Windows security update");
Check(WindowsUpdateClassifier.Category(defender) == "definitions", "classify: Defender definitions");
Check(WindowsUpdateClassifier.Category(preview) == "optional", "classify: preview / browse-only is optional");
Check(WindowsUpdateClassifier.Category(feature) == "feature", "classify: an upgrade is a feature update");
Check(WindowsUpdateClassifier.Kind(nvidia) == WuKind.GraphicsDriver && WindowsUpdateClassifier.Category(nvidia) == "graphics", "classify: Display class is the graphics driver");
Check(WindowsUpdateClassifier.Kind(nvAudio) == WuKind.Driver, "classify: NVIDIA HD Audio is another driver, not graphics");
Check(WindowsUpdateClassifier.Kind(amdNoClass) == WuKind.GraphicsDriver, "classify: no class, Display title from a graphics vendor");
Check(WindowsUpdateClassifier.Kind(new WuRaw { Id = IdG, Type = 2, Title = "Contoso - Display - 1.0" }) == WuKind.Driver, "classify: Display title from an unknown vendor stays another driver");
Check(WindowsUpdateClassifier.PlainTitle(cumulative.Title) == "Cumulative Update for Windows 11 Version 24H2", "title: month, KB and architecture removed");
Check(WindowsUpdateClassifier.Month(cumulative.Title) == "2026-11" && WindowsUpdateClassifier.Month("2026-13 Thing") is null && WindowsUpdateClassifier.Month(nvidia.Title) is null, "title: month read");
Check(WindowsUpdateClassifier.Kb(cumulative) == "KB5046617" && WindowsUpdateClassifier.Kb(cumulative with { Kbs = new[] { "5046618" } }) == "KB5046618", "title: KB from the list first, else the title");
Check(WindowsUpdateClassifier.DriverParts(nvidia) == ("NVIDIA", "32.0.15.6614") && WindowsUpdateClassifier.DriverParts(amdNoClass).Provider == "Advanced Micro Devices, Inc.", "driver: provider and version");
Check(WindowsUpdateClassifier.Clean("a\u0007b\n  c", 120) == "a b c" && WindowsUpdateClassifier.Clean(new string('x', 200), 10).Length == 10, "title: control characters and length");

IReadOnlyList<WuItem> items = WindowsUpdateClassifier.Items(new[] { nvidia, feature, nvAudio, preview, defender, cumulative, cumulative,
	new WuRaw { Id = "not-a-guid", Title = "x" }, new WuRaw { Id = IdG.Replace('7', '8'), Title = "Installed", Installed = true } });
Check(items.Count == 6, "items: duplicates, bad ids and installed updates left out");
Check(items.Select(item => item.Id).SequenceEqual(new[] { IdA, IdB, IdC, IdF, IdE, IdD }), "items: Windows first (security, Defender, optional, feature), then drivers, graphics last");
Check(items[0].Restart && items[0].Bytes == 812_000_000 && !items[1].Restart, "items: restart and size carried");
Check(WindowsUpdateClassifier.InAll(items[0]) && WindowsUpdateClassifier.InAll(items[1]) && !WindowsUpdateClassifier.InAll(items[2]) && !WindowsUpdateClassifier.InAll(items[3]) && !items.Where(item => item.Kind != WuKind.Windows).Any(WindowsUpdateClassifier.InAll),
	"install all: security, quality and Defender only; never optional, feature or a driver");

// ---------- what may be pressed, and the plan ----------
WuItem graphics = items.Single(item => item.Kind == WuKind.GraphicsDriver), other = items.Single(item => item.Kind == WuKind.Driver);
Check(!WindowsUpdateRules.CanInstall(graphics, WuAccess.WindowsOnly) && !WindowsUpdateRules.CanInstall(other, WuAccess.WindowsOnly) && WindowsUpdateRules.CanInstall(items[0], WuAccess.WindowsOnly), "access: without the task only Windows' own set");
Check(WindowsUpdateRules.CanInstall(graphics, WuAccess.Helper) && WindowsUpdateRules.CanInstall(items[3], WuAccess.Agent), "access: with the task, everything");
var plan = WindowsUpdateRules.Plan(items, all: true, id: null, WuAccess.Helper);
Check(plan.Error is null && plan.Steps.Count == 1 && plan.Steps[0].Op == "install" && plan.Steps[0].Ids.SequenceEqual(new[] { IdA, IdB }) && !plan.Steps[0].RestorePoint, "plan: install all is one step of the Windows updates");
plan = WindowsUpdateRules.Plan(items, all: true, id: null, WuAccess.WindowsOnly);
Check(plan.Steps.Single().Op == "windows", "plan: without the task, Windows' own service");
plan = WindowsUpdateRules.Plan(items, all: false, id: IdD, WuAccess.Helper);
Check(plan.Steps.Single() is { Op: "install", RestorePoint: true, Kind: WuKind.GraphicsDriver } && plan.Steps[0].Ids.SequenceEqual(new[] { IdD }), "plan: the graphics driver alone, restore point first");
plan = WindowsUpdateRules.Plan(items, all: false, id: IdE, WuAccess.Agent);
Check(plan.Steps.Single() is { RestorePoint: false, Kind: WuKind.Driver } && plan.Steps[0].Ids.Count == 1, "plan: another driver, one at a time, no restore point");
Check(WindowsUpdateRules.Plan(items, false, IdD, WuAccess.WindowsOnly).Error == "needs-permission", "plan: a driver without the task is refused");
Check(WindowsUpdateRules.Plan(items, false, "0b9a3b5e-1111-4c1e-9d0a-0000000000ff", WuAccess.Helper).Error == "changed", "plan: an update no longer listed");
Check(WindowsUpdateRules.Plan(items.Where(item => item.Kind != WuKind.Windows).ToList(), true, null, WuAccess.Helper).Error == "nothing", "plan: install all with nothing to install");

// ---------- never during a game ----------
Check(WindowsUpdateRules.Blocked(gameRunning: true, streaming: false, busy: false) == "game-running", "gate: a game blocks every start");
Check(WindowsUpdateRules.Blocked(false, true, false) == "streaming" && WindowsUpdateRules.Blocked(false, false, true) == "busy" && WindowsUpdateRules.Blocked(false, false, false) is null, "gate: streaming, busy, free");

// ---------- the job ----------
var steps = new[] { new WuStep("install", new[] { IdA, IdB }, false, WuKind.Windows), new WuStep("install", new[] { IdE }, false, WuKind.Driver) };
WuJob job = WindowsUpdateMachine.Start(steps, now);
Check(job is { Stage: "working", Index: 0, Active: true } && job.Step == steps[0], "job: starts working on step one");
Check(WindowsUpdateMachine.Start(Array.Empty<WuStep>(), now) is { Stage: "failed", Error: "nothing" }, "job: nothing to do");
job = WindowsUpdateMachine.BetweenSteps(job, gameRunning: true);
Check(job.Stage == "paused" && job.Active, "job: a game pauses the next step");
job = WindowsUpdateMachine.BetweenSteps(job, gameRunning: false);
Check(job.Stage == "working", "job: the game ended, it goes on");
job = WindowsUpdateMachine.Progress(job, 0.5, IdA);
Check(Math.Abs(job.Progress - 0.25) < 1e-9 && job.Current == IdA, "job: progress across steps");
job = WindowsUpdateMachine.StepDone(job, new WuStepOutcome(true, true, new[] { IdA, IdB }, Array.Empty<string>(), null), now);
Check(job is { Stage: "working", Index: 1, Restart: true } && job.Installed.Count == 2, "job: step one done, restart remembered");
job = WindowsUpdateMachine.StepDone(job, new WuStepOutcome(true, false, new[] { IdE }, Array.Empty<string>(), null), now);
Check(job is { Stage: "restart", Active: false, Progress: 1 } && job.Installed.Count == 3, "job: done, restart needed");
WuJob failing = WindowsUpdateMachine.StepDone(WindowsUpdateMachine.Start(steps, now), new WuStepOutcome(false, false, Array.Empty<string>(), new[] { IdA }, "offline"), now);
Check(failing is { Stage: "failed", Error: "offline", Active: false } && failing.Failed.Single() == IdA, "job: a failed step stops the job with one code");
Check(WindowsUpdateMachine.StepDone(failing, new WuStepOutcome(true, false, Array.Empty<string>(), Array.Empty<string>(), null), now) == failing, "job: a finished job does not move");
Check(WindowsUpdateMachine.StepDone(WindowsUpdateMachine.Start(steps.Take(1).ToList(), now), new WuStepOutcome(true, false, new[] { IdA }, Array.Empty<string>(), null), now).Stage == "done", "job: done without restart");

// ---------- error codes ----------
Check(WindowsUpdateRules.ErrorCode(unchecked((int)0x80240044)) == "needs-permission" && WindowsUpdateRules.ErrorCode(unchecked((int)0x80072EE7)) == "offline"
	&& WindowsUpdateRules.ErrorCode(unchecked((int)0x80070070)) == "disk-full" && WindowsUpdateRules.ErrorCode(12345) == "failed", "errors: HRESULTs to one code each");

// ---------- the helper's protocol ----------
string nonce = WindowsUpdateHelperProtocol.NewNonce();
using (JsonDocument request = JsonDocument.Parse(WindowsUpdateHelperProtocol.Request("install", new[] { IdD, "junk", IdA }, nonce, restorePoint: true)))
{
	Check(request.RootElement.GetProperty("op").GetString() == "install" && request.RootElement.GetProperty("nonce").GetString() == nonce
		&& request.RootElement.GetProperty("ids").GetArrayLength() == 2 && request.RootElement.GetProperty("restorePoint").GetBoolean(), "protocol: request carries only GUIDs and the nonce");
}
bool threw = false;
try { WindowsUpdateHelperProtocol.Request("run", Array.Empty<string>(), nonce); } catch (ArgumentException) { threw = true; }
Check(threw, "protocol: unknown operations refused");
Check(WindowsUpdateHelperProtocol.Provider("NVIDIA") == "NVIDIA" && WindowsUpdateHelperProtocol.Provider("Advanced Micro Devices, Inc.") is not null && WindowsUpdateHelperProtocol.Provider("x'; rm") is null && WindowsUpdateHelperProtocol.Provider("") is null, "protocol: rollback provider names checked");
string done = $$"""{"helper":1,"nonce":"{{nonce}}","op":"install","stage":"done","progress":1,"current":"","results":[{"id":"{{IdA}}","code":2,"hresult":0},{"id":"{{IdB}}","code":4,"hresult":-2145124284}],"restart":true,"error":""}""";
WuHelperStatus? status = WindowsUpdateHelperProtocol.Parse(done, nonce);
Check(status is { Stage: "done", Restart: true, Helper: 1 } && status.Results.Count == 2 && status.Current is null && status.Error is null, "protocol: status read");
Check(WindowsUpdateHelperProtocol.Parse(done, WindowsUpdateHelperProtocol.NewNonce()) is null, "protocol: another request's status is ignored");
Check(WindowsUpdateHelperProtocol.Parse("""{"nonce":"","stage":"failed","error":"bad-request"}""", nonce) is { Error: "bad-request" }, "protocol: an unreadable request's failure counts");
Check(WindowsUpdateHelperProtocol.Parse("""{"nonce":"","stage":"running"}""", nonce) is null && WindowsUpdateHelperProtocol.Parse("nope", nonce) is null, "protocol: junk ignored");
WuStepOutcome outcome = WindowsUpdateMachine.Outcome(status!);
Check(!outcome.Ok && outcome.Error == "needs-permission" && outcome.Installed.Single() == IdA && outcome.Failed.Single() == IdB && outcome.Restart, "outcome: one installed, one refused by Windows");
Check(WindowsUpdateMachine.Outcome(WindowsUpdateHelperProtocol.Parse(done.Replace("\"code\":4", "\"code\":2"), nonce)!).Ok, "outcome: all installed");
Check(WindowsUpdateMachine.Outcome(new WuHelperStatus(nonce, "install", "failed", 0, null, Array.Empty<WuHelperResult>(), false, "restore-point", 1)).Error == "restore-point", "outcome: no restore point, nothing installed");
// PowerShell's ConvertTo-Json writes a one-element array as an object.
Check(WindowsUpdateHelperProtocol.Parse("{\"nonce\":\"" + nonce + "\",\"stage\":\"done\",\"results\":{\"id\":\"" + IdA + "\",\"code\":2}}", nonce)!.Results.Count == 1, "protocol: a single result as an object");

// ---------- restart ----------
Check(WindowsRestartPolicy.Decide(false, "now", false, null) == WuRestartAction.None, "restart: nothing needed");
Check(WindowsRestartPolicy.Decide(true, null, false, null) == WuRestartAction.Offer, "restart: offered (now or tonight)");
Check(WindowsRestartPolicy.Decide(true, "now", true, null) == WuRestartAction.Wait, "restart: never during a game");
Check(WindowsRestartPolicy.Decide(true, "now", false, null) == WuRestartAction.RestartNow, "restart: now, once no game runs");
Check(WindowsRestartPolicy.Decide(true, null, false, now.AddHours(8)) == WuRestartAction.None, "restart: tonight is update night's job");

// ---------- memory and rollback ----------
string temp = Path.Combine(Path.GetTempPath(), "core-wu-tests-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(temp);
try
{
	string memoryPath = Path.Combine(temp, "windows-updates.json");
	Check(WuMemoryStore.Load(memoryPath).Graphics is null, "memory: none yet");
	WuMemoryStore.Save(memoryPath, new WuMemory { LastCheck = now, Graphics = new WuGraphicsInstall("NVIDIA - Display - 32.0.15.6614", "NVIDIA", "32.0.15.6614", now.AddDays(-2)) });
	WuMemory memory = WuMemoryStore.Load(memoryPath);
	Check(memory.Graphics?.Provider == "NVIDIA" && WuMemoryStore.OfferRollback(memory, now), "rollback: offered for a driver Core installed");
	Check(!WuMemoryStore.OfferRollback(memory, now.AddDays(40)) && !WuMemoryStore.OfferRollback(memory with { Graphics = memory.Graphics! with { Provider = "x;y" } }, now), "rollback: not after 30 days, not for an odd provider");
	File.WriteAllText(memoryPath, "{broken");
	Check(WuMemoryStore.Load(memoryPath).Graphics is null, "memory: a broken file reads as empty");

	// ---------- the SYSTEM task ----------
	string requestPath = @"C:\Users\vonn\AppData\Local\Playhub\WindowsUpdates\request.json";
	Check(WindowsUpdateHelper.ValidRequestPath(requestPath) && !WindowsUpdateHelper.ValidRequestPath(@"C:\x'\request.json") && !WindowsUpdateHelper.ValidRequestPath("request.json")
		&& !WindowsUpdateHelper.ValidRequestPath(@"C:\x\other.json"), "task: request path checked (no quote can break out of the script)");
	string xml = WindowsUpdateHelper.TaskXml("S-1-5-21-1-2-3-1001", requestPath, @"C:\Windows\System32");
	Check(xml.Contains("<UserId>S-1-5-18</UserId>") && xml.Contains("(A;;GRGX;;;S-1-5-21-1-2-3-1001)") && xml.Contains(@"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe")
		&& xml.Contains("-WindowStyle Hidden") && xml.Contains("-EncodedCommand ") && !xml.Contains("-File"), "task: SYSTEM runs a fixed encoded script; the user may only read and run it");
	Check(WindowsUpdateHelper.Arguments(requestPath).Length < 30000, "task: the encoded command fits Task Scheduler's argument limit");
	string bootstrap = Encoding.Unicode.GetString(Convert.FromBase64String(WindowsUpdateHelper.EncodedCommand(requestPath)));
	string packedBody = System.Text.RegularExpressions.Regex.Match(bootstrap, @"FromBase64String\('([A-Za-z0-9+/=]+)'\)").Groups[1].Value;
	string script;
	using (var unzip = new GZipStream(new MemoryStream(Convert.FromBase64String(packedBody)), CompressionMode.Decompress))
	using (var unzipped = new StreamReader(unzip, Encoding.UTF8)) script = unzipped.ReadToEnd();
	Check(bootstrap.StartsWith("$RequestPath = '" + requestPath + "'\n$HelperKey = '" + CoreHelperKey.PublicKey + "'\n$HelperEmbedded = " + WindowsUpdateHelper.Version + "\n")
		&& script == WindowsUpdateHelper.Loader + WindowsUpdateHelper.LoaderMark + WindowsUpdateHelper.Compact(WindowsUpdateHelper.Body) && bootstrap.Contains("& ([scriptblock]::Create($HelperAll.Substring(0, $HelperCut)))"),
		"task: a fixed bootstrap unpacks exactly the loader and the script (compressed for Task Scheduler's limit) and runs the loader");
	Check(script.Contains("'install', 'restore-point', 'rollback-graphics', 'search-drivers', 'install-amd'") && script.Contains("UpdateID='"), "task: the script reads the request and only those operations");
	Check(script.Contains("S-1-5-32-545:(OI)(CI)RX") && script.Contains("ReparsePoint") && script.Contains("^[0-9a-f]{32}$"), "task: status folder protected, links refused, nonce checked");
	Check(!script.Contains("Invoke-Expression") && !script.Contains("iex ") && !script.Contains("Start-Process"), "task: the script never runs anything a request names");
	threw = false;
	try { WindowsUpdateHelper.TaskXml("S-1-5-18", requestPath, @"C:\Windows\System32"); } catch (ArgumentException) { threw = true; }
	Check(threw, "task: only a user SID may run it");

	// ---------- UI Tour compact zip ----------
	Check(UiTourCompact.Fit(3840, 2160) == (1920, 1080) && UiTourCompact.Fit(1280, 720) == (1280, 720) && UiTourCompact.Fit(1080, 2400) == (864, 1920) && UiTourCompact.Fit(0, 5) == (0, 0), "tour: longest side at most 1920, never enlarged");
	Check(UiTourCompact.IsTourFolder("ui-tour-3.4.5-20261204-210000") && !UiTourCompact.IsTourFolder("ui-tour-3.4.5-20261204-210000-compact.zip") && !UiTourCompact.IsTourFolder("..\\x"), "tour: folder names");
	var pages = UiTourCompact.Pages(new[] { "02-home.png", "01-quick-access-core.png", "01-quick-access-core.json", "progress.json", "xbox-shell-token.png", "index.json", "notes.png" });
	Check(pages.Select(page => page.Jpg).SequenceEqual(new[] { "01-quick-access-core.jpg", "02-home.jpg" }), "tour: only page screenshots, in order");
	Check(UiTourCompact.NeedsZip(new DateTime(2026, 12, 4, 10, 0, 0), null) && UiTourCompact.NeedsZip(new DateTime(2026, 12, 4, 10, 0, 0), new DateTime(2026, 12, 4, 9, 0, 0))
		&& !UiTourCompact.NeedsZip(new DateTime(2026, 12, 4, 10, 0, 0), new DateTime(2026, 12, 4, 10, 0, 1)), "tour: rebuilt when index.json is newer");
	Check(UiTourCompact.Orphans(new[] { "ui-tour-3.4.4-20261201-100000-compact.zip", "ui-tour-3.4.5-20261204-210000-compact.zip", "other-compact.zip" }, new HashSet<string> { "ui-tour-3.4.5-20261204-210000" })
		.SequenceEqual(new[] { "ui-tour-3.4.4-20261201-100000-compact.zip" }), "tour: pruned tours' zips found, nothing else");

	string diagnostics = Path.Combine(temp, "diagnostics");
	string run = "ui-tour-3.4.5-20261204-210000";
	Directory.CreateDirectory(Path.Combine(diagnostics, run));
	File.WriteAllText(Path.Combine(diagnostics, "xbox-shell-token"), "secret-token");
	File.WriteAllText(Path.Combine(diagnostics, run, "01-home.png"), "png1");
	File.WriteAllText(Path.Combine(diagnostics, run, "01-home.json"), "{\"dom\":1}");
	File.WriteAllText(Path.Combine(diagnostics, run, "02-store.png"), "png2");
	File.WriteAllText(Path.Combine(diagnostics, run, "03-broken.png"), "png3");
	File.WriteAllText(Path.Combine(diagnostics, run, "progress.json"), "{}");
	Check(UiTourCompact.Build(diagnostics, run, _ => new byte[] { 1 }) is null, "tour: no zip before index.json");
	File.WriteAllText(Path.Combine(diagnostics, run, "index.json"), "{\"kind\":\"core-ui-tour\",\"pages\":[]}");
	var encoded = new List<string>();
	string? zip = UiTourCompact.Build(diagnostics, run, path => { encoded.Add(Path.GetFileName(path)); return path.EndsWith("03-broken.png") ? null : Encoding.ASCII.GetBytes("jpeg:" + File.ReadAllText(path)); });
	Check(zip == Path.Combine(diagnostics, run + "-compact.zip") && File.Exists(zip) && !File.Exists(zip + ".tmp"), "tour: zip written beside the folder");
	using (ZipArchive archive = ZipFile.OpenRead(zip!))
	{
		Check(archive.Entries.Select(entry => entry.FullName).SequenceEqual(new[] { "01-home.jpg", "02-store.jpg", "index.json" }), "tour: JPEGs and index.json only (no JSON snapshots, no progress, no token)");
		using var reader = new StreamReader(archive.GetEntry("02-store.jpg")!.Open());
		Check(reader.ReadToEnd() == "jpeg:png2", "tour: the encoder's bytes");
	}
	Check(encoded.SequenceEqual(new[] { "01-home.png", "02-store.png", "03-broken.png" }), "tour: a page the encoder could not read is left out");
	File.WriteAllText(Path.Combine(diagnostics, run, "index.json"), "{\"kind\":\"something-else\"}");
	Check(UiTourCompact.Build(diagnostics, "ui-tour-3.4.5-20261204-210001", _ => null) is null && UiTourCompact.Build(diagnostics, run, _ => null) is null, "tour: only a finished tour of its own kind");
}
finally { Directory.Delete(temp, true); }

// ---------- drivers, Core only: the policy lift (DriverPolicyLift; the helper's LiftDrivers / RestoreDrivers) ----------
var policyStore = new FakePolicyStore();
policyStore.Values["ExcludeWUDriversInQualityUpdate"] = 1;
Check(!DriverPolicyLift.Lifted(policyStore), "lift: nothing lifted at first");
DriverPolicyLift.Lift(policyStore);
Check(DriverPolicyLift.Lifted(policyStore) && policyStore.Values["ExcludeWUDriversInQualityUpdate"] == 0 && !policyStore.Values.ContainsKey("SearchOrderConfig"),
	"lift: Quiet Windows' exclusion opened; a value that did not exist is not created");
DriverPolicyLift.Lift(policyStore);
DriverPolicyLift.Restore(policyStore);
Check(!DriverPolicyLift.Lifted(policyStore) && policyStore.Values["ExcludeWUDriversInQualityUpdate"] == 1 && !policyStore.Values.ContainsKey("SearchOrderConfig"),
	"lift: a second lift keeps the true values; restore puts back exactly what was there");
var home = new FakePolicyStore();
home.Values["ExcludeWUDriversInQualityUpdate"] = 1; home.Values["SearchOrderConfig"] = 0;
bool stepThrew = false;
try { DriverPolicyLift.Around<int>(home, () => { Check(home.Values["SearchOrderConfig"] == 1 && home.Values["ExcludeWUDriversInQualityUpdate"] == 0, "lift: open during the step (Windows Home too)"); throw new InvalidOperationException("install failed"); }); }
catch (InvalidOperationException) { stepThrew = true; }
Check(stepThrew && home.Values["SearchOrderConfig"] == 0 && home.Values["ExcludeWUDriversInQualityUpdate"] == 1 && !DriverPolicyLift.Lifted(home), "lift: restored even when the step fails");
var crashed = new FakePolicyStore();
crashed.Values["ExcludeWUDriversInQualityUpdate"] = 1;
DriverPolicyLift.Lift(crashed); // the run is killed here: no restore
Check(DriverPolicyLift.Around(crashed, () => crashed.Values["ExcludeWUDriversInQualityUpdate"]) == 0 && crashed.Values["ExcludeWUDriversInQualityUpdate"] == 1, "lift: the next run restores a killed run's lift first, then lifts and restores its own");
crashed.Values["ExcludeWUDriversInQualityUpdate"] = 0; crashed.Values["SearchOrderConfig"] = 1; crashed.Marker = "{broken";
DriverPolicyLift.Restore(crashed);
Check(crashed.Values["ExcludeWUDriversInQualityUpdate"] == 1 && crashed.Values["SearchOrderConfig"] == 0 && crashed.Marker is null, "lift: an unreadable marker closes every value (drivers stay out)");
var none = new FakePolicyStore();
DriverPolicyLift.Around(none, () => 0);
Check(none.Values.Count == 0 && none.Marker is null, "lift: no policy, nothing written");
using (JsonDocument driversRequest = JsonDocument.Parse(WindowsUpdateHelperProtocol.Request("install", new[] { IdD }, nonce, true, drivers: true)))
	Check(driversRequest.RootElement.GetProperty("drivers").GetBoolean(), "lift: an approved driver install asks for the lift");
using (JsonDocument allRequest = JsonDocument.Parse(WindowsUpdateHelperProtocol.Request("install", new[] { IdA, IdB }, nonce)))
	Check(!allRequest.RootElement.GetProperty("drivers").GetBoolean(), "lift: Install all never lifts (Windows updates only)");
WuHelperStatus? search = WindowsUpdateHelperProtocol.Parse("{\"nonce\":\"" + nonce + "\",\"stage\":\"done\",\"op\":\"search-drivers\",\"drivers\":[{\"id\":\"" + IdD + "\",\"title\":\"NVIDIA - Display - 32.0.15.6614\",\"driverClass\":\"Display\",\"provider\":\"NVIDIA\",\"bytes\":900000000,\"reboot\":0},{\"id\":\"bad\"}]}", nonce);
Check(search is not null && search.Drivers.Count == 1 && WindowsUpdateClassifier.Kind(search.Drivers[0]) == WuKind.GraphicsDriver && search.Drivers[0].MaxBytes == 900_000_000, "lift: the helper's driver search is read (bad ids dropped)");
{
	string liftScript = WindowsUpdateHelper.Body.Replace("\r\n", "\n");
	int restoreAtStart = liftScript.IndexOf("\nRestoreDrivers\n", StringComparison.Ordinal), firstRequest = liftScript.IndexOf("$RequestPath", StringComparison.Ordinal);
	Check(restoreAtStart > 0 && restoreAtStart < firstRequest, "lift: the script restores a previous lift before it reads any request");
	Check(liftScript.Contains("ExcludeWUDriversInQualityUpdate") && liftScript.Contains("SearchOrderConfig") && liftScript.Contains("finally { RestoreDrivers }")
		&& liftScript.Contains("function Fail($code) { try { RestoreDrivers } catch { };") && liftScript.Contains("if ([bool]$q.drivers) { LiftDrivers }"), "lift: the script lifts only for drivers and restores after every outcome");
	Check(liftScript.Contains("'last-nonce'") && liftScript.Contains("TotalMinutes -gt 10"), "lift: a boot run only restores (handled or stale requests are not run again)");
	string bootXml = WindowsUpdateHelper.TaskXml("S-1-5-21-1-2-3-1001", @"C:\Users\vonn\AppData\Local\Playhub\WindowsUpdates\request.json", @"C:\Windows\System32");
	Check(bootXml.Contains("<BootTrigger>") && bootXml.IndexOf("<Triggers>", StringComparison.Ordinal) < bootXml.IndexOf("<Principals>", StringComparison.Ordinal), "lift: the task also runs at boot to restore");
}
Check(WindowsUpdateRules.PermissionState(WuAccess.WindowsOnly) == "needed" && WindowsUpdateRules.PermissionState(WuAccess.Helper) == "ready" && WindowsUpdateRules.PermissionState(WuAccess.Agent) == "ready", "permission: Health's row goes green once the task exists");
// A Core update never removes the task: the setup has no Task Scheduler code at all, and only Quiet Windows' undo deletes it.
{
	string? root = AppContext.BaseDirectory;
	while (root is not null && !Directory.Exists(Path.Combine(root, "PlayhubSetup"))) root = Path.GetDirectoryName(root);
	if (root is not null)
	{
		string setup = string.Join("\n", Directory.EnumerateFiles(Path.Combine(root, "PlayhubSetup"), "*.cs", SearchOption.AllDirectories).Select(File.ReadAllText));
		Check(!setup.Contains("schtasks", StringComparison.OrdinalIgnoreCase) && !setup.Contains("WindowsUpdateHelper", StringComparison.Ordinal), "permission: the Core setup never touches the task");
		string app = File.ReadAllText(Path.Combine(root, "Playhub", "App.xaml.cs"));
		Check(app.Contains("WindowsUpdateHelperWindows.Install(") && app.IndexOf("WindowsUpdateHelperWindows.Remove()", StringComparison.Ordinal) > app.IndexOf("\"undo\"", StringComparison.Ordinal), "permission: registered by Quiet Windows' Apply, removed only by its Undo");
	}
}

// ---------- AMD Software: Adrenalin Edition ----------
const string notesHtml = "<h1>AMD Software: Adrenalin Edition 26.11.1 Release Notes</h1><p>Adrenalin Edition 26.11.1 driver, version 26.20.11.01 (Windows Driver Store version 32.0.31101.1001)</p>"
	+ "<p>Adrenalin Edition 26.11.1 driver, version 25.10.45.12 (Windows Driver Store version 32.0.21045.12003)</p><a href=\"https://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-26.11.1-win11-c.exe\">Download</a>";
AmdReleaseNotes? notes = AmdAdrenalin.Parse(notesHtml, "https://www.amd.com/x");
Check(notes is { Version: "26.11.1", DownloadUrl: "https://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-26.11.1-win11-c.exe" } && notes.StoreVersions.Count == 2, "amd: release notes read (version, installer, driver store versions)");
Check(AmdAdrenalin.Parse("<html>Not found</html>", "x") is null && AmdAdrenalin.Parse(notesHtml.Replace("drivers.amd.com", "evil.example"), "x") is null, "amd: a page without AMD's installer is ignored");
Check(AmdAdrenalin.Compare("32.0.31101.1001", "32.0.31041.3013") > 0 && AmdAdrenalin.Compare("32.0.21045.9003", "32.0.21045.9003") == 0 && AmdAdrenalin.Compare("31.0.1", "32.0") < 0, "amd: four-part versions compared");
Check(AmdAdrenalin.NewerFor("32.0.31041.3013", notes!) == "32.0.31101.1001", "amd: a newer build of the installed line is offered");
Check(AmdAdrenalin.NewerFor("32.0.21045.12003", notes!) is null && AmdAdrenalin.NewerFor("32.0.31101.1001", notes!) is null && AmdAdrenalin.NewerFor(null, notes!) is null,
	"amd: nothing when this card's line has nothing newer (another generation's build never counts)");
AmdOffer? offer = AmdAdrenalin.Offer("32.0.21045.9003", notes);
Check(offer is { Version: "26.11.1", StoreVersion: "32.0.21045.12003" } && offer.Title == "AMD Software: Adrenalin Edition 26.11.1" && WindowsUpdateClassifier.ValidId(offer.Id) && offer.Id == AmdAdrenalin.Id("26.11.1"), "amd: the offer has a stable id");
Check(AmdAdrenalin.ValidDownloadUrl(offer!.DownloadUrl) && !AmdAdrenalin.ValidDownloadUrl("https://drivers.amd.com/drivers/../x.exe") && !AmdAdrenalin.ValidDownloadUrl("http://drivers.amd.com/drivers/whql-amd-software-adrenalin-edition-26.11.1.exe")
	&& !AmdAdrenalin.ValidDownloadUrl("https://drivers.amd.com/drivers/whql.exe?x=1"), "amd: only AMD's own https installer URL");
Check(AmdAdrenalin.IsAmdDevice(@"pci\ven_1002&dev_73bf") && !AmdAdrenalin.IsAmdDevice(@"pci\ven_10de&dev_2684"), "amd: an AMD card is vendor 1002");
var amdPages = AmdAdrenalin.CandidatePages(new DateTimeOffset(2026, 1, 15, 0, 0, 0, TimeSpan.Zero), 1);
Check(amdPages.First().EndsWith("RN-RAD-WIN-26-1-3.html") && amdPages.Last().EndsWith("RN-RAD-WIN-25-12-1.html") && amdPages.Count == 6, "amd: release notes tried newest first, across a new year");
var wuAmd = new WuItem(IdG, WuKind.GraphicsDriver, "graphics", "Advanced Micro Devices, Inc. - Display - 31.0.21023.2010", null, null, 5, false, false, true, "Advanced Micro Devices, Inc.", "31.0.21023.2010", null);
var chosen = AmdAdrenalin.Choose(new[] { items[0], wuAmd }, offer);
Check(chosen.Count == 2 && chosen.Any(item => item.Id == offer.Id) && !chosen.Contains(wuAmd), "amd: Adrenalin replaces the older Windows Update AMD driver (never both)");
var newerWu = wuAmd with { Version = "32.0.21046.1" };
Check(AmdAdrenalin.Choose(new[] { newerWu }, offer).Single() == newerWu, "amd: a newer Windows Update driver wins over Adrenalin");
Check(AmdAdrenalin.Choose(new[] { graphics }, offer).Count == 2 && AmdAdrenalin.Choose(items, null) == items, "amd: another vendor's driver is left alone; no offer, no change");
using (JsonDocument amdRequest = JsonDocument.Parse(WindowsUpdateHelperProtocol.Request("install-amd", new[] { offer.Id }, nonce, true, url: offer.DownloadUrl)))
	Check(amdRequest.RootElement.GetProperty("url").GetString() == offer.DownloadUrl && amdRequest.RootElement.GetProperty("restorePoint").GetBoolean(), "amd: the install request carries the installer URL and the restore point");
threw = false;
try { WindowsUpdateHelperProtocol.Request("install-amd", new[] { offer.Id }, nonce, url: "https://evil.example/x.exe"); } catch (ArgumentException) { threw = true; }
Check(threw, "amd: any other URL is refused before it reaches the helper");
{
	string amdScript = WindowsUpdateHelper.Body.Replace("\r\n", "\n");
	int signed = amdScript.IndexOf("if (-not (AmdSigned $new))", StringComparison.Ordinal), run = amdScript.IndexOf("if (-not (InstallAmd $new))", StringComparison.Ordinal), restore = amdScript.IndexOf("if ([bool]$q.restorePoint -and -not (RestorePoint)) { Fail 'restore-point' }\n$status.current = 'download'", StringComparison.Ordinal);
	Check(restore > 0 && signed > restore && run > signed, "amd: restore point first, then AMD's signature on the downloaded file, then the silent install");
	Check(amdScript.Contains("Referrer = [Uri]'https://www.amd.com/'") && amdScript.Contains("O=\"?Advanced Micro Devices") && amdScript.Contains("$si.CreateNoWindow = $true")
		&& amdScript.Contains("'adrenalin-previous.exe'") && amdScript.Contains("$amdDir = Join-Path $dir 'amd'"), "amd: Referer, AMD signer, silent and windowless, previous installer kept in the protected folder");
	// 3.4.6 (TV, Dec 4: AMD's switches given to the downloaded package were not honoured): unpack, check Setup.exe, run it.
	int amdBlock = amdScript.IndexOf("if ($op -eq 'install-amd') {", StringComparison.Ordinal);
	int pendingCheck = amdScript.IndexOf("if (RestartPending) { $status.amd.reason = 'restart-pending'; Fail 'restart-pending' }", amdBlock, StringComparison.Ordinal);
	Check(amdBlock > 0 && pendingCheck > amdBlock && pendingCheck < restore && restore > amdBlock, "amd: refused while Windows waits for a restart, before the restore point or the download");
	int installFn = amdScript.IndexOf("function InstallAmd($pkg) {", StringComparison.Ordinal);
	int unpack = amdScript.IndexOf("$setup = Unpack $pkg $extract", installFn, StringComparison.Ordinal), setupSigned = amdScript.IndexOf("if (-not (AmdSigned $setup))", installFn, StringComparison.Ordinal),
		setupRun = amdScript.IndexOf("$code = RunHidden $setup ('-INSTALL -OUTPUT detail -LOG \"' + $status.amd.log + '\"')", installFn, StringComparison.Ordinal), wiped = amdScript.IndexOf("Wipe $extract\nif ($code -eq -1)", installFn, StringComparison.Ordinal);
	Check(installFn > 0 && unpack > installFn && setupSigned > unpack && setupRun > setupSigned && wiped > setupRun, "amd: unpacked first, Setup.exe's AMD signature checked, then Setup.exe -INSTALL -OUTPUT detail; the unpacked files removed after");
	int unpackFn = amdScript.IndexOf("function Unpack($pkg, $dest) {", StringComparison.Ordinal);
	Check(unpackFn > 0 && amdScript.IndexOf("System32\\tar.exe", unpackFn, StringComparison.Ordinal) > unpackFn && amdScript.IndexOf("SafeDir $root", unpackFn, StringComparison.Ordinal) > amdScript.IndexOf("System32\\tar.exe", unpackFn, StringComparison.Ordinal)
		&& amdScript.Contains("$out = Join-Path $root 'AMD-Software-Installer'") && amdScript.Contains("KillUnder $out") && amdScript.Contains("[IO.Directory]::Move($out, $dest)") && amdScript.Contains("& icacls.exe $dest /reset /T /C /Q"),
		"amd: Windows' tar first, else the package into its own folder made protected first; anything it starts stopped; moved into the protected folder");
	Check(amdScript.Contains("$status.amd.exitCode = $code") && amdScript.Contains("$status.amd.resultCode = $result") && amdScript.Contains("$status.amd.log = Join-Path $logs 'install-result.log'") && amdScript.Contains("$status.amd.reason = 'extract'")
		&& amdScript.Contains("$status.amd.reason = 'setup-exit'") && amdScript.Contains("$status.amd.reason = 'setup-signature'"), "amd: exit code, AMD's result code, its log and the reason kept in status.json");
	Check(amdScript.Contains("Join-Path $dir 'last-job.json'") && amdScript.Contains("if ($status.op -and $status.op -notin @('search-drivers', 'controller-wake', 'clock-sync'))"), "amd: every job's result kept in last-job.json, never overwritten by a driver search (3.4.10: or a controller-wake or clock-sync run)");
	Check(amdScript.Contains("$reuse = (Test-Path -LiteralPath $new) -and (Test-Path -LiteralPath $newUrl)") && amdScript.Contains("$drive.Free -lt 8GB"), "amd: a checked package from a failed attempt is used again; free space checked first");
	int rollbackAmd = amdScript.IndexOf("if (InstallAmd $previous)", StringComparison.Ordinal);
	Check(rollbackAmd > amdScript.IndexOf("if ($op -eq 'rollback-graphics') {", StringComparison.Ordinal) && !amdScript.Contains("RunAmd"), "amd: going back runs the previous package the same way (unpacked, Setup.exe)");
	Check(Regex.Matches(amdScript, @"\bStart-Process\b").Count == 0 && amdScript.Contains("function TreeKill($id)"), "amd: no Start-Process; a stuck installer is stopped with its children");
}

// ---------- 3.4.6: real install results, restart state, older drivers, the helper's version ----------
{
	WuHelperStatus? real = WindowsUpdateHelperProtocol.Parse("{\"nonce\":\"" + nonce + "\",\"stage\":\"done\",\"helper\":4,\"results\":[{\"id\":\"" + IdB + "\",\"code\":2,\"hresult\":0,\"already\":true},{\"id\":\"" + IdA + "\",\"code\":2,\"hresult\":0,\"restart\":true},{\"id\":\"" + IdC + "\",\"code\":0,\"gone\":true}]}", nonce);
	Check(real is not null && real.Results[0].Already && real.Results[1].Restart && real.Results[2].Gone && !real.Restart, "results: already installed, restart and gone flags read");
	WuStepOutcome realOutcome = WindowsUpdateMachine.Outcome(real!);
	Check(realOutcome.Ok && realOutcome.Restart && realOutcome.Installed.SequenceEqual(new[] { IdB, IdA }), "results: an update Windows says needs a restart asks for one; an already installed update counts");
	var defenderOnly = new WuStepOutcome(true, false, Array.Empty<string>(), Array.Empty<string>(), null);
	Check(WindowsUpdateMachine.Reconcile(defenderOnly, new[] { IdB }, new List<string>(), items, false).Installed.Single() == IdB, "results: Defender with no result and no longer offered is installed (not \"installed 0\")");
	Check(WindowsUpdateMachine.Reconcile(defenderOnly, new[] { IdB }, new[] { IdB }, items, false).Installed.Count == 0 && WindowsUpdateMachine.Reconcile(defenderOnly, new[] { IdB }, null, items, false).Installed.Count == 0,
		"results: still offered, or the search failed: nothing assumed");
	Check(WindowsUpdateMachine.Reconcile(new WuStepOutcome(false, false, Array.Empty<string>(), new[] { IdB }, "failed"), new[] { IdB }, new List<string>(), items, false).Installed.Count == 0, "results: a failed update never counts as installed");
	WuItem smbus = new(IdE, WuKind.Driver, "driver", "AMD SMBus", null, null, 1, false, false, true, "Advanced Micro Devices", "5.12.0.38", null);
	Check(WindowsUpdateMachine.Reconcile(new WuStepOutcome(true, false, new[] { IdE }, Array.Empty<string>(), null), new[] { IdE }, null, new[] { smbus }, false).Restart, "restart: a driver listed as needing a restart asks for one once installed (AMD SMBus)");
	Check(WindowsUpdateMachine.Reconcile(defenderOnly, new[] { IdB }, null, items, true).Restart && !WindowsUpdateMachine.Reconcile(defenderOnly, new[] { IdB }, null, items, false).Restart, "restart: Windows' own markers ask for one");
	Check(WindowsRestartSignals.Pending(true, false, null) && WindowsRestartSignals.Pending(false, true, null)
		&& !WindowsRestartSignals.Pending(false, false, new[] { "", "" }) && !WindowsRestartSignals.Pending(false, false, null), "restart: RebootRequired, RebootPending; nothing waits with no markers");

	// 3.4.9 (TV: "AMD Software not started (restart-pending)" six times right after update night's restart): Session
	// Manager's PendingFileRenameOperations as pairs, and only replacements a driver install depends on count.
	{
		var pairs = WindowsRestartSignals.Pairs(new[] { @"\??\C:\Users\vonn\AppData\Local\Temp\a.tmp", "", @"\??\C:\Windows\System32\drivers\new.sys", @"!\??\C:\Windows\System32\drivers\amdkmdag.sys", @"\??\C:\x\y.dll", @"\??\C:\x\z.dll", @"\??\C:\odd.tmp" });
		Check(pairs.Count == 4 && pairs[0] is { Source: @"C:\Users\vonn\AppData\Local\Temp\a.tmp", Target: "", Deletion: true, ReplaceExisting: false }
			&& pairs[1] is { Source: @"C:\Windows\System32\drivers\new.sys", Target: @"C:\Windows\System32\drivers\amdkmdag.sys", ReplaceExisting: true, Deletion: false }
			&& pairs[2] is { Target: @"C:\x\z.dll", ReplaceExisting: false } && pairs[3] is { Source: @"C:\odd.tmp", Deletion: true },
			"renames: read as source/target pairs; \"\\??\\\" removed, \"!\" read as replace; an odd last entry is a deletion");
		Check(WindowsRestartSignals.Pairs(null).Count == 0 && WindowsRestartSignals.Pairs(new[] { "", "" }).Count == 0 && WindowsRestartSignals.Pairs(new string?[] { null, null, @"\\?\C:\a", null }).Single().Source == @"C:\a",
			"renames: an empty list or empty pairs is nothing; null entries and the \\\\?\\ prefix are handled");
		Check(WindowsRestartSignals.DosPath(@"\??\D:\Games\a.dll") == @"D:\Games\a.dll" && WindowsRestartSignals.DosPath("  C:\\a  ") == @"C:\a" && WindowsRestartSignals.DosPath(null) == "", "renames: the NT prefix is removed");

		// Every boot on Vonn's PC: temporary-file deletions only. Not a restart.
		string[] tempDeletions = { @"\??\C:\Users\vonn\AppData\Local\Temp\nsu1.tmp", "", @"\??\C:\Windows\Temp\x\setup.exe", "", @"\??\C:\Windows\System32\spool\old.tmp", "", @"\??\C:\Program Files\AMD\CNext\leftover.dll", "", @"\??\C:\Windows\SystemTemp\a", "", @"\??\C:\ProgramData\Something\b.log", "" };
		RestartReading quiet = WindowsRestartSignals.Read(false, false, tempDeletions);
		Check(!quiet.Pending && quiet.Renames == 6 && quiet.RenamesThatMatter == 0 && quiet.Signal == "none (6 rename entries ignored: 6 deletions, 0 elsewhere)",
			"restart: deletions never make a restart pending, even under System32 or AMD's folders; the reading says what was ignored");
		Check(!WindowsRestartSignals.Pending(false, false, new[] { @"\??\C:\Program Files\Steam\a.new", @"!\??\C:\Program Files\Steam\a.dll", @"\??\D:\Games\x.tmp", @"\??\D:\Games\x.dll" }),
			"restart: replacements of another program's files elsewhere are not a restart for a driver install");
		RestartReading system = WindowsRestartSignals.Read(false, false, new[] { @"\??\C:\Windows\System32\a.tmp", @"!\??\C:\Windows\System32\a.dll", @"\??\C:\t1", @"!\??\C:\Windows\System32\DriverStore\FileRepository\u0399.inf_amd64_x\b.dll",
			@"\??\C:\t2", @"\??\c:\windows\syswow64\c.dll", @"\??\C:\t3", "" });
		Check(system.Pending && system.RenamesThatMatter == 3 && system.Signal == @"renames (3 under System32; first C:\Windows\System32\a.dll)",
			"restart: replacements under System32, its DriverStore and SysWOW64 count (any case); agent.log names how many and the first");
		RestartReading amdFiles = WindowsRestartSignals.Read(false, false, new[] { @"\??\C:\t", @"!\??\C:\Program Files\AMD\CNext\CNext\RadeonSoftware.exe", @"\??\C:\u", @"\??\C:\Program Files (x86)\ATI Technologies\a.dll" });
		Check(amdFiles.Pending && amdFiles.Signal.StartsWith("renames (2 under AMD;", StringComparison.Ordinal), "restart: replacements in AMD's install folders count");
		Check(WindowsRestartSignals.Matters(new PendingRename("a", @"C:\Windows\System32Extra\a.dll", false)) is null && WindowsRestartSignals.Matters(new PendingRename("a", @"C:\AMD\AMD-Software-Installer\a.dll", false)) is null
			&& WindowsRestartSignals.Matters(new PendingRename("a", @"\SystemRoot\System32\drivers\x.sys", true)) == "System32", "restart: only the folders themselves (not look-alikes, not AMD's unpack folder); \\SystemRoot\\ paths count");
		Check(WindowsRestartSignals.Read(true, true, tempDeletions).Signal == "Windows Update RebootRequired + servicing RebootPending" && WindowsRestartSignals.Read(false, false, null) == RestartReading.None,
			"restart: the reading names every marker that fired; nothing at all reads as none");
		DateTimeOffset booted = now.AddHours(-1);
		Check(WindowsRestartSignals.ForDriverInstall(quiet, now, booted) is { Pending: true, Signal: "Core's last job" } && !WindowsRestartSignals.ForDriverInstall(quiet, now.AddHours(-2), booted).Pending
			&& WindowsRestartSignals.ForDriverInstall(system, now, booted).Signal.EndsWith(" + Core's last job", StringComparison.Ordinal) && !WindowsRestartSignals.ForDriverInstall(quiet, null, booted).Pending,
			"restart: the AMD gate also counts a restart Core's own job asked for, until the PC has started since");
		Check(WindowsUpdateRules.AmdGate(WindowsRestartSignals.ForDriverInstall(quiet, null, booted).Pending, WuAccess.Helper, WindowsUpdateHelper.Version) is null,
			"restart: after update night's restart, temporary-file deletions no longer refuse AMD Software");
		string script = WindowsUpdateHelper.Body.Replace("\r\n", "\n");
		int fn = script.IndexOf("function RestartPending {", StringComparison.Ordinal), fnEnd = script.IndexOf("return ($s.Count -gt 0)\n}\n", fn, StringComparison.Ordinal);
		string rule = fn > 0 && fnEnd > fn ? script[fn..fnEnd] : "";
		Check(rule.Contains("$i += 2") && rule.Contains("$t.StartsWith('!')") && rule.Contains(@"$t.StartsWith('\??\')") && rule.Contains(@"'^(?:[A-Za-z]:\\Windows|\\SystemRoot)\\(?:System32|SysWOW64)\\'")
			&& rule.Contains(@"'^[A-Za-z]:\\Program Files(?: \(x86\))?\\(?:AMD|ATI Technologies)\\'") && rule.Contains("if ($t -and") && rule.Contains("$status.restartSignal = ") && !rule.Contains("Where-Object { $_ }"),
			"helper 6: the script reads the same pairs with the same folders, skips deletions, and records the signal in status.json");
		var agentSystem = new Regex(@"^(?:[A-Za-z]:\\Windows|\\SystemRoot)\\(?:System32|SysWOW64)\\", RegexOptions.IgnoreCase);
		Check(agentSystem.IsMatch(@"C:\Windows\System32\a") && rule.Contains(agentSystem.ToString()), "helper 6: the script's System32 pattern is the agent's");
	}
	Check(WindowsRestartSignals.StillNeeded(now, now.AddHours(-2)) && !WindowsRestartSignals.StillNeeded(now.AddHours(-3), now.AddHours(-2)) && !WindowsRestartSignals.StillNeeded(null, now), "restart: a job's restart is remembered until the PC has started since");
	WuHelperStatus failedAmd = WindowsUpdateHelperProtocol.Parse("{\"nonce\":\"" + nonce + "\",\"stage\":\"failed\",\"error\":\"restart-pending\",\"amd\":{\"reason\":\"restart-pending\"}}", nonce)!;
	Check(WindowsUpdateMachine.Outcome(failedAmd).Error == "restart-pending" && failedAmd.Amd?.Reason == "restart-pending", "amd: a refusal because of a pending restart keeps its own code");
	WuHelperStatus? lastJob = WindowsUpdateHelperProtocol.ParseLastJob("{\"nonce\":\"" + WindowsUpdateHelperProtocol.NewNonce() + "\",\"op\":\"install-amd\",\"stage\":\"failed\",\"error\":\"failed\",\"helper\":4,\"at\":\"2026-12-04T23:17:00Z\",\"amd\":{\"reason\":\"setup-exit\",\"exitCode\":1603,\"resultCode\":1,\"extractedBy\":\"tar\",\"log\":\"C:\\\\ProgramData\\\\Core\\\\WindowsUpdates\\\\amd\\\\logs\\\\install-result.log\"}}");
	Check(lastJob is { Op: "install-amd", Helper: 4, At: "2026-12-04T23:17:00Z" } && lastJob.Amd is { Reason: "setup-exit", ExitCode: 1603, ResultCode: 1, ExtractedBy: "tar" } && lastJob.Amd.Log!.EndsWith("install-result.log"), "last job: read whatever its nonce (exit code, result code, log, reason)");
	Check(WindowsUpdateRules.AmdGate(true, WuAccess.Helper, 4) == "restart-pending" && WindowsUpdateRules.AmdGate(false, WuAccess.Helper, 3) == "helper-outdated" && WindowsUpdateRules.AmdGate(false, WuAccess.Helper, null) is null
		&& WindowsUpdateRules.AmdGate(false, WuAccess.Agent, 3) is null, "amd: gate (pending restart, a task registered before 3.4.6; the elevated agent runs this script itself)");
	Check(WindowsUpdateRules.PermissionState(WuAccess.Helper, 3) == "needed" && WindowsUpdateRules.PermissionState(WuAccess.Helper, WindowsUpdateHelper.Version) == "ready" && WindowsUpdateRules.PermissionState(WuAccess.Helper, null) == "ready",
		"permission: a task from an older Core asks for Quiet Windows' Apply again");
	Check(WindowsUpdateHelper.RegisteredVersion("<Task><RegistrationInfo><Description>Core (Eternal) 3: installs the Windows updates</Description>") == 3 && WindowsUpdateHelper.RegisteredVersion("<Description>Something else</Description>") is null
		&& WindowsUpdateHelper.TaskXml("S-1-5-21-1-2-3-1001", @"C:\Users\vonn\AppData\Local\Playhub\WindowsUpdates\request.json", @"C:\Windows\System32").Contains($"Core (Eternal) {WindowsUpdateHelper.Version}:"), "helper: the registered version is read from the task's description");
	Check(WindowsUpdateHelper.Version >= 4 && WindowsUpdateHelper.Body.Contains("$Version = " + WindowsUpdateHelper.Version), "helper: the script reports the same version as the task");

	// Older drivers (TV: Realtek's 2015 driver 9.1.409.2015 offered over a newer one).
	Check(DriverAge.NotNewer("9.1.409.2015", "2015-04-09", "10.68.815.2023", "2023-08-15"), "drivers: an older date is not newer (Realtek)");
	Check(!DriverAge.NotNewer("10.70.1.2024", "2024-05-01", "10.68.815.2023", "2023-08-15") && DriverAge.NotNewer("10.68.815.2023", "2023-08-15", "10.68.815.2023", "2023-08-15")
		&& !DriverAge.NotNewer("10.69.0.0", "2023-08-15", "10.68.815.2023", "2023-08-15"), "drivers: a newer date is offered; the same driver is not; same date, higher version is offered");
	Check(DriverAge.NotNewer("1.0.0.0", null, "2.0.0.0", null) && !DriverAge.NotNewer("3.0", null, "2.0.0.0", null) && !DriverAge.NotNewer("1.0", "2015-01-01", null, null) && !DriverAge.NotNewer(null, "2015-01-01", "x", "garbage"),
		"drivers: versions alone when dates are missing; nothing known about the installed driver keeps the offer");
	var realtek = new WuRaw { Id = IdF.Replace('6', '9'), Type = 2, Title = "Realtek Semiconductor Corp. - Net - 9.1.409.2015", DriverClass = "Net", DriverProvider = "Realtek", Categories = new[] { "Drivers" },
		DriverDate = "2015-04-09", InstalledDriverVersion = "10.68.815.2023", InstalledDriverDate = "2023-08-15" };
	Check(WindowsUpdateClassifier.OlderThanInstalled(realtek) && WindowsUpdateClassifier.Items(new[] { realtek, nvAudio }).Single().Id == IdE, "drivers: the older Realtek driver is left out of the list");
	WuHelperStatus? searched = WindowsUpdateHelperProtocol.Parse("{\"nonce\":\"" + nonce + "\",\"stage\":\"done\",\"drivers\":[{\"id\":\"" + IdE + "\",\"title\":\"Realtek - Net - 9.1.409.2015\",\"driverClass\":\"Net\",\"hardwareId\":\"PCI\\\\VEN_10EC&DEV_8168\",\"date\":\"2015-04-09\",\"installedVersion\":\"10.68.815.2023\",\"installedDate\":\"2023-08-15\"}]}", nonce);
	Check(searched!.Drivers.Single() is { DriverDate: "2015-04-09", InstalledDriverVersion: "10.68.815.2023", InstalledDriverDate: "2023-08-15" } && WindowsUpdateClassifier.Items(searched.Drivers).Count == 0, "drivers: the helper's search carries the installed driver; the older offer is dropped");
	string body = WindowsUpdateHelper.Body.Replace("\r\n", "\n");
	Check(body.Contains("Win32_PnPSignedDriver") && body.Contains("installedVersion = $(if ($cur)") && body.Contains("DriverVerDate"), "drivers: the helper's search reads each device's installed driver and the offer's date");
	Check(body.Contains("already = $true") && body.Contains("gone = $true") && body.Contains("$r.GetUpdateResult(0)") && body.Contains("restart = $again") && body.Contains("if (RestartPending) { $status.restart = $true }"),
		"results: the helper reports already installed, gone, each update's own result and restart, and Windows' restart markers");
	Check(body.Contains("'Component Based Servicing\\RebootPending'") || body.Contains("Component Based Servicing\\RebootPending"), "restart: the helper reads servicing's RebootPending too");
}

// ---------- 3.4.6: the helper updates itself (CoreHelperKey.cs, HelperSelfUpdate, WindowsUpdateHelper.Loader) ----------
{
	// Which script runs: never below the embedded one or anything accepted before (a replayed older release is refused).
	Check(HelperSelfUpdate.Choose(4, null, null, null) == ("embedded", null) && HelperSelfUpdate.Choose(4, null, null, 5) == ("offered", 5), "self-update: first offer of a newer signed script is accepted and stored");
	Check(HelperSelfUpdate.Choose(4, 6, 6, 5) == ("kept", null) && HelperSelfUpdate.Choose(4, 6, null, 5) == ("embedded", null), "self-update: an older signed release is refused after a newer one was accepted (rollback)");
	Check(HelperSelfUpdate.Choose(4, null, null, 3) == ("embedded", null) && HelperSelfUpdate.Choose(5, 4, 4, 4) == ("embedded", null), "self-update: never below the script inside the task (a newer task wins over an older kept copy)");
	Check(HelperSelfUpdate.Choose(4, 5, 5, 5) == ("offered", 5) && HelperSelfUpdate.Choose(4, 5, 5, 6) == ("offered", 6) && HelperSelfUpdate.Choose(4, 5, 5, null) == ("kept", null), "self-update: the same or a newer version replaces the kept copy; without an offer the kept copy runs");
	Check(HelperSelfUpdate.Choose(4, 5, null, null) == ("embedded", null), "self-update: a kept copy that no longer checks: the embedded script (never an unsigned one)");

	// The signature, with a throwaway key in Windows' ECCPUBLICBLOB form.
	using var signer = System.Security.Cryptography.ECDsa.Create(System.Security.Cryptography.ECCurve.NamedCurves.nistP256);
	var q = signer.ExportParameters(false).Q;
	byte[] blob = new byte[72]; BitConverter.GetBytes(0x31534345u).CopyTo(blob, 0); BitConverter.GetBytes(32u).CopyTo(blob, 4); q.X!.CopyTo(blob, 8); q.Y!.CopyTo(blob, 40);
	string publicBlob = Convert.ToBase64String(blob);
	byte[] signedPayload = new UTF8Encoding(false).GetBytes(HelperSelfUpdate.Payload(5, "Write-Output 'v5'\r\n"));
	string goodSignature = Convert.ToBase64String(signer.SignData(signedPayload, System.Security.Cryptography.HashAlgorithmName.SHA256));
	Check(CoreHelperKey.IsBlob(publicBlob) && HelperSelfUpdate.Verify(signedPayload, goodSignature, publicBlob) == (5, "Write-Output 'v5'\n"), "self-update: a signed script checks (version and LF body)");
	byte[] tampered = (byte[])signedPayload.Clone(); tampered[^2] ^= 1;
	Check(HelperSelfUpdate.Verify(tampered, goodSignature, publicBlob) is null && HelperSelfUpdate.Verify(signedPayload, "AAAA", publicBlob) is null && HelperSelfUpdate.Verify(signedPayload, goodSignature, "REPLACE_WITH_PUBLIC_KEY") is null,
		"self-update: a changed script, a bad signature or no key is refused");
	byte[] noHeader = new UTF8Encoding(false).GetBytes("Write-Output 'x'");
	Check(HelperSelfUpdate.Verify(noHeader, Convert.ToBase64String(signer.SignData(noHeader, System.Security.Cryptography.HashAlgorithmName.SHA256)), publicBlob) is null, "self-update: a signed text without the header and version is refused");
	using var otherKey = System.Security.Cryptography.ECDsa.Create(System.Security.Cryptography.ECCurve.NamedCurves.nistP256);
	Check(HelperSelfUpdate.Verify(signedPayload, Convert.ToBase64String(otherKey.SignData(signedPayload, System.Security.Cryptography.HashAlgorithmName.SHA256)), publicBlob) is null, "self-update: another key's signature is refused");

	// What is signed in CI is what the agent offers: Source/tools/sign-helper.mjs reads the script out of WindowsUpdateHelper.cs.
	string? sourceRoot = AppContext.BaseDirectory;
	while (sourceRoot is not null && !File.Exists(Path.Combine(sourceRoot, "Shared", "WindowsUpdateHelper.cs"))) sourceRoot = Path.GetDirectoryName(sourceRoot);
	if (sourceRoot is not null)
	{
		string helperSource = File.ReadAllText(Path.Combine(sourceRoot, "Shared", "WindowsUpdateHelper.cs")).Replace("\r\n", "\n");
		const string open = "internal const string Body = \"\"\"\"\n";
		int start = helperSource.IndexOf(open, StringComparison.Ordinal) + open.Length, end = helperSource.IndexOf("\n\"\"\"\";", start, StringComparison.Ordinal);
		Check("core-helper-v1\n" + WindowsUpdateHelper.Version + "\n" + helperSource[start..end] == HelperSelfUpdate.Payload(WindowsUpdateHelper.Version, WindowsUpdateHelper.Body), "self-update: the signing tool's reading of the source is the payload the agent offers");
	}
	Check(CoreHelperSignature.Value.Length > 0 ? HelperSelfUpdate.Offer() is { } helperOffer && HelperSelfUpdate.Verify(helperOffer.Payload, helperOffer.Signature, CoreHelperKey.PublicKey) is { } checkedOffer && checkedOffer.Version == WindowsUpdateHelper.Version
		: HelperSelfUpdate.Offer() is null, "self-update: a signed build offers a script that checks against the key; an unsigned build offers nothing");
	Check(CoreHelperKey.Configured || CoreHelperKey.PublicKey == "REPLACE_WITH_PUBLIC_KEY", "self-update: the key is a P-256 ECCPUBLICBLOB or the marked placeholder");

	string loader = WindowsUpdateHelper.Loader.Replace("\r\n", "\n");
	Check(loader.StartsWith("$HelperRun = $HelperBody\n") && loader.Contains("} catch { $HelperRun = $HelperBody }") && loader.EndsWith("& ([scriptblock]::Create($HelperRun))"), "loader: the embedded script unless a checked one is chosen; any failure runs the embedded script");
	Check(loader.Contains("[Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob") && loader.Contains("ECDsaCng") && loader.Contains("CngAlgorithm]::Sha256") && loader.Contains("if ($HelperKey -like 'REPLACE*'"), "loader: ECDSA P-256 with SHA-256 against the key in the task; no key, nothing accepted");
	Check(loader.Contains("$floor = $HelperEmbedded") && loader.Contains("if ($sv -gt $floor) { $floor = $sv }") && loader.Contains("$c.version -ge $floor") && loader.Contains("$best.version -ge $HelperEmbedded"), "loader: the rollback floor (embedded, then the highest accepted version)");
	int trust = loader.IndexOf("$hok = (HelperTrusted $hb) -and (HelperTrusted $hd)", StringComparison.Ordinal), save = loader.IndexOf("if ($hok) { HelperSave $ht $c.data", StringComparison.Ordinal);
	Check(trust > 0 && save > trust && loader.Contains("ReparsePoint") && loader.Contains("'S-1-5-18', 'S-1-5-32-544'"), "loader: keeps the accepted copy only in a status folder owned by SYSTEM or Administrators, never a link");
	Check(!loader.Contains("Invoke-Expression") && !loader.Contains("Start-Process") && !loader.Contains("$q.") && loader.Contains("helper-signed.txt") && loader.Contains("helper-signed.sig"), "loader: reads only the offered script and signature (never the request), runs nothing else");
	Check(WindowsUpdateHelper.Arguments(@"C:\Users\vonn\AppData\Local\Playhub\WindowsUpdates\request.json").Length < 30000, "loader: the task still fits Task Scheduler's argument limit");
}

// ---------- per-app mixer ----------
Check(AppAudioMixerPolicy.Percent(0.333f) == 33 && AppAudioMixerPolicy.Percent(1.5f) == 100 && AppAudioMixerPolicy.Percent(float.NaN) == 0 && AppAudioMixerPolicy.Level(150) == 1f, "mixer: levels as 0-100");
Check(AppAudioMixerPolicy.ValidPercent("40", out int pct) && pct == 40 && !AppAudioMixerPolicy.ValidPercent("101", out _) && !AppAudioMixerPolicy.ValidPercent("-1", out _), "mixer: volume checked");
Check(AppAudioMixerPolicy.ValidProcessId("1234", out _) && !AppAudioMixerPolicy.ValidProcessId("0", out _) && !AppAudioMixerPolicy.ValidProcessId("x", out _), "mixer: process ids checked");
Check(AppAudioMixerPolicy.Name("Spotify", "Spotify.exe", false) == "Spotify" && AppAudioMixerPolicy.Name("", "discord.exe", false) == "discord" && AppAudioMixerPolicy.Name(null, null, true) == "System sounds", "mixer: names a person recognises");
var mixRows = AppAudioMixerPolicy.Rows(new[]
{
	new AppAudioSessionRead(10, "chrome", "Google Chrome", 0.5f, true, false, 1), new AppAudioSessionRead(10, "chrome", "Google Chrome", 0.8f, false, false, 0),
	new AppAudioSessionRead(0, null, null, 1f, false, true, 1), new AppAudioSessionRead(20, "Discord", "Discord", 0.3f, true, false, 1),
	new AppAudioSessionRead(30, "old", "Gone", 1f, false, false, 2),
});
Check(mixRows.Select(row => row.Name).SequenceEqual(new[] { "Discord", "Google Chrome", "System sounds" }) && mixRows[1] is { Volume: 80, Muted: false } && mixRows[0].Muted, "mixer: one row per app, expired sessions gone, system sounds last");

// ---------- 3.4.8: the audit (QUEUE-3.4.8 items 2, 3, 7) ----------
{
	// The runner waits for a status that moves, not one that is still there.
	DateTimeOffset start = new(2026, 12, 5, 3, 0, 0, TimeSpan.Zero);
	var watch = new WuHelperWatch(start);
	Check(watch.Verdict(start.AddSeconds(90), null) is null && watch.Verdict(start.AddMinutes(3), null) == "helper-not-started", "runner: nothing within 2 minutes: the helper did not start");
	watch = new WuHelperWatch(start);
	Check(watch.Verdict(start.AddSeconds(40), false) == "helper-not-started" && watch.Verdict(start.AddSeconds(20), false) is null, "runner: an elevated child that ended without a word: not started (after 30 s)");
	watch = new WuHelperWatch(start);
	string marker = WuHelperWatch.Marker(new DateTime(2026, 12, 5, 3, 0, 10, DateTimeKind.Utc), "2026-12-05T03:00:10Z")!;
	Check(watch.Observe(marker, start.AddSeconds(12)) && !watch.Observe(marker, start.AddSeconds(14)) && !watch.Observe(marker, start.AddMinutes(30)), "runner: the same status read again is not progress");
	Check(watch.LastChange == start.AddSeconds(12) && watch.Verdict(start.AddMinutes(61), null) == "failed", "runner: silent for an hour (helper state unknown): failed, not 4.5 hours later");
	Check(watch.Verdict(start.AddMinutes(2), false) is null && watch.Verdict(start.AddMinutes(4), false) == "failed", "runner: a helper that stopped without its last status fails after 3 quiet minutes");
	Check(watch.Verdict(start.AddHours(2), true) is null && watch.Verdict(start.AddHours(4.6), true) == "failed", "runner: a helper still running (one long download) is waited for, 4.5 hours at most");
	Check(!watch.WantsRunningState(start.AddMinutes(2)) && watch.WantsRunningState(start.AddMinutes(4)), "runner: Task Scheduler is asked only once the status is quiet");
	Check(watch.Observe(WuHelperWatch.Marker(new DateTime(2026, 12, 5, 3, 50, 0, DateTimeKind.Utc), "2026-12-05T03:50:00Z"), start.AddMinutes(50)) && watch.Verdict(start.AddMinutes(100), null) is null,
		"runner: a status that moved resets the quiet time");
	Check(WuHelperWatch.Marker(null, "x") is null, "runner: no status, no marker");

	// AMD's release notes: a miss is kept 20 minutes, a release a day; Check again forgets a miss.
	Check(AmdReleaseCache.Fresh(start, false, start.AddMinutes(19)) && !AmdReleaseCache.Fresh(start, false, start.AddMinutes(21)), "amd cache: a lookup that found nothing is tried again after 20 minutes");
	Check(AmdReleaseCache.Fresh(start, true, start.AddHours(23)) && !AmdReleaseCache.Fresh(start, true, start.AddHours(25)) && !AmdReleaseCache.Fresh(start, true, start.AddMinutes(-1)), "amd cache: a release is kept a day (a clock that went back reads again)");
	Check(AmdReleaseCache.ForgetOnCheckAgain(false) && !AmdReleaseCache.ForgetOnCheckAgain(true), "amd cache: Check again forgets a miss, keeps a release");

	// The helper script (version 5): Fail is never blocked by restoring the driver policy; AMD's package downloads through
	// HttpClient with deadlines and beats; tar's output is used only when tar succeeded.
	string body = WindowsUpdateHelper.Body;
	Check(WindowsUpdateHelper.Version == 7 && body.Contains("$Version = 7") && WindowsUpdateHelper.SelfUpdatingSince == 4, "helper 7 (3.4.10: controller wake): the version moved with the script; a task from 4 on still takes it by itself");
	// 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): the controller-wake job. USB instance IDs only (at most 64), only devices
	// Windows lists as wake-programmable, disarm undoes only what Core turned on, and it never overwrites last-job.json.
	Check(body.Contains("'install-amd', 'controller-wake', 'clock-sync')) { Fail 'bad-request' }") && body.Contains("if ($mode -notin @('arm', 'disarm')) { Fail 'bad-request' }")
		&& body.Contains(@"Where-Object { $_ -match '^USB\\[A-Za-z0-9&_.#{}\\-]{3,200}$' } | Select-Object -First 64"), "helper 7: controller-wake takes arm or disarm and USB instance IDs only, at most 64");
	Check(body.Contains("Get-CimInstance -Namespace 'root\\wmi' -ClassName MSPower_DeviceWakeEnable") && body.Contains("$w = (WakeFor $id); if (-not $w) { continue }")
		&& body.Contains("elseif ($mode -eq 'disarm' -and $on -and ($mine -contains $id))"), "helper 7: only wake-programmable devices change; disarm only what Core armed");
	Check(body.Contains("$status.op -notin @('search-drivers', 'controller-wake', 'clock-sync')") && body.Contains("Join-Path $dir 'controller-wake.json'"), "helper 7: the wake job keeps last-job.json for Windows updates and writes its own record");
	int wakeAt = body.IndexOf("if ($op -eq 'controller-wake')", StringComparison.Ordinal);
	Check(wakeAt > body.IndexOf("$status.op = $op", StringComparison.Ordinal) && wakeAt < body.IndexOf("function RestorePoint", StringComparison.Ordinal)
		&& !body[wakeAt..body.IndexOf("function RestorePoint", StringComparison.Ordinal)].Contains("LiftDrivers") && !body.Contains("Invoke-Expression"), "helper 7: the wake job runs after the request checks, lifts nothing, runs nothing from the request");
	Check(GamingMode.Services.ControllerWakeProtocol.MinHelper == WindowsUpdateHelper.Version, "helper 7: the agent's first helper that knows the job is this one");
	string compact = WindowsUpdateHelper.Compact(body);
	int signedStart = body.IndexOf(WindowsUpdateHelper.SignedOnlyStart, StringComparison.Ordinal), signedEnd = body.IndexOf(WindowsUpdateHelper.SignedOnlyEnd, StringComparison.Ordinal);
	string outside = body[..signedStart] + body[(body.IndexOf('\n', signedEnd) + 1)..];
	Check(!compact.Split('\n').Any(line => line.StartsWith('#')) && compact.Split('\n').Length == outside.Split('\n').Count(line => !line.StartsWith('#')) + 1 && compact.Contains("function Download($url, $file)"),
		"helper 5: only whole comment lines are left out of the task's copy (3.4.10: and the signed-only jobs, see below)");
	Check(signedStart > 0 && signedEnd > signedStart && compact.Contains(WindowsUpdateHelper.SignedOnlyRefusal) && !compact.Contains("MSPower_DeviceWakeEnable") && body.Contains("MSPower_DeviceWakeEnable")
		&& HelperSelfUpdate.Payload(WindowsUpdateHelper.Version, WindowsUpdateHelper.Body).Contains("MSPower_DeviceWakeEnable"),
		"helper 7: the task's own copy refuses the controller-wake job (signed-only); the signed script the task runs has it");
	Check(GamingMode.Services.ControllerWakeProtocol.HelperOutdated("signed-only", 7), "helper 7: the in-task refusal reads as 'waiting for the signed helper'");
	// 3.4.10 (docs/eternal/CLOCK.md): the clock-sync job, also signed-only.
	int clockAt = body.IndexOf("if ($op -eq 'clock-sync')", StringComparison.Ordinal);
	Check(clockAt > signedStart && clockAt < signedEnd && !compact.Contains("w32tm.exe") && compact.Contains("'clock-sync')) { Fail 'signed-only' }"), "helper 7: clock-sync is in the signed script only; the task's copy refuses it");
	string clock = body[clockAt..signedEnd];
	Check(clock.Contains("Set-Service -Name W32Time -StartupType Automatic") && clock.Contains("if (-not $clk.server.Trim()) { Set-ItemProperty -LiteralPath $tp -Name NtpServer -Value 'time.windows.com,0x9'")
		&& clock.Contains("if ($clk.type -notin @('NTP', 'NT5DS', 'AllSync'))"), "helper 7: Windows Time starts automatically; time.windows.com only when no server is set; a domain or the user's server kept");
	Check(clock.Contains("& $w32 /resync /rediscover | Out-Null") && !clock.Contains("/force") && !clock.Contains("$q.") && clock.Contains("Join-Path $dir 'clock-sync.json'") && body.Contains("'controller-wake', 'clock-sync')) {"),
		"helper 7: the documented resync (w32tm has no /force); nothing from the request; its own record, never last-job.json");
	Check(body.Contains("function Fail($code) { try { RestoreDrivers } catch { }; $status.stage = 'failed'"), "helper 5: Fail writes 'failed' even when restoring the driver policy throws");
	Check(!body.Contains("Invoke-WebRequest") && body.Contains("try { Download $url $new }") && body.Contains("$c.Timeout = [TimeSpan]::FromMinutes(2)") && body.Contains("$t.Wait(120000)")
		&& body.Contains("AddHours(3)") && body.Contains("$m.Headers.Referrer = [Uri]'https://www.amd.com/'") && body.Contains("throw 'download short'"), "helper 5: AMD's package through HttpClient: answer, stall and total deadlines, AMD's Referer, length checked");
	int download = body.IndexOf("try { Download $url $new }", StringComparison.Ordinal), signed = body.IndexOf("if (-not (AmdSigned $new))", download, StringComparison.Ordinal);
	Check(download > 0 && signed > download, "helper 5: the downloaded package's AMD signature is still checked after the download");
	Check(body.Contains("if ($status.amd.tarExit -eq 0 -and (FindSetup $dest))"), "helper 5: a tar that failed half-way never hands over a partly unpacked installer");
	Check(WindowsUpdateRules.HelperCurrent(4) && WindowsUpdateRules.HelperCurrent(5) && !WindowsUpdateRules.HelperCurrent(3) && WindowsUpdateRules.AmdGate(false, WuAccess.Helper, 4) is null,
		"helper 5: a version-4 task takes version 5 by itself, so Health stays green and AMD is not refused");

	// One way to replace a small file: unique temporary names, a short retry on a locked target, no temporary file left.
	string folder = Path.Combine(Path.GetTempPath(), "core-atomic-" + Guid.NewGuid().ToString("N"));
	Directory.CreateDirectory(folder);
	try
	{
		string target = Path.Combine(folder, "settings.json");
		AtomicFile.WriteAllText(target, "{\"a\":1}");
		AtomicFile.WriteAllText(target, "{\"a\":2}");
		Check(File.ReadAllText(target) == "{\"a\":2}" && Directory.GetFiles(folder).Length == 1 && File.ReadAllBytes(target)[0] == (byte)'{', "atomic: replaced, no byte order mark, no temporary file left");
		Check(AtomicFile.TemporaryName(target) != AtomicFile.TemporaryName(target) && AtomicFile.TemporaryName(target).EndsWith(".tmp"), "atomic: each writer has its own temporary name");
		int tries = 0; var pauses = new List<int>();
		AtomicFile.Write(target, Encoding.UTF8.GetBytes("three"), (from, to) => { if (++tries < 3) throw new IOException("locked"); File.Move(from, to, true); }, pauses.Add);
		Check(tries == 3 && pauses.SequenceEqual(new[] { 50, 150 }) && File.ReadAllText(target) == "three", "atomic: a locked target is tried three times (50 ms, then 150 ms)");
		bool lockedOut = false;
		try { AtomicFile.Write(target, Encoding.UTF8.GetBytes("never"), (_, _) => throw new UnauthorizedAccessException(), _ => { }); } catch (UnauthorizedAccessException) { lockedOut = true; }
		Check(lockedOut && File.ReadAllText(target) == "three" && Directory.GetFiles(folder).Length == 1, "atomic: after three refusals the error is passed on, the old file intact, no temporary file left");
	}
	finally { Directory.Delete(folder, true); }
}

Console.WriteLine($"{passed} checks passed.");

sealed class FakePolicyStore : IDriverPolicyStore
{
	public Dictionary<string, int> Values { get; } = new(StringComparer.Ordinal);
	public string? Marker { get; set; }
	public int? Read(string name) => Values.TryGetValue(name, out int value) ? value : null;
	public void Write(string name, int value) => Values[name] = value;
	public void Delete(string name) => Values.Remove(name);
}
