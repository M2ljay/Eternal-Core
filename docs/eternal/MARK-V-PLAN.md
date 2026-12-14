# Mark V plan (draft, 10 Dec 2026)

> Superseded as the working plan by [ROADMAP.md](ROADMAP.md) (14 Dec 2026); kept as the first draft's history.

Mark IV closed with Core 3.4.28 (Vonn, 10 Dec). Mark IV made Core look and feel like a console. Mark V makes it a
platform: fast, self-healing, safe to change, and with its own signature features. Draft for Vonn's and Gemini's
review; nothing is built until the list is signed off.

Sources: queue sections BE and BF, MARK-V-ACHIEVEMENTS.md, MARK-V-PLAN-NOTES.md (Gemini, 10 Dec), the Core guide's
Mark V candidates and "Road to Mark V".

## Milestones, in order

1. **Carry-over and baseline (3.5.0).** Fix what Mark IV left broken, and measure.
   - Walkthrough in game freezes the system (BF2), first.
   - Steam menu Down-scroll (BF1), Quick Access > Notifications with the controller (BF3), Media's grey plate (BE1),
     in-game Controller settings focus (BE3), the in-game divider lines (BE4), Steam menu beside Jarvis (BE5), Apps
     grid alignment (BE6), the two false tour warnings (BE7).
   - Tour checks for every one of them, so the tour catches what the TV caught.
   - Measure the numbers Mark V must beat: power-on to Home, Home and Quick Access response, update size, days clean
     after a Steam update, Library long tasks.
   - Done when: a tour and an in-game tour pass with no failures, and Vonn's TV pass finds nothing on this list.
2. **Foundations.** Changes that make everything after them cheaper and safer.
   - Backup and restore of the whole console to the home server, before any system-level change.
   - Steam test lab: the Steam beta session, so Steam's next frontend change is caught before it reaches the TV.
   - Gauntlet Plugin Kit: one typed kit of rows, focus plates, toggles and toasts, plus a message bus between plugins;
     plugins load when opened. Gauntlet gets its own home folder and plugin containment.
   - Per-component updates instead of the full installer; the rescue helpers fixed at their root; a leaner repo;
     automated smoke tests on every build.
   - Done when: a restore is proven on real hardware, updates ship per component, and every plugin draws its rows and
     focus from the kit.
3. **HDR and sharpness.**
   - Steam's pages and the in-game overlay are drawn brighter over HDR (Play reads light, the overlay's plate light
     slate): find the composition cause and fix it so Core's colours read true on the C9.
   - The 4K icon pass: vector marks as inline SVG, rasters at 256 px or more.
   - Done when: Steam's Play measures the same crimson as a ROM's Play on the TV, in and out of games.
4. **Signature features.**
   - The new notification and toast system, the achievements system (Steam and RetroAchievements, five-tier rarity,
     emulator popups muted, the RA key never leaves The Collector), Core chimes, controller toasts.
   - The in-game Controller menu (Control Map) with the HD controller images read from the PC, never shipped.
   - All notes verbatim in MARK-V-ACHIEVEMENTS.md.
5. **Living room.**
   - Settings per game (display, frame cap, HDR, audio, controller layout) for the RX 9070 XT and the C9.
   - Sleep with a game running and wake straight back into it (with the TV wake that now works).
   - Boot into Core.

## Also on the books (from the Core guide; status of each to be checked in the code before sign-off)

Unfinished Mark IV conditions:
- Playhub is gone: identity layers 2 to 5 (Windows identity Eternal.Core and Core.exe, data folders, pipes and names,
  Core's Decky plugin name and IDs, the Playhub.* sources); layer 1's folder move is still switched off.
- Safe to change: a data backup with restore before any migration, and the automated smoke test on the PC.
- One console: audit the desktop app's remaining settings and bring them into Core.
- The Steam ES-module beta session (moved to Mark V on 5 Dec).
- Leave Playhub's habits: about 130 projects down to a handful with one solution and test suite; small updates (drop
  the unused second Decky build first); every rescue helper replaced by its real fix.
- Independence: fork the upstream plugins Core relies on (Weather and the rest); review CSS Loader, SteamGridDB and the
  store tools (bundle, pin or fork); early-warning tests for Steam updates.

Feature waves 1 to 3 (moved to Mark V unless already shipped):
- Wave 1: Quick switch (last three games in Quick Access), Search everything (ROMs, music, mods, settings, Ask Jarvis),
  Ready check after Play, the Starfield screensaver with now playing and the corner-hit moment, plain-English error
  toasts with Send to Jarvis.
- Wave 2: Home Assistant game scenes, Players page (P1-P4, battery, swap, rumble), Core performance overlay, UI sounds,
  haptic tick, TV text size, auto-hide cursor, TV checklist after updates.
- Wave 3: Canon Events, backup and restore to the home server, Jarvis "what should I play", Steam save backups for games
  without Steam Cloud, Media screenshots to Discord, AMD per-game defaults and night-time updates, Defender exclusion
  check in Health.

Plugin items: The Collector's ROM case covers (board v5 awaiting approval), RomM platform-name check, BIOS check before
launch, Resume from the latest save state, ROM page slide speed; Awesome Mix's Quick Access title and Canon Events
release days; Forge and Assemble pages onto the design brief; Nuvio artwork, controller test, Lights Out webhook.

The guide's Mark V candidates (★ = top five): ★ Boot into Core, ★ Settings per game, ★ Whole-console backup, ★ Plugin
kit, ★ Speed (lazy plugin loading); Resume where you left off, Capture and share, the house reacts, Player profiles,
Accessibility, Activities, Joy, Core fixes itself; Gauntlet boot-loop protection, permissions, signed plugins with
rollback, Steam test lab, plugins talking to each other; from other front ends: Sleep with a game running, One button
any game, Windows updates from the couch, Friends across platforms, Wishlist and release calendar, Home layouts, a lean
console mode, performance presets, open and extensible.

On hold: the backlog shelf (no placement chosen); the onboarding controller glyph on the new Steam.

Retire the desktop app (Vonn, 13 Dec 2026; after 3.5.1, aimed at 3.5.2): a taskbar icon in the agent (Switch to Gaming
Mode / Desktop, Open Core settings, Exit) replaces it. First move what only the app still does into Settings > Core in
Gaming Mode: Decky install and repair, Gaming Mode setup, game import with SteamGridDB artwork, the Big Picture styler,
PawnIO, Jarvis keys and Test connection, language, diagnostics and the support report. Setup takes over first-run work;
the app stays as a fallback for one release, then goes. No tray code exists today.

## Held for Mark VI

Multi-game Quick Resume, player profiles, Activities, the Nuvio fork (a Netrunner media track).

## Rules that carry over

Bug fixes before features in every build; the joint list (Vonn and Gemini) is signed off before a build; anything
that changes the system is reversible and backed up first.
