# Eternal Core: architecture notes

Research notes for the Eternal Core fork of Playhub. Unless stated otherwise, file:line references point at
upstream v3.0.0 (`2f60fb0`, identical source to the fork's `main` at `025cf97`), under `Source/`. Where the
`mark-i` branch changed a file, that is noted.

The app is **WinUI 3** (Windows App SDK 1.6, `net8.0-windows10.0.19041.0`, unpackaged, self-contained x64), not
WPF. The installer (`PlayhubSetup`) and the Gaming Mode agent are WPF.

## 1. Self-update

### Flow

1. **Trigger.** `MainWindow.xaml.cs:9062-9070` starts a 5-minute `DispatcherTimer` that runs a silent check (at most
   once every 2 minutes), and the Settings "check for updates" button calls `CheckPlayhubUpdatesAsync`
   (`MainWindow.xaml.cs:8974`).
2. **Which repository.** `MainWindow.xaml.cs:8986` and `:9074` call
   `PlayhubUpdateService.CheckAsync(PlayhubUpdatePolicy.Repository(_settings.PlayhubUpdateRepository), GetAppVersion(), PlayhubUpdatePolicy.ReleaseTag)`.
   - `Models/PlayhubSettings.cs:13`: `PlayhubUpdateRepository` defaults to `"LoZazaMastro/Playhub"` and **is persisted
     in the user's `settings.json`**. It is not shown anywhere in the UI. Every existing 3.0 install therefore has
     the upstream value stored, and changing only the default would not move those installs.
   - `Services/PlayhubUpdatePolicy.cs:11-12`: the release build passes the configured value through. The
     `PLAYHUB_UPDATE_PREVIEW` build (only made by `build-update-preview.ps1` tests; the release script asserts
     `IsPreview == false` in the shipped `Playhub.dll`) is pinned to `LoZazaMastro/Playhub` tag `v1.2.1`.
3. **Version source.** `MainWindow.xaml.cs:8968-8972` `GetAppVersion()` takes `Major.Minor.Build` of the assembly
   version, which comes from `<Version>3.0.0</Version>` in `Playhub/Playhub.csproj:17`.
4. **Metadata lookup.** `Services/PlayhubUpdateService.cs`
   - `:73-74`: `GET https://api.github.com/repos/{repo}/releases/latest` (anonymous, 8 s timeout).
   - `:116-149`: fallback when the API fails or is rate-limited: follow
     `https://github.com/{repo}/releases/latest` and read the tag from the redirect target (must stay on
     `github.com/{repo}/releases/tag/`).
   - `:151-175`: release notes from `https://github.com/{repo}/releases.atom` if the API body is empty.
   - `:184-206`: asset discovery fallback by scraping
     `https://github.com/{repo}/releases/expanded_assets/{tag}`.
   - "latest" means the newest non-draft, **non-prerelease** release.
5. **Asset selection.** `:179-182` accepts only names matching `^Playhub[ ._-]Setup(?:[ ._-]v?\d+(\.\d+){1,3})?\.exe$`
   (case-insensitive; 3.3.x accepted `Core` or `Playhub`, Mark IV accepts only `^Core[ ._-]Setup`). It prefers the exact
   name `Core Setup.exe`, then a name containing the version. The release build script produces `Core-Setup.exe` only;
   Mark IV dropped the `Playhub-Setup.exe` copy that Mark I/II updaters (regex `^Playhub[ ._-]Setup`) needed.
6. **Version comparison.** `:358-389` `ParseVersion`: strips a leading `v`, keeps the leading digits-and-dots
   (`3.1.0-beta` becomes `3.1.0`), pads to `System.Version`. Newer means `latest > current`. **A tag such as `mark-i`
   does not parse, so it is never offered as an update.** Tags must stay numeric (`v3.1.0`).
7. **Download and verification.** `:208-316`
   - The URL must be `https://github.com/...` (`:213-219`). Redirects to GitHub's object storage are followed.
   - Saved to `%LOCALAPPDATA%\…\Downloads\updates\<asset name>` via a `.part` file. Stalls are cut after 60 s.
   - Size: at least 64 KiB, equal to `Content-Length` and to the API `size` (`:283-287`).
   - **SHA-256:** compared with the GitHub API asset `digest` field (`sha256:<hex>`, computed by GitHub on upload)
     **only when the API path supplied one** (`:289-295`, `:350-356`). On the HTML fallback path there is no digest,
     and the hash check is skipped.
   - The file must start with `MZ` (`:298-304`).
   - **There is no Authenticode or other signature check, and no key held by the upstream author.** The installer is
     unsigned (see `PlayhubSetup/README_INSTALLER.md`, "Avviso SmartScreen"). Trust is "whatever GitHub serves for
     that repo's latest release". Moving the source to the fork changes no security property: the fork owner's
     GitHub account becomes the trust root, just as upstream's was. The `.sha256` file that the release script writes
     next to the installer is not read by the app.
8. **Install.** `MainWindow.xaml.cs:9030`: launches the downloaded installer with `--update` and closes Playhub.
   `PlayhubSetup/App.xaml.cs:19-21` handles `--update`. Upstream installed per user into
   `%LOCALAPPDATA%\Programs\Playhub` and wrote `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Playhub`
   with `DisplayVersion = Installer.AppVersion`; Mark I to III kept both. Since Mark IV the folder and key are Core's
   (`Programs\Eternal\Core`, `Uninstall\EternalCore`); see "What Mark IV (the door) changed" below. The update
   replaces the previous files in place, and settings and data are kept.

### Second checker: the Gaming Mode agent

`GamingModeAgent/GamingMode.Services/PlayhubUpdateNotice.cs:32-35` runs its own check for the Big Picture overlay
(`POST /playhub/update`, used by `GamingModeDeckyPlugin/main.py`). It hardcodes `"LoZazaMastro/Playhub"` and
compares against **its own** assembly version, `GamingModeAgent/Properties/AssemblyInfo.cs:8,9,14` (`3.0.0.0`,
`GenerateAssemblyInfo=False`). If the app version moved to 3.1.0 while the agent stayed at 3.0.0, Big Picture would
keep announcing an update that the desktop app considers installed.

### Version literals before the fork (four independent copies)

| Where                                        | Value     | Used for                                                                        |
| -------------------------------------------- | --------- | ------------------------------------------------------------------------------- |
| `Playhub/Playhub.csproj:17`                  | `3.0.0`   | App assembly version, `GetAppVersion()`, About card, update comparison          |
| `PlayhubSetup/PlayhubSetup.csproj:13`        | `3.0.0`   | Setup exe file version                                                          |
| `PlayhubSetup/Installer.cs:30`               | `3.0.0`   | Setup window "Version" label (`MainWindow.xaml.cs:112`), uninstall `DisplayVersion` |
| `GamingModeAgent/Properties/AssemblyInfo.cs` | `3.0.0.0` | Agent file version (startup payload sync, `GamingModePayloadSync.cs`), agent update notice |

The agent file version also feeds `Playhub/Services/GamingModePayloadSync.cs:14-24`: startup sync never replaces a
*newer* installed agent with an older bundled one. Raising it with the app version is therefore safe; lowering it
is not.

`GamingModeDeckyPlugin/package.json` and `plugin.json` also say `3.0.0`. That is the Decky plugin's own version
(its update is hash-based, `GamingModePayloadSync.NeedsPluginUpdate`), not the app version.

### Where the name and version are displayed

Upstream v3.0.0 (line numbers) and, after the arrow, the fork since the Phase 1 rebrand (`docs/eternal/REBRAND.md`):

- About card: `Playhub/MainWindow.xaml.cs:3836`: `"Playhub {GetAppVersion()} · © 2026 Andrea Sgarro (LoZazaMastro)"`
  → `"Core Mark II (3.2.0)"` plus the credit line "Core by Eternal. Based on Playhub by Andrea Sgarro (LoZazaMastro),
  MIT licence. © 2026 Andrea Sgarro (LoZazaMastro)." (localized).
- Update UI: `"Playhub {0} disponibile"` with the remote tag version (`MainWindow.xaml.cs:8997`,
  `MainWindow.UpdateDialog.cs`) → `"Core {0} disponibile"`.
- Setup window: `PlayhubSetup/MainWindow.xaml.cs:112` → title `Core Setup`.
- Windows "Installed apps": `DisplayName = "Playhub"`, `DisplayVersion`, `Publisher = "Andrea Sgarro (LoZazaMastro)"`
  → `DisplayName = "Core"` and `Publisher = "Eternal"` (`EternalRelease.DisplayName` / `MakerName`); the key path is
  `Uninstall\EternalCore` since Mark IV (`Uninstall\Playhub` before).
- Diagnostics report: `Services/DiagnosticsService.cs:159` (full assembly version).

### What `mark-i` changed

- One source of truth: `Source/Shared/EternalRelease.cs` holds `Version` (`3.1.0`), `MarkName` (`Mark I`) and
  `UpdateRepository` (`M2ljay/Eternal-Core`). `Source/EternalRelease.props` reads `Version` out of that file with an
  MSBuild regex and sets `<Version>` for `Playhub.csproj` and `PlayhubSetup.csproj`. The agent's `AssemblyInfo.cs` and
  `Installer.AppVersion` use the constants directly.
- `PlayhubUpdatePolicy.Repository` maps an empty or legacy `LoZazaMastro/Playhub` setting to the fork, and leaves any
  other deliberately configured repository alone. The preview build is unchanged.
- The agent's update notice uses the same constants.
- Display: the About card and the setup window show `Mark I (3.1.0)`.
- Download and verification logic is untouched.

### What Mark IV (the door) changed

The first Phase 2 layer: installing and updating. One file names the install for every component,
`Source/Shared/CoreInstallLocation.cs` (linked into the setup, the app, the agent and the tests): Core's folder
`%LOCALAPPDATA%\Programs\Eternal\Core` and uninstall key `EternalCore`, then the Playhub folder and key as the
fallback. The executable is still `Playhub.exe`.

- Setup (`PlayhubSetup`): assembly `Core Setup` (`Core Setup.exe`). It writes `Uninstall\EternalCore` and rewrites
  `Uninstall\Playhub` as a hidden copy (`SystemComponent=1`, one release), so Installed apps shows one entry. `Installer.InitialInstallDir` decides the folder: Core's
  registered folder, else an existing `Programs\Playhub` install (updated in place), else Core's folder. Uninstall
  reads either key and deletes both, and removes the empty `Programs\Eternal` with Core's folder.
- Moving an existing install (`Shared/CoreInstallMove.cs`) is implemented but **off** (`Installer.RelocateLegacyInstall`;
  `--move-install` runs it on demand). When every condition holds it renames `Programs\Playhub` to Core's folder
  before the payload, leaves a junction at the old path, repoints shortcuts, `Run` values and per-exe settings, and
  writes `%LOCALAPPDATA%\Playhub\install-move\move.json`. It stays off until the TV checks show that a game wrapper
  launched by Steam through the junction still passes the agent's and companion's image-path checks. Details, the
  install-path inventory and the later layers: [IDENTITY.md](IDENTITY.md).
- Readers look in Core's place first and Playhub's second: the agent (`MarkIIIHost.FindCoreAppExe`,
  `ShellFreeOverlayTrialPolicy.FindApplicationRoot`, `UwpSteamSessionAssociation.ReadInstalledImages`,
  `ChainFreeEngineDescriptor.DefaultInstallRoots`), the Decky plugin (`support_report._installed_app`, `club_feed.core_version`) and the app's UI review guard.
- Update repository: the app rewrites a persisted `LoZazaMastro/Playhub` to the fork once at start
  (`PlayhubUpdatePolicy.MigratePersisted`). The mapping in `PlayhubUpdatePolicy.Repository` stays for this release and
  can go in the next one. The agent's notice never read the setting (it uses `EternalRelease.UpdateRepository`), so
  only its asset rule changed, through the shared `PlayhubUpdateService`.
- Release: `Core-Setup.exe` only (`build-update-preview.ps1`, the `.bat` scripts, the workflow). Mark III's updater
  prefers that name already.

## 2. Other remote sources tied to upstream

"Upstream deletes" means the LoZazaMastro repository or file is removed or made private. "Changes" means upstream
keeps publishing.

**Mark IV: Core owns its online foundations.** The Plugin Store catalog (#1-#3) and "On this day" (#4, #5) are served
from the fork. One file says where: `Source/Shared/CoreContentSources.json` (fork and upstream repository and ref,
the two document paths, the photo folder and its pinned commit). The app embeds it (`Shared/CoreContentSources.cs`,
linked with the JSON into every project that compiles `RemotePluginCatalogService.cs`), the Decky frontend imports it
(`src/coreContentSources.ts`) and the backend reads its copy `quick_settings/content_sources.json`.

- **Which branch serves content.** The catalog and the feed are read from the fork's **`content`** branch: a branch
  that moves only when the catalog or the feed is republished, never with a Core release (release branches `m4/*`
  change every build) and never with an upstream sync (`main` is the upstream mirror; resetting it to upstream must not
  hand the catalog back). The photos use an immutable commit instead (`onThisDayImages.commit`), because each URL is
  bound to a sha256 and a moving ref could break that.
- **Publishing.** `content` is `main` (`025cf97`, the upstream photo tree) plus this repository's `catalog/plugins.json`
  and `catalog/on-this-day.json`. After changing either file on a branch, republish with a commit whose parent is the
  current `content` tip and whose tree is `content`'s tree with the two files replaced, then
  `git push origin content`. Until `content` exists on GitHub every client logs one fallback line and reads upstream.
- **Fallback.** Only an HTTP 404 from the fork (its copy is missing) sends a client to upstream's copy, and each client
  logs that once per session. Network errors, other statuses and invalid documents keep the cache or the bundled copy,
  as before.
- **New photos.** Commit them under `assets/on-this-day/v1/` on `content`, set `onThisDayImages.commit` to that commit,
  then run `tools/build-history-images.py` (or `tools/rehost-history-media.py` for a URL-only move) and
  `--verify-git`.

| # | Source (file:line) | Fetches | If upstream deletes it | If upstream changes it | Recommendation |
| - | ------------------ | ------- | ---------------------- | ---------------------- | -------------- |
| 1 | `Playhub/Services/RemotePluginCatalogService.cs` `CatalogUrl` (from `Shared/CoreContentSources.json`) | **Fork since Mark IV:** `raw.githubusercontent.com/M2ljay/Eternal-Core/content/catalog/plugins.json` (Plugin Store catalog), every 6 h, retry 5 min. Upstream's `LoZazaMastro/Playhub/main/catalog/plugins.json` is asked only when the fork answers 404, logged once (`Diag`). | Not involved while the fork's copy exists. Without either: last good disk cache, then the bundled copy of `catalog/plugins.json` (`Assets/PluginCatalog/store-catalog.json`). | Upstream's new revisions no longer flow in. To take one, copy upstream's `catalog/plugins.json` into this repo and republish the `content` branch (below). | Done. Strict validation and rollback rejection are unchanged. |
| 2 | `RemotePluginCatalogService.cs` `ValidateEntry` | Validation rule: entries with `catalogSource: "playhub"` must have repository owner `M2ljay` or `LoZazaMastro` (`CoreContentSources.IsCatalogOwner`) | n/a | n/a | Done: the fork can publish its own plugins in its catalog. |
| 3 | `GamingModeDeckyPlugin/src/pluginStoreData.ts` `fetchCatalogText` (URLs from `src/coreContentSources.ts`, which imports the same JSON) | Same fork catalog, same 404-only upstream fallback, noted once (`console.warn`). The suspended `ChainFreeEngine/Plugin/src/pluginStoreCatalog.ts` still names upstream; it is not built or shipped. | Big Picture store falls back to the localStorage cache, then the bundled `catalog/plugins.json`. | Same as #1. | Done. One URL for both front ends: both read `CoreContentSources.json`. |
| 4 | `GamingModeDeckyPlugin/quick_settings/history_remote.py` (`load_sources`, reads `content_sources.json` beside it) | **Fork:** `raw.githubusercontent.com/M2ljay/Eternal-Core/content/catalog/on-this-day.json` ("On this day" editorial), every 6 h; upstream's `catalog/on-this-day.json` only on a 404, logged once (`core.editorial`). The image-URL allowlist accepts `raw.githubusercontent.com/{M2ljay/Eternal-Core,LoZazaMastro/Playhub}/{content,main,<40-hex commit>}/assets/on-this-day/v1/<file>` (upstream only for a fallback feed). | Last good disk cache (`editorial-catalog-v1.json`), else the built-in fallback table. | Upstream edits no longer flow in. | Done. `content_sources.json` is a byte-identical copy of `Shared/CoreContentSources.json` (tests and the release check enforce it; `build-plugin.bat` refreshes it). |
| 5 | `GamingModeDeckyPlugin/src/historyImages.ts` (2,552 photos, generated by `tools/build-history-images.py`; `tools/rehost-history-media.py` rewrites existing URLs) and the image URLs inside `catalog/on-this-day.json` | **Fork, pinned:** `raw.githubusercontent.com/M2ljay/Eternal-Core/025cf97e92b31bfa83a7ddf9f012397270f62be2/assets/on-this-day/v1/` (`onThisDayImages.commit`, the tip of the fork's `main`, whose `assets/on-this-day/v1` is upstream's published photo set). Every URL is bound to its bytes by sha256 (`historyPhotoIntegrity`, the feed's `sha256`/`bytes`). | Not involved. The photos live in the fork's history; only deleting the fork or rewriting `main` would break them. | Not involved. | Done. `rehost-history-media.py --verify-git` checked all 2,552 hashes against the fork's blobs (0 differences). The Discord cover in `catalog/plugins.json` moved to the same pinned commit. |
| 6 | `Playhub/Services/PluginCatalogService.cs:19` `Owner = "LoZazaMastro"`, `:919` | `api.github.com/users/LoZazaMastro/repos` (discovery of upstream's own plugin repos) | Silent: returns an empty list (`:933-936`), so upstream-suite discovery shows nothing new. | Upstream controls which of its repos appear. | Keep. Rate-limited, anonymous API. |
| 7 | `PluginCatalogService.cs:945`, `:1014` | `releases/latest` and `releases.atom` of each upstream plugin repo (Artwork, Metadata, Launch Curtain, Weather, Now Playing, Notifications, ThemeDeck-Windows, TrailerHero, and others; see `Playhub/Plugins/*/release-info.json` and the 14 `LoZazaMastro/*` entries in `catalog/plugins.json`) | Plugin update checks and installs for those plugins fail. The bundled installers (Metadata, Launch Curtain, Weather, CSS Loader zips in `Playhub/Plugins/`) still install offline. Already-installed plugins keep working. | Upstream plugin updates keep flowing in, which is probably what you want. | **Keep upstream.** Forking each plugin repo is a separate, larger decision. Your own Now Playing fork is a separate plugin. |
| 8 | `PlayhubSetup/build-update-preview.ps1:307` | Build-time assertion that a private Artwork candidate came from `LoZazaMastro/Playhub-Artworks` (only with `-Candidate`) | n/a, build-time only | n/a | Leave. |
| 9 | Ko-fi links (removed): upstream had a Support page and a usage-timed donation reminder linking to `ko-fi.com/lozazamastro` | n/a | n/a | n/a | Removed from Core with `SupportUsageClock` (a local usage timer, no network access); see `docs/eternal/REBRAND.md`. No telemetry or analytics endpoint exists in the code. |
| 10 | Upstream README badges and links (`README.md`) | Download and star badges for upstream | n/a | n/a | Left as is. A fork note was added at the top. |

### Not upstream (third-party infrastructure, unchanged)

- Decky Loader releases: `Services/DeckyWindowsReleaseClient.cs:21-22` (`SteamDeckHomebrew/decky-loader`). The
  official Decky 3.3.1 runtime is also bundled (`Assets/DeckyRuntime/Official-3.3.1`, hash-pinned).
- `Services/DeckyLatestArtifact.cs` is retry logic only (nightly.link run IDs); it holds no upstream URL.
- Official Decky plugin store: `RemotePluginCatalogService.Decky.cs:21-22` (`plugins.deckbrew.xyz`,
  `SteamDeckHomebrew/decky-plugin-database`).
- CSS Loader (`CssLoaderInstallService.cs:563`, `DeckThemes/SDH-CssLoader`), PawnIO (`PawnIoInstallService.cs:59`,
  compiled out), SteamGridDB. The store CLIs (legendary, gogdl, nile) were bundled until Mark IV
  ([STEAM-ONLY.md](STEAM-ONLY.md)).

### Pinned third-party plugins (3.5.7, "Independence finished")

ROADMAP.md asks for CSS Loader and SteamGridDB to be "bundled, pinned or forked" so that a change upstream cannot break
Core. Where each stands after 3.5.7:

| Dependency | How Core reaches it | What an upstream change could do before | Now |
| --- | --- | --- | --- |
| CSS Loader (Decky plugin) | Bundled: the setup carries the Windows build `CSS-Loader-Startup-2.1.5.zip`, installed from disk and pinned by size and SHA-256 (`CssLoaderInstallService`, `BundledVersion`, `BundledSha256`); the GitHub fallback accepts only hash-pinned releases. Core UI does not need it (CORE-UI.md "CSS Loader"); Core only switches its legacy Core themes off (`coreCssLoader.ts`). | A newer upstream version named in a catalog (an upstream catalog copied into the content branch, or the "beallio fork" entry with folder `CSS Loader`) was offered as an update in Core's store and would have replaced the Windows build. | **Bundled and pinned.** Core's store never offers an update over it (`pluginStoreCatalog.ts` `PINNED_THIRD_PARTY_PLUGINS`, `pluginHasUpdate`), under any of its names. |
| SteamGridDB (Decky plugin `decky-steamgriddb`) | Not used by Core; Armory (the owner's fork) does the artwork. | An update through Core's store. | **Pinned** the same way: Core's store offers no update over the installed one. |
| SteamGridDB (web API) | The agent's launch icons (`LaunchIcons.cs`), with the user's key, at `https://www.steamgriddb.com/api/v2/`; images only from SteamGridDB's hosts. | A new API version or an outage. | **Pinned** to API v2. An answer Core cannot read is a miss: the game's own exe icon is next, then Core's emblem (CORE-UI.md "Icons"); nothing is ever shown raw. |

Not covered by the pin: Decky's (Gauntlet's) own store and update notices, which live in Eternal-Gauntlet; the pin there
is Gauntlet's protected-plugin list, a change for that repository. Tests: `tests/core3507-independence.test.mjs`.

**Forking Weather (not done: it needs a new GitHub repository, which agents never create).** Core has had its own
weather since 3.4.6 (`quick_settings/core_weather.py`: the top bar and the screensaver; the Weather plugin's place is
carried over once and its folder put away), so Core no longer depends on the plugin at run time. If Vonn still wants the
plugin as an Eternal fork, the step is: (1) Vonn creates `M2Eternity/Eternal-Weather` (the Mark V owner, so it never
moves; M2ETERNITY-MOVE.md) as a fork of `LoZazaMastro/Weather`, keeping the MIT licence and credit; (2) a release
workflow publishing `Eternal-Weather-X.Y.Z.zip` plus `.sha256` under the fork release contract (PLUGIN-UPDATES.md),
folder `eternal-weather`; (3) an entry in `Source/Shared/ProtectedPluginForks.json` with `legacyFolders: ["weather",
"Weather"]` so the store never updates it from upstream and Core updates it from the fork; (4) the catalog entry in the
content branch pointed at the fork; (5) the same copy-only settings migration marker as the other forks.

### Identity constants (not URLs, intentionally unchanged)

- `Shared/ShellIdentity.cs:11` `AppId = "LoZazaMastro.Playhub"`: Windows AppUserModelID. Changing it would orphan
  taskbar pins and Start shortcuts and split notification identity. The Phase 1 rebrand kept it; only the relaunch
  display name (window property 4) and the shortcut file names became `Core`. Phase 2 list: `docs/eternal/REBRAND.md`.
- `Playhub/Services/GamingModeService.cs:597`: finds the bundled Gaming Mode Decky plugin by
  `author == "LoZazaMastro"` in its `plugin.json`. Changing either side alone breaks detection.
- `PlayhubSetup.csproj` `Company`, SPDX headers: copyright and credit. Not touched. `Installer.Publisher` (the
  Installed apps "Publisher" column, display only) is `Eternal` since the rebrand.

## 3. Build system

### Projects

There is **no `.sln`**. There are about 130 independent `.csproj` files under `Source/`, and most `*.Tests` and
`*Checks` projects are console executables (`dotnet run`), not xUnit/NUnit. The main graph:

- `Playhub/Playhub.csproj`: the app (WinUI 3, `Microsoft.WindowsAppSDK` 1.6.250205002). `BeforeTargets="PrepareForBuild"`
  hooks run `Restore;Rebuild;Publish` on `Playhub.GameSession`, `Playhub.DeckyHost` and `Playhub.XboxSession`
  (includes native pieces), then copy their single-file exes into the app output. (`Playhub.StoreHost` was the fourth
  until Mark IV: [STEAM-ONLY.md](STEAM-ONLY.md).)
- `PlayhubSetup/PlayhubSetup.csproj`: the installer (WPF, single-file self-contained, assembly name `Core Setup` since
  Mark IV, `Playhub Setup` before).
- `GamingModeAgent/GamingMode.csproj`: the Big Picture agent (WPF + ASP.NET Core minimal API).
- `GamingModeDeckyPlugin/`: the Decky plugin (TypeScript + Rollup, Python backend), built by `build-plugin.bat`.

### Installer

**A custom bootstrapper, not Inno Setup, WiX or MSI.** (`Installer/` and `OLD/` do not exist in any commit;
`git log --all -- Installer OLD` is empty.) `PlayhubSetup` is a WPF exe. The app is published self-contained, zipped,
and the zip is **appended** to the setup exe followed by an 8-byte little-endian length and the ASCII marker
`PLHB` (`Installer.cs` reads the trailer). Scripts in `Source/PlayhubSetup/`:

- `build-all.bat`: older one-shot script: checks, agent, Decky plugin, app publish, payload, stub, append →
  `Output\Core-Setup.exe`.
- `build-installer.bat` and `build-installer-fast.bat`: subsets of the above.
- `build-release-verified.ps1` → `build-update-preview.ps1` (PowerShell 7): **the real release path.** Runs the update
  and catalog tests, optionally a native UI review, publishes app, agent and stub, verifies dozens of pinned hashes and
  payload entries, writes `Output\Core-Setup.exe` and `.sha256`.

Needs Windows: `powershell`/`pwsh`, `Get-AuthenticodeSignature`, `robocopy`, `copy /b`, `build-plugin.bat` (Node,
`pnpm`/`npm`), WindowsAppSDK restore, `net8.0-windows` targeting.

### Release pipeline

None in the repository: no `.github/` ever existed in history. Upstream built on the author's PC and uploaded by
hand. The `mark-i` branch adds `.github/workflows/eternal-release.yml` (windows-latest), described in
`docs/eternal/README.md`.

### Linux sandbox findings (this session)

- The .NET 8 SDK installs from Ubuntu's archive (`apt install dotnet-sdk-8.0`, 8.0.134).
- **nuget.org, dot.net and the Microsoft download hosts are refused by this sandbox's egress proxy (HTTP 403).** So
  the app, setup, agent and every `net8.0-windows`, WindowsAppSDK or `FrameworkReference` project **cannot be
  restored or built here**. This is an environment limitation, not a code problem.
- The 40 plain `net8.0` projects with no package or framework references restore offline with
  `-p:NuGetAudit=false` (otherwise NuGet tries to download vulnerability data and fails). Results are in
  `docs/eternal/README.md`.
- The Decky plugin builds on Linux (`pnpm install --frozen-lockfile`, `tsc --noEmit`, `rollup -c`; the npm registry
  is reachable). Its `node --test tests/*.test.mjs` suite has 1,327 tests: 1,273 pass and 38 fail at v3.0.0. The
  failures are Windows Steam paths, `controller_porting/parent-integration.patch` (missing from the repo) and the
  Digital Stores UI suites (removed in Mark IV).
- **Line-ending trap:** the release packager's SHA-256 pins on bundled text files (for example
  `Assets/DeckyRuntime/Official-3.3.1/PACKAGE-MANIFEST.json` and `Assets/SpatialAudio/Svcl/readme.txt`) match the
  **CRLF** form. The repository stores LF (`* text=auto`). A checkout without `core.autocrlf=true`, such as a Linux
  checkout or a CI checkout left at defaults, fails `build-update-preview.ps1`.
- `PlayhubUpdate.Tests` (the update-flow tests) **does not compile at upstream v3.0.0**: `Installer.cs` gained
  dependencies (`StoreLibraryUpdate`, now `RetiredStoreLibrary`, `BundledPlayhubMaintenance`, `ShellIdentity`, `GamingModeAgentUpdate`, …) that
  the test project does not link. Upstream's release script runs it, so upstream either built it in a different
  state or the script was not re-run before 3.0.0.

## 4. Mark II changes

### Upstream #22: Home/QAM swallowed after a non-Steam game

`GamingModeDeckyPlugin/src/controlledQamIntegration.ts` replaces Big Picture's `OnHomeButtonPressed` and
`OnQuickAccessButtonPressed` and asks `steamOwnedLaunchDispatcher.ts` whether an owned (Playhub-wrapped) game should get
the press. A non-Steam `RunGame` recorded a launch hint that only the next `RunGame` cleared. After the game exited,
`activeCandidate()` stayed true, `signal()` returned `true` (swallow) and started an owned-route lookup for a game
that no longer existed; the original handler ran only if the agent proved Steam's UI was focused. Launching a native
Steam game cleared the hint, which matches the report exactly.

The hint deliberately outlives Steam's UI view of the game: Epic-protocol and other wrapped launches can leave
`MainRunningAppID` at 0 while the game runs, so "nothing running in the UI" is not proof of exit. The fix retires the
hint only on Steam's own `GameSessions.RegisterForAppLifetimeNotifications` stop event for the hinted shortcut, and
only after a start event for it was seen since the launch (a late stop from an earlier session cannot retire a new
hint). Every owned route requires Playhub's wrapper process to be alive, and Steam reports the shortcut stopped only
when that wrapper is gone, so no owned route can exist afterwards. With no hint and nothing running, the existing code
path hands the press to Steam's original handler. Tests: `tests/steamOwnedLaunchDispatcher.test.mjs` and
`tests/controlledQamIntegration.test.mjs` (the last block of each).

### Upstream #25: anti-cheat safe mode

Code: `GamingModeAgent/GamingMode.Services/AntiCheatProtection.cs` (catalogue, policy, folder probe, orchestrator;
pure, tested by `Source/AntiCheatProtection.Tests` on Linux and in CI) and `AntiCheatProtection.Windows.cs` (the
passive observer and the 750 ms loop). Wiring: `AgentHost.cs` creates the monitor before the boot mode is applied,
so an already-running protected game is seen before Gaming Mode's services start. Each paused service keeps a "wanted"
flag, so `ModeManager` can still start and stop it during a pause and the pause wins until release.

| Feature | Pause | Resume |
| ------- | ----- | ------ |
| `qos` | `GameExecutionQosController.StopAsync()` (the owner process restores the default and closes its handle); the endpoint and controller refuse new leases | nothing; the plugin renews leases as before |
| `window` | `GamingWindowFocusService` stops completely (no restyle, no forced foreground, no post-game watcher, which holds a process handle); its arm/QAM entry points refuse | restarts; brings Big Picture to the front once if only the desktop is |
| `volume` | `UnhookWindowsHookEx` (the volume watcher keeps running; it does not touch games) | the hook is reinstalled |
| `cursor` | the worker stops and `SPI_SETCURSORS` restores the cursors | restarts |

**The exact Ricochet trigger is still unverified.** Activision publishes no list of what Ricochet reacts to. The
reporter's evidence (it works after leaving Gaming Mode, in the same session) points at these four Gaming-only
features, but not at which one. The Ricochet service names (`atvi-randgrid_sr`, `atvi-randgrid_msstore`) and
`randgrid.sys` in the *Call of Duty HQ* folder come from third-party troubleshooting guides
(timesaver.gg, ugetfix.com), not from Activision.

**How to bisect on the PC.** The agent reads a config-only list, `antiCheatPausedFeatures`, in the `gaming` section
of `%APPDATA%\GamingMode\config.json` (Playhub keeps it when it rewrites the file). Empty or absent pauses all four.

1. Confirm the fix: Playhub's defaults (safe mode on), launch Call of Duty from Big Picture. Check `agent.log` for the
   "engaged" line and which signal matched.
2. Narrow it: set `"antiCheatPausedFeatures": ["volume"]`, wait a few seconds for the agent to reload it (the log
   prints the new settings), and launch the game again. Repeat with `["window"]`, `["cursor"]`, `["qos"]`.
   The feature(s) whose pause alone lets the game start are the trigger. If none does alone, try pairs.
3. Cross-check without the safe mode: turn it off and turn the matching feature off by hand where a toggle exists
   (*Nascondi il cursore*; *Finestre senza bordi* stops only the restyling, not the foreground handling). The volume
   hook and the QoS endpoint (which opens the game process before it looks at the profile) have no toggle, so step 2
   is the only clean test for them.
4. Report the result; the pause list can then shrink so the other features keep working in protected games.

If no subset helps, the trigger is outside these four. Candidates not paused today: Gaming Mode's Winlogon shell
replacement (`ShellTools.SetGamingShell`, test by switching to Gaming in-session from a Desktop boot), per-game audio
volume (`GameAudioVolumeService`), the native Steam overlay
brokers and Launch Curtain cover, the QAM focus guard, and `OverlayWindowTools.IsSteamForeground()`, which reads the
foreground process's identity (`NativeForegroundProcessIdentity`) and so may briefly query the game process. (Since
3.5.3 the live performance HUD, Core's performance overlay, stays off whenever safe mode is engaged.)

### Upstream #10: Dashboard from the controller

Upstream's rule stays: the agent never reads controllers (`DashboardShortcutService.cs` explains the SDL/HIDAPI
conflict with Steam Input). The Gaming Mode page's Dashboard card has a guide to bind a Steam Guide-button chord to
the existing keyboard shortcut (`DashboardHotkey`, default `Ctrl+Alt+P`, read from the agent-only fields that the app
keeps in `GamingOptions.Extra`), and a button for `steam://controllerconfig/443510`. Valve's protocol page documents
`steam://controllerconfig/<id>`; 443510 is the chord-configuration app the plugin already reads
(`onboardingNative.tsx`). That the pair opens the chord editor is unverified on a PC; the steps cover it either way.

Follow-up, not built: the Decky plugin already receives `SteamClient.Input.RegisterForControllerInputMessages` while
Big Picture is foreground (`navigationHaptics.ts`). It could open the Dashboard on a chord there without touching the
controller itself, but only while Steam's UI is focused, and it must not consume input Steam Input also maps.

## 5. Plugin Store: the user's own forks

### The risk (Mark II as released)

The store has two front ends with independent matching, and neither knew about the user's forks.

- **Which catalogue.** The desktop app reads the bundled `catalog/plugins.json` (copied to
  `Assets/PluginCatalog/store-catalog.json`) merged with upstream's
  `raw.githubusercontent.com/LoZazaMastro/Playhub/main/catalog/plugins.json` (as released; since Mark IV the fork's
  `content` branch, §2 #1; `RemotePluginCatalogService`,
  6 h refresh, last good copy cached). The Big Picture store fetches the same upstream URL and falls back to the copy
  bundled at build time (`pluginStoreData.ts`). On top of the catalogue, both look up `releases/latest` of each
  installed entry's repository (`PluginCatalogService.Releases.cs` `RefreshReleasesAsync`, `PluginStorePage.tsx`), so
  an upstream GitHub release raises the offered version before the catalogue does.
- **Desktop matching** (`PluginCatalogService.AppendUncataloguedInstalledPlugins`): a repository declared in
  `plugin.json`/`package.json` or in Playhub's `.playhub-release.json` marker is authoritative. Without one, the exact
  install folder (`installFolder`) wins, then a unique alias (name, folder, `aliases`). The match sets
  `HasUpdate = installed < offered` (`HasVersionUpdate`, SemVer: `0.33.0-win.17` is a prerelease of `0.33.0`).
- **Desktop install** (`DeckyPluginService.InstallOrUpdateAsync`): the destination is the matched installed folder;
  it is deleted, replaced with the upstream ZIP and stamped with an upstream marker. "Aggiorna tutto" runs this for
  every `HasUpdate` plugin; the app only notifies on its own (no silent plugin auto-update exists).
- **Big Picture matching** (`pluginStoreCatalog.ts` `findInstalledPlugin`): Decky's plugin name against the entry's
  name, folder and aliases; the update goes through Decky's `utilities/install_plugin`.

Result, verified with the real catalogue and the forks' real manifests:

| Fork (folder) | Matched to | Today |
| ------------- | ---------- | ----- |
| The Collector (`romm-dock`, `0.33.0-win.N`, no repository) | `Crimson3076/romm-dock` by folder | **Update offered now** on the desktop (0.33.0 > 0.33.0-win.17); any later upstream release on both front ends |
| Forge (`Nexus Mods`, `1.21.32-anygame.N`) | `RedRanger14/decky-nexus` by alias "Nexus Mods" | **Update to 1.21.40 offered now** on both front ends |
| Eternal-Assemble (`Discord`, manifests identical to upstream, 1.0.3) | `LoZazaMastro/Playhub-Discord` | Offered as soon as upstream publishes > 1.0.3 |
| Awesome Mix (declares `M2ljay/Eternal-Mix`) | nothing (own repository) | Safe; an old `Now Playing Plus` folder was also unmatched |
| Armory (Mark IV, `eternal-armory`, supersedes `LoZazaMastro/Playhub-Artworks`) | listed from Mark IV | Protected; Health offers to put the old plugin away (CORE-HEALTH.md) |

A fork deployed over an earlier store install of the upstream plugin can also keep the upstream
`.playhub-release.json`, whose repository and version then override the fork's own manifests.

### The fix

`Source/Shared/ProtectedPluginForks.json` lists the forks: own repository (and older names), the upstream
repositories they replace (`supersedes`), folders, Decky plugin names and optional version markers (`-win.`,
`-anygame`). A folder is a fork when its own `plugin.json`/`package.json` declare a fork repository, or when its
folder or plugin name is listed **and** its version carries the marker (an upstream RomM-Dock or decky-nexus install has
no marker and keeps its updates). The marker file is ignored for this decision.

- Desktop (`Source/Shared/PluginForkProtection.cs`, embedded resource `Playhub.ProtectedPluginForks.json`):
  `LoadCatalog` lists each installed fork as an installed entry with the fork's repository, its manifest version, no
  release ZIP and `ProtectedForkId` set; hides the catalogue entries it supersedes or whose install folder it occupies;
  skips release refreshes for it; `ApplyLatestRelease` never sets `HasUpdate` on it. `DeckyPluginService` refuses
  any install or update whose destination is a fork folder (checked again just before the delete), so "Aggiorna
  tutto", a stale view or a future code path cannot overwrite one. Uninstalling stays possible.
- Big Picture (`src/pluginStoreForks.ts`, same JSON): an installed fork, recognised by Decky name plus marker, hides
  the entries it replaces; `requestDeckyInstall` refuses such an entry before calling Decky.
- Eternal-Assemble has the same manifests as upstream Playhub-Discord, so **any** `Discord` plugin counts as the fork:
  upstream Discord updates are never offered. Declaring `M2ljay/Eternal-Assemble` in its `package.json` would make the
  rule exact; the folder rule can then be dropped.
- To add a fork, or after a rename (The Collector, Forge), edit the JSON only: both front ends and the tests read it.
  Tests fail if a `supersedes` repository disappears from `catalog/plugins.json`.

**No catalogue entries for the forks.** The catalogue validator (`RemotePluginCatalogService` `Validate`) requires a
`github.com/<repo>/releases/...` ZIP for every external entry, and the store never installs a fork. From 3.4.2 Core
updates each fork from its own GitHub releases instead (folder, plugin name and asset stem in the JSON; the fork's own
new folder or name needs no version marker): [PLUGIN-UPDATES.md](PLUGIN-UPDATES.md). A renamed fork lists its new and
old folders (`legacyFolders`) for one release, so the store touches neither, and Core Health offers to put the old one
away once the fork's migration is done. 3.4.2 also hides LoZazaMastro's Playhub Artworks (Armory replaces it) and
Playhub Metadata (retired) from both store front ends (`RetiredCatalogRepositories`, `RETIRED_REPOSITORIES`).

Tests: `Source/Playhub.CatalogIdentity.Tests` (`ForkProtectionTests.cs`; the upstream identity contracts there run
with an empty fork list), `Source/Playhub.BundledPlugin.Tests` (install guard), and
`GamingModeDeckyPlugin/tests/pluginStoreForks.test.mjs`. All three run in the release workflow.

## 6. Rebrand to Core (Phase 1)

The visible name comes from `Source/Shared/EternalRelease.cs` (`DisplayName = "Core"`, `MakerName = "Eternal"`).
`Source/EternalRelease.props` reads `DisplayName` with the same kind of regex as `Version` and sets `Product` and
`AssemblyTitle` of the app (`Core`) and the setup (`Core Setup`), so Task Manager and file properties follow it. The
localized UI text is keyed by its Italian source string, so a rename changes the key in code, in every
`Assets/Localization/*.json` and in `LocalizationService.cs` together; `LocalizationResource.Tests` fails on any
remaining product-name "Playhub" outside the deliberate list. The Decky plugin has no shared constant (its tests load
single source files, so a new import breaks their loaders); its strings say "Core" directly.

Shortcuts: Windows shows a `.lnk` file's name, so the setup writes `Core.lnk` and renames an existing owned
`Playhub.lnk` (`ShellIdentity.MoveOwnedShortcut`: only when it targets this install's `Playhub.exe` and the new name
is free). Everything an installed copy reads by name is unchanged; the full list, the reasons and the image inventory
are in `docs/eternal/REBRAND.md`.

## 7. Mark III

Code is in `GamingModeAgent/GamingMode.Services` unless noted. The pure halves are linked into
`Source/MarkIII.Tests` and run on Linux; the Windows halves (WPF, DPAPI, power events, XInput) compile only in CI.
`MarkIIIHost.cs` wires everything from `AgentHost.RunAsync`, beside Gaming Mode: every loop step, power event and
endpoint catches and logs its own failures, and no Mark III feature is on the path that starts Steam.

### Boot sequence

- Where: the existing cold-boot splash (`SplashScreenService.Show`, shown by `AgentHost` before any service exists and
  held by `SteamThemeStartupCover` until Big Picture is ready). `CreateBootWindow` replaces the logo with
  `BootSequencePlayer` (`BootSequenceVisual.cs`): a WPF `Storyboard` on a 1280x720 canvas in a `Viewbox`, reproducing
  `docs/eternal/brand/preview/index.html` (the timeline the boot sound is cut to). WPF was chosen because the splash,
  transitions and curtain already are WPF; the agent has no WebView2.
- Sound: `Assets/eternal-core-boot.wav` (the brand `.ogg` as 16-bit PCM; Windows has no built-in Ogg decoder) is an
  embedded resource, played from pinned memory with winmm `PlaySound(SND_MEMORY|SND_ASYNC)`.
- Time boxes: start waits for the TV gate at most 6 s (`MaxStartDelay`); the themed cover, once Steam is ready, waits
  for the sequence through `WaitForBootSequenceAsync`, never past 16 s after the splash appeared (`HardLimit`). The
  splash's own fail-safe deadline is unchanged.
- Skip: `BootSequenceInput` polls `XInputGetState` (xinput1_4) and `GetAsyncKeyState` every 40 ms only while the sequence
  plays; `BootSkipDetector` ignores anything already held at the start. This reads published state only and opens no
  device, unlike the SDL/HIDAPI drivers that upstream removed (`DashboardShortcutService.cs`).
- Wake: `MarkIIIHost.OnResume` uses a fresh `SplashScreenService` (the boot instance keeps the boot's foreground guard)
  and `ShowWakeSequence`, which closes itself after the sequence plus 0.6 s. `BootSequencePolicy.Decide` refuses on
  wake when a game runs, and always when anti-cheat safe mode is engaged.

### TV (LG webOS)

- `LgWebOsProtocol.cs` (pure): magic packet, MAC and input parsing, SSAP messages, replies, SSDP, and the off rule
  `ShouldTurnOff(foregroundAppId, coreInput)`: only `com.webos.app.hdmiN` for Core's input.
- `LgWebOsClient.cs`: UDP broadcast WoL (255.255.255.255 on ports 9 and 7, plus the /24 directed broadcast), SSDP for
  `urn:lge-com:service:webos-second-screen:1`, and a `ClientWebSocket` session: `wss://tv:3001` with the TV's self-signed
  certificate pinned by SHA-256 at pairing; `ws://tv:3000` only if 3001 does not answer and nothing is pinned.
- `TvControl.cs`: boot/wake (`WakeAndSwitchAsync`, retries the websocket until the budget ends), sleep/shutdown
  (`TurnOffIfShowingCoreAsync`, budget split per step so a rejected key is recognised in time), and the page's buttons.
- `TvControl.Windows.cs`: `DpapiTvPairingStore` (`tv-pairing.json`, CryptProtectData, current user) and `SendARP` for
  the MAC. The key never reaches a log line, an HTTP response or `config.json`; the test suite checks the log.
- Power events: `SystemEvents` subscribed from a pool thread (it then owns its window thread). Suspend: 1.8 s budget,
  synchronous. SessionEnding: 2.5 s. Resume is raised for `PBT_APMRESUMESUSPEND`, a wake with user presence, so an
  unattended wake timer does not turn the TV on.
- Endpoints (loopback only): `GET /tv/state`, `POST /tv/discover|pair|unpair|on|input|off`.

### Steam updates

- Policy and reasons: [STEAM-UPDATES.md](STEAM-UPDATES.md). Each pending Steam version (Valve's published client
  manifest) soaks 10 days, then a release gate checks it against `Source/Shared/SteamCompatibility.json` (embedded in
  the agent) and the client-kind probe. It updates only on an update night while idle, with a backup, a smoke test
  and an automatic rollback. A failure is not retried until the file, the Decky or the pending version changes.
- Verification of `steam.cfg` on the current client: not possible from sources. Valve does not document
  `BootStrapperInhibitAll`; community sources predate the 64-bit client (December 2025). The design does not depend
  on it: `SteamUpdateHoldPolicy.Observe` notices a client version change while blocked
  (`package\steam_client_win64.manifest`) and the agent runs the same smoke test and rollback.
- The app's toggle still writes or removes `steam.cfg` (`ExtraService`); its presence is the block. State lives in
  `steam-update-hold.json`.
- `SteamUpdateJob` (pure orchestration over `ISteamUpdateHost`) and `SteamClientBackup.cs` (same folder, layout,
  marker and exclusions as `ExtraService`, checked by a test; keeps its own newest two backups). A hand-edited
  `steam.cfg` is put back as it was. `ModeManager.BeginSteamMaintenance` keeps the Desktop safety watchdog quiet while
  Steam is closed on purpose (it only acts when Explorer is also gone, i.e. the shell-free trial).
- Endpoints: `GET /steam/update/state`, `POST /steam/update/now?confirm=N`. Core Health's `steam-update` row.

### Decky health and Core Repair

- Heartbeat: `GamingModeDeckyPlugin/src/coreHealth.ts` (frontend, every 30 s) calls `core_heartbeat` in `main.py`, which
  POSTs `/decky/heartbeat`. `DeckyHeartbeat.cs`: Big Picture up (`SteamFullscreenDetector.IsBigPictureUp`) for 90 s with
  no heartbeat, or heartbeats stale for 90 s, is `NotLoaded`; one notice per Steam process; none in Desktop Mode, when
  Decky is not installed or `deckyRequired` is off, during a game or a protected game, or after "Continue without
  plugins" for the same Steam version.
- Notice: `CoreNoticeOverlay.cs`, layered WPF window with NOACTIVATE|TRANSPARENT|TOOLWINDOW, black card, 10 s, re-checks
  "no game" every 500 ms and disappears if one starts. It reads no input (upstream's rule).
- Core Repair: `GamingMode.exe repair` (`CoreRepairWindow.cs`), handled in `Program.Main` before the agent mutex. It
  calls `POST /core/repair/run?action=` and polls `/core/repair/state`; jobs run in the agent one at a time, so closing
  the window never interrupts one. Actions that restart Steam close the window first (Steam counts it as a running
  game) and report through a notice. "Update Decky" runs `Playhub.exe decky-update <id>` (`CoreRepairDeckyCommand.cs`),
  i.e. the app's own verified installer, and waits for its receipt in `%LOCALAPPDATA%\Playhub\CoreRepair`.
- Tile: the plugin reads `/core/repair/shortcut` and adds the non-Steam shortcut once (adopting an existing "Core
  Repair"), 15 s after it loads. Decky must have worked once for the tile to exist; the desktop app's *Open Core Repair*
  button is the fallback.
- Core keeps working without Decky: `ModeManager.ApplyGamingMode` still launches Steam when Decky is missing or failed
  (unchanged; only a Steam launch failure aborts Gaming Mode).

### Core Health: GET /health answered an empty 500 (3.3.0 to 3.3.20)

- Symptom (Vonn's PC, 3.3.18 and 3.3.19, 2026-12-03): `GET http://127.0.0.1:47991/health` answered HTTP 500 with an
  empty body, nothing in `agent.log`; `/stream/state` and the background alert check (which never goes through HTTP)
  worked. Quick Access said "Core's service is not answering".
- Cause (proven): two endpoints on one route. `AgentHost.cs` has mapped `GET /health` -> `"ok"` since upstream 1.6.0
  (the liveness check of the app, the installer, `steam-controller-wake-gaming.ps1` and `AgentClient`), and Core Health
  (3.3.0, `a988ab2`) mapped a second `GET /health` in `MarkIIIHost.Health.cs`. ASP.NET's endpoint routing then throws
  `AmbiguousMatchException` ("The request matched multiple endpoints") before either handler runs; Kestrel answers an
  empty 500 and logs it only through `ILogger`, which the agent does not write to `agent.log`. Reproduced on Linux with
  the agent's exact setup (`CreateBuilder`, the same `JsonOptions`, the two `MapGet` calls): `GET /health` -> 500,
  0 bytes, the Core Health handler never ran; `GET /stream/state` and `POST /health/dismiss` -> 200. So Health has
  never answered since 3.3.0 (3.3.17 included), and 3.3.19's time box and 3.3.20's try/catch could not help: the
  handler was never reached, and 3.3.20's log line will stay silent.
- Side effects of the same 500 since 3.3.0: every liveness check of `/health` failed too. The app's
  `GamingModeService.IsAgentHealthyAsync`/`DescribeAgentAsync` reported the agent down ("risponde con HTTP 500"),
  `OpenSteamBigPictureAsync` restarted the agent and then gave up, the Steam Controller wake script retried 20 times
  without switching, `AgentClient.IsAgentRunningAsync` said not running, and the Gaming Mode `install.ps1` readiness wait timed out.
- Ruled out with `Source/CoreHealth.Tests/HealthAnswerTests.cs`: every row builder fed Vonn's PC (the orphan `yes`
  folder with 2100 files and its size, Decky errors, console guards, every emulator, batch 2, Jarvis, a postponed
  Steam update) builds, every value in every row is plain JSON (no ValueTuple, TimeSpan, pointer, record or non-finite
  number), and the answer serialises with the web defaults (57 rows, about 14 KB, well inside main.py's limit).
- Fix: `GET /health` stays the liveness answer; Core Health's report is `GET /health/report` (main.py's `core_health`
  and the tour's version read, the shipped main.py copy, and the app's *Controlla ora*). `HealthAnswerTests` fails if
  any method and path is mapped twice anywhere in `GamingModeAgent`. An old plugin against a new agent (or the reverse)
  reads "not answering", as before; they ship together.
- Hardening: `CoreHealthPolicy.Evaluate` builds each section on its own (a section that throws is left out and named
  in `HealthReport.Failed`); `GatherHealthAsync` reads every observation on its own; `HealthViewJson.Write` serialises
  row by row (a row the serialiser rejects is left out; `attention` counts the rows written). Each distinct failure is
  logged once in `agent.log` ("Core Health: \"<section>\" failed and is left out of the answer."). If nothing can be
  built, Health answers one `health-error` row with the exception's type only.

### Core Voice

User guide and research: `docs/eternal/CORE-VOICE.md`.

- Microphone: `CoreVoice.cs` (pure, `Source/CoreVoice.Tests`) decides; `CoreVoice.Windows.cs` talks to Core Audio
  with its own `IMMDeviceEnumerator` / `IAudioEndpointVolume` declarations (the ones in `SystemVolumeKeyService.cs` and
  `GameAudioVolumeService.cs` are private and render-only) and registers an `IMMNotificationClient`, whose callback
  only queues a reconcile (Core Audio must not be called from inside it). Mute calls pass a Core event-context GUID.
  `MarkIIIHost.Voice.cs` holds the state under one lock, checks every 5 s while muted and on resume, and starts before
  the Mark III loop; a failure there is logged and never stops the agent.
- Party: `WindowsXboxGameBar.SendShortcut` (Win+G, the same `SendInput` chord as the Xbox-game path without its session
  check) or a configured `ms-gamebar:` URI through the shell; `WindowsGameBar.Installed` asks `PackageManager` for
  `Microsoft.XboxGamingOverlay_8wekyb3d8bbwe` for the current user (cached 10 minutes, unknown = try anyway). The watch
  polls `IsInputRedirected` and calls `OverlayWindowTools.ActivateSteam` (no synthetic input) after the bar closes.
- Hotkey: `VoiceHotkey`, a `RegisterHotKey` thread like the Dashboard's (id `0x4356`), parsed by
  `DashboardShortcutService.HotkeyParser`; reapplied when `micMuteHotkey` changes.
- Top bar: `main.py` injects `_topbar_mic_script` into Steam's CEF pages with the date badge's transport
  (`Runtime.evaluate` over the local DevTools port), on each change and every 20 s while muted.

### Stream mode

User guide, detection research (verified vs inferred) and Apollo findings: `docs/eternal/CORE-STREAM-MODE.md`.

- Rules: `CoreStreamMode.cs` (pure, `Source/CoreStreamMode.Tests`): sources (Steam Remote Play from the plugin with a
  90 s lifetime; Sunshine/Apollo from their log while `sunshine.exe` runs; SteamVR from `vrserver.exe`), the wake
  decision, and `StreamAudioPolicy` (default moved to Steam Streaming Speakers only for Steam Remote Play, otherwise
  the TV's HDMI endpoint muted; record written before any change, exact release, pending restores).
- The TV hold lives in `TvController` itself (`hold` delegate, outcome `StreamMode`), so every sending path is covered
  in one place: boot/wake (checked again before each input switch attempt), sleep/shutdown turn-off, the page's
  buttons and pairing. A hold that throws counts as held. `WakeTvForBootAsync` uses a probe of its own (no plugin yet)
  and waits up to 15 s when the PC went down mid-stream (`streamingAtSleep`); `OnResume` does the same with the full
  check. Health skips its TCP probe of the TV while held.
- `MarkIIIHost.Stream.cs` checks every 5 s from the Mark III loop and on demand (TV hold, endpoints, Health);
  `Notice()` and the Health alert path return early while Stream mode is on (alerts are not marked shown).
- Endpoints: `GET /stream/state`, `POST /stream/keep-tv-out`, `POST /stream/steam`. Settings and records:
  `stream-settings.json`, `stream-audio.json` in `%APPDATA%\GamingMode`, written only by the agent.
- Plugin: `src/streamMode.ts` (`SteamClient.RemotePlay.RegisterForDevicesChanges`, community-typed, undocumented by
  Valve), `src/StreamSection.tsx`, `src/streamReport.ts`; `main.py` `core_stream_*`.

## 8. Mark IV: Steam only

Core keeps only Steam. The Epic Games, GOG, Amazon Games, Xbox and Game Pass integrations are gone: the store host
(`Playhub.StoreHost`) and its CLIs, the store pages in the app and in Big Picture, the store launch modes of
`Playhub.GameSession` and the Epic protocol broker. What was removed, what stayed and why, the store shortcut clean-up
in Core Health, and how to bring a store back: [STEAM-ONLY.md](STEAM-ONLY.md).
