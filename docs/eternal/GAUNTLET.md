# Eternal-Gauntlet: Core's own Decky loader (Mark IV)

Core bundles **Eternal-Gauntlet** ([M2ljay/Eternal-Gauntlet](https://github.com/M2ljay/Eternal-Gauntlet), the owner's
fork of Decky Loader, GPLv2) instead of upstream Decky 3.3.1. Gauntlet's own notes are its `ETERNAL.md` and
`CHANGELOG-ETERNAL.md`. This page covers what Core does with it.

## Two lines, one per Steam client

| Line | Branch | Pinned version | For |
| ---- | ------ | -------------- | --- |
| 3.x | `eternal/v3` | `3.3.1+eternal.5` (`5d3b138`) | the webpack Steam (stable up to client 1797451042) |
| 4.x | `eternal/main` | `4.0.0+eternal.7` (`1cacecd`, on upstream Decky Loader 4.0.0) | the ES-module Steam: stable from client 1797451042 (December 2026), the beta, the Steam Frame |

The pins live in `Source/Playhub/Assets/DeckyRuntime/gauntlet.json` (repository, branch, full commit, version, folder).
To move a line, change its commit and version together; `MarkIII.Tests` checks the file against the pairing rule.

## How the loaders are built

No Gauntlet release is published, so Core's release workflow (`.github/workflows/eternal-release.yml`, job
`gauntlet`, one run per line) builds each line from source at the pinned commit, with the steps of Gauntlet's own
`eternal-build-windows.yml`: Node 26 and pnpm for the frontend, Python 3.14 with Poetry and PyInstaller for
`PluginLoader.exe` (console) and `PluginLoader_noconsole.exe`, `DECKY_CORE_MANAGED=1` baked in. The version is stamped
from the pin (`POETRY_DYNAMIC_VERSIONING_BYPASS`) and checked in the built exe (the `decky_loader` metadata inside the
PyInstaller archive), together with the PE subsystem (3 console, 2 windowless) and the baked switches.

`Source/PlayhubSetup/package-gauntlet.ps1` then makes `Assets/DeckyRuntime/Gauntlet-<major>/`:

- `PluginLoader.exe`, `PluginLoader_noconsole.exe`;
- `LICENSE` (Gauntlet's GPLv2 text), `NOTICE.txt` (upstream, credits, where the source is: repository, branch, commit);
- `SOURCE.json` (the same, machine-readable, with the source archive's SHA-256 and the workflow run);
- `sources/Eternal-Gauntlet-<commit>.zip`, the corresponding source (`git archive` of that commit);
- `PACKAGE-MANIFEST.json`, every file above with its size and SHA-256 (written last).

The installer job downloads both folders into `Source/Playhub/Assets/DeckyRuntime/` (they are git-ignored, never
committed). `build-update-preview.ps1` (`Get-GauntletDeckyFiles`) checks each folder against its manifest and the pins
(version, commit, exactly those six files) and the payload check hashes them in the release. The digests are not
pinned in Core's source: each CI build differs. The manifest binds the files to each other, the setup's payload check
binds the folder to the setup, and the app checks every byte against the manifest before it installs.

**Fallback.** A line whose build failed is simply missing: the installer job still runs (`if: !cancelled()`), warns
("Eternal-Gauntlet N.x was not built"), and that Core installs upstream Decky 3.3.1 (`Official-3.3.1`, still bundled)
as before. A line that is present but does not verify stops the build. So a failed CI step never ships a Core without
a loader.

For the ES-module client that fallback only helps online: Install/Update Decky without a usable Gauntlet 4 takes
upstream's latest stable release from GitHub (since December 2026 that is v4.0.0, which publishes `PluginLoader-win.exe`
and `PluginLoader-win-noconsole.exe` like 3.3.1, checked against GitHub's SHA-256 digests), and the pairing guard accepts
it on the new client. Offline, only the bundled upstream 3.3.1 is there, and the guard refuses it on the new client, so
Decky is left as it is. Core does not bundle upstream 4.0.0 (3.5.8): the Steam update's Decky swap only uses a bundled
Gauntlet line, so without Gauntlet 4 the gate keeps a Gauntlet 3 PC on its webpack client (postponed, "known
incompatible") instead of updating it into a Steam its Decky cannot load.

## Which line a PC gets

`Shared/GauntletLine.cs`, pure and tested (`MarkIII.Tests`, `GauntletLineTests.cs`):

1. The manual override `gaming.deckyLine` in `%APPDATA%\GamingMode\config.json` (`"3"` or `"4"`; empty or `"auto"` =
   automatic). The desktop app sets it under Steam updates: *Decky version Core installs*.
2. Otherwise `<Steam>\steamui\index.html`: a `<script type="module">` means the ES-module client (4.x), scripts without
   it mean webpack (3.x). Read without locking. This marker comes from Gauntlet's reading of upstream's code and is
   **not yet confirmed on a real client**.
3. The running Steam (`SteamClientKindProbe`, `typeof window.webpackChunksteamui`). When it and the file disagree, the
   running Steam wins.
4. Nothing known: 3.x (the webpack client, which most PCs ran until stable moved to ES modules).

Every choice is logged with its reason (the app's `Diag` log: `Eternal-Gauntlet 3.3.1+eternal.3 (5db23b0) for this
Steam: steamui\index.html: webpack ...`). With the override, the install guard's pairing check is skipped (logged);
otherwise it still refuses a wrong pair.

## Installing, swapping, starting

- **Install / Update Decky** (desktop app, Core Repair's *Update Decky*): `DeckyInstallerService` takes the bundled
  line for this Steam (`BundledGauntletRelease`) and installs it through the same transactional path as before
  (`DeckyFileUpgrade.Apply`: stage, verify, stop Decky, swap both loaders, start, roll back if it does not start). A
  release picked by tag still comes from upstream. After an install the app writes `homebrew\services\core-decky.json`
  (source, line, version, commit).
- **After a Steam change** (an update, a beta switch, the override): the agent checks each round of the Steam update
  watch (`MarkIIIHost.CheckGauntletLine`). If Core installed Gauntlet (`core-decky.json` says so) and the line no
  longer matches, it runs Core Repair's *Update Decky* job, never during a game, a Steam update or another job, and once
  per installed line, wanted line and Steam version. An upstream or hand-installed Decky is never swapped by itself.
- **With a Steam update** (3.5.8): when the pending client is the other kind (from `SteamCompatibility.json`) and Core
  bundles the line for it, the Steam update job swaps the line itself, with Steam closed, after the client backup and
  before Steam starts and updates; the update gate judges that line, not the installed one, and a rollback restores the
  client and then the old line. See [STEAM-UPDATES.md](STEAM-UPDATES.md), "The Decky swap". The round check above
  remains the backstop for every other client change.
- **Moving an existing PC to Gauntlet** is not automatic: run *Update Decky* once (desktop or Core Repair).
- **Installed version:** PyInstaller loaders have no version resource; the agent's Steam update gate now reads the
  version from `core-decky.json` when the exe has none.
- **Switches.** Every loader Core starts goes through `Playhub-DeckyHost`, which sets `DECKY_CORE_MANAGED=1`,
  `DECKY_QUIET_DEVELOPER=1` and `DECKY_HIDE_STORE=1` (`Shared/GauntletSwitches.cs`; a value already set is kept).
  `DECKY_STORE_URL` stays unset: Core has its own plugin store, Gauntlet's store button is hidden. Upstream Decky ignores
  them. No `loader.json` keys are written (Decky owns that file).
- **Sign-in entry, no console (3.4.6).** Decky's `HKCU\...\Run` value `DeckyLoader` starts `Playhub-StartDecky.ps1` (the
  guarded start). Windows runs it at sign-in, and `powershell.exe` is a console program: Windows opened its console
  window (conhost, or Windows Terminal as the default terminal) before PowerShell read `-WindowStyle Hidden`, so a
  PowerShell window flashed at boot (TV, Dec 4). The entry now starts PowerShell through Windows' headless console host:
  `"%SystemRoot%\System32\conhost.exe" --headless "<...>\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden
  ... -File "<services>\Playhub-StartDecky.ps1" -Loader <loader>` (`DeckyStartupGuard.AutostartCommand`; Windows 10 1809
  and later; the old form where conhost is missing). The agent rewrites an existing entry on its next start
  (`UpgradeExistingAutostart`, before it starts Explorer). Every other launch Core makes at boot was already windowless:
  the custom gaming apps *Playhub Desktop Safety* / *Playhub Focus Rescue* (`CreateNoWindow` for a hidden PowerShell,
  `BackgroundProcessPolicy`), the SYSTEM tasks (session 0), the plugin's Python helpers (`CREATE_NO_WINDOW`). TV check:
  restart the PC into Gaming Mode; nothing but Core's boot appears; `reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v DeckyLoader`
  shows the `conhost.exe --headless` form, and Decky's plugins load as before.

## Core Health: plugin problems

Gauntlet writes `homebrew\settings\gauntlet-failures.json` (format in its ETERNAL.md). The agent reads it with sharing
(never locked) on each Health answer (`GauntletFailures.cs`). Row *Plugin problems*: "None recorded" (also when the file
is missing, or unreadable this round), or "Not working: Awesome Mix, Forge" (attention), one detail line per failure:
the plugin, the stage in plain words (scan, load, start, frontend, install, uninstall), the masked last line of the
error and the count. Information only, no button.

## TV checks (not runnable on Linux)

1. Stable Steam: Update Decky in the desktop app. `Diag` names Gauntlet 3.x and the reason; `core-decky.json` says
   `gauntlet`, 3; Decky loads and Core's tab shows. Decky's settings show no update section, no developer toggles and no
   store button.
2. `steamui\index.html`: confirm it has no `type="module"` script on the webpack client (1794536281) and has one after the
   update to 1797451042 (the marker is still unconfirmed on a real client).
3. Beta client: switch Steam to the beta through Core, let the agent swap (agent log "Eternal-Gauntlet: ... Swapping"),
   Decky 4 loads; back to stable swaps back.
4. Override: set *Decky version Core installs* to Decky 4 on stable, Update Decky: the log says the pairing check was
   skipped; set it back to Automatic.
5. Break a plugin (rename its `main.py`): Health shows *Plugin problems* with its name and "its background part did not
   start"; restore it, restart Decky, the row clears.
6. A Core whose Gauntlet build failed (warning in the run): Update Decky installs upstream 3.3.1.
