# Whole-console backup and restore (Core 3.5.1, Mark V)

One backup of everything that makes this PC *this* console, to a folder Vonn chooses (a second drive or the home
server), and the way back, from Steam Settings > Core > Backup with the controller. Brief: `BRIEF-3.5.1.md`, Stream B,
item 1.

## What the user sees

Steam Settings > Core > **Backup** (after Health; drawn with Eternal's plugin kit, `PLUGIN-KIT.md`):

- The header says *Last backup <date>* or *No backup yet*; one line says what is in a backup and that passwords, keys
  and sign-ins are never copied.
- **Back up to**: the destination, typed with the on-screen keyboard: a folder on another drive (`D:\Backups`) or a
  network share (`\\server\backups`). A folder inside anything the backup reads is refused with one sentence.
- **Keep**: 3, 5 (default) or 10 backups; each press moves to the next. The newest complete backup is never removed.
- **Back up now**: never during a game. The row shows *Backing up… 42%*, then *Checking the copy… 100%*, then
  *Backup made: 1,234 files, 2.1 GB.*
- **Backups**: every complete backup at that place for this PC, newest first (date, files, size, Core version).
  Pressing one asks *Restore this backup?* (Steam and Core close, the backup is put back, both start again; files are
  replaced, never deleted; what is replaced is kept on this PC; sign-ins and keys entered since stay). On OK the page
  shows *Checking the backup…*, *Closing Steam…*; Steam and Core come back by themselves and the page then says
  *Restored: N files put back.* (or one plain sentence for what went wrong).

## What a backup holds

| Source key | Where | How |
| --- | --- | --- |
| `core-appdata-playhub`, `core-localappdata-playhub`, `core-appdata-gamingmode` | Core's data folders (`CoreDataBackup.Roots`) | As the safety net's data backup copies them (`CoreDataBackup.Include`), **without** the TV pairing file |
| `steam-user-config` | `<Steam>\userdata\<account>\config` of the signed-in account | Copied: `shortcuts.vdf` (non-Steam shortcuts), `grid\` (their artwork), `localconfig.vdf` and the rest of the folder |
| `steam-controller-configs` | `<Steam>\steamapps\common\Steam Controller Configs\<account>` | Copied (Steam Input layouts; the same folder Core's back-paddle check reads) |
| `decky-settings` | `%USERPROFILE%\homebrew\settings` (Decky and every plugin, Core's own included) | Text files only, **cleaned** (below); a binary file there is left out |
| `decky-data` | `%USERPROFILE%\homebrew\data` (The Collector's database, ...) | Copied |
| `emudeck-settings` | `%APPDATA%\EmuDeck\settings.ps1` | Cleaned |
| `emudeck-saves` | EmuDeck's `$savesPath` from `settings.ps1` (the key The Collector's EmuDeck backend reads) | Copied |
| `emulator-<id>` | Each emulator `EmulatorProbes.Locate` finds: only the config files Core's catalogue names (settings checks, RetroAchievements switches, hotkeys) | Cleaned; the emulator itself is never copied |

The account is `HKCU\Software\Valve\Steam\ActiveProcess\ActiveUser`, else the most recent account in
`loginusers.vdf` (Steam closed); without either there are no Steam sources. **Collections** are not a file Core's code
names: Steam keeps them in the user's config folder, which is taken whole, so they ride along. That is an inference, not
a verified fact: TV check 4 proves or disproves it.

Left out everywhere: caches (any folder with "cache" in its name), `temp`, `tmp`, `logs`, `*.log`, `*.tmp`, video and
audio, any single file over 1 GB (named in the manifest), and the credential rules below. Reparse points (junctions,
links) are never followed. A backup larger than 200 GB, or one that would leave less than 1 GB on the destination (when
the destination can tell), is refused before anything is written.

## Credentials never leave the PC

`ConsoleBackup.Decide` and `ConsoleBackup.Sanitize` (`Source/Shared/ConsoleBackup.cs`):

- **Never copied, by name:** `xbox-shell-token`, `tv-pairing.json` (even DPAPI-sealed: a backup can sit on a share),
  `home-assistant-secret.json`, `jarvis-secrets.json`, anything whose name holds token, secret, credential, password,
  apikey/api-key/api_key, signing or private key, and `*.key`, `*.pfx`, `*.p12`, `*.pem`, `*.kdbx` (so the helper
  signing key and PCSX2's `secrets.ini` never go); browser credential files (`Cookies`, `Login Data`, `Web Data`,
  `Local State`).
- **Never walked:** browser and chat-client profile folders (`Local Storage`, `Session Storage`, `IndexedDB`, `Cookies`,
  `Network`, `blob_storage`, `Service Worker`, `User Data`, `EBWebView`, `WebView2`, `leveldb`, ...). That is where
  Discord keeps its token.
- **Cleaned:** a settings file is copied only after every setting whose *name* reads as a credential (token, secret,
  password, credential, api key, cookie, session, auth, private key) is removed from the copy: JSON properties at any
  depth, INI/cfg lines by key. The Collector's `romm_api_token`, `steamgriddb_api_key` and `ra_web_api_key` go this way,
  and so does each emulator's RetroAchievements token (the catalogue's token keys are named explicitly as well). A file
  that cannot be parsed is left out (nobody could say it is clean). A removed value is never kept, compared or logged;
  the manifest only marks the file as cleaned.

Secrets that were left out are counted in the manifest (`secretsLeftOut`), never listed.

## Where and how it is written

`<destination>\Core\<PC name>\<yyyyMMdd-HHmmss>-console\<source key>\...` and `manifest.json` (schema 1, kind
`core-console-backup`: each source with its path and totals; every file with its size, SHA-256 and whether it was
cleaned; what was left out and why). The copy is staged in `.incoming-<id>`, every file is hashed again, and only then
does the folder get its name: a backup that exists is a backup that verifies. A backup of the same second is never
overwritten (`exists`). After a new backup the newest *keep* complete ones stay; folders named like a backup without a
complete manifest, and staging leftovers, are removed once a complete one exists. A file that could not be read (held
open by another program) is left out and counted (`unreadable`), never silently.

Settings: `%APPDATA%\GamingMode\console-backup.json` (`destination`, `keep`, and `componentUpdates` for UPDATES.md),
written only by the agent.

## Restore

1. `POST /core/backup/restore?name=...&confirm=1` (never during a game). The agent verifies every file of the backup
   (size and SHA-256) first: a damaged backup stops here and nothing is closed.
2. The agent closes Steam (`steam.exe -shutdown`, then ends it after 45 s, as the Steam update job does), writes
   `console-restore-request.json` (backup, folder, its process id, its own entry `agent`/`shell`), starts
   `GamingMode.exe console-restore` hidden and exits (`IHostApplicationLifetime.StopApplication`).
3. The restore run (`ConsoleRestoreRun`, isolated from the agent like Core Repair) takes the request once (stale after
   five minutes), waits up to 90 s for the agent to be gone and for Steam to be closed (else `agent-running` /
   `steam-running`, nothing changed), then `ConsoleBackup.Restore`:
   - verifies the backup again;
   - for each backed-up file: identical now: left alone; a **cleaned** settings file is written only where there is
     none (a key or sign-in entered since always stays); anything else is written;
   - copies the current version of every file about to be replaced to
     `%LOCALAPPDATA%\Playhub\console-restore\<time>-before-restore\` with its own verified manifest, before any write
     (`no-safety-copy` otherwise: nothing changes);
   - writes each file beside its target, checks the copy's SHA-256 against the manifest, then moves it over the target;
   - reads every written file back and hashes it once more (`verify-failed`).
   A restore **never deletes**: a save made after the backup stays. A source with no folder on this PC now is counted
   and left alone.
4. It writes `console-restore-result.json` (name, ok, code, counts, whether a safety copy exists) and starts the agent
   again with its own entry (never `--boot`). The agent, within ten minutes of that result and in Gaming Mode, starts
   Steam again (`ModeManager.RestartSteamAsync`). The page shows the outcome for six hours.

Codes: backup `too-large`, `no-space`, `unreachable`, `exists`, `verify-failed`, `write-failed`; restore `damaged`,
`unknown-backup`, `bad-manifest`, `no-safety-copy`, `partial`, `verify-failed`, `agent-running`, `steam-running`;
both `game-running`, `busy`, `unexpected`. Each has one sentence in 12 languages (`src/coreBackupLocale.ts`).

## Test restore (3.5.5, restore proof)

Mark V's milestone 2 is done when a restore is proven on real hardware. A real restore closes Steam and replaces files;
**Test restore** proves the same thing with no risk. Settings > Core > Backup > **Test restore** (shown once a backup
exists; never during a game, never beside a backup or a restore):

1. `POST /core/backup/test-restore` (`name` optional: the newest complete backup otherwise; `main.py`
   `core_backup_test_restore`) starts it in the background; `GET /core/backup/test-restore`
   (`core_backup_test_restore_state`) answers its stage (`verifying`, `test-restoring`, `done`, `failed`), progress and
   result. Steam and the agent keep running.
2. `ConsoleBackup.TestRestore`: the backup is verified first (every file's size and SHA-256: `damaged` otherwise); room for
   the copy on the scratch drive is checked (`no-room`); then every file is copied out of the backup the way a restore
   writes it, into `%LOCALAPPDATA%\Playhub\console-restore-test\test-<time>-<id>\<source>\...`, and its SHA-256 compared
   with the manifest (`verify-failed`); every **cleaned** settings file is read back and must parse as the backup read it
   (JSON, or settings text) with no setting named like a credential left (`parse-failed`). The scratch folder is removed
   afterwards whatever happened. Nothing outside it is written; the live files are never touched.
3. The row says *Testing… 42%*, then *A restore would succeed: 1,234 files, 2.1 GB, 18 cleaned settings files read back.*
   or one sentence: *That backup is damaged, so a restore would not succeed.*, *A cleaned settings file could not be read
   back, so a restore would not be complete.*, *There isn't enough room on this PC to test the restore.*, *No backup to
   test yet.*, *The test could not finish. Try again.* agent.log has one line with the code and the counts.

Codes: `would-restore`, `unknown-backup`, `no-backup`, `damaged`, `bad-manifest`, `no-room`, `verify-failed`, `parse-failed`,
`write-failed`, `unexpected`; the route also answers `game-running`, `busy`, `no-destination`.

What it does not prove: that the live folders accept the writes (permissions, files held open), the safety copy, and Steam
closing and coming back. TV check 3 (a real restore) still proves those once.

## Routes

`GET /core/backup/state`, `POST /core/backup/settings?destination=&keep=`, `POST /core/backup/run`,
`POST /core/backup/restore?name=&confirm=1`, 3.5.5: `GET`/`POST /core/backup/test-restore?name=` (loopback only;
`MarkIIIHost.ConsoleBackup.cs`). The plugin calls them
through `main.py` `core_backup_state`, `core_backup_settings`, `core_backup_run`, `core_backup_restore`.

## Limits (known)

- A network share is reached as the signed-in Windows user. A share that needs a password Windows has not saved
  answers *Core can't reach that folder*; Core never asks for or stores that password.
- Files held open while the backup runs (a plugin's SQLite database being written) are copied as they are at that
  moment; a database caught mid-write may need its plugin to rebuild it. Backups never run during a game, and the
  database files are small; a restore runs with Steam closed.
- The Decky loader keeps running during a restore (only Steam and Core's agent close). Plugins write their settings
  when they change them, not on their own, so this is expected to be harmless: TV check 3 covers it.
- Restoring onto a different PC or a fresh Windows works for every source whose folder exists there; Steam's per-user
  folder exists only after that account has signed in once.

## Tests

3.5.5: `Source/ConsoleBackup.Tests` (`FoundationsTests.cs`: the test restore restores every file into scratch with the
counts, verifies first, catches a damaged backup, refuses without room, leaves no scratch folder and never touches the live
files; the agent never closes Steam or itself for it), `tests/core3505-foundations.test.mjs` (the row's words in 12
languages, the backend's calls).

`Source/ConsoleBackup.Tests` (Linux): what is copied, cleaned or left out (every credential rule, Discord's Local
Storage, browser profiles, PCSX2's token and `secrets.ini`, The Collector's three keys), the destination rules, names
and retention, the source list, a real backup of a fake console on temporary folders (no secret value anywhere in the
backup, verification, tampering caught, never overwritten, refusals leave nothing), restore (changed files back, never
deletes, cleaned settings kept as they are now, the safety copy, the counts, idempotent), the hand-off files, and the
agent's wiring read from its sources (routes once, loopback, confirm, never during a game, verified before Steam
closes). `Source/CoreHealth.Tests` (`ConsoleBackupDiscoveryTests.cs`): every catalogue emulator's config files are
copied cleaned or not at all, every RetroAchievements token key is removed, PPSSPP's token file is never named; the
signed-in account. `tests/coreBackup.test.mjs`: the page's words in 12 languages, every code worded, the page drawn with
the kit, the restore asked first, the backend matching the agent's routes.

## TV checks

1. Settings > Core > Backup: set **Back up to** to the home server's share with the on-screen keyboard; *Back up now*:
   the percentage moves, then *Backup made*. On the server, `Core\<PC>\<time>-console\manifest.json` exists; search the
   folder for the RomM token, the RA Web API key and the Discord token: none is there.
2. Make three more backups with Keep at 3: three remain, the newest first.
3. Rename a non-Steam shortcut and change a setting in The Collector, then restore the first backup: Steam and Core close
   and come back by themselves (no window, no desktop), the shortcut has its old name, The Collector still signs in to
   RomM (its keys were kept), and the page says *Restored*. `%LOCALAPPDATA%\Playhub\console-restore\` holds the
   replaced files.
4. Collections: rename a collection, restore, and check whether the old name came back. If it did not, say so: the
   collections then need their own source.
5. Start a game and open Backup: *Back up now* says backups wait until the game ends.
6. (3.5.5) Settings > Core > Backup > *Test restore*: the percentage moves, then *A restore would succeed* with the counts;
   Steam and Core stay open; `%LOCALAPPDATA%\Playhub\console-restore-test` is empty afterwards and no live file's modified
   time changed. Do it once with the backup on the home server's share.
