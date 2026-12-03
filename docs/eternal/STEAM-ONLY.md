# Steam only (Mark IV, branch `m4/steam-only`)

Vonn uses only Steam. Core keeps everything Steam needs and everything that is not tied to a store, and retires the
Epic Games, GOG, Amazon Games, Xbox and Game Pass integrations. Each store can come back on its own later: this page
lists exactly what went, so it can be restored from git history (the last commit with everything is `3fa0ef0`, Core
3.3.20).

## Plan (written before anything was deleted)

### Remove

| Area | What | Why it is store-only |
| ---- | ---- | -------------------- |
| Store host | `Source/Playhub.StoreHost` (the `Playhub.StoreHost.exe` pipe server: accounts, libraries, downloads, installs, uninstalls, achievements, Steam shortcut sync for Epic, GOG, Amazon, Xbox and Game Pass) with `Runtime/` (legendary, gogdl, nile, their notices and corresponding sources, `StoreInstallControl.ps1`) | Exists only for the stores |
| Shared store contracts | `Source/Shared/Store*.cs` (models and clients for the host's pipe, sign-in and private launch requests) and `Source/Shared/Epic*.cs` (Epic launch catalog, payload, protocol request, window proofs) | Used only by the host, the store UI, the store launch modes and the Epic launch proofs |
| Desktop app | Digital stores page (`StoreLibrary/`: accounts, sign-in windows, Xbox sign-in, Game Pass view, store library page, migration announcements), `MainWindow.StoreLibrary.cs`, `MainWindow.StoreMigration.cs`, `App.StoreLibrary.cs` (the `--digital-stores` activation), `Services/StoreLibrary*.cs`, the Xbox, Epic and GOG sections of the import page with `EpicGamesService`, `EpicInstalledItem`, `EpicManifestPaths`, `GogService`, `UwpLauncher`, the UWP scan in `UwpXboxService`, UWPHook (`UWPHook/`, 80 MB), the service logos and the `StoreLibrary.*` texts in the 12 languages | Store pages and store imports |
| Game launches | The store modes of `Playhub.GameSession.exe`: `--store-library`, `--epic`, `--uwp`, `--gdk-proof`, `--gdk-game-proof` and their files | Launch store and Xbox games only |
| Gaming Mode agent | `EpicProtocolLaunchBroker` (the Epic protocol hand-off endpoint) and the Epic launch provenance in the owned Win32 route | Epic launches only |
| Big Picture plugin | The Digital stores page and route, the store library runtime (shortcut sync, downloads, achievements, completion notices, install recents, migration, native imports), `store_library.py`, `store_sign_in.py`, the store-library RPCs in `main.py`, the *Digital stores* entry in Quick Access > Core, the downloads entry in Control Center | Store UI only |
| Installer | The `StoreLibrary\` payload (host, its .NET runtime, legendary, gogdl, nile, sources), UWPHook and its silent install, the store runtime manifest step, the store pins in `build-update-preview.ps1` | Store payload |
| Tests | The `Playhub.Store*`, `Playhub.StoreHost.*`, `Playhub.Epic*`, `Playhub.Gog.Tests`, `Playhub.XboxCatalog.Ui.Tests`, `Playhub.XboxSteamShortcut.Integration.Tests` projects and the plugin's `storeDigital*`, `storeLibrary*`, `store*` and Epic route tests | Test removed code |

### Keep (shared or not store-specific)

- **`Playhub.GameSession.exe --game`.** The import page's *executable games* (any `.exe` added to Steam) launch through
  it; the agent's owned Win32 route, Big Picture's QAM fix after a non-Steam game (upstream #22) and the game exit
  watch depend on it. Only its store modes go.
- **`UwpXboxService` without its Xbox scan**, `XboxSteamShortcut`, `UwpHookSteamManager` and the vendored VDF parser:
  they write the Steam shortcuts and artwork for executable games. Names stay for now (renaming is churn); a follow-up
  can rename them.
- **The Steam companion family**: `Playhub.XboxSession` (the private-candidate Steam companion sidecars, native HUD,
  curtain and input-fence sources, also used for Win32 games), the agent's UWP session association, Xbox shell broker
  (the token every session endpoint uses), companion overlay and native overlay endpoints, and the plugin's
  `xboxCompanionOverlay.ts`, `steamOwnedLaunchDispatcher.ts` and `controlledQamIntegration.ts`. They are threaded
  through focus, curtain, HUD, audio and QAM code that every game uses; removing them needs a Windows build and a TV
  test. Only their links to the deleted store code are cut. Follow-up.
- **Xbox Game Bar** (Core Voice's party button, `WindowsXboxGameBar`, `LegacyXboxGameBarWatcher`,
  `xbox-gamebar.ps1`): Windows' overlay, not a store.
- **Anti-cheat lists** (Easy Anti-Cheat EOS and others), **launcher guards** (Epic, EA and Ubisoft launcher pop-ups and
  updates in the console guards, `GameExit`'s launcher closing): they protect Steam games and the TV from launchers.
- **`ShellIdentity`**, the Plugin Store (Decky plugins; its catalogue lists third-party plugins whose descriptions
  mention Xbox controllers or stores), the Steam Store theme (`coreStoreTheme.ts`, `store_theme.py`) and the shared
  Steam menu registry (`StoreDigitalMenuRegistry.ts`, which is renamed because it is not a store piece).
- **User data.** Nothing under `%LOCALAPPDATA%\Playhub\StoreLibrary` (accounts, encrypted store tokens, history,
  `steam-library-v1.json`) is deleted.

### Existing store shortcuts

Shortcuts that Core created for store games (`<install>\Playhub.GameSession.exe --store-library ...`, recorded in
`%LOCALAPPDATA%\Playhub\StoreLibrary\steam-library-v1.json`) stop working. Core Health gets a row, *N store shortcuts
no longer work*, with a clean-up that runs only after a confirmation in Quick Access: Big Picture removes exactly the
shortcuts the ownership file lists (and only while Steam still shows them as Core made them), after the agent has
backed up the ownership file.
