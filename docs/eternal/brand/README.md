# Eternal brand assets

The settled marks, boot sequence and interface mockups for Eternal and its branches. The decisions behind them
(colours, the family rule, the boot timing, where marks appear in the interface) are in the Core design guide,
section "Mark IV form". These files are the source of truth for the Mark IV form work.

## Wordmarks (3.5)

Spec: `gemini-wordmarks-2026-12-05.txt`. Code: `Source/GamingModeDeckyPlugin/src/coreWordmarks.ts` (one geometric
alphabet, 100-unit cap, each branch's heart inside one letter; finishes metal, flat, mono-white, mono-black), drawn by
`FamilyWordmark` in `coreMarks.tsx`. The preview page is `preview/wordmarks-preview.html` (repository root, not shipped).

Usage (Vonn, Dec 5: "classy and elegant ... use them neatly and sparingly to enhance the look, not make it
overwhelming"):

- One brand mark per screen. Never put a wordmark beside its own emblem: the CORE wordmark's O already carries the
  reactor, so it never sits next to Core's emblem or family mark.
- CORE wordmark: the Steam menu rail (metal, alone, "by Eternal" as small dim plain text under it), the Dashboard
  header (alone) and About's title (44 px). About is the CORE wordmark, "by" and the ETERNAL wordmark, the version and
  the credits: no family mark and no family row (Vonn, Dec 5).
- ETERNAL wordmark: only in About and credits, as the maker line (the plain "by" or its localized prefix, then the
  wordmark).
- Below 16 px use the flat finish: the metal diamond's dark facets disappear at small sizes. Keep the ETERNAL wordmark
  at 14 px or more; at 10 to 12 px the diamond in the A is no longer readable.
- The other branches' wordmarks are not used in Core's interface yet; Jarvis, Aincrad, Log Pose and Netrunner keep
  their emblems where they already appear.

## 3.4.6: the 2.5D family (current)

Masters (Vonn, Dec 4; working pages, used as given): `gemini-family-sheets-2026-12-04.html` (every mark),
`gemini-boot-sequence-2026-12-04.html` (the 6.6 s boot), `gemini-screensaver-2026-12-04.html` (the screensaver), and
the written spec `gemini-2.5d-spec-2026-12-04.txt`. `Source/GamingModeDeckyPlugin/tools/gen-core-marks.mjs` runs the
sheets' own functions and writes the code's copies and `marks/2.5d/` (per branch: `-hero`, `-flat`, `-mono`, `-alone`,
`-family`, and `-128`/`-64`/`-32`/`-16`, which switch to Alone below 48 px). `mockups/3.4.6/` holds key frames, the
family row, the update ring and the icons, rendered from the shipped code; `tools/render_icons.py` and
`tools/render_boot_spark.py` make the icons and the agent's spark cue.

Two levels of mark: the **family mark** (the solid platinum keyhole lock with the branch's heart, its orbit at -19.5
degrees and its world) for boot, the update screen and the app icon; the **emblem alone** (the heart in its
platinum bezel with the hero orbit, or the heart alone below 48 px) for the Quick Access tab, the top bar, glyphs and
the screensaver.

Jarvis at small sizes (3.4.14): below 32 px (`GLYPH_BELOW_PX`) Jarvis is drawn as its **glyph**, not the emblem alone:
the voice core's five bars from the heart's flat drawing, unchanged, scaled to fill 88% of the box (`GLYPH_FILL`), the
centre bar brightest (`#A8EBFF`, the others `#39D0FF`), no bezel. At 24 to 28 px the bezelled emblem read as a sparkle
orb on the TV (3.4.13 tour 55). The generator builds it from the same heart (`glyphSvg`), exports
`marks/2.5d/jarvis-glyph.svg` and `FAMILY_GLYPHS.jarvis`; `SmallFamilyMark` (coreMarks.tsx) picks it, and the Quick
Access rail tab (24 px) and the Jarvis panel header (28 px) use it. At 32 px and up, Jarvis keeps the emblem alone.
Only Jarvis has a glyph; the other branches keep the emblem alone at every small size.

Colours (locked): Eternal `#FF4FB4`, Core `#E0314A`, Aincrad `#B44CFF` (highlight `#D46BFF`, deep `#5B1FA8`), Log Pose `#FF8A1F`, Netrunner `#D9F23A`,
Jarvis `#39D0FF`; platinum bevels `#FFFFFF` / `#C8D3E2` / `#69768A`, satin face `#FFFFFF` / `#E5ECF5` / `#BFCAD9` /
`#8795AA`. Eternal's diamond has no world. The folders below are the 3.4.3 family, kept for reference.

## 3.4.3 family (superseded)

| Folder | Contents |
| --- | --- |
| `marks/eternal/` | Eternal mark (colour, white, black, on Night) and wordmark, SVG + PNG |
| `marks/core/` | Core mark (colour, white, Night) and the hero render |
| `marks/family/` | All six branch marks: flat SVG, clear (transparent) SVG, hero render: Eternal, Core, Aincrad, Log Pose, Netrunner, Jarvis |
| `boot/` | `Core-boot-preview.mp4` (8.7 s, timing and feel only) and `layers/`, the separate SVG layers the real boot is built from |
| `mockups/` | Core UI mockups (Home, Control Center, Update, About), family sheets, app icon, lockup |
| `source/` | The Python scripts that drew everything (Pillow, numpy, rsvg-convert, ffmpeg; font Rajdhani, OFL) |
| `mockups/3.4.3/` | Key frames of the shipped boot sequence, the progress ring, the family row, both screensaver styles and the icons, rendered headless from Core's code |
| `tools/render_icons.py` | Core's app and setup icons (ICO 16 to 256) from `marks/core/core-mark.svg` (48 px up) and the plain reactor (16 to 32 px) |

Colours: Platinum #D6DCE4 (locks, orbits, text), Night #0B0710, Eternal diamond #FF4FB4 (facets #FF9AD4, #FF4FB4,
#F0379F, #A0166A), Core #E0314A, Aincrad #8B6CFF, Log Pose #FF8A1F, Netrunner #8CE43A, Jarvis #39D0FF. A branch's
colour lives only in its heart and its world.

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
  The old ring-and-ticks Core logo files stay in this folder (`core-logo*.svg`); nothing in Core draws it any more
  (3.4.18: the mode-switch transitions draw the 2.5D mark from `boot/layers/`, through the agent's generated
  `ModeTransitionArt.cs`).

