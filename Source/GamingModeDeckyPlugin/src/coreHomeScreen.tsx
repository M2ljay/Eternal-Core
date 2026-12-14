// Eternal Core 3.3.10: Home's screen one, for both pages, and the Consoles page's screen two (docs/eternal/CORE-UI.md,
// "Home in 3.3.10"; the approved boards Main and HomeConsolesPage).
//
// Screen one is one screen tall: the focused item's art fills it with a dark fade toward the bottom, and a row sits on
// the footer. Home: the recent games Steam lists (portrait, Steam's own list and order), A opens the game. Consoles: one
// card per console, most recently played first (the console's ColorGrade hero with its logo centred), A opens that
// console's collection. No count and no status line anywhere on the screen (a console's name is drawn only when it has
// no art, no logo and no icon: never an empty box). 3.4.19 (W20, locked by the owner: "hero title only, no metadata
// line"): Home's page shows the focused Recent game's title just above the shelf, nothing else. The focused tile is
// larger and lifts; the others are dimmed. No outline. Home and Consoles sit at the top left, switched with L1 and R1.
//
// Everything renders inside HomeScreenBoundary: on any error, Steam's own row (`native`) is shown instead.

import { SP_REACT as React, DFL } from "./decky";
import { coreUiSetting } from "./coreUiSetting";
import { coreHomeCopy, recentsLabel } from "./coreHomeLocale";
import { favoriteArt, favoriteLayers } from "./coreFavoriteArt";
import {
  HERO_DELAY_MS, HERO_FADE_MS, HOME_CUT_CSS, HOME_ROW, HOME_ROW_BOTTOM_CSS, HOME_SCREEN_CUT_PX, consolePicks, homeGames, homeIconSet, homePage, neighbours, pageForButton, setFocusedConsole, setHomePage,
  subscribeHomePage, focusedConsoleId, type ConsolePick, type HomePage,
} from "./coreHomePages";
import { collectionDestination, collectionRoute, consoleCards, looksLikeCollectionRoute, setCollectionRoutes, tabMasterLoaded, type ConsoleCard } from "./coreConsoles";
import { coreNote } from "./coreNotes";
import { collectionIcon, matchCollection } from "./coreLibraryIcons";
import { CoreStars } from "./CoreStars";
import { CORE_FOCUS } from "./corePalette";
import { coverFocusCss, coverGrowthBelow, coverGrowthBeside, shelfOriginCss } from "./coreFocus";
import { FULL_BLEED_CSS, watchFullBleed } from "./coreBackdrop";
import { CORE_FOCUS_RING, CORE_HOME_ONE_OFF_ATTRIBUTE, CORE_HOME_TABS_ATTRIBUTE, CORE_RADII, CORE_RING_MARK, focusRingShadow } from "./coreUiStyles";
import { ART_SOFT, ART_SOFT_FILTER, NAME_TILE_CLASS, artNeedsSoftening, nameTileCss, tileShowsName } from "./coreEmptyStates";
import { gameMenuProps } from "./coreGameMenu";
import { clubState, loadClub, subscribeClub } from "./club/clubStore";
import { assembleEventFor } from "./club/clubAssemble";
import { matchPick } from "./club/clubMatch";
import { readLibrary } from "./club/clubLibrary";
import { timeLeft } from "./club/clubTime";
// 3.4.28 (AW6): a title change before the user moves is drawn still.
import { titleStill3428, userMoved3428 } from "./corePages3428";
import { consoleHero, consolePack, loadConsolePack, subscribeConsoleHeroes, subscribeConsolePack, wantConsoleHeroes } from "./coreConsolePack";
// 3.4.23 (AA1): a club pick's tag on the Consoles row, a frosted obsidian pill; (AA2) Recents' title colour.
export const HOME_PICK_PILL = { fill: "rgba(8,10,14,.82)", dotPx: 5, insetPx: 8 } as const;
export const HOME_RECENTS_TITLE_COLOR = "#F5F7FA";

const { Focusable, Navigation } = DFL as any;

export const steamWindow = () => window as any;

// 3.3.11: Steam's own route builders for a collection, looked up once in Steam's modules (route tables nest two or
// three levels deep); coreConsoles.ts calls only short one-argument builders whose source builds a collection path.
let routesLooked = false;
export function lookUpCollectionRoutes(find: ((filter: (mod: any) => any) => any) | undefined = (DFL as any)?.findModuleChild): number {
  if (routesLooked) return 0;
  routesLooked = true;
  if (typeof find !== "function") return 0;
  const found: Array<(id: string) => unknown> = [];
  const walk = (value: any, depth: number, seen: Set<any>) => {
    if (!value || found.length >= 8 || depth > 3 || seen.has(value)) return;
    seen.add(value);
    if (looksLikeCollectionRoute(value)) { found.push(value); return; }
    if (typeof value !== "object") return;
    let keys: string[] = [];
    try { keys = Object.keys(value).slice(0, 200); } catch { return; }
    for (const key of keys) { let child: any; try { child = value[key]; } catch { continue; } if (child && (typeof child === "object" || typeof child === "function")) walk(child, depth + 1, seen); }
  };
  try {
    find((mod: any) => {
      if (!mod || typeof mod !== "object") return undefined;
      const before = found.length;
      try { walk(mod, 0, new Set()); } catch { /* Next module. */ }
      return found.length > before && found.length >= 8 ? true : undefined;
    });
  } catch { /* The fallback route stays. */ }
  setCollectionRoutes(found);
  if (found.length) console.info(`[Core Home] Steam's collection route: ${collectionRoute("<id>")}`);
  else console.info("[Core Home] Steam's collection route builder was not found; using /library/collection/<id>");
  return found.length;
}
// 3.3.13: with TabMaster loaded (its Collections tab hidden) Core's own collection page, else Steam's (coreConsoles.ts).
const openCollection = (id: string) => {
  lookUpCollectionRoutes();
  let state: any;
  try { state = (window as any).DeckyPluginLoader?.deckyState?.publicState?.(); } catch { state = undefined; }
  const target = collectionDestination(id, tabMasterLoaded(state));
  if (!target) return;
  try { coreNote("console-route", `[Core Home] a console opens ${target.via === "core" ? "Core's collection page (TabMaster replaces Steam's Library tabs)" : "Steam's collection page"}: ${target.route.replace(encodeURIComponent(id), "<id>")}`); } catch { /* Diagnostics only. */ }
  try { Navigation?.Navigate?.(target.route); } catch { /* Stay on Home. */ }
};
export function userCollections(): any[] {
  try { const list = steamWindow().collectionStore?.userCollections; return Array.isArray(list) ? list : list && typeof list.values === "function" ? Array.from(list.values()) : []; } catch { return []; }
}
const appName = (appid: number) => { try { return String(steamWindow().appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { return ""; } };
const openGame = (appid: number) => { try { Navigation?.Navigate?.(`/library/app/${appid}`); } catch { /* Stay on Home. */ } };

const R = HOME_ROW;
// 3.4.8 (queue 21): the focus ring (coreUiStyles.ts focusRingShadow: 2 px black gap, 3 px crimson), and the room the rows
// keep around a tile so their scrollers never clip it.
export const HOME_TILE_RING = focusRingShadow();
export const HOME_RING_PX = CORE_FOCUS_RING.offsetPx + CORE_FOCUS_RING.widthPx;
// 3.4.19 (W20, Gemini's Home polish, locked by the owner): the focused Recent game's title above the shelf, title only.
// Left-aligned at the page's inset, 18 px above the shelf's tallest cover; Gemini's type; a 200 ms crossfade as the
// focus moves.
// 3.4.20 (X13, Vonn's photo 18:59, Fight Night Round 2 on a light hero: a grey box behind the title): that box was the
// title's own 20 px shadow cut off by the ellipsis clip (overflow:hidden) at the text's box. The shadow is tighter now
// (it stays legible on light art, over the bottom scrim) and the clip box is padded by clipPadPx on every side and pulled
// back by the same amount, so the text sits where it did and its shadow fades out inside the clip, never at an edge.
export const HOME_HERO_TITLE = { gapPx: 18, fadeMs: 200, font: "clamp(24px,3vw,38px)", weight: 900, letterSpacing: "-0.02em", lineHeight: 1.02, color: "#F5F7FA",
  shadow: "0 1px 2px rgba(0,0,0,.9), 0 2px 8px rgba(0,0,0,.65)", clipPadPx: 12 } as const;
// 3.4.19 (W20): the hero art's scrims (the owner's approved gradients, on hero art only): dark at the top for the top bar,
// clear through the middle, dark again into the shelf; and from the left edge for the title.
export const HOME_HERO_SCRIMS = ["linear-gradient(180deg, rgba(0,0,0,.52) 0%, rgba(0,0,0,.06) 24%, rgba(0,0,0,.04) 46%, rgba(0,0,0,.84) 76%, rgba(0,0,0,.98) 100%)",
  "linear-gradient(90deg, rgba(0,0,0,.52) 0%, rgba(0,0,0,0) 48%)"] as const;
const T = HOME_HERO_TITLE;
// 3.4.19 (W23): the Recents title's size (the rest is Home's hero title).
export const HOME_RECENTS_TITLE_PX = 24;
export const homeScreenCss = `
.core-screen{position:relative;width:100%;height:calc(100vh - ${HOME_CUT_CSS});min-height:calc(100vh - ${HOME_CUT_CSS});overflow:visible;isolation:isolate;background:#000000}
/* 3.4.15 (item 30, TV photo: a dark band across the top above Home's art): the hero is full-bleed, the viewport's size
   from the screen's top edge, behind the top bar, wherever Steam's wrappers start the page's box (coreBackdrop.ts). */
.core-screen-hero{position:absolute;${FULL_BLEED_CSS};z-index:0;overflow:hidden;background:#000000;isolation:isolate}
.core-screen-layer{position:absolute;inset:0}
.core-screen-layer.core-fade-in{animation:core-hero-in ${HERO_FADE_MS}ms ease-out both}
@keyframes core-hero-in{from{opacity:0}to{opacity:1}}
.core-screen-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;display:block}
.core-screen-hero canvas{position:absolute;inset:0;width:100%;height:100%}
.core-screen-hero img.core-art-soft{filter:${ART_SOFT_FILTER};transform:scale(${ART_SOFT.scale})}
/* 3.4.26 (AN1): art waiting for its softening decision (one load event) is not drawn yet. */
.core-screen-hero img.core-art-wait{opacity:0}
.core-screen-fade{position:absolute;${FULL_BLEED_CSS};z-index:1;pointer-events:none;background:${HOME_HERO_SCRIMS.join(",")}}
/* 3.4.19 (W20): the focused Recent game's title, left at the page's inset, ${T.gapPx} px above the shelf's covers (the row's
   top padding, a cover's height, its bottom padding), crossfading over ${T.fadeMs} ms; gone with the shelf on screen two. */
.core-hero-title{position:absolute;left:${R.insetVw}vw;right:${R.insetVw}vw;bottom:calc(${HOME_ROW_BOTTOM_CSS} + ${R.liftPx + 2 * HOME_RING_PX + 4}px + ${R.gameFocusedVh}vh + ${T.gapPx}px);z-index:2;
  height:calc(${T.font} * ${T.lineHeight});pointer-events:none;transition:opacity 150ms ease-out}
.core-hero-title-text{position:absolute;left:-${T.clipPadPx}px;bottom:-${T.clipPadPx}px;max-width:100%;box-sizing:content-box;padding:${T.clipPadPx}px;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:${T.font};font-weight:${T.weight};
  letter-spacing:${T.letterSpacing};line-height:${T.lineHeight};color:${T.color};text-shadow:${T.shadow};text-align:left;background:none}
.core-hero-title-text.core-title-in{animation:core-title-in ${T.fadeMs}ms ease-out both}
.core-hero-title-text.core-title-out{animation:core-title-out ${T.fadeMs}ms ease-out both}
@keyframes core-title-in{from{opacity:0}to{opacity:1}}
@keyframes core-title-out{from{opacity:1}to{opacity:0}}
html[${CORE_HOME_ONE_OFF_ATTRIBUTE}] [data-core-home-one] .core-hero-title{opacity:0!important}
/* 3.4.20 (X13): the Consoles page shows the same title for its focused console or club pick, ${T.gapPx} px above its
   shelf of 16:9 tiles (their focused height). */
[data-core-home-one="consoles"] .core-hero-title{bottom:calc(${HOME_ROW_BOTTOM_CSS} + ${R.liftPx + 2 * HOME_RING_PX + 4}px + ${R.consoleFocusedVh}vh + ${T.gapPx}px)}
/* 3.4.19 (W23, Gemini's Consoles & Club polish): on the Consoles page's Recents the same title sits in the flow above the
   shelf, at ${HOME_RECENTS_TITLE_PX} px. */
.core-two .core-hero-title{position:relative;left:auto;right:auto;bottom:auto;height:calc(${HOME_RECENTS_TITLE_PX}px * ${T.lineHeight});margin:0 0 6px}
.core-two .core-hero-title-text{font-size:${HOME_RECENTS_TITLE_PX}px}
.core-pages{position:absolute;left:${R.insetVw}vw;top:0;height:40px;z-index:3;display:flex;align-items:center;gap:17px;pointer-events:none}
.core-pages .core-key{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:17px;padding:0 5px;border:1.5px solid #9AA4AE;font-size:9px;font-weight:700;color:#9AA4AE;line-height:1;overflow:visible;border-radius:${CORE_RADII.small}px}
/* 3.4.9 (Vonn, again: "L1/R1 don't need to show until Home is scrolled down"; 3.4.8 tour 68: L1 HOME CONSOLES R1 at the
   top of Home with both keys): 3.4.8 hid the Favorites/Achievements row while Home sat at its top, a row that is below
   the fold there anyway, and left these two keys on screen. Now the keys here wait for the same signal (coreUi.ts sets
   CORE_HOME_TABS_ATTRIBUTE="hidden" while Home's screen one sits at its top); the page names stay, the bumpers still
   switch pages, and once Home scrolls the row below carries its own L1 / R1. */
html[${CORE_HOME_TABS_ATTRIBUTE}="hidden"] .core-pages .core-key{visibility:hidden}
/* 3.4.19 (W20b, W23, the owner's decisions): no L1 / R1 keys anywhere, the Home / Consoles switcher included (the
   bumpers still switch pages); never drawn, on either page, so the names never move between them. */
.core-pages .core-key{display:none}
.core-pages .core-page{position:relative;height:28px;display:inline-flex;align-items:center;font-size:12px;font-weight:500;letter-spacing:.1em;text-transform:uppercase;color:#9AA4AE}
.core-pages .core-page.active{color:#FFFFFF;font-weight:600}
/* 3.4.15 (item 12): one short line inside the name's box, the tab rows' marker. */
.core-pages .core-page.active::after{content:"";position:absolute;left:50%;bottom:2px;width:${CORE_FOCUS.line.lengthPx}px;margin-left:-${CORE_FOCUS.line.lengthPx / 2}px;height:${CORE_FOCUS.line.heightPx}px;border-radius:999px;background:#E0314A}
.core-row{position:absolute;left:0;right:0;bottom:${HOME_ROW_BOTTOM_CSS};z-index:2;display:flex;align-items:flex-end;gap:${R.gapVw}vw;padding:${R.liftPx + HOME_RING_PX + 4}px ${R.insetVw}vw ${HOME_RING_PX}px;overflow-x:auto;overflow-y:visible;scrollbar-width:none;scroll-padding-inline:${R.insetVw}vw}
/* 3.4.16 (tour 3.4.15 T2): on screen two, screen one's row (scrolled up past the top) fades out instead of peeking in
   cut off above the tabs. */
.core-row{transition:opacity 150ms ease-out}
html[${CORE_HOME_ONE_OFF_ATTRIBUTE}] [data-core-home-one] .core-row{opacity:0!important;pointer-events:none}
.core-row::-webkit-scrollbar{display:none}
.core-tile{position:relative;flex:0 0 auto;height:${R.gameVh}vh;aspect-ratio:2/3;border-radius:10px;overflow:hidden;opacity:1;outline:none;
  background:linear-gradient(160deg,#2A2F36 0%,#15181C 100%);box-shadow:0 10px 24px rgba(0,0,0,.6);transition:height .15s ease-out,translate .15s ease-out,opacity .15s ease-out}
.core-tile.core-console{aspect-ratio:16/9;height:${R.consoleVh}vh}
/* 3.4.8 (queue 41): the L1 / R1 keys above are one shape, the small radius of the tab rows' keys (coreUiStyles.ts
   CORE_PAGE_KEY), whole on every side. */
/* 3.4.8 (queue 21, 44): the focused tile lifts and wears Core's rounded crimson ring (black gap, then crimson), the one
   focus marker for covers (Home's rows and the Library); the crimson bar inside the art is gone. */
/* 3.4.15 (items 3, 29; Vonn: "we never agreed on the red border. A short red line underneath will suffice."): no ring and
   no lift; the focused tile grows (as before) and carries the short crimson line inside the bottom of its art. */
/* 3.4.19 (W12, Vonn's locked decision): the shelf takes the shared cover-focus rule (Kinetic Dock: the lift, the sheen,
   the bar scaling in, the neighbour dim, the edge guard's origin) instead of growing its height. */
.core-tile.gpfocus,.core-tile:focus-visible,.core-tile:focus{opacity:1;height:${R.gameFocusedVh}vh;outline:none}
.core-tile::before{content:none;display:none}
${coverFocusCss(".core-row .core-tile", [".core-row .core-tile.gpfocus", ".core-row .core-tile:focus-visible", ".core-row .core-tile:focus"])}
/* 3.4.19 (W20): the shelf's covers grow from 86% of their height (Kinetic Dock, the locked shelf origin). */
${shelfOriginCss(".core-row .core-tile")}
.core-tile.core-console.gpfocus,.core-tile.core-console:focus-visible,.core-tile.core-console:focus{height:${R.consoleFocusedVh}vh}
.core-tile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.core-tile .core-tile-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 45%,rgba(0,0,0,.6) 100%)}
.core-tile img.core-tile-logo{inset:0;margin:auto;width:auto;height:auto;max-width:70%;max-height:46%;object-fit:contain}
.core-tile.core-plain{background:#1A1D21}
/* 3.4.24 (TV review 487c78c1): portrait art carries no backing of its own (GameTile, letterboxBars). */
.core-tile.core-tile-art,.core-tile.core-tile-art.gpfocus,.core-tile.core-tile-art:focus-visible,.core-tile.core-tile-art:focus{background:transparent!important;background-image:none!important}
.core-tile .core-tile-name{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 10px;text-align:center;font-size:15px;font-weight:700;color:#FFFFFF}
.core-tile .core-tile-tag{position:absolute;left:0;top:0;z-index:2;padding:4px 8px;font-size:9px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#000000;border-radius:0}
/* 3.4.23 (AA1, Gemini on photo 8972: the pink and purple GAME OF THE WEEK / MONTH strips overpowered the console art):
   a frosted obsidian pill at the tile's top left, a small crimson dot, white caps. */
.core-tile .core-tile-tag{left:${HOME_PICK_PILL.insetPx}px;top:${HOME_PICK_PILL.insetPx}px;display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 8px;border-radius:999px;
  background:${HOME_PICK_PILL.fill}!important;backdrop-filter:blur(6px);color:#FFFFFF;font-size:9.5px;font-weight:700;letter-spacing:.12em;line-height:1.2;box-shadow:0 1px 6px rgba(0,0,0,.45)}
.core-tile .core-tile-tag::before{content:"";width:${HOME_PICK_PILL.dotPx}px;height:${HOME_PICK_PILL.dotPx}px;border-radius:50%;background:#E0314A;flex:none}
/* 3.4.23 (AA2, Gemini on photo 8970): the Consoles page's Recents: the focused game's title in #F5F7FA at the left above
   the covers, the console and the tab named at the right ("PLAYSTATION 2 · RECENTS"). */
.core-two .core-recents-head{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;min-width:0}
.core-two .core-recents-head .core-hero-title{flex:1 1 auto;min-width:0}
.core-two .core-hero-title-text{color:${HOME_RECENTS_TITLE_COLOR};text-shadow:none;background:none;-webkit-text-fill-color:${HOME_RECENTS_TITLE_COLOR}}
.core-two .core-recents-context{flex:0 0 auto;margin:0 0 10px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#9AA4AE;font-variant-numeric:tabular-nums;white-space:nowrap}
.core-two{position:relative;box-sizing:border-box;padding:${R.footerPx + 28}px ${R.insetVw}vw 64px;min-height:100vh}
.core-two .core-two-label{font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#D6DCE4;margin:0 0 14px}
.core-two .core-two-row{display:flex;align-items:flex-start;gap:16px;overflow-x:auto;padding:${R.liftPx + HOME_RING_PX + 4}px ${HOME_RING_PX + 1}px 14px;scrollbar-width:none}
.core-two .core-two-row::-webkit-scrollbar{display:none}
.core-two .core-tile{flex:0 0 auto;height:${R.twoTileVh}vh;width:auto;aspect-ratio:2/3;opacity:1}
.core-two .core-tile.gpfocus,.core-two .core-tile:focus-visible,.core-two .core-tile:focus{height:${R.twoTileVh}vh;translate:none}
/* 3.4.18 (V18): Recents follows the shared cover-focus rule (grows from its top edge, never over the tab row); the row
   keeps room below and beside its covers for the growth. */
${coverFocusCss(".core-two .core-two-row .core-tile", [".core-two .core-two-row .core-tile.gpfocus", ".core-two .core-two-row .core-tile:focus-visible", ".core-two .core-two-row .core-tile:focus"])}
.core-two .core-two-row{padding-bottom:calc(14px + ${coverGrowthBelow(`${R.twoTileVh}vh`)});padding-left:calc(${HOME_RING_PX + 1}px + ${coverGrowthBeside(`${R.twoTileVh}vh * 2 / 3`)})}
.core-two .core-tile img{object-fit:cover;object-position:center}
.core-two .core-two-empty{font-size:16px;color:#9AA4AE}
/* 3.4.3: as the Consoles page's Recents tab, it sits under the tab row like Favorites' grid (Steam's tab content
   already has the page's padding and height). */
.core-two.core-two-tab{padding:8px 2px 12px;min-height:0}
/* 3.4.12 (3.4.11 tour 04/05: the Recents row ended in a hard cut at the page's right margin, Home's row runs to the
   screen's edge): the row reaches past the tab content's right padding to the edge, and scrolls back inside it. */
.core-two.core-two-tab .core-two-row{margin-right:calc(-1 * min(var(--core-edge, ${R.insetVw}vw), 15vw));padding-right:min(var(--core-edge, ${R.insetVw}vw), 15vw);scroll-padding-inline-end:min(var(--core-edge, ${R.insetVw}vw), 15vw)}
${nameTileCss(".core-tile", CORE_RING_MARK)}
@media (prefers-reduced-motion: reduce){.core-tile{transition:none}.core-screen-layer.core-fade-in{animation:none}.core-hero-title-text.core-title-in{animation:none}.core-hero-title-text.core-title-out{display:none}}
`;

// L1 HOME CONSOLES R1, top left. Not focusable: the bumpers switch pages.
function PageTabs({ page, locale }: { page: HomePage; locale: string }) {
  const text = coreHomeCopy(locale);
  return <div className="core-pages" aria-hidden="true">
    <span className="core-key">L1</span>
    <span className={`core-page${page === "home" ? " active" : ""}`}>{text.home}</span>
    <span className={`core-page${page === "consoles" ? " active" : ""}`}>{text.consoles}</span>
    <span className="core-key">R1</span>
  </div>;
}

// One image from a list of sources, the next on each failure; nothing when all fail. `soften` (Home's full-screen art,
// 3.4.0 TV: Home > Consoles stretched a small hero across the 4K screen): art that filling its box would scale up
// ART_SOFT.minScale times or more is blurred and dimmed (coreEmptyStates.ts) instead of shown sharp and pixelated.
function Art({ sources, className, soften, onExhausted }: { sources: string[]; className?: string; soften?: boolean; onExhausted?: () => void }) {
  const [failed, setFailed] = React.useState(0);
  const [soft, setSoft] = React.useState(false);
  React.useEffect(() => { setFailed(0); setSoft(false); }, [sources.join("|")]);
  const src = sources[failed];
  // 3.4.26 (AN1): a softened hero is drawn softened from its first frame. Until 3.4.25 it showed sharp at full size on
  // load and then jumped to the blurred, slightly scaled look (a visible pop as Home loaded), and the decision read the
  // image's layout box. The hero is full-bleed, so the window's size stands for its box (no layout read), and the art
  // waits (transparent, no transition) for that decision, which comes in the same load event.
  const [ready, setReady] = React.useState(!soften);
  React.useEffect(() => { setReady(!soften); }, [sources.join("|"), soften]);
  const loaded = (event: any) => {
    if (!soften) return;
    try {
      const image = event.currentTarget, view = image.ownerDocument?.defaultView;
      setSoft(artNeedsSoftening({ width: image.naturalWidth, height: image.naturalHeight }, { width: Number(view?.innerWidth) || 0, height: Number(view?.innerHeight) || 0 }, Number(view?.devicePixelRatio) || 1));
    } catch { setSoft(false); }
    setReady(true);
  };
  const classes = [className, soft ? "core-art-soft" : "", ready ? "" : "core-art-wait"].filter(Boolean).join(" ") || undefined;
  // 3.5.3: every source failed (the 3.5.2 tour's Home: Red Dead Redemption first, none of its hero URLs loads): the owner
  // is told, so a hero shows the Starfield instead of plain black.
  React.useEffect(() => { if (sources.length && failed >= sources.length) { try { onExhausted?.(); } catch { /* Black then. */ } } }, [failed, sources.join("|")]);
  return src ? <img key={src} className={classes} alt="" src={src} onLoad={loaded} onError={() => { setSoft(false); setReady(!soften); setFailed(n => n + 1); }} /> : null;
}

// 3.4.24 (Vonn's TV review, photos 487c78c1 / 046dd86f: a dark band across the top of Recents' console covers, e.g.
// Shadow of the Colossus): The Collector stores a ROM's case art letterboxed into a 600 x 900 PNG on opaque black
// (its caseArt.ts letterboxToPng), centred, so a case a little wider than 2:3 carries equal black bars top and bottom.
// Once such a cover has loaded, its rows are read (scaled down) and, when both its top and bottom are pure black rows of
// about the same height (the letterbox's signature; dark art is never this exact), the tile shows the art without them
// (object-view-box, the cover then fills the tile). Anything else is drawn as it is.
export const LETTERBOX_ART = { width: 600, height: 900, sampleW: 60, sampleH: 90, black: 6, minRows: 1, maxShare: 0.3, slackRows: 1 } as const;
// Pure: the bars from a column of rows read top to bottom (`dark[i]`: row i is pure black across), or undefined.
export function letterboxBars(dark: boolean[]): { top: number; bottom: number } | undefined {
  const n = dark.length;
  if (!n) return undefined;
  let top = 0; while (top < n && dark[top]) top++;
  let bottom = 0; while (bottom < n - top && dark[n - 1 - bottom]) bottom++;
  const L = LETTERBOX_ART;
  if (top < L.minRows || bottom < L.minRows || top + bottom >= n * L.maxShare * 2 || Math.abs(top - bottom) > L.slackRows) return undefined;
  return { top: top / n, bottom: bottom / n };
}
function readLetterbox(img: any): { top: number; bottom: number } | undefined {
  try {
    const L = LETTERBOX_ART;
    if (img?.naturalWidth !== L.width || img?.naturalHeight !== L.height) return undefined;
    const canvas = img.ownerDocument.createElement("canvas");
    canvas.width = L.sampleW; canvas.height = L.sampleH;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return undefined;
    context.drawImage(img, 0, 0, L.sampleW, L.sampleH);
    const data = context.getImageData(0, 0, L.sampleW, L.sampleH).data;
    const dark: boolean[] = [];
    for (let y = 0; y < L.sampleH; y++) {
      let black = true;
      for (let x = 0; x < L.sampleW && black; x++) { const i = (y * L.sampleW + x) * 4; if (data[i] > L.black || data[i + 1] > L.black || data[i + 2] > L.black) black = false; }
      dark.push(black);
    }
    return letterboxBars(dark);
  } catch { return undefined; }
}
const pct = (share: number) => `${(share * 100).toFixed(2)}%`;
function GameTile({ appid, autoFocus, onFocus }: { appid: number; autoFocus?: boolean; onFocus: () => void }) {
  const art = React.useMemo(() => favoriteArt(appid, steamWindow().appStore), [appid]);
  const [failed, setFailed] = React.useState({ portrait: 0, hero: 0, logo: 0 });
  const layers = favoriteLayers(art, failed);
  const fail = (kind: "portrait" | "hero" | "logo") => () => setFailed(prior => ({ ...prior, [kind]: prior[kind] + 1 }));
  const [trim, setTrim] = React.useState<{ src: string; top: number; bottom: number } | undefined>(undefined);
  const bars = layers.kind === "portrait" && trim?.src === layers.src ? trim : undefined;
  // The name is drawn only in place of art, never beside it (the name tile, 3.4.0).
  const fallbackName = tileShowsName(layers) ? appName(appid) : "";
  // 3.4.24 (TV review 487c78c1): a tile drawn from portrait art has no backing of its own (letterboxBars above crops the
  // case's bars; nothing gunmetal shows around or under the art either).
  return <Focusable className={layers.kind === "portrait" ? "core-tile core-tile-art" : "core-tile"} focusable={true} noFocusRing={true} aria-label={appName(appid)} autoFocus={autoFocus}
    onActivate={() => openGame(appid)} onClick={() => openGame(appid)} onGamepadFocus={onFocus} onFocus={onFocus} {...gameMenuProps(appid)}>
    {layers.kind === "portrait"
      ? <img key={layers.src} alt="" loading="lazy" src={layers.src} onError={fail("portrait")}
          style={bars ? { objectViewBox: `inset(${pct(bars.top)} 0 ${pct(bars.bottom)} 0)` } as any : undefined}
          onLoad={(event: any) => { const found = readLetterbox(event?.currentTarget); if (found) setTrim({ src: layers.src, ...found }); }} />
      : tileShowsName(layers)
        // 3.4.0 (TV: Nuvio HTPC, a shortcut with no art at all, was a bare grey box): Core's name tile.
        ? <div className={NAME_TILE_CLASS}><span>{fallbackName}</span></div>
        : <>{layers.hero && <img key={layers.hero} alt="" src={layers.hero} onError={fail("hero")} />}
          {layers.logo && <img key={layers.logo} className="core-tile-logo" alt="" src={layers.logo} onError={fail("logo")} />}</>}
  </Focusable>;
}

// A console's tile: its ColorGrade hero with its logo; without the hero, gunmetal with the logo, else the console's
// icon (the user's Library icon set or Core's own drawing), else its name. Never an empty box. A club pick held by this
// console carries the pick's tag.
function ConsoleTile({ card, logo, hero, tag, autoFocus, onFocus }: { card: ConsoleCard; logo?: string; hero?: string; tag?: ConsolePick; autoFocus?: boolean; onFocus: () => void }) {
  const open = () => openCollection(card.id);
  const [logoFailed, setLogoFailed] = React.useState(false);
  const icon = React.useMemo(() => { try { return collectionIcon(card.name, matchCollection(card.name), homeIconSet()); } catch { return undefined; } }, [card.name]);
  const mark = !logoFailed && logo ? logo : icon;
  return <Focusable className={`core-tile core-console${hero ? "" : " core-plain"}`} focusable={true} noFocusRing={true} aria-label={card.name} autoFocus={autoFocus}
    onActivate={open} onClick={open} onGamepadFocus={onFocus} onFocus={onFocus}>
    {hero && <img alt="" src={hero} />}
    {hero && <span className="core-tile-shade" />}
    {mark ? <img className="core-tile-logo" alt="" src={mark} onError={() => setLogoFailed(true)} /> : <span className="core-tile-name">{card.name}</span>}
    {tag && <span className="core-tile-tag" data-core-pick-tag={tag.event}>{tag.label}</span>}
  </Focusable>;
}

// A club pick the user owns, leading the Consoles row: the game's hero (else its box art) at the console tiles' size,
// the pick's tag at the top; A opens the game page.
function PickTile({ pick, autoFocus, onFocus }: { pick: ConsolePick; autoFocus?: boolean; onFocus: () => void }) {
  const art = React.useMemo(() => favoriteArt(pick.appId, steamWindow().appStore), [pick.appId]);
  return <Focusable className="core-tile core-console core-plain" focusable={true} noFocusRing={true} aria-label={`${pick.label}: ${pick.title}`} autoFocus={autoFocus}
    onActivate={() => openGame(pick.appId)} onClick={() => openGame(pick.appId)} onGamepadFocus={onFocus} onFocus={onFocus} {...gameMenuProps(pick.appId)}>
    <Art sources={[...art.hero, ...art.portrait]} />
    <span className="core-tile-shade" />
    <span className="core-tile-tag" data-core-pick-tag={pick.event}>{pick.label}</span>
  </Focusable>;
}

// The club's owned picks for the Consoles row, from the Club's own data (refreshed hourly by clubStore.ts; no extra fetch).
export function useConsolePicks(): ConsolePick[] {
  const club = React.useSyncExternalStore(subscribeClub, clubState, clubState);
  React.useEffect(() => { if (!clubState().feed) void loadClub(false); }, []);
  const picks = club.feed?.snapshot?.picks;
  return React.useMemo(() => {
    if (!picks?.length) return [];
    const library = readLibrary();
    return consolePicks(picks, pick => assembleEventFor(pick), pick => matchPick({ title: pick.title, platform: pick.platform }, library),
      pick => timeLeft(pick.ends_at, Date.now()).state === "ended");
  }, [picks]);
}

// The full-screen art: changes only after focus has rested HERO_DELAY_MS on a tile, crossfading over HERO_FADE_MS. No
// art (a console without a ColorGrade hero): black with the Starfield.
// 3.4.26 (AN1, video 9041: Home jittered as it loaded in): the first art is in the first render (it was added by an effect
// after it, so the first frame showed the stars and then the art popped in), and only a change from one art to another
// crossfades: the first art arriving (the row's games loading late) shows at once, never as a fade on page load (X12).
export function heroCrossfades(prior: Array<{ sources: string[] }>, index: number, all: number): boolean {
  return index === all - 1 && prior.length > 1 && prior[prior.length - 2]?.sources.length > 0;
}
// 3.5.3: the Starfield shows behind a hero with no art, and behind one whose every source failed to load. Pure.
export function heroShowsStars(sources: string[], exhausted: string): boolean {
  return !sources.length || (!!exhausted && exhausted === sources.join("|"));
}
function Hero({ sources }: { sources: string[] }) {
  const key = sources.join("|");
  const next = React.useRef(1);
  const [layers, setLayers] = React.useState<Array<{ id: number; sources: string[] }>>(() => [{ id: 1, sources }]);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    setLayers(prior => [...prior.slice(-1), { id: ++next.current, sources }]);
    const timer = window.setTimeout(() => setLayers(prior => prior.slice(-1)), HERO_FADE_MS + 50);
    return () => window.clearTimeout(timer);
  }, [key]);
  const top = layers[layers.length - 1];
  // 3.5.3 (the 3.5.2 tour: "checks: stars: a black background with no stars at 50%,30% (div.core-screen-hero)" on Home
  // and every page over it; 01-home.jpg: Red Dead Redemption focused, a black hero): a hero whose every source failed drew
  // nothing over the hero's black, and the Starfield is drawn only for a hero with no sources. It is now drawn for a hero
  // whose art could not load too (heroShowsStars).
  const [exhausted, setExhausted] = React.useState("");
  const topKey = (top?.sources ?? []).join("|");
  return <div className="core-screen-hero" data-core-backdrop="home">
    {heroShowsStars(top?.sources ?? [], exhausted) ? <CoreStars /> : null}
    {layers.filter(layer => layer.sources.length).map((layer, i, all) => <div key={layer.id} className={`core-screen-layer${heroCrossfades(layers, layers.indexOf(layer), layers.length) && i === all.length - 1 ? " core-fade-in" : ""}`}>
      <Art sources={layer.sources} soften={true} onExhausted={layer === top ? () => setExhausted(topKey) : undefined} /></div>)}
  </div>;
}

// 3.4.19 (W20): the focused game's title above the shelf. A new title fades in over HOME_HERO_TITLE.fadeMs while the
// previous one fades out; an empty title (no game focused, a game without a name) draws nothing.
// 3.4.26 (AN1): the first title is in the first render and does not fade in (only a change from one title to another
// crossfades; a title appearing where there was none shows at once).
// 3.4.28 (AW6, homeSettled on Consoles, Recents and Club: "Home loaded with the title fading in"): a change the user did
// not make (the row reordering as the club's picks arrive, a Recent game's name arriving) is drawn still too; only a
// change after the user moved the focus (<html data-core-moved>) crossfades (corePages3428.ts titleStill3428).
export function HeroTitle({ title }: { title: string }) {
  const next = React.useRef(1);
  const box = React.useRef<HTMLDivElement | null>(null);
  const [layers, setLayers] = React.useState<Array<{ id: number; title: string; still?: boolean }>>(() => [{ id: 1, title, still: true }]);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (first.current) { first.current = false; return; }
    const moved = userMoved3428(box.current);
    // Drawn still where the user did not move: the old title goes at once (no crossfade at all).
    setLayers(prior => { const last = prior[prior.length - 1]?.title, layer = { id: ++next.current, title, still: titleStill3428(last, moved) }; return last && !moved ? [layer] : [...prior.slice(-1), layer]; });
    // 3.5.5 (item 6, homeSettled on Home > Achievements and Apps: "Home loaded with the title fading in"): once its fade
    // is over the title is drawn still (core-title-still); it kept core-title-in for good, so the next Home tab, entered
    // with the user's move cleared, read as a title still fading in.
    const timer = window.setTimeout(() => setLayers(prior => prior.slice(-1).map(layer => layer.still ? layer : { ...layer, still: true })), T.fadeMs + 50);
    return () => window.clearTimeout(timer);
  }, [title]);
  return <div ref={box} className="core-hero-title" data-core-hero-title={title} aria-hidden="true">
    {layers.filter(layer => layer.title).map(layer => <p key={layer.id} className={`core-hero-title-text ${layer.id === next.current ? (layer.still ? "core-title-still" : "core-title-in") : "core-title-out"}`}>{layer.title}</p>)}
  </div>;
}
// The name a Recent game's title shows: Steam's display name for the app.
export function heroTitleOf(overview: any): string {
  const name = overview?.display_name ?? overview?.strDisplayName ?? "";
  return typeof name === "string" ? name.trim().slice(0, 120) : "";
}

// 3.4.20 (X13): the title a row item shows above the shelf: a game's (or club pick's) Steam name, a console's name.
export function rowItemTitle(item: RowItem | undefined): string {
  if (!item) return "";
  if (item.kind === "console") return String(item.card.name ?? "").trim().slice(0, 120);
  const appid = item.kind === "game" ? item.appid : item.pick.appId;
  return heroTitleOf(steamWindow().appStore?.GetAppOverviewByAppID?.(appid)) || (item.kind === "pick" ? String(item.pick.title ?? "").trim().slice(0, 120) : "");
}

// Loads images ahead (the art of the neighbouring tiles); the browser keeps them for the crossfade.
function preload(urls: string[]) {
  for (const url of urls.slice(0, 8)) { try { const image = new Image(); image.decoding = "async"; image.src = url; } catch { /* Loaded when shown. */ } }
}

export function useConsoleCards(): ConsoleCard[] {
  const pack = React.useSyncExternalStore(subscribeConsolePack, consolePack, consolePack);
  React.useEffect(() => { if (!consolePack()) void loadConsolePack(false); }, []);
  const slugs = React.useMemo(() => new Set(pack?.slugs ?? []), [pack]);
  // Every game kept (screen two shows the first 16; a club pick's console is found among all of them).
  return React.useMemo(() => consoleCards(userCollections(), slugs, 5000), [slugs]);
}

type RowItem = { kind: "game"; appid: number } | { kind: "pick"; pick: ConsolePick } | { kind: "console"; card: ConsoleCard; tag?: ConsolePick };
const itemKey = (item: RowItem) => item.kind === "game" ? `g${item.appid}` : item.kind === "pick" ? `p${item.pick.appId}` : `c${item.card.id}`;

// Screen one. `games` are Steam's recent games for the Home page; the Consoles page reads its consoles (and the club's
// owned picks) itself.
export function HomeScreenOne({ games, autoFocus, getLocale }: { games: number[]; autoFocus?: boolean; getLocale: () => string }) {
  const page = React.useSyncExternalStore(subscribeHomePage, homePage, homePage);
  React.useSyncExternalStore(subscribeConsoleHeroes, () => consoleHeroRevision(), () => consoleHeroRevision());
  const cards = useConsoleCards();
  const picks = useConsolePicks();
  const [focused, setFocused] = React.useState(0);
  const [rested, setRested] = React.useState(0);
  const root = React.useRef<HTMLDivElement | null>(null);
  const pack = consolePack();
  const items: RowItem[] = React.useMemo(() => page === "consoles"
    ? [...picks.map(pick => ({ kind: "pick" as const, pick })),
      ...cards.map(card => ({ kind: "console" as const, card, tag: picks.find(pick => card.games.some(game => game.appid === pick.appId)) }))]
    : homeGames(games, appid => steamWindow().appStore?.GetAppOverviewByAppID?.(appid)).map(appid => ({ kind: "game" as const, appid })), [page, picks, cards, games]);
  const index = Math.min(focused, Math.max(0, items.length - 1));
  const heroAt = Math.min(rested, Math.max(0, items.length - 1));
  // The art follows focus once it has rested on a tile (HERO_DELAY_MS).
  React.useEffect(() => { const timer = window.setTimeout(() => setRested(index), HERO_DELAY_MS); return () => window.clearTimeout(timer); }, [index]);
  const heroOf = (item: RowItem | undefined): string[] => {
    if (!item) return [];
    if (item.kind === "console") { const url = consoleHero(item.card.slug); return url ? [url] : []; }
    const art = favoriteArt(item.kind === "game" ? item.appid : item.pick.appId, steamWindow().appStore);
    return item.kind === "pick" ? [...art.hero, ...art.portrait] : art.hero;
  };
  // Heroes: the focused console's first, then its neighbours, then the rest; game art of the neighbours preloaded.
  React.useEffect(() => {
    if (page !== "consoles") return;
    const near = [index, ...neighbours(index, items.length)].map(at => items[at]).filter(item => item?.kind === "console") as Array<{ kind: "console"; card: ConsoleCard }>;
    wantConsoleHeroes([...near.map(item => item.card.slug), ...cards.map(card => card.slug)]);
  }, [page, cards, index, items.length]);
  React.useEffect(() => { preload(neighbours(index, items.length).flatMap(at => items[at]?.kind === "console" ? [] : heroOf(items[at]).slice(0, 1))); }, [index, items]);
  // Screen two shows the focused console's games (for a club pick, the console that holds the game).
  React.useEffect(() => {
    if (page !== "consoles") return;
    const item = items[index];
    setFocusedConsole(item?.kind === "console" ? item.card.id : item?.kind === "pick" ? cards.find(card => card.games.some(game => game.appid === item.pick.appId))?.id ?? "" : "");
  }, [page, items, index, cards]);
  // A page switch moves focus to the new row's first tile (the old tile is gone).
  const switched = React.useRef(false);
  React.useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    setFocused(0); setRested(0);
    const timer = window.setTimeout(() => { try { root.current?.querySelector<HTMLElement>(".core-tile")?.focus(); } catch { /* Steam keeps its focus. */ } }, 0);
    return () => window.clearTimeout(timer);
  }, [page]);
  // 3.4.15 (item 30): the hero and its tint start at the screen's edges, whatever box Steam starts Home in.
  React.useLayoutEffect(() => watchFullBleed(root.current as HTMLElement | null), []);
  const onButtonDown = (event: any) => {
    const next = pageForButton(homePage(), event?.detail?.button);
    if (!next) return;
    event?.preventDefault?.(); event?.stopPropagation?.();
    switched.current = true;
    setHomePage(next);
  };
  const locale = getLocale();
  return <Focusable className="core-screen" ref={root} data-core-home-one={page} onButtonDown={onButtonDown}>
    <style>{homeScreenCss}</style>
    <Hero sources={heroOf(items[heroAt])} />
    <div className="core-screen-fade" data-core-backdrop="home-tint" />
    <PageTabs page={page} locale={locale} />
    {/* 3.4.20 (X13): both pages: the focused Recent game, console or club pick. */}
    <HeroTitle title={rowItemTitle(items[index])} />
    {!items.length
      ? <div className="core-row"><Focusable className={`core-tile${page === "consoles" ? " core-console" : ""} core-plain`} focusable={true} noFocusRing={true} autoFocus={autoFocus}
        aria-label={page === "consoles" ? coreHomeCopy(locale).consolesEmpty : ""} /></div>
      : <Focusable className="core-row" flow-children="row">
        {items.map((item, i) => {
          const first = autoFocus && i === 0, onFocus = () => setFocused(i);
          if (item.kind === "pick") return <PickTile key={itemKey(item)} pick={item.pick} autoFocus={first} onFocus={onFocus} />;
          if (item.kind === "console") return <ConsoleTile key={itemKey(item)} card={item.card} logo={item.card.slug ? pack?.logos?.[item.card.slug] : undefined}
            hero={consoleHero(item.card.slug)} tag={item.tag} autoFocus={first} onFocus={onFocus} />;
          return <GameTile key={itemKey(item)} appid={item.appid} autoFocus={first} onFocus={onFocus} />;
        })}
      </Focusable>}
  </Focusable>;
}

let heroRevision = 0;
subscribeConsoleHeroes(() => { heroRevision++; });
const consoleHeroRevision = () => heroRevision;

// The Consoles page's screen two: the focused console's recently played games as a portrait row; nothing else.
// 3.4.3: `asTab`: the Consoles page's Recents tab (Home and Consoles share one shape). The tab's name says what it is,
// so no label; the tab row above it is screen two's top row (coreUi.ts finds it as Home's tabbed page).
export function ConsoleScreenTwo({ getLocale, asTab = false }: { getLocale: () => string; asTab?: boolean }) {
  React.useSyncExternalStore(subscribeHomePage, focusedConsoleId, focusedConsoleId);
  const cards = useConsoleCards();
  const text = coreHomeCopy(getLocale());
  const card = cards.find(item => item.id === focusedConsoleId()) ?? cards[0];
  const games = (card?.games ?? []).slice(0, 16);
  // 3.4.19 (W23): the focused game's title above the shelf (Home's hero title, title only); none before a game is focused.
  const [focusedGame, setFocusedGame] = React.useState(0);
  const title = focusedGame ? heroTitleOf(steamWindow().appStore?.GetAppOverviewByAppID?.(focusedGame)) : "";
  return <div className={`core-two${asTab ? " core-two-tab" : ""}`} data-core-home-two={asTab ? undefined : "consoles"} data-core-console-recents={asTab ? "true" : undefined}>
    <style>{homeScreenCss}</style>
    {asTab ? null : <p className="core-two-label">{text.recentlyPlayed}</p>}
    {games.length ? <div className="core-recents-head" data-core-recents-head="">
      <HeroTitle title={title} />
      {card ? <span className="core-recents-context" data-core-recents-context="">{`${card.name} · ${recentsLabel(getLocale())}`}</span> : null}
    </div> : null}
    {games.length ? <Focusable className="core-two-row" flow-children="row">
      {games.map(game => <GameTile key={game.appid} appid={game.appid} onFocus={() => setFocusedGame(game.appid)} />)}
      {card ? <Focusable className="core-tile core-plain core-all" focusable={true} noFocusRing={true} aria-label={text.all}
        onActivate={() => openCollection(card.id)} onClick={() => openCollection(card.id)}><span className="core-tile-name">{text.all}</span></Focusable> : null}
    </Focusable> : <p className="core-two-empty">{text.empty}</p>}
  </div>;
}

class HomeScreenBoundary extends React.Component<{ fallback: any; children?: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.warn("[Core Home] Steam's recent games restored", error); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// What replaces Steam's recent games section: Core's screen one while Core UI is on and Steam's list was found,
// Steam's own row otherwise.
export function CoreHomeScreen({ native, games, autoFocus, getLocale }: { native: any; games?: number[]; autoFocus?: boolean; getLocale: () => string }) {
  const on = React.useSyncExternalStore(coreUiSetting.subscribe, coreUiSetting.get, coreUiSetting.get);
  if (!on || !games) return native;
  return <HomeScreenBoundary fallback={native}><HomeScreenOne games={games} autoFocus={autoFocus} getLocale={getLocale} /></HomeScreenBoundary>;
}
