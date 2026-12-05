# Core 3.4.10 queue

Everything from Vonn's lists that is not yet closed on the TV. Carried from `QUEUE-3.4.9.md` (his 05:29 list, which
he asked to keep until every point is addressed) plus later requests. An item closes only when a tour image or a
live Core UI snapshot shows it fixed. Evidence: 3.4.9 tour (05 Dec 14:55) images `tour349/*.jpg` and DOM captures
`tour349/dom/*.json`.

## Status of Vonn's 05:29 list after 3.4.9

| # | Item | Status after 3.4.9 | Owner |
| --- | --- | --- | --- |
| 1 | Home: L1/R1 hidden until scrolled | Done (tour 01) | — |
| 2 | Home: tab names highlight on hover | Unverified (hover not in stills) | open-items job |
| 3 | Home: achievements bar square | Done (tour 03) | — |
| 4 | Home: L1/R1 glyph boxes half square | Done (tour 03) | — |
| 5 | Home: Club text box cut off | Fixed in 3.4.9, check tour 06 | open-items job |
| 6 | Library: tabs squeeze and disturb the footer when scrolling past All Games | Hypothesis fix only; unverified | open-items job |
| 7 | Library: red bar at top of cover | Done (ring) | — |
| 8 | Steam game page: Play/Install could be prettier | Restyled in 3.4.8; judge tour 17 | open-items job |
| 9 | Steam game page: controller icons cut off at bottom | Unverified | open-items job |
| 10 | Steam game page: tab cards squished, text to the edge | Unverified | open-items job |
| 11 | Steam game page: boxes half square, half round | Unverified | open-items job / hover standard |
| 12 | ROM page: Play/Install clipped at top on hover | Unverified | open-items job |
| 13 | ROM page: Mods card square box on the rounded one | Open: drawn by Forge's extension markup | open-items job (Forge repo) |
| 14 | ROM page: Game info list icons | Done (Collector 0.34.1) | — |
| 15 | ROM page: tab marker differs stick vs trigger | Fixed in 3.4.9; verify | open-items job |
| 16 | Awesome Mix: homemade, small boxes, toggles, rounded era | Redesign 1.3.0; header/L1R1 in 1.3.1; text size open | wordmarks job (1.3.1) + open-items judgement |
| 17 | Awesome Mix: Settings a peer tab; search shows recent | Done (1.3.0) | — |
| 18 | Media: "No screenshots yet" covers the Steam menu | Unverified | open-items job |
| 19 | Power menu: spacing, starfield | Done (tour 37) | — |
| 20 | QAM: tabs cut off, white divider | Done (tour 52) | — |
| 21 | QAM Jarvis: family logo | Header still the old orb (tour 53) | wordmarks job |
| 22 | QAM notifications: Steam's look | Done (tour 38) | — |
| 23 | QAM Assemble: missing | Done (rail icon back; menu label in Assemble 1.1.1) | — |
| 24 | QAM Awesome Mix: homemade, speed dial size, no Big Picture setting/full-screen icon | Done in 1.3.0 except polish (16) | as 16 |
| 25 | QAM plugins: hide unneeded | Done (tour 44) | — |
| 26 | QAM Core: logo, font, slider, power mode, Settings/Power icons | Done; audio-card gap and title size in progress | wordmarks job |
| 27 | Core settings: hard to find, merge with Steam Settings | Done (merge); icons/duplicate Controller fixed | wordmarks job |
| 28 | Steam updates in Updates | Done | — |
| 29 | Dashboard left list doesn't scroll back to the top | Unverified | open-items job |
| 30 | AMD Adrenalin | Done (installed 5 Dec 15:04) | — |
| 31 | Plugins lists ALL plugins | Done | — |
| 32 | Health suggests fixes | Done; hint paths and badge count in progress | wordmarks job |
| 33 | System tab cluttered | Advanced row in 3.4.8; judge tour 68 | open-items job |
| 34 | Tab highlight left AND underneath | One standard in progress | hover-standard job |

## Later requests (5 Dec afternoon)

- Wordmarks, one mark per screen (wordmarks job).
- One hover/focus standard: power-menu look, crimson left bar, else crimson line underneath (hover-standard job).
- Restart prompt in the middle of the screen after a driver/update install (hover-standard job).
- Wake the PC with any controller (wake job).
- Gemini's 3.4.9 review (wordmarks job).
- Screensaver exit: UI, logo, UI. Done (3.4.10): no wake beat after the saver (`circlesScreensaver.ts`; pinned by `tests/screensaverExit.test.mjs`). Coordinator + open-items job.
