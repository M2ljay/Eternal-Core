# 3.4.25 build brief (prepared 8 Dec; launch only on Vonn's go)

Items: queue sections AG (signed-off joint list), AH (prep additions), AI (Awesome Mix Uploads) and AJ (Mix Now Playing) in `QUEUE-3.4.15.md`. Common rules for every
agent: `AGENT-BRIEF.md` (incl. its addendum). This file adds the split, the evidence and the launch prompts.

## Why these agents

3.4.24 had four parallel Core agents plus a plugin agent and every merge conflicted in the same four files
(`coreUiChecks.ts`, `coreUiStyles.ts`, `CoreUiTourPanel.tsx`, `coreUiTour.ts`). This list is smaller and its items
group by file, so three agents cover Core and the plugin fixes. Awesome Mix's Uploads feature (AI) is big enough for its own agent; it
works only in the Mix repo, so it adds no merge work:

| Agent | Branch / worktree | Items | Main files |
|---|---|---|---|
| core | `m4/3425-core` in `/home/claude/wt/core` | AF2, AF3, AF4, AF5, AF7, AH4 | coreUiStyles, game page, Settings, Library mark writer |
| motion | `m4/3425-motion` in `/home/claude/wt/motion` | AE1-AE7 | new `coreMotion3425.ts`, Warp, toasts, Jarvis, tab marker |
| plugins | `eternal/3425` in each plugin repo | AF1, AF6, Forge QAM boxes, AH1 brand sources | Collector, Assemble, Forge, `docs/eternal/brand` |
| mix | `eternal/3425` in eternal-mix | Mix podcast art (P1), AI1-AI7 Uploads + Liked Uploads, AJ1-AJ4 Now Playing | ytmusic_service.py, mix_backend.py, youtubeMusic.tsx |

The motion agent puts its CSS in its own injected sheet (`core-motion-3425`) and its tour checks in its own aggregator,
so the only shared file it touches is the one line wiring the sheet in; that removes most merge work.

## Evidence

- Tour: `ui-tour-3.4.24-20261208-041503` from `C:\Users\M2lJa\AppData\Roaming\GamingMode\diagnostics\`, copied once to
  `/home/claude/work/tour3424/` (jpgs, `index.json`; per-page DOM JSON for the items in `json/`). Per-item pointers in `/home/claude/work/tour3424/ITEMS.md`.
- Installed plugin versions at the tour: Collector 0.34.10, Forge 1.22.6, Mix 1.4.2, Assemble 1.1.7 (match the
  release branches cloned here).

## Environment (this session)

- Clones: `/home/claude/eternal-core` (m4/3425, CRLF), `eternal-collector`, `eternal-mix`, `eternal-assemble`,
  `eternal-forge` (eternal/release-1), dependencies installed. About 60 GB free: keep bin/obj between runs.
- `node --test tests/*.test.mjs` passes 2431/2431 on the CRLF checkout (no known failures any more).
- A fresh rollup build differs from the shipped copy only by CR inside template strings: compare with CR stripped.

## Launch prompts

Each prompt: "Read docs/eternal/AGENT-BRIEF.md and docs/eternal/BRIEF-3.4.25.md first. Your items: <items>, read in
full in QUEUE-3.4.15.md (AF, AE, AG, AH). Evidence: <pages from ITEMS.md>. Work in <worktree> on <branch>. Tests in
tests/core3425-<area>.test.mjs, tour checks in checks3425<Area>. For each fix, state which snapshot node it matches.
When done, report back and wait for shutdown. Do NOT pick up other tasks from the task list."

- core: also "AF7: measure before and after with the tour's Library scroll numbers (Core ms/s at peak, now up to
  321); mark once per element (WeakSet or data attribute), never per scroll tick."
- motion: also "Transform and opacity only, no layout reads in animation frames, nothing on page or tab load (X12);
  AE4 and AE6 run during Library navigation, so prove they add no long tasks (perf A/B step)."
- plugins: also "Each plugin: bump its own version, changelog, its repo's tests and checks (Collector: mise run gate or
  its CI battery). AF1: no `:has()` in any injected sheet; mark the
  elements instead, as Core did in 3.4.24."

- mix: also "Mix 1.5.0: bump package.json, CHANGELOG_1.5.0.md; npm run build, npm test, npm run check:python,
  validate-steam-bundle; new Python modules go into runtime_names, package-win.ps1 and check:python."

## After the agents

Merge core, then motion, into `m4/3425` (union on conflicts, typecheck, full suite), rebuild the shipped bundle, bump
`EternalRelease.cs` to 3.4.25, release notes, release Core and the four plugins together (standing approval once
checks pass). Then Vonn: leave the PC idle 5 minutes, install, run the UI Tour and the in-game pass (Quick Access >
Core > System > Run in-game pass) for AF8.
