# Core Health

Quick Access > Core has a **Health** section: one line for the whole living-room setup ("All good" or "Needs
attention: 2"), then a row for each part. Press **A** on a row to show its details. Healthy rows are steel, information
and pending things amber, problems crimson. The rows marked *console guards* keep the PC a console (nothing asks for a
keyboard, mouse or password, nothing quietly breaks the TV picture); what they read, their buttons and their limits are
in [CONSOLE-GUARDS.md](CONSOLE-GUARDS.md). A row that needs a fix shows its button under the list; an open row also
shows its other actions (for example **Save current display as normal**).

| Row | From | Needs attention when |
| --- | ---- | -------------------- |
| Server backup | the home server's `core-status.json` | the last run failed or partly failed (its details show the server's reason, for example a failed upload), the status file is missing, unreadable or older than 36 hours, or the server cannot be reached |
| Restore check | same | the monthly check failed, or the last one is over 45 days old |
| Server drive | same | Windows on the server reports the library drive as Warning or Unhealthy (or under 5% free) |
| RomM | same | RomM did not answer the server's own check |
| Windows restart | this PC | (information only: "Pending" when Windows wants a restart) |
| Update night | this PC | updates are waiting and no 5:00 restart is scheduled (schedule it from the card above) |
| Save backup | Ludusavi before update night | the last run failed or was stopped after 10 minutes (no notice: the update went ahead). Amber when Ludusavi is not installed. See [BATCH-1.md](BATCH-1.md) |
| TV | Core's TV control | TV control is on but the TV is not paired or does not answer (checked with a plain connection, never woken). While Stream mode is on it says *Left alone (Stream mode)* and is not checked at all |
| Streaming | Stream mode | (information only: "Idle", "Streaming to <device>" or "TV kept out by you"; details show the source and Apollo's virtual display. See [CORE-STREAM-MODE.md](CORE-STREAM-MODE.md)) |
| Sleep after streaming | batch 2 | never (information only: *Off*, *On · after 10 min* or *Sleeping at 01:24*). See [BATCH-2.md](BATCH-2.md) |
| Wake-on-LAN | batch 2 | never (amber when something stops a handheld from waking the PC: Wi-Fi only, *Wake on Magic Packet* off, power management, fast startup). See [BATCH-2.md](BATCH-2.md) |
| Home Assistant | batch 2 | never (information only: off, connected, connecting, login refused, broker not reachable). See [BATCH-2.md](BATCH-2.md) |
| PC clock | 3.4.10 | Windows' clock is more than 30 seconds off network time (*2 minutes behind*; **Sync now**). Amber when no time server answers. See [CLOCK.md](CLOCK.md) |
| Controller wake | 3.4.10 | a connected controller's USB device or receiver could wake the PC but isn't armed (**Try again**), or, on an S3 PC, Windows offers wake for none of them (the BIOS step). Amber for information: Bluetooth only, Modern Standby, checking. No row while the setting is off. See [CONTROLLER-WAKE.md](CONTROLLER-WAKE.md) |
| Jarvis | this PC | never (information only: off, not set up, ready, connected, Home Assistant or the Claude API unreachable, token or key refused, agent not found). See [JARVIS.md](JARVIS.md) |
| Microphone | this PC | "Partly muted" (one default microphone muted, the other live; in crimson). Otherwise information only: "Muted" in crimson, "Live" or "No microphone", followed by the calls mic's name or "calls mic not connected" when one is chosen. A calls mic that is not connected is never a problem (it may be on another PC): no attention, no notice. No battery level: Windows reports none for a USB audio receiver. See [CORE-VOICE.md](CORE-VOICE.md) |
| Steam update | Steam updates | (only while an automatic Steam update is postponed; amber after 21 days past the soak. See [STEAM-UPDATES.md](STEAM-UPDATES.md)) |
| Plugins | Core's heartbeat and the plugins' logs | plugins did not load, or an installed plugin's log reported errors in the last 6 hours ("Forge is reporting errors", with one masked line). Logs of plugins that are no longer installed are ignored (3.4.5). Shown as "Decky" before 3.4.5. See [BATCH-1.md](BATCH-1.md) |
| Display | console guards | the display differs from the one saved as normal (resolution, refresh rate, HDR, main display, Windows' variable refresh switch). **Restore display settings** |
| Sound output | console guards | the default playback device is not the one saved as normal. **Switch sound back** |
| Controllers | console guards | never (information only; an expected controller that is not seen is amber) |
| Steam sign-in | console guards | Steam runs with nobody signed in (a sign-in or Steam Guard screen), or *Remember me* is off |
| Automatic sign-in | console guards | Windows' automatic sign-in is off, runs out (`AutoLogonCount`) or is blocked by *Windows Hello only* |
| BitLocker | console guards | no recovery-key protector, a staged firmware update while BitLocker is on, or suspended for no known reason. **Suspend BitLocker for one restart** (with the desktop's guard installed) |
| Windows setup screens | console guards | never (amber while on). **Turn off setup screens** |
| Update policy | console guards | never (amber until Quiet Windows applies it; says when the PC runs Windows Home) |
| Launcher updates | console guards | never (information: launcher or anti-cheat updates that will ask for administrator rights) |
| Launcher pop-ups | console guards | never (how many launcher windows Core pushed behind Big Picture today) |
| After waking | console guards | Big Picture was not visible, the TV was not on Core's input, or the Ethernet cable is unplugged |
| Exiting games | 3.3.5 | a game did not exit after Steam's Exit Game (notice), or Steam lost track of a game still on screen (**Exit <game>**). See [CONSOLE-GUARDS.md](CONSOLE-GUARDS.md#exiting-games-active-335) |
| Back paddles | 3.3.5 | never (amber when Steam's Big Picture or Desktop layout does not map L4 to A and R4 to B; **Open Steam's controller layout**) |
| Emulator updates | 3.3.5 | never (amber when a version needs your confirmation on the desktop or was rolled back). See [EMULATOR-UPDATES.md](EMULATOR-UPDATES.md) |
| *Each emulator* | 3.3.5 | never (amber when it does not start fullscreen, asks before exiting, skips shader preparation, is not signed in to RetroAchievements or lacks a BIOS; **Fix <emulator> settings** for the settings) |
| Hotkeys · *each emulator* | 3.3.5 | never (amber when its hotkeys drifted from the shared table; **Re-apply hotkeys**; says what it can't do) |
| PC disk space | this PC | under 10% or under 20 GB free on the Windows drive |
| Core update | Core's last update check | (information only: "Core 3.4.0 available") |
| Plugin problems | Mark IV: Eternal-Gauntlet's `gauntlet-failures.json` | a plugin failed to scan, load, start, show its screen, install or uninstall ("Not working: Awesome Mix"; each with its stage and one masked error line; no notice). See [GAUNTLET.md](GAUNTLET.md#core-health-plugin-problems) |
| Armory | Mark IV: `homebrew\plugins`, Armory's migration marker | the old Playhub Artworks is installed beside Armory (shown as "Core Artworks"; amber for leftover settings only). **Put the old Core Artworks away**. See [Old Playhub Artworks](#old-playhub-artworks-mark-iv) |
| Renamed plugins | 3.4.2: `homebrew\plugins`, each fork's migration marker | a renamed fork's old folder (`romm-dock`, `Awesome Mix`, `Nexus Mods`, `Discord`) is still there beside the new one and the fork has finished copying its settings (*Old folders to put away: 1*). While the copy has not run it only says it waits (amber, no button). **Put the old plugin folders away**. See [Renamed plugins and Core Metadata](#renamed-plugins-and-core-metadata-342) |
| Core Metadata | 3.4.2: `homebrew\plugins` | never (amber while LoZazaMastro's retired Playhub Metadata is installed). **Put Core Metadata away** |
| Store shortcuts | Mark IV: the retired store library's list | only while it lists Steam shortcuts Core made for Epic, GOG, Amazon or Xbox games ("Not working: 12"; no notice). **Remove store shortcuts**. See [Store shortcuts](#store-shortcuts-mark-iv) |

## Notices

With **Health alerts** on (the default), Core shows one short notice over Big Picture when:

- the server backup has failed two nights in a row or more,
- the server's drive reports Warning or Unhealthy,
- the server's status is older than a day and a half,
- the display or the default sound output is no longer the one saved as normal,
- Windows' automatic sign-in is off,
- a firmware update is staged while BitLocker is on and the BitLocker guard is not installed,
- the Ethernet cable is unplugged,
- a game did not exit after Steam's Exit Game (3.3.5).
- an installed plugin's log reports errors ("Plugins: Forge is reporting errors"), again when the set of plugins changes.

Several at once share one notice ("A few things need attention").

At most once a day per problem, never during a game, and not while Core streams to another device (the notice waits
until the stream ends). The notice is Core's own, like the plugin notice, so
Quiet Windows' *Hide Windows notifications* does not hide it. **Dismiss alert** (under the Health rows) silences a
problem until it changes: a new failure streak, a drive going from Warning to Unhealthy, or a new stale file alerts
again. A problem that clears and comes back alerts again too.

## Setup

### At the server (once)

The server is the Ubuntu box running Aincrad (M2ljay/Aincrad). Its nightly `scripts/backup.sh` (RomM database,
saves and config, Home Assistant; Proton Drive off-site) also writes `core-status.json` into Home Assistant's `www/`
folder. Follow Aincrad's `docs/backups.md`, then restart Home Assistant once after the first run so it serves that
folder. Check from any browser: `http://serverv3:8123/local/core-status.json` shows the file.

### At the TV (3.4.5)

While no server is set, Health's *Server backup* row reads *No server set* and offers **Set the server address**:
Steam's on-screen keyboard opens, Save stays greyed out until the text is a server name, an address, a `name:port` or
an http(s) URL, and the agent checks it again before saving (`POST /core/tv-settings`, `CoreTvSettings.cs`). The
desktop setting below still works the same.

### On the gaming PC (optional)

1. Core > Gaming Mode > **Core Health**: type the server's name in **Home server** (`serverv3`; an IP address, a
   `name:port` or a full `http(s)://` address also works). Leave **Health alerts** on.
2. Press **Check now**. "All good" or "Things to check: N" means the agent could read the status.
3. If the server row says **Server not reachable** although the server is on, open the address above in a browser
   on the PC. No login is involved.

### At the TV

1. Open Quick Access > **Core**. Scroll to **Health** with the D-pad.
2. Check the top line, then move through the rows; press **A** on any crimson row for details.
3. A row with an alert has **Dismiss alert: <row>** below the list.

## How it works

- Server: Aincrad's `scripts/backup.sh` writes `core-status.json` (schema 1: backup result, last success, failures in
  a row, `/mnt/storage` space, RomM answering) atomically every night. It has no restore-check section, so that row
  reads *never* until one is added.
- Agent: `GET /health/report` and `POST /health/dismiss?id=` on 127.0.0.1:47991 (`MarkIIIHost.Health.cs`). `GET /health`
  itself stays the agent's plain liveness answer (`ok`). Each section and each row is built and written on its own: one
  that throws is left out and logged once in `agent.log` ("Core Health: ... failed and is left out"). The status file is
  read at most once a minute with a 4-second time box, so a sleeping server never stalls Quick Access; the TV probe is
  a TCP connect to webOS ports 3001/3000 (no Wake-on-LAN, no command); Core's version comes from the agent's cached
  update check (at most one GitHub request per 30 minutes, the same check Big Picture's update notice uses). The
  notice check runs every five minutes. Alert memory: `%APPDATA%\GamingMode\core-health-alerts.json`.
- Rules: `CoreHealth.cs` (pure; tests in `Source/CoreHealth.Tests`, which also read a status file shaped exactly as
  Aincrad writes it). The console guards' rows come from `ConsoleGuards.cs` (tests in
  `Source/CoreHealth.Tests/ConsoleGuardTests.cs`); their buttons go to `POST /health/action?id=`
  (`MarkIIIHost.Console.cs`). Quick Access: `GamingModeDeckyPlugin/src/HealthSection.tsx` and `healthReport.ts` (texts in 12
  languages; `tests/coreHealthSection.test.mjs`).
- Settings, in `%APPDATA%\GamingMode\config.json` (`gaming` section): `coreHealthServer`, `coreHealthAlertsEnabled`.

**Your own plugins' updates** (3.4.2) are not a Health row: Quick Access > Core > System > Your plugins checks each
fork's own releases and installs them ([PLUGIN-UPDATES.md](PLUGIN-UPDATES.md)).

## Stale or duplicate plugins (3.3.12)

Two copies of one plugin both load in Decky and fight over the same routes, settings and hotkeys. The *Plugin folders*
row reads `%USERPROFILE%\homebrew\plugins` (each folder's `plugin.json` name, and which of your own forks it is, from
`Source/Shared/ProtectedPluginForks.json`) and flags:

- **a copy**: a folder named like a copy (`Now Playing - Copy`, `Forge (2)`, `Discord.bak`) of a folder that is there,
  or with the same plugin name as one;
- **an older folder of a fork**: `Now Playing Plus` beside `Awesome Mix`, `romm-dock` (with the fork's `-win.` version)
  beside `The Collector`;
- **an upstream plugin a fork replaces**: `Now Playing` beside `Awesome Mix`, an upstream `RomM-Dock` beside `The Collector`;
- **not a plugin** (3.3.18, Vonn: "should be cleaned up"): a folder with no `plugin.json` at all, which Decky never
  loads. On Vonn's PC: `yes`, holding only `ytmusic_service.py` and a `vendor\` tree (22 MB, a stray copy of the music
  plugin's backend). Never a fork's folder (its markers name it), Core's own folders, or a hidden one (`.git`).

Each folder is listed with its reason and its size on disk (links and junctions not followed).

Never flagged or moved: an installed plugin with a valid `plugin.json` that is not a stale fork copy, a fork's current folder (the one named after the fork, or its only install, or the only one whose
plugin name is the fork's name) and Core's own plugin. A fork with two folders and no clear current one is left alone.

The row offers *Move stale plugins away*. Steam's confirmation dialog lists every folder first; only *Move* runs it. The
agent then moves exactly that list (the button carries a token of it; if the folders changed since, nothing moves), each
folder to `%USERPROFILE%\homebrew\plugins-removed\<folder>-<yyyyMMdd-HHmmss>` (3.3.18; `-2`, `-3`... when that name is
taken). It is a rename on the same drive: nothing is deleted, and moving a folder back undoes it.

Decky must not be running what is moved (3.3.18): Quick Access sends the names of the plugins Decky has loaded (Decky's
own state), and a folder whose `plugin.json` name is among them stays where it is; the result line names it ("Not moved
while Decky runs them: ... Turn them off in Decky's settings, then try again"). An orphan has no plugin.json, so Decky
never runs it. A folder Decky still holds open some other way stays where it is too and the log says so. Restart Gaming
Mode after a move so Decky reloads its plugin list. 3.3.18 also reads a `plugin.json` saved with a UTF-8 byte order mark
(it was read as nameless). Emptying plugins-removed is not offered yet; when it is, it deletes only after a second
confirmation.

Code: `GamingModeAgent/GamingMode.Services/PluginTidy.cs` (tested with real folders in `Source/CoreHealth.Tests`),
`src/healthReport.ts` and `src/HealthSection.tsx` (`tests/coreHealthSection.test.mjs`), main.py's relay of the loaded
names (`tests/test_plugin_tidy_relay.py`).

## Store shortcuts (Mark IV)

Core is Steam only from Mark IV ([STEAM-ONLY.md](STEAM-ONLY.md)). The Steam shortcuts Core made for store games start
`Playhub.GameSession.exe --store-library ...`, a mode that no longer exists, so they do nothing. The store library
recorded each one it made in `%LOCALAPPDATA%\Playhub\StoreLibrary\steam-library-v1.json`; while that file lists any,
Health shows *Store shortcuts: Not working: N* with the games and their store in the details. Only shortcuts that
start Core's own `Playhub.GameSession.exe` are listed. A PC that never used the stores has no file and no row.

**Remove store shortcuts** shows Steam's confirmation dialog with the list; only *Remove* goes on:

1. The agent checks that the list is still the one shown (a token of it, as for the plugin folders; otherwise nothing
   happens and the result line asks to try again) and copies the file to
   `steam-library-v1.json.before-cleanup-<yyyyMMdd-HHmmss>` next to it.
2. Big Picture removes each listed shortcut (`SteamClient.Apps.RemoveShortcut`; only Big Picture can change Steam's
   shortcuts), and only while Steam still shows it exactly as Core made it: same app ID, target, launch options and
   start folder. A shortcut you edited since is left alone and named in the result line. One Steam no longer shows is
   counted as gone.
3. The agent drops the gone ones from the file's `owned` list; everything else in the file stays. The row shrinks, or
   goes when none is left. The file itself, the store accounts and history in the same folder are never deleted.

Restart Steam if Big Picture's library still shows a removed tile. Shortcuts made by the desktop app's former Xbox and
Epic imports are not in that file and are not touched (see [STEAM-ONLY.md](STEAM-ONLY.md#follow-ups)).

Code: `GamingModeAgent/GamingMode.Services/StoreShortcutCleanup.cs` (tested with a real file in
`Source/CoreHealth.Tests/StoreShortcutCleanupTests.cs`), `MarkIIIHost.Health.cs` (`POST /health/store-shortcuts/begin`
and `/forget`), main.py's `core_store_shortcuts_*` relays, `src/storeShortcutCleanup.ts`, `src/HealthSection.tsx`,
`src/healthReport.ts` (`tests/storeShortcutCleanup.test.mjs`).

## Old Playhub Artworks (Mark IV)

Armory (`M2ljay/Eternal-Armory`, folder `eternal-armory`, in `Shared/ProtectedPluginForks.json`) is Vonn's fork of
Playhub Artworks. With both installed, both patch Steam's library and artwork. While Armory is installed and an old
Playhub Artworks folder is too (`Playhub-Artworks`, `playhub-artworks`, any case or spelling, or a `plugin.json` named
"Playhub Artworks"; never a fork's folder), Health shows *Armory: Old Core Artworks still installed* with the folders.

**Put the old Core Artworks away** shows Steam's confirmation with the list; only *Move* goes on:

1. The agent checks the list is still the one shown (a token, as for the plugin folders) and skips the old plugin while
   Decky has it loaded (turn it off in Decky first; the result line says so).
2. The old plugin folder moves to `homebrew\plugins-removed\Playhub-Artworks-<yyyyMMdd-HHmmss>\plugin\`.
3. Its `settings`, `data` and `logs` folders move too, into `settings\`, `data\` and `logs\` of the same dated folder,
   **only** when Armory's copy-only migration says it is done (`settings\eternal-armory\.eternal-armory-migration.json`,
   `"status": "done"`; `none`, `partial` or no marker keep them, and the details say they wait for Armory) and only once
   no old plugin folder is left. `data\Playhub-Artworks\automatic_icons` is **never** moved: Steam's non-Steam
   shortcut icons point at it by absolute path. That folder stays, holding it.
4. `cleanup.json` in the dated folder lists every move. Nothing is deleted: the dated folder is the backup, and moving
   the entries back undoes it. Restart Gaming Mode afterwards.

Code: `GamingModeAgent/GamingMode.Services/ArmoryCleanup.cs` (tested with real folders in
`Source/CoreHealth.Tests/GauntletHealthTests.cs`), `MarkIIIHost.Health.cs` / `.Console.cs` (`POST /health/action` with
`armory-tidy-<token>`), main.py's relay, `src/healthReport.ts`, `src/HealthSection.tsx` (`tests/coreHealthSection.test.mjs`).

Elsewhere Core now recognises Armory where it named Playhub Artworks: the Plugin Store (fork protection: the upstream
entry is hidden and never offered over Armory), the desktop store's order, keywords and category, and Perfect Hero /
Banner originals (`PerfectArtworkState`: `settings\eternal-armory` and `data\eternal-armory` first, then the old folder,
same file names).

## Renamed plugins and Core Metadata (3.4.2)

Both rows put a plugin folder away the way the Armory row does, with the same engine (`PluginRetirement.cs`): Steam's
confirmation lists the folders first, only *Move* goes on, the action carries a token of exactly that list (nothing
moves when the disk changed since), a plugin Decky has loaded stays where it is (the result line says so), and each
folder is renamed to `homebrew\plugins-removed\<folder>-<yyyyMMdd-HHmmss>\plugin\<folder>` with `cleanup.json` beside
it. Nothing is deleted; moving the folder back undoes it. Only the plugin folder moves: its settings, data and logs stay
where they are. Restart Gaming Mode afterwards.

- **Renamed plugins.** Core now installs the forks into their own folders (`eternal-collector`, `eternal-mix`,
  `eternal-forge`, `eternal-assemble`; [PLUGIN-UPDATES.md](PLUGIN-UPDATES.md)). An old folder is listed only when the
  fork's new folder is installed and the old one is the fork's own copy (an upstream RomM-Dock or decky-nexus in that
  folder is the plugin tidy's). It becomes movable only when the fork's own copy-only migration says it is done:
  `settings\eternal-<name>\.eternal-<name>-migration.json`, `"status": "done"` (`none`, `partial`, no marker or an
  unreadable one: it waits, information only, no button). The plugin tidy's *older folder of a fork* leaves these old
  folders to this row, so nothing moves before the migration. When the old plugin carries the same name as the new one
  (Awesome Mix), Decky's loaded names cannot tell the copies apart, so they do not hold the old folder back.
- **Core Metadata.** LoZazaMastro's Playhub Metadata (shown as Core Metadata) is retired: the owner turned it off and
  nothing replaces it. While a folder named Playhub-Metadata (any spelling, or a `plugin.json` named "Playhub Metadata")
  is installed the row is amber and offers **Put Core Metadata away**. Core's plugin store no longer offers it, nor
  Playhub Artworks (Armory replaces it).

Code: `GamingModeAgent/GamingMode.Services/PluginRetirement.cs` (`ForkRenameCleanupPolicy`, `MetadataRetirePolicy`;
`ArmoryCleanup.cs` uses its token, marker and manifest reads), `MarkIIIHost.Health.cs` / `.Console.cs`
(`POST /health/action` with `fork-renames-<token>` or `metadata-retire-<token>`), main.py's relay, `src/healthReport.ts`,
`src/HealthSection.tsx`. Tests: `Source/CoreHealth.Tests/PluginRetirementTests.cs` (real folders),
`tests/coreHealthSection.test.mjs`, `tests/test_plugin_tidy_relay.py`.

## Health from the TV (3.4.5)

- **Attention first.** Rows that need attention (and the crimson microphone states) come first, each as a gunmetal
  card with a crimson edge, its details open and the button that fixes it inside the card. The other rows follow in
  their usual order; a fix two rows share is offered once. The Health page is as wide as the Updates and Plugins pages
  (980 px), aligned left. `attentionFirst` in `src/healthReport.ts`, `src/HealthSection.tsx`.
- **No plumbing in the words.** The *Decky* row and its notice say *Plugins*; the Steam update reasons say "Core's
  plugins"; the plugin tidy's result line no longer names Decky. `tests/core345.test.mjs` fails on "Decky" in any Health
  line.
- **No desktop.** *Server backup: No server set* offers **Set the server address** (above); *Home Assistant: Not set
  up* (or refused, or unreachable) offers **Set up Home Assistant**, which opens Core Dashboard > Settings > Home
  Assistant. There every automation is a switch, sleep after streaming is a switch and a length (5 to 120 minutes), and
  the bridge has a switch and its server, port, user name and password, each typed with the on-screen keyboard (the
  password is never shown and never answered back; it is sealed with DPAPI as before). Endpoints: `GET/POST
  /core/tv-settings` (`MarkIIIHost.TvSettings.cs`; the body is `{"name": ..., "value": ...}`, names `server`,
  `streamSleep`, `streamSleepMinutes`, `bridge`, `brokerHost`, `brokerPort`, `brokerUser`, `brokerPassword`,
  `rule:<id>`); relays `core_tv_settings`, `core_tv_setting`.
- **Renamed plugins put themselves away.** The Collector loaded twice (the old `romm-dock` folder beside
  `eternal-collector`) because 3.4.2 moved old folders only from a confirmed button and left a folder in place while
  Decky had its plugin loaded. Now:
  - right before Core starts Decky (entering Gaming Mode, or *Restart Core's plugins*), while Decky is not running, the
    agent moves every ready old folder (`ModeManager.BeforeDeckyStart`, `MarkIIIHost.RenamedPlugins.cs`);
  - the row's **Put the old plugin folders away** is one press, no dialog: the agent answers at once and restarts
    Core's plugins 1.5 s later, moving the folders while Decky is stopped (never during a game: *Not while a game
    runs*). The result line says *Putting the old folders away. Core's plugins restart in a moment.* An attempt that did
    not move everything shows *The last try did not finish. Try again.* in the row's details.
  - The same safety as 3.4.2: only a fork's own old copy, only once the new folder's copy-only migration says `done`,
    a rename to `homebrew\plugins-removed\<folder>-<stamp>\plugin\` with `cleanup.json` (nothing deleted), settings,
    data and logs never touched, the protected forks' current folders never moved.
  - The *Plugin folders* row agrees: when the tidy finds nothing else, a renamed fork's old folder makes it
    *Duplicate plugins: N* (crimson when ready, with the same one-press fix; amber while it waits for the migration),
    never *No stale or duplicate plugins* beside *Old folders to put away* (`ForkRenameCleanupPolicy.Consistent`).
- **Removed plugins' logs.** Errors from a log folder whose plugin is no longer installed (no folder and no `plugin.json`
  name under `homebrew\plugins` matches it, any spelling) are ignored by the row and the notice
  (`DeckyLogPolicy.OnlyInstalled`). Core's own log folders always count.

Tests: `Source/CoreHealth.Tests/Core345Tests.cs`, `tests/core345.test.mjs`, `tests/test_plugin_tidy_relay.py`.

### TV checks (3.4.5)

1. With the old `romm-dock` folder beside `eternal-collector`: Health shows *Renamed plugins* and *Plugin folders:
   Duplicate plugins: 1* at the top as crimson cards; one press on **Put the old plugin folders away**; Big Picture
   reloads its plugins; Quick Access lists The Collector once; `homebrew\plugins-removed\romm-dock-<stamp>` holds the old
   folder. Restarting Gaming Mode with another ready old folder moves it without any press.
2. Clear the server (or start without one): **Set the server address** opens the keyboard; `bad host` keeps Save grey;
   `serverv3` saves and the row reads the server within a minute.
3. **Set up Home Assistant** opens Settings > Home Assistant; switch an automation off and on, change sleep after
   streaming's length, change the bridge's server; nothing mentions the desktop.
4. Delete a plugin that reported errors: within a minute Health's *Plugins* row no longer names it.

## 3.4.8: never counted twice, your plugins in place, a fix on every red row

**Never counted twice** (QUEUE-3.4.8 item 13). A folder the Renamed plugins row lists (a renamed fork's old copy, a
plugin Core folded in such as Weather-Project) counts there only. `PluginTidyPolicy.Find` and `Move` take that list
(`ForkRenameCleanupPolicy.Plan`) and leave those folders out, so the token still matches; `Consistent` no longer turns the
plugin folders row into "renamed" with the same button. It notes the count as `renamedElsewhere`, never as attention.

**Forks are never put away** (item 63). A fork's release folder (`eternal-assemble`, `eternal-mix`...) is never flagged
by the tidy, even when it couldn't be identified that round (an unreadable `plugin.json`). A renamed fork's old copy
(Discord, playhub-discord) waits until the new folder is a whole plugin (`plugin.json` naming the fork and
`dist\index.js`): a half-installed new folder never costs you the copy that works (`ForkPresencePolicy.Whole`).

What was found for Assemble going missing after 3.4.6/3.4.7: no Core code path moves `eternal-assemble` when it's
identified (fork-renames moves only the legacy folders, the folded-plugin retirement skips every fork, the tidy keeps a
fork's current folder). Two gaps could cost a working copy: an unidentified release folder could be flagged by the
tidy (only after the user confirms its list), and the old Discord copy was put away even when the new folder wasn't a
whole plugin. Both are closed. Otherwise the likely cause is Decky not loading it, which the new row shows.

**Your plugins** (`plugin-forks`, `ForkPresence.cs`). For each fork with a release channel:

- `missing`: its folder is gone, no other folder holds the fork, and a whole copy waits in `homebrew\plugins-removed`
  (`<name>-<stamp>\plugin\<folder>` from a Health button, or `<folder>-<stamp>` from the tidy). Fix: **Bring the plugin
  back** (`forks-restore-<token>`) moves the newest copy back (a rename, nothing deleted, never over an existing folder)
  and restarts Core's plugins. A fork with no folder and no copy is just not installed: no row.
- `broken`: the folder is there but not a whole plugin. Never moved; the step is to install it again.
- `failed`: Eternal-Gauntlet recorded a scan, load, start or frontend failure for it. Fix: **Restart plugins**
  (`plugins-restart`).

Both actions answer first and restart Core's plugins 1.5 s later, never during a game (`MarkIIIHost.RenamedPlugins.cs`).

**A fix on every red row** (item 70, `HealthFix.cs`). Each attention row in `GET /health/report` carries `row.fix`
(on the row, never in `data`, where emulator rows keep their own action id):

    { "action": "<id>", "label": "<button label>", "step": null, "key": "<row>.<state>" }   Core runs it from the TV
    { "action": null, "label": null, "step": "<one plain line>", "key": "<row>.<state>" }   a step to take

The action is what Quick Access sends to `POST /health/action` (`core_health_action`); `tv:` ids are Quick Access's
own. Label and step are English; `key` lets the plugin translate. Every attention row type Core produces has its
entry (server backup, restore check, server drive, RomM, update night, Steam update, TV, microphone, PC disk, save
backup, exiting games, Steam sign-in, automatic sign-in, BitLocker, wake check, Decky, plugin failures, the plugin
rows, display, sound, store shortcuts, emulators, your plugins, the error answer). A row without an entry gets the
generic line, never nothing. Tests: `CoreHealth.Tests` (`Core348Tests.cs`).

TV checks: Health shows Weather-Project once (under Renamed plugins) and Needs attention counts it once; every red row
shows its fix; if Assemble is missing and a copy is in `plugins-removed`, **Bring the plugin back** returns it to Quick
Access after the plugins restart.
