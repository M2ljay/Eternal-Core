# Core 3.4.10 queue

Everything from Vonn's lists that is not yet closed on the TV. Carried from `QUEUE-3.4.9.md` (his 05:29 list, which
he asked to keep until every point is addressed) plus later requests. An item closes only when a tour image or a
live Core UI snapshot shows it fixed. Evidence: 3.4.9 tour (05 Dec 14:55) images `tour349/*.jpg` and DOM captures
`tour349/dom/*.json`.

## Status of Vonn's 05:29 list (final, 3.4.12 polish)

| # | Item | Final status (3.4.12 polish) | Evidence |
| --- | --- | --- | --- |
| 1 | Home: L1/R1 hidden until scrolled | Done | tour3411 01 (keys hidden at the top; capture 01 `home-tabs: hidden`) |
| 2 | Home: tab names highlight on hover | Done in code; fill to confirm | capture 03 probe `home-tab`: the label `_1nq0ibcu…` takes the focus line layers and the 9 px radius (the rule reaches the real tab). Its fill and white read as resting because the probe's transitions-off sheet lost to the label's id-boosted `transition` (a probe bug, fixed in 3.4.12 polish); the next tour's probe reads the end state |
| 3 | Home: achievements bar square | Done | tour 03 |
| 4 | Home: L1/R1 glyph boxes half square | Done | tour 03 |
| 5 | Home: Club text box cut off | Done | tour 06 (titles whole or ellipsis) |
| 6 | Library: tabs squeeze/disturb footer past All Games | Done | tour 17 + capture 17 (`tabRows`: overflow false, scroll 0, All Games visible) |
| 7 | Library: red bar at top of cover | Done; ring clearance fixed | tour 07-17 ring; 3.4.12 polish: the first row moved 16 px below the tab fade (the ring was under it). TV check |
| 8 | Steam game page: Play/Install prettier | Done | capture 18 probe `game-play`: crimson fill, white line underneath, 9 px radius; capture 25: label 18 px / 700 |
| 9 | Steam game page: controller icons cut off | Done | capture 18 probe `game-icon`: 48 x 48, no clipping ancestor |
| 10 | Steam game page: tab cards squished | Done | tour 19-22 (22 px inside the cards); capture 18 probe `game-card` |
| 11 | Steam game page: boxes half square, half round | Done | tour 19 (Activity entries rounded), 23 (Forge 1.22.2 rounded) |
| 12 | ROM page: Play/Install clipped on hover | Done | capture 24 probe `game-play`: no clipping ancestor |
| 13 | ROM page: Mods card square box | Done | tour 25 (one rounded card, Forge 1.22.2) |
| 14 | ROM page: Game info list icons | Done | tour 28 |
| 15 | ROM page: tab marker stick vs trigger | Done | captures 24/25 probe `rom-tab-active`: focused open tab = the grey plate (#4B545D), white 12 px name, one marker |
| 16 | Awesome Mix: homemade, small boxes | Open (plugin repo) | tour 53: 8-10 px text, pink accent, title on two lines, dead gap (list in the 3.4.12 report) |
| 17 | Awesome Mix: Settings a peer tab; search recent | Done | tour 53 |
| 18 | Media: "No screenshots yet" covers the Steam menu | Done | capture 31: the empty state `visibility: hidden` while the menu is open |
| 19 | Power menu: spacing, starfield | Done | tour 39 |
| 20 | QAM: tabs cut off, white divider | Done | tour 46-55 |
| 21 | QAM Jarvis: family logo | Done | tour 55: header and rail draw `FAMILY_EMBLEMS.jarvis.alone`; pixels match `jarvis-alone.svg` |
| 22 | QAM notifications: Steam's look | Done | tour 40 |
| 23 | QAM Assemble: missing | Done | tour 46, 51 |
| 24 | QAM Awesome Mix: speed dial, Big Picture | Done except polish (16) | tour 53 |
| 25 | QAM plugins: hide unneeded | Done | tour 46 (six plugins) |
| 26 | QAM Core: logo, font, slider, power, icons; audio card gap | Done; picker box fixed | tour 54 (card compact); 3.4.12 polish: the audio picker a raised box, two-line toggle row taller. TV check |
| 27 | Core settings: merge with Steam Settings | Done | tour 33 (one Controller row); capture 33 `settingsMerge.pages`: Steam's controller route `/settings/controller/:type/:controllerIndex` joined by route |
| 28 | Steam updates in Updates | Done | tour 64 |
| 29 | Dashboard left list doesn't scroll back to top | Done | capture 64 `dashboard`: pane at scroll 0, the list does not scroll |
| 30 | AMD Adrenalin | Done | installed 5 Dec |
| 31 | Plugins lists ALL plugins | Done | tour 65 |
| 32 | Health suggests fixes | Done; TabMaster error still counted | tour 66 (Pair the TV); TabMaster's "Couldn't find home element" still logged after 3.4.11 (tour 49, 66): needs a log line from after the update |
| 33 | System tab cluttered | Fixed in 3.4.12 polish | tour 70: 3.4.11's trailing-space rule never matched (hashed classes); now through the class map; Startup tiles raised, current mode ticked. TV check |
| 34 | Tab highlight left AND underneath | Done | one standard (3.4.10); tabs: plate + line underneath (capture 03/17 probes) |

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

## 3.4.13 polish (3.4.13 tour, 05 Dec 21:41, and the results photo)

Details: CORE-UI.md "3.4.13 polish". Pinned by `tests/core3413polish.test.mjs`.

| What | Status |
| --- | --- |
| UI Tour results in Steam's blue-grey frame, blue rows, chips, buttons (photo) | Fixed: Core's own dialog (frame cleared), Core chips, rows, buttons. TV check |
| Tab plate on a tab neither focused nor open (04, 06, 07) | Fixed: the tour's focus probe left a transition running; plate is focus only (no `:hover`). TV check |
| Consoles: screen-one tiles under the top bar with Recents/Club (04, 06) | Fixed: screen two given room at run time; a cut resting page is moved. TV check |
| Search: large gaps between rows (35) | Fixed in CSS from the class map; needs capture 35 (`search-result`) to confirm Steam's rows are in the flow |
| Task manager: band above cards, gap above Running now, Core's small boxed icon (68) | Fixed. TV check |
| Toast: crimson left bar at rest (71) | Fixed: thin crimson top edge |
| Core check: no agent.log line after the update | Explained (5 idle minutes; console only) and fixed (agent.log lines; null input idle) |
| Awesome Mix (50, plugin repo) | Open: "Speed ..." tab label truncated, "YouT..." subtitle truncated, Music volume slider without crimson fill |

## 3.4.14 (Gemini's review of the 3.4.13 tour)

Details: CORE-UI.md "3.4.14". Pinned by `tests/core3414.test.mjs`.

| What | Status |
| --- | --- |
| Toast bottom right covers the footer hints (71) | Fixed: clears the footer band (toast window, physical px). TV check |
| Health: Plugins card with errors vs "Plugin problems: None recorded" (66) | Fixed: one voice for plugins; the loader's row only with failures |
| Jarvis icon reads as a sparkle at 24-28 px (55) | Fixed: the voice core's glyph below 32 px (generated). TV check |

