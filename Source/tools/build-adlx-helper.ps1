# Eternal Core 3.5.7 (docs/eternal/GAME-SETTINGS.md, "The helper"): builds quick settings' AMD helper, adlx_helper.exe,
# from the sources in the repository, so the shipped helper carries what Program.cs says (Wait for vertical refresh since
# 3.5.4). Run by .github/workflows/eternal-release.yml on windows-latest before the installer is built.
#
# Nothing is downloaded. The inputs are all in the repository: Program.cs, the GoTweaks AMD classes (MIT) and AMD's ADLX
# C# binding (ADLXDepends/*.cs, which P/Invokes ADLXCSharpBind.dll, both already redistributed under the ADLX SDK
# licence in quick_settings/amd/LICENSES.txt). The ADLX runtime itself (amdadlx64.dll) ships with AMD's driver on the PC.
# The compiler is the one build_amd.bat uses, Windows' in-box .NET Framework 4.8 C# compiler (C# 5), pinned by its version
# line: the build stops if the runner's compiler is not 4.8.x. Its output is not byte-reproducible (the compiler stamps a
# time and an MVID), so the build is verified by what the helper must contain instead.
param(
    [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
)
$ErrorActionPreference = 'Stop'
$amd = Join-Path $Root 'Source\GamingModeDeckyPlugin\quick_settings\amd'
$shipped = Join-Path $Root 'Source\Playhub\Assets\GamingModeDeckyPlugin\gaming-mode\quick_settings\amd'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw "The .NET Framework 4.8 C# compiler was not found at $csc." }
$version = (& $csc /? 2>&1 | Select-Object -First 1 | Out-String).Trim()
Write-Host "Compiler: $version"
if ($version -notmatch 'version 4\.8\.') { throw "Unexpected C# compiler ($version): the helper is pinned to the in-box .NET Framework 4.8 compiler." }
$out = Join-Path ([IO.Path]::GetTempPath()) ('adlx-helper-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $out | Out-Null
$built = Join-Path $out 'adlx_helper.exe'
Push-Location $amd
try {
    & $csc /nologo /platform:x64 /optimize "/out:$built" '/recurse:*.cs'
    if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE." }
} finally { Pop-Location }
$bytes = [IO.File]::ReadAllBytes($built)
if ($bytes.Length -lt 4096 -or $bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) { throw 'The helper is not a Windows executable.' }
# The commands the plugin relies on, as the helper's own string literals (UTF-16 in the assembly's user strings).
$even = [Text.Encoding]::Unicode.GetString($bytes)
$odd = [Text.Encoding]::Unicode.GetString($bytes, 1, $bytes.Length - 1)
foreach ($word in @('status', 'set-batch', 'wfvr', 'antilag', 'afmf', 'chill_min')) {
    if (-not ($even.Contains($word) -or $odd.Contains($word))) { throw "The helper does not contain '$word'." }
}
foreach ($target in @($amd, $shipped)) {
    if (Test-Path -LiteralPath $target) { Copy-Item -LiteralPath $built -Destination (Join-Path $target 'adlx_helper.exe') -Force }
}
$hash = (Get-FileHash -LiteralPath $built -Algorithm SHA256).Hash
Write-Host "adlx_helper.exe built from source: $($bytes.Length) bytes, SHA-256 $hash"
Remove-Item -LiteralPath $out -Recurse -Force
