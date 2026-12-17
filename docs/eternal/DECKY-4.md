# Decky 4 and the new Steam client

> **Mark IV:** Core now bundles Eternal-Gauntlet, both lines (3.x for webpack Steam, 4.x for the ES-module client),
> built from source at pinned commits, with upstream 3.3.1 kept only as the fallback. See [GAUNTLET.md](GAUNTLET.md);
> the "official 4.0.0" plan below is superseded by it where they differ.

## Why this matters

- Stable Steam (2026) builds its UI with webpack. Decky Loader 3.x, which Core bundles
  (`Source/Playhub/Assets/DeckyRuntime/Official-3.3.1/`, `BundledDeckyWindowsRelease.cs`), finds React through
  `window.webpackChunksteamui`.
- The Steam beta of 18–21 November 2026 loads its UI as ES modules and renamed nearly all CSS classes. Decky 3.x
  does not load there.
- Decky 4.0.0-pre1 (pre-release only) loads on that beta, but not on today's stable Steam.

So the Decky generation must match the Steam client. There is one compatibility rule, `DeckySteamPairing.Judge`
(`Source/Shared/DeckySteamPairing.cs`): the client kind a Decky supports against the kind a Steam client is, with
"can't tell" when either is unknown. Which kind a Decky version supports comes from the shipped file
`Source/Shared/SteamCompatibility.json`, with `RequiredClient` (3.x webpack, 4.x and later ES modules) as the
built-in fallback.

To tell the clients apart, `SteamClientKindProbe` asks the running Steam over the CEF debug port Core already
enables: `GET http://127.0.0.1:8080/json`, the `SharedJSContext` page, one `Runtime.evaluate` of
`typeof window.webpackChunksteamui`. `"object"` means webpack and `"undefined"` means ES modules. Any failure gives
`Unknown` with a reason for the log, and it never throws.

## What Core does now (Decky 3.3.1 bundled, no Decky 4)

| Piece | Behaviour |
| ----- | --------- |
| Steam updates (agent, [STEAM-UPDATES.md](STEAM-UPDATES.md)) | Each pending Steam version soaks 10 days. Then the release gate checks it against `SteamCompatibility.json` and the probe. Anything the file does not know, including every client built after 1 November 2026, is "can't tell": the update is postponed and Core Health says so. A real update gets a backup, a smoke test and an automatic rollback. |
| Decky install guard (`DeckyInstallerService` → `DeckyWindowsReleaseClient.RequireSteamPairing`) | Covers Install, Update, a selected release and Core Repair's "Update Decky" (`CoreRepairDeckyCommand`). Before anything is downloaded or stopped, it refuses 4.x on webpack Steam and 3.x on ES-module Steam, and shows a translated reason. If the probe gives `Unknown`, the install goes ahead as before, with a `Diag` line saying so. |
| Core's Big Picture plugin (`Source/GamingModeDeckyPlugin`) | `src/decky.ts` hands every file a `DFL` whose `findModuleExport`, `findModuleByExport`, `findModule` and `findModuleChild` fall back to `findVar`, `findModuleScopeByVar`, `findScope` and module scopes when the running loader offers them (Decky 4), as Decky-Metadata v0.6.7 does (`src/steamModules.ts`, tested in `tests/steamModules.test.mjs`). `[class*="X"]` selectors in the stylesheets are rewritten to `:is([class*="X"], .hashed…)` from Steam's class map, through the optional `DFL.coreClassSelectors`. The Starfield screensaver's minified export names (`b3`, `rV`) also get lookups by what the objects do. Every lookup fails soft: if nothing is found, the feature stays off. The plugin stays built against `@decky/ui` 4, because version 5 alone hard-codes the class names of one Steam build (11255874) and breaks stable Steam. Every lookup is now converted; see "Core's plugin on both loaders" below. |

## What Decky 4 changes for plugins

Read from upstream's code (`decky-loader` `main` at `v4.0.0-pre1`, #1019) and `@decky/ui` 5.0.2. The full notes are
in Eternal-Gauntlet's `ETERNAL.md` (the fork's local repository; it is not on GitHub yet).

- **No webpack at all.** Decky 4 `import()`s every `script[type=module]` Steam loads and keeps two maps: `modules`
  (each file's exports) and `moduleScopes` (each file's top-level variables, read from V8 over CDP by the backend's
  `instrumentation/resolve_scope` route). Most of Steam's internals are variables, not exports.
- **Finders.** `findModule`, `findModuleExport` and `findModuleByExport` search exports, as before. New: `findVar`,
  `findModuleScopeByVar` and `findScope` search variables. `findModuleChild` and `findAllModules` are deprecated:
  each call logs a warning with a stack, and they are due to be removed. Export and variable names are minified per
  Steam build, so match by behaviour, never by name (`b3`, `rV`, `_H` are webpack-build names).
- **Classes.** Class strings are hashed. `classMap` is built from module-scope objects whose values are all strings,
  keyed by the original class name. `@decky/ui` 5's named class exports (`quickAccessMenuClasses`...) come from data
  generated per Steam build (`window.CLSTAMP`): on a build it does not know, they are empty.
- **Unchanged for plugins:** `definePlugin` (title, icon, content), `routerHook.addRoute`/`addPatch`, `toaster`,
  `callable`/`call`, events, the Python side, and the `SP_REACT`/`SP_JSX`/`DFL` globals. The router is patched for
  Gamepad UI only, after the lock screen. The QAM renderers are found by scope. A Steam Frame VR dashboard button is
  new (Decky's own). Decky 4 connects to its backend before Steam finishes starting, so backend calls can come
  earlier.

## Decky 4.0.0 (stable) for plugins: what changed since 4.0.0-pre1

3.5.8 bundles Gauntlet `4.0.0+eternal.7` (upstream v4.0.0, commit `374ac9b`, the same as v4.0.0-pre2) because stable
Steam moved to the ES-module client with 1797451042 (Vonn, 17 December 2026). Read from upstream's diff
`v4.0.0-pre1..v4.0.0` in Eternal-Gauntlet's frontend:

- **Tabs patching API** (upstream `9c5801d`). `TabsHook` no longer has a public `tabs` array or a
  `render(existingTabs, visible)` method that plugins can wrap: the tabs live in a private `DeckyQAMState`, and the QAM
  renderer's patch wraps Steam's tree in a context provider and a component (`DeckyQAMWrapper`, bound once at start),
  which adds Decky's tabs while it renders. New public methods: `add`, `removeById` (as before), `addPatch(tab, patch)` and
  `removePatch` (a patch maps one tab's `{ key, title, tab, panel }`). `@decky/api` 1.2.0 asks for loader API version 3,
  which hands the plugin `tabsHook`; versions 1 and 2 keep working.
- **`@decky/ui` 5.0.4** (from 5.0.2) is the `DFL` global the loader provides; Core's plugin still builds against 4.x and
  uses the loader's at run time.
- The `event X has no listeners` warning is gone (no behaviour change).

What that means here:

- **Core's Quick Access tabs (Core, Jarvis, Home).** `qam.ts` `installStandaloneQam` wraps `tabsHook.render` and reads
  `tabsHook.tabs`, so on 4.0.0 it refuses the hook and Core's tabs would be missing. 3.5.8 adds `installDecky4Qam`: on a
  hook without a `tabs` array it registers Core's tabs through `add`/`removeById` (Core's visibility setting adds and
  removes Core's tab, in Core's order). Lost on 4.0.0 until a port to `addPatch`: Core's tab first on the rail (they follow
  Steam's and Decky's own), the layout runtime's plugin shortcuts, and hiding Decky's own tab (it stays, so the plugins
  are reachable). Tests: `tests/qam.test.mjs` ("Decky 4.0 ..."). Not checked on a PC.
- **Still on the old shape, soft:** `deckyNativeTabPreference.ts` and `onboardingIntegration.tsx` read `tabsHook.tabs` for
  the Shortcuts bridge's tab ids (no array: Core's own ids, as without Shortcuts); `deckyHostStandalone.ts` and
  `qamLayoutRuntime.ts` are only reached through the Decky 3 wrapper; `deckyHostProjection.tsx` patches the QAM renderer
  itself and reads the tabs in Steam's tree, where Decky 4.0.0 adds its own tabs one component later, so the Decky tab
  projection may not find Decky's tab views (it reports a projection fault and leaves the native tab). To check on a PC.
- **The forks** (not in this tree): any plugin that reads `tabsHook.tabs`, wraps `tabsHook.render`, or walks the QAM
  tree for Decky's tab objects breaks the same way on 4.0.0; plugins that only `definePlugin` a QAM panel, `routerHook`,
  `callable` and `toaster` are unaffected by these changes. The Collector, Awesome Mix, Forge, Assemble and Armory are
  to be grepped for `tabsHook`, `__TABS_HOOK_INSTANCE`, `findModuleChild` and minified export names before Vonn's PC moves.

## Core's plugin on both loaders

Every Steam lookup in `Source/GamingModeDeckyPlugin` and the route it takes on each loader. "Soft" means what the
user sees when the lookup finds nothing.

| Lookup | Decky 3 (webpack) | Decky 4 (ES modules) | Soft | Tests |
| --- | --- | --- | --- | --- |
| `DFL.findModule` / `findModuleExport` / `findModuleByExport` (all files, through `src/decky.ts`) | the loader's export search | exports, then `findScope` / `findVar` / `findModuleScopeByVar` | feature off | `steamModules.test.mjs` |
| `DFL.findModuleChild` (Home's collection routes, haptics, game page; the store pages that also used it are retired, STEAM-ONLY.md) | the loader's `findModuleChild` | `DFL.modules` walked directly (no deprecated call), then module scopes | feature off | `decky4Lookups.test.mjs` |
| `[class*=]` in stylesheets (Control Center, Plugin Store, Dashboard, lossless profiles, Quick Settings, **Jarvis**) | as written (readable names) | `:is([class*=X], .hashed...)` from `DFL.classMap` (`coreClassSelectors`) | rule does not apply | `steamModules.test.mjs`, `decky4Lookups.test.mjs` |
| Onboarding signals (`onboardingAnchors.ts`: `Startup`, `GuidedTour`) | as written | rewritten through `classSelectors.ts` (set by `index.tsx`) | onboarding waits for the next relevant mutation | `decky4Lookups.test.mjs` |
| Steam updater guard's dropdown (`coreSteamSettingsGuard.ts`: `DropDown`) | as written | rewritten through `classSelectors.ts`; `[role]`, `select` and `.DialogDropDown` also count | beta picker row not hidden | `decky4Lookups.test.mjs` |
| Top-bar clock (`main.py` `_TOPBAR_FIND_CLOCK_JS`, date and microphone runtimes) | stable's hashed class, `#header [class*=Clock]` | the same selectors mapped through a `DFL.classMap` reachable from the page (its window, opener or top); then the header's H:MM text; with no `#header`, an H:MM node in the window's top-right band | no date / mic mark | `decky4Lookups.test.mjs`, `coreTopbarClock.test.mjs`, `topbarDateLifecycle.test.mjs` |
| Starfield screensaver's clock copy (`circlesScreensaver.ts`) | stable's hashed class | `[data-core-clock]`, the mark the top-bar runtime puts on the clock it found | screensaver without the clock | `decky4Lookups.test.mjs` |
| Starfield screensaver's stores (`b3`, `rV`) | the minified names | by what the objects do | Starfield not registered | `steamModules.test.mjs` |
| Class maps for Core UI (`coreUiStyles.ts`, swipe typing) | `findClassModule` / `classMap` | the same, then `findVar` | rule does not apply | `coreUi.test.mjs`, `coreUiSnapshot.test.mjs` |
| Onboarding glyphs (`onboardingNative.tsx`) | `findModuleExport` by source, then the webpack factory pass | `findModuleExport` by source (with `findVar`); the chord glyph module is only found by webpack names (`_H`, `yD`, `UT`) | text hint instead of the chord glyph | (none on Decky 4) |

Not bundler questions, so unchanged and still to watch on the new client:

- **React internals:** `__reactContainer$`/`__reactFiber$` keys, fiber `return`/`stateNode`/`memoizedProps`, element
  `_owner` (losslessProfiles' app ID, which React 19 production builds leave null). They belong to React's version,
  not to webpack. If the beta moves React, these move with it.
- **Steam's global class names** (`.DialogButton`, `.DialogControlsSection`, `.DialogDropDown`,
  `.gamepaddialog_Field`): readable names Steam adds beside its module classes. Whether the ES-module client keeps
  them is unknown.
- **`@decky/ui` components** imported directly (`DialogButton`, `DropdownItem`, `SliderField`, `Router`,
  `fakeRenderComponent`...): every one exists in 5.0.2, and the running loader provides them, so they work as well
  as Decky 4 makes them work.

The user's forks (Eternal-Mix, Eternal-Collector, Forge, Eternal-Assemble) live in their own repositories and are
not part of this tree. To port one, copy `src/steamModules.ts` (and `src/classSelectors.ts` for pure modules), import
the library through one wrapper as `src/decky.ts` does, replace `findModuleChild` and minified export names with
behaviour lookups, run every `[class*=]` through `coreClassSelectors`, and add a webpack and an ES-module fixture per
lookup (`tests/decky4Lookups.test.mjs` is the template).

## The day Decky 4.0 ships as stable

### Checklist

Plugins (before anything else):

- [x] Core's plugin: every lookup goes through the dual-loader helpers and fails soft (table above).
- [x] Tests: each converted lookup against a webpack-shaped and an ES-module-shaped fixture.
- [ ] The forks: Eternal-Mix, Eternal-Collector, Forge (decky-nexus), Eternal-Assemble ported as described above.
- [ ] Live, Steam beta + Decky 4: the checks in "Checks on the PC" below, with the browser console open for Decky's
      `findModuleChild is deprecated` warnings (there should be none from Core).
- [ ] Live, stable Steam + Decky 3: the same checks; nothing visible changes.
- [ ] Decide what to do about the onboarding chord glyph on the new client (by-behaviour lookup, or keep the text).

Loader (Eternal-Gauntlet):

- [x] Merge the stable `v4.0.0` tag into `eternal/main`; the reconnect tests and the Windows flag test pass
      (`1cacecd`, `4.0.0+eternal.7`, pinned in 3.5.8).
- [ ] Confirm the release carries `PluginLoader-win.exe` and `PluginLoader-win-noconsole.exe`, and that the console one
      opens a console (upstream's `bool("0")` bug; fixed on `eternal/main`).
- [x] Choose: ship upstream's official 4.0.0 (the plan below) or an Eternal-Gauntlet build. Chosen: Gauntlet
      (GAUNTLET.md); upstream 4.0.0 is not bundled, it is reached online only (GAUNTLET.md, "Fallback").

Core: the release order below.

### Release order

1. **Plugins first.** Release Core's Big Picture plugin and the user's forks (Eternal-Mix, Eternal-Collector,
   Forge (decky-nexus), Eternal-Assemble) with lookups that work on both loaders. Check each one on the beta client
   with Decky 4 and on stable with Decky 3.
2. **Core with Decky 4 bundled and a `SteamCompatibility.json` entry.** In the same release:
   - `bundledDecky: "4.0.0"` and an exact `"4.0.0": "modules"` entry;
   - a `steamClients` range with `"client": "modules"` that covers the ES-module client versions that were checked on
     a real PC (the build numbers from `Steam\package\steam_client_win64.manifest`), and a `webpack` range for every
     webpack client that was checked.
   The install guard keeps Decky 3 on webpack PCs (see "Keep both Decky packages").
3. **Then the gate opens.** On a PC with Decky 4 installed, a pending ES-module client is now `ok`. Each version
   still soaks 10 days, updates on an update night and gets the smoke test and rollback. A PC still on Decky 3
   keeps getting `pending-unsupported` until Decky 4 is installed (Core Repair's "Update Decky", or the agent, see
   below).

### Files, hashes and constants to change

- `Source/Playhub/Assets/DeckyRuntime/Official-4.0.0/`: the unmodified official release (`PluginLoader.exe`,
  `PluginLoader_noconsole.exe`, `LICENSE`, `NOTICE.txt`, `SOURCE.json`, `release-metadata.json`,
  `PACKAGE-MANIFEST.json`, `sources/Decky-v4.0.0-Source.zip`). Remember the CRLF rule for pinned text files and the
  LF exception for `LICENSE` in `.gitattributes` (copy that line for the new folder).
- `Source/Playhub/Services/BundledDeckyWindowsRelease.cs`: `UpstreamTag`, `BuildVersion`, `RelativeRoot`,
  `SourceName`, `SourceDigest`, `ConsoleDigest`, `BackgroundDigest`, the three sizes (`466_542`, `15_631_955`,
  `15_632_613`, each used twice), `UpstreamVersion` and the release date (`2026-10-27 04:26:19Z`). Decide what to do
  with the retired-pair digests. 3.3.1 becomes the webpack fallback, not the offline default.
- `Source/Shared/SteamCompatibility.json`: as in step 2 of the release order. `MarkIII.Tests` fails if
  `bundledDecky` differs from `BuildVersion`, or if a `decky` entry disagrees with `RequiredClient`.
- `Source/Playhub/Playhub.csproj`: the `Content Remove`/`Content Include` lines for
  `Assets\DeckyRuntime\Official-3.3.1` (lines 77–79).
- `Source/PlayhubSetup/build-update-preview.ps1`:
  - `Get-OfficialDeckyFiles`: the folder, the SHA-256 of `PACKAGE-MANIFEST.json`
    (`9a0cf680ce61631a2d5dc711e34d77dcfd179ac7a385874679d443067a4b4ec7` today), the `version`/`upstreamTag` check
    (`3.3.1`/`v3.3.1`) and the file count of 7;
  - the two `PluginLoader*.exe` paths around line 576;
  - `$officialDeckyRoot` and the `Assets/DeckyRuntime/Official-3.3.1/` prefix around line 753.
- Tests: `Playhub.BundledDecky.Tests` (`GetAsync("v3.3.1")`, sizes and digests), `Playhub.DeckyRepair.Tests` (tags
  in its fake release lists) and `MarkIII.Tests/DeckyTransitionTests.cs` (the shipped file's expectations: today it
  asserts the bundled Decky is for webpack Steam and that a client built after the cut-off is "can't tell").
- **Keep both Decky packages for one Mark.** A Core that bundles only Decky 4 cannot reinstall Decky on a PC whose
  Steam is still webpack. Offer 4.x when the probe says ES modules and 3.3.1 when it says webpack.
- Agent: after a Steam update moves the PC to the ES-module client, run "update-decky", so the swap from Decky 3 to 4
  does not wait for the user to open Core Repair. Done: since Mark IV the line check swaps after any client change, and
  since 3.5.8 the Steam update job swaps Decky itself, before its smoke test ([STEAM-UPDATES.md](STEAM-UPDATES.md), "The
  Decky swap").
- Plugin: once every PC is on Decky 4, the webpack-only branches (the chunk read in `onboardingNative.tsx`, the
  `b3`/`rV` lookups, the `_1HhLUvHH6BZLIOyOE80TVh` clock class, `findModuleChild`'s Decky 3 path) can go. Keep the
  fallbacks until then.

### Known gap: Install with a 4.x "latest" on webpack Steam

`DeckyWindowsReleaseClient.GetAsync(null)` takes GitHub's latest stable release. Once that is 4.0, Install or Update
on a webpack Steam is refused, with a reason, and nothing changes. That is safe but unhelpful. When Decky 4 is
bundled, choose the newest release that matches the probed client instead: `ListCompatibleAsync` already lists them
in order.

## If Steam stable updates first

This covers Valve shipping the ES-module client to stable before Core bundles Decky 4.

- **Blocked PCs:** the new version soaks, then the gate says "can't tell" (its build is after the cut-off) and the
  update is postponed every night. Core Health shows "Steam update: Postponed", amber after 21 days past the soak.
  Nothing breaks. If the maintainer confirms the version is ES modules and ships a file saying so, the reason becomes
  `pending-unsupported`.
- **"Update Steam now" anyway:** one confirmation for "can't tell", two for "known incompatible". The smoke test then
  sees Decky's plugins missing and rolls back to the backup. The notice names the failed check, and Core waits for a
  new compatibility file, Decky or Steam version before trying again by itself.
- **Steam updated by itself** (`steam.cfg` not honoured on the 64-bit client): the version watch runs the same smoke
  test and rolls back to the newest backup. Without a backup (Steam updated outside Core's job before any backup
  existed), Core reports it, Core Repair says there is no backup, and restoring an older client by hand is the only
  way back. Installing Decky 4.0-pre is refused while Steam is webpack and allowed on the new client; there it is the
  user's own choice, outside Core's supported path.
- **Hold switched off:** Steam updates itself as usual and the plugins break. The Decky health notice and Core Repair
  (Roll back Steam) are the way back.
- Release Core with Decky 4 and the new file entry as soon as 4.0 is stable.

## Checks on the PC (not runnable on Linux)

- Steam stable, Decky 3.3.1: Install/Update Decky works, and the `Diag` log shows `Steam client Webpack (typeof
  window.webpackChunksteamui = object)`.
- Steam closed: Install Decky works, and the `Diag` log shows that the client could not be checked.
- Selecting a 4.x release on stable is refused with the translated reason. This needs a stable 4.x tag; until then,
  check the message with a test build.
- Steam beta (ES modules): Install Decky 3.3.1 is refused with the second reason.
- Steam updates: the checks at the end of [STEAM-UPDATES.md](STEAM-UPDATES.md).
- Big Picture on stable with Decky 3: QAM Core tab, Control Center, Dashboard, Plugin Store, Starfield screensaver,
  onboarding glyphs and lossless profiles look and work as before. No visible change is expected.
- Big Picture on the beta with Decky 4 (only a live run can confirm these):
  - the top bar shows Core's date and the muted-microphone mark next to Steam's clock. Check whether `window.DFL` is
    reachable from the Big Picture page (`window.DFL`, `window.opener.DFL` or `window.top.DFL` in its console); if
    none is, the clock is found by `#header`'s H:MM text, or by the top-right band if `#header` is gone;
  - the Starfield screensaver copies the clock (it needs the top bar's `data-core-clock` mark);
  - onboarding shows after Steam's startup movie and guided tour, not over them;
  - Settings > System hides Steam's client beta picker while Core UI is on;
  - Jarvis's field and Send button sit on one row;
  - Home's collection routes, the game page and navigation haptics work (all through `findModuleChild`), and the
    console shows no `findModuleChild is deprecated` warning from Core;
  - the onboarding hint for Quick Access shows Steam's chord glyph or, expected for now, a text hint;
  - whether Steam's global class names (`.DialogButton`, `.DialogControlsSection`, `.DialogDropDown`) still exist.
