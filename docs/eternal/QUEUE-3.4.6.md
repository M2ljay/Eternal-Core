# Queued for Core 3.4.6

Found on the TV and in the 3.4.5 UI Tour (2026-12-04). Bundled for the next build; none of it blocks use.

## Fixes
1. Core notification cards are cut off at the right edge of the screen (and overlap the Quick Access panel). Routine
   messages such as "The Collector · Library up to date" show again and again: filter them out.
2. Core Dashboard > Usage: the tile row runs off the right edge (the disk tile is cut off). Fit or scroll it.
3. Media: the thin crimson line on the far-left edge is still there (the 3.4.5 fix missed its cause).
4. Downloads: no Core empty screen when nothing is downloading (the 3.4.5 version does not appear).
5. Checkboxes are still Steam's white squares (Steam Settings > 24-hour clock, The Collector's Skip Preview): restyle to
   Core's crimson style.
6. UI Tour: the ROM steps now open a Collector game (SoulCalibur III) but report "tab not found on screen": scroll the
   ROM page down to its tabs before looking.
7. Core Dashboard > Updates: What's new does not scroll and cuts long notes off (scroll with the controller, show it all).
8. A plugin install's confirmation appears behind the Core Dashboard: the Dashboard must step aside or raise the prompt.
9. Check again did not find Core 3.4.5 until the PC restarted (the agent remembers a check for 30 minutes; Check again is
   limited to once every 2 minutes). Make Check again always ask GitHub, and check sooner after a release.

## More fixes (TV and second opinion, Dec 4 late)
14. Core Dashboard > Updates > Windows and drivers: the section is a pale blue-grey panel with pale blue buttons; give it
    Core's gunmetal panels, crimson primary button and Core's focus style like the rest of the Dashboard.
15. Settings > Home Assistant: the "Shorter" stepper button is truncated to "Shorte"; widen/pad the stepper buttons.
16. Home > Favorites and Achievements: slivers of the top shelf still show above the L1/R1 tab bar; extend the mask to
    solid black at the very top (Consoles already looks right).
17. Jarvis in Quick Access: the helper lines still say "enter your Home Assistant token below" and "add your Anthropic
    key below" although the fields are now inside the collapsed Setup; replace them with one short line, or move them
    into Setup.
18. Windows updates: the job summary said "installed 0" for a Defender update that did install; and after the AMD SMBus
    driver ("needs a restart" in the list) no restart prompt appeared. Read the real result codes, and after any install
    check Windows' pending-restart state (WU RebootRequired, CBS/PendingFileRename) so Restart now / tonight shows
    whenever Windows actually wants one.
19. Updates page while an install runs: focus can't move back up to the top of the page (Core card, Install all,
    Check again). Keep every section reachable with the D-pad during a job; the running row should not trap focus.
20. Quick Access > Core scrolls again when focus moves past the Device volume slider (regression in 3.4.5; likely the
    new slider styling or the panel's added rows changed the height or focus target that coreQamScroll relies on).
    Restore the fixed, non-scrolling panel and add a test.
21. TOP PRIORITY. The Core Dashboard (.ph-dashboard: position fixed, z-index 6500) draws over Steam's own layers: the
    power menu could not be opened over Updates, and a plugin install's confirmation appeared behind it (item 8). Drop
    the Dashboard below Steam's modals, context menus and dialogs (for example lower it whenever .ModalPosition /
    .GenericConfirmDialog / Big Picture's context menu is present, or pick a z-index under Steam's modal layer), and
    check the Steam menu, power menu, QAM and confirmations all open over it.
22. A PowerShell window flashes briefly at boot. Find the source (candidates: the custom gaming apps "Playhub Desktop
    Safety" / "Playhub Focus Rescue" started at login, any script Core starts at sign-in) and start it truly hidden
    (CreateNoWindow / a hidden launcher). Nothing may appear on screen at boot except Core's own boot.
23. AMD Adrenalin from the TV failed (Dec 4, 23:16): the 1.76 GB download and AMD's signature check passed, and the
    self-extractor unpacked to C:\AMD\AMD-Software-Installer, but `-INSTALL -OUTPUT detail` given to the downloaded exe
    is not honoured (AMD documents it for the extracted Setup.exe), so the job failed in about a minute. Fix: extract
    the package silently into the helper's protected folder (the SFX's own switches or the bundled 7z), check Setup.exe's
    AMD signature, then run `Setup.exe -INSTALL -OUTPUT detail` (log its exit code and AMD's install log path into
    status.json); keep the failure reason in status.json instead of letting the next search overwrite it; consider
    refusing an AMD install while a Windows restart is pending.
24. The Realtek Ethernet "update" Windows offers is a 2015 driver (9.1.409.2015), older than what is installed. Core
    should not offer a driver older than the installed one (compare driver date/version with the device's current
    driver), or label it clearly.

## Improvement
10. Weather built into Core (Open-Meteo, no key; carry over the saved location), then retire LoZazaMastro's Weather
    plugin, which the top-bar temperature depends on today.

## Waiting on the TV
- One-time permission for Windows updates: Apply in Quiet Windows on the PC, then review the 8 waiting updates before
  any driver install (AMD Adrenalin installer is the riskiest step).
- Old plugin folders (Notifications, Launch Curtain, Discord, RomM-Dock): put away on the next plugin restart or with
  Health's button.
- Still unconfirmed from 3.4.3: boot sequence and its skip, Play on an uninstalled Club game, The Collector's ROM page
  moving down in one press.

## Brand and motion redesign (Vonn approved, Dec 4)
Source: Gemini's spec, kept verbatim in `docs/eternal/brand/gemini-2.5d-spec-2026-12-04.txt`.
11. Emblems: adopt the 2.5D solid-platinum family system (solid keyhole head and stem, bevels, satin face, orbit at
    -19.5 degrees, four-value luminous hearts, six variants per branch, Alone below 48 px), replacing the approved set
    everywhere it is generated (tools/gen-core-marks.mjs, coreMarks.tsx / coreMarkArt.ts, app and setup icons,
    screensaver marks). Hearts stay original designs that nod to their themes, not copies of the source props
    (NerveGear, Quickhack eye, Log Pose, Arc Reactor), since Core ships publicly. Check the stray sliver behind the
    orbit's world dot.
12. Boot: adopt the 6.6 s sequence (spark; Eternal draws in; the five worlds, four fade, Core's arcs into the head; Core's
    lock ignites; 1.2 s zoom to Core's emblem; CORE wordmark; Home slides up), one continuous vector frame over the
    starfield, replacing the dive into the crimson sphere. Keep the agent prelude / plugin hand-off timing seamless and
    any button skipping.
13. Screensaver: 60 fps (lift the frame cap if the GPU cost is fine), new FAMILY hexes and marks; Bounce gets a
    coloured ripple at each wall hit, a small elastic recoil, and corner hits as radial speed streaks with the glint;
    Orbit gets a dark halo behind each world. Now playing keeps fading in and out each minute (nothing static) but takes
    the new look: frosted dark glass, album art with crimson edge, a 3-bar crimson equalizer by NOW PLAYING, title and
    artist on one line, a slim crimson progress line.
14b. Corners: the "middle ground" Vonn approved (Dec 4). Big panels and cards slightly rounded (6 to 8 px); Core's
    crimson edge stripe becomes a 3 px bar with rounded ends set just inside the panel's left edge (not a border, so
    it survives the corner); things you touch rounded more: buttons and tabs 9 px, game covers and tiles 10 px, toasts
    12 px with the same inset bar, the crimson focus ring following the element's corner with a 2 to 3 px offset;
    toggles stay pills. One set of radius tokens in Core's styles, applied across Core UI, the Dashboard, Quick
    Access, Home/Consoles/Library and Core's toasts and launch screen.
14c. Library density (Vonn approved, Dec 4): keep 6 covers a row but make each about 25% larger, narrow the gaps between
    covers to the Home row's spacing, and shorten the row gap so about 2.5 rows show (a peek of the next row). Same in
    every Library tab, with the new corners and focus ring. Rule: Core's starfield must stay visible behind the grid
    (no solid panel behind the covers; keep visible margins and gaps where the stars show through).
14d. Starfield everywhere (Core UI backgrounds, boot, screensaver; src/coreStarfield.ts and the screensaver share the
    generator): bring it up to Gemini's look: true depth (three or more layers by size, brightness and speed), a slow
    continuous drift with parallax, gentle twinkle on a few stars, about 4.5-5% Core crimson stars, smooth 60 fps where
    it runs, and a few softer larger stars for depth. Stays subtle behind UI text (no busy motion behind lists), and
    keeps moving slowly so nothing burns in. Show Vonn a preview before shipping.
13b. Screensaver reference: Gemini's working page is `docs/eternal/brand/gemini-screensaver-2026-12-04.html` (Vonn,
    Dec 4: "do it exactly as Gemini did"). Match its starfield (depth by z, size and alpha by depth, ~4.8% crimson, warp
    streaks on corner hits, 60 fps, devicePixelRatio), wall ripples, recoil, corner glint, Orbit halos, and its Now
    Playing bar look and timing (it fades in and out on the minute beat, half a minute after the clock, drifting
    between offsets). Its Core hero emblem SVG is the reference for Core's 2.5D emblem.
11b. Emblem masters: Vonn supplied the family's spec sheets as working code,
    `docs/eternal/brand/gemini-family-sheets-2026-12-04.html` (Dec 4). Its heartMarkup / buildEmblemSVG /
    buildDepthLockSVG are the masters for all six branches and every variant (Hero, Flat, One colour, Family mark,
    Alone, 128/64/32/16 px with Alone below 48 px). Use them as given.
12b. Boot reference: Vonn supplied the boot as working code, `docs/eternal/brand/gemini-boot-sequence-2026-12-04.html`
    (Dec 4). Its renderBoot(t) is the master for the 6.6 s timeline (spark, Eternal lock rise and orbit sweep, diamond
    glint, five worlds stagger/glide, four fade, light-arc, Core's heart ignites on the solid head, 1.2 s zoom with the
    stem and family orbit fading as the hero bezel and orbit emerge, breathing hold, CORE wordmark tracking, receding
    hand-off, Home sliding up 18 px), drawn over its starfield. Its playCue() Web Audio cues (spark, eternal, family,
    ignite) become Core's boot sound, replacing the old boot sound; respect Core's mute/volume and keep it quiet.
    Core's build plays the Core branch (the page can play any branch; keep that ability for the other family members).
25. Eternal-Gauntlet fixes (second opinion, Dec 5; verified): percent-decode file:// artifact paths; retry Windows
    file-lock errors on every rename in the install/uninstall transaction; a lock and unique temp names in
    eternal_failures (several loader threads write it; all writers are in the loader process); no first-render flash
    of hidden Store/Updater/Developer controls (cache the policy); reject Windows-invalid top folder names (trailing
    dot/space, CON/PRN/AUX/NUL/COM/LPT). Both lines (eternal/main and eternal/v3); then update Core's pins in
    Source/Playhub/Assets/DeckyRuntime/gauntlet.json.

