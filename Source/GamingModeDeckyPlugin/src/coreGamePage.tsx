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
} from "./coreGameView";
import { core345Copy } from "./core345Locale";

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
        const next = planGameTabs(tabs, {
          activity: content => shortcut
            ? <>{<CoreShortcutActivity key="core-activity" appId={appId} />}{<CoreHltbCard key="core-hltb-activity" appId={appId} placement="activity" />}{content as any}</>
            : <>{<CoreHltbCard key="core-hltb-activity" appId={appId} placement="activity" />}{content as any}</>,
          info: content => <>{content as any}{<CoreHltbCard key="core-hltb-info" appId={appId} placement="info" />}</>,
        }) ?? (tabs !== props.tabs ? tabs : undefined);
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
      // 3.3.15: version 2 adds `style` (CORE_GAME_VIEW_STYLE, the whole look); every version 1 field stays.
      version: 2, style: CORE_GAME_VIEW_STYLE,
      tabs: GAME_VIEW_TABS, romTabs: ROM_TAB_ID_MAP, romPlan: ROM_TAB_PLAN, playbar: CORE_PLAYBAR_LAYOUT, playBar: CORE_PLAY_BAR,
      HowLongToBeat: CoreHltbCard, FavoriteButton: CoreFavoriteButton,
      lookup: (game: { name: string; appId?: number; rom?: boolean }) => hltbClient().lookup(game),
      // 3.3.13 (item 24): a YouTube walkthrough search in Steam's browser; The Collector passes the ROM's platform.
      openWalkthrough,
      // 3.4.19 (W19): the game view parity rules (CORE_GAME_PARITY) The Collector and Forge follow.
      parity: CORE_GAME_PARITY,
    });
  } catch { /* Optional. */ }
}
