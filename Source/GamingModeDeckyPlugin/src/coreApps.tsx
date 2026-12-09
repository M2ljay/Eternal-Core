import { DFL, SP_REACT as React } from "./decky";
import { FiActivity, FiGrid, FiPlus, FiSearch } from "react-icons/fi";
import { CORE, CORE_QAM, CORE_RADII, CORE_SLOT_FILL, coreAlpha, coreFocus } from "./corePalette";
import { addShortcut, iconSource, launchOverlayShortcut, listPrograms, listShortcuts, removeShortcut, renameShortcut, setShortcutSdl3,
  type ProgramEntry, type ShortcutEntry } from "./api";
import { applyShortcutOrder, moveShortcutTo, readShortcutOrder, writeShortcutOrder } from "./shortcutOrder";
import { core345Copy } from "./core345Locale";
import { tasksCopy } from "./coreTasksLocale";
import { hubCopy, openSettingsLink, requestHealthSubPage } from "./dashboardSections";

// Eternal Core 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): Apps, a Home tab beside Favorites and
// Achievements, registered through Home's tab registry (coreHomeTabs.ts registerHomeTab, coreHome.tsx). Everything the
// Dashboard's Apps page did (DashboardPage.tsx AppsTab and its sheets, moved here):
//   - Add app (always the first tile) opens the list of the PC's programs; A on one adds it, B goes back.
//   - A on an app opens it (the agent launches it and Steam steps aside).
//   - X starts moving an app: the D-pad moves it, X puts it down (the order is saved), B puts it back where it was.
//   - Menu opens the app's options in Steam's own dialog: its name, the SDL3 controller switch, Save, and Remove (which
//     asks first).
// The owner's design rules: tiles sit on the Starfield (no box); only the focused tile gets the grey plate, with the
// short crimson line inside it.
const { Focusable, GamepadButton, TextField, ToggleField, showModal, ConfirmModal } = DFL as any;
const { useCallback, useEffect, useRef, useState } = React;

export const APPS_PROGRAMS_MAX = 180;
export const APPS_PROGRAMS_WAIT_MS = 22000;

// 3.4.19 (W20): the Add app slot's look.
export const APPS_ADD_SLOT = { aspect: "4/3", fill: CORE_SLOT_FILL, edge: coreAlpha(CORE.white, 0.16), radiusPx: 8, liftPx: 4 } as const;
// 3.4.23 (AC1, Vonn's TV photo 8975: the focused Add app slot drew a pale teal plate; Gemini: show the TV apps already on
// the PC): the slot is gunmetal (Core's slate) at rest and Core's grey plate with the short crimson line when focused, with an
// id's weight so no Steam or palette focus fill can outrank it; an empty page also shows the TV / media apps already in
// Steam as non-Steam shortcuts (Stremio, Nuvio, ...), A opens one through Steam.
export const APPS_ADD_GUNMETAL = CORE_QAM.slate;
// 3.4.26 (AN1): the one Core app tile (see the css).
export const APPS_TILE_3426 = { sizePx: 128, gapPx: 16, radiusPx: 10, iconPx: 52, glyphPx: 36, rest: CORE_QAM.slate, addEdge: coreAlpha(CORE.white, 0.16) } as const;
// Names that make a non-Steam shortcut a TV or media app (lower case, matched as words at the start of its name).
export const STEAM_MEDIA_APPS = ["stremio", "nuvio", "plex", "kodi", "jellyfin", "emby", "netflix", "youtube", "disney", "prime video", "amazon prime", "hulu", "max", "hbo",
  "crunchyroll", "twitch", "spotify", "apple tv", "apple music", "vlc", "mpv", "paramount", "peacock", "tidal", "deezer", "pluto", "tubi", "moonlight", "parsec", "infuse"];
export const STEAM_MEDIA_MAX = 8;
const SHORTCUT_APP_TYPE = 1073741824;
export function isMediaAppName(name: unknown): boolean {
  const text = String(name ?? "").toLowerCase().trim();
  return !!text && STEAM_MEDIA_APPS.some(word => text === word || text.startsWith(`${word} `) || text.startsWith(`${word}:`) || text.startsWith(`${word}-`));
}
// The TV / media apps among Steam's non-Steam shortcuts, not already among Core's apps (by name). Pure on the list given.
export function steamMediaApps(apps: any[], own: string[] = []): Array<{ appid: number; name: string }> {
  const mine = new Set(own.map(name => String(name).toLowerCase().trim()));
  const out: Array<{ appid: number; name: string }> = [];
  for (const app of apps.slice(0, 5000)) {
    try {
      if (Number(app?.app_type) !== SHORTCUT_APP_TYPE) continue;
      const name = String(app?.display_name ?? "").trim();
      if (!isMediaAppName(name) || mine.has(name.toLowerCase()) || out.some(item => item.name.toLowerCase() === name.toLowerCase())) continue;
      out.push({ appid: Number(app.appid), name });
      if (out.length >= STEAM_MEDIA_MAX) break;
    } catch { /* Next. */ }
  }
  return out;
}
function steamApps(): any[] {
  try { const all = (window as any).appStore?.allApps; return Array.isArray(all) ? all : all && typeof all.values === "function" ? Array.from(all.values()) : []; } catch { return []; }
}
// ---- 3.4.26 (AN1, AO 3; Vonn's answer 9 Dec 00:02: "every app added to Steam appears automatically") ----
// Tour 3.4.25 04-home-apps: only Claude (Core's own shortcut) and Add app; Nuvio and Stremio (Steam shortcuts) were
// offered only while Core had no shortcut of its own (steamMediaApps above, AC1). Now every app in Steam is a tile:
//   - Steam software and tools (app_type 2 application, 4 tool), less the runtimes and redistributables Steam installs
//     for games (Proton, Steam Linux Runtime, Steamworks Common Redistributables, SDKs, dedicated servers);
//   - every non-Steam shortcut that is not a game: never one of The Collector's ROMs (its exe is The Collector's
//     rom-launcher, or it sits in one of its collections: coreUiTour.ts COLLECTOR_*), never a game Core imported (its exe
//     is Core's game session wrapper, Playhub.GameSession.exe), never a ROM another tool added (an emulator's exe with
//     launch options: Steam ROM Manager / EmuDeck), never a game installed under a games folder, never Core's repair
//     tile (plumbing), never one of Core's own shortcuts again (by name).
// Order: Core's own apps (the user's order), then Steam's apps by name, then Task manager, then Add app, last.
export const STEAM_APP_TYPES_3426 = [2, 4] as const;
export const STEAM_APPS_MAX_3426 = 60;
export const STEAM_APP_NOISE_3426 = /^(?:steamworks common redistributables|proton\b|steam linux runtime|steam audio|steamvr performance test)|\b(?:sdk|dedicated server|redistributables?)\b/i;
export const COLLECTOR_LAUNCHER_3426 = /[\\/](?:eternal-collector|romm-dock|the collector)[\\/].*rom-launcher(?:\.exe)?|[\\/]rom-launcher(?:\.exe)?["']?$/i;
export const COLLECTOR_COLLECTION_3426 = /^romm:\s|\(romm\)\s*$|^(?:romm:\s*)?installed roms(?:\s*\([^()]*\))?$/i;
export const CORE_GAME_SESSION_3426 = /[\\/]playhub\.gamesession(?:\.exe)?["']?$|[\\/]core\.gamesession(?:\.exe)?["']?$/i;
export const EMULATOR_EXE_3426 = /[\\/](?:retroarch|dolphin|pcsx2(?:-qt)?|rpcs3|duckstation(?:-qt)?[\w-]*|ppsspp\w*|cemu|yuzu|ryujinx|citra(?:-qt)?|azahar|lime3ds\w*|xemu|xenia(?:_canary)?|melonds|mgba(?:-qt)?|vita3k|eden|citron|sudachi|shadps4|flycast|redream|mame\w*|snes9x\w*|bsnes|mesen\w*|project64|simple64\w*|bizhawk|emuhawk|ares|cxbx\w*|xqemu|supermodel|model2|scummvm|dosbox\w*)(?:\.exe)?["']?$/i;
export const GAMES_FOLDER_3426 = /[\\/](?:steamapps[\\/]common|epic games|gog games|gog galaxy[\\/]games|xboxgames|ea games|ubisoft game launcher[\\/]games|riot games|games)[\\/]/i;
export const CORE_REPAIR_NAME_3426 = "Core Repair";
export type ShortcutFacts = { exe?: string; args?: string };
export type HomeSteamApp = { appid: number; name: string; kind: "shortcut" | "steam" };
// Whether a non-Steam shortcut is a game (Collector ROM, Core import, emulator ROM, installed game). Pure.
export function isGameShortcut3426(appid: number, facts: ShortcutFacts | undefined, collectorIds: Set<number>): boolean {
  if (collectorIds.has(appid)) return true;
  const exe = String(facts?.exe ?? "").trim(), args = String(facts?.args ?? "").trim();
  if (!exe) return false;
  if (COLLECTOR_LAUNCHER_3426.test(exe) || CORE_GAME_SESSION_3426.test(exe)) return true;
  if (EMULATOR_EXE_3426.test(exe) && args) return true;
  return GAMES_FOLDER_3426.test(exe);
}
// Every app in Steam for Home > Apps (see above). Pure on the lists given.
export function homeSteamApps(apps: any[], options: { factsOf?: (appid: number) => ShortcutFacts | undefined; collectorIds?: Set<number>; own?: string[] } = {}): HomeSteamApp[] {
  const mine = new Set((options.own ?? []).map(name => String(name).toLowerCase().trim()));
  const collector = options.collectorIds ?? new Set<number>();
  const seen = new Set<string>();
  const out: HomeSteamApp[] = [];
  for (const app of apps.slice(0, 20000)) {
    try {
      const appid = Number(app?.appid), type = Number(app?.app_type);
      const name = String(app?.display_name ?? "").trim();
      if (!Number.isFinite(appid) || appid <= 0 || !name) continue;
      const key = name.toLowerCase();
      if (mine.has(key) || seen.has(key) || name === CORE_REPAIR_NAME_3426) continue;
      if (type === SHORTCUT_APP_TYPE) {
        let facts: ShortcutFacts | undefined;
        try { facts = options.factsOf?.(appid); } catch { facts = undefined; }
        if (isGameShortcut3426(appid, facts, collector)) continue;
        out.push({ appid, name, kind: "shortcut" });
      } else if ((STEAM_APP_TYPES_3426 as readonly number[]).includes(type)) {
        if (app?.visible_in_game_list === false || STEAM_APP_NOISE_3426.test(name)) continue;
        out.push({ appid, name, kind: "steam" });
      } else continue;
      seen.add(key);
    } catch { /* Next. */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })).slice(0, STEAM_APPS_MAX_3426);
}
// The app ids in The Collector's collections ("RomM: ...", "... (RomM)", "Installed ROMs"). Pure on the store given.
export function collectorAppIds3426(store: any = (globalThis as any).collectionStore): Set<number> {
  const ids = new Set<number>();
  try {
    for (const collection of (store?.userCollections ?? []).slice(0, 400)) {
      const name = String(collection?.displayName ?? collection?.strName ?? collection?.m_strName ?? "").trim();
      if (!COLLECTOR_COLLECTION_3426.test(name)) continue;
      const apps: any = collection?.allApps ?? collection?.apps;
      const add = (value: any, key?: any) => { const id = Number(value?.appid ?? key ?? value); if (Number.isFinite(id) && id > 0) ids.add(id); };
      if (apps instanceof Map) apps.forEach((value: any, key: any) => add(value, key));
      else if (Array.isArray(apps) || apps instanceof Set) apps.forEach((value: any) => add(value));
    }
  } catch { /* By exe only. */ }
  return ids;
}
// A shortcut's exe and launch options, from Steam's app details (loaded on demand by the tab: see useShortcutFacts).
function shortcutFacts(appid: number): ShortcutFacts | undefined {
  try {
    const details = (window as any).appDetailsStore?.GetAppDetails?.(appid);
    if (!details) return undefined;
    return { exe: String(details.strShortcutExe ?? ""), args: String(details.strShortcutLaunchOptions ?? "") };
  } catch { return undefined; }
}
// Opens Steam Settings > Core > Health at Task manager (the tile's A).
export function openTaskManager3426(): boolean { requestHealthSubPage("tasks"); return openSettingsLink("task-manager"); }
// 3.4.24 (AD8, json/04-home-apps: every app already in Steam drew the generic grid glyph): such an app shows its own
// icon, as Steam's library has it: the shortcut's own icon data, else Steam's icon URL for the app, else its icon hash
// on Steam's CDN, else its library logo. undefined (the grid glyph) only when Steam has none. Pure on the store given.
export function steamAppIcon(appid: number, store: any = (globalThis as any).appStore): string | undefined {
  let overview: any;
  try { overview = store?.GetAppOverviewByAppID?.(appid); } catch { overview = undefined; }
  if (!overview) return undefined;
  const data = String(overview.icon_data ?? "");
  if (data) return data.startsWith("data:") ? data : `data:image/${String(overview.icon_data_format || "png").replace(/[^a-z]/gi, "") || "png"};base64,${data}`;
  try { const url = String(store?.GetIconURLForApp?.(overview) ?? ""); if (url && !/\/\.(jpg|png|ico)$/i.test(url)) return url; } catch { /* Next. */ }
  const hash = String(overview.icon_hash ?? "");
  if (/^[0-9a-f]{8,}$/i.test(hash)) return `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appid}/${hash}.jpg`;
  try { const logo = store?.GetCachedLogoURLForApp?.(overview) ?? store?.GetLogoURLForApp?.(overview); if (typeof logo === "string" && logo) return logo; } catch { /* None. */ }
  return undefined;
}

function runSteamApp(appid: number) {
  try {
    const overview = (window as any).appStore?.GetAppOverviewByAppID?.(appid);
    const gameId = String(overview?.m_gameid ?? overview?.gameid ?? appid);
    (window as any).SteamClient?.Apps?.RunGame?.(gameId, "", -1, 100);
  } catch { /* Steam stays where it is. */ }
}
const IN_STEAM: Record<string, string> = { en: "Already in Steam", it: "Già in Steam", de: "Schon in Steam", fr: "Déjà dans Steam", es: "Ya en Steam" };
export const inSteamWord = (locale?: string) => IN_STEAM[String(locale ?? "en").slice(0, 2).toLowerCase()] ?? IN_STEAM.en;
const css = `
.core-apps{padding:12px 0 32px;min-width:0;color:${CORE.steel}}
.core-apps-head{display:flex;align-items:center;gap:10px;margin:0 0 10px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-apps-head svg{width:16px;height:16px}
.core-apps-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;padding:4px 2px 12px}
.core-app-tile{position:relative;height:156px;padding:18px 12px 14px;border-radius:${CORE_RADII.tile}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;
  color:${CORE.white};background:transparent;outline:none;transition:background-color 120ms ease-out}
.core-app-tile img{width:64px;height:64px;object-fit:contain}
.core-app-tile svg{width:48px;height:48px;color:${CORE.steel}}
.core-app-name{width:100%;text-align:center;font-size:15px;line-height:1.25;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-app-tile:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
.core-app-tile[data-core-app-moving]{box-shadow:inset 0 0 0 2px ${CORE.crimson}!important}
/* 3.4.19 (W20, Gemini's Home polish, locked by the owner): Add app is an empty slot, not a tile: 4:3, a dark fill with a
   1 px dashed edge and 8 px corners; focused, the grey plate, a 4 px lift and the short crimson line inside. */
.core-app-tile[data-core-app-id="add"]{height:auto;aspect-ratio:${APPS_ADD_SLOT.aspect};align-self:start;padding:12px;gap:8px;background:${APPS_ADD_SLOT.fill};border:1px dashed ${APPS_ADD_SLOT.edge};
  border-radius:${APPS_ADD_SLOT.radiusPx}px;box-sizing:border-box;transition:background-color 120ms ease-out,transform 120ms ease-out}
.core-app-tile[data-core-app-id="add"] svg{width:32px;height:32px;color:${CORE.hint}}
.core-app-tile[data-core-app-id="add"] .core-app-name{color:${CORE.steel};font-size:13.6px}
.core-app-tile[data-core-app-id="add"]:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};transform:translateY(-${APPS_ADD_SLOT.liftPx}px)!important;border-color:transparent!important}
.core-app-tile[data-core-app-id="add"]:is(.gpfocus,:focus-visible) svg{color:${CORE.white}}
/* 3.4.23 (AC1): gunmetal slot, Core's plate when focused (an id's weight: nothing teal or light outranks it). */
.core-apps .core-app-tile[data-core-app-id="add"]:not(#core-apps-a):not(#core-apps-b){background:${APPS_ADD_GUNMETAL};background-image:none;border:1px solid transparent}
.core-apps .core-app-tile:is(.gpfocus,:focus-visible):not(#core-apps-a):not(#core-apps-b){${coreFocus("under", { important: true })}}
.core-apps .core-app-tile:is(.gpfocus,:focus-visible) *:not(svg):not(svg *):not(img){background-color:transparent!important}
.core-apps-steam-head{margin:6px 0 8px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-apps-empty{display:flex;flex-direction:column;gap:6px;max-width:640px;padding:4px 2px 14px}
.core-apps-empty b{font-size:20px;font-weight:650;color:${CORE.white}}
.core-apps-empty span{font-size:15px;color:${CORE.hint}}
.core-apps-wait{display:flex;align-items:center;gap:12px;padding:12px 2px;color:${CORE.hint};font-size:15px}
.core-apps-wait i{width:20px;height:20px;border-radius:50%;border:3px solid ${CORE.gunmetalRaised};border-top-color:${CORE.crimson};animation:coreAppsSpin .8s linear infinite}
.core-app-options{display:flex;flex-direction:column;gap:12px;min-width:min(520px,80vw)}
@keyframes coreAppsSpin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.core-apps *{animation:none!important;transition:none!important}}
/* 3.4.26 (AN1, AO 3; TV photo ffe7e008: the focused Claude tile was a 156 px light plate, Add app a 4:3 slab): every tile is
   one compact Core tile, ${APPS_TILE_3426.sizePx} px square: gunmetal (CORE_QAM.slate) at rest, Core's grey focus plate with the 28x3 crimson line
   underneath when focused, no lift. Add app is the same tile with a hairline dashed edge, last. Two ids' weight: over
   the older tile rules above. */
.core-apps .core-apps-grid:not(#core-apps-a):not(#core-apps-b){grid-template-columns:repeat(auto-fill,${APPS_TILE_3426.sizePx}px);gap:${APPS_TILE_3426.gapPx}px;justify-content:start}
.core-apps .core-app-tile:not(#core-apps-a):not(#core-apps-b){width:${APPS_TILE_3426.sizePx}px;height:${APPS_TILE_3426.sizePx}px;aspect-ratio:auto;box-sizing:border-box;padding:16px 10px 18px;gap:10px;
  border-radius:${APPS_TILE_3426.radiusPx}px;background:${APPS_TILE_3426.rest};background-image:none;border:1px solid transparent;transform:none;transition:background-color 120ms ease-out}
.core-apps .core-app-tile:not(#core-apps-a):not(#core-apps-b) img{width:${APPS_TILE_3426.iconPx}px;height:${APPS_TILE_3426.iconPx}px}
.core-apps .core-app-tile:not(#core-apps-a):not(#core-apps-b) svg{width:${APPS_TILE_3426.glyphPx}px;height:${APPS_TILE_3426.glyphPx}px;color:${CORE.steel}}
.core-apps .core-app-tile:not(#core-apps-a):not(#core-apps-b) .core-app-name{font-size:13.5px;color:${CORE.white}}
.core-apps .core-app-tile[data-core-app-id="add"]:not(#core-apps-a):not(#core-apps-b){border:1px dashed ${APPS_TILE_3426.addEdge}}
.core-apps .core-app-tile:is(.gpfocus,:focus-visible):not(#core-apps-a):not(#core-apps-b):not(#core-apps-c){${coreFocus("under", { important: true })};transform:none!important;border-color:transparent!important}
.core-apps .core-app-tile:is(.gpfocus,:focus-visible):not(#core-apps-a):not(#core-apps-b):not(#core-apps-c) svg{color:${CORE.white}}
`;

type Direction = "left" | "right" | "up" | "down";
function directionOf(button: unknown): Direction | null {
  if (button === GamepadButton?.DIR_LEFT) return "left";
  if (button === GamepadButton?.DIR_RIGHT) return "right";
  if (button === GamepadButton?.DIR_UP) return "up";
  if (button === GamepadButton?.DIR_DOWN) return "down";
  return null;
}
type Box = { id: string; x: number; y: number; width: number; height: number };
// The tile a move in `direction` lands on, by where the tiles are drawn (a row is the tiles level with this one, a column
// the tiles above or below it). Pure: tests/core3417.test.mjs.
export function neighbourTile(boxes: Box[], from: string, direction: Direction): string | undefined {
  const here = boxes.find(box => box.id === from);
  if (!here) return undefined;
  let best: { id: string; score: number } | undefined;
  for (const box of boxes) {
    if (box.id === from) continue;
    const dx = box.x - here.x, dy = box.y - here.y;
    const sameRow = Math.abs(dy) <= Math.max(here.height, box.height) * 0.55, sameColumn = Math.abs(dx) <= Math.max(here.width, box.width) * 0.6;
    const score = direction === "left" && dx < -2 && sameRow ? -dx + Math.abs(dy) * 5
      : direction === "right" && dx > 2 && sameRow ? dx + Math.abs(dy) * 5
      : direction === "up" && dy < -2 && sameColumn ? -dy + Math.abs(dx) * 5
      : direction === "down" && dy > 2 && sameColumn ? dy + Math.abs(dx) * 5 : Infinity;
    if (score < (best?.score ?? Infinity)) best = { id: box.id, score };
  }
  return best?.id;
}

function storage(): Storage | null { try { return window.localStorage; } catch { return null; } }
function tileBoxes(grid: Element | null): Box[] {
  if (!grid) return [];
  return (Array.from(grid.querySelectorAll("[data-core-app-id]")) as HTMLElement[]).map(element => {
    const rect = element.getBoundingClientRect();
    return { id: element.dataset.coreAppId ?? "", x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, width: rect.width, height: rect.height };
  }).filter(box => box.id);
}
function focusTile(grid: Element | null, id: string) {
  const tile = (Array.from(grid?.querySelectorAll?.("[data-core-app-id]") ?? []) as HTMLElement[]).find(element => element.dataset.coreAppId === id);
  try { tile?.focus?.({ preventScroll: false }); tile?.scrollIntoView?.({ block: "nearest" }); } catch { /* Steam keeps the focus. */ }
}
function stop(event: any) { try { event?.preventDefault?.(); event?.stopPropagation?.(); event?.stopImmediatePropagation?.(); event?.nativeEvent?.stopImmediatePropagation?.(); } catch { /* Steam's own. */ } }

function AppOptions({ shortcut, locale, onName, onSdl3 }: { shortcut: ShortcutEntry; locale: string; onName: (name: string) => void; onSdl3: (on: boolean) => void }) {
  const copy = tasksCopy(locale);
  const [name, setName] = useState(shortcut.name);
  const [sdl3, setSdl3] = useState(shortcut.sdl3NativeControllerEnabled === true);
  return <div className="core-app-options">
    <TextField value={name} onChange={(event: any) => { setName(event.target.value); onName(event.target.value); }} style={{ width: "100%", minWidth: 0 }} />
    <ToggleField label={copy.sdl3} description={copy.sdl3Description} checked={sdl3} onChange={(on: boolean) => { setSdl3(on); onSdl3(on); }} />
  </div>;
}

// An icon that fails to load gives way to the tile's glyph (3.4.24, AD8: a Steam icon URL can 404).
function TileIcon({ src, Fallback }: { src: string; Fallback: any }) {
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [src]);
  return failed ? <Fallback /> : <img src={src} alt="" onError={() => setFailed(true)} />;
}

function AppTile({ id, title, icon, Fallback = FiGrid, moving, words, onPress, onMove, onOptions, onDirection, onCancelMove }: {
  id: string; title: string; icon?: string; Fallback?: any; moving?: boolean; words: { open: string; move?: string; options?: string; cancel?: string };
  onPress?: () => void; onMove?: () => void; onOptions?: () => void; onDirection?: (event: any, direction: Direction) => void; onCancelMove?: (event: any) => void;
}) {
  return <Focusable className="core-app-tile" data-core-app-id={id} {...(moving ? { "data-core-app-moving": "" } : {})}
    onActivate={moving ? undefined : onPress}
    onButtonDown={(event: any) => { const direction = directionOf(event?.detail?.button); if (moving && direction && onDirection) { stop(event); onDirection(event, direction); } }}
    onSecondaryButton={onMove ? (event: any) => { stop(event); onMove(); } : undefined}
    onOptionsButton={!moving && onOptions ? (event: any) => { stop(event); onOptions(); } : undefined}
    onCancelButton={moving && onCancelMove ? onCancelMove : undefined}
    onOKActionDescription={moving ? undefined : words.open} onSecondaryActionDescription={onMove ? words.move : undefined}
    onOptionsActionDescription={!moving && onOptions ? words.options : undefined} onCancelActionDescription={moving ? words.cancel : undefined}>
    {icon ? <TileIcon src={icon} Fallback={Fallback} /> : <Fallback />}
    <div className="core-app-name">{title}</div>
  </Focusable>;
}

export function AppsHomeTab({ locale }: { locale: string }) {
  const copy = tasksCopy(locale);
  const words = core345Copy(locale);
  const [shortcuts, setShortcuts] = useState<ShortcutEntry[]>([]);
  const [library, setLibrary] = useState(false);
  const [programs, setPrograms] = useState<ProgramEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [moving, setMoving] = useState<string | null>(null);
  const before = useRef<string[]>([]);
  const request = useRef(0);
  const grid = useRef<any>(null);
  const gridElement = () => (grid.current?.getElement?.() ?? grid.current) as Element | null;

  const refresh = useCallback(async () => {
    const found = await listShortcuts().catch(() => [] as ShortcutEntry[]);
    setShortcuts(applyShortcutOrder(found, readShortcutOrder(storage())));
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  // 3.4.26 (AN1): Steam holds a shortcut's exe only once its details were asked for: ask for each shortcut's (at most
  // 200), then draw again, so a ROM or an imported game never stays on the page as an app.
  const [, setFactsSeen] = useState(0);
  const facts = useRef(new Map<number, ShortcutFacts>());
  useEffect(() => {
    const apps = (window as any).SteamClient?.Apps;
    if (typeof apps?.RegisterForAppDetails !== "function") return;
    const registrations: Array<{ unregister?: () => void }> = [];
    let timer = 0;
    for (const app of steamApps().filter(item => Number(item?.app_type) === SHORTCUT_APP_TYPE && !shortcutFacts(Number(item.appid))?.exe).slice(0, 200)) {
      try {
        registrations.push(apps.RegisterForAppDetails(Number(app.appid), (details: any) => {
          if (typeof details?.strShortcutExe === "string" && details.strShortcutExe) facts.current.set(Number(app.appid), { exe: details.strShortcutExe, args: String(details.strShortcutLaunchOptions ?? "") });
          if (!timer) timer = window.setTimeout(() => { timer = 0; setFactsSeen(n => n + 1); }, 250);
        }));
      } catch { /* Next. */ }
    }
    return () => { if (timer) window.clearTimeout(timer); for (const item of registrations) { try { item?.unregister?.(); } catch { /* Gone. */ } } };
  }, []);

  const openLibrary = async () => {
    setLibrary(true);
    if (programs.length) return;
    const mine = ++request.current;
    setLoading(true);
    const deadline = Date.now() + APPS_PROGRAMS_WAIT_MS;
    let result = await listPrograms();
    while (result.pending && !result.items.length && Date.now() < deadline && mine === request.current) {
      await new Promise(resolve => setTimeout(resolve, 650));
      result = await listPrograms();
    }
    if (mine !== request.current) return;
    setPrograms(result.items.slice(0, APPS_PROGRAMS_MAX));
    setLoading(false);
  };
  const closeLibrary = () => { request.current++; setLoading(false); setLibrary(false); };

  const toggleMove = (id: string) => {
    if (!moving) { before.current = shortcuts.map(item => item.id); setMoving(id); window.requestAnimationFrame(() => focusTile(gridElement(), id)); return; }
    if (moving !== id) return;
    writeShortcutOrder(storage(), shortcuts);
    setMoving(null);
    window.requestAnimationFrame(() => focusTile(gridElement(), id));
  };
  const moveTo = (id: string, direction: Direction) => {
    const target = neighbourTile(tileBoxes(gridElement()).filter(box => box.id !== "add" && box.id !== "task-manager" && !box.id.startsWith("steam:")), id, direction);
    if (!target) return;
    setShortcuts(current => moveShortcutTo(current, id, target));
    window.requestAnimationFrame(() => focusTile(gridElement(), id));
  };
  const cancelMove = (event: any) => {
    if (!moving) return;
    stop(event);
    const id = moving;
    setShortcuts(current => applyShortcutOrder(current, before.current));
    setMoving(null);
    window.requestAnimationFrame(() => focusTile(gridElement(), id));
  };
  const options = (shortcut: ShortcutEntry) => {
    if (typeof showModal !== "function" || !ConfirmModal) return;
    let name = shortcut.name, sdl3 = shortcut.sdl3NativeControllerEnabled === true;
    showModal(<ConfirmModal strTitle={copy.options} strDescription={shortcut.name} strOKButtonText={copy.save} strMiddleButtonText={copy.remove}
      onOK={() => { const next = name.trim(); if (!next) return; void Promise.all([renameShortcut(shortcut.id, next), setShortcutSdl3(shortcut.id, sdl3)]).then(refresh); }}
      onMiddleButton={() => showModal(<ConfirmModal strTitle={copy.confirmRemove} strDescription={shortcut.name} strOKButtonText={copy.remove} bDestructiveWarning={true}
        onOK={() => { void removeShortcut(shortcut.id).then(refresh); }} />)}>
      <AppOptions shortcut={shortcut} locale={locale} onName={value => { name = value; }} onSdl3={on => { sdl3 = on; }} />
    </ConfirmModal>);
  };

  if (library) return <div className="core-apps" data-core-apps="library"><style>{css}</style>
    <div className="core-apps-head"><FiGrid /><span>{copy.appLibrary}</span></div>
    {loading ? <Focusable className="core-apps-wait" focusable={true} onCancelButton={closeLibrary} role="status"><i />{copy.loadingApps}</Focusable>
      : !programs.length ? <Focusable className="core-apps-empty" focusable={true} onCancelButton={closeLibrary}><FiSearch /><b>{copy.noApps}</b></Focusable>
      : <Focusable className="core-apps-grid" flow-children="grid" onCancelButton={closeLibrary} onCancelActionDescription={copy.cancel}>
        {programs.map(program => <AppTile key={`${program.kind}-${program.target}`} id={`program:${program.kind}:${program.target}`} title={program.name}
          icon={iconSource(program.iconBase64)} words={{ open: copy.addApp }}
          onPress={() => void addShortcut(program.target, program.name, program.kind).then(() => { void refresh(); closeLibrary(); })} />)}
      </Focusable>}
  </div>;

  // 3.4.26 (AN1): every app in Steam, always (not only while Core has none of its own).
  const media = homeSteamApps(steamApps(), { factsOf: appid => facts.current.get(appid) ?? shortcutFacts(appid), collectorIds: collectorAppIds3426(), own: shortcuts.map(item => item.name) });
  const empty = !shortcuts.length && !media.length;
  return <div className="core-apps" data-core-apps="apps" data-core-apps-steam={String(media.length)}><style>{css}</style>
    {empty ? <div className="core-apps-empty" role="status" data-core-apps-empty=""><b>{words.appsEmptyTitle}</b><span>{words.appsEmptyBody}</span></div> : null}
    <Focusable ref={grid} className="core-apps-grid" flow-children="grid">
      {shortcuts.map(shortcut => <AppTile key={shortcut.id} id={shortcut.id} title={shortcut.name} icon={iconSource(shortcut.iconBase64)} moving={moving === shortcut.id}
        words={{ open: copy.open, move: moving === shortcut.id ? copy.placeApp : copy.moveApp, options: copy.options, cancel: copy.cancel }}
        onPress={() => void launchOverlayShortcut(shortcut.id)} onMove={() => toggleMove(shortcut.id)} onOptions={() => options(shortcut)}
        onDirection={(_event, direction) => moveTo(shortcut.id, direction)} onCancelMove={cancelMove} />)}
      {media.map(app => <div key={`steam-${app.appid}`} data-core-apps-steam-tile="" data-core-apps-kind={app.kind} style={{ display: "contents" }}>
        <AppTile id={`steam:${app.appid}`} title={app.name} icon={steamAppIcon(app.appid)} words={{ open: copy.open }} onPress={() => runSteamApp(app.appid)} />
      </div>)}
      <AppTile id="task-manager" title={hubCopy(locale).switcher} Fallback={FiActivity} words={{ open: copy.open }} onPress={() => { openTaskManager3426(); }} />
      <AppTile id="add" title={copy.addApp} Fallback={FiPlus} words={{ open: copy.addApp }} onPress={() => void openLibrary()} />
    </Focusable>
  </div>;
}
