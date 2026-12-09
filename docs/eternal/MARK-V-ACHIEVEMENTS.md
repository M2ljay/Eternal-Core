# Mark V: the new achievements system

Decided by Vonn on 9 Dec 2026 (16:53): the new achievements system is built in Mark V, not Mark IV. Mark IV finishes by
clearing as many bugs as possible. This file keeps every note Gemini gave for the system, verbatim, so nothing is lost.

## What belongs to the system

- RetroAchievements unlocks as Core's own toasts, with the emulators' popups and chimes muted (queue AT3, AT4).
- The five-tier rarity ladder on toasts, Home > Achievements, the game page's achievements (Steam and ROM alike) and
  Library > Completed (queue AX6).
- Achievement toast design: trophy, rarity kicker, hardcore gold, mastery celebration, chimes (queue AU3, AU6).
- "Auto-screenshot on Rare & Mastery unlocks" (queue AX5).

## Rules that still apply

- The RetroAchievements Web API key never leaves The Collector: the polling runs inside The Collector, which publishes
  unlock events (no key) through its achievements bridge; Core renders them (Collector CLAUDE.md invariant).
- Emulator config writes take the backup leg (copy first, refuse while the emulator runs); tracking and hardcore are
  never changed.
- Rarity for RetroAchievements comes from RA's own unlock percentages, read by The Collector.

## Gemini's notes, verbatim

### 1. Emulator and RetroAchievements notifications (sent 9 Dec 02:27)

2. Core-Native Emulator & RetroAchievements Notifications
Move achievement popups out of the emulators and into Core's own OLED toast layer so every retro game looks and sounds native to Eternal Core:
 * Mute emulator built-in RA OSDs (keep tracking active): On ROM launch (or via Core's emulator config sync), suppress native RA popups and chimes without disabling achievement login/tracking:
   * RetroArch (retroarch.cfg): set cheevos_visibility_unlock = "false", cheevos_visibility_mastery = "false", cheevos_visibility_lboard_start = "false", cheevos_visibility_lboard_submit = "false", cheevos_visibility_lboard_cancel = "false", cheevos_visibility_lboard_trackers = "false", cheevos_visibility_progress_tracker = "false", cheevos_visibility_account = "false", cheevos_unlock_sound_enable = "false".
   * PCSX2 & DuckStation (PCSX2.ini / settings.ini): under [Achievements], set Notifications = false and SoundEffects = false (leave Enabled = true and ChallengeMode untouched).
   * Dolphin (RetroAchievements.ini): set ShowAchievementNotifications = False (or equivalent OSD flag) while keeping RA enabled.
 * Dual-path unlock detector in Core's Windows agent:
   * Instant path (log tailing): While a ROM session is active, tail the running emulator's live log (PCSX2, DuckStation, RetroArch) for rcheevos unlock and mastery lines and immediately emit an achievement event to Core.
   * Universal fallback (RA API poll): Poll RetroAchievements API_GetUserRecentAchievements every 5–8 seconds during an active ROM session using The Collector's existing RA credentials, deduplicating by achievement ID against the log-tail path so every emulator (including Dolphin/PPSSPP) is guaranteed coverage even if log formats shift.
 * Core OLED toast rendering:
   * Render on Core's top-right overlay toast layer over the #000000 glass pill with badge art, achievement title, description, point value, and Core's chime.
   * Apply Hardcore gold trim (#F5C451) for Hardcore unlocks, and fire Core's 100% Gold Nova celebration banner when a game reaches mastery.
 * Phase 2 (optional follow-up once RA toasts are solid): Mute RetroArch's generic OSD text (video_font_enable = "false") and route save-state, load-state, and fast-forward status toasts through Core via RetroArch's UDP network command interface.

### 2. Notification and toast polish (sent 9 Dec 04:10)

3.4.28 Notification & Toast Polish Spec (For Claude)
 * Compact toast width: Switch from the wide fixed slab to a content-hugging pill (min-width: 270 px, max-width: 420 px) over the same #0B0D11 OLED glass card with 3 px left accent bar.
 * Add centered placements: Add Bottom center and Top center to Where they appear alongside the four corners, using vertical slide-in/out transitions and automatically re-centering within the unobstructed viewport when the QAM drawer is open.
 * Semantic accents & bespoke vector icons:
   * Core / System: Crimson #E0314A left bar + segmented crimson Core arc-reactor SVG icon.
   * Download Complete: Crimson #E0314A left bar + ringed downward-chevron SVG icon (or game art thumbnail when available).
   * Steam Achievement: Crimson #E0314A left bar + trophy SVG + rarity % kicker.
   * RetroAchievement (Hardcore): Gold #F5C451 left bar + gold trophy SVG + HARDCORE badge + points kicker.
   * 100% Gold Nova Mastery: Gold #F5C451 border/glow + subtle shimmer sweep + 4-point Gold Nova starburst SVG.
   * Jarvis / Smart Home: Cyan #39D0FF left bar + 5-bar cyan voice-core SVG.
 * QAM Notifications cleanup: Unify unread dots to match the toast's semantic accent (removing the stray Steam green dot on Download Complete) and sync the top unread badge count to the actual unread item count.
 * Notifications Settings slider rhythm: Move the 5 s duration readout inline to the top-right of each slider label (matching Microphone volume  100% on Voice) and tighten the vertical row spacing so the page reads cleanly without pushing rows off-screen.
 * Custom Core chimes (if scope allows in 3.4.28, otherwise Mark V): Distinct subtle UI chime for system/downloads, harmonic trophy chime for achievements, and a richer chord for 100% Gold Nova mastery.

### 3. 3.4.27 audit: toasts, controllers and the rarity system (sent 9 Dec 16:50)

### 2. Notifications & Toast Overhaul (3.4.28 Compact Spec)
- **Compact Toast Pill:** `max-width: 420 px`, `12 px` radius, dark frosted obsidian (`rgba(11,13,18,0.94)`), `1 px rgba(255,255,255,0.12)` border, `4 px` inset left semantic bar. Default placement Bottom Center (with Xbox-style 2-stage kinetic bloom) and Top Center supported.
- **Standardized 2.5D Icon System:**
  - **System / Core (`#E0314A`):** Use the official `CORE_EMBLEM_SVG` from `coreMarkArt.ts` (platinum bezel, 3+3 crimson reactor blades, white-hot core, orbit, crimson world).
  - **Download Complete (`#E0314A`):** Show the game's square cover art with a bottom-right crimson check badge; use a 2.5D beveled platinum ring + crimson chevron/tray fallback for system/plugin downloads.
  - **Jarvis (`#39D0FF`):** 2.5D lit 5-bar cyan voice core with subtle outer bloom and entry pulse.
  - **Volume OSD:** Replace the OS speaker emoji with a 2.5D metallic platinum speaker + 3 dynamic crimson sound-wave arcs (0% = muted slash, 1–35% = 1 arc, 36–70% = 2 arcs, 71–100% = 3 arcs).
- **Controller Connected / Disconnected (8 Cutout PNGs Attached):**
  - Bundle the 8 transparent `112×112` cutout PNGs from `core-3428-controller-cutouts.zip`: `dualsense.png` (Spider-Man 2), `xbox.png` (Starfield), `steam.png` (Steam Controller), `pro3.png` (8BitDo Pro 3), `n64.png` (8BitDo 64), `gamecube.png` (Spice Orange), `wiimote.png` (LEGO Wii Remote), `arcade.png` (8BitDo Leverless Arcade).
  - **Connected:** Core Crimson (`#E0314A`) left bar, full-color cutout, 3 lines (`CONTROLLER CONNECTED` / controller name / `Player 1 · 84% battery`).
  - **Disconnected:** Exact same 3-line footprint and width as Connected—no extra `PLAYER 1` badge pill. Cool offline slate (`#CBD5E1`) left bar, dimmed grayscale cutout with diagonal slash, 3 lines (`CONTROLLER DISCONNECTED` / controller name / `Player 1 · Reconnect`). Auto-clears on reconnect.
- **Settings & QAM Sync:** Keep QAM notification unread dots and badge counts synced; use inline right-aligned duration values on Settings sliders and add the PS5-style `Auto-screenshot on Rare & Mastery unlocks` toggle. Keep the RetroAchievements API key strictly inside The Collector.

### 3. Unified 5-Tier Achievement Rarity System (Toasts + All 3 Core Pages)
Apply one rarity ladder across **Toasts**, **Home › Achievements**, **Game Page › Achievements** (Steam & Collector ROM parity), and **Library › Completed**:
1. **Progress (`#CBD5E1` Platinum Silver):** 2.5D circular silver progress ring (`60%`) + `2 px` bottom progress bar.
2. **Standard (`#E0314A` Core Crimson, >25%):** Crimson left bar + 2.5D faceted crimson crest (or game achievement art in crimson frame).
3. **Rare (`#F5C451` Trophy Gold, 5–25%):** Gold left bar + `RARE` pill + 2.5D sculpted gold chalice emblem.
4. **Ultra Rare (Crimson→Gold Fusion, <5%):** Clean dark Option B surface (NO filled-in animated background box), vertical `#E0314A → #F5C451` left bar, crisp `1 px` crimson-to-gold hairline border, `✦ ULTRA RARE` pill, and 2.5D dual-forged crowned star emblem.
5. **100% Complete / Mastery (Infinity Stone Snap):** Animated 6-stone rainbow prism bar & `1 px` hairline border (`#38BDF8`, `#B44CFF`, `#E0314A`, `#FF8A1F`, `#F5C451`, `#34D399`), 2.5D platinum ring with 6 faceted gems + white-gold snap flare, `✦ MASTERED` pill.

- **Home › Achievements:** Migrate off `#1A1D21` slabs to Option B (floating on the starfield, `10 px` Kinetic Dock covers in `Closest to 100%` with graduated progress fills, `Recent Unlocks` carrying the 5-tier borders/bars/emblems + source/rarity filters).
- **Game Page › Achievements:** Identical Steam & Collector ROM layout—top Mastery progress header with tier breakdown counts, `In Progress` silver-ring rows, and Option B wide rows (`#4B545D` focus plate + left accent bar on focus, transparent at rest).
- **Library › Completed:** Active tab Trophy Gold `#F5C451` icon + short crimson underline; 6-across portrait covers crowned with the 2.5D 6-gem Mastery crest and `3 px` bottom Infinity rainbow bar.


### Controller images

The eight 112x112 cutouts (dualsense, xbox, steam, pro3, n64, gamecube, wiimote, arcade) came as
core-3428-controller-cutouts.zip. They are product photos, so they are not committed here; the copy is kept outside the
repository (see queue AX4 for how Core would read them from the PC).

## Also queued for Mark V (Gemini, sent by Vonn 9 Dec 18:42, verbatim)

- In-game Controller Menu (Refined Option B · Control Map): plain #000000 overlay (zero starfield), compact 40×40 controller cutout + layout/P1/battery in the header, main two-thirds as a 3-column controller-aware Button → Action Control Map (Face & Action, Shoulders & Triggers, Shortcuts & Extra) with crimson keycaps/borders on remapped bindings, and a lean Quick Controls sidebar (Layout Preset cycle, P1/P2 swap, Rumble/Gyro toggles, Ping Rumble, Edit Bindings).
- 4K Icon Polish / Upscale Pass: swap in the 256×256 HD controller cutout pack (`core-3428-controller-cutouts-hd.zip`) and audit all Core UI icons so vector marks render as crisp inline SVGs and any raster assets are at least 256×256 for 4K OLED clarity.

Notes: this replaces the controller layout card (queue BA7/BC7, moved to Mark V on 9 Dec). The HD pack (8 x 256x256
RGBA, same names) is kept outside the repository at /home/claude/work/cutouts3428-hd/ with the 112 px set; they are
product photos, so the open question in queue AX4 (read them from the PC, never commit or ship them) still stands.
