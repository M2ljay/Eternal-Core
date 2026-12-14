# Eternal Core

Eternal Core is a personal fork of [Playhub](https://github.com/LoZazaMastro/Playhub), the Windows couch-gaming app
(Decky Loader and Gaming Mode on Windows, Steam Big Picture). Upstream development stopped at v3.0.0, so this fork
continues it.

**Names.** The app is called **Core** wherever the user reads it; **Eternal** is the maker brand ("Core by Eternal",
like PlayStation by Sony). "Eternal Core" names this repository and the docs. Internal identifiers (install and data
folders, uninstall key, AppUserModelID, executables, plugin IDs) still say Playhub so updates keep working. Details,
the list of what deliberately still says Playhub, and the image inventory: [REBRAND.md](REBRAND.md).

- **Base:** Playhub v3.0.0, commit `2f60fb0` (the fork's `main` adds only README and screenshot commits).
- **Licence:** MIT, unchanged. The original copyright, © 2026 Andrea Sgarro (LoZazaMastro), is kept in `LICENSE`,
  in the source headers and in the app's About card, which reads "Core by Eternal. Based on Playhub by Andrea Sgarro
  (LoZazaMastro), MIT licence."
- **Technical notes:** [ARCHITECTURE-NOTES.md](ARCHITECTURE-NOTES.md) covers the update mechanism, every remote
  source (what the fork serves and what still points at upstream), and the build system.
- **Decky 4 / new Steam client:** [DECKY-4.md](DECKY-4.md) covers how Core stays paired with Steam while Decky moves
  from 3.x (webpack Steam) to 4.x (ES-module Steam), and what changes on the day Decky 4.0 ships.
- **Steam updates:** [STEAM-UPDATES.md](STEAM-UPDATES.md) covers when Core lets Steam update (a 10-day soak per version,
  a compatibility gate) and the backup, smoke test and rollback around every update.
- **Safety net (Mark IV):** [SAFETY-NET.md](SAFETY-NET.md) covers the previous Core kept on every update, Core
  Repair's one-step *Go back to the previous Core*, and the data backup before a migration.
- **Whole-console backup (Mark V, 3.5.1):** [BACKUP.md](BACKUP.md) covers Settings > Core > Backup: what one backup
  holds, how credentials are kept out, the folder or network share it goes to, retention, and the restore with Steam
  and Core closed.
- **Plugin kit (Mark V, 3.5.1):** [PLUGIN-KIT.md](PLUGIN-KIT.md) is the `window.__eternalKit` v1 contract: rows, focus
  plates, toggles and toasts that companion plugins draw with to look like Core.
- **Eternal-Gauntlet (Mark IV):** [GAUNTLET.md](GAUNTLET.md) covers Core's own Decky loader: both lines built from
  source in the release workflow, which line a Steam client gets (and the override), the switches, the fallback to
  upstream 3.3.1, and Health's *Plugin problems* row.
- **Updates from the TV (Mark IV, 3.4.3):** [UPDATES.md](UPDATES.md) covers how Core and your plugins update from Big
  Picture with the controller: one notice for everything waiting, the Core Dashboard's Updates page, the unattended
  setup, going back to the previous Core, and failures in plain words.
- **Windows updates from the TV (3.4.5):** [WINDOWS-UPDATES.md](WINDOWS-UPDATES.md) covers Windows updates and
  driver updates from the Core Dashboard: what is waiting, Install all, the graphics driver with a restore point and a
  way back, other drivers one at a time, never during a game, restart now or tonight, and the one-time permission.
- **Wake the PC with a controller (3.4.10):** [CONTROLLER-WAKE.md](CONTROLLER-WAKE.md) covers how Core lets every
  controller and receiver wake the PC from sleep, what it can't do (Bluetooth, the BIOS) and the one BIOS check.
- **The PC clock (3.4.10):** [CLOCK.md](CLOCK.md) covers how Core checks Windows' clock against network time, keeps
  Windows Time syncing and resyncs it after sleep, with Health's PC clock row.
- **Plugin updates (Mark IV, 3.4.2):** [PLUGIN-UPDATES.md](PLUGIN-UPDATES.md) covers how Core updates your own
  plugin forks from their own releases (the release contract, the check, the install, the renamed folders).
- **Identity (Mark IV):** [IDENTITY.md](IDENTITY.md) covers leaving the Playhub names behind layer by layer: the
  install folder and its move, every place that stores the install path, and the plan for the layers after the door.

## Releases: the Mark scheme

Releases are named after Iron Man suits. Each Mark has an internal semantic version that sorts above upstream 3.0.0,
so the existing update comparison, and any installed Playhub 3.0, treat it as newer.

| Release  | Version | Git tag  |
| -------- | ------- | -------- |
| Mark I   | 3.1.0   | `v3.1.0` |
| Mark II  | 3.2.0   | `v3.2.0` |
| Mark III | 3.3.0   | `v3.3.0` |
| …        | 3.N.0   | `v3.N.0` |

A fix release inside a Mark bumps the patch number (`3.1.1` is still Mark I).

The single source of truth is `Source/Shared/EternalRelease.cs` (`Version`, `MarkName`, `UpdateRepository`).
`Source/EternalRelease.props` copies the version into the app, setup and agent builds. To cut the next Mark, change
those two constants and nothing else.

The About card and the setup window show the Mark and version, for example `Mark II (3.2.0)`. Windows "Installed apps"
shows `3.2.0`.

## How updates flow

1. A release on `M2ljay/Eternal-Core` that is published, not a draft and not a prerelease, has a numeric tag
   (`v3.1.0`) and an asset named `Core-Setup.exe` (from 3.3.0; Mark IV dropped the `Playhub-Setup.exe` copy that Mark I
   and II updaters needed).
2. Core checks `releases/latest` of the fork every few minutes. Installs that still store upstream's repository in
   `settings.json` are redirected automatically.
3. The download is checked against GitHub's SHA-256 digest of the asset, its size and the `MZ` header. Then the
   installer runs with `--update` and upgrades in place, keeping settings.

**Bootstrap:** your current Playhub 3.0 still checks upstream, so it will never offer Mark I by itself. Install Mark I
once by hand (run `Core-Setup.exe` from the release). It upgrades in place. From then on, updates come from the
fork.

## How to build

### Recommended: GitHub Actions

`.github/workflows/eternal-release.yml` builds the installer on `windows-latest`:

1. On GitHub, open the fork's **Actions** tab and enable workflows (forks have them disabled by default).
2. Pushing `main` or a `mark-*` branch, or running the workflow manually, builds the installer and attaches
   `Core-Setup.exe` and `.sha256` to the run as an artifact.
3. Pushing a tag such as `v3.1.0` (it must equal `EternalRelease.Version`) also creates a **draft** release.
   Review it on GitHub and click *Publish*. Only then do installed copies see it.

```
git tag v3.1.0
git push origin v3.1.0
```

### On a Windows PC (not needed for normal use)

Requires the .NET 8 SDK, Node 22, PowerShell 7, and Git with `core.autocrlf=true` (the default in Git for Windows).

```powershell
git clone --branch mark-iii https://github.com/M2ljay/Eternal-Core
cd Eternal-Core\Source\GamingModeDeckyPlugin
npm install -g pnpm@9; pnpm install --frozen-lockfile
cd ..\EternalRelease.Tests; dotnet run -c Release
cd ..\..
pwsh -File Source\PlayhubSetup\build-update-preview.ps1
# -> Source\PlayhubSetup\Output\Core-Setup.exe (+ .sha256)
```

### Linux (checks only)

The app, setup and agent target Windows and need NuGet packages, so they only build on Windows or in CI. The
portable test projects run on Linux; see `CLAUDE.md` at the repo root.

## Mark IV: Steam only

Core keeps only Steam: the Epic Games, GOG, Amazon Games, Xbox and Game Pass integrations, their store pages and the
store download tools are gone, and Core Health offers to remove the Steam shortcuts Core had made for store games.
What was removed and what stayed: [STEAM-ONLY.md](STEAM-ONLY.md).

## Mark III (3.3.0)

How to use it, the TV and BIOS setup, and what to test on the PC: [MARK-III-GUIDE.md](MARK-III-GUIDE.md).
Core Health (the Quick Access health section and the home server's nightly backup status, written by Aincrad):
[CORE-HEALTH.md](CORE-HEALTH.md). Core Voice: [CORE-VOICE.md](CORE-VOICE.md). Stream mode (the TV left alone while
the PC streams to another device): [CORE-STREAM-MODE.md](CORE-STREAM-MODE.md). Console guards (nothing asks for a
keyboard, mouse or password; nothing quietly breaks the TV): [CONSOLE-GUARDS.md](CONSOLE-GUARDS.md).
Batch 1 (save backup before update night, Decky naming the failing plugin, the 4 a.m. wind-down, Auto-Completed):
[BATCH-1.md](BATCH-1.md).
Batch 2 (swipe typing on Steam's keyboard, the Home Assistant bridge over MQTT, automations, sleep after streaming
with Wake-on-LAN): [BATCH-2.md](BATCH-2.md).
Jarvis (chat in Quick Access, the screen-aware game helper, push-to-talk dictation and voice; privacy, costs, setup and
the combos): [JARVIS.md](JARVIS.md).
Core UI (3.3.1, phase 1: Core's own look for the Steam menu, Quick Access, context menus and the top and bottom bars,
built into Core's plugin instead of a CSS Loader theme; Jarvis's tab and presence orb): [CORE-UI.md](CORE-UI.md).
Core transitions (3.3.2: the mode switch powers Core's mark up into Gaming Mode and down to Desktop over the boot's
stars; Steam's own startup movie is skipped): [MARK-III-GUIDE.md](MARK-III-GUIDE.md#switching-modes).
3.3.5 (emulator health and the shared emulator hotkeys, exiting games through Steam, closing store launchers, the back
paddles as A and B, Vibepollo and per-device game settings, Jarvis tap to talk): [CONSOLE-GUARDS.md](CONSOLE-GUARDS.md),
[EMULATOR-UPDATES.md](EMULATOR-UPDATES.md), [CORE-STREAM-MODE.md](CORE-STREAM-MODE.md), [JARVIS.md](JARVIS.md).
3.3.6 (the Club tab reads the club's real pages; Log completion through Eternal-Assemble):
[CORE-UI.md](CORE-UI.md#the-club-tab-play-retro-games-club).
3.3.7 (The Collector's ROM game page takes the Core Starfield: hosts from other plugins):
[CORE-UI.md](CORE-UI.md#hosts-from-other-plugins-337).
3.3.8 (Quick Access styled again: class maps found by a signature of keys; no Starfield band left after a ROM page;
Quick Access tabs no longer flicker; Home is Consoles and Club only; no "sir" in the UI; the Club refreshes hourly with
its box art; the search bar and Steam's dialog rows in the Core look; Starfield density for the TV's 1348 x 758 viewport): [CORE-UI.md](CORE-UI.md#338-how-class-maps-are-found-quick-access-was-unstyled).
3.3.9 (Quick Access and the Steam menu styled at last (their own windows); Home after Art Hero with Favorites first; a
transparent top bar; Steam's game page as the clean game view, matching The Collector's ROM page; every console as a tile from the
user's own icon pack; Settings, Downloads, the in-game menu, the controller configurator and search in the Core look):
[CORE-UI.md](CORE-UI.md#339-the-game-view-the-consoles-tab-and-steams-other-pages).
3.3.10 (TV fixes: the Steam menu styled (its class map was the in-game menu's; no first match wins silently any more);
Quick Access rail icons centred at 24px; Settings in the Core look; no focus ring on capsules; Home's rows in their own
space and Favorites tiles never empty; the top bar slides away past the first screen) and the approved Home (Home and
Consoles pages with L1/R1, Favorites, Achievements with RetroAchievements through The Collector, the Club as tall cards;
Quick Access's rail on the right): [CORE-UI.md](CORE-UI.md#3310-tv-fixes-after-339),
[Home in 3.3.10](CORE-UI.md#home-in-3310-the-approved-design).
3.3.12 (after Windows Security quarantined Decky's loader and the boot stuck on the Core logo): see
[3.3.12](#3312-the-windows-key-the-taskbar-a-curtain-that-steps-aside) below; Core Health's stale or duplicate plugins:
[CORE-HEALTH.md](CORE-HEALTH.md#stale-or-duplicate-plugins-3312).
Design and fail-safe notes: [ARCHITECTURE-NOTES.md §7](ARCHITECTURE-NOTES.md#7-mark-iii).

| Feature | What it does | If it fails |
| ------- | ------------ | ----------- |
| Boot sequence | Eternal, then Core, with the arcade sound, at power-on and wake; any controller button skips | Plain splash, or nothing; Steam starts regardless (time box 16 s) |
| LG webOS TV | On + Core's HDMI at boot/wake into Gaming Mode; off on sleep/shutdown only while it shows Core | Logged; the TV is left as it is |
| Steam updates | Each new Steam version soaks 10 days, passes a Decky compatibility gate, then updates on an update night: backup, update, smoke test, automatic rollback | A Steam update that bypasses `steam.cfg` gets the same smoke test and rollback ([STEAM-UPDATES.md](STEAM-UPDATES.md)) |
| Decky health check | Core's plugin heartbeats; no heartbeat 90 s after Big Picture: one calm notice | Decky is optional: Steam and Core keep working |
| Core Repair | Controller-friendly repair window from a Steam library tile, works without Decky | Every step reports *Fixed* or *Still not working* |
| Steam Controller wake | BIOS and Device Manager steps in the guide | No code |

New settings (Core > Gaming Mode, stored in `%APPDATA%\GamingMode\config.json`): `gaming.splash.bootSequenceEnabled`,
`gaming.splash.bootSoundEnabled`, `gaming.tv` (`enabled`, `address`, `macAddress`, `coreInput`, `turnOnWithCore`,
`turnOffWithCore`) and `gaming.deckyHealthNoticeEnabled`. The TV pairing key is not in `config.json`: it is in
`%APPDATA%\GamingMode\tv-pairing.json`, encrypted with DPAPI for the Windows user. Agent state files next to it:
`steam-update-hold.json`, `core-health.json`.

Tests that run on Linux and in CI: `Source/MarkIII.Tests` (TV protocol and a fake TV, Steam hold and backup, Decky
health, boot decisions, agent text) and `GamingModeDeckyPlugin/tests/coreHealth.test.mjs`; `LocalizationResource.Tests`
checks the new app strings in all 12 languages.

## 3.3.12: the Windows key, the taskbar, a curtain that steps aside

Gaming Mode stays a layer over Windows: Explorer keeps running (anti-cheat, Windows Security prompts, recovery). These
make it feel less like the desktop without taking any of that away.

- **Windows key.** In Gaming Mode a tap opens Core's menu (the Steam menu in Core's look; over a game, in Steam's overlay)
  instead of Start, and a second tap closes it. Holding it about 2 s still goes to Windows (Start, the desktop), and also
  shows the taskbar for two minutes. Every Win+key combination (Win+G, Win+Alt+R, Win+Shift+S, Win+D, Win+L) is Windows'
  own: the key-down always reaches Windows and no Windows key press is ever injected; only a tap's key-up is replayed
  behind an unassigned key (0xE8) so Start stays closed. It rides on the volume keys' low-level hook, so it exists only in
  Gaming Mode and is removed with that hook whenever anti-cheat safe mode engages (feature `volume`). Code:
  `WindowsKeyMenu.cs`, `SystemVolumeKeyService.cs`; the plugin collects the request on its existing
  `/dash/open-requested` poll (`openMenu`, `src/coreMenuKey.ts`).
- **Taskbar.** Hidden while Gaming Mode is on, shown again in Desktop Mode, when the agent exits and when it starts after a
  crash (marker `%APPDATA%\GamingMode\taskbar-hidden.json`). Only `ShowWindow` on Explorer's taskbar windows: no auto-hide
  setting, no registry value, so restarting Explorer or signing out always brings it back. A taskbar Core did not hide is
  never touched. Code: `GamingTaskbar.cs`, `GamingTaskbar.Windows.cs` (beside `SteamTaskbarFullscreenService`, which only
  declares Big Picture fullscreen and never changes the taskbar).
- **Startup curtain.** 30 s into a boot the curtain asks what is missing. Steam not running, Decky's loader missing from
  `homebrew\services`, Decky not running, or Big Picture not on screen: the curtain steps aside at once and a Core notice
  says so in plain words. For the loader: *it may have been removed by Windows Security; on the desktop open Core > Decky
  > Install / Update, then add an exclusion for the homebrew folder*. With everything up but no styling receipt it steps
  aside quietly at 45 s. The agent goes on starting instead of waiting out the two-minute time box. Code: `StartupStall.cs`,
  `SteamThemeStartupCover.WatchForStall`.
- **Diagnostics.** *Save Core UI snapshot* (pressed by hand) also writes `core-logs-<same stamp>.zip` next to the snapshot
  in `%APPDATA%\GamingMode\diagnostics`, newest 20 kept: Core's `agent.log` and `playhub-safety.log`, `*.log` at the top of
  `homebrew\services`, and each plugin's two newest logs under `homebrew\logs`. Allow-list only: `homebrew\settings` and
  Core's token, pairing and secret files are never opened; each file is its newest 2 MB (plugins 512 KB), 24 MB in all;
  values that look like tokens, keys, passwords, cookies or authorization headers are masked. Code: `main.py`
  (`_bundle_core_logs`).
- **Core Health** flags stale or duplicate plugins and moves them out of the way after you confirm:
  [CORE-HEALTH.md](CORE-HEALTH.md#stale-or-duplicate-plugins-3312).

New settings (config-only, in the `gaming` section of `%APPDATA%\GamingMode\config.json`; the app keeps them):
`windowsKeyOpensCoreMenu` and `hideTaskbarInGamingMode`, both on by default.

Tests: `Source/MarkIII.Tests` (Windows key, taskbar, curtain), `Source/CoreHealth.Tests` (plugin tidy with real folders),
`tests/coreMenuKey.test.mjs`, `tests/coreHealthSection.test.mjs`, `tests/test_core_ui_snapshot.py`.

What only the TV can show: the Windows key (tap, hold, combinations; over a game too), the hidden taskbar across a mode
switch, an Explorer restart and an agent crash, the curtain stepping aside with Decky's loader renamed away, and a
plugin move while Decky runs.

## Mark II (3.2.0)

### Anti-cheat safe mode (upstream #25)

Some kernel anti-cheats (Ricochet for Call of Duty was the report) refuse to start a game while Gaming Mode is active.
Gaming Mode does not stop services or kill Explorer, but four of its Gaming-only features touch games or global input:

| Feature (config key)                    | What it does to the game or the system                                     |
| --------------------------------------- | -------------------------------------------------------------------------- |
| volume-key hook (`volume`)              | a global low-level keyboard hook (`WH_KEYBOARD_LL`) for the volume keys and, from 3.3.12, the Windows key |
| borderless/foreground handling (`window`) | restyles game windows to borderless, forces them to the foreground, and watches the game process to bring Big Picture back afterwards |
| cursor auto-hide (`cursor`)             | replaces the system cursors with a blank one                               |
| game power QoS (`qos`)                  | opens a handle on the game process to set its power throttling            |

**What it does.** While a protected game runs, the Gaming Mode agent pauses all four: it removes the keyboard hook,
leaves game windows alone, restores the system cursors and closes or refuses any handle on the game. When the game
exits (after about two seconds without any protection signal) they resume, and Big Picture is brought back to the
front if nothing else is open. It works in both modes; in Desktop Mode the features are already off.

**How a protected game is detected.** Passively: the agent never opens, injects into, enumerates the modules of, or
reads the memory of a game process. Every ~0.75 s it checks, in order:

1. Anti-cheat services reported as running by the Windows service control manager (read-only queries):
   `EasyAntiCheat`, `EasyAntiCheat_EOS`, `BEService`, `BEDaisy`, `vgc`, `vgk`, `FACEIT`, `FACEITService`,
   `EAAntiCheatService`, `atvi-randgrid_sr`, `atvi-randgrid_msstore` (Ricochet), `mhyprot2`, `mhyprot3`, `npggsvc`,
   `GameGuard`, `xhunter1`. Only services that start on demand count: a service set to start with Windows (boot,
   system or automatic, such as Riot's `vgk` driver) runs whether or not you play, so the log notes it once and it is
   not used.
2. Your **Always protected games** list, matched against running process names.
3. Anti-cheat files in the running game's folder: `EasyAntiCheat`, `EasyAntiCheat_EOS_Setup.exe`,
   `start_protected_game.exe`, `BattlEye`, `BEService*.exe`, `randgrid.sys` (Ricochet), `EAAntiCheat.*.exe`,
   `GameGuard`, `XIGNCODE`. The folder comes from Steam's running game (`RunningAppID` and its appmanifest), or from
   the image path of a process that owns a visible game-sized window (read by process ID with
   `NtQuerySystemInformation`, without opening the process). The agent lists the executable's folder and up to three
   parents, and stops at library folders such as `steamapps\common` so a neighbouring game never matches.
4. **Treat every game as protected** (off by default): any running Steam game or game-like window.

Settings (Core > Gaming Mode > *Protezione anti-cheat* / *Anti-cheat protection*):

- **Anti-cheat safe mode**: master switch, on by default.
- **Treat every game as protected**: off by default.
- **Always protected games**: one executable per line.

**How to add a game.** Find the game's executable (in Steam: *Manage > Browse local files*, or in Task Manager's
*Details* tab while it runs) and type its file name, for example `cod.exe`, on its own line under
*Always protected games*. The name is enough; a full path also works. Case and the `.exe` suffix do not matter.

**Which game triggered it.** The agent log, `%APPDATA%\GamingMode\agent.log`, has one line per change:

```
Anti-cheat safe mode engaged: anti-cheat service atvi-randgrid_sr (Ricochet (Call of Duty)) is running. Pausing: game power QoS, borderless/foreground handling, volume-key hook, cursor auto-hide.
Anti-cheat safe mode still engaged: cod.exe is on the "always protected" list.
Anti-cheat safe mode released: no protected game is detected any more (it was engaged because ...). Resuming: ...
```

**Limits.**

- Protection starts when the first signal appears. Steam sets `RunningAppID` as it launches a game, and on-demand
  anti-cheat services start with the game's launcher, so this is normally before the anti-cheat inspects the system,
  but it is a race measured in fractions of a second. For a game that still fails, add its executable to the list, or
  turn on *Treat every game as protected*.
- An anti-cheat driver that stays loaded after its game exits (mhyprot is known for this) keeps protection on until
  it unloads or Windows restarts. The log says which service it is.
- Core's performance overlay (3.5.3, the live performance HUD: PresentMon, which uses ETW) stays off while safe mode is
  engaged: no frame collector starts and the game process is not opened (docs/eternal/CORE-UI.md).
- Other agent features that observe games are not paused: per-game audio volume, Steam overlay brokers, Launch
  Curtain and the QAM focus guard. See
  [ARCHITECTURE-NOTES.md §4](ARCHITECTURE-NOTES.md#4-mark-ii-changes).

### Big Picture menu after a non-Steam game (upstream #22)

After a non-Steam game exited, Ctrl+1, Ctrl+2 and the Steam menu button stopped opening Big Picture's menus until a
Steam game was launched. Core's own Decky plugin kept treating the exited game as running. It now forgets the game
when Steam reports that it stopped, and the press reaches Big Picture again.

### Dashboard from the controller (upstream #10)

Core never reads controllers: Steam owns them, and an earlier attempt to read them directly broke Steam Input. The
Dashboard card in Core > Gaming Mode now has *Apri la Dashboard con il controller* (*Open the Dashboard with your
controller*): it shows the current keyboard shortcut (Ctrl+Alt+P unless changed), explains how to bind a Steam
Guide-button chord (for example Guide + Y) to that shortcut, and has a button that opens Steam's chord configurator
(`steam://controllerconfig/443510`). Valve documents `steam://controllerconfig/<app id>`, and 443510 is the app ID
Steam uses for the chord layout, but that this pair opens the chord editor is not yet verified on a PC. If Steam does
not open it, follow *Settings > Controller > Guide Button Chord Layout > Edit* by hand.

## Status of the Mark I branch (as built in a Linux sandbox, 2026-11-24)

- **Not built here:** the app, setup and agent. NuGet and Microsoft download hosts were blocked in that sandbox. No
  installer has been produced yet. The first Actions run is the first real build of these changes.
- **Ran on Linux:** 41 plain `net8.0` test projects. 35 pass, including the new `EternalRelease.Tests`. Five fail
  the same way before and after the fork changes, because they test Windows behaviour (case-insensitive paths, file
  locks, PE metadata, native fixtures): `ControlledQamFocusChecks`, `DeckyArtifactComparison.Tests`,
  `Playhub.BundledDecky.Tests`, `Playhub.ImportCatalog.Tests`, `Playhub.PluginUninstall.Tests`.
  `PlayhubUpdate.Tests` does not compile at upstream v3.0.0 (pre-existing).
- **Decky plugin:** builds on Linux. Its node tests show 1,273 of 1,327 passing, with 38 pre-existing failures.

## Open questions

1. **Remote content (settled in Mark IV):** the Plugin Store catalog and the "On this day" feed come from the fork's
   `content` branch, and the photos from a pinned fork commit, all named in `Source/Shared/CoreContentSources.json`.
   Upstream's copies are read only while the fork's copy is missing (logged once). Still served by upstream: the
   discovery and update checks for upstream's own plugins, on purpose. Details in
   [ARCHITECTURE-NOTES.md §2](ARCHITECTURE-NOTES.md#2-other-remote-sources-tied-to-upstream).
2. **Update notice wording:** the "Core 3.2.0 available" dialog shows the version number, not the Mark name. Should
   it map 3.N to "Mark N"?
3. **Code signing:** upstream never signed the installer, so Windows SmartScreen warns. A certificate would remove that
   warning but costs money.
4. **Branding, Phase 2:** Phase 1 renamed every visible name to Core and replaced the logos, icons, splash and accent
   colours ([REBRAND.md](REBRAND.md); masters in [brand/](brand/)). The identifiers (AppUserModelID
   `LoZazaMastro.Playhub`, install and data folders, uninstall key, executables, plugin IDs) are unchanged. Renaming
   them needs the migration plan sketched there. Still open: the onboarding mascots. The Eternal maker logo now appears
   in the Mark III boot sequence.
5. **Release tests:** upstream's `PlayhubUpdate.Tests` is broken at v3.0.0. Fix it, or rely on `EternalRelease.Tests`?
6. **Ricochet's exact trigger** is unknown. Once it is bisected on the PC
   ([ARCHITECTURE-NOTES.md §4](ARCHITECTURE-NOTES.md#4-mark-ii-changes)), should the pause list shrink to the
   features that matter, so volume keys and the cursor keep working in protected games?
7. **Controller chord inside Big Picture:** the Decky plugin could also listen for a chord while Big Picture itself
   is focused. Worth building as a follow-up?
