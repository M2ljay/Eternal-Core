# Core's settings in Steam's Settings page (QUEUE-3.4.8 item 66)

Status: **approved by Vonn on Dec 5 and implemented in 3.4.8** (`src/coreSettingsMerge.tsx`, the pure part in
`src/coreSettingsMergeModel.ts`, tests in `tests/core348dash.test.mjs`). Not yet checked on the TV (see "TV checks"
below). The mockup, `preview/settings-merge-mockup.html`, is self-contained and not shipped. It shows the approved
design, Gemini's review included.

## Decisions (Vonn, Dec 5)

- The **Core group sits at the top** of Steam's Settings list, before Steam's own categories.
- **Health and Updates appear in the Core group as links.** Each one opens the Core Dashboard at that section with
  one button. Focusing the row never opens it, so moving through the list stays safe.
- The Core Dashboard keeps its Settings section for this release.

## Gemini's review (approved, Dec 5)

1. **No seams.** Every card on a merged page is Core gunmetal. Steam's own fields sit in the same kind of card, on its
   background. There are no CORE / STEAM / "Steam + Core" badges or tags, and section titles are plain: Audio is
   *Sound*, then *UI sounds*; Display is *TV & HDR*, then *Scaling*; Controller is *Menus & trackpads*, then
   *Controllers*; Notifications is *Pop-ups*, then *Notifications*.
2. **The Core group at the top** of the sidebar (Vonn's decision).
3. **One control per subject.**
   - On Audio, Steam's own output-device picker is hidden while Core's Audio output picker is shown and usable. If
     Core's picker is missing or disabled, Steam's comes back. The picker is recognised by what its change handler
     does (it sets the output device), never by its words.
   - The microphone (volume and input device, next to Mute and the calls mic) lives only in Voice. Audio keeps the
     output and the mixer.
   - The performance overlay, the AMD graphics controls, the frame limit and Lossless Scaling sit together under
     Display & performance. The overlay and this game's settings come from the agent's `/core/quick` and hide when it
     does not support them.
   - Power is power, sleep and update night. The device's own panel moved under System's Advanced row.
   - These regroupings apply to the Settings pages wherever they are drawn (Steam Settings and the Dashboard's
     Settings). Quick Access keeps its own quick toggles.
4. **Footer and emblem.** The footer is Core's dark, transparent one: Core UI already restyles Steam's footer on every
   page, and the mockup's blue-grey footer was a mockup mistake. The Core group carries the real Core emblem
   (`FAMILY_EMBLEMS.core.alone`, drawn by `CoreEmblem`). Steam's sidebar has no heading rows, so in the build each page
   of the group shows the emblem as its icon. The mockup draws it as a group heading.
5. **Updates & plugins** in the Core group lists what the Dashboard's Updates page holds (Core, your plugins, Windows
   and drivers, and Steam updates, which live there now). Its one button opens that page. It is a link, not an inline
   copy.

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
2. **A Core group at the top** (decided), in the same rows as Steam's: Voice, Home Assistant, Look (with the top bar's
   clock and date and Core's weather), Power, then the links Health and Updates & plugins. A merged category
   whose Steam page is not found joins the group instead, so nothing of Core's goes missing. A separator follows the
   group, but only if Steam's own list already uses separators.
3. **Core's look on the whole page.** The crimson inset bar on the active row (QUEUE item 29), gunmetal cards at about
   90%, platinum text, the 3.4.6 corners and the UI starfield behind the page. Steam's own fields keep their behaviour.
4. **Ways in.** Quick Access › Core's gear opens Steam Settings at the Core group once the merge has drawn this
   session; before that it opens the Dashboard's Settings section. The Dashboard keeps that section unchanged for
   3.4.8; whether it goes is decided after the TV check.

## How it is built (3.4.8)

- **Route patch.** The patch covers the Settings route forms `/settings`, `/settings/:category` and `/settings/:page`;
  a form Steam does not use is never rendered. The patch looks through the rendered output, up to six component levels
  deep, for Steam's sidebar list.
- **Anchored on structure.** Steam's list is an element whose `pages` prop holds at least four entries. Each entry is
  either `"separator"` or an object with a title and content (or a route). Steam's pages are matched to Core's
  categories by their route names (`audio`, `display`, `controller`, `notifications`), never by words on screen.
  Core's pages get routes beside Steam's (`/settings/core-voice`...) when Steam's pages have routes.
- **No setting written twice.** Every Core card is the Dashboard's own settings pane: `ControlCenter` in its page view,
  registered by `index.tsx`. Same controls, same saved preferences.
- **Safe fallback.** In each of these cases the page is Steam's own: no list found, a list already merged, an
  exception in the patch, or a draw error in the merged list (an error boundary falls back to Steam's sidebar). A
  Core card that throws is dropped by its own boundary, and Steam's fields stay.
- **Controller.** A merged page is one column: Core's card, then Steam's own content, so down moves from Core's last
  control into Steam's first. A link page is one button. B is Steam's own: from the content to the sidebar, then out.
- Settings keys, the agent calls and the preferences object stay as they are. Only where the controls are drawn
  changes.
- Checks before shipping: the route patch survives a Steam client update (the TV checklist), controller focus moves
  from Steam's rows into Core's cards and back with no dead ends, B goes back one level, and nothing needs the desktop.

## TV checks (before calling item 66 done)

1. Steam Settings shows the Core group at the top. If the page looks exactly like Steam's own, the anchor was not
   found: report the Settings page's route and structure from a Core UI snapshot.
2. Moving onto a Core page (route `/settings/core-...`) shows its card, not a blank page. If Core's pages come up
   blank, Steam's router does not accept the extra routes: drop the routes from Core's pages.
3. Audio, Display, Controller and Notifications show Core's card above Steam's fields. Down moves from Core's last
   control into Steam's first, up comes back, and nothing traps the focus.
4. B goes from a Core control to the sidebar, then out of Settings, one level at a time.
5. Health and Updates: focusing the row opens nothing; A on the button opens the Dashboard there.
6. A change made in Steam Settings shows in the Dashboard's Settings and in Quick Access, and the other way round.
7. Quick Access › Core's gear opens Steam Settings at Voice (the first Core page) after Settings has been visited
   once, and the Dashboard's Settings before.
8. On Audio, Steam's output-device picker is gone while Core's Audio output is there. If it still shows, Steam's
   handler did not match `STEAM_AUDIO_OUTPUT` (`coreSettingsMergeModel.ts`): capture its handler source and widen the
   pattern. Unplugging the audio device (Core's picker disabled) brings Steam's back.
9. Steam's fields read as one surface inside the gunmetal card (no lighter row backgrounds), the footer is Core's
   dark one, and the Core emblem shows beside each page of the group.

## Risks and open questions

- **Steam updates.** A Steam update can move or rename the Settings route's internals. Mitigation: anchor on
  structure, not text, as the updater guard does; fall back as described above; keep the Dashboard's Settings section
  for one release.
- **Two "Display" models.** Steam's display settings and Core's (Windows' resolution, HDR) could disagree. Core's card
  says Windows in plain words. Steam's "Maximum game resolution" stays Steam's.
- **Answered by Vonn:** the group sits at the top, and Health and Updates appear there as links.
- **Open:** when the Dashboard's Settings section goes (after the TV check).
