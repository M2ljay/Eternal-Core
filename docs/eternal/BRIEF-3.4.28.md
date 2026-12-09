# 3.4.28 build brief (9 Dec): the last Mark IV build

Bug fixes only (Vonn, 9 Dec 16:58). Nothing new: notifications, achievements and the controller layout card are Mark V
(`MARK-V-ACHIEVEMENTS.md`, queue AY, AZ, BD). Items: queue sections AW, AX1, AZ1, BA, BB, BC, BD in `QUEUE-3.4.15.md`.
Common rules: `AGENT-BRIEF.md` (incl. its addendum).

| Agent | Branch / worktree | Items |
|---|---|---|
| pages | `m4/3428-pages` in `/home/claude/wt/pages` | AW1, AW2, AW3, AW4, AW6, AZ1, BA3/BC5 |
| perf | `m4/3428-perf` in `/home/claude/wt/perf` | AW7/AX1, AW5, BB5, BA8 |
| ingame | `m4/3428-ingame` in `/home/claude/wt/ingame` | BA4/BB1/BB2/BC2, BA5/BC4, BA6/BC1/BC3, BB3 |
| mix | `eternal/3428` in `/home/claude/eternal-mix` | BA1/BC6, BA2/BC6 (Mix 1.6.2) |

Each Core agent keeps its CSS in its own injected sheet or builder module and its tour checks in its own aggregator
(`checks3428Pages`, `checks3428Perf`, `checks3428InGame`), one wiring line in the shared files.

## Evidence

- Tour `ui-tour-3.4.27-20261209-161323`: jpgs and `index.json` in `/home/claude/work/tour3427/a/`; per-page JSON
  (17-library-retro, 39-media-steam-menu, 51-settings-core-controller-2) in
  `/mnt/user-data/uploads/diagnostics/ui-tour-3.4.27-20261209-161323/`. Media had no JSON (fallback page; 38-media.jpg
  shows one #4B545D plate over the page with a crimson line at its foot).
- In-game: `/home/claude/work/ingame3427/` (in-game tour 173535: index.json, 03-06 json/png; snapshots
  core-ui-snapshot-ingame-20261209-173604/173606.json with `overlayDocuments`: the overlay's MainMenu_* and
  QuickAccess_* trees, matched rules, unmatched classes).
- Vonn's TV videos as contact sheets: `/home/claude/work/feedback-3427/*-sheet.jpg` (9079/9080 game page Right press,
  9081 Mix Quick Access, 9084 in-game Steam menu, 9088/9090 in-game Quick Access). Originals in /mnt/user-data/uploads/.

## Launch prompt

"Read docs/eternal/AGENT-BRIEF.md and docs/eternal/BRIEF-3.4.28.md first. Your items: <items>, in full in
QUEUE-3.4.15.md. Work in <worktree> on <branch>. Tests in tests/core3428-<area>.test.mjs. Measure before and after
where the item is visual or perf (pixels on the tour PNG/JPG, the tour's perf records). Run the full plugin suite and
tsc before reporting. Commit with the session trailers; do not push, do not bump the version. When done, report back
and wait for shutdown. Do NOT pick up other tasks from the task list."

## After the agents

Merge pages, perf, ingame into `m4/3425` (union on conflicts; watch coreUi.ts, coreUiChecks.ts, coreUiStyles.ts and
tests/coreUi.test.mjs's loader map), full suite, rebuild the bundle into
`Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/dist/index.js`, EternalRelease.Tests, CoreStreamMode.Tests and
MarkIII.Tests if C# changed (and any test project that links a changed agent file), bump to 3.4.28, release notes,
release Core and Mix 1.6.2.
