# Gauntlet containment and its own home folder (design for a later Eternal-Gauntlet release)

Mark V milestone 2 asks for "Gauntlet gets its own home folder and plugin containment". Both live in Eternal-Gauntlet's
own repository (M2ljay/Eternal-Gauntlet, the owner's fork of Decky Loader, GPLv2), not in Core: **nothing of this page is
built in Core 3.5.5** (Core 3.5.7 builds Core's side of containment: section "Containment (3.5.7)" below). It is the concrete design for a Gauntlet release (proposed `3.3.1+eternal.4` on the 3.x line and
the matching 4.x build), plus the small changes Core makes when that release is pinned. Today's behaviour is in
[GAUNTLET.md](GAUNTLET.md). Status: draft for Vonn's and Gemini's review.

## Goals and limits

- One misbehaving plugin never takes Big Picture, Gauntlet or the other plugins down, and never boot-loops the console.
- Gauntlet's state stops living in the shared `%USERPROFILE%\homebrew` tree beside everything else.
- Only plugins Vonn trusts load; an update that breaks one goes back by itself.
- Not a sandbox. Decky plugins are Python with the user's rights and frontend code in Steam's own CEF context; nothing
  here makes a hostile plugin safe. Containment limits damage from **broken** plugins and makes trust explicit; it does
  not replace "install only what you trust".
- No new prompt, window or console at any point (the Mark IV form rules); every refusal is one plain Health line.

## 1. Gauntlet's home folder

| Today | After |
| --- | --- |
| `%USERPROFILE%\homebrew\plugins\<folder>` | `%LOCALAPPDATA%\Eternal\Gauntlet\plugins\<folder>` |
| `%USERPROFILE%\homebrew\settings`, `data`, `logs` | `%LOCALAPPDATA%\Eternal\Gauntlet\settings`, `data`, `logs` |
| `%USERPROFILE%\homebrew\services` (loader exe, `core-decky.json`) | `%LOCALAPPDATA%\Eternal\Gauntlet\services` |
| loader state in `homebrew\settings\loader.json` | `%LOCALAPPDATA%\Eternal\Gauntlet\gauntlet.json` |

- **One switch, one place.** Gauntlet reads its root from `DECKY_HOME` (upstream Decky reads `DECKY_HOME` in its platform helpers: to
  be confirmed on both Gauntlet lines before relying on it; Gauntlet makes `Playhub-DeckyHost` set it, as it sets `DECKY_CORE_MANAGED` today in
  `Shared/GauntletSwitches.cs`). Plugins keep using Decky's `decky.DECKY_PLUGIN_SETTINGS_DIR` and friends, so a plugin
  that follows Decky's API moves with no change. A plugin that hard-codes `~\homebrew` keeps working through the link below.
- **Move, never copy-and-forget.** On first start of the new release Gauntlet runs a one-time migration (marker
  `gauntlet.json` `"home": 2`): it takes a Core data backup first (`CoreDataBackup.Create(..., "gauntlet-home")`, gated by
  `CoreSafetyGate.Check` as every data migration is, SAFETY-NET.md section 4), copies `plugins`, `settings`, `data` into
  the new root, verifies every file by SHA-256, then renames `%USERPROFILE%\homebrew` to `homebrew.moved-<date>` and
  leaves a directory junction `homebrew -> %LOCALAPPDATA%\Eternal\Gauntlet` so hard-coded paths and the user's own
  scripts still resolve. Nothing is deleted. A failed verification leaves the old tree in use and logs one line.
- **Core's side.** Every Core path that names `homebrew` already goes through the agent's `DeckyHomebrewFolder()` and the
  plugin's settings lookups; they read the root from `core-decky.json` (`home`) when present, else today's folder. The
  console backup's `decky-settings` / `decky-data` sources follow the same answer (BACKUP.md). The protected forks
  (`ProtectedPluginForks.json`) and the renamed-folder tidy match by folder name, so they are unaffected.
- **Undo.** Core Repair's *Update Decky* to a release before the move restores the old layout from `homebrew.moved-<date>`
  (the junction is removed first). Kept for two Gauntlet releases, then the moved folder is offered for removal in Health.

## 2. Permissions

Each plugin declares what it needs in `plugin.json` (`"eternal": { "permissions": [...] }`); Gauntlet enforces what it
can and records the rest:

| Permission | Means | Enforced by Gauntlet |
| --- | --- | --- |
| `network` | the backend opens sockets | recorded (Python cannot be blocked from sockets in-process); shown in the plugin list |
| `agent` | calls Core's agent on 127.0.0.1:47991 | the agent refuses loopback calls without Gauntlet's per-plugin header token (issued at plugin start, never written to disk) for routes marked `plugin-scoped` |
| `steam-write` | frontend calls that change Steam (`SteamClient.Apps.AddShortcut`, settings) | Gauntlet's frontend wraps `SteamClient` per plugin and logs denied calls; enforced for the listed namespaces |
| `files:<scope>` | reads/writes outside the plugin's own settings/data folders | recorded; the backend's working directory is its own data folder |
| `elevate` | runs anything elevated | refused (Core's rule: no elevation prompts from Big Picture) |

- **Default deny for new plugins, default allow for the owner's forks.** The forks in `ProtectedPluginForks.json` and
  Core's own plugin load with what they declare. Any other plugin loads with nothing beyond its own folders until Vonn
  allows its list once from Settings > Core > Plugins (one confirmation, drawn with the kit; no Windows prompt).
- **Undeclared use** (a `steam-write` call from a plugin without it) is refused in the frontend wrapper and written to
  `gauntlet-failures.json` with stage `permission`, which Core's Health *Plugin problems* row already shows.

## 3. Containment and boot-loop protection

- **Per-plugin process.** Gauntlet already starts each backend as its own Python process (sandboxed_plugin); 4.x keeps
  that. Containment adds: a Windows Job Object per plugin backend with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, a memory cap
  (default 1 GB, `plugin.json` may ask for up to 2 GB), `JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION` and
  below-normal priority while a game runs. A runaway backend is ended alone; Gauntlet and the other plugins stay.
- **Frontend isolation.** Each plugin's frontend mounts inside its own error boundary (Gauntlet's), and its
  `onDismount` runs in a try with a 2 s budget. A plugin whose frontend throws on load three times is marked failed for
  that Steam session (stage `frontend`) and not mounted again until Steam restarts.
- **Boot-loop protection.** Gauntlet writes a start ledger, `%LOCALAPPDATA%\Eternal\Gauntlet\starts.json`: for each start,
  the time, which plugins were loading, and whether the loader reached "all plugins loaded" plus 60 s of Big Picture up.
  - Two unclean starts in a row within 10 minutes: the next start is **safe start**: only Core's plugin and the owner's
    forks marked `essential` (Core, The Collector) load; Health says *Core started without your other plugins after
    two failed starts* with *Load them again*.
  - The plugin that was loading last in both unclean starts (or whose backend crashed first) is put in **quarantine**:
    not loaded until Vonn chooses *Try <plugin> again*, or a newer version of it is installed. Recorded in
    `gauntlet-failures.json` (stage `quarantine`).
  - Three unclean starts even in safe start: Gauntlet itself stands down (no plugins) and Core's agent offers Core
    Repair's *Update Decky* on the next Health answer. Big Picture always comes up, plugins or not.
  - Core's agent never restarts Steam or Gauntlet more than twice in 10 minutes for plugin reasons (today's restart
    paths are counted in the same ledger), so Core cannot cause the loop it protects against.
- **Watchdog for hangs.** A backend that does not answer Gauntlet's ping for 30 s is ended (its Job) and restarted once;
  a second hang in the same session is a failure (stage `start`).

## 4. Signed plugins with rollback

- **What is signed.** Every release ZIP of a plugin Core installs or updates (the owner's forks, Core's plugin
  component) carries a detached Ed25519 signature `<zip>.sig` over the ZIP's SHA-256, made in that repository's release
  workflow with a key held as a GitHub secret. Gauntlet's release carries the public keys it trusts in
  `trusted-keys.json` (one per Eternal repository, plus a key-rotation list), built into the loader, not read from disk.
- **What Gauntlet checks.** Before installing a ZIP: the SHA-256 (as today), the signature against the key for that
  plugin's repository (both owners during the Mark V repository move, `EternalRelease.ReleaseOwners`), and that the
  plugin name inside matches the repository's plugin. Unsigned or wrongly signed: refused, one Health line. A plugin
  from Core's own store that is not one of the owner's forks installs as **unsigned** and gets the default-deny
  permissions above; there is no silent trust.
- **Rollback.** Every install keeps the previous folder as `<folder>.previous` (one), with its signature and manifest,
  and writes `installed.json` (version, SHA-256, signer, time). After an update Gauntlet watches the plugin's next three
  starts: a crash of its backend, a frontend failure or a boot-loop quarantine within them rolls it back to
  `.previous` by itself, marks that version as **refused** (never offered again; a newer one is) and says so once:
  *<Plugin> went back to <version>: the update did not start.* Settings > Core > Plugins offers *Go back to <version>*
  by hand while a previous folder exists. This is the same shape as Core's own Undo after a smaller update (UPDATES.md,
  3.5.5: payload `.previous`, marker, undone version) so both read alike in Health.
- **Core's side.** Core's update paths (`PluginForkInstaller`, the component installer) hand the `.sig` with the ZIP and
  stop installing a fork release without one once the pinned Gauntlet checks signatures (`ProtectedPluginForks.json`
  gets `"signed": true` per fork, flipped one fork at a time after its first signed release).

## 5. Rollout

1. Gauntlet release with the home folder behind `DECKY_HOME` (Core sets it only from the Core release that pins it) and
   the start ledger in **record-only** mode: no safe start, no quarantine; Health shows what it would have done.
2. One week of clean ledgers on the TV, then safe start and quarantine on.
3. Signing in every Eternal plugin repository's release workflow; Gauntlet verifies but does not refuse (logs).
4. Refusal of unsigned updates for the owner's forks, one fork at a time; permissions' default deny for other plugins.

## Tests (in the Gauntlet repository)

The migration on fake trees (copy, verify, junction, nothing deleted, refusal leaves the old tree), the ledger's
decisions (two unclean starts -> safe start, the culprit chosen, three -> stand down, the restart cap), signature
verification (good, wrong key, wrong repository, unsigned, both owners), rollback on a crashing update and the refused
version. Core's side: `CoreHealth.Tests` for the new failure stages and `MarkIII.Tests` for the pin carrying `home`.

## TV checks (when the release exists)

1. First start after the update: `%LOCALAPPDATA%\Eternal\Gauntlet` holds the plugins; `homebrew` is a junction; every
   plugin loads; a Core data backup named `...-gauntlet-home` exists.
2. Install a test plugin that crashes on load: after two restarts Core comes up in safe start and Health names it.
3. Publish a fork update that crashes: it goes back by itself within three starts and is not offered again.
4. An unsigned ZIP of one of the owner's forks is refused with one Health line; nothing is replaced.

## Containment (3.5.7)

Core 3.5.7 builds Core's side of Gauntlet's plugin containment (Gauntlet: `eternal/containment` on the 4.x line,
commits `d19322b` and `9a92431`; the 3.x port is `eternal/v3-containment`, in progress; formats in Gauntlet's
`ETERNAL.md`, "Plugin containment" and "Home folder"). Branch `m5/3507-gauntlet`. Nothing here needs a Gauntlet with
containment: with an older loader every file below is simply missing and Core says nothing.

### Switches (`Shared/GauntletSwitches.cs`)

- `DECKY_CONTAINMENT=record`, set explicitly (`GauntletSwitches.Containment`). Gauntlet writes the start ledger and
  `gauntlet-containment.json`, every plugin still loads, and Health shows what `on` would have done. `on` comes in a
  later release, after a week of clean ledgers on the TV. A value already in the environment still wins.
- `DECKY_ESSENTIAL_PLUGINS`: **not set**. Gauntlet's default already makes Core's plugin (`gaming-mode`) essential.
  Adding the Eternal companions is not clearly safe: an essential plugin is never held back for failing and still
  loads in a safe start, so a companion update that crashes the loader would keep the loop going until Gauntlet stands
  down, and a stand-down holds back Core's own plugin as well. Safe start is most useful exactly when it leaves the
  companions out. Revisit with the signed-plugin rollback (section 4), which handles a bad companion update directly.
- `DECKY_HOME`: **not set**. The home folder move stays off this release.

### Gauntlet's home (`Shared/GauntletHome.cs`)

One resolver: `DECKY_HOME` (the environment's value, else Core's switch, as `GauntletSwitches.Apply` gives the loader)
once `<DECKY_HOME>\settings\gauntlet-home.json` exists there (Gauntlet's commit point of the move), else
`%USERPROFILE%\homebrew`. A relative value is ignored, as Gauntlet ignores it. Routed through it in 3.5.7:
`gauntlet-failures.json` (`GauntletFailuresPolicy.DefaultPath`, so the *Plugin problems* row, the fork presence row and
Bring the plugin back), `gauntlet-containment.json` and the start ledger `gauntlet-starts.json`. Nothing else moves yet.

**Follow-up for the release that turns the move on** (every hard-coded homebrew path found in 3.5.7; each must go
through `GauntletHome` or a twin of it in Python and TypeScript before `DECKY_HOME` is set). `services` is never moved
by Gauntlet (loader exes, `core-decky.json`, `PlayhubRuntime`), so the paths marked *services* can stay.

| Where | What |
| --- | --- |
| `GamingModeAgent/.../MarkIIIHost.Health.cs` `DeckyHomebrewFolder()`, `DeckyPluginsFolder()` | plugin tidy, Armory tidy, fork renames, Core Metadata retirement, fork presence |
| `GamingModeAgent/.../MarkIIIHost.Batch.cs` (logs, plugins) | Decky plugin logs row, installed plugin list |
| `GamingModeAgent/.../MarkIIIHost.cs` `DeckyServicesFolder()` | *services*: `core-decky.json` |
| `GamingModeAgent/.../ProcessTools.cs` (helper paths; loader fallbacks) | helper compatibility paths; *services* loader fallbacks |
| `GamingModeAgent/.../DashboardApi.cs` | `homebrew\plugins` (Quick Settings installed?) |
| `GamingModeAgent/.../ChainFreeEngineService.cs` | `plugins\gaming-mode`, `settings\gaming-mode` |
| `Shared/ConsoleBackup.cs` | backup sources `decky-settings`, `decky-data` |
| `Shared/CoreDataBackup.cs` | `plugin-settings` root |
| `Shared/PluginForkUpdates.cs` | `homebrew\plugins` |
| `Shared/DeckyStartupGuard.cs` | *services*: `PlayhubRuntime` (script and C#) |
| `GamingModeDeckyPlugin/main.py` (themes, `services`, `logs`) | CSS themes folder, the support bundle's logs |
| `GamingModeDeckyPlugin/quick_settings/main.py` | fallback `settings\quick-settings` (normally `DECKY_PLUGIN_SETTINGS_DIR`, which follows the move) |
| `quick_settings/core_notifications.py` `homebrew_root()` (used by weather, launch screen, achievement sources) | derived from the plugin's own folder, so it follows the move; check only |
| `ChainFreeEngine` sample and checks | developer tools |
| Desktop app: `AppPaths.DefaultDeckyPluginsPath`, `DiagnosticsService`, `DeckyInstallerService` (*services*), `CssLoaderInstallService`, `ExtraService` (themes), `MainWindow.DeckyRepair` (*services*) | not touched in 3.5.7 |

### Core Health: *Plugin starts* (`plugin-containment`)

`GamingModeAgent/.../GauntletContainment.cs`, read like `GauntletFailures.cs` (with sharing, never locked; missing =
nothing to say; unreadable = no data this round). A row only when there is something to say:

| State | Level | When | Says (en) | Fix |
| --- | --- | --- | --- | --- |
| `stand-down` | attention | `start.mode` is `stand-down` | Core started without any plugins after three failed starts | *Update plugin support* (Core Repair's Update Decky) |
| `safe` | attention | `start.mode` is `safe` | Core started without your other plugins after two failed starts | *Load them again* (`eternal/containment_reset`) |
| `skipped` | attention | a `skipped[]` entry is `enforced` | Held back after failed starts: Forge | *Try Forge again* (`eternal/retry_plugin`) |
| `noted` | info | record mode's "would have" (`enforced: false`, `wouldBe` not `normal`) or `willSkip[]` | All plugins loaded · Forge would have been held back | none |

One detail line per plugin (why, in plain words, plus the masked last line of its error). Core's own plugin reads
"Core". The words are in Core's 12 languages (`healthReport.ts`, `CONTAINMENT_WORDS`) and never say Decky, Gauntlet,
loader or a folder name. *Try <plugin> again* and *Load them again* run in Quick Access (`gauntletContainment.ts`,
through Decky's router); a loader without the routes answers "That didn't work". *Update plugin support* calls the
existing `POST /core/repair/run?action=update-decky` (new callable `core_repair_update_decky`). `HealthFix.cs` gives
each attention state its fix. The Health strip's Core column counts the row.

### The update check's plugins step (`core3506.ts` `pluginsStep`)

The containment row joins the two plugin rows. A safe start or a stand-down fails the step; a plugin held back fails it
only when it is Core's or an Eternal companion's (unchanged rule: only those can fail it), otherwise it is a warning
that names it. The record-mode note is information and never counts.

### Core's own restarts are not unclean starts

Gauntlet counts a start as unclean until it settles (every backend has an outcome, then 60 s up) or the loader shuts
down on purpose. Core stops Decky with `TerminateProcess` (`DeckyProcessTree`), so no exit hook runs: a *Restart
plugins* within that minute would read as a crash, and two of them as a boot loop. Mechanism: every stop the agent makes
on purpose goes through `ProcessTools.StopDeckyOnPurpose` (Restart plugins, component updates, the renamed-plugins
fix, the switch to the desktop). When a loader was really stopped (a loader that already died is left as Gauntlet saw
it), after it has exited and before the next one starts (both under `DeckyStartupGuard`'s lock), Core writes into the
newest boot of `gauntlet-starts.json` exactly what Gauntlet's own shutdown writes: `"ended": "shutdown"`, plus
`"endedBy": "core:restart"` and `"endedAt"` (`GauntletStartLedger`). Only an unsettled boot that has not ended is
touched; everything else is kept; atomic replace; UTF-8 without a BOM (Gauntlet reads it with Python's `utf-8`). The
plugins' own start attempts stay recorded, so a plugin that really crashed still gets its strikes.

Not marked (on purpose or not yet): the Steam-generation and health resets inside `Playhub-DeckyHost` (a Steam that
keeps restarting is what the guard is for), a Windows sign-out or shutdown (`WM_ENDSESSION` in the host), and the
desktop app's *Update Decky* (`DeckyFileUpgrade`, also used by Core Repair's job), which this release does not touch. A
settled start is already clean, so these matter only within about a minute of a start. Cleaner later: a Gauntlet route
or marker for "Core is stopping you", so the loader writes the shutdown itself.

### Tests

`CoreHealth.Tests` (`Core3507GauntletTests.cs`): switches, the resolver, parsing and every row state and fix, the read
with sharing, the ledger mark (kept fields, no BOM, atomic, never twice). `tests/core3507-gauntlet.test.mjs`: the words in
12 languages without plumbing, every state's line, actions and fix, the retry target, the plugins step, the routes with
a fake router, the wiring. Both tolerate a checkout or a loader without containment.

### Not verified here

The agent (`ProcessTools`, `MarkIIIHost.Containment.cs`, the Health wiring) builds only on Windows; its pure half runs
in CoreHealth.Tests. Gauntlet's routes were read in its source, not called. Whether Gauntlet's 3.x port keeps the same
formats is assumed from the 4.x line.

### TV checks (3.5.7, with a Gauntlet that has containment)

1. After a normal start: `homebrew\settings\gauntlet-containment.json` says `"containment": "record"`; Health has no
   *Plugin starts* row.
2. Quick Access > Core > Restart plugins twice within a minute: the newest boots in `gauntlet-starts.json` carry
   `"ended": "shutdown"`, `"endedBy": "core:restart"`; the next report's `start.wouldBe` stays `normal`.
3. A test plugin whose `main.py` raises at import, two restarts: Health shows an information row "All plugins loaded ·
   <plugin> would have been held back" (no card, no alarm); the update check's plugins step is not failed by it.
