using System;
using System.Linq;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): the one part of Windows updates from the TV that needs
// administrator rights. Windows lets any user search Windows Update, but only an administrator (an elevated process)
// may download or install an update, create a restore point or roll a driver back. Core's agent and setup run without
// elevation (that is how Core updates itself with no prompt), so this is a scheduled task, "\Core\Windows updates",
// that runs one fixed PowerShell script as SYSTEM, like the BitLocker guard (BitLockerGuard.cs):
//
// - The script is inside the task definition (-EncodedCommand), never a file a user could change. The task's security
//   descriptor lets SYSTEM and Administrators change it and the named user only read and run it.
// - Its only input is request.json in the user's own Core folder: an operation (install, restore-point,
//   rollback-graphics, search-drivers), update IDs (GUIDs, at most 50), whether they are drivers, and a nonce. Anything else is refused. It installs only updates
//   Windows Update itself offers under those IDs; it never runs a file from the request.
// - It writes its progress to %ProgramData%\Core\WindowsUpdates\status.json, a folder it owns (SYSTEM and
//   Administrators write, Users read; a folder there that is a link or owned by anyone else is moved aside first).
//
// Drivers, Core only (Vonn, 3.4.5): Quiet Windows keeps Windows Update from offering or installing drivers on its own
// (ExcludeWUDriversInQualityUpdate; on Windows Home also DriverSearching\SearchOrderConfig = 0, CouchHardening.cs). Only
// around a driver search Core asked for, or a driver install the user approved, the script lifts those values, and puts
// them back right after, also when the step fails. The values from before are kept in driver-policy-lift.json in the
// status folder first; every run of the script restores from it before anything else, and the task also runs at every
// boot (it then only restores and stops), so a run that was killed never leaves drivers open. The rules are modelled and
// tested in GamingMode.Services/WindowsUpdates.cs (DriverPolicyLift). Windows' own runs (Install all through UsoClient,
// update night) never lift anything.
//
// Registering the task needs administrator rights once; it rides on an elevation Core already asks for (Quiet Windows'
// machine half, App.xaml.cs "couch-harden apply") and is removed with its undo. Pure apart from nothing: the Windows
// runner is WindowsUpdateHelper.Windows.cs.
//
// 3.4.6 (docs/eternal/WINDOWS-UPDATES.md): AMD's package is unpacked into the protected amd folder and its Setup.exe
// (AMD-signed) runs with -INSTALL -OUTPUT detail; never while Windows waits for a restart. Every job also writes
// last-job.json, which the next driver search does not overwrite. Installs report Windows' real per-update results and
// restart state; the driver search reports the installed driver of each device so Core never offers an older one.
// The registered task keeps the script it was registered with: Quiet Windows' Apply registers this version again
// (RegisteredVersion reads which one is there).
//
// 3.4.10 (docs/eternal/CONTROLLER-WAKE.md), version 7: the controller-wake job turns Device Manager's "Allow this device
// to wake the computer" on for the controllers, receivers and Bluetooth radio Core's agent chose (only devices Windows
// lists as wake-programmable; it never runs anything a request names) and off again for only those it turned on.
// The clock-sync job (docs/eternal/CLOCK.md) makes the Windows Time service start automatically, keeps any time server
// the user set (time.windows.com only when none is set) and resyncs the clock.
internal static class WindowsUpdateHelper
{
	internal const string TaskName = @"\Core\Windows updates";
	internal const string RequestFileName = "request.json";
	internal const string StatusFolder = @"Core\WindowsUpdates";
	internal const string StatusFileName = "status.json";
	internal const string LastJobFileName = "last-job.json";
	internal const int Version = 7;

	// 3.4.8: a registered task from version 4 on takes this Core's signed script by itself on its next run (the 3.4.6
	// self-update below), so it counts as current for Health and the AMD gate; only a task from before needs Quiet
	// Windows' Apply once more.
	internal const int SelfUpdatingSince = 4;

	// The version in the registered task's description ("Core (Eternal) 4: ..."), from `schtasks /Query /XML`; null when unreadable.
	internal static int? RegisteredVersion(string? taskXml)
	{
		Match match = Regex.Match(taskXml ?? "", @"<Description>Core \(Eternal\) (\d{1,4}):", RegexOptions.CultureInvariant);
		return match.Success && int.TryParse(match.Groups[1].Value, out int version) ? version : null;
	}

	private static readonly Regex UserSid = new(@"^S-1-5-21(-\d{1,10}){3,5}$", RegexOptions.CultureInvariant);

	internal static bool IsUserSid(string? sid) => sid is not null && UserSid.IsMatch(sid);

	// The request file must be a plain absolute path with no quote (it is written into the script as a literal).
	internal static bool ValidRequestPath(string? path) =>
		!string.IsNullOrWhiteSpace(path) && path!.Length <= 260 && Regex.IsMatch(path, @"^[A-Za-z]:\\[^'""`$\r\n\u0000-\u001f]+\\request\.json$", RegexOptions.CultureInvariant);

	internal static string Script(string requestPath)
	{
		if (!ValidRequestPath(requestPath)) throw new ArgumentException("Not a request path.", nameof(requestPath));
		return "$RequestPath = '" + requestPath + "'\n" + Body;
	}

	// Task Scheduler limits an action's arguments to 32767 characters, so the task carries the script gzip-compressed: a
	// short fixed bootstrap sets $RequestPath, the helper key and the embedded version, unpacks the constant Loader and
	// Body, and runs the Loader, which picks the script to run (3.4.6: a signed newer one, else the embedded Body).
	// Nothing in it comes from a request.
	internal const string LoaderMark = "\n#core-helper-body\n";

	internal static string Bootstrap(string requestPath)
	{
		if (!ValidRequestPath(requestPath)) throw new ArgumentException("Not a request path.", nameof(requestPath));
		if (!Regex.IsMatch(CoreHelperKey.PublicKey, "^[A-Za-z0-9+/=_]{1,200}$", RegexOptions.CultureInvariant)) throw new InvalidOperationException("Bad helper key.");
		using var packed = new System.IO.MemoryStream();
		using (var zip = new System.IO.Compression.GZipStream(packed, System.IO.Compression.CompressionLevel.SmallestSize, leaveOpen: true))
		{
			byte[] body = new UTF8Encoding(false).GetBytes(Loader + LoaderMark + Compact(Body));
			zip.Write(body, 0, body.Length);
		}
		return "$RequestPath = '" + requestPath + "'\n"
			+ "$HelperKey = '" + CoreHelperKey.PublicKey + "'\n"
			+ "$HelperEmbedded = " + Version + "\n"
			+ "$z = New-Object IO.Compression.GZipStream((New-Object IO.MemoryStream(,[Convert]::FromBase64String('" + Convert.ToBase64String(packed.ToArray()) + "'))), [IO.Compression.CompressionMode]::Decompress)\n"
			+ "$r = New-Object IO.StreamReader($z, (New-Object Text.UTF8Encoding($false)))\n"
			+ "$HelperAll = $r.ReadToEnd(); $HelperMark = \"`n#core-helper-body`n\"; $HelperCut = $HelperAll.IndexOf($HelperMark)\n"
			+ "$HelperBody = $HelperAll.Substring($HelperCut + $HelperMark.Length)\n"
			+ "& ([scriptblock]::Create($HelperAll.Substring(0, $HelperCut)))\n";
	}

	// 3.4.8: the script inside the task without its comment lines (whole lines starting with #), to stay well under Task
	// Scheduler's argument limit; the signed copy the agent offers keeps them.
	// 3.4.10: also without the jobs marked signed-only (controller-wake and clock-sync, docs/eternal/CONTROLLER-WAKE.md and
	// CLOCK.md): the task's
	// copy was at its size budget. In their place it refuses them with "signed-only"; a task from version 4 on runs the
	// signed script, which has them, so only an unsigned build (or a task before 4) answers that.
	internal const string SignedOnlyStart = "#core-helper-signed-only", SignedOnlyEnd = "#core-helper-signed-only-end";
	internal const string SignedOnlyRefusal = "if ($op -in @('controller-wake', 'clock-sync')) { Fail 'signed-only' }";

	internal static string Compact(string script)
	{
		var kept = new System.Collections.Generic.List<string>();
		bool signedOnly = false;
		foreach (string line in script.Split('\n'))
		{
			string bare = line.TrimEnd('\r');
			if (bare == SignedOnlyStart) { signedOnly = true; kept.Add(SignedOnlyRefusal); continue; }
			if (bare == SignedOnlyEnd) { signedOnly = false; continue; }
			if (!signedOnly && !line.StartsWith('#')) kept.Add(line);
		}
		return string.Join("\n", kept);
	}

	// 3.4.6 (CoreHelperKey.cs, HelperSelfUpdate.Choose): the task's first step. The script Core's agent offers
	// (<request folder>\helper-signed.txt and .sig) runs only when its ECDSA P-256 signature checks against the key in the
	// task and its version is not below the script inside the task or the highest version accepted before (kept in the
	// protected status folder with the accepted copy, which is checked again each time). Read into memory, checked and run
	// from memory: nothing a user can change between the check and the run. Any failure: the embedded script.
	internal const string Loader = """"
$HelperRun = $HelperBody
try {
function HelperBytes($p) { try { $i = Get-Item -LiteralPath $p -Force -ErrorAction Stop; if (($i.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $i.Length -gt 1048576) { return $null }; return ,[IO.File]::ReadAllBytes($p) } catch { return $null } }
function HelperCheck($d, $s) {
if ($HelperKey -like 'REPLACE*' -or $null -eq $d -or $null -eq $s) { return $null }
try {
$k = [Security.Cryptography.CngKey]::Import([Convert]::FromBase64String($HelperKey), [Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob)
$e = New-Object Security.Cryptography.ECDsaCng($k); $e.HashAlgorithm = [Security.Cryptography.CngAlgorithm]::Sha256
if (-not $e.VerifyData([byte[]]$d, [Convert]::FromBase64String([Text.Encoding]::ASCII.GetString([byte[]]$s).Trim()))) { return $null }
$t = (New-Object Text.UTF8Encoding($false, $true)).GetString([byte[]]$d)
$m = [regex]::Match($t, '\Acore-helper-v1\n(\d{1,6})\n')
if (-not $m.Success) { return $null }
return @{ version = [int]$m.Groups[1].Value; body = $t.Substring($m.Length); data = $d; sig = $s }
} catch { return $null }
}
function HelperTrusted($p) { if (-not (Test-Path -LiteralPath $p)) { return $false }; $i = Get-Item -LiteralPath $p -Force; return (-not ($i.Attributes -band [IO.FileAttributes]::ReparsePoint)) -and ((Get-Acl -LiteralPath $p).GetOwner([Security.Principal.SecurityIdentifier]).Value -in @('S-1-5-18', 'S-1-5-32-544')) }
function HelperSave($p, $b) { $t = $p + '.tmp'; [IO.File]::WriteAllBytes($t, [byte[]]$b); Move-Item -LiteralPath $t -Destination $p -Force }
$hb = Join-Path $env:ProgramData 'Core'; $hd = Join-Path $hb 'WindowsUpdates'
$hok = (HelperTrusted $hb) -and (HelperTrusted $hd)
$ht = Join-Path $hd 'helper-accepted.txt'; $hs = Join-Path $hd 'helper-accepted.sig'; $hv = Join-Path $hd 'helper-accepted-version'
$floor = $HelperEmbedded
if ($hok) { try { $sv = [int]([IO.File]::ReadAllText($hv).Trim()); if ($sv -gt $floor) { $floor = $sv } } catch { } }
$best = $null
if ($hok) { $c = HelperCheck (HelperBytes $ht) (HelperBytes $hs); if ($c -and $c.version -ge $floor) { $best = $c } }
$rq = Split-Path -Parent $RequestPath
$c = HelperCheck (HelperBytes (Join-Path $rq 'helper-signed.txt')) (HelperBytes (Join-Path $rq 'helper-signed.sig'))
if ($c -and $c.version -ge $floor -and ($null -eq $best -or $c.version -ge $best.version)) {
$best = $c
if ($hok) { HelperSave $ht $c.data; HelperSave $hs $c.sig; HelperSave $hv ([Text.Encoding]::ASCII.GetBytes([string]$c.version)) }
}
if ($best -and $best.version -ge $HelperEmbedded) { $HelperRun = $best.body }
} catch { $HelperRun = $HelperBody }
& ([scriptblock]::Create($HelperRun))
"""";

	internal static string EncodedCommand(string requestPath) => Convert.ToBase64String(Encoding.Unicode.GetBytes(Bootstrap(requestPath)));

	internal static string Arguments(string requestPath) =>
		"-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand " + EncodedCommand(requestPath);

	// Task Scheduler XML (schema 1.2), the BitLocker guard's shape: SYSTEM runs it, the user may read and run it.
	internal static string TaskXml(string userSid, string requestPath, string system32)
	{
		if (!IsUserSid(userSid)) throw new ArgumentException("Not a user SID.", nameof(userSid));
		string command = system32.TrimEnd('\\') + @"\WindowsPowerShell\v1.0\powershell.exe";
		string sddl = $"D:P(A;;FA;;;SY)(A;;FA;;;BA)(A;;GRGX;;;{userSid})";
		return "<?xml version=\"1.0\" encoding=\"UTF-16\"?>\r\n"
			+ "<Task version=\"1.2\" xmlns=\"http://schemas.microsoft.com/windows/2004/02/mit/task\">\r\n"
			+ "  <RegistrationInfo>\r\n"
			+ "    <Author>Core</Author>\r\n"
			+ $"    <Description>Core (Eternal) {Version}: installs the Windows updates and drivers chosen in Core on the TV, makes a restore point before a graphics driver and can roll it back. Started by Core's Gaming Mode agent; does nothing else.</Description>\r\n"
			+ $"    <SecurityDescriptor>{SecurityElement.Escape(sddl)}</SecurityDescriptor>\r\n"
			+ "  </RegistrationInfo>\r\n"
			// At every boot the script only puts the driver policy back if a killed run left it lifted (the request it
			// would find was already handled: its nonce is remembered), then stops.
			+ "  <Triggers>\r\n"
			+ "    <BootTrigger>\r\n"
			+ "      <Enabled>true</Enabled>\r\n"
			+ "    </BootTrigger>\r\n"
			+ "  </Triggers>\r\n"
			+ "  <Principals>\r\n"
			+ "    <Principal id=\"System\">\r\n"
			+ "      <UserId>S-1-5-18</UserId>\r\n"
			+ "      <RunLevel>HighestAvailable</RunLevel>\r\n"
			+ "    </Principal>\r\n"
			+ "  </Principals>\r\n"
			+ "  <Settings>\r\n"
			+ "    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>\r\n"
			+ "    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>\r\n"
			+ "    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>\r\n"
			+ "    <AllowHardTerminate>true</AllowHardTerminate>\r\n"
			+ "    <StartWhenAvailable>false</StartWhenAvailable>\r\n"
			+ "    <AllowStartOnDemand>true</AllowStartOnDemand>\r\n"
			+ "    <Enabled>true</Enabled>\r\n"
			+ "    <Hidden>false</Hidden>\r\n"
			+ "    <Priority>7</Priority>\r\n"
			+ "    <ExecutionTimeLimit>PT4H</ExecutionTimeLimit>\r\n"
			+ "  </Settings>\r\n"
			+ "  <Actions Context=\"System\">\r\n"
			+ "    <Exec>\r\n"
			+ $"      <Command>{SecurityElement.Escape(command)}</Command>\r\n"
			+ $"      <Arguments>{SecurityElement.Escape(Arguments(requestPath))}</Arguments>\r\n"
			+ "    </Exec>\r\n"
			+ "  </Actions>\r\n"
			+ "</Task>\r\n";
	}

	// The script after its first line (sent compressed by Bootstrap; Source/WindowsUpdates.Tests checks the encoded command
	// stays well under Task Scheduler's limit and that it unpacks to exactly this). Every value it reads is checked here.
	internal const string Body = """"
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Version = 7
function Sid($o) { try { (Get-Acl -LiteralPath $o).GetOwner([Security.Principal.SecurityIdentifier]).Value } catch { '' } }
function SafeDir($p) {
if (Test-Path -LiteralPath $p) {
$i = Get-Item -LiteralPath $p -Force
if (($i.Attributes -band [IO.FileAttributes]::ReparsePoint) -or ((Sid $p) -notin @('S-1-5-18', 'S-1-5-32-544'))) { [IO.Directory]::Move($p, $p + '.untrusted-' + [guid]::NewGuid().ToString('N')) }
}
if (-not (Test-Path -LiteralPath $p)) { [void][IO.Directory]::CreateDirectory($p) }
& icacls.exe $p /setowner '*S-1-5-32-544' /Q | Out-Null
& icacls.exe $p /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' /Q | Out-Null
}
$base = Join-Path $env:ProgramData 'Core'
SafeDir $base
$dir = Join-Path $base 'WindowsUpdates'
SafeDir $dir
$liftPath = Join-Path $dir 'driver-policy-lift.json'
$policy = @(
@{ key = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate'; name = 'ExcludeWUDriversInQualityUpdate'; open = 0; closed = 1 },
@{ key = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\DriverSearching'; name = 'SearchOrderConfig'; open = 1; closed = 0 }
)
function ReadValue($k, $n) { try { return [int](Get-ItemProperty -LiteralPath $k -Name $n -ErrorAction Stop).$n } catch { return $null } }
function RestoreDrivers {
if (-not (Test-Path -LiteralPath $liftPath)) { return }
$saved = $null
try { $saved = [IO.File]::ReadAllText($liftPath) | ConvertFrom-Json } catch { }
foreach ($p in $policy) {
if ($saved) {
$e = @($saved.values) | Where-Object { [string]$_.name -eq $p.name } | Select-Object -First 1
if ($null -eq $e -or $null -eq $e.value) { Remove-ItemProperty -LiteralPath $p.key -Name $p.name -ErrorAction SilentlyContinue }
else { if (-not (Test-Path -LiteralPath $p.key)) { [void](New-Item -Path $p.key -Force) }; Set-ItemProperty -LiteralPath $p.key -Name $p.name -Value ([int]$e.value) -Type DWord }
} elseif ($null -ne (ReadValue $p.key $p.name)) { Set-ItemProperty -LiteralPath $p.key -Name $p.name -Value $p.closed -Type DWord }
}
Remove-Item -LiteralPath $liftPath -Force -ErrorAction SilentlyContinue
}
function LiftDrivers {
if (-not (Test-Path -LiteralPath $liftPath)) {
$values = @($policy | ForEach-Object { @{ name = $_.name; value = (ReadValue $_.key $_.name) } })
$t = $liftPath + '.tmp'; [IO.File]::WriteAllText($t, (@{ values = $values } | ConvertTo-Json -Depth 3 -Compress)); Move-Item -LiteralPath $t -Destination $liftPath -Force
}
foreach ($p in $policy) { if ($null -ne (ReadValue $p.key $p.name)) { Set-ItemProperty -LiteralPath $p.key -Name $p.name -Value $p.open -Type DWord } }
}
RestoreDrivers
$status = @{ helper = $Version; nonce = ''; op = ''; stage = 'running'; progress = 0.0; current = ''; results = @(); restart = $false; error = '' }
function Put {
$status.at = (Get-Date).ToUniversalTime().ToString('o'); $json = $status | ConvertTo-Json -Depth 4 -Compress
$t = Join-Path $dir ('status-' + [guid]::NewGuid().ToString('N') + '.tmp'); [IO.File]::WriteAllText($t, $json); Move-Item -LiteralPath $t -Destination (Join-Path $dir 'status.json') -Force
if ($status.op -and $status.op -notin @('search-drivers', 'controller-wake', 'clock-sync')) { $t = Join-Path $dir ('last-job-' + [guid]::NewGuid().ToString('N') + '.tmp'); [IO.File]::WriteAllText($t, $json); Move-Item -LiteralPath $t -Destination (Join-Path $dir 'last-job.json') -Force }
}
function Fail($code) { try { RestoreDrivers } catch { }; $status.stage = 'failed'; $status.error = $code; Put; exit 1 }
function RestartPending {
$s = @()
if (Test-Path -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $s += 'Windows Update RebootRequired' }
if (Test-Path -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $s += 'servicing RebootPending' }
$v = @(); try { $v = @((Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name PendingFileRenameOperations -ErrorAction Stop).PendingFileRenameOperations) } catch { }
$n = 0; $first = ''
for ($i = 0; $i -lt $v.Count; $i += 2) {
$t = ''; if ($i + 1 -lt $v.Count) { $t = ([string]$v[$i + 1]).Trim() }
if ($t.StartsWith('!')) { $t = $t.Substring(1).Trim() }
if ($t.StartsWith('\??\') -or $t.StartsWith('\\?\')) { $t = $t.Substring(4) }
if ($t -and (($t -match '^(?:[A-Za-z]:\\Windows|\\SystemRoot)\\(?:System32|SysWOW64)\\') -or ($t -match '^[A-Za-z]:\\Program Files(?: \(x86\))?\\(?:AMD|ATI Technologies)\\'))) { $n++; if (-not $first) { $first = $t } }
}
if ($n -gt 0) { $s += ('renames (' + $n + '; first ' + $first + ')') }
$status.restartSignal = ($s -join ' + ')
return ($s.Count -gt 0)
}
if (-not (Test-Path -LiteralPath $RequestPath)) { exit 0 }
try {
$f = Get-Item -LiteralPath $RequestPath -Force
if (($f.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $f.Length -gt 65536) { Fail 'bad-request' }
if (((Get-Date) - $f.LastWriteTime).TotalMinutes -gt 10) { exit 0 }
$q = [IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json
} catch { Fail 'bad-request' }
if ([string]$q.nonce -notmatch '^[0-9a-f]{32}$') { Fail 'bad-request' }
$status.nonce = [string]$q.nonce
$donePath = Join-Path $dir 'last-nonce'
if ((Test-Path -LiteralPath $donePath) -and ([IO.File]::ReadAllText($donePath).Trim() -eq $status.nonce)) { exit 0 }
[IO.File]::WriteAllText($donePath, $status.nonce)
$op = [string]$q.op
if ($op -notin @('install', 'restore-point', 'rollback-graphics', 'search-drivers', 'install-amd', 'controller-wake', 'clock-sync')) { Fail 'bad-request' }
$status.op = $op
$ids = @($q.ids | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' } | Select-Object -First 50)
Put
# controller-wake (7, docs/eternal/CONTROLLER-WAKE.md): Device Manager's "Allow this device to wake the computer"
# (WMI MSPower_DeviceWakeEnable) for the USB devices Core's agent chose (controllers, receivers, the Bluetooth radio; at
# most 64 instance IDs). Only devices Windows lists as wake-programmable change; arm turns wake on, disarm turns off only
# what Core itself turned on (kept in controller-wake.json, which also reports every device's state and the last wake
# source Windows logged). Idempotent: a device already on is left as it is.
#core-helper-signed-only
if ($op -eq 'controller-wake') {
$mode = [string]$q.mode
if ($mode -notin @('arm', 'disarm')) { Fail 'bad-request' }
$want = @($q.devices | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^USB\\[A-Za-z0-9&_.#{}\\-]{3,200}$' } | Select-Object -First 64)
$recPath = Join-Path $dir 'controller-wake.json'
$mine = @(); try { $mine = @(([IO.File]::ReadAllText($recPath) | ConvertFrom-Json).core | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^USB\\' } | Select-Object -First 256) } catch { }
function WakeAll { $m = @{}; foreach ($w in @(Get-CimInstance -Namespace 'root\wmi' -ClassName MSPower_DeviceWakeEnable -ErrorAction Stop)) { $m[([string]$w.InstanceName).ToUpperInvariant()] = $w }; return $m }
try { $all = WakeAll } catch { Fail 'wake-unavailable' }
function WakeFor($id) { $k = $id.ToUpperInvariant(); if ($all.ContainsKey($k + '_0')) { return $all[$k + '_0'] }; return $all[$k] }
$targets = $want; if ($mode -eq 'disarm') { $targets = $mine }
$errors = @{}
foreach ($id in $targets) {
$w = (WakeFor $id); if (-not $w) { continue }
$on = [bool]$w.Enable
try {
if ($mode -eq 'arm' -and -not $on) { Set-CimInstance -InputObject $w -Property @{ Enable = $true } -ErrorAction Stop; $mine += $id }
elseif ($mode -eq 'disarm' -and $on -and ($mine -contains $id)) { Set-CimInstance -InputObject $w -Property @{ Enable = $false } -ErrorAction Stop }
} catch { $errors[$id] = 'refused' }
}
try { $all = WakeAll } catch { }
$report = @(); $kept = @()
foreach ($id in $targets) { $w = (WakeFor $id); $armed = [bool]($w -and $w.Enable); $c = ($mine -contains $id) -and ($armed -or -not $w); $report += @{ id = $id; programmable = [bool]$w; armed = $armed; core = $c; error = [string]$errors[$id] } }
foreach ($id in ($mine | Select-Object -Unique)) { $w = (WakeFor $id); if ((-not $w) -or $w.Enable) { $kept += $id } }
$wake = ''; $wakeAt = ''
try { $e = Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Power-Troubleshooter'; Id = 1 } -MaxEvents 1 -ErrorAction Stop; $wake = [string](([xml]$e.ToXml()).Event.EventData.Data | Where-Object { $_.Name -eq 'WakeSourceText' } | Select-Object -First 1).'#text'; $wakeAt = $e.TimeCreated.ToUniversalTime().ToString('o') } catch { }
$rec = @{ helper = $Version; at = (Get-Date).ToUniversalTime().ToString('o'); mode = $mode; programmable = $all.Count; core = @($kept); devices = @($report); lastWake = $wake; lastWakeAt = $wakeAt }
$t = $recPath + '.tmp'; [IO.File]::WriteAllText($t, ($rec | ConvertTo-Json -Depth 4 -Compress)); Move-Item -LiteralPath $t -Destination $recPath -Force
$status.stage = 'done'; $status.progress = 1.0; Put; exit 0
}
# clock-sync (7, docs/eternal/CLOCK.md): the Windows Time service starts automatically and is running, syncs over NTP
# (only when it was set to sync from nothing; a domain's NT5DS and any server the user set are kept), with
# time.windows.com when no server is set at all; then it resyncs now (w32tm /resync /rediscover: the documented
# resync after rediscovering the sources). Writes clock-sync.json; never last-job.json.
if ($op -eq 'clock-sync') {
$clk = @{ helper = $Version; at = ''; startBefore = ''; server = ''; type = ''; changed = @(); resync = -1 }
try { $clk.startBefore = [string](Get-CimInstance -ClassName Win32_Service -Filter "Name='W32Time'" -ErrorAction Stop).StartMode } catch { Fail 'clock-unavailable' }
try {
if ($clk.startBefore -ne 'Auto') { Set-Service -Name W32Time -StartupType Automatic -ErrorAction Stop; $clk.changed += 'start' }
$tp = 'HKLM:\SYSTEM\CurrentControlSet\Services\W32Time\Parameters'
$clk.server = [string](Get-ItemProperty -LiteralPath $tp -Name NtpServer -ErrorAction SilentlyContinue).NtpServer
$clk.type = [string](Get-ItemProperty -LiteralPath $tp -Name Type -ErrorAction SilentlyContinue).Type
if (-not $clk.server.Trim()) { Set-ItemProperty -LiteralPath $tp -Name NtpServer -Value 'time.windows.com,0x9' -Type String; $clk.server = 'time.windows.com,0x9'; $clk.changed += 'server' }
if ($clk.type -notin @('NTP', 'NT5DS', 'AllSync')) { Set-ItemProperty -LiteralPath $tp -Name Type -Value 'NTP' -Type String; $clk.changed += 'type' }
if ((Get-Service -Name W32Time).Status -ne 'Running') { Start-Service -Name W32Time -ErrorAction Stop; $clk.changed += 'running'; Start-Sleep -Seconds 2 }
$w32 = Join-Path $env:SystemRoot 'System32\w32tm.exe'
if (($clk.changed -contains 'server') -or ($clk.changed -contains 'type')) { & $w32 /config /update | Out-Null }
& $w32 /resync /rediscover | Out-Null; $clk.resync = [int]$LASTEXITCODE
} catch { $clk.error = 'refused' }
$clk.at = (Get-Date).ToUniversalTime().ToString('o')
$cp = Join-Path $dir 'clock-sync.json'; $t = $cp + '.tmp'; [IO.File]::WriteAllText($t, ($clk | ConvertTo-Json -Depth 3 -Compress)); Move-Item -LiteralPath $t -Destination $cp -Force
if ($clk.error -or $clk.resync -ne 0) { Fail 'clock-sync' }
$status.stage = 'done'; $status.progress = 1.0; Put; exit 0
}
#core-helper-signed-only-end
function RestorePoint {
$k = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore'
$old = (Get-ItemProperty -LiteralPath $k -Name SystemRestorePointCreationFrequency -ErrorAction SilentlyContinue).SystemRestorePointCreationFrequency
try {
Set-ItemProperty -LiteralPath $k -Name SystemRestorePointCreationFrequency -Value 0 -Type DWord
try { Enable-ComputerRestore -Drive ($env:SystemDrive + '\') } catch { }
$before = @(Get-ComputerRestorePoint -ErrorAction SilentlyContinue).Count
Checkpoint-Computer -Description 'Core: before a graphics driver update' -RestorePointType DEVICE_DRIVER_INSTALL
return (@(Get-ComputerRestorePoint -ErrorAction SilentlyContinue).Count -gt $before)
} catch { return $false }
finally { if ($null -eq $old) { Remove-ItemProperty -LiteralPath $k -Name SystemRestorePointCreationFrequency -ErrorAction SilentlyContinue } else { Set-ItemProperty -LiteralPath $k -Name SystemRestorePointCreationFrequency -Value $old -Type DWord } }
}
if ($op -eq 'restore-point') {
if (RestorePoint) { $status.stage = 'done'; $status.progress = 1.0; Put; exit 0 } else { Fail 'restore-point' }
}
function AmdSigned($f) { try { $sig = Get-AuthenticodeSignature -LiteralPath $f; return ($sig.Status -eq 'Valid' -and $sig.SignerCertificate.Subject -match 'O="?Advanced Micro Devices') } catch { return $false } }
function Beat { if ($status.progress -lt 0.95) { $status.progress = [Math]::Round($status.progress + 0.002, 3) }; Put }
function TreeKill($id) { foreach ($c in @(Get-CimInstance -ClassName Win32_Process -Filter ('ParentProcessId=' + [int]$id) -ErrorAction SilentlyContinue)) { TreeKill $c.ProcessId }; Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
function KillUnder($root) { foreach ($c in @(Get-CimInstance -ClassName Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase) })) { TreeKill $c.ProcessId } }
function RunHidden($file, $arguments, $cwd, $seconds, $out) {
$si = New-Object Diagnostics.ProcessStartInfo; $si.FileName = $file; $si.Arguments = $arguments; $si.WorkingDirectory = $cwd; $si.UseShellExecute = $false; $si.CreateNoWindow = $true
if ($out) { $si.RedirectStandardOutput = $true; $si.RedirectStandardError = $true }
$p = [Diagnostics.Process]::Start($si); $o = $null; $e = $null
if ($out) { $o = $p.StandardOutput.ReadToEndAsync(); $e = $p.StandardError.ReadToEndAsync() }
$deadline = (Get-Date).AddSeconds($seconds); $code = $null
while ($null -eq $code) { if ($p.WaitForExit(15000)) { $p.WaitForExit(); $code = $p.ExitCode } elseif ((Get-Date) -gt $deadline) { TreeKill $p.Id; $code = -1 } else { Beat } }
if ($out) { try { [IO.File]::WriteAllText($out, [string]$o.Result + [string]$e.Result) } catch { } }
return $code
}
# AMD's package over HTTPS with AMD's Referer: 2 minutes at most for the answer, 2 minutes at most without a byte, 3 hours
# in all, a beat in status.json every 15 seconds (the agent waits only for a helper that moves).
function Download($url, $file) {
Add-Type -AssemblyName System.Net.Http
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$c = New-Object Net.Http.HttpClient; $c.Timeout = [TimeSpan]::FromMinutes(2)
$in = $null; $outFile = $null
try {
$m = New-Object Net.Http.HttpRequestMessage([Net.Http.HttpMethod]::Get, $url)
$m.Headers.Referrer = [Uri]'https://www.amd.com/'; [void]$m.Headers.TryAddWithoutValidation('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
$r = $c.SendAsync($m, [Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
if (-not $r.IsSuccessStatusCode) { throw 'download refused' }
$total = $r.Content.Headers.ContentLength
$in = $r.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
$outFile = [IO.File]::Create($file)
$buf = New-Object byte[] 1048576; $got = [long]0; $deadline = (Get-Date).AddHours(3); $beat = (Get-Date).AddSeconds(15)
while ($true) {
$t = $in.ReadAsync($buf, 0, $buf.Length)
if (-not $t.Wait(120000)) { throw 'download stalled' }
$n = $t.Result; if ($n -le 0) { break }
$outFile.Write($buf, 0, $n); $got += $n
if ((Get-Date) -gt $deadline) { throw 'download too long' }
if ((Get-Date) -gt $beat) { $beat = (Get-Date).AddSeconds(15); if ($total -gt 0) { $status.progress = [Math]::Round(0.05 + 0.3 * $got / $total, 3) }; Put }
}
if ($total -gt 0 -and $got -ne $total) { throw 'download short' }
} finally { if ($outFile) { $outFile.Dispose() }; if ($in) { $in.Dispose() }; $c.Dispose() }
}
function FindSetup($root) { foreach ($c in @((Join-Path $root 'Setup.exe'), (Join-Path $root 'Bin64\Setup.exe'))) { if (Test-Path -LiteralPath $c -PathType Leaf) { return $c } }; return $null }
function Weight($root) { $n = 0; $b = 0; foreach ($i in @(Get-ChildItem -LiteralPath $root -Recurse -Force -File -ErrorAction SilentlyContinue)) { $n++; $b += $i.Length }; return [string]$n + ':' + [string]$b }
function Wipe($p) { if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue } }
# AMD's package is a self-extracting archive (AMD documents -INSTALL for the Setup.exe inside it, not for the package).
# It is unpacked into the protected amd\extract folder only: first with Windows' own tar (libarchive reads 7-Zip
# self-extractors), else by the package itself, which always unpacks to C:\AMD\AMD-Software-Installer: that folder's
# parent is made protected first (a link or a folder owned by someone else is moved aside), whatever the package starts
# once it has unpacked is stopped, and the finished folder is moved into amd\extract. Nothing runs from a folder a user
# can write to.
function Unpack($pkg, $dest) {
Wipe $dest; [void][IO.Directory]::CreateDirectory($dest)
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (Test-Path -LiteralPath $tar -PathType Leaf) {
$status.amd.tarExit = RunHidden $tar ('-xf "' + $pkg + '" -C "' + $dest + '"') $dest 1800 $null
if ($status.amd.tarExit -eq 0 -and (FindSetup $dest)) { $status.amd.extractedBy = 'tar'; return (FindSetup $dest) }
Wipe $dest; [void][IO.Directory]::CreateDirectory($dest)
}
$root = Join-Path $env:SystemDrive 'AMD'
SafeDir $root
$out = Join-Path $root 'AMD-Software-Installer'
Wipe $out
if (Test-Path -LiteralPath $out) { return $null }
$si = New-Object Diagnostics.ProcessStartInfo; $si.FileName = $pkg; $si.WorkingDirectory = $root; $si.UseShellExecute = $false; $si.CreateNoWindow = $true
$p = [Diagnostics.Process]::Start($si); $last = ''; $same = 0
for ($t = 0; $t -lt 180; $t++) {
$exited = $p.WaitForExit(5000)
if (FindSetup $out) { $w = Weight $out; if ($w -eq $last) { $same++ } else { $same = 0; $last = $w } }
if ($same -ge 3 -or ($exited -and $same -ge 1)) { break }
if ($exited -and $t -ge 6 -and -not (FindSetup $out)) { break }
Beat
}
if (-not $p.HasExited) { TreeKill $p.Id }
KillUnder $out
$status.amd.packageExit = $(if ($p.HasExited) { $p.ExitCode } else { -1 })
if (-not (FindSetup $out)) { Wipe $out; return $null }
$i = Get-Item -LiteralPath $out -Force
if (($i.Attributes -band [IO.FileAttributes]::ReparsePoint) -or ((Sid $out) -notin @('S-1-5-18', 'S-1-5-32-544'))) { Wipe $out; return $null }
Wipe $dest; [IO.Directory]::Move($out, $dest)
& icacls.exe $dest /reset /T /C /Q | Out-Null
$status.amd.extractedBy = 'package'
return (FindSetup $dest)
}
# Unpack, check Setup.exe is AMD's, run it silently (its result log and console output kept in amd\logs), then remove the
# unpacked files whatever happened. The reason for a failure stays in status.amd.reason (and in last-job.json).
function InstallAmd($pkg) {
$extract = Join-Path $amdDir 'extract'; $logs = Join-Path $amdDir 'logs'
SafeDir $logs
$status.amd.log = Join-Path $logs 'install-result.log'; $status.amd.detail = Join-Path $logs 'install-detail.log'; $status.amd.reports = Join-Path $env:ProgramFiles 'AMD\CIM\Reports'
Remove-Item -LiteralPath $status.amd.log, $status.amd.detail -Force -ErrorAction SilentlyContinue
$status.current = 'unpack'; $status.progress = 0.4; Put
$setup = $null
try { $setup = Unpack $pkg $extract } catch { $setup = $null }
if (-not $setup) { Wipe $extract; $status.amd.reason = 'extract'; return $false }
if (-not (AmdSigned $setup)) { Wipe $extract; $status.amd.reason = 'setup-signature'; return $false }
if ($ids.Count -gt 0) { $status.current = $ids[0] } else { $status.current = '' }
$status.progress = 0.6; Put
$code = RunHidden $setup ('-INSTALL -OUTPUT detail -LOG "' + $status.amd.log + '"') (Split-Path -Parent $setup) 5400 $status.amd.detail
$status.amd.exitCode = $code
$result = $null
try { if ((Test-Path -LiteralPath $status.amd.log) -and ([IO.File]::ReadAllText($status.amd.log) -match 'ResultCode\W{0,4}(\d)')) { $result = [int]$Matches[1] } } catch { }
$status.amd.resultCode = $result
Wipe $extract
if ($code -eq -1) { $status.amd.reason = 'timeout'; return $false }
if (($code -ne 0 -and $code -ne 3010) -or $result -eq 1 -or $result -eq 2) { $status.amd.reason = 'setup-exit'; return $false }
return $true
}
$amdDir = Join-Path $dir 'amd'
if ($op -eq 'install-amd') {
$url = [string]$q.url
if ($url -notmatch '^https://drivers\.amd\.com/drivers/[A-Za-z0-9._\-]{8,120}\.exe$' -or $ids.Count -ne 1) { Fail 'bad-request' }
SafeDir $amdDir
$status.amd = @{ url = $url; reason = '' }
if (RestartPending) { $status.amd.reason = 'restart-pending'; Fail 'restart-pending' }
$new = Join-Path $amdDir 'adrenalin-new.exe'; $newUrl = Join-Path $amdDir 'adrenalin-new.url'; $current = Join-Path $amdDir 'adrenalin-current.exe'; $previous = Join-Path $amdDir 'adrenalin-previous.exe'
$drive = Get-PSDrive -Name $env:SystemDrive.TrimEnd(':') -ErrorAction SilentlyContinue
if ($drive -and $drive.Free -lt 8GB) { $status.amd.reason = 'disk'; Fail 'disk-full' }
if ([bool]$q.restorePoint -and -not (RestorePoint)) { Fail 'restore-point' }
$status.current = 'download'; $status.progress = 0.05; Put
# A package this helper downloaded and checked for the same release before (an install that failed) is used again.
$reuse = (Test-Path -LiteralPath $new) -and (Test-Path -LiteralPath $newUrl) -and ([IO.File]::ReadAllText($newUrl).Trim() -eq $url) -and (AmdSigned $new)
if (-not $reuse) {
Remove-Item -LiteralPath $new, $newUrl -Force -ErrorAction SilentlyContinue
try { Download $url $new } catch { Remove-Item -LiteralPath $new -Force -ErrorAction SilentlyContinue; $status.amd.reason = 'download'; Fail 'offline' }
if (-not (AmdSigned $new)) { Remove-Item -LiteralPath $new -Force -ErrorAction SilentlyContinue; $status.amd.reason = 'signature'; Fail 'signature' }
[IO.File]::WriteAllText($newUrl, $url)
}
$status.amd.package = $new
if (-not (InstallAmd $new)) { $status.results += @{ id = $ids[0]; code = 4; hresult = [int]$status.amd.exitCode }; Fail $(if ($status.amd.reason -eq 'timeout') { 'timeout' } else { 'failed' }) }
if (Test-Path -LiteralPath $current) { Move-Item -LiteralPath $current -Destination $previous -Force }
Move-Item -LiteralPath $new -Destination $current -Force; Remove-Item -LiteralPath $newUrl -Force -ErrorAction SilentlyContinue
$status.results += @{ id = $ids[0]; code = 2; hresult = 0; restart = $true }; $status.restart = $true; $status.stage = 'done'; $status.progress = 1.0; Put; exit 0
}
if ($op -eq 'rollback-graphics') {
$provider = [string]$q.provider
if ($provider -notmatch '^[A-Za-z0-9 .,()&-]{2,60}$') { Fail 'bad-request' }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class CoreRollback {
[StructLayout(LayoutKind.Sequential)] public struct DevInfo { public int cbSize; public Guid ClassGuid; public int DevInst; public IntPtr Reserved; }
[DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiGetClassDevsW(ref Guid g, IntPtr e, IntPtr w, int f);
[DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInfo(IntPtr s, int i, ref DevInfo d);
[DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetupDiGetDeviceInstanceIdW(IntPtr s, ref DevInfo d, StringBuilder b, int n, out int r);
[DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
[DllImport("newdev.dll", SetLastError = true)] static extern bool DiRollbackDriver(IntPtr s, ref DevInfo d, IntPtr w, int f, out bool reboot);
public static int Run(string id, out bool reboot) {
reboot = false; Guid display = new Guid("4d36e968-e325-11ce-bfc1-08002be10318");
IntPtr set = SetupDiGetClassDevsW(ref display, IntPtr.Zero, IntPtr.Zero, 2);
if (set == new IntPtr(-1)) return -1;
try {
for (int i = 0; ; i++) {
DevInfo d = new DevInfo(); d.cbSize = Marshal.SizeOf(typeof(DevInfo));
if (!SetupDiEnumDeviceInfo(set, i, ref d)) return -2;
StringBuilder b = new StringBuilder(512); int r;
if (!SetupDiGetDeviceInstanceIdW(set, ref d, b, b.Capacity, out r)) continue;
if (!string.Equals(b.ToString(), id, StringComparison.OrdinalIgnoreCase)) continue;
return DiRollbackDriver(set, ref d, IntPtr.Zero, 1, out reboot) ? 0 : Marshal.GetLastWin32Error();
}
} finally { SetupDiDestroyDeviceInfoList(set); }
}
}
'@
$devices = @(Get-CimInstance -ClassName Win32_PnPSignedDriver -Filter "DeviceClass='DISPLAY'" | Where-Object { $_.DriverProviderName -like ('*' + $provider + '*') -and $_.DeviceID })
if ($devices.Count -eq 0) { Fail 'no-device' }
$done = 0
foreach ($d in $devices) { $r = $false; $code = [CoreRollback]::Run([string]$d.DeviceID, [ref]$r); $status.results += @{ id = 'device'; code = $code }; if ($code -eq 0) { $done++; if ($r) { $status.restart = $true } } }
if ($done -eq 0) {
$previous = Join-Path $amdDir 'adrenalin-previous.exe'
if ($provider -match 'Advanced Micro Devices' -and (Test-Path -LiteralPath $previous) -and (AmdSigned $previous)) {
$status.amd = @{ package = $previous; reason = '' }
if (RestartPending) { $status.amd.reason = 'restart-pending'; Fail 'restart-pending' }
if (InstallAmd $previous) { $done = 1; $status.restart = $true; Move-Item -LiteralPath $previous -Destination (Join-Path $amdDir 'adrenalin-current.exe') -Force }
}
}
if ($done -eq 0) { Fail 'no-previous' }
$status.stage = 'done'; $status.progress = 1.0; Put; exit 0
}
if ($op -eq 'search-drivers') {
try {
LiftDrivers
$s = New-Object -ComObject Microsoft.Update.Session
$s.ClientApplicationID = 'Core'
$searcher = $s.CreateUpdateSearcher()
$searcher.Online = $true
$found = $searcher.Search("IsInstalled=0 and IsHidden=0 and Type='Driver'")
# The driver each present device runs now, by its hardware IDs (then its compatible IDs), so Core can leave out an offer
# that is not newer than what is installed (Windows ranks drivers by date, then version).
$installed = @{}
try {
$signed = @{}; foreach ($d in @(Get-CimInstance -ClassName Win32_PnPSignedDriver -ErrorAction Stop)) { if ($d.DeviceID) { $signed[[string]$d.DeviceID] = $d } }
$entities = @(Get-CimInstance -ClassName Win32_PnPEntity -ErrorAction Stop)
foreach ($pass in @('HardwareID', 'CompatibleID')) { foreach ($e in $entities) { $sd = $signed[[string]$e.DeviceID]; if (-not $sd) { continue }; foreach ($h in @($e.$pass)) { if (-not $h) { continue }; $k = ([string]$h).ToUpperInvariant(); if (-not $installed.ContainsKey($k)) { $installed[$k] = @{ version = [string]$sd.DriverVersion; date = $(if ($sd.DriverDate) { ([datetime]$sd.DriverDate).ToString('yyyy-MM-dd') } else { '' }) } } } } }
} catch { }
$list = @()
foreach ($u in $found.Updates) {
if ($list.Count -ge 100) { break }
$hw = ([string]$u.DriverHardwareID).ToUpperInvariant(); $cur = $null; if ($hw) { $cur = $installed[$hw] }
$offered = ''; try { if ($u.DriverVerDate) { $offered = ([datetime]$u.DriverVerDate).ToString('yyyy-MM-dd') } } catch { }
$list += @{ id = [string]$u.Identity.UpdateID; title = [string]$u.Title; driverClass = [string]$u.DriverClass; provider = [string]$u.DriverProvider; manufacturer = [string]$u.DriverManufacturer; model = [string]$u.DriverModel; bytes = [long]$u.MaxDownloadSize; reboot = [int]$u.InstallationBehavior.RebootBehavior; hardwareId = $hw; date = $offered; installedVersion = $(if ($cur) { $cur.version } else { '' }); installedDate = $(if ($cur) { $cur.date } else { '' }) }
}
$status.drivers = $list
} catch { $status.results += @{ id = 'session'; code = 4; hresult = [int]$_.Exception.HResult }; Fail 'failed' }
finally { RestoreDrivers }
$status.stage = 'done'; $status.progress = 1.0; Put; exit 0
}
if ($ids.Count -eq 0) { Fail 'bad-request' }
if ([bool]$q.drivers) { LiftDrivers }
try {
$s = New-Object -ComObject Microsoft.Update.Session
$s.ClientApplicationID = 'Core'
$searcher = $s.CreateUpdateSearcher()
$coll = New-Object -ComObject Microsoft.Update.UpdateColl
# An update already installed by the time it is asked for (Defender updates itself) counts as installed; one Windows
# Update no longer knows is reported as gone, and the agent's next search tells whether it went in.
foreach ($id in $ids) {
$found = $searcher.Search("UpdateID='" + $id + "'")
$hit = $false
foreach ($u in $found.Updates) { $hit = $true; if ($u.IsInstalled) { $status.results += @{ id = [string]$u.Identity.UpdateID; code = 2; hresult = 0; already = $true } } else { if (-not $u.EulaAccepted) { $u.AcceptEula() }; [void]$coll.Add($u) } }
if (-not $hit) { $status.results += @{ id = $id; code = 0; hresult = 0; gone = $true } }
}
if ($coll.Count -eq 0) { RestoreDrivers; if (RestartPending) { $status.restart = $true }; $status.stage = 'done'; $status.progress = 1.0; Put; exit 0 }
if ([bool]$q.restorePoint -and -not (RestorePoint)) { Fail 'restore-point' }
$status.current = 'download'; $status.progress = 0.05; Put
$dl = $s.CreateUpdateDownloader(); $dl.Updates = $coll; [void]$dl.Download()
$status.progress = 0.5; Put
$n = $coll.Count
for ($k = 0; $k -lt $n; $k++) {
$u = $coll.Item($k)
$one = New-Object -ComObject Microsoft.Update.UpdateColl; [void]$one.Add($u)
$status.current = [string]$u.Identity.UpdateID; Put
$ins = $s.CreateUpdateInstaller(); $ins.ForceQuiet = $true; $ins.Updates = $one
try {
$r = $ins.Install(); $ur = $null; try { $ur = $r.GetUpdateResult(0) } catch { }
$code = [int]$r.ResultCode; $hr = [int]$r.HResult; if ($ur) { $code = [int]$ur.ResultCode; $hr = [int]$ur.HResult }
$again = [bool]$r.RebootRequired -or ($ur -and [bool]$ur.RebootRequired)
$status.results += @{ id = [string]$u.Identity.UpdateID; code = $code; hresult = $hr; restart = $again }; if ($again) { $status.restart = $true }
}
catch { $status.results += @{ id = [string]$u.Identity.UpdateID; code = 4; hresult = [int]$_.Exception.HResult } }
$status.progress = 0.5 + 0.5 * ($k + 1) / $n; Put
}
RestoreDrivers
if (RestartPending) { $status.restart = $true }
$status.current = ''; $status.stage = 'done'; Put; exit 0
} catch { $status.results += @{ id = 'session'; code = 4; hresult = [int]$_.Exception.HResult }; Fail 'failed' }
finally { RestoreDrivers }
"""";
}
