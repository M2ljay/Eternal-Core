# Mark V plan (draft, 10 Dec 2026)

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

## Held for Mark VI

Multi-game Quick Resume, player profiles, Activities, the Nuvio fork (a Netrunner media track).

## Rules that carry over

Bug fixes before features in every build; the joint list (Vonn and Gemini) is signed off before a build; anything
that changes the system is reversible and backed up first.
