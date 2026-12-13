# Core 3.5.1 brief (Mark V, one combined build)

Vonn, 13 Dec 2026: "We can merge all of this into the next build", and his picks for it are achievements and
toasts, plus foundations. 3.5.1 is therefore one build carrying four streams, released together after the usual UI
Tour and an in-game tour on the TV. Branch: `m5/3501` (the fixes are already on it); each stream works on its own
branch from it and merges back.

## Stream 0: fixes (done on m5/3501)

Notifications scroll with the controller, Media's page plate, the Apps row, and three false tour warnings.

## Stream A: toasts and achievements (`m5/3501-toasts`)

Spec: `MARK-V-ACHIEVEMENTS.md` (Gemini, verbatim). In order:

1. **One toast system.** A compact pill (270-420 px, 12 px radius, `rgba(11,13,18,0.94)`, 1 px `rgba(255,255,255,0.12)`
   border, 4 px inset semantic left bar). Placements: the four corners plus Top center and Bottom center (the default),
   re-centred when Quick Access is open. Kinds and accents: Core/system and downloads crimson, Jarvis cyan, Steam
   achievement crimson with a rarity kicker, RetroAchievements hardcore gold `#F5C451` with a HARDCORE badge and points,
   mastery as the Infinity rainbow. Icons use Core's marks (Mark V micro orb for Core).
2. **The five-tier rarity ladder**, one function shared everywhere: Progress (silver ring), Standard (>25 %), Rare
   (5-25 %, gold), Ultra Rare (<5 %, crimson-to-gold), Mastered (rainbow). Applied to toasts, Home > Achievements, the
   game page's achievements (Steam and ROM alike) and Library > Completed.
3. **RetroAchievements unlocks as Core toasts.** The Collector already polls RA with the key, which never leaves it;
   Core subscribes to its achievements bridge (`window.__eternalCollectorAchievements`, no key) and shows the toast.
   Muting the emulators' own popups and chimes is a config write in The Collector (backup leg, refused while the
   emulator runs, tracking and hardcore never touched): RetroArch `cheevos_visibility_*` and
   `cheevos_unlock_sound_enable`, PCSX2 and DuckStation `[Achievements] Notifications/SoundEffects`, Dolphin
   `ShowAchievementNotifications`.
4. **Controller connected and disconnected toasts.** Same footprint for both; disconnected in slate `#CBD5E1` with a
   dimmed image. Controller images are product photos: Core reads them from
   `%APPDATA%\GamingMode\controllers\<name>.png` on the PC and falls back to a drawn glyph; they are never committed or
   shipped.
5. **Chimes:** a subtle system chime, a harmonic trophy chime, a richer mastery chord, through Core's existing sound
   system. **Settings > Notifications:** inline duration values, tighter rows, and "Auto-screenshot on Rare and Mastery
   unlocks".

## Stream B: foundations (`m5/3501-foundations`)

1. **Whole-console backup and restore.** One backup of Core's data, Steam's shortcuts, controller configs and
   collections, Decky and plugin settings, emulator configs and saves, to a destination chosen in Settings (a folder or
   a network share, such as the home server). Versioned, never overwriting the last good one; restore asks first and
   stops Steam and the agent cleanly. Credentials are never read or copied (`xbox-shell-token`, `tv-pairing.json`,
   Decky settings files that hold secrets, Discord data).
2. **Smaller updates.** Core can update its Decky plugin and screensaver payload on their own, from the release's own
   assets, verified by SHA-256, without the full installer; the full installer remains the path for the app and agent.
3. **Plugin kit, first part.** One typed kit inside Core's plugin (rows, focus plates, toggles, toasts) that the
   companion plugins can call through a versioned `window.__eternalKit`, so their rows and toasts look like Core's. Core
   adopts it itself; each companion's adoption follows in its own repository.

## Stream C: in-game fixes (`m5/3501-ingame`)

Walkthrough freezing the system (first), Controller settings focus, the divider lines, the Steam menu beside Jarvis.
Each needs evidence from an in-game tour; work from the 3.4.28 in-game evidence, and add a tour check for each so the
next in-game tour proves it.

## Rules for every stream

The Core guide's design brief (Option B surfaces, crimson `#E0314A`, `#4B545D` focus plate, no Steam blue, no gold
word in source, no `:has()` or `[class*=]` in injected CSS); version only in `EternalRelease.cs`; CRLF and BOM kept;
docs and release notes updated with the code; tests for every change; no credentials read or logged.
