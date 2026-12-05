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
