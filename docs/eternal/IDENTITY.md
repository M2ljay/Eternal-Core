# Identity (Mark IV, "Leave Playhub behind")

Core gets its own identity in layers, from the door inward. Each layer is a migration with the same shape: write the new
name, keep reading the old one, keep a way back (SAFETY-NET.md), and keep the old name working for at least one release.

Agreed names: install folder `%LOCALAPPDATA%\Programs\Eternal\Core`; Windows identity `Eternal.Core`; main program
`Core.exe`; data under `%APPDATA%\Eternal\Core` and `%LOCALAPPDATA%\Eternal\Core`.

| # | Layer | State |
| - | ----- | ----- |
| 1 | The door: install folder, uninstall key, setup name, release asset, update repository | Implemented. New installs go to Core's folder. **Moving an existing install is implemented but off** (section 2). |
| 2 | Windows identity: AppUserModelID `Eternal.Core` | Planned (section 3) |
| 3 | Main program `Core.exe` (assembly, process name) | Planned (section 4) |
| 4 | Data folders `Eternal\Core` | Planned (section 5) |
| 5 | Names other processes talk through: pipes, mutexes, events, the shell-token header | Planned (section 6) |
| 6 | Big Picture plugin identity: plugin name, folder, QAM tab, storage keys, Steam shortcut tag | Storage keys: four moved in 3.5.7, copy-only with a fallback read (REBRAND.md "Phase 2, layers 2 to 7"). The rest planned (section 6) |
| 7 | Source names: helper exes, namespaces, assembly metadata | Planned (section 6) |

3.5.7 reviewed layers 2 to 7 for what can move without a Windows check; what moved, what stays and why is in
REBRAND.md, "Phase 2, layers 2 to 7". Layers 5 to 7 are this document's proposal for the rest of the seven; the coordinating session checks them against the
Core guide. Apart from layer 6's storage keys (3.5.7), none of layers 2 to 7 is implemented: each needs Windows (taskbar, Explorer, Defender, Steam) to prove it,
and none can be tested on Linux beyond its pure parts.

## 1. Inventory: everything that stores or compares the install path

Exact-path references to `<install>` (today `%LOCALAPPDATA%\Programs\Playhub` on the owner's PC), who owns them, and
what the folder move does with each. "Junction" means the junction left at the old path keeps the reference working.

| Reference | Where it lives | Owner (can Core rewrite it?) | On the move |
| --------- | -------------- | ---------------------------- | ----------- |
| Steam shortcuts of imported games: exe `<install>\Playhub.GameSession.exe`, options `--game "<game exe>"` | Steam's `shortcuts.vdf` | Steam; only Big Picture (`SteamClient.Apps.SetShortcutExe`) or a VDF write with Steam closed (`UwpHookSteamManager`, Import games) | Junction. Not rewritten (see "Steam shortcuts" below). |
| Steam shortcuts Core made for store games (`--store-library`, broken since Steam only) | `shortcuts.vdf`, `%LOCALAPPDATA%\Playhub\StoreLibrary\steam-library-v1.json` | Core Health's removal compares the exact target strings in both | Unchanged strings on both sides, so the removal still matches. |
| Desktop-imported Xbox/Epic shortcuts (`--uwp`, `--epic`, UWPHook) | `shortcuts.vdf` | Steam | Broken already (STEAM-ONLY.md follow-up 2); the junction changes nothing. |
| Start menu and desktop `Core.lnk` (also old `Playhub.lnk`), Startup `Playhub.lnk`, taskbar and Start pins | `%APPDATA%\Microsoft\Windows\Start Menu`, Desktop, `User Pinned\TaskBar`, `User Pinned\StartMenu` | Core (`ShellIdentity.RetargetShortcut`, `UpdateOwnedShortcut`) | Rewritten; each original copied to the move record's backup folder. |
| HKCU `Run` values that start a file in `<install>` | Registry | Core | Rewritten; old value in the move record. |
| Per-app compatibility layers and graphics preference keyed by exe path | HKCU `AppCompatFlags\Layers`, `DirectX\UserGpuPreferences` | Core (HKCU) | Copied to the new path (old values stay); recorded. |
| Uninstall keys `EternalCore` and `Playhub` (`InstallLocation`, `UninstallString`, `DisplayIcon`) | HKCU Uninstall | Core | Rewritten by the setup. `Playhub` is now a hidden copy (below). |
| Installed `unins-playhub.exe` (the previous setup, source of the rollback copy) | `<install>` | Core | Copied to the rollback store **before** the move; moves with the folder. |
| Rollback store, data backups, move record | `%LOCALAPPDATA%\Playhub\rollback`, `data-backups`, `install-move` | Core | Data folders: not moved by layer 1. |
| Gaming Mode startup entries `Playhub Desktop Safety`, `Playhub Focus Rescue` (`powershell -File "<install>\Assets\GamingMode\*.ps1"`) | `%APPDATA%\GamingMode\config.json` (`Gaming.CustomStartupApps`) | Core: the app rewrites them from its own folder whenever it loads the Gaming Mode config (`GamingModeService.NormalizeConfig`) | Junction until the app next loads that config from the new folder, then rewritten. |
| Gaming Mode helper ownership (`owned-helpers.ps1`: a helper is "ours" if its `-File` is under `<install>\Assets\GamingMode`) | Agent package scripts | Core | A helper still running from the old path between the move and the app's first start is not recognised as owned (stopped only by a restart). TV check. |
| `xbox-gamebar.ps1` resolving `Playhub.GameSession.exe` as `$PSScriptRoot\..\..` | Install | Core | Relative: follows the folder. |
| Agent: `MarkIIIHost.FindCoreAppExe`, `ShellFreeOverlayTrialPolicy`, `UwpSteamSessionAssociation.ReadInstalledImages`, `ChainFreeEngine` roots | Agent (`%LOCALAPPDATA%\GamingMode`) | Core (`CoreInstallLocation`: Core's key first) | Finds the new folder. |
| Agent and companion **image-path checks** on a running wrapper: `UwpSteamSessionAssociation.Matches` (wrapper image = installed `Playhub.GameSession.exe`), `NativeGameOverlayEndpoints`, `Playhub.XboxSession` `SteamTrackedWrapperChain` / `TrialSteamTracking` (wrapper and companion = `AppContext.BaseDirectory\...`), `Playhub.GameSession` `Win32CompanionLease` / `UnrealDisplayLease` (`Environment.ProcessPath` = `BaseDirectory\Playhub.GameSession.exe`) | Agent, GameSession, XboxSession | Core | **Unproven.** A wrapper Steam starts through the junction may report the old path (user-mode `ProcessPath`, Steam's log) or the new one (kernel image name), depending on the API. If they disagree, the owned Win32 route, the QAM fix after a non-Steam game, the native overlay and the companion leases refuse to attach. This is why the move is off. |
| Decky plugin: `support_report._installed_app`, `club_feed.core_version` | Plugin | Core | Reads Core's key first. |
| Decky runtime `Playhub-DeckyHost.exe` | `%USERPROFILE%\homebrew\services\PlayhubRuntime` (a copy) | Core | Not in the install folder. |
| Gaming Mode agent and its Start menu entries, Steam "Core Repair" tile | `%LOCALAPPDATA%\GamingMode` | Core | Not in the install folder (layer 4 decides its place). |
| Scheduled tasks `\Core\BitLocker suspend once` (`manage-bde.exe`), `QuickSettings_ApplyPerf` (plugin helper) | Task Scheduler | Core | Neither starts anything in the install folder. |
| Defender Controlled folder access: allowed apps (the user adds `Playhub.exe` to let Import games write `shortcuts.vdf`) | Defender (admin only) | The user | **Cannot be rewritten.** The app now runs from the new path; if folder access is on and Steam's folder is protected, the user allows the new `Playhub.exe`. TV check. |
| Mark I/II updaters (look for `Playhub-Setup.exe`) | Installed Mark I/II apps | n/a | None remain (the door dropped that asset). Mark III+ run `Core-Setup.exe --update`, whose own lookup finds the install. |
| Older setups: a Core Repair rollback to 3.4.0 or 3.3.x, or an old setup run by hand | Rollback store, downloads | Core | Read only the `Playhub` key's `InstallLocation` (else `Programs\Playhub`): the hidden key names the real folder, and the junction covers the default. |
| Firewall rules, URL protocol handlers | none | | Core registers neither. |

### The hidden `Playhub` key (one release)

Every setup writes `HKCU\…\Uninstall\EternalCore` (visible) and `…\Uninstall\Playhub` with the same values plus
`SystemComponent=1`, so Installed apps shows one entry and every pre-door component still finds the install
(`Installer.KeepHiddenLegacyKey`). Uninstall removes both. A pre-door setup that runs over it (a rollback) rewrites the
`Playhub` values but never deletes `SystemComponent`, so the entry stays hidden; Installed apps then shows the
`EternalCore` entry with the newer version until the next update rewrites it. The installed version the setup checks is
read from the installed `unins-playhub.exe` first, so the downgrade guard and the rollback copy follow what actually
ran last. Drop the hidden copy in the release after the first Mark IV release.

### Steam shortcuts

Only Big Picture can change a shortcut while Steam runs (`SteamClient.Apps.SetShortcutExe` / `SetShortcutStartDir`),
and whether changing the exe keeps the app ID (artwork, collections, playtime) has not been verified on this Steam
client. Layer 1 therefore relies on the junction and does not rewrite them. The next step, once the move has been on
for a release: the plugin lists shortcuts whose exe is `<old folder>\Playhub.GameSession.exe`, saves each one's
`appid`, exe, start folder and options to a backup file through the agent, calls `SetShortcutExe` with the new path,
reads the shortcut back and checks the app ID is unchanged (any change: put the old exe back and stop). When none
point at the old folder, the junction can go.

## 2. The folder move (layer 1)

Code: `Source/Shared/CoreInstallMove.cs`, `Installer.MoveLegacyInstall`, `RetargetLegacyLaunchers`, `WriteMoveRecord`,
`RemoveForwardingLink`. Tests: `Source/SafetyNet.Tests` ("move:" checks).

### When it moves

`CoreInstallMove.Plan` answers "move" only when all of these hold; otherwise the update goes into the old folder as
before and the setup logs why (`Install move: not now (…)`):

- the switch is on (`Installer.RelocateLegacyInstall`) or the setup was started with `--move-install`;
- not a Core Repair rollback (`--rollback`);
- Core is installed in exactly `%LOCALAPPDATA%\Programs\Playhub` (a folder the user chose stays where it is), and that
  folder is not already a link;
- Core's folder does not exist or is empty, and is on the same drive;
- the rollback store holds a copy Core Repair will offer afterwards (not newer than the installed version). The setup
  keeps the installed version's setup just before, on every update.
- the safety net's gate passes (SAFETY-NET.md section 4, `CoreSafetyGate`): the data backup this setup made just before
  verifies, and the last Core check (the automated smoke test) passed on the installed version.

### What the setup does

In `Installer.InstallAsync`, after the downgrade guard, stopping Core, keeping the rollback copy and stopping the agent,
before the payload is written:

1. `Directory.Move(Programs\Playhub, Programs\Eternal\Core)`: one rename on one drive. A file still in use makes it fail
   as a whole; nothing changed, the update goes into the old folder, and the next update tries again.
2. `mklink /J Programs\Playhub Programs\Eternal\Core` (a junction needs no elevation), checked by reading the link back.
   If it fails, the folder is renamed back and the update goes into the old folder. (If even that fails, the setup
   carries on in Core's folder and records `MovedWithoutLink`; exact-path references then need Core Repair's rollback,
   which reinstalls into the registered folder.)
3. The payload updates the moved folder in place, exactly like any update.
4. Launchers are repointed (inventory above), each change recorded with its old value, shortcut copies in
   `%LOCALAPPDATA%\Playhub\install-move\backup\`.
5. Both uninstall keys name the new folder; then `install-move\move.json` is written (from, to, version, time, outcome,
   every change).

Uninstall removes the junction (only a link that points at the install; `Directory.Delete` on a junction never touches
its target) and both keys.

### Undoing it

- Core Repair's *Go back to the previous Core* runs the kept setup with `--update --rollback`. A pre-door setup reads
  the hidden `Playhub` key and installs into the moved folder; nothing moves back, and nothing needs to, because the
  junction keeps the old path valid. No data moved, so no data backup is involved (layer 4 brings CoreDataBackup in).
- By hand: delete the junction, rename `Programs\Eternal\Core` back to `Programs\Playhub`, put the shortcut copies from
  `install-move\backup` back and the `Run` values from `move.json`, then run the setup once (it rewrites both keys).

### Why it is off

The move is safe for everything the setup rewrites, and the junction keeps every exact path resolvable. What is not
shown is the row marked **Unproven** above: Core's own game wrapper, launched by Steam through the junction, is checked
by image path in five places, with APIs that may resolve the junction differently. A wrong answer there does not lose
data, but games launched from Steam would lose the owned focus route, the QAM fix, the native overlay and the companion
for as long as the shortcuts point at the old path. Turn `RelocateLegacyInstall` on only after the TV checks below
pass with `--move-install`; if the wrapper checks fail, the fix is either path-tolerant checks (map paths under the
junction to the install folder, or compare file identity) or rewriting the Steam shortcuts first (section 1).

### TV checks (with a build newer than the installed one, run `Core-Setup.exe --move-install` from the desktop)

1. Before: Core Repair offers *Go back to the previous Core* (a kept copy exists).
2. After: `Programs\Eternal\Core` holds the install; `Programs\Playhub` is a junction (`dir %LOCALAPPDATA%\Programs`
   shows `<JUNCTION>`); `install-move\move.json` lists the changed shortcuts; Installed apps shows one `Core`.
3. Start menu, desktop and taskbar pin open Core; the pin stays one icon with the running window.
4. Gaming Mode: enter, Desktop Safety and Focus Rescue start; leave and re-enter after the app has started once.
5. Launch an imported .exe game from Big Picture: it starts, Steam shows it running, the QAM opens over it, the game
   exit watch returns to Big Picture, and the agent log shows the owned Win32 route attached (no "wrapper" refusal).
   Check `Playhub.XboxSession` companion and the native overlay if enabled.
6. Import games adds a new game (with Controlled folder access on, allow the new `Playhub.exe` if asked).
7. Core Repair: *Go back to the previous Core* works and Core starts from `Programs\Eternal\Core`.
8. Uninstall from Installed apps: both folders and the junction are gone, no `Playhub`/`EternalCore` key remains.

## 3. Layer 2: Windows identity `Eternal.Core` (plan)

- **Changes:** `ShellIdentity.AppId` `LoZazaMastro.Playhub` to `Eternal.Core` (window `SetCurrentProcessExplicitAppUserModelID`,
  window property store, `System.AppUserModel.ID` inside owned `.lnk` files). Relaunch command and display name follow.
- **Persisted:** the AUMID inside the Start menu, desktop, Startup and taskbar-pin shortcuts; Explorer's taskbar pin
  cache and jump list cache, keyed by AUMID; Start's pinned tiles.
- **Migration:** the setup rewrites the AUMID in every owned shortcut (Start, desktop, Startup, both `User Pinned`
  folders, matched by target `<install>\Playhub.exe`, like `RetargetShortcut`), recording old values in a record next to
  `install-move`. The app sets the new AUMID only once its own Start shortcut carries it (otherwise the running window
  would split from its pin). No data moves; no CoreDataBackup.
- **Rollback:** the previous Core sets `LoZazaMastro.Playhub` again; its setup's `UpdateOwnedShortcut` rewrites the
  owned shortcuts back. Pins may show a second icon until Explorer restarts.
- **Risk:** taskbar pin splitting into two icons; Start pins losing their tile; Explorer caching the old AUMID until a
  sign-out. Medium, cosmetic, reversible.
- **Test:** pure parts on Linux (which shortcuts are owned, the record); on the TV: pin Core, update, the pin still
  launches and groups with the window; Start search finds "Core"; after a rollback the same.

## 4. Layer 3: `Core.exe` (plan)

- **Changes:** `Playhub.csproj` `AssemblyName` to `Core` (`Core.exe`, `Core.dll`), `CoreInstallLocation.AppExeName`,
  `ShellIdentity.IsMainTarget` (accepts `Core.exe`, and `Playhub.exe` for one release), `Installer.StopRunningPlayhub`
  and every `GetProcessesByName("Playhub")`, the anti-cheat infrastructure list (`AntiCheatProtection`), the release
  script's required entries and `Assert-ReleaseFlags (Playhub.dll)`, `CoreRepairDeckyCommand` (`Playhub.exe
  decky-update`), the agent's `FindCoreAppExe`, `support_report.py`, `PlayhubLauncher`, the UI review guard, the
  Controlled folder access help text (it names the file to allow).
- **Persisted:** shortcuts' targets (owned ones rewritten as in layer 1), `Run` values, per-app settings keyed by exe
  path, Defender's allowed-apps list (user-owned), Windows' per-exe notification and GPU settings, any Steam shortcut a
  user made for `Playhub.exe`.
- **Migration:** ship `Core.exe` and keep a small `Playhub.exe` forwarder for one release that starts `Core.exe` with
  the same arguments and exits (the forwarder is not the main target, so `IsMainTarget` must not adopt it). The setup
  removes the old `Playhub.exe`/`Playhub.dll` from the payload and rewrites owned launchers to `Core.exe`.
- **Rollback:** the previous setup reinstalls `Playhub.exe`; leftover `Core.exe` files must be removed by the older
  setup's payload pruning, or ignored (they are inert). Needs a check that an older Core ignores a stray `Core.exe`.
- **Risk:** high: process-name checks across app, agent, setup and plugin; anti-cheat exclusions; payload hash pins.
- **Test:** a Linux check that no source compares the process name "Playhub" outside an allow-list; CI builds; TV:
  update, start from every launcher, Core Repair rollback, anti-cheat game launch.

## 5. Layer 4: data folders `Eternal\Core` (plan)

- **Changes:** `AppPaths.AppDataRoot` / `LocalDataRoot` (48 uses through them), plus 12 direct `"Playhub"` data paths in
  the agent, GameSession, XboxSession, DeckyHost and shared code (`SteamClientBackup`, `CurtainNativeDisplay`,
  `ModeTransitionVisual`, `GameSessionLog`, `UnrealDisplayLease`, `CupheadWindowedPreference`, `AppContainerTrial`,
  `DeckyRuntimeDirectory`, `SessionFixtureLogs`, `CoreRollback.Root`, `CoreDataBackup`, `StoreShortcutCleanup`), the
  plugin's Python (`support_report.py` logs root and others) and two PowerShell helpers. Decision needed: whether
  `%APPDATA%\GamingMode` and `%LOCALAPPDATA%\GamingMode` (agent config and agent install) join under `Eternal\Core`.
- **Persisted:** `settings.json`, logs, caches, `CurtainDisplay`, `HudDisplay`, Steam artwork and Steam client backups,
  the store data left by Steam only, the rollback store and data backups themselves, secrets (`xbox-shell-token`,
  `tv-pairing.json`, `home-assistant-secret.json`, `jarvis-secrets.json`).
- **Migration:** once, at the first app start of the new version, with Core's other processes stopped (the agent is
  asked first): `CoreDataBackup.Create(…, "identity")` must be `Ok` or nothing moves; then move (rename, same drive)
  each root to `Eternal\Core`, leave a junction at the old root for one release, write a marker. Secrets move with the
  folder (they are excluded from the backup copy, not from the move). The rollback store and data backups stay
  readable from both roots during the release, because an older Core and Core Repair look in `Playhub\rollback`.
- **Rollback:** Core Repair's rollback also offers `CoreDataBackup.Restore` of the `identity` backup (SAFETY-NET.md
  section 3); with junctions at the old roots an older Core reads the moved data directly.
- **Risk:** high: two running components with different data roots during an update; logs and caches read by the
  plugin; a junction at a data root that an older Core's "remove data" deletes through (must delete the link only).
- **Test:** Linux: the backup/move/junction/marker sequence with temporary folders (as `SafetyNet.Tests` does for the
  install move); a check that no code builds a `"Playhub"` data path outside `AppPaths` and an allow-list. TV: update,
  settings and pairing kept, Core Repair rollback, uninstall with "remove data".

## 6. Layers 5 to 7 (plan)

- **Layer 5, IPC names** (`Global\Playhub.Decky.Start`, `Local\Playhub.DeckyHost.*`, `Playhub.XboxCompanion.*`,
  `Playhub.Win32Session.*`, `Global\Playhub.ControllerDriverDependency.1`, `Local\PlayhubGamingModeJsonStore`,
  `X-Playhub-Shell-Token`): no persisted state, but mixed versions run side by side during an update (agent, app,
  plugin, DeckyHost). Each name gets a new one and both are opened/accepted for one release. Low user risk; tested
  by unit checks per pair and a TV update with Gaming Mode on.
- **Layer 6, Big Picture plugin identity** (plugin name `Playhub`, folder `gaming-mode`, QAM tab `shortcut:Playhub`,
  `playhub.*` localStorage keys, Steam shortcut tag `Playhub`, startup entry names): Decky keys settings and the QAM
  layout by name and folder, and Steam keeps the localStorage. Copy-only migration of storage keys with a marker; the
  plugin folder rename needs Decky to unload the old one first. Medium risk; TV only.
- **Layer 7, source names** (`Playhub.GameSession.exe`, `Playhub.XboxSession.exe`, `Playhub-DeckyHost.exe`, namespaces,
  `Playhub*Sha256` metadata keys, `unins-playhub.exe`): the helper exes are referenced by Steam shortcuts (layer 1's
  shortcut rewrite must come first) and by the GPL corresponding-source payload; namespaces are churn with no user
  effect and can stay. Do last, if at all.

## Order and prerequisites

1. Layer 1 move on, after its TV checks (this branch: off, `--move-install` for the trial).
2. Steam shortcut rewrite from the plugin (section 1), then remove the junction and the hidden `Playhub` key.
3. Layer 2, then layer 4 (the first data migration; Core Repair's rollback gains the data restore), then layer 3
   (shares the shortcut rewriting of layers 1 and 2), then 5, 6, 7.
