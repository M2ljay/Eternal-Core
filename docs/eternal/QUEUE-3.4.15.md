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
