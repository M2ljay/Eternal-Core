# Core 3.4.8 design spec (Gemini, from its mocked-up screens; forwarded by Vonn Dec 5, 02:57)

Use these layouts and hierarchy. Kept verbatim below; feasibility notes for the coordinator are at the end.

1. Steam Menu & Power Menu:
   - Move the `CORE by Eternal` lockup (2.5D Core Family Lock + `CORE` / `by Eternal` text) onto the Steam Menu rail, with a faint right-edge hairline (`rgba(255,255,255,0.07)`) over the live starfield.
   - Tighten the Power Menu modal's vertical spacing and keep the live `ui`-profile starfield visible behind it.

2. QAM Core (Desktop-First Redesign) & QAM Rail:
   - Remove the top-left Core logo and `CORE by Eternal` banner from QAM Core, and normalize the panel's font size to match all other QAM panels.
   - Put compact **Settings** (gear) and **Power** icon buttons in the top-left header next to `Core`, with the alert count right-aligned.
   - Keep **Audio output** + a matched **Device volume** slider that stays strictly inside the card bounds (no right-edge overflow or QAM horizontal shift).
   - Replace `Windows power mode` with desktop quick toggles (Core crimson pill toggles): **Mute microphone**, **HDR output**, and **Keep TV out (Stream mode)**.
   - Add a **Performance overlay** segmented control (`Off | FPS | Compact | Full`) with crimson active pill, and a **Per-game settings** row (`Per-game settings · <Active Game> ›`) that opens an inline per-game subpane (Back arrow, per-game profile toggle, frame-limit slider, AMD Anti-Lag, Lossless Scaling, per-game HDR).
   - Keep **Controller layout** and **Talk to Jarvis** at the bottom; tighten card padding so the entire QAM Core drawer fits cleanly on screen with zero clipping or scrolling.
   - On the QAM tab rail: remove the harsh white vertical divider line and add padding so rounded tab hover states never clip.

3. QAM Jarvis:
   - Use the locked **Jarvis** family logo (`#39D0FF` 5-bar voice core) for both the QAM rail icon and the Jarvis panel header.
   - Shorten `Open full page` to `Full page` so `Dictate | Clear | Full page` stay on one uniform single line.

4. Awesome Mix (QAM & Full Screen Redesign):
   - Make **Now Playing** the clear visual hero (~55% height in QAM, dedicated left hero card in Full Screen) with 10 px rounded gunmetal styling, album art, 3-bar crimson equalizer, progress scrubber, transport controls (`Prev / Play-Pause / Next`), and a matched **Music volume** slider directly underneath (synced between QAM and Full Screen).
   - Remove redundant fullscreen / Big Picture controls.
   - Use a 5-tab peer bar in both QAM and Full Screen: **Speed Dial**, **Search** (showing **Recent music** immediately), **Library**, **Podcasts**, and **Settings** — so **Settings** switches inline as a peer tab instead of a Back-only subpage.
   - Keep **Speed Dial** secondary (3×2 grid below the player in QAM; spacious 10 px rounded cards in Full Screen) and replace all homemade toggles with Core's crimson pill toggles.

5. Dashboard & Toast Polish:
   - Render the subtle `ui`-profile starfield behind the Core Dashboard with slightly translucent (~90%) gunmetal cards and consistent `--r-card` rounded corners on all Settings subpages.
   - **Usage:** Rebalance from 4+1 to a **3+2 grid** (`CPU`, `GPU`, `MEMORY` on top; wider `DISK C:` and `NETWORK` below), give the focused tile a Core crimson sparkline with soft gradient fill, and add a focused telemetry detail strip underneath.
   - **Updates:** Switch `Your plugins` to a compact 2-column grid (right-aligned muted versions) so `Windows and drivers` and its primary crimson button sit cleanly above the fold.
   - **Clock/Date:** Unify format across Steam's top bar and Core Dashboard (`1:20 AM · Sat, Dec 5`).
   - **Toast & Health:** Add ~12–14 px left padding between the 3 px crimson inset bar and toast text, and deduplicate `Weather-Project` so it doesn't fire both `Plugin folders` and `Renamed plugins` in Health.

## Coordinator notes
- Where this spec and Vonn's own review (QUEUE-3.4.8 items 38-73) differ, Vonn's words win; they agree on everything
  checked so far. Notifications follow Vonn (item 62: Steam's look for all).
- New features needing research before building, each built only if it works from the TV with no desktop, no admin
  prompt and no third-party download Core doesn't already have: HDR output toggle (Windows advanced-colour API),
  Performance overlay levels (Steam's own FPS counter for Off/FPS; Compact/Full need an overlay source: AMD's own
  metrics overlay via ADLX, or report), per-game frame limit and AMD Anti-Lag (ADLX per-application settings), Lossless
  Scaling (only if installed: launch/profile hand-off through its own command line), per-game HDR. Anything not
  feasible is reported to Vonn instead of faked.
