# Windows updates and drivers from the TV (3.4.5)

The headline of 3.4.5: Windows updates and driver updates are checked, chosen and installed from the Core Dashboard
with the controller. Vonn's decisions:

- Windows updates (security, quality, Defender, optional, feature) are listed with friendly names and sizes, with
  **Install** per update and **Install all**, progress, and a restart that never happens during a game (**Restart now**
  waits for the game to end; **Restart tonight at 5:00** is update night).
- Graphics driver updates: the user chooses each time, never automatic. Core makes a system restore point first and
  offers **Go back to the previous graphics driver** afterwards.
- Other driver updates: offered and approved one at a time.
- Never during a game; nothing visible on the desktop; every failure is one plain sentence with **Try again**.

## What the user sees

Core Dashboard > **Updates**, under Core's own card: **Windows and drivers**.

1. The card's head says when Windows Update was last checked (*Checked 2 hours ago*, or *Checking for updates…*), then
   *3 waiting* or *Windows and drivers are up to date*, and **Install all · 872 MB**, **Check again**.
2. Three groups:
   - **Windows updates**: *Windows security update · November 2026* over *Cumulative Update for Windows 11 Version 24H2
     · 812 MB · needs a restart*; *Microsoft Defender protection update*; *Optional Windows update*; *Windows feature
     update*. Each has **Install**. **Install all** takes security, quality and Defender updates only, never an
     optional or feature update and never a driver.
   - **Graphics driver**: *Graphics driver · NVIDIA 32.0.15.6614* over the card's name. A hint says it installs only
     when chosen, after a restore point, and that the previous driver is one press away. After Core installed one,
     **Go back to the previous graphics driver** (two presses: the second says *Press again to go back from NVIDIA
     32.0.15.6614.*), offered for 30 days.
   - **Other drivers**: each with its own **Install**.
3. While a job runs, Core's orbit fills (`OrbitProgress`) and the line follows it: *Making a restore point first…*,
   *Installing Windows security update · November 2026… 42%*, *Windows is installing its updates…*. A game that starts
   pauses the next step (*Waiting for your game to end.*); the step already running finishes in the background.
4. *A restart finishes the updates.* with **Restart now** and **Restart tonight at 5:00**. Now: Core backs up the saves
   (Ludusavi, as on update night), suspends BitLocker for a staged firmware update when its guard is installed, and
   restarts into Gaming Mode, or *Core restarts as soon as your game ends.* Tonight: update night's 5:00 restart
   (UpdateNight.cs; retries until 7:00, never during a game). Health's *Update night* row shows it as usual.
5. During a game the buttons are greyed and say *Updates never install during a game.*; during a stream to another
   device, *Updates wait while you stream to another device.*

Failure sentences (12 languages, `src/windowsUpdates.ts`): offline, disk full, Windows refused, no restore point (the
driver was not installed), no previous driver, took too long, Windows busy, the list changed, the installer did not
start, did not install, Windows Update unavailable. Never raw text: an unknown code shows *That didn't install. Try
again.*

## Permission: the one thing Windows requires

Windows lets any user **search** Windows Update, but only an administrator (an elevated process) may **download or
install** an update, make a restore point or roll a driver back (Microsoft: "Secured methods and properties in the WUA
API"; the installer interfaces are for the Administrators group). Core runs without elevation on purpose: its agent,
its setup and its own unattended updates (UPDATES.md) never ask for permission. There is no existing elevated context
to reuse, and Core does not use UAC bypasses. So Core has three ways, chosen at run time (`WuAccess`):

| Access | When | What it can do |
| --- | --- | --- |
| `helper` | Core's task `\Core\Windows updates` is registered | Everything: each update on its own, drivers, the restore point, the rollback |
| `agent` | the agent itself runs elevated (UAC off on that PC) | The same, running the same script directly as a hidden child process |
| `windows` | neither | Lists everything. **Install all** asks Windows' own update service (`UsoClient StartScan/StartDownload/StartInstall`, hidden, no rights needed: what Settings > Windows Update does) to install the updates Windows would install anyway, and follows it by searching again every minute (3 h at most). Single updates and drivers show *Core installs Windows' usual updates here. Drivers and single updates aren't available yet.* and no Install button |

The task (`Shared/WindowsUpdateHelper.cs`) follows the BitLocker guard's model (`Shared/BitLockerGuard.cs`):

- SYSTEM runs one fixed PowerShell script embedded in the task (`-EncodedCommand`, `-WindowStyle Hidden`, session 0:
  nothing appears on any desktop). No script file exists that a user could change. The task's security descriptor
  gives SYSTEM and Administrators full access and the user read and run only (`schtasks /Run` works without a prompt).
- Its only input is `%LOCALAPPDATA%\Playhub\WindowsUpdates\request.json`: an operation (`install`, `restore-point`,
  `rollback-graphics`), at most 50 update IDs (GUIDs), a nonce, the restore-point flag and, for a rollback, a vendor
  name (letters, digits and `.,()&-` only). Anything else is refused (`bad-request`). It installs only what Windows
  Update itself returns for `UpdateID='<id>'`; it never runs anything a request names.
- It writes progress to `%ProgramData%\Core\WindowsUpdates\status.json`, in a folder it owns (owner Administrators;
  SYSTEM and Administrators write, Users read; a pre-existing folder that is a link or owned by anyone else is moved
  aside first). The agent reads only a status with its own nonce, written after the request.
- Restore point: `Checkpoint-Computer -RestorePointType DEVICE_DRIVER_INSTALL`, with Windows' once-a-day limit
  (`SystemRestorePointCreationFrequency`) lifted for that call and put back after, and System Restore turned on for the
  system drive if it was off. It checks that a new restore point exists; otherwise the driver is not installed.
- Rollback: `DiRollbackDriver` (newdev.dll, Device Manager's *Roll Back Driver*, no UI) on each present Display device
  whose driver comes from the vendor Core installed (`Win32_PnPSignedDriver`). Windows keeps the previous driver for
  that; when it has none, *There's no previous graphics driver to go back to.*

**Registering the task needs administrator rights once.** 3.4.5 does it in the elevation Core already asks for: Quiet
Windows' machine half in the desktop app (`App.xaml.cs`, `couch-harden apply`; its undo removes the task). No new
prompt exists anywhere, and nothing on the TV asks for one or tells anyone to go to the desktop. **Open decision for
Vonn:** on a PC where Quiet Windows was applied before 3.4.5 the task is not there yet, so Core works in `windows` mode
until Quiet Windows' *Apply* runs once more. A way to get the task without any desktop step does not exist without
weakening Windows' security; the options are documented in the 3.4.5 report.

## How it works

| Step | Where | What |
| --- | --- | --- |
| Check | agent `WuaReader.Search` (in-process WUA COM, STA thread, 4 min box) | `IsInstalled=0 and IsHidden=0 and Type='Software' and BrowseOnly=0`, the same with `BrowseOnly=1`, and `Type='Driver'`, online. Every six hours in Big Picture with no game, after every job, and on *Check again* (at most once a minute). |
| Sort | `WindowsUpdateClassifier` (pure) | Graphics driver = WUA `DriverClass` "Display" (or, without a class, a Display title from NVIDIA, AMD, Intel, Qualcomm); other drivers; Windows updates by category (Upgrades = feature, Definition Updates = Defender, browse-only or Preview = optional, Security Updates or Cumulative Update = security, else quality). Plain title without the month, KB and architecture; month and KB kept for the headline. |
| Plan | `WindowsUpdateRules.Plan` | Install all: one step of the security, quality and Defender updates. One row: one step; a graphics driver's step carries the restore point. Without the task, a `windows` step (Windows' own service). |
| Gate | `WindowsUpdateRules.Blocked` | Busy, a game (`GameRunning`: Steam's running app or an anti-cheat game), a stream to another device: refused. |
| Job | `WindowsUpdateMachine` | idle, working, paused (between steps while a game runs; resumes by itself), done, restart, failed. Progress across steps. |
| Install | `WuHelperRunner` | Writes the request, starts the task (or the script directly when elevated), polls `status.json` every 2 s (gives up if nothing starts within 2 minutes, nothing moves for an hour, or after 4.5 h; the task's own limit is 4 h). |
| Outcome | `WindowsUpdateMachine.Outcome` | WUA result codes per update (2/3 in, 4/5 failed) and HRESULTs mapped to one code each (`ErrorCode`). |
| Restart | `WindowsRestartPolicy` + `CheckWindowsUpdatesAsync` (every minute) | `now`: when no game runs, save backup, BitLocker for firmware, `RestartInMode(Gaming)`. `tonight`: update night's schedule. |
| Memory | `%APPDATA%\GamingMode\windows-updates.json` | Last check, the graphics driver Core installed (title, vendor, version, when), a pending *restart now* (cleared when the agent starts). |

Endpoints (`MarkIIIHost.WindowsUpdates.cs`, local only): `GET /windows/updates/state`, `POST /windows/updates/check`,
`POST /windows/updates/install` (`{"all": true}` or `{"id": "<GUID>"}`), `POST /windows/updates/restart?when=now|tonight|cancel`,
`POST /windows/updates/rollback?confirm=0|1`. Relays in main.py: `core_windows_updates`, `core_windows_updates_check`,
`core_windows_updates_install`, `core_windows_updates_restart`, `core_windows_updates_rollback`. Page:
`src/WindowsUpdatesSection.tsx`, words and view model `src/windowsUpdates.ts`.

Quiet Windows keeps `ExcludeWUDriversInQualityUpdate` (and Device Installation Settings' "No" on Home), so Windows never
installs drivers on its own. **Check on Windows:** with that policy, Windows Update may not offer drivers to a search
either; if the Graphics driver and Other drivers groups stay empty on a PC that has driver updates, the policy hides
them and needs a decision (lift it for Core's searches only is not possible; the choice is the policy or the offer).

## Tests

`Source/WindowsUpdates.Tests` (Linux): classification, titles, Install all's set, access rules, the plan (restore point
only for the graphics driver, one driver at a time), the game and stream gate, the job (pause, resume, restart, failure),
error codes, the helper protocol (nonce, GUIDs only, PowerShell's one-element arrays), restart policy, rollback memory,
the task XML (SYSTEM, user read and run, encoded command under Task Scheduler's limit, links refused, no
`Invoke-Expression`), plus the UI Tour compact zip and the per-app mixer rules. `tests/core345.test.mjs`: headlines,
progress and failure lines, 12 languages with no desktop or PC words, the page wiring, the relays and routes.

## TV checks (Windows only)

1. **Without the task** (Quiet Windows not re-applied): Updates shows *Windows and drivers* with the list, sizes and
   groups within a minute of opening (or after **Check again**). No window, prompt or console appears. Drivers show no
   Install button and the *aren't available yet* hint. **Install all** runs (*Windows is installing its updates…*) and
   ends with *Updates installed.* or the restart line. Confirm in `agent.log`: "access WindowsOnly".
2. Desktop once: Core > Gaming Mode > Quiet Windows > Apply (one prompt, as before). Back at the TV, `agent.log` says
   "access Helper" on the next install; `schtasks /Query /TN "\Core\Windows updates"` (from any console, for the check
   only) shows the task.
3. **With the task**: **Install** on one Windows update; the orbit and percentage move; *needs a restart* rows lead to
   *A restart finishes the updates.*
4. Graphics driver: **Install**; *Making a restore point first…*; afterwards System Properties > System Protection lists
   *Core: before a graphics driver update*; the new driver is in Device Manager. **Go back to the previous graphics
   driver** (two presses) restores the previous version.
5. Another driver: **Install** installs only that one.
6. Start a game during a multi-step job: the next step waits (*Waiting for your game to end.*) and resumes after the
   game. **Restart now** during a game: *Core restarts as soon as your game ends.*; it restarts when the game ends.
7. **Restart tonight at 5:00**: Health's Update night row shows 5:00; the PC restarts at 5:00 into Gaming Mode.
8. Pull the network, **Install all**: one sentence (*Core couldn't reach Windows Update. Try again.*) and Try again works.
9. Nothing in any of the above shows a desktop window, a permission prompt, a console or a browser.
