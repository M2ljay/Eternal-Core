# Common brief for every 3.4.20 Core agent

Repo: Eternal Core (Playhub fork), plugin in Source/GamingModeDeckyPlugin. Read /home/claude/m4-identity/CLAUDE.md-equivalent rules below; the queue with every item is docs/eternal/QUEUE-3.4.15.md (items X1-X24, Y0-Y19, Z1-Z36, AA1-AA5, AB1-AB10 and AC1-AC14 (latest sections at the end), read your items in full, including their "notes" lines). Specs: /home/claude/work/feedback-3420/ and /home/claude/work/feedback-3418/. Latest tour (3.4.22): /home/claude/work/tour3422/ (jpgs + index.json with per-step Library perf incl. the Core/Steam long-task split); Vonn's TV photos and video for this round: /home/claude/work/feedback-3423/ (read the ones for your items; gemini-diagnosis.txt and gemini-decisions.txt there). Older tour: /home/claude/work/tour3421/ (jpgs, index.json incl. the Library perf numbers per step) and /home/claude/work/tour3421/json/ (DOM snapshots of key pages + a full core-ui-snapshot). Previous tour (3.4.20): /home/claude/work/tour3420/ (jpgs, index.json with every check result) and /home/claude/work/tour3420/json/ (per-page DOM snapshots of the key pages and a full core-ui-snapshot). VERIFY EVERY SELECTOR AGAINST THESE SNAPSHOTS: several 3.4.20 fixes did nothing on the TV because their selectors never matched the real DOM. For each fix, state in your report which snapshot node it now matches.

Build and test (from Source/GamingModeDeckyPlugin; node_modules is already installed, do NOT run npm/pnpm install):
- npx tsc --noEmit
- npx rollup -c
- node --test tests/*.test.mjs  (one known failure: "every offered native catalog plugin uses its supplied artwork"; everything else must pass)
- main.py must stay byte-identical to its shipped copy.

Design rules (Core guide, all decided):
- Focus = grey #4B545D plate. Wide rows: 3 px crimson #E0314A left bar in its own gutter. Compact items, tiles, tabs: short line underneath inside the box (28x3, centred, 4 px up). One marker per tab row. No rings on art. No large gunmetal boxes (Option B: rows straight on the starfield).
- Toggles: Steam shape in Core colours (crimson on, white knob; gunmetal #23282E off).
- Primary buttons gunmetal #23282E at rest, flat crimson only when focused, white short line.
- Every black background has the high-res starfield (coreStarfield.ts).
- No focusable scroller with nothing below it; long text = preview + Read all.
- L1/R1 glyphs hidden on all tab rows. Four-dot diamond footer glyphs stay. Steam logo stays next to MENU.
- Game art focus: Kinetic Dock (lift 8 px, scale 1.022, overshoot ease, one-shot sheen, edge guard, crimson line), NO neighbour dim (X19), no ring.
- Focus animates only when the user moves it; never on page/tab load (X12).
- Gradients only for approved exceptions: footer dark fade on game pages and Library, ROM Community card art, Home hero scrims, controller keycaps, Jarvis orb, coverless game tiles.
- Jarvis accent is cyan #39D0FF (Jarvis only).
- No flash on mount (Z23): every restyle/hide applies before first paint via class-map-resolved static CSS (re-injected when a lazy module registers), never via per-element JS stamping after mount or Core's 1 s loop; the 1 s loop only refreshes data. Steam class names are hashed: [class*="Name"] substring selectors do NOT match.
- Never invent a Core mark; reuse coreMarks.tsx emblems.
- Library console tabs: the active tab's icon is tinted in its brand colour; one crimson line only.
- Play/Resume: gunmetal #23282E at rest, flat crimson + white short line on focus.
- Weather: current temperature only. Updates live in Steam Settings > System; none in the Power menu. Task manager lives in Health.

Rules:
- Work only on your branch in your worktree. Commit there (git add specific files, never -a over unrelated changes) with these trailers:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01PrRPvK4PvhnjVwXo2sNuJa
- Do NOT bump the version (Source/Shared/EternalRelease.cs), do NOT write release notes, do NOT commit the shipped copy Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/dist/index.js (the coordinator rebuilds it after merging). Do not push. Do not edit the queue doc.
- Other agents work in parallel on other items in the same files (coreUiStyles.ts especially): keep your changes focused, add new rules in clearly commented blocks tagged with the item id (e.g. "3.4.20 (X10)"), avoid reformatting or moving existing code.
- Tests: CI checks out with CRLF, so any regex over file text must use \r?\n. Add node tests for each item (tests/core3420-<area>.test.mjs). Where a tour check would catch a regression, add it to coreUiChecks.ts.
- .cs/.csproj/.xaml keep CRLF and any BOM. Avoid dotnet builds unless your item needs C#; if you run one, delete bin/obj afterwards (disk is tight, about 3 GB free).
- Never read credentials, tokens or settings secrets.
- When done, report back: what you changed per item, what you could not verify without the TV, test results, commit hashes. When done, report back and wait for shutdown. Do NOT pick up other tasks from the task list.

## Addendum (3.4.24 onward)

- Items live in docs/eternal/QUEUE-3.4.15.md (latest sections last). Where a signed-off joint list exists, it wins.
- Tour evidence: the newest `ui-tour-<ver>-<stamp>` folder on Vonn's PC (diagnostics folder), its index.json and
  per-page JSON; copy what you need into the workspace first. Prove every selector against those snapshots.
- Test files: tests/core<ver>-<area>.test.mjs. Tour checks: a new aggregator per area named checks<ver><Area>
  (e.g. checks3425Perf), wired into pageChecks, so parallel agents never collide on one name.
- No `:has()` in any injected stylesheet (tests/core3424-perf.test.mjs enforces it, comments included).
