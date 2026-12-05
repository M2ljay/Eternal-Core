# Quick Access > Core: desktop quick toggles (3.4.8)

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
    POST /core/quick       {hdr?: bool, overlay?: "off"|"fps"|"compact"|"full"}
    POST /core/quick/game  {appId, enabled?, frameLimit? (30-300, null clears), antiLag?, lossless?, hdr?}

    { hdr: {supported, on},
      overlay: {supported, levels: ["off","fps","compact","full"], level},
      game: {appId|null, name|null,
             supported: {frameLimit, antiLag, lossless, hdr},
             profile: {enabled, frameLimit|null, antiLag, lossless, hdr}} }

A bad request answers 400 `{ok:false, result:"bad-request"}`; HDR on a display without it 409 `hdr-unsupported`; HDR
Windows refused 409 `hdr-refused` (the relays then answer `{}`: show one plain sentence).

## What each does

| Toggle | How | Feasible |
| --- | --- | --- |
| HDR output | The display Big Picture is on (the primary). Windows 11 24H2+: `DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO_2` (HDR supported, HDR enabled by the user) and `DISPLAYCONFIG_SET_HDR_STATE`; before 24H2: `GET_ADVANCED_COLOR_INFO` / `SET_ADVANCED_COLOR_STATE` (`WindowsDisplays.PrimaryHdr`, `SetPrimaryHdr`). Settings' own *Use HDR* switch: no rights needed. | Yes |
| Performance overlay | Steam's own performance monitor: off; *FPS only* (detail 1); *FPS, CPU and GPU* (detail 3) for Compact; *Full details* (4). The agent keeps the chosen level; only Big Picture can switch Steam's monitor, so the panel applies it with `src/coreQuickOverlay.ts` (`applyOverlayLevel(level)` after the answer; `watchOverlayLevel(cb)` reports a change made in Steam's settings, to send back with `core_quick_set`). AMD's metrics overlay is not used: ADLX has no call to show it. | Yes (all four levels) |
| Per-game profile | Keyed by Steam app id, for the running game (the agent reads Steam's `RunningAppID`; the name from its app manifest). Stored in `%APPDATA%\GamingMode\quick-settings.json`. | Yes |
| Frame limit | Radeon Chill with min = max = the limit, through the AMD ADLX helper the plugin already ships (`quick_settings/amd/adlx_helper.exe`), written into quick settings' own per-game profile, which applies it when the game starts and restores the previous Radeon state when it ends. AMD only; `supported` follows the helper's Chill support. No NVIDIA or Intel path here (the NVIDIA frame limit stays in Game settings). | AMD: yes; else `false` |
| AMD Anti-Lag | The same helper and profile. AMD runs Chill and Anti-Lag not together: a frame limit wins, Anti-Lag answers false. | AMD: yes; else `false` |
| Lossless Scaling | Only when `LosslessScaling.exe` is installed in a Steam library: quick settings' own per-game Lossless profile (started and stopped with the game, its stored scaling settings kept). | Installed: yes; else `false` |
| Per-game HDR | The agent: when a game whose profile is on and asks for HDR starts and HDR is off, HDR on; when it ends, back off, unless the user switched HDR by hand meanwhile (then it stays as left). A profile without HDR never turns HDR off. Every 5 s in the Mark III loop (`QuickHdrPolicy`), the pending revert kept on disk across an agent restart. | Yes |

Profiles are handed to quick settings when saved for the game running now (the panel's subpane is for the active game);
the agent's copy is what the answer shows. Profile on/off is the master switch: quick settings runs Radeon and Lossless
for the game only while it is on.

Not done (report to Vonn): a frame limit on NVIDIA/Intel from this panel; AMD's own metrics overlay (no ADLX call).

## Files

Agent: `QuickSettings.cs` (pure: state, checks, answer, per-game HDR), `MarkIIIHost.Quick.cs` (endpoints, loop),
`ConsoleGuards.Windows.cs` (`WindowsDisplays` HDR). Plugin: `main.py` (relays, quick settings hand-off),
`src/coreQuickOverlay.ts` (Steam's monitor). Tests: `CoreHealth.Tests` (`QuickSettingsTests.cs`),
`tests/core348sys.test.mjs`.

## TV checks (Windows only)

1. HDR toggle on and off from Quick Access > Core: the TV switches like Settings > Display > Use HDR; no window, no prompt.
   On a display without HDR the toggle is unavailable. (Windows 11 24H2's HDR calls are new: if the toggle does nothing,
   `agent.log` says *Windows refused*.)
2. Overlay Off / FPS / Compact / Full in a game: Steam's monitor shows nothing / FPS / FPS-CPU-GPU / full details;
   changing it in Steam's settings moves the segmented control.
3. A game with per-game HDR on: start it with HDR off, HDR comes on; quit, HDR goes off. Switch HDR off by hand during the
   game: it stays off and isn't touched at the end.
4. AMD (Vonn's Radeon): per-game frame limit 60 in a game: the game holds 60 fps (Radeon Chill); quit: Radeon's previous
   Chill state is back. Anti-Lag likewise. Lossless only appears when Lossless Scaling is installed.
