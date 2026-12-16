# Core UI

Core UI is Core's own look for Steam Big Picture, built into Core's Decky plugin (`Source/GamingModeDeckyPlugin`)
instead of a CSS Loader theme. It replaces the old **Core** CSS Loader theme (`docs/eternal/brand/css-theme/Core/`,
kept for reference) because:

- CSS Loader rewrites hashed class names through `css_translations.json`, which has no entries for the ES-module Steam
  client (beta from November 2026, Decky 4). Core UI builds every selector at run time from Steam's own class maps
  through `src/steamModules.ts`, which reaches both clients (classic class-map search on Decky 3, `findVar` /
  `findModuleScopeByVar` on Decky 4).
- It can do what a stylesheet cannot: the Starfield canvas, a full-height panel backdrop, controller-only button
  hints, Jarvis's orb and tab.

First shipped in **3.3.1** (Mark III). The Gaming Mode agent's file version rose with it, so Core re-copies its Decky
plugin on the next start. **3.3.3** adds the fixes from the first TV pass (numbered as on the TV list, below) and phase 2
(Home and the Library). **3.3.4** adds the snapshot (ground truth for every selector, below), switches CSS Loader's legacy
Core themes off while Core UI is on, and answers the second TV pass (Quick Access rows and icons, the Library's tabs,
tiles and grid, the stars, the Jarvis brief hero).

## Transitions (3.4.18): Warp and the 2.5D mode switches

Queue items V28 and V29 (`docs/eternal/QUEUE-3.4.15.md`), approved by Vonn on Dec 6 from the mock-ups in
`work/anim-mockups/` (`launch-B-warp.mp4`, `switch-to-gaming.mp4`, `switch-to-gaming-slow.mp4`, `switch-to-desktop.mp4`;
their build is `work/anim-mockups/build/`) and Gemini's spec (`gemini-transition-spec.txt`), with the owner's changes
taking precedence.

### Game launch screen: Warp (`src/coreLaunchScreen.ts`)

- **Look:** black; Core's live starfield (`coreStarfield.ts`, show profile, the canvas backed at `devicePixelRatio`
  through `prepareSurface`); the game's logo in the middle (its name as text when no logo loads), settling from
  `LOGO_SETTLE` (0.985) to 1 as it fades in; under it a thin line (`.core-ls-line`): a 2 px `rgba(255,255,255,.12)`
  track with a 3 px `#E0314A` fill that advances with Steam's steps (`STEP_PROGRESS`, never backwards, full at the
  hand-off) and a lighter sweep (34% wide) running along it; under that the step in grey capitals (`#9AA4AE`, Core's
  display face, tracked .24em) crossfading over `STEP_FADE_MS` (180 ms: the old words fade out while the new fade in,
  then the old span is removed). Close is Core's four-dot diamond (`CLOSE_GLYPH_SVG`: the right dot lit `#E8EEF5`,
  the others `rgba(154,164,174,.38)`) with the word Close. No hero art and no Core emblem (the screen is the game and
  the stars); the runtime no longer passes an emblem or hero art.
- **Hand-off:** when Big Picture loses the foreground (the game's window is up) the exit delay runs as before; its last
  `WARP_MS` (900 ms, all of a shorter delay; `warpPlan`) is the warp: the field speeds up (`warpFrame`: 1 + 46
  ease-in-cubic, the mock-up's curve) and streaks toward the centre with the starfield's own `warp` option, the line,
  steps and Close fade, the logo grows to 1.06 and fades (CSS, `core-ls-warp`, `--core-ls-warp`), then the screen cuts
  to black (`core-ls-cutting`) and goes 60 ms later. With an exit delay of 0 it cuts at once.
- **Reduced motion** (`prefers-reduced-motion`, or the `reduced` dependency): no warp, no settle, no sweep, still stars
  drawn once; every close fades (450 ms) as before.
- **Unchanged:** B (and Escape/Backspace) close it after `CLOSE_IGNORE_MS`, the fail-open timer, the optional timeout,
  stepping aside when Steam asks something (`hand-back`), the exit delay, standing down for Launch Curtain, and the
  settings (Look > Launch screen). Any close other than the hand-off fades.
- `state()` also reports `phase` (`showing`, `ready`, `warp`) and `progress`.
- Tests: `tests/core345fold.test.mjs` B3-B11 (Warp's parts, no emblem or hero, the diamond, the 180 ms crossfade, the
  line's progress, the warp at the hand-off and the cut, reduced motion, the starfield at the device pixel ratio with
  a fake canvas).

### 3.5.2 Warp: sharp icons, and the whole launch covered

Two problems from Vonn's TV (Mark V, 3.5.2).

- **Icons.** The ring's icon was Steam's community icon (`.../steamcommunity/public/images/apps/<appid>/<hash>.jpg`,
  32 px, sometimes 64), stretched at 4K; ROM shortcuts had none. Now:
  - The agent keeps a high-resolution icon per app id (`LaunchIcons.cs`, `LaunchIcons.Windows.cs`,
    `MarkIIIHost.LaunchIcons.cs`): PNG, 256 px wanted, in `%LOCALAPPDATA%\Playhub\LaunchIcons\<appid>.png`
    (`AppPaths.LocalDataRoot`), with `misses.json` (no icon anywhere: tried again after 7 days, or when a key is saved).
  - Sources, in order: SteamGridDB (`/icons/steam/<appid>` for a Steam game; for a shortcut, a search by its name without
    the trailing "(console)" and the best match, never a different game), a square PNG of 256 px or more first, no NSFW,
    humor or epilepsy; then the game's own executable icon at its largest size (its folder from Steam's appmanifest
    `installdir`, the executable chosen by name or initials, never an installer, redistributable, anti-cheat or crash
    reporter; the resource read as data, a 32-bit bitmap encoded to PNG); otherwise nothing.
  - Never upscaled: under 128 px (either side) nothing is shown and Core's emblem stays. Steam's 32 px CDN icon falls
    under the same rule in Warp (`iconShowable`, checked on the image's natural size).
  - The plugin asks through the backend (`main.py` `core_launch_icon`, a PNG data URL, at most 1 MB) after Warp shows;
    the launch never waits (the agent waits at most 8 s, "pending" is asked again once after 3.5 s). The plugin sends its
    favourite and recently played games 90 s after start and every 30 minutes (`core_launch_icons_warm`); the agent looks
    one up every 20 s, never while a game runs.
  - The SteamGridDB key is the one the desktop app stores (`%APPDATA%\Playhub\settings.json`, `SteamGridDbApiKey`, plain
    JSON as the desktop app writes it). The agent reads it at use, sends it only in the Authorization header to
    SteamGridDB's API, fetches images without it from SteamGridDB's hosts only, and never logs it or answers it back.
    Settings > Core > Look > Launch screen has a masked field (`LaunchIconKey`, "saved" in its label once stored, as
    Jarvis's setup); the agent checks the key with SteamGridDB and writes it into that settings file, keeping every other
    setting. A desktop app left open writes its own copy back on its next save.
- **The whole launch.** On Red Dead Redemption's first launch Steam's own screens showed: the hero view, the controller
  layout notice and the light "Running install script" window. Causes: Steam's "ask the user" steps
  (`WaitingOnUserPrompts`, `ShowLaunchOption`) arrive on every launch, and for the next 2 s any modal counted as Steam's
  question, so the install script's progress window opening just after took Warp aside for as long as it stayed up; and
  the fail-open closed Warp 75 s after it showed, while first-run install scripts run for minutes. Now:
  - Steam's progress windows are covered: a dialog with at most one button (Cancel, Skip) during a progress stage, or
    with a progress mark, is Steam working (`launchDialogVerdict`); two or more buttons (Steam's questions: launch
    options, an agreement, a CD key, a cloud conflict) or an error is a dialog that needs an answer. The ask-the-user
    watch ends at Steam's next step.
  - While Warp covers a launch it looks for a dialog that needs an answer every 700 ms (a cloud conflict in the middle of a
    sync, an error): it steps aside, says so ("Warp steps aside (...) and comes back once it is answered") and comes back
    when it is answered. Steam's error (`GameActionShowError`) now takes Warp aside for its dialog and closes it once
    that is answered (a later step, Steam retrying, brings Warp back).
  - The fail-open counts from Steam's last step: 75 s, or 8 minutes after a first-run stage (install scripts,
    redistributables, shaders, updates, file checks, waiting for another operation), never past 15 minutes in all.
  - Stages in Core's words: "Setting up for first launch" (`RunningInstallScript`, `ProcessingInstallScript`), "Preparing
    shaders" (`CheckShaderDepotManifest`, shader processing), "Checking for updates" (`UpdatingAppInfo`,
    `UpdatingVersion`, `UpdatingUserConfig`), in Core's 12 languages; `ShowCDKey`, `ShowGameArgs` and `ShowVR` ask the user.
- Tests: `tests/core3502-warp.test.mjs` (stage mapping, the cover rule, the first-launch run, errors, the fail-open, the
  icon floor, the agent icon path, the key field, the backend), `Source/MarkIII.Tests/Core3502WarpTests.cs` (the
  resolver's choices and parsers, the PNG encoder, the background plan, the settings file kept intact, the key never in a
  log, URL or answer).
- Unverified on the TV: whether Steam draws the install script's window in Big Picture's own document (Warp sits above
  it there; a separate Steam window would still show over Warp), the button and progress classes inside Steam's launch
  dialogs, and the exact names of Steam's shader stages (unknown stages are logged as "unknown" and keep Warp up).

### Mode switches (agent: `ModeTransitionTimeline.cs`, `ModeTransitionVisual.cs`, `SplashScreenService.cs`)

- **Art:** the boot's own 2.5D Core mark from `docs/eternal/brand/boot/layers` (lock, the orbit's far and near halves,
  chamber, six blades, core, world and its gap), written by `tools/gen-core-marks.mjs` into the agent's generated
  `ModeTransitionArt.cs` (with the orbit's centre line, checked against the layers: centre 100,64, radii 86 x 20, -16
  degrees, the world at t = 0.4889), drawn in WPF with the mock-up's finishes at the mock-up's place and size (the mark's
  centre at 960, 450 of a 1920 x 1080 canvas, 2 px a unit, scaled to fit). The stars are Core's starfield
  (`BootPreludeArt.Stars`, the plugin's 420 seeded stars, show profile) on the boot's 1600 x 900 stage, flown at the
  transition's own speed (`ModeTransitionTimeline.Stars`, tested equal to the boot prelude's). The label is
  "GAMING MODE" (platinum `#D6DCE4`) or "DESKTOP" (steel `#9AA4AE`), Core's words in the agent's 12 languages in
  capitals, in Core's display face: the plugin's Rajdhani SemiBold subset as TrueType (`Assets/core-display.ttf`,
  written by the generator from the same WOFF; embedded, written once to `%TEMP%\Core`; Segoe UI Semibold for anything
  the subset lacks). No CORE wordmark, no ring-and-ticks dial (`CoreMarkDrawing.cs` is gone), no `#D7263D` and no
  animation-colour tint: the transition's window is built without the plain splash's glows.
- **Sequence** (Gemini's, in sequence seconds). Into Gaming Mode (2.38 s): the emblem comes in dark (0-0.25); the
  crimson world sweeps once round the orbit clockwise, filling it crimson behind it (0.25-1.60, ease-in-out cubic); the
  three outer blades light in turn clockwise from twelve o'clock (0.55-1.70, ease-out cubic), then the inner ring and
  the pupil ignite to `#FFF7F6` (1.30-1.70); one crimson shockwave from the reactor (1.58-2.38, 1.05 to 2.30 times the
  lock's head); GAMING MODE glides in (1.25-1.67); the stars speed up from 0.020 to 0.075 depth a second. To Desktop
  (1.60 s): it appears lit; the world sweeps back counter-clockwise, draining the crimson (0.25-1.60), the blades dim in
  reverse (0.35-1.45), the pupil goes dark to a faint ember (1.10-1.60); DESKTOP fades in (0.65-1.10); the stars slow
  from 0.045 to 0.002. Gemini's final glide out is the callers' 300 ms hand-off fade (`HandoffFade`, unchanged).
- **Never slows the switch** (owner's change 1): the pace is planned from the last switch in the same direction
  (`ModeTransitionPace`, this agent process; `PlannedRate`). After a switch that took at least the whole sequence, it
  plays at full pace; otherwise (and the first time) it is compressed to the floor (`GamingFloor` 1.2 s, `DesktopFloor`
  0.7 s), so it is lit (or dark) by the earliest hand-off. `SplashScreenService.HideAsync` tells the scene when the
  switch is ready and when its fade starts (`ModeTransitionVisual.Ready`); a full-pace sequence then catches up by that
  moment (`TransitionClock.Ready`: never slower than its own pace, never in less than `CatchUpMin`, 0.35 s). Past the
  sequence, while the switch waits, the core breathes (glow 0.82 to 1.0, 1.8 s cycle). A switch never waits for the
  animation; the hand-off fades from whatever frame is showing.
- **Reduced motion** (owner's change 2; Windows' animation effects off or Core's Gaming Mode animation off): a 250 ms
  crossfade (`StaticFade`) to the steady emblem and label; still stars, no sweep, shockwave or breathing.
- Tests: `MarkIII.Tests/TransitionTests.cs` (Linux: the times, lit and dark states, one shockwave, blade order from the
  layers, compression to the floors, the catch-up, the breath, reduced motion, the stars against the boot's, and that
  the drawing carries no old crimson, ticks, CORE or AnimationColor); `Playhub.ModeTransition.Tests` (Windows: the
  scene's parts, labels and the offscreen render). `node tools/gen-core-marks.mjs --check` covers the art and the TTF.
- TV checks: a quick switch each way (lit or dark by the hand-off, no stall); a slow Gaming Mode start (the core
  breathes, then the hand-off); the next switch after a slow one plays the full sequence; reduced motion; a game launch
  with and without a logo, steps changing, B, and the warp into the game.

## Mark V family (3.5): the keyhole hero, the orb, micro below 64 px

Masters: `docs/eternal/brand/mark-v-brand-master-v6.3.html` and its 58 exported SVGs in `docs/eternal/brand/marks/`;
geometry in `docs/eternal/brand/core-reference-trace-spec.md` (the locked keyhole trace, orbit at -26.76 degrees). The
3.4.6 sections below describe the superseded 2.5D family; its files are in `docs/eternal/brand/archive/mark-iv/`.

- Seven branches: Eternal, Core, Aincrad, Sunny (replaces Log Pose), Netrunner, Jarvis, Latveria. Tokens from the
  master: Eternal `#FF4FB4`, Core `#E0314A`, Aincrad `#B44CFF`, Sunny `#FF7A1A`, Netrunner `#D9F23A`, Jarvis `#22B8FF`,
  Latveria `#2EA043` (each with a highlight and a deep). Eternal's ring has no world dot, by design.
- `tools/gen-core-marks.mjs` runs the master's own functions into `src/coreMarkArt.ts` (`FAMILY_EMBLEMS` orb hero,
  flat, mono, alone, micro; `FAMILY_KEYHOLES` flat and mono; `FAMILY_LOCK_PARTS` the keyhole hero in its layers;
  `FAMILY_ORB_PARTS`; `UPDATE_RING`; the two outlined wordmarks), `screensaver/marks.js`, `BootPreludeArt.cs` and
  `ModeTransitionArt.cs`. `--check` also proves `marks/*.svg` are exactly what the master draws.
- `coreMarkGeometry.ts`: `familyMarkSvg` (the keyhole hero; with `progress`, the v6 update ring: the chrome track whole,
  crimson sweeping the front half 0-50 %, then the back 50-100 %, the world on top), `emblemSvg` and `emblemStyleAt`
  (the micro-alone orb below `ALONE_BELOW_PX`, 64), `coreEmblemSvg` (the screensaver's orb in any world colour).
- Small marks (all under 64 px: Quick Access, the Steam menu's small marks, Downloads, the in-game rail, notifications,
  Jarvis's rows) are the micro-alone orb; the 3.4.14 Jarvis glyph is retired.
- Wordmarks: the Steam menu band and About show the master's CORE BY ETERNAL lockup; the maker line is the outlined
  ETERNAL wordmark. The 3.5 family wordmarks (`coreWordmarks.ts`) are archived.
- Boot: the same 6.6 s timeline; Eternal's keyhole hero draws in (its orbit swept in by a dash mask), six worlds ride
  its orbit, the branch's heart lights in the head, and the zoom lands on the branch's hero orb (`BOOT_HERO_SCALE`).
- Agent transitions: `ModeTransitionVisual.cs` draws the keyhole hero's layers (the open keyhole over a black occluder,
  Core's reactor blades lighting clockwise), 1.6 px a unit.
- Screensaver: the orb bounces with six world colours; Orbit draws Eternal's keyhole; the unlock no longer draws a
  keyhole on the lock (the lock is one). The unlock's motion, and the downward "beaming" stem glow for boot, wake and
  launch, come with the animation spec.
- Icons: app, setup, agent and Gaming Mode ICOs are `docs/eternal/brand/icons/core.ico` (micro at 16-64 px, the hero
  orb at 256); the title-bar PNG, store badge and Decky icon are the micro orb; `cube.png` is the keyhole hero; the
  raster wordmarks are the CORE BY ETERNAL lockup.

## Brand and motion redesign (3.4.6): the 2.5D family, the 6.6 s boot, Gemini's screensaver, one starfield

Supersedes the marks, boot and screensaver details of "Mark IV form (3.4.3)" below where they differ. Masters (Vonn,
Dec 4, all in `docs/eternal/brand/`): `gemini-family-sheets-2026-12-04.html` (marks), `gemini-boot-sequence-2026-12-04.html`
(boot), `gemini-screensaver-2026-12-04.html` (screensaver), `gemini-2.5d-spec-2026-12-04.txt` (the written spec). Key
frames, icons and the family row from the shipped code: `docs/eternal/brand/mockups/3.4.6/`. Review page (not shipped):
`preview/core-346-preview.html` (`node preview/build-preview.mjs`).

### Marks

- `tools/gen-core-marks.mjs` runs the family sheets' own `heartMarkup()`, `buildEmblemSVG()` and `buildDepthLockSVG()`
  and writes: `src/coreMarkArt.ts` (per branch: the hearts, the emblem's Hero, Flat, One colour and Alone, the family
  mark whole and in layers; the screensaver's emblem template; the boot stage), `screensaver/marks.js` (the emblem
  template, Eternal's family mark, the family colours, and `src/coreStarfield.ts` transpiled), the agent's
  `BootPreludeArt.cs` (the boot's spark and the starfield's 420 stars) and `docs/eternal/brand/marks/2.5d/*.svg`
  (every branch and variant, and the 128/64/32/16 px renders). `--check` (run by `tests/coreForm.test.mjs`) fails on
  any stale copy. Every SVG is standalone (viewBox, width, height); ids carry branch and variant (`eRing-core-hero`,
  `dPlatHead-core-lock`); Flat and One colour carry no defs; orbits are native elliptical arcs.
- Family colours (locked): Eternal `#FF4FB4`, Core `#E0314A`, Aincrad `#B44CFF` (highlight `#D46BFF`, deep `#5B1FA8`), Log Pose `#FF8A1F` (Mark V: Sunny `#FF7A1A`), Netrunner `#D9F23A`,
  Jarvis `#39D0FF`. The family mark is the solid platinum keyhole (never hollow) with bevels, satin face, the orbit at
  -19.5 degrees and the branch's world (Eternal has none).
- `src/coreMarkGeometry.ts`: the family mark's orbit (centre 160,96; 98 x 29; -19.5 degrees), `familyMarkSvg` (with the
  update screen's progress fill riding both halves of the orbit from Core's world), `emblemSvg` (Alone below 48 px),
  `coreEmblemSvg` (any world colour). `src/coreMarks.tsx` keeps its components; `CoreEmblem` goes Alone below 48 px
  (the Dashboard's 40 px brand mark is now the heart alone); `CoreMark`, `OrbitProgress`, `FamilyRow`, `CoreAbout` use
  the family mark.
- App, setup, agent and Gaming Mode icons and the title-bar PNG: `docs/eternal/brand/tools/render_icons.py . --write`
  (family mark from 48 px, the heart alone at 16 to 32 px).

### Boot sequence (6.6 s)

`src/coreBootTimeline.ts` ports the master's `renderBoot(t)` number for number on its 1600 x 900 stage:
spark 0.00-0.68, Eternal draws in 0.56-1.45 (keyhole rises 14 px, orbit sweeps in, neck shadow, diamond glints), the
five worlds stagger 60 ms apart and glide 27 degrees, four fade 2.15-2.65, light-arc 2.58-3.08, Core's heart ignites on
the solid head 2.88-3.48 (easeOutBack), zoom 3.55-4.75 (1 to 1.88) with stem and orbit fading and the hero bezel
(3.82-4.55) and hero orbit (4.05-4.72) emerging, breathing from 4.6, CORE 4.35-4.95 (tracking 0.48em to 0.34em),
hand-off 5.85-6.56, Core's Home (`[data-core-home-one]`) slides up 18 px 6.02-6.60. `src/coreBootPlayer.ts` draws it as
one overlay: the master's own scene (SVG), Core's starfield (canvas, show profile) and the wordmark. It can play any
branch (`branch`); Core plays Core.

- **The split** is at `HANDOFF_AT` = 0.42 s: the agent (`BootSequenceVisual.cs`, `BootPreludeTimeline.cs`) draws the
  stars and the spark scaling in and turning, and holds that frame (stars still drifting) until Big Picture is ready.
  The plugin holds the identical frame (the same seeded stars, placed by the cue's clock: `skyStart` from the cue's
  `ageMs`; the agent's from `BootHandoffWriter.StartedAt`). The splash fades onto that identical frame, then writes
  `handedOff`, and the plugin plays the rest (variant `handoff`, 6.18 s).
- **First frame (3.4.9, N3):** the clock starts on the splash's first presented frame (`ContentRendered`): the cue is
  written, the stars drift and the skip input listens at once. Only the spark and its sound wait for the TV wake at
  power-on (`WakeTvForBootAsync`, at most `MaxStartDelay` 6 s) or for Big Picture being ready, whichever is first.
  Before, everything waited for that gate, so a TV already showing the PC sat on a still frame (stars at second 0, no
  spark) for up to 6 s. `agent.log` times each stage: *Gaming splash requested N ms after the agent process started*,
  *first frame rendered after N ms*, *Boot sequence: first frame on screen*, *spark started N ms after the first frame
  (the TV is ready / the TV wait timed out / Big Picture is ready)*, *held frame reached*, *Big Picture ready N ms after
  the first frame*.
- **Wake:** Core's part alone (the hero emblem ignites, holds, recedes into Home), 1.7 s. **Skip:** any button, 0.25 s
  fade, the sound stops. **Reduced motion:** cross-fades only, 2.8 s (wake 1.0 s). **Preview:** Look > Play the boot
  sequence (`full`).
- **Sound** (`src/coreBootSound.ts`): the master's four synthesised cues (spark 0.05, eternal 0.62, family 2.20, ignite
  3.05). The agent plays the spark (its WAV, `Assets/eternal-core-boot.wav`, rendered from the same numbers by
  `docs/eternal/brand/tools/render_boot_spark.py`, replacing the old recorded sound); the plugin plays the rest through
  Web Audio. Windows' volume and mute apply; never while a game runs; `localStorage["core.ui.boot-sound"] = "off"`
  silences it (no Look switch yet).

### Screensaver (Gemini's page)

`screensaver/main.js` and `index.html` follow Gemini's page; the state interface is unchanged
(`window.__playhubCircles.update`: clock, date, weather, cards, locale, mode). 60 fps while awake (30 once dimmed,
paused while hidden), drawn at the device pixel ratio; every emblem colour and Eternal's lock are decoded on resize;
the minute's words and formatters are worked out once a minute; the clock's stars are sampled from a 640 x 240 canvas.

- **Bounce** (default): Core's 2.5D emblem; each wall hit gives its world the next family colour, a coloured ripple
  ring where it touched and a 3.5% elastic recoil; a corner glints (four-point star) and sends the stars past in radial
  speed streaks. **Orbit:** Eternal's family mark with the five worlds circling (one turn in 42 s), each on a dark
  halo.
- The minute's clock (gather 2.3 s, hold 4.0, scatter 2.3), date and weather beneath it. Half a minute later the **Now
  Playing bar** fades in and out at the bottom (6.5vh), offsets -48/0/+48 px by minute and a slow drift: frosted dark
  glass, album art with a crimson edge, the 3-bar equalizer by NOW PLAYING, title and artist on one line, elapsed /
  total, a slim crimson progress line. It shows only for a playing song: `saverCards` marks Awesome Mix's card
  `music: true` and passes `position`/`duration` (seconds) as `elapsed`/`total` when published; Jarvis notices and
  recent games no longer show on the saver. Burn-in dimming is unchanged.
- **3.4.8 corners and the Eternal Unlock** (Vonn's spec): a corner rings two rings from the hit (white-platinum
  `#E8EEF5` 680 ms / 92 px, then 90 ms later the new family colour 1120 ms / 158 px), sprays 16 stardust sparks inward
  along the rebound (drag 0.94 per 60th) and lights a family-colour halo behind the glint, which turns as it fades.
  Each corner hit keeps a small pulsing beacon 18 px in. The fourth unique corner plays the 6.8 s unlock: the emblem
  glides to (50%, 48%) into Eternal's lock as the beacons become beams; a keyhole is carved in the stem; a platinum key
  comes in from the viewer and seats; the whole lock turns 90 degrees left; the worlds spin up with trails, an
  overload glow and tremor; it bursts (30 shards, 54 sparks, a 7-ring shockwave, warp, a 0.48 s flash); Core's emblem
  is reborn in crimson and the bounce carries on from the centre (spinBoost 1.4, corners back to 0/4). Mode changes,
  hiding, dimming, a resize or leaving cancel it and forget the corners; reduced motion skips all of it. Timeline and
  particle maths in `logic.js` (`unlockAt`, `markCorner`, `spray`, `stepParticles`); `__playhubCircles.cornerHit(key)`
  is the corner-hit preview (preview page buttons), `snapshot()` reports state for tests.

### Starfield (one generator)

`src/coreStarfield.ts` is the only star generator: Core UI's canvases (`coreUi.ts`, `CoreStars.tsx`), the boot (plugin
and, through `BootPreludeArt.cs`, the agent) and the screensaver (transpiled into `marks.js`). Gemini's depth model:
stars at depths 0..1 flown through slowly, size and brightness by depth (near stars larger, brighter, faster), 4.8%
Core crimson, a few twinkle, a few larger and softer. Profiles: `show` (boot, saver: Gemini's numbers, warp streaks)
and `ui` (slower, capped at `STARFIELD_MAX_ALPHA` so `#9AA4AE` text keeps 4.5:1). 60 fps where it runs.

## Mark IV form (3.4.3): marks, boot sequence, screensaver

The settled brand (`docs/eternal/brand/`, design guide "Mark IV form") in the interface. Key frames rendered headless
from the shipped code: `docs/eternal/brand/mockups/3.4.3/`.

### Marks

- `tools/gen-core-marks.mjs` copies the masters into code, nothing redrawn: `src/coreMarkArt.ts` (the family lock, the
  orbit's two halves and each branch's socket, heart and world; Core's emblem; the reactor's six blades),
  `screensaver/marks.js` (the emblem with its world as a placeholder colour, Eternal's family mark),
  `screensaver/core-display.woff` (Core's display face from `src/coreFonts.ts`) and the agent's
  `GamingMode.Services/BootPreludeArt.cs`. `node tools/gen-core-marks.mjs --check` (run by `tests/coreForm.test.mjs`)
  fails when a master changed and the copies did not.
- `src/coreMarkGeometry.ts` (pure): the orbit (centre 100,64; 86 x 20; -16 degrees; measured from
  `boot/layers/Lfront.svg` and `Lback.svg`), Core's world at t = 0.4887, the family colours, `familyMarkBody` (ids
  prefixed per instance), the progress ring (`orbitPath`, `orbitDash`), `markOf("3.4.2")` = Mark IV, Update 2.
- `src/coreMarks.tsx`: `CoreEmblem` (the plain reactor below 32 px), `CoreMark` (any branch), `CoreLockup` (mark, CORE,
  by Eternal), **`OrbitProgress`** (Core's mark, its orbit filling with crimson from Core's world, clockwise;
  `progress` 0..1, or none for a short travelling arc; `role="progressbar"`), `FamilyRow`, `CoreAbout`. The update
  screen (the Dashboard's Updates page, `CoreUpdatesPanel.tsx`) uses it while Core installs: the download's progress
  fills the orbit, and while the download is checked and the setup starts the arc travels.
- Where they are: the Quick Access tab icon is the plain reactor in one colour with a crimson heart
  (`src/PlayhubIcon.tsx`); the Steam menu's logo is the CORE by Eternal lockup (3.4.8: `CORE_MENU_LOCKUP` in `coreUiStyles.ts`, Core's family
  lock with CORE and by Eternal); Core's emblem (`CORE_RING_MARK_SVG`) marks the Downloads empty state; the Core lockup heads the Control Center (`ControlCenter.tsx`, Quick Access only); About is
  Quick Access > Core > Look > **About Core** (a modal: the hero mark, CORE by Eternal, the Mark in crimson with its
  Update number from the agent's version, the Playhub and Andrea Sgarro credit, the six family marks with Core
  highlighted).
- Colours: crimson is Core crimson `#E0314A` (was `#D7263D`) and the old steel `#C9D1D9` is platinum `#D6DCE4`
  everywhere in the plugin (palette, stylesheet, Home, the game view, the store theme, the top bar runtime in
  `main.py`); `CORE.platinum` and `CORE.night` (`#0B0710`) are new. White text on `#E0314A` is 4.46:1 (was 5.0:1 on
  `#D7263D`): fine for bold labels, short of 4.5:1 for small text (`tests/corePalette.test.mjs` now asks 4.4).
- Not yet placed: the emblem leading the top bar beside the screen name (Steam's header has no screen-name element
  Core owns; it belongs with the top bar work), and the WinUI desktop app's splash (`Source/Playhub` `SplashLogo`).

### Boot sequence (Mark IV)

The approved 8.7 s: glint 0.9, Eternal assembles 1.4, the family 1.6, the dive 0.8, Core 3.0, Home 1.0
(`src/coreBootTimeline.ts`, pure; preview `brand/boot/Core-boot-preview.mp4`, `brand/source/anim.py`). It is split
where it naturally hands over, at full crimson:

1. **Power-on, the agent** (`BootSequenceVisual.cs`, WPF, before Big Picture exists): the glint, Eternal's mark rising out
   of it with a streak once round the orbit, the five worlds riding the orbit (behind and in front of the lock) until
   Core's settles front and centre. There it waits, Core's world breathing, until Big Picture is ready
   (`SplashScreenService.ProceedBootSequence`, called by `SteamThemeStartupCover` on Ready); then it dives into Core's
   world until crimson fills the screen: the camera zooms 64x into Core's world (radius 7 at the orbit's front, so it
   covers the whole scene) and the crimson veil is opaque from 80 % of the beat on, so the prelude's last frames are
   solid `#E0314A` (`DIVE_ZOOM` / `diveCrimson` in `coreBootTimeline.ts`, `DiveZoom` / `DiveCrimson` in
   `BootPreludeTimeline.cs`; the last WPF key frame is the dive's last frame exactly). Every key frame is sampled at 30 fps from `BootPreludeTimeline.cs` (the same
   numbers as the plugin; `MarkIII.Tests/BootTests.cs`), geometry from `BootPreludeArt.cs` (vector, sharp at 4K).
2. **The hand-off cue:** `%APPDATA%\GamingMode\core-boot-cue.json` (`BootHandoffWriter`): `{kind: boot|wake, id, at,
   state: prelude|handedOff|skipped, reducedMotion}`. The agent writes `prelude` when the prelude starts, `handedOff`
   just before the splash fades, `skipped` on a skip or when the curtain stepped aside without Big Picture.
3. **Big Picture, the plugin** (`src/coreBoot.ts`, `src/coreBootPlayer.ts`): on load it reads the cue
   (`core_boot_cue`, `quick_settings/core_boot_cue.py`, read-only, fresh for 3 min), puts up the same crimson as one
   SVG overlay over Big Picture's main window, holds it until the cue says `handedOff` (at most 25 s, then it fades
   away), and plays Core's beat and Home (variant `handoff`, 4.0 s): out of the crimson onto Core's mark with the
   reactor dark (the mark is centred at its final size from the beat's first frame, under the crimson, and the crimson
   lifts off it: no zoom of its own, so the dark, sweep, ignite and full frames never jump), the six blades lighting clockwise, the core igniting white-hot, crimson light flooding down the stem,
   one breath, then the mark gives way to the starfield and Home. A cue is played once (ids kept on Steam's window).
4. **Wake from sleep:** the agent no longer draws the wake sequence; after the TV gate it writes a `wake` cue and the
   plugin plays the Core beat alone, out of black (1.5 s). Ending the screensaver with a button plays the same beat.
5. **Skip:** any button or key. In the agent: black, `skipped`, the splash closes as before; the plugin then plays
   nothing (or leaves at once if it was holding crimson). In the plugin: a 0.25 s fade to Home.
6. **Reduced motion** (Windows animation effects off): no movement, no zoom: Eternal's mark fades in and gives way to
   crimson (agent, 1.6 s), Core's lit mark fades in and out (plugin).
7. **Preview:** Quick Access > Core > Look > **Play the boot sequence** plays all 8.7 s over Big Picture.

The boot sound (`eternal-core-boot.wav`) still plays at the start of the prelude; it was cut to the Mark III timeline,
so a sound cut to the new one is a separate brand task. The wake beat has no sound.

### Screensaver (Mark IV)

`screensaver/` (copied into Steam's `uioverrides` by `install_circles_screensaver`): `index.html`, `logic.js` (pure,
`globalThis.CoreSaverLogic`), `marks.js` (generated), `main.js` (drawing), `core-display.woff`.

- **Bounce** (default; the DVD theme is never abandoned): Core's reactor emblem bounces round the starfield; each wall
  hit gives its world and glow the next family colour (crimson, purple, tangerine, green, cyan); a corner (both walls,
  or one wall within 6 px of the other) glints, rushes the stars and adds to a quiet count top right (kept in the
  saver page's localStorage). A faint dotted trail of the last four seconds.
- **Orbit:** Eternal's lock with the five worlds circling slowly on a wider orbit (one turn in 48 s), behind and in
  front of the lock.
- Both: the clock (Steam's own clock text), date and weather in Core's display face, platinum, low and quiet; cards
  that fade in and out bottom right (first after 12 s, 9 s each, 26 s apart): Awesome Mix's track, Jarvis's notices,
  the most recent game of the last 30 days (Steam's own hero or portrait art); burn-in care: the clock, count and
  cards drift, the mark in Orbit drifts, the screen dims to 40 % after 10 minutes and goes black (nothing drawn) after
  30.
- Style: Quick Access > Core > Look > **Screensaver style** (Bounce, Orbit; `core.ui.saver-mode` in Steam's
  localStorage; `src/coreSaverCards.ts`), text in 12 languages (`src/coreLookLocale.ts`). The plugin pushes `mode`,
  `labels`, `cards` and `weatherText` with the clock every 1.5 s while the saver runs.
- Card sources are contracts on Steam's shared window, each optional: `__eternalAwesomeMixNowPlaying = {title,
  artist?, art?, playing?}` (**Awesome Mix does not publish it yet**: until it does, no music card) and
  `__eternalJarvisNotices = [{title, body?}]` (no publisher yet either). Only `https:` images reach the page.

Key frames: `node tools/render-core-frames.mjs` renders `docs/eternal/brand/mockups/3.4.3/boot-*.png` from the same
code (boot-4 the dive inside Core's world, boot-4b its solid crimson end, boot-5 to 8 Core's mark in one place).

Tests: `tests/coreForm.test.mjs` (marks, generator check, components, the boot timeline, continuity across every beat
and variant (the visible mark's size and the camera never jump; the dive's last fifth is solid crimson and the agent's
numbers match; the Core beat keeps one transform), the player in jsdom, skip, the hand-off hold and timeout, cues, bounce physics, colour cycling, corners,
burn-in, drift, cards, the mode setting, 12 languages), `tests/circlesScreensaver.test.mjs` (the saver page in a vm:
drawing, walls, colours, Orbit, text, burn-in, cards), `tests/test_core_boot_cue.py`, `MarkIII.Tests` (the prelude's
timeline, the cue's JSON and writer).

### TV checklist (3.4.3)

1. Cold boot: glint, Eternal, the worlds, Core's world front and centre (breathing while Steam loads), the dive into
   Core's world ending on solid crimson (no pale pink), then Core's mark coming out of the crimson already centred at its
   final size (no jump between the dark reactor and the lit one), then Core's beat over Big Picture with no black or flash between them, and Home. `agent.log`: *Boot sequence
   finished*; console: `[Core] Boot sequence: boot cue (handedOff), playing handoff` then `finished`.
2. Press A during the prelude: black, then Big Picture with no crimson. Press A during Core's beat: Home at once.
3. Sleep and wake in Gaming Mode: the Core beat alone (about 1.5 s) over Home; none with a game open.
4. Windows animation effects off: fades only, both halves.
5. Quick Access > Core > Look: Screensaver style, Play the boot sequence (all 8.7 s, sharp at 4K), About Core (Mark IV,
   Update 3, the credit, six marks with Core highlighted). The Core tab icon on the rail, the Steam menu's emblem, the
   lockup atop the Control Center.
6. Screensaver: Bounce changes colour on each wall, a corner glints and counts; Orbit; the clock, date and weather; a
   recent game's card appears after about 12 s (does the saver page load `steamloopback.host` art?); dims after 10
   minutes; a button wakes into the Core beat.
7. The app, setup and agent icons and the taskbar show Core's family mark (the plain reactor at 16 to 32 px).

## 3.3.4: what the second TV pass found, and what changed

The TV showed most phase 1 rules not taking effect. Two causes:

1. **CSS Loader's old "Core" theme was still active** (its wordmark, grey-blue focus and grey "MENU" footer) and won over
   Core UI. Nothing in Core installs that theme; the app's *Core profile* button did re-extract `themes.zip` over the
   user's `config_USER.json` files, which can switch bundled themes back on. Now (`ExtraService.ExtractThemesKeepingUserConfig`)
   an existing `config_USER.json` is never overwritten. With Core UI on, Core also switches the legacy themes `Core` and
   `Core Accents` off once per start and whenever Core UI is switched on (`src/coreCssLoader.ts`, `core_ui_legacy_themes`
   in `main.py`): `"active": false` in their `config_USER.json`, recorded in `%APPDATA%\GamingMode\core-ui-css-themes.json`,
   then CSS Loader is told through its own `set_theme_state` (Decky's plugin-call route, legacy route as fallback) or
   reloaded. Core UI off switches back on exactly the themes Core switched off. The user's other themes are never
   touched; the snapshot lists every theme and whether it is on.
2. **Every selector was inferred, never observed.** The snapshot below records the real DOM so the next fixes are exact.

Core UI's rules now win regardless: every class target carries `:not(#core-ui-boost)` (an id's weight; no element has
that id), and Core UI's `<style>` is moved back to the end of `<head>` whenever another stylesheet (CSS Loader's) is
appended after it (`laterStylesheet`, counted in diagnostics as `restyled`).

### The selector table

`CORE_UI_TARGETS` in `src/coreUiStyles.ts` lists every element Core UI aims at by name, with each way of finding it,
best first. A strategy is a template: `{map.Key}` stands for that class map's class (the strategy is dropped when the map
or key is missing), anything else is plain CSS. The 3.3.4 rules (Quick Access selected tab and rows, the Library's tabs and
capsules) and the snapshot read this table, so a fix after the snapshot is one line there.

### The snapshot

Written by the plugin backend to:

    %APPDATA%\GamingMode\diagnostics\core-ui-snapshot.json

(the user's roaming AppData; a service account's `systemprofile` is never used), overwritten each time, at most about
2 MB. It is captured 5 seconds after Core UI applies, then 1.5 seconds after each surface is first seen (at most one
write every 3 seconds), and on demand from Quick Access > Core > Look > **Save Core UI snapshot** (`src/coreUiSnapshot.ts`).

Format (JSON, `kind: "core-ui-snapshot"`, `format: 1`):

- `reason` (`start`, `opened: <surfaces>`, `manual`), `capturedAt`, `screen` (`width`, `height`, `dpr`, screen size).
- `coreUi`: `applied` and `skipped` rule ids, `mapRoutes` (per class map: `classic`, `findVar`, `scope` or `missing`),
  `selectors` (the selector table resolved: each strategy and the selector it gave, or none).
- `documents`: per Steam document, `main` (the Big Picture window) or a popup, its path, size, DPR, and where Core UI's
  stylesheet sits (`coreStyleLast`, `stylesAfterCore`).
- `surfaces`: one record per surface key: `steam-menu`, `qam`, `qam-rail`, `qam-title`, `qam-content:<tab index>:<label>`
  (one per Quick Access tab opened), `context-menu`, `library-tabs`, `library-collection-tile`, `library-grid`, `home`,
  `footer`, `top-bar`. Each has `doc` (index into `documents`), `via` (the target and selector that found it), `rect`,
  `ancestors` (six levels up) and `tree`: at most 6 levels and 400 nodes, breadth first. A node is `t` (tag), `c`
  (classes), `d` (data-* attribute names), `r` ([x, y, w, h]), `s` (computed styles that differ from the default: `bg`,
  `img` as a type only (`url`, `linear-gradient`), `op`, `pos`, `top`, `bot`, `mh`, `ov`, `z`, `br`), `m` (the Core UI
  rule ids whose selectors match it), `cover: 1` (opaque and over 30% of the surface), `l` (a label of at most 30
  characters; never on the grid, Home or the top bar), `k` (children) and `more` (children left out).
- `diagnostics` (the Starfield's state, full height, `restyled`), `icons` (the icon store's last answer: `ok`, `folder`,
  `errors`, counts; and per Library tab its title, key and icon source: `user-name`, `user-key`, `original` or `none`),
  `cssLoader` (loaded, the legacy guard's last result, `<style>` counts per document).
- `backend` (added by `main.py`): the file path, the icon folder (`folderExists`, `mapExists`) and CSS Loader's themes
  (`themes`: folder, name, active, installed; `active`; `legacyActive`; `legacyRecord`).

No text beyond those short labels, no input values, no URLs with queries, nothing the user typed.

### The user's icons (3.3.4)

`get_core_icons` now looks in every candidate AppData folder (`%APPDATA%`, then `<home>\AppData\Roaming` from Decky's
user home, `%USERPROFILE%` and `~`, never `systemprofile`) and takes the one holding `map.json`. The backend logs
`Core UI icons: ok=... folder=... tabs=...` and the frontend logs `[Core UI] icons loaded` or `icons not loaded (...)`
once per change; the snapshot shows which source each tab used.

### Other 3.3.4 changes

- **Quick Access:** rail icons 30px (`CORE_RAIL_ICON_PX`, `src/coreRailIcons.ts`) for Core, Jarvis and the Eternal
  plugins; the glyphs were redrawn for that size (one fill colour, cut-outs as holes, no hairlines, tight square boxes).
  The selected tab is gunmetal through every way Steam may mark it (`qamTabSelected`). Decky's plugin list and every
  `ButtonItem`: gunmetal rows, steel text, focus raised gunmetal with the square crimson left bar (never Steam's white);
  dialog field wrappers clear.
- **Library tabs:** icon (24px) and label on one line with an 8px gap; tabs transparent in steel; **one** marker per tab,
  a 28 x 3px underline centred under the label, shown only on hover or focus (the family tone) and on the open tab
  (crimson); every other underline or marker on the tab is removed (`libraryTabCss`).
- **Collection tiles:** gunmetal cards, at least 160px tall, the icon centred, the collection's name below
  (`data-core-name`), the tone as a 3px bar along the bottom edge; Steam's collage and label hidden only on tiles Core
  draws an icon for (`collectionTileCss`).
- **Library grid:** capsules drawn at 84% inside Steam's slots (`CORE_LIBRARY_CAPSULE_SCALE`), so even black gutters
  show; Steam's slots, columns and focus order are unchanged (more columns needs the snapshot).
- **Stars:** density follows the surface's area (`starsForArea`: the Steam menu keeps 160, a full page up to 420), one
  star in nine is a larger "near" star at the ceiling, and the fade reaches the ceiling sooner. The ceiling (24%) is
  unchanged, so `#9AA4AE` text keeps 4.5:1.
- **Jarvis brief:** a hero panel (`src/CoreBriefHero.tsx`, data in `src/coreBrief.ts`, text in `src/coreBriefLocale.ts`):
  greeting, date, time and the Decky weather plugin's line (`window.__deckyWeatherTopbarState`), a Continue card (the
  last game's hero art, title and time played; A plays it, X opens its page), the Club's pick (art and days left), chips
  (Steam update waiting, downloads in progress, Forge mod updates; achievements nearly done is wired but has no source
  yet), and Jarvis's orb (slow opacity pulse, still under reduced motion) with **Talk to Jarvis**. Inside its own error
  boundary; the 3.3.3 lines are the fallback.

## 3.3.8: how class maps are found (Quick Access was unstyled)

The 3.3.7 snapshot from the TV showed `mapRoutes.quickaccess = "missing"` and `mapRoutes.gamepaddialog = "missing"`, so
every Quick Access rule was skipped (`qam-panel`, `qam-clear`, `qam-title`, `qam-tabs`, `qam-tab-selected`,
`qam-rail-icons`, `qam-tabs-footer`, `qam-footer-shadow`, `qam-controls`). Each matcher hung on one key Steam has since
dropped: `TabContentColumn` (Quick Access) and `FieldChildren` (dialog fields, the rows of Decky's plugin list).

Now every map is recognised by a **signature** (`CORE_UI_MAP_SIGNATURES` in `src/coreUiStyles.ts`): `all` (at most three
keys Steam has carried for years), `any` groups (at least one key of each; a renamed or dropped key has siblings that
stand in for it) and `none` (keys that rule out a lookalike). Rules that used to need one key take `needsAny`:
`qam-clear` needs any of `TabContentColumn`, `AllTabContents`, `ContentTransition`, `TabGroupPanel`; `qam-panel` any of
`Menu`, `QuickAccessMenu`, `Container`; `qam-tabs` any of `Tabs`, `TabsWithFooter`, `TabList` (and clears the new
`TabList` and `BottomTabs`). The Quick Access row targets also resolve under `QuickAccessMenu` and `Container`, and
`library-page` / `library-grid` no longer write a selector for an optional key that is missing.

When a map is still not found, Core walks every class map once and records the closest one (the share of the
signature's keys it has, which keys it lacks, and its key names only, never hashed classes) in the snapshot under
`coreUi.mapCandidates`, and logs `[Core UI] class map <name> not found; closest module (<n>%) lacks <keys>` once. The
next fix is one look at the snapshot.

The real key lists (Steam client, November 2026, read through Steam's CEF debugger) are test fixtures in
`tests/fixtures/steam-class-maps.json`, and `tests/coreUiMatchers.test.mjs` runs every matcher against them:

- Quick Access, webpack module 34544: `PopupBody, ViewPlaceholder, FullHeight, Expanded, QuickAccessMenuEmbedded,
  OSKActive, HeaderAndFooterVisible, IMEVisible, QuickAccessMenuEmbeddedContainer, Open, Title, Container, VR, OOBE,
  QuickAccessMenu, HeaderContainer, Menu, BottomTabs, TabList, Tabs, TabsWithFooter, Tab, Selected,
  ItemFocusAnim-darkerGrey, ItemFocusAnim-darkerGrey-nocolor, ItemFocusAnim-translucent-white-10, VoiceTab,
  ItemFocusAnim-green, Blocked, TabPanelHidden, FriendsTitle, FriendsListTabPanel, PanelOuterNav, PanelExitAnchor,
  TabGroupPanel, FooterBoxShadow, Footer, AllTabContents, ContentTransition, ActiveTab, Up, Enter, EnterActive, Exit,
  ExitActive, Down, KeyboardButton` (no `TabContentColumn`).
- Dialog fields, webpack module 2053 (the keys read; the module has more): `Field, FieldLabel, FieldDescription,
  FieldChildrenInner, FieldChildrenWithIcon, FieldLeftColumn, FieldRightColumn, Button, Toggle, ToggleRail,
  ToggleSwitch, DropDownControlButtonContents, QuickAccess-Menu` (no `FieldChildren`, no `DropDownControlButton`).

### Home in 3.3.8: Consoles and Club only

The user's call from the TV: Home's tabs are now **Consoles** (the default) and **Club**. The Jarvis brief tab (with
its hero) and the On this day tab are gone; Steam's What's new, Recommended and Friends stay removed. A remembered
active tab that pointed at a removed one (`WhatsNew`, `Recommended`, `Friends`) opens Consoles (`activeHomeTab`,
`RETIRED_HOME_TABS` in `src/coreHomeTabs.ts`). The On this day settings section left Quick Access > Core, and
`HomeNews.tsx` no longer wraps Home in `HistoryTabs` (`DailyHistory.tsx` stays in the tree, unused). `CoreBriefHero.tsx`
is deleted; `src/coreBrief.ts` (the brief's data, pure and tested) stays dormant for the next Home pieces. Jarvis keeps
his top-bar orb, his Quick Access tab and the listening pill. No UI text says "sir" any more (the greetings and the
Club's line); the forms of address stay in Jarvis's spoken and chat replies. The Consoles tab's redesign (every
console as a logo tile) comes in the next build.

Home's capsules (TV at 1348 x 758: the focused one grew out of its row and off the screen): Steam's capsules on Home are
drawn at `CORE_HOME_CAPSULE_SCALE` (0.8) inside their slots, with the crimson ring inside the capsule and no lift; Core's
own shelf tiles are 120 x 180 (were 150 x 225) with the ring inside. The Library keeps its own capsule rules.

### Home's tab row (3.3.8)

Home's tabs (Consoles, Club) are Steam's tabbed page, the same `tabbedpage` classes as the
Library, but the `library-tabs` rule is scoped to the Library, so Steam's pill (`rgba(255,255,255,.15)`, 64px radius)
still showed. The `home-tabs` rule gives them the Library's single marker (transparent tabs, steel text, one short
crimson underline on the open tab, no pill) over a clear row, so Home's stars show through it. Its scope is Steam's
tabbed page that holds Core Home's content: `CoreHomeTabs` wraps each tab's content
in `<div data-core-home-tab style="display: contents">`, and the rule targets
`{tabbedpage.GamepadTabbedPage}:has([data-core-home-tab])` (with `{gamepadui.BasicHome}:has(...)` as the fallback). The
Library's and a game page's tab bars are not touched.

### The TV's viewport (3.3.8)

Big Picture on the 4K TV runs at **1348 x 758 CSS px with devicePixelRatio 2.85**, not 1920 x 1080. Sizes Core sets in
CSS px were checked against it:

- Starfield density: `STARFIELD_AREA_PER_STAR` was chosen for a 400 x 1080 menu; at 758 tall the Steam menu drew about
  110 stars and a full page about 380. Now 1900 CSS px² per star: the menu (about 400 x 758) keeps its 160 and a full
  page reaches the maximum (420).
- Rail icons (30px in Steam's 48-56px rail cell), Library tab icons (24px), the tab marker (28 x 3px), the menu logo
  band (80px, 44px mark) and Jarvis's orb (12px): kept. They sit inside Steam's own CSS-px layout, which Steam already
  sizes for this viewport (close to the Steam Deck's 1280 x 800), so they keep their proportion to Steam's elements.
- The Starfield canvas is sized in CSS px, so at devicePixelRatio 2.85 its stars are upscaled (soft). Left as is for
  now; a device-pixel canvas is a possible follow-up.
- Jarvis's listening pill is drawn by the Gaming Mode agent (native, Windows DPI), not by Core UI's CSS.

### Starfield canvases can no longer outlive their page (3.3.8)

TV: after leaving a ROM page of The Collector, a black band with drifting stars covered the bottom half of every page
(Downloads, Settings, a Steam game page). The page host's canvas had stayed: The Collector removes its stylesheet when
its page closes, the element can stay in Steam's tree, and a canvas positioned against an element that is no longer its
containing block was free to sit anywhere on the screen. Now:

- a canvas is drawn only while its surface is on screen: the runtime sets `data-core-ui-live` when it paints it and
  removes it the moment the surface is off screen; without it the stylesheet hides the canvas (`display: none`);
- a plugin's page counts only while its plugin paints it (a transparent background means the plugin let it go);
- the host is checked on every pass to be the canvas's containing block (made `position: relative` if it went static),
  and a page host's canvas is never taller than its host (`max-height: 100%`, no viewport-tall fallback);
- every sync sweeps: a surface whose element left the page, or whose canvas left its element, is released, and any
  Starfield canvas that belongs to no live surface is removed; a MutationObserver runs the same sweep as soon as nodes
  are removed (a route change), not only on the one-second sync.

Tests (`tests/coreUi.test.mjs`): ROM page to another route leaves no canvas, layer or attribute; a page kept in the
tree but no longer painted has its canvas hidden and stays its containing block; orphaned and stray canvases go.

### Quick Access tabs no longer flicker (3.3.8)

TV: tabs kept appearing and disappearing, every tab carrying an inline `display: flex !important`. The cause was
`src/qamTabVisibility.ts`: it wrote `flex` or `none` on every managed tab, on every DOM mutation (its own style
writes and React's included) and every 500 ms, from a map `qamLayoutRuntime.ts` rebuilt from whichever tab array React
had rendered last, so two arrays gave two answers and the observer fought React. Now the map comes from the user's
hidden list alone (only `steam:<key>` entries), only hiding is ever written (a tab to show is left as Steam renders
it), Decky's tab (999), Core's tab, Jarvis's and the layout's plugin shortcuts can never be hidden, a hide applies only
to a node whose `aria-label` still matches the one first seen for that id (an id Steam re-assigns is left alone), and
mutations are coalesced into one pass per 120 ms, for added or removed nodes only. Tests: `tests/qamTabVisibility.test.mjs`
(protected ids, a re-assigned id, the debounce and no pass for style changes) and `tests/qamLayoutRuntime.test.mjs`
(the same answer for different render arrays). The Quick Access window's width (855 of 1348 px on the TV) is Steam's:
Core's full-height code writes only height, box-sizing and overflow.

### The top bar's search and Steam's dialog rows (3.3.8)

- `search-field`: the universal search inside `{header.Header}`, found as the header's element that holds the
  `<input>` (no hashed class): a square gunmetal field, steel text, a #9AA4AE placeholder, a steel magnifier, and on
  focus a 2px crimson underline with no glow; its height is the bar's own.
- `dialog-fields`: Steam's dialog field rows anywhere (`{gamepaddialog.Field}`; Settings rows, Downloads and other
  pages built from them): the focused row gunmetal with the square crimson left bar and a white label, no blue band.
  Quick Access's own row rules are more specific and still win there.

Not reached yet (their class maps are unknown on this client; their names are needed from the live client): the
search's results dropdown, Settings' left navigation and page background, the Downloads page's own panels, the in-game
overlay menu's variant of the Steam menu (Resume game, Controller settings, Notes, Game Recording, Exit game), the
controller layout viewer, and Steam's toggles (the rail's checked colour).

## 3.3.9: the game view, the Consoles tab and Steam's other pages

### Quick Access and the Steam menu are windows of their own (the 3.3.8 root cause)

The 3.3.8 snapshot found every map and applied every rule, yet Quick Access and the Steam menu stayed Steam's: its
`documents` listed only SharedJSContext, Big Picture (1348 px) and a 96 px "Menu". On this client Quick Access is a
BrowserView window titled `QuickAccess_uid21` (855 px wide) and the Steam menu `MainMenu_uid21` (240 px); no window store
lists them, so Core's stylesheet never reached them (the `qamPanel` that matched was Big Picture's `ViewPlaceholder`).
Now `steamUiDocuments` also takes every live BrowserView React holds (`browserViewDocuments` in
`src/onboardingAnchors.ts`, the discovery `qamTabVisibility.ts` already used), re-scanned at most every 3 s
(`POPUP_RESCAN_MS`) because Steam creates popups lazily and recreates them. Each popup gets the stylesheet, the
Starfield and the full-height logic, and the snapshot lists it under `documents`. A panel candidate counts as the
panel while it is under 70% of the screen's width (the widest Steam window), not the document's, since Quick Access
fills its own 855 px window. Tests: fake popup documents in `tests/coreUi.test.mjs`.

### Home after Art Hero (3.3.9)

The user's Art Hero options (Expanded Hero, Linear Gradient, no footer, carousel height 5, larger carousel font, font
height -4, cover and center) are Home's look now (`home-hero`, `CORE_HOME_ART`): the recent section is one screen
tall; the focused game's hero fills it at full brightness, `object-fit: cover`, with a fade over its last 12% only;
the carousel sits 50vh down in a 70vh row; the focused game's name sits 4em above its capsule at 22px; Steam's "Recent
games" header and the green play triangle are hidden. The tabs and shelves are below the fold, on black with the
Starfield. Capsules keep the 3.3.8 overflow fix (0.8 inside their slots, the ring inside).

### Favorites, Home's first tab (3.3.9)

Home's tabs are **Favorites** (the default), Consoles and Club (`HOME_TAB_ORDER` 10, 20, 30). Favorites shows the games
in Steam's own Favorites collection (`collectionStore.GetCollection("favorite")`, else the store's list), Steam games and
ROM shortcuts alike, read from the store on every render (never a copy), most recently played first, then by name
(`favoriteApps`). Each tile is big portrait art, six across at the TV's 1348 px (about 200 x 300): the game's library
capsule, or for a ROM shortcut its portrait grid image, where The Collector publishes its case art. No counts, no
last-played text; the crimson ring sits inside the tile; A opens the game view. Y to add or remove a favourite is left
out: Steam has no documented, simple call for it, and the game's Options menu already does it. Empty, the tab says
"Favorite a game in your Library to see it here" with the Options button's prompt (12 languages, `coreHomeLocale.ts`).
The first Home render after updating opens Favorites once, whatever tab Steam remembered (`activeHomeTab(..., migrate)`,
flag `core.home.favoritesDefault` in local storage); a remembered brief or On this day tab always opens Favorites.

### The top bar: fully transparent (3.3.9)

The top bar is transparent everywhere (over art and over black alike, `HeaderOpaque` included): no bar, no blur, no
gradient, never a Starfield host. Clock, icons and avatar are steel or white with one soft text shadow
(`CORE_HEADER_TEXT_SHADOW`, `0 1px 3px rgba(0,0,0,0.65)`) so they read over bright art. The search is transparent too:
the steel magnifier and text over a 1px steel underline, 2px crimson when focused; no gunmetal field.

### Class maps read live (2026-11-27)

The coordinator read the remaining surfaces from the live client through Steam's CEF debugger
(`steam-class-signatures-2026-11-27`). Their key lists (names only, partial) are fixtures in
`tests/fixtures/steam-class-maps.json`, and `tests/coreUiMatchers.test.mjs` checks each matches its own signature and
no other. New maps (`CORE_UI_MAP_SIGNATURES`):

| Map | Steam module (readable name) | Signature |
| --- | --- | --- |
| `appheader` | sharedappdetailsheader | all `TopCapsule`, `HeaderBackgroundImage`, `ImgSrc`; any `TopGradient`/`BoxSizer`; any `FullscreenEnterStart`/`FullscreenEnterDone` |
| `appdetails` | basicappdetailssectionstyler | all `AppDetailsContainer`, `PlaySection`; any `AppActionButton`/`ActionRow`/`AppButtons`; any `AppDetailsRoot`/`AppDetailsContent`/`AppDetailSectionList` |
| `appsection` | appdetailssection | all `AppDetailsSection`, `AppDetailsSectionContainer`; any `RightColumnSection`/`AppDetailsSectionHasLabel`/`Body` |
| `playsection` | appdetailsplaysection | `CloudStatusLabel` and `CloudSyncProblem` (from Clean Gameview's readable names; **not read live yet**) |
| `settings` | the paged settings dialog | any `PagedSettingsDialog_PageListColumn`/`PageListColumn`; any `..._PageListItem`/`PageListItem`; any `PageListItem_Title`/`..._PageList`/`PageList` |
| `toggle` | the small toggle map | all `Toggle`, `ToggleRail`, `ToggleSwitch`; `ToggleRow`; never `Field` (gamepaddialog has its own copy plus `On`) |
| `downloads`, `downloadbar` | the Downloads page; the bottom download bar | `DownloadsPage` + `SectionItem` + ...; `BottomBar` + `DownloadStatus` + ... |
| `overlay`, `configurator`, `configsummary` | the overlay popup; the controller configurator; its layout summary | `OverlayPopup` + `ControllerConfiguratorWrapper`; `ControllerConfiguratorMain` + `...GamepadPage`; `ControllerConfiguratorSummary` + `ControllerLayout` |
| `searchbar`, `searchresults`, `suggestions` | the top bar's search; the results page; the suggestions dropdown | `SearchBox` + `SearchFieldBackground`; `GamepadSearch` + `ResultsRow`; `Suggestions` + `Suggestion` |

The in-game Steam menu was read as the main menu's own map (`mainmenu` also accepted `AppRunningControls`/`NavigationColumn`).
That was wrong, and it is why the Steam menu stayed blue: 3.3.10 below.

### The game view (Steam's game page)

Steam's game page now matches The Collector's ROM page (Eternal-Collector `collector-game-view`,
`docs/architecture/rom-game-page.md`): the clean game view after Clean Gameview v1.8 Lz (SuchMeme and Leozito, MIT) with
the user's options (cover art, no gradient, locked logo, semi-transparent play bar, cloud as a button). Measures are
`CORE_GAME_VIEW` (`playbar` 80, `footer` 40, `logo` 120, `brightness` 0.6, `button` 48, `enterMs` 600), the same as
The Collector's `GAME_VIEW`.

- **Screen one** (`game-hero`, `game-playbar`, `game-cloud`): `TopCapsule` is `100vh - 120px` tall,
  `HeaderBackgroundImage` 100vh, `ImgSrc` cover at 60% brightness, `TopGradient` cleared, the logo (`BoxSizer`) locked
  bottom-left at most 120px. The play bar (`PlaySection`) is 120px with 40px of bottom padding over the footer and
  transparent (so is `AppDetailsRoot`, Clean Gameview's play bar background). Play (`AppActionButton`) is crimson with
  white text and a 3px white ring on focus; LAST PLAYED and PLAY TIME are Steam's own cells in steel; the square icon
  buttons (`AppButtons`' children: controller, cog; the cloud through `playsection`) are 48px black with a 2px crimson
  edge on focus; the cloud's status text is hidden (cloud as a button).
- **The fullscreen enter** (Play pressed): Clean Gameview animates `TopCapsule` from screen one's height to the full
  screen. Core does it as a transition on `TopCapsule`'s height (`FullscreenEnterActive`, `FullscreenEnterDone` and
  `FullscreenExitStart` are 100vh, `FullscreenExitActive`/`Done` screen one's height), so the art grows instead of
  jumping; transitions out-rank `!important` in the cascade, so Core UI's rules keep their weight. Still under reduced
  motion.
- **Screen two** (`game-screen-two`, `game-sections`): the container (`AppDetailsContainer`) stays clear; Steam's tab
  row takes the Library's single marker over a clear row; the section cards (`AppDetailsSectionContainer`,
  `RightColumnSection`) are gunmetal with the 10px float radius, raised with a 2px crimson outline on focus. The black
  and the stars come from the `game-page` Starfield host.
- **The `game-page` host**: `AppDetailsContainer`, a page host like The Collector's (`viewport`: the canvas covers only
  the part on screen) with two 3.3.9 options. `below` starts the stars under the play bar (`{appdetails.PlaySection}`),
  so the transparent play bar over the art never gets any. `exclude` (`.romm-core-page`) makes a container that holds a
  ROM page not this host: The Collector's page is its own host. Every 3.3.8 guard applies (live only while on screen,
  never taller than the host, swept on removal), and `tests/coreUi.test.mjs` checks stars below the play bar, the ROM
  page exclusion and that leaving the page leaves nothing.
- **Down to screen two** (`coreUi.ts`, `watchGameView`): when focus moves from the play bar into the rest of the page,
  the page's scroller scrolls so screen two's tab row lands just under the top bar (`GAME_VIEW_TOP_INSET`, 40px); back up
  into the play bar, it scrolls to screen one. A ROM page is left to The Collector, which does the same. Screen two has
  no "Steam" or "Collector" chip.
- **What is not touched**: non-Steam shortcuts get the same view (they are Steam game pages); a ROM page gets the same
  header rules from both The Collector and Core (identical values); VR titles' pages are ordinary game pages, and
  SteamVR's own UI is not Big Picture's document, so Core UI never reaches it.

**For Forge (its Mods tab, a separate build).** On screen two, Steam's lower area is the element with
`{appdetails.AppDetailsContainer}` (basicappdetailssectionstyler's `AppDetailsContainer`), the `game-page` host. Inside
it, below the play bar (`{appdetails.PlaySection}`), Steam draws its tabbed page: the tab row is
`{tabbedpage.TabRow}` (`Tab`, `TabTitle`, `Selected`; the same `tabbedpage` map as the Library) and each tab's content
is a list of `{appsection.AppDetailsSection}` cards (`AppDetailsSectionContainer`, right column `RightColumnSection`).
A Mods tab belongs in that tab row (Steam's tabs prop of the tabbed page inside `AppDetailsContainer`, not a sibling
DOM node), so it takes the Core marker and the black-and-stars background with no rule of its own; its content should
use gunmetal cards with `var(--core-radius-float, 10px)` like Steam's sections. These positions come from the class maps
and Clean Gameview; confirm them with the Core UI snapshot on a Steam game page before building on them.

### The Consoles tab

Every console in the library is a tile (board 1, `src/coreConsoles.ts`): each Steam collection Core recognises as a
console (RomM's included; `matchCollection`), one tile per console (the collection with the most games when there are
several), by family order (PlayStation, Nintendo, Sega, Xbox, retro) then name. Eight across as on the board (206 x 150
at 1920 px, 20px apart), scaled to the view (about 145 x 105 at 1348 px). A opens that console's collection
(`/library/collection/<id>`). Focus is a 3px crimson ring inside the tile.

**Art: the user's ColorGrade pack** (personal, no licence: never committed, bundled or used in tests). The tile is the
console's **white logo on gunmetal with the family's tone bar**: at TV size a logo reads at a glance, where the pack's
dimmed hero art turns to noise behind a small tile, and each hero or square icon is one to three megabytes where a logo
is tens of kilobytes. Without a pack logo, the tile shows the console's name. Families are in
`%APPDATA%\GamingMode\icons\colorgrade\families\<family>\`; platforms are imported by the backend
(`quick_settings/colorgrade_pack.py`, `get_colorgrade_pack`) when `...\colorgrade\platforms` is missing, from
`%USERPROFILE%\Downloads\colorgrade-icons-heroes-logos.zip`: every `.../by_platform/<slug>/{icon,hero,logo}.png`
(83 slugs in the user's copy) to `...\colorgrade\platforms\<slug>\`. Only plain slugs and those three names are
written; the new copy replaces the old one only when complete; a broken zip keeps what was there. Quick Access > Core >
Look has **Re-import icon pack**. RomM or collection names map to pack slugs through Core's collection keys plus the
pack's own names (`packSlugFor`: `ps1` to `psx`, `3ds` to `n3ds`, `megadrive` to `genesis`...), the first slug the pack
has wins. Tests: `tests/coreConsoles.test.mjs`, `tests/test_colorgrade_pack.py` (generated zips only).

### Steam's other pages

Black pages, gunmetal rows with the square crimson focus bar, steel text, no Steam blue:

- `settings-pages`: Settings' page list column and content black; list items steel, the active one gunmetal with the
  crimson bar, the focused one raised. `toggles`: the rail raised gunmetal, crimson when on (`On`), a white knob.
- `downloads-page`, `download-bar`: the Downloads page black, items gunmetal with the bar on focus, Steam's hover ring
  off, progress crimson on raised gunmetal; the bottom download bar black.
- `ingame-menu`: the Steam menu while a game runs, its three columns black, rows gunmetal with the bar on focus, the
  current game's background dimmed.
- `overlay-configurator`: the overlay popup and toolbar, the controller configurator and its layout summary black; the
  toolbar, Back to game, Exit game and configurator buttons gunmetal rows with the bar on focus.
- `search-pages`: the search field by its own map (the 3.3.8 structural `search-field` stays as the fallback), the
  results page and suggestions dropdown black with gunmetal rows.

These are built from class maps only; the hashed values were not seen on screen. Check each on the TV (below).

## 3.3.10: TV fixes after 3.3.9

Seven items came back from the 3.3.9 TV pass with four photos and a snapshot taken on Home. Items 1 to 6 are below.
Item 7 (the Consoles redesign) and a larger, lower Home row became a new Home, built from the design the user approved
(boards Main, HomeConsolesPage, HomeAchievements, HomeClub and QAMDecky of the "Core: current vision" canvas): "Home in
3.3.10" and "Quick Access: the rail on the right", after these six.

### 1. The Steam menu matched the wrong class map

Root cause, found live through Steam's CEF debugger: the `mainmenu` signature (all `Menu`, `ItemIcon`, `ItemLabel`;
any of `ActiveDot`, `FooterBoxShadow`, `AppRunningControls`, `NavigationColumn`) also matched the in-game menu's module,
and the search answered that one first. Every menu rule wrote `.s1FCUcjnu-HHPONgHERgk`, a class not on screen; the real
menu in the `MainMenu_uid2` popup is webpack module 56461 (`Container`, `Menu`, `ItemOuter`, `Item`, `Active`,
`ItemIcon`, `ItemLabel`, `ActiveDot`, plus keys only it has: `MainMenuEmbedded`, `mainMenuCloseDurationMS`,
`RunningAppIcon`, `CurrentUserAvatar`, `RunnningAppSeparator`, Steam's spelling). The key list 3.3.9 recorded as
`mainmenu` was the in-game module's.

- `mainmenu` now needs one of the Steam menu's own keys; the in-game menu is its own map, `ingamemenu` (all
  `AppRunningControls`, `NavigationColumn`; never `mainMenuCloseDurationMS` or `MainMenuEmbedded`), and the
  `ingame-menu` rule reads it. The menu's outer `Container` (and `MainMenuEmbedded`) is black too, and the item Steam
  marks `Active` (the page you are on) has no fill of Steam's, only the crimson dot.
- **No first match wins silently.** A signature may name `prefer` keys (keys only the right module has). After the
  first search, one walk over every class map collects every module that matches each found signature
  (`allCoreUiMatches`). When there are two or more, the one with the most `prefer` keys wins, then the one carrying the
  most of the signature's keys; an equal fit keeps the first. The choice is logged once (`[Core UI] class map <name>: N
  modules match; took the one with <keys>`) and recorded in the snapshot under `coreUi.mapAmbiguity` (per map:
  `matches`, `switched`, the chosen module's unique keys and each passed-over module's; key names only). Audited:
  `quickaccess`, `footer`, `header`, `gamepaddialog` and `settings` got `prefer` keys; every other map falls back to
  the signature-key count.
- Fixtures: `mainmenu` (56461) and `ingamemenu` (the old list) in `tests/fixtures/steam-class-maps.json`.
  `tests/coreUiMatchers.test.mjs` checks that the old signature matched both, that the new ones match one each in
  either search order, that a lookalike carrying one unique key loses to the real module, and that every live map
  records a second matching module.
- Popup windows: the TV now titles them `QuickAccess_uid2` and `MainMenu_uid2` (not `uid21`). Nothing reads the number
  (popups are found through React's BrowserView owners, never by title); the tests use `uid2` and `uid7`.

### 2. Quick Access rail icons line up

Live geometry: each tab (`{quickaccess.Tab}`) is 48 x 64; Steam's svg icons are 24px centred by a 20px 12px margin,
plugin icons a 30 x 30 `span` pinned to the tab's top (about 17px high), off the selected fill. Now (`qam-rail-icons`)
every tab is a flex box that centres its child both ways with no padding; its direct child has no margin; every icon
(Steam's direct `svg`, a plugin's `span`/`div` holding an `svg` or `img`, Core's `[data-core-rail-icon]` glyph) is
`CORE_RAIL_ICON_PX` = 24px square (was 30) with no margin, static, untransformed. The selected fill is the whole
square tab; any fill Steam draws in the selected tab's `::before`/`::after` is cleared.

### 3. Settings and the other unstyled screens

The snapshot found every map (`mapRoutes` all `classic`, `mapCandidates` empty), so the remaining blue was not a missing
map but a wrong one, as with the Steam menu. `settings` matches both the paged settings dialog and an older module
without the `PagedSettingsDialog_` prefix; the prefixed module is preferred now. `settings-pages` also paints the
responsive variants (`ResponsivePageList`, `ResponsiveActivePage`) and the page lists black, the title white, separators
gunmetal and disabled items hint grey. New: `settings-text` (map `settingstext`: `SettingsDialogSubHeader` in steel small
caps, body text steel, descriptions hint grey, links crimson text `#EA5A68`, Settings' own buttons gunmetal with the
crimson bar on focus) and `steam-dialogs` (Steam's unhashed `.GenericConfirmDialog` and
`.ModalPosition_Content .DialogContent`: gunmetal with the float radius and a raised edge, their buttons raised gunmetal).
The two rules that need no class map (`corners`, `steam-dialogs`) never make a stylesheet on their own.

### 4. No focus ring on capsules

`capsule-focus` no longer draws a ring (TV: it sat offset from Fight Night's tile, in Steam's accent colour). On the
Library and on Home a focused capsule has no outline and no box shadow, nor do its pseudo-elements or children; Steam's
own focus lift shows focus. Core's lift on Library capsules is gone too. Home keeps the 3.3.8 overflow fix (capsules at
0.8 inside their slots). Core's Favorites tiles lift 6px when focused, with no ring.

### 5. Home's rows have their own space

Causes (photo 1, Favorites): screen one's carousel row was moved down 50vh *relatively* inside a 70vh box, so it reached
120vh, over whatever came next; the hero art had a *minimum* height of one screen, so it could run on under the next
rows; and Steam pins Home's tab row (its wrapper is absolute at the tabbed page's top), which Core had made clear, so
tiles scrolled under it showed through.

- `home-hero`: the recent section is exactly one screen (`height`, `min-height` and `max-height` 100vh) and its own
  stacking context (`isolation: isolate`, `z-index: 0`); the art is exactly 100vh; the carousel row is out of the flow
  (`position: absolute`, left and right 0, `top` 50vh, at most 50vh tall, sized by Steam). `CORE_HOME_ART.carouselHeight`
  is gone. The row's size and position are unchanged otherwise: a lower, larger row waits for the approved design.
- `home-tabs`: Home's tab row wrapper (`{tabbedpage.TabHeaderRowWrapper}` under the Home tab page) is in the flow
  (`position: relative`), so the tab content starts below it and scrolls with it. No fill is added; the Library's tab
  row is untouched.
- `home-layers` (new): Home's tabbed page is `position: relative; z-index: 1` over the hero, in the flow after screen
  one. The Collector's family shelf, the other row that stacked, left Home altogether in Collector win.36 (it no longer
  patches `/library/home`), so nothing of Core's targets it.
- Screen one itself is Core's own since the approved Home (below); the `home-hero` rules stay for Steam's row, the
  fallback.
- Favorites tiles never show an empty box (`src/coreFavoriteArt.ts`): the tile tries Steam's portrait lookups
  (`GetCustomVerticalCapsuleURLs`, ..., now also `GetVerticalCapsuleURLForApp`, which knows the new hashed library-cache
  folders), then the local cache; when no portrait loads, it draws the game's hero (at 70% brightness) with its logo on
  top, else the hero with the name, else the name over a gunmetal-to-black gradient. Hero and logo come from Steam's
  lookups when the client has them, then `customimages` and `assets/<appid>/library_hero.jpg` / `logo.png`.

### 6. The top bar slides out past the first screen

The top bar stays fully transparent at the top of a page. Once the page under it has scrolled past its first screen it
slides up and fades out whole (`data-core-ui-header="hidden"`: opacity 0, `translate: 0 -100%`, no pointer events,
200ms, `CORE_HEADER_HIDE_MS`; instant under reduced motion), and it comes back near the top. The line is the viewport
less two bar heights (at least 80px: 678px on the TV's 758px viewport), with 48px of hysteresis so a small scroll at the
line does not flicker it (`headerHidden`, pure). The runtime listens to `scroll` once per document (capture) and counts
only page scrollers (vertical, at least 60% of the window tall), so a shelf scrolling sideways never moves the bar; every
sync re-checks, and a route change that removes the scroller brings the bar back. No partial background is ever drawn.

## Home in 3.3.10 (the approved design)

Board coordinates are 1920 x 1080; the TV is 1348 x 758 CSS px, so every board measure is scaled by about 0.702 (Core
writes them in viewport units, `HOME_ROW` in `src/coreHomePages.ts`).

### Two pages, two screens each

Home has two pages, **Home** and **Consoles**, named at the top left as `L1 HOME CONSOLES R1` (the open one white with a
3px crimson underline) and switched with L1 and R1 while focus is on screen one (`pageForButton`; no wrap). Each page is
two screens. **Screen one** is one screen tall: the focused item's art fills it with a dark fade toward the bottom
(`rgba(0,0,0,.35)` at the top, clear from 22% to 45%, `.85` at 82%, black at the bottom), and a row sits on the footer.
**Down** jumps the page fully to **screen two**, like the game view; **B** anywhere on screen two, or **up** from its top
row (Home's tab row; the Consoles page's games), jumps straight back to the tile focus left, with the same scroll; on
screen one B stays Steam's (`watchHomeScreens` in `coreUi.ts`, `backToScreenOne`). The top bar stays transparent, its
clock back on the right while Home is shown (the "clock on the left" option yields the left to the page names), and the
search field leaves the bar on Home (`home-pages`); past screen one the bar slides away (fix 6).

L1 and R1: nothing of Core's binds them on Home (Jarvis's combo is L5+R5; the bumpers of Quick Access's Core tab are
its own). Steam's own Home tab row does use them while focus is inside it (its "L1"/"R1" hints): that is screen two,
where they keep switching Favorites, Achievements and Club. Core's handler sits only on screen one (`onButtonDown` of
its `Focusable`), so the two never meet.

How it is drawn: Core's one `/library/home` patch (`HomeNews.tsx`) recognises two of Steam's elements by their props in
the same rendered output: the tabbed page (`strActiveTab`, `setActiveTab`) becomes Core's tabs (`CoreHomeTabs`), and the
recent games section (`autoFocus`, `showBackground`, the contract storeInstallRecents.tsx also uses) draws Core's screen
one (`CoreHomeScreen`, `src/coreHomeScreen.tsx`) with Steam's own list of recent games, read from its carousel's
`games` (`recentGamesIn`). One patch, not two: a second patch would wrap the first one's wrapper on every pass and break
the route's stable identity (`tests/homeNewsLifecycle.test.mjs`). Without Steam's list, with Core UI off or on any
error, Steam's own row is drawn (inside an error boundary).

### Screen one's row

| | Board (1920 x 1080) | TV (1348 x 758) |
| --- | --- | --- |
| Home, focused tile (portrait 2:3) | 208 x 312 (28.9% tall) | 146 x 219 |
| Home, other tiles (dimmed to 82%) | 181 x 272 (25.2%) | 127 x 191 |
| Consoles, focused tile (landscape 16:9) | about 400 x 225 (20.8%) | 281 x 158 |
| Consoles, other tiles (dimmed) | about 340 x 191 (17.7%) | 238 x 134 |
| Gap / left inset | 22 / 64 | 16 / 45 |
| Bottom of the row | 28 above the footer | 62 from the bottom (42 px footer + 20) |
| Focus lift | 10 | 7 |

No game or console name, count or status line anywhere (Steam's own title and playtime are hidden in its fallback row
too); no outline: the focused tile is larger and lifts. The full-screen art follows focus only after it has rested on a
tile for 150 ms (`HERO_DELAY_MS`) and crossfades over 250 ms (`HERO_FADE_MS`; none under reduced motion); the art of the
two tiles either side is loaded ahead (`neighbours`, `HERO_PRELOAD`).

- **Home:** Steam's recent games in Steam's order, each its portrait (`coreFavoriteArt.ts`: Steam's lookups, then the
  local cache; without one, its hero with its logo). The background is the focused game's hero. A opens the game.
- **Consoles:** one landscape card per console, most recently played first (a console never played after, by name;
  `consoleCards` in `coreConsoles.ts`), from the per-console Steam collections The Collector keeps (`PlayStation 1` is
  the PS1 since Collector 0.33; its family collections `PlayStation`, `Nintendo`, `Sega` and `Retro` are never consoles:
  families appear nowhere on Home and stay Library tabs). Each card is the console's ColorGrade hero with its white logo
  centred; A opens the console's collection. **Without ColorGrade art** (the pack has no Xbox 360 or PS4, for example)
  the card is gunmetal `#1A1D21` with the console's logo, else its icon (the user's Library icon set, else Core's own
  drawing), else its name: never an empty box; focused, the background is black with the Starfield. Heroes come one per
  call (`get_colorgrade_hero(slug)`, `read_hero` in `quick_settings/colorgrade_pack.py`: a plain slug the pack has,
  `hero.png` only, at most 8 MB), one at a time, the focused console's and its neighbours' first, kept as blob URLs
  (`wantConsoleHeroes`, `coreConsolePack.ts`). The pack is read in place on the PC and never stored by Core.
- **The club's picks on Consoles:** if the club's current Game of the Week or Game of the Month is in the library, it
  leads the row at the console cards' size: the game's hero (else its box art) with a small square tag at the top in the
  pick's colour (Game of the Week `#8F7CB0`, Game of the Month `#B07A84`); focused, its art fills the background; A opens
  the game page. The console holding that game carries the same tag. At most those two; nothing when neither is owned;
  from the Club's own data (refreshed hourly by `clubStore.ts`; no extra fetch; `consolePicks`).

### Screen two

- **Home:** Steam's tabbed page with Core's tabs **Favorites**, **Achievements**, **Club** (`HOME_TAB_ORDER` 10, 20, 30;
  Consoles is no longer a tab, and a remembered Consoles tab opens Favorites).
  - **Favorites:** a portrait grid, eight across (206 x 309 on the board, about 145 x 217 on the TV): Steam's Favorites
    and The Collector's Favourites collection together, each game once (`collectorFavorites`: `[Favourites]`,
    `RomM: [Favourites] (<host>)`, `Favourites`; never Steam's own or a user's `Favorites`).
  - **Achievements** (`CoreAchievementsTab.tsx`, `coreAchievements.ts`): "Recent unlocks" on the left (icon, name,
    game, when; a source tag, Steam raised grey or RetroAchievements amber `#C98B4A` with black text; a rare Steam
    unlock's "6.1% of players" or an RA "Hardcore" in crimson text) and "Closest to 100%" on the right (crimson bars).
    Steam's come from the client: `SteamClient.Apps.GetMyAchievementsForApp` for the eight most recently played Steam
    games, and its achievement progress cache for the nearest to 100%. RetroAchievements' come only through The
    Collector's read-only bridge `window.__eternalCollectorAchievements` (Collector win.36; version 1;
    `getRecentUnlocks(limit)` and `getClosestToComplete(limit)`, each a promise of `{ ok: true, items }` or
    `{ ok: false, reason }`; limits clamped to 1 to 50; an `appId` of null makes a row not actionable). Every failure
    (`not_configured`, `auth_failed`, `rate_limited`, `server_unreachable`, `backend_error`, `bridge_error`,
    `bad_request`), an absent bridge, an unknown version or shape means Steam's alone, quietly; a bridge that registers
    later is read on its `eternal_collector_achievements_ready` event. The tab draws at once from the last model it
    showed (`core.home.achievements.v1` in local storage) and refreshes in the background, every ten minutes while open:
    it never waits on the network to draw. Rarity: each game's global percentages are cached with the time read
    (`core.home.achievementRarity.v1`, at most 120 games), read again at most every 24 hours per game, and filled in as
    they arrive. A opens the game's achievements.
  - **Club** (`club/ClubTab.tsx`): the four picks as tall full-width cards (4 across, 560 px on the board, 51.9vh): the
    box art fills each card and the details sit over a bottom fade (the tag in the pick colour, title, platform and
    length, days left and beaten count, the "In your library" chip). Below: **Log completion (X)** and **Open in Library
    (Y)**, both acting on the focused pick (the buttons, or X and Y on a pick). Then three equal boxes: Your standing
    (rank and beaten count, the top three), Coming up, Nominations. No refresh button and no "saved data" line: it
    refreshes itself hourly. Focus starts on the first pick; left and right move across the picks and across the boxes;
    down goes picks, buttons, boxes; every box is focusable; focus lifts, no outline.
- **Consoles:** the focused console's recently played games as a portrait row (`ConsoleScreenTwo`), under the label
  "Recently played" (no console name), and nothing else.

**Empty states**, one line of hint `#9AA4AE` text where the content would start, in Core's 12 languages: Favorites
"Star a game to add it here"; Achievements "Unlock an achievement and it shows up here"; Club "The club couldn't be
reached. It'll try again within the hour."

## Quick Access: the rail on the right (3.3.10)

The approved board puts the icon rail on the right of the panel, the content to its left. `qam-rail-right` reverses the
row of `{quickaccess.Menu}` (the rail and the content column are its children; the 3.3.9 snapshot shows the rail at x 0
and the content at x 48); the rail's gunmetal divider moves to its left edge. Fix 2 stays: centred 24px icons and the
full square fill.

The D-pad follows the picture whichever way Steam's navigation reads a row (`src/coreQamRail.ts`, one capture listener
for `vgp_onbuttondown` per Quick Access document): in the rail, left goes into the content (where focus last was there,
else the item level with the open tab) and right goes nowhere; in the content, right from its right edge goes to the
open tab; a slider (`role="slider"`, `aria-valuenow`, `input[type=range]`) keeps left and right; everything else is
Steam's. A move is a DOM `focus()` after `preventDefault()` and `stopPropagation()`, as the On this day cards already
do. Decky's plugin panel and the Jarvis tab are laid out inside the content column, so the reversal does not touch them.

## Phases

| Phase | Scope | Status |
| ----- | ----- | ------ |
| 1 | Global chrome (top bar, button-hint bar), the Steam menu, Quick Access, context menus, controller-only button hints, Steam menu entries (Awesome Mix in, Digital stores moved), Jarvis's Quick Access tab, presence orb and tap/hold combo | 3.3.1; TV fixes in 3.3.3 |
| 2 | Home (Jarvis brief, Consoles, Club, On this day) and the Library (tab icons and tones, collection tiles, black grid) | 3.3.3 |
| 3 | The game page (and The Collector's ROM pages under the same design) | Planned (see "Phase 3 notes") |

Steam's grey-blue backgrounds stay on the game page and in Settings.

## Design rules

From the approved boards (`eternal-row/project/*.dc.html`: Main, Strip, Context, Home, GamePage, Library) and the
Core palette (`src/corePalette.ts`, `docs/eternal/brand/PALETTE.md`):

- AMOLED black backgrounds, crimson `#D7263D` accents, steel `#C9D1D9` text, gunmetal `#1A1D21` surfaces, raised
  `#2A2F36`, crimson as text `#EA5A68`, hint grey `#9AA4AE`, status green `#6FA37F` and amber `#C98B4A` (black text on
  those fills).
- No gold, no haze or nebula, no Steam blue, no grey-blue gradients. Glass only over game art.
- **Corners** (the user's choice, 3.3.3): square (0 px) for the full-height side panels (Steam menu, Quick Access), the
  top bar, the footer and every focus or selection highlight, the crimson bar included. One token,
  `--core-radius-float: 10px` (set on `body` by the stylesheet; `CORE_RADIUS_FLOAT` in `coreUiStyles.ts`), for floating
  things only: context menus and submenus, dialogs (`.GenericConfirmDialog`), modals, toasts and cards (collection
  tiles, Core Home's tiles). Capsules and art keep Steam's own radius. Capsules and game tiles have no focus ring
  (3.3.10): Steam's own focus lift, or Core's 6px lift on its own tiles, shows focus.
- **Focus** (3.4.10, Vonn): one standard, the power menu's: the soft grey fill (`#4B545D`) with the crimson bar inside
  the left edge and white text; where a left bar cannot work, the same grey with a crimson line underneath; art keeps
  the rounded crimson ring. Built once in `coreFocus.ts` (see "One focus standard (3.4.10)"). No glow. The Starfield
  screensaver's corner flash and the Jarvis orb's slow pulse (opacity only) are the only exceptions.
- **Black means starfield.** Every AMOLED-black surface Core UI paints gets the Core Starfield behind its content.
  This is a design rule for every future phase (Home, the game page, the Library): a black panel or page gets stars;
  stars never go behind game art or video. The stars stay subtle: none is brighter than 24% over black, so Core's
  dimmest text (`#9AA4AE`) still has 4.5:1 against the brightest star pixel (checked in `tests/coreUi.test.mjs`).

## What phase 1 styles

| Area | Result | Board |
| ---- | ------ | ----- |
| Top bar | Clear (black or the game art shows through); opaque state black with stars | Home, Library (48px bar, 32px inset) |
| Button-hint bar | Clear; opaque state black with stars; no grey strip | Home |
| Steam menu | Black panel with the Starfield, Core's ring mark alone (44px, top left, in its own 80px band, 3.3.3), one 24px left inset for every row, fixed 32px icon cells and 16px labels in steel; focused row gunmetal with a 3px crimson **left bar**; Home's active marker crimson; the "MENU" footer black | Context (48px rows, inset, 16px labels) |
| Quick Access | Black panel with the Starfield behind the tab rail and the content; the title strip, tab rail, plugin panels and any large opaque layer clear over it (3.3.3); no logo (Core's tab title is the plain name); selected tab gunmetal (Core's crimson bar stays); black footer; Core's logos for the Eternal plugins on the rail | Context, Library (tabs) |
| Plugin content in Quick Access | Steam's `DialogButton`s and dropdowns gunmetal; focused: raised gunmetal with a 2px crimson ring (Discord's grey-blue dropdown becomes neutral) | Strip (buttons) |
| Context menus and submenus (a game's Options / "…", Manage, menus from the Steam menu and Quick Access) | Black panel with the Starfield, 1px gunmetal edge, the float corner token (10px), 8px top and bottom; 48px rows, 22px inset, 16px steel text, icons aligned with a 12px gap; 13px hint-grey header; hairline gunmetal separators; focused item gunmetal with the crimson left bar; an open submenu's item keeps it; disabled items hint grey; danger items (Steam's *Destructive*: Uninstall, Remove) crimson text `#EA5A68` | Context |
| Full height | The Steam menu and Quick Access run from the very top of the screen to the very bottom (see below) | Main |

### Full height (TV item 9, 3.3.3)

The panels themselves now span the top edge of the screen to the bottom one (`src/coreFullHeight.ts`). Steam places
the Steam menu and Quick Access between the top bar and the button hints, with a top offset, a max height or a padded
wrapper (Decky's Quick Access wrapper among them; it differs between clients). Rather than guess which, Core UI measures
the panel once a second and stretches it by what is missing, without moving its content:

    margin-top    -= gap above     padding-top    += gap above
    margin-bottom -= gap below     padding-bottom += gap below
    height         = its height + both gaps (border-box), max-height none, min-height 0

So the black box and its stars reach both edges while rows, focus and scroll position stay exactly where Steam put
them; the top bar's clock and icons and the footer's hints stay readable on top. Then it measures again: anything but
edge to edge (a scrolling ancestor, a flex parent that shrinks it back) undoes every change. An ancestor that only clips
(overflow hidden, not scrolling, e.g. Decky's wrapper) is opened vertically. After three failed tries the panel keeps
Steam's layout and the older fallback stays: the Starfield canvas reaches past the panel (`--core-ui-extend-top` /
`--core-ui-extend-bottom`, at most a quarter of the screen each way). Each write is recorded (`InlineEdits`,
`src/coreUiDom.ts`), so Core UI off restores Steam's exact values. Which Quick Access element is the real panel differs
too: `Container`, `QuickAccessMenu` and `Menu` are all candidates, outermost first; the first one at most 60% of the
screen wide is the panel (black, stars), the others go clear. `window[Symbol.for("core.ui.diagnostics")]().full` shows
the result per panel (`stretched`, `full`, `failed`, `gave-up`). Tested with fake DOMs shaped like Steam's
(`tests/coreUiPhase2.test.mjs`).

**Needs the TV:** that both panels reach the very top and bottom, the clock and hints stay readable, and focus and
scrolling behave in a long Quick Access tab.

### The Steam menu's logo (TV items 1 and 8)

3.4.8 (queue 18, design spec 1; Vonn changed the rule on Dec 5): the CORE by Eternal lockup, top left, in the same band:
Core's family lock 56 x 40 px at 20 px, CORE in the display font (22 px, tracked 0.2em) and "by Eternal" (11 px, hint
grey) under it, both starting at 88 px; the rail has a faint right-edge hairline (white at 6%). "by Eternal" is the
menu's `::after` (one pseudo-element cannot hold two type sizes). Before 3.4.8: only Core's ring mark (no wordmark),
44px, top left, inside an 80px band of its own: an in-flow `::before` block with
`order: -1` ahead of every row, so no row and no focus fill can overlap it. If Steam's row list ignores the band (an
absolutely placed list), the runtime pushes it down by what is missing (`keepBelowLogo`). Quick Access has no logo: Core's
tab title is the plain name "Core" (the wordmark comes back with Core UI off).

### Top bar and button-hint bar (TV item 6)

Pure `#000000` whenever Steam paints them opaque (`HeaderOpaque`, footer `Opaque`) and whenever they sit over a plain
page: no translucency, tint, blur, gradient or shadow. Over game art (Home's hero, a game page's art, video) they stay
clear. The runtime decides per bar once a second by hit-testing what is behind it (`chromeState`, three points along
the bar; any picture wins) and sets `data-core-ui-chrome="black"` or `"clear"`.

### Quick Access over the stars (TV items 4 and 7)

The stars sit on the real panel (above); everything over them is clear: the title strip, the tab rail, the content
column, Decky's and every plugin's panel sections, and any large opaque layer the runtime finds inside the panel (at
least 30% of its area, a plain colour or gradient, no picture). That covers the grey area around CSS Loader's panel.
Buttons, inputs, sliders, toggles and pictures are never touched, so CSS Loader's controls keep working and looking as
they do. Tagged `data-core-ui-clear`, removed with Core UI off.

### The Starfield's motion (TV item 5)

The stars stood still in the Steam menu: frames were requested from the main Big Picture window, which Steam stops
drawing while the menu (or a popup) is on top, and each step was capped at 50 ms, so a throttled window barely moved
them. Now each frame is requested in the window of the surface being drawn, with a 250 ms timer backstop, on the main
window's clock, and a step may be up to 250 ms. Visibility uses Chromium's `checkVisibility` (ancestors' display,
visibility and opacity) plus the panel's place on screen: stars move while the menu is open, stop when it is closed or
off screen, hold still (one frame) while a game runs and under reduced motion. Diagnostics:
`window[Symbol.for("core.ui.diagnostics")]()` (`state`: `moving`, `idle`, `still-game`, `still-reduced`).

### Controller-only button hints

Steam's footer hints ("A SELECT / B BACK / ≡ OPTIONS") and other glyph prompts follow Big Picture's **navigation
source**: `FocusNavController.m_navigationSource` (also reached as `GamepadNavTree.m_context.m_controller`), a
subscribable value `{ eActivationSourceType, nActiveGamepadIndex, nLastActiveGamepadIndex }` that
`ChangeNavigationSource` sets on every input (shape from `steam-sharedjscontext-types`, as of 2026-11-27). There is no
Steam setting or `SteamClient` call for it.

Core UI wraps that one value's `Set` (`src/coreInputPrompts.ts`): a keyboard or mouse source is rewritten to the last
controller source seen, with the same controller index, so Steam keeps choosing that controller's glyph family
(Steam Controller, Xbox, PlayStation). The number Steam uses for "controller" is learned from a value that names a
controller (`nActiveGamepadIndex >= 0`), never assumed, and remembered (`core.ui.controller-source-type` in Steam's
localStorage) so the first hints after a restart are already right. Keyboard and mouse input still work. An unknown
shape is left alone (Core UI tries again for two minutes, then logs once). Part of the Core UI setting.

**Needs the TV:** that a stray keyboard or mouse event (Windows, swipe typing, SendInput dictation, a remote) no
longer flips the hints, and that mouse clicks still land.

### Steam menu entries

- **Awesome Mix** (the Eternal-Mix Decky plugin, folder and name "Awesome Mix") replaces Core's *Digital stores*
  entry. It opens Awesome Mix's full-screen YouTube Music page (`/awesome-mix/youtube-music-big-picture`, registered
  by Awesome Mix). The entry exists only while Decky has the plugin loaded (checked at start, on Decky's plugin
  updates and every 5 seconds): no plugin, no entry (`src/coreMenuEntries.ts`).
- **Digital stores** opened from Quick Access > Core > the store section until Mark IV, which retired it with the store
  integrations ([STEAM-ONLY.md](STEAM-ONLY.md)). The Steam menu code is `src/coreSteamMenu.tsx` since then.
- No Jarvis entry in the Steam menu (decided 2026-11-27): Jarvis has its own Quick Access tab instead.

The registry is the shared Steam menu contract also used by the Discord plugin (`src/StoreDigitalMenuRegistry.ts`);
Core's rows are styled with Steam's own.

### Jarvis

- **Quick Access tab** with an orb icon (a crimson orb in a steel ring with a crimson quarter, Core's mark in
  miniature), right after Core's tab. It shows the input field and *Send* at the top, *What's on screen?* and *Talk to
  Jarvis*, the hold-to-talk hint, the last answer, then the chat; *Dictate*, *Clear* and *Open full page* below. The
  Jarvis section is no longer inside Core's tab in Quick Access. Core owns both tabs the same way (`src/qam.ts`,
  `extraTabs`; through the Shortcuts bridge when Shortcuts is installed).
- **Presence orb** in the top bar, right after Steam's clock: dim steel ring when idle, a slow crimson pulse while
  listening or thinking (no glow; still under reduced motion), a crimson ring for 4 seconds when an answer arrives.
  Hidden during a game unless Jarvis is busy or has just answered (`src/jarvisPresence.ts`). Part of Core UI.
- **L5+R5, Jarvis's only combo (3.3.5):** a **tap** (released within 300 ms) talks without opening anything (listening
  ends on a pause, another tap, the 30 s cap or a mute; the game stays on screen); a **hold** opens Quick Access
  straight to the Jarvis tab with the input focused, or closes it, also during a game, and cancels the recording that
  began on the press. L4 and R4 are A and B and are never in a combo; dictation and the screen helper are buttons on
  the Jarvis tab. Desktop: Gaming Mode > Jarvis > *Hold: open Jarvis in Quick Access*. The listening pill (live input
  bars, "Listening", then "Thinking...", then the answer card): [JARVIS.md](JARVIS.md).
- The full Jarvis page is black with the Starfield.

### Plugin logos (TV item 12)

Core's artwork for the user's Eternal plugin forks (`docs/eternal/brand/plugin-logos/`, credited in REBRAND.md),
inlined in `src/coreArtwork.ts`, matched by Decky plugin name in `src/corePluginLogos.ts`:

| Decky plugin name | Logo |
| ----------------- | ---- |
| Discord | assemble |
| Awesome Mix, Now Playing Plus | awesome-mix |
| Nexus Mods, Forge | forge |
| romm-dock, RomM-Dock, The Collector | the-collector |

- Quick Access tab rail: a single-colour steel glyph derived from each tile (`currentColor`, white when focused). A
  user-chosen rail icon still wins; another or renamed plugin keeps its own icon. Only while Core UI is on.
- The Steam menu's Awesome Mix entry: the awesome-mix glyph (Steam's music note if it is ever missing).
- Core's store page: the full tiles as covers for `M2ljay/Eternal-Assemble`, `Eternal-Mix`, `Eternal-Forge` (alias
  `vibe-nexus`) and `Eternal-Collector` (alias `eternal-romm`); upstream plugins keep their own covers.

## Phase 2: the Library (TV items 10 and 11)

Follows the Library board: black with stars behind the grid (`GamepadLibrary` is a page host; its canvas covers only
the visible height), steel small-caps group headers, Steam's glow under capsules off, a 3px crimson focus ring lifted
6px (still under reduced motion), and the tab bar styled like Quick Access: black row, steel tabs, no tab counts, the
open tab gunmetal with a 3px crimson underline (square corners), a focused tab also a 2px crimson ring.

### Library icons and tones

What the CSS Loader themes Enhanced Library and Enhanced Collection did by **position**, Core UI now does by **name**
(`src/coreLibraryIcons.ts`), so adding, hiding or reordering a tab or collection never shifts the others:

- **Tabs** (TabMaster's or Steam's, matched by title, case and punctuation ignored): All Games, Installed, VR,
  PlayStation, Nintendo, Sega, Xbox, Retro, Completed. The icon sits before the label (26px).
- **Collection tiles** in Steam's Collections view, matched by collection name; RomM's `RomM: <platform> (<host>)` form
  works too. A tile with an icon shows it over gunmetal (Steam's collage hidden); a tile without one keeps the collage.
- **Tones**: each family tab gets a 24px marker under its label, and its collection tiles a 40px bar, in the family's
  tone; the active tab adds the crimson underline. All Games, Installed, VR and Completed are steel.

| Family | Tone | Collections (by name) |
| ------ | ---- | --------------------- |
| PlayStation | `#6E8CB8` | PlayStation, PlayStation 2-5, PlayStation Portable, PlayStation Vita |
| Nintendo | `#B07A84` | NES, SNES, Nintendo 64, GameCube, Wii, Wii U, Switch, Game Boy (Color, Advance), DS, 3DS |
| Sega | `#5E9E9A` | Master System, Mega Drive/Genesis, 32X, Sega CD, Saturn, Dreamcast, Game Gear |
| Xbox | `#7FA36B` | Xbox, Xbox 360 (One, Series) |
| Retro | `#8F7CB0` | Arcade, Atari, Neo Geo, TurboGrafx-16/PC Engine, MSX, Commodore, Amiga and the like |

Steam's Collections view has no stable class for a tile, so tiles are found as the links into
`/library/collection/<id>` (and `[data-collection-id]`). **Needs the TV:** that the tiles are found that way on this
Steam build, and where the tab icon sits best (beside the label now; above it is a one-line change).

### Your own icons

The icon set the user prefers is derived from a personal-use pack and is **never committed**. Core loads it at run time
from the PC:

    %APPDATA%\GamingMode\icons\
      map.json
      family-playstation.png, ps2.png, ... (any names)

Core's plugin backend reads it (`get_core_icons` in `main.py`; the cleanest route, it already runs on the PC and
answers Core's own frontend) and hands the images over as data URLs. Rules: only plain file names inside that folder
(no paths), PNG, SVG, WebP or JPEG, at most 1 MB each and 16 MB in all; anything else is skipped and named in the answer's
`errors`. Read once at start, again when Core UI is switched on and at most every ten minutes.

`map.json`: three optional sections, each mapping a name to a file. `tabs` by tab title, `collections` by collection
name (with or without RomM's prefix and host), `keys` by Core's icon key (used for any tab or collection that matches
that key: `all-games`, `installed`, `vr`, `completed`, `playstation`, `nintendo`, `sega`, `xbox`, `retro`, and per
console `ps1`, `ps2`, `ps3`, `psp`, `vita`, `nes`, `snes`, `n64`, `gamecube`, `wii`, `wiiu`, `switch`, `gb`, `gbc`,
`gba`, `ds`, `3ds`, `sms`, `megadrive`, `saturn`, `dreamcast`, `gamegear`, `xbox360`, `arcade`, `atari2600`,
`neogeo`, `pcengine`, `generic`). Names are matched ignoring case and punctuation. A map with none of those sections is
read as one flat list for tabs and collections alike.

```json
{
  "version": 1,
  "tabs": { "All Games": "core-steel-all-games.png", "PlayStation": "core-steel-family-playstation.png" },
  "collections": { "PlayStation 2": "core-steel-ps2.png" },
  "keys": { "n64": "core-steel-n64.png", "snes": "core-steel-snes.png" }
}
```

Order for each tab or tile: the user's map by name, then by key, then Core's original drawings
(`docs/eternal/brand/core-icons/original-*.svg`, inlined in `coreArtwork.ts`: All games, Installed, VR, Completed, PS3,
Xbox, Xbox 360 and the generic pad, which the four family tabs without an original drawing use).

## Phase 2: Home

Follows the Home board: Steam's recent-games hero runs taller (62% of the screen) and fades into black through a mask
(nothing painted over the art); Home's page is black with the Starfield behind the shelves (`BasicHome` is a page
host); section labels in steel small caps; Steam's capsule glow off; focused capsules get the 3px crimson ring, lifted
6px. Core's plugin already patched Home (HomeNews.tsx for the news, DailyHistory.tsx for On this day); `src/coreHome.tsx`
extends that patch. The bottom tabs become:

1. **Jarvis brief** (takes Steam's `WhatsNew` id, so a remembered tab still opens): a greeting for the hour ("Good
   evening, sir"; late hours count as night until 5am), a one-line brief (the last game played), mods with updates if
   Forge publishes them, a **Talk to Jarvis** button that opens Jarvis's Quick Access tab with the input focused, then
   Steam's own news and updates for the user's games with Core's gaming news (what the What's new tab held).
2. **Consoles**: one shelf per family (PlayStation, Nintendo, Sega, Xbox, Retro, VR) built from the user's collections
   by name, with the family's icon and tone; games most recently played first, up to 24; A opens the game page.
3. **Club**: Play Retro Games Club (`src/club/`), registered through the registry below; hidden until the Club is
   on and has data.
4. **On this day**: kept (Steam's Recommended slot).

Steam's What's new and Friends tabs are removed; a remembered Friends tab opens the brief. Everything renders inside an
error boundary whose fallback is what Core rendered before (Steam's Home with the news and On this day), and Core UI off
gives Steam's tabs back. Text in `src/coreHomeLocale.ts` (12 languages).

Not available yet: wishlist sales (no local source; Steam's store data is not reachable offline from Home) and Forge's
mod updates (Forge does not publish them yet). The brief reads `window.__eternalForgeUpdates`
(`{ version: 1, count }` or `{ version: 1, games: [{ appId, name, count }] }`) when Forge starts publishing it.

**Needs the TV:** the tab order and titles, the capsule art on the Consoles shelves (Steam's portrait URLs, then the
local cache), the Talk button, and that Home falls back cleanly if Steam changes its tab component.

### Home tabs: the registration point

`src/coreHomeTabs.ts` keeps a small registry so a module can add a Home tab without touching Home's internals:

```ts
registerHomeTab({ id: "club", label: locale => clubCopy(locale).tab, order: 30,
  render: props => <ClubTab {...props} />, isAvailable: clubAvailable, subscribe: subscribeClub });
```

`label` is a string or a function of the locale; `render({ locale, getLocale })` (or `component`) is what the tab
shows; `order` places it (Consoles 20, Club 30; Steam tabs Core does not know come after). A
tab whose `isAvailable()` is false or throws is left out; `subscribe` tells Home when that may have changed; the returned
function unregisters it. The Club (`src/club/`, merged from `core-club`) registers this way from `coreHome.tsx` with
its `clubHomeTab` (shown once the Club is on and has data). Its line for the brief (`clubBriefLine()`, "Two days left on
this week's pick.") is dormant since the brief left Home in 3.3.8. Its settings sit in Quick Access > Core next to News.

### The Club tab (Play Retro Games Club)

The backend (`quick_settings/club_feed.py`, `ClubFeed`) reads three public pages of playretrogamesclub.com: `/`,
`/nominations/` and `/leaderboards/` (plus one member page for "Your standing"). Politeness: robots.txt
first and obeyed (Crawl-delay included), a full refresh at most once an hour (3.3.8; was 6 hours) and on demand at most once per
10 minutes, doubling backoff after failures, Retry-After honoured, one page at a time with a pause, a bounded body,
User-Agent `Core/<version> (+contact: club member)`, no cookies or sign-in, cached to disk.

**Parsing (3.3.6).** The first parser was written without the real pages and matched nothing on the PC
(`nominations.categories not found`). It now reads the site's own markup, captured on 2026-11-27 and kept verbatim
(trimmed) in `tests/fixtures/club/` with a README describing it. Decky's frozen Windows Python has no `html.parser`,
so a small regex-built DOM (`parse_dom`) stands in for it.

| Page | Read from | Snapshot field |
| ---- | --------- | -------------- |
| Home | four `a.room.<w\|m\|r\|s>` cards (and `x` for a special): `.tag`, `h3`, `.plat` ("NES · about 2.8 hours"), `.facts` (beaten, at 100%, rating), `.first` lines, `.ends <time datetime>` | `picks` |
| Home | `ol.cal-strip` items: `<time datetime>`, `strong`, event `.tag`s, the closing/until `<time>` | `schedule` |
| Home | "Nominations" `.noms li` (`.tag` + `.num`); "Top players" `ol.list` (`.rn`, `a.pname`, `.num`); `ul.totals` | `nominations` fallback, `top` fallback, `stats` |
| Nominations | each `section.run.<event>#gotm\|rhotm\|gots`: `.tag`, `h2` period, "Vote opens `<time>`", `.stat b` count, `table#nomt-<id>` rows (`data-sys`, `data-s-order`, `data-s-hours`, `data-s-name`, the `retroachievements.org/game/<id>` link, `/img/<id>.png`, `a.pname`) | `nominations` |
| Leaderboards | `table#board-all-all` rows: rank, `a.pname`, `data-s-total`/`-hardcore`/`-completed`/`-mastered`/`-firsts`/`-firsthundred`/`-hours`, `.lb-counts` per event | `leaderboard`, `top` |

The output shape is the one the tab already used; 3.3.6 only adds fields: on picks `event` (Assemble's code: `gotw`,
`gotm`, `rhotm`, `gots`, `special`), `cover`, `at100`, `rating`, `hours`, `first_clear`, `first_100`; on nominations
`event`, `period`, `closes_at` and per row `order`, `ra_game_id`, `cover`, `nominator_slug`; on leaderboard rows `hours`
(and the full stats and `by_event` on `top`); on schedule items `title`, `tags`, `until`; and `carried` on the snapshot.
3.3.8: a pick that is not in the library shows the club's own box art (`CLUB_SITE_ART_ALLOWED = true`, the user's call;
only `https://www.playretrogamesclub.com/img/<id>.png|jpg|webp`, from `image` or `cover`), falling back to the platform
badge when there is none or it fails to load; Steam's art still wins for a matched game. The tab refreshes on its own:
hourly in the background (`clubStore.ts`, `CLUB_BACKGROUND_MS`) and on opening the tab, the backend deciding whether its
copy is old enough; the "Updated N minutes ago" line is gone (only "Showing saved data" when the copy is stale).

**Structure flags.** Each flag is true only when its section was parsed: `home.playing_now`, `home.picks`,
`home.top_players`, `home.schedule`, `home.nominations`, `home.stats`, `nominations.categories`, `leaderboards.rows`
(and `member.found` with a display name). A change logs one warning naming the missing flags. A page without picks never
replaces the cache; a section whose flag is false keeps its last good data (listed in `carried`), except nominations,
where the home page's current counts stand in first. A parser exception keeps the whole cache (`parse_error`). The
member page is still read by visible text: no capture of it exists yet.

**Logging a completion through Assemble.** Eternal-Assemble (the Discord plugin) publishes
`window.__eternalAssemble = { version: 1, openClubCompletion(req) }` and fires `eternal_assemble_ready` when it
(re)loads. `req` is `{ event: "gotw" | "gotm" | "rhotm" | "gots" | "special", title, raUsername? }`; the answer is
`{ success: true, opened: "thread" | "channel" }` or `{ success: false, reason, message }`. With the bridge present, the
"How to log a win" panel shows one **Log completion** button per current pick (not ended); it asks Assemble to open the
pick's Discord thread with `/completed` ready, then shows "Opened in Assemble" or Assemble's own message. The user picks
the options and sends it there: Core never sends anything, and Assemble sends nothing automatically. Core does not pass
`raUsername` (the club display name is not known to be the RetroAchievements username). Without Assemble, the panel keeps
the manual steps. Code: `src/club/clubAssemble.ts` (bridge detection, version check, result validation; never throws).

**Needs the TV:** the Log completion buttons' focus order with a controller, Assemble opening the right thread, and the
failure line when Assemble is closed or signed out.

## Phase 3 notes: the game page

Left for phase 3: the game page keeps Steam's grey-blue content area in 3.3.3. Painting it black needs Steam's
app-details class maps (`appdetails`: the root, the play section and the inner content container) and care around the
header art, which must stay clear; that is not a one-line rule. For The Collector's ROM pages to match Steam's game
pages under one Core design, the shared hooks are: the same class maps found through `steamModules.ts` (The Collector
renders its own game detail UI, so it should reuse Steam's play-bar and tab classes where it can, or set
`data-core-ui-host` / `data-core-collection`-style attributes Core UI already styles), the `--core-radius-float` token,
the family tones (`CORE_FAMILY_TONES`) and the focus rules (gunmetal plus crimson, square).

The Collector already draws its ROM page in the Core design (Eternal-Collector, `src/utils/corePageStyles.ts`) and, from
3.3.7, Core gives that page the animated Starfield (below).

### Hosts from other plugins (3.3.7)

A cooperating plugin can have its own black page take the Core Starfield, as Home and the Library do. The contract:

- **Root class.** The plugin gives the page's root element a fixed class that Core lists in `CORE_UI_HOSTS`
  (`src/coreUiStyles.ts`) as `{ id, selector, minArea, page }` instead of a Steam class map (`map` + `key`). The
  selector must be plain class names only (`resolveHostSelector` refuses anything else). Today: The Collector's ROM game
  page, `{ id: "collector-rom-page", selector: ".romm-core-page", page: true, minArea: 0 }`.
- 3.3.11: Awesome Mix's page is a page host too, `{ id: "awesome-mix-page", selector: ".awesome-mix-core-page", page: true, minArea: 0 }`,
  so it gets the starfield the same way.
- 3.3.12: the Discord plugin's (Eternal-Assemble) page, `{ id: "assemble-page", selector: ".assemble-core-page", page: true, minArea: 0 }`.
- **Attribute.** While Core UI is on, Core sets `data-core-ui-host="1"` on that element and puts its canvas
  (`canvas[data-core-ui-stars="collector-rom-page"]`) first inside it, behind the content. Core UI off (or the page
  closing) removes both. A plugin keys off the attribute: The Collector shows its still fallback field only under
  `html[data-core-ui] .romm-core-page:not([data-core-ui-host="1"])`, so the animated field replaces it, and the page is
  plain black without Core UI.
- **The plugin paints the page**, black, and keeps any art outside the element (The Collector's hero art is Steam's
  header above it). Core paints nothing else on it. The canvas covers only the part of the element on screen
  (`viewport`: `--core-ui-scroll` is how far the element's top is above the screen, `--core-ui-page-height` the visible
  height), so stars never reach past the element and never go behind the art.
- Such a host is never full height and never a panel (no stretch, no clear layers), is held still under reduced motion
  and while a game runs like every page host, and is used only when Core UI found Steam's class maps.
- Diagnostics: `window[Symbol.for("core.ui.diagnostics")]().hosts` counts the elements carrying each host's canvas
  (`{ "collector-rom-page": 1 }` on a ROM page). The snapshot lists every host under `coreUi.hosts` (`id`, `selector`,
  `source`: `steam` or `plugin`, `kind`) and records the page as the surface `collector-rom-page`, without labels.

Another plugin adds a line to `CORE_UI_HOSTS` (and its target to `CORE_UI_TARGETS` for the snapshot); nothing else in
Core changes.

## UI Tour

Quick Access > Core > System > **Run UI Tour**. With one press Core walks its pages on its own, saves a screenshot and a
snapshot of each, and compares every page with the previous tour. Built for the TV reviews: one run replaces the photos
and the "save a snapshot on page X" steps of a checklist.

### Running it

- Press **Run UI Tour**. Quick Access closes and a small floating panel (top right; gunmetal, the crimson edge) shows how
  many pages are saved and which page is next. It is hidden for every capture, so no screenshot shows it.
- **B cancels** at any time (Escape or Backspace on a keyboard). While the tour runs every other controller button is
  swallowed, so a stray A never lands on a Play or Install button. Cancelling still saves what was captured and still
  writes the index.
- At the end Core goes back to the page it started from (the route, Home's page and Decky's open plugin), shows the
  **results page** (counts per status, every page with its status chip and difference score, the folder; **Open folder**
  opens it in Explorer, **Close** or B closes) and a toast: "UI Tour finished: N changed, N failed".
- The results page takes the width of Steam's dialog frame, never the screen's (3.4.1: on a 4K TV the rows and their
  difference column ran past the frame to the screen's edge). Rows are `box-sizing: border-box` with `min-width: 0`;
  a long title or failure is cut with an ellipsis. `tests/coreUiTour.test.mjs` pins the rules (no `vw` widths).
- A tab's page is listed by what its tab shows, never by its id (3.4.1: the Library's first tab showed as
  `#LibraryTab_AllGames`). Steam gives some tabs a localization token or an element instead of a label: a token is
  shown as Steam's own label for it (`LocalizationManager.LocalizeString`), else as a readable name made from the token
  ("All games"); an element gives its text; a tab with no title gets its id made readable. Page keys follow the title,
  so that tab's key became `library-all-games` and it is New once in the first tour after the change.

### Compact zip (3.4.5)

When a tour writes its `index.json`, the agent also writes `ui-tour-<version>-<stamp>-compact.zip` next to the tour's
folder in `%APPDATA%\GamingMode\diagnostics`: every page screenshot as a JPEG (longest side at most 1920 px, quality
85) and `index.json`, nothing else (no page snapshots, no `progress.json`, never a token file or any other file of the
diagnostics folder: only names of the tour's own page form, from the tour's own folder). A resumed tour that writes
`index.json` again gets a fresh zip; zips of tours the tour pruned are removed. The tour itself is unchanged: the agent
watches the folder (and sweeps it at start and every five minutes) and builds the zip on a low-priority thread
(`UiTourCompact.cs`, tested in `Source/WindowsUpdates.Tests`; `MarkIIIHost.UiTourCompact.cs`).

### What it visits

Discovered from the live UI where possible, a fixed list where not (`FALLBACK_PAGES` in `src/coreUiTour.ts`):

| Group | Pages |
| --- | --- |
| Home | Home as it opens, each tab of screen two as Steam's tabbed page holds it (Favorites, Achievements, Club, ...; when no tab model is found within 4 s, Core's own list of Home's tabs with their ids, each looked up again at its step and Failed "tab not found on screen" only if still not there), then Consoles |
| Library | the Library as it opens, then each tab of its tab row (collections and TabMaster's console tabs included) |
| Game pages | the most recently played Steam game's page and each tab of screen two; the most recently played non-Steam shortcut's (a ROM's, The Collector's page) and each of its tabs. Skipped when the library has none |
| Pages | Media, Downloads, Settings (top level) |
| Search | the search page idle, then with its field focused (focus only; nothing typed) |
| Store | the store's front page and the Steam game's store page (only `https://store.steampowered.com/` and `/app/<id>/`; never cart, checkout, login, account, wallet or gift pages) |
| Menus | the Steam menu; the power menu (closed again with Escape) |
| Quick Access | each tab of the rail (read in Quick Access's own BrowserView document), named by Steam's tab id where known (notifications, friends, settings, performance, help, music, decky, core, jarvis) else by its label; Core's and Jarvis's tabs by the ids they carry now (through the Shortcuts bridge, Shortcuts' own, from Decky's tabs hook); on Core's tab also **Look expanded** (`qam-core-look`; closed again if the tour opened it); on Decky's tab each plugin's panel (`qam-decky-<plugin>`, through Decky's own `setActivePlugin`). Without a readable rail: the fixed tab ids |
| Toast | Core's own test toast ("Test toast from the UI Tour · <time>") |

### Safety

The tour only navigates (Steam's `Navigation` calls and routes, Decky's plugin selection) and opens menus. **It never
clicks an element** (3.3.18). Tabs are switched the way Steam's own tab row switches them, through the tab model's
setter: Home's `setActiveTab` (recorded by Core Home on each render, `homeTabModel`), the Library's and a game page's
`onShowTab` (read from the tabbed page's props, `tabModelFromProps`, along React's current tree, `fiberPropsChain`),
Quick Access's tabs through Steam's `MenuStore.OpenQuickAccessMenu`. A tab already active is not switched again; a switch
the model has not reported after 2 s (`TAB_RETRY_MS`) is made once more, and the page says so. Look opens through Core's own section state (`coreLookSection`). A tab row without a
readable model is not switched at all (its pages are Failed "tab not found on screen").

The one element it touches is the search field, focused (`safeFocus`, never clicked, nothing typed) after
`guardActivation` passed it: never a link or anything inside one (`a[href]`, `[href]`), never an element whose React
props carry a navigation handler (`href`, `to`, `url`, `route`, `onNavigate`, ...), never a select or form element,
never a disabled control, never anything whose words or classes name an action (`ACTION_WORDS`, `ACTION_CLASSES`).
Tests pin that neither the logic nor the Steam wiring contains a click, a synthetic mouse or pointer event, or a
`location` / `window.open` / `history.go` call.

**3.3.17 (the first run on the TV).** After Home, Favorites and Achievements, Steam's interface (the SharedJSContext)
reloaded at 12:51:26, five seconds after the Achievements capture, while the tour waited for Home's Club tab to settle.
The webhelper log shows a new renderer process and the context loading `/routes/library/home` again: the route it was
already on, so a reload of the same document, not a link followed (Home's tab row is plain `Focusable` divs with no
anchor, per the run's 03 snapshot; the Club tab's content has no link either). The one thing the tour had done in that
window was a synthetic DOM `click()` on the Club tab's element; why Steam's renderer went away is not in the logs. What
is certain is that 3.3.17 activated Steam's tabs by dispatching DOM clicks into Steam's own focus system, which the tour
does not control (and the Club tab mounts with a focused card whose activation runs a game). 3.3.18 removes every DOM
click and switches tabs through the tab models above. The progress panel also went into Steam's hidden 1 x 1
SharedJSContext document, so it never showed; it is drawn in Big Picture's window now.

### Surviving a reload of Steam's interface

Before each step the frontend records it with the backend (`ui_tour_step`: number, key, title), in the run's
`progress.json` with every page saved so far. If Steam's interface reloads on a step, the file is left at `running`. At
Core's next start (8 s after the plugin loads) `ui_tour_recover` closes that run: the step is a Failed page ("Steam's
interface reloaded on this step"), `index.json` is written for what was captured (`interrupted: true`), and one
notification says so and offers **Resume tour (skips that page)** (also a button above Run UI Tour in Core › System
until a new tour starts). Resuming (`ui_tour_resume`) reopens the run and goes on after that step, numbering on; the
pages it already holds keep their keys. Finishing removes `progress.json`; starting a new tour closes any run left
waiting.

### Core's version in the folder name

3.3.17's folders said `ui-tour-0.0.0-...`: the version came only from the agent's Health answer, whose core-update row
carries it under `data` (with `latest` left out when null), which the parser did not read. The agent now answers it
itself (`POST /diagnostics/version`, token-checked, `EternalRelease.Version`); Health (read correctly now) is the
fallback for an older agent, `0.0.0` the last resort.

### Settle

Each page waits until it has settled before the capture (`createSettle`, `waitForSettle`): the route (or the menu,
Quick Access tab, Decky plugin, Home page or selected tab) is reached, no image in view is still loading, no finite
animation is running (an endless one such as a pulse is ignored), and the element count has held still for the quiet
time, and never before the minimum time. Bounded: 10 s for a page (15 s for game pages, 20 s for the store, 6 s for
menus and the toast).

- **What counts** (`domSample`): an image still loading counts only when its box is inside its window's viewport (lazy
  artwork below the fold never starts loading). A step on a surface (the Steam menu, the power menu's context menu,
  Quick Access, the toast) counts only that surface's elements, images and animations, wherever its window is; a page
  counts Big Picture's own documents.
- **Verdicts**: a page never reached is Failed with no capture ("timeout: page not reached"). A page that arrived and
  held still with images still loading as the one thing missing is captured and keeps its status, with a note
  (`warning`: "arrived; 2 image(s) still loading after 10 s"). One that arrived but never settled otherwise is Failed
  with its capture kept ("... animation(s) still running", "page still changing"). The tour goes on either way.

Where the tour looks: surfaces, Quick Access's rail, the toast and the cancel sweep use Big Picture's documents plus
Steam's BrowserView documents (Quick Access, the Steam menu, toasts and context menus each live in one), rescanned every
second (`popupDocuments(..., 1000)`).

**3.3.18 (the first full run on the TV, 2026-12-03): 0 changed, 32 failed, 23 new.** Four causes, all fixed in 3.4:

- 21 pages "image(s) still loading" (both menus, every Quick Access tab and Decky plugin, Consoles): every image of every
  document counted, and Home's lazy artwork below the fold behind the menu never loads. Now viewport and surface only,
  and images alone are a note.
- 9 tab pages "page not reached", every second one (Installed, PlayStation, Sega, Retro; Game Info; Community, Mods): a
  DOM node's `__reactFiber$` keeps the fiber that created it, and React swaps it with its alternate on each commit, so
  the plain walk up read the tabbed page's props of every other commit (the previous tab still active). The tour now
  reads React's current tree, from the fiber root down (`currentFiberPath`).
- Home's Club "tab not found on screen", Favorites and Achievements not visited: no Home tab model when the tabs were
  planned, so only the registered tabs (Club) were planned, and failed at once.
- Jarvis's tab and the toast "page not reached": both live in BrowserView documents the tour never looked in (the rail
  was never read either: the run used the fixed tab ids). Jarvis's tab is also opened by the id it carries now.

### What it saves

    %APPDATA%\GamingMode\diagnostics\ui-tour-<core version>-<yyyyMMdd-HHmmss>\
        01-home.png  01-home.json  02-home-favorites.png  ...  index.json

- `<nn>-<page-key>.json`: the Core UI snapshot of that screen only (the probe's `captureNow`, not the surfaces remembered
  from earlier pages), with a `tour` block (run, index, key, title, route, failure).
- `<nn>-<page-key>.png`: the agent's true-framebuffer screenshot (`POST /diagnostics/screenshot?name=..&folder=..&thumb=1`;
  the agent checks the run folder and file name, `DiagnosticScreenshotName.ValidTourFolder` / `ValidTourFile`, and writes
  only inside its own diagnostics folder). With `thumb=1` it also answers a 64 x 36 grey picture of the capture
  (`DiagnosticScreenshotName.Thumbnail`) that the comparison uses. An agent older than the tour refuses the folder: the
  backend then takes the snapshot's own name and moves the file into the run (no grey picture; the structure decides).
- `index.json` (`kind: "core-ui-tour"`): version, started and finished times, cancelled, the previous run compared
  against, the counts, `warnings` (pages captured with a note), and per page: key, title, route, status, `diffScore`
  (with `imageScore` and `domScore`), the JSON and PNG names, the failure reason or the `warning`, plus the structure
  shape and the grey picture the next tour compares with. The results page shows a note in grey where a failure would be
  in crimson.
- The version is Core's (`EternalRelease.Version` through the agent's Health answer; `0.0.0` when the agent is not
  reachable). Pruning: the last **3** runs are kept, the newest is never removed, only folders of the tour's own name
  form and only the tour's own files inside them (`prune_tours`); the snapshot's own pruning (the last 20) is unchanged.

### The comparison

Against the newest earlier run with an index, page by page by key (`quick_settings/ui_tour.py`, pure):

- **New**: the key was not in the previous run (or failed there). **Failed**: this run could not capture or settle it.
- **Changed**: the grey pictures (each blurred 3 x 3 first, so a one-pixel shift or a moving star does not count) differ
  in more than 2% of their pixels by more than 24 of 255, or the page's element shape (per surface, depth and tag, how
  many elements; Steam's hashed class names, labels and text are left out) moved by more than 0.12, or a surface
  appeared or vanished. **Unchanged** otherwise. The score is the larger of the two measures.

### Tests

`tests/coreUiTour.test.mjs` (page keys, tab discovery and the fallback list, the guard, the store allowlist, settle and
its timeouts, a whole run against a fake Steam with a failure, a cancel and the Quick Access fallback, the 12
languages, the probe's `captureNow`; and each 3.3.18 failure class reproduced and fixed: artwork behind a menu and lazy
art below the fold, a fake React that swaps fibers on each commit, a dropped tab switch, Home's late tab model, Jarvis
under the Shortcuts bridge's id, a toast seen late and briefly), `tests/test_ui_tour.py` (folder and file names,
pruning, the shape and image measures, the classifier, two runs indexed, notes kept with the status, the backend
methods with a new and an old agent) and
`Source/MarkIII.Tests/CoreUiTourTests.cs` (the agent's run folder and page names, the grey picture).

### TV checklist (UI Tour)

1. Quick Access > Core > System > Run UI Tour: the panel at the top right counts pages; Home, the Library, a Steam game,
   a ROM, Media, Downloads, Settings, search, the store, the Steam menu, the power menu, every Quick Access tab (Core with
   Look open, each Decky plugin) and a toast pass by; no game starts, nothing installs; the results page lists every page
   with its chip (green Unchanged, crimson Failed), Open folder shows the run; the toast says "UI Tour finished: ...".
   Run it again: most pages Unchanged. Press B in the middle of a run: it stops, the page you started on comes back, the
   results say cancelled. No PNG shows the tour's panel.
2. (3.3.18) The folder is `ui-tour-3.3.18-...`, not 0.0.0. The panel shows at the top right of Big Picture during the run.
   Home's Favorites, Achievements and Club pass without Steam's interface reloading. If it ever reloads mid-tour: after
   Core comes back, a notification says on which page, and Resume tour (skips that page) goes on from the next one.
3. (3.4, the verdicts) A full run on the TV: the menus, Quick Access tabs and Decky plugins are not Failed; at most a
   grey note ("arrived; N image(s) still loading"). Every Library collection tab and every game-page tab is reached (a
   "tab switched a second time" note is fine, but say how often). Home lists Favorites, Achievements and Club, Quick
   Access lists the rail as it is (Jarvis included, keyed `qam-jarvis`), and the toast is captured. Failed should be
   empty, or only pages that really did not open.

## Screensaver

Mark IV form (3.4.3): two styles, Bounce and Orbit, see "Screensaver (Mark IV)" above.

Core registers **Core Starfield** in Steam's screensaver list (`src/circlesScreensaver.ts`). From 3.3.3 it is also the
default, once: right after registration, if Steam's screensaver is its game-hero slideshow or nothing has been chosen,
and Core has not done this before (`core.ui.starfield-default` in Steam's localStorage), Core selects Core Starfield
through Steam's settings store setter (`src/coreScreensaverDefault.ts`; no config file is written). A user who had
already picked another screensaver keeps it, and the flag means a later choice (Steam's slideshow included) is never
overridden. A client without a known setter is left alone and tried again on the next start. Quick Access > Core > Look
> **Use Core Starfield as screensaver** selects it, or goes back to Steam's slideshow.

**Needs the TV:** which setter this Steam build offers (the console logs `[Core] Starfield screensaver default: applied`
or `unavailable`), and that the switch follows a choice made in Steam's own Settings.

## Turning it off

Quick Access > Core > **Look** > **Core UI** (on by default; `core.ui.enabled` in Steam's localStorage). Off removes
the stylesheet, the `data-core-ui` attribute, every Starfield canvas, the Jarvis orb, the controller-prompt pin, the
full-height stretch, the logo band, the Library's icons and tones, the plugin logos on the rail and Core Home's tabs at
once; Steam looks and behaves as without Core UI. The Steam menu entries, Jarvis's tab and the tap/hold combo do not
depend on it.

## CSS Loader

Core UI does not use CSS Loader and does not need it. If a CSS Loader theme is switched back on, Core UI wins on the
areas it styles: every selector starts with `html[data-core-ui]`, repeats its target class (Steam's class map value
twice) plus `:not(#core-ui-boost)` (an id's weight, 3.3.4), every declaration is `!important`, and Core UI's stylesheet
stays last in `<head>`, so Core UI's rules out-rank any class-based theme rule, `!important` included. The legacy Core
themes are switched off while Core UI is on (see "3.3.4" above). Areas Core UI does not style (the game page, Settings) keep the
theme. Enhanced Library and Enhanced Collection are no longer needed: Core UI draws the Library's icons itself. The old Core theme should stay off: its menu, Quick Access and context-menu files duplicate Core UI.

## How it works

- `src/coreUiStyles.ts`: finds Steam's class maps (main menu, Quick Access, Quick Access controls, footer, header,
  dropdown, Big Picture context menu, dialog fields and the phase 2 maps) by a signature of keys (3.3.8, above), and
  builds the stylesheet. A rule whose map or class
  is missing on the running client is left out and logged once (`[Core UI] <rule>: Steam class map not found`); the
  rest still applies. No hashed class name is written in the source.
- `src/coreUi.ts`: injects the one stylesheet into every Steam UI document (Big Picture and its popups), places the
  Starfield canvases and the orb, rebuilds while class maps are still loading (up to 20 tries), and tears everything
  down on *off*.
- `src/coreStarfield.ts`: the Core Starfield's flight (the screensaver's seeded field, colours, projection and speed;
  `screensaver/main.js` keeps the bouncing emblem or Orbit, the clock and the cards; `screensaver/logic.js` their rules). One shared field and one animation loop for every surface,
  160 stars, at most 30 frames a second, drawn only while a surface is on screen and large enough; held still (one
  frame) while a game runs and under reduced motion. A closed menu costs one cheap check a second.
- `src/coreUiDom.ts` (clear layers, black chrome, the logo band, undoable inline edits), `src/coreFullHeight.ts`,
  `src/coreLibraryIcons.ts`, `src/corePluginLogos.ts`, `src/coreArtwork.ts`, `src/coreHome.tsx`, `src/coreHomeTabs.ts`,
  `src/coreHomeLocale.ts` (12 languages), `src/coreScreensaverDefault.ts` (3.3.3).
- `src/coreInputPrompts.ts`, `src/coreMenuEntries.ts`, `src/coreUiSetting.ts`, `src/coreUiLocale.ts` (12 languages),
  `src/CoreUiSection.tsx`, `src/CoreStars.tsx`, `src/jarvisPresence.ts`, `src/jarvisTabLocale.ts` (12 languages).

Tests (Linux and CI): `tests/coreUi.test.mjs` (selectors from fake Decky 3 and Decky 4 class maps, missing maps,
brand checks, context menus, full height, the Starfield, the Awesome Mix swap, the setting on and off, the orb, the
controller-prompt pin), `tests/coreUiPhase2.test.mjs` (3.3.3: full height on Steam-shaped fake DOMs, the logo band,
black chrome, clear layers, corners, tab and collection matching, tones, icon fallbacks, the decorator, plugin logos,
Home's tabs and registry, the screensaver default, frames per window), `tests/coreUiSnapshot.test.mjs` (3.3.4: snapshot
pruning, the size cap and scheduling, the selector table, stylesheet order, rail icons, tab, row, tile and capsule
builders, the Starfield's density, the brief's data, the legacy CSS Loader guard), `tests/test_core_ui_snapshot.py`
(3.3.4: the snapshot file, legacy themes off and back on, the AppData and icon folder choice),
`tests/test_core_icons.py` (the icon folder), the 3.3.7 plugin host tests in `tests/coreUi.test.mjs` and
`tests/coreUiSnapshot.test.mjs` (The Collector's page found by its class, the attribute on and off, the canvas only over
the visible part, reduced motion, the snapshot's host list) and
`tests/coreUiMatchers.test.mjs` (3.3.8: every matcher against the real key lists in `tests/fixtures/steam-class-maps.json`,
no matcher hanging on one key, every Quick Access rule applying on today's client, the closest-candidate record, Home's
tab row) and
`tests/coreJarvisTab.test.mjs` (tap/hold split, opening and closing the Jarvis tab, the tab
after Core's, the orb states, defaults, text).

## TV checklist (phase 1)

Stable Steam, Decky 3.3.1, every CSS Loader theme off, Core 3.3.1 installed.

1. Steam menu: black panel with drifting stars from the top edge of the screen to the bottom, the Core wordmark above
   Home, every icon and label on the same left line (Home, Library, Discord, Awesome Mix, Store, Friends & Chat, Media,
   Downloads, Settings, Power). Move down: the focused row is gunmetal with a crimson bar on its left, no underline,
   no glow. Home's marker is crimson. The "MENU" footer is black.
2. Awesome Mix in the Steam menu opens its YouTube Music page. Disable Awesome Mix in Decky: the entry disappears
   within 5 seconds; enable it: it comes back. *Digital stores* is gone from the Steam menu (and, from Mark IV, from
   Core altogether: [STEAM-ONLY.md](STEAM-ONLY.md)).
3. Quick Access: black with stars from top to bottom, no grey or blue-grey bars around the title, the open tab
   gunmetal with the crimson bar, black footer with readable A / B hints. Discord's tab: the *Servers* dropdown and the
   buttons are gunmetal; focused ones get the crimson ring.
4. Context menus: a game tile's Options, then *Manage*: black with stars, hairline separators, focused item gunmetal
   with the crimson left bar, *Uninstall* in crimson text, disabled items grey. The menus opened from the Steam menu
   and Quick Access look the same.
5. Top bar and hint bar: clear over Home's art; no grey strip under the Steam menu or Quick Access.
6. Button hints: press a key on a keyboard, move the mouse, dictate from the Jarvis tab: the hints stay A / B / ≡ in the
   controller's own style. With an Xbox controller they are Xbox glyphs; with the Steam Controller, Steam's.
7. Jarvis: the orb sits after the clock (dim). Tap L5+R5 and ask something: it pulses while listening and thinking,
   then shows a crimson ring for 4 s. Hold L5+R5: Quick Access opens on the Jarvis tab with the cursor in the field; hold
   again: closes. In a game: hold opens Quick Access over it; the orb is hidden in the game unless Jarvis is busy.
8. Quick Access > Core > Look > **Core UI** off: everything above returns to Steam's look at once (no restart);
   on again: back.
9. Re-enable one CSS Loader theme that styles the Steam menu: Core UI's menu still wins; Home follows the theme.
10. Leave the Steam menu open for a minute with a game running: the stars hold still. Settings > Accessibility >
    reduce motion (Windows animation effects off): stars still, no pulse.
11. 4K output: the same layout; stars a little softer.

Inferred and to confirm on the TV: which element Steam's `Menu` class sits on in the Steam menu and Quick Access (the
star canvas and wordmark go there), whether the menus' ancestors clip the full-height extension, Steam's
`OpenQuickAccessMenu` accepting Core's tab ids, and the navigation-source pin (above).

## TV checklist (3.3.3)

Same setup, Core 3.3.3, Enhanced Library and Enhanced Collection off. Numbers follow the TV list.

1. Steam menu: the ring mark alone, small, top left; move to Home and up: the focus fill never covers the mark.
2. (4, 7) Quick Access: stars behind the whole panel, the tab rail, the title strip and every plugin; CSS Loader's tab
   has no grey area and its controls still work.
3. (5) Open the Steam menu: the stars drift. Close it: they stop (diagnostics `idle`). In a game: still.
4. (6) Top bar and hint bar pure black over the Library and Settings; clear over Home's hero art.
5. (8) No logo in Quick Access; "Core" as the title.
6. (9) Steam menu and Quick Access from the very top edge to the very bottom; clock and hints readable; a long Quick
   Access tab still scrolls and keeps focus.
7. (10, 11) Library: tab icons beside the labels, the family markers in their tones, the active tab's crimson underline;
   Collections view: icons and tone bars on the console tiles. With `%APPDATA%\GamingMode\icons\map.json` in place
   the user's icons replace Core's.
8. (12) Quick Access rail: Discord, Awesome Mix, Forge and The Collector show Core's logos; Awesome Mix's Steam menu
   entry shows its mark.
9. Corners: side panels, bars and focus square; context menus and tiles rounded 10px.
10. Home: Jarvis brief (greeting, last game, Talk opens Jarvis), Consoles shelves, On this day; no What's new or Friends.
11. Screensaver: after the first start, Steam's screensaver is Core Starfield; pick another in Steam, restart Core: it
    stays. The Look switch selects and deselects it.

## TV checklist (3.3.4)

Same setup, Core 3.3.4.

1. After start: `%APPDATA%\GamingMode\diagnostics\core-ui-snapshot.json` exists (reason `start`); open the Steam menu,
   Quick Access (a few tabs), a context menu, the Library (tabs, Collections) and Home: the file is rewritten with those
   surfaces. Quick Access > Core > Look > **Save Core UI snapshot** writes it at once and shows the path.
2. CSS Loader: the `Core` theme is off after start (its `config_USER.json` reads `"active": false`); Core UI off switches
   it back on; the user's other themes keep their state.
3. Steam menu: Core UI's look (ring mark only, gunmetal focus with the square crimson bar, crimson Home marker, black
   MENU footer), not the old theme's.
4. Quick Access: rail icons as large as Steam's own; the open tab gunmetal; Decky's plugin list gunmetal rows with the
   crimson left bar on focus, no white row, no grey-blue band under the title.
5. Library: one short underline per tab, only on focus (tone) and the open tab (crimson); the user's PB-line icons on the
   tabs (the snapshot's `icons.library.tabs` says `user-name`); collection tiles with the icon centred and the name below;
   smaller capsules with black gutters.
6. Home: the Jarvis brief hero (greeting, date, time, weather, Continue with art, the Club's pick, chips, orb, Talk).

## TV checklist (3.3.7)

Same setup, Core 3.3.7, The Collector with the Core game page (`collector-core-look`).

1. Open a ROM's game page: the black part below the hero art has drifting stars (diagnostics `hosts` shows
   `collector-rom-page: 1`, `state` `moving`); the hero art itself has no stars over it.
2. Scroll down the page: the stars stay behind the whole visible black area and do not slide over the art.
3. Core UI off (Quick Access > Core > Look): the page is plain black, with no stars; on again: the animated
   field is back. With reduced motion, the stars hold still.

## TV checklist (3.3.8)

Same setup, Core 3.3.8.

1. Quick Access: black panel with stars, clear title strip, the rail clear with a thin gunmetal divider, the open tab
   gunmetal (no grey-blue), Core's rail icons full size. Decky's plugin list: gunmetal rows, the crimson left bar on
   focus. The snapshot's `coreUi.mapRoutes` shows `quickaccess` and `gamepaddialog` found, `coreUi.skipped` has no
   `qam-*` rule, and `coreUi.mapCandidates` is empty.
2. Home: only Consoles (open by default) and Club; no brief, no On this day. The tab row has no pill: steel labels,
   one short crimson underline under the open tab, stars visible behind the row. No "sir" anywhere on screen.
3. Library: tabs unchanged from 3.3.7 (black row, one marker). A game page's tabs keep Steam's look.
4. The Steam menu has about as many stars as on a 1080p screen; full pages are denser than in 3.3.7.
5. Open a ROM in The Collector, then go to Downloads, Settings > System and a Steam game page: no black band, no stars
   over the page content (the snapshot's diagnostics `hosts` has no `collector-rom-page`).
6. Quick Access: the rail stays put for a minute (no tab appearing or vanishing); no tab carries an inline
   `display: flex`; Decky's, Core's and Jarvis's tabs are always there.
7. The top bar's search: square gunmetal field, grey placeholder, crimson underline when focused, no blue.
8. Settings: the focused row gunmetal with the crimson left bar (the left navigation may still be Steam's).
9. Home: capsules smaller; the focused one stays inside its row and the screen. Club: box art on every pick (or the
   platform badge if an image fails); no "Updated" line; it refreshes on its own.

## TV checklist (3.3.9)

Same setup, Core 3.3.9.

1. A Steam game page: the art fills the screen above the footer, no top gradient, the logo bottom-left (at most 120px);
   the transparent play bar with crimson Play (white ring on focus), LAST PLAYED and PLAY TIME, square black icon
   buttons with a crimson edge on focus; the cloud as a button. Press Play: the art grows to full screen smoothly.
2. Press down: screen two is black with stars from the play bar down, never over the art; tabs with the single crimson
   underline; section cards gunmetal with rounded corners. The snapshot's diagnostics show `hosts.game-page: 1`.
3. A ROM page (The Collector) looks the same as before and has no Core `game-page` canvas; a non-Steam shortcut's page
   looks like a Steam game's; leaving any game page leaves no stars behind.
4. Home opens on Favorites: big portrait art of the user's favourites, most recent first, the ring inside the tile, A
   opens the game; empty, the hint with the Options prompt. Home > Consoles: one tile per console, eight across, white logos on gunmetal with the family bar (names where the
   pack has no logo); A opens that console's games. Quick Access > Core > Look > Re-import icon pack answers with the count.
5. Settings, Downloads, the in-game Steam menu, the controller configurator and search: black, gunmetal rows, crimson
   focus bar, no blue. Anything still blue: save a Core UI snapshot (its `mapCandidates` names the closest map).
6. Quick Access and the Steam menu are styled at last: black with stars, Core's rows and tabs. The snapshot's
   `documents` lists `QuickAccess_uid*` and `MainMenu_uid*` with `coreStyle: true`.
7. Home: the focused game's art fills the screen at full brightness, the carousel low with the game's name above it, no
   "Recent games" header, no green triangle; scroll down for the tabs and shelves on black with stars.
8. The top bar is transparent on every page, the search too (steel underline, crimson when focused); the clock and
   icons readable over bright art.
9. A Steam game page: down from the play bar lands on screen two with its tab row at the top; up returns to screen one.

## TV checklist (3.3.10)

Same setup, Core 3.3.10.

1. The Steam menu (and the menu while a game runs): black with stars, the ring mark top left, steel rows, the focused row
   gunmetal with the crimson left bar, the current page's dot crimson; no Steam blue anywhere, the area around the rows
   included. Core's log has `[Core UI] class map mainmenu: 2 modules match; took the one with ...` (or no line when only
   one matched), and a saved snapshot's `coreUi.mapAmbiguity` says which module was taken.
2. Quick Access: every rail icon, Steam's and the plugins' (Discord, Awesome Mix, Core, Jarvis), the same size and centred
   in its tab; the selected fill is the full square tab and the icon sits in its middle.
3. Settings: the page list and page black, the open page gunmetal with the crimson bar, sub-headers steel small caps,
   toggles crimson when on; a confirm dialog (for example Exit Big Picture) gunmetal with rounded corners. Anything
   still blue: save a snapshot (`mapAmbiguity`, `mapCandidates`).
4. Home and the Library: no ring or box around a focused capsule (Fight Night included); Steam's own lift shows focus. A
   focused Favorites tile lifts with no ring.
5. Home > Favorites, scrolled down: the tab row above the grid (not over it), nothing of The Collector's shelf behind the
   grid, the shelf in its own row between screen one and the tabs. Street Fighter 6 (or any game without portrait art)
   shows its hero with its logo, or its name, never an empty box.
6. Scroll Home past the first screen: the clock, weather, search and icons slide away; back to the top, they return.
   A shelf scrolled sideways never hides them. The same on the Library past its first screen.
7. Home opens on the Home page: `L1 HOME CONSOLES R1` top left, the clock on the right, no search field; the focused
   game's art fills the screen; the row sits just above the footer (focused about 146 x 219, others 127 x 191), no name
   or playtime anywhere; the art changes only when focus rests, with a short crossfade.
8. Down: the page jumps to Favorites / Achievements / Club. B, or up from the tab row: straight back to the tile.
   L1/R1 on screen one switch pages; on screen two they switch Steam's tabs.
9. R1: Consoles. The club's owned Game of the Week / Month first (tagged), then consoles most recently played first,
   each its ColorGrade hero with its logo; Xbox 360 / PS4 (no pack art) gunmetal with a logo, icon or name, the
   background black with stars. A opens the collection; down: that console's recent games.
10. Achievements: Steam's rows and (with The Collector win.36) RetroAchievements'; rarity fills in after the first
    visit; the tab draws at once on the next. Club: four tall cards, X/Y on the focused pick, three focusable boxes,
    focus starting on the first pick. Empty tabs: one grey line.
11. Quick Access: the rail on the right; left from the rail enters the content, right from the content's edge returns to
    the open tab; sliders still move with left and right; Decky's list and the Jarvis tab look as before.

## 3.3.11

### Class maps: duplicate modules are merged

Steam ships some class modules twice or three times with identical keys and different hashes (the 3.3.10 snapshot:
`mainmenu` 2, `settings` 3, `overlay` 2). Core used to pick one, and the one on screen was often the other: the Steam
menu and Settings stayed in Steam's colours. Now every module that matches a map equally well is merged
(`mergeMaps`): a key holds every distinct class, `|`-separated, and `classSelector` writes `:is(.a.a,.b.b)`. The
snapshot's `mapAmbiguity` records `merged`. The separate `ingamemenu` map is gone: the in-game keys live in the main
menu's module. The light blue in the photos was not a light theme (CSS Loader had nothing active).

### The game page: what matches

The 3.3.10 snapshot of a Steam game page (route `/library/app/3595230`) shows Core's maps do match; it recorded no
game-page surface only because the snapshot had no game-page entries (now `game-hero`, `game-playbar`,
`game-screen-two`, `game-section`). Seen live:

| Part | Map key | Class on the TV (this Steam build) |
| --- | --- | --- |
| Page host (`game-page`, Starfield) | `appdetails.AppDetailsContainer` | `_2-ns_GqXzymHk0jsXBBWJ1` |
| Page root (Clean Gameview's play bar background) | `appdetails.AppDetailsRoot` | `_3fp5y6tdU77MdrCQZt_aS9` |
| Screen two's tab page | `tabbedpage.GamepadTabbedPage` inside the host | `_3IBLc81yyL08OJ7rfKtF00` |
| Screen two's tab bar | `tabbedpage.TabRow` | `_19z_50-qWZWxcgXfWNtSWb` (row wrapper `_2JobstxtZVYF3078DblN2M`) |
| Screen two's tabs | `tabbedpage.Tab` / `Selected` / `TabTitle` | `_3eEbSktrstBdLk0dVpnKVI` / `_3Gp1bACHx__POxmy6Gd3kG` / `_1nq0ibcuVEbRv0z_wk9pIQ` |
| Play section | `appdetails.PlaySection` | `_3scbHORkYB7utTUGfkMCC_` (Clean Gameview; not in the snapshot) |
| Play button | `appdetails.AppActionButton` | `QsZdWtHTlIK9KIKbscNTt` (Clean Gameview) |
| Section cards | `appsection.AppDetailsSectionContainer`, `RightColumnSection`; `appdetails.GameInfoContainer`, `GameInfoQuickLinks`, `GameInfoCollections` | read at runtime |

Use the selectors Core resolves at runtime (the snapshot's `selectors` and `hosts`), never the hashes: they change
with Steam builds. Two maps are new: `appview` (the page's outer view: `HeaderLoaded`, `InnerContainer`,
`AppDetailsOverviewPanel`, `ScrollContainer`, `Glassy`, the module @decky/ui's `appDetailsClasses` finds) and
`actionbutton` (`PlayButtonContainer`, `PlayButton`, `Green`, @decky/ui's `appActionButtonClasses`).

### The game view, Steam and ROM alike

The Collector draws its play bar with Steam's own classes (`ActionRow`, `ActionButtonAndStatusPanel`, `AppButtons`,
`StatusAndStats`, `GameStatsSection`), so one set of rules styles both pages; its own parts are reached by its fixed
classes (`.romm-game-view`, `.romm-tab`, `.romm-core-card`). No Collector change is needed.

- `game-actions`: Play / Install crimson with white text, square, 48px tall and at least 200px wide (Steam's
  `PlayButton` and its green state, The Collector's `.romm-native-play` / `.romm-btn-play`); the stats right after it
  (hint label over a steel value); the icon buttons square black 48px right after the stats (the row is
  `justify-content: flex-start`, nothing grows).
- `game-still-art`: no header video; the logo pinned bottom-left (2.8vw).
- `game-view-clear`: Steam's tinted panels clear (`Glassy`, the light blue under the description and behind screen
  two; the overview panel, the scroll container, the content and the section list; screen two's tabbed page inside
  the game page). Steam's page is black under them; The Collector's page paints its own.
- `game-info-cards`, `game-sections`: gunmetal cards, the crimson focus bar.
- `rom-screen-two`: The Collector's tabs without Steam's focus box; the crimson underline marks the open tab; gunmetal
  cards and chips.

### Home

- Screen one ends 100px above the bottom (`HOME_SCREEN_CUT_PX`: the 42px footer and screen two's 58px tab names), so on
  screen one exactly screen two's tab names show, right above the footer; the art still fills the screen. Screen two's
  tab content starts 42px lower so nothing else peeks. The row is a little smaller (focused 27%, others 23.5%; consoles
  19.5% / 16.5%), 1.6% above the tab names: 137 x 205 focused on the TV, 119 x 178 the others, bottom 112px.
- Core's tiles have no focus ring (`noFocusRing`, and no `::before`/`::after`).
- The Home row holds games only (`isHomeGame`): Steam's games, demos and mods; tools (SteamVR), applications and
  launcher or emulator shortcuts (by name) go. VR games stay.
- Options on any game tile Core draws (the Home row, club picks, Consoles' recently played, Favorites, Achievements)
  opens Steam's own game context menu (`coreGameMenu.ts`: the component Steam's `LibraryContextMenu` module exports,
  shown with DFL's `showContextMenu` for the app's overview).
- A on a console opens its collection through Steam's own route builder, looked up once in Steam's modules
  (`lookUpCollectionRoutes`; only short one-argument functions whose source builds a collection path are called);
  `/library/collection/<id>` is the fallback. Screen two ends with an *All* tile that opens the same collection.
- Club picks match owned games whether installed or not (both of Steam's app lists are read).

### Quick Access

- The rail sits at the right edge of the part of the Quick Access window that is on screen: Steam's window is 855px
  wide with about 350px visible on the TV. `measureQamVisible` reads the main window's Quick Access placeholder (its
  left edge against the main window's width), else the window's own `screenX` against the screen; the Menu takes that
  width (`data-core-qam-visible`, `--core-qam-visible`). Rail icons without a fill use `currentColor`.
- Full height: Steam lays each popup window over its `ViewPlaceholder` in the main window, inset by the top bar and the
  footer (top 40px, bottom 40px; the Quick Access window measured 855 x 679 on a 758 screen). `panels-full-height`
  sets both placeholders (Quick Access and the Steam menu) to the full height; a Quick Access window that comes out
  full height gets a 40px top safe area (`data-core-qam-full`). Popup windows sit above the main window, so the top bar
  and footer never draw over them. Not verified on the TV: whether Steam re-reads the placeholder when it sizes the
  window (TV checklist).
- **Core is one list** (the QAMCore board, `ControlCenter.tsx`): the Core ring and "Core" as the title; *Quick*, always
  open: Display (current output), Sound (current output), Performance (its power and profile controls) and Power
  (Sleep, Restart, Shut down: Steam's own `SuspendPC` / `RestartPC` / `ShutdownPC`), each opening its picker under it;
  then sections that open and close with A and keep their state (`expandedSections`, ids `group/*`): Sound (mixer,
  devices), Display & graphics (display, frame timing, shaders, NVIDIA, Radeon, Lossless Scaling), Controller,
  Downloads (only while a store download runs), Look (Core UI, the Starfield screensaver, *Back buttons and trackpads in
  menus*, snapshot, icon pack, the top bar date), System (device and details, the agent and diagnostics, the old Core
  page's sections, stores, Quick Access shortcuts, replay the introduction).
- Gone from this tab: the inner icon row and the gear (the tab editor), the Decky sub-tab (Decky keeps Steam's own
  rail tab: Core no longer hides it or hosts Decky), News and Club (Club lives on Home).
- Settings saved before 3.3.11 (`layout` missing) migrate once: the group holding the tab that was open starts open,
  and a group whose old tabs were all hidden starts closed. The old ids were swapped against their icons ("audio" was
  Video, "performance" was Audio); `TAB_GROUP` maps them. Order and hidden tabs stay saved for older builds.

### The Steam menu

- Friends & Chat is left out while Core UI is on, told by its route or React key (`friends`, `chat`), never its
  label. It is dropped from the menu's item list before React renders it (`StoreDigitalMenuRegistry.ts`, registry
  implementation 5: an entry may `hide` native items), so focus runs from the entry above to the one below with no
  gap. The SteamMenu board's row list is therefore: Home, Library, Discord, Awesome Mix, Store, Media, Downloads,
  Settings, Power.

### The context menu

A solid gunmetal panel, the float radius, no outline; the crimson focus bar stays. It is no longer a Starfield host
(inside a page host it was marked nested and went transparent). The upstream plugins' entries read *Core Metadata* and
*Core Artworks* (`coreLabels.ts`: exact text nodes in open context menus, and the store's titles); the plugins' IDs and
`plugin.json` names are unchanged. ThemeDeck and TrailerHero keep their names.

### Back buttons and trackpads in menus

This Steam version has no Big Picture controller layout, so outside games the UI hears only the standard buttons.
`coreMenuInput.ts` reads the controller through `SteamClient.Input.RegisterForControllerStateChanges` (as the Jarvis
combos do):

- L4 is A and R4 is B: Steam's focus navigation is told the button went down and up (`OnButtonActionInternal(down,
  1 | 2, 1)`, the call Steam's own input makes). L5/R5 stay Jarvis.
- Both trackpads move the Windows pointer with trackpad-style acceleration; a pad click is a left click. Deltas are
  batched (one call in flight, about 60 a second) through the backend (`core_pointer_input`, one kept-alive loopback
  connection) to the agent's `POST /input/pointer` (token-checked, refused under anti-cheat safe mode;
  `MenuPointerInput.cs`, `SendInput`). The right pad's lower half as a right click was left out (one click bit per
  pad).
- Only outside games: while a game runs (the overlay over it included) nothing is read or sent, and a held click is
  released. The agent's cursor auto-hide shows the pointer on movement and hides it after 2.2s idle; it never hides it
  for good.
- Setting: Look > *Back buttons and trackpads in menus* (on by default, `core.menuInput.enabled`).

### Snapshots

Each capture is its own file, `%APPDATA%\GamingMode\diagnostics\core-ui-snapshot-YYYYMMDD-HHMMSS.json` (local
time; the newest 20 kept; the old single `core-ui-snapshot.json` is left alone). Quick Access > Core > Look > *Save Core
UI snapshot* shows the new path.

### Hosts

Awesome Mix's page (`.awesome-mix-core-page`) is a Starfield page host (above). The context menu is no longer a host.

## TV checklist (3.3.11)

1. Steam menu and Settings: black, gunmetal rows, crimson focus, no Steam blue. Friends & Chat gone; focus moves from
   the entry above it straight to the one below.
2. Steam menu and Quick Access fill the screen top to bottom (if not, Steam ignores the placeholder's height: note it).
   Quick Access's first row sits below the clock's height.
3. Quick Access: the rail on the right edge of what is visible, every icon steel (none black). Core tab: the ring and
   "Core"; Quick rows open their pickers; Power's three buttons work; sections open and close with A and stay that way
   after reopening Quick Access; left/right never jump anywhere unexpected; Decky's own rail tab is there.
4. Downloads appears between Controller and Look only while a store download runs.
5. Home: on screen one the three tab names show fully just above the footer, nothing else of screen two; no grey ring
   on the focused tile; no SteamVR or launchers in the row; Beat Saber stays.
6. Options on a Home tile, a Favorite, an Achievements row, a club pick and a Consoles recently-played tile opens
   Steam's game menu.
7. Consoles: A on a console opens that console's collection (not All Games); the All tile on screen two too.
   Uninstalled club picks show.
8. Context menu: solid gunmetal panel, rounded, no outline; "Core Metadata" and "Core Artworks".
9. Steam game page and ROM page, screen one: crimson Play/Install, the same size and place; stats right after; square
   black icon buttons right after the stats; logo bottom-left; no video.
10. Screen two on both: black with stars, gunmetal cards, crimson underline on the open tab, no white outline box on
    The Collector's tabs, no light-blue panel under the description.
11. Back buttons and trackpads (no game running): L4 selects, R4 goes back; both pads move the pointer smoothly, a pad
    click clicks; the pointer hides again after a few seconds. Start a game: the pads and back buttons do what the
    game's layout says, Core sends nothing. Turn the setting off: nothing happens outside games either.
12. Save Core UI snapshot twice: two files with timestamps; the path shows under the button.

## 3.3.12

After installing 3.3.11 the living room stuck on the Core logo. The agent log shows one cause behind every symptom:

- Each Gaming start logged `No executable found for PluginLoader/PluginLoader_noconsole.`: neither Decky loader was at
  `C:\Users\M2lJa\homebrew\services` (nor at the configured `DeckyPath` or the other fallbacks), so Decky never
  started. 3.3.10 found it at the same step (`Reusing Decky listener on port 1337`).
- Without Decky, Core's plugin never loads, so the startup curtain's readiness gate never answers; on a shell boot the
  curtain waits its full timeout (`TimedOut; surface proof: none`, about two minutes), and the agent starts its HTTP
  listener only after the curtain (in 3.3.10's shell boots "Agent listening" also comes after the curtain). Meanwhile
  the screen stays on the Core logo and the app reports Gaming Mode as not responding.
- The 3.3.10 → 3.3.11 diff touches no installer, payload list, Decky host, Decky path, port or agent startup code: the
  only agent change is one more route on the existing listener (`/input/pointer`), which does nothing until called.
  What removed the loader files is not in the logs; Windows Security's protection history is the first place to look.

3.3.12:

- The agent logs every path it checked when the Decky loader is missing, and whether each folder exists.
- *Back buttons and trackpads in menus* is off by default (new key `core.menuInput.v2`, so 3.3.11's default does not
  carry over).
- The full-height Steam menu and Quick Access (`panels-full-height`) has its own switch, *Full-height Steam menu and
  Quick Access* (Look), off by default (`core.ui.fullPanels`; the rule applies under `html[data-core-full-panels]`).

To recover now: Core app > Decky > Install / Update (it puts both loaders and Core's Decky host back), then start
Gaming Mode.

## 3.3.12: the TV pass after 3.3.11

Seven items from the TV (photos of the Steam menu, Quick Access's Decky list, the Favorites crash and the power menu)
and the 3.3.11 snapshots. A note on the photos first: they were taken in the dark with the phone's night mode, which
lifts Core's gunmetal `#1A1D21` and raised `#2A2F36` to a light blue-grey. The 3.3.11 snapshot records Decky's title
buttons at `rgb(26, 29, 33)` (gunmetal), and the crimson focus bars in the photos are Core's, so the "blue" rows in the
Steam menu, Decky's list and the power menu were Core's gunmetal, not Steam's blue. Judge colours on the TV itself.

### 1. The footer's hints stay visible; no line where the footer starts

- **Why the hints were covered.** The Steam menu and Quick Access are popup windows of their own (3.3.9), and Steam
  draws every popup window above the main window, which holds the footer. No z-index can raise the footer over another
  window, so the footer band is kept free instead: *Full-height Steam menu and Quick Access* (`panels-full-height`, off
  by default since 3.3.12) now takes the panels to the top edge only and leaves Steam's own bottom inset (the footer
  band) as it is. With the switch off, Steam's placement already leaves the band free.
- **The thin white line.** `chrome-footer` and `chrome-footer-opaque` remove every edge from the footer, its `::before` /
  `::after` and its inner row (`border-top`, `border-bottom`, `border-image`, `outline`, `box-shadow`;
  `FOOTER_NO_EDGE`). The snapshot records no borders, so which of these drew the line is not known: TV check.

### 2. The Steam menu: the blank row and Friends & Chat

Root cause: the Steam menu's item list is drawn by whichever plugin's copy of the shared menu registry
(`window.__necroSteamMenuV1`) owns it, and the last plugin to register takes it. Discord (Eternal-Assemble) carries its
own copy (implementation `"decky-patch-v1"`), which does not know 3.3.11's hiding entries: it drew Core's
`core-hide-friends` entry as an item with no label and no icon (the blank row, at position 3, right after Library) and
did not hide Friends & Chat.

- Hiding entries now live in the registry's `hiders` map, never in the shared `entries` map, so no implementation can
  draw them (`StoreDigitalMenuRegistry.ts`, implementation 6).
- While Core hides an item, Core's implementation draws the menu: `reclaimSteamMenu()` (called by Core's 5 s menu
  refresh in `StoreDigitalPortal.tsx`) disposes another copy through the contract's own `dispose` and installs Core's,
  which draws every plugin's entries (Discord's included) the same way. When Discord reloads it takes the menu back;
  Core's next refresh (at most 5 s later) reclaims it.
- Discord's copy still lacks `hide`; giving Eternal-Assemble the same change would end the hand-over (a later
  Assemble build).

### 3. The power menu

`powerMenuPatch.ts` (which already added Core's *Switch to Gaming Mode* / *Switch to Desktop Mode* after Steam's
Restart) now trims the menu while Core UI is on: **Sleep** (Steam's Suspend System, renamed), **Restart System**,
**Turn Off System**, a separator and **Switch to Desktop Mode**. Change Account, Sign Out, Minimize Steam, Exit Big
Picture Mode, Exit Steam, Cancel and Core's Switch to Gaming Mode are left out.

- Steam's items are told by their localization token (`strDisplayNameLocToken`, the same in every language), never by
  their text (`powerItemKind`): Restart by the known tokens (`#Quit_Restart`, `#RestartDevice`, `#Restart`), Suspend and
  Turn Off by name (suspend or sleep; shut down, power off or turn off), excluding tokens that name Steam itself
  (restart Steam, exit, minimize, Big Picture, account, sign out, cancel). Core's own items by their React keys.
  **Not confirmed on the TV:** the exact Suspend and Turn Off tokens (only Restart's are known). When Restart or Turn Off
  is not found, the menu is left exactly as Steam drew it and the tokens seen are logged once
  (`[Core] power menu left as Steam's: ... (tokens: ...)`): that line names the tokens to add.
- Sleep is DFL's `MenuItem` with Steam's own action (the item's `onSelected`, else `onClick`) and Core's label
  (`coreQamCopy(...).sleep`, 12 languages); an item without either keeps Steam's label.
- The look: the trimmed list carries a hidden marker (`data-core-power-menu`); the context menu holding it is black with
  the Starfield (`CORE_UI_HOSTS` `power-menu`, `when: :has([data-core-power-menu])`, `alone`: never marked nested inside a
  page host), a 1px gunmetal edge and the float radius; rows steel (no danger red), the focused row raised gunmetal
  with the square crimson bar and white text (`power-menu` rule).

### 4. Steam's updater in Settings > System

Steam's own *Check For Updates* button and its client beta (channel) picker start Steam's updater directly, which
bypasses Core's SteamUpdateHold gate. They are hidden while Core UI is on (`coreSteamSettingsGuard.ts`): each control in
Settings' page (`settingsPageSelector`) is read through React's fiber, and a control whose handler (`onClick`,
`onChange`, `onSelected`... on the control or up to six components above it) calls Steam's update check
(`CheckForUpdates`...) or sets the client beta (`ClientBeta`, `SelectBeta`, `SetClientBranch`...) gets its dialog field
row marked `data-core-steam-updater`, which the always-on `steam-updater-hidden` rule hides. Text is never read; a row
that stops matching loses the mark; Core UI off removes every mark. Core's own Steam update card (Quick Access) is not
in Settings and is never looked at. **Not confirmed on the TV:** the handler names Steam uses on this build; if a row
still shows, its handler names go into `STEAM_UPDATE_CHECK` / `STEAM_CLIENT_BETA`.

### 5. The Starfield in Settings; Downloads and Decky's list in Core's look

- **Settings**: the dialog and its two columns are Starfield hosts, outermost first (`settings`, `settings-list`,
  `settings-content`: an inner one inside the dialog is marked nested and goes clear), painted black; the layers between
  (page content, the responsive page list and active page, the page lists) are clear, so the stars show behind the list
  and the page.
- **Downloads**: the page is a Starfield host (`downloads`, the visible part only); every layer between it and the items
  is clear; items gunmetal with the crimson bar on focus; Steam's focus animations (`ItemFocusAnim-*`) off; the page's
  buttons (pause, remove, patch notes, throttle...) gunmetal, raised with the bar on focus; titles white, names steel,
  counts and statuses hint grey, rules gunmetal, progress crimson.
- **Decky's list in Quick Access**: already gunmetal rows with the crimson bar (3.3.4 `qam-controls`; the 3.3.11
  snapshot shows `rgb(26, 29, 33)`); the blue in the photo is the night-mode exposure above. No change.

### 6. Home's row and tab names

3.3.11 ended screen one 100 px above the bottom and then measured the row from screen one's bottom, so the row sat
212 px above the bottom of the screen (meant to be 112). 3.3.12: the row is back at 3.3.10's place and size (focused
28.9% tall, others 25.2%; consoles 20.8% / 17.7%; 2.6% above the 42 px footer, measured from the bottom of the screen:
62 px on the TV; `HOME_ROW_BOTTOM_CSS`), and screen one ends only `HOME_SCREEN_CUT_PX` = 50 px above the bottom (half
the footer band plus half screen two's 58 px tab row), so the tab row's middle sits on the footer band's middle and the
Favorites / Achievements / Club names show inside the footer band. Steam's fallback row (`home-hero`,
`CORE_HOME_SCREEN_CUT_PX`) follows.

### 7. The Favorites crash (Start on a tile)

Decky's page read "error likely occurred in Playhub Metadata": `Cannot read properties of undefined (reading
'display_status')` in Steam's `BuildManageSubmenu`. The throw is in Steam's own game menu, while it renders, reading
the per-client record (`display_status` lives on each `per_client_data` entry and on the selected/local record) of the
app it was handed. Playhub Metadata (bundled as `Source/Playhub/Plugins/Metadata/Playhub-Metadata_1.8.13_Installer.zip`,
upstream, unchanged) is only on the stack: its `contextMenuPatch` wraps the menu's `render` and calls Steam's render
outside its own `try`, so Decky blames it. The cause is Core's tile handing Steam's menu an overview it could not resolve
a client record for, and showing the menu with nothing between it and Steam's root. `coreGameMenu.ts` now:

- opens the menu only for an overview Steam's menu can read (`gameMenuReady`: an app id, a non-empty
  `per_client_data` whose entries carry `display_status`, and a selected / local record when the overview has those);
  otherwise Options does nothing and the reason is logged once (`[Core] Steam's game menu not opened for <appid>: <reason>`);
- renders the menu inside `GameMenuBoundary`: any throw in Steam's menu (or a plugin's patch of it) closes the menu
  (`Hide()` on the instance `showContextMenu` returned) and is logged; it never reaches Steam's root.

The Consoles tab's recently played tiles use the same opener (`GameTile`), so the same guard covers them. **Not
confirmed:** which part of the overview was missing for the Favorites tile (the log line now names it), and whether the
Consoles tiles failed the same way (the menu did not open there, with no crash page); if a tile still opens nothing,
its log line says why.

## 3.3.12: the game view, second pass

The approved boards (`board_game_steam` / `board_game_rom`, QAMCore, Notifications in `core-vision/gen.py`) for the game
view, Quick Access > Core and notifications. Code: `coreGameView.ts` (pure), `coreGamePage.tsx` (React glue),
`coreHltb.ts`, `coreToasts.ts`, the rules `game-actions`, `game-playbar`, `game-cloud`, `game-no-badges`, `game-hltb`,
`notifications`, `toasts` in `coreUiStyles.ts`; tests `tests/core3312b.test.mjs`.

### The game view, Steam and ROM alike

- **Play bar.** Play / Install crimson, square, at least a quarter of the screen wide (`CORE_PLAY_MIN_WIDTH`,
  `clamp(200px, 24vw, 470px)`), no white ring or shadow: focus is a lift (`translateY(-2px)`), also over The
  Collector's own white ring. The icon buttons (cloud, controller, cog, Steam's own and The Collector's) are plain
  transparent glyphs, no black box; focus gives the gunmetal fill and the lift, no outline. They stay right after the
  stats (3.3.11's placement); the board draws them at the far right.
- **No badges, no chips.** Steam's floating "VR required" badge over the art lives in the header's `Features` box
  (`appheader.Features`, read at runtime) and is hidden inside `TopCapsule` only; Steam's Game Info keeps "Hardware: VR".
  The Collector's platform chip on screen two (`.romm-core-chips`) is hidden. Not confirmed on the TV: that the VR badge
  is in `Features` (TV check).
- **Favorite star** (`CoreFavoriteButton`). Appended to Steam's `AppButtons` row: the play section's component is a
  memo whose minified source names `AppButtons` (and `ActionRow` / `PlaySection`); Core wraps its inner component once
  at load (`wrapMemo`, marker `Symbol.for("core.gameView.original")`, another plugin's wrapper kept inside) and adds
  the star to the row it renders, found by Core's resolved `appdetails.AppButtons` classes (every duplicate). A toggles
  Steam's Favorites (`collectionStore`'s `favorite` collection: `AsDragDropCollection().AddApps/RemoveApps` with the
  app's overview, the store's `SetAppsAsFavorite` where a client has no drag-and-drop); filled and crimson-text when on.
  If Steam's play section is not a memo on a build, there is no star and the log says `[Core] game view: Steam's play
  section component not found`. A page already open when Core loads gets the star on its next open.
- **How long to beat** (`CoreHltbCard`): Main story, Main + extras, Completionist, and the progress from Steam's
  playtime ("About 40% through the main story"; "Past the main story's usual length"). Gunmetal card, float radius,
  hint label, the main time large in white, crimson-text progress. Hidden while it looks up and when there is no data:
  it never holds the page up. Steam pages: first in Steam's first tab (Activity) and last in Game Info, through Steam's
  tabbed page component (a memo; every copy plus @decky/ui's `Tabs`, wrapped once; changed only while the route is
  `/library/app/<id>` and the tabs are drawn for an app; Game Info found by its id or title, else Steam's last tab before
  Mods). ROM pages: an Overview card (`core.hltb`, order 50, after RetroAchievements 10 and Save sync 30) through The
  Collector's registry `window.__eternalGamePage` (registered again on `eternal_game_page_ready`).
- **For other plugins.** `window[Symbol.for("core.ui.classMaps")]()` answers a copy of Core's resolved class maps (map
  name, key, classes; duplicates `|`-separated, the form Forge's `resolveClassUnion` reads). `window[Symbol.for(
  "core.gameView")]` holds `{ version: 1, tabs, romTabs, romPlan, HowLongToBeat, FavoriteButton, lookup }`, so The
  Collector can draw Core's card and star in its own panel.

#### How long to beat: the route

Researched: the HLTB for Deck plugin (SDH-Stewardship/hltb-for-deck, last change November 2024) asks HowLongToBeat from
the Decky frontend with `fetchNoCors` (`/api/search/<key>` found in the `_app` chunk, then the Next.js game page data).
HowLongToBeat has changed its search since; HowLongToBeat-PythonAPI (October 2026) is the closest-maintained client:
find the POST search call in the site's `_next/static/chunks` scripts (`/api/s` if none is found), `GET <path>/init?t=`
for a token, then `POST <path>` with `x-auth-token`, `x-hp-key`, `x-hp-val` and the key/value in the body; the rows
carry `comp_main`, `comp_plus`, `comp_100` in seconds. RomM 4.x can store HLTB times, but only with `HLTB_API_ENABLED` on
the server, The Collector does not pass them on, and Core has no RomM credentials. So Core does what the Python client
does, through Decky's `fetchNoCors` (`coreHltb.ts`). Matching: `profile_steam` equal to the Steam app id, else the exact
name (or an alias), else the closest name within a third of its length. Limits: one lookup at a time, at most one
request every 1.5 s, the token reused for 10 minutes, a 429 / 403 / 5xx pauses all lookups for 30 minutes, any failure
answers "no data". Cache: `localStorage` `core.hltb.v1:app:<appid>` (Steam) or `name:<normalised name>` (ROMs and
shortcuts), 7 days for a hit, 1 day for "no data". When HowLongToBeat changes again, the log says `[Core] How long to
beat: no answer for "<name>"` (or `paused`).

#### Tabs: what is feasible, and the gap

Screen two reads Activity, Your Stuff, Community, Game Info, Mods. Steam's own four tabs already carry those names (in
Steam's language) and Forge adds Mods; Core does not rename or reorder Steam's tabs. Steam's Activity has Steam's own
achievements and cloud parts as Steam draws them, not the board's four equal cards: Core only adds its How long to beat
card (Achievements, Mods and Cloud saves stay Steam's sections and Forge's card). A ROM page is The Collector's own panel
(Overview, Achievements, Saves, Media, Details, BIOS, Forge's Mods): Core cannot restructure it from outside. The plan
it needs (`ROM_TAB_PLAN`, `ROM_TAB_ID_MAP`, also published in `core.gameView`):

| ROM part today | Tab |
| --- | --- |
| Overview cards (RetroAchievements, Save sync, Forge's Mods card, Core's How long to beat); play history; RetroAchievements list and recent unlocks | Activity |
| Saves (slots, sync status, conflicts), savestates, Media (screenshots, video), installed content | Your Stuff |
| Play Retro Games Club (today on Home), RetroAchievements leaderboards (not shown yet) | Community |
| Details (genres, release, region, file, versions), BIOS, emulator and core, How long to beat | Game Info |
| Forge's Mods tab (`window.__eternalGamePage`) | Mods |

**The Collector must change** (a later Collector build): `PanelTabBar` to the five tabs above (its content moved, not
dropped; Forge's tab keeps its id `ext:forge.mods`, so Forge's anchor is unchanged); the platform chip removed (Core
hides it meanwhile); the play bar's focus ring removed (Core overrides it meanwhile); Core's star in its play bar from
`core.gameView.FavoriteButton`; Core's How long to beat also in Details / Game Info (its registry has Overview cards and
tabs only), or a `gameInfoCard` extension kind; RomM's HLTB times, when the server has them, could be handed to Core's
card. **Forge** needed a fix after all (Forge .79: it now unwraps Core's marker too; Core 3.3.13 unwraps Forge's,
see "3.3.13", item 20): its tab and card are kept, its tabbed page wrapper stays inside Core's (and Core's inside
Forge's, whichever loads first), and it can now read `core.ui.classMaps` (its `coreClassMaps`).

### Quick Access > Core (the QAMCore board)

Quick, always open: **Display**, **Sound**, **Power** ("Sleep · Restart · Steam updates": Sleep, Restart, Shut down, then
Core's Steam update card). Then, opening and closing with A: Sound, Display & performance, Controller, Voice, Home
Assistant, Downloads (only while a store download runs), Look, System. NVIDIA's controls hide themselves without an
NVIDIA GPU; AMD's show only with a Radeon (the living room's RX 9070 XT), so the PC's own vendor shows. Where every
control went (3.3.11 place -> 3.3.12 place):

| Control | 3.3.11 | 3.3.12 |
| --- | --- | --- |
| Display output picker | Quick > Display | Quick > Display |
| Sound output picker | Quick > Sound | Quick > Sound |
| Power limits, power profile, handheld power mode, MSI / Lenovo / ASUS / OneX controls, processor boost | Quick > Performance | Display & performance > Performance profile |
| Sleep, Restart, Shut down | Quick > Power | Quick > Power |
| Steam updates (Core's safe update card) | System (old Core page) | Quick > Power |
| Mixer, devices (output, spatial audio, microphone) | Sound | Sound |
| Display (brightness, resolution, refresh, HDR, Steam performance settings, download power) | Display & graphics | Display & performance |
| Frame timing (while a game runs) | Display & graphics | Display & performance |
| Shaders (this game's shader cache) | Display & graphics | Display & performance > This game's graphics |
| NVIDIA, AMD Radeon, Lossless Scaling | Display & graphics | Display & performance |
| Controller (translation, haptics and intensity) | Controller | Controller |
| Back buttons and trackpads in menus | Look | Controller |
| Voice (microphone, Xbox party, Discord row, calls mic); Jarvis section (Decky page only) | System (old Core page) | Voice |
| Automations and the Home Assistant bridge | System (old Core page) | Home Assistant |
| Store downloads | Downloads | Downloads |
| Core UI switch (also drawn a second time in System) | Look and System | Look (once) |
| Full-height Steam menu and Quick Access, the top bar date and clock | Look | Look |
| Device and details, MSI charge limit, the agent and diagnostics | System | System |
| Stream mode, swipe typing, update night, Controls (hotkeys, Exit), Health, Core Dashboard, mode switch and default startup | System (old Core page) | System |
| Stores (Digital stores until Mark IV, Plugin Store), Quick Access shortcuts, replay the introduction | System | System |

New section ids `performance-profile`, `game-graphics`, `group/voice`, `group/home-assistant` (saved open state like the
others). The board's Display row value (TV · 4K HDR) and Sound row value are Core's current output labels.

### Notifications and toasts (the Notifications board)

Steam's notification templates module (new map `toasttemplates`, found by the keys Decky Loader's own toasts use:
`ShortTemplate`, `StandardTemplate` / `StandardTemplateContainer`, `Header`, `Title`, `Body`, `Timestamp`,
`StandardNotificationDescription`, `NewIndicator`, `StandardLogoDimensions`; not yet read live, so TV check):

- Quick Access > Notifications rows (Steam's and Decky's): gunmetal cards, no dividers, 10 px apart; title white and
  bold, time hint grey, detail steel, the logo tile black; unread is the crimson dot (`NewIndicator`); focus is the
  raised card, the square crimson bar and the lift. The panel is already black with the stars (the Quick Access host).
- Toasts (`ShortTemplate`): gunmetal, float radius, the crimson edge, the small header in crimson text, the title white,
  the line steel; no drop shadow (Core draws no glow).
- Core's toasts never show a raw error (`coreToasts.ts`, `humanToastBody`): the mode switch from the power menu and the
  Core page's commands fall back to a short line when the error reads as code.
- Gaps: the board's counter chips (inventory, support) and the New / Earlier headings are Steam's own parts with no class
  map Core knows; where a toast appears and for how long are Steam's settings; Y to clear all is Steam's.

### TV checklist (3.3.12)

1. Steam menu open: the footer's hints (Menu, Select, Back) stay readable below it; the same with Quick Access open,
   and with *Full-height Steam menu and Quick Access* on (the panels reach the top edge, not the footer band).
2. No thin white line along the top of the footer on Home, the Library, Settings, with or without a panel open.
3. Steam menu: Home, Library, Discord, Awesome Mix, Store, Media, Downloads, Settings, Power: no blank row after
   Library, no Friends & Chat; still so a minute after Discord reloads (Decky > reload Discord).
4. Power: Sleep, Restart System, Turn Off System, then Switch to Desktop Mode; nothing else. Black panel with stars,
   rounded, steel rows, the focused one raised with the crimson bar. Sleep sleeps. With Steam in another language the
   same four rows. If the menu shows Steam's full list, Core's log has `[Core] power menu left as Steam's` with the
   tokens: note them.
5. Settings > System: no *Check For Updates* button and no client beta / channel picker; the rest of System is there.
   Quick Access > Core's Steam update card still works. Core UI off: Steam's rows come back.
6. Settings and Downloads: stars drift behind the page list and the page; no Steam blue; Downloads' items gunmetal with
   the crimson bar on focus.
7. Home: the row sits low again, as in 3.3.10 (focused tile about 146 x 219, its bottom about 62 px above the screen's);
   the Favorites / Achievements / Club names show in full inside the footer band, nothing else of screen two.
8. Favorites: Start (Options) on a tile opens Steam's game menu, or nothing; never the "error occurred" page. The same on
   a Consoles recently-played tile, a Home row tile, a club pick and an Achievements row. If a tile opens nothing, Core's
   log has `[Core] Steam's game menu not opened for <appid>: <reason>`: note the reason.
9. Steam game page, screen one: crimson Play about a quarter of the screen wide, no white ring when focused (it lifts);
   cloud, controller, cog and the star are plain icons with no black box (gunmetal fill and lift on focus); no "VR
   required" badge over the art (try a VR game; Game Info still says Hardware: VR). If the badge stays, save a snapshot.
10. The star: A adds the game to Favorites (filled, crimson), A again removes it; Home's Favorites tab follows. No star:
    look for `[Core] game view: ... play section component(s) wrapped` and the "not found" line in Core's log.
11. Screen two: Activity starts with the How long to beat card (Main story, Main + extras, Completionist, "About N%
    through ..." once played); Game Info ends with it. A game HowLongToBeat does not know shows no card. Note how long the
    first card takes; Core's log names a failure (`no answer` or `paused`). Forge's Mods tab and card still there.
12. ROM page: the How long to beat card among the Overview cards (by name); no platform chip; Play without the white
    ring; icons plain.
13. Quick Access > Core: Quick is Display, Sound, Power; Power holds Sleep, Restart, Shut down and the Steam update card.
    Display & performance: Performance profile, display, Frame timing (in a game), This game's graphics, AMD Radeon (no
    NVIDIA on this PC), Lossless Scaling. Controller has the back buttons and trackpads switch. Voice and Home Assistant
    are their own sections. Look has one Core UI switch.
14. Notifications tab: gunmetal cards, no lines between them, crimson dot on new ones, raised with the crimson bar on
    focus. A toast (an achievement, a download): gunmetal with the crimson edge, rounded. If Steam's look is unchanged,
    save a snapshot (`toasttemplates` in its map routes).
15. Discord's page: stars behind it, like Awesome Mix's.

## 3.3.13

The TV test of 3.3.12 (photos of Quick Access, the Steam menu in Big Picture and in a game, the in-game Achievements
page; snapshots 2026-11-29 14:19 to 15:09; agent.log of a cold boot). Tests: `tests/core3313.test.mjs` (plugin),
`Source/MarkIII.Tests/Core3313Tests.cs` (agent). Core's console lines now also go into the snapshot (`notes`,
`coreNotes.ts`), with the Steam menu's item list as Core's copy saw it (`steamMenuItems`): the TV can tell us what Core
saw without a debugger.

### 1. The lost controller cursor

Not reproduced on a second try, so intermittent. What 3.3.12 added that can drop or steal focus, and what changed:

- **Steam menu reclaim (5 s).** Each claim of the shared menu registry built new wrapper functions, so a re-install
  (Core taking the menu back from Discord's copy, or a moment Steam's menu was not found) changed the element types
  React saw: React unmounted and remounted the whole Steam menu, focus included. The wrappers are now made once per
  Steam component and reused (`wrappersByOwner`, `menusByNative`), and the 5 s check no longer walks Steam's whole React
  tree (`s.current = () => owner.type === wrapper`). Confidence: high that this removes a remount; medium that it was
  the cause.
- **Quick Access re-rendered every 5 s, sections emptied by one slow read.** The agent status poll delivered every
  answer (a re-render of all of Core's Quick Access) and one failed read (4 s timeout) removed Voice, Home Assistant,
  Steam updates and System's rows, taking the focus with them. Now an unchanged answer is not delivered and a known
  status survives two failures in a row (`statusPoll.ts`, `KEEP_THROUGH_FAILURES`). Confidence: high for focus loss
  inside Quick Access.
- **The reproduction (ROM page > controller icon > back): the configurator kept the controller.** Moving the mouse
  brought the cursor back, so the focus itself was intact: Steam had not handed the controller back to Big Picture.
  The Collector opens the configurator with `SteamClient.Apps.ShowControllerConfigurator(appId)`, which pairs it with
  `SteamClient.Input.ForceConfiguratorFocus(true)`; its deactivation can lose the `false` (upstream
  `steamConfiguratorReturn.ts` releases it only after a game exits). `coreConfiguratorReturn.ts` now watches the route
  (every 400 ms, nothing done while it does not change): leaving `/app/<id>/controllerconfigurator/...` with no game
  running, it calls `ForceConfiguratorFocus(false)`, focuses Big Picture's window and sets the navigation source again,
  and notes `[Core] back from the controller configurator: ...`. Confidence: medium (intermittent; the note will say).
- Looked at and not a cause: the game view's hooks (wrapped once at load; the star is keyed), the Windows-key menu
  poll (only on a tap; the agent log shows taps only when pressed), the power-menu patch (one forceUpdate per menu),
  the notification restyle (CSS only). The agent's focus services are unchanged since 3.3.11.
- **For The Collector:** open the configurator the way Steam's own game page does, by route
  (`Navigation.Navigate("/app/<appId>/controllerconfigurator/main")`, the path Core's `controllerNative.ts` uses),
  not `SteamClient.Apps.ShowControllerConfigurator`. That is also the likely reason the Steam menu and Quick Access do
  not open while a ROM's configurator is open (they do for a Steam game's): the client call holds the configurator
  focus, which takes the Guide and Quick Access buttons too. Core's own code has no path keyed on ROM pages for those
  buttons. The play bar's icon group should also keep stable element identity (no remount while focused).

### 2. Quick Access > Core

The Quick block is gone (its Display and Sound rows repeated the sections: the same output, resolution, refresh, HDR
and sound output elements are in Display & performance and Sound). **Power** is its own section, after Display &
performance: Sleep, Restart, Shut down and Core's Steam update card (`group/power`). Text wraps anywhere (a long
snapshot path no longer runs under the rail). Quick Access is `CORE_QAM_EXTRA_PX` = 32 px wider: Steam places its window
from the main window's placeholder (as the full-height switch moves it), so the placeholder is widened to the left
(`widenQamPlaceholder`; undone when it does not end up exactly 32 px wider on the left: TV check). Switches are crimson
when on through either toggle map's `On` class (Steam's blue in the photo; the `rgb(76,180,255)` in the snapshot is the
top bar's online dot, not a switch).

| Control | 3.3.12 | 3.3.13 |
| --- | --- | --- |
| Display output picker (resolution, refresh, HDR) | Quick > Display (and Display & performance) | Display & performance |
| Sound output picker | Quick > Sound (and Sound) | Sound |
| Sleep, Restart, Shut down | Quick > Power | Power |
| Steam updates (Core's safe update card) | Quick > Power | Power |
| Everything else | as in 3.3.12 | as in 3.3.12 |

Section order: Sound, Display & performance, Power, Controller, Voice, Home Assistant, Downloads (while a store download
runs), Look, System.

### 3. The crimson line in the Steam menu

Steam's `mainmenu.ActiveDot` is drawn inside the focused row with inline `top` / `bottom` offsets Steam computes for its
own layout; with Core's logo band and the full-height panel they stretched it to 379 px (snapshot: `top:157.7px;
bottom:221.8px`), and `menu-active` painted it crimson. It is not drawn any more (`display:none`); the focused row's
square crimson bar marks a row. Also in a game (item 22).

### 4. Friends & Chat

With Discord 1.0.5 too it stayed, so Core's own match failed: 3.3.11 matched only a route or React key naming friends or
chat, on items with a route; Steam's Friends & Chat opens the friends window instead. `isFriendsMenuItem` now tells it
by its route or key, by what it does (an activation handler that opens the friends list or chat), by its own component
(when it is not the component the other items share), or by Steam's localized label (`LocalizationManager`, English as
the last resort). The registry hands every hider every element with props (no route needed) and ignores a hider that
matches more than one item. Not confirmed on the TV: which test matches; the snapshot's `steamMenuItems` lists each
item's key, route, label, component and handler names, and a note says when nothing was hidden.

**For Discord (Assemble) 1.0.5:** its copy calls a hider only on items with a route (`isItem`); it should call it on
every element with props that is not a plugin entry, and pass the item list as the second argument
(`entry.hide(item, items)`), like Core's `hiddenMenuItems`. While Core's copy owns the menu (1.0.5 defers to
implementation 6) this does not matter.

### 5. Home's tab names on the footer's line

Measured on the TV: the tab names sat at 707 px, the footer's hint text at 738 px. Screen one's cut is now the CSS
variable `--core-home-cut` (starting at 50 px), set by Core UI from the footer's and the tab row's live rects so their
middles match (`homeCutFor`, `alignHomeTabs`; only while screen one shows, written only when it changes). The row's
distance from the bottom does not depend on it.

### 6. Full height, hints hidden

The Steam menu and Quick Access reach the top and the bottom edge again (`panels-full-height`: `top:0; bottom:0`, with
the switch on). While either is open (`data-core-side-open`, from Steam's MenuStore every 150 ms, written only when it
changes) the footer's button hints are hidden; they come back when the panel closes.

### 7. The power menu

The rule is turned round: only positively identified items go (Steam's own client items by token: Change Account,
Sign Out, Minimize, Exit Big Picture, Exit Steam, Restart Steam; Core's Switch to Gaming Mode); anything not recognised
stays, in Steam's order. Suspend is found by its token or by what it does (`SuspendPC` in its handler or component) and
renamed Sleep. Every set of tokens is noted (`[Core] power menu tokens: ...=kind`), so the next snapshot names Suspend's
token.

### 8. A console opens its own collection

Core already navigated to Steam's collection route (`/library/collection/<id>`, by Steam's route builder); that route
belongs to the Library's Collections tab, and TabMaster (its log: Collections at position -1, hidden) replaces Steam's
tabs, so Steam fell back to All Games. While TabMaster is loaded a console now opens Core's own collection page
(`/core/collection/<id>`, `coreCollectionPage.tsx`: the collection's games from `collectionStore` by the Steam
collection id, most recently played first, the Home tiles' art and Options menu, the Starfield); without TabMaster,
Steam's page as before.

### 9. The startup curtain and the agent's listener (agent)

Cold boot 14:44:57: the curtain stepped aside at 14:45:43 ("Core's plugin has not answered"), "Agent listening" at
14:45:43.2, the plugin's first heartbeat at 14:45:44.7. The plugin answers through the agent's HTTP listener, which
started only after the curtain's wait. Now: boot mode, the listener (`app.StartAsync()`), the curtain's wait, then the
post-startup services (lower priority, the Dashboard shortcut, resuming Gaming Mode services) (`AgentStartupOrder`).
The plugin's first heartbeat lifts the curtain once Big Picture is on screen and the curtain's minimum time has passed
(`MarkIIIHost.PluginAnswered` -> `SteamThemeStartupCover.PluginAnswered`, `StartupCurtainLift`); the 30 s / 45 s
fallbacks stay. Risk: the HTTP API answers during the curtain (requests that switch modes could arrive while the boot
finishes; the boot mode itself is applied before the listener starts, as before). Not compiled on Linux (Windows SDK);
the order and the lift rule are tested in MarkIII.Tests.

"Taskbar shown again" 6 s after a Windows key tap: a tap never shows the taskbar (`TapToMenu` raises only the menu
request); a hold of two seconds does (the escape hatch), and so does Core's saved mode not being Gaming. Neither was
logged. Now the hold is logged and the line names the reason (`Taskbar shown again: <reason>.`). The uploaded
`state.json` reads `currentMode: Desktop` from 2026-11-28: if the next log says "Core's saved mode is not Gaming", that
is the cause.

### 10. No focus ring

`focus-no-ring` (always on with Core UI): every focused element (`.gpfocus`, `:focus-visible`) has no outline; a ring
in `::before` / `::after` follows the element's own radius and, on tiles, capsules, buttons and images, is not drawn;
Steam's focus-ring element is hidden where this client has one (`focusring` map, signature `FocusRing`, not read live).
The snapshot now records `outlineStyle`, `boxShadow` and `borderTopStyle` (`ol`, `bs`, `bd`) and, for the focused
element, its `::before` / `::after` ring (`pb`, `pa`): if a ring stays, one snapshot names its source.

### 12. Settings

No snapshot recorded Settings (no Settings surface existed). Core now marks every Steam document with the route's head
(`data-core-route`), searches Settings' controls by the route when the class map finds no page, reads beta pickers by
their options' data (`publicbeta`, `steamdeck_publicbeta`...), notes what it found (`[Core] Settings guard: N page(s),
N control(s), N updater row(s) hidden`), and the snapshot records `settings` (by class map, else by route). While the
route is Settings, Steam's unhashed dialog layers are black and its buttons gunmetal (`settings-route`), and the
fallback look (item 23) marks its large opaque layers black.

### 14. Steam's game menu on Home

3.3.12 opened the menu only when every per-client record carried `display_status`; on real Steam games those are
Steam's own objects (getters, unset until filled, none for a Call of Duty HQ game), so every Steam game was refused.
Now only an overview with an app id is required (`appStore.GetAppOverviewByAppID`, else `GetAppOverviewByGameID`); the
rest is a note, and the menu always renders inside `GameMenuBoundary` (a throw closes the menu, never the UI). Refusals
and notes go to the snapshot.

### 16. The play bar

Play is compact: icon and label, 24 px each side, 140 to 170 px, crimson, square, 48 px tall, focus a lift. Right after
it the stats as one quiet line in hint grey, 14 px, 24 px apart, joined by a "·", no boxes (Steam's own playtime, last
played and achievements). The icon group (Favorite star first, then cloud, controller, settings) sits at the far right, plain
48 px icons 8 px apart. **Contract for The Collector:** `window[Symbol.for("core.gameView")].playbar`
(`CORE_PLAYBAR_LAYOUT`, version 1):

| Part | Rule |
| --- | --- |
| `play` | `minWidthPx` 140, `maxWidthPx` 170, `paddingXPx` 24, `heightPx` 48, `background` #D7263D, `color` #FFFFFF, `radiusPx` 0, `fontPx` 18, `fontWeight` 600, focus: translateY(-2px), no outline or ring |
| `stats` | `color` #9AA4AE, `fontPx` 14, `gapPx` 24, items playtime / lastPlayed / achievements, `separator` "·", no boxes |
| `icons` | `align` end (pushed to the far right), `sizePx` 48, `glyphPx` 26, `gapPx` 8, order favorite, cloud, controller, settings, `color` #C9D1D9, focus: gunmetal fill and the lift |
| `gapPx` | 28 between Play, the stats and the icons |

The same rule under the names The Collector win.38 reads: `playBar` = `{ playMinWidth: 140, playMaxWidth: 170,
playHeight: 48, statSeparator: "·", iconsAtEnd: true }` (`CORE_PLAY_BAR`). Core never renames Steam's tab labels
("Your stuff" stays Steam's wording).

### 17, 18. The controller configurator

Recorded in the snapshot (`controller-configurator`); styled by `overlay-configurator` where its maps are found. For a
ROM the configurator opened through the client call may not be in a document Core sees; the route-based opening (item
1) keeps it in Big Picture's window. Item 18 (no Steam menu or Quick Access while a ROM's configurator is open): see item
1; it is the client call's configurator focus, not Core.

### 19. Plugin icons in the Steam menu

Awesome Mix's icon was a 1em span (16 px box, Steam's are 24). Every icon wrapper in a menu row now takes Steam's 24 px
box, its svg or image filling it with its aspect kept.

### 20. Forge's tabbed page

`installCoreGamePage` unwraps Core's and Forge's markers in turn (`innermost`), so a tabbed page Forge wrapped first is
still found and How long to beat is shown.

### 21, 22. In a game

The overlay draws Quick Access and the Steam menu inside its full-screen window, where their `Menu` / `Container` can be
a full-screen wrapper: Core painted it black and reversed its row (Quick Access over the whole screen). Wrappers wider
than 75% of the screen are now marked `data-core-wide` and left as Steam draws them (`isWideWrapper`); Big Picture's own
popups (240 and 855 of 1348 px) are not wide. The 32 px widening is not applied in the overlay (no placeholder there).
In a game's collapsed Steam menu the icon column keeps Steam's geometry (no row inset, icons and the logo centred: the
game's panel no longer covers half of every icon), the columns' edges are gunmetal, and Steam's ActiveDot is gone (item 3).

### 23. Steam's pages without a rule of their own

Steam's game-menu pages (a game's sub-pages: Achievements, Guides, Notes, Game Recording, details, the controller
configurator) and Settings get Core's base look (`needsFallback`): on Big Picture's window and a game's overlay their
large opaque layers (8% of the page or more; buttons, inputs and pictures never) are marked `data-core-fallback-layer`
and painted black; Steam's unhashed buttons, inputs and dropdowns gunmetal with the crimson bar on focus; switches crimson
(toggles). The snapshot records such a page as `unrecognised-page` and notes its route. Covered with a rule of its own:
Settings (class map, plus the fallback), Downloads, the configurator (where its maps are found). Fallback only:
Achievements, Guides, Notes, Game Recording, game details. Plugin pages are never touched.

### 11. The avatar ring

The Steam avatar in the top bar sits in a 2 px gunmetal ring (an outline: Core's sheet draws no outer shadows), the
Canon Events hook being `--core-event-ring` (gunmetal unless an event sets it; no event logic yet). While Steam
downloads, a crimson arc around it fills with the active download's progress (Core's own svg in the avatar holder,
`SteamClient.Downloads.RegisterForDownloadOverview`, at most one write a second, gone when nothing downloads). While
Jarvis listens or answers the ring turns crimson and a touch wider (a blurred glow is against Core's sheet rules; the
orb beside the clock pulses). A small crimson pip under the avatar shows when a controller's battery is 20% or less
(`SteamClient.Input.RegisterForControllerListChanges`; hidden when Steam gives no level). Steam's online dot is steel
(it was Steam's blue, `rgb(76,180,255)` in the snapshot). `coreAvatarRing.ts`, rule `avatar-ring`. Not confirmed: the
download overview's and controller list's field names on this client (the code reads several; TV check).

### 13. Steam's client channel in Quick Access

Power holds, under Core's Steam update card, **Steam channel**: the current channel (Stable, Beta or another branch,
from `Steam\package\beta`) and one button per option with Core's recommendation: Stable "Recommended"; Beta "Not
recommended: Core has not checked this beta with Decky" (Core's gate checks Decky's compatibility for the stable
client's pending version only, so it has no evidence a beta is safe). Switching asks for one confirmation, two for a
channel that is not recommended, and runs the same job as "Update Steam now" (agent `SteamChannel.cs`, job
`switch-steam-channel`, `/steam/channel/state`, `/steam/channel/set`): Steam closed, the client backed up (the backup
includes `package\beta`, so a rollback restores the old channel), the channel file written, Steam started and updated,
the smoke test, a rollback on failure. Steam's own picker in Settings stays hidden. Plugin: `SteamChannelCard.tsx`,
backend `core_steam_channel` / `core_steam_channel_set` (main.py, mirrored). Not compiled on Linux (agent); the policy is
tested in MarkIII.Tests.

### 15. The top bar's date

Automatic (and new users) shows the short numeric month and day in the locale's order ("11/29" in en-US,
`Intl.DateTimeFormat` with `{ month: "numeric", day: "numeric" }`), a little smaller than the clock (0.85em), in hint
grey, after a thin "·"; weather and music follow as before. A new explicit option `short_numeric` has the same format;
anyone who chose another format keeps it. Also fixed: Quick Access > Core's open sections were not saved for
Performance profile, This game's graphics, Voice and Home Assistant (the backend's list lacked them); Power is in it.

### 24. Walkthroughs

`window[Symbol.for("core.gameView")].openWalkthrough(title, platform?)` opens
`https://www.youtube.com/results?search_query=<title> [platform] walkthrough` in Steam's own browser
(`Navigation.NavigateToExternalWeb`; the overlay's in a game). Only the title (and a ROM's platform) is in the URL.
The button in Steam's Guides header is not in this build: the Guides page's tree is not known yet (the snapshot now
records it as `unrecognised-page`); The Collector can use the helper on its ROM Guides page now.

### 25, 26, 27. Quick Access's rail and arrangement

- Core's rail mark has one crimson arc of its ring and a crimson centre, like the Core logo in the Steam menu.
- Up and down wrap on Quick Access's rail and in the Steam menu (Big Picture's and a game's collapsed one): down on the
  last item goes to the first, up on the first to the last (`installWrapNav`; a DOM focus on Steam's own Focusable,
  Steam's move stopped; elsewhere Steam's navigation). The arrangement list's own up / down handling is unchanged.
- The tab arrangement screen's rows are square gunmetal rows; their name and icon buttons (up, down, hide, delete)
  plain; focus is the raised row, the square crimson bar and the lift (`QAM_ARRANGE_CSS`).

### TV checklist (3.3.13)

1. Use the controller for a while on Home, the Library, a game page and Quick Access: the cursor never disappears. On a
   ROM page, controller icon > edit > back: the cursor is there at once (Core's notes: `back from the controller
   configurator`). If it is lost, save a snapshot and note what moving the mouse does.
2. Quick Access > Core: no Quick rows; Sound, Display & performance, Power (Sleep, Restart, Shut down, the Steam update
   card), Controller, Voice, Home Assistant, Look, System. Quick Access a little wider (about 380 of 1348 px); the
   snapshot path wraps; switches crimson when on.
3. Steam menu: no long crimson line; only the focused row's bar.
4. Steam menu: no Friends & Chat (with Discord 1.0.5). If it shows, save a snapshot with the menu open
   (`steamMenuItems`, notes).
5. Home: Favorites / Achievements / Club on the same line as the footer's Menu / Select / Back text.
6. Full-height switch on: the Steam menu and Quick Access top to bottom; the footer's hints hidden while either is
   open, back when closed.
7. Power: Sleep (sleeps), Restart System, Turn Off System, Switch to Desktop Mode, plus anything Steam shows that Core
   does not recognise. Note the `power menu tokens` line in the snapshot's notes.
8. Home > Consoles: A on a console opens that console's games (Core's page with TabMaster); A on a game opens it; B
   goes back.
9. Cold boot: the curtain lifts a few seconds after Big Picture shows (log: `Startup curtain: Core's plugin answered`),
   not at 45 s. A Windows key tap opens the menu and leaves the taskbar hidden; the log names any `Taskbar shown again`
   reason.
10. Focus on Library capsules, Consoles tiles, other Home tiles and buttons: a lift, no square ring. If a ring shows,
    save a snapshot with it focused (`pb` / `pa` / `bs` on the focused element).
12. Settings: black, no Steam blue; System has no client beta picker or Check For Updates. Save a snapshot on Settings
    either way (`settings` surface, `Settings guard` note).
14. Home: Options on a Steam game (Call of Duty, Beat Saber, any) and on a ROM opens Steam's game menu.
16. Steam game page: Play compact; the stats one grey line; star, cloud, controller and cog at the far right.
17. Controller configurator: save a snapshot while it is open (`controller-configurator`).
19. Steam menu: Awesome Mix's icon the same size as the others.
20. A Steam game page with Forge loaded: How long to beat in Activity and Game Info.
21. In a game: Quick Access docked at the right at its normal width; the Steam menu docked left.
22. In a game, Steam menu: icons whole beside the game's panel, no light edges, no crimson line.
23. In a game: Achievements and Guides black with gunmetal rows, no Steam blue; save a snapshot there
    (`unrecognised-page`).
24. The avatar: a thin gunmetal ring; while a Steam download runs, a crimson arc fills with it; while Jarvis listens the
    ring is crimson; with a controller's battery low, a small crimson pip under it.
25. Quick Access > Core > Power > Steam channel: Stable (Current · Recommended) and Beta (Not recommended ...).
    Switching to Beta asks twice, then Core backs up, switches, checks and rolls back on failure; Settings has no beta
    picker.
26. Top bar: the date reads 11/29, smaller and grey after a "·", before the weather.
27. Quick Access rail: Core's mark has a crimson arc and centre; down on the last tab goes to the first, up on the first
    to the last; the same in the Steam menu (in a game too). Tab arrangement: square gunmetal rows, plain icon buttons.
28. A game's Guides page: save a snapshot there (for the walkthrough button).

## 3.3.14

The TV test of 3.3.13 (snapshots 2026-11-29 16:10 to 16:23, the agent log, photos of Decky's General page, the in-game
Steam menu and the avatar, a video frame of the Steam menu closing). Tests: `tests/core3314.test.mjs`. Startup is
unchanged (the curtain lifted in about 17 s).

### 1. Stars over the bottom of the screen (the footer)

Cause, from the footer surface across the snapshots: on Home and Settings Steam gives the footer its `Opaque` class, so
it is a Starfield host (`footer-opaque`) and gets a canvas. On a game or ROM page Steam drops `Opaque` and the footer
stays the same element: the surface kept its canvas, but the host rule (`.Opaque[data-core-ui-host] > canvas`) no longer
matched it, so the canvas sat in the footer's flow at its drawn size. The footer grew around it (top 593 px at 16:21:38,
571 px at 16:23:35, the canvas 1348 x 165 then 187 at x 23) and its hints were pushed off screen (x 1371, width 0).

- A surface whose element no longer matches its host's selector is released with its canvas (`stillHost`, the sweep).
- Every Starfield canvas is `position: absolute` inside its parent, behind it (`starfield-base`), whatever its parent is
  now; host rules still place a live host's canvas.
- With the full-height switch on, an open Steam menu or Quick Access fades the footer's hints only (its children), never
  the footer itself; every document follows the menu state on each pass (`syncSideOpen`), so no window keeps the hints
  hidden after the panel closed. The two manual snapshots with `opacity: 0` were taken from Quick Access (expected).

### 2 and 9. Scrolling back to the top (Home's Consoles page, Core's collection page, Quick Access > Core)

What was found: a console opened Core's collection page (`/core/collection/<id>`, noted at 16:18:20). That page grew past
the screen inside Steam's clipped page with no scroll container of its own: only a focused tile's scroll-into-view moved
it, and nothing above the first row (the name, the count) could be reached again. Home's screen scroll was a smooth
scroll that Steam's own scroll-into-view cuts short halfway; the screen state could go stale (focus leaving screen one to
anything not recognised as screen two kept "in screen one", so going back up never scrolled to the top); and the
measured Home cut (3.3.13 item 5) was re-measured while the page moved. No snapshot recorded Quick Access > Core open, so
for Quick Access the cause is inferred (Steam brings the focused row into view, never the section title above it).

- Core's collection page is one screen tall with its own scroller (`.core-collection-scroll`), the stars fixed behind.
- Core's scrolls are settled after Steam's (`settleScroll`, 450 and 900 ms, only while the focus is still where it was
  sent); the screen state follows the focus every time; the Home cut is measured only with the page at its top.
- In Core's own scroll areas (`.ph-controls`, `[data-core-collection]`, `[data-core-home-two]`) the first focusable row
  reveals the top of its scroller and the last one the bottom (`leafFocusables`, `scrollEdge`).
- Not a cause: the wrap-around navigation (it acts only with the focus in the rail or the Steam menu), the status poll.

### 3. The game view

- Text: 3.3.13 set 14 px hint grey, no capitals and no letter-spacing on every element inside Steam's stats
  (`StatusAndStats`, `GameStatsSection` inside it) and drew a "·" inside each stat block, which flattened Steam's label
  over value into one grey line. Now Steam's typography stays; Core sets colours only (values steel, labels hint grey).
  Title, tabs and cards had no 3.3.13 change (the snapshots record no font properties; the rules were compared).
- Play: 3.3.13 painted both the container (`PlayButtonContainer`, 170 px) and the button inside it (140 px, 24 px in)
  crimson, so on focus the button lifted inside a crimson frame. The container is clear and unpadded now; the button is
  the crimson part and lifts (translateY -2px, no ring), the same rule for The Collector's `.romm-native-play`.
- The Favorite star: on Steam's page it was not drawn at all in 162336 (the AppButtons row holds Steam's two buttons
  only): Steam draws that row in a child component, outside the play section's own output. On the ROM page it was drawn
  last in the group and moved first with CSS `order: -1`, while Steam's navigation follows the tree. Now the star is
  prepended to the row (`placeInRow`: in the output, else through one cached wrapper per child component, never a class
  component), no CSS order, and a missing row is noted (`game-view:star`).

**For The Collector:** render `<CoreFavoriteStar>` as the first child of the play bar's icon `Focusable` (before the
cloud, controller and cog buttons), and drop any `order` on `.core-favorite-btn`. In `corePageStyles.ts`, take the
play container out of the crimson rule (`${view} ${playContainer}` in `play`): only `.romm-native-play` /
`.romm-btn-play` are crimson; their focus is `transform: translateY(-2px)`, no outline, no box-shadow, no background
change. Core's own rule already enforces this on ROM pages (`PlayButtonContainer` clear, the button lifts); the change
keeps the two from fighting. `CoreGameViewParts.tsx` itself needs no change (the star is Core's `DialogButton`, focusable).

### 4. Options on Home for Steam games

No refusal and no render failure was noted between 16:17:47 and 16:23:36 (no note was lost: 60 of 80). Steam's game menu
reads the app's details from `appDetailsStore`; The Collector loads them for every ROM shortcut
(`RegisterForAppDetails`), Steam's Library tile has them, but nothing had asked for a Steam game's details on Home, so its
menu had nothing to draw. Now Options asks first (`ensureAppDetails`: at most 1.2 s, the registration held 60 s), then
opens the menu; the menu export is the one naming both `createElement` and `navigator:` (as HLTB's and SteamGridDB's
patches find it); every open is noted (`[Core] Steam's game menu for <appid>: shown|not shown (details loaded|waited|
timeout|unavailable, menu found|not found)`). Confidence: medium; the note names the outcome. The Settings guard noted
one key from four documents every second (60 notes in 13 s): one key per document now.

### 5 and 6. Decky's settings, the line under the top bar, the routes

- Decky's own settings (`/decky/settings/general`, Plugins, Developer, Testing) are Steam's unhashed dialog parts in
  Steam's settings sidebar; their route head is `decky`, so neither Settings' rule nor the fallback reached the rows.
  `data-core-page="decky-settings"` (`routePage`), rule `decky-settings`: black page (Starfield), gunmetal square rows,
  raised with the square crimson bar on focus, steel small-caps section headers, raised buttons and dropdowns.
- The long light line along the top bar's bottom edge was Core's own: the search field's resting 1 px steel underline,
  drawn on the field's holder, which spans 969 of 1348 px (`search-field`, `search-pages`). No line at rest now; with
  focus a 2 px crimson underline under the field's start only (at most 240 px).
- Routes: 161554 "opened: settings" was Decky's settings (`/routes/decky/settings/developer`, the settings class map);
  161749 "opened: unrecognised-page" was Steam's Settings (`/routes/settings`). Its tree was Home's nav root, which
  stays mounted under Settings: the snapshot now takes a nav root that is not Home's. Also noted: `/media/grid`
  (Steam's Media page), base look only.
- Guides: no snapshot contains a Guides page, so the walkthrough button (3.3.13 item 24) is still not built.

### 7. In a game: the icon column under the game's panel

Steam lets the game's column (`AppColumn`) run under the collapsed icon column's right edge behind a soft edge; Core
paints that column opaque black, so with a row of it focused it covered half of every icon. The icon column
(`NavigationColumn`, `NavigationBox`) is layered above the game's column (`INGAME_LAYERS`, 3 over 1) in every state,
and its rows never move or widen on focus or hover. `FocusedColumn` is not layered (it marks whichever column has focus).

### 8. The weather while a game runs

Core's date leaves the top bar in Steam's Quick Access header, which Steam creates only while a game runs (main.py's date
script: `/^QuickAccess(?:_|$)/` on the document's title). Core UI marks such documents (`data-core-in-game-header`) on
the same test and hides Weather-Project's reading there (`#decky-weather-topbar-badge`, else the element holding
`.decky-weather-topbar-temp` / `-icon`), never by its text; it comes back with the game's end.

### 10. The panel left behind when the Steam menu closes

The Steam menu is its own 240 px window; the panel that lingered covered most of the screen, so it was in Big Picture's
main window: Steam's menu wrapper there (`mainmenu.Container` / `MainMenuEmbedded`), narrower than the 75% "wide" limit,
was painted black and played Steam's close animation as an empty dark panel. The wrappers are black only in the menu's
own window now (`data-core-main-window`, set on a document as wide as the screen). Not confirmed by a snapshot of the
closing menu (TV check).

### 11. The avatar ring

The light box was Steam's account button's own fill and focus box; the square picture was not clipped (the holder had a
radius but its picture did not); the ring sat 1 px out from a holder Steam sizes. Now every top-bar element holding the
avatar has no fill, frame or focus box; the holder is a fixed 32 px circle; the picture fills it and is clipped to the
circle on the picture itself (the holder does not clip, so Core's arc and the battery pip stay whole); the ring is 2 px,
2 px out, on the same centre (`AVATAR_RING`). Focus: the avatar lifts and its ring turns steel. Jarvis, downloads and the
event colour still draw on the ring.

### 12. Steam's battery indicator

While Core's pip can read a controller's level (`data-core-battery-known`), Steam's controller battery indicator in the
top bar is hidden: the smallest focusable top-bar element holding a class of the header map's `Controller...` /
`Battery...` keys (`headerBatteryCss`; never the avatar's or the search field's). No such key, or no level known: Steam's
indicator stays. The keys found are noted (`[Core] top bar battery keys: ...`); the snapshots did not record the header
map's key names, so which key matches is a TV check.

### TV checklist (3.3.14)

1. A Steam game page, a ROM page, then Home: the footer's hints stay on one line at the bottom, no stars band growing
   over the bottom. Open and close the Steam menu and Quick Access (full-height switch on): the hints fade while open and
   are back when closed; the footer band itself never disappears.
2. Home > Consoles: down to screen two and back up: screen one fully back (hero at the top). A on a console, scroll down
   the collection page, then back up: the name and count show again.
3. Quick Access > Core: scroll to the last row of a long section and back to the first: the section title shows again.
4. Steam game page: the stats in Steam's own lettering (labels small capitals, values larger), grey labels; Play lifts
   on focus with no frame around it; the star is the first icon and is reached first (left from the cloud). Same on a
   ROM page once The Collector puts the star first.
5. Home: Options (Start) on a Steam game opens Steam's game menu. If not, save a snapshot: the note `Steam's game menu
   for <appid>: ...` says why.
6. Decky > settings (General, Plugins, Developer, Testing): black page with stars, gunmetal rows, the crimson bar on the
   focused row; no light line under the top bar anywhere; with the search field focused a short crimson underline.
7. In a game, Steam menu: focus Resume game and the rows below it: the icons on the left stay whole.
8. In a game, Quick Access's header: no weather reading (and no date); after the game, both are back.
9. Close the Steam menu on Home: nothing dark is left over Home.
10. The avatar: a clean circle, no box around it, a thin ring on the same centre; focused it lifts. With a controller on,
    Steam's battery glyph is gone from the top bar (the pip shows when low); save a snapshot for the
    `top bar battery keys` note.
11. A game's Guides page: save a snapshot there (the walkthrough button is still waiting for its tree).

## Next build: Home review

The UI review of the 3.3.14 build (Home snapshots 2026-11-29 17:18 to 17:26, Library snapshots 17:44 to 17:45, TV photos,
the findings lists `findings-home.md` and `findings-library.md`), plus the two redrawn Home tabs (boards
HomeAchievementsV2 and HomeClubV2). No version change: the next build takes its number then. Tests:
`tests/coreHome3315.test.mjs`. Every manual snapshot so far was taken from Quick Access > Core, with Quick Access open:
the footer's hints were hidden on purpose then (3.3.13 item 6), which is not a bug (Home F2, Library L1/L2).

### The top bar

- **The avatar (F3, F4, P4, salmon nitpick).** The ring was an outline 2 px outside a 32 px circle in a 40 px bar that
  Steam's GamepadMode layer clips, and focus lifted it 2 px: its top was cut off. Now the ring is the holder's own 2 px
  border around a 28 px picture, inside the box (`AVATAR_RING`); the download arc lies on the ring; the low-battery pip
  ends on the bar's bottom edge. Focus: the ring turns crimson and the picture brightens (`brightness(1.12)`), no lift,
  never a white outline. Steam's online-status strip (`.avatarStatus`, a 3 x 32 px blue bar) is hidden. The account
  button's inherited salmon (`#EF806C`, its persona colour) is steel. No item in the top bar lifts on focus; it brightens.
- **Jarvis's orb (F6, the user's call).** Hidden while Jarvis is idle (the avatar's ring already turns crimson while
  Jarvis listens); shown only busy or with an answer ready.
- **Steam's controller indicator (F5).** 3.3.14 hid it only under `data-core-battery-known`, which was never set: the
  pip read Steam's controller list (`RegisterForControllerListChanges`), and its `ControllerInfo` has no battery field
  at all. The hide no longer waits for the pip: the top-bar button holding one of the header map's
  `Controller...` / `Battery...` keys is hidden whenever Core UI is on. The pip now reads
  `SteamClient.Input.RegisterForControllerBatteryChanges` (untyped in @decky/ui: read whatever it calls the controller
  and the level; a fraction is scaled, millivolts are ignored) and forgets a level when its controller leaves the list.
  Each pass notes the resolved classes, whether Steam's indicator was found, and the pip's state, including the keys of
  the first battery message (`[Core] top bar: battery keys ... ; pip battery messages registered|no battery messages,
  source ..., n level(s), first message keys ...`); every key of the header map is noted once per build
  (`[Core] top bar class keys: ...`). Noted again when anything changes, so a Steam restart shows up.
- **The globe (P10).** Hidden only while it shows Steam's ordinary connected state: a button holding a header key named
  `Network...`, `Wifi...`, `Ethernet...`, `Connection...` and so on, never one holding a problem key (offline,
  disconnected, limited, error, warning), and only while the browser reports it is online (`data-core-net-ok`). No
  such key in the header map: the globe stays; the noted key list says which one to use.
- **The black band (P1, Library L8).** While Home's page is scrolled the top bar is marked `backed`: a black band behind
  it, solid under the bar and fading out 32 px below it (`chrome-backing`, a black box with the sheet's one allowed mask,
  never a painted gradient). The Library keeps hiding its top bar past the first screen (correct, kept); its tab row's
  black band ends in a 16 px fade instead of a hard edge.
- **Steel (I4, L9, L11).** The clock and the weather reading are steel; the date keeps its hint grey.
- **Search (decision).** The same field on every page, Home included (Home hid it): gunmetal at rest, at most 320 px
  wide, steel text, the short crimson underline only with focus, no long line.

### The footer and the tab rows

- **Hints (I3, I5, N1, N2, nitpick).** The footer, its labels and their glyph boxes are steel (labels were white beside
  steel tab names); the hint buttons are square; every glyph at one size (the Options glyph was 1.125 times larger).
- **One left edge (N4, L7).** The hints start at Home's inset (3.33vw, where the row and the page names start); on the
  Library, at its first tiles' left edge, measured while the Library shows (`--core-edge`), and so does its tab row.
- **Tabs (I2, P3, L3, L6/LP6, nitpick).** Shared by Home's and the Library's tab rows (their designs otherwise stay
  separate; the Library's console tones and its Xbox and VR tabs stay): the open tab's name is white over its crimson
  bar; Steam's L1 / R1 pictures (white pills, one under the tabs and one at the top right on Home, the L1 cut off at the
  Library's left edge) are hidden and Core's outlined L1 / R1 keys sit beside the tab names, the same keys as Home's
  page names (`CORE_PAGE_KEY`); the tabs sit edge to edge (Steam left 1 to 3 px between them). Home's page names are
  12 px (were 13). No game counts (decision).
- **Footer hints while a panel is open (F2, L2).** Unchanged by design: hidden while the Steam menu or Quick Access is
  open, back when it closes. One snapshot (172316) recorded the Steam menu open with the hints showing; the snapshot's
  diagnostics now carry Steam's MenuStore value (`diagnostics.sideMenu`) to say what the store held. Panel geometry
  cannot decide it: open, Quick Access read x 1000 in the main window; closed, x 0 in its own.

### Home

- **Screen two (P2, I6).** Favorites with two rows was shorter than a screen, so Steam stopped the scroll early: the
  bottom of screen one's row stayed under the top bar and the page could rest mid-way. Home's tabbed page and the
  Consoles page's screen two are at least a screen tall now, so the scroll reaches screen two's top.
- **The row's focus (P9).** The focused tile lifts and draws a 4 px crimson bar along its bottom edge (the boards' focus;
  also the Library's tiles, the Achievements cards and strip, the Club's cards and boxes).
- **Consoles' recently played (P7).** One tile size (34% of the screen's height, 2:3, the cover filling it). The space
  below stays: screen two must be a screen tall to scroll to.
- **Stars over the footer on screen one (I1).** The footer's own Starfield is not drawn while Home's screen one is on
  screen (the page at its top): the hero's fade into black runs to the bottom edge. On screen two the footer is black
  with its stars again.
- **Date and weather appearing late (N5)**, **N3's 2 px line**: not changed. N5: the date and the weather are written by
  the backend's date script and Weather-Project once Steam's top bar exists, outside Core UI. N3: a Steam element known
  only by a hashed class (Core never writes those); it now sits under the black band.

### Options on Steam games (F1)

What was found: at 22:26:04.3 Core noted "shown (details loaded, menu found)" for 2161700 (Persona 3 Reload); 1.2 s
later the snapshot held no context menu in any Steam document, while a ROM's menu opened the same way 1.4 s earlier was
on screen and photographed. "Shown" only meant that `showContextMenu` did not throw; no render failure was noted, so
Steam's menu either rendered nothing for the Steam game or was closed before 1.2 s. The data cannot tell which (no
console log reaches a file). Now Options checks what is on screen at 300 ms and 1.2 s: context-menu rows
(`.contextMenuItem`) per Steam document (by title) and whether focus is inside one; when Steam's menu never appears,
Core's own small menu for the game opens at the first check (Play, Open game page), so Options always answers; the
note says which (`[Core] Steam's game menu for <appid>: shown (...); at 300 ms: <rows in which window, focus inside or
elsewhere>|no menu on screen[; Core's own menu shown instead]; at 1.2 s: ...|closed`). A TV snapshot after Options on a
Steam game names the cause.

#### The cause (TV, 3 December, Core 3.4.0)

The 3.4.0 snapshots (`core-ui-snapshot-20261203-130928` and `-131013`) named it: for 2161700 "shown (details loaded,
menu found)", 16 ms later "failed to render and was closed (Cannot read properties of undefined (reading
'display_status'))", then "at 300 ms: 13 row(s) in Menu (13), focus elsewhere". Two faults:

1. **Steam's menu needs a `client` prop.** In Steam's own client code (SteamDatabase/SteamTracking,
   `ClientExtracted/steamui/ui.js`, December 2026) the Library's game menu class (the one with `GetTargetApps` and
   `BuildManageSubmenu`) passes `this.props.client` to the app-actions helper, which reads
   `overview.GetPerClientData(client).display_status` for every game app type. `GetPerClientData` treats any client
   that is not `"selected"`, `"local"`, `"mostavailable"` or `"0"` as a remote client id, so with no `client` (what Core
   passed since 3.3.11) it looks up the remote client `undefined`, finds none and throws. A shortcut (a ROM) takes a
   branch that never reads `display_status`, which is why ROMs opened and Steam games never did. Every caller in Steam
   passes it: the Library capsule and the grid `client: "mostavailable"` (with `bInGamepadUI`, `strCollectionId`,
   `launchSource`, `ownerWindow`), the game page `client: "selected"`, `launchSource: 100`. Core now passes `client` (the
   first of `mostavailable`, `selected`, `local` the overview resolves a record for, so an older Steam build without
   `mostavailable` gets `selected`), `bInGamepadUI: true` (without it the menu adds desktop-only rows such as Back up game
   files), `launchSource: 100` and the tile's window as `ownerWindow` (`gameMenuElement`, `gameMenuClient`). A game for
   which no key resolves a record is not handed to Steam's menu (`no-client-record`).
2. **The on-screen check counted rows that were always there.** Steam's main menu window (a document titled "Menu")
   keeps its 13 rows at all times, so the check took them for the game's menu and Core's own menu never came. Now Core
   takes each document's rows before it opens the menu (`menuRowsBefore`) and `menusOnScreen` counts only rows that are
   new and add to that document's count. Core's own menu (Play, Open game page) also comes at once, not at 300 ms, when
   Steam's menu is not opened at all or fails to render (the boundary hides it and queues Core's menu); the note then
   says "Core's own menu shown instead (Steam's failed to render)".

A render failure's note now carries the stack: `failed to render and was closed (<message>; at <functions from the
error's stack>; in <components from React's component stack>)` (`describeRenderError`), so a further change in Steam's
menu names the function and component. Tests: `tests/coreGameMenu340.test.mjs` (a fake menu written after Steam's code
throws on a Steam game without `client` and renders with Core's props; a "Menu" document with 13 standing rows no longer
hides the fallback; a ROM's 9 new rows still count).

### The context menu (P8)

- The panel is gunmetal in the sheet (`context-panel`); the photos' blue is the phone's night mode (3.3.12 note). The
  row indents drift only with the photo's perspective (the panel's edge drifts the same).
- TrailerHero is not on Core Health's stale list (it flags copies, older fork folders and the upstream plugins a fork
  replaces), so it is only reported here: it still adds its row to the game menu.
- The power menu (I7, N6): the panel is as tall as its rows (48 px stood empty under Cancel); every row steel, the
  focused one raised with the crimson bar (a menu row brightens, it cannot lift: the panel clips).

### The Achievements tab (board HomeAchievementsV2)

"Closest to 100%" is the hero: five square gunmetal cards, Steam's games and RetroAchievements' together, ordered by
share complete. Steam's progress comes from Steam's own `appAchievementProgressCache` (the store the Library's capsules
read their achievement progress from), RetroAchievements' from The Collector's bridge (`getClosestToComplete`). Each
card: the cover (Steam's portrait art for the app or the ROM's shortcut, else gunmetal), the source named in full on it
("Steam" / "RetroAchievements"), the name, a gunmetal track with a crimson fill (the track was read as Steam's blue on
the TV: it is forced gunmetal, `#3A4048` on a focused card), "68 left · 10%". "This month: N unlocked" beside the
heading (unlocks dated this month, from Steam's recently played games and RetroAchievements' last 50). "Recent unlocks"
is a strip of six, newest first (icon, name, game · when); none: one quiet line. Text on Core's three sizes.

### The Club tab (board HomeClubV2)

One square card per pick, whatever their number (four, five in December): the whole cover, never cropped (contained
over a dimmed copy of itself), a small crimson square before the category in hint-grey capitals (one accent for every
category; were purple, pink, blue and teal), the title, "SNES · 3.1 h", "6 days left · 11 beaten" (crimson only at one
day or less), a quiet gunmetal "In your library" / "Not in your library" tag (was a mint pill). Then Your standing,
Coming up ("11/30 · 7:00 PM", the top bar's form; was "Nov 30, 07:00 PM") and Nominations ("December Game of the Month
· 36 nominations"; the period was written twice) fully above the footer. No inline X / Y buttons: X (Log completion),
Y (Open in Library) and A (Play) act on the focused pick and are named in the footer. Square corners everywhere.

### The Library

- **Focus (LP1).** A focused tile showed nothing at all: it now lifts 7 px and draws the 4 px crimson bar.
- **One tile box (IMPROVE 1, LP2).** Every tile is one 2:3 box with the cover letterboxed in black; covers that carry
  their own bars (Scarface's) stay as drawn.
- **The footer (L4, LP5).** A black band behind the hints, fading out 48 px above them, and the grid's scroller (found
  as the nearest scroller of the tiles, `data-core-library-scroller`) keeps 72 px clear at the bottom.
- **"tiles total 0".** That count is the Collections view's tiles (links into `/library/collection/<id>`), which
  TabMaster hides: nothing to decorate, not a miss. Core does style the Library's game tiles (`library-capsules`,
  `capsule-focus` through `portrait.LibraryItemBox`, which resolves). What found nothing was the snapshot's grid surface:
  neither `appgrid.AppGrid` nor `LibraryAppGrid` matches an element on this client, so it fell back to the whole Library
  and spent its node budget on the tab row. The grid is now also found as the tiles' holder, and the tiles have a
  snapshot surface of their own.

### The snapshot

- **Save Core UI snapshot** closes Quick Access, waits 1.5 s and captures the screen underneath; a toast says where it
  went (Quick Access, and its row, is gone by then).
- Styles record `visibility` (`vis`) and `display` (`dsp`, when not block).
- `library-tile:0` .. `library-tile:11` and `library-tile:focused`: the Library's first twelve tiles and the focused one,
  never labels.
- The Settings guard writes one note per change (was one per document per second: 71 of 80 notes).

### TV checklist (next build)

1. Top bar: the avatar a clean circle with a thin ring fully inside the bar; focused, the ring crimson and the picture a
   little brighter, nothing moves up or gets cut off; no blue strip to its right; no hollow circle beside the weather
   while Jarvis is idle (it appears while Jarvis listens or thinks); no controller/battery icon; the globe gone unless
   the PC is offline. Clock and temperature steel, the date grey.
2. Save a snapshot (Quick Access closes, a toast says where), then read its notes: `top bar: battery keys ...` (Steam's
   indicator found, the pip registered, the first message's keys) and `top bar class keys` (which key is the globe).
   Let a controller run low: the crimson pip under the avatar.
3. Home: down to Favorites, Achievements, Club and back: screen two starts at the top with nothing of the row peeking
   under the top bar; a black band behind the clock while scrolled. L1 / R1 the same outlined keys on both screens, beside
   the names; the open tab's name white. Footer hints steel, square, starting where the row starts.
4. Home row: the focused tile lifts with a crimson bar under it. Consoles: recently played tiles all one size.
5. Options (Start) on a Steam game on Home: Steam's menu, or Core's small menu (Play, Open game page). Save a snapshot
   right after: the `Steam's game menu for <appid>` note says which, where and whether focus was in it.
6. Achievements: five square cards (Steam and RetroAchievements mixed), the source in full on each cover, gunmetal
   tracks with crimson fill, "This month: N unlocked"; the strip of six recent unlocks or one quiet line.
7. Club: square cards with whole covers, the crimson square before each category, "1 day left" in crimson only at a day
   or less, gunmetal library tags, the three boxes fully above the footer, dates like "11/30 · 7:00 PM", no inline X / Y.
8. Power menu: no empty space under Cancel; every row steel.
9. Library: the focused tile lifts with the crimson bar; tiles one size; the last row clears the hints (black band behind
   them); L1 / R1 Core keys fully on screen; the open tab white over its crimson bar, console tones kept; the hints, the
   first tiles and the tab row on one left edge; no hard edge under the tab row's black band; the search field gunmetal.
10. Search: the same gunmetal field on Home and the Library; focused, a short crimson underline only.

### Game pages (Core's share of the game pages review)

The goal, in the user's words: no visible difference between a Steam game's page and a ROM's. Steam's stacked stats (a
small label over its value) are the standard for both (G16). Evidence: snapshots 2026-11-29 18:10 to 18:11 (Steam page
2161700, ROM page 2656731421). The Collector's and Forge's items (G1, G3 to G5, G7, G9 to G12, G17, G19, G20) are theirs;
the contract below says what they should match.

- **The Favorite star on Steam pages (G2).** No note at all was written: the play-section hook never ran, and its only
  report went to the console, which no file keeps. Recognition is wider now: the play section is a component whose
  source names `AppButtons` with its row's or stats' keys (`ActionRow`, `ActionButtonAndStatusPanel`, `PlaySection`,
  `GameStatsSection`, `StatusAndStats`), or names its container `PlaySection` with them (the row drawn by a child), as a
  memo, a forwardRef or a memo of a forwardRef. The count goes to the snapshot's notes
  (`[Core] game view: n tabbed page component(s), n play section component(s) wrapped; n component(s) name AppButtons,
  n name PlaySection`), and every outcome of placing the star once (`placed`, `deferred`, `present`, `found no
  AppButtons row`). TV check: a snapshot on a Steam page names which.
- **How long to beat (G6).** Nothing for any game, Persona 3 Reload included. Traced in code (the site cannot be reached
  from the build machine): the search call in the site's scripts carries its headers in a nested object before
  `method: "POST"`, which the 3.3.12 pattern could not cross, so no script ever matched; the fallback path was the old
  `/api/s` (the site's search is `/api/search` now, its token call `/api/search/init?t=<ms>`); its `init` failed, the
  search went without a token and was refused, and the first 403 paused every lookup for 30 minutes without a retry. Now:
  the search call is found past nested options (never the init, user or error calls), all of the site's chunks are read,
  `/api/search` then `/api/s` are tried, a 403 on the search is retried once with a fresh token before anything pauses,
  a 403 on `init` only means "no token", and every failing step is in the snapshot's notes (`[Core] How long to beat:
  ...`). Confidence: medium; the notes name the step if it still fails.
- **Steam's own palette in the sections (G8, G14, G15).** Your stuff's achievement bar (Steam's blue fill on a rounded
  near-black track), the Community cards (Steam grey, shadow, 6 px corners) and the Activity feed (blue names and
  status, greys, a 10% white text box, radial gradients) come from hashed classes no class map names. Core reads the
  computed style of each element under a Steam game page's screen two (never The Collector's page, never images, Core's
  or The Collector's or Forge's own parts; each element once, at most 300 a pass) and marks it (`data-core-pal`
  accent / panel / track, `data-core-flat`, `data-core-ink` steel / hint); `game-palette` paints the marks: Steam's
  blue fill crimson, its panels gunmetal (focused raised with the crimson bar), a thin track raised, no gradient, shadow
  or corner, blue text steel, its greys the one hint grey.
- **Square (G13).** Core's `game-sections` and `game-info-cards` are square; a focused section is raised with the 3 px
  crimson bar (was a 2 px crimson outline ring).
- **The logo (G18).** Left-aligned at the page's 38 px margin on Steam's page (Steam centred it in its box, x 262):
  `CORE_GAME_VIEW.logoLeftPx` 38, Steam's header box inset 26 (`headerInsetPx`). The Collector: `style.page.logoLeftPx`.

### Game pages: the TV photos (3.3.14, QAM closed)

Photos of Persona 3 Reload's page (Activity, Your stuff, Community, Game Info, Mods) beside a ROM's page, taken after
the snapshots above. Matched against the snapshots 18:10 to 18:11.

- **The white hue (item 1).** Steam draws a second copy of the art behind screen two (`appheader.ImgBlurBackdrop`: twice
  the size, mirrored, 20% opacity, blurred by Steam's own filter, which Core's `brightness(0.6)` on `ImgSrc` replaced).
  Once the page scrolls it spreads over all of screen two, over the sections: their gunmetal (`rgb(26, 29, 33)` in the
  snapshot) read light blue-grey and the empty page showed the art's blobs, on the Steam page and the ROM page alike.
  It is no longer drawn (`game-hero`; without the class key, the header's second `ImgSrc` image after the first), so
  screen two is black with the Starfield. Contract: `style.backdrop` (`steamBlur: "hidden"`, `scrim: "rgba(0,0,0,0.72)"`
  for any art or blurred background a page draws of its own, `page: "#000000"`, `starfield: true`).
- **Steam's panels (item 2).** d4d0f1b's palette marks already cover the Activity feed, Post-Game Summary, the
  Achievements panel (cyan fill crimson, track raised), Trading Cards, DLC, Media, My Review, Game Info and the
  Community cards: the photos' light blue-grey was the backdrop above, not the panels. Added: Steam's buttons (a
  `DialogButton`, a `button` or `role="button"` with a fill: Game Info's Store Page, DLC, Community Hub, Points Shop,
  Discussions, Guides, Support; Manage my media; View all my reviews) are marked `button`: raised, square, steel; focused
  `#3A4048` with a 3 px crimson bar along the bottom, white text, no ring or lift (`style.button`). White text (Steam's
  headings and names) is steel; an SVG icon drawn white or blue (Game Info's feature list) is steel, its parts painted.
  The sweep now starts at the app page's container (so the pill below is read) and never reads the tab row (the open
  tab's white is Core's) or the play bar.
- **Scroll to top (item 3).** A Steam-blue box positioned over the page (fixed, sticky or absolute, 12 to 56 px tall) is
  a `button`, not an accent: raised, square, steel, the crimson bar with focus. A progress fill stays crimson.
- **Focus rings (item 4).** The 3.3.14 crimson outline (My Review, Trading Cards' bottom edge) was `game-sections`' 2 px
  ring, gone in d4d0f1b. Now also: a marked panel shows focus only for itself (`.gpfocus`, not `.gpfocuswithin`), so nested
  panels draw one bar; any other element Core read that takes the focus gets the bar instead of Steam's ring, border or
  pseudo-element ring.
- **L1 / R1 (item 5).** The game page's tab row now gets the same `tabRowExtrasCss` as Home and the Library: Steam's white
  pills hidden, Core's outlined L1 / R1 keys beside the tab names.
- **Trackpads, then the D-pad (item 6).** Root cause, two parts. Steam leaves its pointer mode only in
  `ChangeNavigationSource`, and only on a real change of source; Core's prompt pin (`coreInputPrompts.ts`) kept the stored
  source a controller's while the trackpads moved the mouse, so the first D-pad press found "no change" and Steam's way
  back never ran. And a pad click lands wherever the pointer is: on empty page it takes the DOM focus off the focused
  element. The agent (`MenuPointerInput.cs`, `SendInput`) only moves and clicks; it is unchanged. Now `coreMenuInput.ts`
  tracks pointer mode (pad movement or a pad click) and, on the first navigation press after it (A/B/X/Y, bumpers, D-pad,
  View, Menu, L4/R4, or the left stick leaving a 12000 dead zone; `navigationPress`, `pointerModeStep`), before L4/R4 act,
  calls `coreNavRestore.ts`: Big Picture's window focused if its document lost the focus; `resyncControllerSource`
  writes the last raw mouse value through Steam's own `Set` (bypassing the pin) and calls
  `ChangeNavigationSource(controller, index)`, which Steam now sees as the change it is (without that method the
  controller value is set; the hints stay the controller's); then the focusable element under the pointer (from Big
  Picture's own `mousemove`), else the element that had `.gpfocus` when the pointer took over, is focused. One note per
  restore: `[Core] gamepad navigation back after the trackpads: <steps>`. Confidence: medium that Steam's method takes
  `(source type, gamepad index)`; the note names the steps that ran. Tests: `tests/coreGamePages3315.test.mjs`.

### Colours in photos (calibration)

The TV and the phone camera lift Core's dark greys (`#1A1D21`, `#2A2F36`) into a light blue in photos; Vonn confirmed the
TV itself shows them grey, and a framebuffer capture of Quick Access shows gunmetal where the photo shows light blue. The
snapshots agree (Quick Access content `rgb(26, 29, 33)`; the Steam menu's focused row `rgb(26, 29, 33)` with the bar). So
a colour is only changed where a snapshot shows Steam's own default (`rgb(35, 38, 46)` rows, Steam's blue, its rules),
never because a photo looks blue. The purple lens-flare "star" in the photos sits at the same place in the camera frame
whatever the screen shows (beside the photographer's reflection and the lamp): a reflection on the TV's glass. Core's
Starfield draws dots only, never brighter than `STARFIELD_MAX_ALPHA`, and always behind panels and text.

### The Steam menu and the power menu (TV photos, 3.3.14)

- **The Steam menu.** The focused row is raised (`#2A2F36`) with the crimson bar (it was gunmetal; the snapshot shows
  Core drawing it, the photo's blue is the camera). While the menu is open (`data-core-side-open="menu"`), the page
  beside it is under the game pages' scrim (`CORE_PAGE_SCRIM`, `rgba(0,0,0,0.72)`, equal to `style.backdrop.scrim`),
  drawn as the menu panel's own outline (no blur, never a glow).
- **The power menu: why the trim did not apply.** Not another variant: the 3.3.14 snapshot notes show this same menu
  trimmed through the context-menu manager on Home and on game pages (Switch to Gaming Mode gone, Switch to Desktop Mode
  moved last). On this Steam build Suspend and Steam's client items carry no localization token, and 3.3.13 left out
  only what it positively identified, so they stayed. Vonn's decision stands: Sleep, Restart, Turn off, Switch to
  Desktop Mode, nothing else, Cancel included (B closes the menu). The trim is an allow-list again; an untokened item
  before Steam's first tokened power action is Suspend (or found by its handler or its English text), one after them is
  a Steam client item. Order: Sleep, Restart, Turn off, a separator, Switch to Desktop Mode. Each row a small steel icon
  (moon, circular arrow, power, monitor); Restart and Turn off keep Steam's own words (its `LocalizationManager`) and
  action. The note now names untokened items by their text (`?("Change Account")=steam`). The variant is pinned in
  `tests/coreMenus3315.test.mjs`.
- **The power menu's look.** A floating Core panel: gunmetal, the 10 px float radius, a gunmetal edge (never white), no
  Starfield (the power-menu host is gone); rows steel, the focused row raised with the crimson bar; the "Power" title
  white, bold, 16 px, left-aligned; Steam's Cancel (drawn after Core's rows) hidden.

### Settings, the snapshot's screenshot, Assemble's page

- **S1 (About's values one row down).** The 47 px rows (System Settings, About, Steam) are Steam's inline fields whose
  control wraps under the label when the row is narrow, while the row keeps its 47 px, so a wrapped value lands on the
  next row (the 24-hour clock's switch also sat below its text). On the Settings route their label and control stay on
  one line: the label column shrinks, the control keeps its width at the right (at most 60%). Confidence: medium (the
  snapshot stops at the row; a snapshot of Settings > System confirms).
- **The screenshot.** *Save Core UI snapshot* also saves the screen as a PNG beside the JSON
  (`core-ui-snapshot-<stamp>.png`): the backend asks the agent (`POST /diagnostics/screenshot?name=...`, token-checked;
  `DiagnosticScreenshot.cs`) after writing the JSON; the agent accepts only the snapshot's own name form and writes only
  to its own `%APPDATA%\GamingMode\diagnostics` (`DiagnosticScreenshotName.cs`, MarkIII tests). GDI capture of the
  primary screen at its physical size; on an HDR desktop Windows hands GDI an SDR rendering (what a colour review needs);
  Windows Graphics Capture was left out (WinRT interop the agent does not carry). The PNG is pruned with its JSON. The
  toast still names the JSON; the PNG has the same name.
- **Assemble's full page** (`.assemble-core-page`) is a Starfield host never marked nested (`alone`), so its full-page
  view always gets the animated Starfield.
- **M1/M2 ("Cannot read properties of undefined (reading 'RegisterForStateChanges')").** Not Core: no Core code reads
  any `RegisterForStateChanges`. In Steam's client API that method lives on `SteamClient.System.Bluetooth`, `.Perf`,
  `.Dock`, `.DisplayManager` and `.AudioDevice`, SteamOS namespaces that can be missing on Windows. The Media tile's
  error carries a Steam error reference ("Shared Steam1_..."), so the throw happened in a component drawn inside Steam's
  shared bundle; the installed plugins that are likely to read those namespaces are the Bluetooth plugin (its whole job
  is `SteamClient.System.Bluetooth`) and, less likely, TabMaster or TrailerHero patching the Media page. No log names it;
  their sources are not on this machine. Next step: disable the Bluetooth plugin and reopen Media.

### Quick Access and the rest of the pages (QAM review, rest-of-pages review, approved)

Calibrated against the snapshots (see "Colours in photos"): only what a snapshot shows as Steam's or a plugin's own
default is repainted.

- **Q1 (Quick Access content).** Already Core's palette where Core styles it (108+ nodes `rgb(26, 29, 33)`). What is
  left (a dark `rgb(14, 20, 27)` box, white 10% rules, blue fills or rules) is read like a game page's sections
  (`markQuickAccess`: the palette reader on Quick Access's menu, the rail and the title never read, white text kept:
  `whiteInk: false`). The reader now leaves knobs, dots and pills their fill (round and at most 2.5 times as wide as
  tall: switch knobs, slider handles, status dots) and marks blue or light borders `data-core-rule` (gunmetal).
  Disabled buttons are gunmetal with hint-grey text (Steam dimmed them to a blue grey).
- **Q2, Q7, Q8 (Discord's and Awesome Mix's own tabs and panels)**: their agents' repos. Core's generic Quick Access
  reader still covers their Steam/Decky default components.
- **Q3 (titles).** One title style: Steam's 22 px bold, left-aligned, for every tab (a plugin box that centred or
  right-aligned its name included); Jarvis's tab title set the same way.
- **Q4 (Core tab).** No "LOOK" heading inside Look (`CoreUiSection bare`); nested blocks under Display & performance
  start at one edge (Steam's and Decky's section, row and field paddings no longer step inward); no empty band after a
  hint line; one chevron that turns a quarter when a section opens.
- **Q5 (Decky's list).** Icon then name, left (Decky spreads them to the two ends); the suite's plugins named as Core
  does, labels only (`QAM_PLUGIN_LABELS`: Playhub → Core, Playhub Notifications → Core Notifications, Playhub Artworks →
  Core Artworks, RomM-Dock → The Collector; whole names only; folders, IDs and plugin.json names untouched; the store
  keeps upstream's names).
- **Q6 (TabMaster).** The title's buttons shrink and wrap instead of running off the right edge.
- **Q9 (notifications).** Every Decky toast passes through Core's filter on Decky's one toaster (`coreToastFilter.ts`):
  Decky's "Unsupported Installation!" is never shown (and an old one in the history is hidden in Quick Access); the
  same title and body within 6 hours is dropped (remembered across reloads); a progress line ending in "..." or "…" is
  shown but expires from the history after 10 s, so only outcomes stay. The "3 new VR releases" repeat: Forge
  (decky-nexus `src/index.tsx`) toasts its unseen releases 45 s after every load, so a plugin reload toasts them again;
  fixed in Forge's repo by its agent, and caught here for every plugin. Steam's rows and Core's toasts share the reader's
  gunmetal rows and hint-grey times.
- **Q10 (Jarvis tab).** The field and Send on one row (Send as tall as the field); an even button row (three across);
  "Ask Jarvis…" in sentence case above the field in hint grey (no uppercase field label); hints hint grey; a disabled
  button gunmetal with hint-grey text.
- **Q11 (the flare star)**: a reflection on the TV's glass (see "Colours in photos").
- **D1 to D3 (Downloads).** Nothing downloading: Steam's empty top area shrinks to one Core line, "Nothing downloading ·
  Next: TEKKEN 8, Friday 6:07 AM" (the first queued or scheduled item as Steam names it; `coreDownloads.ts`, twelve
  languages). A queued or scheduled row on one line, the size on Core's small text. "Auto-updates enabled" on its own
  ground over the rule, inside the 38 px margin, never cut.
- **S2 (Settings > System).** The client beta picker still showed ("0 updater rows hidden": its dropdown names nothing
  the patterns know on this client). The section right after the Updates section holding Steam's update check, when its
  control is a dropdown, is the beta picker: the whole section goes. Under the Updates heading, Core's line: "Steam
  updates: <where Steam stands under Core's gate> · Quick Access › Core" (the Steam update card's own line, read every
  minute).
- **S3 (switches).** Core's toggle rule covers both of Steam's switch maps: on, crimson; off, a raised rail with the white
  knob. The photo's switch (24-hour clock) was off. No snapshot has held a switch so far; the snapshot now records them
  (`toggle` surface) to confirm.
- **M3 to M5 (Media).** Media has no class map Core reads; on its route (`data-core-page="media"`) the tiles are read
  like a game page's sections (frames gunmetal; the cyan REC badge, floating, raised with a steel duration); the focused
  tile loses Steam's white ring and glow for Core's focus (lifted 7 px, the 4 px crimson bar); the footer gets the
  Library's black band fading out above the hints.
- **Store safety.** The top bar's date and mic scripts (whole-page watchers) now reach only Steam's own UI pages
  (`steamloopback.host`), never the store, checkout or login pages on the debug port.
- **Store probe.** Every snapshot records the store pages open on the debug port whose path is on the store allowlist
  (home, app, search, wishlist, sales, categories; never cart, checkout, login, join, account or wallet, never another
  host): title, URL path (no query), `<html>` classes and whether `GamepadMode` is there, and a shallow class-and-rect tree
  (depth 4, at most 300 nodes, no text, no form elements, no images). `snapshot.store.pages`.
- **Snapshot surfaces.** `toggle`, `settings-row` (Settings' rows, inside), `downloads`, `media`.

### In-game review (approved)

Evidence: snapshots 2026-11-29 22:50 to 22:55 (a game running: the SP Overlay and the `_uid8` windows). The
Collector's items (C1 to C4) are theirs.

- **I1 (Quick Access title).** Steam's title strip is sticky (z-index 5) and was clear, so a plugin page scrolled under
  it and its text sat over the plugin's name. It is black now, the panel's own black.
- **I2 (in-game Steam menu icons).** Steam collapses the icon column by showing only the left strip of its full-width
  rows; Core centred the icons in the full width, past the strip, where the game's column covered them. The icons sit at
  the row's left, 20 px in (`INGAME_ICON_INSET_PX`), and the game's column clips its own rows.
- **I3 (Quick Access over a game).** While a game runs (`data-core-game-running` on every Steam document, from
  `MainRunningAppID`), Quick Access is an overlay: only the panel (Steam's Menu) is black with the Starfield; the
  window's wrappers around it (Container, QuickAccessMenu), when wider than the panel by more than 24 px, are marked
  nested and the outermost dims the game behind at `rgba(0,0,0,0.5)`. Outside a game Quick Access is as before.
- **I4 (Guides).** Guide rows are read like a game page's sections; an embedded player stays inside its row (clipped,
  never wider than it). A "Walkthrough on YouTube" button (Core's look, gamepad-focusable) floats at the page's top right:
  the route's game, else the game running; only its title goes into the YouTube search. Steam's Guides route was never
  captured, so each known form is patched (`coreGuides.tsx`, `GUIDES_ROUTES`).
- **I5, I9 (Achievements, account, Decky's store, Forge's pages).** Read like Media (`READER_PAGES`): Steam's panels
  gunmetal, its switches and accents Core's.
- **I6 (controller layout).** The layout's label chips gunmetal, "Controller settings" raised, focused brighter with the
  crimson bar.
- **I7 (search).** A result without art is a gunmetal tile with its title in steel; the category row in Core's tab style,
  without its counts (approved, the same as the Library's tabs).
- **Search field focus (approved).** The top bar's search (Home, the Library) and the search page's field: idle gunmetal
  with no line; focused (the `<input>` takes the gamepad's focus) raised `#3A4048`, white text, and the 3 px crimson
  underline under the field's start. Focused never looks like idle.
- **I8 (on-screen keyboard).** Steam's layout kept; the board black, keys gunmetal, square, steel; a focused or pressed
  key raised with a 3 px crimson bar along its bottom.
- **M1/M2.** No live Media error: the screenshot was an old one. Nothing changed.

### The game view contract

`window[Symbol.for("core.gameView")]` is version 2 (every version 1 field stays, for The Collector win.38). New:
`style` (`CORE_GAME_VIEW_STYLE`, coreGameView.ts), the whole look of Steam's page as Core draws it, which The Collector
follows on the ROM page (px at the TV's 1348 x 758; colours are Core's palette):

| Part | Rule |
| --- | --- |
| `colors` | black `#000000`, gunmetal `#1A1D21`, raised `#2A2F36` (on a focused card `#3A4048`), crimson `#D7263D`, crimson text `#EA5A68`, steel `#C9D1D9`, hint `#9AA4AE`, white |
| `text` | three sizes: 16, 13.6, 12 px; one secondary grey (hint) |
| `page` | 38 px left and right margin; the logo left-aligned at 38 px, at most 120 px tall, `left bottom` |
| `tabs` | 12 px, 700, uppercase, 0.5 px letter spacing, line 24 px, steel, 16 px padding, centred, edge to edge; the open tab white with a 28 x 3 px square crimson marker 8 px below; never a weight or size change (no width jitter); LB / RB switch tabs |
| `stats` | stacked, 24 px apart, no separator: label 12 px, 700, uppercase, 0.5 px, line 22 px, hint; value 16 px, 500, line 20 px, steel |
| `heading` | 12 px, 600, uppercase, 0.14 em, steel, 10 px below |
| `panel` | a section or large panel: gunmetal, square, no shadow, 16 px padding; focused raised with a 3 px crimson bar on its left edge, no lift |
| `card` | a card or tile: gunmetal, square, no shadow, 20 px apart; focused raised, lifted 7 px, a 4 px crimson bar along its bottom edge; never an outline |
| `progress` | 6 px, raised track, crimson fill, square |
| `chip` | raised, steel, 12 px, 22 px tall, 8 px padding, square |
| `hltb` | Core's How long to beat card: first in Activity, last in Game Info, on both pages; nothing drawn until there is data (no empty card) |
| `backdrop` | 3.3.15: screen two black with the Starfield; Steam's blurred art copy hidden; any art background of a page's own under a `rgba(0,0,0,0.72)` scrim |
| `button` | 3.3.15: raised, steel, square, no shadow; focused `#3A4048`, white text, a 3 px crimson bar along the bottom; never a ring or a lift |

The play bar keeps `playbar` / `playBar` (version 1): Play 140 to 170 x 48 px crimson, the stats, the icons at the end
(star first). `playBar.statSeparator` is superseded by `style.stats.layout` "stacked": The Collector draws its stats as
Steam's blocks (label over value) instead of one line with "·".

**For The Collector (win.39):** read `style` when `version >= 2`; tab lettering, stats, cards, panels, progress, chips
and headings from it; the logo at `style.page.logoLeftPx`; Core's How long to beat card first in Activity (not fourth)
and hidden while it draws nothing (G6: the empty fourth card); focus as `style.card.focus` (G7: not the 2 px crimson
outline).

### TV checklist (game pages)

1. A Steam game page: the star first in the icon row; save a snapshot and read `game view: ... play section
   component(s) wrapped` and `the Favorite star placed|deferred|...`.
2. Activity on a Steam game (Persona 3 Reload): the How long to beat card first. If not, the `How long to beat:` notes
   name the step that failed.
3. Your stuff: the achievement bar crimson on a raised square track; the tiles and header gunmetal. Community cards and
   the Activity feed: gunmetal, square, no shadows or gradients, steel and grey text, no Steam blue.
4. Screen two's sections square; a focused section raised with the crimson bar, no ring.
5. The logo starts at the left margin (above Play), on Steam's page and, with The Collector win.39, on a ROM's.
6. QAM closed, a Steam page scrolled to Your stuff and Game Info: no pale wash and no art blobs over or between the
   sections; the page black with stars; the same on a ROM's page.
7. Game Info's Store Page ... Support row, Manage my media, View all my reviews: raised square buttons, steel; focused,
   brighter with a crimson bar along the bottom, no ring. Feature list icons steel. "Scroll to top" raised and steel.
8. Focus a section, then a panel inside it: one crimson bar, no outline anywhere (My Review, Trading Cards).
9. L1 / R1 on a Steam page: Core's outlined keys beside the tab names, no white pills at the corners.
10. With *Back buttons and trackpads in menus* on: move the pointer with a trackpad (click empty page too), then press the
    D-pad: the highlight comes back on the element under the pointer (or where it was) and the next press moves it.
    Save a snapshot: the `gamepad navigation back after the trackpads` note lists the steps.
11. Steam menu open: the focused row raised gunmetal with the bar; the page beside the menu dark.
12. Power menu (from the Steam menu, on Home and over a ROM's page): only Sleep, Restart, Turn off, a line, Switch to
    Desktop Mode, each with a small steel icon; no Cancel; gunmetal floating panel; "Power" white and bold at the left.
    Save a snapshot: the `power menu tokens` note lists each item and what became of it.
13. Settings > System: About's values on their labels' rows; the 24-hour clock's switch on its row.
14. Save a snapshot: a PNG with the same name beside the JSON in `%APPDATA%\GamingMode\diagnostics`.
15. Quick Access: every tab's title bold and at the left (Jarvis too); TabMaster's three buttons inside the panel; Decky's
    list icon then name, reading Core, Core Notifications, Core Artworks, The Collector; disabled buttons gunmetal.
16. Core tab: no LOOK heading; Display & performance's blocks on one edge, no empty band after hint lines; chevrons
    turn as sections open.
17. Notifications: no Unsupported Installation row; restart Forge: no second "new VR releases"; Awesome Mix's
    "Restarting plugin services..." gone from the list after a few seconds, its outcome kept.
18. Jarvis tab: the field and Send on one row; three buttons across; "Ask Jarvis…" grey, not capitals.
19. Downloads with nothing running: one line "Nothing downloading · Next: ..."; a scheduled row on one line;
    "Auto-updates enabled" whole.
20. Settings > System: no Beta Participation; under Updates, Core's line about Steam updates.
21. Media: a focused tile lifts with the crimson bar, no white ring; REC badges raised with steel durations; the last row
    fades out above the hints.
22. Save a snapshot with the store open on a game's page: `store.pages` names it, `gamepadMode` true.
23. In a game, open Quick Access: the game visible and dimmed beside the black panel with its stars; the panel's width
    as at Home. Close the game: Quick Access as before.
24. Quick Access > Forge or The Collector, scrolled: the page passes behind a black title strip.
25. In-game Steam menu: every icon whole in the collapsed column, with a row of the game's panel focused too.
26. A game's Guides: guide rows gunmetal, embedded players inside their rows; "Walkthrough on YouTube" at the top right
    opens a YouTube search for the game.
27. Achievements, the account page, Decky's store, Forge's pages: no Steam blue panels; switches crimson.
28. Search: art-less results gunmetal with the title; the category row without counts. The search field on Home, the
    Library and the search page: idle gunmetal; focused clearly brighter with the crimson underline.
29. On-screen keyboard: square gunmetal keys; the focused key brighter with a crimson bar.

### Store theme (approved; off by default)

Steam's store in Big Picture is a page of its own on the DevTools port (`127.0.0.1:8080`), out of reach of Core's
frontend. Core styles it with its own injector, not a CSS Loader theme (research: `work/store-theme/PLAN.md`).

- **Switch.** Quick Access > Core > Look > **Store theme**, off by default until the checklist below passes
  (`core.ui.storeTheme` in localStorage). The theme runs only while Store theme and Core UI are both on; the frontend
  sends the combined state to the backend (`store_theme_set`, `coreStoreTheme.ts`) at startup and on each change, and the
  backend keeps it (`store-theme.json` in the plugin's settings folder) for the next start. On and off are live, no
  reload.
- **Injector** (`quick_settings/store_theme.py`, standard library only). While on, one browser-level DevTools connection
  (`/json/version`, `Target.setDiscoverTargets`, `Target.attachToTarget` with `flatten`); while off, no connection at
  all. It attaches only to `page` targets on exactly `store.steampowered.com` (https, no port, no user info) and installs
  the guard with `Page.addScriptToEvaluateOnNewDocument`, so a new store document has it before its first paint; on an
  allowlisted page already open it also runs it once. Off: the guard's `disable()` (only on an allowlisted page), the
  script removed, the target detached. A dropped connection is retried with backoff (2 to 30 s); a page that loses it
  stays as it is until it navigates, and a new page without it is simply Valve's.
- **Allowlist, three layers, each failing closed.** One list (`ALLOWLIST`, anchored regular expressions on the
  lower-cased path) is read by the backend and serialised into the guard, with a refusal list read first (`NEVER`:
  cart, checkout, login, join, account, steamaccount, wallet, gift, digitalgiftcards, twofactor, bundle, sub, widget,
  purchase, redeem, email, agecheck) and paths with `//`, `..`, `%2f`, `%5c` or a backslash refused.
  1. Backend: attaches on the exact host only; evaluates only while the target's current URL is allowlisted.
  2. Page: the guard checks top frame, `https:`, the exact host, no port or user info, `html.GamepadMode` (Big Picture,
     never desktop Steam) and the path on every route change (Navigation API, popstate, a 1 s href check). On a page off
     the allowlist it returns before doing anything: no global, no listener, no style.
  3. CSS: every rule starts with `html.GamepadMode[data-core-store]`.
- **v1 pages.** Home, app pages, search, wishlist, sales (`/sale/<name>`, `/specials`), categories (`/category`,
  `/genre`, `/tags/<lang>`). Everything else stays Valve's.
- **CSS** (Valve's published classes; no store probe data yet, so each rule fails safe: a renamed class stays Valve's).
  Page and containers black; Valve's `--gp*` colours redefined on content containers only (never `:root`, so the cart
  modal and dialogs keep Valve's look); menu pills gunmetal, the active one and focus with the crimson underline; tiles
  gunmetal, focused raised with a 6 px lift and the crimson bar; art capsules lift and bar only; prices crimson, the
  discount badge crimson; app-page panels and the purchase box panel gunmetal; search field raised; sale pages black
  behind the art. Never: a purchase button (`btn_addtocart`, `btn_green*`), an element or universal selector, display,
  visibility, pointer-events, position, z-index or content; inside the purchase box only colour, background, border and
  radius. Valve's focus ring is hidden only while focus is on an element the theme gives its own focus.
- **Tests.** `tests/test_store_theme.py` (URL guard both ways, the guard carries the same lists, the CSS's forbidden
  selectors and properties, every attach/detach decision, no connection while off, a local socket only, persistence),
  `tests/coreStoreTheme.test.mjs` (the guard in a fake page: allowlisted pages styled, nothing installed on refused
  pages, disable and re-enable; the switch's sync).

### TV checklist (Store theme)

Turn on Quick Access > Core > Look > Store theme (Core UI on).

1. Home: black page, no blue gradient under the menu; pills gunmetal, the active one underlined in crimson, focus raised
   and underlined, no white pill; featured capsules and tab tiles lift with a crimson bar, no blue ring; prices and
   discount badges crimson.
2. App page: panels gunmetal, tags square; the purchase box a gunmetal panel with crimson prices, and the green Add to
   Cart button, the edition dropdown and Valve's focus ring on them unchanged. Press Add to Cart: the cart modal exactly
   as Valve's (compare with the switch off). Cancel.
3. Purchase flow: cart, checkout (stop before paying), wallet / add funds, account details, a gift page, sign-in: every
   page Valve's, blue, no Core colours. Repeat with Back, Forward and reload on each.
4. Search: the field raised; result rows gunmetal, lifting with the bar; scrolling and paging smooth.
5. Wishlist: black page, crimson prices, rows readable; change the sorting: the theme stays.
6. The current sale and one category page: art intact, the page behind it black, prices crimson, nothing unreadable.
7. Home, an app, Back, search, wishlist in quick succession, then from an app page to the cart: the theme off on the
   cart at once.
8. Store theme off while on Home: Valve's look back at once, no reload; on again: Core's back. Turn Core UI off: the
   store theme goes too.
9. Restart Steam, then Decky: the theme back on the first store page with no blue flash.
10. Desktop Steam's store and the in-game overlay store: unchanged unless `GamepadMode` is set; note which applies.
11. Hold the D-pad across a long carousel and the search results: no stutter compared with the switch off.
12. Save a Core UI snapshot on each page above (the store probe records the allowlisted pages).

### 3.3.15 TV screenshots: fixes (next build)

- **B2 (search field always grey).** The focused state did apply (snapshot 000407: the holder `rgb(58, 64, 72)`, the
  crimson underline in the screenshot), but on Media and Core's collection pages the idle field showed `rgb(50, 54, 61)`
  on the TV while its own colour read `#1A1D21`: a layer over it (Steam's hover tint or a `::before`), close enough to
  the focused fill that both read grey. Idle is now gunmetal under the pointer and with nothing in `::before`; focus adds
  Core's 3 px crimson bar along the whole bottom edge and a white magnifier to the raised fill. The focused `<input>` is
  no longer brightened by the top bar's focus rule.
- **The lingering Steam menu.** Steam closes the menu by sliding its Menu out of the menu's own window (the closed
  snapshots: `transform: translateX(-240px)`) and leaves the window up. Core painted the wrapper around the Menu black, so
  an empty black panel stayed at the left. The wrapper is now black only while the Menu holds the focus
  (`MENU_OPEN`, `:is(.gpfocuswithin)`), and the 72% scrim needs the same, so both end with the close itself instead of
  with the 150 ms side-menu watch; the Menu (black, with its stars) slides out in Steam's own motion.

### TV checklist delta (3.3.15 screenshots)

1. Search field on Home, the Library, Media and a console's collection page: idle dark gunmetal; focused clearly
   brighter with a crimson bar along its whole bottom and a white magnifier, also with the pointer over it.
2. Open and close the Steam menu (B, then the Steam button) on Home and over a game page: nothing stays at the left after
   it slides out; the page beside it is dark only while it is open.
- **B1 (Library after RB to All Games).** Reproduced (snapshots 002401, 002408): the Library's left edge, measured from
  its first tiles, read 595 px on All Games (the first tile sat off screen at -220 px during Steam's tab slide, the
  next at 595). That edge is the footer hints' margin on both sides and the tab row's start, so the hints collapsed into
  a column and the tab row slid off screen. Only tiles wholly on screen count now, an edge past 15% of the screen is
  refused (Home's inset stands), and the CSS caps the edge at 15vw whatever is measured.
- **The top bar's date.** The 3.3.15 store safety limited the date and mic scripts to `steamloopback.host`, but on
  Windows Big Picture's own windows are listed on the debug port as `about:blank?createflags=...` (CSS Loader reads
  them the same way), so the scripts reached no window: the date was gone and the clock fell back to Steam's place.
  Those windows count as Steam's own pages again; BrowserView popups (`about:blank?browserviewpopup=1`), a bare
  `about:blank` and every web host still never do.
3. Library: from a TabMaster tab press RB until it wraps to All Games, and back with LB: the tab row stays, the hints
   stay one row at the left edge, the grid starts under the tab row.
4. Top bar: the date beside the clock at the left again (Home, the Library, Settings); in a game the clock alone.

### Top bar variant A (approved)

Board: `TopBarClock.png` (variant A). The date script (`main.py`, `_topbar_date_script`) draws the cluster in Steam's
clock: the time in Core's display face (`--core-font-display`, Rajdhani SemiBold, OFL, subset and bundled in
`coreFonts.ts`; licence `assets/fonts/Rajdhani-OFL.txt`, provenance `assets/fonts/rajdhani-provenance.json`), 20 px,
steel; a 1 px divider; the date in hint grey ("Mon · Nov 30" when the format is automatic; a chosen format stays); a line
weather icon (inline SVG: sun, moon, cloud, rain, snow, storm; steel, a storm crimson), the temperature without its unit
letter, and "H 51 L 38" in hint grey. The weather comes from the Decky weather plugin's top-bar reading
(`window.__deckyWeatherTopbarState`); its own badge is hidden while Core draws the weather. That reading carries no high
or low today, so the H/L appears only once it does (`high` / `low`): it needs a data source (open question). While a
game runs, and in Quick Access's in-game header, the time alone. The Canon Event hook: the date takes an event's text
colour (`event_color`, `#RRGGBB` only; `window.__coreTopbarEventColor` in a page); none is active yet. On Home the
cluster stays at the right (the left of Home's bar is the page switcher), elsewhere at the left with "Clock on the left".

5. Top bar on the Library and Settings: the time larger in Rajdhani, a thin divider, "Mon · Nov 30" grey, the weather
   icon and "44°"; a storm icon crimson; in a game the time alone; the weather plugin's own reading not shown twice.

### In-game screenshots (001454 to 001553) and K2

- **K2 (Quick Access > Core cut at the left).** The 4K screenshot shows 348 px of the 855 px Quick Access window on screen
  (the panel from x 1000), while the content took 806 px: the visible width was not measured (the main window's
  placeholder unread, the window's own `screenX` reading as wide as the window). The narrower of the two readings counts
  now, and when neither gives one, the panel is Steam's own 348 px (300 px content and the 48 px rail), never the whole
  window (`qamVisibleOrDefault`).
- **I3 (second pass).** In a game, Quick Access and the Steam menu are drawn in the overlay document
  (`SP Overlay: <pid>/...`, full screen over the game), whose root is the same element as Home's: Core painted it black
  with the Starfield, so the game vanished. In the overlay document (`data-core-overlay`) no page host is painted and the
  root stays clear; the panel keeps its own black.
- **I4/I5 (overlay).** The overlay's Guides and Achievements pages are now read from the overlay document's own route
  (it was the main window's), so they get the same reader treatment as in Big Picture. The "Walkthrough on YouTube"
  button is still Big Picture only: it is added through Decky's router patch, which reaches Big Picture's router, not
  the overlay's (open question: a DOM-placed button would not be reachable with the D-pad).
- **I2 (second pass).** The collapsed icon column was clipped at the screen's left edge with 3.3.15's left inset, and
  covered by the game's column with 3.3.13's centring. Core no longer sets anything of the icon column's geometry: the
  Steam menu's row rules stop at the navigation column (Steam knows where its collapsed strip shows an icon); only the
  colours and the layer above the game's column stay.

6. In a game, open Quick Access: the game visible behind, no Starfield over it; Core's tab fully readable from its first
   letter.
7. In a game, open the Steam menu, then the game's submenu and the controller layout: every icon in the collapsed column
   whole, not cut at the left nor covered by the game's column.
8. In a game, Achievements and Guides from the game's menu: Core's colours (gunmetal panels, crimson switches).

### Toasts (N1, K4) and the Achievements tab's source chip

- **Snapshot toast.** It comes only after the capture (the PNG included), says "Snapshot saved" (the full path behind
  the toast's click, in a dialog), and a snapshot taken within 6 s of the last one waits for that toast to be gone, so
  no screenshot holds the previous toast (`SNAPSHOT_TOAST_CLEAR_MS`).
- **One toast style.** Steam's, Decky's and Core's pop-up toasts are one template (`toasttemplates.ShortTemplate`):
  the gunmetal card with its crimson edge, the header in crimson text, the title white. The icon is gone (TV 000029: a
  lone (i) stayed after the text faded).
- **Where toasts land.** Steam places the toast window: bottom right over a game, lower middle in Big Picture's main
  window, beside Quick Access while it is open. The snapshot now records a toast with its ancestors (surface `toast`),
  so the next snapshot taken while one shows says what places it; one corner for every toast waits for that.
- **Achievements tab.** Nothing is laid over a cover any more (the dark "RetroAchievements" box, missing on one cover,
  and its stray dot). The source is a chip at the start of the stats line: "RA" or Steam's glyph, 12 px, uppercase,
  raised gunmetal, steel ("RA · 68 left · 10%"); the Recent unlocks rows the same.

9. Save two snapshots a few seconds apart: neither PNG shows a toast; the toast reads "Snapshot saved" and its click
   shows the path. No (i) left behind after a toast fades.
10. Home > Achievements: covers clean; "RA" or the Steam glyph in a small chip before "68 left · 10%" and before each
    recent unlock's game.

### K3, K5, K6, N2

- **K3 (Downloads line under the top bar).** The page starts at the screen's top (snapshot 000121: its top area at
  y 0, the line at y 16), so the idle line's area now clears the bar: 56 px above it (40 + 16).
- **K5 (Media tiles still grey with blue REC badges).** The palette reader ran on Media (its elements are marked read)
  but the tiles kept Steam's colours; the snapshot's Media tree runs out of nodes before the grid, so what paints the
  frames is not known yet. The snapshot now records up to four Media tiles with their ancestors (`media-tile`); the fix
  follows that data.
- **K6 (power menu words).** Sleep, Restart, Turn off (Core's approved words, every language Core has), Steam's actions
  kept; it said "Restart System" and "Turn Off System".
- **N2 (a console's collection page).** No game count under the name; the last row fades into the black band behind
  the footer's hints (41 px footer, 48 px fade, the Library's band).

11. Downloads with nothing running: the line below the top bar, above UP NEXT.
12. Power menu: Sleep, Restart, Turn off, a line, Switch to Desktop Mode.
13. A console's page (PlayStation 2): the name with no number under it; the last row fades out above the hints.

### N3 (Store theme on, the store still Valve's)

The probe in 000620 shows the store's home in Big Picture (`html.GamepadMode`, `body.v7.v6`, `responsive_page_frame`,
`responsive_page_content`, `responsive_page_template_content`: the guard's gate and the page rules' containers are
there), so the theme should have drawn at least the black page. It did not, and nothing records why: no call to
`store_theme_set` is in Steam's log window of that session and the injector only logged failures. The snapshot now
records, per store page, whether the guard is in it (`theme.guard`), the `data-core-store` attribute, the page kind and
the style; and the injector's state (switch, connection, store targets seen and their DevTools types, pages attached,
scripts installed, its last event or DevTools refusal). The backend log says when it connects and attaches. Selector
fixes follow that data (v7's home is mostly hashed classes; the page and container rules match today's DOM).

### L1 / R1 beside the tab names (Vonn)

The outlined L1 / R1 keys beside Home's Favorites / Achievements / Club and beside a game page's tab names are not
drawn while the focus is above the tabs (the hero, Home's row, the play bar); they fade in over 120 ms once the focus is
in the tabbed page (`tabRowExtrasCss`, `reveal`; `KEYS_FADE_MS`). The Library's tab row keeps them (the tabs are the
top of that page). Home's screen-one switcher (L1 HOME CONSOLES R1) is unchanged.

14. Home: at the top no L1 / R1 beside Favorites; scroll down into the tabs: they fade in. A game page: none beside the
    tab names until the focus reaches the tabs.


## Next build: the 2026-12-02 snapshots (113438 to 115118, 3.3.16 installed)

### N3 (Store theme on, the store still Valve's blue)

The probe in 113823 (home) and 113831 (an app page) shows every gate passed: the injector connected and attached to the
one store page (`scripts` 1, `last` "attached"), the guard in the page, `data-core-store` set, the style present,
`html.GamepadMode` there. The screenshots agree: the page is black and the prices crimson. What stayed blue is drawn by
classes no v1 rule names: v7's store menu and capsule panels (hashed classes, rgb(23, 36, 52) and rgb(21, 37, 53)), the
app page's tags, links and purchase rows (rgb(31, 51, 72) behind a translucent blue gradient). The guard now carries a
palette reader (`STORE_PALETTE` in `quick_settings/store_theme.py`): each element under `<body>` is read once from its
computed colours, 300 per pass, and marked: a navy or grey-blue fill or an all-blue gradient a gunmetal `panel`, a blue
fill `raised`, blue text steel, a blue rule gunmetal. A marked fill outside a purchase box lifts with the crimson bar on
focus (`data-core-store-lift`), and Valve's ring is hidden only while such an element holds the focus. Never read or
marked: a purchase button, a dropdown (the edition picker), a dialog or modal (the cart modal), a form field, an image;
green fills and art backgrounds stay Valve's. The store probe now also lists up to 80 painted elements (classes, rect,
computed background and text colour, image kind with art URLs elided, the theme's marks), so the next snapshot names
whatever still paints blue.

### K5 (Media): the focused tile's blue glow

113853: the tiles are no longer grey, but the focused tile sits in a blue glow (rgb(0, 49, 128) around it). The palette
reader reads each element once, and the glow and the REC badge appear only when a tile takes the focus, after it was
read. The focused tile and what it holds are read again the first time it holds the focus (`rereadFocused`), and shadows
and filters inside the focused tile are cleared. The snapshot's tile selector caught the top bar's avatar and the page's
wrappers (any Focusable holding an image), so no tile was recorded: it now takes the innermost focusable holding a
picture, outside the top bar.

### Toasts

Every snapshot of the day carries the same toast record, taken at 16:34:38: Decky's "Unsupported Installation!" pop-up,
toasted at startup before Core's toast filter was installed. It lives in Steam's toast window (`notificationtoasts`,
320 x 80); the card is 300 x 40 at (20, 20) in it, sliding in from the right (`translateX(300px)`). That card is now
hidden by its text, like its history row. Where Steam places the toast window on screen is not in the data (only its
size), so each document record now carries its screen position (`x`, `y`); one corner for every toast waits for that.

### Quick Access > Core cut at the left (114209)

The Quick Access window sits at x 1000 with 348 px on screen (300 px of content and the 48 px rail). Core's rows ran from
x 992 to 1300 while the Look header ended at 1288: Core's content was 24 px wider than the tab and shifted left.
`.ph-controls` was `width: 100%` with 12 px side padding in content-box sizing (324 px in a 300 px tab), and Steam's tab
scroller (overflow-x hidden) scrolls it sideways to show a focused row's right end. It is border-box now. None of the
snapshots recorded the open tab: Quick Access keeps every tab mounted, hidden with `display: none`, and their insides used
the whole node budget; hidden elements are now recorded without their inside.

### Quick Access > Core cut at the left, second pass (125405, 125412, 125447; 3.3.18)

3.3.17's border-box fix did not cure it. The snapshots split cleanly: cut with focus inside the open Look section (the Core
UI and Starfield switches, Save snapshot), whole with focus on Sound at the top (125434, 125536). In the PNGs the section
headers end at the tab's right edge while Look's switch and button rows run about 19 px (display) past it, and the same
amount is missing at the left of every line ("ore UI", "se Core Starfield"). Steam's dialog fields carry a negative
horizontal margin on both sides (so their focus highlight reaches past the row); Core's section-body rule zeroed the
left margin and both paddings but not the right margin, so every field row inside an open section was wider than the
tab, and with focus on one Steam scrolled the tab's scroller sideways to show its right end (`overflow-x: hidden` still
scrolls by script). Both margins are zero now. Backstops: Core's tab content clips sideways overflow (`overflow-x: clip`,
which, unlike hidden, has no scroll position, so nothing inside widens the scroller), and while the tab is shown its
scroller and the ancestors above it are held at `scrollLeft` 0 (`pinScrollLeft`, coreQamScroll.ts). The snapshot cannot
show this directly: it records boxes after Quick Access closes and no `scrollLeft`.

TV check: Quick Access > Core: open Look and move down through Core UI, the Starfield switch, Save snapshot and Re-import icon
pack: every line keeps its first letter; the switches end where the section headers end.

### Where notifications appear (Vonn's decision, 3.3.18)

Quick Access > Core > Look > **Notifications appear**: bottom right (the default), bottom centre, bottom left, top right,
top centre, top left. Steam's, Decky's and Core's pop-up toasts are all drawn in Steam's one toast window
(`notificationtoasts`, a BrowserView popup of Big Picture, 320 x 80 CSS px; 912 x 228 at 4K), so Core moves that window
(`coreToastPosition.ts`). Steam's own place is bottom right, flush with the right edge and 30 px above the bottom
(snapshot 20261202-125504: (1028, 648) on Big Picture's 1348 x 758 window; webhelper log: (2930, 1847) at 4K): that is the
default, and it is left to Steam. For any other place Core sets the window's bounds (BrowserView `SetBounds`, in Big
Picture's CSS px) and sets them again whenever Steam places the window anew for the next toast (checked every 250 ms):
top places 8 px under the top bar, bottom places above the footer's hints (never closer than Steam's 30 px), left and
right flush with the edge, the centres centred, always inside the window at any size. Back to bottom right, the bounds
Steam last used come back. The top bar and the footer are measured where Core finds them, else 56 and 41 px. Text in
Core's 12 languages (`coreToastPlaceLocale.ts`). Tests: `tests/coreToastPosition.test.mjs`.

TV check: Look > Notifications appear, each of the six: Save a snapshot (its toast) and a Jarvis or Core toast show in that
place, clear of the clock and the button hints; back to Bottom right, toasts where Steam had them. With Quick Access open,
note where the toast lands.

### The top bar's search (114445 to 114753)

The idle field is painted by Core's own rule and nothing else: the holder's computed background is `rgb(26, 29, 33)`
(Core's gunmetal, `search-field`), the screenshot reads (27, 29, 33), and no Steam class, inline style or other element
paints it. No snapshot holds the field with focus (no `gpfocus` on the input, no `gpfocuswithin` on the holder), so the
focused look was not seen in this set. The grey Vonn sees is the approved idle look (gunmetal at rest, raised `#3A4048`
with the crimson bar on focus); a different idle look (no fill on the black bar, say) is a design decision, open.

### Awesome Mix's tab (114003, 114014)

The empty area above the player is the tab's own title holder: a plain `<div>` 334 px tall (the tab's column splits its
705 px between it and the player's scroller). No Core rule sizes it; Core's title rules (`qam-title`) match Steam's
`Title` class, which this holder does not carry, so Core only recolours it (the palette marks). The fix is Awesome Mix's.

### Walkthrough in the in-game menu (Vonn's decision)

Steam's Guides page cannot hold a button the controller reaches, so "Walkthrough on YouTube" is a Steam menu row of its
own, right under the running game's row (the row that opens the game's Guides, Achievements and controls; Steam keys it by
the game's app id, snapshot 001454). It exists only while a game runs (`walkthroughMenuEntry`, coreMenuEntries.ts; the
registry's `after`). It is drawn by Steam's own menu item, so Core's menu focus applies (raised, crimson bar). Its route
(`/core/walkthrough`) is never a page: the in-game menu navigates in the game overlay's window ("SP Overlay: ..."), whose
router Decky's routes do not reach, so Core watches each Steam window's history (`coreWalkthroughMenu.ts`, installed
every second on Big Picture's and the overlay's windows): a navigation to that route opens the YouTube search for the
running game (Steam's display name; a non-Steam shortcut's platform suffix dropped, "Persona 4 (PS2)" searches "Persona
4") and steps back. The label is the Guides button's (every language Core ships). Not verified on the TV yet: that the
overlay's menu is the same menu component (the 3.3.15 snapshots say so for its item list) and that its navigation goes
through `history.pushState`.

### TV checklist (next build, 2026-12-02 snapshots)

1. Store theme on, the store's home: the menu bar and the capsules' info panels gunmetal, no navy; a focused capsule lifts
   with one crimson bar, no blue ring. Save a snapshot: `store.pages[0].painted` lists what still paints, with marks.
2. An app page: tags raised gunmetal with steel text, links steel, the purchase rows gunmetal; Add to Cart green, the
   edition dropdown Valve's; Add to Cart opens Valve's cart modal unchanged.
3. Media: focus a recording: no blue glow around it; the lift and the crimson bar. Save a snapshot: `media-tile` records
   are tiles, not the top bar.
4. Restart Steam with Decky: no "Unsupported Installation!" pop-up. Save a snapshot while a toast shows: `documents`
   carries `x` / `y` for the toast window.
5. Quick Access > Core > Look: every line starts with its first letter (Core UI, Use Core Starfield..., Writes how...);
   move down the switches: nothing slides sideways. Save a snapshot with the tab open: its rows are in `qam-content`.
6. In a game, press the Steam button: "Walkthrough on YouTube" right under the game's row; focus it: raised with the
   crimson bar; select it: a YouTube search for the game opens over it, and the menu is where it was. Outside a game the
   row is not there.

## 3.4.0: the UI Tour findings (TV, 3 December)

The first UI Tour on the 4K TV (`ui-tour-3.4.0-20261203-123134`, 57 pages) and the snapshots of that session. Fixed
in 3.4.1. Tests: `tests/coreUi340.test.mjs`. The pure decisions are in `src/coreEmptyStates.ts`; the
constants the sheet needs are repeated in `coreUiStyles.ts` (so the sheet imports nothing new) and a test keeps them
equal.

### 1. One top bar on every page

On Home the clock group sat at the right after the magnifier and the globe; on the Library (06-library.png), a game
page and Downloads it sat near the middle, before a full-width field reading "Search for games or profiles...". Two
causes: the date script's "Clock on the left" order (`[data-playhub-clock-left]{order:-2}`, `main.py`) was undone on
Home only (`home-pages`), and Steam draws its search as a full field on the Library and as an icon on Home. Now, while
Core UI is on (`search-field`, `topBarLayoutCss`):

- the clock group keeps Steam's own place at the right on every page (`order: 0`; the switch still works with Core UI
  off);
- the search field is its magnifier alone at the right end of its holder (`CORE_SEARCH_ICON_PX`, 40 px; the input is
  transparent but keeps a box, so the D-pad still reaches it) and opens to 320 px (`CORE_SEARCH_MAX_PX`) only while it
  holds the focus, over `CORE_SEARCH_OPEN_MS` (120 ms; none under reduced motion).

Bell: neither capture nor the Home snapshot holds a notification bell (Home: search, globe, clock, avatar; the Library:
clock, search, globe, avatar), and no Core rule hides one. The difference was the order and the open field, both fixed;
if a bell shows on one page and not another on the TV, a snapshot of each names its element.

### 2. Tab rows fit between L1 and R1

06-library.png: a wide gap after the L1 key, no R1, COMPLETED cut mid-word. The keys were drawn on Steam's tab
scroller (the element holding the tabs), so they scrolled with it, and the scroller itself grew past the screen; Steam's
two 24 px spacers sat inside it. Now (`tabRowExtrasCss`, every Core-styled tab row: the Library, Home's tabs, a game
page's tabs):

- L1 / R1 sit on the box around the scroller, outside it; the scroller may shrink (`min-width: 0`) and scrolls its tabs
  between the keys (no scroll bar); Steam's spacers are gone; a tab never wraps or shrinks (`white-space: nowrap`).
- The tabs tighten as they are added (`TAB_DENSITY`: 16 px side padding up to 5 tabs, 12 from 6, 9 from 8, 6 from 10;
  the icon gap 8, then 6), by count (`:nth-child(n + N of <tab>)`).
- When the tabs are still wider than the row, `coreUi.ts` (`markTabRows`) keeps the selected tab whole in view, moving
  the scroller as little as possible with 24 px of room beside it (`revealScrollLeft`), and hides any tab the edges
  would cut (`data-core-tab-clipped`, `clippedTabs`) until it is scrolled fully in.

### 3. Nothing is ever blank

- **(a) A tile with no art** (02-home-favorites.png, the first tile). Confirmed on the TV: **Nuvio HTPC**, a non-Steam
  shortcut with no artwork at all (Steam never fetches art for shortcuts). Every portrait, hero and logo URL failed and
  the tile kept only its gradient. Such a tile (Home's row and the Favorites tab; `tileShowsName`) is now Core's name
  tile: gunmetal, the game's name in steel (up to four lines), Core's ring mark faintly behind it (8%). Stremio's purple
  tile is its own art (a portrait with its logo), not a fallback: left as it is.
- **(b) A game page with no hero** (22-game-rom.png, Nuvio). `coreUi.ts` (`markGameHero`) reads Steam's header
  (`appheader.TopCapsule`): no image with a loaded picture (`heroHasArt`) and the game's covers are tried one at a time
  (the Favorites sources, `favoriteArt`): the first that loads is shown blurred (28 px) and dimmed (45%) in the hero's
  place (`data-core-hero="cover"`, `--core-hero-cover`); none loads: the header is black with the Starfield
  (`data-core-hero="stars"`, host `game-hero-stars`). Steam's broken images are not drawn; Steam's title (or logo) stays
  where Steam places a hero's logo, bottom left over the play bar. For Nuvio (no art at all) this is the Starfield.
- **(c) Downloads with nothing downloading** (29-downloads.png). Steam drew nothing at all, not even the top area the
  idle line (3.3.15 D1) goes into. Core now shows one message in the page's middle over its stars: Core's mark at half
  strength and "Nothing downloading" in Core's display face, 28 px, steel (`syncDownloadsEmpty`, the idle line's words,
  so all 12 languages). It goes as soon as Steam shows an item or its top area.

### 4. Low-resolution art is softened

05-home-consoles.png: the console art (Punch-Out!!) stretched across the 4K screen read pixelated. Home's full-screen
art (both pages) is measured once loaded: art stretched 2.4 times or more across the screen (`ART_SOFT.minScale`;
under 1600 px wide on the 4K TV) is drawn blurred (18 px) and dimmed (55%), scaled 1.06 so the blur has no edge
(`artNeedsSoftening`). Measured across, not by the cover scale: Steam's 1920 px and 3840 px heroes are always scaled to
fill the screen's height (the crop), and stay sharp.

### 5. Quick Access > Core

54-qam-core.png was taken with Core's tab scrolled to its end (the tour opens the tab where its focus was, on Run UI
Tour). The "empty strip" under the title is the bottom 16 px of the "+" row above CSS Loader (a ButtonItem of the
Shortcuts editor's list of plugins not on the rail, `QamShortcutsView.tsx`, AvailableRow), cut by the tab's scroller
at its top edge: its button ended 16 px below the scroller's top. Those rows stood 90 px apart for a 46 px button:
Steam's empty label row of a ButtonItem laid out "below", the field's paddings and a 10 px margin. Now:

- the rows are on Core's rhythm: no label row, no field padding, 4 px between rows (`data-ph-available-row`);
- while the tab is scrolled, its scroller fades its top 20 px out (`data-ph-scrolled`, `watchTopFade`, a mask), so a
  row passing under the title fades instead of standing as a strip. At the top of the tab nothing is masked.

### 6. UI Tour blind spots

- **(a) Game page tabs.** 16 and 20 (and 22 and 26) were byte-identical: switching a tab re-renders screen two, but
  the page stays on screen one (the hero). A game page's tab step now scrolls the tab row to the top of the window after
  the switch (`revealTabs`: `scrollIntoView`, never a focus or a click) and counts as reached only once the row is in
  the window's upper half (`tabsInView`); a tab whose content never comes into view fails ("page not reached") instead
  of capturing screen one again. The page's own step still captures screen one; Home's and the Library's tabs are not
  scrolled.
- **(b) The toast.** 57-toast.png showed Home: the step counted any toast element with a box as shown, including a card
  still sliding in from the right outside its 320 px window. Core's test toast now lasts 8 s (`TOAST_SHOWN_MS`), and the
  step is reached only once a toast card carrying the test toast's own text is wholly inside its window's viewport,
  visible (Chromium's `checkVisibility`: opacity, visibility, display) and its window shown (`toastShown`,
  `toastOnScreen`), in whichever BrowserView document holds it.

### TV checklist (3.4.0 UI Tour findings)

1. Home, the Library, a game page, Downloads, Settings: the clock, date and weather at the right, after the magnifier
   and the globe, the avatar last; no search field at rest. Focus the magnifier: the field opens to the left with the
   crimson underline; leave it: it closes.
2. The Library with all its tabs: L1 left of the first tab, R1 right of the last, no wide gap; with more tabs than fit,
   RB to COMPLETED: the row scrolls, COMPLETED whole, no tab cut at either edge.
3. Home: Nuvio HTPC's tile is gunmetal with its name and a faint Core mark. Open Nuvio: the Starfield behind its title,
   not a black page. A shortcut with a cover but no hero: the cover blurred behind the title.
4. Downloads with nothing queued: "Nothing downloading" with Core's mark in the middle, over the stars.
5. Home > Consoles on Punch-Out!!: the art soft and dim, not pixelated; a game with a Steam hero on Home stays sharp.
6. Quick Access > Core: scroll to the end: the "+" rows 4 px apart; no strip under the title (rows fade as they pass
   under it).
7. Run the UI Tour: each game page tab capture shows its tab's content (differs from the page's capture); the toast
   capture shows Core's test toast.

## 3.4.2: the 3.4.1 TV findings

### Home's tab row disappeared while scrolling the recently played row

Snapshot `core-ui-snapshot-20261203-153246` (Home, focus on Beat Saber): the tab row (Favorites, Achievements, Club,
L1/R1) was mounted, shown and in place (`display: flex`, 709 to 767 of a 758-high window), and none of its tabs was cut.
It was **covered**: it sits under the button-hint bar (717 to 758, z-index 7000), and that bar had turned solid black
(`data-core-ui-chrome="black"`). `chromeState` (`coreUiDom.ts`) decides the bar's look from what lies under it: game art
keeps it clear, a plain page makes it black. While Steam swaps Home's hero for the next game the hero is plain black for a
moment (the black hero in the same screenshot is that moment, Steam's own; Core draws nothing there), so the bar went
black over the tabs and came back clear when the next hero arrived: "randomly disappears and comes back". Earlier TV
snapshots on Home show the same bar clear (`131013`, `144910`) and black (`123406`).

Fixed in `coreUi.ts` (`tagChrome`) with two pure rules in `coreUiDom.ts`:

- `chromeOverTabs`: the hint bar over a tab row that is on screen stays clear: the tabs are never covered while they fit;
- `settleChrome`: the top bar and the hint bar turn black only after black has held for `CHROME_BLACK_HOLD_MS`
  (1.5 s); back to clear at once. A hero swap never flashes them black anywhere; a page that stays plain still turns
  them black.

The 3.4.1 rule that hides a tab cut by the row's edge was not involved. Tests: `tests/coreHomeTabRow342.test.mjs`
(40 focus moves with hero gaps up to 3 s never black the bar over the tabs).

### UI Tour

- **The toast** (3.4.1: still "timeout: page not reached"). The snapshot taken during the run shows Core's test toast in
  Steam's toast window (a BrowserView of its own, which the tour does read) at `opacity: 0`: Playhub Notifications
  replaces Steam's pop-ups with its own and hides Steam's card. The toast is shown, just not by Steam's card. The tour now
  also counts any other on-screen element carrying the toast's text in any window it reads (never Quick Access's
  notification history), and a toast it still cannot see is recorded as a **warning** with the screen captured: *toast
  not observable: Steam's pop-up is hidden (another notifications plugin shows it)*, or *... no pop-up window Core can
  read shows it*. Never a failure.
- **Results window:** Open folder and Close stood one above the other while focus moved sideways, so Down never reached
  Close. The buttons are one column, navigated as one column; B closes the window (Steam's `closeModal` when the modal
  has one, else the handle `showModal` returned).
- **Page titles:** Quick Access pages are titled by the tab's name (Quick Access: Core, Jarvis, Notifications, Decky),
  never its lower-case id.
- **After an update:** when Core's version changed since its plugin last started, one Core notification says *Core
  updated to 3.4.2. Run the UI Tour?* (12 languages); pressing it starts the tour. Once per version
  (`%APPDATA%\GamingMode\core-version-seen.json`); before 3.4.2 nothing was kept, so the newest tour folder's version
  stands in; a new install with no tour is not asked. Not while a tour runs or waits to be resumed. Code:
  `src/coreUpdatePrompt.ts`, `quick_settings/ui_tour.py` (`update_prompt`), installed with the tour's recovery check.

### Your plugins

Quick Access > Core > System has **Your plugins**: Core updates The Collector, Awesome Mix, Forge, Assemble and Armory
from their own releases ([PLUGIN-UPDATES.md](PLUGIN-UPDATES.md)).

### TV checklist (3.4.2)

1. Core offers the update to 3.4.2 itself; after it, one notification: *Core updated to 3.4.2. Run the UI Tour?*;
   pressing it starts the tour. Restart Gaming Mode: not offered again.
2. Home: move left and right along the recently played row, fast and slow, across games with and without a hero: the
   tab row (L1, Favorites, Achievements, Club, R1) never disappears; the button hints stay readable.
3. A plain page (Settings, Downloads with nothing queued): the top bar and the hint bar are black after a moment.
4. Run the UI Tour: the toast page is captured and is a warning ("toast not observable ...") or a normal page, never
   Failed; Quick Access pages read "Quick Access: Core", "Quick Access: Jarvis".
5. Tour results: Down moves from Open folder to Close; A on Close closes; B closes from anywhere in the window.

## 3.4.3: one system hub, one shape for Home, updates from the TV, the polish pass

### The Core Dashboard: one system hub

The Core Dashboard (`src/DashboardPage.tsx`) is Core's one full-screen system hub, console-style: the brand, the
section's name and the clock across the top; a **left column of sections**; the section's page on the right. Sections
(`src/dashboardSections.ts`), in order:

| Section | What it holds |
| --- | --- |
| Settings | Categories on the left of the page, the category's controls on the right: Sound, Display & performance, Power (Sleep, Restart, Shut down; Steam's update and channel cards; the device panel and the MSI charge limit, moved from System), Controller, Voice, Home Assistant, Look (Core UI, full panels, store theme, where pop-ups appear, the top bar's date, the Club tab and name). |
| Updates | Core's update and the owner's plugins ([UPDATES.md](UPDATES.md)). |
| Plugins | Your plugins ([PLUGIN-UPDATES.md](PLUGIN-UPDATES.md)). |
| Health | Core Health (`HealthSection`). |
| Apps | Today's programs and shortcuts launcher (unchanged). |
| Task manager | The open windows (the shortcut's page, unchanged), with the processes and Restart Decky below. |
| Usage | The usage history cards (CPU, GPU, memory, network, disks). |
| System | The general settings that were Quick Access > Core > System (Core's agent, Stream mode, swipe typing, update night, the Gaming / Desktop mode and default startup, the stores, Quick Access shortcuts), the UI Tour, Core Repair's *Restart Core's plugins* and *Replay the tour*, About (version and credits). |

Every control is the one Quick Access held, unchanged in behaviour and settings keys: `ControlCenter` builds each
category's body once (`bodies`) and the Dashboard shows one (`view="page"`, registered from `index.tsx` through
`registerDashboardPanes`, so `DashboardPage.tsx` imports no part of `index.tsx`). The Dashboard keeps everything it did:
opening over a running game (Steam's overlay portal), focus capture and restore, closing windows and processes,
launching and arranging shortcuts, Restart Decky.

**Navigation.** D-pad and stick reach everything (the column, then right into the page). **L1 / R1** move between
sections (wrapping). **B** goes back one level: a sheet closes; a setting returns to its category; a page returns to the
section column; on the column, B leaves the Dashboard. The Dashboard shortcut opens it at Task manager, as before;
Quick Access's **All settings** at Settings, **Health** at Health, the update notice at Updates
(`openDashboardAt`, `requestDashboardSection`; a Dashboard already open follows a new request).

### Quick Access > Core: the Quick panel

Quick Access > Core fits on one screen with no scrolling at 1080p and at 4K (`src/coreQuickPanel.ts`; Big Picture lays
Quick Access out at 1080 logical rows on both): status lines only when something needs attention (**Updates available:
...**, **Health: n need attention**), sound output and volume, the performance profile, **Controller layout** (Steam's
configurator for the running game, else Steam's controller settings), **Talk to Jarvis** (when Jarvis is on), Sleep /
Restart / Shut down, then **All settings** and **Health**. The tallest panel is 640 logical px against 960 available (row heights: Core's own 52 px rows and 44 px power buttons; the dropdown, slider and performance rows are estimates the TV check confirms).
While the first-run onboarding tour runs, the old section list stays (its anchors live there).

### Home and Consoles share one shape

The owner's decision: each page is a row at the top (screen one) and **two tabs** at the bottom (screen two). Home:
the recently played row; tabs **Favorites** and **Achievements**. Consoles: the console row; tabs **Recents** (the
focused console's recently played, 3.3.10's screen two) and **Club**. The Club left Home. Each page remembers its own
tab (`coreHomeTabs.ts` `tabsForPage`, `activeForPage`, `rememberPageTab`: Steam keeps one value for its Home tab row).
Screen two's top row is the tab row on both pages, so B or up from it returns to screen one as on Home.

### The Club: Play only when it can play

A on a pick (`club/ClubTab.tsx` `pickAction`): **Play** when installed; **Install** when it is in the library but not
installed (a Steam game: Steam's install dialog, `SteamClient.Installs.OpenInstallWizard`; a ROM: its game page, where
The Collector's Download is: The Collector offers no bridge to start a download); **Open** (the pick's page on the
club's own site, in Steam's browser) when it is not in the library. Never a launch of something that cannot start. A
ROM is installed when it is in The Collector's *Installed ROMs* collection (any of its names); without that collection
it counts as not installed. The chip says *In your library · Not installed* for the second case. With no club name,
the Standing card asks for it: a field (A opens Steam's on-screen keyboard) and Save. The Club's switch and name are
also in Settings > Look (there was no Quick Access > Core > Club: the old hint pointed nowhere).

### UI Tour (3.4.3)

- **Quick Access tabs not on Core's rail** (Friends, Settings, Performance, Help, Music on the 3.4.2 TV were each saved
  as the Jarvis page) are **Skipped** ("not on the rail"; a new status, no snapshot and no screenshot). A tab on the
  rail must land on its own page (`qamPageIs`: Core's tab shows the Quick panel, Jarvis's his tab, any other tab
  neither), else it is never reached and nothing is saved.
- **The ROM page's tabs** are captured again: screen two is revealed and the tab row waited for (5 s) before they are
  planned; if no row can be read, they are looked for by the Steam game's tab ids, else by name.
- **Home's and the Consoles page's tabs** are captured on screen two (revealed like a game page's).
- **Media and Downloads** are captured once their content or their empty state is drawn (no throbber, enough text or
  items; `SETTLE_CONTENT`).
- **The Core Dashboard**: every Settings category and every section, opened through Core's own opener. The Look step of
  Quick Access is gone (Look is a Settings category now).

### The polish pass

- **Steam's blue-grey panels** on a game page's tabs, Search and Settings: the palette reader (`markGamePalette`) now
  reads Search, Settings and a game's whole page (its floating *Scroll to top* pill included), and reads an element
  again when its classes change (it was read once, sometimes before Steam gave it its loaded classes).
- **One focus style**: in the Library, a focus wrapper around a capsule (the tile without portrait art on Sega showed
  a 1 px red box) draws nothing of its own; the capsule inside lifts and draws the crimson bar.
- **Plugin pages in Quick Access**: native checkboxes square, raised, crimson with a tick when on; range sliders
  crimson; a fill drawn as a gradient of Steam's blue is the accent; a plugin title's own buttons (Assemble's blank
  white square) raised with steel; panels square.
- **Names**: Quick Access's Decky heading reads **Plugins** (in the user's language; `renameDeckyTitle`). Settings >
  System's Updates line is one sentence: *Steam is up to date. Core looks after Steam's updates: Core Dashboard ›
  Settings › Power.*
- **Search**: Steam's *In library* badge leaves library results; the Store tab keeps it. The badge is found by its
  words in Core's 12 languages (no class key tells a library result from a store result), so on the All tab it goes
  from every result, store results included.
- **Media**: with nothing in it, *No screenshots yet: during a game, press the Steam button and R1 together to take
  one* (12 languages), shown after two empty passes, never over a page still loading.
- **Jarvis**: set up from the TV ([JARVIS.md](JARVIS.md)); his words never send anyone to the desktop.
- **Armory's "The SteamGridDB response could not be read."** is Armory's own text (`src/hooks/useSGDB.tsx`
  `apiRequest`): SteamGridDB answered with a body that is not JSON (an HTML error page: an outage, Cloudflare, a 5xx),
  so the parse failed and the raw sentence reached the toast. Core is not involved (it makes no SteamGridDB request and
  does not rewrite Armory's toasts). The fix belongs in Armory: read `res.status` first and say what to do, e.g.
  401/403 *SteamGridDB didn't accept your key. Enter a new one in Armory's settings.*; 429 *SteamGridDB is busy. Try
  again in a minute.*; 5xx or a body that is not JSON *SteamGridDB is having trouble right now. Try again in a few
  minutes.*; and keep the technical detail in Armory's log only.

### Tests

`tests/core343.test.mjs` (the notice, the update screen, the acceptance check, the hub's sections and navigation, every
old setting in a category, the Quick panel fitting at 1080p and 4K, Home and Consoles, the Club, the polish pieces,
Jarvis's setup), `tests/coreUiTour.test.mjs` (Skipped tabs, landed page, ROM tabs, screen two, Media and Downloads, the
Dashboard), `tests/test_ui_tour.py` (the Skipped status), and the earlier suites updated for the new structure.

### TV checklist (3.4.3)

1. Quick Access > Core: one screen, no scroll bar, at the TV's resolution; *All settings* opens the Core Dashboard at
   Settings > Sound; *Health* at Health. With an update waiting, its line is at the top.
2. Core Dashboard: the left column lists Settings, Updates, Plugins, Health, Apps, Task manager, Usage, System. L1/R1
   move between them; B from a setting goes to its category, then to the column, then out. Every setting that was in
   Quick Access is in a category or on System, and changing it behaves as before.
3. The Dashboard shortcut over a game still opens Task manager over the game; leaving returns focus to the game.
4. Home: the recently played row, then tabs Favorites and Achievements (no Club). Consoles (R1): the console row, then
   tabs Recents and Club; each page keeps its own tab when switching pages.
5. Club: an installed pick says Play and plays; a Steam game not installed says Install and opens Steam's install
   dialog; a ROM not installed opens its page (The Collector's Download); a pick not in the library opens its club page.
   With no name set, the Standing card takes the name with the on-screen keyboard.
6. UI Tour: Friends, Settings, Performance, Help and Music (when hidden) are *Skipped: not on the rail*; the ROM page's
   Activity, Your stuff, Community and Game info are captured; Home's and Consoles' tabs show their content; Media and
   Downloads are not blank; every Dashboard section is captured.
7. A game page's Activity / Your Stuff / Community / Game Info, Search and Settings: no Steam blue-grey panels, the
   *Scroll to top* pill in Core's button style. Library > Sega: the tile without art lifts with the crimson bar.
8. Quick Access: the Decky tab is headed *Plugins*; plugin pages' checkboxes and sliders are Core's; Assemble's header
   button is not a white square. Settings > System > Updates reads as one sentence.
9. Search: library results without *In library*; Store results keep it. Media with no screenshots: the hint.
10. Jarvis with no token: a field, typed with the on-screen keyboard, Save; the setup text goes once connected.

## Notifications and the launch screen (3.4.5, folded-in plugins)

Playhub Notifications 1.3.1 and Launch Curtain 3.0.0 (both LoZazaMastro, MIT; notices in
`Source/GamingModeDeckyPlugin/THIRD-PARTY-NOTICES.md`, credit on the Dashboard's About) are part of Core now.

- **Notifications** (Core Dashboard > Settings > Notifications; `coreNotify.ts`, `coreNotifyTypes.ts`,
  `quick_settings/core_notifications.py`, `helper/core_toast.ps1`): Steam's toasts are taken at
  `NotificationStore.BShowToast` (fail-open) and drawn by a hidden, click-through, never-activated WPF window in Core's
  look (square gunmetal card, 3 px crimson accent, platinum title), over games too. Per-category durations (2-12 s) and
  on/off, six places, Steam's own sounds (or none), and the volume on screen in Core's look
  (`helper/core_volume_overlay.ps1`, only while Windows' shell is not running, as upstream). The seven platform themes
  and their sounds are not carried.
- **Launch screen** (Settings > Look > Launch screen; `coreLaunchScreen.ts`, `quick_settings/core_launch_screen.py`):
  drawn in Big Picture from Steam's GameAction start to the game taking the foreground (plus the exit delay); game hero
  and logo from Steam's library art, Core's emblem, a running crimson line, the launch steps; B closes; it steps aside
  when Steam asks something, and a 75 s fail-open. Not carried: Classic mode, Soundbites, per-game art editing and the
  asset downloaders (PlayStation Store scraping, iiDB, IGDB, AlphaCoders, SteamGridDB with a user key).
- **Settings carried over once** from each plugin's own settings JSON (`homebrew\data\<plugin>\`, then
  `homebrew\settings\<plugin>\`), only the known keys; Launch Curtain's SteamGridDB key is never copied.
- **Standing down** (`coreFoldRuntime.ts`): while the standalone plugin is loaded (Decky's list, not disabled) or its
  hook is on Steam's store, Core's version stays off and its settings page says so. When it is gone from Decky's list,
  whatever it left in Steam's page (its toast hook, its launch listeners) is released and Core's version takes over.
- **Put away** (agent `PluginRetirement.cs`, `FoldedPluginRetirement`): `playhub-notifications` and `launch-curtain`
  (or a folder whose plugin.json says "Playhub Notifications" / "Launch Curtain") join Health's Renamed plugins row and
  its moves (automatically before Core starts Decky, or with the row's one button), once Core's carry-over marker
  `settings\<Core>\.core-notifications-migration.json` / `.core-launch-screen-migration.json` says `done` or `none`.
  Same for Assemble's old `Discord` and `playhub-discord`. Moved to `homebrew\plugins-removed`, never deleted; settings
  and data stay. LoZazaMastro's Weather is never touched (Core's top bar reads it).

## 3.4.6: the UI half (QUEUE-3.4.6.md items 1-7, 8, 9, 14-17, 19-21)

- **The Dashboard steps aside (21, 8).** `.ph-dashboard` stays at z-index 6500 over Steam's page, but while one of
  Steam's own layers is on screen in its window (`.ModalPosition`, `.GenericConfirmDialog`, Big Picture's context menu
  from Core's class maps, the marked power menu) it drops to 0 and comes back when the last one closes
  (`src/dashboardLayers.ts`: a MutationObserver on the Dashboard's document, plus a `:has()` rule for confirm dialogs).
  A plugin install's confirmation, the power menu and Core's own text-entry modals open over it. The Steam menu and
  Quick Access are popup windows and were never under it.
- **Notifications (1).** Core's toast window is placed again in physical pixels inside the primary screen's work area
  after it is shown (`core_toast.ps1` `Place-Toast`), so a DPI mismatch can no longer push it past the right edge; with
  Quick Access (right) or the Steam menu (left) open on its side it moves to the middle of that edge (`avoid`, from
  `MenuStore.GetOpenSideMenu`). Routine outcomes ("Library up to date", "No changes", "Nothing new") never toast, from
  Decky's toaster (`coreToastFilter.ts isRoutineToast`) or through Core's hook (`coreNotify.ts routineNotice`).
- **Usage (2)** is a wrapping grid of equal tiles; Task manager keeps its scrolling row.
- **Media (3).** The crimson line was game-palette's focus edge on an element Core read but left unpainted (the page's
  full-height wrapper takes Steam's focus): on Media nothing but the tiles shows focus.
- **Downloads (4).** With a queue or finished downloads below, the idle top area is Core's empty screen in small (the
  emblem, "Nothing downloading" in the display face, then the next item or "Games you install or update show up here.").
- **Checkboxes (5).** Steam's `.DialogCheckbox` (Settings' 24-hour clock, The Collector's Skip Preview) is raised, 4 px,
  crimson with a white tick when on, a ring on focus; the rule no longer waits for a class map.
- **UI Tour (6).** A ROM's page has The Collector's own tab row (`.romm-tab-bar`): the tour scrolls the page down to
  screen two until it is drawn and reads the row from the page (`coreUiTour.ts collectorTabModel`).
- **What's new (7)** scrolls with up and down while there is more text that way; the focus leaves only at its ends.
- **Check again (9)** always asks with force (Core) and refresh (plugins); the agent's own limits are the sys half.
- **Windows and drivers (14)**: gunmetal panel with Core's edge, crimson primary, Core's lift and underline on focus.
- **Corners (14b).** One set of tokens (`CORE_RADII` in `corePalette.ts` and `coreUiStyles.ts`, equal by test): panels
  and cards 8 px (the float token), buttons, rows and tabs 9 px, covers and tiles 10 px, toasts 12 px, checkboxes 4 px,
  toggles pills; square only for the edge-anchored side panels, top bar and footer. The crimson edge is a 3 px bar with
  rounded ends 6 px inside the left edge (background layers, `edgeBarLayers` / `coreEdgeBarCss`), the tiles' bottom bars
  sit inside the corner with rounded ends, and focus rings follow the corner 2 px off it. The Collector's game view
  contract (`CORE_GAME_VIEW_STYLE`) carries the same radii.
- **Library density (14c).** Covers fill Steam's slots (`CORE_LIBRARY_CAPSULE_SCALE` 1, was 0.84: about 19% larger), so
  the gutters between covers and rows are Steam's own; the stars still show in every gutter and margin.
- **Home Assistant's stepper (15)** buttons size to their word. **Home (16):** while the focus is in screen two, the
  area above the L1/R1 row is solid black up to the top. **Jarvis (17):** "Not set up yet: open Setup below." and the
  screen helper's line inside Setup, above its key field.
- **Updates during a job (19).** A button that cannot act stays focusable, dimmed and inert (`coreButtons.ts`), so the
  D-pad always reaches the Core card, Install all and Check again.
- **Quick Access > Core (20).** The column's bottom padding is gone and, while the Quick panel fits in Steam's scroller,
  the scroller is held at its top (`coreQamScroll.ts holdTopWhileFits`); a panel taller than the screen still scrolls.
- Follow-ups: Look's Launch screen, Club and Weather sections open; a refused AMD install for a pending restart offers
  no Try again; the Steam menu's logo and the Quick Access tab icon are the generated emblem; Settings > Look > Boot
  sound (`localStorage["core.ui.boot-sound"]`, on by default).

TV checks: a plugin install confirmation and the power menu over the Dashboard (and whether Steam's top bar shows over
the lowered Dashboard while they are open); a toast with Quick Access open and at 4K; the Usage grid with two disks;
Media's left edge; Downloads idle with and without a queue; the 24-hour clock box; the ROM tab captures in the UI Tour;
What's new scrolling; the corners everywhere (rows, cards, toasts, the inset bar's ends); the Library's density and
rows visible; Favorites / Achievements above the tab row; Quick Access > Core past the volume slider.

  and data stay. 3.4.6: LoZazaMastro's Weather too (`weather`, or plugin.json "Weather"), once Core's own weather has
  its place (`.core-weather-migration.json`; see Weather below).

## Weather (3.4.6, built into Core)

Core's top bar temperature and the screensaver's weather line came from LoZazaMastro's Weather plugin
(`window.__deckyWeatherTopbarState`). Core reads the weather itself now (`quick_settings/core_weather.py`):

- **Source.** Open-Meteo (free, no key): `api.open-meteo.com/v1/forecast` (current temperature, weather code, day or
  night, today's high and low, in the chosen unit) and its geocoding search for a city. Nothing about the user is sent
  but the place's coordinates (or the city typed) and the unit; a generic client name.
- **Cached, offline-tolerant.** Read every 15 minutes (5 after a failure) from the plugin's 15-second top bar loop; the
  reading is kept in `settings\<Core>\core-weather-cache.json` and shown for up to three hours without a connection, then
  the top bar shows no weather (never an error).
- **Carried over once** from the Weather plugin's own settings file only (`homebrew\settings\<its folder>\minimal-weather.json`,
  folder `weather`, `Weather`, `Weather-Project` or any folder whose plugin.json says "Weather"): `location` (a city is
  looked up once; coordinates as they are), `units` (imperial = °F) and `topbar_enabled`. Its default place nobody chose
  (Milano, `location_set` false) is not carried. Without a carried unit: °F for a US locale, else °C.
- **Marker and put away.** `settings\<Core>\.core-weather-migration.json` says `done` once Core has the place, `none`
  when there was nothing to carry; not written while a carried city still waits to be looked up (offline), so the Weather
  plugin stays until then. Then the agent puts its folder away with the other folded plugins (above).
- **Top bar.** `_topbar_date_script` gets `coreWeather` (Core decides: it has a place, or the setting is off) and
  `weather` (`kind`, `temp` "44°", `high`, `low`); Core's icon set and "H 51 L 38" as before. Before Core has a place,
  the Weather plugin's reading as in 3.4.5.
- **Screensaver.** `sync_circles_screensaver` replaces the frontend's weather fields with Core's reading once Core
  decides (temperature and the weather symbol).
- **Setting.** Core Dashboard > Settings > Look > **Weather** (`src/CoreWeatherSettings.tsx`, words in
  `src/coreWeatherLocale.ts`, 12 languages): Weather in the top bar on or off, °F or °C, the place (typed with Steam's
  on-screen keyboard, **Search**, then one of up to six places found). A failed search is one sentence with **Try again**.
  Callables: `core_weather_state(locale)`, `core_weather_search(query, locale)`, `core_weather_save(patch)`.

TV checks (Windows only):

1. With the Weather plugin installed and its place set: after the plugin restart, the top bar shows the same
   temperature in Core's icon set, with H and L; Settings > Look > Weather shows the carried place and unit.
2. On the next plugin restart (or Health's Renamed plugins button) the Weather plugin's folder is in
   `homebrew\plugins-removed`; the top bar keeps the temperature.
3. Search "Brooklyn" with the on-screen keyboard: several places; pick one; the line says the weather follows it and the
   top bar changes within 15 seconds. °C/°F switches the top bar within 15 seconds.
4. Screensaver: the weather line shows Core's temperature and symbol.
5. Unplug the network: the top bar keeps the last temperature; a search says *Core couldn't reach the weather service.
   Try again.*

## 3.4.8: the UI half (QUEUE-3.4.8.md and design-3.4.8-gemini-spec.md)

Pinned by `tests/core348ui.test.mjs`.

- **Steam menu (18, spec 1).** The CORE by Eternal lockup in the menu's 80 px band (`CORE_MENU_LOCKUP`: the family lock,
  a tracked CORE, "by Eternal" under it as the menu's `::after`) and a right-edge hairline (white at 6%).
- **Power menu (58).** A Starfield host again (`CORE_UI_HOSTS` "power-menu", alone), 6 px above and below, 40 px rows,
  an 18 px inset (`CORE_POWER_MENU_SPACING`).
- **Quick Access rail (59, spec 2).** No divider beside the rail. The open or focused tab's fill is an inset `::before`
  (`CORE_QAM_TAB_FILL_INSET_PX`), so its rounded corners never meet the screen's edge.
- **Jarvis (60, 32, spec 3).** The Jarvis emblem (`FAMILY_EMBLEMS.jarvis.alone`) is the rail icon and sits before the
  panel's name. "Open full page" is now "Full page", and the three buttons stay on one line.
- **Toasts (12).** The text starts 13 px after the crimson bar (`CORE_TOAST_TEXT_LEFT_PX`), with 12 px above and below.
- **Notifications (62, 30).** Steam's own look for every entry, Core's included. Core only colours the unread dot.
  Decky's own time on Core's entries (`.DeckyGamepadUIQAMToast` Timestamp) is hidden.
- **Plugins list (65).** Decky's Quick Access rows for CSS Loader, TabMaster and Weather are marked
  (`coreLabels.ts markManagedPluginRows`) and hidden. Decky's settings and its saved hidden list are never touched.
- **Downloads (8).** When there is nothing to show, Steam draws no Downloads page. On the Downloads route with no page
  and no item, Core's empty screen now mounts on the route container (`syncDownloadsRouteEmpty`, after two passes).
- **Media (57).** Media's empty state (and the one above) is drawn at z-index 1 and hidden while the Steam menu or
  Quick Access is open.
- **Covers (21, 44).** Home's tiles and Library covers lift and wear Core's rounded crimson ring (`focusRingShadow`).
  The bar inside the art is gone.
- **Home (22, 23, 38, 39, 40, 41, 42).**
  - Achievement bars are 8 px pills on a visible track.
  - The Club's name field has a border, Save beside it, and is never clipped.
  - Home's L1/R1 row is hidden while Home's page sits at its top: `data-core-home-tabs="hidden"`, set from Home's
    scroll and never from focus. It fades in on the way to screen two.
  - Tab names show hover and focus on a plate of their own.
  - Home's key glyphs use the tab rows' small radius.
- **Library tab row (43).** The density step is now written by the runtime on the scroller, from the number of
  distinct tab names (`TAB_DENSITY_ATTRIBUTE`). Before, the stylesheet counted tab elements.
- **Game pages (10, 25, 26, 27, 45-50, 52).**
  - A hero that is only box art (ratio under 1.25) shows as the blurred cover backdrop.
  - A masked black band sits behind Play and the stats.
  - Play / Install has a platinum focus ring. Nothing around Play or the icons clips.
  - Cards are 18 x 22 px inside, on one radius, and clip their children.
  - The Game info cover is inset and rounded.
  - Nothing inside The Collector's cards has a square box.
  - A ROM tab shows one marker (white name, crimson underline) for the stick and for L1/R1.
  - Search and a game page scrolled to its tabs fade out under the footer.
- **Settings (29).** The current page carries the crimson bar, whichever way Steam marks it.
- **Screensaver.** The date line copies only `.core-clock-date`, never the weather Core puts in the same badge.
- **Not done in Core.** 28 ("1 players") and 51 (icons in the Game info list) are The Collector's markup
  (`GameInfoTab.tsx`). 16: no mask was added; `data-core-home-tabs` is a reliable screen-one test if one is wanted later.

TV checks: the Steam menu lockup and hairline; the power menu over its stars; the rail hover with no clipping; Jarvis's
mark; the toast spacing; Notifications looking like Steam's with one time each; the Quick Access plugin list without
CSS Loader, TabMaster and Weather; empty Downloads; Media's empty text with the Steam menu open; the ring on Home and
Library covers (not cut at the grid's edges); Home's L1/R1 row appearing only on the way down; scrolling the Library's
tabs past All Games; Super Punch-Out!!'s page; Play / Install on both pages; the screensaver's date line.

## 3.4.9: what the 3.4.8 tour showed did not reach the screen (QUEUE-3.4.9.md)

Judged from the 3.4.8 UI Tour images (`ui-tour-3.4.8-20261205-052305`), not from the stylesheet's text.

- **Steam menu lockup (N7, tour 36).** Steam centres the menu's rows in the column; the band (`::before`, in flow) moved
  down with them while 3.4.8's absolute `::after` ("by Eternal") stayed at the menu's top. "by Eternal" is now a
  background layer of the band (`CORE_MENU_MAKER_ART`), so lock, CORE and maker are one box.
- **Quick Access > Core (N8, tour 52).** One title: Steam's, the plain name (`CoreTitle`, no emblem, Steam's title style);
  the header row holds Settings, Power and the alert count only. The overlay segments now outrank Core's row rule
  (`qamRowCss`, four classes and an element, had kept them gunmetal and the active one never crimson) and size to their
  words (flex, no ellipsis: no "Compa..."). The output picker uses the panel's 15 px.
- **Dashboard fade (N6, tour 54-67).** The bottom mask only on a box that scrolls and has more below
  (`data-ph-more-below`, `moreBelow`).
- **What's new (N1).** At Big Picture's scale the notes' real end can sit over a pixel short of
  scrollHeight - clientHeight, so every Down asked for a scroll that could not happen. 2 px edge; a press that finds the
  notes where the last press left them lets the focus go (`notesStalled`); instant scroll.
- **Installing-plugin bar (N2).** Steam's blue fills inside Steam's dialogs are marked accent (`markBlueFills`,
  `DIALOG_ROOTS`); nothing else in a dialog is read.
- **UI Tour (N5).** Settings > Notifications (3.4.5) was never a tour page; it is now. Core's notifications draw toasts in
  Core's own window (seen in tour 31, not in any document), so the toast page is captured 1.2 s after the toast is sent
  (`toastDrawnByCore`, `CORE_TOAST_CAPTURE_MS`) instead of after the 6 s wait for a Steam card.
- **Assemble on the rail.** Rail shortcuts are saved by Decky name; Eternal-Assemble went from "Discord" to "Assemble",
  so the saved shortcut matched nothing. A saved name now finds the loaded plugin of the same Eternal family
  (`resolveSelectedPlugin`; exact names win). The Steam tabs 39-43 "not on the rail" are the user's own hidden tabs
  (Customize Quick Access, `steam:<id>`), skipped since 3.4.3: not new and not Core's doing.
- **Home.** L1 / R1 beside HOME / CONSOLES wait for `data-core-home-tabs` (Home scrolled). The Club's pick cards keep
  their art height and grow to hold their text (tour 06: the chip was cut).
- **ROM tabs (tour 24, 27, 28).** 3.4.8's underline was an inset shadow on the rounded tab, so it bent at the corners, on
  top of The Collector's own short bar. The Collector's bar is the one marker; Core keeps the name white.

TV checks: the lockup in one piece; Quick Access > Core with one "Core" and a crimson overlay segment, "Compact" whole;
a short Settings page with no fade; What's new releasing the focus at its end; a plugin install's bar crimson; the tour's
Notifications and Toast pages; Assemble back on the rail; Home's top without L1 / R1; the Club's chips whole.

## 3.4.10: the open items (QUEUE-3.4.10.md, open-items job)

Judged from the 3.4.9 tour images and DOM captures (`tour349/dom`). Pinned by `tests/core3410open.test.mjs`.

- **Library tab row (6).** `markTabRows` read overflow from the scroller's `scrollWidth`, which also counts the last
  tab's name plate (10 px outside its text, wider than the 6 px padding at density 10). With all ten tabs fitting,
  picking COMPLETED made the row "overflow": it was scrolled by the bleed, ALL GAMES was cut at the left edge and
  hidden, and nothing scrolled it back. Overflow now comes from the tabs' own boxes (`tabsOverflow`); a row that fits
  is put back at scroll 0; the scroller jumps (no smooth scroll). `diagnostics.tabRows` keeps the last 24 row states.
- **Dashboard list (29).** The Dashboard is `position: fixed` inside Steam's transformed route, so it behaves as
  absolute: scrolling a deep row into view scrolled Steam's boxes and the Dashboard itself, which nothing undid.
  Any left-column row now resets them (`unscrollDashboard`).
- **Play / Install (8).** The label is Steam's element with its own 16 px / 500; it now takes the button's type, and
  Install's glyph is no longer at Steam's 50% opacity.
- **Cards (11).** Selectable boxes inside a game page card take the control radius. Forge 1.22.2: panes, buttons and
  chips on Core's radius tokens; its ROM card fills The Collector's slot (13), which Core leaves clear.
- **Club (5).** A title cut at two lines ends in an ellipsis.
- **Diagnostics for the next tour.** The snapshot records scroll metrics (`sc`) and Core's attribute values (`dv`) on
  every node and ancestor, the Dashboard and Media's empty state as surfaces, surfaces matched with no size
  (`missedSurfaces`), and focus probes (`probes`: Home/Library/game tab, the open ROM tab, Play, an icon, a card drawn
  focused for one synchronous read, with the first clipping ancestor). New tour pages: `media-steam-menu` and
  `library-tabs-toggle`.

TV checks: switch Retro / Completed repeatedly: the row stays still, ALL GAMES never disappears; scroll a Dashboard
page down, go back to the list: the list is whole at the top; Play and Install in bold 18 px with a solid glyph; the ROM
page's Mods card one rounded card (with Forge 1.22.2); Activity's update entries rounded.

## 3.4.11: what the 3.4.10 tour still showed (QUEUE-3.4.10.md, "3.4.11")

Judged from the 3.4.10 tour images and DOM captures (`tour3410/dom`). Pinned by `tests/core3411.test.mjs`.

- **Controller twice in Steam Settings (33).** 3.4.10 matched only the last part of a page's route or its identifier;
  Steam's Controller page answered to neither (the snapshot records no routes, so its real name is unknown). A page now
  answers to a category by any fixed part of its route or link, its identifier, and last by its exact title when that
  equals Core's title for the category (in the user's language or English): the duplicate the user sees.
  `coreSettingsMergeModel.ts` `pageKeys`, `matchesPage`; names always win over titles. The Core UI snapshot now carries
  `settingsMerge.pages` (title, route, identifier, link, keys, which category joined it and how), so the next tour shows
  Steam's real route.
- **TabMaster (66).** TabMaster reads Steam's list at `ret2.props.children.props.pages` and looks for the page routed
  `/settings/home` (its `SettingsPatch.tsx`). Core's error boundary stood exactly there with no `pages` prop. It now
  carries the merged list (Steam's page objects unchanged). Health counts plugin errors over 6 hours, so lines logged
  before the update stay until they age out.
- **One surface (33, 56-63, 70).** Every Steam field in a Core settings page drew a lighter box (#22252C) inside the
  page's card, and Voice's button, Discord line and Stream mode's line drew gunmetal boxes; the Voice section was inset
  twice. On a page (`.ph-controls-page`) no field has a fill unless focused (the standard's row), Core's information
  rows are clear and set like Steam's rows (16 px label, 14 px value), sections are not inset again, headings sit on the
  rows' edge. Focus is unchanged.
- **Quick Access > Core audio card (54).** 3.5's `.qsDropdownField [class*="Field"]` padding matched the field row and
  every part inside it (label row, label, children box), so 8 + 6 px stacked several times. Every part now has none; the
  field rows have 8 px over the label, 6 px between label and control, 4 px under.
- **TV pairing from the TV (66).** Health's TV "Not paired" fix is the button Pair the TV (`tv:pair`, handled in the
  plugin; the agent's `HealthFix` maps `tv.not-paired` to it). Settings > Power's TV line shows Paired / Not paired, the
  TV's power settings (TV control, on with Core, off when Core sleeps, Core's input: `tvEnabled`, `tvTurnOn`,
  `tvTurnOff`, `tvInput` in `/core/tv-settings`) and Pair the TV. Pairing is the desktop app's own (`TvController.PairAsync`)
  in two steps (`MarkIIIHost.TvPairing.cs`, `TvPairFromTv.cs`): `/tv/find` keeps a saved address, or saves the LG TV the
  network answers with (SSDP), or replaces a saved address the network no longer answers at when exactly one other LG TV
  answers; then Core says "Accept the prompt on your TV with its remote." and `/tv/pair-here` pairs (the TV shows its own
  prompt, up to a minute) and saves the MAC address the pairing read when none is saved. One sentence for the outcome, in
  Steam's dialog (`CoreTvPair.tsx`). Stream mode still blocks the prompt.
- **System (70, queue 33).** The Startup tiles are one-line buttons on a page; the System card's trailing paddings
  (page view 24 px, Quick settings 18 px, the last section's) are gone, so Advanced moves up out of the footer's fade.
- **Media (30).** With no screenshots the page's wrapper takes the focus; 3.4.10's row form (fill and bar as background
  layers) made the whole page grey with a crimson bar, because Media's exemption cleared only shadows. A wrapper Core
  read that holds no art draws no focus on Media.
- **Jarvis (55).** Status, label, hints and buttons on one left edge.
- **Open.** Search results (34/35, also 3.4.9): an empty gunmetal box under each capsule and the focused result drawn as
  a row; needs a Search DOM capture before changing. Task manager's "Running now" card is mostly empty (the panel fills
  the page by design).

TV checks: Settings shows one Controller row (and the snapshot's `settingsMerge.pages` names Steam's Controller route);
Settings > Voice and the Dashboard's settings pages show rows straight on the card, no inner boxes, focus still the grey
row with the crimson bar; Quick Access > Core's audio card is compact (label, picker, volume, no empty bands); Health
with the TV unpaired: Pair the TV opens Steam's dialog, the TV shows its prompt, accepting it says "The TV is paired."
and the TV row turns green; Settings > Power shows the TV settings and Pair the TV; TabMaster's error is gone from
Health after 6 hours; System fits Advanced above the footer; Media with no screenshots shows no grey panel.

## 3.4.12 polish: what the 3.4.11 tour still showed (no version bump)

Judged from the 3.4.11 tour images and DOM captures (`tour3411`). Pinned by `tests/core3412.test.mjs`.

- **Search results are art tiles (34/35, open since 3.4.9).** Steam's result card is taller than its wide capsule; the
  space under the capsule held the "In library" line Core hides (3.4.3 F), and the card was painted gunmetal, so every
  result showed an empty box, and focus drew the row form (grey fill, the bar at the card's bottom left; in the tour
  the pointer's hover drew it). The card is now clear and takes no focus look; the capsule
  (`searchresults.ResultTemplateImage`) is the tile: rounded, the standard's ring and the covers' lift on focus. A name or
  line Steam writes under the capsule (`Title`, `Description`) is shown in Core's type (15 px steel, white with focus;
  13 px hint). The badge marker hides the badge's parent only when the badge is all the text it holds, so a game name
  beside it can never go with it. Suggestions stay list rows. An art-less tile loses Steam's blue inner layer. The
  captures held no result node (the page's tree ran out of nodes first): the snapshot now records `search-result` tiles
  (the first 4 and the focused one), so the next tour shows Steam's real structure under the capsule.
- **System (70).** 3.4.11's trailing-space rule used `[class*="PanelSection"]` in the Dashboard's sheet, which was never
  passed through Steam's class map: on this client every class is hashed, so it matched nothing and the ~70 px stayed.
  The Dashboard sheet now goes through `coreClassSelectors` (as ControlCenter's does), and the System card's last
  section, row and field also end it by structure. The Startup tiles were Steam's light grey buttons (rgb(59, 60, 64),
  beside the focus grey), so one read as focused: at rest both are Core's raised fill; the mode Core is in is marked by
  a crimson tick at the right (`.on`, `aria-pressed`); focus is the line underneath. About under the footer is the
  page's scroll with the bottom fade (unchanged).
- **Game page footer (19).** Scrolled to its tabs, a Steam game page kept the top bar (the scroll stays just under the
  bar's hide line), so the footer band (3.4.8, tied to the hidden bar) never came and the Activity feed ran under the
  hints ("MENU" over an update's icon). `data-core-page-scrolled` (the page scroller past 30% of the window,
  `pageScrolledPast`) gives a game page the Library's footer band.
- **Settings pages (56, 58, 61, 62).** Sleep after streaming's "10 min" row and Home Assistant's Server row were still
  boxes inside the card in a 13 px bold title: on a page they are rows like the others (clear, 16 px label, 14 px value).
  Update night, TV power, Notifications' "How long they stay" and Sound's licence line started 12 px left of the rows:
  they now share the rows' edge.

- **Toast place (71).** Core's toasts were bottom centre because Settings > Notifications said "Bottom centre" (tour
  62): the value carried over from the standalone notifications plugin (3.4.5 fold), which is that plugin's default,
  not a choice made in Core. A carried-over `bottom-center` now gives way to Core's default, bottom right
  (`core_notifications.py`, `STANDALONE_DEFAULT_POSITION`); a place picked in Core is kept (`position_chosen`), and so
  is any other carried-over place. Steam's own toast placement (`coreToastPosition.ts`) is unchanged.
- **Jarvis mark (55).** Checked, unchanged: the Quick Access header (`JarvisMark`, 28 px) and the rail tab
  (`JarvisOrbIcon` in `CoreRailIcon`) both draw `FAMILY_EMBLEMS.jarvis.alone`. The tour's pixels match
  `brand/marks/2.5d/jarvis-alone.svg` rendered at the same size (white bezel, five cyan bars, the centre one brightest);
  at 24-28 px the bars blur into what reads as a "sparkle".

- **Second pass (Vonn's decisions and the rest of the review).** A crimson left bar means focus only: Health's attention
  cards are tinted crimson (no bar), Usage's detail strip has none. Library: the grid starts 16 px lower (`--core-library-top`,
  Steam's own top padding read once plus `LIBRARY_TOP_CLEAR_PX`), so a lifted, ringed first-row cover clears the tab row's
  fade. Consoles Recents runs to the screen's edge. The closed search field shows its end magnifier on every page (Steam
  showed the start one off Home). A scrolled game page backs the top bar (the hero's bottom edge showed as a strip) and the
  footer. Steam's fill-less text buttons on game pages (Game Info's Store Page row) take the raised plate. Steam Settings'
  list starts on the page title's line. Save Core UI snapshot and Re-import icon pack moved from Look to System > Advanced
  (Diagnostics). Health's page has no HEALTH heading. Task manager's list is as tall as its rows and four cards fit. Quick
  Access > Core's audio picker is a raised box; a two-line toggle row is taller. Jarvis's Setup button is in sentence case.
  The tour waits for a Media tile or the empty state. The focus probes outrank Core's transitions (they had read a
  transition's first frame), skip pages under the Steam menu or Quick Access, and skip hidden elements.
- **Not done.** Store pages keep Steam's white focus outline: Core reaches the store only through the Store theme's DevTools
  injector (off until its TV checklist), and its own CSS still uses the pre-3.4.10 focus (inset underline, lift). The
  "Scroll to top" pill: no capture of it yet. Consoles' GTA cover: the art itself carries its border (the tile is 2:3).

TV checks: Search shows capsules with no box under them, a focused result has the crimson ring and lifts (no grey
fill); the snapshot's `search-result` entries show what Steam puts under the capsule. System ends right under Default
startup, Advanced and About move up; the current mode's tile carries a crimson tick and is not grey; a focused tile is
grey with the line underneath. A Steam game page scrolled to Activity: the hints sit on a black band. Settings > Power
and Home Assistant: "10 min" and Server rows straight on the card; Update night and TV power on the rows' left edge.

### Sleep sequence (3.4.8, "TO BE CONTINUED")

Spec: `docs/eternal/brand/gemini-sleep-sequence-2026-12-05.txt` (Gemini, approved by Vonn "if it works"): Crimson Homage
style, Cinematic pace. Code: `coreSleepPlayer.ts`; tests: `tests/coreSleepPlayer.test.mjs`, `tests/powerMenuPatch.test.mjs`.

- **What plays.** One canvas over Big Picture (`#core-sleep-sequence`, the top z-index, pure black): 240 seeded stars
  (seed 23, about 5 % crimson) slowing down, cinema bars closing in, "T [Core] BE / CONTINUED" in Core Display (Rajdhani
  SemiBold, `coreFonts.ts`) stretched tall, crimson gradients with a dark outline, a glow and a top rim. The Core emblem
  (`FAMILY_EMBLEMS.core.hero`, unchanged) is the O. It breathes and turns slowly over a crimson glow, with one shockwave
  ring as it stamps in. The words fade from 2.80 s, then a white collapse line with a crimson dot closes to black
  (3.47-3.85 s). On the pure black frame (3.85 s) Core calls Steam's own suspend.
- **Where.** Steam's power menu Sleep (`installPowerMenuPatch`'s `onSleep`, which receives Steam's own suspend) and
  Quick Access > Core's Sleep button (`ControlCenter.tsx`, `sleepAction`). The header's Power button opens Steam's power
  menu, so the power menu wiring covers it. Quick Access and the Steam menu are closed first: they are windows above
  Big Picture and would hide the sequence.
- **Core UI off:** Steam's plain sleep, unchanged (the power menu is not trimmed, and the button calls `SuspendPC`).
- **Reduced motion:** a 0.65 s fade in and out with still stars, no shockwave and no collapse line.
- **Safety, before the look.**
  - Sleep always happens. No Big Picture document, no 2D canvas, Core Display failing to load, or any drawing error
    calls Steam's suspend at once. A watchdog calls it 1.5 s after the sequence should have ended.
  - Suspend is called once. One sequence at a time, and after a suspend call further Sleep requests are ignored for
    5 s of wall-clock time. A real sleep moves the clock on, so after a wake Sleep works at once.
  - No stuck black screen. The black overlay stays 600 ms after the suspend call, so Steam's UI does not flash back
    before Windows sleeps. It also goes on Steam's resume-from-suspend event, when the window gets focus or visibility
    back after losing it, on plugin unload, and on a hard timeout.
  - Input is swallowed while the overlay is up: keys, controller buttons and pointer, in Big Picture and in the window
    Sleep was pressed in. B does not navigate Steam underneath.
  - A button press does not cancel. Sleep was chosen, and a cancel would be one more path that leaves the PC awake.
    Plugin unload during the sequence also still suspends.

TV checks (sleep): Sleep from the power menu (Steam menu > Power) and from Quick Access > Core plays the whole sequence
once, then the PC sleeps. Check the emblem sits as the O in "TO BE" and the words are crisp in Core Display, not a
fallback font. Mash A and B during it: one sleep, nothing moves underneath. Waking shows Core's wake beat, never a black
screen. Turn Core UI off: Steam's plain sleep. With Windows' "Animation effects" off (reduced motion): the short fade.
Watch for a flash of Steam's UI between the sequence and the screen going dark: if seen, the 600 ms hold
(`SLEEP_HOLD_MS`) needs to be longer. The QAM and Steam buttons are Steam's own and are not swallowed: pressing one
during the 3.85 s may open its menu over the sequence. Sleep still happens.

## 3.4.14: Gemini's review of the 3.4.13 tour

Pinned by `tests/core3414.test.mjs`.

- **Toast over the footer's hints (71).** A bottom toast in Core's toast window (`core_toast.ps1`) now clears the footer
  band: 44 of the TV's 758 CSS px, as a share of the screen's height (`$footerShare`), so in physical pixels it holds at
  any resolution (about 125 px at 4K), on top of the 24 px margin; the side margins are unchanged. Steam's toast window,
  when Core places it (`toastBounds`), keeps `EDGE_GAP` (8 px) above the measured footer. Note: Core moving Steam's toast
  window is still off (`TOAST_POSITION_READY`), and no stylesheet can move that window; while Core draws toasts itself
  (`coreDrawsToasts`), Steam's window shows none, so the toast window is what the TV shows.
- **Health: two plugin rows that disagreed (66).** "Plugins: TabMaster is reporting errors (8 in 6 h)" comes from the
  agent's `decky-plugins` row (plugin log errors, `DeckyPluginLogs`); "Plugin problems: None recorded" from its
  `plugin-failures` row (the loader's `gauntlet-failures.json`: plugins that did not load). Different facts, one topic.
  Health has one voice for plugins now (`pluginRowShown`, healthReport.ts): the loader's row is drawn only when it has a
  failure to name; with nothing recorded it is not drawn beside a Plugins row (shown alone if the agent sends no Plugins
  row). The test walks every combination and locale: a Plugins row needing attention is never followed by "None recorded",
  and a plugin that failed to load is always shown.
- **Jarvis at 24 to 28 px (55).** The emblem alone (the voice core in its bezel) read as a sparkle orb. Below 32 px
  (`GLYPH_BELOW_PX`) Jarvis draws its glyph: the heart's flat bars, unchanged, filling 88% of the box, the centre bar
  brightest, no bezel. Generated by `gen-core-marks.mjs` (`glyphSvg`, `FAMILY_GLYPHS`, `marks/2.5d/jarvis-glyph.svg`),
  drawn by `SmallFamilyMark` (coreMarks.tsx) in the Quick Access rail tab and the Jarvis panel header. Brand rule:
  `docs/eternal/brand/README.md`, "Jarvis at small sizes".

TV checks: a test toast bottom right sits clear above OPTIONS / SELECT / BACK. Health with TabMaster's errors: one
crimson Plugins card, no "Plugin problems: None recorded" row. Quick Access rail and Jarvis header: five cyan bars.

## 3.4.13 polish: what the 3.4.13 tour and the results photo showed (no version bump)

Judged from the 3.4.13 tour images (`tour3413`) and Vonn's photo of the results dialog on the TV. Pinned by
`tests/core3413polish.test.mjs`.

- **UI Tour results (photo).** The results sat inside Steam's dialog frame (the `steam-dialogs` rule painted
  `.ModalPosition_Content .DialogContent` gunmetal with a raised edge around Core's black box), the list was a fixed
  52vh so the buttons ran out of the frame, and the chips were solid fills. A dialog Core draws itself now carries
  `data-core-own-dialog` (`CORE_OWN_DIALOG_ATTRIBUTE`; the results and the restart prompt): Steam's frame around it is
  cleared (no plate, no padding) and `steam-dialogs` skips it. The box is black with the Starfield, a gunmetal edge and
  the panel radius, Core's type (display face for the title, 15 px rows), never taller than the window (the list takes
  what is left and scrolls). Chips use Core's status colours tinted and outlined (unchanged green, changed amber, new
  steel, failed crimson text, skipped hint); a zero count is dimmed, so "Failed 0" is not an alarm. Rows are gunmetal
  at rest with the control radius and take the row form; buttons are raised with the line underneath on focus.
- **Tabs (04, 06, 07).** The grey plate on a tab that was neither focused nor open (All Games beside Installed's line,
  Club beside Recents', Recents beside Club's) was the UI Tour's own focus probe: it adds `gpfocus` to the first
  non-open tab for one synchronous read, and removing the class and the transitions-off sheet together made the next
  style pass run the label's 120 ms fill transition from the focused look, which the agent's screenshot (taken right
  after the snapshot) caught at its first frame: the grey without the line (a background image does not transition).
  The probe now computes the rest look while transitions are still off (`settleProbe`), then removes the sheet. Also,
  the plate is focus only (`.gpfocus`, `:focus-visible`), never `:hover`: Big Picture keeps a hidden pointer where it
  was left and `:hover` follows it. The rule on every tab row that uses `libraryTabCss` (Home, Consoles, Library, Search,
  game pages; ROM tabs were already focus only): open = white name + crimson line; focused = plate + its line; both =
  the plate and its one line; neither = nothing.
- **Consoles, screen one cut (04, 06).** The page could not scroll until screen two started at the top: the shortfall
  equalled the tab content's height difference (Recents about 190 px short, Club about 35), so `home-layers`'
  `min-height: 100vh` was not reaching the scroller. `screenTwoGoal` (coreUi.ts) gives screen two the scroller's height
  at run time when the page is too short, before Core scrolls to it (focus moving down, and the tour's `revealTabs`).
  A page left resting with screen one's row under the top bar's band is moved after 1 s of quiet (`homeSnapTarget`):
  screen two to the top, or, where it cannot get there, back until the row is whole below the band.
- **Search (35).** Rows of 81 CSS px capsules stood about 60 px apart (Library: about 41). The result card and its row
  are now only as tall as what they show; rows are `SEARCH_ROW_GAP_PX` (40) apart, 12 px of it above each row for the
  focused tile's lift and ring. Built from the class map alone (no capture held a result node): if Steam positions rows
  in JavaScript (a virtualised grid), this does not move them, and capture 35's `search-result` entries must say so.
- **Task manager (68).** The window rail grew to fill what the shorter list left and centred its cards in it. Now the
  cards sit at the top, as tall as they are (the focused one 44% of the rail), and Running now follows under them and
  takes the rest. Core's own window (process `Playhub`) draws Core's emblem instead of its exe icon (a small mark in a
  dark box), at the same size and scale as the other apps' icons (`isCoreProcess`).
- **Toast (71).** A crimson left bar means focus only. The toast's accent is a 2 px crimson line along its top edge, 16
  px clear of each corner, in Core's toast window (`core_toast.ps1`) and on Steam's toast (`toastTopEdgeLayers`).
- **Core check.** It runs only once the PC has been idle for 5 minutes (no controller, keyboard or mouse input, no game,
  Big Picture on screen, no UI Tour), first looked at 90 s after the plugin starts; Vonn ran the tour at once, and the
  check logged only to Steam's console, never to agent.log. The scheduler now writes `[PLUGIN] [Core check] ...` lines to
  agent.log: scheduled, owed (or not owed), deferred (once per reason: "controller used 20 s ago", "a UI Tour or a
  check is running"), starting, and the outcome. The run's step lines go there too. Also fixed: the agent's
  `inputIdleSeconds: null` (Windows gave no last-input time) read as 0 s and kept the check waiting for ever.

TV checks: the results dialog black with the Starfield, no blue-grey frame, both buttons inside it. Library, Consoles,
Search tabs: only the open tab's line, no plate without focus. Consoles with Recents or Club: no screen-one tiles under
the top bar. Search rows closer. Task manager: no band above the cards, Core's card shows the emblem. Toast: a thin
crimson top edge, no left bar. agent.log: a `[Core check] scheduled` line about 0 s and an `owed`/`deferred` line about
90 s after Core starts.

## One focus standard (3.4.10)

Vonn: "Hover inconsistencies, they are different across the entire UI. The way the power menu looks should be the
standard and that design pattern should be used throughout. Black starfield background with crimson bar and gray
highlights on hover." And, for what cannot take a left bar: "a crimson line underneath."

### The standard (`src/coreFocus.ts`)

One module, pure and import-free, used by Steam's sheet (`coreUiStyles.ts`: `FOCUS_ROW`, `FOCUS_UNDER`,
`FOCUS_PRIMARY`, `FOCUS_TILE`, `FOCUS_ROW_LIFTED`) and by Core's own pages (`corePalette.ts` re-exports it as
`coreFocus(kind, options)`). Nothing else writes a focus or hover look.

| Token | Value | Where it comes from |
| --- | --- | --- |
| `fill` | `#4B545D` | the power menu's focused row as the TV shows it: rgb(75, 84, 93) in the 3.4.9 tour's `37-power-menu.jpg` (a capture of Big Picture's frame, not a photo) |
| `liftedFill` | `#2A2F36` | what Core writes inside Steam's context menus (the power menu included): Steam brightens a focused context-menu item itself, about 1.75x (the same frame shows `#2A2F36` as `#4B545D` and the bar as about `#FF567D`), so writing the target there would land far lighter |
| `bar` | `#E0314A` | Core crimson |
| `text` | `#FFFFFF` | |
| `edge` (row) | 3 px wide, 6 px in from the left edge, 8 px clear of top and bottom, rounded ends | the power menu's bar (`CORE_EDGE_BAR`, unchanged) |
| `line` (under) | 3 px tall, 4 px up from the bottom, 10 px clear of each corner, rounded ends | new: background layers, so a rounded corner never bends it (3.4.9's inset-shadow underline bent at the corners) |
| `ring` (tile) | 2 px black gap, then 3 px crimson, following the element's radius | the 3.4.8 cover ring (`CORE_FOCUS_RING`, unchanged) |

The three forms:

- **row**: list-like items (menu rows, settings rows, toggle and slider rows, list buttons, cards in a list): the grey
  fill, the crimson bar on the left inside the radius, white text. Nothing else: no ring, no lift, no scale, no glow,
  no underline, no inset shadow (the form clears `outline`, `transform`, `translate`, `scale`, `filter`, `animation`,
  `text-shadow`).
- **under**: what cannot take a left bar: horizontal tabs, segmented controls, buttons in a row, the top bar's items,
  text fields, cards in a horizontal row (Home's Achievements and Club). The grey fill and the crimson line along the
  bottom, inside the corners. A crimson (primary) button keeps its crimson fill and takes a white line
  (`FOCUS_PRIMARY`; Play, Restart now, the Updates page's primary buttons).
  - Tabs, why under and not a left bar: a bar at a tab's left edge reads as a divider between neighbours in a row, and
    every tab row already marks the open tab with a short line under its name; the grey plate with the line
    underneath is the same marker turned into the power menu's language. On a focused tab the short open-tab marker is
    hidden, so a focused open tab shows one line, not two.
- **tile**: art (covers, collection tiles, app icons, window previews, Media's tiles, Core Home's tiles): the rounded
  crimson ring (Vonn's 3.4.8 decision, queue 44, kept: it does not contradict the standard, and a fill or bar would sit
  on the art). Art keeps its lift where it had one (Home's row, the Library, Favorites, Core's collection page).

### Surfaces: before and after

| Surface | Before (3.4.9) | After (3.4.10) |
| --- | --- | --- |
| Power menu | raised `#2A2F36` + bar (Steam lifts it to `#4B545D`) | the reference: `FOCUS_ROW_LIFTED`, unchanged on screen |
| Context menus (game menu, Options) | gunmetal `#1A1D21` + bar | the power menu's row (`FOCUS_ROW_LIFTED`) |
| Steam menu | raised + bar | row |
| Quick Access rail | raised plate | row plate (grey, bar on its left) |
| Quick Access rows (Decky's list, every ButtonItem) | raised + bar | row |
| Quick Access plugin title buttons | `#3A4048` + inset underline | under |
| Quick Access > Core: rows, section titles, toggles | raised + bar | row |
| Quick Access > Core: Settings / Power / alerts icons | raised + crimson ring | under |
| Quick Access > Core: overlay segments | steel ring | under |
| Quick Access > Core: Sleep / Restart / Turn off | raised + bar | under |
| Quick Access: Lossless profiles rows / dropdowns | raised + bar / inset ring | row / under |
| Quick Access: arrange buttons (Customize) | inset 3 px edge + lift | under |
| Jarvis tab turns | 2 px outline | row |
| Steam Settings: left list | raised + bar | row (the open page keeps gunmetal + bar as its selection marker) |
| Steam Settings: dialog field rows, Decky's settings rows | gunmetal / raised + bar | row |
| Steam Settings, Decky settings, fallback pages, Steam's dialogs: buttons, dropdowns, inputs | raised + left bar | under |
| Steam Settings: Core's merged group links | raised + bar | row |
| Downloads: items / page buttons | raised + bar | row / under |
| In-game menu rows; overlay toolbar; configurator rows | gunmetal or raised + bar | row |
| Configurator's Controller settings button | `#3A4048` + inset underline | under |
| On-screen keyboard keys | raised + inset underline | under |
| Search field (top bar, Search page) | `#3A4048` + inset underline + 240 px strip | under (the strip is gone) |
| Search results | raised + bar | row |
| Top bar items | `brightness(1.12)` | under |
| Avatar | crimson ring + brighter picture | crimson ring only (its tile form) |
| Library / Home / game page / Search tab rows | gunmetal plate + 28 px tone underline | under plate; tone marker not drawn on a focused tab |
| ROM tabs (The Collector) | white name, no fill (The Collector's bar marks the open tab) | the grey plate; The Collector's own bar is the line (one marker, 3.4.9) |
| Game page Play (Steam and ROM) | lift + white inset underline, or platinum ring | primary: crimson fill, white line underneath, no lift, no ring |
| Play bar icons, cloud | gunmetal + lift | under |
| Game sections, info cards, palette panels, ROM cards | raised + bar, or 2 px outline | row |
| Game page palette buttons (Game info row, Scroll to top) | `#3A4048` + inset underline | under |
| Any other element Core read on a game page | inset 3 px edge | row |
| How long to beat card | raised + lift | row |
| Library covers (also wrapped capsules) | ring + lift | tile + lift (same look, from the builder) |
| Collection tiles | 3 px outline ring | tile ring (box-shadow; the tone bar gives way while focused) |
| Media tiles | lift + 4 px crimson bar inside the art | tile ring + lift |
| Core Home tiles (row, two-up) | ring + lift | unchanged (the ring was already `focusRingShadow`, now the builder's) |
| Favorites / Core collection page tiles | lift, no ring / 3 px outline | tile ring + lift |
| Home > Achievements cards and strip | raised + lift + bottom bar + shadow | under |
| Home > Club cards and boxes; name field; Save | raised + lift + bottom bar + shadow; crimson border; inset | under |
| Dashboard: sections, settings categories, system actions | raised + bar | row |
| Dashboard: header tabs | scale + ring | under |
| Dashboard: quick tiles, Usage cards | lift + scale + ring | row |
| Dashboard: process and device rows | raised + inset 4 px edge (+ slide) | row |
| Dashboard: app tiles; window previews | lift + scale + ring; frame ring + lift + grow | tile ring; tile ring on the frame (the card still grows, its size, not a highlight) |
| Dashboard: confirm buttons, Restart Decky, background toggle | ring or inset underline | under; a danger button primary (white line) |
| Updates: Core card buttons / primary / notes | inset underline + lift / white inset / bar | under / primary / row |
| Updates: Windows and drivers rows and buttons | row fill + inset underline + lift | the button alone (under; primary white line); the row is no longer filled around it |
| Health cards and rows, Stream, Typing, Controls rows | 2 px outline | row |
| Voice buttons (muted: crimson) | 2 px outline | under (muted: primary) |
| Automations rows | ring | row |
| Plugins rows / buttons | raised + bar / ring | row / under |
| UI Tour panel rows / buttons | inset 3 px edge / `#3A4048` + inset underline + lift | row / under |
| Plugin Store: filters, section links | outline ring, inset ring | under |
| Plugin Store: rows, reader | inset ring | row |
| Plugin Store: featured slide, hero, media | inset ring or outline | tile ring |
| On this day cards and quote | crimson outline | row |
| First-run guide buttons | white outline | under |
| Restart prompt (new) | | black + Starfield; buttons under, Restart now primary |

### Backgrounds

Every full-screen Core surface is the black Starfield, cards about 90% gunmetal over it: the Dashboard (black, `CoreStars`,
cards at `DASH_CARD_OPACITY` 0.9), Steam Settings (the settings hosts black with the Starfield), the power menu (black,
the `power-menu` Starfield host), Core's About dialog (was `#0B0710` night: now black with `CoreStars` and a gunmetal
edge) and the restart prompt (black with `CoreStars`).

### What could not be unified, and why

- **Steam's confirmation dialogs** (`ConfirmModal`, also the ones Core opens: Health's confirmations, the TV settings
  entry) are Steam's `GenericConfirmDialog`, which Core cannot tell apart from Steam's own: their panel stays gunmetal
  (`steam-dialogs`); their buttons follow the standard (under).
- **Context menus** carry `#2A2F36` in the sheet, not `#4B545D`: Steam's own focus lift makes it the standard's grey on
  screen (measured on the power menu). A TV check confirms the game menu matches.
- **Steam's capsules on Home** keep Steam's own focus growth (3.3.10: no ring there; Home's capsules are drawn at 0.8
  inside their slots for it).
- **Checkboxes and Steam's native switches** keep the ring: a 22 px box has no room for a plate and a line.
- **The avatar** keeps its own ring turning crimson (round art).
- **The Collector, Awesome Mix, Armory** draw their own pages. Core styles none of their focus except what its sheet
  reaches (ROM tabs and cards above). The game view contract (`CORE_GAME_VIEW_STYLE`, version 2) now carries the
  standard as `focus` (fill, bar, text, row, under, tile) and its `panel`, `card` and `button` focus values follow it
  (cards: no lift, no bottom bar, the left bar); The Collector needs a follow-up to read them.
- **Toasts** take no focus.

### Tests

`tests/coreFocus3410.test.mjs`: the values (and that the older tokens and the game view contract equal them); the three
forms' declarations; the whole sheet built from every fixture map, where every rule with a focus or hover state of its
own may have no inset-shadow edge, no outline, no transform or scale, no filter, only the standard's fills (`#2A2F36`
only inside context menus), only the standard's ring, and a lift only beside the ring; and a scan of every source file
(except `coreFocus.ts` and the sheet, checked above) for focus rules that do not come from the builder and carry an inset
edge or underline, an outline, a crimson border, a `translateY`, a scale, a brightness filter or a fill of their own.

## Restart to finish (3.4.10)

Vonn (the AMD driver had just finished; `status.json` said `restart: true`, and only a line on the Updates page said
so): "That should be a prompt in the middle of the screen after a driver update."

- **What.** A centred Core dialog in Big Picture (`CoreRestartPrompt.tsx`): black with the Starfield, a gunmetal edge,
  the panel radius; the title "Restart to finish"; one sentence naming what was installed ("Restart the PC to finish
  installing AMD Software: Adrenalin Edition 26.11.2." / "... Windows security update (November 2026) and 2 more.");
  Restart now (crimson), Tonight, Later in a row, with the focus standard's line underneath. Core's 12 languages.
- **Default focus: Later.** The prompt opens over whatever the user was doing; an A press meant for the page underneath
  must never restart the PC (a download, a stream, unsaved work would go). Later costs nothing (the Updates page still
  offers the restart); Restart now is two presses away (Left, Left, A). B is Later.
- **Buttons.** Restart now and Tonight go through the agent's own restart endpoint (`core_windows_updates_restart`):
  now (the agent still waits for a game to end), tonight (update night's 5:00 restart). Later restarts nothing. A
  failed call keeps the dialog with one line ("That didn't work. Try again.").
- **When.** From plugin load (`startRestartPrompt` in `index.tsx`), so wherever the user is. It reads the agent's
  Windows updates state (`core_windows_updates`): every 4 s while a job runs, 5 s while a finished job waits for a game,
  30 s otherwise. A job asks when it finished needing a restart: the agent's `restart` stage, a job that finished (or
  failed after installing something) while Windows waits for a restart, or a graphics driver rollback that needs one
  (`coreRestartPolicy.ts`, `restartJobKey`).
- **Once per job.** The job's key (the agent's new `job.at`, when the job ended; a shape key from an older agent) is
  stored in Big Picture's localStorage (`core.restartPrompt.answered`) when the user answers, and when the restart was
  already chosen on the Updates page (Restart now or Tonight): a reload of Steam's interface does not ask again. Later
  lasts until the next install (a new key) or the next boot (after a restart nothing needs one).
- **Never during a game.** Neither while Steam runs a game (`SteamUIStore.MainRunningAppID`) nor while the agent sees
  one (`gameRunning`): it waits and shows when the game ends.
- **The agent (3.4.10).** `GET /windows/updates/state` adds `job.at` and `job.installedItems` (kind, category, title,
  month, provider, version, source of each installed item, as the list showed it when the job started:
  `MarkIIIHost._wuJobItems`; the list is checked again after a job, so it no longer holds them). Without them (an older
  agent) the prompt names what it saw the job install while it ran, else the kind ("the graphics driver", "a driver
  update", "Windows updates").
- **Tests.** `tests/coreRestartPrompt3410.test.mjs`.

### TV checklist (3.4.10)

1. The power menu looks as in 3.4.9 (it is the reference). A game's context menu (Options on a game) shows the same grey
   row and crimson bar as the power menu.
2. The Steam menu, Quick Access (rail and rows), Steam Settings, Downloads, Search results, Core's Dashboard (sections,
   categories, tiles, process rows) and Quick Access > Core: the focused row is the power menu's grey with the crimson
   bar on the left, no underline, ring or lift. Compare the grey with the power menu side by side (it should match; if
   Steam's own focus lightens a surface further, take a capture).
3. Tabs (Home, Library, a game page, Search, the Dashboard's header), buttons in a row (Updates, Settings' buttons, a
   dialog's buttons, Quick Access > Core's header icons and overlay segments), the top bar's items and the search
   field: the grey plate with a crimson line underneath, inside the corners, never bent at a rounded corner. A focused
   open tab shows one line.
4. Play (Steam and ROM): crimson, a white line underneath, no lift. The play bar's icons: grey with the crimson line.
5. Covers, collection tiles, Media's tiles, app icons and window previews: the rounded crimson ring (covers still lift).
6. Home > Achievements and the Club: a focused card is grey with the crimson line underneath, no lift or shadow.
7. Core's About dialog: black with stars.
8. Restart prompt: install a driver that needs a restart (or AMD's) from the Updates page, then leave the page: the
   dialog appears in the middle of the screen when the install ends, Later focused. B closes it; it does not come back
   after a Steam UI reload; the Updates page still offers Restart now. Install something else that needs a restart: it
   asks again. Start a game before the install ends: no dialog during the game; it appears when the game ends. Tonight
   sets update night's restart (the Updates page says "Restarts tonight at 5:00"). Restart now restarts the PC.

## 3.4.15: Vonn's photo feedback (QUEUE-3.4.15.md)

The focus standard (`src/coreFocus.ts`) after Vonn's rule "always choose the position that looks best":

- **Row** (wide, text-led rows only): the grey `#4B545D` fill and the crimson bar inside the left edge. Steam's field
  row reserves the bar's gutter at rest (`ROW_GUTTER_PX`, 16 px), so text never sits under the bar. A control inside a
  focused row (switch, checkbox, button, dropdown) draws no ring or outline.
- **Under** (everything compact: tabs, Quick Access rail icons, icon buttons, small buttons, segments, top-bar items):
  the grey fill and a short crimson line, 28 x 3 px, centred, 4 px up inside the box (`CORE_FOCUS.line`).
- **Tile** (art): no ring, no lift. The same 28 x 3 px line inside the bottom of the art, drawn by the tile's `::after`
  (`focusMarkDeclarations`, `coreFocusMark`), with a 1 px black keyline so it reads on bright art. Iconed collection
  tiles take the line as background layers (their pseudo-elements hold the icon and the name).
- **Tab rows**: the open tab's marker is the focus line itself, in the same place, so a focused open tab shows one line.
  Library, Home, Consoles, game pages (Steam and ROM), the Quick Access rail and Core's segmented controls follow it.
- **The crimson left bar only means focus**: the page you are on (Dashboard column, Steam Settings' list) is white text.
- **No large boxes (item 18, option B)**: game page sections, info cards, Steam Settings rows, palette panels, Health,
  Updates, Plugins, the Dashboard's containers and Quick Access cards have no gunmetal fill. Items sit on the Starfield
  under small grey caps. A container never takes focus styling (`:not(:has(.Focusable))`, no `gpfocuswithin`). Small
  inputs keep a translucent fill (`FIELD_FILL`).
- **Quick Access palette reader**: plugin-owned parts (class names of the plugin's own naming, `isPluginOwnedClass`) are
  skipped; a read element's focus follows its shape (`data-core-pal-shape="compact"`: the line underneath).
- **Full-bleed backdrops (items 9, 30)**: `coreBackdrop.ts` measures how far a page's box sits inside the viewport and
  moves its backdrop layers out by that much (`FULL_BLEED_CSS`). Backdrop layers carry `data-core-backdrop`.
- **UI Tour checks** (`coreUiChecks.ts`, `checks` in every tour snapshot, a failed check is the page's warning):
  `backdrop`, `barText`, `childRing`, `tabMarkers`, `coverClip`, `wideFocus`. New probes: `settings-row`,
  `library-cover`.

TV checks: a focused settings row's text starts right of the bar, and its switch has no ring. Every tab row shows one
short line inside the focused/open tab. Covers show the short line, never a ring, and the first Library row is never cut
at the top. The Activity tab's feed never lights up as a whole. Home's art reaches the top edge. The power menu has
stars across the whole screen. The Quick Access rail's focused icon shows the line underneath.

## 3.4.16: the 3.4.15 tour's findings and the owner's rules of 6 Dec (QUEUE-3.4.15.md T1-T5, G1-G9)

- **One marker per tab row (G1)**: focus moving along a tab row opens that tab through the tabbed page's own setter
  (`src/coreTabFollow.ts`, `tabToOpen`, 90 ms after the focus rests; never a click), and after L1 / R1 (or a UI Tour
  switch) the focus moves onto the open tab (`focusOpenTab`). The plate and the line are therefore always the same tab.
  The `tabMarkers` check counts the plate as a marker (`tabRowVerdict`: exactly one tab marked, no tab with two lines).
- **Primary buttons (G2)**: gunmetal at rest (`#2A2F36`), crimson only while focused with the short white line
  (`coreFocus.ts` `CORE_PRIMARY`, `primaryRestDeclarations`, `primaryFocusDeclarations`, `corePrimaryCss` for Core's own
  pages). Play / Install on Steam's and The Collector's pages, `.core-primary` on Core's pages and Steam's accent buttons
  (`data-core-pal="accent"` on a button). Under Big Picture's parked pointer (`:hover`) a primary keeps its rest fill.
- **Toggles (G7)**: every toggle is Steam's own ToggleField; one rule (`toggles`) recolours it with `CORE_TOGGLE`
  (on: crimson track, white knob; off: `#2A2F36` track, platinum knob) and writes colours only (no size, radius,
  transform), with no ring on the toggle itself. Core's retired pills (`.ph-switch`, `.ph-quick-toggle`) are gone. The
  `toggles` check reads every toggle on a page: Steam's class, Core's on / off colours, one size (wider than tall).
- **Starfield (G6)**: every star canvas is backed at `devicePixelRatio` (`coreStarfield.ts` `prepareSurface`,
  `backingScale`; capped at `STARFIELD_MAX_BACKING` pixels for very tall page canvases) and drawn in CSS pixels under a
  transform, re-measured on every paint. Core UI's host canvases and `CoreStars` both use it. Search's results
  (`searchresults.GamepadSearch`) are a Starfield host. The `stars` check samples four points per page
  (`elementsFromPoint`): a star canvas in the stack passes, art passes, an opaque near-black fill fails.
- **Home screen two (T2)**: screen one's row fades out while it is scrolled up past the top
  (`CORE_HOME_ONE_OFF_ATTRIBUTE` on `<html>`). The `backdrop` check measures a layer at its page's scroll 0
  (`scrollOffset`, `backdropRect`; fixed layers as they are); `coverClip` ignores a cover that is scrolled out of view or
  faded, and a part hidden by a scrolling box only counts where the box cannot scroll further (`clipSides`).
- **Library (T3, T4)**: the tab marker is crimson only (the family-tone dashes were Core's own `--core-tone` markers);
  a focused cover loses Steam's focus scale; cover badges are read in any corner (`isCoverBadgeRect`).
- **Game pages (T5)**: the footer's black band is always on (`data-core-page="game"`).
- **Quick Access > Core (G3)**: every main-panel row is `QUICK_ROW_PX` (44 px), toggle hints are not drawn (kept for
  screen readers), gaps 2 px; `coreQuickPanel.ts` models the real heights.
- **Steam Settings > Core (T1, G4, G8 in part)**: Core's group is Voice, Home Assistant, Look, Power, then the section
  pages Updates, Plugins, Health and System (`CORE_SECTION_PAGES`, `coreSettingsMerge.tsx` `SectionPage`,
  `CoreSystemPage.tsx`), moved from the Dashboard. Every link to those sections (`openDashboardAt`, `LINK_SECTIONS`)
  opens the page in Settings. A Steam page route with parameters is never navigated to (`concreteRoute`). The UI Tour
  visits `settings-core-*` for every page and checks the Dashboard's Settings entry lands there.
- **Still on the Dashboard**: Apps, Task manager and Usage (G8's Home tab, Quick Access row and the route redirect are
  open).
- **Screensaver (G9)**: corner hits are kept per local day in `localStorage` (`logic.js` `recordCorner`,
  `CORNER_STORE_KEY`) until the unlock or a new day; already-hit corners show for `BEACON_START_MS` at start.

TV checks: moving along the Library's and a game page's tab rows opens each tab, one marker only; Play is gunmetal until
focused; switches in Steam Settings > Core look like Steam's, crimson when on; stars are crisp at 4K on Home, Library,
Settings, Search and the Dashboard; Quick Access > Core shows the Performance overlay without scrolling; the update notice
opens Settings > Core > Updates; the screensaver's beacons survive a restart the same day.

## 3.4.17: the Core Dashboard retired (QUEUE-3.4.15 G8) and the 3.4.16 tour's findings (U1-U12)

- **The Dashboard is gone.** `DashboardPage.tsx`, `dashboardExit.ts`, `dashboardLayers.ts`, `dashboardPolling.ts` and
  `coreClock.ts` are removed; their code moved to the three new homes, nothing duplicated. `/playhub-dashboard` stays for
  one release as a redirect (`coreDashboardRedirect.tsx`: Steam Settings > Core, replacing the route in Steam's history
  so Back never returns to it). Its rail (the section column), chrome hiding and in-game overlay portal went with it. No
  Steam-menu entry for the Dashboard exists in the plugin's code (`coreMenuEntries.ts` registers only Awesome Mix, the
  walkthrough row and the Friends & Chat hider); the Quick Access button that opened it (the onboarding showcase's list)
  now opens Task manager. Still naming the Dashboard: the onboarding introduction's words (`onboardingLocale.ts`, 12
  languages), left for a pass of its own. `dashboardSections.ts` keeps only the names of the places, the one opener every link uses
  (`openDashboardAt`: Settings pages through `openSettingsLink`, Apps and Usage through `registerSectionOpener`) and the
  words.
- **Apps: a Home tab** (`coreApps.tsx`), registered through Home's registry (`registerHomeTab`, id `CoreApps`, order 25:
  after Favorites and Achievements, on Home only). Add app first; A opens an app (`launchOverlayShortcut`); X moves it
  (the D-pad, `neighbourTile` by drawn position; X puts it down and saves the order, B puts it back); Menu opens Steam's
  dialog with the name, the SDL3 switch, Save and Remove (asked again). The app list: A adds, B goes back. Tiles have no
  box; the focused tile takes the grey plate with the short line underneath.
- **Task manager: a page of Steam Settings > Core** (`CoreTaskManager.tsx`, `CORE_GROUP` "task-manager", icon
  "windows"). The open games and apps as cards (A switches, X closes; the art's short line on focus), Running now as wide
  rows (A switches to the window or offers Close / Force close in Steam's dialog; X the same; the left bar in its gutter),
  Show background apps and Restart plugins as compact gunmetal buttons. It reads the agent only while the page is on
  screen. The agent's shortcut answers `openTarget: "task-manager"` (`AgentHost.cs`, `DashboardShortcutService.OpenTarget`)
  and the plugin opens the page (`index.tsx` `openTaskManager`), Steam brought to the front first, as before.
- **Usage: a Quick Access > Core row** that opens a pane (`CoreUsage.tsx`, `usageLines`): CPU, GPU, memory, each disk
  and the network, live every 2.5 s with their history. Only Back takes focus (no focusable scroller over nothing).
  `coreQuickPanel.ts` `requestQuickPane` opens it from elsewhere (the UI Tour, an old Usage link).
- **Quick Access fits (U10).** The 3.4.16 capture shows Big Picture lays out 1348 x 758 logical pixels on the 1080p TV
  (`BIG_PICTURE_TV`, `TV_SCALE`); 3.4.16's model assumed 1080 rows, and Steam's toggle rows drew 72 px. Now the four quick
  toggles are a 2 x 2 grid of 52 px cells (name over Steam's switch), and the update notice and Talk to Jarvis are header
  buttons. The tallest panel (every row, a game running) is 614 of 637 px.
- **Settings > Core (U2, U3, U7, U12)**: Plugins is part of Updates & plugins (`CORE_PAGE_ALIASES`: a "plugins" link opens
  it); Core's System is titled "Startup & streaming" (`hubCopy().systemPage`). The Updates, Windows and plugin cards are
  no boxes (caps headings on the Starfield). A merged Steam page reached only by a parameterised route (Controller) is
  opened by its sidebar row (`sidebarTitleFor`, `pickSidebarRow`). Every Core page ends with `SETTINGS_FOOTER_CLEAR_PX`
  of room, and the `footerClear` check (`checkFooterClear`, `clearsFooter`) reports a last row left under the footer.
- **Stars (U1)**: only Settings' dialog is black (the Starfield host); its inner layers (`DialogContent`,
  `DialogContent_InnerWidth`, `DialogBody`, the columns) are clear. The `stars` check failed everywhere because star
  canvases are `pointer-events: none` and `elementsFromPoint` never lists them: it now finds them itself
  (`starCanvasesAt`) and passes a black fill that holds one over the point, failing only a black layer above the stars.
- **One marker per row (U4, U8)**: a tab's plate follows `.gpfocus` only (the DOM's `:focus-visible` stayed on ALL GAMES
  after the focus moved to a cover). The tab follow also reacts to a tab taking `.gpfocus` without a DOM focus (a class
  observer) and matches a title followed by a count. The `tabMarkers` check reads the title's plate (`tabHasPlate`).
- **Install (U5, U9)**: every primary in Steam's play holder (`PlayButtonContainer > .DialogButton`) and The Collector's
  Install (`.romm-native-install`, `.romm-btn-download-idle`) is flat: gunmetal at rest, crimson focused, no mask,
  filter or holder layer over it.
- **Plugin updates (U6)**: forks are asked every 15 minutes (`PluginForkUpdates.CheckInterval`), and the Updates page
  asks again when it opens (the forced check, two minutes per fork). The 3.4.16 tour ran 20 minutes after The Collector
  0.34.4 was published, inside the old one-hour interval: the check read the release correctly, it was just not due.
- **Plugins tab (U11)**: Quick Access's filter finds Core's tab by its key or its id (through the Shortcuts bridge they
  differ, so 3.4.15 failed open and kept Decky's tab); the snapshot records why (`deckyTab.filter`).
- **UI Tour**: `home-apps`, `settings-core-task-manager`, `qam-core-usage` and `dashboard-redirect` replace the Dashboard
  steps; snapshot surfaces `task-manager` and `usage` replace `dashboard`.

TV checks: Home's Apps tab (add, open, move, options); Ctrl + Alt + P over a game opens Task manager and switching back
to the game works; Usage's pane updates live; Quick Access > Core shows Controller layout without scrolling; Settings and
Core's pages show the stars; Settings > Core > Controller (from Core's links) lands on Steam's Controller page; ALL GAMES
loses its plate when the focus leaves the row; Install is flat crimson only when focused; no Plugins icon on the rail
(else the snapshot's `deckyTab.filter` says why).

## 3.5.1 in game (stream C: BF2, BE3, BE4, BE5; `core3501InGame.ts`)

Evidence: the 3.4.28 in-game tour (`ui-tour-3.4.28-20261210-042613`, 03/04-ingame-*.jpg), its snapshot
`core-ui-snapshot-ingame-20261210-042705.json` and the agent log of that run (04:26-04:27). Vonn's TV pass at 04:50 left
no log or snapshot, so the Walkthrough freeze itself was never captured; the causes below are read from the code.

- **Walkthrough over a game (BF2).** The game column's Walkthrough (and a ROM's Guides) closed the overlay's side menu,
  asked Steam for a web page while the overlay was the active window and forced Big Picture topmost at the same time;
  the menu row's path navigated the overlay's own router to `/core/walkthrough` first. A web page is an opaque route,
  which the overlay cannot hold over a full-screen game on Windows (see `coreInGame.ts`, Settings). Every web page Core
  opens from a game's overlay now goes through `createWebHandoff`: the overlay steps back to the game
  (`leaveOverlaySettings`), Big Picture comes forward, then the page opens there; one hand-off at a time (2.5 s).
- **The overlay guard (BF2).** Core's passes in a game overlay's document (Core UI's pass and :has() marks, the
  in-game look) run under `createOverlayGuard`: more than 120 ms or 24 runs a second, two seconds in a row, and Core
  stops there for 5 s (`data-core-overlay-guard="held"` on the root, a note in the snapshot, the trip kept for the
  tour). Also bounded: the palette reader walks at most 8x its read limit (it used to walk every element it had already
  read, every pass), the game list's owner is hooked at most 6 times per open (3.4.28 re-hooked it every 1.2 s), Quick
  Access's pane guard looks once a frame.
- **Controller settings focus (BE3).** The pass asks Steam's navigation node first; when the row does not hold the focus
  after it, the pass walks there as the controller does (the first row, then Down) and records how
  (`data-core-ingame-controller`: nav, pad or lost).
- **The divider lines (BE4).** The lines sit at css 56 and 358 (the rail's and the game column's right edges, full
  height); the snapshot does not record which element draws them. In the open overlay menu Core now finds every vertical
  line at a tall box's side by what draws it (side border, shadow, outline, a thin `::before`/`::after`, a thin element)
  and marks it (`data-core-ingame-edge`); rule `ingame-3501` clears exactly that.
- **Steam menu beside Jarvis (BE5).** The captures on hand show no Quick Access panel; the 3.5.0 snapshot of
  39-media-steam-menu counts Core's Starfield host in Quick Access's container while only the Steam menu is open. Quick
  Access's hosts are now live only while it is the open side menu (outside a game).

Tour checks: `ingameGuard3501`, `ingameEdges3501` (names what it cleared), `ingameController3501`,
`ingameWalkthrough3501` (a dry run of the hand-off: overlay back, Big Picture in front, page; a second press refused),
`qamBesideMenu3501`. In-game tour to check: open the Steam menu over a game and choose Walkthrough (the game steps back,
Big Picture shows the YouTube search, nothing freezes; press it twice quickly: one page), Controller settings focused
on page 4, no lines at the rail's or the game column's edges, and on the normal tour the Steam menu over Media with
nothing on the right.
## 3.5.1 toasts and achievements (Mark V, BRIEF-3.5.1.md Stream A)

Spec: `MARK-V-ACHIEVEMENTS.md` (Gemini, verbatim).

- **One toast system.** Every toast Core draws (Steam's notifications through Core's hook, Core's own) goes through one
  sender (`src/coreToastSend.ts`): decorated by `src/coreToastStyle.ts` (tone, rarity tier, kicker line, badge), sent
  to `core_notify_emit` (`quick_settings/core_notifications.py`: the tones and tiers through allow-lists) and drawn by
  `quick_settings/helper/core_toast.ps1`. Core's own toasts fall back to Steam's toaster while Core does not draw toasts.
- **The pill.** 270 to 420 px hugging its content, 12 px corners, `rgba(11,13,18,0.94)`, a 1 px white 12 % border, a
  4 px inset left bar, a 36 px icon. Tones: `core` and `download` crimson (the Mark V micro orb, drawn from
  `FAMILY_EMBLEMS.core.micro`'s geometry, or a ringed chevron), `jarvis` cyan `#39D0FF` (the five voice bars),
  `achievement` crimson with the rarity kicker, `hardcore` `#F5C451` with the HARDCORE badge and `+points`, `mastery`
  the six-stone Infinity bar and hairline (a one-time stone sweep and the old Nova glow), `controller` crimson and
  `controller-off` slate `#CBD5E1`.
- **Placements.** The four corners, Top center and Bottom center, now the default (a place never picked in Core moves
  there once; `position_chosen` keeps a picked one). With Quick Access or the Steam menu open, the backend sends the lane
  the panel leaves (`toast_lane`: 26 % / 18 % of the width) and a centred toast re-centres in it.
- **The rarity ladder** (`src/coreRarity.ts`, one function `rarityTier` and one token set): Progress (silver
  `#CBD5E1`), Standard (> 25 %, crimson), Rare (5 to 25 %, `#F5C451`, a pill), Ultra Rare (< 5 %, crimson to `#F5C451`
  bar and hairline, a pill), Mastered (the Infinity stones, a pill). Applied to toasts (Steam's rarity from Home's
  rarity cache, keyed by the achievement's display name; RetroAchievements' own percentage from The Collector) and to
  Home > Achievements (Recent unlocks and Next to earn float on the starfield with the tier's bar, pill and hairline).
  Library > Completed's open-tab trophy is the ladder's trophy token (`LIBRARY_TAB_TINTS.completed`, checked).
- **RetroAchievements unlocks as Core toasts** (`src/coreRaToasts.ts`): every 6 s while a ROM game (a non-Steam
  shortcut) runs, and never otherwise, Core reads The Collector's bridge: `getLiveUnlocks()` (bridge 3: id, points,
  rarity, Mastery, and The Collector's "Show achievements in Core" switch) or, with an older Collector, the newest
  `getRecentUnlocks` (later and without points or rarity). Each unlock shows once (`core.ra.toasts.seen.v1` in Steam's
  localStorage, 200 keys); unlocks from before the session are taken as seen. No key is ever asked for or handled. The
  Collector (branch `eternal/ra-toasts`) mutes the emulators' own pop-ups and chimes while that switch is on.
- **Controllers.** Steam's controller notifications (the hook's `controller` kind) become the controller toast: kicker
  CONTROLLER CONNECTED / DISCONNECTED, the controller's name, Reconnect when disconnected. The picture is read on the PC
  from `%APPDATA%\GamingMode\controllers\<name>.png` (names `dualsense`, `xbox`, `steam`, `pro3`, `n64`, `gamecube`,
  `wiimote`, `arcade`; small real PNGs, no links) by the backend and drawn by the toast window, grey, dimmed and struck
  through when disconnected; without a picture, the glyph. Product photos: never in the repository or a release.
- **Chimes** (`src/coreChimes.ts`, Web Audio like the boot cues; nothing downloaded): a subtle two-note system chime
  (Core, system notices, warnings, downloads, controllers), a harmonic trophy chime (achievements), a richer major-ninth
  mastery chord. They play only when the toast window answers that it shows the toast, with Notification sounds on and
  Do Not Disturb off; Steam's own sound is silenced for those kinds and kept for messages, invites, friends and the rest.
- **Settings > Notifications.** Each duration sits inline, right-aligned beside its label (one line per row); the
  sounds hint says which kinds have Core's chimes; "Auto-screenshot on Rare and Mastery unlocks" is stored
  (`auto_screenshot`); Try them cycles every kind, then every new tone and tier.

Deferred, and why:

- **Auto-screenshot:** stored only. Core has no in-game screenshot call: Core's own screenshot (`core_screenshot`) is for
  Big Picture outside games and the agent refuses it while a game runs, and no Steam screenshot call is used anywhere
  in the codebase. The sender logs "auto-screenshot: wanted" when it would have taken one.
- **Game page achievements (Steam and ROM):** Steam's achievements page is Steam's own, and the ROM's is The Collector's;
  restyling either needs live class-map evidence from the TV (Steam) or a change in The Collector's achievements pane.
- **Library > Completed covers** (the six-gem crest and 3 px Infinity bar on each cover): Steam's grid inside the
  collection, which needs class-map evidence from the TV; the tab's trophy already uses the token.
- **Closest to 100%** keeps W20's crimson progress hairline (approved); the Progress tier's silver ring is not drawn yet.
- **Controller battery and player number:** Steam's notification gives neither reliably, so the toast says neither.
- **Shipped copies:** `quick_settings/core_notifications.py` and `helper/core_toast.ps1` under
  `Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/` are synced by the coordinator with the build; until then the
  shipped-copy checks of five older tests fail.

TV checks: Settings > Notifications > Try them through every sample (pill width, corners, the orb, Jarvis bars, trophy,
HARDCORE badge and +points, the Ultra Rare hairline, the mastery stones); Bottom center by default, re-centred with
Quick Access open; a Steam achievement's chime replaces Steam's sound; a RetroAchievements unlock in a ROM game shows
once, with the emulator's own pop-up and chime gone; a controller's connect and disconnect toasts (with a picture in
`%APPDATA%\GamingMode\controllers` and without); Home > Achievements' rows float with their bars and pills.

## 3.5.2 milestone 1 (the Settings freeze, BF1, BE2, the Media step, the baseline, the performance overlay; `core3502M1.ts`)
## 3.5.2 milestone 1 (BF1, BE2, the Media step, the baseline; `core3502M1.ts`)

Evidence: the 3.5.1 tours (`ui-tour-3.5.1-20261213-153434`, in-game `-161025`: index.json, 38-media.jpg,
79/80/81-steam-menu*.jpg, 03-ingame-menu.jpg), `core-ui-snapshot-ingame-20261210-042705.json` (overlayDocuments), the
3.5.0 tour's `39-media-steam-menu.json` and agent.log (10 Dec 04:12-04:33). No capture shows the Steam menu longer than
its window, and Vonn's TV pass left no log of the Down press, so BF1's two causes below are read from the code.

- **Settings in a game froze Steam (item 6, Vonn's TV on 3.5.1, 13 Dec 17:03, app 2668510).** agent.log: the game's list
  opened (the first open over that game), Settings was chosen at 17:03:00.88, the hand-off ran at 17:03:01.32-01.55, and
  the automatic in-game snapshot (first open over each game), whose capture had started at 17:03:00.84, was written with
  the agent's screenshot at 17:03:01.72 in the middle of it (its PNG is black); then the log stops. The same hand-off at
  16:10:56 without a snapshot went through. What froze inside Steam is in no log; the two now never overlap
  (`createHandoffGate`): a Settings or web hand-off waits for a snapshot in flight (at most 4 s), and no automatic
  snapshot starts during a hand-off, 6 s after one, or once the menu it shows has closed (it is tried on the next open).
  The 3.5.1 overlay guard budgets Core's passes in an overlay document; a one-shot snapshot and a window switch are not
  passes, and a freeze inside Steam stops the JavaScript that would measure it. The "rail 240 px / 56 px" lines every
  0.4 s were Big Picture's menu and the overlay's logged in turn against one last line; each document keeps its own now.
  In-game pass: the gate's dry run on the overlay page ("Settings hand-off and snapshot ...: ok").
- **The Steam menu's Down (BF1).** Core makes the menu's list scroll with its own CSS (`menu-scroll-3422`,
  `ingame-menu-3423`), a box Steam does not know as a scroll panel, so nothing brought a row below the fold into
  view; in a game's overlay the box is also 40 px taller than its window (MainMenu_uid10: top 40, 758 tall in 758).
  Core now follows the menu's focus itself (`followSteamMenu`, on every menu Core UI finds; `data-core-menu-follow`
  says what it last did): a focus off the menu's part on screen scrolls the menu. And 3.4.28's wrap-around
  (`installWrapNav`) read a possibly stale DOM focus or `.gpfocus` and could take Down on an ordinary row for Down on
  the last one, swallow it and send the focus to the top; the press now answers for the element Steam dispatched it
  on (`eventFocus`).
- **The Steam menu's Down (BF1).** Core makes the menu's list scroll with its own CSS (`menu-scroll-3422`,
  `ingame-menu-3423`), a box Steam does not know as a scroll panel, so nothing brought a row below the fold into view; in
  a game's overlay the box is also 40 px taller than its window (MainMenu_uid10: top 40, 758 tall in 758). Core now
  follows the menu's focus itself (`followSteamMenu`, on every menu Core UI finds; `data-core-menu-follow` says what it
  last did): a focus off the menu's part on screen scrolls the menu. And 3.4.28's wrap-around (`installWrapNav`) read a
  possibly stale DOM focus or `.gpfocus` and could take Down on an ordinary row for Down on the last one, swallow it and
  send the focus to the top; the press now answers for the element Steam dispatched it on (`eventFocus`).
- **Walkthrough in the game's list (BE2).** agent.log 04:26:50: "owner wrapped", then "still missing (already)" with no
  "entries drawn": a wrapped list owner changes what it draws only when it renders again, and nothing made it. It is
  now rendered at once (`rerenderOwner`: the class above it force-updated, the memos between made to render), on the
  400 ms look and on the first focus move. The in-game pass records how long after the list opened Walkthrough showed,
  and fails it past 1.5 s.
- **Media (index.json "media": "timeout: page not reached" in 3.5.0 and 3.5.1).** The route was reached; the reader
  counted a capture tile anywhere in the tree, shown or not, so the empty state never came, and with it the empty page's
  rules that keep the focus plate off the whole page (38-media.jpg). Tiles count only on screen (`shownTiles`); the
  reader's decision is on `html[data-core-media-state]`, and a Media page that arrives without content is captured with
  a line naming it instead of "not reached".
- **The baseline.** One line (at most 200 characters) on the tour's `baseline` page in index.json and in the tour
  panel: boot to Home (the agent's boot frame, from the boot cue Core's boot sequence reads, to the first time Core's
  Home is drawn in that session; the hand-off to Big Picture beside it), Home response (Library to Core's Home drawn,
  median of 3), Quick Access response (closed to its panel drawn, median of 3), Library long tasks (one reading per
  Library walk). Not measured, and named in the line: power-on to the boot frame (firmware time is in no log; Windows'
  start is only in the agent's log, which the plugin does not read without a backend change), update size, days clean
  after a Steam update. A Core started after the boot sequence (no boot cue) gives no boot number.
- **The performance overlay (item 5).** Quick Access's Off | FPS | Compact | Full switches Steam's own monitor through
  client settings only (`overlay_fps_counter_*`); no capture shows where Steam draws it on Windows (the 3.5.1 in-game
  snapshot was taken with it off). The in-game pass turns it to Full for one capture (`ingame-perf-overlay`), looks in
  every overlay document for it (`findPerfOverlay`: an element named for it, or the corner box around an "NN FPS" line),
  writes check `perfOverlay3502` (where it lives, whether Core's look applies) and puts the user's level back. A found
  element is marked (`data-core-perf-overlay`) and drawn in Core's look by rule `perf-overlay-3502` (Option B fill,
  hairline, 12 px corners, crimson graph lines, tabular numerals) at every level. If no document holds it, Steam draws
  it natively and nothing replaces it in this build.

Tour checks: `steam-menu-walk` (Down through every row of the Steam menu: a focused row off the menu's part on screen, a
jump back up or a stuck press fails it), the same walk in the in-game pass's overlay page, Walkthrough's timing on the
in-game menu page, the Media step's arrived line, the `baseline` page, `perfOverlay3502`, the snapshot and hand-off
gate's dry run.
Tests: `tests/core3502-m1.test.mjs`.

TV checks: the Steam menu out of a game and over a game, Down from the top to Power and back with the D-pad (the focused
row always on screen, no jump to the top); in a game, open the Steam menu right after launch: Walkthrough is under
Guides at once; Media with no captures shows "No captures yet" and no grey plate; the tour panel's baseline line;
in a game, Settings from the Steam menu right after the first open over a new game (no freeze; Big Picture's Settings);
the in-game pass's performance overlay page (what perfOverlay3502 says) and the overlay back at your level after it.
- **The baseline.** One line in index.json (`baseline.line`, with its numbers) and the tour panel: boot to Home (Windows
  start, from the agent's own "Startup entry ... uptimeMs" line, to the first time Core's Home was drawn in that
  session; Big Picture's ready time after the boot frame beside it), Home response (Library to Core's Home drawn, median
  of 3), Quick Access response (closed to its panel drawn, median of 3), Library long tasks (the scroll walks). Not
  measured, and named in the line: power-on to Windows (firmware time is in no log), update size, days clean after a
  Steam update. A Home drawn more than 15 minutes after the boot (Steam restarted) gives no boot number.

Tour checks: `steam-menu-walk` (Down through every row of the Steam menu: a focused row off the menu's part on screen, a
jump back up or a stuck press fails it), the same walk in the in-game pass's overlay page, Walkthrough's timing on the
in-game menu page, the Media step's arrived line, the `baseline` page. Tests: `tests/core3502-m1.test.mjs`.

TV checks: the Steam menu out of a game and over a game, Down from the top to Power and back with the D-pad (the focused
row always on screen, no jump to the top); in a game, open the Steam menu right after launch: Walkthrough is under
Guides at once; Media with no captures shows "No captures yet" and no grey plate; the tour panel's baseline line.

## 3.5.2 4K icons and speed (Mark V milestones 2 and 3; `core3502-speed.test.mjs`)

**4K icons.** The PC draws Big Picture at 3840 x 2160 (device pixel ratio about 2.85), so every mark Core draws is vector
or at least 256 px:

- Raster inventory of the plugin (what `src/` imports): the Plugin store covers (`Playhub/Assets/PluginImages`,
  `assets/plugin-covers/`, 1200 x 675 or larger) and "On this day"'s photos (`src/assets/history/`) are pictures and stay
  as they are; the community store's badge (`assets/source-badges/decky-store.png`, 671 px) is the store's own logo and
  stays. Everything else Core showed as a PNG is now the brand master's SVG: the Quick Access title's wordmark with Core
  UI off (`BrandWordmark coreByEternal`, was `assets/playhub-wordmark.png`, 500 px Mark IV ring), the onboarding's closing
  wordmark (`WORDMARK_CORE_BY_ETERNAL` as an SVG data URL, was `playhub-wordmark-large.png`) and Core's source badge in
  the Plugin store (the micro-alone orb, was `source-badges/playhub.png`). The old PNGs stay in `assets/` (the Decky
  manifest still names `playhub-logo-decky.png`, 450 px, for Decky's own lists) but nothing in `src/` imports them.
- Already vector before 3.5.2: the Quick Access rail icons (`CoreEmblem`, `CORE_PLUGIN_GLYPHS`), Core's toast logo
  (`decky.ts` `CORE_TOAST_LOGO`), the Steam menu marks (CSS SVG data URLs), the plugin tiles (`corePluginLogos.ts`), the
  boot and the update ring.
- Where a mark is rasterised: the sleep sequence draws Core's orb and its letters into a canvas, now backed at up to 3x
  (`SLEEP_MAX_DPR`, was 2). The screensaver (`screensaver/main.js`) still caps its canvas at 2x: raising it doubles the
  pixels it fills every frame for as long as it runs, so it waits for a TV check of its cost.
- `core3502-speed.test.mjs` fails when a raster that `src/` imports as an icon (anything but the covers and photos above)
  is under 256 px on its long side, and when the Mark IV PNGs come back.

**Speed (lazy loading).** Decky imports one file, `dist/index.js` (Gauntlet serves the rest of `dist/` too, but the
installer and the component update ship only `index.js` and the committed `dist/` folders), so 3.5.2 defers execution
rather than splitting files:

- `coreDeferredStart.ts`: the hooks the first screen does not need (UI Tour recovery, Core check, the configurator return,
  Search page, game view, update notice, local input and heartbeat, the in-game walkthrough menu, RetroAchievements
  toasts, the Settings update line, the screenshot, Auto-Completed, swipe typing, stream watch, IPC recovery, the
  screensaver, the performance monitor, the virtual controller name, Notifications' Clear all, the restart prompt and the
  Plugin store's catalog fetch) install 1.2 s after Core is ready, as many as fit in 8 ms per idle slice. The Search page,
  a game page, Steam Settings and the Plugin store run theirs at once if they open first (`DEFERRED_ROUTES`). The route
  patches (Downloads, Guides, Settings merge), Core UI, Quick Access, the Steam menu, the boot, onboarding, toasts and
  Jarvis stay in the factory.
- What Steam parses at load: the 6,000-icon shortcut library and its categories (`qamIcons.ts`) are JSON text parsed the
  first time they are read; the bundled store catalog (`catalog/plugins.json`) ships as a JSON string through
  `rollup.config.js`'s `core-lazy-catalog` and is parsed when the store needs it.
- The automatic snapshot looks for newly opened surfaces every 4 s (`SNAPSHOT_SCAN_MS`) or when Steam's windows change,
  not on every one-second tick (each look queried and measured every surface in every document).
- **Load cost** (`coreLoadCost.ts`, `coreLoadClock.ts`, the bundle's first module): from the bundle's first statement to
  the factory, to Core ready and to the deferred start's end, each hook's time, Core's counted work and the long tasks of
  the first 10 s. The UI Tour stores it in `index.json` (`loadCost`) and shows one line: "Load cost: ready in N ms
  (module, start), settled at S s (n deferred, ms); first 10 s: Core X ms/s, k long tasks". `tools/measure-load-cost.mjs`
  gives a rough estimate off the TV (jsdom, no Steam).
- Measured off the TV (`tools/measure-load-cost.mjs`, median of 9, same machine): module evaluation 498 ms before, 351
  after; factory 160 ms before, 96 after; the 22 deferred hooks took 50 ms together, spread over idle slices, done about
  1.45 s after ready. The TV numbers come from the first 3.5.2 tour.
## 3.5.2 Control Map and achievements (Mark V milestone 4, branch m5/3502-control)

Spec: `MARK-V-ACHIEVEMENTS.md` (Gemini, verbatim): "In-game Controller Menu (Refined Option B · Control Map)" and the
rarity notes.

- **Where it opens.** In a game's overlay, while the Steam menu's Controller settings row holds the focus: the 3.4.24
  layout card's element (`coreInGameRuntime.ts ensurePreviewCard`) is now the Control Map (`src/core3502Control.ts`,
  Steam-bound half `src/core3502ControlRuntime.ts`). A on the row is still Steam's and opens Steam's own configurator
  ("Edit bindings"); Steam's focus never leaves the row and the panel takes no pointer events.
- **The panel.** Plain `#000000` (no Starfield) from the game list's edge (`--core-control-map-left`, measured) to the
  screen's edge. Header: the controller's 40x40 picture, its name, then layout, P1 and battery. Main two-thirds: three
  columns, Face & Action, Shoulders & Triggers, Shortcuts & Extra, with Xbox / PlayStation / Nintendo / Steam labels
  (back grips on Steam's controllers only); remapped bindings get crimson keycaps and a crimson left border. Sidebar:
  Quick controls with the button that runs each: X Layout preset, Y Swap P1 / P2, LB Rumble, RB Gyro, View Ping rumble,
  A Edit bindings. A pressed control flashes the `#4B545D` plate with the crimson bar. Sheet rule `control-map-3502`.
- **What Steam gives.** Controllers, rumble preference, capability bits and order: Steam's controller list. Battery:
  `RegisterForControllerBatteryChanges`. Bindings: Steam's own layout summary in the menu document (class map
  `configsummary`: `StandardControl` rows, `InputGlyph`), read as glyph and binding words; without it every button reads
  "As the game sets it" and the footer says Steam shared no bindings (nothing is invented). Layout preset: Steam's list
  (`QueryControllerConfigsForApp`, `RegisterForControllerConfigInfoMessages`; never community layouts), picked with
  `SetSelectedConfigForApp`. Rumble: `SetControllerRumbleSetting`. Swap: `SwapControllerOrder`. Gyro:
  `RequestGyroActive` (Steam exposes no per-game gyro state, so the row shows Core's own request, "Layout's" until
  pressed). Ping: Steam's haptic event, twice.
- **Pictures.** Only `%APPDATA%\GamingMode\controllers\<name>.png` on the PC, through `main.py
  core_controller_picture` (the allow-listed `core_notifications.controller_image`, base64 back). Never in the
  repository or a release; without the file, Core's own drawn glyph.
- **Rarity ladder on game pages** (`src/core3502Achievements.ts`; its colour ramps live in their own small sheet `#core-achievements-3502`, scoped to
  Core UI's root, since Core UI's sheet carries none): Steam's achievement cards
  are found by their share line ("84.9% of players have this achievement": one percentage, no count) and marked with
  `data-core-rarity`; the tier's 4 px bar is a background layer (pseudo-elements are the focus line's), Ultra rare adds
  its hairline, Rare / Ultra rare get a pill of Core's own after the line. "You've unlocked n/n (100%)" carries the
  Infinity hairline. The Collector's ROM rows: a row it stamps with `data-core-rarity` keeps it, else earned is
  Standard and locked Progress.
- **Library > Completed.** While the open tab is Completed the root carries `data-core-library-completed` and every
  cover's art draws the six-gem Mastery crest (top right) and the 3 px Infinity bar on its `::after`.
- **Tour checks.** `controlMap3502` (black panel, 3 columns, 6 quick controls; records the bindings source and photo or
  glyph), `rarity3502` (records the Steam cards and ROM rows found and their tiers, never fails on an empty find),
  `completed3502` (the covers paint the bar).

Deferred, and why:

- **Auto-screenshot:** still stored only. Steam's client API has no screenshot call (`SteamClient.Screenshots` lists,
  reads, uploads and deletes shots; nothing takes one), and the agent refuses Core's own screenshot while a game runs. A
  test fails the day the typings gain a take call.
- **Bindings for every game:** only as far as Steam's summary is in the menu document; its markup has never been
  recorded live, so the reader is built from the class map's key names. `GetConfigForAppAndController` (untyped, and
  paired with `FreeControllerConfig`) was left alone.
- **Game page header breakdown and In-progress silver rings, Library 6-across:** no live markup of Steam's achievements
  page or the Completed grid; the true RetroAchievements rarity on ROM rows needs The Collector to stamp
  `data-core-rarity` (it shows a player count, not a share).

TV checks: in a game, Steam menu > Controller settings focused: the black panel right of the list, picture or glyph,
layout / P1 / battery, the map's source line; X cycles the layout, Y swaps with a second controller, LB rumble, RB gyro,
View pings, A still opens Steam's configurator, B still backs out; nothing in the game reacts to those presses. A
Steam game's Your stuff: bars and pills on the achievement cards. Library > Completed: crest and Infinity bar on every
cover. The tour notes for `controlMap3502` and `rarity3502` say what Steam gave.

## 3.5.3 fixes (Vonn's 3.5.2 tours; `core3503InGame.ts`, `tests/core3503.test.mjs`)

Evidence: the 3.5.2 UI Tour (`ui-tour-3.5.2-20261213-180223`, index.json and its JPEGs), the in-game tour
(`ui-tour-3.5.2-20261213-181257`), the 3.5.1 tours for comparison, and agent.log of 13 Dec (the UI tour 18:01-18:12, the
in-game tour 18:12:57-18:13:33, Vonn's own Steam menu over Red Dead Redemption 18:14:25-18:14:55; -05:00). The tours'
per-page JSON files were not in the evidence, so where a cause rests on a capture alone it says so below.

### Decision: Quick Access > Notifications is Steam's own again

Vonn's decision (13 Dec): "Clear all" is removed entirely. Core no longer wraps or decorates Steam's Notifications tab:
`coreNotificationsClear.tsx` (3.4.21's Clear all, 3.5.1's scroll follower and the fragment around Steam's list) is
deleted, the deferred hook "Notifications Clear all" is gone, Quick Access's tabs hook (`qam.ts`) no longer calls a tab
decorator (`QAM_TABS_DECORATOR` removed), and the Clear all rules left the sheet (the unread pill's rules stay). Core's
marks on the entries (unread dot, icons, NEW / EARLIER, the count pill, "All caught up", `coreQamNotifications.ts`) are
unchanged. Tour check `notifUntouched` (replaces `notifClearRow`) fails when Steam's tab still carries any mark of the
wrapper (`data-core-notif-clear`, `-panel`, `-follow`). The 3.4.21-3.5.2 sections above describe what was there.

### The in-game Steam menu (item 2: "now it didn't work", "Down not moving")

- **Down did not move (the wrap-around).** 3.5.2 made the wrap-around (`coreQamRail.ts installWrapNav`) read the pressed
  row from the element Steam dispatched the press on (`eventFocus`) and, when that read said "the last row", it took the
  press from Steam (preventDefault, stopPropagation) and focused the first row. In an overlay menu window, which does not
  hold the OS focus, that element can be the window's stale DOM focus (the last row) while Steam's highlight is on
  another row: every Down was swallowed and "moved" to the first row, so nothing moved. The wrap no longer takes any
  press: Steam handles every Up and Down; 90 ms later (`WRAP_CHECK_MS`), only if Steam moved nothing in that window (no
  focusin, no `.gpfocus` change in the list) and the row that held the focus is the list's last (Down) or first (Up),
  the focus goes to the other end. The row is read from Steam's `.gpfocus` mark in the list first, then the pressed
  element, then the document's focus. A stale read can at worst do nothing.
- **The re-hook loop.** agent.log 18:14:33-18:14:55: "game list hooked from its rows (owner wrapped ...; rendered again:
  class)" every 1.2-1.4 s, the list alternating between 8 rows (no Walkthrough) and 9, both menu documents logging (Big
  Picture's 240 px menu, MainMenu_uid2, and the overlay's 56 px menu, MainMenu_uid22). 3.5.1's cap (6 hooks per open)
  was counted per game and reset whenever any menu document measured its list closed, a focus move hooked too, and 3.5.2
  force-rendered the list's owner after every hook, "already wrapped" included: each forced render re-made the list under
  Steam's focus, the next look found it unwrapped, and so on. Now (`ownerHookStep`, `ownerHookAfter`): per document and
  per open (only a closed-to-open change starts afresh), at most 6 hooks 1.2 s apart, a focus move hooks only an open
  never hooked, one forced render per open and only after a fresh wrap, and a list that comes back unwrapped more than
  twice in one open is left to Steam's next render (logged once). A list the patcher cannot find asks the whole menu to
  render again at most once per 5 s (`MISSING_REFRESH_MS`; it asked on every miss).
- **The Control Map's quick controls.** 3.5.2 took X / Y / LB / RB / View whenever the window's root said
  "controller", and nothing cleared that attribute when the menu closed (a closed menu is not measured), so the presses
  could be kept from the game with no panel on screen. A press is now taken only when all hold (`quickControlsLive`):
  the root says Controller settings, the Control Map is on screen, the menu is open, Controller settings' row holds
  Steam's focus, and the pressed element (when it names one) is inside that row. The listener is attached only while the
  menu is open with that row focused and detached otherwise, when no menu is on screen (the root's attribute is cleared
  then too) and when the game ends. Directions, A and B are never the Control Map's.
- `followSteamMenu` (3.5.2) only scrolls the menu box after a focus lands; it never moves the focus or takes a press.

### Library scroll and the load cost (item 3)

- **Library.** index.json's "Core up to 41 ms/s" (3.5.1: 19.3) is the highest walk, Library > Completed's (one 1.2 s
  window, one pass of 40 ms, `ui-pass` 33.7 ms/s; 3.5.1's same window: 10.2). Every other Library walk is at or below
  3.5.1 (All games 9.4, Installed 9, PlayStation 5.9, Nintendo 8, Retro 8.9 ms/s). The cost was the Completed crest's
  first pass in each window: its sheet was appended after Core UI's sheet, so Core UI's next pass found a later
  stylesheet and moved its own sheet (hundreds of KB) to the end of `<head>`, a full re-parse and restyle; and the crest's
  selector `... > :first-child:is(html[marker] *)` walked to the root for every first child on every style pass. The
  sheet now goes in front of Core UI's (never after it; an older build's is moved in front once), its text is built once
  per class-map pair, and the marker sits on the root's own compound (`html[data-core-ui][data-core-library-completed]
  ...`). The same move happened the first time each window opened a game page (the rarity ladder shares the sheet).
- **Load cost.** "232 long tasks (25476 ms)" in a ten-second window is impossible: `buffered: true` handed over every
  long task the window had since Steam started, and 3.5.2 kept all whose start was before load + 10 s. Only the part of a
  task inside [load, load + 10 s] counts now (`longTaskInWindow`). The window starts at Core's bundle, at Steam's start
  (not the tour's start). "Core UI 381 ms" is Core UI's eager install, which runs its first pass over every open document
  and builds the sheet; 3.5.1 had no load-cost line to compare with, so it is not called a regression. Core's own share
  in the first ten seconds (`firstMsPerS`) adds Core's counted work, where nested counters (a pass and its phases) are
  summed, so it reads high; the tour's per-page "Core ms/s" sums the same way, which keeps 3.5.1 and 3.5.2 comparable.

### The Starfield behind Home's hero (item 4)

The warning on almost every page ("a black background with no stars at 50%,30% (div.core-screen-hero)") is right: in
the 3.5.2 tour Red Dead Redemption (just played) led Home and none of its hero URLs loaded (01-home.jpg: a black hero;
3.5.1's Persona 3 Reload hero loaded). The hero draws the Starfield only when it has no sources; a hero whose every
source failed drew nothing over its black. It now draws the Starfield then too (`heroShowsStars`; `Art` reports when it
has run out of sources). The deferred start and the canvas change were not involved. power-menu's warning is 3.4.22's
and unchanged.

### Other tour findings (item 5)

- **home-achievements-2: "next row not reachable (11 items below the focus)".** The page has two rows and the capture
  shows nothing under Recent unlocks; the walk's count took every focusable under the focus's bottom edge, including
  items laid out beside the window (another tab's pane off screen; not proven without the page's JSON). Only items across
  the window's width count now (`lowerInWindow`). If the TV run still fails it, the 11 items are real and below.
- **playStill "focusing Play scrolled the page 644 px" and game-parity "tab row -40 px under the play bar".** Tour
  artefacts of the game, not of 3.5.2's code: the tab captures are scrolled to the tab row on purpose (644 px of a 758 px
  window); on Red Dead Redemption's page (3.5.1 toured Persona 3 Reload) Play's row still peeks in under the top bar
  (26-game-steam-community.jpg), so the 3.4.26 "Play on screen" test let those captures through. A capture scrolled more
  than half the window is skipped now (`playStillTabCapture`). The parity's -40 px comes from the same page: its play
  section's box ends 40 px below the tab row's top (RDR's hero leaves a black band under Play, 23-game-steam.jpg). Nothing
  in 3.5.2 changes a game page's layout (the rarity ladder marks Your stuff's cards only); the parity check is unchanged
  and should pass again on another game.
- **steam-menu-walk "the menu scrolls (moved 0 px)".** Not a failure: the box is taller than its window while every row
  stayed on screen. The line now says "every row stayed on screen without scrolling".
- **Media "arrived without a capture or Core's empty state (reader: hold)".** The hold's answer is read only on a Core UI
  pass, and an empty Media page changes nothing that starts one, so the reader stayed on "hold". While it holds, one more
  pass is asked for after 1 s (`MEDIA_RECHECK_MS`).
- **In-game pass, "ingame-menu: could not be opened (no overlay window)".** Rockstar's launcher was in front
  (g/03-ingame-menu.jpg; agent.log 18:13:01 "Applied borderless fullscreen to Launcher"): Steam's overlay comes with the
  game's own window. The pass asks for the menu again every second for up to 20 s; with no overlay window while the game
  runs it records the menu page with "the game's launcher is in front" and skips Controller settings and the overlay walk
  instead of failing them.

Tests: `tests/core3503.test.mjs` (Down one row per press in a 56 px and a 240 px menu with Steam's navigator faked, the
wrap from both ends, a stale DOM focus, the loop bounded per document, the Control Map gate, Notifications untouched,
the crest selector and sheet order, the load window, the hero's Starfield, the tour's checks and the launcher). Updated:
core3313, core3421-notifications, core3422-qam, core3423-qam, core3428-ingame, core3501, core3502-control,
core3502-m1, core3502-speed, optionalStartup, onboardingWiring.

TV checks (3.5.3): in a game, the Steam menu: Down from the top to Exit one row per press and Up back, Down on the last
row goes to the top; the same out of a game in Big Picture's menu; Walkthrough under Guides at once and staying there
while you move; Controller settings: the Control Map, X/Y/LB/RB/View work, then close the menu and press X and Y in the
game (the game gets them); Quick Access > Notifications: Steam's own tab, no Clear all, the list scrolls with Down;
Home with a game that has no hero art: stars behind it; Library > Completed scrolls smoothly; run both tours (with the
game's launcher, the in-game pass names it).

## 3.5.3 Quick switch and Players (Mark V Wave 1 and Wave 2, branch m5/3503-players)

Sources: `src/core3503Players.ts` (pure: model, words, sheet, tour checks), `src/core3503PlayersRuntime.ts` (Steam's data
and calls), `src/CoreQuickSwitch3503.tsx` (the block, the title-line button, the pane); tests
`tests/core3503-players.test.mjs`.

- **Quick switch.** The first block of Quick Access > Core, under the title line: the last three games played, newest
  first, Steam games and non-Steam shortcuts (The Collector's ROMs) alike, from Steam's own overviews (`appStore`,
  `rt_last_time_played`, ordered by `core3502Warp.ts recentApps`); tools, applications and media never. The running game
  (`SteamUIStore.MainRunningAppID`) is always one of the three, first when Steam's time puts it lower. Each row is an
  Option B row (44 px, hairline, the `#4B545D` plate and crimson bar on focus): the game's landscape art (the custom grid
  first, then Steam's; 76 x 36, object-fit cover, no filter or opacity, so it stays sharp; the gamepad glyph when Steam
  has none or it does not decode), its name, and its action: **Resume** in crimson (with "Playing now") for the running
  game, **Switch** otherwise.
- **What A does.** Resume: Quick Access closes and Big Picture steps to the running game (`NavigateToRunningApp`).
  Nothing running: Steam's `RunGame`. Another game running: Steam's confirm dialog, "Close <game> and start <other>?";
  only its OK closes the game (Steam's `TerminateApp`, the call Exit Game makes, so `gameExit.ts` reports it to the agent
  as usual), then Core waits for Steam to say it has closed (up to 20 s) before `RunGame`. Still open after that, or
  another game started meanwhile: nothing is started and a toast says so. Without Steam's confirm dialog nothing is closed.
- **Height.** Heading 16 px + 3 x 44 px: the tallest Quick panel with the block is 634 of the TV's 637 logical pixels
  (`quickPanelFitsWithSwitch`, checked at 1080p and 4K).
- **Players.** The gamepad-with-people icon on Core's title line (always there, beside Jarvis and the alerts) opens the
  Players pane (`data-core-quick-panel="players"`). P1 to P4 in Steam's order (Steam's order is the player order), each
  row: the crimson P tag, the picture (only `%APPDATA%\GamingMode\controllers\<name>.png` on the PC through
  `core_controller_picture`, the Control Map's reader: `core3502ControlRuntime.ts pictureFor`; never in the repository or
  a release), else the Control Map's glyph; the name; a line with the connection (Steam's `bWireless`: USB or Wireless;
  `bRemoteDevice`: Remote Play), the battery (`RegisterForControllerBatteryChanges`, the Control Map's one registration)
  and Charging when a battery message says so (amber at 20% and under). A on a player opens its actions: Move up, Move
  down (`SwapControllerOrder` with its neighbour), Test rumble (the Control Map's pulse, `pingController`), Rumble On/Off
  (`SetControllerRumbleSetting`), Identify (`IdentifyController`, else three pulses), Controller settings (Steam's own
  page for that controller, `/settings/controller/controller/<index>`). "No controller connected" when Steam lists none.
- **Live.** Steam's `RegisterForControllerListChanges`, the controller notifications Core's toast hook sees
  (`coreNotify.ts` dispatches `core:controller-notice` for every controller toast, shown or not), and a 3 s read of the
  battery map while the pane or the title-line button is drawn.
- **Sheet.** Core's own classes and attributes only (`core-qs-*`, `core-pl-*`), crimson `#E0314A`, the `#4B545D` plate,
  no Steam blue, no substring class selector and no relational selector.
- **Tour checks** (the Quick Access pass): `quickSwitch3503` on the Core tab's capture (rows drawn for the games Steam
  gave, how many arts decoded or fell back to the glyph, the running row); a new step `qam-core-players` after Usage
  captures the Players pane and records `players3503` (one row per controller Steam lists, numbered P1 to P4 in order,
  with each player's name, photo or glyph, battery and connection).

Unverified until the TV run:

- Whether `rt_last_time_played` is set for every non-Steam shortcut on this client (Steam keeps playtime for shortcuts,
  but a ROM launched outside Steam would not move it).
- Resume from Big Picture's own pages (`GamepadUIMainWindowInstance.NavigateToRunningApp`); over a game's overlay closing
  Quick Access is the game again.
- Charging: Steam's battery messages have never been recorded with a charging field; until one is, Charging never shows.
- Bluetooth versus a wireless dongle: Steam gives one `bWireless`, so the pane says Wireless for both.
- `IdentifyController`'s effect per controller (LED blink on Steam's and PlayStation controllers, nothing on some others:
  Test rumble is beside it).

TV checks: Quick Access > Core opens on Quick switch with the last three games and sharp art; with a game running its row
says Resume and A returns to it; Switch on another row asks "Close <game> and start <other>?", Cancel leaves the game
running, OK closes it and the other starts under Warp. The title line's Players icon opens P1 to P4 with picture or
glyph, battery and connection; Move up / down reorders (the P numbers follow), Test rumble and Identify buzz only that
controller, Rumble Off stops the game's rumble, Controller settings opens Steam's page for that controller; plugging or
unplugging a controller updates the list without leaving the pane. The tour's notes for `quickSwitch3503` and
`players3503` say what Steam gave.
## 3.5.3 Living room (Mark V milestone 5, branch m5/3503-living; `LIVING-ROOM.md`)

- **This game** (`CoreThisGame.tsx`, pure half `core3503Living.ts`): the game's own settings on its page (Game Info, under
  How long to beat) and in Quick Access > Core's game pane, which is now titled *This game · <name>*. Eternal's kit rows
  (Option B, crimson switch, `#4B545D` plate, no Steam blue): Use these settings, Display, HDR (As it is / On / Off),
  Frame cap (AMD), Sound output, Volume, Controller layout. A press steps to the next value; the last goes back to *As it
  is*. The hint under the rows says when it applies (*Applied now* for the running game, *Takes effect the next time this
  game starts* otherwise) and that it is put back when the game ends, even after a crash. Quick Access keeps Anti-Lag and
  Lossless Scaling under the rows; the old profile switch, frame-limit slider and HDR switch moved into the rows.
- **Sleep with a game running:** Power > Sleep in a game sleeps Windows through the agent with the game open (no sleep
  sequence: Big Picture is not on screen). On wake the game is brought back with *Welcome back*; a game that did not
  survive goes Home with one sentence. A toast id starting `wakehome-` navigates to `/library/home`.
- **Boot into Core:** Settings > Core > Power's Startup mode segments became one switch, *Boot into Core*, asked first
  both ways, with the Shift-at-sign-in way out in its description. It never makes Core the Windows shell.
## 3.5.3 Core performance overlay

The 3.5.2 in-game tour (`work/tour352/g/index.json`, page `ingame-perf-overlay`) proved Steam draws its performance
monitor natively: no HTML element in any of the five overlay documents, so no stylesheet can give it Core's look. Vonn
chose that Core draws its own overlay. Quick Access's **Performance overlay** (Off | FPS | Compact | Full) now drives
Core's overlay by default; Steam's monitor is turned off while it is on (never both), and Quick Access > Performance
keeps **Drawn by: Core | Steam** to use Steam's monitor instead (the 3.4.8 path, unchanged).

**What draws it.** The agent's HUD, which upstream Playhub already shipped (`LivePerformanceHud.cs`): a WPF window with
`AllowsTransparency` (a layered window), `Topmost`, `ShowActivated = false`, and `WS_EX_TRANSPARENT | WS_EX_NOACTIVATE |
WS_EX_TOOLWINDOW` checked after creation (it refuses to show without them), `HTTRANSPARENT` and `MA_NOACTIVATE`
answered, so it never takes focus or input. New in 3.5.3: `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` keeps it out
of screenshots, recordings and streams where Windows allows (Windows 10 2004 and later; the result is in the
diagnostics as `captureExcluded`). Consequence: it is also invisible to a Sunshine/Apollo or Remote Play stream.

**Core's look** (`LivePerformanceCoreLook.cs`, pure, painted by `LivePerformanceHudSurface.cs`): Option B panel
`rgba(11,13,18,0.94)`, 12 px corners, a 1 px `rgba(255,255,255,0.12)` hairline, Core's text `#E6EAEE` and grey
`#9AA4AE` labels, crimson `#E0314A` for the accent under "FPS" and the frame-time graph line, values right-aligned in
fixed columns (Segoe UI's default figures are tabular), no Steam blue. The upstream text-colour and transparent options
stay in the contract but no longer change the look.

**Levels** (the HUD's detail 1 / 3 / 4; the older detail 2 draws as Full without rows):

| Level | Shows |
| --- | --- |
| FPS | the frame rate |
| Compact | FPS; CPU % and GPU %, each with its temperature when a source answers |
| Full | FPS and frame time, the 5-second frame-time graph, CPU % / clock / temperature, GPU % / clock / temperature / hotspot, VRAM, RAM, power |

A row whose source never answered on this PC is left out; one that answered and then went quiet shows "—", so the panel
does not jump.

**Data sources** (nothing new installed, nothing injected into a game):

| Metric | Source |
| --- | --- |
| FPS, frame time, graph | PresentMon 2.6.1 (bundled since upstream, `Native/PresentMon`), which reads Windows' own ETW present events for the game's process: works for any DirectX/Vulkan/OpenGL game, no injection |
| CPU % | PDH `\Processor Information(_Total)\% Processor Time` |
| CPU clock | PDH `Processor Frequency` x `% Processor Performance` / 100 (Task Manager's "Speed") |
| GPU % | PDH `\GPU Engine(*engtype_3D)\Utilization Percentage` (the game's adapter) |
| VRAM | PDH `\GPU Adapter Memory(*)\Dedicated Usage`, capacity from DXGI |
| RAM | `GlobalMemoryStatusEx` |
| GPU temperature | AMD: ADL (`atiadlxx.dll`, the driver's own library) PM log sensor 8 (edge); NVIDIA: NVML. Already read for Usage since 3.4.5 |
| GPU hotspot, clock, power | AMD: the same PM log call, sensors 27 (hotspot), 1 (GFXCLK) and 23 (ASIC power); NVIDIA: `nvmlDeviceGetClockInfo`, `nvmlDeviceGetPowerUsage` |
| CPU temperature, CPU power | none: they need a kernel driver (PawnIO is only used by the handheld TDP code and is not read here); the rows stay out |

ADLX is not used by the agent (it is a C++ SDK; the plugin's `adlx_helper.exe` is for Radeon Chill and Anti-Lag). On the
RX 9070 XT the PM log sensor numbers come from AMD's ADL SDK and are unverified on RDNA 4 until the TV check.
Sensors are read only at Compact and Full (every 100 ms; the GPU library at most once a second).

**Size and place.** Layout units are 96-dpi pixels times a scale: the monitor's DPI, and never less than the game
window's height / 1080, so a 4K TV at 100 % still gets the 1080p size doubled; at 300 % the Full panel is 900 px wide.
Panels: FPS 136 x 68, Compact 236 wide, Full 300 wide. Corner: Quick Access > Performance > Corner (↖ ↗ ↙ ↘, top left by
default), 24 units from the edges of the game's window.

**When it shows.** Only while a game runs, the level is not Off and the game's own window (or its proven host) is the
foreground window: Big Picture, Warp, Launch Curtain and any other window in front hide it (the HUD's foreground check,
a WinEvent hook). The Steam menu and Quick Access over the game hide it (`menuOpen`, the lease's `suspended`), and so does
Warp's root in Big Picture (`core-launch-screen`). Mode transitions (Desktop / Gaming) and sleep revoke it. **Anti-cheat
safe mode:** while it is engaged, no PresentMon session starts, the game process is not opened and the overlay stays
hidden (status `AntiCheat`), whatever the pause list says; there is a race of up to one detection sample at a game's
launch, as for every paused feature.

**Exclusive fullscreen.** A layered window cannot draw over a true exclusive-fullscreen swapchain (Windows hands that
game the display). Borderless and fullscreen-optimised games (flip model, the default on Windows 10/11 for most DirectX
games) are fine. A game that forces exclusive fullscreen shows no overlay; use borderless, or Steam's monitor (Drawn by:
Steam), which is drawn inside the game.

**Contract.** `/core/quick` adds `overlay.corner` / `corners` and `overlay.source` / `sources`; `POST /core/quick` takes
`overlayCorner` and `overlaySource` (QUICK-SETTINGS.md). The plugin drives the HUD through the existing lease
(`livePerformanceRuntime.ts`, `/session/live-performance`), which now answers `hud: {visible, level, rect, sensors,
captureExcluded, stage}`. Files: agent `LivePerformanceCoreLook.cs`, `LivePerformanceHudSurface.cs`,
`LivePerformanceHud.cs`, `LivePerformanceController.cs`, `LivePerformanceSystemUsage.cs`, `GpuTemperature.cs`,
`QuickSettings.cs`; plugin `src/core3503Perf.ts`, `src/coreQuickOverlay.ts`, `src/coreQuickPanel.ts`, `src/api.ts`,
`src/quickSettings/livePerformanceRuntime.ts`, `src/ControlCenter.tsx` (Performance pane).

**Tour check.** The in-game pass's `ingame-perf-overlay` page switches to Full and records `perfOverlay3503`: Core's
overlay window up at Full, its rectangle in device pixels, the sensors that answered, capture exclusion (or that Steam's
monitor is the chosen drawer, or that anti-cheat safe mode hides it). It fails when Core's overlay is chosen and its
window is not up at the level asked. `perfOverlay3502` is still written after it. The user's level is put back.

Tests: `Source/CoreHealth.Tests` (`Core3503PerfTests.cs`: levels, rows, formatting, size, corners, contract),
`tests/core3503-perf.test.mjs`. Windows-only (not run here): `LivePerformanceHud.Tests` (render), `GamingModeAgent.Tests`.

TV checks:
1. Quick Access > Core > Performance overlay FPS / Compact / Full in a borderless game: Core's panel in the top left at
   each level (dark panel, hairline, crimson line under FPS, crimson graph at Full); Steam's monitor never shows.
2. Quick Access > Performance > Corner: each of the four corners.
3. Compact and Full on the RX 9070 XT: GPU temperature, hotspot, clock and power plausible against AMD Adrenalin's
   overlay (the PM log sensor numbers are unverified on RDNA 4); CPU clock near Task Manager's Speed.
4. Open the Steam menu and Quick Access over the game: the overlay goes; close them: it is back. Launch a game: nothing
   over Warp.
5. A game that starts anti-cheat safe mode (agent.log "Anti-cheat safe mode engaged"): no overlay, and the game runs.
6. Drawn by: Steam: Core's overlay goes, Steam's monitor shows the level; back to Core: Steam's monitor goes.
7. A Win+Alt+PrtScn or Steam screenshot in a game: the overlay is not in it.
8. The in-game pass: `perfOverlay3503` reads "Core's overlay up at full; rect ...; sensors ...".

## 3.5.4 fixes (Vonn's 3.5.3 tours and Library video; `core3504.ts`, `tests/core3504.test.mjs`)

Evidence: the 3.5.3 UI tour (`work/tour353/a`, 0 failures, index.json `perf` and `loadCost`), the in-game tour
(`work/tour353/g`, 3 failures), the 3.5.1 and 3.5.2 tours for comparison, the in-game snapshots
`core-ui-snapshot-ingame-20261213-200929.json` (Steam menu), `-200936` (Quick Access) and `-200947` (performance overlay),
agent.log of 13 Dec (UI tour 19:58-20:09, in-game tour 20:09-20:10, -05:00) and Vonn's Library video (`vid3504/9233.mp4`).

### 1 and 2. The in-game Steam menu: one document, the overlay's

- **Cause.** While the overlay's menu is open over a game Steam has two `MainMenu` documents: Big Picture's own menu
  window (`MainMenu_uid2`: 240 px wide, its rail at x -240 when closed, not focused, with its own stale `.gpfocus` on its
  game row) and the overlay's (`MainMenu_uid61`: 1347 px wide, focused). Big Picture's slides in now and then (the
  222/240 px lines). 3.5.3 measured, hooked, force-rendered and logged both as "the in-game menu" (agent.log 20:09:20-30:
  every "8 rows ... Walkthrough missing (anchor guides)" line at 222/240 px is `uid2`; the 56 px lines are `uid61`, which
  stayed at 9 rows after 20:09:23), and the tour's `measureOverlay` took the first open one. In the menu step and in the
  walk Big Picture's menu had just slid in (20:09:25.57 and 20:09:29.86, right after the tour's Down on the overlay's game
  row), so the tour read Walkthrough and the focus in a document the user does not see, and every forced render of
  Big Picture's menu list was one more chance to pull Steam's focus out of the overlay.
- **Which document carries the row.** The overlay's: it is the menu the user sees in a game. Every popup Steam opens
  for a window is named `<Name>_uid<N>`, N being that window's id; Big Picture's (main window, toasts, menu, Quick Access)
  carry the lowest id (`menuDocRoles`). The layout loop looks at the overlay's menu documents first, and at Big Picture's
  only while no overlay menu has its list open (`bigPictureMenuLooked`): no measure, hook, forced render or log line for
  it meanwhile, and a focus move in it hooks nothing. Each line names its window ("...; game overlay menu" /
  "...; Big Picture menu"). The tour reads `pickInGameMenu` (open and focused first, then the newest window), never
  Big Picture's menu.
- **The walk.** `walkMenuDown` reads the rows again after every press (a rail that draws its rows again hands over new
  elements: 3.5.3 compared against the first read), gives a press one more step before the focus counts as lost, and
  says where it went ("into the game's list", "Steam's focus went to Big Picture's menu", "no element holds Steam's
  focus").
- **The wrap.** The post-press wrap (`installWrapNav`) acts only where Steam's focus is (`rowStillHolds`): the row still
  carries Steam's mark, or the window holds the OS focus with its DOM focus in the row. A stale DOM focus in Big Picture's
  menu behind the overlay can no longer take Steam's focus into that window.
- Tests reproduce the snapshot: two windows, Big Picture's with a stale mark and DOM focus, the overlay's where Steam's
  navigator moves only `.gpfocus` (no focusin, DOM focus stale on the last row), and a rail that remounts its rows.

### 3. Core's performance overlay without frame data

- **Cause.** "status PermissionDenied, stage OnRender": the stage is only the HUD's last diagnostics stage; the status
  is the frame counter's. PresentMon's ETW session needs administrator rights or the local "Performance Log Users"
  group, the agent runs as the user, and the HUD hid the whole panel on any status but Ready, Busy or NoData.
- **Core Setup** (`FrameCounterGroup.cs`, rules in `Shared/FrameCounterAccess.cs`): adds the installing user to
  Performance Log Users by its well-known SID `S-1-5-32-559` (the group's name in the Windows language is looked up,
  never typed), once. Core Setup runs as the user (`asInvoker`), so it starts a copy of itself elevated
  (`--grant-frame-counter <user SID>`, the SID taken before elevation) only in an attended install; the TV's unattended
  update never prompts. The copy calls `NetLocalGroupAddMembers`; the user's own setup writes the marker
  `HKCU\Software\Eternal\Core\FrameCounterAccess` (`added`, `member`, `declined`, `failed:<code>` with the time). Asked
  once: after added, member or declined it never asks again; a failure is tried on the next attended install.
- **The agent** (`FrameCounterAccessProbe.cs`) reports `frameAccess` on `/session/live-performance`: `granted` (this
  sign-in's token has the group), `signout` (added; Windows applies it at the next sign-in), `declined`, `missing`,
  `unknown`, and `frameAccessStamp` while a sign-out is pending. With frames refused (PermissionDenied or
  ProviderUnavailable) the overlay stays up with the sensors and FPS "—" (`FrameCounterAccess.Drawable`; the controller
  keeps feeding the HUD from the sensor loop).
- **Core's words.** Quick Access > Performance shows one line under the level (`frameAccessLine`: "Sign out of Windows
  and back in to turn on the frame rate.", "Run Core Setup again and allow the frame counter ...") and one toast per
  marker (`frameToastDue`, "Frame counter notice" deferred hook). The tour's `perfOverlay3503` passes an overlay up at the
  asked level with sensors while frames are refused, naming why.

### 4. Library scroll cost

- **What the numbers say.** Every 3.5.3 Library walk is at or below 3.5.1 except Library > Completed: `ui-pass` 41.9 ms/s
  (1.6 passes a second, about 26 ms each; 3.5.1: 10.2 ms/s, one pass of 12.7 ms). Of that, the timed parts (`pass-*`,
  `has-marks`) account for about 11 ms/s; 30.7 ms/s was spent in parts of the pass no counter named. The longest frame
  (141.5 ms) and the long tasks on All games are not Core's (`longTaskCoreMs` 0, "window:unknown").
- **What changed.** Every part of Core UI's pass is now timed on its own (`labels`, `context-menus`, `settings-guard`,
  `chrome`, `watchers`, `home-tabs`, `wide`, `game-hero`, `media`, `qam`, `dialogs`, `library-bars`, `achievements`,
  `menu-downloads`, `nav-watch`, `logo`, `top-bar-note`, `qam-size`, `sweep`, `orbs-update`, `probe`), the tour's backend
  keeps the 60 costliest counters (it kept the first 30 in arrival order), and index.json's Library line ends with
  "Core's top costs during the Library scroll: ..." (`coreTop`, `coreTopLine`; the pass's unaccounted part as
  "ui-pass (rest)"). On the 3.5.3 tour it reads "ui-pass (rest) 30.7 ms/s (library-completed), has-marks 9 ms/s
  (library-completed), library-badges 4 ms/s (library-all-games)".
- **Unverified.** No part was proven to be the cost without a TV run, so nothing was removed on a guess; the next
  tour's line names the part. The Media and Downloads fix below also stops one pass source on those pages.

### 5. Tour warnings

- **settings-core-power, toggles.** Eternal's kit switch (Living room's Boot into Core) is Core's approved toggle: the
  check measures its own track (crimson on, `#4B545D` off, its own size) instead of calling it foreign.
- **media, "arrived without a capture or Core's empty state (reader: hold)".** Real cause: every Big Picture document
  carries the page attribute, and the one shared hold was fed by each: the main window (no tiles yet: the empty clock
  starts) and then the closed popups, whose windows are hidden, which the hold reads as "covered" and restarts its wait
  on every pass. It never answered "empty". Only the main, non-overlay window judges (and resets) Media's and Downloads'
  holds now (`holdReaderDoc`); 3.5.3's extra pass could not help.
- **ingame-controller, stars.** The Control Map is plain `#000000` by Gemini's spec: a point under its card is not asked
  for stars.

### 6. The Library strip (focused title, "N GAMES")

- **(a) Stale title and lag.** The title came from whatever held the focus at the button's release (the previous tab's
  cover, still connected for a frame) and changed only on the next focus move. It is now cleared in the frame the open
  tab changes (`tabKey`: the selected tab's text and count, the count being read in that same frame), set only from a
  focused cover that is on screen and inside the open tab's grid (`tileNamesStrip`, `titleTileOk`), and read again on the
  next two frames and at 120, 300 and 600 ms after the tab mounts.
- **(b) The start cut at the screen's edge.** The strip is `position: fixed`, placed at the grid's left in window
  coordinates; inside a page layer that is a fixed element's containing block that left is counted from the layer, so
  the strip ran off the screen. It is now kept inside the window (`clampStrip`) and corrected by where it lands after
  placing (`stripCorrection`). The row is one flex line (`space-between`, `baseline`, 24 px gap), the title `flex: 1;
  min-width: 0; text-align: left; direction: ltr`, ellipsis at the end only, the count `flex-shrink: 0`. No text is
  stripped from a title ("100% Orange Juice" stays whole). Not proven on the TV which of the two placements caused the
  video's "...acy Edition".
- Tour check `libraryStrip3504` on every Library capture: the title equals the focused cover's name in the open tab
  (empty when none), and neither the strip nor its title starts left of the screen.

Tests: `tests/core3504.test.mjs`; `Source/CoreHealth.Tests` (`Core3504FrameAccessTests.cs`). Windows-only, compile-checked
on Linux against stubs: `FrameCounterGroup.cs`, `FrameCounterAccessProbe.cs`, `LivePerformanceController.cs`.

TV checks (3.5.4):
1. In a game, the Steam menu: Down from the game row to Exit one row per press, Up back, Down on Exit goes to the top;
   Walkthrough under Guides at once and staying while you move; agent.log's menu lines end "game overlay menu".
2. Run Core Setup by hand once: one Windows permission prompt for the frame counter; then a toast at the next Gaming
   Mode start says to sign out and back in; after that, Quick Access > Performance overlay Full shows FPS. Before the
   sign-out the overlay shows CPU/GPU without FPS, and Quick Access says why. An update from the TV never prompts.
3. Library: COMPLETED to ALL GAMES and across VR to RETRO: the title empties at once and names the new tab's focused
   cover, never the previous tab's; moving across covers the title follows the lift. "Batman: Arkham Asylum Game of the
   Year Edition" and "100% Orange Juice" start at their first letter.
4. Media with no captures: Core's empty state; Settings > Core > Power: no toggle warning; both tours: the Library line
   ends with "Core's top costs during the Library scroll".
## 3.5.4 Core game settings (Mark V, branch m5/3504-gamesettings; `GAME-SETTINGS.md`)

- **One pane for the game** (`CoreGameSettings.tsx`, pure half `core3504GameSettings.ts`): Quick Access > Core's game pane,
  now titled *Game settings · <name>*, and a game's page (Game Info, under How long to beat). Eternal's kit rows (Option B,
  crimson `#E0314A`, the `#4B545D` plate, no Steam blue) in four groups, each with a small uppercase heading: **Display &
  HDR** (3.5.3's This game rows, `CoreThisGame.tsx` with the frame cap omitted), **AMD Radeon** (Radeon Chill frame cap,
  Radeon Super Resolution, Fluid Motion Frames, Anti-Lag, Radeon Boost, Image Sharpening and its strength, Enhanced Sync,
  Wait for vertical refresh; only rows the GPU supports, the group hidden on other GPUs), **Lossless Scaling** (Use, Scaling,
  Scale, Scale factor, Frame generation, Multiplier, Flow scale, Sharpness, Capture; only when it is installed),
  **OptiScaler** (state, Install after a ban warning, Update to, the upscaler per API, FSR version, Frame generation, Output
  scaling, Sharpness, Remove and restore original files; refused in games with anti-cheat). The separate Anti-Lag and
  Lossless Scaling switches of 3.4.8 are gone from the pane. A press steps to the next value; AMD rows go As it is / On /
  Off. Results are one plain sentence in crimson (never a code).
- **Tour:** the Quick Access pass opens the game pane when a game runs (`qam-core-game-settings`; skipped with "no game is
  running" otherwise) and records `gameSettings3504`: groups shown, the AMD controls supported, whether Lossless Scaling
  was found and OptiScaler's state for that game (`data-core-game-settings`, `data-core-gs-groups`, `data-core-gs-amd`,
  `data-core-gs-ls`, `data-core-gs-opti`).
- **How long to beat** follows HowLongToBeat's current search (`/api/search/site`, the new body; learned from HLTB for Deck,
  MIT).
## 3.5.4 Home pane (Mark V, branch m5/3504-home)

HA Deck's features (Vonn's installed Decky plugin) brought into Core: the house in Quick Access, through Home Assistant,
in Core's design. Sources: plugin `src/core3504Home.ts` (pure: answer, groups, rows, words, refresh, tour check),
`src/CoreHome3504.tsx` (the tab, the picker, the settings block), `main.py` `core_home_state` / `core_home_service` /
`core_home_favorites`; agent `MarkIIIHost.HomePane.cs` (routes); `Shared/HomePane.cs` (rules) and
`Shared/HomeAssistantRest.cs` (Home Assistant's REST API). Tests: `Source/HomePane.Tests`, `tests/core3504-home.test.mjs`.

**Where it lives: its own Quick Access tab, after Jarvis's** (`HOME_TAB_ID` 0x484D45, the Tabler house icon). Not a pane
of Quick Access > Core, because:

- Quick Access > Core is full: its tallest panel is 634 of the TV's 637 logical pixels (3.5.3 Quick switch). A row to
  open a Home pane would push it past the budget, and the title line already carries Jarvis, the alerts and Players.
- A house is a list (a dozen lights, switches, sensors, each light with two sliders when on): it needs the whole column
  and its own scroll. As a tab it gets the full 637 px: the title line (40 px) plus 12 rows of 48 px before anything
  scrolls (`homeRowsBeforeScroll`).
- It is reached in one press from the rail, like Jarvis, and keeps Quick Access > Core (the PC's own quick settings,
  which other 3.5.4 work is changing) untouched.
- `qam.ts` now places Core's extra tabs after Core's in their listed order (Jarvis, then Home); before, each extra was
  inserted straight after Core's, which would have put Home ahead of Jarvis.

**What it shows.** The entities the user chose, in the user's order, grouped Lights, Switches (switches, input booleans,
fans), Automations, Scripts, Scenes, Sensors (sensors, binary sensors) and Security. Each row is an Option B row in
Eternal's kit (transparent at rest, the `#4B545D` plate and the 3 px crimson `#E0314A` bar on focus, Core's crimson
switch; 48 px in Quick Access, where the kit's full-page rows are 56), with Core's Tabler icon for its kind:

| Kind | Row | A does |
| --- | --- | --- |
| Light | switch, brightness under the name; when on, Brightness (1-100 %) and Colour temperature (the light's own kelvin range) sliders, each only when the light supports it | `light.turn_on` / `light.turn_off` (by its state); sliders `light.turn_on` with `brightness_pct` / `color_temp_kelvin`, sent 350 ms after the slider stops |
| Switch, input boolean, fan | switch | `<domain>.toggle` |
| Automation | switch (enabled) and **Run now** beside it | `automation.toggle`; Run now `automation.trigger` |
| Script | Run / Running | `script.turn_on` |
| Scene | Activate | `scene.turn_on` |
| Sensor | value with unit (21.4°C, 48%) | nothing |
| Security (locks, alarm panels, covers, and any switch, script, scene or automation whose name, id or device class says lock, garage, gate or alarm) | state in Core's words (Locked, Armed, Closed) with a lock glyph, "That one needs your phone." | **nothing**: shown, never driven |

**The household rule.** Security actions need the phone confirmation, so the pane never drives a security entity. The
agent decides, not the plugin: before every call it reads the entity again from Home Assistant (`GET /api/states/<id>`),
classifies it (`HomePanePolicy.IsSecurity`) and refuses a security entity whatever the plugin asked (`"security"`,
logged as "a security entity was refused in Core (nothing sent)"). A light is never matched by name (a "porch door
light" stays a light); everything else errs on the side of refusing, like Jarvis's guard. Covers are all treated as
security (blinds included): a garage door is a cover, and telling them apart by device class alone is not safe enough.

**Data: the agent only.** The plugin never sees the token. `GET /home/state` (`?view=picker`, `&domains=light,switch`),
`POST /home/service {entityId, action, value}`, `POST /home/favorites {favorites}`, loopback only. The agent uses
Jarvis's address (`gaming.jarvisHaUrl`, default `http://serverv3:8123`) and long-lived token (`jarvis-secrets.json`,
DPAPI) with Home Assistant's REST API: `GET /api/states`, `GET /api/states/<id>`, `POST /api/services/<domain>/<service>`
and `POST /api/template` (rooms). Deadlines 8 s per call (6 s for rooms); every failure is a word (`not-set-up`,
`unreachable`, `token-refused`), never an exception. Logs say what and how (`Home: light.turn_on (ok).`, the read's
status when it changes), never the token, a state or an answer.

**Refresh.** Every 30 s while the pane is on screen (`createHomeRefresh`: the tab mounted and its window visible), at
once when it opens or becomes visible, and once 1.2 s after a press (Home Assistant can take a moment to report the new
state). Nothing runs while Quick Access is closed or on another tab; the agent has no timer of its own for Home.

**Favourites and rooms.** *Choose what Home shows* (the last row of the pane, and Settings > Core > Home Assistant) opens
the picker: every entity of the domains above, as Core switches, saved at once. Grouped by room when Home Assistant's
area registry answers: the registry itself is only on the websocket API, so the agent renders `area_name()` for every
shown entity through the template endpoint (cached ten minutes); without it (an older Home Assistant, a refused
template) the picker groups by kind. At most 48 favourites, kept in `config.json` (`gaming.homePaneFavorites`), which the
console backup copies with the rest of `%APPDATA%\GamingMode`. Before anything is chosen the pane says so and offers the
picker. A favourite Home Assistant no longer has is counted in one line, not shown.

**States, in Core's words.** Not set up (no token saved): "Home Assistant isn't set up", the hint and a row that opens
Settings > Core > Home Assistant. Unreachable (closed port, timeout, an address that is not Home Assistant, the agent
down): "Home Assistant isn't answering. Core couldn't reach http://serverv3:8123. Check that the server is on." Token
refused (401/403): "Home Assistant refused Core's token" and where to save a new one. A failed press: one sentence.
No raw error ever reaches the screen.

**Settings > Core > Home Assistant** now opens with *Home in Quick Access*: Home Assistant's address and the long-lived
token (Steam's keyboard; saved through Jarvis's own calls `core_jarvis_connection` / `core_jarvis_secret`, sealed by the
agent and never shown again: one connection serves Jarvis and Home), then *Choose what Home shows*. The automations and
the MQTT bridge follow as before.

**Tour.** The Quick Access pass names the tab `qam-home` (`HOME_QAM_TAB`, `ownQamTabs().home`, `qamPageIs`) and its
capture records `homePane3504`: the state, how many entities it drew and their domains. It fails only when a security
row carries a control or the rows drawn differ from the count the pane reports.

**Credit.** HA Deck (BSD-3-Clause, Copyright (c) 2026, Marker284): the feature set (lights with brightness and colour
temperature, switches, input booleans, fans, automations, scripts, sensors, a 30-second refresh only while open) and
the colour modes that mean a light dims. Core's own code; no HA Deck code was copied. Not taken: its phone-browser setup
server (Core sets up from the TV), climate and fan speed controls.

Unverified until Home Assistant runs on the server (everything live is):

- Every call against a real Home Assistant: `/api/states` size and speed on Aincrad, service calls, the template
  render of `area_name()` (its syntax is Home Assistant's documented template API; the answer shape is assumed to be
  the rendered JSON text).
- `color_temp_kelvin` / `min_color_temp_kelvin` / `max_color_temp_kelvin` (Home Assistant's current names); the mired
  fallback is for older installs.
- Whether Steam keeps a Quick Access tab mounted while another tab or the closed menu is showing (the refresh also
  watches the window's visibility, so it stops either way).
- The sliders' look in Quick Access (Steam's `SliderField`, Core's slider styles).

TV checks (once Home Assistant runs):
1. Before setup (no token): Quick Access > Home says "Home Assistant isn't set up"; *Set up Home Assistant* opens
   Settings > Core > Home Assistant. Type the address and the token there; Home fills in within 30 s.
2. *Choose what Home shows*: rooms as headings (or kinds), switches turn crimson; back in the pane the chosen entities
   show in that order. Restart the PC: the choice is kept.
3. A light: A turns it on and off; Brightness and Colour temperature move the light; the row's percentage follows.
4. A switch, an input boolean, a fan: A toggles. An automation: the switch enables/disables, *Run now* runs it. A
   script runs; a scene activates. Sensors show their values and units.
5. Add the front door lock, the alarm and the garage door: they show their state with the lock glyph; A does nothing,
   Home Assistant's logbook shows nothing.
6. Change a light from the phone: the pane follows within 30 s while open. Close Quick Access for a minute: no
   `/api/states` requests in Home Assistant's log meanwhile.
7. Stop Home Assistant: "Home Assistant isn't answering ... http://serverv3:8123". Revoke the token: "Home Assistant
   refused Core's token".
8. The UI tour's Quick Access pass: `qam-home` is captured and `homePane3504` reads the state, the count and the domains.
## 3.5.4 Achievement sources (Mark V, branch m5/3504-achieve; `core3504Achieve.ts`)

Spec: `MARK-V-ACHIEVEMENTS.md` (the five-tier ladder, the toast look). Reference: Achievement Companion 0.47.0, a Decky
plugin for the Steam Deck; its trophy and achievement file parsers are ported under BSD-3-Clause (credit and notice in
`quick_settings/core_achievement_sources.py` and both `THIRD-PARTY-NOTICES.md`). None of its artwork, fonts, native
helpers or GPL-2.0 emulator icons are used. RetroAchievements stays The Collector's (its bridge, `coreRaToasts.ts`).

- **Why Python in the plugin, not C# in the agent.** The data is read for the plugin's own screens (toasts, Home, the
  ROM page) and only while a game runs; the backend already owns Core's toasts (`core_notify_emit`). A Python module in
  `quick_settings/` ships with no list change (`build-update-preview.ps1` takes every `quick_settings\*.py`), is tested
  on Linux with synthetic files and needs no agent round trip. Module-level imports are only Decky's frozen stdlib
  (`tests/decky_frozen_stdlib.txt`, copied from The Collector; checked by `tests/test_core3504_achievement_sources.py`);
  the XML is read with `xml.parsers.expat` (ElementTree is not in the frozen Python, expat is), imported where used.
- **Sources and paths (Windows, EmuDeck for Windows).** Emulators are found like the agent's `EmulatorProbes.Locate`: the
  exe a script in EmuDeck's `toolsPath\launchers` names (`$emulatorFile`, from `%APPDATA%\EmuDeck\settings.ps1`'s
  `toolsPath` line), else `%APPDATA%\EmuDeck\Emulators\<RPCS3 | shadps4-qt | xenia>\<exe>`.
  - RPCS3 (PS3): `<exe dir>\dev_hdd0\home\<user>\trophy\<NPWRnnnnn_nn>\TROPCONF.SFM` + `TROPUSR.DAT` (`config\vfs.yml`'s
    `/dev_hdd0/` honoured; the user is `GuiConfigs\persistent_settings.dat`'s `active_user`, else the only one, else
    `00000001`).
  - shadPS4 (PS4): data folder `<exe dir>\user`, else `%APPDATA%\shadPS4`; the set `trophy\<NPWR>\Xml\TROP.XML` and the
    user's copy `home\<user id>\trophy\<NPWR>.xml` (unlockstate, timestamp); older builds
    `game_data\<title>\TrophyFiles\trophy*\Xml\TROP.XML` with the same attributes.
  - Xenia Canary (Xbox 360): storage is the exe's folder with `portable.txt`, else `Documents\Xenia`; each title's GPD
    `content\<XUID>\FFFE07D1\00010000\<XUID>\<TITLEID>.gpd` (the dashboard's `FFFE07D1.gpd` is skipped).
  - PCSX2: skipped. Achievement Companion only styles PCSX2's RetroAchievements toasts; RA is The Collector's.
- **Read-only.** Bounded reads, cached by size and time; nothing is written to emulator data. Hidden, locked trophies
  leave the backend without title or description. Callables: `core_achsrc_state`, `_save`, `_summary`, `_poll`,
  `_popups` (`main.py`; settings `core-achievement-sources.json` in Core's settings folder: `local`, on by default).
- **Unlock toasts.** Every 5 s while a non-Steam shortcut runs (never otherwise) the frontend asks `core_achsrc_poll`;
  the backend lists processes by a Toolhelp snapshot (no process opened) and reads only the emulators running
  (`rpcs3.exe`, `shadPS4.exe`, `xenia_canary.exe`). The first read of a session is the baseline; each later new unlock
  (not dated more than 90 s before the session) goes through `showCoreToast` / `coreToastSend.ts` with Core's chime.
  `decorateToast` keeps a payload's own tier and kicker (new in 3.5.4) so the grade's tier survives.
- **The grade ladder (decided here).** No share of players is known locally, so a PlayStation grade stands in for rarity,
  in the ladder's own order: bronze Standard, silver Rare, the third grade Ultra rare, platinum Mastered (a platinum
  needs every other trophy: the set's 100 %). A set without a platinum and an Xbox 360 title are Mastered by the unlock
  that completes them; other Xbox 360 achievements are Standard (gamerscore is points, shown as "10 G"). Locked rows are
  Progress. Kicker: "Trophy unlocked · Rare" / "Achievement unlocked · 10 G". Grade names are never shown (the plugin's
  sources never carry the colour word); the tier, pill and bar say it.
- **The emulators' own pop-ups.** Settings > Notifications > Console achievements: "Hide <emulator>'s own pop-ups" per
  emulator, on the backup leg: copy to `%APPDATA%\GamingMode\emulator-backups\<emulator>\<stamp>-popups\` first (never
  over an existing copy), replaced only if unchanged since read, refused while the emulator runs or when processes can't
  be listed; only an existing line changes (BOM and line endings kept), none is added. Switches: RPCS3 `config\config.yml`
  `Show trophy popups:`; shadPS4 `user\config.toml` `isTrophyPopupDisabled` (or `config.json`'s
  `trophy_popup_disabled` / `notification_popup_disabled`); Xenia `xenia-canary.config.toml`
  `show_achievement_notification`.
- **Home > Achievements.** Recent unlocks and Closest to 100% take these games beside Steam's and RetroAchievements', with
  a PS3 / PS4 / 360 chip and the tier's bar and pill; each game is matched by name to its Steam shortcut for its cover and
  page.
- **The game page.** A "Trophies and achievements" Overview card on The Collector's ROM page (its registry, like How long
  to beat), when the ROM's name and console match one game: earned / total, the crimson hairline and up to 24 rows with
  the ladder (`#4B545D` plate on focus). Steam's own page for a non-Collector shortcut is not changed.
- **Achievement Companion.** When Core's sources are on and Decky has Achievement Companion loaded, the section says both
  draw pop-ups (each unlock pops twice) with one button to the plugin list (`/decky/settings/plugins`). Core never
  changes, disables or reads the other plugin (only whether its folder holds a `plugin.json`).
- **Online accounts (PlayStation Network, Xbox network).** A read-only data model (`cleanOnlineTitles`, `OnlineTitle`) and
  a disabled row; no sign-in and no token storage in this build (Vonn decides). The backend forces `online` off.
- **Tour.** `achievementSources3504`: on/off, emulators detected, sets and unlocks per source, recent count, toasts and
  polls.

Unverified (no Windows emulator data in the build environment): the Xenia profile folder layout and its config key's
presence, shadPS4's current Windows data layout and users, RPCS3 per-game configs that override the pop-up switch.

TV checks: Settings > Notifications > Console achievements lists RPCS3 / shadPS4 / Xenia as found; with Achievement
Companion loaded, the note and its button open the plugin list; hide RPCS3's pop-ups (a copy appears under
`%APPDATA%\GamingMode\emulator-backups\rpcs3`); in a PS3 game earn a trophy: one Core toast with the tier kicker and the
chime, no RPCS3 pop-up; Home > Achievements shows it with the PS3 chip; a ROM page for that game shows the card; the tour
note `achievementSources3504` lists what was found.

## 3.5.5 fixes (Vonn's 3.5.4 tours; `core3505.ts`, `tests/core3505.test.mjs`)

Evidence: the 3.5.4 UI tour (`work/tour354/a`, index.json: 1 failure, the Library strip warning on 7 pages, perf "pass-qam-size
23.9 ms/s (library-completed)", baseline "boot to Home 33.4 s (hand-off 18.9 s)"), the in-game tour (`work/tour354/g`:
"perfOverlay3503: Core's overlay not up (status Off, stage NotStarted)"), the 3.5.3 and 3.5.1 tours for comparison and
agent.log of 13 Dec (UI tour 23:00-23:12, in-game tour 23:12-23:13, the last boot 20:25, -05:00). Neither tour carries
its per-page JSON files, and no snapshot from the 3.5.4 tour (`core-ui-snapshot-20261213-2306*.json`) is among the
diagnostics (the newest are `-125839` to `-125918` and the in-game `-2009xx`): where a cause rests on index.json, the
captures and the code alone, it says so.

### 1. The Library title bar was empty

- **Cause.** Every warning was on a scroll walk's later capture (`-2`, `-3`, `-4`), never on a tab's first. 3.5.4 let a
  cover name the strip only when it was on screen and inside the grid the last pass recorded (`tileNamesStrip`), and
  measured it in the cover-focus handler. There Steam has moved its focus but not yet scrolled the cover in: Down onto
  row 3 of a 6-cover grid puts the focused cover below the 758 px window (row 3's top at 760), Up after a scroll puts
  it above, so the read emptied the title, and nothing read it again until the next focus move (which hit the same
  case). The recorded grid could also be the previous tab's (the pass is held back while the Library scrolls). The
  tour's check ran later, with the cover on screen, so it named a cover the title did not. The measure also brought
  back the forced layout 3.4.22 (Z1) had taken out of the focus handler.
- **Fix** (`coreFocusStrip.ts`). The focus path reads no layout: a cover names the strip when it is connected and is not
  the previous tab's (`tileAllowed`). The clear-on-switch stays: the strip reads the open tab's key again at every focus
  move (`keyOf`, built by `coreLibraryStrip.ts libraryTabKeyOf` from the tab's own count, so a switch seen before the
  pass still clears first), and the cover that named the previous tab is refused for 1.5 s while it is still connected
  (`STALE_TILE_MS`). After a refused cover the strip reads the focused cover again at 60/180/400/800/1400 ms
  (`STRIP_FOLLOW_MS`, the caller's `reread`); the pass's re-reads after a switch reach 1.6 s (`STRIP_REREAD_MS`), and
  the cover-focus guard reads the focused cover once more 180 ms after the last focus event (`coreCoverEdge.ts
  TRAIL_MS`, the title only). Placement (`clampStrip`, `stripCorrection`) is unchanged. The tour's `libraryStrip3504`
  asks for the strip's own rule plus the cover on screen at capture time.
- Tests build Steam's Library (tab row, a 6-cover grid of `LibraryItemBox` capsules with alt-text art, 300 px rows in a
  758 px window): a cover focused below and above the window names the strip (3.5.4: ""), a stale recorded grid
  refuses nothing, R1 clears in that frame and the old cover never names the new tab, and the focus path calls no
  `getBoundingClientRect`.

### 2. Library scroll cost: Quick Access's sizing pass

- **Cause.** `pass-qam-size` (one pass in Library > Completed, about 30 ms) is Quick Access's sizing (`coreUi.ts
  sizeQam`): it measures Quick Access's placeholder in the main window with `getBoundingClientRect`, a forced layout of
  the grid Steam is still adding rows to, on every pass, Quick Access open or not. It was the 3.5.3 tour's "ui-pass
  (rest) 30.7 ms/s", now named by 3.5.4's per-part timing.
- **Fix.** The pass sizes Quick Access only when it can matter (`qamSizeDue`): while it is open, when a Quick Access
  panel Core has not sized appears, or when a window's size changed; the open itself sizes it at once
  (`watchSideMenu`, counter `qam-size-open`). On the 3.5.4 tour's numbers Library > Completed drops from 67.4 to about
  19.6 ms/s (the counter sum the tour's "Core up to" reads), under 3.5.1's 19.3 + 0.3; to be confirmed on the TV.
- **has-marks 6.6 ms/s and ui-sync 4.8 ms/s** are each one pass in the tab-switch window (0.9 passes a second over 6
  documents, about 1.2 ms of `:has()` marks per document; `ui-sync` is the 1 s tick with the snapshot probe's scan),
  at the 3.5.1 and 3.5.3 levels (3.5.1 Installed-2: has-marks 7.3, ui-sync 5.5). They are tab-switch costs, not scroll
  costs, and were left alone. "Core ms/s" sums nested counters (a pass and its parts), which keeps tours comparable.

### 3. Core's performance overlay never started in the in-game tour

- **Cause.** "status Off, stage NotStarted" is the agent's controller with the overlay switched off (a configure with
  `enabled: false`; `LivePerformanceController` writes "Off" only then or at start with the saved level off) and the
  HUD reconfigured off. Two writers disagreed: the agent keeps the user's level in `/core/quick` and Quick Access's
  Core panel reads it every 5 s (Performance every 8 s), each read bringing the drawer to it (`api.ts readCoreQuick` →
  `syncOverlay`). The in-game pass set Core's overlay through the driver alone (and skipped even that when a remembered
  read said Full: `before === "full" ||`), so `/core/quick` still said Off and the next read turned the overlay off. A
  user's own choice could lose the same race: a read that left before the choice and came back after it put the old
  level back. agent.log has no live-performance line for the tour (the agent logs none).
- **Fix.** A `/core/quick` read syncs only when no overlay choice was made or is in flight since it left
  (`overlayPollMaySync`); the in-game pass reads the user's level from `/core/quick` and chooses Full, then puts the
  level back, through `/core/quick` like Quick Access (`api.ts chooseOverlayLevel`); `applyOverlayLevel` reads the HUD's
  state fresh before deciding nothing needs changing. With frames refused the agent keeps the overlay up with the
  sensors (3.5.4, unchanged). The in-game line now ends "; frame access <word>", and the agent logs "Performance overlay:
  frame counter access <word>" once per start.
- **The frame-counter grant.** Core 3.5.4 arrived as the TV's unattended update (agent.log 22:59:23 "Core 3.5.4
  downloaded and checked ...; the setup runs unattended", agent restart 22:59:42) and no attended Core Setup run
  follows, so the grant (asked only in an attended install) has not been offered. The agent did not log
  `frameAccess`, and the in-game read never got that far (status Off), so its value is not in the evidence.

### 4. game-parity: "tab row -40 px under the play bar on Steam, 8 px on the ROM page"

- **What -40 is.** Steam's play section is Core's 120 px box with a 40 px transparent footer room as its bottom padding
  (`game-playbar`: `height` 120, `padding-bottom` 40, `CORE_GAME_VIEW.footer`); the ROM page's measured row
  (`.romm-play-section-row`) has no such band. On the tab captures (screen two) Steam's tab row lies over that empty
  band, exactly 40 px, on three tours with three different games, so the parity compared Steam's padded box with the
  ROM page's row. At rest the gap is still 8 px on both (3.4.22's 756/764 and 758/766).
- **Not proven.** Why 3.5.1 passed with the same captures and 3.5.2 began failing is not shown by the evidence: the
  captures of both look alike (3.5.1 26 and 3.5.4 26: the tab row at the same place), Steam's client is the same
  build all day, and the tour's measurement did not change; the per-page JSON that would show the boxes is not in the
  evidence.
- **Fix.** The parity measures Steam's bar to its content where its footer band runs under the row
  (`rowUnderPlayBar`), and keeps the raw gap beside it (`rowBelowSection`, named in a failure line). Screen two then
  reads 0 px on Steam against 8 on the ROM page, inside the 8 px slack; a real overlap of the bar's content still fails.
  No layout was changed: shrinking the band on screen two would move the row on the scroll that turns the attribute on.

### 5. Media's empty state and its plate

- **"no captures and no empty state".** The capture shows Core's empty state (38-media.jpg). The tour's checks run on
  every document, and every Big Picture popup carries the page attribute (QuickAccess_uid2, MainMenu_uid2,
  notificationtoasts_uid2); since 3.5.4 only the main window draws the empty state (`holdReaderDoc`), so each popup
  read "no captures and no empty state". `mediaEmpty` and `mediaEmptyPlate` now judge Big Picture's main window only
  (`mediaCheckDoc`).
- **The plate (div._1f9_BgoyE1cjqyeKD8dh9u.Panel, bigPlate).** The capture shows the whole page as one #4B545D plate
  with the crimson line at its left. 3.4.20 (X6) and 3.4.21 (Y4) key their exemption on the root's
  `:has(.core-media-empty)`, which Core's sheet turns into a mark its pass writes at the pass's start, before Media's
  reader adds the empty state later in the same pass, and an empty Media page starts no further pass: the mark came late
  or never. Media's reader now marks the empty page's root (`data-core-media-empty-on`) and, in the same pass, every
  wrapper of the empty state and every focusable that is not a control, holds no image and is not Core's chrome
  (`data-core-media-plain`, `mediaPlainCandidate`); rule `media-empty-3505` clears plate, line and lift on them by
  plain attributes (five boosts, no `:has()`). One more pass follows the moment the empty state appears
  (`mediaFollowUpMs`), and the hold's re-check comes at 750 ms (the 700 ms confirm and a frame; was 1000).

### 6. Smaller findings

- **ingame-controller, stars.** 3.5.4 looked for the old preview card; the Control Map is `.core-control-map`, shown
  while the root says `data-core-ingame-focus="controller"`. Points inside its box (or all, when the box cannot be read
  while the root says so) are not asked for stars (`controlMapMarked3505`).
- **power-menu, stars at 12%,55%.** The capture shows the stars. Core's star canvas over Steam's modal backdrop is a
  later layer (pointer-events: none, so `elementsFromPoint` never lists it), not the backdrop's child; a live star
  canvas over the point that follows the backdrop in the document now counts as painting over it (`starsPaintOver3505`).
- **downloads-2, dlFooter (0 px under the last row).** The footer room was given by class path (`ItemLists > div > div`),
  which misses a list Steam nests otherwise (Scheduled over an idle page). `markDownloadsParts` marks each list's
  scroller from its rows (`data-core-dl-scroller`, the element the check reads) and the room follows the mark.
- **settings-core-notifications-6, focus left the screen once (below).** Steam's own Notifications page, a 66-step walk
  that reached the end; one step's focus was still below the window after the walk's 600 ms wait. Not reproduced from
  the evidence (no per-step data); left as is.
- **library-all-games-6, end not reached.** A tour limit: 80 steps (`SCROLL_MAX_STEPS`) over 1,652 games, about 276
  rows. A walk stopped by its own cap is marked `capped` and no longer warns.
- **home-achievements / home-apps, homeSettled.** Home's title kept `core-title-in` after its fade, so a Home tab
  entered with the user's move cleared read as a title still fading in. The title becomes still once its fade is over.

### 7. Boot to Home: the 18.9 s "hand-off"

From agent.log, the last boot before the tour (13 Dec 20:25, agent started 13.8 s after Windows): first frame
20:25:19.66; services checked 20:25:20.39-24.79 (4.4 s, one `sc.exe` call each, six of them refused without
administrator rights at about 310 ms each: ApxSvc, GraphicsPerfSvc, GameInputSvc, XboxGipSvc, NlaSvc, BITS); Decky's
helper environment and listener 24.79-26.93; Steam started 29.83; Steam's startup movie ready, Boot sequence finished
34.76 (15.1 s after the first frame: the agent's real hand-off); Core's plugin loaded 38.35 (Decky's plugin load); Home
first drawn at about 53.1 (33.4 s). The baseline's "hand-off 18.9 s" was the moment Core's plugin first read the cue
("handedOff"), i.e. its own load, not the agent's hand-off.

- **Changed.** `ProcessTools.StartService` skips the 250 ms wait and the second query when `sc.exe start` exits with
  access denied (5) or disabled (1058) (`StartRefused`): about 1.5 s off every boot before Steam starts. The backend
  passes the cue file's time as `handedOffAgeMs` (the agent rewrites the cue at its hand-off), and the baseline counts
  the agent's hand-off with it.
- **Not changed.** Decky's start (2.1 s) and the gap to Steam's start (2.9 s) were not proven in the code; Steam's own
  load and Decky's plugin load are outside Core; the 14.7 s from the plugin's load to Home's first draw was not split
  by the evidence (no plugin timing between them in agent.log).

Tests: `tests/core3505.test.mjs`; updated `tests/core3504.test.mjs` (item 6a: the off-screen and other-grid refusals are
withdrawn), `core3503` (`MEDIA_RECHECK_MS`), `core343`, `core345` (the off-Media removal also takes the plain marks),
`core348sys`, `core3502-m1`, `core3503-perf` (the overlay's choice path and the fresh read), `core3419library` (the
strip's call), `core3420ui` (Media's checks judge the main window), `coreUi` (loads `core3505.ts`) and
`tests/test_core_boot_cue.py` (`handedOffAgeMs`). Windows-only, compile-checked
on Linux against stubs: `AgentHost.cs`, `ProcessTools.cs`.

TV checks (3.5.5):
1. Library: scroll down and back up in Installed, PlayStation and All games: the title names the cover the lift is on at
   every step; R1 across the tabs: the title empties at once and names the new tab's cover, never the previous tab's.
2. Library > Completed scrolls smoothly; the UI tour's Library line ends with Core's top costs, no `pass-qam-size` near
   the top. Quick Access opens at its usual width at once.
3. In a game, Quick Access > Performance overlay: Off, FPS, Compact, Full each show at once and stay (wait 20 s with
   Quick Access open); agent.log shows "Performance overlay: frame counter access ..." at the agent's start. Run Core
   Setup by hand once for the frame counter (the TV's updates never ask).
4. A Steam game page and a ROM page: the tab row sits under the play bar alike; the in-game tour's parity passes.
5. Media with no captures: Core's empty state on the Starfield, no grey plate behind it, no crimson line at the left.
6. Downloads with a scheduled game: the last row clears the footer. Power menu and the Control Map: no stars warning.
7. A cold boot: the baseline's hand-off now reads about 15 s (the agent's), boot to Home a little shorter than 33.4 s.
## 3.5.5 foundations (Mark V milestone 2, branch m5/3505-foundations)

Five pieces that make every later change cheaper and safer, and one design written for a later Gauntlet release. Sources:
plugin `src/core3505Smoke.ts`, `src/core3505SteamLab.ts`, `src/core3505Locale.ts` (12 languages), `src/eternalKitBus.ts`,
`src/Core3505Foundations.tsx` (Steam wiring and the rows), `quick_settings/core_foundations.py` (the two files),
`tools/steam-lab-ci.mjs`; agent `MarkIIIHost.Foundations.cs`, `MarkIIIHost.ComponentUpdate.cs` (Undo),
`MarkIIIHost.ConsoleBackup.cs` (test restore); `Shared/CoreFoundations.cs`, `Shared/CoreComponentUpdate.cs`,
`Shared/ConsoleBackup.cs`. Tests: `tests/core3505-foundations.test.mjs`, `tests/test_core_foundations.py`,
`Source/ConsoleBackup.Tests` (`FoundationsTests.cs`), `Source/CoreHealth.Tests` (row order). Every new row is drawn with
Eternal's kit (Option B, crimson `#E0314A`, the `#4B545D` plate, no Steam blue, no `:has()` or `[class*=]`).

### 1. The update check (automated smoke test after every update)

When Core's plugin starts on a build it has not checked yet, it checks itself once, about 12 s after it loads (after the
update return has gone to Home), with no user action and in under ten seconds. A build is Core's version plus the version
of Core's plugin: a full update changes the first, a smaller update of Core's plugin alone the second
(`GET /core/update-check/facts` answers both; `core-smoke.json` remembers the last build checked, and
`core-version-seen.json` gives the version it came from before the first check).

| Step | Passes when | Never fails, only skipped or noted |
| --- | --- | --- |
| `agent` | `GET /core/smoke/conditions` and `GET /core/update-check/facts` answer within 4 s | |
| `routes` | Health (`GET /health/report`) answers | |
| `plugin` | Decky's verdict is Healthy, a heartbeat in the last 90 s, Core's plugin in Decky's installed list | |
| `core-ui` | Big Picture's document carries `data-core-ui="1"` | skipped while Core UI is off |
| `home` | Home's tab row or model is there | skipped during a game or away from Home |
| `quick-access` | Quick Access opens on Core's tab and closes again | skipped during a game, with a menu open, with the controller used in the last 8 s, the keyboard or mouse likewise, or on any press during the step (the menu is then left to the user) |
| `boot-cue` | the start-up sequence handed over (`core.baseline.bootCue`); fails when a cue is older than 20 s without hand-off | skipped when there was no power-on (an update restart is none) |
| `plugins` | Health's `plugin-failures` and `decky-plugins` rows are not attention (Gauntlet's failures, the plugins' heartbeat) | |
| `frame-counter` | the frame counter's permission is `granted` | otherwise a note |
| `backup` | backups have a destination | otherwise a note |

Agent calls run in parallel, each time-boxed; the whole run is held to 9 s. **Passing is invisible.** A failure shows
**one** toast: *Core 3.5.5 found a problem after the update: Home. Press to undo the update.* Pressing it asks *Undo the
update?* and goes back through the existing way back: the previous Core kept by the safety net (`core_update_rollback`,
`CoreRollback`, unattended setup) after a full update, or the previous plugin payload after a smaller update
(`POST /core/component/rollback?confirm=1`, below). With no way back the toast opens the details instead. The result goes
to `%APPDATA%\GamingMode\core-smoke.json` (written by the plugin's backend, validated by `core_foundations.py` to the
agent's own rules) and Health's **After the update** row (`update-check`: *All good*, *All good · 2 to look at*, or
*Didn't work: Home, Plugins* in attention; details name the Core or plugin version, where it came from and whether Undo
was offered; the row goes after two weeks). It sits beside the Mark IV Core check (SAFETY-NET.md), which stays: that one
waits five idle minutes and launches a no-op game; this one is the ten-second check right after the update.

### 2. Steam test lab (the Steam beta check)

Core cannot move Steam to the beta silently and never does: the channel stays the user's choice (Quick Access > Core >
Power > Steam channel, with its backup and rollback). What Core does:

- **(a) On the PC.** The agent's `GET /steam/channel/state` now also answers Steam's client version (`version`, read from
  Steam's folder as the Steam update job does) beside the branch. After every Steam client update (version or branch
  changed since the last run), when nobody has used the controller, keyboard or mouse for two minutes and no game runs,
  the plugin runs the UI tour's quick subset: Core UI's resolved class maps against `CORE_UI_MAP_SIGNATURES`, every key
  Core relies on (183 today: the signatures' keys and the selector table's `{map.Key}`), every selector target that
  resolves through a class map, every Core UI rule that applies (`buildCoreUiCss`), and key checks (Core UI's stylesheet
  present and last, Home reached at `/library/home` and drawn, Quick Access open on Core's tab), then puts Big Picture back
  on the page it was on. It compares with the last good run (`steam-lab.json`): anything missing is named in Health's
  **Steam beta check** row (attention: *Steam changed 3 things Core relies on*, with *Class maps gone*, *Keys gone*, *No
  longer matching*, *Checks failing*, *Pages not reached*) and in one toast. A clean run becomes the new baseline; a
  changed run keeps the old one until a later run is clean or the user presses *Use this check as the new baseline*.
  Settings > Core > Health > Advanced has the row: Steam's version and branch, the last result, *Check now*. A press
  during the run stops it and records nothing.
- **(b) In CI.** Steam's webhelper bundle cannot be fetched offline, so `tools/steam-lab-ci.mjs` reads the class-map
  snapshots recorded in `tests/fixtures/steam-class-maps*.json` (today one: the November 2026 live read), checks Core's
  signatures against the newest, and diffs the newest against the one before once two exist. The PC's check exports
  the key names it saw (names only) to `%APPDATA%\GamingMode\diagnostics\steam-lab\steam-class-maps-<steam version>.json`,
  in the fixture's format: copying one into `tests/fixtures` starts the Steam-to-Steam diff. Release step *Foundations
  tests (Decky plugin)*.

### 3. Small updates on

`componentUpdates` stays **off** by default (`console-backup.json`). Settings > Core > Updates (Steam's System page,
below Core's card) now carries **Small updates for Core's plugin**: *Core's Big Picture part updates on its own, without
the full installer. Leave it off until you have checked one on the TV.* While off, one line names the TV check. When on
and a component is offered: *Core's Big Picture part 3.5.6 is ready · Install*; when a previous payload is kept: *Undo the
last small update*. After a component install the plugins restart, the build changes, and the update check (above) runs
on it as `kind: "component"` with Undo through the kept payload. Undo puts `gaming-mode.previous` and its marker back
(`core-component.previous.json`, new in `ApplyToPayload`), copies the changed files into Decky's plugin folder, restarts
the plugins and records the undone version (`core-component-undone.json`), which is then not offered again
(`undone`); a newer one is.

### 4. Restore proof (Test restore)

Settings > Core > Backup > **Test restore** (shown once a backup exists): the newest backup is restored into a scratch
folder (`%LOCALAPPDATA%\Playhub\console-restore-test\test-<time>-<id>`), never over the live files; every file is hashed
against the manifest, every cleaned settings file must parse and hold no credential setting, and the scratch folder is
removed. *A restore would succeed: 1,234 files, 2.1 GB, 18 cleaned settings files read back.* Steam and the agent keep
running. BACKUP.md has the details.

### 5. Plugin kit version 2

`window.__eternalKit2` beside an unchanged version 1: every v1 member, plus a message bus (`bus.join(namespace)`:
`publish`, `subscribe`, `leave`) and `whenOpened(page, fn)`. PLUGIN-KIT.md, "Version 2".

### 6. Gauntlet containment

Designed in `GAUNTLET-CONTAINMENT.md` for a later Eternal-Gauntlet release (its own repository); nothing of it is built here.

### Unverified until the TV

The ten-second budget on the PC; whether Quick Access's open and close is noticeable (it runs only when nobody is at the
controller); Steam's `GetSystemInfo` field names (the agent's version comes first); whether a Steam client update keeps
Core UI's maps resolvable early enough for the first idle run; Undo after a smaller update with Decky holding the plugin
folder; the test restore's time on a share with tens of thousands of files.

### TV checks (3.5.5 foundations)

1. Update Core from the TV and leave the controller alone: nothing appears. `core-smoke.json` holds `"ok": true` and the
   build; Health > After the update says *All good*; agent.log has `Core update check: ... passed in N ms` under 10000.
2. The failure path has no safe trigger on the TV (tests cover it). If an update ever fails a step: exactly one toast,
   *... found a problem after the update: <step>. Press to undo the update.*; pressing it asks first, then Core goes back
   to the previous version with no window, and Health > After the update names the step.
3. With small updates on and a newer component of the same Mark published: *Install*, the plugins restart, the update
   check runs (`kind: "component"`), *Undo the last small update* brings the old plugin back and the same version is not
   offered again.
4. Settings > Core > Backup > Test restore: the percentage moves, then *A restore would succeed*; the live files'
   modified times are unchanged; `console-restore-test` is empty afterwards.
5. Settings > Core > Health > Advanced > Steam beta check > *Check now*: Big Picture visits Home and Quick Access and comes
   back; the row shows Steam's version and branch and *Nothing Core relies on changed*;
   `diagnostics\steam-lab\steam-class-maps-<version>.json` exists. After the next Steam client update, leave the PC idle
   for two minutes: the check runs by itself.
## 3.5.5 Search everything and error toasts (Mark V Wave 1, branch m5/3505-search)

### Search everything

One search across the console, in two places that share one panel (`CoreSearch3505.tsx`):

- **Quick Access > Core > Search**: the magnifier on Core's title line (after Players) opens the pane. Its field takes
  the focus, so A brings up Steam's on-screen keyboard; results update as you type (debounced 180 ms). Back returns to
  the main panel.
- **Steam's Search page**: Core's block above Steam's own results, following the top bar's field. Steam already lists
  the library's games there, so the block shows ROMs, music, mods, Core settings, Steam settings, Quick Access and Ask
  Jarvis. It is a React portal into a host Core inserts at the top of the page (`searchresults.GamepadSearch` through
  the class map), so the D-pad reaches it, the same way as the Downloads page's ROM rows.

Sources (`core3505SearchRuntime.ts`), each optional: one that is missing, throws or takes longer than 1.5 s answers
"Not available right now" (a quiet line under the results) and the others still show.

| Group | Source | A on a result |
| ----- | ------ | ------------- |
| Games | Steam's app overviews (`appStore.allApps`), installed and not, played recently first | the game's page |
| ROMs | the same overviews: a non-Steam shortcut in The Collector's collections (`collectorAppIds3427`) or one its mods bridge calls a ROM (`isRomApp`) | the ROM's page |
| Music | Awesome Mix when it is loaded (Decky's plugin list or its `__eternalAwesomeMixNowPlaying` record): its player, YouTube Music (podcasts, playlists), Your Music, and the track playing now | Awesome Mix's page by its route |
| Mods | The Collector's mods bridge (`window.__eternalCollectorMods`, v1) for the four ROMs played last and the one running: "Mods for <game>" and each installed mod's name with its target's label | the game's page (Forge's tab is there) |
| Core settings | `SETTINGS_PAGES_3505` and `SETTINGS_ROWS_3505`: every Settings > Core page and 33 rows, named in the 12 languages, with English synonyms | the page opens (Health at its sub-page), then the row is found by its mark (else its label), scrolled to the middle and focused |
| Steam settings | Steam's own page titles and routes once the settings merge has recorded them this session, else `STEAM_SETTINGS_3505` (English names, 24 routes) | `/settings/<page>` |
| Quick Access | Core's panes (main, Players, Usage, Audio output, Display, Game settings while a game runs), Jarvis's and Home's tabs, Steam's Notifications, Friends, quick settings, Performance, Help, Music | Quick Access opens on that tab (and pane) |
| Jarvis | always the last group while there is a query: **Ask Jarvis: "<query>"** | the query goes to Jarvis (`core_jarvis_chat`) and his Quick Access tab opens, where the answer shows |

Matching (`core3505Search.ts matchScore`): accent- and case-insensitive (NFKD, marks dropped, ligatures spelled out),
exact, title start, initials (number words and Roman numerals count whole: "rdr2", "gta5", "ff7"), a word start, every
query word a prefix in any order, a substring, one typo per word of four letters or more, letters in order close
together. Synonyms score a little lower than the name; a recently played or installed game breaks ties. Groups are
ordered by their best match, each capped (games 6, ROMs 6, music 4, mods 4, Core settings 6, Steam settings 4, Quick
Access 4).

**Nothing secret passes through search.** The sources are Steam's own app list, The Collector's collections, the mods
bridge (which never accepts or answers a path; target paths are never read into a result and mod names lose any
separator), Awesome Mix's public now-playing record and its routes, and Core's catalogues. Nothing is sent anywhere
until Ask Jarvis is picked. Awesome Mix exposes no library search to other plugins, so its tracks are not listed one
by one; a library bridge in Awesome Mix would be the follow-up.

### Plain-English error toasts with Ask Jarvis

One place turns a raw error into Core's words (`core3505Errors.ts` pure, `core3505ErrorsRuntime.ts` wiring):
`reportError(raw, { source, page, action })`.

- **Catalogue** (17 entries in the 12 languages): Core's service not answering, the home server, Home Assistant, a
  refused sign-in, no connection, too slow, a plugin that did not answer, a plugin install, Steam turning something
  down, a game that did not start, a full drive, Windows blocking it, something gone, update check, download stopped,
  Jarvis unreachable, and the generic "Something went wrong (E-1A2B)." for anything else. Each toast carries a short
  code as its kicker (`E-HOME-503`, `E-AUTH-401`, `E-DISK-ENOSPC`, `E-STEAM-ER15`; an unknown error gets four hex
  digits of its own text, so the same error keeps the same code).
- **Classifier**: an Error's name and message, a string, or an answer object's `reason` / `error` / `status` /
  `message` fields only (never anything else from it); the source decides what a bare connection failure means (the
  agent, a plugin, Jarvis, The Collector's server).
- **No storms**: the same code on the same page is shown once a minute (counted), at most three error toasts a minute
  in all; everything is kept in the recent list (30 entries).
- **Where**: Core's toast window (tone `core`, the code as kicker, "Ask Jarvis from Quick Access." while Jarvis is set
  up). The toast window takes no input, so Ask Jarvis lives where the controller reaches it: a card at the top of Quick
  Access > Core for ten minutes (its line, its code, **Ask Jarvis**, **Dismiss**) and **Recent problems** on Settings >
  Core > Health > Status (each with **Details**: page, what Core was doing, how often, the redacted raw text; and **Ask
  Jarvis**, whose answer shows under the entry). When Core does not draw toasts, Steam's toast is used and pressing it
  asks Jarvis.
- **Plugins**: a plugin's own toast whose body is a raw error (an error word and a technical mark: a stack frame, a
  path, braces, an errno, an HTTP status) is rewritten on its way through Decky's toaster (`coreToastFilter.ts`, the new
  `rewrite` hook) to Core's line and code, counted with Core's own; a repeat is dropped. A plain sentence is left as
  the plugin wrote it.
- **Replaced**: the Dashboard hub's agent-call failure and the mode switch's failure (index.tsx) now report through
  `reportError` (the old `humanToastBody` line stays as the fallback if the reporter is not installed).
- **Ask Jarvis** sends the code, Core's line, the page, what Core was doing, the redacted raw error and the last log
  lines (`main.py core_error_context`: the last 12 lines of `%APPDATA%\GamingMode\agent.log` and of Core's own Decky
  log, nothing else), at most 1,900 characters. Redaction runs twice (Python, then the frontend): named secrets and
  auth headers, known key shapes (Anthropic, GitHub, Slack, Google, JWTs), long hex and opaque strings, URL user info,
  query strings and fragments, user-profile paths shortened to `~`, e-mail addresses. Jarvis's Quick Access tab opens
  and his first lines come back as a Jarvis toast.

### Tour

- `qam-core-search` (after Players): Quick Access > Core > Search opened with the sample query "sound";
  `searchEverything3505` records the sources that answered and those not available, and the sample's groups in order;
  it fails when a query has no group, Ask Jarvis is not last, or a row has no action.
- `errorToasts3505` (every capture): the catalogue is complete in the 12 languages, names no plumbing, the unknown line
  carries its code, and the redaction self-test passes; `where` lists the codes Core holds.

Tests: `tests/core3505-search.test.mjs` (matcher, ranking, catalogues, words, the session's debounce and failing
sources, the sheets, both tour checks, the catalogue and classifier, redaction in TypeScript and in main.py's Python
copy, the reporter's dedupe and rate limit, the prompt's cap, the wiring).

### Unverified (needs the TV)

Steam's Search route patch (`/search`, `/search/:query`) and the host's place above Steam's results; the D-pad moving
between Core's block and Steam's results; the on-screen keyboard opening from the pane's field; Steam's overview
`installed` flag for not-installed games; the jump to a row on each Settings page (marks exist for 17 rows, the rest go
by label and may land on the page top); Steam's own Quick Access tab numbers (Decky's enum); Awesome Mix's routes
opening from Core; Decky's toast `onClick` on Windows; Jarvis answering the error prompt in character.

### TV checks

1. Quick Access > Core: the magnifier on the title line; press it: the field has the focus; press A: Steam's keyboard.
   Type "rdr" (or the first letters of a game you own): games appear as you type, best first; type a ROM's name: a ROMs
   group. Pick a game: its page opens.
2. Type "task": Core settings > Task manager first; pick it: Settings > Core > Health opens on Task manager. Type
   "weather": pick it: the Look page scrolls to Weather with the focus on it.
3. Type "wifi": Steam settings > Internet and Quick Access > Steam quick settings. Type "players": the Players pane opens.
4. With Awesome Mix installed type "music": Awesome Mix, YouTube Music, Your Music (and the song playing). Uninstall or
   disable it: the music line says "Not available right now", nothing else changes.
5. Type "mods" after playing a ROM with mods installed through Forge: "Mods for <game>" and the mods' names.
6. Pick **Ask Jarvis**: Jarvis's tab opens and his answer appears there.
7. Steam's Search page: type in the top bar: Core's block appears above Steam's results with no Games group; D-pad down
   from the field reaches Core's rows, then Steam's results.
8. Stop the Core agent (or unplug the network) and press a Dashboard action: one toast "Core's background service
   isn't answering..." with `E-CORE` as kicker; press it again quickly: no second toast. Quick Access > Core shows the
   card; **Ask Jarvis** (with the agent back): Jarvis's tab opens with his suggestion and a Jarvis toast.
9. Settings > Core > Health > Status: Recent problems lists the error; **Details** shows the page and the redacted text
   (no token, no `C:\Users\<name>`, no `?query`).
10. Run the UI tour: `qam-core-search` shows the sample's groups; `searchEverything3505` and `errorToasts3505` pass.
## 3.5.5 UI sounds (Mark V wave 2, branch m5/3505-sounds; `core3505Sounds.ts`, `tests/core3505-sounds.test.mjs`)

One sound system: Core's own UI sound set, in the same family as the 3.5.1 toast chimes and the boot cues.

- **The set** (`src/core3505Sounds.ts`, pure; rendered sample by sample, nothing downloaded or bundled): focus move (a
  soft E6 glass tick with a faint B6, 45 ms), select (B5 then E6, 95 ms), back (E6 then B5, 90 ms), toggle on (G5 then
  D6) and off (D6 then G5, 85 ms), page open (B5 triangle with an E6 shimmer, 110 ms), Quick Access open (A5 gliding to
  E6, 110 ms) and close (E6 down to A5, 100 ms), a gentle refusal (two soft A3 triangle thuds, 115 ms) and the wake
  accent (the boot's ignite chord D4 A4 F#5, quieter, 0.6 s). Sine and triangle partials on the chimes' notes, a 2-10 ms
  rise and an exponential fall with a 2 ms tail, so nothing clicks. No cue peaks above 0.05 (the chimes' ceiling is
  0.07); every navigation cue is under 120 ms (checked).
- **Cost** (`src/core3505SoundsRuntime.ts`): one AudioContext for the session, made at the first cue (none while the set
  is off or before anything plays) and suspended after 8 s of quiet; one AudioBuffer per cue, rendered once at first use;
  a cue is one buffer source and one gain node. Windows' volume and mute apply.
- **Focus limit:** at most one tick every 45 ms; while a direction is held (Steam repeats its navigation sound) at most
  one every 110 ms, at 60 % level (`focusGate`).

### Coexistence with Steam's sounds: Core replaces Steam's navigation sounds, one by one

Steam's Big Picture plays its UI sounds through one playback manager (`GamepadUIAudio`'s `m_AudioPlaybackManager`, by
URL under `/sounds/`; the same manager `navigationHaptics.ts` already finds). Core wraps its `PlayAudioURL` and
`PlayAudioURLWithRepeats` (Decky's `replacePatch`; only the outer call decides when one calls the other). While Core's set
is active, a navigation sound (`steamSoundCue`: `deck_ui_navigation`, `slider_up/down` -> focus; `default_activation` ->
select; `hide_modal`, `out_of_game_detail` -> back; `switch_toggle_on/off`; `show_modal`, `into_game_detail`,
`tab_transition` -> page; `side_menu_fly_in/out` -> Quick Access; `bumper_end` -> refusal) is not handed to Steam and
Core's cue plays instead. Everything else stays Steam's: toasts (the 3.5.1 chimes already decide those), messages,
achievements, launch, volume, typing, and a custom sound pack (`/sounds_custom/`, the user's choice).

Why this and not the alternatives: Steam's only switch is the global client setting `enable_ui_sounds`, which also
silences sounds Core does not replace and is a persisted Steam setting (a crash would leave it off); Core never writes it.
Layering Core over Steam's sounds would double every press. Replacing at the manager is per sound, ends when the patch is
undone, and fails open: no manager found means Steam's own sounds and none of Core's (the tour says so).

**When Core's set is active:** Core UI on, UI sounds on, Navigation sounds on (the wake accent ignores that switch), and no
game running unless *In games* is on (then also in the menus over the game). Otherwise every sound goes to Steam
untouched. **Do Not Disturb:** Steam's navigation sound stays replaced and Core plays nothing, so the UI is quiet (never
Steam's sound instead, or the two systems would alternate). The wake accent is in the set and in *Play samples*; on a real
wake the boot sequence's wake variant already plays its ignite cue, so the UI set adds none.

### Haptic tick

Optional, off by default: one light Steam haptic event (`TriggerSimpleHapticEvent(index, 2, 1, 0, -8)`, lighter than the
Control Map's ping) on a replaced focus move or toggle, on the controller last used (Core listens to controller input only
while the tick is on), at most one per 80 ms. Not while Quick Access > Controller's Navigation haptics is on (that already
pulses every move).

### Settings > Sound > UI sounds

On Steam's own Audio page with Core's card, under Output and Apps (`Core3505SoundsUi.tsx`, the Settings page only): UI
sounds (on), Volume (60 %), Navigation sounds (on), Haptic tick (off), In games (off), Play samples (every cue once, in
order, at the set volume, also with Do Not Disturb on). Stored in Steam's localStorage `core.ui.sounds.v1`. Core's 12
languages.

### Tour

`uiSounds3505` (every page capture): on or off, whether Steam's sound manager was found and patched, how many navigation
sounds Core replaced (per cue), how many it played, how many it passed to Steam. Fails when the set is on but the manager
was not found, or when a Steam navigation sound played within 40 ms of a Core cue (a double).

Unverified until the TV: the manager's discovery on the running Steam (the same lookup the haptics use); Steam's sound file
names (the deck_ui names of steamui/sounds; an unknown name stays Steam's); that Steam's callers accept no playback back
from a replaced call; whether Steam's own UI sounds switch stops the calls before the manager (then Core is silent too,
which respects it); the haptic tick's strength on the DualSense and Xbox controllers.

TV checks: Settings > Sound > UI sounds > Play samples (ten cues, quiet, no clicks); move through Home and the Library
(soft ticks, never Steam's sound under them; holding a direction does not buzz); A, B, a switch on and off, Quick Access
open and close, the end of a list; Do Not Disturb on: silent; Core UI off: Steam's sounds; in a game the overlay is Steam's
until *In games* is on; Haptic tick on: a light pulse per move; the tour's `uiSounds3505` line.

## 3.5.6 performance and fixes (Mark V, branch m5/3506-perf; `core3506.ts`, `tests/core3506.test.mjs`)

Evidence: Vonn's 3.5.5 UI tour (`work/tour355/a`, index.json: 0 failures, 18 warnings, per-page `perf`, `loadCost`, the
styleab pages), the in-game tour (`work/tour355/g`), agent.log and core-smoke.json of 14 Dec. The findings and the first
cut of every fix are from **Gemini's review of the 3.5.5 tours** (`work/tour355/gemini-3.5.5-review.txt`); its patches
were suggestions and were adapted to Core's passes, class maps and rules. As before, the tours carry no per-page JSON
files: where a cause rests on index.json, the captures and the code alone, it says so.

### 1. The starfield's redraw rate

- **Cause.** The UI loop ran at `STARFIELD_FPS` (60), drawing every surface on screen each time: on game pages
  `stars-paint` reached 115 paints a second (two surfaces) and 36.8 ms/s (game-steam-mods-2; rom-your-stuff-2 32.4,
  steam-community-3 30.8), about 0.32 ms a paint. It already held still while a game runs, under reduced motion, behind a
  long grid, while a window is hidden and for 180 ms after a scroll. It drew no shadows.
- **Fix.** At most `STAR_UI_FPS` (30) redraws a second in Core UI and on Core's own black pages (`CoreStars.tsx`, whose
  comment always said 30); held still `STAR_INPUT_HOLD_MS` (180 ms) after a press (a passive capture-phase `focusin` or
  `keydown` in each Core-styled document) as after a scroll; a star's fill string is built once per colour and alpha step
  (`coreStarfield.ts rgbaOf`, the same strings as before; the screensaver's `marks.js` regenerated). The drift is 0.022
  depth a second, so 30 redraws look the same at rest. Not done: stopping the stars when an opaque page covers them (no
  cheap, layout-free test of "fully covered" exists; Core's own hosts already stop when they leave the screen).
- **Expected** (estimated from the tour's numbers, not measured): game pages at rest about 60 paints and 19 ms/s instead of
  115 and 36.8; during a D-pad walk less again (the press hold).

### 2. The DOM pass, the :has() marks, pass-attach, the Library badges

- **What the tour shows.** `ui-pass` is one pass of about 20 ms (library-all-games-2: 0.9 passes/s, 17.8 ms/s), the
  parts named by `pass-*`; `has-marks` was already incremental (3.4.25 AF7: the changed subtrees, a 24 ms/s budget).
  The tour attributes **0 ms of every Library long task to Core** (`longTaskCoreMs` 0, "window:unknown"): Gemini's
  "50-68 ms Core-attributed long tasks" are Steam's own; Core's pass is a 20 ms block inside the frames, not a long task.
- **Fix (slices).** Every document first gets the sheet, the root's attributes and the :has() marks in the task that
  starts the pass (so no page ever shows Steam's look); the rest of the pass, part by part, runs in slices of at most
  `PASS_FRAME_BUDGET_MS` (4 ms), one slice a frame, when the pass follows the page (`passSliced`: a DOM change, a resize,
  the settle passes, has-budget, Core UI's install). A route change's own pass is never sliced (3.4.22 Z23: it runs before
  the new page's first frame). A newer pass cancels the one in slices; the records Core's own writes cause are dropped
  after every slice, as after a whole pass; each slice is timed as `ui-pass` (`ui-pass:slice` counts them), so the tour's
  "Core ms/s" stays comparable. Off in tests unless asked for (`CoreUiDeps.slice`; `installCoreUi` turns it on).
- **Fix (guards).** Quick Access's and the Steam menu's opaque-layer clear (up to 600 boxes and computed styles a pass) runs
  again only when the mutation observer saw a change inside that panel or 3 s passed (`PANEL_CLEAR_RECHECK_MS`). Library
  covers go through a dirty queue (`createDirtyQueue`): the covers a change added, plus every rendered cover at most once a
  second (a cover Steam's virtualised grid recycled in place), worked off at the next frame within 4 ms, the rest on the
  next frame; a cover already done for the same art is skipped, a recycled cover with new art is done again, a cover
  still laying out is not remembered.
- **Expected** (estimated): the same total work, but no Core block over about 4 ms plus one part in a frame during Library
  scrolls and mutation bursts; pass-attach lower on pages under an unchanged panel. To be read on the next tour.

### 3. The stylesheet's broad selectors

- **What the A/B shows.** styleab-core (the full sheet, first variant) 41.6 ms longest frame and one 71 ms long task, but
  styleab-core-2 (the same sheet, run last) 16.8 ms and no long task; no-universal 8.5 ms, off 16.7, no-has 24.9. The
  difference sits inside the run-to-run spread of the same sheet, and `Core 30.5 ms/s` on the first variant is Core's
  passes (ui-pass 6, has-marks 2.6), not style recalc. The verdict line itself says "0 :has() in the sheet".
- **Count.** Core's built sheet has 206 selectors whose subject is `*` (393 counting a bare `:is()`/`:not()` subject) and
  48 `[class*=]` matches, almost all overriding the colours Steam sets on each child of a focused or Core-marked control
  (with `!important`). Rewriting them to inherited forms would change the look where Steam colours a child itself.
- **Done.** No rewrite: a gate in `tests/core3506.test.mjs` keeps both counts from growing (206, 48) and keeps raw hashed
  Steam classes out of the sheet. No `contain` was added: paint containment would clip the focused cover's lift (1.15x)
  and the ring drawn outside a tile, and layout containment makes each element a containing block for Steam's fixed
  popups; neither can be proven safe without the TV. No `content-visibility` anywhere (Notifications, 3.5.4).
- **Next.** A tour A/B that drops only the subject-`*` rules of one group at a time, run twice, before any rewrite.

### 4. Start-up: Core UI's 248 ms and 23 long tasks

- **Cause, in part.** Core UI's install built the whole sheet (about 50-140 ms in a Linux test run of `buildCoreUiCss`)
  and ran the whole first pass in one task. While a class map Steam builds late was missing, the one-second tick asked for
  a new sheet every second, up to `MAX_BUILDS` (20) times, each a full build, even when the maps had not changed.
- **Fix.** The first pass is sliced like item 2 (the sheet, attributes and marks first, on every document); the sheet is
  built again only when Steam's maps changed (`mapsKey`: each map's keys and classes), or a class was learned.
- **Expected** (estimated): Core UI's own install about the sheet build plus the first part of each document, the rest in
  4 ms slices; no repeated full builds while a map stays missing. The sheet build itself stays in one task (a partial
  sheet would show Steam's look).

### 5. Tour findings

- **library-completed-2, title ""** while the focused cover is "Milk inside a bag of milk inside a bag o". Nothing was cut
  on screen (the capture shows the whole name; the check's own line cuts at 40 characters). Cause (from the code and the
  timing: the check ran right after the walk's one step, the capture later): the strip keys the open tab by its name and
  count (`Completed|10`); Completed's count arrives after the tab shows, so the key changed under a cover that had already
  named the strip, the title was cleared and that cover refused for 1.5 s as "the previous tab's", longer than every
  re-read but the last. Fix: a key change that keeps the tab's name is the same tab (`stripTabSwitched`): the title stays
  and nothing is refused; a key with no name read still counts a new count as a new tab (3.5.4). A cover with neither an
  overview name nor alt text is named by its own label (`coverLabel`).
- **settings-core-notifications-6** ("4 long tasks, 4850 ms", 39 frames over 33 ms, focus off screen once). All four long
  tasks are "window:unknown" with Core 0 ms, and every long walk shows about one ~1 s long task per capture (health-6
  4/3350, display-5 3/2599, updates-5 2/2064). The walk pauses its probe around a capture but dropped only tasks starting
  inside a pause, in each window's own clock. A long task that overlaps a pause (absolute time, 50 ms before it) is now the
  capture's (`overlapsGap`). Core's own cost on that page was 20.6 ms/s, mostly ui-pass 8.3 (items 1 and 2). The one step
  whose focus was still below after the 600 ms wait is most likely the capture's task delaying Steam's smooth scroll; not
  proven without per-step data.
- **game-rom-activity-3, one scroll jump** with a 405 ms long task, "window:unknown", Core 0 ms; Core's work in that window
  was stars-paint 22.9 ms/s and ui-pass 6. The ROM page is The Collector's (Core leaves its screen-two scroll to it). Not
  found in Core; left for The Collector's own tour data.
- **ingame-controller, stars.** The Control Map is plain #000000 by its spec (MARK-V-ACHIEVEMENTS.md, "zero starfield"),
  and every game-overlay document is plain black while the game runs (3.4.28 BA5/BC4). The check now skips a document
  whose root carries Core's marker `data-core-ingame-still` (`starsExempt3506`), instead of keying on the map's element,
  which 3.5.5 did and which missed the document the check read. No wrapper was made transparent.
- **game-steam-activity / your-stuff, images still loading after 15 s.** Steam's own community images (Core sets no
  `loading`, `src` or `content-visibility` on Steam's images; it only probes a game's hero art with its own `Image`). An
  arrived page that holds still with no animation is now captured `IMAGE_GRACE_MS` (3 s) after it went quiet, noting
  "N image(s) still loading, not waited for", so those pages also get their scroll walks.

### 6. The update check's "plugins" step

14 Dec: "plugins failed: plugins did not load; a plugin failed to load" (cec-remote, and Assemble, reporting errors),
which offered Undo. Only Core's own plugins can fail the step now: Core (gaming-mode) and the Eternal companions (The
Collector, Awesome Mix, Forge, Assemble, Armory, by folder or plugin name, old names included: `CORE_OWN_PLUGINS`).
Another plugin is a warning that names it ("cec-remote didn't load") and offers no Undo. Decky not loaded at all, or a
failure that names no plugin, still fails (`pluginsStep`).

### 3.5.6 performance overlay (the top-edge strip; Gemini's consolidated bundle, section 3)

The overlay is the agent's HUD window (`LivePerformanceHud*.cs`), so the strip is drawn there; the pure half is
`LivePerformanceStrip` in `LivePerformanceCoreLook.cs` (tested in `CoreHealth.Tests/Core3506OverlayTests.cs`).

- **Docking.** Flush with the game window's top edge (top 0, no top margin): Top-Left (24 units from the left), Top-Center,
  Full-Width. Heights in 96-dpi units, scaled like 3.5.3's panel: FPS 26, Compact 28, Full 50.
- **Cells.** FPS: the mini mark (Core's arc-reactor heart from the master, drawn at 12 units, geometry unchanged), the
  frame rate, the LSFG pill. Compact: plus frame time, a 44-sample sparkline, GPU % and °C, CPU %, VRAM GB. Full: frame
  time and a frame-time graph with 8.3 and 16.6 ms guide lines; GPU % / MHz / temperature / hotspot with a crimson
  micro-bar; CPU % / MHz with a micro-bar; VRAM and RAM used/total; the LSFG pill.
- **Live and waiting.** Live where the source answers on the PC (the 3.5.5 tour read fps, frametime, cpu, gpu, cpu-clock,
  gpu-clock, gpu-temp, gpu-hotspot, vram, ram). A cell whose source never answered is left out, never shown as 0. Waiting
  for a source: CPU temperature (none on this PC), and **added latency** (not measured: no cell). The LSFG pill shows the
  multiplier of the running game's own Lossless Scaling profile (Core game settings) when it generates frames at a fixed
  multiplier ("LS 2x"); LSFG 3's adaptive mode has no fixed multiplier and shows no pill.
- **Surfaces.** Glass rgba(0,0,0,0.78), AMOLED #000000 with a 1 px hairline under it (default), Minimal (no plate, the text
  with a 1 px shadow). Glass has **no blur**: the HUD is a layered, click-through window, which Windows' backdrop blur does
  not reach, so Glass costs what AMOLED costs; a real blur would need a different window type (not built).
- **Cost.** The sparkline and the graph are one polyline each, rebuilt when a sample arrives; nothing is drawn per frame
  any more (3.5.3's graph scrolled every frame through `CompositionTarget.Rendering`). Cell widths are measured with every
  digit as 0, so numbers never move the strip (Segoe UI's figures are tabular too). Off or hidden: the window is hidden
  and its timers stopped, as before.
- **Settings.** One store with the mode: the agent's `/core/quick` keeps `overlayAlign` and `overlaySurface` beside
  `overlay` (Off/FPS/Compact/Full, the mode since 3.4.8); a 3.5.5 file reads top-left (top-center from the older centre
  place) on AMOLED. Quick Access > Core: an "Overlay style" row (only while Core draws the overlay and it is on) opens a
  pane with Position and Surface; Settings > Core > Display shows the same two controls in place of Corner. The HUD's
  configure carries `align`, `surface`, `lsfg`; an agent before 3.5.6 is not sent them. Core's 12 languages.
- **LSFG.** `watchOverlayLsfg` (a deferred hook) reads the running game every 3 s and asks the backend
  (`core_overlay_lsfg`, `core_game_settings.ls_lsfg_multiplier`) only when the game changed.
- **In-game tour.** After the Full page, `ingame-perf-overlay-fps` and `-compact` capture the other modes, each checked to
  be up at that mode and docked at the top edge (`stripModeVerdict`), then the user's level is put back. Glass against
  AMOLED is not measured by the tour (Glass draws no blur, see above).

### Unverified until the TV

The 30 fps and press-hold stars on the TV (look at rest, smoothness); the pass slices and the badge queue on the Library
(no cover without its marks, no flash on a tab switch); the start-up numbers (item 4); the Completed strip; the notification
page's long tasks once captures are left out; every part of the strip (drawn only on Windows: compiled on Linux against
stubs, the pure half tested), its width at 4K, the mini mark at 12 units, the pill on a game with an LSFG profile.

### TV checks (3.5.6)

1. A game page and Settings > Core pages: the stars drift as before at rest, hold still while moving through a list.
2. Library: scroll All games and PlayStation, R1 across tabs, Completed: every cover keeps its badges cleared and its
   crown, the title names the focused cover at once (Completed's first cover too), no flash of Steam's look on a switch.
3. Cold start: Core's look on the first frame of Home; the UI tour's load line (Core UI ms, long tasks in 10 s).
4. After a Core update with a third-party plugin failing: no Undo offer, Health's update row names the plugin as a warning.
5. In a game: Quick Access > Core > Performance overlay FPS, Compact, Full: the strip sits flush at the top edge; Overlay
   style > Position Top left / Top centre / Full width, Surface Glass / AMOLED / Minimal; numbers do not jitter.
6. A game with a Lossless Scaling profile generating frames (Core game settings): "LS 2x" (or its multiplier) on the strip.
7. Run the UI tour and the in-game tour: no stars warning on ingame-controller; ingame-perf-overlay-fps and -compact pass.

## 3.5.7 fixes (Mark V, branch m5/3507-fix; `core3507.ts`, `tests/core3507.test.mjs`)

Evidence: Vonn's 3.5.6 tours (work/tour356/a, work/tour356/g), agent.log of 14 Dec (21:56-22:11 -05:00), core-smoke.json,
performance-overlay.json, Vonn's hand check of Settings > Core > Display; 3.5.5's tours as the baseline. The version is
not bumped here.

### 1. The in-game Steam menu (in-game tour: 3 failures, 3.5.5: 0)

- **Cause (1a, 1b).** Two things together. (i) 3.5.6's sliced pass ran its slices on the main window's animation frame;
  with a game in front Big Picture's windows are not painted, so each slice waited for `frameIn`'s 250 ms timer, and
  every DOM change (the in-game layout loop marks the overlay's menu every 400 ms) restarted the pass from the first
  document. The overlay's documents came last and were reached late or not at all. (ii) Core's Walkthrough reaches the
  overlay's list through its owner's fiber (`patchFiber`). When Steam draws the game panel again (the overlay opening,
  the rail opening, a focus move) it mounts a new list with Steam's own type, so Walkthrough was gone until the next look
  hooked it again. agent.log 22:08:21-33: six "game list hooked ... rendered again: class" lines in 12 s, each followed
  by 8 rows, then 9, and the rail measured at 56, 186 and 240 px mid-remount. A remount under Steam's focus is also how
  "the focus left the menu after row 1" happens. The 3.5.5 tour ran another game (2668510), so the two runs are not a like-for-like comparison of the remounts; which of (i) and (ii) weighed more is not proven.
- **Fix.** The pass is never sliced while a game runs (`passMaySlice3507`), and in any sliced pass the overlay's
  documents go first, each passed whole (`passOrder3507`, `passWhole3507`). `patchFiber` now also anchors the list's
  parent (`coreGameColumn.ts anchorOwner`). The parent's output names Core's wrapper wherever it named Steam's list. The live owner fiber's
  `elementType` is set to the wrapper in the same step, so React reuses the fiber (no remount), and every later mount is
  Core's from its first render. A memo or forwardRef between them is left as in 3.5.6. The log line says how the parent
  was anchored (`parent anchored|already|no parent`).
- **1c, the stars check on the Controller page.** The warning came from the "Steam Big Picture Mode" document, which is
  Big Picture's own window behind the game (work/ingame3427's snapshot: the failing stars result is document 1). It is
  not an overlay document, so 3.5.6's `data-core-ingame-still` exemption never covered it. The same warning appears in
  3.5.4, 3.5.5 and 3.5.6. A window the user does not see (a game runs, it is not an overlay document, and it is hidden
  or lacks the focus) is no longer judged (`starsExempt3507`). Big Picture in front with a game running still is.

### 2. The performance overlay never came up (tour and Vonn's hand check)

- **Cause.** 3.5.6 sends `align`, `surface` and `lsfg` with every configure (`hudOptionsFor` and the controller's
  `options`). The Python relay `main.py set_live_performance` allows only its 3.5.3 field list, so it answered
  `InvalidRequest` without asking the agent. That is why the agent logged nothing and `performance-overlay.json` kept
  3.5.5's `enabled: false`. This breaks Settings > Core > Display and Quick Access alike. "Drawn by Core" never reached the
  agent. "Drawn by Steam" still switched Steam's monitor where the client has one, but its step that turns Core's HUD off
  was refused the same way. Behind that, the controller's confirmation compared the sent `lsfg: ""` with the agent's
  `null` and would have refused an applied level and stopped its lease.
  The FPS and Compact captures were never taken for a separate reason: `CoreUiTourPanel.tsx` did not hand the tour 3.5.6's
  `perfOverlayMode`.
- **Fix.** The relay accepts and checks the three fields (`_LSFG_PILL`; the list is kept equal to the agent's
  `LivePerformanceEndpoints.Fields` and to `core3507.ts LIVE_PERFORMANCE_FIELDS` by a test). The controller treats `""`
  and `null` as the same pill. The tour is handed `perfOverlayMode`. The agent logs every configure with its level, look,
  game and outcome, and every refused request with its reason (`LivePerformanceLog`). It also logs each `/core/quick`
  overlay choice. A test drives a Settings choice for each level through `syncOverlay`, the driver and the controller,
  and checks the request against the relay's own rules.
- The 3.5.6 "older agents are never sent the new fields" gate was correct: a 3.5.6 agent answers `align`.

### 3. The update check's "plugin" step

- **Cause.** Not the 3.5.6 plugins-step rework. The "plugin" step failed on any agent Decky verdict other than
  `Healthy`. `NotApplicable` is the agent's verdict before its Mark III loop has seen Gaming Mode with Decky expected:
  the initial value, and the answer while its state names another mode. That session logged no "Decky health: Healthy"
  until the agent restarted into Gaming Mode at 22:11:30. The heartbeat at 21:56:50 already proved Core's plugin was loaded.
- **Fix.** Only `NotLoaded` fails on the verdict. Any other verdict defers to the heartbeat's age (`pluginStep3507`). The
  plugins warning ("CEC Remote, Home Assistant MQTT didn't load") is unchanged.

### 4. The Library scroll (Core up to 20.3 ms/s, 3.5.5 12.2)

- **Cause.** Two passes a second where 3.5.5 ran one (library-retro-2: `ui-pass:mutation` 0.9/s on top of the settle
  pass; has-marks 11/s, 10.6 ms/s). A sliced pass's later slices land while the grid scrolls. Separately, 3.5.6's
  per-cover badge queue (a layout read per cover, a flush a frame) cost up to 5.7 ms/s. Its writes, made outside a pass,
  came back to the observer.
- **Fix: reverted to 3.5.5 behaviour on the Library.** Passes are whole there (`passMaySlice3507`), and the cover badges
  use 3.5.5's once-a-second scan, whose own records are now dropped. Slicing stays for the install pass (the start-up
  gain: ready 229 ms, first 10 s 167.5 ms/s) and for passes on other pages without a game.

### 5. Library > Completed title still blank

- **Cause.** A tab change seen at a focus move refuses the cover that named the previous tab for `STALE_TILE_MS`
  (1500 ms). The re-reads it schedules are at `STRIP_FOLLOW_MS`, which ends at 1400 ms, so all of them fall inside the
  refusal. When the focus stays on that cover, the title stays empty until the next focus move. 3.5.6's same-name rule
  did not cover keys whose name changed.
- **Fix.** A refused cover is read once more `STALE_REREAD_SLACK_MS` (80 ms) after the refusal ends (`staleRereadDelay`).

### 6. Smaller

- **Scroll jumps and focus leaving the screen.** game-rom-activity-3 and settings-core-notifications-6 show the same
  warning in the 3.5.5 tour. game-steam-activity-3 and game-steam-your-stuff-3 are walks 3.5.5 never ran (it waited out
  settle). These are Steam's late community content, not Core: no change.
- **The compact zip.** 35134 KB, against 35079 KB on 3.5.5 and 35242 KB on 3.5.4, with 3 more pages. 3.5.6 did not make
  the tour save more or larger images, so nothing was trimmed.

### Coordinator items

- **Stars per document.** The 30 a second cap held per frame, but every surface of a frame painted. game-rom-your-stuff-2
  painted 41.8 times a second and game-steam-mods-2 39.9. Now one surface per document paints a frame, the one painted
  longest ago (`starPaintOrder3507`). Two surfaces in one document take turns at 15 a second each. A new canvas, or one that moved or changed size, paints at once.
- **Game pages.** A pass that a DOM change asked for now re-does only the documents that changed, whose root changed in
  this pass, or that were never passed (`docNeedsPass3507`; `ui-pass:doc-skipped` counts the rest). Every other reason
  still passes every document. has-marks-new queries only the outermost of a change's new subtrees (`outermostRoots`):
  3.5.6 queried each nested subtree again for every mark.
- **Style A/B.** Each variant is walked twice, the second round in reverse order, and judged on the average of its two
  runs (`abRounds`, `abAverage`). The page's line ends with `style A/B averages: ...`, which gives each variant's long
  tasks a second, p95 and longest frame. The sheet is not rewritten.

### Not verified here

The agent's code (endpoint logging, `/core/quick` log line, `AgentHost` wiring) builds only on Windows. Its pure half
(`LivePerformanceLog`) runs in CoreHealth.Tests. The overlay's HUD on screen, the list's parent anchoring against
Steam's real fibers, `hasFocus()` on Big Picture's window behind a game, and every cost figure are TV checks.

### TV checks (3.5.7)

1. In a game (Persona 3 Reload too): open the Steam menu. Walkthrough shows under Guides and stays through the rail
   opening and closing. Down from the first row walks the list. agent.log has at most one "game list hooked" line per
   open, ending `parent anchored`.
2. Settings > Core > Display: pick FPS, Compact, Full, Off. Each puts the strip on screen (or off). agent.log has a
   "Performance overlay: level ... applied" line for each. performance-overlay.json changes to `enabled: true` and back.
   Repeat from Quick Access > Core, and with "Drawn by Steam".
3. In-game tour: the Full, FPS and Compact pages all pass. The Controller page has no stars warning.
4. Update check after the next update: "plugin" ok, plugins warning names only the other plugins, no Undo.
5. UI tour: Library Core ms/s at or below 3.5.5's (12.2). Start-up kept (ready about 230 ms). Completed and
   library-tabs-toggle have their title. Game pages at or below 3.5.5's Core ms/s. stars-paint at most about 30 a second
   per page. The styleab page carries the averages line.
## HDR palette (3.5.7)

Mark V milestone 3, branch m5/3507-hdr (`core3507Hdr.ts`, `core3507HdrRuntime.ts`, `Core3507HdrUi.tsx`,
`tests/core3507-hdr.test.mjs`; agent `HdrDisplayState.cs`, `MarkIIIHost.HdrDisplay.cs`, `CoreHealth.Tests/Core3507HdrTests.cs`).
Vonn's decision: a darker, HDR-tuned palette, used only while Windows HDR is on. Gate (ROADMAP milestone 3): Steam's Play
measures the same crimson as The Collector's ROM Play on the TV, in and out of games.

### What was known

- AW2 (3.4.27 tour): Steam's Play (255,84,123) against the ROM's (225,48,74) in the same tour; the 3.4.28 pages agent found
  the whole Steam game page lifted (the footer's MENU text 125 against 78 on the ROM page), not only the play bar, and
  isolating the play bar cannot help.
- BB1 (3.4.28 in-game tour): every colour of the overlay over an HDR game lifted alike (Core's crimson 224,49,74 at
  255,69,119; the #4B545D plate at 121,134,149), with no filter, blend or opacity on the nodes.
- Core's own surfaces (Home, the Library, the ROM page) read true. The captures are GDI's SDR rendering of the HDR desktop
  (`DiagnosticScreenshot.cs`), so SDR white maps to 255 and anything composed brighter shows lifted (and clips).
- In linear light the lift is the same factor on every colour: the plate 75→121, 84→134, 93→149 and the footer 78→125 are
  each ×2.7 (±0.05) after the sRGB decode, which is what a different reference white gives.

### The maths

Windows draws SDR content at the SDR white level W the user set (Settings > Display > HDR > SDR content brightness). The
agent reads it (`DISPLAYCONFIG_DEVICE_INFO_GET_SDR_WHITE_LEVEL`): W = SDRWhiteLevel / 1000 × 80 nits (slider 0..100 =
80..480 nits). A surface composed as HDR content puts SDR white at the HDR reference white P = 203 nits (ITU-R BT.2408's
diffuse white, which Chromium uses for SDR content in an HDR composition when it does not take Windows' value). Light adds
linearly, so such a surface shows every colour k = P / W times brighter than the same colour drawn as SDR. With the slider
at 0 (80 nits) the predicted k is 2.54, close to the measured ×2.7.

On a lifted surface Core paints every colour c with

    c' = encode( s × decode(c) ),   s = W / P,   kept within [0.2, 1]

per channel, decode/encode being the sRGB transfer function (IEC 61966-2-1, the curve Windows applies to SDR content in HDR
mode); alpha unchanged. After the lift (× k = 1 / s) c' lands on c. With W ≥ P nothing is lifted and s = 1. Without a level
from Windows, W = 80 nits. What Core draws on a lifted page (s at 80 / 120 / 160 nits): crimson #E0314A → #931D2E /
#B12539 / #CA2B42; white → #A8A8A8 / #CACACA / #E6E6E6; silver #D6DCE4 → #8D9196 / #A9AEB4 / #C0C6CD; the plate #4B545D →
#2E343B / #394148 / #434B53. Each comes back within 3 of itself after ×k (tested at 80,
100, 150 and 180 nits). Black stays black; colours brighter than white after a lift (clipped today) now land in range.

P is the one constant. The UI Tour measures the real lift on every run (`index.json` `playColour.outOfGame.lift`) beside the
predicted one (`predictedLift`); if they disagree on the TV, P is what to change (`HDR_REFERENCE_WHITE_NITS`).

### Which documents

Pure rule `hdrSurfaceLifted` (`core3507Hdr.ts`), from the evidence above:

- a game's overlay documents (SP Overlay, MainMenu_, QuickAccess_) while the game runs (BB1);
- every other document (Big Picture's window, Quick Access and the Steam menu, popups composed with that window) while Big
  Picture shows a Steam game's own page: `/library/app/<id>` or below it with a Steam app id (AW2). A ROM is a shortcut
  (0x80000000 and up) and keeps the SDR palette, as do Home, the Library and every other Core page.

The sheet is the same build; per document `hdrSheetFor` hands it unchanged or through `hdrSheetText` (memoised per sheet and
scale: one transform, not one per pass). The transform touches only colour literals inside declaration blocks (#hex in 3,
4, 6 and 8 digits, rgb()/rgba() in either syntax, the keyword white, %23hex in encoded data URIs); selectors (#ids,
pseudo-classes), at-rule preludes and quoted text stay byte for byte. HDR off, Off chosen, no agent, or a document that is
not lifted: the SDR sheet itself, the same string. No new selectors are written (no :has(), no [class*=], no hashed class).

Not covered: colours Core sets inline from React (Quick Access > Core's own panel, the toasts' inline parts) and canvases
(the starfield, which is plain black over a game). The swatch below draws the crimson the inline way through
`hdrColourFor`, which a component can use where its inline colour shows on a lifted page.

### The agent's state, live

`GET /core/display/hdr?since=<revision>&wait=<ms>` (local only, `MarkIIIHost.HdrDisplay.cs`): `{ok, supported, on,
sdrWhiteLevel, sdrWhiteNits, sdrBrightness, device, width, height, revision, at}`. The agent reads the primary display at
start, on every display-change message and every 2 s (the SDR brightness slider sends no message), keeps a revision that
moves only on a change (HDR on/off, the white level while on, the mode) and logs one line per change ("HDR display: on, SDR
white 240 nits (slider 40), primary 3840x2160."). The request answers at once when `since` differs, else at the next change
or after `wait` (≤ 30 s): the plugin's long poll (`core3507HdrRuntime.ts`, 25 s, backing off 5 s → 60 s without an agent),
so a toggle reaches every document within about a second (the hub's subscribe re-writes the sheets; Core UI's one-second
signature carries the scale too).

### The setting

Settings > Core > Display > **HDR palette**: Auto (default) / Off, under the performance overlay's rows; Steam's localStorage
`core.ui.hdrPalette`. The line under it says what Windows reports ("Windows HDR is on · SDR white 240 nits"). Core's 12
languages.

### The tour check

- Every Steam game and ROM capture carries `hdrProbe` in its snapshot: Play's rectangle in the screen's physical pixels (a
  band 12-28% down and 15-85% across the button: clear of the label, the corners and the focus line) and the HDR state.
  The backend passes it to the agent's screenshot (`probes=id:x,y,w,h|...`), which answers each band's median colour from
  the same capture (`ScreenColourProbe`).
- In-game pass: a new page `ingame-hdr-crimson` opens the overlay's Steam menu and draws a 48 px swatch of Core's crimson in
  its window as Core's palette draws it there (the overlay has no Play), captures, and removes it.
- `index.json`: `hdr` (on, SDR white nits and slider, the setting, the scale, the predicted lift) and `playColour`:
  `outOfGame` {steam, rom, delta (largest channel difference), lift (Steam's luminance over the ROM's), ok (delta ≤ 6)} and
  `inGame` {core, reference (the ROM's Play from the same run, else Core's crimson 224,49,74), delta, lift, ok}; the results'
  line "Play crimson: Steam Play (r,g,b) vs ROM Play (r,g,b): delta d, lift ×n; in game: ...". The page entries keep their
  samples (`pages[].probe.samples`).

### Unverified until the TV

Nothing here ran on Windows. Not run: the agent's HDR read and endpoint, the screenshot's probes, the in-game swatch, and
whether the lift really is k = 203 / W at Vonn's slider (the tour's `lift` against `predictedLift` answers it). Whether
Quick Access and the Steam menu out of a game are lifted over Steam's game page (assumed: composed with it) and whether the
overlay over an SDR game with Windows HDR on is lifted (assumed: yes) are open; the tour's numbers and check 5 answer them.

### TV checks (3.5.7)

1. Windows HDR on, SDR content brightness at its usual place. Open a Steam game's page, then a ROM's page: Play is the same
   crimson on both; the focus plate and white text match too. Settings > Core > Display shows "Windows HDR is on · SDR white
   N nits".
2. Same pages with HDR palette Off: Steam's page reads light again (the 3.5.6 look); back to Auto: matched within a second.
3. Switch Windows HDR off (Quick Access > Core > HDR): within a second every page is the SDR palette exactly (compare with a
   3.5.6 capture); on again: the HDR palette returns. The agent log has one "HDR display:" line per toggle.
4. Move Settings > Display > HDR > SDR content brightness: within 2 s Steam's page follows (darker palette at a low level,
   none at 203 nits and above) and Play still matches the ROM's.
5. In an HDR game: open the Steam menu and Quick Access: Core's crimson, plate and whites look like they do over Home. Then
   an SDR game with Windows HDR on (HDR: As it is): if the overlay now reads dark, the overlay over SDR games is not lifted
   and the rule needs the game's HDR state.
6. Quick Access opened over a Steam game's page and over Home: the same look in both.
7. Run the UI tour and the in-game tour: `index.json` has `hdr` and `playColour`; out of game delta ≤ 6, in game delta ≤ 6;
   compare `lift` (≈ 1.00 when the palette works) and `predictedLift`. Send both numbers if either delta fails.
## 3.5.7 Beaming down (Mark V milestone 4, branch m5/3507-living; `core3507Living.ts`, `tests/core3507-living.test.mjs`)

The ROADMAP's decided boot, wake and launch motion: the "beaming down" stem glow. No saved spec for it was found in the
repository (`brand/README.md` and `core-reference-trace-spec.md` only said "its spec comes with the animation pass", and
no `eternal/animation` branch exists here), so this pass writes it down from those two lines and the 3.4.25 motion rules
(one motion system, shared easings, reduced motion honoured, nothing that delays a screen):

- **What it is.** A band of the branch's light (its colour, a white core, its colour, clear: one vertical gradient) falls
  once, top to bottom, with a sine fade in and out (peak opacity 0.9) on Core's easeInOutCubic.
- **Boot** (full and hand-off): down the keyhole's opening, clipped to the locked opening path, over the occluder and the
  frame, under the hearts, at master time 2.92-3.62 s (after the heart ignites at 2.88, before the zoom at 3.55 and the
  keyhole's fade at 3.65).
- **Wake:** from the hero orb's heart, 300 stage units down behind the heart, at 0.10-0.85 s of the 1.7 s wake beat
  (before its hand-off at 1.0).
- **Launch (Warp):** from the centre of the crimson ring (Aincrad purple in VR Warp), one CSS animation of 820 ms after
  180 ms, transform and opacity only; the element is removed on `animationend`.
- **Costs nothing once finished:** the boot's two groups are `display:none` except while their band falls (drawBootFrame
  sets them each frame the overlay already draws; the overlay itself is removed at the end, as before); Warp's element is
  removed. No new timer, no new animation frame loop.
- **Delays nothing:** it rides timelines that already run. `BOOT_LENGTH` 6.6 s, the wake's 1.7 s, the reduced 2.8 / 1.0 s,
  `WARP_MS` 900 and `warpPlan` are unchanged (the test pins them).
- **Reduced motion:** no beam anywhere (the boot's reduced frames carry none; Warp neither adds the element nor shows it
  under the media rule).

TV checks (3.5.7, beaming down):

1. Look > Play the boot sequence: after Core's heart ignites in the keyhole's head, crimson light falls once down the
   opening, then the zoom. Restart the PC with Boot into Core: the same, and the boot is not longer than before.
2. Sleep and wake in Gaming Mode: a short crimson fall below the orb as it ignites; Home arrives as fast as before.
3. Launch a game: under Warp's ring a crimson band falls once; Warp leaves when the game is ready, as before. A VR title:
   purple.
4. Windows' animation effects off (reduced motion): no beam in any of the three.

### 3.5.7 plugin containment (branch m5/3507-gauntlet; `tests/core3507-gauntlet.test.mjs`)

Health has a *Plugin starts* row (`plugin-containment`) for plugins Gauntlet held back after failed starts: Core's
voice in 12 languages, *Try <plugin> again*, *Load them again* and, after a stand-down, *Update plugin support*;
record mode (3.5.7's setting) shows what would have been held back as a quiet information row. Details in
[GAUNTLET-CONTAINMENT.md](GAUNTLET-CONTAINMENT.md#containment-357).

## 3.5.8 fixes (Mark V, branch m5/3508-fix; `core3508.ts`, `core3508Runtime.ts`, `tests/core3508.test.mjs`)

Evidence: Vonn's 3.5.7 tours (work/tour357/a, work/tour357/g: index.json and the JPEG captures; the per-page snapshot
JSONs are not in the evidence), agent.log of 15 Dec (20:05-20:18 -05:00), Vonn's hand test of Red Dead Redemption
(app 2668510) on 3.5.7; 3.5.5 and 3.5.6's tours and agent.log for comparison. The version is not bumped here.

### Tour safety (the in-game tour of 15 Dec left Vonn stuck)

- **What happened** (agent.log). 20:16:04 the pass launched RDR through Steam; Rockstar's `Launcher.exe` (32244) and
  `SocialClubHelper.exe` (30672, Rockstar's sign-in and overlay UI) came first. Core's focus service restyled both to
  borderless fullscreen (Launcher once, SocialClubHelper five times in 3 s as it kept resizing itself: the in-game
  capture 02-ingame-running.jpg is that Rockstar window, full screen with its own caption buttons) and armed the
  post-game return on each, then on 29844 (RDR). At 20:17:05 the pass put the overlay level back; at 20:17:06 its own
  `finally` put Big Picture back on the route the run started from (`/settings/core-health`) with
  `Navigation.Navigate`. With the game in front that navigation landed in the game overlay's window, whose Settings
  watch handed off: the overlay stepped back to the game and Big Picture was forced in front of the running game
  ("hand-off taken ... Big Picture's /settings/core-health in front", 20:17:07). Nothing more was logged until Decky
  NotLoaded at 20:18:24 (Steam's interface stopped answering). The 3.5.5 pass ended the same way (14 Dec 02:04:13,
  `/settings`), followed by 90 s of Windows key presses and NotLoaded at 02:05:40; the 3.5.6 pass, which ended with
  Steam's Exit Game and no hand-off, did not. **Proven:** the tour itself handed Big Picture over the running game,
  and Core restyled Rockstar's launcher windows. **Not proven:** which window was in front once Steam stopped answering
  and why Steam stopped (no line was logged after the hand-off; see "Extra log lines" below).
- **Fixes.**
  - The in-game pass's end navigates, sets Home's page or reopens the Decky panel only with no game running
    (`tourEndPlan3508`); with a game running it only closes the menus. (The full tour runs in Big Picture itself and
    restores as before.) While the UI Tour runs, a Settings route in a game
    overlay is held (`handoffHeld3508`, `createSettingsHandoff`'s `held`): the overlay steps back to the game and Big
    Picture is never brought over it.
  - The in-game pass ends in the game it launched and closes it the way the user does: Steam's Exit Game
    (`SteamClient.Apps.TerminateApp(gameId, false)`, the call Steam's Exit Game in the Steam menu makes; the agent then
    closes the launch's leftovers as for any Exit Game), and waits up to 45 s for Steam to report it closed
    (`exitTourGame3508`). Only the game the pass started; another game is left alone. Core never kills a game and
    never injects into one. If Steam does not report it closed, the page fails and says "open the Steam menu and
    choose Exit game".
  - Launchers and helpers are never the game (`GameWindowRolePolicy.cs`): Rockstar's Launcher, LauncherPatcher,
    SocialClubHelper, RockstarService and its Play* bootstrappers, the EA app, Ubisoft Connect, Battle.net, Epic, 2K,
    Paradox and Bethesda launchers and their web helpers, crash reporters (and every process of
    `Shared/StoreLaunchers.cs`). Their windows get no borderless restyle and no post-game return (neither through the
    window scan nor through `ArmBigPictureReturn`); each is logged once ("Borderless: ... left alone").
  - No restyle loop: a window that undoes borderless fullscreen is restyled at most 3 times in 30 s, then left alone
    while it lives (`BorderlessBudget`, logged once).
  - The Windows key always gets the user out: a tap opens Core's menu only while Core's plugin is collecting menu
    requests (polled within 3 s, `CoreMenuRequest.PolledWithin`); when Steam's interface is hung or gone, the tap is
    Windows' own and opens Start. The hold (2 s) still shows the taskbar. Core's keyboard hook never touches Alt+Tab or
    any key but the Windows key's lone tap and the volume keys; the Guide button is Steam's own and Core does not
    intercept it.
  - The perf overlay (c): the HUD is click-through and excluded from capture; the pass put back the user's level
    (compact, as `performance-overlay.json` shows). Warp (d) closed at 20:16:08 and the swatch is removed in a
    `finally`; neither was on screen at the end.
- **Extra log lines** (so the next report proves the window): while a game's window is tracked, the agent logs each
  change of the foreground window once, with its process, pid, class, whether it is topmost and whether Windows calls
  it hung ("Foreground: steamwebhelper (1234), class ..., NOT RESPONDING"), at most 60 lines a game
  (`ForegroundTrail`). The Walkthrough watch logs each state with the route and whether Big Picture is in front.
- Tests: `tests/core3508.test.mjs` (end plan, exit, held hand-off), `CoreHealth.Tests/Core3508SafetyTests.cs`
  (Launcher and SocialClubHelper never the game, the budget, the trail), `MarkIII.Tests/Core3508KeyTests.cs`
  (the Windows key with Steam not polling). The window code itself (`GamingWindowFocusService.cs`) builds only on Windows.

### The SoulCalibur III freeze (15 Dec 20:59, a ROM through rom-launcher.exe)

- **What the log holds** (work/freeze2112/agent.log). 20:59:03-05 LSFG 2x, 3x, 4x from Quick Access (three restarts of
  Lossless Scaling in 1.4 s); 20:59:55 Exit Game; 20:59:56 Core's in-game loop still measured the closing game's menu and
  re-installed its sheet in the overlay's windows; 20:59:56 "Post-game Big Picture foreground confirmed"; 20:59:58 the
  leftover rom-launcher closed politely. Then nothing, and Steam stayed frozen after Lossless Scaling was closed, so Lossless
  Scaling is not the only cause. The plugin's own log and Steam's logs of that minute are not in the evidence: **the
  cause is not proven.** Compared with RDR: both ended with Steam's interface no longer answering seconds after a game
  end Core was taking part in (RDR: Big Picture forced over the game; SC3: Core working in the closing overlay); in both
  the agent itself stayed well.
- **What Core changes now.**
  - Once Exit Game is chosen, Core's in-game loop does nothing in that game's overlay windows for 20 s
    (`exitQuiet3508`, keyed by `index.tsx`'s exitChosen).
  - Lossless Scaling: Exit Game stops scaling at once while the game still runs (`core_game_exit_chosen`, in its own
    thread, Steam's call never held up); a stop that does not confirm within 4 s hides the outputs without waiting on
    their thread (SetWindowPos, asynchronous), Core's own Lossless core included (its output belongs to the plugin's
    process); scaling with no game running for 3 s is stopped by a guard (`ls_no_game_verdict`, read only while Core
    scales). Every step logs the state of Lossless Scaling's windows (class, visible, output or settings, topmost, NOT
    RESPONDING, owner pid). The settings-window hider no longer takes a topmost, non-activating or captionless window
    (`ls_is_output`): 3.5.7 could hide a scaling output. The Collector's `rom-launcher.exe` is never a scaling target.
  - The agent's foreground trail (Tour safety) logs which window is in front and whether it hangs.
- **To prove it next time:** Steam's `logs\webhelper.txt`, `logs\console_log.txt` and `logs\cef_log.txt`, Decky's plugin
  log for Core around the freeze, and agent.log after Steam's restart.

### In-game: Walkthrough on a blank starfield (Vonn's hand test)

- **Cause.** Walkthrough hands off to Big Picture's browser (overlay back to the game, Big Picture in front, then
  `NavigateToExternalWeb`). The toolbar and MENU hint showing for 1-2 s means the browser route arrived; the page then
  went away, leaving Big Picture's starfield. The agent.log of the hand test is not in the evidence, so whether Big
  Picture lost the front to the running game or its helpers (which 3.5.7 restyled, above) or the browser view closed is
  **not proven**. The tour's line only checked the hand-off's order on a dry run.
- **Fix.** Core watches every in-game web hand-off (`startWebWatch3508`): a spinner ("Opening the walkthrough") until
  the browser route has held 1.5 s with Big Picture in front; if it never arrives within 12 s, or the page goes away
  within 20 s, Core's own "Couldn't open the walkthrough" with Back (Core's 12 languages). B (Steam's cancel) or Escape
  always closes the spinner or the fallback and goes to the game's page in Big Picture. The watch logs every state.
- **Tour.** A new page `ingame-walkthrough` opens the real Walkthrough, waits for the watch (loaded or fallback), is
  captured, then goes back. The backend measures the capture (`walkthroughPage` in index.json): less than 3 % of the
  small grey picture lit is a blank screen and fails.

### In-game: the Steam menu does not scroll

- **Cause.** Down moved Steam's focus through the rows, but nothing scrolled the box holding them: Quick Access follows
  its focus (3.4.28 `followFocus`), the Steam menu never did, and that helper only takes `overflow-y: auto|scroll`
  boxes, while the menu's column clips (overflow hidden) once Core's layout sets its height. The tour's walk measured
  `menu.scrollTop` of the class map's Menu, not the box that scrolls, and "every row stayed on screen without
  scrolling" was printed whenever the area check passed.
- **Fix.** Every overlay Steam menu document follows its focus (`watchMenuScroll3508`, the class map's Menu as the
  bound; Big Picture's own menu window is not touched): on each focus move, after the next frame, the nearest ancestor of
  the row whose content is taller than itself and whose overflow is not `visible` scrolls the row in with a 12 px margin.
  It reads the DOM after Steam rendered, so the 3.5.7 parent anchoring (React reusing Core's wrapper) is unaffected.
- **Tour.** The walk measures that scroller, records how many focused rows started below the fold, and fails when any
  did and the list never scrolled (`foldVerdict3508`). Test: a 10-row list in a 300 px box.

### 1. Steam's Play pink, not crimson

- **What the captures show.** The whole capture is lifted, not Play. In 23-game-steam.jpg Core's own top-bar date
  (#9AA4AE in every capture) reads (255,241,241), the footer's MENU and the stat labels clip to white; in the same tour's
  25-game-steam-your-stuff.jpg (the same Steam page, scrolled) the date reads (164,169,173) and Core's "Start
  Walkthrough" button on that page reads exactly (224,49,75). Steam Play (255,86,126) against Core's crimson is ×3.03 (G)
  and ×2.97 (B) in linear light with R clipped: one factor on every channel, and that factor is Windows' SDR white 240
  nits / 80 nits = 3.00. A hover tint or a white layer would not give one factor. The same lift shows on other captures
  of Home and the Library (01-home, 02-home-favorites with blown-out covers, 09-library); and the 3.4.21 power menu
  (#4B545D captured #7F8D9A) is ×3.0 too. Every tour since 3.4.24 captured Steam's game page on screen one lifted.
- **Cause.** A capture-wide lift of W / 80 in linear light: what a GDI capture of the HDR desktop gives when it reads a
  window presented in scRGB (1.0 = 80 nits) without Windows' SDR-white scaling; which captures get it depends on how
  Big Picture's window is presented at that moment, which the captures cannot tell. No rule of Core's sheet or Steam's
  lightens Play: no CSS change was made (it would have been a guess, and would darken Play on the TV if the lift is
  the capture's only).
- **The check.** `playColour.outOfGame.frameLift` reports the per-channel factors and SDR white / 80; the line says
  "uniform ×3.00 on every unclipped channel (SDR white 240 / 80 nits = 3.00): the capture's whole frame is lifted, not
  Play's colour". The gate still fails (delta 51 > 6): no pass is faked.
- **HDR model.** The 3.5.7 model says Steam's pages are lifted by 203 / W, so nothing at W ≥ 203. The measured lift is
  W / 80 (×3.0 at 240 nits; the 3.4.28 ×2.7 fits 216 nits and could not come from 203 / W, whose largest value is
  2.54). So no lift remains unexplained by the capture, and none of the measurements supports the model's premise that
  Steam's pages are lifted on the TV. The maths is not changed (at Vonn's 240 nits the palette is off, scale 1.0), but
  with the SDR slider below 203 nits it would darken Steam's pages; check on the TV before relying on it (TV check 1).

### 2. In-game crimson probe (0,0,0)

- **Cause.** The capture holds the overlay (07-ingame-hdr-crimson.jpg shows the Steam menu's rows). `showSwatch` took
  the first `MainMenu_` document, MainMenu_uid2, Big Picture's own menu window behind the game (the lowest popup id),
  not the overlay's MainMenu_uid13 (focused). Only Core's HUD is excluded from capture.
- **Fix.** The swatch goes into the overlay's menu window (`swatchDocIndex3508`: never the lowest id when two or more
  exist; the focused one, else the newest; else SP Overlay). A sample at most (12,12,12) is "not measurable (the swatch
  is not in the capture)", never a colour delta; such a part is left out of `playColour.ok` (null when it is the only
  part).

### 3. Library > Completed

- **What the evidence holds.** index.json and the captures only (no snapshot JSONs). The capture shows the focus on
  "Milk inside a bag of milk inside a bag of milk" and an empty title (3.5.6's capture had the title; its check ran
  earlier). The walk is one Down press and lasts 1.2 s: 40.3 ms/s is about 49 ms of Core in total, two ordinary passes
  (`ui-pass:change-settle` and `ui-pass:mutation`, about 12 ms each over four documents, hence 8 `has-marks` and 8 of
  each `pass-*`). No pass repeats itself in the data: it is not a loop, but a short window over two passes; which change
  started them (a new document such as the notification toast in the capture, or the row Steam mounted) is not proven.
- **Gap found in the code.** The strip wrote a cover's name with `titleOf`, which read only the first 12 of the 24
  fibers `propsChain` collects, and the focus guard hands the nearest element matching any cover selector, which can sit
  deeper than Steam's capsule that the check uses. An allowed cover whose name read empty wrote "" and was recorded as
  the cover that named the strip, so no re-read followed.
- **Fix.** `titleOf` reads the whole chain; an empty name is never "named" (the strip clears, records `empty-name` and
  re-reads through the capsule). The check's failure now carries the strip's last reason (`named`, `empty-name`,
  `refused`, `tab-changed ...`, `no-cover`), so the next tour proves which one it is.

### 4. Style A/B averages empty

- **Cause.** Not the averaging: the page's warning was `verdict; averages`, and `ui_tour.py` kept the first 200
  characters of every warning. 3.5.7's verdict ran to 180, so the line ended at "style A/B averages: " (exactly 200).
- **Fix.** The averages come first (`styleAbWarning3508`) and the backend keeps 600 characters (`WARNING_MAX`).
- **The runs as they stand** (longest frame, two runs each): core 41.7 / 24.9 (33.3), off 24.9 / 8.5 (16.7),
  no-universal 8.5 / 16.6 (12.6), no-has 16.7 / 16.7, no-substring 17.5 / 16.7. The only long task was core's first run
  (65 ms, Core 0 ms, the first variant walked), and core's second run equals off's first. The spread of one sheet
  (off: 24.9 vs 8.5) covers the difference: the evidence no longer points at Core's sheet. The sheet is not rewritten.

### 5. The in-game tour left the game running

See Tour safety: the pass now exits the game it launched through Steam's Exit Game and checks that it closed.

### 6. Living room and power-on "no record"

- **Confirmed.** The agent started at 20:05:08 with Windows up 42 h (`uptimeMs=152455203`, the 3.5.7 update's
  restart): no cold boot to time (a cold boot is the agent starting within 10 min of Windows). The last wake (19:59:07)
  had no game noted before the sleep and ran under the 3.5.6 agent, which recorded no wakes. LivingTimings.cs writes and
  reads both records as designed; no bug found.
- **Lines.** "cold boot: none recorded (turn the PC off and on, then run the tour) | wake: none recorded (sleep the PC
  during a game, wake it, then run the tour)"; the baseline says "boot: no cold start this session" and "power-on: no
  cold start (turn the PC off and on, then run the tour)" (its line is kept to 300 characters).

### Vonn's additions

- **Home > Apps, Start11 twice.** Both entries are hidden: the utility rule (`corePages3428.ts UTILITY_APPS_3428`) now
  takes every Start11 spelling ("Start11", "Start11 v2", "Start11v2", "Stardock Start11"), for Core's own shortcuts and
  Steam's software alike. The 3.5.7 tour's 04-home-apps.jpg shows neither, so the names on Vonn's PC were not seen here.
- **The small-mark rule stays at 64 px** (ringless micro orb below 64): unchanged; `coreForm.test.mjs`,
  `core3313.test.mjs` and `core3508.test.mjs` pin it.

### Not verified here

Nothing ran on Windows: the agent's window code (launcher exclusion, budget, foreground trail, Windows key wiring), the
Walkthrough watch on Steam's real browser route, the menu follow on Steam's real column, Steam's Exit Game from the
tour, and whether the capture lift exists on the TV.

### TV checks (3.5.8)

1. Windows HDR on: look at a Steam game's Play and a ROM's Play on the TV (not a capture): the same crimson? Send a
   phone photo of both if not.
2. Run the in-game pass with Red Dead Redemption: the Rockstar launcher window is not stretched full screen
   (agent.log "Borderless: Launcher (...) left alone"); the Walkthrough page loads, or Core's "Couldn't open the
   walkthrough" shows and B gets out; the pass ends with the game closed by Exit Game and Big Picture back where the run started.
3. In RDR by hand: Steam menu, Down to Exit game: the list scrolls with the focus. Walkthrough: a page, or the fallback.
4. With a game running, tap the Windows key: Core's menu. If Steam ever hangs, a tap opens Start.
5. UI tour: Completed's check passes, or its line names the strip's reason; the styleab line carries the averages;
   `playColour` carries `frameLift`.
6. Turn the PC off and on, run the tour: the Living room and baseline lines carry a cold boot.
