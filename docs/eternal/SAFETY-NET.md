# Safety net (Mark IV)

Mark IV's definition of done: **Safe to change. Core backs up and can roll back in one step before any migration that
moves data, and an automated smoke test runs on Vonn's PC (boot, Home, Quick Access, a game launch and back,
screenshots kept, only failures need a TV check).** Four pieces: the previous version of Core kept for a one-step
rollback (section 1), a dated, verified copy of Core's user data before every update and every migration, restored
together with the rollback (section 2), the Core check, an automated smoke test after every update (section 3), and the
gate that keeps every migration from running without all three (section 4).

| Piece | State |
| --- | --- |
| Previous installer kept on every update (setup) | Implemented; compiles in CI; needs a TV check |
| Downgrade guard, `--rollback` flag (setup) | Implemented; compiles in CI; needs a TV check |
| Core Repair: *Go back to the previous Core* (agent + window) | Implemented; compiles in CI; needs a TV check |
| Going back from Big Picture: Core Dashboard > Updates, *Go back to Core X.Y.Z* (3.4.3) | Implemented; compiles in CI; needs a TV check |
| Unattended setup (`--update --unattended`): no window, outcome file, agent started again (3.4.3) | Implemented; tested on Linux (wiring); needs a TV check |
| Data backup and restore (`Shared/CoreDataBackup.cs`, manifest schema 2 with per-file SHA-256, three kept) | Implemented and tested on Linux |
| Data backup before every Core update (setup, `BackUpDataBeforeUpdate`) | Implemented; tested on Linux (wiring); needs a TV check |
| Restore offered together with the rollback: Updates page *Go back to Core X.Y.Z with settings from ...*, Core Repair *Go back to the previous Core with its settings* (`--restore-data <name> --rollback-after`) | Implemented; compiles in CI; tested on Linux (restore, wiring); needs a TV check |
| Health row *Safety net* (`core-safety`: previous Core kept, settings copied, last Core check) | Implemented; tested on Linux (verdict, words); needs a TV check |
| Core check: automated smoke test after every update and on demand (Dashboard > System > Advanced) | Implemented; tested on Linux (engine, scheduler, backend); needs a TV check |
| Migration gate (`Shared/CoreSafetyGate.cs`): fresh verified data backup + rollback copy + last Core check passed | Implemented; wired into the install folder move (IDENTITY.md layer 1); tested on Linux |
| Install folder move gated on a kept rollback copy and the gate (Mark IV door, [IDENTITY.md](IDENTITY.md)) | Implemented, off by default; tested on Linux |

Tests: `Source/SafetyNet.Tests` (`dotnet run -c Release`, Linux), in the release workflow.

## 1. One step back to the previous Core

### Where the previous version comes from

Every install copies the running setup into the install folder as `unins-playhub.exe` (`Installer.CopySelfAsUninstaller`),
and Core's setup is single-file: the stub with the payload zip appended and a `[Int64 length]["PLHB"]` footer
(`build-update-preview.ps1`). So, before an update has replaced anything, the installed `unins-playhub.exe` **is** the
previous version's complete installer. Nothing has to be downloaded again and nothing depends on GitHub still serving
the old release.

### Keeping it (setup)

`Installer.InstallAsync`, before `StopRunningPlayhub` and the payload extraction:

1. Reads the installed version: the installed `unins-playhub.exe`'s own product version (the setup that actually ran
   last), else Installed apps' `DisplayVersion` under `EternalCore`, else under the pre-Mark IV `Playhub` key. `CoreRollback.Gate(installed, setup, rollbackFlag)`:
   a setup older than the installed Core stops with "A newer version of Core is already installed. To go back to an
   earlier version, use Core Repair." unless it was launched with `--rollback`. Fresh installs, repairs (same version),
   updates and unknown versions install as before.
2. On a real update (`CoreRollback.ShouldKeep`: installed strictly older than the setup, no `--rollback`), copies
   `<install folder>\unins-playhub.exe` to `%LOCALAPPDATA%\Playhub\rollback\<version>\Core-Setup.exe`, hashing while it
   copies, and writes `rollback.json` (`version`, `installer`, `sha256`, `size`, `keptAt`). The version is the file's
   own product version when readable, else the registry's.
3. The copy is staged in `rollback\.incoming-<id>` and renamed into place only when whole; then every other entry is
   removed. **Exactly one previous version is kept** (a Core setup carries the whole payload, so it is large).
4. Refusals leave the store as it was: not a Core setup (no `MZ`, no `PLHB` footer), not an `X.Y.Z` version, or less
   than 2 GB left on the drive after the copy. Any failure is logged (`Debug`) and never stops the update.

During a rollback nothing is kept: the store holds the version being installed and the running setup lives in it.

**With the Mark IV install folder.** The copy is taken from the folder Core is installed in now, before the folder move
(IDENTITY.md) can run, and the move runs only when the store holds a copy Core Repair will offer afterwards. A kept
setup from before the door reads only the `Playhub` uninstall key; every setup now writes that key as a hidden copy
naming the real folder, so going back installs over the install wherever it is (and a moved install's old path is a
junction to it).

### Going back (Core Repair)

Core Repair (`GamingMode.exe repair`, the Steam tile) has a new row, **Go back to the previous Core**, handled by the
agent (`POST /core/repair/run?action=rollback-core`, `MarkIIIHost.Rollback.cs`):

- First press of A: the agent answers the kept version (`CoreRollback.Offer`: only when it is older than the running
  Core) and the window asks "Press A again to go back to Core 3.3.20. Your settings and games stay as they are; Core
  restarts when it is done." Or it says no earlier version is kept yet. Moving to another row cancels the question.
- Second press (`confirm=1`): the agent checks the copy again (size, `MZ`/`PLHB`, SHA-256 against `rollback.json`) and
  starts it detached with `--update --rollback --unattended` (automatic update mode: no questions, the install folder
  from the registry; since 3.4.3 no window either, UPDATES.md). A kept setup from before 3.4.3 does not know
  `--unattended`: the agent hides its window and closes it once the install is done (`LegacySetupWatcher`). A copy that fails the check is never run ("The kept copy of Core 3.3.20 is damaged, so nothing was
  changed."). The window closes 2.5 s later, because the setup replaces `GamingMode.exe`.
- The setup stops Core (the app and the agent), installs the older payload over the newer one and starts the agent
  again. The Gaming Mode agent is installed explicitly by the setup, so the startup sync's "never replace a newer agent
  with an older one" rule (`GamingModePayloadSync`) does not get in the way.
- After going back, the store still holds that same version, which is no longer older than the running Core: it is not
  offered again. The next update keeps the version it replaces, as usual. The app may offer the newer release again;
  skipping a release is out of scope.

### Why not the alternatives

- Keeping the downloaded installer in `downloads\updates`: that is the **new** version, not the one to go back to.
- Copying the whole install folder: larger (the installed tree is bigger than the compressed setup), and putting files
  back by hand skips what the setup does (agent, Decky plugin payload, shortcuts, registry).
- Downloading the previous release from GitHub on demand: needs the network at the moment something is broken, and
  depends on the release still being published.

## 2. Data backup and restore

`Shared/CoreDataBackup.cs`. Taken by the setup before every update and by every migration before it moves data.

- **What:** `%APPDATA%\Playhub`, `%LOCALAPPDATA%\Playhub`, `%APPDATA%\GamingMode` (the agent's settings and state files)
  and `%USERPROFILE%\homebrew\settings\gaming-mode` (the settings of Core's own Big Picture plugin; never the forks'),
  into `%LOCALAPPDATA%\Playhub\data-backups\<yyyyMMdd-HHmmss>-<reason>\<root key>\...`.
- **Never copied:** secrets (`xbox-shell-token`, `home-assistant-secret.json`, `jarvis-secrets.json`, anything named like
  a token, secret, credential, password or key file: `.key`, `.pem`, `.pfx`, `.p12`); caches (any folder whose name
  contains "cache", `EBWebView`, `GPUCache`...); `temp`, `tmp`, `logs`, `*.log`, `*.tmp`; video and audio files; any
  file over 64 MB (`MaxFileBytes`; named in the manifest as skipped); Core's own copies and downloads (`backups`,
  `downloads`, `rollback`, `data-backups`, `install-move`, the agent's `diagnostics`); Core's outcome files
  (`core-update-result.json`, `core-smoke-result.json`, `core-data-restore-result.json`: they describe Core, and a restore
  must not bring back an older answer). Junctions and links are not followed.
- **The TV pairing file** (`%APPDATA%\GamingMode\tv-pairing.json`) is copied byte for byte as it is on disk, only when
  its `key` is a DPAPI blob (version 1 and the DPAPI provider GUID at the start, `SealedPairing`): it stays encrypted for
  this Windows user, and nothing in the safety net ever decrypts it. A file in any other shape is skipped
  (`not-sealed`). A restore never deletes it and puts it back only when there is none: a pairing made after the backup
  is the current one.
- **Manifest (schema 2):** every file's root, path, size and SHA-256, the Core version the data belongs to
  (`coreVersion`, the installed version before an update replaces it), what was skipped and why. Every copy is hashed
  while it is written and read back and hashed again before the backup is renamed from `.incoming-<id>` to its final
  name, so a backup that exists is one that verifies (`Verify`). A backup without hashes (schema 1) does not verify, and
  nothing restores from it.
- **Refusals:** more than 1 GB (an exclusion is missing), less than 2 GB left on the drive, a file that cannot be read (a
  migration must not start from a partial copy), a copy that does not verify.
- **Kept:** three. Pruning counts complete backups only, never removes the one just made or the one being restored from
  or a restore's safety copy, keeps at least one, and removes a folder that is not a complete backup only when a
  complete one exists.
- **Restore** (`Restore(backupRoot, name, roots, now, coreVersion)`, with Core's processes stopped by the caller): the
  backup is verified first (`damaged`: nothing changes); the current state is backed up (`before-restore`, itself
  verified) so a restore can be undone; then, per root, every backed-up file is written beside its target, checked
  against its hash and moved over it (never half a file), and the included files the backup does not have are deleted
  (never a file the backup skipped as too large). Excluded paths are never touched, so a rotated secret stays current.

### Before every update (setup)

`Installer.InstallAsync`, after the downgrade guard, stopping Core, keeping the rollback copy and stopping the agent,
before the folder move and the payload: `BackUpDataBeforeUpdate` makes a backup labelled with the installed version
(reason `update`, or `rollback` when an older setup that has this code installs with `--rollback`). Not for a fresh
install or a repair of the same version. A refused or failed backup never stops the update; it only keeps the migrations
from running (section 4).

### Going back with the settings

A newer Core's migrated data may not be readable by an older one. So going back can bring the settings saved while the
previous Core was installed: the newest verified backup whose `coreVersion` is the kept version
(`CoreDataBackup.ForVersion`; never a restore's safety copy).

- **Updates page:** next to *Go back to Core 3.4.11*, *Go back to Core 3.4.11 with settings from 5 Dec, 04:15* (only when
  such a backup exists). Two presses, like the plain rollback.
- **Core Repair:** a row *Go back to the previous Core with its settings* under *Go back to the previous Core*; two
  presses. No settings saved with that version: it says so and points to the plain row; a damaged copy: nothing changes.
- **How:** `POST /core/update/rollback?confirm=1&restore=1` (or Core Repair's `rollback-core` with `restore=1`). The agent
  verifies the kept setup (size, SHA-256, shape) and the backup (every hash), then copies the running Core's own setup
  (the installed `unins-playhub.exe`, refused unless its version is the running Core's: only that setup knows the mode)
  to a temporary folder and starts it hidden with `--restore-data <name> --rollback-after --unattended`
  (`PlayhubSetup/DataRestore.cs`). That stops the app and the agent, restores, writes `core-data-restore-result.json`, and
  only if the restore worked verifies the kept setup again and starts it with `--update --rollback --unattended`. A
  restore that fails never runs the rollback; the agent is started again and Core stays as it was. The Updates page says
  *Your settings from ... are back* (or that they could not be) for six hours.
- **Limit:** Core's plugin settings are restored while Steam (and so Decky's backend) still runs; a setting the plugin
  writes in the seconds before Core restarts can overwrite a restored file. TV check 4 below.

## 3. The Core check (automated smoke test)

`src/coreCheck.ts` (engine and scheduler, pure), `src/CoreCheckPanel.tsx` (Steam wiring), `quick_settings/core_check.py`
(run folders, report, pruning), agent `MarkIIIHost.SafetyNet.cs`, `SmokeNoop.cs`.

### When

- **After every update:** once per Core version (the agent's `core-smoke-result.json` holds no result for the running
  version; this includes the first start of a Core that has the check). The plugin looks 90 s after it starts, then every
  minute, and runs only when the PC is idle: no game (Steam's and the agent's view), Big Picture's window not hidden,
  no UI Tour, nobody at the controller in Big Picture (Core's own count) and nobody at the keyboard or mouse (the agent's
  `GetLastInputInfo`) for 5 minutes. A failed check is not repeated by itself.
- **On demand:** Core Dashboard > System > Advanced > *Run Core check* (with the last result: passed, or which steps did
  not work), and *Details* after a run.

### What

| Step | Passes when |
| --- | --- |
| `agent` | `GET /core/smoke/conditions` answers |
| `heartbeat` | Decky's verdict is Healthy and the last heartbeat is at most 90 s old |
| `home` | Big Picture is on `/library/home` and Core Home's tab row is drawn (screenshot) |
| `quick-access` | Quick Access is open on Core's tab (screenshot) |
| `core-tab` | Core's tab draws its Quick panel (screenshot) |
| `game-launch` | Core's no-op game runs within 30 s (screenshot) |
| `game-return` | it has ended within 45 s and Big Picture is back on a library page within 15 s (screenshot) |
| `restore` | the check's shortcut is gone, no menu is open and Big Picture is back on the page it started on |

**The safe game target.** No real game is ever launched. The agent hands over a shortcut (`GET /core/smoke/shortcut`):
name *Core check*, `GamingMode.exe` (Core ships it), options `smoke-noop`. `GamingMode.exe smoke-noop` is handled in
`Program.Main` before anything of the agent starts: no window, no file, no setting, it sleeps 6 s and exits. The plugin
adds the shortcut through `SteamClient.Apps.AddShortcut` (then the four setters, as for the Core Repair tile), launches it
with `RunGame`, and removes it with `RemoveShortcut` at the end of every run, whatever happened (after its game has
ended; a leftover from a run Steam's interface reloaded on is found by name and exe and reused, never duplicated).
Removing the shortcut also removes it from Recent games.

**Screenshots** are kept like the UI Tour's, through the agent's screenshot endpoint (its folder rule now also accepts
`core-check-<version>-<stamp>[-n]`): `%APPDATA%\GamingMode\diagnostics\core-check-3.4.12-20261205-041500\01-home.png`
... plus `report.json` (each step, its reason, its screenshot). The last three runs are kept.

**The result** goes to the agent (`POST /core/smoke/result`), which writes `%APPDATA%\GamingMode\core-smoke-result.json`
for its own version (`CoreSafetyGate.WriteSmoke`, atomic). Only a failure raises a notification: *Core checked itself
after the update: 1 problem*; pressing it opens the details (each step, worked or not and why, the folder). A run started
from the Dashboard also says when it passed or was stopped.

### Never in the way

- It only navigates, like the UI Tour: Steam's `Navigation`, Quick Access's menu store, Core Home's own page state. It
  never clicks anything (a test checks the panel has no `.click()`), and it reuses the tour's settle logic.
- Any trusted button press or key stops it at once, and that press is swallowed (it never lands on the screen the check
  put up, such as a Play button on Home). A game that is not the check's own stops it too. An interrupted check records
  no result (it tries again after 10 minutes, at most six times per session), removes its shortcut once its game has
  ended, and puts the page and Home's page back only if Big Picture is still where the check left it; a user who moved
  stays where they went, and menus they opened stay open.
- Uninterrupted, it always ends where it started: menus closed, the starting page (`restoreRoute`), Home's page, the
  shortcut gone; the `restore` step fails if any of that did not happen.

## 4. The migration gate

`Shared/CoreSafetyGate.cs`. A migration that moves data runs only when Core can undo it in one step and Core was seen
working on this PC. `Check(facts)` answers what is missing; empty means go:

- `NoDataBackup` / `DataBackupDamaged` / `DataBackupStale`: a complete, verified data backup at most 2 hours old
  (`FreshFor`). The setup makes one in the same run; a later migration makes its own first.
- `NoRollbackCopy`: the rollback store holds a copy Core Repair will offer afterwards (not newer than the installed Core).
- `NoSmokeTest` / `SmokeTestOtherVersion` / `SmokeTestFailed`: the last Core check passed on the installed version.

Wired into: the install folder move (`Installer.MoveLegacyInstall` passes `CoreSafetyGate.Check` to `CoreInstallMove.Plan`,
which adds `NoDataBackup` and `SmokeTestNotPassed` blockers; the setup logs `Safety net: ...` and `Install move: not now
(...)`). That is the only migration that moves data today; the update repository rewrite
(`PlayhubUpdatePolicy.MigratePersisted`) rewrites one setting value and is not gated. Every later migration (IDENTITY.md
layers 2 to 7, layer 4's data folders first) calls `CoreDataBackup.Create(..., "identity")` and then `CoreSafetyGate.Check`
before it changes anything. `GET /core/safety/state` answers the gate's view for the TV.

The Health row (`core-safety`, "Safety net") uses the same facts (`CoreSafetyGate.Health`): **attention** when the last
check on this version failed (fix: run Core check again, or go back) or the newest backup does not verify; **info** when
no previous Core is kept yet, no settings copy exists yet, or the check waits for a quiet moment; **ok** (*Ready to go
back*) otherwise, with the kept version, when the settings were copied and when the check passed.

## 5. TV checks

1. Update Core from the TV. `%LOCALAPPDATA%\Playhub\data-backups` holds a new `...-update` folder whose
   `manifest.json` names the previous version, lists `tv-pairing.json` (if the TV is paired) and no token or log; the
   update itself is as before.
2. Leave the PC alone for 5 minutes after the update: the Core check runs (Home, Quick Access, the screen blinks for the
   *Core check* game, Big Picture comes back), the shortcut is gone from the library and Recent games, and Big Picture is
   back where it was. `diagnostics\core-check-...` has five screenshots and `report.json`. No notification when it passed.
3. Start a check from Dashboard > System > Advanced and press a button during it: it stops, nothing is recorded, the
   press did nothing else. Launch a game while one waits: it never starts during the game.
4. Updates page: *Go back to Core X with settings from ...*, two presses. Core comes back on the older version with the
   settings from before the update (change one setting before going back to see it return); the TV stays paired;
   `core-data-restore-result.json` says `restored` and the page says the settings are back.
5. Core Repair: the new row asks twice and does the same; with no settings saved it says so.
6. Quick Access / Dashboard Health: the *Safety net* row shows *Ready to go back* after a passed check.
7. Watch for Core's launch curtain or game-session logic reacting to the no-op game (`GamingMode.exe` started by Steam):
   it should look like any short game start and end.

## 6. Still to do

- Quick Access action that opens Core Repair from the Health row (the row only informs and links its fix text).
- A restore on its own (without going back) from the Dashboard, for a migration that failed on the same version.
- Layer 4 (data folders) brings the first migration that calls `CoreDataBackup.Create(..., "identity")` itself.
