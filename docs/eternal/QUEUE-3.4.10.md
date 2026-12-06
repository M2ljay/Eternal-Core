# Core 3.4.10 queue

Everything from Vonn's lists that is not yet closed on the TV. Carried from `QUEUE-3.4.9.md` (his 05:29 list, which
he asked to keep until every point is addressed) plus later requests. An item closes only when a tour image or a
live Core UI snapshot shows it fixed. Evidence: 3.4.9 tour (05 Dec 14:55) images `tour349/*.jpg` and DOM captures
`tour349/dom/*.json`.

## Status of Vonn's 05:29 list after 3.4.9

| # | Item | Status after 3.4.9 | Owner |
| --- | --- | --- | --- |
| 1 | Home: L1/R1 hidden until scrolled | Done (tour 01) | — |
| 2 | Home: tab names highlight on hover | 3.4.10: rule reaches the real tab (`._3eEbSkt…` > `._1nq0ibcu…`, tour 03 capture: plate radius already applied); focus state captured by the new focus probe `home-tab` | open-items job |
| 3 | Home: achievements bar square | Done (tour 03) | — |
| 4 | Home: L1/R1 glyph boxes half square | Done (tour 03) | — |
| 5 | Home: Club text box cut off | Done (tour 06: chips whole); 3.4.10: a title cut at two lines ends in an ellipsis | open-items job |
| 6 | Library: tabs squeeze and disturb the footer when scrolling past All Games | 3.4.10: overflow read from the tabs' boxes (the last tab's name plate made a fitting row "overflow", so picking Completed scrolled it and hid All Games); a fitting row is put back at 0; no smooth scroll. Proof: tour page `library-tabs-toggle` (Retro/Completed x5) + `diagnostics.tabRows` | open-items job |
| 7 | Library: red bar at top of cover | Done (ring) | — |
| 8 | Steam game page: Play/Install could be prettier | 3.4.10: label had Steam's 16 px/500 (button's 18/700 never reached it), Install's glyph 50% opacity: both fixed. Probe `game-play` | open-items job |
| 9 | Steam game page: controller icons cut off at bottom | Not cut in tour 17/23 (26 px glyphs in 48 px boxes, 8 px above the footer, no clipping ancestor); focused state: probe `game-icon` (clip report) | open-items job |
| 10 | Steam game page: tab cards squished, text to the edge | Judged done (tour 18/19/21: 22 px inside the cards); probe `game-card` | open-items job |
| 11 | Steam game page: boxes half square, half round | 3.4.10: selectable boxes inside cards (Activity's update entries) take the control radius; Forge 1.22.2 panes/buttons rounded (tour 22 Mods tab was square) | open-items job / hover standard |
| 12 | ROM page: Play/Install clipped at top on hover | Done (tour 23: Play focused, lifted 2 px, ring whole; row padding 7 px, no clipping ancestor); probe `game-play` reports any clip | open-items job |
| 13 | ROM page: Mods card square box on the rounded one | Fixed: Forge 1.22.2 (card fills The Collector's slot; Collector's generic button rule had made it raised, 9 px, unshifted) + Core clears the slot. Needs Forge 1.22.2 released | open-items job (Forge repo) |
| 14 | ROM page: Game info list icons | Done (Collector 0.34.1) | — |
| 15 | ROM page: tab marker differs stick vs trigger | Trigger state verified (tour 24/27/28: white name, one crimson bar); stick state captured by probe `rom-tab-active` | open-items job |
| 16 | Awesome Mix: homemade, small boxes, toggles, rounded era | Judged on tour 47 (list in the open-items report: text sizes 8-10 px, dead gap in the player, dim secondary controls); not edited here | wordmarks job (1.3.1) + open-items judgement |
| 17 | Awesome Mix: Settings a peer tab; search shows recent | Done (1.3.0) | — |
| 18 | Media: "No screenshots yet" covers the Steam menu | Mechanism in place since 3.4.8 (hidden while side menu open); proof: new tour page `media-steam-menu` + `media-empty` surface | open-items job |
| 19 | Power menu: spacing, starfield | Done (tour 37) | — |
| 20 | QAM: tabs cut off, white divider | Done (tour 52) | — |
| 21 | QAM Jarvis: family logo | Header still the old orb (tour 53) | wordmarks job |
| 22 | QAM notifications: Steam's look | Done (tour 38) | — |
| 23 | QAM Assemble: missing | Done (rail icon back; menu label in Assemble 1.1.1) | — |
| 24 | QAM Awesome Mix: homemade, speed dial size, no Big Picture setting/full-screen icon | Done in 1.3.0 except polish (16) | as 16 |
| 25 | QAM plugins: hide unneeded | Done (tour 44) | — |
| 26 | QAM Core: logo, font, slider, power mode, Settings/Power icons | Done; audio-card gap: 3.4.11 (3.4.10 tour 54 still ~100 px: 3.5's `[class*="Field"]` padding landed on every part of the field and stacked; now only the field rows pad). TV check pending | 3.4.11 job |
| 27 | Core settings: hard to find, merge with Steam Settings | Merge done. 3.4.10 tour 33: Controller still twice and Voice card-in-card. 3.4.11: Steam's page found by any route/link part or its exact title, the list recorded in the snapshot (`settingsMerge`); settings pages one surface (no field boxes). TV check pending | 3.4.11 job |
| 28 | Steam updates in Updates | Done | — |
| 29 | Dashboard left list doesn't scroll back to the top | 3.4.10: a left-column row resets the Dashboard and Steam's boxes above it to 0 (fixed inside a transformed route = scrolled with it); proof: `dashboard` surface with scroll metrics on every Dashboard page | open-items job |
| 30 | AMD Adrenalin | Done (installed 5 Dec 15:04) | — |
| 31 | Plugins lists ALL plugins | Done | — |
| 32 | Health suggests fixes | Done. 3.4.11: TV "Not paired" fix is Pair the TV from the TV (no desktop step); TabMaster's settings error: Core's boundary now carries the pages where TabMaster reads them. TV check pending | 3.4.11 job |
| 33 | System tab cluttered | 3.4.11 (judged on tour 70 + its `dashboard` capture): one row style in Stream mode, Startup tiles are one-line buttons, no field boxes, the card's ~70 px of trailing padding removed so Advanced moves up into view. TV check pending | 3.4.11 job |
| 34 | Tab highlight left AND underneath | One standard in progress | hover-standard job |

## Later requests (5 Dec afternoon)

- Wordmarks, one mark per screen (wordmarks job).
- One hover/focus standard: power-menu look, crimson left bar, else crimson line underneath (hover-standard job).
- Restart prompt in the middle of the screen after a driver/update install (hover-standard job).
- Wake the PC with any controller (wake job).
- Gemini's 3.4.9 review (wordmarks job).
- Screensaver exit: UI, logo, UI. Done (3.4.10): no wake beat after the saver (`circlesScreensaver.ts`; pinned by `tests/screensaverExit.test.mjs`). Coordinator + open-items job.

## 3.4.11 (3.4.10 tour, 05 Dec 16:23): what it still showed wrong

Evidence: `tour3410/*.jpg` and `tour3410/dom/*.json`. Details: CORE-UI.md "3.4.11". Pinned by `tests/core3411.test.mjs`.

| What | Status |
| --- | --- |
| Settings: Controller twice (33) | Fixed in code; the capture holds no routes, so the next snapshot's `settingsMerge.pages` must confirm how Steam's page was matched |
| Settings > Voice card inside card (33, also Dashboard 56-63) | Fixed (one surface) |
| QAM Core audio-card gap (54; the capture held no QAM nodes) | Fixed from the image and the rule's cause |
| Health TV "pair on the PC" (66) | Fixed: Pair the TV in Health and Settings > Power (agent `/tv/find`, `/tv/pair-here`; TV power settings from the TV) |
| Health: TabMaster "Couldn't find home element" (66) | Fixed on Core's side; the count covers 6 h, so errors from before the update fade out by themselves |
| System page (70) | Decluttered (item 33) |
| Media empty page one big focused grey row (30) | Fixed (regression of the 3.4.10 focus standard) |
| Jarvis tab: three left edges (55) | Fixed |
| Search results: an empty gunmetal box under every capsule, focused result drawn as a row (34/35; also in 3.4.9) | 3.4.12 polish: card clear, capsule is the tile (ring + lift); snapshot records `search-result` tiles. TV check pending |
| Task manager: "Running now" card mostly empty (68) | Open (minor; the panel fills the page by design) |

## 3.4.12 polish (3.4.11 tour, 05 Dec 19:07)

Details: CORE-UI.md "3.4.12 polish". Pinned by `tests/core3412.test.mjs`.

| What | Status |
| --- | --- |
| Search: empty box under capsules, focused result as a row (34/35) | Fixed (tile); next tour's `search-result` capture confirms the structure |
| System: ~70 px under Default startup (70) | Fixed (3.4.11's rule never matched on the hashed client) |
| System: Gaming Mode tile reads as focused (70) | Fixed: raised at rest, current mode = crimson tick |
| Game page scrolled to tabs: hints over the feed (19) | Fixed: footer band |
| Settings: inner boxes on Power/Home Assistant, Core headings off the rows' edge (56, 58, 61, 62) | Fixed |
| Library: the focused first-row cover's ring hidden under the tab row's fade (07-17) | Open: needs the Library scroller's padding from a capture |
| Media captured blank (30) | Open: tour timing (Steam had not drawn Media yet; 31 a moment later has the empty state) |
| Toast bottom centre over Home's row (71) | Fixed: a carried-over standalone default yields to bottom right; a place picked in Core is kept |
| Jarvis header/rail "old orb" (55) | Checked: already the locked emblem (alone); pixels match the reference |
| Health attention cards and Usage's strip carry a crimson left bar at rest, the focus standard's mark (66, 69) | Open: design decision for Vonn |
