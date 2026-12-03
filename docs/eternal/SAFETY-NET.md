# Safety net (Mark IV)

Mark IV's definition of done: **Core backs up and can roll back in one step before any migration that moves data.**
Two pieces: the previous version of Core kept for a one-step rollback, and a dated copy of Core's user data before a
migration moves it.

| Piece | State |
| --- | --- |
| Previous installer kept on every update (setup) | Implemented; compiles in CI; needs a TV check |
| Downgrade guard, `--rollback` flag (setup) | Implemented; compiles in CI; needs a TV check |
| Core Repair: *Go back to the previous Core* (agent + window) | Implemented; compiles in CI; needs a TV check |
| Data backup and restore (`Shared/CoreDataBackup.cs`) | Implemented and tested on Linux; not wired into any migration yet |
| Going back from Big Picture: Core Dashboard > Updates, *Go back to Core X.Y.Z* (3.4.3) | Implemented; compiles in CI; needs a TV check |
| Unattended setup (`--update --unattended`): no window, outcome file, agent started again (3.4.3) | Implemented; tested on Linux (wiring); needs a TV check |
| Health row / Quick Access entry for the rollback | The Dashboard's Updates page offers it (3.4.3); a Health row is still designed only |
| Restore of a data backup offered together with the rollback | Designed only (comes with the first migration) |
| Install folder move gated on a kept rollback copy (Mark IV door, [IDENTITY.md](IDENTITY.md)) | Implemented, off by default; tested on Linux |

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

## 2. Data backup before a migration

`Shared/CoreDataBackup.cs`, for the identity work (Phase 2, `REBRAND.md`) and any later migration that moves user
data. Not wired into a migration yet.

- **What:** `%APPDATA%\Playhub`, `%LOCALAPPDATA%\Playhub` and `%APPDATA%\GamingMode`, into
  `%LOCALAPPDATA%\Playhub\data-backups\<yyyyMMdd-HHmmss>-<reason>\<root key>\...` with `manifest.json` written last
  (staged in `.incoming-<id>`, renamed when complete).
- **Never copied:** secrets (`xbox-shell-token`, `tv-pairing.json`, `home-assistant-secret.json`, `jarvis-secrets.json`,
  and any file named like a token, secret, credential, password or key file: `.key`, `.pem`, `.pfx`, `.p12`); caches
  (any folder whose name contains "cache", `EBWebView`, `GPUCache`...); `temp`, `tmp`, `logs`, `*.log`, `*.tmp`; Core's
  own copies and downloads (`backups`, `downloads`, `rollback`, `data-backups`, the agent's `diagnostics`). Junctions
  and links are not followed.
- **Refusals:** more than 4 GB (an exclusion is missing), less than 2 GB left on the drive, or a file that cannot be read
  (a migration must not start from a partial copy).
- **Kept:** the last two. A backup being restored from, and the safety copy a restore makes, are never pruned by that
  restore.
- **Restore:** `CoreDataBackup.Restore(backupRoot, name, roots, now)`, with Core's processes stopped by the caller. It
  first backs up the current state (`before-restore`), so a restore can be undone. Then, per root, it deletes the
  included files the backup does not have and copies every backed-up file back. Excluded paths (secrets, caches, logs,
  downloads) are never touched, so a rotated secret stays the current one.
- **How a migration uses it:** `Create(..., reason: "identity")`; if it is not `Ok`, the migration does not run. On a
  failed migration, or with the rollback of section 1, it offers `Restore` of that backup.

## 3. Still to do (designed only)

- Health row "Previous Core kept: 3.3.20" (information) and a Quick Access action that opens Core Repair; the agent can
  read `CoreRollback.Read` cheaply.
- When the first data migration lands: the rollback action asks once more and also restores that migration's data
  backup (a newer Core's migrated data may not be readable by the older one).
- Done in 3.4.3: `--update --unattended` finishes on its own, with no window, writes `core-update-result.json` and starts
  the agent again (UPDATES.md). The TV's update and both ways of going back use it.
