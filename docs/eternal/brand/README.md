# Eternal brand assets

The settled marks, boot sequence and interface mockups for Eternal and its branches. The decisions behind them
(colours, the family rule, where marks appear in the interface) are in the Core design guide. These files are the
source of truth.

## Mark V family (current, 13 Dec 2026)

Master: `mark-v-brand-master-v6.3.html` (Vonn's final v6.3 page: tokens, hearts, and the functions that draw every
mark). Geometry: `core-reference-trace-spec.md` (the locked keyhole trace; orbit at -26.76 degrees).

| Folder | Contents |
| --- | --- |
| `marks/` | The 58 SVG masters: `<branch>-keyhole-{hero,flat,mono}`, `<branch>-orb-{hero,flat,mono,alone,micro-alone}` for Eternal, Core, Aincrad, Sunny, Netrunner, Jarvis and Latveria; `eternal-wordmark.svg`, `core-by-eternal-horizontal.svg` |
| `icons/<branch>/<variant>/` | PNG renders of every mark, 16 to 512 px |
| `icons/<branch>.ico` | The branch's Windows icon (micro-alone at 16 to 64 px, hero orb at 256) |
| `archive/mark-iv/` | Everything the Mark V family superseded (moved, not deleted) |

The seven branches (colour, highlight, deep): Eternal `#FF4FB4` / `#FFA6DA` / `#8A1156` (the parent; its ring has **no
world dot, by design**), Core `#E0314A` / `#FF7A8E` / `#6E1021`, Aincrad `#B44CFF` / `#DFABFF` / `#521A96` (VR), Sunny
`#FF7A1A` / `#FFB87A` / `#8A3A00` (on the go; replaces Log Pose and keeps its glass-orb symbol), Netrunner `#D9F23A` /
`#F1FF94` / `#5E6E08`, Jarvis `#22B8FF` / `#99E0FF` / `#085680`, Latveria `#2EA043` / `#86EFAC` / `#14532D` (the home).

Where each mark is used in Core (Vonn, 13 Dec 2026):

- **Keyhole hero**: the boot (Eternal's keyhole, landing on the branch's hero orb), About-level hero moments, the update
  ring (v6: the chrome track stays whole; crimson sweeps the front half, then the back), the agent's mode-switch
  transitions, `cube.png`.
- **Orb**: Core's everyday mark (screensaver, sleep). Below 64 px every small mark is the **micro-alone** orb: the Quick
  Access title and rail, the Steam menu's small marks, Downloads, the in-game rail, Jarvis's rows, the Decky plugin
  icon, the title-bar icon and the ICO's small frames.
- **Wordmarks**: the CORE BY ETERNAL lockup on the Steam menu, in About and in the raster wordmarks (update dialog,
  Quick Access header, onboarding, the Gaming Mode splash, the installer panel); ETERNAL as the maker line. The 3.5
  family wordmarks (`coreWordmarks.ts`) are archived.
- **Glow**: static marks keep the stem beam they carry. A downward "beaming" stem glow is for animations only (boot,
  wake, launch); its spec comes with the animation pass.

Code copies, never redraws: `Source/GamingModeDeckyPlugin/tools/gen-core-marks.mjs` runs the master's own functions
and writes `src/coreMarkArt.ts`, `screensaver/marks.js`, the agent's `BootPreludeArt.cs` and `ModeTransitionArt.cs`.
Its `--check` (run by `tests/coreForm.test.mjs`) also fails if any file in `marks/` stops matching the master. After a
master changes: run `node tools/gen-core-marks.mjs` in `Source/GamingModeDeckyPlugin`, rebuild the plugin and copy the
shipped files (CORE-UI.md, "Mark IV form").

The boot's timing is still `gemini-boot-sequence-2026-12-04.html` (ported to `coreBootTimeline.ts`); only its art
changed. `gemini-screensaver-2026-12-04.html` and `gemini-sleep-sequence-2026-12-05.txt` remain the motion masters.

## v6.1 polish (Core 3.5.7, 14 Dec 2026)

Applied to the master's own functions (so every file in `marks/`, the generated code and the rasters follow):

- **Mono is a true one-colour stencil.** Everything visible is `currentColor` (or `#FFFFFF`) at opacity 1; depth comes only
  from `#000000` knockouts inside masks. The keyhole's frame is now cut 3 units each side of the orbit's near half, and the
  orbit's far half stops 3 units short of the keyhole's outline, so the mark reads in one colour. Masks write `#FFFFFF`
  and `#000000` (no colour names).
- **`#orbit-front` is one neutral machined silver**, the same on all seven branches: Hero, a banded linear gradient along
  the orbit's axis whose every stop has R = G = B (`SILVER_STOPS`; the orb's ring takes the same stops along its own
  -19.5 degree axis, and so does the update ring's front); Flat, `#D4D4D4`; Mono, `currentColor`. No branch tint. The
  agent's mode-switch transitions use neutral stops for the front too (`ModeTransitionVisual.FrontFinish`).
- **48 px and below: the ringless mark.** The rule is now <= 48 px. Core already switches to the micro-alone orb below
  `ALONE_BELOW_PX` (64 px, Vonn's 13 Dec rule), which includes 48, so nothing in Core's code changed; the check pins it.
- **Locked geometry did not move**: keyhole head (128, 98), r 61.08 / 43.62; orbit centre (128.32, 142.47), 107.21 x
  40.25, -26.76 degrees; world (223.40, 97.71) r 13.43; the hearts; layer order orbit-back, stem-glow, keyhole-frame,
  heart, orbit-front, world.
- **Check:** `node tools/check-marks-v61.mjs` in `Source/GamingModeDeckyPlugin` (run by `tests/core3507-living.test.mjs`)
  fails if the locked paths, the hearts' numbers (pinned in `tools/marks-v61-hearts.json` from the pre-polish master), the
  layer order, the mono colours, the orbit front's silver or the small-size rule change, or a shipped raster drops under
  256 px.
- **Rasters regenerated** (rsvg-convert, from `marks/`): `icons/<branch>/{keyhole,orb}-{hero,flat,mono}/` at their
  existing sizes (mono rendered white), the 256 px frame of each `icons/<branch>.ico` (its 16-64 px micro-alone frames are
  unchanged), the ICO copies Core ships (`app.ico`, `Playhub.ico` x2, the Gaming Mode `logo.ico`) and `cube.png` (1024
  px, x2). The micro-alone, alone and wordmark rasters had no orbit front and did not change.

## Superseded (archive/mark-iv/)

- The 3.4.6 2.5D family: `gemini-family-sheets-2026-12-04.html`, `gemini-2.5d-spec-2026-12-04.txt`, its exports
  `marks/2.5d/` and the Jarvis glyph; the boot layers `boot/layers/` the 3.4.18 transitions drew.
- The 3.5 family wordmarks: `gemini-wordmarks-2026-12-05.txt`, `code/coreWordmarks.ts` and its test.
- The 3.4.3 family: `marks/eternal/`, `marks/core/`, `marks/family/`, `marks/emblems/`, `core-logo*.svg`,
  `core-wordmark.svg`, `eternal-logo*`, `eternal-wake.svg`, `source/` (the Python that drew them), `tools/render_icons.py`
  and `tools/render_brand.py`.
- `mockups/` stays in place as the history of the interface.

All designs are original. Core's reactor is Core's own design, not Marvel's arc reactor.

## In the interface (Mark IV form, 3.4.3)

Core's code copies these masters, it does not redraw them: `Source/GamingModeDeckyPlugin/tools/gen-core-marks.mjs`
writes the plugin's `src/coreMarkArt.ts`, the screensaver's `marks.js` and the agent's `BootPreludeArt.cs`, and a test
fails when a master changes and the copies do not. After editing a master: run `node tools/gen-core-marks.mjs` in
`Source/GamingModeDeckyPlugin`, rebuild the plugin and copy the shipped files (see CORE-UI.md, "Mark IV form").

- Family mark: boot (Eternal's, then Core's), the update screen (`OrbitProgress`: the orbit fills with crimson),
  the app, setup and agent icons (`tools/render_icons.py --write`).
- The Steam menu's logo, at the top of the rail, beside a faint right-edge hairline: 3.4.8 showed the CORE by Eternal
  lockup (Core's family lock, a small tracked `CORE` and `by Eternal`); 3.5 shows the CORE wordmark alone with "by
  Eternal" under it (see Wordmarks). Quick Access carries no logo, the Core panel included.
- Emblem alone: Core's small marks on Steam's pages; the plain reactor (no orbit) for the Quick Access tab icon and
  anything under 32 px; the bouncing screensaver.
- Boot: the agent draws glint, Eternal, the family and the dive (WPF, from `BootPreludeArt.cs`); Core's plugin draws
  Core's beat and Home over Big Picture from the same crimson (SVG). Timing as approved, 8.7 s; wake 1.5 s.
- `boot/layers/` were the reference for the split (the lock, the orbit's halves, the world and its gap, the chamber,
  blades and core); the code takes the same shapes from `marks/family/*-clear.svg`, which carry every branch.
- Colours in the interface: crimson `#E0314A` replaces the old `#D7263D`, platinum `#D6DCE4` the old steel `#C9D1D9`.
  The old ring-and-ticks Core logo files are in `archive/mark-iv/`; nothing in Core draws them (Mark V: the mode-switch
  transitions draw the keyhole hero through the agent's generated `ModeTransitionArt.cs`).

