# Repository leftovers (archived 3.5.7, "lean repo")

Mark V milestone 2 asks for a leaner repository (ROADMAP.md, MARK-V-PLAN.md "a leaner repo"). Only the safe and
reversible part is done here: files nothing reads were **moved** here with `git mv` (history kept), never deleted.
Moving one back is a `git mv` the other way.

| Archived | From | Why it was a leftover |
| --- | --- | --- |
| `GamingModeDeckyPlugin/quick_settings/history_imported.json.before-{step08a,20260917,20260918,20260918-091526}` | `Source/GamingModeDeckyPlugin/quick_settings/` | Snapshots of the "On this day" import taken before four rewrites in September. No code, test, tool or build step reads them; `Playhub.csproj` already kept them out of the setup (`Content Remove="...history_imported.json.before-*"`). About 12 MB. |
| `Playhub-Assets-gaming-mode/quick_settings/` (the same four) | `Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/` | The shipped copy's duplicates of the same snapshots. About 12 MB. |

`.gitignore` now keeps new `*.json.before-*` snapshots, `__pycache__`, the plugin's `node_modules` link and `/.local/`
out of the tree.

Not moved (each needs Vonn's decision, see ROADMAP.md "Where the repo stands"):

- `Source/GamingModeDeckyPlugin/src/assets/history/` (5,512 files, about 2 GB): the working set of the "On this day"
  photos. The shipped plugin no longer bundles them (photos come from the pinned fork commit), but the editorial tools
  under `tools/` and two Python tests read them, and `assets/on-this-day/v1/` holds the published copy.
- `Source/ChainFreeEngine/` (the suspended second Decky build): the agent still compiles `ChainFreeEngineService.cs`.
- The upstream installer zips under `Source/Playhub/Plugins/` (ThemeDeck 88 MB, Now Playing 50 MB, ...): the desktop
  app installs them offline.
- About 130 projects into one solution and test suite: a restructuring, not a move.
