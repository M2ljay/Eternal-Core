import { SP_REACT as React, DFL } from "../decky";
import { CORE, CORE_RADII, coreAlpha, coreFocus, corePrimaryCss } from "../corePalette";
import { CoreStars } from "../CoreStars";
import { clubCopy, clubCopy343, daysLeftText, fill, type ClubCopy, type ClubCopy343 } from "./clubLocale";
import { formatClubDate, nominationTitle, timeLeft } from "./clubTime";
import { matchPick, type LibraryEntry, type Match } from "./clubMatch";
import { installApp, installState, openClubPage, openGamePage, playApp, readLibrary, steamArtFor } from "./clubLibrary";
import { clubState, loadClub, saveClubSettings, subscribeClub, type ClubMember, type ClubNomination, type ClubPick, type ClubRow, type ClubScheduleItem } from "./clubStore";
import { CLUB_COMPLETION_COMMAND, assembleBridge, assembleEventFor, openClubCompletion, subscribeAssemble } from "./clubAssemble";

// Eternal Core: the Club tab on Core's Home: Play Retro Games Club's current picks (matched to the Steam library, A plays),
// Log completion (X: with Eternal-Assemble loaded, the pick's Discord thread opens with /completed ready) and Open in
// Library (Y), the user's standing with the top three, what is coming up, and nominations.
// Core palette: black with the Starfield, square gunmetal cards, focus lifts with the crimson bar, steel text.

const { Focusable, DialogButton, Navigation, TextField } = DFL as any;

// 3.4.3 (Play only when it can play): A on a pick plays it only when it is installed; Install when it is in the library
// but not installed (a Steam game: Steam's install dialog; a ROM: its game page, The Collector's Download); Open (the
// pick's page on the club's site) when it is not in the library. Never a launch of something that cannot start.
export type PickAction = "play" | "install" | "open";
export function pickAction(match: { appId: number; shortcut?: boolean } | null, state: (appId: number, shortcut?: boolean) => "installed" | "not-installed"): PickAction {
  if (!match) return "open";
  let installed = false;
  try { installed = state(match.appId, match.shortcut) === "installed"; } catch { installed = false; }
  return installed ? "play" : "install";
}

// 3.3.8 (the user's call, TV pass): a pick not in the library shows the club's own box art (the home page's
// /img/<id>.png, read by the parser). Steam's artwork still wins for a matched game; the platform badge is the fallback
// when there is no image or it fails to load.
export const CLUB_SITE_ART_ALLOWED = true;
const CLUB_ART = /^https:\/\/www\.playretrogamesclub\.com\/img\/\d{1,9}\.(?:png|jpe?g|webp)$/;

// The club's image only from the club's own /img/ path (never another host).
export function clubArtUrl(pick: { image?: string; cover?: string }): string {
  if (typeof pick.image === "string" && CLUB_ART.test(pick.image)) return pick.image;
  const path = typeof pick.cover === "string" ? `https://www.playretrogamesclub.com${pick.cover}` : "";
  return CLUB_ART.test(path) ? path : "";
}

// 3.3.10 (the approved board, HomeClub). 3.3.15: redrawn as the board HomeClubV2 (CORE-UI.md, "Next build: Home
// review"). One square card per pick, whatever their number (four, five in December): the whole cover (never cropped:
// contained over a dimmed copy of itself), a small crimson square before the category in hint-grey capitals (the same for
// every category), the title, "SNES · 3.1 h", "6 days left · 11 beaten" (crimson only at one day or less), a quiet
// gunmetal "In your library" / "Not in your library" tag. Then three boxes fully above the footer: Your standing, Coming
// up ("11/30 · 7:00 PM" and what), Nominations ("December Game of the Month · 36 nominations"). No inline buttons: X (Log
// completion), Y (Open in Library) and A (Play) act on the focused pick and are named in the footer. Focus starts on
// the first pick; it lifts the card and draws the 4 px crimson bar along its bottom edge. Every box is focusable.
// Board measures (1920 x 1080) in viewport units; its 26 / 18 / 14 px text on Core's 16 / 13.6 / 12 px.
// 3.4.5 (TV: "Save name" cut off at the bottom of the screen): with the name still to enter, the cards are shorter
// (askCardVh), the field and its button share one row, the page keeps the footer's height free below the boxes
// (bottomPx) and whatever takes the focus is scrolled into view.
export const CLUB_LAYOUT = { cardVh: 50, askCardVh: 40, artShare: 53.7, boxVh: 18.5, gapVw: 1.04, rowGapVh: 3.7, liftPx: 7, barPx: 4, maxPicks: 6, bottomPx: 96, detailsBottomPx: 14 } as const;
// 3.4.19 (W23, Gemini's Consoles & Club polish, locked by the owner): the picks are art on the Starfield: no gunmetal card,
// no bordered status chip. 16:10 art with 6 px corners and a soft drop shadow; the focused card's art lifts 6 px and
// carries the 28 x 3 crimson bar 4 px up inside it, the other cards dim. Below the art, with no fill: the category with
// its crimson dot, the title, one meta line, a plain library line. The bottom three sit under one hairline, unboxed, with
// grey-caps headings; only the club-name field keeps a subtle fill, and Save is a primary button.
export const CLUB_PICK = { artRatio: "16/10", radiusPx: 6, shadow: "0 12px 24px rgba(0,0,0,.65)", liftPx: 6, ms: 200, ease: "cubic-bezier(.2,1.15,.35,1)",
  // Colours from Core's palette (this file holds no literals): the spec's greys are Core's hint grey (the status line at
  // 70%), its near-white is Core's white.
  bar: { widthPx: 28, heightPx: 3, bottomPx: 4 }, kickerPx: 9.5, kicker: CORE.hint, titlePx: 13, title: CORE.white, statusPx: 10.5, status: coreAlpha(CORE.hint, 0.7) } as const;
// 3.4.24 (Vonn's TV review, photo 858c53fd: the 2:3 box art in the middle of a wide 16:10 card with blurred copies on
// both sides): the picks' art is scaled the way Home > Achievements draws its covers (3.4.23 AC1, CORE_ACH_PORTRAIT):
// native 2:3 portrait art drawn whole (contain, on black), no blurred fill, each pick a fixed portrait column.
export const CLUB_PICK_PORTRAIT = { cardVw: 13.5, aspect: "2/3" } as const;
// 3.4.23 (AA3): the club name field at rest (Core's input), with the row gutter its focus bar needs.
export const CLUB_FIELD = { rest: "rgba(35,40,46,.62)", gutterPx: 15 } as const;
export const CLUB_COLUMNS = { hairline: "rgba(255,255,255,.08)", padTopPx: 16, gapPx: 24, headingPx: 10, headingTracking: ".11em", heading: CORE.hint,
  fieldFill: "rgba(24,28,34,.85)", fieldEdge: "rgba(255,255,255,.1)" } as const;
// Every category draws the same accent (the board: one accent for all; was a colour per category).
export const pickTone = (_pick: { kind?: string; event?: string }) => CORE.crimson;
// Days left in crimson only at one day or less (was two).
export const CLUB_SOON_DAYS = 1;

const css = `
.ph-club{position:relative;isolation:isolate;min-height:100%;padding:8px 2px ${CLUB_LAYOUT.bottomPx}px;color:${CORE.text};box-sizing:border-box}
.ph-club h3{margin:0 0 10px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.steel}}
.ph-club-lift{position:relative;outline:none;transition:translate .15s ease-out,background-color .15s ease-out}
.ph-club-lift.gpfocus,.ph-club-lift:focus-visible{${coreFocus("under", { important: true })}}
.ph-club-lift::after{content:"";position:absolute;left:0;right:0;bottom:0;height:${CLUB_LAYOUT.barPx}px;background:${CORE.crimson};opacity:0;pointer-events:none}
.ph-club-picks{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:${CLUB_LAYOUT.gapVw}vw;margin:0 0 ${CLUB_LAYOUT.rowGapVh}vh}
/* 3.4.9 (Vonn: "whatever is at the bottom of the Club tab's text box is cut off"; 3.4.8 tour 06: each pick's "In your
   library" chip half under the card's edge): the card had a fixed height (40 vh while the name is asked) and the art a
   share of it, so the details had what was left, less than they need at 1080p. The art keeps its height (in vh, the
   same share), and the card grows to hold the whole text (its old height is the least it takes). */
.ph-club-card{height:auto;min-height:${CLUB_LAYOUT.cardVh}vh;border-radius:${CORE_RADII.panel}px;overflow:hidden;background:${CORE.gunmetal};box-sizing:border-box}
.ph-club-art{position:relative;height:${CLUB_LAYOUT.cardVh * CLUB_LAYOUT.artShare / 100}vh;overflow:hidden;background:${CORE.black}}
.ph-club-art-fill{position:absolute;inset:-8px;width:calc(100% + 16px);height:calc(100% + 16px);object-fit:cover;filter:blur(10px) brightness(.45);transform:scale(1.05)}
.ph-club-card-art{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center}
.ph-club-badge{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;letter-spacing:.04em;color:${CORE.steel}}
.ph-club-details{padding:14px 15px ${CLUB_LAYOUT.detailsBottomPx}px}
.ph-club-tag{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-club-tag::before{content:"";flex:none;width:6px;height:6px;background:${CORE.crimson}}
.ph-club-title{font-size:16px;font-weight:600;color:${CORE.white};margin-top:7px;line-height:1.2;height:2.4em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;text-overflow:ellipsis}
.ph-club-meta{font-size:13.6px;color:${CORE.steel};margin-top:4px}
.ph-club-left{font-size:13.6px;color:${CORE.hint};margin-top:3px}
.ph-club-left.soon{color:${CORE.crimsonText}}
.ph-club-chip{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 8px;margin-top:10px;font-size:12px;border-radius:${CORE_RADII.small}px;background:${CORE.gunmetalRaised};color:${CORE.hint}}
.ph-club-chip.owned{color:${CORE.steel}}
.ph-club-card.gpfocus .ph-club-chip,.ph-club-card:focus-visible .ph-club-chip{background:${CORE.gunmetal}}
.ph-club-status{font-size:12px;color:${CORE.hint};margin:-${CLUB_LAYOUT.rowGapVh / 2}vh 0 ${CLUB_LAYOUT.rowGapVh / 2}vh}
.ph-club-status.error{color:${CORE.crimsonText}}
.ph-club-boxes{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:${CLUB_LAYOUT.gapVw}vw}
.ph-club-box{height:${CLUB_LAYOUT.boxVh}vh;box-sizing:border-box;padding:17px 20px;background:${CORE.gunmetal};border-radius:${CORE_RADII.panel}px;overflow:hidden}
.ph-club-big{font-size:16px;font-weight:600;color:${CORE.white}}
.ph-club-note{font-size:13.6px;color:${CORE.steel};margin:0}
.ph-club-line{font-size:13.6px;color:${CORE.hint};margin-top:7px}
.ph-club-dates{display:grid;grid-template-columns:auto 1fr;column-gap:20px;row-gap:8px;font-size:13.6px}
.ph-club-dates b{color:${CORE.steel};font-weight:400;white-space:nowrap}
.ph-club-dates span{color:${CORE.hint}}
.ph-club-noms{display:flex;flex-direction:column;gap:8px;font-size:13.6px}
.ph-club-noms div{display:flex;justify-content:space-between;gap:12px}
.ph-club-noms span{color:${CORE.steel}}
.ph-club-noms b{color:${CORE.hint};font-weight:400;white-space:nowrap}
.ph-club-box-name{height:auto;min-height:${CLUB_LAYOUT.boxVh}vh}
.ph-club-asks .ph-club-card{height:auto;min-height:${CLUB_LAYOUT.askCardVh}vh}
.ph-club-asks .ph-club-art{height:${CLUB_LAYOUT.askCardVh * CLUB_LAYOUT.artShare / 100}vh}
.ph-club-asks .ph-club-picks{margin-bottom:${CLUB_LAYOUT.rowGapVh / 2}vh}
.ph-club-name{display:flex;flex-direction:column;gap:8px}
/* 3.4.5 (approved): Your standing, Coming up and Nominations as one family of quiet Core cards (gunmetal on the stars, a
   hairline raised edge, the same padding), and the club name field in Core's own look: a square dark field with a raised
   underline that turns crimson with the focus, its Save beside it. */
/* 3.4.19 (W7, Gemini on capture 07, Vonn's rule: no large gunmetal boxes): the three are no boxes any more: their text sits
   on the Starfield under its heading, in the same columns. */
.ph-club-box{border:0;background:transparent;box-shadow:none;padding-left:2px;padding-right:2px}
.ph-club-box h3{color:${CORE.hint}}
.ph-club-name [class*="Field"]{padding:0!important;margin:0!important;background:transparent!important;border:0!important;box-shadow:none!important}
.ph-club-name [class*="FieldLabel"]{font-size:12px!important;color:${CORE.hint}!important;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px!important}
/* 3.4.8 (queue 23, 42): the name field is a gunmetal field with a hairline border on the control radius (the crimson
   border with the focus), Save on the same row and the same height; the box never clips the field or its button. */
.ph-club-name input{height:40px!important;box-sizing:border-box!important;padding:0 12px!important;border:1px solid ${coreAlpha(CORE.steel, 0.18)}!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;color:${CORE.white}!important;box-shadow:none!important;font-size:15px!important}
.ph-club-name input:focus,.ph-club-name .gpfocuswithin input,.ph-club-name .gpfocus input{${coreFocus("under", { important: true })}}
.ph-club-box.ph-club-box-name{overflow:visible;padding:14px 18px}
.ph-club-name{gap:6px!important}
.ph-club-name-row>:first-child{margin:0!important}
.ph-club-name .DialogButton{height:40px!important;min-height:40px!important}
.ph-club-name-row{display:flex;flex-direction:row;align-items:flex-end;gap:10px;min-width:0}
.ph-club-name-row>:first-child{flex:1 1 auto;min-width:0}
.ph-club-name-row .DialogButton{flex:0 0 auto;width:auto!important;min-width:0!important;padding:0 16px!important;white-space:nowrap}
.ph-club-name .DialogButton{border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important}
.ph-club-name .DialogButton.gpfocus{${coreFocus("under", { important: true })}}
.ph-club-empty{padding:8px 2px;color:${CORE.hint};font-size:13.6px;text-align:left;outline:none}
/* 3.4.19 (W23): the picks on the Starfield (CLUB_PICK). */
.ph-club-card,.ph-club-card.gpfocus,.ph-club-card:focus-visible{min-height:0;height:auto;background:transparent!important;background-image:none!important;box-shadow:none!important;border-radius:0;overflow:visible}
.ph-club-card::after{content:none;display:none}
.ph-club-card .ph-club-art,.ph-club-asks .ph-club-card .ph-club-art{height:auto;aspect-ratio:${CLUB_PICK.artRatio};border-radius:${CLUB_PICK.radiusPx}px;box-shadow:${CLUB_PICK.shadow};
  transition:transform ${CLUB_PICK.ms}ms ${CLUB_PICK.ease},filter ${CLUB_PICK.ms}ms ease-out}
.ph-club-card .ph-club-art::after{content:"";position:absolute;left:50%;bottom:${CLUB_PICK.bar.bottomPx}px;width:${CLUB_PICK.bar.widthPx}px;height:${CLUB_PICK.bar.heightPx}px;margin-left:-${CLUB_PICK.bar.widthPx / 2}px;
  border-radius:999px;background:${CORE.crimson};box-shadow:0 0 0 1px ${coreAlpha(CORE.black, 0.55)};opacity:0;pointer-events:none;z-index:2}
.ph-club-card.gpfocus .ph-club-art,.ph-club-card:focus-visible .ph-club-art{transform:translateY(-${CLUB_PICK.liftPx}px)}
.ph-club-card.gpfocus .ph-club-art::after,.ph-club-card:focus-visible .ph-club-art::after{opacity:1}
/* 3.4.20 (X19): no neighbour dim on the picks (every cover grid is the same). */
.ph-club-card .ph-club-details{padding:10px 2px 0}
.ph-club-card .ph-club-tag{font-size:${CLUB_PICK.kickerPx}px;color:${CLUB_PICK.kicker};letter-spacing:.12em}
.ph-club-card .ph-club-tag::before{border-radius:50%}
.ph-club-card .ph-club-title{font-size:${CLUB_PICK.titlePx}px;font-weight:700;color:${CLUB_PICK.title};height:auto;margin-top:5px}
.ph-club-card .ph-club-meta{font-size:12px;color:${CORE.hint};margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-club-card .ph-club-meta .soon{color:${CORE.crimsonText}}
.ph-club-card .ph-club-chip,.ph-club-card.gpfocus .ph-club-chip,.ph-club-card:focus-visible .ph-club-chip{display:block;height:auto;padding:0;margin-top:4px;border-radius:0;background:transparent;font-size:${CLUB_PICK.statusPx}px;color:${CLUB_PICK.status}}
/* 3.4.19 (W23): the three columns under one hairline, unboxed (CLUB_COLUMNS). */
.ph-club-boxes{border-top:1px solid ${CLUB_COLUMNS.hairline};padding-top:${CLUB_COLUMNS.padTopPx}px;gap:${CLUB_COLUMNS.gapPx}px}
.ph-club-box,.ph-club-box.ph-club-box-name{height:auto;min-height:0;padding:0 2px;background:transparent;border:0;box-shadow:none}
.ph-club-box h3{font-size:${CLUB_COLUMNS.headingPx}px;letter-spacing:${CLUB_COLUMNS.headingTracking};text-transform:uppercase;color:${CLUB_COLUMNS.heading}}
.ph-club-name input{background:${CLUB_COLUMNS.fieldFill}!important;border:1px solid ${CLUB_COLUMNS.fieldEdge}!important}
${corePrimaryCss(".ph-club-name .DialogButton", [".ph-club-name .DialogButton.gpfocus", ".ph-club-name .DialogButton:focus-visible"])}
/* 3.4.23 (AA3, Gemini on photo 8969: ENTER YOUR CLUB NAME drawn in Steam's blue box): the field is Core's input, from frame
   0: every layer of Steam's text field around the input is clear (whichever of them Steam focuses), the input itself
   ${CLUB_FIELD.rest} at rest and the standard's row focus (the grey plate, the 3 px crimson bar in its gutter) once focused. */
.ph-club-name-row>:first-child,.ph-club-name-row>:first-child :not(input):not(textarea){background-color:transparent!important;background-image:none!important;box-shadow:none!important;outline:none!important;border-color:transparent!important}
.ph-club-name input,.ph-club-name .DialogInput{background:${CLUB_FIELD.rest}!important;background-image:none!important;border:1px solid ${CLUB_COLUMNS.fieldEdge}!important;padding-left:${CLUB_FIELD.gutterPx}px!important}
.ph-club-name input:focus,.ph-club-name .DialogInput:focus,.ph-club-name .gpfocus input,.ph-club-name .gpfocuswithin input,.ph-club-name input.gpfocus,.ph-club-name-row>:first-child:focus-within input,.ph-club-name-row>.gpfocuswithin:first-child input{${coreFocus("row", { important: true })};border-color:transparent!important;padding-left:${CLUB_FIELD.gutterPx}px!important}
/* 3.4.23 (AA3): the focused pick's 28 x 3 crimson line, above every layer of its art (3.4.24 AD1: Steam's gpfocuswithin, not :has). */
.ph-club-card:is(.gpfocus,.gpfocuswithin,:focus-visible) .ph-club-art::after{opacity:1!important;display:block!important;z-index:6!important;box-shadow:0 1px 6px rgba(0,0,0,.9),0 0 0 1px rgba(0,0,0,.45)!important}
/* 3.4.24 (TV review 858c53fd): portrait picks (CLUB_PICK_PORTRAIT), the art whole on black, never a blurred fill. */
.ph-club-picks{grid-auto-columns:${CLUB_PICK_PORTRAIT.cardVw}vw;justify-content:start}
.ph-club-card .ph-club-art,.ph-club-asks .ph-club-card .ph-club-art{aspect-ratio:${CLUB_PICK_PORTRAIT.aspect};background:${CORE.black}}
.ph-club-card .ph-club-art-fill{display:none}
.ph-club-card .ph-club-card-art{object-fit:contain;object-position:center;filter:none}
@media(prefers-reduced-motion:reduce){.ph-club *{transition:none!important}}
`;

const browserLocale = () => { try { return navigator.language || "en"; } catch { return "en"; } };

function useClub() {
  return React.useSyncExternalStore(subscribeClub, clubState, clubState);
}

function leftTextFor(pick: ClubPick, copy: ClubCopy, locale: string, now: number): { text: string; soon: boolean } {
  const left = timeLeft(pick.ends_at, now);
  const text = left.state === "days" ? daysLeftText(locale, left.days) : left.state === "last" ? copy.lastDay : left.state === "ended" ? copy.ended : copy.noDate;
  return { text, soon: left.state === "last" || (left.state === "days" && left.days <= CLUB_SOON_DAYS) };
}

function hoursText(hours: number | null | undefined): string {
  return typeof hours === "number" && hours > 0 ? `${Math.round(hours * 10) / 10} h` : "";
}

function PickCard({ pick, match, copy, more, locale, now, first, onFocus, onLog, onOpen }: { pick: ClubPick; match: Match | null; copy: ClubCopy; more: ClubCopy343; locale: string; now: number;
  first: boolean; onFocus: () => void; onLog: () => void; onOpen: () => void }) {
  const art = match ? steamArtFor(match.appId) : "";
  const candidate = art || (CLUB_SITE_ART_ALLOWED ? clubArtUrl(pick) : "");
  const [failed, setFailed] = React.useState("");
  const image = candidate && failed !== candidate ? candidate : "";
  const left = leftTextFor(pick, copy, locale, now);
  const platform = pick.platform ? (pick.romhack ? `${pick.platform} romhack` : pick.platform) : "";
  const meta = [platform, hoursText(pick.hours)].filter(Boolean).join(" · ");
  const beaten = typeof pick.beaten === "number" ? fill(copy.beatenCount, { n: pick.beaten }) : "";
  const action = pickAction(match, installState);
  const navigate = (path: string) => Navigation?.Navigate?.(path);
  const act = () => {
    if (action === "play" && match) { if (installState(match.appId, match.shortcut) === "installed") playApp(match.appId); else installApp(match.appId, navigate, match.shortcut); }
    else if (action === "install" && match) installApp(match.appId, navigate, match.shortcut);
    else openClubPage(pick.url, url => Navigation?.NavigateToExternalWeb?.(url));
  };
  const chip = !match ? copy.notInLibrary : action === "play" ? `✓ ${copy.inLibrary}` : more.notInstalled;
  return <Focusable className="ph-club-card ph-club-lift" focusable={true} role="button" autoFocus={first} data-club-action={action}
    aria-label={`${pick.label}: ${pick.title}. ${left.text}. ${chip}`}
    onGamepadFocus={onFocus} onFocus={onFocus}
    onActivate={act} onClick={act} onOKActionDescription={action === "play" ? copy.play : action === "install" ? more.install : more.open}
    onSecondaryButton={(event: any) => { event?.preventDefault?.(); event?.stopPropagation?.(); onLog(); }} onSecondaryActionDescription={copy.logButton}
    onOptionsButton={match ? (event: any) => { event?.preventDefault?.(); event?.stopPropagation?.(); onOpen(); } : undefined}
    onOptionsActionDescription={match ? copy.openInLibrary : undefined}>
    <div className="ph-club-art">
      {/* 3.4.24: the art alone, drawn whole (no blurred copy behind it). */}
      {image ? <img className="ph-club-card-art" src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(image)} />
        : <span className="ph-club-badge">{pick.platform || "?"}</span>}
    </div>
    <div className="ph-club-details">
      <div className="ph-club-tag">{pick.label}</div>
      <div className="ph-club-title">{pick.title}</div>
      {/* 3.4.19 (W23): one meta line: platform · hours · time left · beaten (time left crimson at one day or less). */}
      <div className="ph-club-meta">{meta}{meta ? " · " : ""}<span className={left.soon ? "soon" : undefined}>{left.text}</span>{beaten ? ` · ${beaten}` : ""}</div>
      <span className={`ph-club-chip${action === "play" ? " owned" : ""}`}>{chip}</span>
    </div>
  </Focusable>;
}

// 3.4.3: with no club name yet, the Standing card asks for it: A on the field opens Steam's on-screen keyboard.
function NameEntry({ copy, more }: { copy: ClubCopy; more: ClubCopy343 }) {
  const state = React.useSyncExternalStore(subscribeClub, clubState, clubState);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState("");
  const save = async () => {
    const name = value.trim().slice(0, 64);
    if (!name || busy) return;
    setBusy(true);
    try { await saveClubSettings({ enabled: state.settings?.enabled !== false, display_name: name }); setNote(more.nameSaved); }
    catch { setNote(copy.saveFailed); }
    finally { setBusy(false); }
  };
  return <Focusable className="ph-club-name" flow-children="column" data-club-name-entry="true"
    onFocusCapture={(event: any) => { try { event?.target?.scrollIntoView?.({ block: "nearest", inline: "nearest", behavior: "smooth" }); } catch { /* Stays. */ } }}>
    <p className="ph-club-note">{more.nameHere}</p>
    <Focusable className="ph-club-name-row" flow-children="row">
      <TextField label={more.enterName} value={value} disabled={busy}
        onChange={(event: any) => setValue(String(event?.target?.value ?? "").slice(0, 64))}
        onKeyDown={(event: any) => { if (event?.key === "Enter") void save(); }} />
      <DialogButton disabled={busy || !value.trim()} onClick={() => void save()}>{copy.nameSave}</DialogButton>
    </Focusable>
    {note ? <p className="ph-club-line" role="status">{note}</p> : null}
  </Focusable>;
}

function Standing({ member, name, top, copy, more }: { member: ClubMember | null; name: string; top: ClubRow[]; copy: ClubCopy; more: ClubCopy343 }) {
  const leaders = top.slice(0, 3).map(row => `${row.name} ${row.beaten}`).join(" · ");
  return <>
    {!name ? <NameEntry copy={copy} more={more} />
      : !member ? <p className="ph-club-note">{fill(copy.notFound, { name })}</p>
        : <>
          <div className="ph-club-big">{[member.rank ? `#${member.rank}` : "", member.beaten !== null ? fill(copy.beatenCount, { n: member.beaten }) : ""].filter(Boolean).join(" · ") || "—"}</div>
          {member.rank && member.of ? <p className="ph-club-line">{fill(copy.rankOf, { rank: member.rank, of: member.of })}</p> : null}
        </>}
    {leaders && <div className="ph-club-line">{copy.topLine}: {leaders}</div>}
  </>;
}

function ComingUp({ items, locale }: { items: ClubScheduleItem[]; locale: string }) {
  return <div className="ph-club-dates">{items.slice(0, 3).map((item, index) => <React.Fragment key={index}>
    <b>{formatClubDate(locale, item.at)}</b><span>{item.title || item.text}</span>
  </React.Fragment>)}</div>;
}

function Nominations({ groups, copy }: { groups: ClubNomination[]; copy: ClubCopy }) {
  return <div className="ph-club-noms">{groups.slice(0, 3).map((group, index) => <div key={index}>
    <span>{nominationTitle(group)}</span><b>{fill(copy.nominationsCount, { n: group.count ?? group.items.length })}</b>
  </div>)}</div>;
}

// Log completion (X) on the focused pick: Assemble opens the game's thread on the club's Discord with /completed ready;
// the user sends it. Without Assemble, or for a pick that is over, the button says how instead.
function useLog(copy: ClubCopy, now: number) {
  const [, setReady] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState<{ error: boolean; text: string } | null>(null);
  // Assemble fires its ready event when it (re)loads; the bridge is read again on every render.
  React.useEffect(() => subscribeAssemble(() => setReady(tick => tick + 1)), []);
  const bridge = assembleBridge();
  const can = (pick: ClubPick | undefined) => !!pick && !!bridge && !!assembleEventFor(pick) && timeLeft(pick.ends_at, now).state !== "ended";
  const log = async (pick: ClubPick | undefined) => {
    if (!pick || busy) return;
    const event = assembleEventFor(pick);
    if (!bridge || !event) { setStatus({ error: false, text: `${copy.logUnavailable}: ${CLUB_COMPLETION_COMMAND}` }); return; }
    setBusy(true);
    setStatus({ error: false, text: copy.logOpening });
    // Assemble only opens the thread with /completed ready; the user chooses the options and sends it.
    const result = await openClubCompletion({ event, title: pick.title });
    setBusy(false);
    setStatus(result.success ? { error: false, text: copy.logOpened } : { error: true, text: result.message || copy.logFailed });
  };
  return { can, log, status, busy };
}

export function ClubTab({ locale, getLocale }: { locale?: string; getLocale?: () => string }) {
  const resolved = locale ?? getLocale?.() ?? browserLocale();
  const copy = clubCopy(resolved);
  const more = clubCopy343(resolved);
  const state = useClub();
  const [now, setNow] = React.useState(() => Date.now());
  const [library, setLibrary] = React.useState<LibraryEntry[]>(() => readLibrary());
  const [focused, setFocused] = React.useState(0);
  React.useEffect(() => {
    // Opening the tab: the backend refreshes when its copy is older than an hour (its politeness rules decide), and
    // the background schedule (clubStore.ts) keeps it fresh while the tab is closed.
    void loadClub(false);
    const poll = window.setInterval(() => void loadClub(false), 10 * 60_000);
    const clock = window.setInterval(() => setNow(Date.now()), 60_000);
    // Steam fills its library stores shortly after the UI appears: read them again a few times.
    let reads = 0;
    const libraryTimer = window.setInterval(() => { setLibrary(readLibrary()); if (++reads >= 5) window.clearInterval(libraryTimer); }, 2000);
    return () => { window.clearInterval(poll); window.clearInterval(clock); window.clearInterval(libraryTimer); };
  }, []);
  const feed = state.feed, snapshot = feed?.snapshot ?? null;
  const picks = (snapshot?.picks ?? []).slice(0, CLUB_LAYOUT.maxPicks);
  const matches = React.useMemo(() => new Map(picks.map(pick => [pick, matchPick({ title: pick.title, platform: pick.platform }, library)])), [snapshot, library]);
  const { log, status } = useLog(copy, now);
  const name = feed?.display_name ?? state.settings?.display_name ?? "";
  const open = (target: Match | null) => { if (target) openGamePage(target.appId, (path: string) => Navigation?.Navigate?.(path)); };
  return <Focusable className={`ph-club${snapshot && !name ? " ph-club-asks" : ""}`} flow-children="column">
    <style>{css}</style>
    <CoreStars />
    {!snapshot ? <Focusable className="ph-club-empty" focusable={true} role="status">{state.loading && !feed ? copy.loading : copy.unreachable}</Focusable> : <>
      <Focusable className="ph-club-picks" flow-children="row">
        {picks.map((item, index) => <PickCard key={`${item.kind}-${item.slug}`} pick={item} match={matches.get(item) ?? null} copy={copy} more={more} locale={resolved} now={now}
          first={index === 0} onFocus={() => setFocused(index)} onLog={() => void log(item)} onOpen={() => open(matches.get(item) ?? null)} />)}
      </Focusable>
      {status && <div className={`ph-club-status${status.error ? " error" : ""}`} role="status">{status.text}</div>}
      <Focusable className="ph-club-boxes" flow-children="row">
        {name ? <Focusable className="ph-club-box ph-club-lift" focusable={true} role="group" aria-label={copy.standing} onActivate={() => {}}>
          <h3>{copy.standing}</h3>
          <Standing member={snapshot.member} name={name} top={snapshot.top} copy={copy} more={more} />
        </Focusable> : <Focusable className="ph-club-box ph-club-box-name" flow-children="column" role="group" aria-label={copy.standing}>
          <h3>{copy.standing}</h3>
          <Standing member={snapshot.member} name={name} top={snapshot.top} copy={copy} more={more} />
        </Focusable>}
        <Focusable className="ph-club-box ph-club-lift" focusable={true} role="group" aria-label={copy.comingUp} onActivate={() => {}}>
          <h3>{copy.comingUp}</h3>
          <ComingUp items={snapshot.schedule} locale={resolved} />
        </Focusable>
        <Focusable className="ph-club-box ph-club-lift" focusable={true} role="group" aria-label={copy.nominations} onActivate={() => {}}>
          <h3>{copy.nominations}</h3>
          <Nominations groups={snapshot.nominations} copy={copy} />
        </Focusable>
      </Focusable>
    </>}
  </Focusable>;
}
