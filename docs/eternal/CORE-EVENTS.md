# Events and Canon Events — agreed specification

Naming: three tiers, **Canon Events > Core Events > Events**. Canon Events (a nod to Spider-Man: Across the Spider-Verse,
where a canon event is a fixed moment that must happen) are the massive ones. The owner's phone calendar is named
**Variants**. The Look switch reads "Canon Events".

Status: approved by the owner on 2026-11-28; not built yet. Build after 3.3.12. Design each massive event on the
"Core: current vision" canvas before building it (Christmas first).

## What an event changes

Only accents, never layout or the base design rules (AMOLED black, crimson, square panels, no glow):

- starfield variant (e.g. snowfall in December, fireworks at New Year, tinted stars for a film)
- boot screen / startup animation variant, optionally with a short music cue
- glow / accent colour
- Jarvis greeting line
- Home hero art and countdowns (see tiers)

Events switch themselves on and off by date. One switch in Quick Access > Core > Look, labelled "Canon Events", turns events off.

## Tiers

**Canon Events (massive)** — individually designed, multi-day, with a countdown on Home in the run-up:

- Christmas and Halloween: full seasonal treatment (own starfield, boot screen, Home look, Jarvis lines, multi-day
  run-up).
- Every Avengers film and every Spider-Man film: countdown before release, then a full themed takeover for release week
  (e.g. Doctor Doom green for Avengers: Doomsday, Spider-Man red and blue). Confirm release dates before building.
- Music: a Lil Uzi Vert release is the biggest possible event. A Drake release is the only one that compares (one notch
  below Uzi). Countdown, release-day takeover of Awesome Mix's home page, Core-wide theme for the week, Jarvis announces
  it when it drops, the album pinned first in the speed dial until the owner unpins it.
- Large game releases: countdown, pre-load reminder, the game's art takes over Home's hero on launch day.

**Core Events (middle)** — themed from a template, not individually designed: own colours, a starfield variant, a
one-day countdown and a Jarvis line, all generated. Members (confirmed by the owner): New Year, Thanksgiving, Angel's and
the owner's birthdays, other Marvel films, mid-size game releases, favourite artists below Uzi and Drake.

**Events (standard)** — every other holiday or release: an accent, a Jarvis greeting, and "Out now" in the speed dial for music.

## Overlap rules

1. Each event owns its own surfaces: music events own Awesome Mix; film and game events own Core's look. Two same-day
   events both run in full (e.g. Uzi + Doomsday: Doom look everywhere in Core, Uzi's album as the Home hero that day,
   Awesome Mix fully Uzi, Jarvis mentions both).
2. A release-day event outranks a season's look, but they blend rather than erase (Christmas snow keeps falling, tinted
   Doom green; festive touches and the Christmas Club pick stay).
3. Christmas Eve and Christmas Day always win over any other event. A film week resumes on the 26th.
4. Film events end no later than 7 days after release.
5. Countdowns stack on Home (e.g. "Doomsday in 3 days · Christmas in 9").

## Sources

- Standard holidays are built in.
- The owner's own events come from a dedicated calendar named "Variants" (Google or iCloud) edited from his phone; Core reads
  its private ICS link. The title's prefix sets the tier: "Canon Event: Avengers Doomsday", "Core Event: <name>", or no prefix for a plain
Event; the rest of the title picks the theme ("Christmas", "Doomsday", …), matched loosely (case and punctuation ignored); unknown titles get a generic
  accent plus a Jarvis greeting naming the occasion. Multi-day events are supported. Angel may add events if the
  calendar is shared with her.
- Music: Awesome Mix checks YouTube Music for new releases from followed artists automatically; anticipated albums go
  on the same calendar as "Album: <title> – <artist>". On release day the album is pinned first in the speed dial with
  an "Out now" tag and Core shows a toast; after a week it returns to normal rotation unless pinned (massive artists:
  stays pinned until unpinned).
- Later: the same calendar flows through Home Assistant so the house can join in (e.g. green lights for Doomsday week).

## Music in the interface

- Regular days: nothing plays automatically. Game pages may play the game's theme via ThemeDeck once it works for all
  games; Home shows a small "now playing" touch while Awesome Mix plays.
- Standard events: a short themed sound on the boot screen; a fitting playlist offered first in the speed dial.
- Massive events: an event soundtrack plays softly on Home through Awesome Mix (e.g. the Avengers theme in Doomsday
  week, the new album on Uzi day); the boot screen gets its own music cue. Stops the instant a game starts; off switch.

## Holiday list (US, agreed 2026-11-28)

**Canon Events:** Christmas season (Dec 1 – Dec 26; Christmas Eve and Day always win), Halloween (Oct 1 – Oct 31).

**Core Events:** New Year's Eve and Day (Dec 31 – Jan 1), Thanksgiving (the day plus the night before), the owner's
birthday, Angel's birthday, Valentine's Day, Juneteenth, Lunar New Year, Fourth of July (fireworks starfield),
Spider-Man Day (Aug 1), The Game Awards (the night it airs in December), and the four turns of the season: spring
equinox, summer solstice, autumn equinox, winter solstice. Their dates are computed each year (about Mar 20, Jun 21,
Sep 22, Dec 21). On each one the look moves to the new season's palette. The winter solstice falls inside the
Christmas season, so it blends into the Canon Event rather than replacing it.

**Events:** MLK Day, Presidents' Day, St Patrick's Day, Easter, May the 4th, Mother's Day, Father's Day, Memorial Day,
Labor Day, Veterans Day, Steam Summer Sale and Steam Winter Sale ("sale's on" accent).

Birthdays come from the Variants calendar (dates are not stored in code). Other faith or cultural holidays are added on
the owner's request.

## Related agreed items

- Club tab shows a variable number of picks (December has five: the Christmas special is its own card).
