# Updates from the TV (Mark IV, 3.4.3)

The owner's acceptance rule: after 3.4.3, Windows desktop mode is never needed for any update. Core itself (Gauntlet,
Core's Decky, ships inside Core), the owner's plugin forks, and recovery when an update fails (try again, go back to the
previous Core) all happen in Big Picture with the controller. Nothing in the path shows a desktop window, a permission
prompt, a console, the setup's window or a browser, and no sentence in it sends anyone to the desktop or the PC.

The first update that works this way is the one *from* 3.4.3 (to 3.4.4 and later): reaching 3.4.3 itself still goes
through 3.4.2's own path.

## What the user sees

1. **The notice.** One Core notification for everything waiting: *Updates available: Core 3.4.3, The Collector
   0.34.0*. Once per version per product (a newer version of either announces again), never during a game. Pressing it
   opens the **Core Dashboard at Updates**. Quick Access > Core shows the same line at its top while something waits.
2. **Core Dashboard > Updates.** Core's card: the installed version, what is ready (version and download size), *What's
   new* (the release notes as plain text, scrollable), **Install Core X.Y.Z**, **Check again**, **Go back to Core
   X.Y.Z** when a previous Core is kept. Below it, *Your plugins*: each fork with an update has **Update ... to ...**.
   With more than one thing waiting, **Install all** (the plugins first, each through Big Picture's own install
   confirmation, then Core). During a game the install buttons wait and say why.
3. **Installing Core.** Core's mark shows the progress: its orbit fills with crimson as the download runs
   (`OrbitProgress`, CORE-UI.md), and a short crimson arc travels round it while the download is checked and the setup
   starts. The page follows the download (*Downloading Core 3.4.3… 42%*), then *Checking the download…*,
   then *Installing Core 3.4.3. Core restarts by itself and comes back to Home in about a minute.* The setup stops Core,
   installs, and starts it again; Big Picture stays up. When Core's plugin loads again it goes to Home; the UI Tour
   prompt says *Core updated to 3.4.3. Run the UI Tour?* (coreUpdatePrompt.ts).
4. **Failures** are one plain sentence with what to do, and **Try again** where trying again can help: the connection,
   a download that stopped, a checksum that did not match ("nothing was installed"), busy files ("nothing changed"),
   Windows refusing to replace files ("Try again; if it keeps failing, go back to the previous Core"). A failure the
   setup reports after the restart (it writes `core-update-result.json`) comes back as a notice that opens Updates.
5. **Going back** (Updates or Core Repair): two presses, then the kept setup runs unattended; Core comes back on the
   previous version and says *Back on Core X.Y.Z*.

3.4.5: the same page also carries **Windows and drivers** (Windows updates, the graphics driver with a restore point
and a way back, other drivers one at a time): [WINDOWS-UPDATES.md](WINDOWS-UPDATES.md).

## How it works

| Step | Where | What |
| --- | --- | --- |
| Check while running | `src/coreUpdates.ts` `installUpdateNotice` | 20 s after Big Picture starts; every 4 h ± 30 min; on wake (Steam's `RegisterForOnResumeFromSuspend`, or the clock jumping more than a minute ahead); 15 s after a game ends. A check during a game is held until the game ends. |
| Core's release | agent `PlayhubUpdateNotice` (30 min cache; 3.4.6: *Check again* (`force=1`, `Force`) always asks GitHub again, at most every 15 s; the Updates page opening asks again when the last answer is older than 5 min (`Refresh`, the previous answer shows meanwhile); a background check every 30 min, the first a minute after the agent starts) | `PlayhubUpdateService.CheckAsync` on `M2ljay/Eternal-Core` (`releases/latest`), with `Cache-Control: no-cache` (the app's checker, `PlayhubUpdatePolicy`, reads through the same service every 5 min). |
| The forks | agent `PluginForkUpdateChecker` | Unchanged (PLUGIN-UPDATES.md): six hours per fork, ETag, rate limit. |
| Seen versions | `localStorage["core.update-notice.seen"]` | `{ product: version }`; a product is announced again only for a newer version. |
| State | `GET /core/update/state` (`core_update_state`) | Version, notes, size, `installable` / `blocked`, `stage` (idle, downloading, verifying, starting, failed), `progress`, `error`, `gameRunning`, the last fresh `result`, the `previous` Core kept. |
| Install | `POST /core/update/install` (`core_update_install`) | Refused during a game (`game-running`). `CoreUpdateFlow.CanInstall`: newer `X.Y.Z`, an `https://github.com/M2ljay/Eternal-Core/releases/download/...exe` URL, a size between 1 MB and 2 GB, and GitHub's SHA-256 digest (**required**: nobody watches this download). Download (`PlayhubUpdateService.DownloadInstallerAsync`: size and SHA-256 while writing), then `CoreUpdateFlow.Verify` again right before it runs (size, SHA-256, `MZ` + `PLHB` footer). A game started meanwhile stops it. |
| Run | agent `StartSetup` | `Core-Setup.exe --update --unattended`, `UseShellExecute = false`, `CreateNoWindow`: no shell, no window, no elevation. |
| Setup | `PlayhubSetup/App.xaml.cs` `RunUnattendedUpdate` | No `MainWindow` at all. `Installer.InstallAsync` with `Unattended: true` (keeps shortcuts; the controller driver is never installed with elevation then: no permission prompt; a missing driver is left for the next attended install), the downgrade guard as always (`older`), the previous setup kept (SAFETY-NET.md). Writes `%APPDATA%\GamingMode\core-update-result.json` (`CoreUpdateFlow.Write`: version, from, ok, error code, at, rollback; staged then renamed) and `Installer.EnsureGamingModeAgentRunning` starts the agent hidden whatever happened, then exits. Never launches the desktop app. |
| Back | `index.tsx` "Update return" | 6 s after the plugin loads: a fresh result (`CoreUpdateFlow.Fresh`: six hours, and a success only while it is the running version) shown once; Big Picture goes to Home. |
| Rollback | `POST /core/update/rollback?confirm=0/1` (`core_update_rollback`), Core Repair's row | `CoreRollback.RollbackArguments` = `--update --rollback --unattended`. A kept setup older than 3.4.3 does not know `--unattended` and shows its window: the agent starts a hidden PowerShell watcher (`LegacySetupWatcher`, a temporary `.ps1` run with `-File`, never `-EncodedCommand`) that moves the window off screen at once, hides it after 3 s, and closes it once that version is the installed one and the agent answers again (10 min at most). It never presses anything in the setup. |

Gauntlet (Core's Decky) is part of Core's payload: the startup payload sync installs it after the agent restarts, as on
every update. The Decky loader missing at startup now points to Core Repair's *Update Decky* (a Steam library tile),
not to the desktop (`CoreText.cs`, `startup.deckyLoaderMissing`).

## Smaller updates (3.5.1, built and switched off)

Core's Big Picture plugin (Core's Decky plugin, and the screensaver inside it) can update on its own from Core's release,
verified by SHA-256, without the full installer. The app and the agent still update only through `Core-Setup.exe`
(everything above). **3.5.1 ships this switched off** (`%APPDATA%\GamingMode\console-backup.json`,
`"componentUpdates": false`): every check is built and tested, but how Decky takes its plugin folder replaced under it,
and the restart of the plugins that follows, are not proven on the TV yet. Turn it on only after TV check 8.

| Step | Where | What |
| --- | --- | --- |
| Release asset | CI (`eternal-release.yml`, `Source/tools/package_core_plugin.py`) | `core-plugin-<version>.zip` and its `.sha256`, attached to the draft beside `Core-Setup.exe`. The files are taken byte for byte from the setup just built (its payload's `Assets/GamingModeDeckyPlugin/gaming-mode/`), with `component.json` first: schema 1, component `core-plugin`, the version, the plugin/agent API level (`CoreComponentUpdate.AgentApi`), every file's path, size and SHA-256. Never the agent or the app. |
| Check | agent `GET /core/component/state` (`core_component_state`) | Core's `releases/latest` (either owner, `EternalRelease.ReleaseOwners`), at most every 10 min. `CoreComponentUpdate.CanInstall`: the switch (`off`), a component in the release (`no-release`), newer than the plugin installed now (`not-newer`; the installed one is Core's version or the last component, `core-component.json`), the same Mark as the running Core (`needs-full` otherwise), GitHub's digest present (`no-digest`), 1 KB to 512 MB (`size`). |
| Install | agent `POST /core/component/install` (`core_component_install`) | Off: `off`. Never during a game. Downloads the zip and the `.sha256` to `%LOCALAPPDATA%\Playhub\core-component`, then `CoreComponentUpdate.Verify`: the `.sha256` equal to GitHub's digest and to the file (`sha256`), the release's size (`size`), `component.json` of this version and API level (`api` otherwise), every entry inside `gaming-mode/`, listed once with its size and SHA-256, every listed file present, `plugin.json`, `main.py` and `dist/index.js` required (`layout`). |
| Apply | `CoreComponentUpdate.ApplyToPayload`, `ChangedFiles`, `CopyChanged` | Unpacks beside Core's plugin payload (`<install>\Assets\GamingModeDeckyPlugin\gaming-mode`, every file hashed again), swaps it in with the previous payload kept as `gaming-mode.previous` (one), writes `core-component.json`. Then copies only the files that differ into Decky's `homebrew\plugins\gaming-mode` (each staged then moved; an identical file, such as a running helper, is never touched) and restarts the plugins. The app's startup sync then finds payload and plugin equal. A copy cut short by a busy file leaves the new payload in place, and the startup sync finishes it. |

The agent's file version still gates the startup payload sync (`GamingModePayloadSync`), and no component carries the
agent, so that rule cannot be lowered this way. A component that needs a newer agent raises `AgentApi`, and that
release then installs only through `Core-Setup.exe`.

Codes: `off`, `no-release`, `not-newer`, `needs-full`, `no-digest`, `size`, `sha256`, `layout`, `api`, `game-running`,
`busy`, `download`, `files-in-use`, `unexpected`; 3.5.5 adds `undone` (the version the user went back from is not offered
again) and `no-previous` (Undo with nothing kept).

### 3.5.5: the switch on the TV, Undo, and the update check

Still **off by default**. Settings > Core > Updates (Steam's System page, below Core's card) carries the switch
**Small updates for Core's plugin** with one line: *Core's Big Picture part updates on its own, without the full
installer. Leave it off until you have checked one on the TV.* (`main.py` `core_component_settings` -> the agent's
existing `POST /core/component/settings?enabled=`). While it is off a second line names the TV check (TV check 8). On:

- **Install**: *Core's Big Picture part X.Y.Z is ready* with *Install* (`core_component_install`), when the release
  carries a component that may install; the line follows the stage (*Installing X.Y.Z…*, *Updated. The plugins restart by
  themselves.*, or *The small update didn't install. Nothing changed.*). Never during a game.
- **The update check** (CORE-UI.md "3.5.5 foundations"): after the plugins restart, the build (Core's version and the
  plugin's) has changed, so the ten-second update check runs on it with `kind: "component"`. A failure offers *Undo update*.
- **Undo** (*Undo the last small update* on the page, or the update check's toast): `POST /core/component/rollback?confirm=1`
  (`core_component_rollback`, never during a game). `CoreComponentUpdate.RollbackPayload` puts `gaming-mode.previous`
  back as the payload together with its marker (`ApplyToPayload` now keeps the previous payload's
  `core-component.json` as `core-component.previous.json`; none means the payload is Core's own again), records the
  undone version in `core-component-undone.json`, then the changed files are copied into Decky's plugin folder and the
  plugins restart, as after an install. `GET /core/component/state` answers `previous` (a payload is kept).
- `GET /core/update-check/facts` tells the plugin which way back exists: `kept` (the previous Core for the full rollback)
  and `componentPrevious`.

Tests: `Source/ConsoleBackup.Tests` (`FoundationsTests.cs`: Undo puts the payload and its marker back, the undone version
is refused and a newer one offered, the route needs confirm=1 and never runs during a game), `tests/core3505-foundations.test.mjs`.

Tests: `Source/ConsoleBackup.Tests` (`ComponentUpdateTests.cs`: the release contract under both owners, what may
install, the packaging script run against a fake `Core-Setup.exe` and its zip checked by the agent's own code, every
tampering refused, applying to the payload with the previous kept, only changed files copied, the agent's and CI's
wiring), `tests/coreBackup.test.mjs` (the backend's calls match the routes).

### 3.5.7: a slimmer package (schema 2, carried files)

`core-plugin-3.5.6.zip` was about 100 MB, 81 MB of it the Quick Settings helper `QuickSettingsAgent.exe`, an upstream binary
Core never rebuilds, then 13 MB of content-hashed store and "On this day" images and 6 MB of bundled "On this day" data.
None of those change from one release to the next, so the zip no longer carries them:

- `package_core_plugin.py` writes `component.json` schema 2: `files` (in the zip, as before) and `carried`: every file
  matching its `CARRIED` patterns (`quick_settings/bin/*.exe`, `dist/assets/*-<8 hex>.{jpg,png,webp,gif}`,
  `quick_settings/history_{imported,editorial,images,days}.json`), each with its size and SHA-256 but not in the zip.
  `plugin.json`, `main.py` and `dist/index.js` are never carried.
- The agent (`CoreComponentUpdate.ApplyToPayload`, `CarriedReady`) copies each carried file from the payload installed
  now into the staged one and checks its size and SHA-256 again; if any is missing or differs the answer is
  `needs-full` and the payload is untouched (the release changed a file it did not ship, so only `Core-Setup.exe` can
  bring it). Every file of the plugin stays pinned by SHA-256, shipped or carried.
- An agent before 3.5.7 knows only schema 1 and refuses a schema 2 zip (`layout`), so a slim zip can never install a
  payload with files missing. The first small update that can install is therefore 3.5.8 over 3.5.7.
- Sizes, from the committed payload (`Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode`, pruned the way
  `build-update-preview.ps1` prunes it, packaged by the script on Linux): 3.5.6's form 105,377,637 bytes (370 files),
  3.5.7's form 4,562,726 bytes (350 files shipped, 20 carried). The release's own figure is printed by CI's packaging
  step. `Core-Setup.exe` is unchanged (552 MB).

Small updates stay **off** (TV checks 8 and 9). Tests: `Source/ConsoleBackup.Tests` (`ComponentUpdateTests.cs`: the
script carries the exe and a hashed image, schema 2 lists them with their hashes, a missing or changed carried file is
`needs-full` with the payload untouched, the carried files land in the new payload, a carried file that is also shipped,
an unknown schema and a schema 1 zip that carries files are refused).

## Error codes

Agent (before the setup runs): `game-running`, `busy`, `offline`, `no-installer`, `no-digest`, `not-newer`, `download`,
`size`, `sha256`, `not-setup`, `start-failed`, `damaged`, `none`. Setup (in the result file): `older`, `files-in-use`,
`access-denied`, `package`, `agent`, `unexpected`. Each has a sentence in 12 languages (`src/coreUpdatesLocale.ts`);
anything else shows as `unexpected`, never raw text.

## Limits (known)

- A setup older than 3.4.3 run as a rollback still draws its window for an instant before the watcher moves it off
  screen; if it takes the focus, Big Picture gets it back when the window closes.
- The download comes from GitHub: without a connection the update waits (*Core couldn't reach GitHub*).
- A release whose installer asset carries no SHA-256 `digest` in GitHub's API answer cannot be installed from the TV
  (`no-digest`; the Updates page says so). Check this on the first 3.4.x release that ships this flow.

## Tests

`Source/SafetyNet.Tests` (`CoreUpdate`: what may be installed, the URL rules, the download check, the result file;
`CoreUpdateWiring`: the unattended run returns before any window, writes its outcome and starts the agent; no elevation;
the agent starts setups with no shell and no window, never during a game, the watcher hides an older setup's window),
`Source/MarkIII.Tests` (the loader notice points to Core Repair in every language),
`tests/core343.test.mjs` (the notice's triggers, once per version, never during a game, the install plan, every error
worded in 12 languages, and the acceptance check: no string in the update path mentions the desktop or the PC).

## TV checks

1. With only the controller, from Home: the notice *Updates available: Core X.Y.Z...* appears within a minute of Big
   Picture starting (or on *Check again*); pressing it opens the Core Dashboard at Updates.
2. *Install Core X.Y.Z*: Core's orbit fills with crimson and the download percentage moves, then *Installing...*; no window, prompt, console or browser
   appears at any moment; Big Picture stays up; about a minute later Core is back on Home and offers the UI Tour.
   Core Dashboard > System > About shows the new version.
3. Start a game, open the Dashboard over it: Updates says Core never updates during a game and the buttons wait.
4. Pull the network during the download: *The download stopped before it finished. Try again.*; Try again works once
   the network is back.
5. *Go back to Core X.Y.Z* (two presses): Core restarts on the previous version without a desktop window and says
   *Back on Core X.Y.Z*. Repeat from Core Repair's tile.
6. A plugin update (The Collector, Awesome Mix) from Updates: Big Picture's install confirmation, then *Up to date*.
7. Sleep the PC with a newer release published, wake it: the notice comes within a minute of waking (not during a game).
8. (Smaller updates, before turning them on for good) Settings > Core > Updates > *Small updates for Core's plugin* on. With `componentUpdates` on and a newer release of the same Mark that carries `core-plugin-<version>.zip`, install it: no window, Big Picture stays, the plugins restart within a minute and Core's plugin shows the new behaviour; `gaming-mode.previous` sits beside the payload in Core's install folder.
9. (3.5.5, after TV check 8) Leave the controller alone after the small update: no toast; Health > After the update says
   *All good* and names Core's Big Picture part's version. *Undo the last small update*: the plugins restart on the
   previous version and the same version is not offered again. Only then leave the switch on.
