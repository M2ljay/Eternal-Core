# Core handoff (start of a new session)

Written 2026-12-08 after Core 3.4.24. Read this, then `CLAUDE.md`, `docs/eternal/AGENT-BRIEF.md` and the last
sections of `docs/eternal/QUEUE-3.4.15.md` (AF, AG). The decisions record is the Core guide doc:
https://claude.ai/artifact/Q6w78YYgFnymGnusYfK8dX (decisions list at the end of its main tab).

## Where things stand

- Released: Core 3.4.24, The Collector 0.34.10, Awesome Mix 1.4.2, Assemble 1.1.7, Forge 1.22.6 (all installed on the TV).
- 3.4.24 tour: Library stutter solved (p95 8.4-8.5 ms, long tasks are Steam's own). Remaining items: queue AF1-AF8.
- Next build is 3.4.25, from the signed-off joint list (queue AG): AF1-AF7, Forge QAM boxes, Mix podcast art, and the
  motion polish AE1-AE7. **Vonn said "wait" at 10:16 before it started: confirm with him before building.**
- Not yet verified on the TV: Warp through launch checks, the 56 px in-game rail, Walkthrough under Guides. Vonn
  runs "Run in-game pass" (Quick Access > Core > System) when he can.

## Repositories (GitHub owner M2ljay)

| Project | Repo | Local clone | Remote | Release branch |
|---|---|---|---|---|
| Core | Eternal-Core | m4-identity (worktrees m4-anim, m4-3414, eternal-core-look) | origin | m4/main |
| The Collector | Eternal-Collector | eternal-romm | eternal | eternal/release-1 |
| Awesome Mix | Eternal-Mix | eternal-mix | origin | eternal/release-1 |
| Assemble | Eternal-Assemble | eternal-assemble | origin | eternal/release-1 |
| Forge | Eternal-Forge | vibe-nexus | github | eternal/release-1 |

Core work happens on `m4/34xx` (now `m4/3425`, holding the queue updates); agents use per-area branches
(`m4/34xx-perf`, `-pages`, `-ingame`) in the worktrees; plugins use a round branch (last: `eternal/ad-polish`).
Each plugin repo has its own CLAUDE.md.

## Build, test, release

Core plugin (`Source/GamingModeDeckyPlugin`): `npx tsc --noEmit`, `npx rollup -c`, copy `dist/index.js` to
`Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/dist/index.js`, `node --test tests/*.test.mjs` (one known
failure: "every offered native catalog plugin uses its supplied artwork…"), `python3 -m unittest tests.test_ui_tour`,
`main.py` must equal its Assets copy. C#: `dotnet run -c Release -p:NuGetAudit=false` in `Source/EternalRelease.Tests`
and `Source/MarkIII.Tests`, then delete bin/obj (disk is ~2 GB free).

Release Core: bump `Source/Shared/EternalRelease.cs`, write `docs/eternal/releases/<ver>.md`, commit, then
`git checkout m4/main && git merge --ff-only m4/34xx && git push origin m4/main m4/34xx` and
`gh workflow run eternal-release.yml --ref m4/main -R M2ljay/Eternal-Core -f publish_release=true`.
Plugins: fast-forward `eternal/release-1`, push to the remote above, run the same workflow with `--ref eternal/release-1`
on the plugin's repo. Check with `gh api repos/M2ljay/<repo>/releases/latest --jq .tag_name`.

Merging parallel agent branches: conflicts land in `coreUiChecks.ts`, `coreUiStyles.ts`, `CoreUiTourPanel.tsx`,
`coreUiTour.ts`, tests. Resolve by union (keep both sides), rename clashing aggregator names, add the missing `}` or
`} },` between blocks, then typecheck and run the full suite.

Commit trailers:
```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: <the new session's URL>
```

## Vonn's PC (device bridge)

- Tours: `C:\Users\M2lJa\AppData\Roaming\GamingMode\diagnostics\ui-tour-<ver>-<stamp>` and `-compact.zip`.
- Agent log: `C:\Users\M2lJa\AppData\Roaming\GamingMode\agent.log` (`Core in-game:`, `Core launch:`, `TV:` lines).
- Installed plugins: `C:\Users\M2lJa\homebrew\plugins\<folder>\package.json`; plugin logs `C:\Users\M2lJa\homebrew\logs\<plugin>\`.
- Never read `xbox-shell-token`, `tv-pairing.json` or `~/homebrew/settings/` credentials.

## Working rhythm

1. Vonn sends TV photos/videos, tours and Gemini's notes. After a tour: check the captures, send him the compact zip
   (he passes it to Gemini), record findings in the queue.
2. Vonn sends the same issue list to Claude and Gemini, then a signed-off joint list. **Build only after that list.**
3. Split the work across 3 Core agents (perf/Library, pages/Settings, in-game/launch) plus 1 plugin agent; each prompt
   points at AGENT-BRIEF.md, names its items and evidence, and ends with: "When done, report back and wait for
   shutdown. Do NOT pick up other tasks from the task list."
4. Merge, test, bump, write release notes, release Core and the plugins together (standing approval once checks pass).
5. Tell Vonn: leave the PC idle 5 minutes, then install and run the tour. Every reported issue gets a tour check.
6. Record lasting decisions in the Core guide doc's decisions list.

## Standing rules

- Jarvis persona, wit sparingly. Bundle work into fewer builds.
- Never push tags by hand; never commit secrets, the TV pairing, the Xbox token, the ColorGrade icon pack or the
  helper signing key. Permanent deletes only on Vonn's explicit request.
- Preserve CRLF/BOM on .cs/.csproj/.xaml. Version only in EternalRelease.cs.
- Design: crimson #E0314A focus with the white short line, gunmetal #23282E at rest, starfield on black, no `:has()`,
  no flash on mount, prove selectors against snapshots. Aincrad purple #B44CFF / #D46BFF / #5B1FA8; Completed gold
  #F5C451; brand tab tints PlayStation #3E8BFF, Nintendo #E60012, Sega #0089CF, Xbox #107C10, Retro #FF8A1F.
