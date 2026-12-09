# 3.4.27 build brief (9 Dec)

Items: queue sections AS (3.4.26 tour review), AT (AT1) and AV (Vonn's TV pass; joint list with Gemini) in `QUEUE-3.4.15.md`.
Common rules: `AGENT-BRIEF.md` (incl. its addendum). AT3 (RetroAchievements toasts) and AU are 3.4.28, not here.

| Agent | Branch / worktree | Items | Main files |
|---|---|---|---|
| core | `m4/3427-core` in `/home/claude/wt/core` | AS1, AS2, AS3+AV7, AS5, AS7, AS8, AS12, AS13, AV6, AV8 | coreUiStyles, coreAvatarRing, Home Apps, Library, game page, Downloads wording |
| qam | `m4/3427-qam` in `/home/claude/wt/qam` | AV1, AV2, AV11 | Core Quick Access panel, power menu, agent TV service (C#) |
| capture | `m4/3427-capture` in `/home/claude/wt/capture` | AS4, AS6, AS9, AV9, AV10 + tour checks for AS1/AS2 | coreUiTour, coreUiChecks, coreUiSnapshot, Media/Downloads under the Steam menu, downloads bridge |
| mix | `eternal/3427` in `/home/claude/eternal-mix` | AS11, AV3, AV4 (supersedes AT2), AV5 | Mix tabs, podcasts, Now Playing controls, Mix Quick Access |

Each Core agent puts its checks in its own aggregator (`checks3427Core`, `checks3427Qam`, `checks3427Capture`) and
its CSS in its own injected sheet where it can, so the shared files take one wiring line each.

## Evidence

- Tour `ui-tour-3.4.26-20261209-020347`: jpgs and `index.json` in `/home/claude/work/tour3426/a/`; per-page DOM JSON
  (01-home, 04-home-apps, 17-library-retro, 20-library-filters, 23-game-steam, 31-game-rom, 40-downloads,
  73-plugin-mix-now-playing, 78-steam-menu, 83-qam-notifications) in
  `/mnt/user-data/uploads/diagnostics/ui-tour-3.4.26-20261209-020347/`.
- In-game: `/mnt/user-data/uploads/diagnostics/core-ui-snapshot-ingame-20261209-0158{26,47}.{json,png}`; the JSON
  holds only the main window's documents (AS6).
- agent.log: `/mnt/user-data/uploads/GamingMode/agent.log` (do not read or copy `xbox-shell-token` or
  `tv-pairing.json`; none are in this folder).

## Root causes already found (verify, then fix)

- AS1: `when()` in the avatar-ring block of `coreUiStyles.ts` (~line 2600) wraps the state in `:where()`, so its
  specificity falls below the base `display:none` rule; both are !important. Put the state attribute on the root
  selector instead (`html[data-core-ui][data-core-dl] ...`); same for data-core-dl-icon, -paused, listening, battery.
  01-home.json: the arc svg is in `.avatarHolder` with computed display none while html has data-core-dl.
- AS2: 23-game-steam.json, the Play node at (38,664) has `img: radial-gradient + linear-gradient`; ROM Play has none.
  Add `background-image: none` (rest and focus) in game-play-opaque-3424; pixels measured #FF567D vs #E0314A.

## Launch prompt

"Read docs/eternal/AGENT-BRIEF.md and docs/eternal/BRIEF-3.4.27.md first. Your items: <items>, read in full in
QUEUE-3.4.15.md (AS, AT). Work in <worktree> on <branch>. Tests in tests/core3427-<area>.test.mjs. For each fix,
state which snapshot node it matches. Run the full plugin suite (node --test tests/*.test.mjs) and tsc --noEmit
before reporting. Commit on your branch with the session trailers; do not push, do not bump the version. When done,
report back and wait for shutdown. Do NOT pick up other tasks from the task list."

## After the agents

Merge core, then capture, into `m4/3425`; rebuild the shipped bundle; bump `EternalRelease.cs` to 3.4.27; release
notes; release Core and Mix together (standing approval once checks pass). Then Vonn: install, UI Tour, and open the
in-game Steam menu and Quick Access once so the new snapshot records them (feeds 3.4.28).
