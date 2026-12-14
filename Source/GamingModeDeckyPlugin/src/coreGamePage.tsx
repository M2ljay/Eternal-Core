// Eternal Core 3.3.12 (second pass): Core's parts of the game view (docs/eternal/CORE-UI.md, "3.3.12: the game view,
// second pass"). Steam games and The Collector's ROMs:
// - How long to beat (coreHltb.ts) as a card in Activity and in Game Info: on a Steam page Core's card goes first in
//   Steam's first tab and last in its Game Info tab, through Steam's tabbed page component (a memo, wrapped once at load
//   the way Forge adds its Mods tab; Forge's wrapper stays inside Core's); on a ROM page through The Collector's game
//   page registry (window.__eternalGamePage), as an Overview card.
// - The Favorite star in the play bar (Steam's Favorites collection), appended to Steam's AppButtons row by wrapping
//   the play section's component (a memo whose source names AppButtons). A ROM page draws its own play bar: The
//   Collector can render Core's star from window[Symbol.for("core.gameView")].FavoriteButton.
// Everything is fail-safe: a lookup or wrap that fails leaves Steam's page as Steam drew it, and Core UI off (or Core
// unloading) passes every render through untouched.

import { SP_REACT as React, DFL, fetchNoCors } from "./decky";
import { TbStar, TbStarFilled } from "react-icons/tb";
import { coreUiSetting } from "./coreUiSetting";
import { coreNote } from "./coreNotes";
import { favoritesCollection } from "./coreHomeTabs";
import { createHltbClient, formatHours, hltbProgress, type HltbClient, type HltbTimes } from "./coreHltb";
import {
  appIdFromPath, placeInRow, isFavoriteApp, isGameTabs, isMemo, isPlayBarSource, overviewAppId, planGameTabs, setFavoriteApp, drawFunction, isForwardRef, wrapForwardRef, unwrapForwardRef,
  innermost, sourceOf, unwrapMemo, walkthroughUrl, wrapMemo, CORE_PLAY_BAR, CORE_PLAYBAR_LAYOUT, GAME_VIEW_TABS, ROM_TAB_ID_MAP, ROM_TAB_PLAN, CORE_GAME_VIEW_STYLE,
  isShortcutApp, planShortcutTabs, shortcutActivityLines, CORE_GAME_PARITY,
  planCommunityContent, guideRows, shownGuideFilters, walkthroughStripState, type GuideFilter, type GuideRow,
} from "./coreGameView";
// 3.4.23 (AC3): Community's Walkthrough & Guides pane.
import { core3423Copy, fill3423 } from "./core3423Locale";
import { focusCssText, primaryCss } from "./coreFocus";
import { core345Copy } from "./core345Locale";
import { PLAYBAR_STILL_3428 } from "./corePages3428";
import { CoreGameSettings } from "./CoreGameSettings"; // 3.5.4 (Core game settings; 3.5.3's "This game" rows are its first group)

const { Focusable, DialogButton } = DFL as any;
const host = (): any => (typeof window === "undefined" ? {} : window);

// ---- Words ----

type Copy = { title: string; main: string; extras: string; completionist: string; through: string; beyond: string; noData: string;
  favorite: string; unfavorite: string; targets: Record<"main" | "extras" | "completionist", string> };
const en: Copy = { title: "How long to beat", main: "Main story", extras: "Main + extras", completionist: "Completionist",
  through: "About {n}% through {target}", beyond: "Past {target}'s usual length", noData: "No data",
  favorite: "Add to Favorites", unfavorite: "Remove from Favorites",
  targets: { main: "the main story", extras: "main + extras", completionist: "everything" } };
const copies: Record<string, Partial<Copy>> = {
  it: { title: "Quanto dura", main: "Storia principale", extras: "Storia + extra", completionist: "Completista", through: "Circa al {n}% di {target}",
    beyond: "Oltre la durata tipica di {target}", noData: "Nessun dato", favorite: "Aggiungi ai preferiti", unfavorite: "Rimuovi dai preferiti",
    targets: { main: "la storia principale", extras: "storia + extra", completionist: "tutto" } },
  de: { title: "Spieldauer", main: "Hauptstory", extras: "Story + Extras", completionist: "Komplettierung", through: "Etwa {n}% von {target}",
    beyond: "Über die übliche Länge von {target}", noData: "Keine Daten", favorite: "Zu Favoriten", unfavorite: "Aus Favoriten entfernen",
    targets: { main: "der Hauptstory", extras: "Story + Extras", completionist: "allem" } },
  fr: { title: "Durée de vie", main: "Histoire", extras: "Histoire + extras", completionist: "Complétionniste", through: "Environ {n}% de {target}",
    beyond: "Au-delà de la durée habituelle de {target}", noData: "Aucune donnée", favorite: "Ajouter aux favoris", unfavorite: "Retirer des favoris",
    targets: { main: "l'histoire", extras: "histoire + extras", completionist: "tout" } },
  es: { title: "Cuánto dura", main: "Historia principal", extras: "Historia + extras", completionist: "Completista", through: "Alrededor del {n}% de {target}",
    beyond: "Más allá de la duración habitual de {target}", noData: "Sin datos", favorite: "Añadir a favoritos", unfavorite: "Quitar de favoritos",
    targets: { main: "la historia principal", extras: "historia + extras", completionist: "todo" } },
  pt: { title: "Quanto dura", main: "História principal", extras: "História + extras", completionist: "Completista", through: "Cerca de {n}% de {target}",
    beyond: "Além da duração habitual de {target}", noData: "Sem dados", favorite: "Adicionar aos favoritos", unfavorite: "Remover dos favoritos",
    targets: { main: "a história principal", extras: "história + extras", completionist: "tudo" } },
};
export function gameViewCopy(locale?: string): Copy {
  const key = String(locale ?? host().LocalizationManager?.m_rgLocalesToUse?.[0] ?? "en").toLowerCase().slice(0, 2);
  const extra = copies[key] ?? {};
  return { ...en, ...extra, targets: { ...en.targets, ...(extra.targets ?? {}) } };
}

export function progressLine(copy: Copy, times: HltbTimes | undefined, playedMinutes: number): string | undefined {
  const progress = hltbProgress(times, playedMinutes);
  if (!progress) return undefined;
  const target = copy.targets[progress.target];
  const line = progress.beyond ? copy.beyond.replace("{target}", target) : copy.through.replace("{n}", String(progress.percent)).replace("{target}", target);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

// ---- How long to beat ----

let client: HltbClient | undefined;
export function hltbClient(): HltbClient {
  client ??= createHltbClient({
    fetch: typeof fetchNoCors === "function" ? (url, init) => fetchNoCors(url, init as any) as any : undefined,
    storage: (() => { try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; } })(),
    // 3.3.15 (G6): every step that fails is in the snapshot's notes (one note per kind of answer).
    log: line => { try { coreNote(`hltb:${line.replace(/"[^"]*"/g, "").slice(0, 60)}`, line); } catch { console.info(line); } },
  });
  return client;
}

function overviewOf(appid: number): any {
  try { return host().appStore?.GetAppOverviewByAppID?.(appid); } catch { return undefined; }
}
function playedMinutes(appid: number): number {
  const overview = overviewOf(appid);
  const value = Number(overview?.minutes_playtime_forever ?? overview?.nPlaytimeForever ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}
// Steam's shortcut ids (ROMs and other non-Steam games) have the top bit set.
const isShortcut = (appid: number) => isShortcutApp(appid, overviewOf(appid));

export function CoreHltbCard({ appId, name, rom, placement }: { appId: number; name?: string; rom?: boolean; placement: "activity" | "info" | "rom" }) {
  const title = name || String(overviewOf(appId)?.display_name ?? "");
  const game = { name: title, appId, rom: rom ?? isShortcut(appId) };
  const [times, setTimes] = React.useState<HltbTimes | null | undefined>(() => hltbClient().cached(game));
  React.useEffect(() => {
    let alive = true;
    if (times === undefined && title) void hltbClient().lookup(game).then(found => { if (alive) setTimes(found); });
    return () => { alive = false; };
  }, [appId, title]);
  // Nothing while looking up, and nothing when HowLongToBeat has no data: the card never holds the page up.
  if (!times) return null;
  const copy = gameViewCopy();
  const progress = progressLine(copy, times, playedMinutes(appId));
  const rows: Array<[string, number]> = [[copy.main, times.main], [copy.extras, times.extras], [copy.completionist, times.completionist]];
  return <Focusable className={`core-hltb-card core-hltb-${placement}`} data-core-hltb={placement} focusable={true} noFocusRing={true}
    aria-label={copy.title} onActivate={() => {}}>
    <div className="core-hltb-label">{copy.title}</div>
    <div className="core-hltb-lead"><span className="core-hltb-big">{formatHours(times.main || times.extras || times.completionist)}</span>{" "}
      <span>{times.main ? copy.main : times.extras ? copy.extras : copy.completionist}</span></div>
    <div className="core-hltb-rows">{rows.map(([label, value]) => <div key={label} className="core-hltb-row"><span>{label}</span><span>{formatHours(value)}</span></div>)}</div>
    {progress ? <div className="core-hltb-progress">{progress}</div> : null}
  </Focusable>;
}

// ---- 3.4.5: a non-Steam game's Activity ----

// Core's summary of what Steam knows about a non-Steam game (last played, play time), first in its Activity: the tab is
// never only another plugin's card (the 3.4.4 tour: Nuvio's Activity was Forge's Mods card alone).
export function CoreShortcutActivity({ appId }: { appId: number }) {
  const overview = overviewOf(appId);
  const locale = String(host().LocalizationManager?.m_rgLocalesToUse?.[0] ?? "en");
  const words = core345Copy(locale);
  const when = (seconds: number) => { try { return new Date(seconds * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); } catch { return ""; } };
  const lines = shortcutActivityLines(overview, words, when, minutes => formatHours(minutes / 60));
  return <Focusable className="core-hltb-card core-activity-card" data-core-activity="shortcut" focusable={true} noFocusRing={true} aria-label={words.activity} onActivate={() => {}}>
    <div className="core-hltb-label">{words.activity}</div>
    <div className="core-hltb-rows">{lines.map(line => <div key={line} className="core-hltb-row"><span>{line}</span></div>)}</div>
  </Focusable>;
}

// ---- 3.4.23 (AC3; Vonn and Gemini 01:21): Community holds Walkthrough & Guides ----
// The tab keeps its name and place; its content on a Steam game's page is this pane (Steam's community hub is not drawn):
// a subtle crimson-tinted Walkthrough strip (Continue / Resume when Core's Walkthrough was opened for the game before,
// Start otherwise: Core remembers only when it was last opened, it keeps no progress), filter pills for the kinds Core
// can offer, and hairline guide rows: Core's Walkthrough (YouTube searches for the game: the walkthrough, achievements,
// bosses) and Steam's community guides for the game (all, or searched for checklists). Each row opens in Steam's own
// browser (Core has no inline reader). The Mods tab is Forge's, Steam and ROM pages alike: Core adds nothing to it.
export const CORE_COMMUNITY_CSS = `
.core-community-guides{display:flex;flex-direction:column;gap:14px;padding:6px 0 28px;background:transparent}
.core-walkthrough-strip{display:flex;align-items:center;gap:18px;padding:14px 16px 14px 18px;border-radius:6px;background:rgba(224,49,74,.09);border:1px solid rgba(224,49,74,.24)}
.core-walkthrough-strip .core-walkthrough-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
.core-walkthrough-strip .core-walkthrough-kicker{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#EA5A68}
.core-walkthrough-strip b{font-size:18px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-walkthrough-strip small{font-size:13px;color:#9AA4AE}
.core-walkthrough-strip .DialogButton{flex:0 0 auto;width:auto!important;min-width:190px!important;height:42px!important;min-height:42px!important;padding:0 18px!important;border-radius:4px!important;border:0!important}
${primaryCss(".core-walkthrough-strip .DialogButton", [".core-walkthrough-strip .DialogButton.gpfocus", ".core-walkthrough-strip .DialogButton:focus-visible"])}
.core-walkthrough-strip .DialogButton{background-color:#23282E!important}
.core-walkthrough-strip .DialogButton.gpfocus,.core-walkthrough-strip .DialogButton:focus-visible{background-color:#E0314A!important}
.core-guide-filters{display:flex;flex-wrap:wrap;gap:8px}
.core-guide-filters .DialogButton.core-guide-pill{width:auto!important;min-width:0!important;height:34px!important;min-height:34px!important;padding:0 16px!important;border-radius:999px!important;border:0!important;
  background:rgba(255,255,255,.06)!important;background-image:none!important;color:#D6DCE4!important;font-size:14px!important;font-weight:600;box-shadow:none!important}
.core-guide-filters .DialogButton.core-guide-pill[aria-pressed="true"]{color:#FFFFFF!important;${focusCssText("under", { important: true })}}
.core-guide-filters .DialogButton.core-guide-pill:is(.gpfocus,:focus-visible){${focusCssText("under", { important: true })}}
.core-guide-rows{display:flex;flex-direction:column}
.core-guide-rows .DialogButton.core-guide-row{width:100%!important;min-width:0!important;height:auto!important;min-height:52px!important;padding:10px 16px 10px 18px!important;display:flex!important;align-items:center;justify-content:space-between;gap:16px;
  border-radius:5px!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.07)!important;background:transparent!important;background-image:none!important;box-shadow:none!important;text-align:left;color:#FFFFFF!important;font-size:16px!important;font-weight:500}
.core-guide-rows .DialogButton.core-guide-row .core-guide-source{font-size:13px;color:#9AA4AE;white-space:nowrap}
.core-guide-rows .DialogButton.core-guide-row:is(.gpfocus,:focus-visible){${focusCssText("row", { important: true })};border-bottom-color:transparent!important}
${CORE_COMMUNITY_ROM_CSS_3425()}`;
// 3.4.25 (AF4, tour 3.4.24 33-game-rom-community): on a ROM page the same pane (div.core-community-guides
// [data-core-community-guides="rom"]) drew its rows and pills as grey slabs (rgb(42,47,54), 9 px radius, steel 16 px / 500)
// and Start Walkthrough in #2A2F36: The Collector's page sheet paints every plain button of its page,
// `.romm-core-page button.DialogButton:not([class*="romm-"]):not([style*="background"])` (specificity 0,4,1), which out-ranks
// the pane's own rules (0,3,0 and less). The pane's rules are repeated here scoped by the pane's own marks (each one is
// proven on the snapshot: data-core-community-guides, data-core-walkthrough-strip, data-core-guide-filters,
// data-core-guide-rows), so they rank 0,5,0 and up and the ROM pane draws exactly as Steam's: plain hairline rows on the
// stars, pills on the faint fill, Start Walkthrough gunmetal #23282E at rest and crimson with the white line focused.
// Nothing changes on Steam's page (the same values, now at a higher rank). No change in The Collector is needed.
export function CORE_COMMUNITY_ROM_CSS_3425(): string {
  // A function, not a constant: CORE_COMMUNITY_CSS above is built at load time and calls it.
  const P = ".core-community-guides[data-core-community-guides]";
  const strip = `${P} .core-walkthrough-strip[data-core-walkthrough-strip] .DialogButton`;
  const pill = `${P} .core-guide-filters[data-core-guide-filters] .DialogButton.core-guide-pill`;
  const row = `${P} .core-guide-rows[data-core-guide-rows] .DialogButton.core-guide-row`;
  return `/* 3.4.25 (AF4) */
${strip}{flex:0 0 auto!important;width:auto!important;min-width:190px!important;height:42px!important;min-height:42px!important;padding:0 18px!important;border-radius:4px!important;border:0!important;font-size:16px!important;font-weight:400!important}
${primaryCss(strip, [`${strip}.gpfocus`, `${strip}:focus-visible`])}
${strip}{background-color:#23282E!important}
${strip}.gpfocus,${strip}:focus-visible{background-color:#E0314A!important}
${pill}{width:auto!important;min-width:0!important;height:34px!important;min-height:34px!important;padding:0 16px!important;border-radius:999px!important;border:0!important;
  background:rgba(255,255,255,.06)!important;background-image:none!important;color:#D6DCE4!important;font-size:14px!important;font-weight:600!important;box-shadow:none!important}
${pill}[aria-pressed="true"]{color:#FFFFFF!important;${focusCssText("under", { important: true })}}
${pill}:is(.gpfocus,:focus-visible){${focusCssText("under", { important: true })}}
${row}{width:100%!important;min-width:0!important;height:auto!important;min-height:52px!important;padding:10px 16px 10px 18px!important;display:flex!important;align-items:center;justify-content:space-between;gap:16px;
  border-radius:5px!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.07)!important;background:transparent!important;background-image:none!important;box-shadow:none!important;text-align:left;color:#FFFFFF!important;font-size:16px!important;font-weight:500!important}
${row}:is(.gpfocus,:focus-visible){${focusCssText("row", { important: true })};border-bottom-color:transparent!important}
`;
}
const gameLocale = () => String(host().LocalizationManager?.m_rgLocalesToUse?.[0] ?? "en");
export const WALKTHROUGH_OPENED_KEY = "core.walkthrough.opened.";
// 3.4.24 (AD3): a ROM drawn through core.gameView.WalkthroughGuides may have no app id: its title (and console) keys it.
export function walkthroughKey(appId: unknown, title?: unknown, platform?: unknown): string {
  const id = Number(appId);
  if (Number.isFinite(id) && id > 0) return `${WALKTHROUGH_OPENED_KEY}${Math.trunc(id)}`;
  const words = [title, platform].map(value => String(value ?? "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 80)).filter(Boolean);
  return words.length ? `${WALKTHROUGH_OPENED_KEY}t:${words.join("|")}` : "";
}
function readWalkthroughOpened(key: string): number {
  if (!key) return 0;
  try { return Number(host().localStorage?.getItem?.(key)) || 0; } catch { return 0; }
}
function markWalkthroughOpened(key: string): number {
  const now = Date.now();
  if (key) { try { host().localStorage?.setItem?.(key, String(now)); } catch { /* Not remembered. */ } }
  return now;
}
function openGuideUrl(row: GuideRow) {
  const nav = (DFL as any).Navigation;
  try { if (row.kind === "steam" && typeof nav?.NavigateToSteamWeb === "function") nav.NavigateToSteamWeb(row.url); else nav?.NavigateToExternalWeb?.(row.url); } catch { /* Stays. */ }
}
// 3.4.24 (AD3, tour 3.4.23 25: the Steam page scrolled sideways, the tab row from "ITY", guide titles off-screen left):
// Steam slides a newly opened tab's content in from the side (tabbedpage ContentTransition, a transform) and Core's pane
// takes the focus while it is still out at the right; Steam then scrolls every scroller above the focus sideways to
// bring it in, the page's own scroller (overflow-x hidden, but scrollable by script) included, and nothing scrolls it
// back. The stylesheet clips the slide (game-community-scroll-3424); this keeps any scroller above the pane that never
// shows a horizontal scroll at scrollLeft 0, on the scroll itself (before the frame is painted) and whenever the pane
// takes the focus. Same on The Collector's ROM page.
export function resetSideScroll(pane: any): number {
  let reset = 0;
  try {
    const view = pane?.ownerDocument?.defaultView;
    for (let node = pane?.parentElement; node && node !== pane.ownerDocument?.body; node = node.parentElement) {
      if (!(Number(node.scrollLeft) > 0)) continue;
      const style = view?.getComputedStyle?.(node);
      if (/auto|scroll/.test(String(style?.overflowX ?? ""))) continue;
      node.scrollLeft = 0; reset++;
    }
  } catch { /* Left where it is. */ }
  return reset;
}
function useNoSideScroll(ref: { current: any }) {
  React.useEffect(() => {
    const pane = ref.current;
    const doc = pane?.ownerDocument;
    if (!pane || !doc) return;
    const onScroll = (event: any) => { try { const target = event?.target; if (target && target !== doc && target.contains?.(pane) && Number(target.scrollLeft) > 0) resetSideScroll(pane); } catch { /* Stays. */ } };
    const onFocus = () => { try { doc.defaultView?.requestAnimationFrame?.(() => resetSideScroll(pane)); } catch { resetSideScroll(pane); } };
    resetSideScroll(pane);
    try { doc.addEventListener("scroll", onScroll, true); pane.addEventListener("focusin", onFocus); } catch { /* No events. */ }
    return () => { try { doc.removeEventListener("scroll", onScroll, true); pane.removeEventListener("focusin", onFocus); } catch { /* Gone. */ } };
  }, [ref.current]);
}
// 3.4.24 (AD3, joint list 6): the pane itself, for a Steam game (CoreCommunityGuides) and, published on core.gameView as
// WalkthroughGuides, for The Collector's ROM page: { title, appId?, platform? }. Without a title and without Steam's
// guides (a ROM, a shortcut) there is nothing to offer and nothing is drawn.
// The Collector passes { appId, name, platform, rom: true }; `title` is accepted for `name` too. rom: true (or a platform)
// means a ROM: no Steam-only rows (Steam's guides, its checklists).
export function CoreWalkthroughGuides({ name: given, title, appId, platform, rom }: { name?: string; title?: string; appId?: number; platform?: string; rom?: boolean }) {
  const words = core3423Copy(gameLocale());
  const name = String(given ?? title ?? "").trim();
  const console = String(platform ?? "").trim();
  const rows = guideRows(name, rom ? 0 : appId, console);
  const filters = shownGuideFilters(rows);
  const key = walkthroughKey(appId, name, console);
  const ref = React.useRef<any>(null);
  const [filter, setFilter] = React.useState<GuideFilter>("all");
  const [opened, setOpened] = React.useState<number>(() => readWalkthroughOpened(key));
  React.useEffect(() => { setOpened(readWalkthroughOpened(key)); setFilter("all"); }, [key]);
  useNoSideScroll(ref);
  if (!rows.length) return null;
  const strip = walkthroughStripState(opened, Date.now());
  const resume = () => { if (openWalkthrough(name, console || undefined)) setOpened(markWalkthroughOpened(key)); };
  const label: Record<GuideFilter, string> = { all: words.fAll, walkthroughs: words.fWalkthroughs, trophies: words.fTrophies, checklists: words.fChecklists };
  const heading: Record<string, string> = { walkthrough: words.gWalkthrough, "steam-guides": words.gSteamGuides, achievements: words.gAchievements, bosses: words.gBosses, "steam-checklists": words.gChecklists };
  const open = (row: GuideRow) => { openGuideUrl(row); if (row.id === "walkthrough") setOpened(markWalkthroughOpened(key)); };
  return <Focusable ref={ref} className="core-community-guides" data-core-community-guides={rom || console ? "rom" : "steam"} flow-children="column">
    <style>{CORE_COMMUNITY_CSS}</style>
    {name ? <Focusable className="core-walkthrough-strip" data-core-walkthrough-strip={strip.state} flow-children="row">
      <div className="core-walkthrough-text">
        <span className="core-walkthrough-kicker">{strip.state === "continue" ? words.continueWalkthrough : words.walkthroughStrip}</span>
        <b>{name}</b>
        <small>{strip.state === "continue" ? (strip.days === 0 ? words.lastOpenedToday : fill3423(words.lastOpenedDays, { n: strip.days })) : words.sYoutube}</small>
      </div>
      <DialogButton onClick={resume}>{strip.state === "continue" ? words.resumeWalkthrough : words.startWalkthrough}</DialogButton>
    </Focusable> : null}
    {filters.length > 2 ? <Focusable className="core-guide-filters" data-core-guide-filters={filter} flow-children="row">
      {filters.map(id => <DialogButton key={id} className="core-guide-pill" data-core-guide-filter={id} aria-pressed={filter === id}
        onClick={() => setFilter(id)} onGamepadFocus={() => setFilter(id)}>{label[id]}</DialogButton>)}
    </Focusable> : null}
    <Focusable className="core-guide-rows" data-core-guide-rows="" flow-children="column">
      {rows.filter(row => filter === "all" || row.filter === filter).map(row => <DialogButton key={row.id} className="core-guide-row" data-core-guide-row={row.id} onClick={() => open(row)}>
        <span>{heading[row.id] ?? row.id}</span><span className="core-guide-source">{row.kind === "youtube" ? words.sYoutube : words.sSteam}</span>
      </DialogButton>)}
    </Focusable>
  </Focusable>;
}
// A Steam game's Community tab: the pane for the game Steam shows.
export function CoreCommunityGuides({ appId }: { appId: number }) {
  const name = String(overviewOf(appId)?.display_name ?? "").trim();
  return <CoreWalkthroughGuides name={name} appId={appId} />;
}
const isCoreCommunity = (content: unknown) => { try { return (content as any)?.type === CoreCommunityGuides; } catch { return false; } };

// ---- The Favorite star ----

function favorites(): { store: any; collection: any } {
  const store = host().collectionStore;
  return { store, collection: favoritesCollection(store) };
}

export function CoreFavoriteButton({ appId }: { appId: number }) {
  const read = () => isFavoriteApp(favorites().collection, appId);
  const [on, setOn] = React.useState<boolean>(read);
  React.useEffect(() => { setOn(read()); }, [appId]);
  const copy = gameViewCopy();
  const toggle = () => {
    const { store, collection } = favorites();
    const overview = overviewOf(appId);
    if (!overview) return;
    if (setFavoriteApp(store, collection, overview, !on)) setOn(!on);
    // Steam updates the collection a moment later: read it back.
    host().setTimeout?.(() => setOn(read()), 400);
  };
  return <DialogButton key="core-favorite" className="core-favorite-btn" data-core-favorite={on ? "on" : "off"} aria-pressed={on}
    aria-label={on ? copy.unfavorite : copy.favorite} onClick={toggle} noFocusRing={true}>
    {on ? <TbStarFilled /> : <TbStar />}
  </DialogButton>;
}

// ---- Steam's page: the tabbed page and the play section ----

let unloaded = false;
const wrapped = new Set<any>();
const logged = new Set<string>();
function logOnce(key: string, line: string) { if (!logged.has(key)) { logged.add(key); console.info(line); } }

function routeAppId(): number {
  try {
    const main = host().SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance ?? (DFL as any).Router?.WindowStore?.GamepadUIMainWindowInstance;
    return appIdFromPath(main?.m_history?.location?.pathname ?? main?.BrowserWindow?.location?.pathname);
  } catch { return 0; }
}
const active = () => !unloaded && coreUiSetting.get();

// Core's resolved class maps (coreUi.ts publishes them): the AppButtons row's classes, every duplicate module's.
function appButtonsClasses(): string[] {
  try {
    const value = host()[Symbol.for("core.ui.classMaps")];
    const maps = typeof value === "function" ? value() : value;
    return String(maps?.appdetails?.AppButtons ?? "").split("|").map(part => part.trim().split(/\s+/)[0]).filter(Boolean);
  } catch { return []; }
}

function tabbedWrapper(original: (...args: any[]) => any) {
  return function CoreTabbedPage(this: any, props: any, ...rest: any[]) {
    if (!active()) return original.call(this, props, ...rest);
    try {
      const route = routeAppId();
      if (route && isGameTabs(props?.tabs, route)) {
        const appId = overviewAppId({ props: { children: props.tabs.map((tab: any) => tab.content) } }) || route;
        // 3.4.5: a non-Steam game loses the tabs Steam leaves empty for it (Community), and its Activity opens with
        // Core's summary of what Steam knows.
        const shortcut = isShortcut(appId);
        const tabs = (shortcut ? planShortcutTabs(props.tabs) : undefined) ?? props.tabs;
        // 3.4.23 (AC3): a Steam game's Community tab keeps its name and holds Core's Walkthrough & Guides (Forge's Mods tab is
        // left as Forge draws it).
        const swapped = shortcut ? undefined : planCommunityContent(tabs, () => <CoreCommunityGuides key="core-community-guides" appId={appId} />, isCoreCommunity);
        const shown = swapped ?? tabs;
        const next = planGameTabs(shown, {
          activity: content => shortcut
            ? <>{<CoreShortcutActivity key="core-activity" appId={appId} />}{<CoreHltbCard key="core-hltb-activity" appId={appId} placement="activity" />}{content as any}</>
            : <>{<CoreHltbCard key="core-hltb-activity" appId={appId} placement="activity" />}{content as any}</>,
          // 3.5.3 (Living room): "This game", the game's own settings, under How long to beat (CoreThisGame.tsx).
          // 3.5.4: Core game settings (CoreGameSettings.tsx), whose first group is that "This game".
          info: content => <>{content as any}{<CoreHltbCard key="core-hltb-info" appId={appId} placement="info" />}{<CoreGameSettings key="core-game-settings" appId={appId} locale={gameLocale()} />}</>,
        }) ?? (shown !== props.tabs ? shown : undefined);
        if (next) return original.call(this, { ...props, tabs: next }, ...rest);
      }
    } catch (error) { logOnce("tabs", `[Core] game view: Steam's tabs left as they are (${String(error)})`); }
    return original.call(this, props, ...rest);
  };
}

function playBarWrapper(original: (...args: any[]) => any) {
  return function CorePlaySection(this: any, props: any, ...rest: any[]) {
    const out = original.call(this, props, ...rest);
    if (!active()) return out;
    try {
      const appId = Number(props?.overview?.appid ?? props?.appid ?? props?.details?.unAppID) || routeAppId();
      // 3.3.14: first in the row (the controller reaches it first, as it is drawn), found below the play section's
      // own output too (placeInRow); where it could not be placed the snapshot's notes say so.
      if (appId > 0) {
        const classes = appButtonsClasses();
        const result = placeInRow(out, classes, <CoreFavoriteButton key="core-favorite" appId={appId} />);
        // 3.3.15: each outcome noted once, so a TV snapshot says whether the star was placed.
        coreNote(`game-view:star:${result}`, `[Core] game view: the Favorite star ${result === "missing" ? "found no AppButtons row" : result} (${classes.length} class name(s) known)`);
      }
    } catch (error) { logOnce("playbar", `[Core] game view: no Favorite star (${String(error)})`); }
    return out;
  };
}

// Every module Steam's loader exposes, once (the finder is handed each; it never accepts).
function steamModules(): any[] {
  const out: any[] = [];
  const take = (module: any) => { if (module && (typeof module === "object" || typeof module === "function") && out.length < 40000) out.push(module); return undefined; };
  try { (DFL as any).findModuleChild?.(take); } catch { /* Keep what was found. */ }
  return out;
}

// 3.3.15: memos, forwardRefs and memos of forwardRefs (Steam's play section may be any of them).
function memoExports(module: any): any[] {
  const out: any[] = [];
  for (const candidate of [module, module?.default]) {
    if (!candidate || typeof candidate !== "object") continue;
    let keys: string[] = [];
    try { keys = Object.keys(candidate); } catch { continue; }
    for (const key of keys.slice(0, 200)) { try { const value = candidate[key]; if (isMemo(value) || drawFunction(value)) out.push(value); } catch { /* Skip. */ } }
  }
  return out;
}

// Wraps Steam's tabbed page (every copy, plus @decky/ui's Tabs) and the play section, once.
export function installCoreGamePage(): () => void {
  unloaded = false;
  try {
    const memos = new Set<any>();
    try { if (isMemo((DFL as any).Tabs)) memos.add((DFL as any).Tabs); } catch { /* No Tabs export. */ }
    let playBars = 0, named = 0, sections = 0;
    for (const module of steamModules()) {
      for (const memo of memoExports(module)) {
        const src = sourceOf(innermost(drawFunction(memo)));
        if (src.includes("AppButtons")) named++;
        if (src.includes("PlaySection")) sections++;
        if (isMemo(memo) && src.includes("TabRowTabs") && src.includes("activeTab")) memos.add(memo);
        else if (isPlayBarSource(src)) {
          const done = isMemo(memo) ? wrapMemo(memo, playBarWrapper) : isForwardRef(memo) || drawFunction(memo) ? wrapForwardRef(memo, playBarWrapper) : false;
          if (done) { wrapped.add(memo); playBars++; }
        }
      }
    }
    for (const memo of memos) if (wrapMemo(memo, tabbedWrapper)) wrapped.add(memo);
    // 3.3.15 (G2): in the snapshot's notes, not only the console (which no file keeps): how many components were found.
    coreNote("game-view:install", `[Core] game view: ${memos.size} tabbed page component(s), ${playBars} play section component(s) wrapped; ` +
      `${named} component(s) name AppButtons, ${sections} name PlaySection`);
    if (!playBars) logOnce("no-playbar", "[Core] game view: Steam's play section component not found; no Favorite star on Steam pages");
  } catch (error) { console.warn("[Core] game view: Steam's page left as it is", error); }
  const stopRom = registerRomCard();
  publishGameView();
  return () => {
    unloaded = true;
    for (const memo of wrapped) { if (!unwrapMemo(memo)) unwrapForwardRef(memo); }
    wrapped.clear();
    stopRom();
    try { delete host()[Symbol.for("core.gameView")]; } catch { /* Gone. */ }
  };
}

// ---- The Collector's ROM page ----

const ROM_CARD_ID = "core.hltb";
function registerRomCard(): () => void {
  let unregister: (() => void) | undefined;
  const register = () => {
    try {
      const registry = host().__eternalGamePage;
      if (!registry || typeof registry.register !== "function") return;
      unregister?.();
      unregister = registry.register({
        id: ROM_CARD_ID, kind: "overviewCard", order: 50,
        label: (locale: string) => gameViewCopy(locale).title,
        isAvailable: () => active(),
        render: (ctx: any) => <CoreHltbCard key={`core-hltb-rom-${ctx?.romId}`} appId={Number(ctx?.appId) || 0} name={String(ctx?.name ?? "")} rom={true} placement="rom" />,
      });
    } catch (error) { logOnce("rom", `[Core] game view: The Collector's page registry refused Core's card (${String(error)})`); }
  };
  register();
  // The Collector may load after Core: it announces its registry.
  const onReady = () => register();
  try { host().addEventListener?.("eternal_game_page_ready", onReady); } catch { /* No events. */ }
  return () => {
    try { host().removeEventListener?.("eternal_game_page_ready", onReady); } catch { /* Gone. */ }
    try { unregister?.(); } catch { /* Gone. */ }
    unregister = undefined;
  };
}

// 3.3.13 (item 24): opens the walkthrough search in Steam's own browser (Big Picture's, or the overlay's in a game).
export function openWalkthrough(title: string, platform?: string): boolean {
  const url = walkthroughUrl(title, platform);
  if (!url) return false;
  try { (DFL as any).Navigation?.NavigateToExternalWeb?.(url); return true; } catch { return false; }
}

// What another plugin (The Collector) can use to draw the same game view: the five tab names, where each ROM part goes,
// Core's How long to beat card and Favorite star (React components; same React as Steam's), and the lookup itself.
function publishGameView() {
  try {
    host()[Symbol.for("core.gameView")] = Object.freeze({
      // 3.3.15: version 2 adds `style` (CORE_GAME_VIEW_STYLE, the whole look); every version 1 field stays. 3.4.24: version 3
      // adds WalkthroughGuides; every earlier field stays.
      version: 3, style: CORE_GAME_VIEW_STYLE,
      tabs: GAME_VIEW_TABS, romTabs: ROM_TAB_ID_MAP, romPlan: ROM_TAB_PLAN, playbar: CORE_PLAYBAR_LAYOUT, playBar: CORE_PLAY_BAR,
      HowLongToBeat: CoreHltbCard, FavoriteButton: CoreFavoriteButton,
      lookup: (game: { name: string; appId?: number; rom?: boolean }) => hltbClient().lookup(game),
      // 3.3.13 (item 24): a YouTube walkthrough search in Steam's browser; The Collector passes the ROM's platform.
      openWalkthrough,
      // 3.4.19 (W19): the game view parity rules (CORE_GAME_PARITY) The Collector and Forge follow.
      parity: CORE_GAME_PARITY,
      // 3.4.24 (AD3, joint list 6; version 3): Community's Walkthrough & Guides pane, the one a Steam game's Community tab
      // shows, for The Collector's ROM page: <WalkthroughGuides title="…" platform="…" appId={…} />. title: the game's
      // name (required for the strip and the YouTube rows); platform: the ROM's console, added to every YouTube search
      // (and no Steam guide rows then); appId: the Steam app id (a Steam game's Steam guide rows) or the ROM's shortcut id
      // (only remembers when its walkthrough was last opened). Draws nothing when it has nothing to offer.
      WalkthroughGuides: CoreWalkthroughGuides,
      // 3.4.28 (BA3/BC5): Core holds the page scroller at its top while the focus moves between play-bar controls on
      // screen one, on Steam's page and a ROM's alike (the bar carries data-core-playbar-still meanwhile). A plugin never
      // scrolls the page for such a move; leaving the bar (Down) is its own screen-two slide, as before. Added field.
      playBarStill: PLAYBAR_STILL_3428,
    });
  } catch { /* Optional. */ }
}
