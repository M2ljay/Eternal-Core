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
19. Quick Access > Core: remove the small emblem next to the word "Core" in the panel's title row (it duplicates the
    mark in the CORE by Eternal lockup just below, which stays). Vonn, Dec 5.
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
