# Queue 3.4.15 — Vonn's photo feedback (5 Dec 2026, 22:17–22:52)

1. (01-steam-menu.jpg) Steam menu: does not follow our highlight rules; CORE and "by Eternal" don't look properly aligned.
2. (02-library-tabs-bug.jpg) Library: when focus is on the tab row, the bug happens (Vonn: "it might be TabMaster, it might not be"). Photo: only five tabs drawn (All Games to Nintendo, then a gap to R1), the grid broken: left half empty, covers ghosted and doubled (50 Cent Bulletproof drawn twice, offset), covers dimmed/translucent, a misplaced cover column. Reproduce: focus moving onto the Library tab row (compare with the Retro/Completed toggle repro).
3. (03-cover-ring.jpg) Game art (covers/tiles): "we never agreed on the red border. A short red line underneath will suffice." DECISION: replace the crimson ring on art tiles with a short crimson line under the focused art (focus standard's tile form changes everywhere: Library, Home, Consoles, Search, Media, collection tiles, app tiles, Club, Task manager cards).
4. (04-play-button.jpg) Game view Play button: doesn't look aligned or good in general. Photo: icon far left and label off-centre with a big gap between them (not centred as a group); the white focus line runs nearly the full width at the bottom inside the button and looks heavy; the button sits close to the footer. Redesign Play: icon + label centred as one group, proper padding, a refined focus treatment.
5. (05-controller-icon.jpg) Game view: the CONTROLLER stat's gamepad icon is cut off at the bottom (bottom edge of the glyph sliced flat). Note: the 3.4.12 probe said "no clipping" for game-icon — the probe measured the wrong element; this is the stat block icon under "CONTROLLER" in the stats row next to Play.
6. (06-game-tab-double-line.jpg) Steam game view tabs: double underline on the focused open tab (focus plate's crimson line inside the plate + Steam's/Core's own short open-tab marker below the plate). One line only.
7. (07-library-cover-top-clip.jpg) Library: the focused (lifted) cover sticks up above the top — its top edge and ring are cut flat (clipped by the scroller/fade) on the VR tab's first row. (With item 3 the ring goes; the lift/clip must still go: no clipped top on any focused cover.)
8. Library/covers: remove the badge icon in the bottom-right of the art (the controller badge, the "VR" badge, the "2" count badge seen on covers in 03/07 and the 3.4.13 tour 07). No badges on cover art.
9. (09-rom-bottom-tint.jpg) ROM game view (The Collector, Bulletproof): the darkening tint at the bottom (behind Install / stats / footer) doesn't cover the whole screen width — art shows unshaded at the edges/bottom strip. Also visible: Install button same icon/label spacing issue as item 4; the grey square "layers ▾" button (version/branch picker) doesn't match Core's style.
10. (10-rom-tabs-r1.jpg) ROM game view tabs (The Collector): pressing R1 moves the open tab (crimson line under COMMUNITY) while controller focus stays on another tab (grey plate on ACTIVITY) — Steam doesn't do this; focus and the open tab must stay together when switching with L1/R1. Also the line must sit INSIDE the plate (box), not below it (currently a short line under the plate). (The card below looked blue in the photo; Vonn confirms it is gunmetal on the TV — camera lifts dark greys into blue. Not an issue.)
11. ROM game view (screen two, tabs): the starfield isn't moving (frozen stars behind the tab content). Starfield must drift there like everywhere else (check whether The Collector's page hosts a static copy, the animation is paused on that host, or reduced-motion/visibility pauses it).

NOTE (Vonn): phone photos make gunmetal look blue; every surface that looks blue in these photos is gunmetal on the TV. Ignore apparent blue.
12. (12-home-tabs-double-line.jpg) Home tabs: same double line (long line inside the plate + short marker below). RULE FROM VONN for every tab row: only ONE bar, it is SHORT (like the open-tab marker, not full width), and it sits INSIDE the box (plate). Applies to Home, Consoles, Library, game page tabs (Steam + ROM), Search, Dashboard if any.
13. (13-assemble-expanded.jpg) Assemble (expanded Discord view, Direct messages): didn't get the rounded update — square DM rows, square left nav highlight (grey fill + left bar, square), full-width crimson underline under the page title (should follow the tab/heading rules), thin vertical divider line. First check whether Assemble 1.1.2 is installed (Updates page); if it is, the expanded view wasn't covered by 1.1.2's polish.
14. (14-awesome-mix-fullscreen.jpg) Awesome Mix full-screen Home: the smaller tiles (New albums & singles, playlists) are too small, so titles get cut off ("FRESH (Del...", "Playaz Only...", "Forever You...", "New Episod..."); make tiles larger / fewer per row so titles read. Focus highlight: the crimson ring + an L-shaped line wrapping the tile is wrong — follow the new standard: just a short crimson line underneath (same as game art, item 3).
15. (15-mix-volume-label.jpg) Awesome Mix (all views): drop the "Music volume" label; the speaker icon alone is enough (keep an accessible label for screen readers only). Slider takes the freed width.
16. (16-mix-podcasts.jpg) Awesome Mix Podcasts: text cut off ("Crash Dummies P...", "Club 520..."). Also visible in the photo: podcast art fails to load (browser's broken-image icon on a blank tile — show a proper placeholder in Core style and fix the image loading), and tiles have a white outline border (focus/hover ring that isn't the standard; standard = short crimson line underneath).
17. (17-mix-player-unreachable.jpg) Awesome Mix full-screen page: the Now Playing hero card on the left (Resume, transport, volume) cannot be reached with the controller at all — focus never enters it. Must be navigable: left from the content enters the player; transport buttons, scrubber and volume all focusable; also consider a global play/pause shortcut (e.g. a face button hint in the footer).
18. (18-activity-container-focus.jpg) Steam game page Activity tab: the whole large container gets highlighted when scrolling down (crimson bar down its entire left edge + a long crimson line across an item) — focus is landing on the container, not the item. Vonn: "it might be time to rethink if we should have large gunmetal boxes at all." DESIGN QUESTION to put to Vonn with a mockup: drop big gunmetal container panels (Activity, Your Stuff, Community, Game Info, Settings pages?) and let items sit directly on the starfield as their own cards, so focus always lands on an item. Either way: containers must never take focus styling.
19. (19-download-icon.jpg) Top bar while downloading: Steam's download indicator (square game icon with a thin blue progress bar under it, sitting between search and the globe) is unstyled. Vonn's idea: the downloading game's icon takes over the avatar's place (top-right circle), and the avatar's circle becomes a crimson download progress ring around it; when nothing downloads, the avatar returns. Also seen on the Downloads page: disk-usage line is mint green (not Core's palette) — check.
20. (20-two-settings.jpg) "We now have 2 different settings menus. We need to pick one and optimize it." Steam Settings (with the merged Core group) AND the Dashboard's Settings section both exist (3.4.8 kept the Dashboard copy for one release as a fallback). DECISION NEEDED from Vonn: which one stays (recommend: Steam Settings with the Core group, since that's where people look; Dashboard keeps only its own pages — Updates, Plugins, Health, Apps, Task manager, Usage, System — and its Settings entry becomes a link into Steam Settings), then optimise that one (layout, sections, grouping, the Voice page etc.).
21. (21-power-menu-bg.jpg) Power menu: the menu itself is good, but the whole screen behind it is flat black (stars only inside the menu box). The full-screen background behind the Power menu needs updating: drifting starfield across the whole screen (and/or the page behind dimmed under it), consistent with "every black background has stars".
22. (22-qam-rail-bar.jpg) Quick Access rail (tab icons on the right): the selected/focused tab's bar must be UNDERNEATH (short, inside the plate), not on the side. Rail tabs follow the tab rule, not the list-row rule.
23. (23-short-box-bar.jpg) Assemble QAM (expand button, square icon buttons): short/compact boxes (icon buttons, square tiles, small buttons) get the bar UNDERNEATH, not on the side. RULE FROM VONN: "We should always be choosing positions that look the best." => Left bar only for wide list rows (long, text-led rows); everything compact/short/square (icon buttons, tabs, rail icons, small buttons, tiles, art) gets a short line underneath, inside the box. Also visible: square-cornered panels/buttons in Assemble QAM (status card, Settings button) — rounding not applied there.
24. (24-mix-qam-transport.jpg) Awesome Mix QAM: focused transport button (repeat) shows the left bar — should be a short bar underneath (item 23 rule); "Music volume" words again — remove (item 15). Also: volume slider fill not visible (grey track, no crimson fill at 20%), "Speed ..." label truncated, "YouTube ..." truncated (from 3.4.13 leftovers).
25. (25-mix-tab-labels.jpg) Awesome Mix tab bar (Speed dial / Search / Library / Podcasts / Settings): remove all the words under the icons — icons only (keep accessible labels; the selected tab's name can show as the section heading below, e.g. "SPEED DIAL"). Focused tab: short bar underneath (currently left bar on Library). Also the selected tab and focused tab show two different markers (Speed dial: line; Library: plate+left bar) — same tab rule as Core: one short bar inside the box.
26. (26-qam-plugins-tab.jpg) Quick Access "Plugins" (Decky) tab still doesn't seem necessary. It lists Armory, Core, Forge, Awesome Mix, Assemble, The Collector — most already have their own rail icon (Core, Awesome Mix, Assemble) or Steam-menu/page entries. PROPOSAL: remove the Plugins tab from the rail; give the remaining ones a home: Armory (artwork) and Forge (mods) live on the game page / Dashboard > Plugins; The Collector's settings in Steam Settings' Core group or Dashboard > Plugins; Decky's own settings gear moves to Dashboard > Plugins. Check nothing becomes unreachable (each plugin's QAM panel content must have another way in).
27. (27-qam-core-options.jpg) Quick Access > Core: options feel too limited — "what else can we add here that will be most useful?" (QUESTION for Vonn with a proposal). And the toggles must match Steam's own toggles (Core's crimson pill toggles appear nowhere else — use Steam's native toggle look, coloured only where Steam colours it). Candidate additions to propose (TV-first, no desktop): Display mode (4K120 / 4K60 / 1440p / 1080p120) + VRR on/off; TV picture mode (webOS: Game Optimizer / Cinema / Filmmaker) and TV brightness/OLED light; Do not disturb (silence Core/Steam pop-ups); Sleep timer (sleep in 30/60/90 min, or after this game); Controllers: connected pads with battery + "identify"; Home Assistant scenes (living-room lights: Game / Movie / Off) through Jarvis's bridge; Screenshot / record last 30 s; Per-game settings shown only while a game runs (already); Night mode (lower brightness after 2am bedtime-aware).
28. (28-device-volume.jpg) Quick Access > audio: "Device volume 100%" for output "3 - LG TV" matches neither the PC's volume nor the TV's. Investigate what it reads (likely the Windows endpoint volume of the HDMI device, or a stale cached value) vs the Windows master volume vs the TV's own volume. DECISION for Vonn (proposal): when the output is the paired LG TV, this slider drives the TV's own volume over the pairing (webOS audio API) and shows the TV's real level, with Windows held at 100%; for any other output it drives Windows volume. Must stay in sync both ways (TV remote changes reflect here). Same photo also shows the Core crimson toggles (item 27: switch to Steam's native toggle) and the segmented Performance overlay control (check focus styling against the standard).
29. (29-home-tab-names.jpg) Home, below the shelf: the tab names were removed together with the L1/R1 glyphs. Vonn wanted only the L1/R1 button icons gone — bring the tab NAMES back at the bottom (no L1/R1 icons), styled per item 13 (one short crimson line under the active tab, inside its box). Same photo again shows the crimson ring on focused art (item 3: replace with short line underneath).
30. (30-tint-box-gap.jpg) GENERALISES item 9: on every page where art/background sits in a "tinted box", the box does not fill the screen — here a dark uncovered band runs across the top edge above the tinted area (Home/Consoles header). Sweep all pages with a backdrop/tint layer (Home, Consoles, Library, Steam and ROM game views, Media, Mix) and make the tint/backdrop layer full-bleed (inset 0, viewport-sized, behind the header). Add a UI Tour probe: backdrop rect must equal the viewport on every page. Photo also shows the Home tab bar (item 13: bar short and inside the box).
31. (no photo) Weather: drop the high/low — "too much". Show only the current temperature + condition icon, everywhere weather appears (Home header/clock area, screensaver, any QAM/status surface). Check the screensaver date/weather line (earlier "December 552" bug) still reads cleanly after removal.
32. (32-amd-row-focus.jpg) Core Settings > Display > AMD Radeon (AFMF row focused) looks "homemade": (a) the crimson left bar overlaps the text — it sits on top of the "F"/"G" instead of in reserved left padding; (b) a crimson outline ring is drawn around the toggle and is misaligned with it — and should not exist at all (focus = row fill + left bar only; the toggle stays Steam-native, item 27). Check the focus fill measures as the standard grey #4B545D in the DOM capture (it looks much lighter than other focused rows, though photos shift gunmetal toward blue), and the row's left inset is wider than the rows around it. Fix in the shared row component so every Core settings row (and every page using it) gets: reserved bar gutter, standard fill, no child-control ring. UI Tour probe: bar rect must not intersect any text rect; no focus outline on a child control inside a focused row.
33. (no photo) Core Settings page: holding/rapidly pressing down through the long list lags badly — focus falls behind the input and catches up late ("isn't used to that many menus"). Profile it: likely per-row re-render on every focus change (whole list re-renders, focus styling via state), smooth-scroll animations queuing up, or synchronous backend reads per row. Fix: memoised rows, CSS-only focus styling, cancel/replace scroll animation (scrollIntoView block:'nearest', no queued smooth scrolls during repeat), lazy-load sub-page data. Target: focus keeps pace with D-pad auto-repeat on the TV. Also feeds item 21 (pick one settings menu; fewer, grouped entries shortens the list).

## Decisions (Vonn, 5 Dec 22:55)

- Settings (20): Steam Settings with the Core group stays; the Dashboard's Settings section goes and its entry opens Steam Settings > Core.
- QAM Core (27): add Display mode + VRR, TV picture mode + OLED brightness (over the pairing), Do not disturb. Not now: sleep timer, controllers, lights, capture. Toggles become Steam-native.
- QAM Plugins tab (26): removed. Armory and Forge reached from the game page; plugin store and updates from Settings.
- 3.4.14 is not published on its own: its polish (m4/3414) folds into 3.4.15 together with this batch.
- Large gunmetal boxes (18): Vonn chose B (23:00) — no large gunmetal container boxes anywhere in Core; items sit on the starfield under section headings (date/section labels in small caps grey). Focused item: grey #4B545D plate + crimson left bar in its gutter (wide rows) or short line underneath (compact). Small input fields keep a subtle translucent fill. Sweep every page (game page tabs, Settings, Health, Updates, Dashboard, QAM panels where they use large boxes). Device volume (28): CONFIRMED by Vonn 22:56 — TV volume over the pairing when the output is the LG TV.

34. (no photo, 22:54) Armory (eternal-armory) still uses Playhub's colours and isn't styled at all. Restyle it to Core: gunmetal surfaces, starfield backgrounds, focus standard (left bar for wide rows, short line underneath inside the box for tiles/art/buttons/tabs, no rings), rounded corners, Steam-native toggles, Core type scale.

## Status (Core repo)

| Item | Status |
| --- | --- |
| 1 Steam menu | Done: CORE and "by Eternal" on the rows' icon column (maker spans the wordmark); focus also when Steam focuses the row's wrapper. The "highlight rules" part needs a TV look |
| 2 Library tab row | Partial: Core no longer scrolls a row that holds the focus and hides a tab only when two passes agree (the likely fight); TabMaster not ruled out, TV check |
| 3 Ring on art | Done: the short line inside the art everywhere (Library, Home, Consoles, Search, Media, collection tiles, Dashboard app tiles and windows, Plugin Store) |
| 4 Play | Done: icon and label one centred group, short white line, gap above the footer |
| 5 Controller stat icon | Done: an icon value gets a box it fits in |
| 6, 12 Double tab line | Done: the marker is the focus line itself, inside the box |
| 7 Clipped lifted cover | Done: no lift anywhere |
| 8 Cover badges | Done: read by place (bottom right, small, no image) and hidden |
| 18 Container focus | Done: containers never take focus styling; option B applied across Core |
| 19 Download indicator | Done: the game's icon in the avatar's circle with the crimson ring; Steam's indicator hidden; Downloads' green read as crimson |
| 20 Two settings menus | Done: Steam Settings > Core only; the Dashboard's Settings entry opens it |
| 21 Power menu background | Done: the menu's window is a Starfield host edge to edge |
| 22 Rail bar | Done: short line underneath |
| 23 Short boxes | Done as a rule: compact things take the line (Core's pages, the Quick Access row rule, the palette reader) |
| 26 Plugins tab | Done: removed; Dashboard > Plugins (Open per plugin, store, plugin settings) and Settings > Core > Plugins |
| 27 Quick Access | Done: Steam's toggles; Display (mode, VRR), TV picture (mode, OLED), Do not disturb |
| 28 Device volume | Done: the TV's own volume over the pairing while the output is the paired LG TV; Windows held at 100% |
| 29 Home tab names | Done: names stay, keys wait for screen two |
| 30 Full-bleed tint | Done on Home (hero, tint) and the play bar's band; other pages are checked by the new probe |
| 31 Weather | Done: temperature and icon only |
| 32 Row focus | Done: gutter, standard fill, no child ring (shared row rule) |
| 33 Settings lag | Partial: the per-move edge check was O(n^2) over the whole list; now a few nodes once a frame. Not profiled on the TV |

## Tour 3.4.15 (6 Dec 00:46) — findings for 3.4.16

- T1. The tour still visits the removed Dashboard Settings pages (56–63: "timeout: page not reached", 8 failures). Retarget those steps to Steam Settings > Core and its sub-pages.
- T2. Home screen two (Favorites / Achievements / Consoles / Recents): screen one's tiles peek in cut off at the top (coverClip 41–197 px), and the backdrop probe reads a scrolled rect. Either scroll screen one fully away or fade it; then make the backdrop probe measure the fixed layer.
- T3. Library: the first cover still renders larger than its neighbours with no short crimson line visible, and small dashes sit under several tab icons (PlayStation, Nintendo, Sega, Xbox, Retro). Verify on the TV; check whether the dashes are TabMaster's.
- T4. Favorites: a small ring badge in the top-right corner of a cover (Cyberpunk) — another badge item 8 missed.
- T5. Steam game Activity: page content scrolls under the footer (MENU overlapped by a news row and "Scroll to top").
- Good: Activity has no boxes; Play/Install centred with a short line; ROM page tint; Power menu starfield behind; QAM Core shows Steam toggles, TV volume, Do not disturb, Display, TV picture; rail uses the short line; weather is temperature only.
- G1. Two tab markers at once (Library: ALL GAMES line + INSTALLED plate; Home: FAVORITES line + ACHIEVEMENTS plate). One marker per row, always: moving focus along a tab row opens that tab (Steam's behaviour), so the plate and the line are the same tab. Fix the oneMarker probe, which missed this.
- G2. PLAY / primary buttons — DECISION (Vonn, 6 Dec 01:02): gunmetal by default, crimson only when focused; the short white line underneath on focus stays. No gradient, no outer ring (Gemini's platinum-ring idea not adopted). Install and Play share this. Apply the same to every primary button: Armory (Download and apply, Apply filters), Awesome Mix's play button, The Collector's Play/Install.
- G3. QAM Core: Performance overlay falls below the fold after the new rows. Tighten row padding / compact the toggles so the whole tab fits on one screen at 1080p.
- G4. Dashboard rail still lists Settings: make it open Steam Settings > Core directly (or remove it). Verify.
- G5. Footer glyphs: NOT a regression — Vonn chose the four-dot diamond glyphs and likes them (6 Dec 01:06). Keep them; do not bring back A/B/X/Y.
- G6. STANDING RULE (Vonn, 6 Dec 01:08): every black background has a starfield, and it is Gemini's high-res starfield (src/coreStarfield.ts per docs/eternal/brand/gemini-screensaver-2026-12-04.html, at devicePixelRatio). Sweep Core and every plugin; The Collector swaps its tiled star layer for Core's generator; tour probe for black backgrounds without stars.
- G7. Toggles (Vonn, 6 Dec 01:09): every toggle Core renders or restyles uses Steam's default toggle SHAPE (geometry, size, animation) in CORE's COLOURS (on: crimson #E0314A track, white knob; off: gunmetal/grey track). One shared rule; no custom pill or ring; tour probe.
- G8. RETIRE THE CORE DASHBOARD (Vonn, 6 Dec 01:14–01:17). "Open updates" (and every other link) still lands on the Dashboard. Everything moves, then the Dashboard route and its Steam-menu entry go:
  - Settings, Updates, Plugins, Health, System (stream mode, startup mode, Advanced, About) and Task manager → Steam Settings > Core, each its own page.
  - Apps → a Home tab "Apps" (beside Favorites / Achievements), with the Add app tile.
  - Usage → a compact "Usage" row in the Quick Access Core tab that opens a pane (CPU, GPU, memory, disk, network).
  - Every deep link (notices, toasts, Health fixes, "Open updates", restart prompt, plugin links) opens the new home directly. The old /playhub-dashboard route redirects to Steam Settings > Core for one release, then is removed. Tour steps retargeted.
- G9. Screensaver Eternal Unlock (Vonn, 6 Dec 01:24): corner hits are saved for the day — they survive screensaver sessions and restarts, and reset only when the unlock animation plays or the local date changes. Beacons still fade 60 s after a hit; already-hit corners show briefly when the screensaver starts.

## Status (3.4.16, Core repo)

| Item | Status |
| --- | --- |
| T1 Tour Dashboard Settings steps | Done: the tour visits Steam Settings > Core and each page (settings-core-*); the Dashboard's Settings entry is checked to land there |
| T2 Home screen two | Done: screen one's row fades on screen two; backdrop and coverClip probes measure the right thing (scroll 0, scrolled-away covers) |
| T3 Library first cover / dashes | Done: the dashes were Core's own family-tone markers (removed); the focused cover loses Steam's focus scale. TV check |
| T4 Ring badge (Cyberpunk) | Part of the cover art (same on Core's own Favorites tile, which draws only the image); badges are now read in any corner |
| T5 Activity under the footer | Done: game pages always have the footer band |
| G1 One marker | Done: focus along a tab row opens the tab; L1/R1 and tour switches move the focus to the open tab; probe counts the plate |
| G2 Primary buttons | Done in Core (Play/Install, .core-primary, Steam accent buttons, The Collector's Play/Install via Core's CSS). Armory and Awesome Mix style their own buttons: their repos |
| G3 QAM fits 1080p | Done: 44 px rows, no hint lines, 2 px gaps; model updated. TV check |
| G4 Dashboard Settings | Done: opens Steam Settings > Core; parameterised routes never navigated to |
| G5 Footer glyphs | Kept (Vonn's choice); nothing changed |
| G6 Starfield | Done: canvases at devicePixelRatio; Search host; stars probe. Game page tabs have a host already; the probe will say if Activity still shows none |
| G7 Toggles | Done: one colour rule on Steam's toggle, Core pills removed, toggles probe |
| G8 Retire the Dashboard | Partial: Updates, Plugins, Health, System moved to Steam Settings > Core and every link goes there. Open: Apps (Home tab), Usage (Quick Access row), Task manager page, route redirect, Steam-menu entry |
| G9 Screensaver corners | Done: kept for the day in localStorage; shown briefly at start |

## Carried to 3.4.17
- G8 remainder: Apps → Home tab; Usage → Quick Access Core row; Task manager → Steam Settings > Core page; /playhub-dashboard redirect; remove the Dashboard's Steam-menu entry and rail (then the Dashboard is gone).
- Check on the TV: Activity pane shows no stars despite a star layer (new probe should explain); screensaver corner storage survives a Windows restart; QAM Core fits one screen; focused covers no longer grow.

## Tour 3.4.16 (6 Dec 02:46) — findings for 3.4.17 (checked against the Core guide's rules)
- U1. Starfield: Steam Settings and every Core page under it are flat black with no stars (rule: every black background). The new stars probe fires on ~50 pages; on Home/Library the stars are faintly visible, so the probe also misreads an opaque black layer above the canvas: make the star layer sit behind the content on every page and fix the probe to sample the real stack.
- U2. Steam Settings sidebar: two "System" entries (Core's and Steam's) and both "Updates & plugins" and "Plugins". Rename Core's System (e.g. "Startup & streaming") and fold Plugins into one entry.
- U3. Updates & plugins page still uses three large gunmetal boxes (Core / Your plugins / Windows and drivers): rule says no large boxes.
- U4. Tab rows still show two markers on Library (ALL GAMES line + INSTALLED plate): G1 didn't take; moving focus along the row must open the tab.
- U5. Install on Steam's game page renders as a crimson gradient (rule: no gradient; gunmetal at rest, flat crimson only when focused, white line).
- U6. The Updates page reports The Collector 0.34.3 "Up to date" while 0.34.4 is published: the fork check caches too long or misreads the latest release.
- U7. Tour step settings-core-controller times out (page not reached).
- Good: What's new trap gone from 3.4.16? (fix lands in 3.4.17); Health reads All good; QAM Core shows Performance overlay on screen; Steam menu lockup; Search has stars.
- U8. (Gemini) Favorites has the same two-marker bug as Library (FAVORITES line + ACHIEVEMENTS plate) — part of U4.
- U9. (Gemini) The ROM page's Install is also a crimson gradient (24) — U5 applies to Steam's and The Collector's pages (Collector 0.34.4 not yet installed on the TV; verify after it is).
- U10. (Gemini) QAM Core still overflows: Controller layout half-clipped, Talk to Jarvis (and the coming Usage row) off-screen. Everything must fit one 1080p screen — consider a compact 2×2 toggle grid or moving rarely used rows into Steam Settings > Core.
- U11. (Gemini) The Plugins (plug) icon is still on the Quick Access rail despite the 3.4.15 removal.
- U12. (Gemini) Settings pages: the last rows (Plugins' Check for updates, System's About line) are cut off by the footer — add bottom scroll padding to the Steam Settings content area.
- L1/R1 glyphs (Vonn, 6 Dec 11:04): they STAY on Library and Favorites tab rows (and wherever Steam shows them). Only Home's bottom tab names go without them.

## Status (3.4.17, Core repo)

| Item | Status |
| --- | --- |
| G8 Retire the Dashboard | Done: Apps a Home tab (coreApps.tsx), Task manager a Steam Settings > Core page (CoreTaskManager.tsx; the agent's shortcut opens it), Usage a Quick Access > Core pane (CoreUsage.tsx); /playhub-dashboard redirects to Settings > Core for one release; Dashboard code removed; tour retargeted. TV check |
| U1 Starfield in Settings, stars probe | Done: Settings' inner layers clear; the probe finds pointer-events:none canvases itself. TV check |
| U2 Two System, Plugins twice | Done: Core's is "Startup & streaming"; Plugins folded into Updates & plugins |
| U3 Boxes on Updates & plugins | Done: caps headings on the Starfield |
| U4/U8 Two tab markers (Library, Favorites) | Done in code: plate on .gpfocus only, follow on a .gpfocus class change and titles with counts, probe reads the title's plate. TV check |
| U5/U9 Install gradient | Done in code: every primary in the play holder and The Collector's Install flat. TV check (The Collector's own CSS may also need a look in its repo) |
| U6 Collector "Up to date" | Cause: the one-hour check interval (0.34.4 published 20 min before the tour), not a misread. Now 15 min, and the Updates page asks again on open |
| U7 settings-core-controller timeout | Done: a parameterised Steam page opens by its sidebar row |
| U10 QAM Core overflow | Done: measured at 1348 x 758; toggles 2 x 2, Jarvis and updates in the header; 614 of 637 px. TV check |
| U11 Plugins icon on the rail | Cause found in code: Core's tab matched by key only (differs from its id through the Shortcuts bridge). Fixed; snapshot records the filter's reason. TV check |
| U12 Last rows under the footer | Done: bottom room on every Core page; footerClear probe |


## Tour 3.4.17 (6 Dec 12:37) — findings for 3.4.18 (checked against the Core guide)
- V1. Two markers on EVERY tab row, every page (Home top + bottom, Library, Consoles, game page tabs, Power menu): the open tab has the line and a second tab has the grey plate — the plate is always on tab 0, or on tab 1 when tab 0 is open. The probe now reports it reliably (per tab: "1 0p …"). Find the rule or state that plates that tab (a sibling/nth selector, Steam's remembered gpfocus on the row while focus is in the content, or Core's tab-follow) and fix; the plate may only show on the tab that has controller focus.
- V2. QAM Core 2×2 toggle grid looks broken: labels truncated ("Mute mic", "HDR outp", "Keep TV c", "Do not dis") and each switch floats above its label. Make each cell a proper compact row (label left, Steam-shaped switch right, vertically centred, full label visible — shorter labels like "Mic off", "HDR", "Keep TV out", "Do not disturb" if needed) or go back to single rows and move something else out.
- V3. The Plugins (plug) icon is STILL on the Quick Access rail (U11 didn't take). Read the UI snapshot's recorded reason for keeping it and fix.
- V4. Updates & plugins lists every plugin twice ("Your plugins" and "Installed plugins"). One list: name, version and status, Open, Remove.
- V5. Steam game page tab panes (Activity, Your stuff, Community, Game info, Mods) still have no stars; the news rows keep faint box outlines.
- V6. Tour step settings-core-controller still times out.
- V7. Home bottom tab bar (Vonn, 6 Dec 12:43): tab names always visible; L1/R1 glyphs appear only when focus moves down to the tab row (fade, no layout shift), hidden while on the shelf. Other tab rows keep L1/R1.
- V8. (Gemini) Install is still a vertical crimson gradient on the Steam and ROM game pages (19, 25) — U5/U9 didn't take.
- V9. (Gemini) QAM Usage: the GPU line clips its temperature; shorten the name (RX 9070 XT · 16 GB · 59°C), never truncate the value.
- V10. (Gemini) Settings: the About line on Startup & streaming and Voice's bottom sub-label are still cut by the footer; the probe should measure the last text line.
- V11. (Vonn 12:52) Every game view page: a shadow covers the very bottom — remove it (likely the 3.4.16 footer band); keep content clear of the footer with padding, not an overlay.
- V12. (Vonn 12:52, corrected 12:53) Game view: KEEP the controller settings icon in the right-hand row; REMOVE the tiny controller symbols in the stats row (Steam and ROM pages).
- V13. (Vonn 12:54) Steam menu entries still use Steam's own highlight (focused row turns white). Use Core's standard like the Power menu: grey plate + crimson left bar in its gutter, white text, no white fill. Tour captures a focused entry.
- V14. (Vonn 12:57, photo work/feedback-3418/V14-toggle-on.jpg) Toggles in the ON state look terrible: the crimson track is squared off and doesn't match the rounded OFF track. The recolour must keep Steam's exact geometry in both states (same pill radius, size, knob inset); colour only the element Steam colours, never one with a different radius. Probe compares on/off border-radius and size. Same photo: the focused slider row's plate looks far lighter than #4B545D — verify it's Core's plate, not Steam's.
- V15. (Vonn 12:59, photo work/feedback-3418/V15-settings-sidebar.jpg) Steam Settings sidebar uses Steam's own highlight (focused entry just brighter/white text), not Core's. Same fix as V13: grey #4B545D plate + crimson left bar in its gutter on the focused entry, the open page marked the same way when focus is in the content (one marker). Also the sidebar's divider lines are Steam blue: make them a subtle grey.
- V16. (Vonn 13:00, photo work/feedback-3418/V16-cover-focus.jpg) The short focus line on game art looks like it sits behind the art and blends in. Draw it on top of the art (above every image layer), solid crimson, with a thin dark backing so it reads on any cover.
- V17. (Vonn 13:00) The focused game SHOULD grow a little, like Home — 3.4.16 turned Steam's growth off (T3); bring it back but never let it clip over the tab row: give the first row enough top space or grow from the bottom edge.
- V18. (Vonn 13:03) Home Favorites (and Achievements/Apps) and Consoles Recents follow the same cover logic as V16/V17: slight growth without clipping the tab row, line on top of the art. One shared cover-focus rule.
- V19. (Vonn 13:04, photo work/feedback-3418/V19-qam-toggles.jpg) REPLACES V2: the cut-off toggle labels look bad — use symbols. Quick Access Core's four toggles become one row of four square icon tiles (mic off, HDR, keep TV out, do not disturb): off = grey icon, on = crimson icon; focus = grey plate + short line underneath; the focused tile's full name and state show as one small caption line under the row (e.g. "Do not disturb · Off").
- V20. (Vonn 13:06) Rename "Keep TV out" → "Stream mode" everywhere user-visible (12 languages); cast/stream icon on the Quick Access tile.
- V21. (Vonn 13:06, photo work/feedback-3418/V21-mix-header.jpg) Awesome Mix is the only Quick Access panel with its header centred — left-align title and source line like Core's and every other panel (Awesome Mix repo, 1.3.5).
- V22. (Vonn 13:06) Jarvis Quick Access panel: header text is grey, must be white like Core's; one shared header style for Core-owned panels.
- V23. (Vonn 13:09) The UI Tour must scroll: drive focus down every scrollable page, capture each screenful (+ the last), run all probes on each, record focus-step timing / jumps / unreachable items. Settings especially.
- V24. (Vonn 13:19, photo work/feedback-3418/V24-ingame-menu.jpg) The Steam menu WHILE PLAYING (game entry at top + the game submenu: Resume game, Controller settings, View game details, Achievements, Guides, Notes, Game Recording, Exit game) is unstyled: Core focus standard on both columns (shared nav-list rule from V13/V15), Steam-blue divider/underline/column lines → subtle grey, game header row in Core's look.
- V25. (Vonn 13:19) "Walkthrough on YouTube" → one word "Walkthrough", and it moves from the main menu (under Awesome Mix) into the game submenu directly under Guides. No marquee/clipped label.
- V26. (Vonn 13:19) ROM games (The Collector shortcuts) must get Achievements, Guides and Walkthrough in that game submenu too (Steam hides Achievements/Guides for non-Steam shortcuts): Achievements → The Collector's RetroAchievements view for that ROM; Guides → a guides page for the ROM (Core-styled search of the game + platform); Walkthrough → the same YouTube walkthrough as Steam games.
- V27. (Vonn 13:24, photo work/feedback-3418/V27-downloads.jpg) Downloads page is off: (a) the right-hand progress labels/bars ("Download", "Patching f…") are cut off at the screen edge; (b) the top-bar download indicator is NOT what item 19 asked — it is a separate square icon next to the bell; it must be the downloading game's icon filling the AVATAR circle with a crimson progress ring around it, and nothing else in the bar; (c) still Steam-blue everywhere: section rules, "Update on launch" pills, Clear All, the schedule download button → Core palette (grey rules, gunmetal buttons/pills, crimson accents); the green speed graph → Core crimson/platinum.
- V28. (Vonn 13:47) Game launch screen → concept B "Warp" (work/anim-mockups/launch-B-warp.mp4, build/ in that folder): black starfield, centred game logo, thin crimson progress line (2 px, 420 px, gunmetal track), step names in grey caps beneath; at hand-off the stars warp-streak toward the centre and cut to black. Replaces the current launch screen in coreLaunchScreen.ts. Mode-switch concepts awaiting Vonn's answer.

### Status (3.4.18, branch m4/3418)

| Item | Status |
| --- | --- |
| V1 Two tab markers | Done. Cause: the UI Tour's own focus probe draws the first tab that is not open (`captureProbes` picks it: tab 0, or tab 1 when tab 0 is open) focused for one read; the tab label's 120 ms fill and colour transition then faded from that look, and on Steam's client the fade stayed in the tab's style for the page's checks and screenshot (a plate with no line: the line is a background image, which never transitions). The label has no transition now, and the probe keeps its transitions-off sheet until a later task (`PROBE_RELEASE_MS`). Not seen in normal use; a fill fading without its line could have shown the same lineless plate there too |
| V2 | Replaced by V19 |
| V3 Plug icon | Done. Cause: the React projection's reconcile reuses the `DeckyTabProjection` retained in Steam's tree from the previous plugin load, so after an in-place update the old build's filter (3.4.15's key-only test, which failed open) kept running and 3.4.17's fix never ran. Decky's tab now leaves in Decky's TabsHook render path (`setPluginsTabRetired`, reinstalled on every load); the projection asks for the running load's filter |
| V4 One plugin list | Done |
| V5 Stars, outlines | Done: the game page host is never nested; wide four-sided outlines cleared (`data-core-rule="box"`) |
| V6 Controller step | Done in code: the sidebar row is picked by its words or its place when Core's card is not on screen. TV check |
| V7 Home L1/R1 | Done |
| V8, V11 Install gradient, bottom shadow | Done: the footer band on game pages was both; content clears the footer by padding |
| V9 GPU line | Done |
| V10 Footer | Done: a spacer at the end of every Settings pane; footerClear measures the last line of text |
| V12 Controller symbol | Done: the stats row's controller-type stat hidden (told by Steam's words); the icon row's controller button kept. The ROM page's stats row has no such symbol |
| V13, V15 Nav highlight | Done: one `navListFocusCss` for the Steam menu, Settings sidebar and Power menu; grey dividers; probe `navFocus`; the tour focuses a Steam menu entry |
| V14 Toggles | Done: the palette reader never touches a toggle (it squared the on track); probe compares on/off radius and size; a focused field's inner fills cleared |
| V16-V18 Covers | Done: one cover-focus rule (1.15 from the top edge, Home's shelf amount) and the mark over the art |
| V19, V20 | Done |
| V21 Awesome Mix header | Not in this batch (Awesome Mix's repository) |
| V22 Titles | Done |
| V23 Tour scroll | Done in code: controller walk with Steam's gamepad event, up to 6 captures per page, `scroll` numbers in index.json, zip cap 400 |
| V24 In-game menu | Partial: both columns take the nav rule and grey lines by the keys Core knows (NavigationMenuItem, SelectableAppWindow, AppColumn items); no in-game tour capture (needs a running game) |
| V25 Walkthrough | Partial: one word, no marquee. Not moved into the game submenu: Core has no hook into that column yet (needs a snapshot of its React tree) |
| V26 ROM submenu entries | Not done: same missing hook as V25 |
| V27 Downloads | Done: Steam's indicator always hidden; progress counts patching/staging; palette, graph, right inset |
| V28 Launch screen | Not in this batch |
- V29. (Vonn 13:52, approved) ANIMATIONS, built together:
  - Game launch screen = Warp (V28) plus four touches from Gemini's spec: the four-dot diamond for Close (right dot lit #E8EEF5, others rgba(154,164,174,.38)); step text crossfades over 180 ms; the game logo settles 0.985→1.00 on entrance (off under reduced motion); thin 2 px rgba(255,255,255,.12) track with a 3 px #E0314A sweep. No Core emblem on the launch screen (Warp is the game and the stars only).
  - Mode switches = Gemini's spec (attachment, 6 Dec 13:47) with three changes: (1) never slows the switch — the full sequence plays only when the switch is slow; when fast it compresses to the existing floors (1.2 s Gaming, 0.7 s Desktop) and while waiting the core breathes softly (as switch-to-gaming-slow.mp4); (2) reduced motion = ~250 ms crossfade to the steady emblem + label; (3) stars from Core's coreStarfield generator (same profile as everywhere), not a new 240-star set. Reuse BootPreludeArt's 2.5D emblem (the boot's own art); label only "GAMING MODE" / "DESKTOP" in Rajdhani SemiBold under the emblem, no CORE wordmark; remove #D7263D and the ring-and-ticks dial from mode-switch visuals. Reference mock-ups: work/anim-mockups/.
- V30. (Vonn 14:02) BUG: Settings cannot open while a game is running (on 3.4.17). Blocks the in-game snapshot for V25/V26. Diagnose before 3.4.18 ships.
- V31. (Vonn 14:04) In-game Quick Access: scrolling doesn't behave like out of game, and entering the panel needs an A press (Steam Controller) instead of focus going in. In-game Steam menu: pressing Settings flashes for a second, then closes. Agent log at 13:12 shows Core's 'Steam mirror Guide' path and 'Steam native game overlay: open-refused stage=proof-reply' — investigate the in-game overlay path (steamMirrorOverlay.ts, steamMirrorNavigation, dashboardOverlay).

## Tour 3.4.18 (6 Dec 14:55) — findings for 3.4.19
- W1. (Vonn 15:01, photo work/feedback-3418/W1-tour-results.jpg) The UI Tour results dialog is still too big for the screen (header and rows run off the top, buttons crowd the bottom). Fit it inside the safe area at 1348×758 with the list scrolling inside and the buttons always visible; restyle to the rules: no big gunmetal row boxes or blue fills (rows on the starfield, focused row = grey plate + left bar), Close/Open folder as gunmetal buttons (crimson only on focus), chips in Core colours.
- W2. Tour scroll pass on Settings drives the SIDEBAR (it walked Steam's own pages down to Interface) instead of the page content: scroll the content pane only. Library's scroll pass reports focus leaving the screen and jumps — check whether real or probe noise; the "unreachable" lists are mostly items already passed (probe noise) — only report items never focused AND below the last capture.
- W3. Tour housekeeping: the qam-decky step now fails (the Plugins tab is retired — drop the step, keep the per-plugin panel steps via their own route); settings-core-controller still times out; the screensaver started during the Quick Access captures (block it while a tour runs); the Steam menu capture still has no focused entry (V13 unverified).
- W4. Library second row: the focused cover grows 1.15× from its top edge and runs under the footer, hiding its line — grow from the edge that keeps it fully on screen (top row: bottom-anchored room; last visible row: grow upward) so the whole cover and its line stay visible.
- W5. Steam game page Community and Mods: the open tab shows two lines (tabMarkers "1 tab, 2 lines") — one line only.
- Good: toggles rounded in both states; plug icon gone from the rail; Quick Access icon tiles fit; stars warnings down from ~50 pages to 5.
- W6. (Gemini, 3.4.18 tour) Media empty page (31) is a flat slate-grey slab: starfield, no grey fill.
- W7. (Gemini) Large boxes left: Steam game > Mods (24, the whole No mods / Upscaling / Setup block), ROM game > Activity's MODS summary card (26), Consoles > Club's Your standing / Coming up / Nominations (07). Remove per option B.
- W8. (Gemini) Game page scrolling: on Activity scrolled (20-2) the tab bar floats transparently over the news text (give the sticky tab bar a solid starfield backing or let it scroll away); news/patch rows keep faint outlines; a focused news row shows a plain grey block with no crimson left bar. Community (22): cards scroll under the footer and a bright card washes out SELECT/BACK — content must stop above the footer (padding/clip, no overlay). Community and Mods also show a grey pill plate behind the active tab besides the double line (W5).
- W9. (Gemini) Power menu lost its full-screen starfield (52): back to a floating modal over the blurred Home — restore the starfield behind it (likely lost in the V13/V15 shared nav-list change).
- W10. (Gemini) L1/R1 consistency: rule = always shown on every tab row EXCEPT Home's bottom bar (shown only when focus is on that row). Steam game Activity (20) and all ROM game tabs (26–28) hide them — wrong; show them there.
- W11. (Gemini) Plumbing: Settings > Voice subtitle "Shortcut Ctrl+Alt+M: bind it to a controller chord in Steam" — remove or replace with a controller-friendly line. (ROM save details showing PC name and local path go to The Collector — separate.)
- W12. (Vonn 15:16, LOCKED, spec work/feedback-3418/W12-kinetic-dock-spec.txt) Game-art focus = Gemini's "Kinetic Dock · Smooth" with Neighbor Dim, Glass Sheen and Edge Guard: lift 8 px + scale 1.022 (replaces the 1.15 growth of V17/W4), overshoot ease, focused brightness/contrast + deep shadow, unfocused neighbours dimmed, one-shot glass sheen, the 28×3 crimson bar scaling in at 4 px up with a dark scrim, edge-aware transform-origin via a focusin helper (virtualized grids), Steam's own scale suppressed, reduced-motion off. Applies to Library, Home rows/Favorites/Achievements/Apps, Consoles, Search. Exception kept from the guide: no 1 px white ring in the focused shadow (no rings on art) unless Vonn asks. Watch performance of the :has() neighbour dim on big grids (item 33).
- W13. (Vonn 15:18, URGENT) Home > Favorites: the second row of games can't be selected (down never reaches it). Tour 3.4.18 shows the same on Favorites (12 unreachable), Consoles Recents (9), Achievements (4). Root-cause, fix, and make the tour fail hard on unreachable rows.
- W14. (Vonn 15:24, Gemini's read of Vonn's video of Library L1/R1 switching with TabMaster) Four bugs: (a) two markers one tab apart — the grey plate (looks blue on video) and the crimson line track different state and lag a step behind L1/R1; draw both from ONE selector (the element Steam marks active), never .gpfocus or a delayed attribute; (b) the tab row overflows and Steam auto-scrolls it, hiding ALL GAMES/INSTALLED/VR then XBOX/RETRO/COMPLETED — tighten tab padding/gap so all 9 fit without scrolling; KEEP the L1/R1 glyphs (Vonn's decision, 11:04 — Gemini's "hide L1/R1" is overruled); (c) rapid L1/R1 catches Steam's horizontal tab-slide mid-animation: blank black frames, clipped columns, flat grey skeleton tiles — disable the slide transition on the Library tab-content track and make loading placeholders transparent/near-black; (d) the first grid column is cut off past the left edge on All Games and PlayStation — fix the grid's left inset (may interact with W12 edge guard / growth).
- W14b. (Vonn 15:25) L1/R1 glyphs removed from Library's tab row (L1/R1 still switch tabs). Other rows keep W10's rule.
- W15. (Vonn 15:37) Quick Access > Core > Controller layout only lands at the top of Settings. Open Steam's controller configurator (for the running game, or Steam's own layout otherwise); same root cause as the settings-core-controller timeout.
- W16. (Vonn 15:41) The removed controller stat still flashes for ~1 s when a game page opens: hide with CSS before first paint, not after render; sweep other post-render hiders for the same flash.
- W17. (Gemini via Vonn 15:44, spec work/feedback-3418/W17-download-ring-spec.txt) Download ring refinements on top of what 3.4.18 (V27) shipped: paused state (ring steel #9AA3AE, game icon dimmed), 280 ms crossfade between the game icon and the avatar, icon kept until the fade ends; Downloads page with an active download: graph recoloured (SVG fill/stroke rules, or a canvas hue-rotate), Steam-blue CSS variables overridden on the page, status text unclipped, Clear All per the primary-button rule, rows on the starfield. Changes from the spec: NO gradient on the hero banner (flat dark backing), and its icon-URL helper has an operator-precedence bug — rewrite it. The tour must capture Downloads WITH an active download.
- W18. (Gemini via Vonn 16:05, from Vonn's video) TV volume slider rubber-bands while holding the D-pad: rapid setVolume floods webOS, and delayed TV status echoes yank the slider back (38→37). Fix: ignore incoming TV volume updates for 600 ms after the last user change (and while a write is in flight); update the slider instantly but coalesce ssap://audio/setVolume to one call per ~120 ms (leading + trailing, always flush the final value); 90 ms ease on fill/thumb. Keep TV-volume control (Vonn's decision); the LG OSD is webOS's own and can't be styled.
- W19. (Vonn 16:25–16:35, Gemini's parity spec work/feedback-3418/W19-game-view-parity-spec.txt) Steam and ROM game views made identical in shell, type, spacing, focus and surfaces. 3.4.19 is HELD for it. Vonn's answers: ADOPT Gemini's versions of (1) L1/R1 hidden on all game-page tab rows (Steam and ROM) — supersedes W10 for game pages; (2) a dark fade behind the footer (gradient allowed here); (3) gradient card art on the new ROM Community cards (gradient allowed here). Technical ROM details (emulator in the play bar, ROM file, active core, BIOS, RomM sync on Game info; Forge's folder and patch errors on Mods) MOVE to Properties. Split: Core (shell, tab bar, footer, Play size 126×42, metadata strip, right-side icons, Steam Activity/Community/Mods), The Collector (ROM page parity per tab), Forge (Mods rows without plumbing, no boxes).
- W20. (Vonn 16:45, Gemini's Home polish, spec work/feedback-3418/W20-home-polish-spec.txt) Focused-game hero title above the Recent shelf (title only), top/bottom hero scrims (gradient exception on hero art), Kinetic Dock on the Recent row, top bar on Favorites/Achievements/Apps, no L1/R1 jump, Achievements cards without grey slabs (cover, title, crimson hairline, X left · Y%), Apps' Add app tile as a dashed slot. OPEN: Gemini says hide L1/R1 on Home's tabs, but Vonn chose reveal-on-focus for Home's bottom bar — asked.
- W20b. (Vonn 16:49) L1/R1 glyphs hidden on all Home tab rows for now (supersedes V7's reveal-on-focus). L1/R1 still switch tabs.
- W19b. (Vonn 17:06) Confirmed: The Collector's Updates & DLC list lives in Properties; first-time save setup stays in Your stuff.
- W21. (Vonn 17:08, Gemini's Library polish, work/feedback-3418/W21-library-polish-spec.txt) W14 plus: a focused-title + count/sort strip between the tab row and the grid, symmetric grid padding (fixes the cropped first column), the footer dark fade on Library too, tab row spacing values.
- W22. (Vonn 17:30, Gemini's Media polish, work/feedback-3418/W22-media-polish-spec.txt) Starfield across Media, a starfield-native empty state with shortcut pills, single-marker filter tabs, 16:9 capture tiles with Kinetic Dock, clip badges, lightbox scrim and button rule, footer fade.
- W23. (Vonn 17:49, Gemini's Consoles & Club polish, work/feedback-3418/W23-consoles-club-spec.txt) Top bar on Recents/Club; L1/R1 removed on Consoles too (so no tab row shows them now); Club pick cards on the starfield without slabs or pills; the three bottom columns unboxed under a hairline; Recents gets the focused title and Kinetic Dock.

## For 3.4.20
- X1. (Vonn 18:14, "consider and apply for 3.4.20") Gemini's Settings restructure, work/feedback-3420/X1-settings-restructure-spec.txt: Core's tabs become Voice, Home Assistant, Look, Power, Streaming, Plugins, Health (Updates & plugins, Task manager, Startup & streaming retired into them); CORE/SYSTEM group headers and hairlines; open-item plate + bar; Power gains Startup mode and Updates & About (compact Check again / Rollback…); Streaming and Plugins tabs; Health gains status dots and Task manager; Voice line reworded. To decide with Vonn: where Steam's own updates and Windows/driver updates live once Updates & plugins is retired (Power > Updates & About?), and Task manager inside Health.
- X2. (Vonn 18:24, locked for 3.4.20) Power menu "Starfield List", work/feedback-3420/X2-power-menu-spec.txt: full-screen starfield, no modal box, Core emblem + POWER kicker, 4 rows with subtitles and icons, inline confirm for Restart/Turn off (focus on Cancel), Sleep and Desktop run their sequences.
- X3. (Vonn 18:30) The Collector (next version, with 3.4.20): bring back a QUIET missing-BIOS warning on the ROM play bar — shown only when the BIOS is actually missing, console wording (no file names), and pressing it opens Properties' BIOS section. Hidden when everything is fine.
- X4. (Vonn 18:34, tour 3.4.19) The screensaver still starts during the tour: from capture 49 (Search) onwards every capture is Core's own starfield screensaver (stars warnings on 24 pages). 3.4.19's hold via Steam's idle setting doesn't work. The screensaver is Core's ("Use Core Starfield as screensaver"): have Core's screensaver refuse to start while a tour runs (a tour-running flag it checks), and have the tour send a keep-alive (Steam's input-activity call or a harmless gamepad event) each step for Steam's own idle timer. Probe: fail a capture taken while the screensaver is up.
- X5. Tour 3.4.19 also: home-favorites coverClip "cut 180 px at the top" (screen-two row behind the tab bar); game-parity "not measured: tab row, Play" (the parity probe couldn't find them — fix the probe); Steam Community scroll "focus left the screen 10x".
- Good (3.4.19 captures 01–48): ROM game page matches Steam's (top bar, Play size, 3 stats with icons, Favorite/Controller/Properties); Favorites without L1/R1, top bar on screen two.
- X6. (Gemini, tour 3.4.19) Media empty state (33) is solid #4B545D with a crimson line at the bottom centre: the empty-state wrapper is matched by the focused-tile plate rule. Exclude it so the starfield shows; focus belongs on a real control only.
- X7. Library tab row (09, 10) collides with the status bar: RETRO and COMPLETED run under Search · Globe · clock. Move the row down ~20 px (or end it before the status cluster). Also 09 (Sega): first tile (Batman & Robin) shows a crimson outline: check whether it is a focus ring (rule: no rings on art) or the cover itself.
- X8. Steam Game Info (24) and Mods (25): the first line of content scrolls up under the tab row and is cut through. Tab content must start below the tab row and clip there (~16 px top padding); check every Steam game tab.
- X9. Steam Play (20) renders #FF567D, ROM Play (26) exact #E0314A (measured). Steam's focus brightness/overlay stacks on Core's crimson; neutralise it so both are #E0314A.
- X10. (Vonn 18:54) TOP PRIORITY: Library has HEAVY slowdown. Profile Library (all tabs, long grids: All games, PlayStation, Nintendo) on the PC; likely suspects: per-tile Kinetic Dock work, starfield redraws, observers/re-renders on focus. Measure before and after; target smooth rapid scrolling.
- X11. (Vonn) Copy the Favorites hover (Kinetic Dock as tuned there, "works perfectly") to Library tiles exactly, replacing Library's current focus.
- X12. (Vonn) Animations play when a screen loads with focus already on something (entrance lift/sheen/plate fade on first paint). Rule: no focus animation on page load or tab switch; animate only when the user moves focus. Sweep all screens.
- X13. (Vonn) Home hero: remove the grey box behind the new game title (title sits straight on the art/scrim). Copy the same title treatment to the Consoles row.
- X13 root cause (photo 18:59, Fight Night Round 2 on a light hero): the "grey box" is the title's own text-shadow (0 4px 20px rgba(0,0,0,.8)) clipped by overflow:hidden on .core-hero-title-text (needed for the ellipsis), so the blurred shadow ends in hard rectangle edges. Fix: no clipped shadow (pad the clip box by the blur and pull it back with negative margin, or move the ellipsis clip to a wrapper without the shadow); keep legibility with a tighter shadow and, on light art, the existing bottom scrim. Same title on Consoles.
- X14. (Vonn) Home Achievements: no achievements shown at all ("This month: 0", Recent unlocks empty). Always show SOME: fall back to the most recent unlocks of any date (Steam + RetroAchievements); if truly none, show a few next achievements to earn from the Closest games.
- X15. (Vonn) Library: the title and count (W21 Library polish) did not land. Apply them.
- X16. (Vonn) Steam game view Game Info and Mods: top text cut off (same as X8).
- X17. (Vonn) Downloads page: none of the W17 download spec landed (ring, side bars cut off). Re-apply W17 in full and verify with an active download in the tour.
- X18. (Vonn 18:58, decided) Updates tab retires (X1): Core/Windows/driver updates move to Steam Settings > System next to Steam's own updates. The Power menu has NO update row at all. Task manager moves into Health.
- X10 notes (second opinion checked against the code, 18:57): the neighbour dim already avoids :has() (grid marked by the edge guard), but every cover tile carries `will-change: transform, filter, box-shadow` at rest (coreFocus.ts rest tokens) and every non-focused tile in the grid gets `filter: brightness(0.78) saturate(0.88)`: dozens of filtered, promoted layers on a long Library. Also coreUiStyles.ts ~1351 still uses `.Focusable:has(> box)` across Library scopes. Fix: will-change only on the focused tile; dim with opacity (or a single grid-level overlay), not filter; drop the remaining :has() in Library scopes; then profile.
- X12 notes: Steam adds .gpfocus to the first item a frame after mount, which plays the 222 ms lift and 420 ms sheen on load. Fix: a route/tab settle guard (no transitions or sheen until ~220 ms after a route or tab change, or until the first directional input), so the landing item renders already settled.
- X19. (Vonn 18:59, decided) Neighbour dim is removed entirely, on every cover grid (Favorites, Library, Consoles, Media), so the hover is identical everywhere and costs nothing on a long Library. Kinetic Dock keeps lift, scale, sheen, shadow, crimson line and edge guard.
- X20. (Vonn 19:10, Gemini patch) Steam menu Downloads row shows a live crimson percentage pill (#E0314A, white 10 px 800 tabular numbers, 2px 7px, fully rounded, pushed right) while downloadRingState(overview) reports an active 0-99 percent; gone when idle or complete. Implementation note: attr() on the row's ::after reads the ROW's attributes, not <html>'s, so Gemini's `attr(data-core-dl-label)` on html would show nothing. Have coreAvatarRing.ts set a custom property on <html> (`--core-dl-label: "42%"`, inherited) next to data-core-dl="1" and use `content: var(--core-dl-label)`, or write the attribute onto the row itself. Remove both when idle.
- X21. (Vonn 19:23, Gemini spec, photos work/feedback-3420/X21-jarvis-qam-*.jpg) Jarvis in Quick Access: replace the 8-button wall with one screen.
  - Header: Jarvis 5-bar emblem + "Jarvis" left; status kicker right (READY / LISTENING... / SETUP NEEDED, 10 px uppercase, accent).
  - Voice core, focusable: 78x78 circular orb, 1.5 px ring, 5 vertical bars 4 px wide (12/22/32/22/12 px). Listening: accent ring, soft 0 0 26px glow, bars animate scaleY 0.45->1.28 staggered, 560 ms ease-in-out infinite alternate. Label "Talk to Jarvis" / "Listening - speak now". Hint row: "Tap [L5] + [R5] to talk · Hold to open or close" with .core-pad-cap keycaps (Gemini's CSS: 24 px min, 19 px tall, 5 px radius, #323942->#1E2329, 1 px rgba(255,255,255,.24) border, 2 px dark bottom, 9.5 px 800 #F5F7FA).
  - Transcript strip on the starfield, 1 px hairlines rgba(255,255,255,.07) top/bottom; user prompt #9AA3AE, Jarvis reply #F5F7FA with a 2.5 px accent left bar.
  - Two rows (Option B: #4B545D plate + 3 px crimson left bar on focus): "What's on screen?" (ask about game) and "Type a question" (opens the on-screen keyboard on demand; no permanent input box).
  - Footer: 3 equal gunmetal buttons Full page | Clear | Setup; #4B545D + 18x2 crimson inner line on focus.
  - Needs setup: muted orb, privacy line "Nothing is sent until you ask. Locks, garage, and alarm always stay on your phone.", one focused "Open Setup · Add API key" row.
  - Decided (Vonn 19:25): Jarvis's accent is cyan #39D0FF (Jarvis only; focus plates and lines stay crimson). The keycap and orb gradients are approved exceptions.
- X22. (Vonn 19:29, Gemini spec, work/feedback-3420/X22-notifications-toast-spec.txt) Quick Access Notifications: header with crimson unread pill + Clear all; NEW / EARLIER groups; crimson 7 px unread dots (no green); 28 px contextual icons; Option B row focus; "All caught up" empty state. Toast: 3 px full-height crimson left bar instead of the top hairline, 340 px frosted obsidian card, 34 px contextual icon (arc reactor for Core), 220 ms lift-in entry (reduced motion: fade). Tour must capture both (53, 71) with at least one unread notification and a live toast; the toast should only animate on arrival (X12 rule).
- X23. (Vonn 19:36, Gemini spec, work/feedback-3420/X23-qam-core-spec.txt) Quick Access > Core polish, whole main view on one screen with no scrolling:
  - One header row: 22 px Core emblem + "Core" left; Settings, Power, Jarvis icon buttons right (34 px; focus #4B545D + 18x2.5 inner line, crimson, cyan for Jarvis).
  - Audio output and TV volume as Option B hairline rows (no dark slab); strip Windows endpoint prefixes ("3 - LG TV" -> "LG TV"); TV volume keeps the echo lockout and throttle.
  - The 4 toggle tiles each get a one-word caption under the icon (as the 4 tiles actually are: Mic, HDR, Stream, and the fourth); on = crimson tint + border + 5 px dot; focus = #4B545D + 26x3 inner line, no ring.
  - Performance overlay as a segmented strip Off | FPS | Compact | Full; the active mode always visible (crimson tint + dot); focus = #4B545D + inner line.
  - Sub-page rows (Display, TV picture, Usage, Controller layout) without card boxes, each with a live value + chevron (4K · 120, picture mode, CPU% · temp, controller name).
  - Usage sub-page: tighter spacing, 3.5 px bars per metric, "Storage" instead of DISK C: / SSD.
  - Display, TV picture, Controller sub-pages: same back header, Option B rows, Core toggles.
- X24. (Vonn 19:53, spec from Claude chat; decisions 21:26) Search page (47, 48):
  - Search pill always visible and centred above the tabs (max 560 px, 44 px tall, 10 px radius); rest rgba(35,40,46,.62) + 1 px rgba(255,255,255,.10); focus #4B545D + 3 px crimson left bar in its gutter. Placeholder "Search games, friends, or store…", clear (x) when not empty, cyan Jarvis voice chip on the right (decided: include).
  - Bug: exclude the input and its wrapper from the compact-item ::after crimson line (it floats under the placeholder in 48).
  - Tabs ALL | LIBRARY | FRIENDS | STORE | TOOLS text-only (hide Steam's grid icons), no L1/R1, one 28x3 inner line on the active tab; focus adds the plate.
  - Title + result count strip above results, same as Library/Favorites ("21 RESULTS").
  - Results use Core's shared Kinetic Dock rule (no dim per X19, no ring, no white border; the spec's 6 px / 1.025 / white border is replaced by the standard), no :has(), will-change only on the focused tile, settle guard (X12).
  - Coverless games (decided: approved gradient exception): linear-gradient(145deg,#21262D,#12151A), 1 px rgba(255,255,255,.08) border, 14x2 crimson tick at top 8 / left 8 (rgba(224,49,74,.72)), plus the game's name.
  - Friends rows Option B (transparent at rest, plate + left bar on focus); no-results text straight on the starfield.
  - Footer keeps the Steam logo next to MENU (decided); four-dot glyphs right.

## Tour 3.4.20 (6 Dec 23:19, checked against the guide) — findings for 3.4.21
- Y1. Library: covers scroll up under the tab row and the new title/count strip (rows cut at the top in 10-*-2..6, 14-*-3), and focus leaves the screen (all-games-6: 32x below; playstation 6x; nintendo 14x). The grid's scroll region must start below the strip (scroll-padding / the scroller's top), so Steam's scroll-into-view keeps the focused row fully visible. coverClip "cut by div.BasicUI.GamepadMode (0 px at the top)" on nintendo-3, retro-2/3.
- Y2. Library: no visible focus on the focused cover in any capture (no lift, no crimson line; e.g. 10-*-2 strip names "Aliens: Fireteam Elite" but the cover looks unfocused). Check the settle guard (X12) doesn't suppress the focused END state (only transitions/animations may be suppressed), and that tour/synthetic navigation counts as a move. focusStrip check: "does not name the focused cover" on 09/10, "no strip" on VR, Xbox, Completed, tabs-toggle.
- Y3. Home > Achievements regressed: completely empty ("Unlock an achievement and it shows up here"); 3.4.19 showed Closest to 100% (RA) and the X14 fallbacks never appear. Find why (bridge call, gating on the new fallback, empty Steam set short-circuiting RA).
- Y4. Media empty state still solid #4B545D with a crimson line (mediaEmptyPlate fails on div.Panel wrapper): X6 didn't land.
- Y5. Steam Game Info (24) and Mods (25): first line still cut under the tab row: X8/X16 didn't land.
- Y6. Steam Play still #FF567D (measured), ROM #E0314A: X9 didn't land.
- Y7. Search (49, 50): the pill isn't above the tabs: unfocused it collapses to the magnifier with a stray "(", focused it sits in the top bar and its placeholder is cut ("Search games, friends, or stc"); the voice chip is a white circle. ALL and LIBRARY still have grid icons. Coverless "3-D Tetris" still navy. No visible focused result.
- Y8. Power menu (54): sits over blurred Home, not the full-screen starfield (X2 spec); focused Sleep is a light grey plate, not #4B545D.
- Y9. Screensaver still came up at 39-41 (4 captures failed with the new probe, which works). The keep-alive/refusal is not enough around Settings > Look/Power/Streaming: find what lets it start (Look page previewing the screensaver? the 1.5 s check too slow?).
- Y10. game-parity probe still "not measured: tab row, Play" on both pages.
- Y11. Quick Access > Core rows (Audio output, Display, TV picture, Usage, Controller layout) still sit in dark boxes; X23 wanted Option B rows on the starfield. TV picture shows no value.
- Y12. Downloads (35) idle: header "Nothing downloading · Next: …" reads in a monospace-looking font; check it uses Core's font. Clear All button fine.
- Good: Home title has no box on light art (Fight Night); Consoles title; Library tabs clear the clock with "1651 GAMES"; Settings sidebar (CORE, System with Core/Windows/driver/Steam updates); QAM Core on one screen with captions (Mic, HDR On, Stream, DND), perf strip, values; Usage; Jarvis setup state; Notifications NEW/EARLIER, crimson pill and dots; toast with the left bar; ROM Play exact crimson.
- Y0. (Vonn 23:37) LIBRARY STILL SLUGGISH, just not as bad. Top priority again. Next steps: (a) measure on the PC: the tour records frame timing while it scrolls the Library (rAF frame deltas: median, p95, frames over 33 ms; PerformanceObserver longtask with attribution; count of style-affecting mutations per second) and writes them into the tour index, so each build shows a number; (b) audit every :has() in the WHOLE stylesheet whose argument can change with focus (.gpfocus, :focus, :focus-within, .gpfocuswithin, aria-selected) — toggling .gpfocus invalidates every such :has() subject on every D-pad tick, wherever it is scoped; (c) the starfield canvas: at 4K and devicePixelRatio it may redraw a full-screen canvas every frame behind the Library; pause it while the Library has focus moves too, or draw it once to a static layer; (d) any backdrop-filter or large box-shadow under the grid; (e) Core's MutationObservers and intervals running while the Library is open.
- Y13. (Gemini) Search: the 14x2 crimson corner tick shows on EVERY result tile; scope it to coverless tiles only. The 28x3 line still floats under the placeholder in the focused input.
- Y14. (Gemini) Notifications: the two NEW Core rows show a stacked double crimson dot (":") instead of one; Core rows put the icon on its own line above "Core" instead of inline left like Download Complete; "Clear all" still wanted in the header (find a reachable way: a header button Core owns in its own focus group, or Steam's own clear if one exists).
- Y15. (Gemini) Power menu: a duplicate "Power" heading above the emblem (Steam's modal title): hide it. Opaque starfield backdrop, #4B545D focused row (= Y8).
- Y16. (Gemini) Usage: STORAGE and NETWORK bars are drawn full-width grey when idle: scale them to real activity. QAM Core rows still boxed (= Y11).
- Y17. (Gemini) Settings: duplicate headings on Streaming, Plugins, Health ("Streaming / Streaming"): hide the inner one. Settings > Notifications segmented "Always | Only when minimized | Never" still Steam-blue active fill: Core colours. Settings > Audio output still "3 - LG TV": strip the prefix there too. Health status text still shows "C:\" and "RomM": no plumbing.
- Y18. (Gemini) Tour: Decky QAM captures 61-67 all stayed on the Jarvis tab: the QAM tab switch to each plugin tab fails.
- Root-cause hints (Gemini): Media: the empty-state wrapper itself gets .gpfocus; Steam Play: brightness filter or white overlay pseudo-element on top of #E0314A. Verify against the snapshot JSON before changing.
- Y19. (Vonn 00:22, photo work/feedback-3420/Y19-collector-download-button.jpg) The Collector: while a ROM downloads, the play-bar button is Steam-blue, split in two (progress text + a chevron half), and its text is clipped ("79.8 / 993.0 M"). The download itself works (log: Shadow of the Colossus completed 00:22:44). Make the downloading state follow the game page contract: same 126x42 slot as Play (or the Collector's agreed width), Core colours (gunmetal #23282E with a crimson progress fill, white text), text that fits ("81%" or "800 / 993 MB"), the cancel/menu chevron styled as Core's, focus = #4B545D + 28x3 crimson line. Also check every other non-Play state (queued, paused, installing, verifying, error) for the same.

## Tour 3.4.21 (7 Dec 20:21, checked against the guide) — findings for 3.4.22
Measured Library (first numbers): median frame 8.3 ms, but p95 33-75 ms on long tabs; 559 long tasks totalling 51 s over the Library steps (about 40% of the time blocked on long tabs, e.g. all-games-6: 206 long tasks, 16.9 s in 41.7 s); attribution "window:unknown". Core's own work 70-160 ms/s: cover-edge 50-95 ms/s at only ~1.5 calls/s (so ~50 ms per call: each call is itself a long task, almost certainly forced layout reads over the grid), ui-sync 15-65 ms/s at ~1 call/s (the 1 s sync loop: 30-60 ms per run). Stars paint is off in the Library (good).
- Z1 TOP PRIORITY: cut cover-edge to ~0 (no getBoundingClientRect/offset reads over the grid per focus; compute the edge from the focused cell alone, cache, or drop edge-awareness in the Library) and make ui-sync's Library pass cheap (skip work not needed while the Library is open; no full-document queries; split across frames). Then attribute the rest of the long tasks: wrap Core's handlers with performance.mark/measure so the tour can say whether the remaining ~350 ms/s of long tasks are Steam's own (React re-render on focus) or Core's; if Steam's, look for what Core makes Steam re-render (attribute writes on Steam-owned nodes, class toggles feeding React, style recalcs from Core rules).
- Z2 Library VR tab shows only 2 covers while the strip says 58 GAMES (12-library-vr). Possibly the Y1 scroller-top change breaks Steam's virtualised grid sizing. Check every tab shows all its rows. Strip name "Among Us 3D: VR" vs focused cover "Among Us VR": strip names the wrong cover. The focused cover's crimson line is barely visible (VR capture).
- Z3 Home > Achievements STILL empty ("Unlock an achievement…"), after the Y3 bridge-version fix. Find out from json/03-home-achievements.json + code paths whether the tab ever requests data; add a log line per source (Steam, RA bridge) with counts so the tour shows it.
- Z4 The Y6 / Y8 "brightening compensation" was wrong: the capture now shows Steam Play as #8B1C2C (dark) and the power menu's focused Steam rows as #2A2F35. There is no 1.7x brightening now. Revert both to the true values: Play #E0314A, focused rows #4B545D.
- Z5 Notifications: the unread count pill wraps to a line under the title; keep it on the title line (Clear all on the right).
- Z6 Quick Access > Core: TV picture still shows no value.
- Z7 Power menu: stars check "a black background with no stars" on ModalOverlayBackground: draw the starfield (the full-screen one) behind it.
- Z8 game-parity now measures: tab row at 73.65 px on Steam vs 25.9 px on ROM (Play is equal, 126x42 at 38,661 vs 38,653). Make the ROM page's tab row sit where Steam's does (or vice versa) — check which matches the design.
- Z9 Decky plugin captures 61-67: now "timeout: page not reached". Fix the tour's Decky tab reveal.
- Z10 game-steam-activity-2: wideFocus "a container 1227 px wide takes focus styling (div.QCKBqF2k_sRLcXJ5qQIEl.Panel)". playColour on ROM: "a holder's ::before is painted over it (div.romm-game-view)" — check whether that overlay exists or the check is wrong.
- Good in 3.4.21: Search pill centred above tabs with mic, tick only on coverless tiles, text-only tabs; Media starfield centred; Game Info content clears the tab row; Power menu without the duplicate title, focused row with the crimson bar; Notifications Clear all, one dot per row, inline icons; QAM Core rows unboxed; Usage bars idle near empty; Settings headings once, Health without paths, Audio "LG TV"; Downloads font.
- Z11. (Gemini) Search pill jumps ~200 px right when focused (49 centred, 50 shifted): keep it in the same centred place focused and unfocused (searchPill check also says "280 px off centre" on 50).
- Z12. (Gemini) Library tab row: faint stray lines under the NINTENDO and SEGA icons while ALL GAMES or VR is active. Only the active tab has a marker.
- Z13. (Gemini) Health badge grammar: "1 need attention" -> "1 needs attention" (plural form per count, all 12 languages).
- Z1 note (Gemini): cover-edge's ~50 ms per move = forced synchronous layout (getBoundingClientRect/offsetTop) inside the 1,652-item grid; use CSS (scroll-margin) or cached/event-driven geometry; the 1 Hz tick should skip DOM scans when nothing changed.
- Z14. (Vonn video, Gemini) Library tab bar lurches sideways on every L1/R1 switch: Steam's tab strip auto-scrolls/translates to centre the active tab although all 9 fit. Pin it (no transform/scroll on the strip, centred), so only the marker moves.
- Z15. (Vonn video, Gemini) Tab switch is staggered: the count stays stale ("50 GAMES" on Xbox before "1 GAME"), and the crimson tab marker lags the covers by a beat (waiting on the 1 s loop). Update the strip (title + count) and the marker immediately on tab change (event-driven, not the 1 Hz loop). Fix the strip's height and give the grid a stable gutter (scrollbar-gutter: stable or equivalent) so 1-game tabs and multi-row tabs start the grid at the same place. Also a grey placeholder box flashes before the cover loads on Xbox.
- Z16. (Vonn video, Gemini) Sega's first cover flashes a full crimson ring. In 3.4.20 the same cover's outline measured as pure red art (rgb 229,11,10), so check frame by frame: if Core draws any ring/outline on focus or during the settle, remove it; if it is the art, leave it and say so.
- Z17. (Vonn 20:40) Quick Access > Core: the header icons (Settings, Power, Jarvis, alert) can't be reached with the controller. They sit in the tab's title (coreQamHeader.ts), outside the panel's focus tree. Make them reachable: a real Focusable row (flow-children="horizontal") at the top of the panel's own content, one Up from Audio output, keeping the look (icons on the Core title line if Decky's title area can host a focus group; otherwise the first row of the panel). Same check for Notifications' Clear all (also placed in the header in 3.4.21): verify it is reachable, and use the same approach if not.
- Z18. (Vonn, Gemini) Library covers show no crimson focus line (Cool Boarders Pocket: none; Among Us VR: a faint sliver). Likely a stacking trap: .gpfocus is on an outer cell, the cover image is in a child with its own layer (transform/z-index) that paints over the cell's ::after. Fix: draw the line on the innermost element that wraps the <img> (find its real hashed class in json/10-library-all-games-3.json and json/12-library-vr.json; Steam's classes are hashed, so [class*="libraryassetimage_Container"]-style selectors will NOT match), or isolate the cell and raise the ::after (z-index above the art, pointer-events none). Give the line a dark edge (0 1px 6px rgba(0,0,0,.9), 0 0 0 1px rgba(0,0,0,.45)) so it reads on white and red covers. Verify Favorites/Home stay identical. The settle guard may gate the transition only, never the line.
- Z19. (Vonn video, Gemini) Steam menu (MainMenu_uid* window): moving up/down shows NO focus at all (no #4B545D plate, no crimson left bar). Long-standing open item ("Steam menu focused-entry capture"). Check: (1) the settle guard (X12) running in the MainMenu window and never arming there; the menu's focus look must never be gated; (2) which element carries .gpfocus in the menu (Item vs ItemOuter; add tour logging of the focused element's class in MainMenu_uid*), and target it; (3) menu-rows' "transparent/none !important" rule outranking menu-focus by specificity or order. Add a tour capture of the Steam menu with an entry focused after one Down, and a check that it has the plate + left bar.
- Z20. (Vonn photos work/feedback-3420/Z20-*.jpg, Gemini) The top-bar search field OUTSIDE the Search page (e.g. on Library):
  - At rest a stray "--" bar sits left of the magnifier (the collapsed voice/clear chips).
  - Focused it becomes Steam's light-blue rounded box (not Core's: gunmetal/#4B545D + crimson left bar), and at its left the magnifier, a "--" bar, the clear X and the mic glyph are stacked on top of each other and over the placeholder; a crimson text caret line cuts through them; the 28x3 crimson line floats under "friends".
  - Fix: the Search-page pill work (Y7) must not leak into the top-bar field on other pages: the clear X only when there is text, the mic chip only at the right end (or only on the Search page), never overlapping; the field uses Core's focus look everywhere; exclude it from the compact ::after line everywhere.
- Z12 detail (Vonn photos): the stray lines under the Library tab icons are COLOURED (green under XBOX, white under RETRO, pink under NINTENDO, teal under SEGA): per-console brand underlines drawn under every tab icon. Remove them; only the active tab's crimson marker stays.
- Z21. (Vonn photo 8926 via Gemini, not attached here) Toggles render as crimson RECTANGLES with a round white knob again (regression; 3.4.18 fixed the same symptom). Gemini's reading of coreUiStyles.ts id "toggles": the rule makes ToggleRail::before transparent (where Steam draws the pill) and paints the rectangular ToggleRail itself crimson/raised with no pill radius. Fix once and for all: either paint Steam's own pill (ToggleRail::before) in Core colours and leave the rail transparent, or give the rail a full pill radius (9999px, overflow visible) and the knob 50%; make sure no global square/radius-0 rule reaches ToggleRail/ToggleSwitch. Add a tour check (exists? "toggleColours") that measures the rail's corner radius and fails on a square rail; check every page with toggles (Settings, Quick Access, plugins).
- Z22. (Vonn video, Gemini) Game View: the controller stat/icons (removed in 3.4.18-19) still flash for a moment when a game page opens, then disappear: they are hidden by JS after the first paint (DOM pass / attribute / 1 Hz loop). Hide them with static CSS on Steam's own classes (from json/20-game-steam.json) so they never render on frame 0. Sweep for every other "flash then hide" on page open (game page, Library, Home) and convert those to static CSS too.
- Z23. (Vonn video, Gemini) Principle for 3.4.22 and on: no "flash then fix". Any visual restyle or hide that waits for JS to stamp data-core-* on an element, or for the 1 s loop, shows Steam's default look for 200-1000 ms on mount. Move them to static CSS that applies on frame 0: selectors built from Steam's class maps when the stylesheet is injected (and re-injected as soon as a lazy module's class map registers, event-driven, not on the 1 s loop). Note: Steam's class names are hashed, so [class*="Name"] substring selectors do NOT match; use the class-map-resolved selectors Core already uses. Keep per-element stamping only where nothing static can express it, and list those in the report. Add a guide rule ("No flash on mount").
- Z24. (Vonn video) Game page Community tab: Steam's loading skeletons flash as a wall of opaque grey rectangles over the starfield on every switch. Restyle the skeleton placeholders to near-invisible (rgba(255,255,255,.03) + 1 px rgba(255,255,255,.06), no shimmer animation).
- Z25. (Vonn video) Game page Activity tab: the "Say something about this game to your friends…" bar and the GAME RELEASE news card render as bright slate slabs (on mount at least). Option B on frame 0: transparent/obsidian, hairlines, no slabs.
- Z26. (Vonn 20:55) Core's notification icon is used nowhere else: in 3.4.20 (X22) coreQamNotifications.ts NOTIF_ICONS.core was hand-drawn as a new 3-circle "target" glyph (from Gemini's "arc reactor" wording) instead of Core's real mark. Use Core's own emblem (coreMarks.tsx emblemMarkup / FAMILY_EMBLEMS.core at a small size, the same mark as the Steam menu, power menu and Quick Access) for Core notification rows, Core's toast window (core_toast.ps1) and Steam's toast. Rule: never invent a Core mark; reuse the family's.
- Z27. (Vonn video, Gemini) Quick Access > Core TV volume slider, when focused, falls back to Steam's slider: the crimson fill vanishes (grey dotted notch track), the thumb becomes Steam's chunky rounded square, and the row loses the crimson left bar. Match Core's slider everywhere, rest and focused: crimson #E0314A fill to the value, no notch ticks, round 15 px white knob, row focus = #4B545D + 3 px crimson left bar. (X23 left the slider sizes undone; do them now, verified against json/68-qam-core.json.)
- Z28. (Vonn 21:00) DROPPED: the "speaker 32" overlay is the LG TV's own firmware volume indicator, shown whenever its volume changes over the network API; LG offers no setting or API to hide it. Nothing for Core to suppress.
- Z29. (Vonn video 8933, Gemini) Returning to Home: the weather badge pops into the top bar ~1 s after Home paints and shifts the status cluster. Keep the last weather value in memory and render it with the top bar on mount (event-driven), and reserve its width so nothing shifts. General: take DOM injection and restyling out of the 1 s loop (ui-sync) entirely — the loop may only refresh data; anything visible attaches on mount/route change. This is the same work as Z1 and Z23.
- Z30. (Vonn photo work/feedback-3420/Z30-launch-screen.jpg, Gemini) Steam's game launch screen ("Launching executable" over Persona 3 Reload): the status box is a huge light grey slab with a crimson left bar, i.e. it carries .gpfocus and gets Core's wide-row focus plate (same class of bug as the Media empty state). Exclude the launch status container (real class from Steam's class maps; hashed names, no [class*=] guesses) from the plate and bar; spinner + text float over the art. Also: the decided launch look is "Warp"; check whether Warp should be showing here for a Steam game and say why not if it isn't.
- Z31. (Vonn video 8936 in game, Gemini) In-game Steam menu: Walkthrough shows in the LEFT main menu under Awesome Mix, not in the running game's column under Guides (... Achievements, Guides, Walkthrough, Notes, Game Recording, Exit game). 3.4.19 added it via coreGameColumn.ts; find what still injects it into the main column in the native overlay (MainMenu_uid* in the overlay window) and remove that; keep only the game-column entry under Guides.
- Z32. (same video) In game, the left Steam menu shows no focus while moving (clicks play) and looks stuck: same as Z19, in the overlay's MainMenu window too; its list must scroll fully below the CORE logo band.
- Z33. (same video) In game, the game column rows (Resume game, Controller settings, View game details, Achievements, Guides, Notes, Game Recording, Exit game) still focus in Steam blue #1a9fff, and the Controller settings button on the right is Steam blue. Core's look in the overlay windows too: rows #4B545D + 3 px crimson left bar; buttons gunmetal #23282E at rest, flat crimson with the white short line on focus.
- Z34. (Vonn photo 8940 via Gemini, SoulCalibur III running) ROM game column in game shows only Resume game, Controller settings, Notes, Game Recording, Exit game. 3.4.19 added Achievements (Collector bridge openRomAchievements) and Walkthrough to the ROM column via coreGameColumn.ts, yet neither shows: find why (the overlay window can't see window.__eternalCollectorAchievements? entries gated on the shortcut check?). Target list for a ROM: Resume game, Controller settings, Achievements, Guides (decided 21:12: opens a Core guide search for that game in Big Picture's browser, e.g. "<title> <console> guide"), Walkthrough, Notes, Game Recording, Exit game; same row style.
- Z36. (Vonn 21:53, decided) Steam's "This game will use the Official Layout" controller-layout screen during launch is not wanted; Warp is the launch look. Prevent or hide that interstitial (a Steam setting if one exists — check Steam's ui.js in /home/claude/steamdatabase for the interstitial and any setting that disables it — otherwise keep Warp up through it), and stop Warp from closing for good when Steam reports the interstitial: Warp covers the whole launch until the game's window shows.

## Next (3.4.23 / The Collector 0.34.9) — queued 7 Dec 22:25
- AA1. (Gemini, photo 8972 not attached) Core Home > Consoles hero row: the pink/purple GAME OF THE WEEK / GAME OF THE MONTH top-edge strips become frosted obsidian pills (rgba(8,10,14,.82), small crimson dot, white caps) so they don't overpower the console art (PS2 especially); the focused tile shows the 28x3 crimson line.
- AA2. (Gemini, 8970) Console Recents: focused game title in #F5F7FA on the left above the covers, right-aligned context label (e.g. "PLAYSTATION 2 · RECENTS"); focused cover with Kinetic Dock lift + crimson line.
- AA3. (Gemini, 8969) Club tab: "ENTER YOUR CLUB NAME" input from Steam's blue box to Core's input (rgba(35,40,46,.62) at rest; #4B545D + 3 px crimson left bar on focus); focused Club pick card gets the crimson line.
- AA4. (Gemini, 8971) The Collector's full console library (ConsolePage.tsx): focused game title + right-aligned count ("48 GAMES", tabular numbers) like the main Library; Kinetic Dock lift + crimson line, no ring. (Collector repo.)
- AA5. (Gemini) The Collector's Quick Access (MainPage.tsx): keep every control (Connection, Last sync, Library, Sync Library, Skip Preview, Force Full Sync, Active Goal, all 5 sub-pages incl. Data Management); Option B hairline rows with right-aligned values instead of Decky's boxed buttons; Core pill toggle on Skip Preview; Force Full Sync as a quieter row under the primary Sync Library button. (Collector repo.)

## Tour 3.4.22 (7 Dec 22:38, checked against the guide) — findings for 3.4.23
Library numbers: Core's own work down to 22-47 ms/s (was 70-160). Long tasks still ~350 ms/s on long tabs (all-games-6: 253 long tasks, 19.9 s in 55.9 s), but the new split says 99% are NOT Core's handlers (Core 0.2 s, other 19.7 s; Core's longest: library-badges 127 ms total, ui-pass 54 ms once).
- AB1 TOP PRIORITY: find whether Core's STYLESHEET makes Steam's own work (style recalc/layout on each focus move) expensive. Add an A/B to the tour: scroll the same Library tab once with Core's stylesheets disabled (or a minimal sheet) and once with them, and record both; also measure stylesheet size and selector count (incl. the 560 :has()), and try removing rule groups (e.g. all :has(), all [class*=], all universal descendant rules) to find the costly group. If Steam alone shows the same long tasks, say so plainly: the stutter is Steam's.
- AB2 Library: covers again scroll up under the title strip (top row cut at 10-all-games-2/3, nintendo-3, sega-2: "cut by BasicUI 0 px at the top"); focus left the screen 9x on all-games-6. The Y1 scroller top is not holding.
- AB3 Home > Achievements: the tab now shows CLOSEST TO 100% and RECENT UNLOCKS headings with "…" loading marks that never fill (capture 03 at 10:38). Check the notes the Z3 logging wrote into the snapshot (home-achievements:steam / :ra) and fix.
- AB4 ROM game page (Z8 regression): the ROM tab row is now sticky with a black band and sits at 253.9 px on Activity (Steam's at 38.5 px), and the band covers the stars ("a black background with no stars" on romm-tab-bar in 27-31); content runs under it (2-17 px). Revert Z8's sticky band on the ROM page and match Steam's behaviour properly.
- AB5 Notifications: Core rows now show TWO icons (a small ring glyph on the left and the new emblem beside it). Keep only Core's emblem.
- AB6 steam-menu-down step timed out (one Down never reached). Steam menu focus itself is fixed (Home shows the plate + crimson bar).
- AB7 Power menu: still "a black background with no stars" on ModalOverlayBackground (Z7 didn't land).
- Good: Steam menu focus visible; Quick Access > Core header icons on the title line; notification count beside the title; Core emblem on the toast; Decky plugin captures work (CSS Loader, Forge...); Achievements headings at least render; VR tab count correct (2 GAMES).
- AB8. (Gemini, 67) Assemble QAM header: the Online pill squeezes the title to "Ass…". Drop the pill from the title bar (the name row below already shows the status dot) so "Assemble" always fits. (Assemble 1.1.6.)
- AB9. (Gemini, 68) Awesome Mix QAM header truncates to "Awesome …": reduce the title size (17-18 px, matching Core's other QAM titles) or otherwise make it fit beside the Expand button. (Mix 1.4.1.) Check every plugin's QAM title fits (Core, Collector, Forge, Armory too).
- AB10. (Gemini, 56) Notifications: CLEAR ALL wraps to a second line; put it at the right end of the title row (with the count beside the title). Duplicate Core icon = AB5.

## Vonn's TV review of 3.4.22 (7 Dec 23:40) — agreed fix list for 3.4.23 (decisions 23:45)
Photos/video: /home/claude/work/feedback-3423/ (27 jpgs + 8986_1.mp4); Gemini's diagnosis and decisions: gemini-diagnosis.txt, gemini-decisions.txt there.
Decisions: console tab icons tinted in brand colour on the active tab (PlayStation #3E8BFF, Nintendo #E60012, Sega #0089CF, Xbox #107C10, Retro #FF8A1F), single crimson line stays; Play/Resume gunmetal #23282E at rest -> flat crimson + white short line on focus, X stop button same height, 8 px gap; Community tab REPLACED by Walkthrough and Guides (Vonn 23:48); header = crimson progress arc around the avatar during downloads, Steam's download icon hidden; Core QAM top-right keeps only the alert and Jarvis; Core QAM adds FPS limit (Off|30|60|90|120), controller battery % on the Controller layout row (with reconnect), TV brightness, Quick audio mixer (Game/Music/Voice), "Per-game set…" -> "Game profile"; Health split into Status | Task manager | Tools | Advanced; in-game controller diagram hidden until Controller settings is opened.
- AC1 Home Achievements: native 2:3 portrait art, no crop, no blur. Apps: row of installed TV/media apps (Stremio, Nuvio, …) + gunmetal "Add app" tile; no teal.
- AC2 Library: brand-colour active console icon; fixed-height title/count strip and footer from first paint (no jumping), stable gutter; the crimson cover line (measure in the tour what paints over it, fix); AB1 A/B styling-off test; AB2.
- AC3 Steam game page: Play/Resume/X per decision; Community replaced by Walkthrough and Guides; Mods new layout (installed mods count, Open in Forge / Browse mods first, Option B rows, pill toggles).
- AC4 ROM game page (Core + Collector): tabs back under the play bar at Steam's offset (undo Z8's band, AB4); Play/Resume polish; Mods same layout as Steam's.
- AC5 Full-screen Awesome Mix: cassette logo clamped (~20 px) and "AWESOME MIX" separated from the tabs; smaller grids (5-6 per row); real podcast show art; no grey box in Settings; Like (ytmusicapi rate_song) in Now Playing, mini player, QAM.
- AC6 Settings: sidebar/page desync on fast scroll (Core entries above Steam's list); Steam's own pages still Steam blue (Internet, Display, Customization, Cloud, Game Recording, Library, Interface, Home, In Game, Keyboard, System: focused rows, buttons, toggles) on frame 0; Health sub-pages.
- AC7 Header: avatar progress arc during downloads; hide Steam's download icon.
- AC8 Search: lag (same cover costs as Library); magnifier clipped by the crimson bar: own gutter + padding.
- AC9 QAM rail: one marker under each icon (double lines under Notifications and Mix). Notifications: AB5, AB10.
- AC10 Assemble QAM: AB8 + strip boxes from VOICE|TEXT|CONFIG, Servers|DMs, server rows.
- AC11 Awesome Mix QAM: lag (mount only the active tab); tabs switch on focus; no big grey card, no outlined pills; Speed Dial without the extra rows; Search + Library merged (4 tabs: Up Next, Speed Dial, Library, Podcasts); no double-lit tabs; AB9.
- AC12 Core QAM: per decisions; TV volume slider knob on the track (measured); focused Mic tile not white (#4B545D + line).
- AC13 Game launch: Warp plays for the whole launch (log each launch step to see why it closed on 3.4.22).
- AC14 In game: Steam menu scrolls; Walkthrough back under Guides (lost in 3.4.22's Z31) + ROM Achievements/Guides/Walkthrough; game list sits beside the icon rail (rail fixed width, emblem only when collapsed); controller diagram hidden until Controller settings; Controller settings and Community Layouts pages in Core's look; game page Resume/X per AC3.
- AC15. (Vonn 23:49-23:50, with Gemini's check list) The UI Tour must catch as much of this list as possible itself: a check per AC item, plus: Library cover line pixel check; Steam-blue leak sweep (Settings native + Core, Controller Settings, Community Layouts, in-game when possible); Settings scroll-sync (sidebar label = page heading on fast steps); header truncation (scrollWidth > clientWidth) on every QAM plugin title and headings; runaway icons (> 48x48 svg/img in headers), with new tour steps into the plugins' full-screen pages (Awesome Mix, Assemble expanded, Collector console page); Search magnifier vs bar overlap; one marker per QAM rail icon; one emblem per Core notification; ROM vs Steam tab row within ±8 px; TV volume knob within 2 px of the track; no white focused tiles; Steam menu Down moves focus; in-game: game list clears the icon rail (logged diagnostic).
- AC16. (Vonn/Gemini approved spec, 8 Dec 01:21) In game: rail collapses to 56 px (emblem + icons) beside the game list; Controller settings shows a compact preview card on focus, full pages on press, no Steam blue. Game page: the tab keeps the label "Community" (same position on Steam and ROM pages) with Walkthrough & Guides content (Continue Walkthrough strip, filter pills, guide rows, inline reader). Mods (Forge): active/total count, Browse mods, bottom row "Load order, backups & folders". Warp: full-screen launch with emblem ring, title, subtitle, 3 px progress rail with milestones, B cancel, hold until the game window is live, 0.4 s fade, "Taking longer than usual" after 30 s. Health: Status (4-column strip, quick check, component rows) | Task manager (filters, CPU/RAM, Not responding + Force close, confirm End task) | Tools | Advanced (existing actions and settings only).

## AD: tour 3.4.23 findings (ui-tour-3.4.23-20261208-020236)

- AD1 Library stutter cause found: the style A/B step shows long tasks at 466 ms/s with Core's sheet and 0 without its
  `:has()` rules (p95 25 vs 8 ms); `no-substring` and `no-universal` do not remove them. Replace every `:has()` rule with a
  class or data attribute Core sets itself. Top priority.
- AD2 Library line: libraryLinePaint fails on every Library capture (0/3 points on top); covers inside and outside the
  cover paint over it (tvCvyQrDNndbXWp_b5__b, _3vHkmRShhzwd67_MtEq8-n, _TabContentsScroll). Needs its own layer.
- AD3 Steam game Community tab: the page is scrolled sideways: tab row starts at "ITY", guide titles are off-screen left.
- AD4 Core QAM: no TV brightness slider in the capture (TV volume only). Check the agent log for the oledLight/backlight probe.
- AD5 ROM page Play: crimson at rest (spec: gunmetal), and 22 px lower than Steam's (parity failure, 653 vs 631).
- AD6 Steam game Play on focus reads pink over bright art: check for opacity on the crimson fill.
- AD7 Search: the magnifier is still clipped by its field (icon 754-772, field from 760).
- AD8 Apps: apps already in Steam show a generic grid icon, not their own icons.
- AD9 Stars missing behind: controller settings and layouts, Awesome Mix full screen, the plugin/store frame
  (assemble-core-frame), and the power menu overlay.
- AD10 Steam Settings > Game Recording still draws Steam's blue.
- AD11 Quick Access Notifications: 6 animations never finish (capture timed out); find the endless one.
- AD12 Core Settings: Notifications and Updates have 12 rows the controller cannot reach.
- AD13 Consoles Club: the focused name field is rgba(35,40,46,.62), not #4B545D.
- AD14 Warp never showed: Steam's `ShowLaunchOption` step (empty, no dialog for Persona 3 Reload) was read as "Steam asks
  the user", so Warp closed after 7 ms and nothing re-showed it for the rest of the launch. A hand-back must re-show Warp
  at the next step unless a launch-option dialog actually appears.
- AD15 In-game Walkthrough still missing: the menu has a Guides row on screen, but the hook logs "no Guides row", so the
  Guides selector is wrong and Walkthrough is never added. Prove the selector against core-ui-snapshot-20261208-022139.json.
- AD16 In-game rail: stays fully open (ends at 240 px) while the game menu is up; it only narrows (44 px, not 56) in
  some frames. The game column and the empty right side leave no view of the game.
- AD17 Tour: run an in-game pass (launch, Steam button, Controller settings) so AD14-AD16 are caught without a manual test.
- AD18 Joint list (Vonn + Gemini, signed off 02:26; full text in the 3.4.24 brief) adds: Assemble's expanded view stays
  mounted over other routes (74-76); Settings rows scroll behind the clock (47-health-2); ROM Community gets the same
  Walkthrough & Guides pane (Core publishes it on core.gameView); the bottom-row focused cover runs 25 px under the footer;
  Forge's Quick Access drops its grey boxes; Awesome Mix podcast tiles fall back to the placeholder.
- Rule from AD1: no `:has()` in any stylesheet Core injects; Core sets its own markers instead.
- AD19 Vonn 03:13 (TV photos + video): Consoles Club art drawn whole like Achievements (no blurred sides); ROM Community
  matches the new Steam style (in The Collector 0.34.10); Completed tab trophy gold #F5C542 when active; the Aincrad mark
  turns purple to match Kirito's photon sword (#9B4DFF / light #D2A8FF / dark #5B1FA8) everywhere, and the Library VR tab
  icon becomes the Aincrad NerveGear mark; full-screen Awesome Mix gets a Now Playing button; Awesome Mix Quick Access
  still lags (video); remove the shadow across the top of console covers on Home > Consoles.

## AE: approved motion polish (Gemini, sent by Vonn 04:04; for the build after 3.4.24's tour)

GPU-composited transform/opacity or light canvas draws only; no `:has()`, no layout reads in animation frames; 120 Hz.
Nothing plays on page or tab load (X12); motion follows user actions or real events.
- AE1 Wake Bloom: on wake from sleep, a ~1.2 s crimson centre spark expanding into the black starfield. The sleep
  "To Be Continued" stays untouched.
- AE2 VR launch ("Aincrad Link Start"): Warp for VR titles with streaks and the centre ring in Aincrad purple (#D46BFF /
  #B44CFF / #5B1FA8) plus a faint visor-grid sweep rgba(180,76,255,0.08).
- AE3 Gold Nova: on 100% game completion or a RetroAchievements Mastery, the achievement toast's accent is gold #F5C451
  with a short radial gold shimmer behind the icon; ordinary achievements keep the crimson sweep.
- AE4 Magnetic tab marker: the 28x3 crimson marker slides between tabs (translateX, 160 ms, cubic-bezier(0.22,1,0.36,1))
  stretching to 42 px for ~85 ms mid-flight, instead of jumping.
- AE5 Download ring completion: at 100% the avatar ring flashes crimson to white (300 ms) and sends one radar ripple
  (650 ms, scale 1 -> 2.4, opacity 0.95 -> 0).
- AE6 Console tab parallax: switching Library console tabs drifts the starfield ~28 px in the direction of travel with a
  250-380 ms faint brand-colour bloom at the top edge (Completed gold, VR purple).
- AE7 Jarvis halo: while Jarvis listens or speaks, the cyan #39D0FF bars and a halo ring follow voice amplitude, tinting
  stars within ~220 px cyan; back to rest when idle.

## AF: tour 3.4.24 findings (ui-tour-3.4.24-20261208-041503)

Fixed and confirmed by the tour: Library long tasks (style A/B: p95 8.4-8.5 ms, 0-3 long tasks, verdict "the long tasks
are Steam's own"); Library line and footer room checks pass; Community no longer scrolls sideways; Settings clip;
search icon; Apps icons; Notifications settles; Club field; TV brightness slider (agent: read through "backlight");
VR tab purple NerveGear; Completed gold; Club portrait art; Recents covers without the band.
- AF1 The Collector still injects `:has()`: romm-core-page-styles (6 rules, `._1SvpjsckP9cPRxO6gCBHrw:has(> .romm-game-view)`)
  and `.romm-ext-card:has(> .forge-card)` (on game pages with Forge's card). Replace with markers like Core did.
- AF2 ROM Play still sits 24 px lower than Steam's (parity: 38,640 vs 38,664).
- AF3 Steam's focused Play still photographs pink over bright art (22-game-steam); the playOpaque probe found nothing.
- AF4 ROM Community draws the guide rows on grey slabs and Start Walkthrough in gunmetal; Steam's draws plain rows on
  the stars. Make the ROM tab render Core's pane (or match it exactly).
- AF5 Core Settings > Notifications: the same 12 rows are still unreachable (the 3.4.24 fallback did not help).
- AF6 No stars behind Assemble's expanded view (div.assemble-core-frame) and The Collector's console page (div.tc-page).
- AF7 Watch: Core's own scripting during the Library scroll rose to 45-76 ms/s (was 17-22) with the :has() marks; frames
  are fine, but the mark writer is the place to trim if anything stutters.
- AF8 The in-game pass was not run yet; Walkthrough under Guides, the rail and Warp remain unverified.

## AG: signed-off joint 3.4.25 list (Vonn + Gemini, 10:15)

P0: AF1 Collector `:has()` (6 in romm-core-page-styles + `.romm-ext-card:has(> .forge-card)`); AF2 ROM Play up 24 px
(664 -> 640); AF3 Steam Play pink over bright art (check opacity, rgba alpha, filter brightness, a .gpfocus
::before/::after sheen on Play or its action bar; ROM Play over dark art reads true #E0314A); AF4 ROM Community rows as
plain hairline rows on the stars like Steam's; AF5 Notifications' 12 unreachable rows; AF6 stars behind
div.assemble-core-frame and div.tc-page; AF7 trim Core's Library-scroll mark work (index.json shows Core up to
321 ms/s at peak; avoid re-marking per scroll tick).
P1: Forge QAM still grey boxes with 1.22.6 installed (93-qam-decky-forge); Awesome Mix podcasts: 8 of 12 tiles still
use the placeholder with 1.4.2 installed (70-plugin-mix-podcasts).
P2: motion AE1-AE7 (above).
Plugin versions installed on the TV at the 3.4.24 tour: Collector 0.34.10, Forge 1.22.6, Mix 1.4.2, Assemble 1.1.7.

## AH: 3.4.25 prep (new session, 8 Dec 10:30; nothing built, waiting on Vonn's go)

- Done on m4/3425: ten test files read sources line-ending agnostic (13 tests failed on a CRLF checkout, the one CI
  and packaging use); the full plugin suite passes 2431/2431 on CRLF. CORE-UI.md and the brand README list Aincrad
  as #B44CFF / #D46BFF / #5B1FA8.
- AH1 (Vonn, 10:38) Aincrad's family colour: in Core it is already the photon-sword purple (coreMarkArt.ts, the
  screensaver's FAMILY, the boot worlds). Still old in the brand sources, which would bring it back on the next mark
  export: docs/eternal/brand/marks/family/aincrad*.svg, marks/emblems/aincrad-emblem*.svg (#8B6CFF) and the
  generators source/anim.py, family.py, six.py, sheet.py. Redraw in #B44CFF / #D46BFF / #5B1FA8 and re-export.
- AH2 Checked against the 3.4.24 tour (compact zip, now in /home/claude/work/tour3424): no warning on Controller
  settings, Power menu, full-screen Awesome Mix (68-72), Game Recording (57) or Updates (52, all four captures), and
  Home > Consoles (05) shows clean covers. All closed; nothing to add from them.
- AH4 (new, from the same tour; not in AF or AG) Library focus still leaves the screen while scrolling down: 5x on
  all-games-6 (and "end not reached"), 3x on playstation-6, 8x on nintendo-6, plus 3x on game-steam-activity-2 and 1x
  on game-steam-your-stuff-3, all below (under the footer). AD18's bottom-row item is not fully fixed: the scroller
  must keep the focused item above the footer band on every grid and game-page tab. Goes to the core agent with AF7
  (same scroll path; one slow step each on all-games-6, 396 ms, and installed-5, 353 ms).
- AH3 Guide vs code: the guide's family rule gives Netrunner acid green #8CE43A; Core and the locked 2.5D spec use
  #D9F23A. Ask Vonn which stands.
- Note: on a CRLF checkout rollup copies CRLF into template strings, so a fresh build and the shipped copy differ
  byte-wise but are identical with CR stripped (and Git stores the same blob). Compare them with CR stripped.

## AI: Awesome Mix, YouTube Music Uploads + custom-playlist Likes (Gemini spec, sent by Vonn 15:52; into 3.4.25)

Every call below exists in the vendored ytmusicapi (mixins/uploads.py, playlists.py; search's `scope="uploads"`).
- AI1 Library: sections `uploaded_tracks`, `uploaded_albums`, `uploaded_artists` from `get_library_upload_songs /
  _albums / _artists(limit)` through the existing library cache (`get_library`); signed-out answers stay empty.
- AI2 Detail: `get_detail` routes private upload browse ids (`FEmusic_library_privately_owned_...`) to
  `get_library_upload_album` / `get_library_upload_artist`.
- AI3 Normalise (`_normalize_many`): `isUpload: true` on uploads, tolerate missing public artist/album ids, keep
  `entityId` beside `videoId`.
- AI4 Playback: an upload skips the cookie-less yt-dlp fast path and resolves through the authenticated path first, so
  it plays on the first try. Up Next for an upload = the rest of its album or of the Uploads list (no Radio mix).
- AI5 Likes: ♥ on an upload adds/removes it in a private "Liked Uploads" playlist (created once with
  `create_playlist` on the first upload like; its id cached, found by id, never adopted by title alone if the user has
  their own playlist of that name), with `add_playlist_items` / `remove_playlist_items` (setVideoId), never
  `rate_song`. The ♥ state reads that playlist in Now Playing, the mini player and Quick Access; Liked Music in Mix
  shows Liked Uploads items with Liked Music so all likes play from one place.
- AI6 Search: uploads appear in Mix search (`client.search(query, scope="uploads")` in parallel, or the cached
  uploaded_tracks matched locally).
- AI7 UI: an Uploads pill in Library after Artists, full screen and Quick Access > Library (Podcasts stays its own
  top-level tab), with a Songs | Albums | Artists sub-switch on Core's starfield hairline rows (one short bar per tab
  row, icons without labels only where they speak for themselves); an empty state when the account has no uploads.
- Tests: backend unit tests for each section, routing, normalisation, the like path (create once, add, remove, no
  rate_song for uploads) and the playback order; callable parity; frozen-runtime check. No credential, cookie or
  playlist id in any log line.

## AJ: Awesome Mix full-screen Now Playing: Centered Stage, 12 s idle, controller Up Next (Gemini spec, sent by Vonn 20:11; into 3.4.25, mix agent)

Today: src/index.tsx fades the controls after a 5 s idle timer (idleTimerRef, ~1385-1450); particle visualizer in
ParticleVisualizerLayer (~986).
- AJ1 Idle: 12 s (was 5 s). Reset on any controller input (D-pad, sticks, face buttons, bumpers, triggers) and on
  pointer/scrub. Paused (no countdown) while focus is in Up Next, while seeking or changing volume, and while playback
  is paused. On expiry ("Just Listening"): top bar, controls dock and button hints fade out; the cover stays centred in
  the visualizer halo and scales up ~10-12% (transform only); the top-left title/artist/album stay; a 2-3 px crimson
  progress hairline runs along the bottom edge. Any button wakes the controls at once (that press only wakes).
- AJ2 Centered Stage: cover centred horizontally, ~41% from the top with controls (~48% in Just Listening), inside the
  Circle visualizer halo so it wraps the art evenly. Controls stacked under the cover: progress bar with -10 s / +10 s
  pills, transport row, volume slider. Focus per Core: Play/Pause gunmetal at rest, flat crimson #E0314A + white short
  line underneath when focused; secondary buttons #4B545D plate + short line; no blue anywhere.
- AJ3 Album words: NOW PLAYING, title, artist, album in the top-left under the AWESOME MIX header, max-width ~28%,
  long text truncated so nothing reaches the visualizer or cover.
- AJ4 Up Next drawer: a right-side drawer, black at ~translucent over the starfield (stars stay visible), opened with X
  or D-pad Right from the rightmost transport control. Opening moves focus into the list (on the playing or next track),
  a Focusable list: Up/Down moves rows (#4B545D plate, 3 px crimson left bar, 1 px rgba(255,255,255,.06) hairlines);
  A plays that track; Left, B or X closes and returns focus to Play/Pause. While open, cover and controls shift to ~39%
  so nothing overlaps.
- Rules: transform/opacity only, no layout reads in animation frames, nothing animates on page load; tour checks for
  the idle timeout value, the drawer's focus hand-off and no-overlap (cover vs album words vs drawer).

## AK: Vonn's TV photo, 20:14 (Gemini's note; into 3.4.25, core agent)

- AK1 Library tab icons optically unequal: the VR NerveGear (Aincrad mark) is a solid full-height silhouette and
  overhangs the label's cap height and baseline; INSTALLED, PLAYSTATION and NINTENDO are lighter stroke glyphs. Every
  tab icon in the same 18x18 box, centred on its label; the NerveGear scaled ~20-25% smaller inside its box (15-16 px);
  NINTENDO widened to ~19-20 px if it then looks lighter. Brand tints and the single crimson line unchanged. Tour check:
  equal icon boxes, centred on the label within 1 px.

## AL: TV brightness slider does nothing (Vonn/Gemini 20:17; agent.log checked; into 3.4.25, tv agent)

- Cause (agent.log 8 Dec 20:15): every slider move answers "401 insufficient permissions" for both oledLight and
  backlight from ssap://settings/setSystemSettings; webOS 4+ refuses that write to third-party clients whatever the
  manifest (WRITE_SETTINGS is already in it). Reads work ("backlight"); the picture-mode read answers 500. Pairing is
  fine (wss 3001, 5 Dec). Windows HDR is on. Gemini's DDC/CI and gamma-ramp diagnosis does not apply: Core never used
  them, it already talks to the C9 over the network.
- AL1 Picture writes (brightness, picture mode) through luna://com.webos.settingsservice/setSystemSettings via the
  createAlert/closeAlert method the open LG clients use; 401 remembered per pairing; slider writes debounced (one in
  flight + latest, ~120-150 ms); one log line per failure reason. Fallback when the TV refuses or is unreachable:
  Windows SDR content brightness (SET/GET_SDR_WHITE_LEVEL, HDR only), with the slider showing which path is live.

## AM: tour 3.4.25 findings (ui-tour-3.4.25-20261208-230046; full polish pass of every capture)

Confirmed fixed by the tour: AF5 Notifications rows (no unreachable rows); AF6 stars behind Assemble (73) and The
Collector's console page (74); AF7 Core's Library cost (peak 321 -> 63.6 ms/s; style A/B Core 8.3 ms/s; long tasks
47 -> 37, 16.9 -> 14.6 s); Awesome Mix podcast art (70, all real show art); Forge Quick Access rows on the stars (93);
AK1 NerveGear sized with the other tab icons (12); focus band on playstation-6 and your-stuff-3; plugins 1.5.0 /
1.22.7 / 0.34.11 / 1.1.8 installed 22:59.
- AM1 Focus still leaves the screen below while scrolling: all-games-6 7x (and "end not reached"), nintendo-6 4x,
  game-steam-activity-2 3x. AH4 only partly took.
- AM2 Steam's focused Play still photographs pink (22, P3R). `dynamic-range-limit` likely unsupported by this Steam
  client. Needs Vonn's eye on the TV first: is it pink on the screen or only in captures?
- AM3 The Collector's old `:has()` sheet stays in the page after an update until the first ROM page opens (hasRule on
  every page before 30, none after): ensureCorePageStyles must also run at plugin load.
- AM4 Tour check playStill fires on the ROM tab captures (31-35: "scrolled 740 px"): those pages are scrolled to the
  tabs on purpose. Run it only on screen one (30 said 2 px).
- AM5 Quick Access > Notifications: 9 animations never finish (82 timed out, class _2PdZZCNo176UV7FcPPdqTt): AD11
  regressed. Find the endless one (likely the unread dot).
- AM6 Tour check powerMenu says the overlay is transparent, but 81 shows the stars behind the menu: prove which layer
  draws them and fix the probe (or the overlay).
- AM7 One 941 ms long task entering the Library (all-games-2); every other tab's longest is 75-250 ms.
- AM8 The Collector's console page (74): the bottom row runs under the footer (MENU and SELECT over the covers), no
  footer fade like the Library's.
- AM9 Awesome Mix full screen: the tab row shows two markers (HOME's focus plate and line while PODCASTS or SETTINGS
  is the open tab, 70/71); Home's Listen again / Forgotten favourites tiles are mostly empty art (68).
- AM10 TabMaster's Quick Access page shows "Tab Master encountered an error" (89): raw plugin error on screen.
- AM11 ROM page Play (30) is crimson without the white short line: either focused without its line or crimson at
  rest; parity with Steam's Play.
- AM12 Steam's Controller pages (50-2, 50-3) and Steam's notification table (51-5) still draw rows on grey slabs.
- AM13 Steam game Activity (23): Forge's "Mods - No mods - Set up" card is a gunmetal box.
- AM14 Home > Apps (04): only Claude and Add app; Nuvio and Stremio (Steam shortcuts) are not offered.
- AM15 Library (10-2): Aliens: Fireteam Elite shows Steam's blue default capsule, not Core's coverless tile.
- AM16 Settings pages resting with their first line cut at the top (40-2, 40-3, 41, 42-2, 43-3).
- Not yet verified: the TV brightness slider (no slider move since the update in agent.log); the in-game pass (AF8).
- AM17 (Gemini) ROM Mods tab (35): the focused "Cheats & Patches" row has the #4B545D plate but no 3 px crimson left
  bar in its gutter.
- AM18 (Gemini) Steam game Controller page (28): focused View Layout is crimson without the white short line (same gap
  as AM11), and the Official Layout row above it sits in a rounded grey card.
- Open calls, Gemini's recommendation (23:22), waiting on Vonn's sign-off: Home > Apps offers Steam-shortcut media
  apps (Stremio, Nuvio) automatically; Awesome Mix Home tiles use the podcast art fallback chain; TabMaster hidden from
  Quick Access (Core owns the Library tabs); Mix Now Playing: X stays Up Next (as built in 1.5.0), Y toggles Just
  Listening at once (hide/wake controls); the layout choice then moves off Y (to Mix Settings).

## AN: Vonn's TV review of 3.4.25 (8 Dec 23:25-23:49; photos + 8 videos in /home/claude/work/feedback-3426)

Phone photos make gunmetal look blue: the "blue" buttons and plates in the photos are gunmetal / #4B545D on the TV.
- AN1 Home > Apps: tiles not in Core's style (big light focus plate filling the tile, Add app as a slab); add Task
  manager as an app tile; Home's load-in animation is jittery (video 9041).
- AN2 Library: the tab underline sits too close to the label and icon (VR photo: it touches the icon and spans icon +
  label); Steam's Library Filters dialog is unstyled (Steam blue, Steam checkboxes, white selected row).
- AN3 Game page: D-pad Right from Play moves to the right-side icons and the page scrolls down to the tabs (video
  9032); Play looks a tad light on the TV too (AM2 is real, not a capture artefact).
- AN4 Awesome Mix full screen: the focus line sits inside the -10 s pill; the controls are not centred under the cover;
  lyrics are missing; the Up Next drawer appears and leaves without a smooth slide (video 9036).
- AN5 Downloads: still looks half done: the active download's header overlaps (UPDATE ON LAUNCH, PATCH NOTES,
  "Updating files 3%" and "Estimated" drawn over each other); the avatar's download ring changes look broken.
- AN6 Power menu: jitters as it loads in (video 9039).
- AN7 Awesome Mix Quick Access: extreme lag on Library and Podcasts; podcast tiles show grey placeholders there (9040).
- AN8 Game launch and exit: Warp stutters; on the hand-over a white notification banner shows at the top and a Windows
  logo at the bottom right over black (video 9042, last frames): visible Windows plumbing.
- AN9 In game: the Steam menu is Steam's look (gradient panels, the rail opening to full labels, not the 56 px rail);
  Walkthrough missing under Guides; Quick Access and the Steam menu can't scroll; in-game Quick Access unstyled (agent
  log: "Quick Access focus not readable"). AF8's in-game pass never ran; these are its items.
- AN10 TV brightness does nothing: agent.log 23:20:36 shows the direct write refused (401), then one write "through the
  TV's settings service" (createAlert/closeAlert) with no error, and no change on the TV. Needs a read-back after each
  write (oledLight before/after), the SDR fallback when the value does not move, and research into a path the C9's
  current firmware honours.

## AO: joint 3.4.26 list (Gemini's master spec, sent by Vonn 23:57; with the coordinator's corrections)

Scope = AM1-AM18 + AN1-AN10 + the open calls, grouped as Gemini grouped them:
1. In-game overlay (top priority): Core's sheet, starfield and hooks into the overlay's own document (Steam menu,
   Quick Access); the 56 px rail; focus can leave the game row and walk the rail; Quick Access panels scroll;
   Walkthrough under Guides for Steam games and ROMs (AN9, AF8).
2. TV brightness (AN10): read oledLight back after each write; when it doesn't move, switch to Windows SDR content
   brightness and label it; find a write path the C9's firmware applies.
3. Home > Apps (AN1): Core tiles (gunmetal rest, #4B545D focus + 28x3 crimson line), Stremio and Nuvio from Steam
   shortcuts, a Task manager tile; Home load-in without reflow jitter.
4. Library (AN2): 6-8 px between the tab line and the label, the line centred under icon + label; Steam's Library
   Filters dialog in Core's look (#4B545D + 3 px crimson left bar on focus, crimson radio/check accents).
5. Game page (AN3, AM2, AM11, AM17, AM18): Right from Play to the icons must not scroll the page; Play's focused fill
   reads true #E0314A on the TV; white short line on ROM Play and View Layout; crimson left bar on ROM Mods rows; the
   Official Layout row without its grey card.
6. Awesome Mix (AN4, AN7, AM9): focus line clear of the -10 s / +10 s text; cover and controls centred; Up Next drawer
   slides (transform), focus rows #4B545D + crimson left bar, bottom padding clear of the hints; Y toggles Just
   Listening (X is already Up Next; layout choice moves to Mix Settings); lyrics in Now Playing (ytmusicapi
   get_lyrics); one marker on the tab row; Home tiles use the art fallback chain; Quick Access Library/Podcasts render
   from cache at once and refresh behind (no freeze, no "Nothing here yet" flash).
7. Downloads (AN5): the white box behind the speed graph, the header text collision, bottom padding clear of MENU.
   Avatar ring changes: left out (Gemini), pending Vonn.
8. Power menu (AN6): no jitter or flash on load.
9. Launch and exit (AN8): Warp without stutter (canvas/transform only); the white banner over black (Steam's Game
   Recording notice per Gemini) suppressed or restyled; find what shows the Windows logo at the hand-over.
10. TabMaster hidden from Quick Access (AM10). Plus AM1 focus band, AM3 Collector sheet at load, AM4/AM6 tour checks,
   AM5 endless animation, AM7 Library entry spike, AM8 Collector footer fade, AM12-AM16.
Corrections: the phone makes gunmetal and #4B545D look blue. The tour captures show the Apps tiles, Power focus plate,
Up Next rows and Mix tabs already gunmetal / #4B545D (04, 81, 72, 92), and Warp's background black: no colour changes
from the photos alone; the fixes there are shape, spacing and motion.
Vonn's answers (9 Dec 00:02): brightness slider leaves the C9's own OLED Light value unchanged and nothing flashes on
screen (the alert route is not applied at all); lyrics are a new feature, add them; the avatar download ring never
shows at all (fix it: it must appear while anything downloads, with progress); Home > Apps lists every app added to
Steam automatically (non-Steam shortcuts that are not ROMs/games, plus Steam software/tools), Nuvio and Stremio
included; Mix Now Playing controls stay as built (X Up Next, Y Layout; no Just Listening on Y).

## AP: Downloads redesign and unified ROM queue (Gemini spec, sent by Vonn 00:09; into 3.4.26)

- AP1 (pages) Active download hero card, three columns that never overlap: art with a fade; kicker, title, bytes + ETA,
  Network (cyan) / Peak / Disk strip, transparent speed graph (no white box), thin crimson progress + %; right column
  behind a hairline: Pause/Resume, Patch notes, Auto-launch toggle.
- AP2 (plugins + pages) The Collector publishes window.__eternalCollectorDownloads v1 (list, pause, resume, cancel,
  clearCompleted, subscribe; items {romId, appId, name, console, state, bytes, total, speedBps, coverUrl, finishedAt};
  fixed failure codes, nothing pointing at the RomM server). Core lists ROM items with Steam's (Active / Scheduled /
  Completed) with a "<CONSOLE> · ROM" badge (#D46BFF on rgba(180,76,255,.18)) and a cyan STEAM badge; actions work
  for both; Steam only when the bridge is missing.
- AP3 (pages) Hairline rows on the stars, #4B545D + crimson left bar, bottom padding + footer fade.
- AP4 (motion) Avatar ring driven by the combined progress (window.__coreDownloadProgress), AE5 flash + ripple on 100%.

## AQ: Steam menu over Media and Downloads (Vonn + Gemini 00:13, video 9051; into 3.4.26, motion agent)

- AQ1 Opening/closing the Steam menu over Media and Downloads: the page and MENU footer flash and shift behind the
  menu's edge (live repaints bleeding through). Opaque black + starfield backing on its own layer; nothing behind
  reflows. Opened from Media, the menu shows no focused row and focus moves on the grid behind: open with the current
  page's row focused, page behind takes no input.

## AR: screenshots outside games (Vonn + Gemini 00:14; into 3.4.26, capture agent)

- AR1 Steam/Guide + R1 outside games: Core captures the screen (Steam's own capture when a game runs, never both),
  saves PNGs to Pictures\Core Screenshots, adds them to Steam's Media if a clean way exists, toast "Screenshot saved"
  with a shutter sound. Doubles as a way to check the UI without phone photos.

## AS: 3.4.26 tour review (ui-tour-3.4.26-20261209-020347, 9 Dec 02:13; in-game snapshots 01:58)

Tour: 128 captured (47 same, 14 changed, 67 new), 14 failed, 5 skipped. Library scroll median 8.3 ms, p95 8.4 ms,
0 frames over 33 ms, 0 long tasks (3.4.25: 36 long tasks, 13.2 s). AM7's Library spike is gone.

Confirmed fixed: Library Filters dialog styled (gunmetal rows, crimson bar); Walkthrough card on Steam and ROM
Community tabs and in the in-game menu (Achievements / Guides / Walkthrough rows); Core's sheet now reaches the
overlay's MainMenu and QuickAccess documents; TV brightness route found: "set through backlight (alert-close); read
back 99" at 01:57 (first verified write on the C9); Library scroll smooth; Media empty state and Downloads Completed
list styled.

Root causes found in the capture:
- AS1 Avatar ring never shows (AN/"doesn't show at all"). html carries data-core-dl and the arc svg is in the holder,
  but its computed display is none. The avatar-ring rule's `when()` wraps the state in `:where([attr] <avatar>)`,
  which drops the selector's specificity below the base rule (`html[data-core-ui] <header> .avatarHolder
  [data-core-avatar-arc]{display:none}`); both are !important, so the base rule wins. Same defect hides the game icon
  in the circle (::after opacity), the paused steel stroke, Jarvis's listening ring and the low-battery pip. Since
  3.4.3. Fix: put the state on the root (`html[data-core-ui][data-core-dl] <avatar>...`) and add a check that the arc
  is display:block whenever data-core-dl is set (headerDownload already fails; it now blocks).
- AS2 Steam's Play is lighter than ROM Play (AM2): measured #FF567D vs #E0314A in the same capture. Steam's Play keeps
  its own background-image (radial + linear gradient) over Core's crimson; no Core rule clears background-image on
  the button itself. Fix in game-play-opaque-3424: background-image none at rest and focused; playColour check must
  read background-image too.
- AS3 Home > Apps lists Steam tools and servers (Arma 3 Server, DayZ Server, Halo mod tools, GECK, SDK-type apps) and
  some games (Half-Life 2 episodes). Vonn's ask was apps added to Steam: non-Steam shortcuts that are not ROMs/games
  (Nuvio, Stremio, Claude) plus real Steam software. Exclude dedicated servers, mod tools/SDKs and anything typed game;
  the 8-column grid leaves a ~245 px gap on the right (centre it or fill the width). Generic icon on two tiles.
- AS4 Tour steps 1-15 timed out on an endless stroke-dashoffset animation on a circle while Aliens: Fireteam Elite
  downloaded (stopped with "Download Complete" at step 16). Name the element (Steam's hidden download svg or Core's)
  and stop it, or exclude display:none subtrees from the wait.
- AS5 Downloads headline reads "Nothing downloading · Next: Aliens: Fireteam Elite, Completed: Today 2:06 AM" for a
  game that has finished: "Next" must only name a queued item; otherwise "Last finished: <title>, <time>".
- AS6 In-game overlay still in Steam's look (in-game PNGs 01:58): slate panels, Steam-blue left bar on the game row,
  Steam's type sizes in the menu, QAM slate with Steam's green online strip beside the avatar. The sheet is installed
  in MainMenu_uid253 / QuickAccess_uid253 ("sheet, no stars"), so the rules do not match the overlay's classes. The
  in-game snapshot JSON captures only the main window's documents: it must record the overlay documents' trees so the
  class map can be learned. Starfield missing there.
- AS7 libraryLinePaint (every Library tab, both tours): the focus line sits inside the cover over the art; the check
  reports another layer painting over it. Decide: line under the cover (standard) with room reserved, or keep inside
  and fix the check.
- AS8 Settings > Controller > Steam Controller: "Active" in Steam blue; every row of the controller page wears the
  gunmetal plate at rest (other pages are flat on black).
- AS9 Tour hygiene: QAM steps friends/settings/performance/help/music are "not on the rail" by design: drop them;
  tabsClear (game Your Stuff 12 px, Game Info 19 px under the tab row) and settingsCut (Notifications, Updates) warn.
- AS10 To check on the TV: brightness now writes through backlight (alert-close) with read-back; Vonn to confirm the
  picture changes and whether a flash shows. "Test TV brightness" was not run (no "brightness test" line).

Improvements (not fixes):
- AS11 Awesome Mix tabs use grey pills (Home/Library/Podcasts/Settings and the Library sub-tabs) where Core uses the
  crimson line under the text: one design language.
- AS12 Steam's own download bar on a Library cover is Steam cyan (Aliens in Installed): crimson.
- AS13 A Sega cover (Batman & Robin) is a black placeholder with a red frame: use the case-art or Core's titled
  fallback.

## AT: 3.4.27 joint list (Gemini, sent by Vonn 02:27)

- AT1 All of AS (AS1-AS10) and the three suggestions (AS11 Mix tabs crimson line, AS12 crimson cover download bar,
  AS13 Batman & Robin case art or titled fallback). Home > Apps keeps Task Manager.
- AT2 Mix Now Playing legend "X Up Next + Y Just Listening": conflicts with Vonn's 9 Dec 00:02 answer (X Up Next,
  Y Layout, no Just Listening on Y). Held for Vonn.
- AT3 RetroAchievements unlocks as Core toasts: mute the emulators' own RA popups and chimes (RetroArch cheevos_visibility_*
  and unlock sound, PCSX2/DuckStation [Achievements] Notifications/SoundEffects, Dolphin's notification flag), tracking
  and hardcore untouched; writes take the backup leg (copy first, refuse while the emulator runs). Detection: log tail
  (PCSX2, DuckStation, RetroArch) plus an RA recent-unlocks poll every 5-8 s during a ROM session, deduplicated by
  achievement id. The poll must run inside The Collector (its invariant: the RA Web API key is read only by its
  retroachievements_web adapter and never handed to another plugin or process); Collector publishes unlock events,
  without the key, through the achievements bridge, and Core renders the toast (badge, title, description, points,
  chime; gold #F5C451 trim for hardcore; the 100% gold celebration on mastery).
- AT4 Later: RetroArch OSD text off and save/load-state and fast-forward notices through Core (UDP commands).
- AT2 decided (Vonn 04:10, "what do you suggest"; Jarvis's call): controls stay X Up Next, Y Layout; Just Listening
  stays automatic after 12 s idle (any press wakes). The 3.4.26 capture shows the legend as R2 Next, Y Layout, B Back
  with no X entry: Gemini read the Y Layout chip as X. Fix in 3.4.27: add "X Up Next" to the legend.
- Split: 3.4.27 = AT1 + AT2 fix (small, three agents). AT3 (RA toasts) moves to 3.4.28 with AU and the in-game
  restyle, since the toasts need AU's toast system.

## AU: notifications and toasts (Gemini spec, sent by Vonn 04:10; into 3.4.28)

- AU1 Toast hugs its content: min 270 px, max 420 px, #0B0D11 glass card, 3 px left accent bar.
- AU2 Placements: add Top center and Bottom center to Where they appear (vertical slide in/out); centred placements
  re-centre in the unobstructed width while Quick Access is open.
- AU3 Accents and icons (one SVG set, Core's own): Core/System crimson bar + segmented Core emblem; Download Complete
  crimson + ringed down-chevron (or game art); Steam achievement crimson + trophy + rarity % kicker; RetroAchievements
  hardcore gold #F5C451 bar + gold trophy + HARDCORE badge + points kicker; mastery gold border/glow, one shimmer
  sweep, 4-point nova starburst; Jarvis/smart home cyan #39D0FF bar + 5-bar voice icon.
- AU4 Quick Access Notifications: unread dots take the item's accent (no Steam green on Download Complete); the unread
  badge counts the actual unread items.
- AU5 Settings > Notifications: duration readout inline at the right of each slider label (as Voice's Microphone
  volume 100%), tighter row spacing.
- AU6 Core chimes (system/download, trophy, mastery chord): 3.4.28 if scope allows, otherwise with lyrics in 3.4.29.

## AV: Vonn's TV pass on 3.4.26 (9 Dec 14:18)

- AV1 Power menu: Restart's confirmation takes only a mouse click; it must take A/B and the D-pad. Jitter on open
  remains (AN, not fixed).
- AV2 Boot/wake: the controller wakes the PC but not the TV. Wake the C9 when the PC resumes (Wake-on-LAN magic packet to
  the TV, which needs "Mobile TV On" / "Turn on via Wi-Fi" enabled on the TV; then the existing ssap connection for
  input). Open question to Vonn: is that setting on.
- AV3 Awesome Mix podcasts: the "New episodes" auto playlist does not load, and the Episodes section of Podcasts is
  empty.
- AV4 Awesome Mix controls (supersedes AT2): L1/R1 change volume; the Layout button goes and Y toggles lyrics. Lyrics
  are hidden by default: a toggle at the far right of the controls row, opposite Like on the left. Legend: X Up
  Next, Y Lyrics.
- AV5 Awesome Mix Quick Access: the first scroll of Library and Podcasts is smooth, every later one stutters heavily
  (too many items mounted; window/virtualise the lists, cap what loads). Only Up Next scrolls with the controller;
  Library and Podcasts must too.
- AV6 Game page: D-pad Right still moves focus down (AN fix did not hold).
- AV7 Home > Apps: shows tools and ROMs (Collector shortcuts must never count as apps; with AS3). The grid sits too
  high, over the Home row. Load-in animation still jittery.
- AV8 Library: switching tabs shows two crimson lines (the old position and the new one) during the move.
- AV9 Media and Downloads under the Steam menu: pressing Steam flashes the page behind and it shows its empty state
  ("No captures yet", "Nothing downloading") (with AQ).
- AV10 Downloads: ROM downloads do not show, during or after (AP's unified queue; the 3.4.26 tour logged "ring source
  none / combined value not published").
- AV11 Core Quick Access: brightness now changes the TV (AS10 confirmed on the C9). One "Brightness" slider instead of
  OLED brightness and TV brightness in two sections; sliders named "Volume" and "Brightness"; the panel does not
  scroll with the controller (fix); TV picture and Display become one row/page.
- AV joint list: Gemini's spec (Vonn 14:21) matches AV1-AV11 item for item. Gemini reads AV11's sliders as "reachable,
  scrollable and adjustable with the gamepad" (same fix as Jarvis's reading). TV wake: WoL is the only route that powers
  an off C9; webOS commands need the TV already on. 3.4.27 = AS + AT1 + AV; held for Vonn's go.
- AV2 answered (Vonn 14:23): the LG app turns the C9 on from off, so the TV accepts network wake. Core learns the
  TV's MAC itself while the TV is on (webOS connection info or the PC's ARP table), stores it with the pairing, and on
  resume sends the WoL packet (broadcast, a few repeats over ~10 s), then reconnects for input. Nothing for Vonn to set.
- 3.4.27 build notes: AS2 — Steam's Play and the ROM's Play compute the same crimson, and the focused gradient is Core's
  own white line; the lift on Steam's page is the HDR hero layer (x1.67-1.75). 3.4.27 removes any Steam image at rest;
  if Play still reads light on the TV, the fix is to keep Play out of the hero's HDR layer. AS13 — Batman & Robin's
  cover is the game's real art (logo on black, red frame), not a placeholder: The Collector should prefer case art or
  another source for such covers (Collector item, not built).

## AW: 3.4.27 tour review (ui-tour-3.4.27-20261209-161323, 9 Dec 16:23)

Tour: 168 captured (87 same, 39 changed, 41 new), 1 failed, 0 skipped. Library scroll median 8.3 ms, p95 8.5 ms,
20 frames over 33 ms, longest 100 ms, 12 long tasks (3.9 s; 3.4.26: 0); Core up to 48.5 ms/s. Style A/B: a 90 ms Core
long task in groups-1a and a 50 ms frame with the full sheet; Steam alone 0.

Confirmed working: ROM downloads reach Core (Downloads reads "Last finished: Jump Ultimate Stars, 2:03 PM"; the hub
logged "ring source combined"); Downloads wording; Home > Apps (14 apps: Claude, Nuvio, Stremio, YouTube, OBS, Lossless
Scaling, Wallpaper Engine, Start11, SteamVR, XBPlay, SAO Utils 2, Task manager, Add app; no ROMs or servers; grid
spans the row under the tab row); Quick Access Core (Volume 13 %, one Brightness 100 %, Display 4K · 120 one row); Mix
1.6.1 (crimson tab line, legend L1 R1 Volume / Previous / Next / Up next / Lyrics / Back, Podcasts shows New Episodes
tile and Episodes tab); Library focus line visible under the cover.

Findings:
- AW1 Media page: the whole page is one #4B545D focus plate with a crimson line at its foot (38-media, grey 75,84,93
  from 30 px to 1020 px); the tour timed out ("page not reached"). Core treats /media as a fallback page; a page-sized
  focusable gets Core's focus plate. Regression in 3.4.27 (3.4.26's Media rendered). Find the focused element and keep
  the plate off containers.
- AW2 Steam's Play still lifted on Steam's page: (255,84,123) vs ROM (225,48,74), same capture. Confirmed the HDR hero
  layer (AS2 note). Next: keep the play bar out of the hero's HDR composition (own layer/isolation, or composite the
  hero as SDR), measure before/after on the PNG.
- AW3 Settings > Controller > Steam Controller: every row still wears the gunmetal plate at rest (AS8 not effective;
  51-settings-core-controller-2.json now exists for the selectors).
- AW4 libraryLinePaint warns on every Library tab: the line is under the cover but the next row's container
  (._TabContentsScroll / _3vHkmRShhzwd67_MtEq8-n) paints over 2-3 of 3 sample points. Visible on the captures; confirm
  on the TV, give the line z-order or move the sample points.
- AW5 Power menu: "the screen behind shows through" (ModalOverlayBackground transparent) after 3.4.27 hid the host
  Starfield canvases; the list's own backdrop must cover the screen.
- AW6 Home: homeSettled warns "Home loaded with the title fading in" on Consoles, Recents and Club (Home load-in).
- AW7 Long tasks back (12, 3.9 s) after 3.4.27: likely AS12's cover-bar scan or AS7's line; measure per group.
- AW8 In-game: the in-game snapshot on the PC (16:08:23) was taken on 3.4.26, before 3.4.27 installed at 16:09, so it
  has no overlay documents; the 3.4.28 restyle needs one taken on 3.4.27. The 3.4.27 log says the game list shows
  Walkthrough (8 rows incl. +walkthrough), once with "Walkthrough missing (anchor none)" while the list was closed.
- AW9 TV wake: no resume since 3.4.27 was installed; still to test.

## AX: 3.4.28 patch spec (Gemini's 3.4.27 audit, sent by Vonn 16:50; Vonn says more bugs are coming)

- AX1 P0 (front of 3.4.28): Media focus plate only on leaf tiles and toolbar controls (AW1); Library long tasks:
  Gemini attributes each 78-95 ms Core task to one synchronous ui-pass (pass-library 44-52 ms + has-marks 24-30 ms) on
  tab switches and scroll: scope has-marks to mutated subtrees, defer/chunk pass-library off the scroll frame (verify
  against the per-step perf records first); Power menu opaque #000 backdrop with the one shared starfield (AW5); Steam
  Controller rows flat at rest (AW3); Steam Play out of the HDR hero layer (AW2); Consoles/Recents/Club title settled at
  opacity 1 on first paint (AW6).
- AX2 Home > Apps: Start11 and Start11 v2 both listed (two Steam shortcuts); Stremio "can be hidden if retired". Ask
  Vonn: hide one Start11? Stremio stays (he asked for it on 9 Dec 00:02) unless he says otherwise.
- AX3 Toasts (refines AU): pill max 420 px, 12 px radius, rgba(11,13,18,0.94), 1 px rgba(255,255,255,0.12) border, 4 px
  inset left semantic bar; default Bottom center with a two-stage entrance, Top center supported. Icons: Core emblem
  from coreMarkArt.ts CORE_EMBLEM_SVG; download complete = the game's square art + crimson check badge (fallback ring +
  chevron); Jarvis 5-bar cyan voice core; volume OSD = platinum speaker + 0-3 crimson arcs by level (0 % muted slash).
- AX4 Controller connected/disconnected toasts with 8 transparent 112x112 cutouts (dualsense, xbox, steam, pro3, n64,
  gamecube, wiimote, arcade) from core-3428-controller-cutouts.zip: NOT RECEIVED yet (Gemini's message had no zip).
  Connected: crimson bar, colour cutout, "CONTROLLER CONNECTED" / name / "Player 1 · 84% battery". Disconnected: same
  footprint, slate #CBD5E1 bar, greyscale cutout with a slash, "CONTROLLER DISCONNECTED" / name / "Player 1 ·
  Reconnect"; clears on reconnect.
- AX5 Settings/QAM: unread dots and badge counts in sync (AU4), inline slider values (AU5), new toggle "Auto-screenshot
  on Rare & Mastery unlocks". RetroAchievements key stays inside The Collector (AT3).
- AX6 One five-tier rarity ladder on toasts, Home > Achievements, the game page's achievements (Steam and ROM alike) and
  Library > Completed: Progress (platinum #CBD5E1 ring + 2 px bar), Standard >25 % (crimson bar + crimson crest or the
  achievement art in a crimson frame), Rare 5-25 % (gold #F5C451 bar + RARE pill + gold chalice), Ultra rare <5 %
  (crimson-to-gold bar and 1 px hairline, ULTRA RARE pill, crowned star; no filled animated box), Mastery 100 % (six-stone
  bar and hairline #38BDF8 #B44CFF #E0314A #FF8A1F #F5C451 #34D399, platinum ring with six gems, one snap flare,
  MASTERED pill). Home > Achievements on the starfield (Option B; Closest to 100 % with progress fills; Recent unlocks
  with tiers and source/rarity filters); game page achievements: mastery header with tier counts, In progress rows,
  Option B wide rows; Library > Completed: gold icon on the active tab + crimson line, covers carry the mastery crest and
  a 3 px six-stone bar. Rarity for RetroAchievements comes from RA's unlock percentages (The Collector, no key leaves it).
- Order for 3.4.28: AX1 first, then the in-game restyle (needs a 3.4.27 in-game snapshot), AU/AX3-AX5 toasts with AT3 RA
  toasts, AX6 rarity. If that is too much for one build, AX6 moves to 3.4.29.
- AX4 update: the cutouts arrived (Vonn 16:50; kept OUTSIDE the repo at /home/claude/work/cutouts3428/, 8 x 112x112
  RGBA). They look like manufacturer product photos (Spider-Man 2 DualSense, Starfield Xbox, LEGO Wii Remote, 8BitDo).
  Eternal-Core is a public repo and its releases are public, so bundling them would republish other companies' images.
  Proposed: same rule as ColorGrade: Core reads them from %APPDATA%\GamingMode\controllers\ on the PC (copied there once,
  never committed or shipped); a generic Core-drawn controller outline is the fallback. Awaiting Vonn.

## AY: Mark IV scope (Vonn 9 Dec 16:53)

- The new achievements system is Mark V: AT3/AT4 (RetroAchievements toasts, emulator popups muted), AX6 (rarity ladder
  on toasts, Home, game pages, Completed), the achievement toast design and chimes (AU3, AU6) and the auto-screenshot
  toggle (AX5). All of Gemini's notes are kept verbatim in docs/eternal/MARK-V-ACHIEVEMENTS.md.
- The toast redesign it rests on (AU1, AU2, AX3) and the controller toasts (AX4) go with it to Mark V (Jarvis's reading;
  Vonn to correct). Mark IV keeps only bug fixes: AU4's unread dots and badge count, AU5's cut-off Notifications page.
- Mark IV finishes by clearing bugs: AW/AX1, the in-game Steam menu and Quick Access look (needs a 3.4.27 in-game
  snapshot), AV leftovers confirmed on the TV, then stop adding and move to Mark V.

## AZ: 3.4.28 is the last Mark IV build (Vonn 9 Dec 16:58)

- All notification work moves to Mark V too, the bug fixes included (AU4 unread dots and badge count, AU5 Notifications
  settings page). Mark IV no longer touches notifications.
- 3.4.28 = the last build of Mark IV: AW/AX1 bugs, the in-game Steam menu and Quick Access look, AV leftovers Vonn
  confirms on the TV, and the Apps list below. Nothing new after it; then Mark V.
- AZ1 Home > Apps: "most of those apps are still tools that need to be removed". 3.4.27 lists Claude, Lossless
  Scaling, Nuvio, OBS Studio, SAO Utils 2, Start11, Start11 v2, SteamVR, Stremio, Wallpaper Engine, XBPlay, YouTube.
  Keep only apps you watch, play or talk to from the couch: Claude, Nuvio, Stremio, YouTube, XBPlay, plus Task manager
  and Add app. Hide utilities and tools (Lossless Scaling, OBS Studio, SAO Utils 2, Start11 x2, SteamVR, Wallpaper
  Engine) and anything like them: Steam software counts as an app only if it is a media/streaming app; a non-Steam
  shortcut counts unless it is a ROM or a known utility. Add a per-tile "Hide from Apps" in Options so a stray tool can
  be removed without a build. XBPlay kept as a streaming app unless Vonn says otherwise.

## BA: Vonn's TV pass on 3.4.27 (9 Dec 17:22; videos 9079-9090 and photos 9083/9086/9087 in /home/claude/work/feedback-3427)

- BA1 Awesome Mix Quick Access: Podcasts does not scroll with the controller (9081: focus walks the tab icons, the
  list never moves); Library scrolls. Fix Podcasts the same way.
- BA2 Awesome Mix full screen: with the Layout button gone the visual effect is stuck on Starfield. Vonn: let Select
  cycle the visual effects (legend "Select Effect").
- BA3 Game page: D-pad Right from Play/Install still scrolls the page down to the tabs, on a ROM page (9079, 50 Cent:
  Bulletproof, Install) and a Steam page (9080, Sword Art Online). 3.4.27's keeper fix did not hold; find the real
  scroller (likely Steam's own scrollIntoView on the icon row) and keep the page still.
- BA4 In game, Steam menu (9084): moving onto the game's row ("Persona 3 Reload") hides the main rail's labels (Home,
  Library, ...) and the list swaps; focus plates are Steam's light blue-white, not Core's #4B545D; Steam's panel colours.
- BA5 In game: laggy right after launch (Vonn suspects the starfield in the overlay): no starfield in the in-game
  overlay, or a static one.
- BA6 In game, Quick Access (9088/9090): on first open Down does nothing until Up is pressed; a tab's content is entered
  only by pressing A on its rail icon; once inside, scrolling is off and some items cannot be selected. Must behave as
  Quick Access does outside games.
- BA7 Controller layout card at game start (photos 9083/9086, "CONTROLLER LAYOUT · Official Layout for Persona 3
  Reload - Gamepad · Left Bumper, Select, Left Trackpad, DPad Up · A Open controller settings") is not helpful: the
  chips mean nothing. Proposed: show it only when the layout is not the game's default (or the first time), with the
  controller's name and battery and one useful action; otherwise no card. Awaiting Vonn.
- BA8 Discord's own overlay popup ("Use Discord from the overlay while playing · Go Live", photo 9087) must go. It is
  Discord's in-game overlay (Discord Settings > Game Overlay > Enable in-game overlay). Core cannot restyle it;
  turning the overlay off in Discord removes it (and its game injection). Proposed: Core Health flags it with a one-line
  how-to; Vonn turns it off once.
- In-game snapshot on 3.4.27: still needed for BA4/BA6 (Save snapshot while the Steam menu or Quick Access is open in a
  game, after the update).

## BB: in-game tour on 3.4.27 (ui-tour-3.4.27-20261209-173535, 9 Dec 17:35; copies in /home/claude/work/ingame3427)

The overlay documents are now recorded (core-ui-snapshot-ingame-20261209-173604/173606.json, `overlayDocuments`):
MainMenu_uid2 (87 nodes, 86 matched a Core rule), QuickAccess_uid2 (100/54), MainMenu_uid8 (122/117), QuickAccess_uid8
(focused, 176-223 nodes, 77-85 matched). This is the evidence for the in-game restyle (BA4, BA6).

- BB1 The in-game Steam menu's focused rail item is a light slate plate, measured #798695 (121,134,149) on the CDP
  PNG, not Core's #4B545D: that is the "light blue-white" Vonn sees. MainMenu_uid8 leaves these classes unmatched:
  _1R9r2OBCxAmtuUVrgBEUBw, _33RkHXjHPoThT-d4uAt-n6, _37a8dECtfsuIJDxkCZuNNg, _3FIjYetykQsFYR08l1v7Ls,
  sfthxkhui6WSgvnbllI_n (the collapsed rail). The list rows themselves do get #4B545D (MainMenu_uid2 row at 204 px).
- BB2 Thin light vertical lines at the rail's and the list's right edges (about x 40 and 255 at 1080p; greys 63-80).
- BB3 Tour failures: "Controller settings did not take the focus (focus: list)"; "no Starfield in MainMenu_uid8"
  (for BA5 the overlay should get no live starfield anyway: decide static black).
- BB4 Quick Access in game: QuickAccess_uid8 focused with the selected rail tab; the panel's content was not focused
  (matches BA6: content is entered only with A). Unmatched in it: Steam's Focusable/Panel (10 each) and Awesome Mix's
  am* classes (Mix's own look).
- BB5 Launch: Warp up 9.4 s, the game ready after 3.0 s, Warp closed on "game ready" (Warp stays up ~6 s after the
  game is ready: check against the Z36 rule that Warp covers only until the game's window shows).
- BB6 Core check (Health) at 17:32 was interrupted by the game launch (expected); no result.

## BC: Gemini's live-TV addendum (sent by Vonn 17:38; Gemini calls it "Section AY", renamed here: AY is taken)

Matches BA/BB item for item, plus:
- BC1 In-game Quick Access: switching between Jarvis and Core shows both panels stacked (9088/9090, during tab
  switches). Hide inactive tab content (display none), never by opacity or z-order alone. Verify in the overlay
  documents.
- BC2 In-game Steam menu: keep the collapsed icon rail visible while the game sub-panel is open (BA4).
- BC3 In-game Quick Access: initial focus on the first item of the active panel; Left from the rail enters the tab's
  content without A; the content scrolls with focus as outside games (BA6).
- BC4 Overlay: no animated starfield while a game runs: plain #000 or a static star image (BA5).
- BC5 Game page: treat the play bar as one horizontal focus row; no vertical scroll while focus moves along it (BA3).
- BC6 Mix: Podcasts list in a focusable column like Library > Tracks (BA1); Select cycles the visual effects Mix
  already has, with a short name indicator (Gemini's example names are not Mix's list; use Mix's own).
- BC7 Controller layout card (BA7), Gemini's options: real Button -> Action pairs with P1-P4/battery/rumble, or drop
  the card and open Controller settings directly. Jarvis's: show only when the layout is not the game's default.
  Awaiting Vonn's pick.
- BC8 Discord's desktop overlay (BA8): Gemini agrees: Vonn turns it off in Discord; Core Health flags it if it comes
  back. Awaiting Vonn.
- Note: Gemini's message still places AX notifications/icons/achievements in 3.4.28; Vonn moved all of that to Mark V
  (AY/AZ). 3.4.28 stays bug fixes only.

## BD: 3.4.28 decisions (Vonn 17:40) and build split

- BA7/BC7 controller layout card: Mark V. BA8/BC8: Vonn switched Discord's in-game overlay off; Core Health flags it if
  it is ever on again (small check, in 3.4.28).
- 3.4.28, the last Mark IV build (bug fixes only), four agents:
  - pages (m4/3428-pages): AW1 Media plate, AW2 Steam Play out of the HDR hero layer, AW3 Steam Controller rows,
    AW4 Library line z-order, AW6 title fade, AZ1 Apps couch-only + "Hide from Apps", BA3/BC5 game page Right press.
  - perf (m4/3428-perf): AW7/AX1 long tasks (has-marks, pass-library), AW5 Power menu backdrop, BB5 Warp timing,
    BA8 Discord overlay Health check.
  - ingame (m4/3428-ingame): BA4/BB1/BB2/BC2 Steam menu rail and lines, BA5/BC4 no animated starfield in game,
    BA6/BC1/BC3 Quick Access focus, scroll and stacked panels, BB3 Controller settings focus.
  - mix (eternal/3428, Mix 1.6.2): BA1/BC6 Podcasts scroll in Quick Access, BA2/BC6 Select cycles the effects.
- BB1 finding (ingame agent, 3.4.28): Core's in-game plate is already #4B545D in the CSS; every overlay colour is lifted
  by the same amount over an HDR game (crimson 224,49,74 -> 255,69,119; plate -> 121,134,149; no filter/blend/opacity on
  the nodes). The overlay is composited brighter over HDR games, the same lift as AW2. Not compensated in 3.4.28;
  options for Vonn: leave it (Mark V), a darker overlay palette only while an HDR game runs, or a Steam/Windows SDR
  brightness setting if one exists (unconfirmed).
- AW2 finding (pages agent, 3.4.28): the whole Steam game page is lifted ~1.6x on the capture (footer MENU text 125 vs
  78 on the ROM page; the hero shows undimmed despite brightness(0.6)), not only the play bar; Chromium here ignores
  dynamic-range-limit. Isolating the play bar cannot help; no change shipped. Same HDR lift as BB1. Next (Mark V): compare
  with Windows HDR off; if the hero image triggers HDR composition, redraw it through an SDR canvas.

## BE: 3.4.28 tours (ui-tour-3.4.28-20261210-041555 and in-game 042613, 10 Dec 04:28)

Library scroll: median 8.3 ms, p95 8.4, 42 frames over 33 ms, longest 50.1 ms (3.4.27: 100 ms), 9 long tasks (3.8 s;
Steam's: the style A/B run puts Core at 0 ms in them), Core up to 23.2 ms/s (3.4.27: 48.5).
Confirmed: TV wake works: power-on at 04:12:47, packets fail for 2 s (network down, as predicted), then go out; the
TV answered at +7.7 s on Core's HDMI_2. Warp hand-off 901 ms after the game's window (BB5). Home > Apps shows Claude,
Nuvio, Stremio, XBPlay, YouTube, Task manager, Add app. In-game overlay black, no stars; rail icons stay visible.
Downloads correct (Nothing downloading; Scheduled Steamworks).

Still wrong:
- BE1 Media: still one #4B545D plate over the whole page, now with a crimson left bar (38-media; page not reached,
  no empty state). AW1's fix did not catch it. P0.
- BE2 In-game Steam menu: Walkthrough row missing ("anchor guides"; 3.4.27 had it). Regression.
- BE3 In-game: Controller settings still does not take the focus (tour).
- BE4 In-game: the thin vertical lines at the rail's and the game column's right edges are still drawn (BB2).
- BE5 Steam menu opened over Media showed Quick Access's Jarvis panel beside it (39-media-steam-menu): check.
- BE6 Home > Apps grid left-aligned, 165 px free on the right (appsGrid).
- BE7 Tour checks: libraryLinePaint still warns on every tab (the fell-through answer still counted); backdrop rect 0,2
  vs viewport on Home pages (2 px offset).
- Steam's Play still lifted on HDR (Mark V, AW2/BB1).

## BF: Vonn's TV pass on 3.4.28 (10 Dec 04:50) and the end of Mark IV

Found live (the tour missed them):
- BF1 Steam menu: Down no longer scrolls it with the controller (check in game and out of game).
- BF2 In game: Walkthrough is in the menu, but pressing it froze the system. Severe: first item of Mark V.
- BF3 Quick Access > Notifications cannot be entered with the controller.

Decision (Vonn): no 3.4.29. Core 3.4.28 closes Mark IV. BF1-BF3 and BE1-BE7 move to Mark V as its first build, with
tour checks for Steam menu Down-scroll and Notifications controller focus. Plan: docs/eternal/MARK-V-PLAN.md.
