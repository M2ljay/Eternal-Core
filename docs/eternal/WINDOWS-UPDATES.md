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

**Registering the task needs administrator rights once** (Vonn: "one last desktop step", accepted). It rides on the
elevation Core already asks for: Quiet Windows' machine half in the desktop app (`App.xaml.cs`, `couch-harden apply`;
its undo removes the task). No new prompt exists anywhere. Core says so once, only where it matters:

- On the Windows and drivers card, only in `windows` mode and only while something waits that needs it, one line: *To
  install drivers and single updates from here, Core needs a one-time permission: on the PC, open Core > Gaming Mode >
  Quiet Windows and press Apply.* (12 languages). This is the one sanctioned desktop reference in Core.
- Health's *Windows updates* row: *One-time permission needed* (amber, information only, no notice; the same sentence
  in its details), then green *Ready for drivers and single updates* once the task exists (or the agent runs elevated).
- A Core update never removes the task: the setup has no Task Scheduler code, the task does not point at Core's files
  (its script is in the task itself; its request folder is the user's own `%LOCALAPPDATA%\Playhub\WindowsUpdates`),
  and only Quiet Windows' Undo deletes it (`WindowsUpdates.Tests` checks both).

## Drivers: Core only

Vonn: Windows must never install drivers by itself, but Core must see and offer them. Quiet Windows keeps
`HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\ExcludeWUDriversInQualityUpdate = 1` and, on Windows Home,
`HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\DriverSearching\SearchOrderConfig = 0` (`CouchHardening.cs`). With
those, Windows Update offers no drivers, to Windows or to Core. So the SYSTEM helper lifts them around exactly two
things, and nothing else:

- **a driver search Core asks for** (op `search-drivers`, after every check when the task exists: the agent's own
  search lists Windows updates, the helper's lists drivers);
- **a driver install the user approved** (op `install` with `drivers: true`: the graphics driver or one other driver).

The lift (`LiftDrivers` in the script; modelled and tested as `DriverPolicyLift` in `WindowsUpdates.cs`):

1. Every run first restores a lift a previous run left behind (`driver-policy-lift.json` in the protected status folder).
2. Before lifting it writes that marker with the values from before (absent values as absent), unless one is already
   there (then the true values are kept). Only values that exist are changed: exclusion 0, search order 1.
3. After the search or install it restores exactly the values from before (an absent value is deleted again) and
   removes the marker, on success, on failure (`Fail` restores first) and in `finally`.
4. A run that is killed mid-way is undone by the next run, and the task also runs **at every boot**, where it only
   restores and stops (a handled request is remembered by its nonce, and a request older than 10 minutes is never run).
5. An unreadable marker closes every existing value (drivers out) rather than leaving them open.

Windows' own runs never lift anything: **Install all** without the task (UsoClient), Install all with the task (a
Windows-updates-only request), and update night's restart keep drivers excluded. While a lift is open (the length of
one search or one driver install) Windows' own scheduled scan could in principle see drivers; Quiet Windows'
automatic-update settings (download and notify, no restarts while signed in) leave that window minimal.

## AMD Software: Adrenalin Edition

Windows Update carries only AMD's base WHQL driver for Radeon cards, often older, and without AMD Software. On a PC with
an AMD card (a display adapter whose `MatchingDeviceId` is vendor 1002, read from the display class's registry key with
its `DriverVersion`), Core also reads AMD's newest Adrenalin release and offers the newer of the two in the Graphics
driver group, **never both**:

- **Source.** AMD publishes no version API. Core reads AMD's own release notes pages,
  `https://www.amd.com/en/resources/support-articles/release-notes/RN-RAD-WIN-<yy>-<m>-<n>.html`, newest first (this month
  and four before, releases .3 to .1), at most once a day, with a generic browser client name and an amd.com Referer.
  Each page names the version ("Adrenalin Edition 26.11.1"), the Windows Driver Store version of each driver it packs
  and the installer (`https://drivers.amd.com/drivers/...exe`, which AMD serves only with an amd.com Referer). If no
  page can be read, the group quietly shows Windows Update's entry (one line in `agent.log` a day, nothing on screen).
- **Newer for this card.** AMD packs one driver per GPU generation (`32.0.3xxxx`, `32.0.2xxxx`): only a newer build of the
  installed driver's own line counts (`AmdAdrenalin.NewerFor`). Adrenalin replaces Windows Update's AMD entry when it is
  at least as new; a newer Windows Update driver wins (`AmdAdrenalin.Choose`).
- **The entry.** *AMD Software: Adrenalin Edition 26.11.1* · *From AMD · needs a restart*; **Install** only when chosen,
  only with the task (it is a graphics driver), never during a game.
- **Install** (helper op `install-amd`): the restore point first (as for every graphics driver); then the helper, as
  SYSTEM, downloads the installer itself (the URL must be AMD's: checked by the agent and again by the script) into its
  protected `%ProgramData%\Core\WindowsUpdates\amd` folder, with the Referer; checks the file's Authenticode signature is
  valid and signed by Advanced Micro Devices (otherwise it deletes it: *That didn't install*); 3.4.6: unpacks the package
  (AMD documents `-INSTALL` for the `Setup.exe` inside it, not for the downloaded package: see "3.4.6" below), checks
  `Setup.exe`'s AMD signature and runs it silently with `-INSTALL -OUTPUT detail -LOG <amd\logs\install-result.log>`
  (AMD's documented silent switches; no `-boot`, Core restarts as for other drivers; no factory reset), no window
  (session 0, `CreateNoWindow`). Exit 0 or 3010 (and no failing `ResultCode` in AMD's result log) is success; a restart is
  always asked for.
- **Going back.** The installer that was current is kept as `adrenalin-previous.exe` in the same protected folder.
  **Go back to the previous graphics driver** first uses Windows' own driver rollback (`DiRollbackDriver`); when Windows
  has no previous driver for the card, it runs the kept previous AMD installer (signature checked again).

Usage's `gpuTemperatureC` reads AMD cards too: ADL (`atiadlxx.dll`, installed with the driver, no administrator rights),
the PM log's edge temperature (`ADL2_New_QueryPMLogData_Get`, sensor 8), else Overdrive N's edge temperature. NVIDIA
through NVML. Left out when unknown (`GpuTemperature.cs`).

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

**Check on Windows:** that the Windows Update service honours the lifted policy at once for the helper's search (it reads
policies at scan time); if the driver groups stay empty with the task present, the service needs a policy refresh
before the search.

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
2. Health shows *Windows updates: One-time permission needed* and the card shows the one permission line. Desktop
   once: Core > Gaming Mode > Quiet Windows > Apply (one prompt, as before). Back at the TV the Health row is green and
   the line is gone; `agent.log` says "access Helper" on the next install; `schtasks /Query /TN "\Core\Windows updates"` (from any console, for the check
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
10. Drivers, Core only: with the task, a check lists driver updates; afterwards (and after a driver install, a failed
    one, and a restart) `reg query HKLM\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate /v ExcludeWUDriversInQualityUpdate`
    reads 1 again and `%ProgramData%\Core\WindowsUpdates\driver-policy-lift.json` does not exist. Kill the helper's
    PowerShell during a driver search: after a reboot the value is 1 again.
11. Install a Core update: the task is still there (Health stays green).
12. AMD card (Vonn's Radeon): after a check the Graphics driver group shows *AMD Software: Adrenalin Edition <newest>*
    (and no separate Windows Update AMD driver) when AMD's release is newer than the installed driver. `agent.log`
    names AMD's newest release once a day. Install it: restore point, then no window at any moment; after the restart
    AMD Software is installed and Device Manager shows the new driver version. **Go back to the previous graphics
    driver** brings back the previous version. Unplug the network before a check: the group shows Windows Update's
    entry (or nothing) with no error line.
13. (3.4.5, answered on the TV: it did not; 3.4.6 unpacks the package first, see "3.4.6" below.)
14. Dashboard > Usage shows the GPU temperature on the AMD card (and on an NVIDIA card); it disappears rather than
    showing a wrong value when unreadable.

## 3.4.6: real results, the restart Windows wants, no older drivers, AMD from the TV

Found on the TV (Dec 4): the job said *installed 0* for a Defender update that did install; no restart prompt after the
AMD SMBus driver (listed *needs a restart*); a 2015 Realtek driver offered over a newer one; AMD Adrenalin failed in a
minute (the package unpacked itself to `C:\AMD\AMD-Software-Installer` but ignored `-INSTALL -OUTPUT detail`).

**The helper's script is version 4.** The registered task keeps the script it was registered with, so these changes
reach a PC only after Quiet Windows' **Apply** once more (it registers the task again; no new prompt anywhere). That
Apply is the last one: from this task on, the helper takes newer signed scripts by itself (next section). The agent
reads the running script's version from `status.json` / `last-job.json` (`helper`); while it is older, Health's Windows
updates row is *One-time permission needed* again (`helperOutdated` in its data) and an AMD install is refused with the
same one sanctioned sentence (`helper-outdated` shows the permission line). An unknown version counts as current.

- **Real results** (`WindowsUpdateMachine.Outcome` / `Reconcile`): the helper reports each update's own result
  (`IInstallationResult.GetUpdateResult`), an update already installed when asked (`already`: Defender updates itself)
  as installed, and one Windows Update no longer knows as `gone` (code 0). After a Windows-updates step the agent searches
  again: an update with no result that is no longer offered counts as installed. Drivers are never assumed (a search
  without the helper's lift cannot see them).
- **Restart** (`WindowsRestartSignals`): Windows Update's `RebootRequired` key, servicing's `RebootPending` key and
  Session Manager's `PendingFileRenameOperations` (read by the agent without rights, and by the helper after every
  install); an update's own *reboot required*; and an installed update the list showed as *needs a restart*. A restart a
  job asked for is remembered (`windows-updates.json` `restartNeededAt`) until the PC has started since, so **Restart now**
  / **Restart tonight** survive an agent restart.
- **No older drivers** (`DriverAge`, `WindowsUpdateClassifier.OlderThanInstalled`): the helper's driver search reads the
  installed driver of each present device (`Win32_PnPEntity` hardware IDs, then compatible IDs, to `Win32_PnPSignedDriver`
  `DriverVersion` / `DriverDate`) and the offer's `DriverVerDate`. Windows ranks drivers by date, then version: an offer
  dated before the installed driver, or the same date and not a higher version, is left out (also the same driver). With
  nothing known about the installed driver the offer stays.
- **AMD** (helper op `install-amd`; also the rollback's previous package):
  1. Refused while Windows waits for a restart (agent `WindowsUpdateRules.AmdGate`, and the script again before the
     restore point): *Restart first, then install the graphics driver.* with Restart now / tonight shown.
  2. Free space: at least 8 GB on the Windows drive, else *There isn't enough free space on the Windows drive.*
  3. Download (or the package a failed attempt downloaded and checked for the same release: `adrenalin-new.exe` +
     `adrenalin-new.url`), AMD's signature on it.
  4. Unpack into the protected `amd\extract` only: first Windows' own `tar.exe` (libarchive reads 7-Zip self-extractors);
     else the package itself, which unpacks to its fixed `C:\AMD\AMD-Software-Installer`: `C:\AMD` is made protected
     first (as the status folder: a link or a folder someone else owns is moved aside; SYSTEM and Administrators write,
     Users read), an old `AMD-Software-Installer` is removed, whatever the package starts once it has unpacked is stopped
     (it waits until the unpacked files stop changing, 15 minutes at most), and the folder is moved into `amd\extract`
     and its permissions reset to the protected folder's. Nothing runs from a folder a user can write to.
  5. `Setup.exe` (root, else `Bin64\Setup.exe`) must be signed by Advanced Micro Devices.
  6. `Setup.exe -INSTALL -OUTPUT detail -LOG "<amd\logs\install-result.log>"`, hidden, its console output kept in
     `amd\logs\install-detail.log`, 90 minutes at most (then it is stopped with its children: *Windows took too long*).
  7. The unpacked files are removed whatever happened. On success the package becomes `adrenalin-current.exe` and the one
     before `adrenalin-previous.exe` (Go back); on failure the checked package stays for Try again.
  8. `status.json` and `last-job.json` carry `amd`: `reason` (`restart-pending`, `disk`, `download`, `signature`,
     `extract`, `setup-signature`, `setup-exit`, `timeout`), `exitCode`, `resultCode` (AMD's log), `extractedBy` (`tar`
     or `package`), `log`, `detail` and `reports` (AMD's own `Program Files\AMD\CIM\Reports`). `agent.log` has one line.
- **Last job** (`last-job.json` beside `status.json`): every job but a driver search writes it too, so the driver
  search that follows a job no longer overwrites its result. `GET /windows/updates/state` shows it as `lastJob` (op,
  stage, error, time, AMD result), plus `helperCurrent`.

TV checks (Windows only):

1. On the desktop once (the last time): Core > Gaming Mode > Quiet Windows > **Apply**. Back at the TV, Health's Windows updates row is
   green; `schtasks /Query /TN "\Core\Windows updates" /XML` shows `Core (Eternal) 4:` in the description.
2. Install a Defender update: the job ends with it installed (not *installed 0*); `agent.log` says how many went in.
3. Install a driver listed *needs a restart* (AMD SMBus): *A restart finishes the updates.* with Restart now / tonight;
   restart only the agent (Health's restart, or sign out and in without restarting Windows): the restart line is still
   there; after a PC restart it is gone.
4. Drivers: the 2015 Realtek Ethernet driver (9.1.409.2015) is no longer listed; `status.json` after a check lists
   `installedVersion` / `installedDate` for the drivers it offers.
5. With a restart pending, **Install** on AMD Software: *Restart first, then install the graphics driver.*; nothing is
   downloaded.
6. After a restart, **Install** on AMD Software: restore point, download (or reuse), then no window at any moment;
   `%ProgramData%\Core\WindowsUpdates\last-job.json` shows `amd.extractedBy` (`tar` or `package`), `exitCode` 0 or 3010,
   and the logs in `amd\logs`; `amd\extract` is gone afterwards; after the restart AMD Software is installed. If it
   fails, `last-job.json` keeps the reason after the next check.
7. Nothing in any of the above shows a desktop window, a permission prompt or a console.

## The helper updates itself (3.4.6)

Vonn: nothing may ever need the desktop again. The task registered by 3.4.6's Apply can replace its own script, and
only with a script signed in Core's release build:

- **The key.** The task's fixed bootstrap carries an ECDSA P-256 public key (`Source/Shared/CoreHelperKey.cs`,
  `PublicKey`, a Windows `ECCPUBLICBLOB` in base64) and the embedded script's version. The private key exists only as the
  release workflow's secret `CORE_HELPER_SIGNING_KEY` (PKCS#8 PEM). `node Source/tools/new-helper-key.mjs <path.pem>` makes a
  pair, writes the private key to the path given (mode 600, never printed) and prints the public value for
  `CoreHelperKey.cs` (replacing `REPLACE_WITH_PUBLIC_KEY`). The key must be in the source before the release whose Apply
  registers the task (3.4.6); a new key later needs one more Apply.
- **Signing (CI only).** `node Source/tools/sign-helper.mjs` (Node's crypto, no third-party action), the workflow step *Sign
  the Windows updates helper*, before anything is built: it builds the signed bytes from `WindowsUpdateHelper.cs`
  (`core-helper-v1\n<version>\n<script with LF line ends>`, exactly `HelperSelfUpdate.Payload`), checks the secret
  matches `CoreHelperKey.PublicKey`, signs (SHA-256, IEEE P1363 `r||s`) and writes the signature and version into
  `Source/Shared/CoreHelperSignature.cs` (committed empty). A run that makes a release (tag, `mark-*`, draft or publish)
  fails with one clear line without the secret, with the placeholder key or with a key that does not match; any other
  run builds unsigned.
- **Offer.** Before each helper run the agent writes its release's signed script and signature beside the request
  (`%LOCALAPPDATA%\Playhub\WindowsUpdates\helper-signed.txt`, `.sig`; `HelperSelfUpdate.Offer`). An unsigned build
  offers nothing and removes an old offer.
- **The loader** (`WindowsUpdateHelper.Loader`, compressed with the script inside the task; `HelperSelfUpdate.Choose` is
  the same rule in C#): reads the offer into memory (no links, at most 1 MB), verifies it with `ECDsaCng` against the key
  in the task, and takes it only when its version is at least the embedded version and the highest version accepted
  before (`%ProgramData%\Core\WindowsUpdates\helper-accepted-version`): a replayed older signed release is refused. The
  accepted copy and its signature are kept in the protected status folder (only when that folder and `Core` are owned by
  SYSTEM or Administrators and are not links) and checked again on every run. It runs the newest checked script from
  memory; anything wrong (no key, a bad signature, an older version, an error) runs the last accepted copy, else the
  script inside the task. Nothing unsigned ever runs as SYSTEM, and nothing a user can change sits between the check and
  the run.
- **Health.** The running script reports its own version in `status.json`, so once a newer signed script has run the
  *helper outdated* state clears with no desktop step.

Tests: `WindowsUpdates.Tests` (the choice and rollback rule, signatures with a throwaway key, a changed script, another
key, no key, the signing tool's reading of the source equal to the agent's offer, a signed build's offer checking against
the key, the loader's text, the argument limit).

TV checks (Windows only):

1. After the 3.4.6 Apply, `schtasks /Query /TN "\Core\Windows updates" /XML`: the encoded command decodes to a bootstrap
   with `$HelperKey = '<the public key>'` (not the placeholder).
2. In a signed release, after the first check `%ProgramData%\Core\WindowsUpdates\helper-accepted-version` holds the
   helper version and `helper-accepted.txt` exists; `status.json` reports the same `helper`.
3. Edit one character of `%LOCALAPPDATA%\Playhub\WindowsUpdates\helper-signed.txt`, then start the task directly
   (`schtasks /Run /TN "\Core\Windows updates"`, so the agent does not rewrite the offer first): it still runs (the kept
   or embedded script) and `helper-accepted.txt` is unchanged.
4. The next Core release with a newer helper version: after its first check `status.json` reports the new `helper`, with
   no desktop step.

## 3.4.8: the audit (QUEUE-3.4.8 items 1-7, 73)

- **The runner waits for a helper that moves** (`WuHelperWatch`). 3.4.6 counted every poll that still found a status as
  progress, so a hung helper kept the job waiting 4.5 hours. Now only a status whose write time or `at` moved counts.
  Nothing within 2 minutes: *the installer did not start*. Quiet and the helper no longer running (the task's state
  through Task Scheduler's COM API, or the elevated agent's child): it stopped without its last word, so the job fails
  after 3 quiet minutes. Quiet for an hour with the state unknown: failed. A helper known to be running (one Windows Update
  download can take longer than an hour with nothing to report) is waited for, 4.5 hours at most; the task's own 4-hour
  limit stops a hung one, which then counts as stopped.
- **Helper script 5.** `Fail` writes `failed` even when restoring the driver policy throws. AMD's package downloads
  through .NET's HttpClient in Windows PowerShell (2 minutes for the answer, 2 minutes at most without a byte, 3 hours in
  all, the length checked, AMD's Referer) with a status beat every 15 seconds; AMD's signature is checked after, as before.
  Windows' tar is used only when it succeeded (a tar that failed half-way never hands over a partly unpacked installer;
  the package unpacks itself instead). The copy inside the task drops whole comment lines (`WindowsUpdateHelper.Compact`)
  to stay under Task Scheduler's argument limit; the signed copy keeps them.
- **No desktop step for 5.** A task from version 4 on takes the signed version 5 by itself on its next run (the 3.4.6
  self-update), so `HelperCurrent` now compares with `WindowsUpdateHelper.SelfUpdatingSince` (4): Health stays green and
  AMD is not refused while the first check after the update brings 5 in. A task before 4 still needs Quiet Windows' Apply.
- **AMD release lookup.** A lookup that found nothing (a cold boot before the network) is kept 20 minutes, a release a
  day (`AmdReleaseCache`); **Check again** forgets a miss. `agent.log` names a miss once a day.
- **AMD install path re-read (item 73).** The restart-pending refusal (agent and script), free space, download reuse,
  signature checks (package and `Setup.exe`), the package fallback into a protected `C:\AMD` and the 90-minute Setup limit
  hold. Changed only: the download (no timeout before) and tar's exit code (a partial unpack was accepted). If the TV
  keeps answering *Restart first* after a restart, the likely cause is a `PendingFileRenameOperations` entry some
  program re-adds at every start; that would need its own fix (not changed without evidence).
- Also: `JarvisClient.HaSpeakAsync` sends the bearer on the audio request and answers `cancelled` / `unreachable`
  instead of throwing; the repair window's FindIndex guard; `schtasks` output drains observed; the BitLocker probe
  releases every COM object; `AtomicFile` (unique temporary name, three tries on a locked target) for the secret stores,
  stream settings, the Windows updates memory, request and offer, and the setup's result; pnpm pinned in the release
  workflow (Gauntlet builds 12.26.0, the Decky plugin 9.15.9).
- Item 1 (boot flash): 3.4.6's `conhost.exe --headless` launch stays; nothing found that says it can't work. Confirm on
  the TV that no window flashes at sign-in.

Tests: `WindowsUpdates.Tests` (the watch, the cache, script 5's text, the compact copy, AtomicFile), `CoreHealth.Tests`
(`JarvisTests`).

TV checks (Windows only):

1. After the 3.4.8 update, the first **Check again**: `status.json` reports `helper` 5; Health's Windows updates row stays
   green throughout.
2. AMD Software **Install** after a restart: the download line moves (percent rises during the download); `last-job.json`
   shows `extractedBy` and `tarExit`.
3. Unplug the network, reboot, plug it back: within 20 minutes (or at once with **Check again**) AMD's entry is back.
4. Kill the helper's PowerShell during an install: the job ends with one sentence within about 3 minutes, not hours.

## 3.4.9: what "a restart is pending" means (QUEUE-3.4.9 N4)

Found on the TV: right after update night's 05:00 restart, *AMD Software not started (restart-pending)* six times and
the Install button "just flashed". 3.4.6 counted any `PendingFileRenameOperations` entry, and programs re-add them at
every start, nearly always deletions of their own temporary files. Windows therefore always "waited for a restart".

- **The rule** (`WindowsRestartSignals.Read`, pure; the helper's `RestartPending` is the same rule): Windows Update's
  `RebootRequired`, servicing's `RebootPending`, or a rename that **replaces or moves a file into** `Windows\System32`
  (the DriverStore is inside it), `Windows\SysWOW64`, `Program Files[ (x86)]\AMD` or `...\ATI Technologies`. The value
  is read as pairs (source, target); `\??\` / `\\?\` are removed and a leading `!` on the target means replace. An
  empty target is a deletion and never counts, wherever it is; an odd last entry is a deletion.
- **The AMD gate** also counts a restart Core's own job asked for (`restartNeededAt` after the last boot):
  `WindowsRestartSignals.ForDriverInstall`.
- **The same rule everywhere**: the restart offer on the card, Install's restart after a step, update night's offer and
  Health's restart row. None of them is about another program's temporary files, and with the old rule every one of
  them offered a restart after every start.
- **agent.log** names the signal once each time it changes: *Windows restart: pending: renames (3 under System32; first
  C:\Windows\System32\drivers\x.sys)*, or *Windows restart: none (12 rename entries ignored: 11 deletions, 1
  elsewhere)*; the AMD refusal says which: *AMD Software not started (restart-pending: servicing RebootPending)*.
- **Helper script 6**: the same rule before AMD's install, its rollback package and after Windows-update installs; it
  writes the signal as `restartSignal` in `status.json` / `last-job.json`. A task from version 4 takes 6 by itself
  (signed builds only); an unsigned build's helper keeps 5's old rule and may still refuse with *Restart first*.
- **The page**: a refused Install is drawn in its own row, under the item's name, with **Restart now** (restart-pending)
  or **Try again** right after the row's Install button (`rowRefusal` in `src/windowsUpdates.ts`); a failed AMD job
  (the helper's own refusal) shows in AMD's row too. The card's Restart offer stays.

Tests: `WindowsUpdates.Tests` (pairs, prefixes, deletions anywhere, System32 / DriverStore / SysWOW64 / AMD folders,
look-alike folders, the readings, the AMD gate with Core's remembered restart, script 6's text),
`tests/core349sys.test.mjs` (the row's line and buttons).

TV checks (Windows only):

1. After any restart, `agent.log` has one *Windows restart:* line; with only temporary-file deletions it reads *none
   (... ignored ...)* and the card shows no *A restart finishes the updates.*
2. **Install** on AMD Software after a restart: it starts (restore point, download). If it is refused, the sentence
   appears under AMD Software's name with **Restart now** beside Install, and `agent.log` names the signal.
3. After an install that needs a restart (or with Windows Update's own restart pending), AMD's Install is refused in its
   row; **Restart now** there restarts as the card's does.
4. After the first check on 3.4.9, `status.json` reports `helper` 6 and, after an AMD attempt, `restartSignal`.

## 3.4.10: helper 7, the controller-wake job

- **Helper script 7** adds the `controller-wake` job: Device Manager's *Allow this device to wake the computer* for the
  controllers, receivers and Bluetooth radio Core's agent chose (USB instance IDs only, at most 64, only devices Windows
  lists as wake-programmable; disarm undoes only what Core turned on). It writes its own record,
  `controller-wake.json`, never `last-job.json`, and lifts no driver policy. Everything about it is in
  [CONTROLLER-WAKE.md](CONTROLLER-WAKE.md).
- **Signed-only jobs.** The task's own compressed copy was at its argument budget, so `WindowsUpdateHelper.Compact` now
  also leaves out the lines between `#core-helper-signed-only` and `#core-helper-signed-only-end` and puts one refusal
  in their place (`Fail 'signed-only'`). The signed script the task runs (a task from version 4 on, signed release)
  keeps them. Nothing else in the self-update changed.
- **Helper script 7 also adds `clock-sync`** (signed-only too): Windows Time set to start automatically and running,
  `time.windows.com` only when no server is set, then `w32tm /resync /rediscover`. See [CLOCK.md](CLOCK.md).
- **One helper run at a time.** `WuHelperRunner.RunAsync` holds a gate around each run: the task ignores a second start
  while it runs and every run shares one request file, so a driver search, an install, a controller-wake run and a clock resync now
  wait for each other instead of overwriting the request.

TV check: after the first run on 3.4.10, `status.json` reports `helper` 7 (signed releases only).


## 3.4.10: the restart prompt

A finished job that needs a restart now also asks in the middle of the screen, wherever the user is: "Restart to
finish", Restart now / Tonight / Later, Later focused, once per job, never during a game (docs/eternal/CORE-UI.md,
"Restart to finish (3.4.10)"). The agent's state adds `job.at` (when the job ended: the prompt asks once per job by it)
and `job.installedItems` (what went in, as the list showed it when the job started, so the sentence can name it after
the list is checked again).
