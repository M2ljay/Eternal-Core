# Steam only (Mark IV, branch `m4/steam-only`)

Vonn uses only Steam. Core keeps everything Steam needs and everything that is not tied to a store, and retires the
Epic Games, GOG, Amazon Games, Xbox and Game Pass integrations. Each store can come back on its own later: this page
lists exactly what went, so it can be restored from git history. **The last commit with everything is `3fa0ef0`
(Core 3.3.20)**; `git show 3fa0ef0:<path>` or `git checkout 3fa0ef0 -- <path>` brings any file below back.

In numbers: 38 projects (the store host and 37 test or check projects) and about 500 files removed; about 56,700
lines deleted (about 32,000 of them in the store host, its tests and the shared store contracts; the rest in the app's
store pages and imports, the Big Picture store UI and its tests, translations and the rebuilt bundle).

## Plan (written before anything was deleted)

The plan, committed first (`6879fff`), was: remove the store host and its CLIs, the shared store contracts, the store
pages and imports in the app, the store launch modes, the Big Picture store UI, the store installer payload and the
tests of all of these; keep executable-game imports (`Playhub.GameSession --game`), the Steam companion family, the
Xbox Game Bar, anti-cheat and launcher guards, `ShellIdentity`, the Plugin Store, the Steam Store theme and user data.
What follows is what was actually done.

## What was removed

### Projects

| Project | What it was |
| ------- | ----------- |
| `Source/Playhub.StoreHost` | `Playhub.StoreHost.exe`, the pipe server behind every store: accounts and sign-in (Epic, GOG, Amazon, Xbox), libraries, Game Pass catalog, download queue, installs and uninstalls (legendary, gogdl, nile, Windows managed installs), achievements, the Steam shortcut sync and its ownership file, the store-library launch broker. `Runtime/`: `legendary_windows_x64.exe` (17.7 MB), `gogdl_windows_x86_64.exe` (12.5 MB), `nile_windows_x86_64.exe` (12.4 MB), `StoreInstallControl.ps1`, notices, provenance and `CorrespondingSource/` (67 MB of source archives). `WriteStoreRuntimeManifest.ps1` pinned the CLIs at packaging time. |
| `Playhub.StoreHost.*.Tests` (13) and the other `Playhub.Store*.Tests` (17) | Store host, store UI, store artwork, store launches, store Steam sync tests |
| `Playhub.EpicAgentDispatch.Tests`, `Playhub.EpicProtocol.Tests` | The Epic protocol launch broker and `--epic` session |
| `Playhub.Gog.Tests` | The GOG import scan |
| `Playhub.XboxCatalog.Ui.Tests`, `Playhub.XboxSteamShortcut.Integration.Tests` | Game Pass catalog UI; Xbox, Epic and GOG import shortcuts against a real Steam layout |
| `Playhub.ImportCatalog.Tests` | The installed-catalog reconciliation used only by the Epic and GOG scans (it was one of the Windows-only Linux failures) |
| `UwpSessionIdentityChecks` | `GameSession --uwp` identity publication against the agent's UWP association |

### Shared code (`Source/Shared`)

`StoreInstalledGameModels.cs`, `StoreLibraryInstalledClient.cs`, `StoreLibraryLaunchRequest.cs`, `StoreLibraryModels.cs`,
`StoreLibrarySteamClient.cs`, `StoreLibraryUiClient.cs`, `StoreLibraryXboxAccountClient.cs`, `StoreLibraryXboxClient.cs`,
`StorePrivateLaunchClient.cs`, `StorePrivateLaunchModels.cs`, `StoreSignInLaunchRequest.cs`, `StoreSteamSyncModels.cs`,
`StoreXboxAccountModels.cs`, `StoreXboxCatalogModels.cs` and `EpicProtocolLaunchRequest.cs`.
`StoreGdkLaunchDefinition.cs` (the GDK `MicrosoftGame.config` reader) moved to `Source/Playhub.XboxSession/Runtime/`, its
only user.

### Desktop app (`Source/Playhub`)

- **Digital stores page:** `StoreLibrary/` (accounts page and controllers, sign-in windows and command, Xbox sign-in,
  Game Pass view, store library page and controller, installed-game controller, desktop copy, store game launcher,
  migration announcements and controller, authorization callback), `MainWindow.StoreLibrary.cs`,
  `MainWindow.StoreMigration.cs`, the navigation item `digital-stores`, its page header image
  `Assets/Welcome/Mascots/digital-stores-page-header.png`.
- **Activations:** `App.StoreLibrary.cs` (`--digital-stores`, `--store-install <store> <id>`), `--store-sign-in` in
  `App.xaml.cs`, and the Xbox launch forms `uwp-launch <AUMID> [args]` and a bare `<AUMID> [args]` (UWPHook style).
- **Import games:** the Xbox / Microsoft Store, Epic Games Store and GOG sections, `Services/EpicGamesService.cs`,
  `EpicInstalledItem.cs`, `EpicManifestPaths.cs`, `GogService.cs`, `UwpLauncher.cs`, `StoreLibraryArtworkCache.cs`,
  `StoreLibrarySteamBridge.cs`, `Importing/InstalledGameCatalogReconciliation.cs`, the UWP scan, UWPHook launcher
  lookup, known-app names and UWP icon copy in `UwpXboxService.cs`, the Epic and UWP launch options, the Epic fields
  and `PackageFamilyName` of `UwpGameEntry`, `Assets/ServiceLogos/` (Amazon, Epic, GOG, Xbox).
- **UWPHook:** `UWPHook/` (`UWPHook.exe`, `UWPHook-Setup.exe`, licence; 82.9 MB), `AppPaths.UwpHookPackage`, Core
  Repair's "UWPHook" step, the diagnostics line. The VDF parser and `UwpHookSteamManager` (a port of UWPHook's Steam
  shortcut code) stay for executable games, and so does the UWPHook credit.
- **Translations:** the 115 `StoreLibrary.*` keys, the 14 `GamePass.*` keys and the import texts that only the removed
  sections used, in all 12 `Assets/Localization/*.json`, and their entries in `LocalizationService.cs`.
- **Notices:** the Amazon icon, PlayniteExtensions GOG discovery, store download providers, Digital Stores achievements
  (Unifideck) and partner logo sections of `THIRD-PARTY-NOTICES.txt`.
- `Playhub.csproj`: the store links, the `BuildStoreLibraryHost` target that published the host into `StoreLibrary\`,
  the UWPHook content, and the store files copied as the Xbox helper's corresponding source.

### Game launches (`Source/Playhub.GameSession`)

The modes `--store-library <store> <id>`, `--epic ...`, `--uwp <AUMID> <exe> [args]`, `--gdk-proof` and
`--gdk-game-proof`, with `EpicProtocolBrokerClient`, `EpicProtocolCompanion`, `EpicProtocolSession`,
`EpicShortcutArguments`, `ExplorerProtocolDispatch`, `GdkLaunchProof`, `StoreLaunchEnvironment`,
`StoreLibraryGameLaunch`, `StoreOfficialEpicLaunch`, `StoreXboxUwpLaunch`, `UwpCompanionPreparation`,
`UwpIdentityPublication`, `UwpSession`, `UwpShortcutArguments`, `UwpStoreCompanionBinding`,
`WindowsEpicProtocolRuntime` and `XboxSessionClient`. The shell broker client lost the Xbox shell bootstrap (ensure,
direct-activation readiness and its ticket); the Win32 companion identity lost its Epic witness. `UwpSessionLog` is now
`GameSessionLog` (same file, `%LOCALAPPDATA%\Playhub\logs\game-session.log`).

### Gaming Mode agent

`EpicProtocolLaunchBroker.cs` (the endpoint the `--epic` session used to start a game through the Epic launcher's
protocol) and its mapping in `AgentHost.cs`; `Playhub.StoreHost` in the anti-cheat infrastructure-process list.

### Big Picture plugin (`Source/GamingModeDeckyPlugin`)

- `src/`: `StoreAchievementsRuntime.ts`, every `StoreDigital*.ts(x)` (page, state, dialogs, downloads, Game Pass,
  native page, navigation, locale and translations, Steam locale, styles, window, artwork, badges, the embedded Inter
  font, models), `StoreInstallLanguages.ts`, `storeCompletionNotifications.ts`, `completionNotifications.ts`,
  `storeDigitalPresentation.ts`, `storeDownloadActivity.ts`, `storeDownloadMenu.tsx`, `storeInstallRecents.tsx`,
  `storeLibraryLocale.ts`, `storeLibraryRuntime.ts`, `storeLibrarySteam.tsx`, `storeNativeImports.ts`,
  `storeSteamMigration.ts`. `StoreDigitalPortal.tsx` became `coreSteamMenu.tsx` (Core's Steam menu entries only) and
  `StoreDigitalMenuRegistry.ts` became `steamMenuRegistry.ts` (the shared Steam menu registry; not a store piece).
- Quick Access: the *Digital stores* entry (Core > store section) and the Control Center *Downloads* group.
- Backend: `store_library.py`, `store_sign_in.py`, `main.py`'s `open_store_sign_in`, `store_sign_in_state` and
  `store_library_request`, and their copies in the app's shipped plugin.
- Assets: `assets/store-*.png` (Amazon, Battle.net, digital, EA, Epic, GOG, Ubisoft, Xbox) with their notice, and
  `assets/fonts/InterVariable.woff2`, `OFL.txt`, `provenance.json` (Inter, used only by Digital stores); the Digital
  Stores sections of `THIRD-PARTY-NOTICES.md`.
- Tests: `completionNotifications`, `storeAchievements`, `storeDigital*` (21 files), `storeDownloadActivity`,
  `storeDownloadMenu`, `storeInstallRecents`, `storeSteamMigration`, `storeSteamOwnership`, `storeXboxAchievements`,
  `test_store_library_pipe.py`, `test_store_sign_in.py`.

### Setup and installer payload

- Setup: no silent UWPHook install any more (`InstallUWPHookSilently`, the *Installing UWPHook* text). The uninstaller
  keeps *Also uninstall UWPHook*, which removes the UWPHook app earlier versions installed in
  `%APPDATA%\Briano\UWPHook`.
- Payload: `StoreLibrary\` (the host with its own self-contained .NET runtime, legendary, gogdl, nile, notices,
  `store-runtime.json`, `source-provenance.json`, corresponding sources), `UWPHook\`, `Assets\ServiceLogos\`, the store
  bridge scripts of the shipped Decky plugin, the store files in `XboxSession\Shared\` and `XboxSession\Playhub.*\`.
- `build-update-preview.ps1`: the store runtime manifest step, the store entries in the required-payload and
  data-asset checks, the store host in the source manifest. No store SHA-256 pin lived in the script (the CLI pins were
  in the host's own manifest step), so no pin changed. It now refuses a release with any `StoreLibrary/`, `UWPHook/`,
  `Assets/ServiceLogos/`, store bridge script or store CLI entry.
- **Size:** the CI installer artifact went from 698.0 MB (3.3.20 on `m4/health-safety`, run of 2026-12-03) to
  507.2 MB on this branch (run 47092329966): about 191 MB smaller. On disk after install about 270 MB less (estimate:
  store runtime 112 MB, UWPHook 83 MB, the host's self-contained .NET runtime about 70 MB, images, font and bundle
  about 5 MB).

### On an installed PC

The 3.3 setup and update path is kept for the step from 3.3: the new setup still asks a running
`Playhub.StoreHost.exe` to checkpoint and exit (as before), then deletes `<install>\StoreLibrary` and
`<install>\UWPHook` (program files only; `PlayhubSetup/RetiredStoreLibrary.cs`, formerly `StoreLibraryUpdate.cs`).

**Not deleted (user data):** `%LOCALAPPDATA%\Playhub\StoreLibrary\` keeps the encrypted store tokens, account state,
library and download history (`library.json`, `library-account.json`, `queue-v1.json`, `xbox-catalog-v1.json`,
`xbox-gamepass-requests-v1.json`, `xbox-owned-products-v1.json` and the CLIs' own `auth.json` / `user.json` style files
under it) and the Steam shortcut ownership file `steam-library-v1.json`. Games the stores installed stay installed.
The plugin's `localStorage` keys `playhub.store-completions.v*`, `playhub.store.achievements.v*`,
`playhub.store.install-recents.v1:*`, `playhub.store-library.*` stay in Steam's CEF storage, unused. No app setting in
`settings.json` belonged to the stores.

## Existing store shortcuts: Core Health

Shortcuts Core created for store games start `<install>\Playhub.GameSession.exe --store-library ...`, which no longer
exists. While the ownership file lists any, Core Health shows **Store shortcuts: Not working: N** with
**Remove store shortcuts**. After the user confirms in Quick Access, the agent copies the ownership file to
`steam-library-v1.json.before-cleanup-<stamp>`, Big Picture removes only the listed shortcuts that Steam still shows
exactly as Core made them (app ID, target, launch options, start folder), and the agent drops those from the file.
Details: [CORE-HEALTH.md](CORE-HEALTH.md#store-shortcuts-mark-iv). Code: agent `StoreShortcutCleanup.cs`,
`MarkIIIHost.Health.cs`; plugin `src/storeShortcutCleanup.ts`, `HealthSection.tsx`, `healthReport.ts`, `main.py`.

## What stayed, and why

- **`Playhub.GameSession.exe --game`**: every executable game added from Import games launches through it; the agent's
  owned Win32 route, Big Picture's QAM fix after a non-Steam game (upstream #22) and the game exit watch depend on it.
- **`UwpXboxService`, `XboxSteamShortcut`, `UwpHookSteamManager`, the VDF parser**: they now only write
  `--game` shortcuts and artwork for executable games, and refuse anything else. Names kept to avoid churn.
- **The Steam companion family**: `Playhub.XboxSession` (shipped as `Playhub.XboxSession.exe`, GPL-3.0, with its
  corresponding source), the agent's UWP session association, Xbox shell broker (its token guards every session
  endpoint), companion overlay and native overlay endpoints, the private-candidate trial switches in
  `build-update-preview.ps1`, the plugin's `xboxCompanionOverlay.ts`, `steamOwnedLaunchDispatcher.ts`,
  `controlledQamIntegration.ts` and main.py's `*_xbox_*` / `session/uwp` relays. They are threaded through focus,
  curtain, HUD, audio and QAM code every game uses, and the companion sidecars also serve Win32 games. Only their links
  to removed store code were cut. With the store pieces gone their Xbox (UWP/GDK) and Epic branches can no longer be
  reached in an ordinary build.
- **Epic proof types** `Shared/EpicLaunchCatalog.cs`, `EpicLaunchWindows.cs`, `EpicLaunchPayload.cs` and their tests
  (`Playhub.EpicChain.Tests`, `Playhub.EpicPayload.Tests`, `Playhub.EpicAssociation.Tests`): the companion family's
  owned-route and sidecar code still types the (now never produced) Epic launch witness.
- **Xbox Game Bar** (Core Voice's party button, `WindowsXboxGameBar`, `LegacyXboxGameBarWatcher`, `xbox-gamebar.ps1`),
  controller and device branding (Xbox pads, the agent's logos), **anti-cheat lists** (Easy Anti-Cheat EOS and others),
  **launcher guards** (Epic, EA, Ubisoft, Battle.net launcher pop-ups, updates and auto-close in the console guards and
  game exit; since 3.4.1 auto-close covers only launchers a Steam game starts (EA app, Ubisoft Connect, Rockstar,
  Battle.net, Epic), shows a switch only for an installed one and no longer lists GOG Galaxy or Amazon Games:
  CONSOLE-GUARDS.md, "Store launchers after a game"), the Home screen's not-a-game name list: they are about Windows, controllers or
  protecting Steam games, not store integrations.
- **`ShellIdentity`**, the Plugin Store and its catalogue (third-party Decky plugins; no catalogue entry was a Core store
  feature), the Steam Store theme (`coreStoreTheme.ts`, `store_theme.py`).

## Follow-ups

1. **Retire the Steam companion family**, if it is not wanted for Win32 games either: `Playhub.XboxSession` (and its
   GPL source payload), `UwpSteamSessionAssociation`, `UwpFrameWindow`, the Xbox shell broker and bootstrap,
   `XboxCompanionOverlaySession*`, `XboxProfileForegroundService`, the native overlay endpoints, the Epic proof types
   and their tests, the plugin's companion overlay and the private-candidate switches. Needs a Windows build and a TV
   test of the QAM, focus, curtain and HUD paths.
2. **Desktop-imported Xbox and Epic shortcuts** (`Playhub.GameSession.exe --uwp ...`, `--epic ...`, or UWPHook
   shortcuts) are not in the ownership file and are not cleaned up. Core Health could list them from `shortcuts.vdf`
   (read-only) and remove them through Big Picture the same way.
3. **Store data on disk**: offer to delete `%LOCALAPPDATA%\Playhub\StoreLibrary` (store tokens included) after a second
   confirmation, and the plugin's leftover `localStorage` keys.
4. **Draft shortcuts**: a store shortcut Steam created but the host never acknowledged (a `requests[].claims[]`
   `createdAppId` without an `owned` entry) is not listed; it would need its target read from Steam before removal.
5. Rename `UwpXboxService`, `XboxSteamShortcut` and `UwpHookSteamManager` to names that say "executable games".
6. Orphaned Xbox-era translations that predate this change (Steam Controller Access, Xbox controller profiles) remain
   in `LocalizationService.cs`.

## How to bring a store back

1. Restore the host and contracts from `3fa0ef0`: `Source/Playhub.StoreHost`, the `Source/Shared/Store*.cs` files above,
   `Source/Shared/EpicProtocolLaunchRequest.cs`, and the matching test projects.
2. Restore the app's `StoreLibrary/`, `MainWindow.StoreLibrary.cs`, `MainWindow.StoreMigration.cs`,
   `App.StoreLibrary.cs`, the store services, `Playhub.csproj`'s `BuildStoreLibraryHost` target and links, and the
   `StoreLibrary.*` translations (`git diff 3fa0ef0 HEAD -- Source/Playhub/Assets/Localization` shows them).
3. Restore the GameSession mode for that store (`--store-library` for all, `--epic` for Epic, `--uwp`/`--gdk-*` for
   Xbox) and, for Epic, the agent's `EpicProtocolLaunchBroker`.
4. Restore the plugin's `StoreDigital*` / `store*` modules, `store_library.py`, `store_sign_in.py`, the main.py relays
   and the `index.tsx` hooks; rebuild the bundle.
5. Undo the store refusal and restore the store steps in `build-update-preview.ps1` and `RetiredStoreLibrary.cs`.
   A store can be limited to itself by keeping the others out of `StoreKind` and the host's provider list.
