// Eternal Core 3.4.28 (agent m4/3428-pages): queue AW1, AW3, AW4, AW6, AZ1 and BA3/BC5 (QUEUE-3.4.15 sections AW, AZ,
// BA, BC), each proved against the 3.4.27 tour (ui-tour-3.4.27-20261209-161323: 38-media.jpg, 39-media-steam-menu,
// 17-library-retro and 51-settings-core-controller-2 json) and Vonn's TV videos 9079 / 9080. Pure helpers, stylesheet
// builders, the play bar's still guard and this round's tour checks (checks3428Pages, wired into coreUiChecks.ts
// pageChecks). Self-contained (no imports). No has-selector and no class-substring selector anywhere.

export type CheckResult3428 = { id: string; ok: boolean; why?: string; where?: string };
const ROOT = "html[data-core-ui]";
const BOOST = ":not(#core-ui-boost)";
const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");
export const PAGES_3428 = { plate: "#4B545D", plateRgb: [75, 84, 93] as const } as const;

// ---- AW1: Core's focus plate on a page-sized focusable ----
// 38-media.jpg: the whole Media page one #4B545D plate (75,84,93 from y 57 to 1020 of 1080) with the short crimson line
// centred at its foot. 39-media-steam-menu.json names the element: div._3nWSY9HJwc9HWeByKWggV6.ClipManager.Panel.Focusable
// (0,40 1348x678), empty (no captures), read by the palette reader (coreUiDom.ts markGamePalette) with
// data-core-pal-shape="compact": isCompactShape takes anything no more than 2.5 times as wide as it is tall, and
// 1348 <= 678 x 2.5. Focused, game-palette's "[data-core-pal-seen][data-core-pal-shape=compact]:not([data-core-pal])
// focused" rule drew FOCUS_UNDER on it (plate + line). Media's own 3.4.11 rule that clears a wrapper's focus fill weighs
// (0,6,1) against that rule's (0,10,1) and lost; 3.4.26 hid it behind the empty state, which 3.4.27 (AV9) holds back.
// Now the reader marks an element covering at least PAGE_SHARE_3428 of the window "page" (never "compact"), and a
// focused "page" element, or Steam's unhashed ClipManager (Media's grid, before anything is read), draws no plate, no
// line and no bar: only leaf tiles and toolbar controls show focus.
export const PAGE_SHAPE_ATTRIBUTE_3428 = "data-core-pal-shape";
export const PAGE_SHAPE_3428 = "page";
export const PAGE_SHARE_3428 = 0.5;
export function isPageSized3428(width: number, height: number, viewWidth: number, viewHeight: number): boolean {
  return viewWidth > 0 && viewHeight > 0 && width > 0 && height > 0 && width * height >= PAGE_SHARE_3428 * viewWidth * viewHeight;
}
export function pagePlate3428Css(): string {
  // The element itself focused only (as game-palette's rules): a page-sized host merely holding the focus keeps its fill.
  const self = ":is(.gpfocus,:focus-visible)";
  // 3.5.1 (tour 3.5.0 38-media.jpg: the plate and the row's left bar back over the whole page, 0,40 1348x678; the Media
  // snapshot core-ui-snapshot-20261213-125856.json shows the ClipManager only holding the focus, gpfocuswithin, the
  // focused element inside it). The reader marks an element once, when first seen: one first read at no size (Steam lays
  // the grid out after mounting it) gets no shape at all, and game-palette's unshaped rule draws the row focus, plate and
  // left bar, at whatever size it grows to. On Media an unshaped read element draws no focus either: capture tiles are
  // read at their size (compact) and keep the cover focus, the toolbar's buttons theirs.
  const unshaped = `${ROOT} :is([data-core-page="media"] *)[data-core-pal-seen]:not([data-core-pal]):not([${PAGE_SHAPE_ATTRIBUTE_3428}])${BOOST.repeat(4)}${self}`;
  const at = [`${ROOT} [${PAGE_SHAPE_ATTRIBUTE_3428}="${PAGE_SHAPE_3428}"]${BOOST.repeat(4)}${self}`, `${ROOT} .ClipManager${BOOST.repeat(4)}${self}`, unshaped];
  const all = [...at, ...at.map(sel => `${sel}::before`), ...at.map(sel => `${sel}::after`)];
  return `${all.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", "border-color": "transparent" })}}`;
}
type Rgba = { r: number; g: number; b: number; a: number };
export function rgba3428(value: unknown): Rgba | undefined {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return undefined;
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
}
const isPlate = (c: Rgba | undefined) => !!c && c.a > 0.3 && Math.abs(c.r - 75) <= 3 && Math.abs(c.g - 84) <= 3 && Math.abs(c.b - 93) <= 3;
// Core's line drawn as background layers: two radial caps and a linear bar (coreFocus.ts focusLineLayers).
const isCoreLine = (image: unknown) => /radial-gradient\(/.test(String(image ?? "")) && /linear-gradient\(/.test(String(image ?? ""));
// Pure: a focused element covering PAGE_SHARE_3428 of the window carries neither the plate nor Core's line.
export function bigPlateVerdict3428(seen: Array<{ share: number; fill: unknown; image: unknown; where?: string }>): CheckResult3428[] {
  const big = seen.filter(item => item.share >= PAGE_SHARE_3428);
  if (!big.length) return [];
  const bad = big.find(item => isPlate(rgba3428(item.fill)) || isCoreLine(item.image));
  return [bad ? { id: "bigPlate", ok: false, why: `a focused element covering ${Math.round(bad.share * 100)}% of the screen carries Core's focus ${isPlate(rgba3428(bad.fill)) ? "plate" : "line"}`, where: bad.where }
    : { id: "bigPlate", ok: true }];
}

// ---- AW3: Settings > Controller > Steam Controller ----
// 51-settings-core-controller-2.json: Core's merged Controller page wraps Steam's page in
// div.core-settings-merged[data-core-settings-page="controller"] > section.core-settings-card.core-settings-steam
// [data-core-settings-steam]. 3.4.27's reader (core3427Core.ts markSettings3427) skipped everything under
// [data-core-settings-page] as Core's own, so no Steam row there was marked (every row: data-core-3427-seen, no
// data-core-settings-slab; "Active", div._223285Dy0k1D6k12cLntfx._1ho9h4BUEDODxwgDLQIUxv, still rgb(26, 159, 255)); the
// reader now reads Steam's section inside Core's page. The rows themselves: "Use Nintendo Button Layout",
// div.eKmEXJCm_lgme24Fp_HWt...Panel.Focusable (308,481 1002x64, rgb(35, 38, 46) at rest, matched only by "dialog-fields":
// gamepaddialog Field) sits one wrapper down (div._3Q8Vc4HcvrUZVLqnC1hTXT under .DialogControlsSection), so 3.4.26's
// settingsRows3426Css ("DialogControlsSection > .Panel.Focusable") never reached it. Every Settings field row, and every
// row one wrapper down, is now flat at rest from the stylesheet itself (first frame, no reader); focused it keeps the
// shared row focus (dialog-fields).
export function settingsRows3428Css(fields: string[]): string {
  const rows = [...fields.filter(Boolean), ".DialogControlsSection > .Panel.Focusable", ".DialogControlsSection > * > .Panel.Focusable"];
  const at = rows.map(row => `${ROOT} ${row}:is([data-core-route="settings"] *)${BOOST.repeat(2)}:not(.gpfocus):not(.gpfocuswithin):not(:focus-visible)`);
  return `${at.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}`;
}
// Pure: a Settings row at rest is a wide, dark, opaque-ish plate (the 51-settings jpg's rgb(35, 38, 46)).
export function restingRowVerdict3428(rows: Array<{ fill: unknown; width: number; columnWidth: number; height: number; where?: string }>): CheckResult3428[] {
  if (!rows.length) return [];
  const slab = rows.find(row => {
    const c = rgba3428(row.fill);
    if (!c || c.a <= 0.05) return false;
    const light = (Math.max(c.r, c.g, c.b) + Math.min(c.r, c.g, c.b)) / 510;
    return light <= 0.45 && row.columnWidth > 0 && row.width >= row.columnWidth * 0.7 && row.height >= 30 && row.height <= 160;
  });
  return [slab ? { id: "settingsRowRest", ok: false, why: `a Settings row wears a plate at rest (${String(slab.fill)})`, where: slab.where } : { id: "settingsRowRest", ok: true }];
}

// ---- AW4: the Library's focus line under the cover ----
// libraryLinePaint (coreUiChecks.ts) failed 0/3 on every Library capture. 17-library-retro.json names what answered its
// hit test: div._3vHkmRShhzwd67_MtEq8-n._11p6Fm47YPaY-YjtuLYMMJ (36,164 1276x1474, display grid): the grid itself, the
// focused cover's own ancestor, not the next row. An ancestor paints under its positioned descendants, so it cannot
// cover the line: the hit test fell through Steam's cover (its subtree did not answer), it did not find a paint over the
// line. 3.4.26's capture failed the same way with the line inside the art (bottom 4px), where nothing else could sit.
// The pixels agree: 17-library-retro.jpg shows the line at y 432-433 (CSS px; rgb(240-244, 49-50, 78-83)) under the cover
// at x 120-140. The paint order holds by the snapshot: the focused cover div.WYgDg9NyCcMIVuMyZ_NBC is positioned with
// z-index 20 (its ::after Core's line at LIBRARY_LINE_Z), every other cover positioned with z-index auto, the next row's
// covers starting at y 472 (the line ends at 434). libraryLineStack proves that order from computed styles (no hit test):
// the focused cover's z above every cover below it, and no ancestor up to the scroller clipping the line vertically.
export function lineStackVerdict3428(seen: { coverZ: number; below: Array<{ z: number; where?: string }>; clip?: string; lineBottom: number }): CheckResult3428[] {
  if (!Number.isFinite(seen.lineBottom)) return [];
  if (seen.clip) return [{ id: "libraryLineStack", ok: false, why: `an ancestor clips the line under the cover: ${seen.clip}`.slice(0, 220) }];
  const over = seen.below.find(item => item.z >= seen.coverZ);
  return [over ? { id: "libraryLineStack", ok: false, why: `a cover below the focused one stacks at z ${over.z} (the focused cover ${seen.coverZ})`, where: over.where } : { id: "libraryLineStack", ok: true }];
}
// Pure: the hit test of libraryLinePaint answered by an ancestor of the cover is a fall-through, never a paint over it.
export const fellThrough3428 = (top: any, cover: any): boolean => { try { return !!top && !!cover && top !== cover && typeof top.contains === "function" && top.contains(cover); } catch { return false; } };

// ---- AW6: Home's title on Consoles, Recents and Club ----
// homeSettled warned "Home loaded with the title fading in" on all three: coreHomeScreen.tsx HeroTitle drew the first
// title still (3.4.26 AN1) but faded in every later change, and these pages change their title without the user: the
// Consoles row reorders when the club's picks arrive (a pick leads it), a Recent game's name arrives after the first
// render. A change before the user has moved the focus (the settle guard's data-core-moved on <html>) is drawn still,
// at opacity 1 from its first paint; only a move the user made crossfades. Pure.
export const MOVED_ATTRIBUTE_3428 = "data-core-moved";
export function titleStill3428(prior: string | undefined, moved: boolean): boolean {
  return !prior || !moved;
}
export function userMoved3428(element: any): boolean {
  try { return !!element?.ownerDocument?.documentElement?.hasAttribute?.(MOVED_ATTRIBUTE_3428); } catch { return false; }
}

// ---- AZ1: Home > Apps, couch apps only ----
// Vonn (9 Dec 16:58): keep what is watched, played or talked to from the couch (Claude, Nuvio, Stremio, YouTube,
// XBPlay, plus Task manager and Add app); tools go (Lossless Scaling, OBS Studio, SAO Utils 2, Start11 x2, SteamVR,
// Wallpaper Engine and anything like them). Rule: a non-Steam shortcut counts unless it is a ROM (3.4.27's rule) or is
// named like a utility; Steam software counts only when it is a media / streaming app (coreApps.tsx isMediaAppName, or
// one of COUCH_APPS_3428). Any tile can also be hidden from its Options (A Options menu entry "Hide from Apps"), kept in
// Steam's localStorage (APPS_HIDDEN_KEY_3428, as Core's other UI settings), and shown again from the Add app tile's Options.
export const COUCH_APPS_3428 = /^(?:claude|xbplay|geforce now|boosteroid|chatgpt)\b/i;
export const UTILITY_APPS_3428 = new RegExp([
  // 3.5.8 (Vonn: Start11 listed twice): every Start11 entry, "Start11", "Start11 v2", "Start11v2", "Stardock Start11".
  "lossless scaling", "obs(?: studio)?", "sao utils", "(?:stardock )?start11[\\w.-]*", "startallback", "start ?is ?back", "steamvr", "wallpaper engine", "lively wallpaper",
  "rainmeter", "fences", "windowblinds", "displayfusion", "translucenttb", "explorerpatcher", "powertoys", "autohotkey", "process lasso",
  "msi afterburner", "rivatuner", "hwinfo", "cpu-z", "gpu-z", "hwmonitor", "ds4windows", "dsx", "dualsensex", "x360ce", "joytokey", "antimicrox",
  "steam rom manager", "emudeck", "playnite", "launchbox", "reshade", "special k", "cheat engine", "wemod", "vortex", "mod organizer",
  "geforce experience", "nvidia app", "amd software", "adrenalin", "armou?ry crate", "icue", "g hub", "razer synapse", "signalrgb", "openrgb",
  "voicemeeter", "equalizer apo", "soundswitch", "sunshine", "apollo", "virtual desktop", "oculus", "meta quest link", "vr ?chat ?tools?",
  "task manager", "control panel", "command prompt", "cmd", "powershell", "windows terminal", "file explorer", "notepad", "7-zip", "winrar", "everything", "ccleaner",
].map(word => `(?:${word})`).join("|").replace(/^/, "^(?:").concat(")(?:\\b|$)"), "i");
export const isUtilityApp3428 = (name: unknown) => UTILITY_APPS_3428.test(String(name ?? "").trim());
// Whether an app Steam lists (homeSteamApps3427's result) counts as a couch app. `media`: coreApps.tsx isMediaAppName. Pure.
export function isCouchApp3428(app: { name: string; kind: "shortcut" | "steam" }, media: (name: string) => boolean): boolean {
  if (isUtilityApp3428(app.name)) return false;
  return app.kind === "shortcut" || media(app.name) || COUCH_APPS_3428.test(app.name.trim());
}
export const APPS_HIDDEN_KEY_3428 = "core.ui.apps-hidden";
export const APPS_HIDDEN_MAX_3428 = 200;
export type HiddenApp3428 = { id: string; name: string };
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | null | undefined;
export function readHiddenApps3428(store: Store): HiddenApp3428[] {
  try {
    const raw = JSON.parse(String(store?.getItem(APPS_HIDDEN_KEY_3428) ?? "[]"));
    if (!Array.isArray(raw)) return [];
    const out: HiddenApp3428[] = [];
    for (const item of raw.slice(0, APPS_HIDDEN_MAX_3428)) {
      const id = String(item?.id ?? "").slice(0, 300), name = String(item?.name ?? "").slice(0, 120);
      if (id && !out.some(other => other.id === id)) out.push({ id, name: name || id });
    }
    return out;
  } catch { return []; }
}
export function writeHiddenApps3428(store: Store, list: HiddenApp3428[]): HiddenApp3428[] {
  const clean = readHiddenApps3428({ getItem: () => JSON.stringify(list), setItem() {} });
  try { store?.setItem(APPS_HIDDEN_KEY_3428, JSON.stringify(clean)); } catch { /* This session only. */ }
  return clean;
}
export const hideApp3428 = (list: HiddenApp3428[], app: HiddenApp3428) => list.some(item => item.id === app.id) ? list : [...list, app];
export const showApp3428 = (list: HiddenApp3428[], id: string) => list.filter(item => item.id !== id);
type AppsWords = { hide: string; hidden: string; none: string; shown: string; save: string };
const APPS_WORDS: Record<string, AppsWords> = {
  en: { hide: "Hide from Apps", hidden: "Hidden apps", none: "No hidden apps.", shown: "Show in Apps", save: "Save" },
  it: { hide: "Nascondi da App", hidden: "App nascoste", none: "Nessuna app nascosta.", shown: "Mostra in App", save: "Salva" },
  es: { hide: "Ocultar de Apps", hidden: "Apps ocultas", none: "No hay apps ocultas.", shown: "Mostrar en Apps", save: "Guardar" },
  fr: { hide: "Masquer des Apps", hidden: "Apps masquées", none: "Aucune app masquée.", shown: "Afficher dans Apps", save: "Enregistrer" },
  de: { hide: "Aus Apps ausblenden", hidden: "Ausgeblendete Apps", none: "Keine ausgeblendeten Apps.", shown: "In Apps zeigen", save: "Speichern" },
  pt: { hide: "Ocultar das Apps", hidden: "Apps ocultas", none: "Nenhuma app oculta.", shown: "Mostrar nas Apps", save: "Guardar" },
  uk: { hide: "Сховати з Програм", hidden: "Сховані програми", none: "Немає схованих програм.", shown: "Показати в Програмах", save: "Зберегти" },
  ru: { hide: "Скрыть из Приложений", hidden: "Скрытые приложения", none: "Нет скрытых приложений.", shown: "Показать в Приложениях", save: "Сохранить" },
  zh: { hide: "从应用中隐藏", hidden: "已隐藏的应用", none: "没有隐藏的应用。", shown: "在应用中显示", save: "保存" },
  ja: { hide: "アプリから隠す", hidden: "非表示のアプリ", none: "非表示のアプリはありません。", shown: "アプリに表示", save: "保存" },
  ko: { hide: "앱에서 숨기기", hidden: "숨긴 앱", none: "숨긴 앱이 없습니다.", shown: "앱에 표시", save: "저장" },
  hi: { hide: "ऐप्स से छिपाएँ", hidden: "छिपे हुए ऐप्स", none: "कोई छिपा ऐप नहीं।", shown: "ऐप्स में दिखाएँ", save: "सहेजें" },
};
export const APPS_WORDS_LANGUAGES_3428 = Object.keys(APPS_WORDS);
export function appsWords3428(locale: unknown): AppsWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return APPS_WORDS[language === "ua" ? "uk" : language] ?? APPS_WORDS.en;
}

// ---- BA3 / BC5: the game page holds still while the focus moves along the play bar ----
// Videos 9079 (ROM, 50 Cent: Bulletproof, Install) and 9080 (Steam, Sword Art Online): D-pad Right from Play / Install
// took the page down to screen two (Steam's compact header strip with the play bar at the top, the tab row under it),
// then back. 3.4.27 (AV6) kept Core's keeper from starting that scroll; it was not the keeper. Both pages share Steam's
// play section (23-game-steam.json and 31-game-rom.json: div._3scbHORkYB7utTUGfkMCC_, the ROM's also
// .romm-core-playbar), whose controls Core and The Collector both treat as screen one (coreUi.ts watchGameView only
// moves the page when the focus leaves or enters it; The Collector's holdScreens the same). What moves the page is
// Steam's own reveal of the newly focused control: its focus navigation scrolls the page scroller a few px towards the
// control (the icons end at 709 against a band of 701-707), and Steam's game page turns any scroll from the top into
// its compact screen-two layout. The guard: when the focus lands on a play-bar control while the page rests at its top
// (screen one), the bar is marked PLAYBAR_STILL_ATTRIBUTE_3428 and any scroll of the page scroller away from the top is
// undone in the same frame (a capture listener on the document runs before Steam's own on the scroller), for as long
// as the focus stays in the bar. A focus leaving the bar (Down to the tabs) lifts it first, so Core's and The
// Collector's own slide to screen two run as before; Up into the bar from screen two is not held (the page is not at
// its top) until the slide back has arrived. Published to The Collector in core.gameView (playBarStill).
export const PLAYBAR_STILL_ATTRIBUTE_3428 = "data-core-playbar-still";
export const PLAYBAR_STILL_3428 = Object.freeze({ version: 1, attribute: PLAYBAR_STILL_ATTRIBUTE_3428, holds: "the page scroller at its top while the focus moves inside the play bar on screen one",
  rule: "a focus move between two play-bar controls never scrolls the page; leaving the bar (Down) is the plugin's own screen-two slide" });
export const PLAYBAR_TOP_SLACK_PX = 1;
// Pure: whether a focus landing in the play bar holds the page (the page at its top).
export const holdsPlayBar3428 = (inBar: boolean, scrollTop: number) => inBar && Number.isFinite(scrollTop) && scrollTop <= PLAYBAR_TOP_SLACK_PX;
function pageScrollerOf(element: any, view: any): any {
  for (let node = element?.parentElement, i = 0; node && i < 40; node = node.parentElement, i++) {
    try {
      const overflow = String(view?.getComputedStyle?.(node)?.overflowY ?? "");
      if ((overflow === "auto" || overflow === "scroll" || overflow === "overlay") && node.scrollHeight > node.clientHeight) return node;
    } catch { return undefined; }
  }
  return undefined;
}
export function installPlayBarStill3428(doc: any, bars: () => string | undefined, count?: (name: string) => void): () => void {
  const view: any = doc?.defaultView;
  let held: { bar: any; scroller: any } | undefined;
  const scrollers = new WeakMap<any, any>();
  const release = () => { if (!held) return; try { held.bar.removeAttribute(PLAYBAR_STILL_ATTRIBUTE_3428); } catch { /* Gone. */ } held = undefined; };
  const onFocus = (event: any) => {
    try {
      const selector = bars();
      const target: any = event?.target;
      const bar = selector && typeof target?.closest === "function" ? target.closest(selector) : null;
      if (!bar) { release(); return; }
      if (held?.bar === bar) return;
      release();
      let scroller = scrollers.get(bar);
      if (!scroller || !scroller.isConnected || !scroller.contains(bar)) { scroller = pageScrollerOf(bar, view); if (scroller) scrollers.set(bar, scroller); }
      if (!scroller || !holdsPlayBar3428(true, Number(scroller.scrollTop) || 0)) return;
      held = { bar, scroller };
      bar.setAttribute(PLAYBAR_STILL_ATTRIBUTE_3428, "");
    } catch { release(); }
  };
  const onScroll = (event: any) => {
    const current = held;
    if (!current || event?.target !== current.scroller) return;
    try {
      if (!current.bar.isConnected) { release(); return; }
      if ((Number(current.scroller.scrollTop) || 0) > PLAYBAR_TOP_SLACK_PX) { current.scroller.scrollTop = 0; count?.("playbar-still"); }
    } catch { /* Steam's scroll stands. */ }
  };
  try {
    doc.addEventListener("focusin", onFocus, true);
    doc.addEventListener("scroll", onScroll, { capture: true, passive: true });
  } catch { return () => {}; }
  return () => {
    release();
    try { doc.removeEventListener("focusin", onFocus, true); doc.removeEventListener("scroll", onScroll, true); } catch { /* Gone. */ }
  };
}
// Pure: a held play bar's page sits at its top.
export function playBarStillVerdict3428(seen: { scrollTop: number; where?: string } | undefined): CheckResult3428[] {
  if (!seen || !Number.isFinite(seen.scrollTop)) return [];
  return [seen.scrollTop <= PLAYBAR_TOP_SLACK_PX + 1 ? { id: "playBarStill", ok: true } : { id: "playBarStill", ok: false, why: `the focus is on the play bar and the page is scrolled ${Math.round(seen.scrollTop)} px`, where: seen.where }];
}

// ---- This round's tour checks (coreUiChecks.ts pageChecks) ----
//   bigPlate          no focused element covering half the screen or more carries Core's plate or line (AW1).
//   settingsRowRest   in Settings, no row at rest wears a dark plate (AW3).
//   libraryLineStack  the focused Library cover stacks above every cover below it and no ancestor clips its line (AW4).
//   playBarStill      while the play bar holds the page (data-core-playbar-still), the page sits at its top (BA3).
const all3428 = (root: any, selector: string, max = 400): any[] => { try { return Array.from(root?.querySelectorAll?.(selector) ?? []).slice(0, max); } catch { return []; } };
const rectOf = (node: any) => { try { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 && r.height > 0 ? r : undefined; } catch { return undefined; } };
const labelOf = (node: any) => { try { return `${String(node.tagName ?? "").toLowerCase()}${Array.from(node.classList ?? []).slice(0, 2).map(name => `.${name}`).join("")}`; } catch { return "?"; } };
const zOf = (value: unknown) => { const z = Number.parseInt(String(value ?? ""), 10); return Number.isFinite(z) ? z : 0; };
export function checks3428Pages(doc: any, dom: { capsule?: string } = {}): CheckResult3428[] {
  const out: CheckResult3428[] = [];
  const view = doc?.defaultView;
  if (!view) return out;
  const style = (node: any, pseudo?: string) => { try { return view.getComputedStyle(node, pseudo); } catch { return undefined; } };
  const vw = Number(view.innerWidth) || 0, vh = Number(view.innerHeight) || 0;
  const steps: Array<() => CheckResult3428[]> = [
    () => {
      if (!(vw > 0 && vh > 0)) return [];
      return bigPlateVerdict3428(all3428(doc, ".gpfocus,:focus-visible", 40).map(node => {
        const r = rectOf(node);
        const s = style(node);
        return { share: r ? (Math.min(r.width, vw) * Math.min(r.height, vh)) / (vw * vh) : 0, fill: s?.backgroundColor, image: s?.backgroundImage, where: labelOf(node) };
      }));
    },
    () => {
      if (doc.documentElement?.getAttribute?.("data-core-route") !== "settings") return [];
      const column = all3428(doc, ".DialogContent_InnerWidth", 4).map(rectOf).find(Boolean);
      if (!column) return [];
      const rows = all3428(doc, ".DialogControlsSection .Panel.Focusable", 120).filter(node => !node.matches?.(".gpfocus,.gpfocuswithin") && !node.closest?.(".gpfocus"));
      return restingRowVerdict3428(rows.map(node => ({ node, r: rectOf(node) })).filter(item => !!item.r && item.r.bottom > 0 && item.r.top < vh)
        .map(item => ({ fill: style(item.node)?.backgroundColor, width: item.r!.width, columnWidth: column.width, height: item.r!.height, where: labelOf(item.node) })));
    },
    () => {
      if (!dom.capsule) return [];
      const cover = all3428(doc, `[data-core-library-scroller] ${dom.capsule}`).find(node => node.matches?.(".gpfocus,.gpfocuswithin"));
      const scroller = cover?.closest?.("[data-core-library-scroller]");
      const box = rectOf(cover);
      if (!cover || !scroller || !box) return [];
      const after = style(cover, "::after");
      if (!after || after.content === "none") return [];
      const scale = box.width / Math.max(1, Number(cover.offsetWidth) || box.width);
      const lineBottom = box.top + ((Number.parseFloat(String(after.top)) || 0) + (Number.parseFloat(String(after.height)) || 3)) * scale;
      let clip: string | undefined;
      for (let node = cover.parentElement, i = 0; node && node !== scroller && i < 12; node = node.parentElement, i++) {
        const s = style(node), r = rectOf(node);
        const clips = /hidden|clip|scroll|auto/.test(String(s?.overflowY ?? "visible")) || /paint|strict|content/.test(String(s?.contain ?? "")) || (s?.clipPath && s.clipPath !== "none");
        if (clips && r && r.bottom < lineBottom - 0.5) { clip = `${labelOf(node)} (overflow-y ${s?.overflowY}, bottom ${Math.round(r.bottom)})`; break; }
      }
      const below = all3428(scroller, dom.capsule, 120).filter(node => node !== cover).map(node => ({ node, r: rectOf(node) }))
        .filter(item => !!item.r && item.r.top >= box.bottom - 1 && item.r.top < lineBottom + 60).map(item => ({ z: zOf(style(item.node)?.zIndex), where: labelOf(item.node) }));
      return lineStackVerdict3428({ coverZ: zOf(style(cover)?.zIndex), below, clip, lineBottom });
    },
    () => {
      const bar = all3428(doc, `[${PLAYBAR_STILL_ATTRIBUTE_3428}]`, 2).find(rectOf);
      if (!bar) return [];
      const scroller = pageScrollerOf(bar, view);
      return scroller ? playBarStillVerdict3428({ scrollTop: Number(scroller.scrollTop) || 0, where: labelOf(scroller) }) : [];
    },
  ];
  for (const step of steps) { try { out.push(...step()); } catch { /* The next check. */ } }
  return out;
}
