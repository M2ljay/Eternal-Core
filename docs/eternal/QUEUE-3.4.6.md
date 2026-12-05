# Queued for Core 3.4.6

Found on the TV and in the 3.4.5 UI Tour (2026-12-04). Bundled for the next build; none of it blocks use.

## Fixes
1. Core notification cards are cut off at the right edge of the screen (and overlap the Quick Access panel). Routine
   messages such as "The Collector · Library up to date" show again and again: filter them out.
2. Core Dashboard > Usage: the tile row runs off the right edge (the disk tile is cut off). Fit or scroll it.
3. Media: the thin crimson line on the far-left edge is still there (the 3.4.5 fix missed its cause).
4. Downloads: no Core empty screen when nothing is downloading (the 3.4.5 version does not appear).
5. Checkboxes are still Steam's white squares (Steam Settings > 24-hour clock, The Collector's Skip Preview): restyle to
   Core's crimson style.
6. UI Tour: the ROM steps now open a Collector game (SoulCalibur III) but report "tab not found on screen": scroll the
   ROM page down to its tabs before looking.
7. Core Dashboard > Updates: What's new does not scroll and cuts long notes off (scroll with the controller, show it all).
8. A plugin install's confirmation appears behind the Core Dashboard: the Dashboard must step aside or raise the prompt.
9. Check again did not find Core 3.4.5 until the PC restarted (the agent remembers a check for 30 minutes; Check again is
   limited to once every 2 minutes). Make Check again always ask GitHub, and check sooner after a release.

## Improvement
10. Weather built into Core (Open-Meteo, no key; carry over the saved location), then retire LoZazaMastro's Weather
    plugin, which the top-bar temperature depends on today.

## Waiting on the TV
- One-time permission for Windows updates: Apply in Quiet Windows on the PC, then review the 8 waiting updates before
  any driver install (AMD Adrenalin installer is the riskiest step).
- Old plugin folders (Notifications, Launch Curtain, Discord, RomM-Dock): put away on the next plugin restart or with
  Health's button.
- Still unconfirmed from 3.4.3: boot sequence and its skip, Play on an uninstalled Club game, The Collector's ROM page
  moving down in one press.
