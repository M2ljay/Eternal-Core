# Queued for Core 3.4.8

Source: Gemini's code audit (Dec 5), kept verbatim in `docs/eternal/audit-gemini-2026-12-05.txt`. Checked against
3.4.6: items 2-7 hold; item 1 is already handled differently in 3.4.6.

1. Boot PowerShell flash: 3.4.6 launches Decky's sign-in script through `conhost.exe --headless`. If the TV still shows
   a flash, switch to a GUI-subsystem launcher (agent subcommand with CreateNoWindow, or a wscript shim) and migrate
   existing Run entries.
2. Windows updates runner: `lastChange` resets on every poll while a status file exists, so a hung helper keeps the UI
   waiting up to 4.5 h; advance it only when the status file's write time or timestamp moves. In the helper script,
   `Fail` must never be blocked by `RestoreDrivers` (try/catch around it).
3. AMD Adrenalin release lookup caches a failed lookup for 24 h (e.g. at a cold boot before the network): cache a miss
   for 15-30 min only, and invalidate on Check again.
4. JarvisClient.HaSpeakAsync: send the Bearer token on the second GET too, and return fail-soft codes for
   OperationCanceledException ("cancelled") and IOException ("unreachable"), as SendTextAsync does.
5. CoreRepairWindow: guard FindIndex returning -1 before setting `_selected`.
6. WindowsUpdateHelperWindows.Execute: observe the stdout/stderr ReadToEndAsync tasks so disposing the process leaves
   no unobserved exceptions.
7. Cleanups: release the intermediate COM objects in ConsoleGuards' BitLockerProtection; pause CoreStars' animation
   loop while the document is hidden; a shared AtomicFile.WriteAllText (unique temp name, short retry on Windows file
   locks) used by CoreSecretStore, JarvisSecretStore, StreamSettings, WindowsUpdates and CoreUpdateFlow; the AMD
   download through HttpClient with a timeout instead of Invoke-WebRequest; pin pnpm in the release workflow.

## From the 3.4.6 UI Tour (Dec 5)
8. Downloads still captures as a blank page with no Core empty screen (3.4.7 tour; Media's empty state is back since
   the Home mask was removed, so Downloads has its own cause). Lead (second opinion, Dec 5): the 3.4.7 tour's DOM
   capture of /downloads shows no downloads region at all, so the empty-state code (coreDownloads.ts) likely bails out
   because dom.downloads.page (coreUiStyles.ts, maps.downloads "DownloadsPage") matches nothing on an empty Downloads
   page. Check with a Core UI snapshot on the empty page; if so, mount the empty screen on the active route container
   when the route is /downloads and no download items exist.
9. Home row 16 (slivers of screen one above the L1/R1 row) is open again: needs a test that really tells screen one
   from screen two before any mask comes back.
10. Collector ROM pages still use the box art blown up as the hero when there's no wide art (Super Punch-Out!!).
11. Quick Access > Core: the Sleep / Restart / Shut down row is cut off at the bottom edge (3.4.6 tour, 53-qam-core).
    Make the whole panel fit with no clipping and no scrolling: tighten the Audio output and Windows power mode cards'
    vertical padding and/or the CORE by Eternal header.
12. Core toasts: the 3 px crimson inset bar nearly touches the text (about 2 px). Give 12-14 px between the bar and the
    text and a little more vertical padding (69-toast).
13. Health: one old folder (Weather-Project) counts twice, as "Duplicate plugins: 1" under Plugin folders and "Old
    folders to put away: 1" under Renamed plugins, with two identical buttons and Needs attention inflated by one.
    Folders matched by Renamed plugins must not also count as duplicates (64-dashboard-health).

## Improvements from the 3.4.6 tour (Gemini, Dec 5; Vonn approved all five)
14. The UI starfield ("ui" profile) behind the Core Dashboard, with its cards at about 92% opacity, so the Dashboard
    shares the space the Steam menu, Quick Access and Library already show.
15. Usage: a 3 + 2 grid (CPU, GPU, Memory on top; wider Disk and Network below) or a detail line under the focused
    tile (clocks, temperatures, VRAM, fan where known); the focused tile's sparkline in crimson with a soft fill.
16. Updates: Your plugins as a compact list (name left, version and status right, muted) so Windows and drivers and its
    button sit on screen without scrolling.
17. One clock and date format everywhere: the Dashboard header follows Steam's top bar ("1:20 AM", "Sat · Dec 5").
18. Steam menu rail: a faint right-edge hairline (rgba(255,255,255,0.06)) and a small tracked CORE wordmark beside the
    emblem (Vonn changed the rule, Dec 5: the Steam menu shows the emblem plus CORE; update the brand README and the
    coreUiPhase2 test that pinned "no wordmark").
19. Quick Access > Core: superseded by item 61 (no logo at all in the panel; the CORE by Eternal lockup moves to the
    Steam menu).
20. Awesome Mix (eternal-mix) reported 16 errors in 6 hours in Health on 3.4.7, last "[youtube] ..." from its bundled
    yt-dlp: check the plugin log and update its vendored yt-dlp if YouTube extraction broke (Awesome Mix release).


## Polish from the 3.4.7 tour (Gemini, Dec 5; original in docs/eternal/polish-gemini-3.4.7-tour.txt)
21. Home's recents row: a clear crimson focus ring on the focused tile (today only a slight lift).
22. Home > Achievements: make the progress bars read clearly (they are crimson but thin and short at low percentages;
    a slightly taller bar with a visible gunmetal track).
23. Club > Your standing: gunmetal name field with a border, Save name on the same row.
24. Search: bottom fade or padding so the last row of covers doesn't sit under the footer hints.
25. Game pages (Steam and ROM): a soft dark gradient behind the Play/metadata strip so text reads over bright art.
26. Steam Game info: the cover inset with rounded corners like the ROM Game info card.
27. Scrolled game tabs (Your stuff, Community): bottom fade under the footer.
28. ROM Game info: "1 players" -> "1 player" (singular/plural).
29. Steam Settings: the active sidebar row gets Core's crimson inset bar.
30. Notifications in Quick Access: Core's own entries show the time twice (Core's and Steam's): drop Core's.
31. Armory (plugin): "Steam..." truncated next to the Enabled pill in Portrait covers: compact the pill or use a dot.
32. Jarvis in Quick Access: "Open full page" -> "Full page" so the three buttons stay one line.
33. Dashboard Settings: Display & performance, Power, Controller and Voice cards still square: apply the card radius.
34. Dashboard footer: the A hint says the page name (SETTINGS, UPDATES, HEALTH...) instead of the action (Select, Open,
    Toggle).
35. Plugins page: "Core keeps your own plugins up to date from their releases." appears twice; keep one.
36. Plumbing words: Home Assistant switches show raw event names "(game-start)", "(game-stop)", "(stream-on)"; System
    shows "Vibepollo"; "Swipe typing" repeated three times in a row. Plain words only.
37. Dashboard pages that scroll (Look, System): a soft bottom fade instead of a hard cut-off.

## Vonn's TV review of 3.4.7 (Dec 5, 02:41)
Home
38. L1/R1 tab bar hidden until Home is scrolled down to the tabs.
39. Tab names show hover/focus with a highlight on the label itself, not only the underline.
40. Achievements progress bar is square: round it (corner pass).
41. The L1/R1 glyph boxes at the top are square on top and round on the bottom: one shape.
42. Club tab: the text box area at the bottom is cut off.
Library
43. Tab-row bug still present: scrolling through tabs (often passing All Games) squeezes all tabs together and disturbs
    the footer.
44. The crimson focus bar sits at the top of the cover, mixing into the art: use the rounded focus ring around the cover.
Steam game page
45. Play/Install button: make it prettier (Core's style, with the new corners).
46. Controller icons under the hero are cut off at the bottom.
47. Tab cards below look squished, text runs to the edges: more inner padding.
48. Cards look half square, half round: one radius everywhere.
ROM game page
49. Play/Install button clipped at the top on hover.
50. Mods card has a square box on top of the rounded one.
51. Game info's right-hand list needs icons like Steam's game pages.
52. The selected-tab marker differs between stick and trigger (L1/R1) navigation: one behaviour.
Awesome Mix (plugin release)
53. The cards look cheap and homemade: all small; redesign to Core's rounded era with proper sizes.
54. The top row is all tabs except Settings, which is a page needing Back: make Settings consistent with the tabs.
55. Search shows recent music before typing.
56. Toggles restyled to Core's.
Media
57. Opening the Steam menu on Media: the "No screenshots yet" text draws over the Steam menu (z-order).
Power menu
58. Too much spacing; the starfield behind it.
Quick Access
59. Tabs look cut off with the new rounded hover; the white separator line beside the tabs looks bad: rework.
60. Jarvis: use Jarvis's family mark in its header.
61. Core panel: no logo in the top left (it's the only panel with one); the CORE by Eternal lockup belongs on the Steam
    menu (with item 18); the font is larger than other panels: match them; the volume slider runs off screen and shifts
    the panel: fix and use the same slider style as everywhere; Windows power mode isn't useful here (desktop PC):
    replace with better settings; put Settings and Power as icons at the top left.
62. Notifications: half the entries are Core-styled, half Steam's default; Steam's default looks better: use Steam's
    look for all (with Core's colours only where it helps).
63. Assemble is missing from Quick Access: check why (put-away of the old Discord folder must not have taken Assemble).
64. Awesome Mix panel: still homemade; follow the rounded era; speed dial must not be bigger than the player; drop the
    Big Picture setting at the bottom and the full-screen icon in the player.
65. Plugins list: most entries aren't needed: hide the ones Core manages (e.g. CSS Loader, TabMaster, Weather) from the
    Quick Access list; all plugins stay manageable from Core Dashboard > Plugins.
Core Dashboard
66. Settings is too hard to find for how useful it is: consider merging Core's settings into Steam's Settings page
    (Core's sections as categories in Steam Settings) - design first, show Vonn.
67. Steam updates move from Settings > Power to the Updates page.
68. The left list doesn't scroll all the way back up after scrolling down.
69. Plugins page lists ALL plugins (not only Vonn's forks), with update and remove where possible.
70. Health: every red row suggests a fix (button or one plain step).
71. System page still cluttered: review what's needed, move or drop the rest.
72. Selected-row highlight is both the left bar and an underline: one marker.
Windows updates
73. AMD Adrenalin: 3.4.6's fix is in place and the helper is current (v4); the install is refused while a restart is
    pending, so restart, then retry. Keep this item until it installs on the TV.


## Design spec (binding layouts)
74. Gemini's 3.4.8 design spec from its mockups, approved by Vonn: `docs/eternal/design-3.4.8-gemini-spec.md` (Steam
    menu lockup, Power menu, QAM Core desktop redesign with quick toggles, performance overlay and per-game settings,
    QAM rail, QAM Jarvis, Awesome Mix redesign in QAM and full screen, Dashboard starfield, Usage 3+2 with telemetry
    strip, compact plugin grid, clock format "1:20 AM · Sat, Dec 5", toast padding, Health dedupe). Feasibility notes
    are in that file.
