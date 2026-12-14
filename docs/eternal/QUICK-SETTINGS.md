# Quick Access > Core: desktop quick toggles (3.4.8; performance overlay drawn by Core since 3.5.3)

Gemini's 3.4.8 spec (design-3.4.8-gemini-spec.md §2, QUEUE-3.4.8 item 61) replaces *Windows power mode* with desktop
quick toggles: **HDR output**, a **Performance overlay** segmented control (Off | FPS | Compact | Full) and **Per-game
settings** for the running game (profile on/off, frame limit, AMD Anti-Lag, Lossless Scaling, per-game HDR). The rule:
only what works from the TV with no desktop, no administrator prompt and no download Core doesn't already have.
Anything else is answered `supported: false`, never faked.

## The contract

Relays in `main.py` (call them from the panel): `core_quick()`, `core_quick_set(hdr?, overlay?)`,
`core_quick_game({appId, enabled?, frameLimit?, antiLag?, lossless?, hdr?})`. They reach the agent (local only, like every
Mark III endpoint) and answer the same shape, or `{}` when the agent is down:

    GET  /core/quick
    POST /core/quick       {hdr?: bool, overlay?: "off"|"fps"|"compact"|"full",
                            overlayCorner?: "top-left"|"top-right"|"bottom-left"|"bottom-right", overlaySource?: "core"|"steam"}
    POST /core/quick/game  {appId, enabled?, frameLimit? (30-300, null clears), antiLag?, lossless?, hdr?}

    { hdr: {supported, on},
      overlay: {supported, levels: ["off","fps","compact","full"], level,
                corners: ["top-left","top-right","bottom-left","bottom-right"], corner, sources: ["core","steam"], source},
      game: {appId|null, name|null,
             supported: {frameLimit, antiLag, lossless, hdr},
             profile: {enabled, frameLimit|null, antiLag, lossless, hdr}} }

A bad request answers 400 `{ok:false, result:"bad-request"}`; HDR on a display without it 409 `hdr-unsupported`; HDR
Windows refused 409 `hdr-refused` (the relays then answer `{}`: show one plain sentence).

## What each does

| Toggle | How | Feasible |
| --- | --- | --- |
| HDR output | The display Big Picture is on (the primary). Windows 11 24H2+: `DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO_2` (HDR supported, HDR enabled by the user) and `DISPLAYCONFIG_SET_HDR_STATE`; before 24H2: `GET_ADVANCED_COLOR_INFO` / `SET_ADVANCED_COLOR_STATE` (`WindowsDisplays.PrimaryHdr`, `SetPrimaryHdr`). Settings' own *Use HDR* switch: no rights needed. | Yes |
| Performance overlay | 3.5.3: **Core's own overlay** by default (the agent's HUD in Core's look, CORE-UI.md "3.5.3 Core performance overlay"): FPS (detail 1), Compact (3: FPS, CPU %, GPU %, temperatures), Full (4: adds the frame-time graph, clocks, VRAM, RAM, power), in the corner chosen (`overlayCorner`, top left by default), with Steam's monitor held off. `overlaySource: "steam"` (Quick Access > Performance > Drawn by: Steam) uses Steam's own performance monitor instead: *FPS only* (1), *FPS, CPU and GPU* (3), *Full details* (4); Core's overlay is turned off first. Never both. The agent keeps level, corner and source; the panel applies them with `src/coreQuickOverlay.ts` (`syncOverlay(answer.overlay)` after every answer: Core's overlay through the HUD lease `livePerformanceRuntime.ts`, Steam's monitor through client settings). AMD's metrics overlay is not used: ADLX has no call to show it. | Yes (all four levels, both drawers) |
| Per-game profile | Keyed by Steam app id, for the running game (the agent reads Steam's `RunningAppID`; the name from its app manifest). Stored in `%APPDATA%\GamingMode\quick-settings.json`. | Yes |
| Frame limit | Radeon Chill with min = max = the limit, through the AMD ADLX helper the plugin already ships (`quick_settings/amd/adlx_helper.exe`), written into quick settings' own per-game profile, which applies it when the game starts and restores the previous Radeon state when it ends. AMD only; `supported` follows the helper's Chill support. No NVIDIA or Intel path here (the NVIDIA frame limit stays in Game settings). | AMD: yes; else `false` |
| AMD Anti-Lag | The same helper and profile. AMD runs Chill and Anti-Lag not together: a frame limit wins, Anti-Lag answers false. 3.5.4: the Anti-Lag row of Game settings' AMD group (As it is / On / Off). | AMD: yes; else `false` |
| Lossless Scaling | Only when `LosslessScaling.exe` is installed in a Steam library: quick settings' own per-game Lossless profile (started and stopped with the game, its stored scaling settings kept). | Installed: yes; else `false` |
| Per-game HDR | The agent: when a game whose profile is on and asks for HDR starts and HDR is off, HDR on; when it ends, back off, unless the user switched HDR by hand meanwhile (then it stays as left). A profile without HDR never turns HDR off. Every 5 s in the Mark III loop (`QuickHdrPolicy`), the pending revert kept on disk across an agent restart. | Yes |

Profiles are handed to quick settings when saved for the game running now (the panel's subpane is for the active game);
the agent's copy is what the answer shows. Profile on/off is the master switch: quick settings runs Radeon and Lossless
for the game only while it is on.

Not done (report to Vonn): a frame limit on NVIDIA/Intel from this panel; AMD's own metrics overlay (no ADLX call).

**3.5.4 (Core game settings, `GAME-SETTINGS.md`):** the per-game pane is now *Game settings* (`CoreGameSettings.tsx`):
Display & HDR (the Living room rows), AMD Radeon (the frame cap plus every Radeon feature ADLX reports supported: RSR,
AFMF, Anti-Lag, Boost, Image Sharpening and strength, Enhanced Sync, Wait for vertical refresh once the helper is
rebuilt), Lossless Scaling (on/off and its main options in quick settings' own per-game profile) and OptiScaler (agent,
per game). The pane's Anti-Lag and Lossless toggles moved into those groups; `core_quick_game` and `/core/quick/game`
are unchanged for older callers. AMD choices are global driver settings applied when the game starts and put back at
the end only where they still hold Core's value (`quick_settings/core_game_settings.py`); quick settings' Settings.xml
writes are backed up first, replaced only if unchanged and never within two seconds of Lossless Scaling's own write.
New relays: `core_game_settings_amd(appId)`, `core_game_settings_amd_set({appId, control, value})`,
`core_game_settings_ls(appId)`, `core_game_settings_ls_set({appId, option, value})`, `core_optiscaler(appId)`,
`core_optiscaler_action(appId, action, confirm)`, `core_optiscaler_option(appId, option, value)`.

## Files

Agent: `QuickSettings.cs` (pure: state, checks, answer, per-game HDR), `MarkIIIHost.Quick.cs` (endpoints, loop),
`ConsoleGuards.Windows.cs` (`WindowsDisplays` HDR). Plugin: `main.py` (relays, quick settings hand-off),
`src/coreQuickOverlay.ts` (the drawer: Core's overlay or Steam's monitor), `src/core3503Perf.ts` (corners, sources, HUD
options, the in-game check). Agent overlay: `LivePerformanceCoreLook.cs`, `LivePerformanceHudSurface.cs`,
`LivePerformanceHud.cs`. Tests: `CoreHealth.Tests` (`QuickSettingsTests.cs`, `Core3503PerfTests.cs`),
`tests/core348sys.test.mjs`, `tests/core3503-perf.test.mjs`.

## TV checks (Windows only)

1. HDR toggle on and off from Quick Access > Core: the TV switches like Settings > Display > Use HDR; no window, no prompt.
   On a display without HDR the toggle is unavailable. (Windows 11 24H2's HDR calls are new: if the toggle does nothing,
   `agent.log` says *Windows refused*.)
2. Overlay Off / FPS / Compact / Full in a game: Core's overlay shows nothing / FPS / FPS-CPU-GPU / full details in the
   chosen corner, Steam's monitor never at the same time. With Drawn by: Steam, Steam's monitor shows the levels instead
   (3.5.3; the full list is in CORE-UI.md "3.5.3 Core performance overlay").
3. A game with per-game HDR on: start it with HDR off, HDR comes on; quit, HDR goes off. Switch HDR off by hand during the
   game: it stays off and isn't touched at the end.
4. AMD (Vonn's Radeon): per-game frame limit 60 in a game: the game holds 60 fps (Radeon Chill); quit: Radeon's previous
   Chill state is back. Anti-Lag likewise. Lossless only appears when Lossless Scaling is installed.
