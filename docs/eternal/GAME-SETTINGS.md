# Core game settings (Core 3.5.4, Mark V)

One pane for the game: Quick Access > Core > the game row (the running game; the pane is titled *Game settings · <name>*)
and the game's page (Game Info, under How long to beat), for any Steam game. It replaces 3.5.3's scattered per-game rows
(the *This game* rows plus separate Anti-Lag and Lossless Scaling switches) with four groups, drawn with Eternal's kit
(Option B rows on the starfield, crimson `#E0314A`, the `#4B545D` focus plate, never Steam's blue). Each row steps to its
next value when pressed; the last goes back to *As it is* (Core leaves that setting alone). Vonn's request (13 December
2026): control Lossless Scaling, AMD game settings and OptiScaler from the Core tab. His PC: Windows 11, RX 9070 XT (RDNA 4),
LG C9.

Sources: `src/CoreGameSettings.tsx` (the pane), `src/core3504GameSettings.ts` (pure: words in 12 languages, answers,
steps, the tour record), `quick_settings/core_game_settings.py` (pure AMD and Lossless Scaling rules),
`quick_settings/main.py` (the runtime that applies them), `main.py` (relays), agent `OptiScaler.cs` (pure),
`OptiScaler.Files.cs` (file work), `OptiScaler.Windows.cs` (download, game folder), `MarkIIIHost.OptiScaler.cs` (routes).

## 1. Display & HDR

The Living room rows (`LIVING-ROOM.md`), unchanged and stored by the agent: Use these settings, Display, HDR, Sound
output, Volume, Controller layout. Applied when the game starts, put back when it ends (only what still holds Core's
value), also after a crash. The frame cap moved to the AMD group (same store, same behaviour).

## 2. AMD Radeon

Shown only when quick settings' ADLX helper answers for a Radeon GPU (`ok` and `gpu`); each row only when ADLX reports the
feature supported on this GPU (`IsSupported`). Hidden on NVIDIA and Intel.

| Row | Values | What it changes (ADLX, `IADLX3DSettingsServices`) |
| --- | --- | --- |
| Radeon Chill frame cap | As it is, 30-120 FPS | Radeon Chill on with min = max = the cap (`IADLX3DChill`). Chill turns Anti-Lag and Boost off (AMD runs them not together). |
| Radeon Super Resolution | As it is / On / Off | `IADLX3DRadeonSuperResolution` (driver upscaling of a lower game resolution). Turns Image Sharpening off (AMD's rule). |
| Fluid Motion Frames | As it is / On / Off | `IADLX3DAMDFluidMotionFrames` (AFMF, driver frame generation). Off while Lossless Scaling's frame generation is on for the game. |
| Anti-Lag | As it is / On / Off | `IADLX3DAntiLag`. |
| Radeon Boost | As it is / On / Off | `IADLX3DBoost` (dynamic resolution while moving). |
| Image Sharpening | As it is / On / Off | `IADLX3DImageSharpening` (RIS), with desktop sharpening following it where supported. |
| Sharpening strength | As it is, 20-100 % | RIS sharpness (shown while Image Sharpening is On). |
| Enhanced Sync | As it is / On / Off | `IADLX3DEnhancedSync`. |
| Wait for vertical refresh | As it is, Always off, Off unless the game asks, On unless the game asks, Always on | `IADLX3DWaitForVerticalRefresh` mode 0-3. **Needs the helper rebuilt** (below). |

**Global, applied and put back.** ADLX's 3D settings take a GPU, never an application: they are global driver settings.
ADLX has no per-application profiles (Adrenalin's per-game profiles are not in the SDK). So Core does what the frame cap
already did: when the game starts, quick settings reads the driver's current values (the baseline), sets only the rows
the user chose (everything else stays as the driver has it; AMD's pairings applied), and when the game ends puts each one
back **only while it still holds the value Core set**: a setting the user changed meanwhile (Adrenalin, Quick Access)
stays as left, and a value that cannot go back without undoing one of the user's (AMD's pairings) stays too
(`amd_restore_target`). The record of what was applied is kept on disk (`core-amd-game-record.json` in quick settings'
settings folder), so a backend restart or crash mid-game still puts Radeon back at the next game change.

Stored per game in quick settings' own profile (`quick-settings-2.3.json`, `lossless_profiles[<appId>]`): `amd_settings`
and the new `amd_chosen` list (the features Core chose). A profile saved before 3.5.4 by quick settings' own page has no
list and keeps its old meaning (its whole AMD snapshot applied). Any AMD choice turns the game's profile on (*Use these
settings*), like a Living room row; the Anti-Lag row clears 3.4.8's separate Anti-Lag switch so the two never disagree.

**The helper.** `quick_settings/amd/adlx_helper.exe` is built from source in the repository (`quick_settings/amd/Program.cs`
plus AMD's ADLX C# binding in `ADLXDepends/` and `ADLXCSharpBind.dll`; `build_amd.bat` compiles it with Windows' in-box
.NET Framework compiler). 3.5.4 adds Wait for vertical refresh to the source (`set wfvr <0-3>`, `"wfvr": {supported, mode}`
in `status`; the binding already exports the calls). The shipped `adlx_helper.exe` was **not** rebuilt (it cannot be
built off Windows): until it is rebuilt with `build_amd.bat` and committed, it does not report `wfvr`, so the row stays
hidden. Every other row uses calls the shipped helper already makes.

**3.5.7: built in CI.** The helper needs no AMD SDK download: its inputs are all in the repository (Program.cs, the
GoTweaks classes, AMD's generated C# binding in `ADLXDepends/` and the native `ADLXCSharpBind.dll`, already redistributed
under the ADLX SDK licence in `LICENSES.txt`; the ADLX runtime itself comes with AMD's driver on the PC). The release
workflow now runs `Source/tools/build-adlx-helper.ps1` on windows-latest before the plugin is packaged: Windows' in-box
.NET Framework 4.8 C# compiler (the one `build_amd.bat` uses), pinned by its version line, compiles `/recurse:*.cs`; the
script checks the result is an executable carrying the helper's commands (`status`, `set-batch`, `wfvr`, ...) and replaces
`adlx_helper.exe` in both plugin folders, so the installer and the plugin component ship the rebuilt helper and the row
appears on a Radeon that supports it. Not byte-reproducible (the legacy compiler stamps a time and an MVID); the log
prints the SHA-256. The committed `adlx_helper.exe` stays the 3.5.3 build (no Windows here to rebuild it); the sources
compile as C# 5 (checked on Linux with Roslyn, `tests/core3507-living.test.mjs`), but the in-box compiler itself has
not been run on them: the first CI run is the proof.

## 3. Lossless Scaling

Shown only when `LosslessScaling.exe` (THS, Steam app 993090) is installed in a Steam library. Core already drives it
(since 3.4.8, quick settings): per-game profiles in quick settings' own store, and at game start it writes Lossless
Scaling's `Settings.xml` (`%LOCALAPPDATA%\Lossless Scaling\Settings.xml`) and starts scaling for the game through its own
Lossless core (Lossless Scaling's `Lossless.dll`, loaded by quick settings' worker) or a managed Lossless Scaling profile
(`Playhub Quick Settings [<appId>]`, AutoScale with title filters); it stops when the game ends. Nothing is injected into
the game: Lossless Scaling captures the game's window.

| Row | Values | Settings.xml element |
| --- | --- | --- |
| Use Lossless Scaling | on / off | (per game: starts and stops with the game) |
| Scaling | Off, LS1, AMD FSR, NVIDIA NIS, Snapdragon GSR, Integer, Nearest neighbour | `ScalingType` |
| Scale | Automatic / Custom | `ScalingMode` |
| Scale factor | 1.25-3× (Custom only) | `ScaleFactor` |
| Frame generation | Off, LSFG 1, LSFG 2, LSFG 3 | `FrameGeneration` |
| Multiplier | ×2-×4 (LSFG 3: `LSFG3Multiplier`, fixed mode; LSFG 2: `LSFG2Mode`) | |
| Flow scale | 25-100 % (LSFG 3) | `LSFGFlowScale` |
| Sharpness | 0-10 | `Sharpness` |
| Capture | DXGI, WGC, GDI | `CaptureApi` |

**Writing Settings.xml safely (3.5.4).** Lossless Scaling writes the file itself. Every write by Core now: waits while the
file changed in the last two seconds (it may be mid-write; up to three seconds), re-reads it and gives up if it is no
longer what Core read (Lossless Scaling's own change wins), copies it to `Settings.xml.core-backup-<time>` next to it
first (Core's newest five kept; nothing else is ever deleted), then replaces it atomically. Also fixed: the managed
profile writer looked for the Default profile before removing Core's old managed profiles, so a managed profile placed
before Default made it edit the wrong text.

### 3.5.7 In game (Quick Access > Core)

While a game runs and Lossless Scaling is installed, Quick Access > Core shows two rows under the game's row
(`src/Core3507Lsfg.tsx`, words in `src/core3507Living.ts`, the panel's Option B rows):

- **Lossless Scaling** · *On · 3×* / *Off*: a press turns the running game's profile on or off.
- **Frame generation** · *3×* (only while on, and only for LSFG 2 and LSFG 3, which offer a choice): a press steps the
  multiplier 2×, 3×, 4×, and back. LSFG 3's multiplier sets its fixed mode (the overlay's pill needs a fixed number).

Both go through `core_lsfg_quick_set` (`main.py`), which only accepts the game quick settings sees running, and saves
the game's own profile with `_save_lossless_profile_sync`: saving while the game runs is what applies it now (the existing
headless path: Settings.xml written safely, then Lossless Scaling started, restarted or stopped through its own core or
AutoScale). The change is kept for the next launch. The performance overlay's LS pill asks again at once
(`coreQuickOverlay.recheckOverlayLsfg`), so it shows the new multiplier or disappears.

**Lossless Scaling's own window never shows.** After every in-game change (at once, then 1.5, 4 and 8 s later) and when
a game with a profile on starts (3, 8 and 15 s after the overlay first asks for its pill), Core looks at the top-level
windows of `LosslessScaling.exe` (`core_game_settings.ls_own_windows`): its click-through layered output window and Core's
own `LosslessScaling` output are the game's picture and stay; any other visible window of the process is Lossless
Scaling's own, and Core hides it (`ShowWindow(SW_HIDE)`; nothing is clicked or typed, nothing is injected) and logs it.
The answer's `ui` says what the last look found (`none`, `hidden`, `unknown` off Windows). Which window classes Lossless
Scaling's settings window and its output use is inferred from the in-process core and Windows' rules, not seen on the PC:
TV check 10 confirms it.

**Added latency: not shown, because nothing measures it.** Vonn (14 Dec): no limit, no warning, just show it when there is
a real number. There is none on this PC today:

- The agent's frame data is PresentMon's CSV for the **game's** process only (`PresentMonLiveCsv`: `msBetweenPresents`,
  `msBetweenDisplayChange`). With Lossless Scaling on, the frames on screen are presented by Lossless Scaling's process
  (or quick settings' worker, for Core's own Lossless core), and no column ties a captured game frame to the generated
  frame that shows it.
- Lossless Scaling offers no documented way for another program to read a latency figure (`Settings.xml` holds
  settings, no measurements; nothing else it writes was found to carry one).

What would be a real source, in order of preference:

1. **PresentMon 2's input-to-photon metrics** (`AllInputToPhotonLatency` / `ClickToPhotonLatency`, PresentMon 2.x
   console with `--track_input`) recorded for the game with Lossless Scaling off and then on, in the same scene: the
   difference is the added latency. It needs PresentMon 2.x (the agent pins an older CSV provider), input tracking, and
   a measured A/B run, so it is a tour step, not a live number.
2. **Lossless Scaling exposing its own frame timing** (a capture-to-present time per frame) through a file or an API:
   then `LS_LATENCY_SOURCE` in `core_game_settings.py` is wired to it and the rows and the overlay show `+N ms`.
3. **External hardware** (a photodiode click-to-photon tester such as NVIDIA's LDAT or Reflex Analyzer): exact, but not
   something Core can read.

Until one of these exists, `latencyMs` is always `null` and nothing is shown (`LivePerformanceCoreLook.cs` keeps no cell
for it either).

## 4. OptiScaler

Per game, opt-in, Windows. OptiScaler (github.com/optiscaler/OptiScaler, GPL-3.0) is a DLL a game loads in place of a
system DLL it already loads (the *proxy*: `dxgi.dll`, else `winmm.dll`, `version.dll`, `dbghelp.dll`, `d3d12.dll`,
`wininet.dll`, `winhttp.dll`, the first name not already in the folder), with `OptiScaler.ini`, its support libraries
(FidelityFX, XeSS, fakenvapi, the DLSSG-to-FSR3 bridge) and the `D3D12_Optiscaler` folder next to the game's executable.
Core never injects anything: the game loads the proxy itself.

Rows: the state (*Not installed*, *Installed · <version>*, *Not available: this game uses anti-cheat*), Install (after a
warning, every time), Update to <version> (when GitHub has a newer release), the INI options, and *Remove and restore
original files*. Install, update and restore wait for the game to be closed.

| Row | Values | OptiScaler.ini (0.9.5) |
| --- | --- | --- |
| Upscaler · DirectX 12 / DirectX 11 / Vulkan | Automatic, FSR, XeSS | `[Upscalers] Dx12Upscaler` (`fsr31`, `xess`), `Dx11Upscaler` (`fsr31_12`, `xess_12`), `VulkanUpscaler` (`fsr31_12`, `xess`) |
| FSR version | Automatic, FSR 4 (RDNA 4 only), FSR 3.1 | `[FSR] UpscalerIndex` (0 = FSR 4, 1 = FSR 3.1; automatic picks FSR 4 on RDNA 4) |
| Frame generation | Automatic, Off, OptiFG | `[FrameGen] Enabled`, `FGInput` (`upscaler`), `FGOutput` (`fsrfg`) |
| Output scaling | Off, 1.25×, 1.5×, 2× | `[OutputScaling] Enabled`, `Multiplier` |
| Sharpness | Automatic, 0.0-1.0 | `[Sharpness] OverrideSharpness`, `Sharpness` |

Everything else stays in the INI (OptiScaler's own overlay menu edits it too). FSR 4 is offered when Windows names an RDNA
4 adapter (*Radeon RX 9xxx*, or PCI device 7550/7551/7590). Options take effect the next time the game starts.

### The anti-cheat rule

Install and update are **refused**, whatever is confirmed, when any anti-cheat in the safe mode's catalogue
(`AntiCheatCatalog.FolderMarkers`: Easy Anti-Cheat, BattlEye, Ricochet, EA Javelin, nProtect GameGuard, XIGNCODE3...) is
found in the game's install folder, next to or up to three levels above its executable, or anywhere up to three folders
below the install folder; when the executable is on the user's *always protected* list; or when *Treat every game as
protected* is on. The safe mode's own on/off switch does not lift it. The gate runs when the page asks and again just
before anything is downloaded or copied. Restore is always allowed. Every install elsewhere first shows: *OptiScaler
replaces a file in this game's folder. Online games can ban accounts for modified files. Core keeps the original files
and can put them back.* (A kernel anti-cheat whose files are not in the game's folder, e.g. one installed as a Windows
service only, is not seen by this rule: the warning covers it.)

### Download and verification

OptiScaler is **not** in the repository or the installer. On Install or Update the agent reads
`https://api.github.com/repos/optiscaler/OptiScaler/releases/latest` (never a prerelease; looked up at most every 6 hours),
picks the `Optiscaler*.7z` (or `.zip`) asset on `github.com/optiscaler/OptiScaler/releases/download/`, downloads it
through the emulator updater's GitHub-only downloader and checks its SHA-256 against every hash someone other than Core
published: GitHub's asset digest, a checksum file attached to the release, and Core's own table of known archives
(0.9.5: `77e3ed76…1662`, the value Decky OptiScaler records for the official asset). When more than one exists they must
agree; with none, nothing is installed. Only then is it unpacked (Windows' `tar`, or EmuDeck's 7-Zip when present) into
`%LOCALAPPDATA%\GamingMode\optiscaler-cache\<version>\` with its verification record (two versions kept).

### Backups and restore

- **Backup first:** every file in the game's folder that the install would replace is copied to
  `%APPDATA%\GamingMode\optiscaler\backups\<appId>-<time>\` and the copy's SHA-256 checked before anything in the game's
  folder changes. A failed backup leaves the game as it was.
- Each file is written next to its target and moved over it; a failure part-way puts back what already changed.
- The manifest `%APPDATA%\GamingMode\optiscaler\games\<appId>.json` records every file Core wrote with its SHA-256, the
  originals' backups and their SHA-256, the folders Core created and the options Core set.
- **Restore** deletes only files still holding Core's bytes, puts the originals back (each checked against its recorded
  hash) and removes the folders Core created when empty. A file changed since (a game update replaced a library) is left
  and reported. Core's own INI edits keep its recorded hash current; an INI that OptiScaler's menu changed is first
  copied aside (`OptiScaler.ini.<time>.user` in the backup folder) when Core edits it.
- **Update** restores the old copy, then installs the new release and writes the same options into its INI.

Routes (agent, loopback only): `GET /core/game/optiscaler?appId=`, `POST /core/game/optiscaler {appId, action:
install|update|restore|check, confirm?}` (answers at once with `busy`; the page reads the state every 2 s), `POST
/core/game/optiscaler/option {appId, id, value}`. Relays (`main.py`): `core_optiscaler`, `core_optiscaler_action`,
`core_optiscaler_option`.

## How long to beat

HowLongToBeat moved its search to `/api/search/site` (init `/api/search/site/init?t=<ms>`) with a new body (platform,
year and gameplay filters as `{mode: "include", values: []}`, the time range as nulls, no modifier). Core's lookup
(`src/coreHltb.ts`) now tries that path first (the older `/api/search` and `/api/s` stay as fallbacks), sends that body
and a browser User-Agent, and keeps each init token with the path that issued it. Learned from HLTB for Deck
(SDH-Stewardship/hltb-for-deck, MIT, v1.5.1, November 2026); no code copied. Unverified from Core's build machine (it
cannot reach howlongtobeat.com).

## Credits and licences

- OptiScaler (GPL-3.0): downloaded from its official releases on the user's PC; never redistributed by Core.
- Decky OptiScaler (BSD-3-Clause): what to control and how users expect it (per-game install, original-file backups,
  INI options, restore); the 0.9.5 archive's file list and SHA-256 from its runtime manifest. No code copied.
- Decky MultiFrameGen (GPL-3.0): the idea of one place to pick a frame generation / upscaling tool per game and Lossless
  Scaling's options. Ideas only, no code.
- HLTB for Deck (MIT): HowLongToBeat's current search call, credited in `src/coreHltb.ts`.
- AMD ADLX SDK binding (already shipped, `quick_settings/amd/LICENSES.txt`).

## Tests

`Source/GameSettings.Tests` (Linux, `dotnet run -c Release -p:NuGetAudit=false`; CI step *Core game settings tests*):
release parsing and SHA-256 verification, the anti-cheat refusal, install / backup / restore plans and a real install,
option change and restore on temporary folders, the INI rows, the agent's wiring (local-only routes, gate before
download, nothing injected, no OptiScaler binary in the repository). `tests/core3504-gamesettings.test.mjs`: words in 12
languages, the rows and steps, the warning before install, the relays against the agent's routes, Settings.xml's safe
writes, the shipped copies byte-identical, the tour record, How long to beat's search; it runs
`tests/test_core_game_settings.py` (AMD apply and put-back, Lossless rows, write rules, requests).

## TV checks (Windows only)

1. Quick Access > Core > game row in a game: *Game settings · <game>* with Display & HDR, AMD Radeon, Lossless Scaling (if
   installed) and OptiScaler. A game's page > Game Info shows the same pane.
2. AMD on the RX 9070 XT: note which rows appear. Fluid Motion Frames On for a game: start it, Adrenalin shows AFMF on;
   quit: AFMF back off. Turn AFMF on in Adrenalin during the game with Core's choice *Off*: after quitting it stays on.
3. Radeon Chill frame cap 60: the game holds 60; quit: Chill as before (3.5.3's check, now in the AMD group).
4. Lossless Scaling: on for a game with LSFG 3 ×3: starts with the game at ×3, stops on quit; `Settings.xml.core-backup-*`
   files appear next to Settings.xml (at most five).
5. OptiScaler in a single-player DX12 game without anti-cheat (e.g. Cyberpunk 2077): Install shows the warning, then
   *Installed · 0.9.x*; `dxgi.dll` (or `winmm.dll`) and `OptiScaler.ini` next to the exe; the game shows OptiScaler's
   overlay (Insert). FSR version FSR 4: OptiScaler's overlay reports FSR 4. Remove: the folder is as before (compare a
   listing), originals back.
6. A game with Easy Anti-Cheat or BattlEye (any): OptiScaler shows *Not available: this game uses anti-cheat*, no Install.
7. With no network: Install answers *OptiScaler couldn't be downloaded*; nothing changes in the game's folder.
8. How long to beat on a game page shows times again (e.g. Persona 3 Reload).
9. Wait for vertical refresh appears (3.5.7: CI rebuilds `adlx_helper.exe`): on the RX 9070 XT the row shows; set *Always
   on* for a game, start it: Adrenalin shows Wait for Vertical Refresh *Always on*; quit: back as before.
10. (3.5.7) In a game with a Lossless Scaling profile: Quick Access > Core > Lossless Scaling Off, then On; Frame
    generation 2× to 3×: the picture changes within a few seconds each time, the overlay's LS pill follows, and Lossless
    Scaling's own window never appears (agent.log/plugin log: no "its own window showed" line, or the window was hidden).
