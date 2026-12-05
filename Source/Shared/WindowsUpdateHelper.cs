using System;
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
internal static class WindowsUpdateHelper
{
	internal const string TaskName = @"\Core\Windows updates";
	internal const string RequestFileName = "request.json";
	internal const string StatusFolder = @"Core\WindowsUpdates";
	internal const string StatusFileName = "status.json";
	internal const int Version = 3;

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
	// short fixed bootstrap sets $RequestPath, unpacks the constant Body and runs it. Nothing in it comes from a request.
	internal static string Bootstrap(string requestPath)
	{
		if (!ValidRequestPath(requestPath)) throw new ArgumentException("Not a request path.", nameof(requestPath));
		using var packed = new System.IO.MemoryStream();
		using (var zip = new System.IO.Compression.GZipStream(packed, System.IO.Compression.CompressionLevel.SmallestSize, leaveOpen: true))
		{
			byte[] body = new UTF8Encoding(false).GetBytes(Body);
			zip.Write(body, 0, body.Length);
		}
		return "$RequestPath = '" + requestPath + "'\n"
			+ "$z = New-Object IO.Compression.GZipStream((New-Object IO.MemoryStream(,[Convert]::FromBase64String('" + Convert.ToBase64String(packed.ToArray()) + "'))), [IO.Compression.CompressionMode]::Decompress)\n"
			+ "$r = New-Object IO.StreamReader($z, (New-Object Text.UTF8Encoding($false)))\n"
			+ "& ([scriptblock]::Create($r.ReadToEnd()))\n";
	}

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
$Version = 3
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
function Put { $status.at = (Get-Date).ToUniversalTime().ToString('o'); $t = Join-Path $dir ('status-' + [guid]::NewGuid().ToString('N') + '.tmp'); [IO.File]::WriteAllText($t, ($status | ConvertTo-Json -Depth 4 -Compress)); Move-Item -LiteralPath $t -Destination (Join-Path $dir 'status.json') -Force }
function Fail($code) { RestoreDrivers; $status.stage = 'failed'; $status.error = $code; Put; exit 1 }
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
if ($op -notin @('install', 'restore-point', 'rollback-graphics', 'search-drivers', 'install-amd')) { Fail 'bad-request' }
$status.op = $op
$ids = @($q.ids | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' } | Select-Object -First 50)
Put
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
function RunAmd($f) { $si = New-Object Diagnostics.ProcessStartInfo; $si.FileName = $f; $si.Arguments = '-INSTALL -OUTPUT detail'; $si.UseShellExecute = $false; $si.CreateNoWindow = $true; $p = [Diagnostics.Process]::Start($si); $p.WaitForExit(); return $p.ExitCode }
$amdDir = Join-Path $dir 'amd'
if ($op -eq 'install-amd') {
$url = [string]$q.url
if ($url -notmatch '^https://drivers\.amd\.com/drivers/[A-Za-z0-9._\-]{8,120}\.exe$' -or $ids.Count -ne 1) { Fail 'bad-request' }
SafeDir $amdDir
$new = Join-Path $amdDir 'adrenalin-new.exe'; $current = Join-Path $amdDir 'adrenalin-current.exe'; $previous = Join-Path $amdDir 'adrenalin-previous.exe'
if ([bool]$q.restorePoint -and -not (RestorePoint)) { Fail 'restore-point' }
$status.current = 'download'; $status.progress = 0.05; Put
try { Invoke-WebRequest -Uri $url -OutFile $new -UseBasicParsing -Headers @{ Referer = 'https://www.amd.com/' } -UserAgent 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } catch { Fail 'offline' }
if (-not (AmdSigned $new)) { Remove-Item -LiteralPath $new -Force -ErrorAction SilentlyContinue; Fail 'signature' }
$status.current = $ids[0]; $status.progress = 0.5; Put
$code = RunAmd $new
if ($code -ne 0 -and $code -ne 3010) { $status.results += @{ id = $ids[0]; code = 4; hresult = $code }; Fail 'failed' }
if (Test-Path -LiteralPath $current) { Move-Item -LiteralPath $current -Destination $previous -Force }
Move-Item -LiteralPath $new -Destination $current -Force
$status.results += @{ id = $ids[0]; code = 2; hresult = 0 }; $status.restart = $true; $status.stage = 'done'; $status.progress = 1.0; Put; exit 0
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
$code = RunAmd $previous
if ($code -eq 0 -or $code -eq 3010) { $done = 1; $status.restart = $true; Move-Item -LiteralPath $previous -Destination (Join-Path $amdDir 'adrenalin-current.exe') -Force }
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
$list = @()
foreach ($u in $found.Updates) {
if ($list.Count -ge 100) { break }
$list += @{ id = [string]$u.Identity.UpdateID; title = [string]$u.Title; driverClass = [string]$u.DriverClass; provider = [string]$u.DriverProvider; manufacturer = [string]$u.DriverManufacturer; model = [string]$u.DriverModel; bytes = [long]$u.MaxDownloadSize; reboot = [int]$u.InstallationBehavior.RebootBehavior }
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
foreach ($id in $ids) {
$found = $searcher.Search("UpdateID='" + $id + "'")
foreach ($u in $found.Updates) { if (-not $u.IsInstalled) { if (-not $u.EulaAccepted) { $u.AcceptEula() }; [void]$coll.Add($u) } }
}
if ($coll.Count -eq 0) { RestoreDrivers; $status.stage = 'done'; $status.progress = 1.0; Put; exit 0 }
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
try { $r = $ins.Install(); $status.results += @{ id = [string]$u.Identity.UpdateID; code = [int]$r.ResultCode; hresult = [int]$r.HResult }; if ($r.RebootRequired) { $status.restart = $true } }
catch { $status.results += @{ id = [string]$u.Identity.UpdateID; code = 4; hresult = [int]$_.Exception.HResult } }
$status.progress = 0.5 + 0.5 * ($k + 1) / $n; Put
}
RestoreDrivers
$status.current = ''; $status.stage = 'done'; Put; exit 0
} catch { $status.results += @{ id = 'session'; code = 4; hresult = [int]$_.Exception.HResult }; Fail 'failed' }
finally { RestoreDrivers }
"""";
}
