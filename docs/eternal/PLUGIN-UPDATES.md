# Plugin updates: Core updates your own plugins (Mark IV, 3.4.2)

Mark IV's rule is that everything updates from inside Core. From 3.4.2 Core updates the owner's plugin forks itself, from
each fork's own GitHub releases. The upstream plugins they replace are still never offered over them
([ARCHITECTURE-NOTES.md §5](ARCHITECTURE-NOTES.md#5-plugin-store-the-users-own-forks)).

## The release contract

Every fork publishes its updates the same way. Core accepts nothing else:

- A **published** GitHub release on the fork's repository: not a draft, not a prerelease. Core reads
  `releases/latest`, which only ever answers such a release.
- The tag is `vX.Y.Z`, numeric (`v1.2.0`). A tag without the `v`, with a prerelease part or with four parts is ignored.
- The asset `Eternal-<Name>-<X.Y.Z>.zip` holds **exactly one top folder**, the fork's folder (`eternal-<name>`), with
  `plugin.json` directly in it. Its `name` is the fork's plugin name, and it carries Decky's own required `author` and
  `flags` fields. No absolute paths, no `..`, no files beside the folder.
- The asset `<zip>.sha256` next to it: the zip's SHA-256 in hex, optionally followed by the zip's name
  (`sha256sum` output works).
- Each fork writes `settings\eternal-<name>\.eternal-<name>-migration.json` with `"status": "done"` once its own
  copy-only migration from its old folder's settings has run. Core uses this marker only to decide when the old folder
  can go (below).

| Fork | Repository | Folder | Plugin name | Asset | Old folder (before the rename) |
| ---- | ---------- | ------ | ----------- | ----- | ------------------------------ |
| The Collector | `M2ljay/Eternal-Collector` | `eternal-collector` | The Collector | `Eternal-Collector-X.Y.Z.zip` | `romm-dock` (RomM-Dock) |
| Awesome Mix | `M2ljay/Eternal-Mix` | `eternal-mix` | Awesome Mix | `Eternal-Mix-X.Y.Z.zip` | `Awesome Mix` |
| Forge | `M2ljay/Eternal-Forge` | `eternal-forge` | Forge | `Eternal-Forge-X.Y.Z.zip` | `Nexus Mods` |
| Assemble | `M2ljay/Eternal-Assemble` | `eternal-assemble` | Assemble | `Eternal-Assemble-X.Y.Z.zip` | `Discord` |
| Armory | `M2ljay/Eternal-Armory` | `eternal-armory` | Armory | `Eternal-Armory-X.Y.Z.zip` | (already migrated) |

Forge lives in `M2ljay/Eternal-Forge`: `M2ljay/vibe-nexus` is the same repository under its old name (GitHub redirects
it; `git ls-remote` on both answered the same commits on 3 December), and it stays an alias, so a download URL under
the old name is accepted too.

The table is data: `Source/Shared/ProtectedPluginForks.json` (`folder`, `pluginName`, `releaseAsset`, `legacyFolders`,
optional fields of schema 1). The desktop app, the agent and the Big Picture plugin all read it. A folder named after the
fork's new folder, or a plugin named after its new name, is the fork whatever its version says. The old names still need
their version markers (`-win.`, `-anygame`), so an upstream RomM-Dock or decky-nexus keeps its own updates.

## The check

`Source/Shared/PluginForkUpdates.cs` (`PluginForkUpdateChecker`), shared by the agent and the desktop app, works the way
Core's own update check does (`PlayhubUpdateService`):

- No token: GitHub's API without authentication (`api.github.com/repos/<repository>/releases/latest`).
- Only installed forks are asked, each at most once every **15 minutes** (3.4.17, tour 3.4.16 U6: an hour left a release
  published 20 minutes earlier unseen; an unchanged answer is a 304 and costs no quota). *Check for updates*, and opening
  Settings > Core > Updates & plugins, asks again at most every two minutes per fork.
- One cache for both processes, `%APPDATA%\GamingMode\plugin-fork-updates.json` (written atomically), with each answer's
  ETag: an unchanged release answers `304` and costs nothing against the rate limit.
- When GitHub says the rate limit is used up (`403`/`429` with `X-RateLimit-Remaining: 0`, `X-RateLimit-Reset` or
  `Retry-After`), no request goes out at all until that time; the round stops at the first such answer.
- A `404` (no release yet), or a latest release that does not follow the contract, is **"No release yet"**, never an
  error. GitHub not answering keeps what was known; with nothing known the fork says *Not checked yet*.

The decision: a fork in its own folder is offered a release with a higher version (SemVer: `0.33.0-win.17` is below
`0.33.0`). A fork still in its old folder (romm-dock) is offered any release at least as new as its base version, since
installing it is also the move to the new folder.

## Where Core offers it

- **Big Picture (3.4.3):** the Core Dashboard's **Plugins** section (*Your plugins*: one row per installed fork, its
  version and what its releases offer: *1.2.0 available*, *Up to date*, *No release yet*, *Not checked yet*; **Update
  Awesome Mix to 1.2.0** when there is one; **Check for updates**), and its **Updates** section, which lists the same
  forks beside Core's own update and can install everything waiting (**Install all**: the plugins first, then Core).
  A waiting fork is also in the combined notice (*Updates available: Core 3.4.3, The Collector 0.34.0*, once per
  version per product, never during a game; UPDATES.md), which opens the Dashboard at Updates. Before 3.4.3 the list
  was Quick Access > Core > System > Your plugins. Code: `src/ForkUpdatesSection.tsx`, `src/forkUpdates.ts` (pure),
  `src/forkUpdatesLocale.ts` (12 languages); backend relays `core_plugin_updates`, `core_plugin_update_prepare`
  (`main.py`); agent `GET /plugins/forks` and `POST /plugins/forks/prepare` (`MarkIIIHost.PluginUpdates.cs`).
- **Desktop app:** the plugin page lists each fork with its state ("Fork personale (Awesome Mix): Core lo aggiorna dalle
  release di M2ljay/Eternal-Mix. Disponibile la 1.2.0.") and the usual update button; *Aggiorna tutto* includes it.
  Code: `PluginCatalogService` (`ApplyForkUpdate`, `RefreshForkReleasesAsync`), `DeckyPluginService.InstallForkReleaseAsync`.

3.4.5: each fork with an update also carries its release notes (`notes` in `GET /plugins/forks`): the release's body as
plain text (Markdown and HTML reduced to their words, control characters removed, at most 4000 characters;
`PluginForkUpdates.ReleaseNotes`), cached with the release. The Updates page shows them as *What's new*.

## How it installs

1. The agent (or the desktop app) downloads the `.sha256` file and the zip into `%APPDATA%\GamingMode\plugin-updates`,
   and checks: the `.sha256` holds a hash (and agrees with GitHub's own `digest` of the asset when GitHub gives one), the
   zip's bytes match it, its size matches the release, and its layout follows the contract. Anything else installs
   nothing (*"...'s download did not pass Core's checks, so nothing was installed."*). Older downloads of that fork go.
2. **Big Picture:** before Decky touches a plugin's folder, the installed copy is asked to stop its helper programs
   (`prepare_for_plugin_install`, Awesome Mix's rule: Decky on Windows ends a backend with `TerminateProcess`, so a
   running helper keeps its files open). A plugin without that method is simply installed; an answer of `ok: false`
   stops the update (*"... is busy"*). Then Core calls Decky's own install route, `utilities/install_plugin`, with
   `file://C:/.../Eternal-Mix-1.2.0.zip`, the plugin name, the version and the **same SHA-256**. Decky shows its install
   confirmation; Eternal-Gauntlet's transactional install hash-checks the file again, stages it in
   `homebrew\plugins.gauntlet-staging`, validates the single top folder and `plugin.json`, then swaps it in and rolls back
   if it cannot ([GAUNTLET.md](GAUNTLET.md)). The type is *update* when a plugin of that name is installed (Awesome Mix:
   Decky replaces the folder that carries the name), else *install* (The Collector beside RomM-Dock).
3. **Desktop:** `Shared/PluginForkInstaller.cs` runs the same transaction itself (Big Picture may not be open): it
   extracts into Gauntlet's staging folder, checks again, stops the processes of the folder it replaces, moves the
   previous version aside, renames the new folder into `plugins\`, and puts everything back if any step fails. An
   interrupted transaction is what Gauntlet's `recover()` restores at Decky's next start.

## Renamed folders

The Collector, Awesome Mix, Forge and Assemble move to new folders (`eternal-<name>`). When the new folder is installed
and the old one is still there, Core Health shows **Renamed plugins**
([CORE-HEALTH.md](CORE-HEALTH.md#renamed-plugins-and-core-metadata-342)): the old folder waits until the fork's own
migration marker says `done`, then **Put the old plugin folders away** (confirmed, never silent) moves only the old
plugin folder to `homebrew\plugins-removed\<folder>-<stamp>\plugin\`. Its settings, data and logs stay. For one release
both the old and the new folders are listed in `ProtectedPluginForks.json`, so the store never touches either.

## Tests

`Source/PluginForkUpdates.Tests` (release contract, fake GitHub answers: 404, ETag/304, rate limit, offline; download
checks; the transaction with real folders, including the rollback), `Source/Playhub.CatalogIdentity.Tests` (the
desktop catalogue offers a fork's own release, hides the retired plugins), `Source/CoreHealth.Tests`
(`PluginRetirementTests.cs`), `tests/forkUpdates.test.mjs`, `tests/pluginStoreForks.test.mjs`,
`tests/test_plugin_tidy_relay.py`.

## TV checks

1. Core Dashboard > Plugins lists The Collector, Awesome Mix, Forge, Assemble and Armory with their
   versions; before any fork publishes a release each says *No release yet* (no error).
2. After a fork publishes a release that follows the contract: *Check for updates*, the row offers **Update ... to X.Y.Z**;
   Decky's confirmation names the plugin and version; afterwards the row says *Up to date*.
3. Awesome Mix: music stops cleanly, the update installs, playback works after it.
4. The Collector: installs as `eternal-collector` beside `romm-dock`; once The Collector has copied its settings, Health
   offers *Put the old plugin folders away*; after a Gaming Mode restart only The Collector loads.
5. Desktop app: the same fork shows its update and installs from the plugin page.
