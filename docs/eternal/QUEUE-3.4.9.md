# Core 3.4.9 queue

Vonn's TV review of 3.4.8 (5 Dec 2026, 05:24 and 05:29) and the 3.4.8 UI Tour
(`ui-tour-3.4.8-20261205-052305`; images in the coordinator's work folder). 3.4.8 shipped code for most of the
items below, but on the TV "a lot of the stuff I addressed went unfixed". Every item has to be addressed, and each
one is closed only when the 3.4.8 tour image shows why it failed and the fix explains how it now reaches the screen.
Vonn's words win over any earlier spec.

## New in the 3.4.8 review (05:24)

- N1. Updates: the cursor gets stuck in What's new and can't scroll below it.
- N2. The "installing plugin" progress bar is blue (must be Core crimson).
- N3. Boot sits on its first frame for a while at launch.
- N4. AMD Adrenalin: the Install button just flashes. Agent log: "AMD Software not started (restart-pending)" six times
  at 05:20, after the 05:00 update-night restart. Something re-adds PendingFileRenameOperations at every boot; Core
  counts any entry as a pending restart. The refusal line is drawn at the top of the section, out of view.
- N5. UI Tour: notifications page gone. (Tour 38 qam-notifications exists; tour 68 toast is "not observable"; check
  what Vonn means: the notifications capture or Core's own notifications.)
- N6. Core settings (Dashboard Settings): the bottom part of the settings box is faded (the 3.4.8 bottom fade covers
  content that is not scrolling).
- N7 (from the tour). Steam menu: the CORE by Eternal lockup is broken: "by Eternal" floats alone at the top, the
  emblem and CORE sit lower, apart from it (tour 36).
- N8 (from the tour). Quick Access > Core: Steam's own panel title still shows the emblem + "Core" above Core's header
  row, which says "Core" again (tour 52). One title, no logo. "Compa..." is truncated in the overlay control.

## Vonn's list, again (05:29), verbatim intent — every point must be addressed

Home
- L1/R1 don't need to show until Home is scrolled down.
- Tab names should highlight on hover, not just the line underneath.
- Achievements progress bar is square.
- L1/R1 glyph boxes at the top are square at the top and round at the bottom.
- Whatever is at the bottom of the Club tab's text box is cut off.

Library
- Scrolling through tabs: the tabs all squish together and mess with the footer (often when passing All Games).
- The hover red bar sits at the top of the cover, mixing with the art.

Steam game page
- Install/Play button could be prettier.
- Controller icons are cut off at the bottom.
- Boxes in the tabs below look squished, text running to the edge.
- Boxes are half square, half round.

ROM game page
- Install/Play button is clipped at the top on hover.
- Mods card has a square box on top of the rounded one.
- The list on the right of Game info needs icons matching Steam games (The Collector 0.34.1 shipped them: confirm
  it is installed and drawn).
- The highlighted tab marker differs between analog-stick scroll and trigger scroll.

Awesome Mix (1.3.0 shipped the redesign: confirm it's installed and judge it on tour 47)
- Boxes look cheap and homemade, all small; nothing matches the rounded era; toggles are ugly.
- Tabs at the top, while Settings is a page needing a Back press.
- Search should show recent music.

Media
- Opening the Steam menu on this page: "No screenshots yet" covers the Steam menu.

Power menu
- Extra spacing; the background should have the starfield.

Quick Access
- Tabs look cut off with the rounded hover; the white line separating the tabs is not pleasing.
- Jarvis: should use the family logo.
- Notifications: half are round, half Steam's default (Steam's default looks better).
- Assemble: missing.
- Awesome Mix: looks homemade, not rounded except the album art; speed dial shouldn't be bigger than the player; no
  Big Picture setting at the bottom, no full-screen icon in the player.
- Plugins: most aren't necessary; hide them.
- Core: the CORE by Eternal logo and wording belong on the Steam menu, not here; the only QAM panel with a logo top
  left; font bigger than other panels; volume slider runs off screen and shifts the panel; slider matches no other
  slider; Windows power mode isn't useful (desktop); Settings as an icon top left next to a Power icon.

Core settings (Dashboard)
- Too hard to find: combine with Steam's Settings page (3.4.8 built the merge: confirm it appears; tour 31).
- Steam updates belong in the Updates tab.
- The tab list doesn't go all the way up after scrolling down.
- AMD Adrenalin still needs fixing (N4).
- Plugins should hold ALL plugins.
- Health should suggest fixes for anything red.
- System still feels cluttered (is everything needed?).
- Tab highlight is on the left AND underneath: one marker.
