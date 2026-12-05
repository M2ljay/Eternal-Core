# Core's settings in Steam's Settings page (QUEUE-3.4.8 item 66): proposal

Status: design only, for Vonn to review. Nothing is implemented. Mockup: `preview/settings-merge-mockup.html`. It is
self-contained and not shipped; open it in a browser and pick a category on the left.

## The problem

Core's settings live in Core Dashboard › Settings. Getting there takes Quick Access › Core › gear, or the Dashboard
shortcut and then the Settings section. Steam's own Settings page is where people look first, and four of Core's
categories (Sound, Display & performance, Controller, Notifications) cover the same subjects as Steam's own pages.
So the same subject has two homes.

## Proposal

One Settings page: Steam's, in Core's look.

1. **Merged categories.** Where Steam already has the category, Core's card goes at the top of Steam's page, titled
   "Core · <section>". Steam's own fields stay below it, unchanged.
   - Audio ← Core's Sound (output, device volume, per-app mixer, microphone)
   - Display ← Core's Display & performance (HDR, resolution and refresh, performance overlay, frame timing, the GPU
     vendor's controls, Lossless Scaling)
   - Controller ← Core's Controller (menu back buttons, trackpads as a mouse, controller layout)
   - Notifications ← Core's Notifications (where pop-ups appear, Core's notices)
2. **A Core group.** After Steam's last category, a small "CORE" heading with the emblem, then Core's own categories in
   the same rows: Voice, Home Assistant, Look (with the top bar's clock and date), Weather, Power & performance (update
   night, per-game settings), and Updates & plugins (links to the Dashboard's pages).
3. **Core's look on the whole page.** The crimson inset bar on the active row (QUEUE item 29), gunmetal cards at about
   90%, platinum text, the 3.4.6 corners and the UI starfield behind the page. Steam's own fields keep their behaviour.
4. **Ways in.** Quick Access › Core's gear opens Steam Settings at the Core group. The Core Dashboard keeps its
   non-settings sections (Updates, Plugins, Health, Apps, Task manager, Usage, System). Its Settings section becomes
   a pointer to Steam Settings for one release, then goes.

## How it could be built (for the implementation round)

- Core already reads and marks Steam's Settings page (`coreSteamSettingsGuard.ts` hides Steam's updater rows;
  `coreChromeState.ts` knows the `settings` route). The categories would be added by patching the Settings route's
  page list from the frontend, as Decky's own Settings entries are added. Each category renders `ControlCenter` in its
  page view for one category (`view="page" category=...`, already registered as the Dashboard's settings pane). So no
  setting is written twice.
- Merged pages put Core's card above Steam's content in the same route patch. If a Steam update changes the page so
  the patch cannot find its anchor, the page falls back to Steam's own content, and Core's categories stay reachable
  in the Core group and the Dashboard. Nothing breaks.
- Settings keys, the agent calls and the preferences object stay as they are. Only where the controls are drawn
  changes.
- Checks before shipping: the route patch survives a Steam client update (the TV checklist), controller focus moves
  from Steam's rows into Core's cards and back with no dead ends, B goes back one level, and nothing needs the desktop.

## Risks and open questions

- **Steam updates.** A Steam update can move or rename the Settings route's internals. Mitigation: anchor on
  structure, not text, as the updater guard does; fall back as described above; keep the Dashboard's Settings section
  for one release.
- **Two "Display" models.** Steam's display settings and Core's (Windows' resolution, HDR) could disagree. Core's card
  says Windows in plain words. Steam's "Maximum game resolution" stays Steam's.
- **For Vonn:** should the Core group sit at the end of the list (proposed) or at the top? Should Health and Updates
  also appear there as links, or stay only in the Dashboard?
