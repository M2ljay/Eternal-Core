#requires -Version 7.0
# Eternal Core Mark IV (docs/eternal/GAUNTLET.md): turns one Eternal-Gauntlet build into the folder Core bundles,
# Assets\DeckyRuntime\Gauntlet-<major>\, with its GPLv2 obligations and provenance:
#   PluginLoader.exe, PluginLoader_noconsole.exe  the two loaders (console and windowless) built from the pinned commit;
#   LICENSE                                       Gauntlet's GPLv2 text, as in the repository;
#   NOTICE.txt                                    what this is, its upstream, and where the source is (repository + commit);
#   SOURCE.json                                   the same, machine-readable, with the source archive's SHA-256;
#   sources\Eternal-Gauntlet-<commit>.zip         the corresponding source (git archive of that exact commit);
#   PACKAGE-MANIFEST.json                         every file above with its size and SHA-256 (written last).
# Called by .github/workflows/eternal-release.yml after the build; build-update-preview.ps1 and the app verify the result.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Pins,
    [Parameter(Mandatory)][int]$Major,
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$Console,
    [Parameter(Mandatory)][string]$Background,
    [Parameter(Mandatory)][string]$Output,
    [string]$BuildUrl = '')

$ErrorActionPreference = 'Stop'
# Absolute paths: git runs with -C in the Gauntlet checkout and would resolve a relative output there.
$Source = [IO.Path]::GetFullPath($Source, (Get-Location).Path)
$Output = [IO.Path]::GetFullPath($Output, (Get-Location).Path)
$pinFile = Get-Content -LiteralPath $Pins -Raw | ConvertFrom-Json
$line = @($pinFile.lines | Where-Object { $_.major -eq $Major })
if ($line.Count -ne 1) { throw "No pinned Eternal-Gauntlet line $Major." }
$line = $line[0]
$commit = [string]$line.commit
if ($commit -cnotmatch '^[0-9a-f]{40}$') { throw 'The pinned commit must be a full SHA-1.' }
$head = (& git -C $Source rev-parse HEAD).Trim()
if ($LASTEXITCODE -or $head -cne $commit) { throw "The Gauntlet checkout is at $head, not the pinned $commit." }

$folder = Join-Path $Output ([string]$line.folder)
if (Test-Path -LiteralPath $folder) { Remove-Item -LiteralPath $folder -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $folder 'sources') | Out-Null
Copy-Item -LiteralPath $Console -Destination (Join-Path $folder 'PluginLoader.exe')
Copy-Item -LiteralPath $Background -Destination (Join-Path $folder 'PluginLoader_noconsole.exe')
Copy-Item -LiteralPath (Join-Path $Source 'LICENSE') -Destination (Join-Path $folder 'LICENSE')

$archiveName = "sources/Eternal-Gauntlet-$commit.zip"
$archive = Join-Path $folder $archiveName
& git -C $Source -c core.autocrlf=false archive --format=zip --prefix="Eternal-Gauntlet-$($commit.Substring(0, 7))/" -o $archive $commit
if ($LASTEXITCODE) { throw 'git archive failed.' }
$repositoryUrl = "https://github.com/$($pinFile.repository)"
$builtAt = [DateTimeOffset]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ', [Globalization.CultureInfo]::InvariantCulture)
$source = [ordered]@{
    schema = 1
    name = 'Eternal-Gauntlet'
    version = [string]$line.version
    major = $Major
    client = [string]$line.client
    repository = $repositoryUrl
    branch = [string]$line.branch
    commit = $commit
    sourceUrl = "$repositoryUrl/archive/$commit.zip"
    sourceArchive = $archiveName
    sourceSha256 = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    license = 'GPL-2.0'
    upstream = 'https://github.com/SteamDeckHomebrew/decky-loader'
    modified = $true
    builtAt = $builtAt
    build = $BuildUrl
}
$source | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $folder 'SOURCE.json') -Encoding utf8NoBOM
@"
Eternal-Gauntlet $($line.version) ($($line.client) Steam client)

A modified version of Decky Loader (https://github.com/SteamDeckHomebrew/decky-loader), maintained for Eternal Core.
Copyright the Decky Loader contributors. The reconnect patch is by Andrea Sgarro (LoZazaMastro).
Licensed under the GNU General Public License, version 2 (see LICENSE). There is NO WARRANTY.

Corresponding source for PluginLoader.exe and PluginLoader_noconsole.exe:
  $archiveName (in this folder)
  $repositoryUrl, branch $($line.branch), commit $commit
  $repositoryUrl/archive/$commit.zip

Built from that commit by Eternal Core's release workflow$(if ($BuildUrl) { " ($BuildUrl)" } else { '' }) on $builtAt,
with Python, PyInstaller and the frontend build exactly as the repository's .github/workflows/eternal-build-windows.yml.
"@ | Set-Content -LiteralPath (Join-Path $folder 'NOTICE.txt') -Encoding utf8NoBOM

$files = foreach ($relative in @('PluginLoader.exe', 'PluginLoader_noconsole.exe', 'LICENSE', 'NOTICE.txt', 'SOURCE.json', $archiveName)) {
    $file = Get-Item -LiteralPath (Join-Path $folder $relative)
    [ordered]@{ path = $relative; size = $file.Length; sha256 = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant() }
}
[ordered]@{
    schema = 1
    major = $Major
    version = [string]$line.version
    repository = [string]$pinFile.repository
    branch = [string]$line.branch
    commit = $commit
    builtAt = $builtAt
    files = @($files)
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $folder 'PACKAGE-MANIFEST.json') -Encoding utf8NoBOM
Get-ChildItem -LiteralPath $folder -Recurse -File | Select-Object FullName, Length | Format-Table -AutoSize | Out-String | Write-Host
