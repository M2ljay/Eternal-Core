# Eternal Core (Playhub fork)

Fork of Playhub v3.0.0 (`2f60fb0`). Fork docs: `docs/eternal/README.md`, `docs/eternal/ARCHITECTURE-NOTES.md`.

## Build and test

- No `.sln`. ~130 independent projects under `Source/`. Most `*.Tests` and `*Checks` are console exes: run them with
  `dotnet run -c Release` from the project folder (exit code 0 means pass).
- App (`Source/Playhub`, WinUI 3), setup (`Source/PlayhubSetup`, WPF) and agent (`Source/GamingModeAgent`) build only
  on Windows or in CI (NuGet: WindowsAppSDK, Windows ref packs).
- Installer: `pwsh -File Source/PlayhubSetup/build-update-preview.ps1` produces `Source/PlayhubSetup/Output/Core-Setup.exe`
  (the setup program is `Core Setup.exe`; releases carry `Core-Setup.exe` only). CI: `.github/workflows/eternal-release.yml`.
- Linux, offline: plain `net8.0` projects run with `dotnet run -c Release -p:NuGetAudit=false`. The fork's own gate is
  `Source/EternalRelease.Tests`.
- Decky plugin (`Source/GamingModeDeckyPlugin`): `pnpm install --frozen-lockfile`, `tsc --noEmit`, `rollup -c`,
  `node --test tests/*.test.mjs`. Needs `catalog/` and `Source/Playhub/Assets/PluginImages` next to it.

## Traps

- **Version lives in one place:** `Source/Shared/EternalRelease.cs`. `Source/EternalRelease.props` regex-reads
  `const string Version = "x.y.z";`, so keep that line's exact form. Never put `<Version>` back in a csproj, or a
  literal in `Installer.cs` or the agent's `AssemblyInfo.cs`.
- Mark N = `3.N.x`. Tags must be numeric (`v3.1.0`): `PlayhubUpdateService.ParseVersion` ignores anything else, and
  the workflow refuses a tag that differs from `EternalRelease.Version`.
- The update repository is a persisted setting. 3.0 installs stored `LoZazaMastro/Playhub`; Mark IV rewrites it once
  (`PlayhubUpdatePolicy.MigratePersisted`) and `PlayhubUpdatePolicy.Repository` still maps it to the fork. The upstream
  mapping may go only in the release after the first Mark IV release.
- Install location (`Shared/CoreInstallLocation.cs`): Core's folder `Programs\Eternal\Core` and uninstall key
  `EternalCore`, with `Programs\Playhub` and the `Playhub` key as the fallback. An update keeps an existing
  `Programs\Playhub` install in place (`Installer.RelocateLegacyInstall` is off; `--move-install` moves it on demand,
  leaving a junction): Steam shortcuts of imported games launch `Playhub.GameSession.exe` there by exact path, and
  whether the wrapper's image-path checks pass through the junction is unproven. Turn it on only after the TV checks
  in `docs/eternal/IDENTITY.md`. The `Playhub` uninstall key is kept as a hidden copy for one release.
  New code that finds the installed app goes through `CoreInstallLocation`, never a hardcoded path or key.
- **Mark V repository move** (`docs/eternal/M2ETERNITY-MOVE.md`): every Eternal repository goes to the M2Eternity org,
  names kept. Installed copies check the owner in every download URL, so the order is fixed: a release that accepts both
  owners (`EternalRelease.UpdateRepositories`, `ReleaseOwners`; `M2Eternity/...` aliases in `ProtectedPluginForks.json`;
  Gauntlet's repository check) ships from M2ljay and is installed **before** anything moves. Never create a repository
  with a moved name under M2ljay: it deletes GitHub's redirects for good.
- Two update checkers exist: the app (`PlayhubUpdatePolicy`) and the Gaming Mode agent (`PlayhubUpdateNotice.cs`).
  Change both together.
- The agent's file version gates startup payload sync (`GamingModePayloadSync`): never lower it.
- Release packaging pins SHA-256 of bundled text files in **CRLF** form. Check out with `core.autocrlf=true`.
- `.cs`, `.csproj` and `.xaml` are `eol=crlf`; several files carry a UTF-8 BOM. Preserve both when editing.
- `PlayhubUpdate.Tests` does not compile at v3.0.0 (pre-existing). Four Linux test failures are Windows-only
  behaviour: `ControlledQamFocusChecks`, `DeckyArtifactComparison`, `BundledDecky`, `PluginUninstall`.
- **Steam only (Mark IV):** the Epic, GOG, Amazon, Xbox and Game Pass integrations are gone (store host, store CLIs,
  store pages, store launch modes). Don't add store code back piecemeal; `docs/eternal/STEAM-ONLY.md` lists what was
  removed, what stayed (`Playhub.GameSession --game`, the Steam companion family in `Playhub.XboxSession`) and how to
  restore a store. `build-update-preview.ps1` refuses a release that carries store payload.
- The store must never update or overwrite the user's own plugin forks. They are listed in
  `Source/Shared/ProtectedPluginForks.json`, which both the app (embedded resource) and the Decky plugin read. Any
  project that links `DeckyPluginService.cs` or `PluginCatalogService.cs` must also link
  `Shared/PluginForkProtection.cs` and embed that JSON. See ARCHITECTURE-NOTES §5.
- Plugin catalog and "On this day" are served from the fork. One source: `Source/Shared/CoreContentSources.json`
  (app: embedded, `Shared/CoreContentSources.cs`; plugin frontend: `src/coreContentSources.ts`; backend:
  `quick_settings/content_sources.json`, a byte-identical copy kept in both plugin folders). Never hardcode one of
  these URLs. Catalog and feed come from the `content` branch (moves only when content is republished, never with a
  release or an upstream sync); photos from the pinned `onThisDayImages.commit`, since each URL is sha256-bound.
  Upstream is read only on a fork 404, logged once. A project that compiles `RemotePluginCatalogService.cs` must also
  link `Shared/CoreContentSources.cs` and embed the JSON. Upstream plugin discovery and update checks still point at
  LoZazaMastro on purpose. See ARCHITECTURE-NOTES §2.

## Core guide

- Every change to Core and its plugins is added to, removed from and checked against Vonn's Core guide doc:
  https://claude.ai/artifact/Q6w78YYgFnymGnusYfK8dX (vision, the seven-rule design brief, close-out, Mark IV work,
  plugins, decisions). Agents can't open it; the coordinating session passes the relevant rules into each task.
- Mark IV (3.4.x) is about form: a first-party console experience, not a DIY project. No visible plumbing (Decky,
  Playhub, CSS Loader, plugin folder names, Windows windows, raw errors); one design language across plugins; one
  motion and sound system; settings in one place; graceful, branded failure.

## Conventions

- Keep the original copyright, the SPDX headers and the "Andrea Sgarro (LoZazaMastro)" credits. The user-visible
  name is **Core** and the maker brand is **Eternal** ("Core by Eternal"), both from `Source/Shared/EternalRelease.cs`
  (`DisplayName`, `MakerName`); "Eternal Core" only in About/credits and docs. Phase 2 retires the remaining "Playhub"
  identifiers layer by layer; the door (install folder, uninstall key, setup name, release asset, update repository)
  is done. Still "Playhub" until their layer: data folders, AppUserModelID `LoZazaMastro.Playhub`, the app's exe and
  assembly names, namespaces, plugin names and IDs, pipes, persisted keys. Deliberate exceptions, the layers and the
  asset inventory: `docs/eternal/REBRAND.md`. New UI text says Core; `LocalizationResource.Tests` fails on a stray product "Playhub".
- Work on branches. `main` mirrors upstream v3.0.0 plus README commits.
- Releases are drafts created by CI from a tag. Publishing the draft is what ships an update to installed copies.
