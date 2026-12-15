# Eternal roadmap: Mark V and beyond

The working Mark V plan. Copied on 14 Dec 2026 from Vonn's Claude Doc "Eternal roadmap: Mark V and beyond"
(<https://claude.ai/artifact/TzNwLkXtkh7pP1jsy9i7Se>, rev 13, dated 13 Dec 2026). **Not signed off yet:** Vonn and Gemini
agree a joint list before anything is built from it. The Doc is the source; when it changes, this copy is refreshed.
It builds on [MARK-V-PLAN.md](MARK-V-PLAN.md) and [MARK-V-PLAN-NOTES.md](MARK-V-PLAN-NOTES.md), which stay as the
history of the first draft.

Where the Doc and the repo differ as of Core 3.5.5, the difference is noted under "Where the repo stands" at the end;
the Doc's text above that section is copied as written.

## Summary

Eternal is finished when someone who has never seen the setup assumes Core shipped this way, and the measured budgets
in this doc hold on every build. Mark IV (Core 3.4.x, closed with 3.4.28 on 10 Dec 2026) made Core look like a
console. Mark V makes it behave like a platform: fast, safe to change, self-healing, with its own signature features.
Mark VI joins the family branches into one experience, and a proposed Mark VII is a finish pass with no new features.

- **Starting point.** This plan builds on the Mark V draft already in the Core repo (docs/eternal/MARK-V-PLAN.md on
  branch m4/3425, dated 10 Dec, not yet signed off) and Gemini's planning notes beside it. It does not replace that
  draft; it adds the polish bar, the measures and the later marks.
- **What is decided vs proposed.** Items Vonn has already decided are stated plainly. Anything marked *(proposal)* is
  mine and waits for his and Gemini's sign-off. No dates or version numbers are invented; 3.5.0 is the number the draft
  gives Mark V's first build.
- **The rule that runs through every mark.** Bug fixes before features in every build, the joint list signed off
  before a build, and anything that changes the system is reversible and backed up first.

Mark V's five milestones run in order behind their gates; Marks VI and VII and forever mode follow once Mark V's core
gates pass.

## The bar: first-party console polish

First-party polish means nothing ever reveals that Core is a Windows PC running Steam with plugins on top. The Core
guide already names the benchmarks; this table turns each into the trait Core must match and the test that proves it.

| Benchmark | Trait to match | Core's test |
| --- | --- | --- |
| Apple (tvOS, the device family) | Restraint, one motion and sound language, setup that feels effortless, devices that hand off | Every animation uses the shared tokens; a rebuilt PC is sign in, restore, play |
| PlayStation 5 | Presentation: hero art, celebrated achievements, Control Center one press away | Game pages identical for Steam and ROMs; achievements land as designed toasts |
| Xbox | Always there, always resumable, accessibility from day one | The guide button works over any game; sleep mid-game wakes back into it |
| Nintendo Switch | Speed and joy: an instant Home, playful sound | Home responds within the press budget below; sound and haptics on every press |
| Steam Deck | Per-game control and one library | Settings per game apply at launch; Steam games and ROMs share every page |

The seven rules of the Core design brief stay the test for every change: no visible plumbing, one design language, one
motion and sound system, a real boot and setup, settings in one place, graceful failure, nothing half-finished.
"Apple-level" is what those rules look like when they hold everywhere at once, measured, on every build, rather than
page by page.

## Quality criteria and budgets

Every criterion becomes a number or a yes/no that the UI Tour or a test can check, so polish is measured instead of
argued. Today's figures come from the 3.4.28 tours (10 Dec 2026); targets marked *(proposal)* are set properly from the
3.5.0 baseline.

| Area | Budget or rule | Today (3.4.28) | How it is checked |
| --- | --- | --- | --- |
| Input and focus | Focus moves on the next frame; lift 120 ms, menus 150 ms, tab marker 160 ms on one easing; Core adds 0 ms of long tasks after a press *(proposal)* | Rules decided; press-to-frame not measured | Tour logs press time to next painted frame on every page |
| Frame pacing | Library scroll: no frame over 33 ms, Core's main-thread time 0 ms/s; with Lossless Scaling on, input latency measured per game and kept within a limit Vonn sets *(proposal)* | p95 8.4 ms, 42 frames over 33 ms, longest 50.1 ms, Core up to 23.2 ms/s | Tour perf records on Library and Home |
| Boot and wake | Power-on to Home and wake to Home under targets set from baseline; boot animation skippable by any button (decided) | Not yet measured; TV answers 7.7 s after power-on | Smoke test timestamps from agent.log |
| No flash, no jump | Nothing shows Steam's look then snaps; nothing moves after first paint unless the player moved it (decided rules) | Rules in force; regressions still found on the TV | Tour compares first-paint and settled captures |
| Focus model | Every control reachable by D-pad, one focus style, B always backs out, no scroll traps (decided) | Steam menu Down-scroll and Quick Access > Notifications fail (BF1, BF3) | Tour focus-walk of every page and overlay |
| Sound and haptics | One quiet UI sound set and a haptic tick per press, plus chimes for system, trophy and mastery, all switchable | Approved, not shipped | Tour checks a sound event fires per press |
| Type and colour | Three text sizes, Rajdhani and Motiva Sans, palette tokens only; colours read true on HDR | Steam's Play reads light over HDR | Pixel probe: Steam Play matches ROM Play crimson |
| Sharpness at 4K | Vector marks inline; no raster under 256 px scaled up | 4K icon pass queued | Tour flags upscaled images |
| Empty, error, loading | Every page has a designed empty state; errors say what happened plus one fix; placeholders near-invisible on the stars | Most done; Media still lacks one (BE1) | Tour fails on raw strings, ids or blank pages |
| Accessibility | Text size, high contrast, reduced motion honoured by every animation, remapping; body text contrast at least 4.5:1 *(proposal)* | Candidates only | Tour run with reduced motion and large text |
| Localization readiness | All UI words in one string table, no words baked into images, layouts survive text 40% longer *(proposal)* | English only, strings spread through code | Pseudo-locale tour run |
| Updates and install | No desktop ever (decided); per-component updates; one-step rollback; updates at night, never mid-game | Rollback exists; full installer about 500 MB | Smoke test of update and rollback each release |
| Resilience | Days clean after a Steam update; a crash lands on a branded recovery screen with one fix; a plugin that crashes twice at start is skipped and named | Not measured; boot-loop guard planned | Steam test lab and Health report |

## Mark V plan

Mark V runs as five milestones in order, each with a gate that must pass before the next starts. The order and gates
come from the repo draft; the items marked *(proposal)* are what the polish bar adds. Gemini's warning stands: the
candidate list holds three Marks' worth of work, so anything not named here waits for Mark VI.

1. **Carry-over, brand and baseline (3.5.0).** Fix what Mark IV left, put the new family in place, and measure.
   - Walkthrough freezing the system in game (BF2) first, then BF1, BF3 and BE1 to BE7, each with a tour check.
   - Move every repo from M2ljay to the M2Eternity org in one transfer, keeping names, with one Core release that
     points updates at the new owner, checked on the TV (decided).
   - Swap every logo use to the final Mark V set in eternal/mark-v-final, old files archived; rename Log Pose to Sunny
     in wordmark and labels (decided).
   - Design guide: orbit tilt from −19.5° to −26.7° and the final marks in the References tab (decided).
   - Measure power-on to Home, wake to Home, Home and Quick Access response, update size, days clean after a Steam
     update, Library long tasks. These become Mark V's targets.
   - Gate: tour and in-game tour pass with no failures, Vonn's TV pass finds nothing on the list, and the baseline
     numbers are recorded.
2. **Foundations.** Make everything after this cheaper and safer.
   - Whole-console backup and restore to the home server, before any system-level change.
   - Steam test lab: the ES-module Steam beta session, so Steam's next frontend change is caught before the TV.
   - Gauntlet Plugin Kit (rows, focus plates, toggles, toasts, a message bus between plugins), lazy plugin loading,
     Gauntlet's own home folder and plugin containment.
   - Per-component updates; rescue helpers fixed at their root; finish the Playhub identity layers 2 to 5 and the
     one-console audit of the desktop app.
   - Host-independent companions *(proposal)*: each companion's logic kept apart from Decky's API behind the Plugin
     Kit, so a future host (for example the Playhub developer's planned all-in-one Gaming Mode app) could replace Steam
     Big Picture and Gauntlet without rewriting the companions. Test that app's alpha when it lands; no change of course
     for Mark V.
   - Polish instruments *(proposal)*: the tour probes from the criteria table (press-to-frame, flash and jump,
     focus-walk, raw-string scan, reduced motion) wired into the automated smoke test on every build.
   - Gate: a restore proven on real hardware, updates ship per component, every plugin draws its rows and focus from
     the kit, and the new probes run on every build.
3. **HDR and sharpness.** Colours read true on the C9 and everything is crisp at 4K.
   - Find why Steam's pages and the in-game overlay draw brighter over HDR and fix the cause.
   - The 4K icon pass: vector marks inline, rasters at 256 px or more.
   - Gate: Steam's Play measures the same crimson as a ROM's Play on the TV, in and out of games.
4. **Signature features.** The things that make Core feel first-party in everyday use.
   - The new notification and toast system, the achievements system (Steam and RetroAchievements, five-tier rarity,
     emulator popups muted, the RA key never leaves The Collector), Core chimes and controller toasts, as specified in
     MARK-V-ACHIEVEMENTS.md.
   - The in-game Controller menu (Control Map).
   - UI sounds and the haptic tick on every press *(proposal: moved here from Mark IV's wave 2 so sound lands with the
     chimes)*.
   - Boot, wake and launch motion using the saved "beaming down" stem glow (decided, eternal/animation). The 3.4.25
     motion set (Wake Bloom, Aincrad Link Start, gold Nova toast, gliding tab marker, download ripple, tab parallax,
     Jarvis halo) has shipped; it gets re-checked against the new marks.
   - Gate *(proposal)*: every new toast and chime appears in a tour capture, and the sound probe passes on every page.
5. **Living room.** The console disappears into the room.
   - Settings per game (display, frame cap, HDR, audio, controller layout) for the RX 9070 XT and the C9.
   - Sleep with a game running and wake straight back into it.
   - Boot into Core as the shell, after backup and restore are proven.
   - Lossless Scaling, built into Core (Vonn, 13 Dec; the details are *(proposals)*): a per-game profile choosing frame
     generation and upscaling, stored with the other per-game settings; on and off from Quick Access > Core and the
     in-game overlay; started and stopped with the game by Core, with Lossless Scaling's own window never shown; its
     state on the performance overlay. First, check what Lossless Scaling lets another program control (profiles,
     hotkeys, auto-scale) and build on that, never on clicks into its window.
   - Gate *(proposal)*: a cold boot and a mid-game sleep and wake each reach a usable screen within the baseline
     targets, with no Windows window seen, and a game with a Lossless Scaling profile launches with it on and closes
     with it off.

**Mark V is done when** gates 1 to 4 have passed and Jarvis calls it against them *(proposal)*. Milestone 5 ships in
Mark V if it is ready; otherwise it opens Mark VI rather than holding Mark V open.

**Held for Mark VI (already agreed in the draft):** multi-game Quick Resume, player profiles, Activities, and the Nuvio
fork as a Netrunner media track.

## Mark VI onward: the arc to done

After Mark V, the remaining work is about the family acting as one, then a finish pass with nothing new. Everything in
this section is a *(proposal)* for Vonn and Gemini to shape; only the items held from the Mark V draft are already
agreed.

### Mark VI: the family hands off

Core stops being a single product and becomes the centre of the Eternal family, the way an Apple device carries on from
another.

- **Core:** player profiles (layout, recents, theme, Steam account switching), Activities on game pages, Capture and
  share to the phone, multi-game Quick Resume only if it can be made safe (anti-cheat games always excluded), Mark IV's
  remaining wave 3 features (Canon Events, Jarvis "what should I play", Steam save backups for games without Steam
  Cloud).
- **Netrunner:** the server side behind the console. Whole-console backups, RomM and media run there quietly; the
  Nuvio fork arrives as its media track, controller-first and in the family look.
- **Jarvis:** one voice across the TV, phone and house: "where did I leave off?", error toasts with Send to Jarvis,
  notices that never interrupt play.
- **Latveria:** the house reacts to what is on screen through Home Assistant (lights for games and films, Canon Event
  colours, sleep mode pausing downloads), always local, never touching locks, garage or alarm.
- **Aincrad:** VR launches from Core already wear Aincrad purple; Mark VI makes the Steam Frame a first-class place to
  play from the same library, with status and resume shown in Core.
- **Sunny:** the on-the-go branch for the AYN Thor and AYN Portal. Saves, progress and the library follow the player
  from couch to handheld and back, in the family look.
- **Gate:** a game started on one device can be found, resumed or backed up from another without touching a desktop or
  a settings file.

### Mark VII: the finish pass

A Mark with no new features, only the polish bar applied to everything that exists, so the last word on Eternal is
quality rather than scope.

- Every criterion in the budgets table met on every page, Steam and plugin pages included.
- Accessibility complete: text size, high contrast, reduced motion, remapping, set once in Core.
- Localization infrastructure in place (string table, no words in images), even if English stays the only language.
- A console-style first run for a rebuilt PC: controller, TV, account, music, home server, restore.
- Independence finished: the upstream plugins Core relies on forked, CSS Loader and SteamGridDB bundled, pinned or
  forked.
- **Gate:** three releases in a row whose tours, in-game tours and TV passes find nothing short of the bar.

### After Mark VII: forever mode

Eternal is a forever project, so "done" means it stays done. Later Marks become steady guard work: the Steam test lab
catches each Steam change before the TV, Windows and driver updates stay on the couch, and any new feature must pass the
polish bar before it ships.

## How a mark is judged done

A mark is done when its gates have passed and Jarvis calls it against its definition of done, saying why and moving
whatever remains to the next mark (decided 3 Dec 2026). Two checks feed that call: the release quality gate on every
build, and the UI Tour review after every install.

### Release quality gate (every build)

A build is published only when all of these are true. CI and the tour enforce the first five; the last three are
people.

- [ ] Plugin suite, typecheck and the C# test projects pass; the bundle copy matches its source.
- [ ] UI Tour and in-game tour report no failures, and every issue reported since the last build has its own tour check.
- [ ] Budgets from the criteria table hold: press-to-frame, Library frame pacing, no flash or jump, focus-walk, no raw
  strings *(proposal: these join the gate once Foundations wires the probes)*.
- [ ] Update and one-step rollback both tested by the smoke test.
- [ ] Version set only in EternalRelease.cs; release notes written; released by the workflow, never by a hand-pushed
  tag.
- [ ] The joint list (Vonn and Gemini) was signed off before the build started.
- [ ] Core and the plugins that changed ship together.
- [ ] Vonn's TV pass covers the release notes' "To check on the TV" list.

### UI Tour review (after every install)

Every tour is a polish review of every page, not only the changed or failed ones (Vonn, 3 Dec). For each capture:

- [ ] Alignment, spacing and cut text; nothing runs under the footer or off the edge.
- [ ] Colour from the palette only; AMOLED black with the starfield; no Steam blue or plugin look showing through.
- [ ] One focus style, one tab marker, every control reachable, B backs out, no scroll trap.
- [ ] Words: plain English, no raw ids, lowercase labels, Decky, Playhub or folder names; "Core" and "Eternal" only.
- [ ] Art: no blank or placeholder tiles, nothing upscaled or soft at 4K; brand marks used sparingly, never the same
  logo twice side by side.
- [ ] Motion: nothing flashes or jumps on open; focus animates only when the player moves it.
- [ ] States: designed empty, loading and error states with one fix.
- [ ] Improvements listed separately from fixes, so Vonn can choose.
- [ ] Compact JPEG zip sent to Vonn for Gemini; findings recorded in the queue; finalised art added to the guide's
  References tab.

## Open questions for Vonn

- [ ] Sign off the Mark V draft's five milestones and their order, with Gemini.
- [ ] May Mark V close after milestone 4, with Living room opening Mark VI if it isn't ready?
- [ ] Approve the proposed budgets now, or wait for the 3.5.0 baseline numbers before setting any target?
- [ ] HDR: which of the options in the queue (BD) should Mark V pursue: leave it, a darker overlay palette only while an
  HDR game runs, or an SDR route for Steam's pages?
- [ ] Boot into Core replaces the Windows shell. Is that the goal, or should Core start first while Explorer stays
  underneath?
- [ ] Sunny: what should the console experience be on the AYN Thor and AYN Portal, given Core itself runs on Windows?
- [ ] Aincrad: launch from Core only, or a full Core experience inside the Steam Frame?
- [ ] Player profiles: is there a second player to design for, or does this drop from Mark VI?
- [ ] Should Mark VII exist as a finish pass with no new features?
- [ ] Localization: English only for good, or build the string table now so another language is cheap later?
- [ ] Lossless Scaling: how much added input latency is acceptable for frame generation, and should a profile ever turn
  on by itself or only when you pick it per game?

## Sources

- Mark V draft and Gemini's notes: docs/eternal/MARK-V-PLAN.md and MARK-V-PLAN-NOTES.md, Eternal-Core branch m4/3425
  (10 Dec 2026).
- Queue sections AE, BE, BF and the 3.4.25 and 3.4.28 release notes, Eternal-Core branch m4/main.
- [Core design guide and change log](https://claude.ai/artifact/Q6w78YYgFnymGnusYfK8dX) and the
  [Eternal family checklist](https://claude.ai/artifact/5RiEvJ8qSkR9cnyYCpHufR).

## Where the repo stands (Core 3.5.5, 14 Dec 2026)

Added in the repo copy only; not part of the Doc. Each line is a place where the Doc and the repo differ.

- **Branch.** Mark V work is on `m5/3501` (3.5.1 to 3.5.5); `m4/3425` and `m4/main` hold the Mark IV history. The
  13 Dec note to retire the desktop app is withdrawn: the desktop app stays (Vonn, 14 Dec).
- **Repository move.** Not one transfer: the move goes by M2ETERNITY-MOVE.md. The bridge release that accepts both
  owners shipped in 3.5.0 (`EternalRelease.UpdateRepositories`); no repository has moved yet; Eternal-Assemble goes
  first, then the rest, then the switch release.
- **Logos.** The final Mark V set lives in `docs/eternal/brand/marks/` (masters) and `brand/icons/`, generated by
  `tools/gen-core-marks.mjs`; Mark IV art is in `brand/archive/mark-iv/`. No `eternal/mark-v-final` or
  `eternal/animation` branch exists in Eternal-Core (they may be in another repository).
- **Tilt.** The locked trace spec is −26.76° (`core-reference-trace-spec.md`); the orb ring keeps −19.5°.
- **"Today" figures are 3.4.28's.** From the 3.5.5 tours: Library p95 8.4 ms, 39 frames over 33 ms, longest 58.3 ms,
  Core up to 12.2 ms/s; boot to Home 14.4 s (agent hand-off 12.5 s); Home 208 ms; Quick Access 1 ms; load: ready in
  325 ms, first 10 s Core 234 ms/s. Power-on to boot frame, update size and days clean are not measured yet.
- **Focus model.** BF1 and BF3 are fixed: 3.5.5's tours pass the Steam menu walk in and out of games, and 3.5.4 removed
  Notifications' Clear all so Steam's own list scrolls.
- **Sound and haptics.** Shipped: chimes in 3.5.1, the UI sound set and the haptic tick in 3.5.5 (Settings > Sound >
  UI sounds).
- **Sharpness.** The 4K icon pass shipped in 3.5.2; Warp's high-resolution icons in 3.5.2.
- **Empty states.** Media's empty state is drawn as of 3.5.5 (no mediaEmpty finding in that tour). Plain-English error
  toasts with Ask Jarvis shipped in 3.5.5 (the Doc places "error toasts with Send to Jarvis" in Mark VI).
- **Localization.** Not English only: Core's UI ships in 12 languages, with word tables per module and
  `LocalizationResource.Tests`; there is no single string table.
- **Updates.** Per-component updates are built (3.5.1) and switched off until TV checks 8–9; the switch is in Settings >
  Core > Updates (3.5.5). The after-update smoke test with Undo shipped in 3.5.5; night-time updates already exist
  (`update-night.json`).
- **Resilience.** The boot-loop guard and plugin containment are designed (GAUNTLET-CONTAINMENT.md), not built.
- **Milestone 1.** The tour half of the gate is met: 3.5.5's UI tour and in-game tour both had zero failures. Vonn's TV
  pass is still to come. The baseline line exists in the tour.
- **Milestone 2.**
  - Backup and restore: built (3.5.1), with Test restore (3.5.5); a real restore is not proven yet.
  - Steam test lab: built as the Steam beta check (re-checks after each Steam update, 3.5.5), not as an ES-module beta
    session.
  - Plugin kit: v1 (3.5.1) and v2 with the message bus and `whenOpened` (3.5.5); Forge, Assemble and Awesome Mix's title
    use it, The Collector and Armory do not yet. Gauntlet's home folder and containment: design only.
  - Lazy loading: Core defers its own start-up work (3.5.2); companion lazy loading is available through kit v2.
  - Playhub identity layers 2–5 and the desktop-app audit: not started.
  - Polish instruments: the baseline, load cost, Library top costs, focus walks and Steam menu walk run in the tour;
    press-to-frame, flash-and-jump and the pseudo-locale run do not exist yet.
- **Milestone 3.** The 4K icon pass is done; HDR brightness is not started.
- **Milestone 4.** Shipped 3.5.1–3.5.4: toasts, rarity, chimes, controller toasts, RetroAchievements toasts with the
  emulators muted, the Control Map, rarity on game pages and Library > Completed, and PS3/PS4/Xbox 360 trophies
  (3.5.4). Auto-screenshot is stored only (Steam has no in-game screenshot call). The "beaming down" stem-glow motion is
  not built.
- **Milestone 5.** Shipped in 3.5.3: settings per game, sleep with a game running, and Boot into Core as a switch that
  keeps Explorer as the shell (the open question on replacing the shell stands). Lossless Scaling is already integrated
  (3.5.4 Core game settings): per-game profile in Lossless Scaling's Settings.xml, started and stopped with the game
  through Lossless.dll or AutoScale, backup before every write. Not built: its state on the performance overlay, an
  in-game overlay toggle, the per-game input latency measure, and a proof that its window never shows.
- **Beyond the Doc, already shipped:** Core's performance overlay (3.5.3), Quick switch and Players (3.5.3), Core game
  settings with AMD and OptiScaler (3.5.4), the Home tab for Home Assistant (3.5.4), Search everything (3.5.5).
- **Doc corrections.** The differences above were laid in the Doc as suggestions on 14 Dec for Vonn and Gemini to
  accept or reject.
- **Release gate.** Vonn told Jarvis on 13 Dec not to wait for Gemini's sign-off before builds; the Doc's "joint list
  signed off before a build" line describes the intended process, not current practice.

- **3.5.7 foundations (branch `m5/3507-found`).**
  - Small updates: `core-plugin-<version>.zip` slimmed from about 100 MB to about 4.6 MB (schema 2, carried files;
    UPDATES.md "3.5.7: a slimmer package"). Still switched off until TV checks 8 and 9.
  - Identity layers: Core's plugin storage keys moved (copy-only, fallback read for one release); every other layer
    stays, each with its reason (REBRAND.md "Phase 2, layers 2 to 7"). The desktop-app audit is not started.
  - Independence: CSS Loader bundled and pinned, SteamGridDB pinned (plugin and API v2) in Core's store
    (ARCHITECTURE-NOTES.md "Pinned third-party plugins"). Forking Weather waits for a repository Vonn creates; Core has
    not needed the Weather plugin at run time since 3.4.6.
  - Baseline: the tour's Baseline line now reports power-on to boot frame (the firmware's FwPOSTTime plus Windows' start
    to the agent's boot frame; Fast Startup is named, not counted), update size (the full installer on disk) and days
    clean after a Steam update (since the Steam beta check last passed). No figures yet: the next tour on the TV
    records them.
  - Resilience: Core's own pages and Quick Access tabs land on Core's recovery screen (one sentence, one fix: open it
    again, or Home if it stops again within 10 s) instead of Steam's raw error page. Not built: the boot-loop guard and
    a plugin skipped after two crashes at start (Gauntlet, GAUNTLET-CONTAINMENT.md), and a recovery screen for the
    agent or the desktop app.
  - Lean repo: the safe part only. Eight "On this day" snapshots (about 25 MB) moved to `docs/eternal/archive/repo-leftovers/`
    and `.gitignore` widened; what needs a decision is listed there (the 2 GB `src/assets/history` working set,
    ChainFreeEngine, the upstream installer zips, one solution for about 130 projects).
  - Not Mark V in this plan: Nuvio artwork (Nuvio's tile and page already draw Core's designed no-art state), the
    controller test and the Lights Out webhook are in MARK-V-PLAN.md's "also on the books", not in the five milestones,
    and ROADMAP.md holds everything not named for Mark VI; each needs Vonn's call first.
