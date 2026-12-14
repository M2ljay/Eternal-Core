// Eternal Core 3.5.5: Search everything, the Steam-bound half (core3505Search.ts holds the pure half). Each source is
// optional and guarded: one that is missing or throws answers "not available" and the others still show.
// - Games and ROMs: Steam's own app overviews (appStore.allApps); a non-Steam shortcut in The Collector's collections
//   (coreApps.tsx collectorAppIds3427) or one its mods bridge calls a ROM (isRomApp) is a ROM. A press opens the game's page.
// - Music: Awesome Mix when it is loaded (Decky's plugin list, or its public now-playing record): its full-screen player,
//   YouTube Music (with podcasts and playlists) and Your Music by their routes, and the track playing now. Awesome Mix
//   exposes no library search to other plugins, so its tracks are not listed one by one.
// - Mods: The Collector's mods bridge (window.__eternalCollectorMods, v1) for the ROMs played last (and the one running):
//   each target's label and the names of the mods installed in it. Target paths are never read into a result.
// - Core settings, Steam settings, Quick Access: core3505Search.ts's catalogues (Steam's own page titles once the
//   settings merge has recorded them). A Core settings row is jumped to: the page opens, then the row is found by its
//   mark (else by its label), scrolled to and focused.
// - Ask Jarvis: the query goes to Jarvis (main.py core_jarvis_chat) and Jarvis's Quick Access tab opens, where his
//   answer shows. Nothing is sent before the user picks it.
import { DFL } from "./decky";
import { call } from "./controlBackend";
import { logToAgent } from "./api";
import { collectorAppIds3427 } from "./coreApps";
import { isPlayable, SHORTCUT_APP_TYPE } from "./core3503Players";
import { runningAppId } from "./core3503PlayersRuntime";
import { openSettingsLink, requestHealthSubPage } from "./dashboardSections";
import { requestQuickPane, type QuickPane } from "./coreQuickPanel";
import { jarvisMenuStore } from "./jarvisPresence";
import { focusTarget } from "./coreSettingsNav3424";
import { settingsMergeStatus } from "./coreSettingsMerge";
import { reportError } from "./core3505ErrorsRuntime";
import { CORE_TAB_3505, JARVIS_TAB_3505, quickItems, searchWords3505, settingsItems, steamSettingsItems, type SearchAction, type SearchItem, type SearchSource } from "./core3505Search";

const host = () => window as any;
const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };
const log = (line: string) => { try { logToAgent(`Core 3.5.5: ${line}`); } catch { /* Diagnostics only. */ } };
const listOf = (value: any): any[] => safe(() => Array.isArray(value) ? value : value && typeof value.values === "function" ? Array.from(value.values()) : [], [] as any[]);
const navigation = () => safe(() => (DFL as any).Navigation, undefined as any);

// ---- Games and ROMs ----

type LibraryCache = { at: number; games: SearchItem[]; roms: SearchItem[] };
let library: LibraryCache | undefined;
const LIBRARY_TTL_MS = 60_000;
export function readLibrary(locale: string, now = Date.now()): LibraryCache {
  if (library && now - library.at < LIBRARY_TTL_MS) return library;
  const words = searchWords3505(locale);
  const apps = listOf(safe(() => host().appStore?.allApps ?? host().collectionStore?.allAppsCollection?.allApps, []));
  if (!apps.length) throw new Error("no library");
  const collector = safe(() => collectorAppIds3427(host().collectionStore), new Set<number>());
  const bridge = safe(() => host().__eternalCollectorMods, undefined as any);
  const running = safe(() => runningAppId(), 0);
  const games: SearchItem[] = [], roms: SearchItem[] = [];
  for (const app of apps.slice(0, 20000)) {
    try {
      if (!isPlayable(app) || app?.visible_in_game_list === false) continue;
      const appid = Number(app?.appid ?? app?.unAppID);
      const title = String(app?.display_name ?? app?.strDisplayName ?? "").replace(/[\u0000-\u001f]/g, "").trim();
      if (!title) continue;
      const shortcut = Number(app?.app_type) === SHORTCUT_APP_TYPE || appid >= 0x80000000;
      const rom = shortcut && (collector.has(appid) || safe(() => bridge?.isRomApp?.(appid) === true, false));
      const played = Number(app?.rt_last_time_played ?? 0) || 0;
      // Recently played and installed games come first among equal matches.
      const boost = (played > 0 ? Math.min(30, Math.max(0, 30 - Math.floor((now / 1000 - played) / 86400))) : 0) + (app?.installed === true || shortcut ? 8 : 0);
      const subtitle = appid === running ? words.playing : rom ? words.roms : shortcut ? "" : app?.installed === false ? words.notInstalled : app?.installed === true ? words.installed : "";
      const item: SearchItem = { id: `app:${appid}`, group: rom ? "roms" : "games", title: title.slice(0, 120), subtitle, boost, action: { kind: "game", appid } };
      (rom ? roms : games).push(item);
    } catch { /* Next app. */ }
  }
  library = { at: now, games, roms };
  return library;
}
export const forgetLibrary = () => { library = undefined; };

// ---- Music (Awesome Mix) ----

export const MIX_ROUTES = { player: "/awesome-mix/fullscreen", youtube: "/awesome-mix/youtube-music-big-picture", local: "/awesome-mix/local-music-big-picture" } as const;
export function awesomeMixLoaded(): boolean {
  const inventory = safe(() => host().DeckyPluginLoader?.deckyState?.publicState?.(), undefined as any);
  const name = (item: any) => String(typeof item === "string" ? item : item?.name ?? "").toLowerCase();
  const listed = listOf(inventory?.plugins).some(item => /awesome mix|eternal-mix/.test(name(item)));
  const disabled = listOf(inventory?.disabledPlugins).some(item => /awesome mix|eternal-mix/.test(name(item)));
  return !disabled && (listed || !!safe(() => host().__eternalAwesomeMixNowPlaying, undefined));
}
export function musicItems(locale: string): SearchItem[] {
  if (!awesomeMixLoaded()) throw new Error("Awesome Mix is not loaded");
  const words = searchWords3505(locale);
  const out: SearchItem[] = [
    { id: "music:mix", group: "music", title: words.openMix, terms: ["awesome mix", "music", "player", "now playing", "lyrics", "eternal mix"], action: { kind: "route", route: MIX_ROUTES.player } },
    { id: "music:youtube", group: "music", title: words.youtubeMusic, terms: ["ytm", "youtube", "podcasts", "playlists", "music", "songs"], action: { kind: "route", route: MIX_ROUTES.youtube } },
    { id: "music:local", group: "music", title: words.yourMusic, terms: ["local music", "local files", "mp3", "flac", "my music", "music library"], action: { kind: "route", route: MIX_ROUTES.local } },
  ];
  const now = safe(() => host().__eternalAwesomeMixNowPlaying, undefined as any);
  const title = typeof now?.title === "string" ? now.title.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120) : "";
  if (title) {
    const artist = typeof now?.artist === "string" ? now.artist.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80) : "";
    out.push({ id: "music:now", group: "music", title, subtitle: [words.nowPlaying, artist].filter(Boolean).join(" · "), terms: [artist, "now playing", "current song"].filter(Boolean), boost: 20, action: { kind: "route", route: MIX_ROUTES.player } });
  }
  return out;
}

// ---- Mods (The Collector's mods bridge) ----

type ModsCache = { at: number; items: SearchItem[] };
let mods: ModsCache | undefined;
const MODS_TTL_MS = 120_000;
export const MODS_GAMES = 4;
export async function modItems(locale: string, now = Date.now()): Promise<SearchItem[]> {
  const bridge = safe(() => host().__eternalCollectorMods, undefined as any);
  if (!bridge || typeof bridge.getTargets !== "function" || Number(bridge.version) < 1) throw new Error("no mods bridge");
  if (mods && now - mods.at < MODS_TTL_MS) return mods.items;
  const words = searchWords3505(locale);
  const lib = safe(() => readLibrary(locale, now), undefined as any);
  const apps = listOf(safe(() => host().appStore?.allApps, []));
  const running = safe(() => runningAppId(), 0);
  const romIds = new Set<number>((lib?.roms ?? []).map((item: SearchItem) => (item.action as { appid: number }).appid));
  const recent = apps.filter(app => romIds.has(Number(app?.appid))).sort((a, b) => (Number(b?.rt_last_time_played) || 0) - (Number(a?.rt_last_time_played) || 0))
    .map(app => Number(app.appid)).slice(0, MODS_GAMES);
  if (running && romIds.has(running) && !recent.includes(running)) recent.unshift(running);
  const items: SearchItem[] = [];
  for (const appid of recent.slice(0, MODS_GAMES)) {
    try {
      const answer = await bridge.getTargets(appid);
      if (!answer || answer.success !== true || !Array.isArray(answer.targets)) continue;
      const game = String(safe(() => host().appStore?.GetAppOverviewByAppID?.(appid)?.display_name, "") || "").trim().slice(0, 80);
      const modsFor = words.modsFor.replace("{game}", game || "?");
      items.push({ id: `mods:${appid}`, group: "mods", title: modsFor, terms: ["mods", "patches", "cheats", "texture packs", game], action: { kind: "game", appid } });
      for (const target of answer.targets.slice(0, 12)) {
        const label = typeof target?.label === "string" ? target.label.slice(0, 60) : "";
        for (const entry of (Array.isArray(target?.installed) ? target.installed : []).slice(0, 40)) {
          const name = typeof entry?.name === "string" ? entry.name.replace(/[\\/:]/g, " ").trim().slice(0, 100) : "";
          if (!name) continue;
          items.push({ id: `mods:${appid}:${String(target?.target_id ?? "").slice(0, 40)}:${name}`, group: "mods", title: name, subtitle: [game, label].filter(Boolean).join(" · "), terms: [label, game], action: { kind: "game", appid } });
        }
      }
    } catch { /* Next game. */ }
  }
  mods = { at: now, items };
  return items;
}

// ---- The sources ----

export function searchSources(locale: () => string): SearchSource[] {
  const gameRunning = () => safe(() => runningAppId(), 0) > 0;
  return [
    { group: "games", key: "games", items: () => readLibrary(locale()).games },
    { group: "roms", key: "roms", items: () => { const lib = readLibrary(locale()); if (!lib.roms.length && !safe(() => host().__eternalCollectorMods, undefined)) throw new Error("no ROMs"); return lib.roms; } },
    { group: "music", key: "music", items: () => musicItems(locale()) },
    { group: "mods", key: "mods", items: () => modItems(locale()) },
    { group: "settings", key: "settings", items: () => settingsItems(locale()) },
    { group: "steamSettings", key: "steamSettings", items: () => steamSettingsItems(locale(), safe(() => settingsMergeStatus.pages ?? [], [])) },
    { group: "quick", key: "quick", items: () => quickItems(locale(), { gameRunning: gameRunning() }) },
  ];
}

// ---- Acting on a result ----

export function openQuickAccess(tab: number, pane?: string): boolean {
  if (tab === CORE_TAB_3505 && pane) { try { requestQuickPane(pane as QuickPane); } catch { /* The main panel. */ } }
  const store = safe(() => jarvisMenuStore(host().SteamUIStore?.WindowStore ?? (DFL as any).Router?.WindowStore, runningAppId()), undefined as any);
  try {
    if (typeof store?.OpenQuickAccessMenu === "function") { store.OpenQuickAccessMenu(tab); return true; }
    const nav = navigation();
    if (typeof nav?.OpenQuickAccessMenu === "function") { nav.OpenQuickAccessMenu(tab); return true; }
  } catch { /* Below. */ }
  return false;
}
const settingsDocument = (): Document => safe(() => (DFL as any)?.Router?.WindowStore?.GamepadUIMainWindowInstance?.m_BrowserWindow?.document ?? document, document);
// The row on the open Settings page: its mark first, else the row whose label starts with the catalogue's label.
export function findSettingsRow(doc: Document, anchor: string | undefined, label: string | undefined): Element | undefined {
  if (anchor) { const found = safe(() => doc.querySelector(anchor), null); if (found) return found; }
  const wanted = String(label ?? "").trim().toLowerCase();
  if (!wanted) return undefined;
  const scope = safe(() => doc.querySelector(".DialogContent") ?? doc.body, doc.body as Element);
  const candidates = safe(() => Array.from(scope.querySelectorAll(".DialogButton, button, [role='switch'], [role='button'], h3, h4, .core-group-head, .ph-core-subhead, [data-core-quick]")) as Element[], [] as Element[]);
  return candidates.find(node => String(node.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase().startsWith(wanted));
}
export const ROW_JUMP_TRIES = 20;
export const ROW_JUMP_MS = 150;
function jumpToRow(anchor: string | undefined, label: string | undefined, tries = ROW_JUMP_TRIES) {
  const attempt = (left: number) => {
    const doc = settingsDocument();
    const row = findSettingsRow(doc, anchor, label);
    if (row) {
      try { (row as any).scrollIntoView?.({ block: "center", behavior: "auto" }); } catch { /* Shown where it is. */ }
      try { const target = focusTarget(row); target?.focus?.({ preventScroll: true }); } catch { /* The page is open at least. */ }
      return;
    }
    if (left > 0) setTimeout(() => attempt(left - 1), ROW_JUMP_MS);
  };
  setTimeout(() => attempt(tries), ROW_JUMP_MS);
}
export async function askJarvis(query: string): Promise<boolean> {
  const text = String(query ?? "").trim().slice(0, 1900);
  if (!text) return false;
  openQuickAccess(JARVIS_TAB_3505);
  try {
    const answer: any = await call("core_jarvis_chat", text, false);
    if (answer?.text) return true;
    reportError(answer?.error ? { error: answer.error } : "unreachable", { source: "jarvis", action: "Ask Jarvis" });
  } catch (error) { reportError(error, { source: "jarvis", action: "Ask Jarvis" }); }
  return false;
}
export function runSearchAction(action: SearchAction): void {
  const nav = navigation();
  const closeMenus = () => { try { nav?.CloseSideMenus?.(); } catch { /* Closed. */ } };
  try {
    switch (action.kind) {
      case "game": closeMenus(); nav?.Navigate?.(`/library/app/${action.appid}`); break;
      case "route": closeMenus(); nav?.Navigate?.(action.route); break;
      case "core-settings":
        if (action.sub) requestHealthSubPage(action.sub);
        if (!openSettingsLink(action.page)) { closeMenus(); nav?.Navigate?.("/settings"); }
        if (action.row) jumpToRow(action.anchor, action.label);
        break;
      case "qam": openQuickAccess(action.tab, action.pane); break;
      case "jarvis": void askJarvis(action.query); break;
    }
    log(`search opened a ${action.kind} result`);
  } catch (error) { reportError(error, { source: "core", action: "Search result" }); }
}
