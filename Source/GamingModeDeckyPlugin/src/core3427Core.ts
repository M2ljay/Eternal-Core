// Eternal Core 3.4.27 (agent m4/3427-core): queue AS1, AS2, AS7, AS8, AS12 (QUEUE-3.4.15 sections AS, AV), each proved
// against the 3.4.26 tour (ui-tour-3.4.26-20261209-020347: 01-home, 17-library-retro, 23-game-steam, 31-game-rom json and
// the jpgs). Pure helpers, stylesheet builders, two small marks (Settings, Library covers) and this round's tour checks
// (checks3427Core, wired into coreUiChecks.ts pageChecks). No has-selector and no class-substring selector anywhere.
// Self-contained but for the learned class store (coreLearnedClasses.ts, itself import-free).
import { COVER_BAR_RESCAN_MS } from "./core3428Perf"; // 3.4.28 (AW7/AX1)
import { learnedLibraryBar3427, learnedSettingsSlab3427, learnedSettingsText3427, learnLibraryBar3427, learnSettingsSlab3427, learnSettingsText3427 } from "./coreLearnedClasses";

export type CheckResult3427 = { id: string; ok: boolean; why?: string; where?: string };
const BOOST = ":not(#core-ui-boost)";
const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");
export const CORE_3427 = { crimson: "#E0314A", gunmetal: "#23282E", plate: "#4B545D" } as const;

// ---- AS1: the avatar ring's state rules ----
// The state attribute (data-core-dl, data-core-dl-icon, data-core-dl-paused, data-core-listening, data-core-battery-low)
// lives on <html> (coreAvatarRing.ts flag(doc.documentElement)). It is read as the avatar's ancestor through :is(), which
// takes its argument's weight (one attribute), so a state rule outranks the base rule it overrides (both !important);
// :where() weighed nothing. `root` is html[data-core-ui]; coreUiStyles.ts avatar-ring writes the same form. Pure.
export function avatarStateSelector3427(root: string, attribute: string, avatar: string, tail = ""): string {
  return `${root} ${avatar}:is([${attribute}] *)${tail}`;
}
// The arc is drawn whenever <html> says something downloads. Pure.
export function avatarArcVerdict3427(seen: { downloading: boolean; arcDisplay?: string }): CheckResult3427[] {
  if (!seen.downloading || seen.arcDisplay === undefined) return [];
  return [seen.arcDisplay === "block" ? { id: "avatarArc", ok: true } : { id: "avatarArc", ok: false, why: `html has data-core-dl and the avatar's arc computes display ${seen.arcDisplay}` }];
}

// ---- AS2: Play's background image ----
// 23-game-steam.json, the focused Play div._3ydigb6zZAjJ0JCDgHwSYA._2AzIX5kl9k6JnxLfR5H4kX at (38,664): fill
// rgb(224,49,74), image "radial-gradient+linear-gradient". The ROM Play (31-game-rom.json, same place, .romm-native-play)
// reads exactly the same: that image is Core's own white line (focusLineLayers: two radial caps and a linear bar), not a
// Steam gradient. Play therefore carries no image at rest and exactly Core's three line layers when focused; anything
// else (a url, a fourth layer, a different gradient) is someone else's paint over the crimson. Pure.
export function playImageVerdict3427(seen: { focused: boolean; image: string; where?: string }): CheckResult3427[] {
  const image = String(seen.image ?? "none").trim();
  if (!seen.focused) return [image === "none" || image === "" ? { id: "playImage", ok: true } : { id: "playImage", ok: false, why: `Play at rest draws a background image (${image.slice(0, 80)})`, where: seen.where }];
  // Focused without any image: the white line's absence is the primaryLine check's to report, not a paint over Play.
  if (image === "none" || image === "") return [{ id: "playImage", ok: true }];
  const radial = (image.match(/radial-gradient\(/g) ?? []).length, linear = (image.match(/linear-gradient\(/g) ?? []).length;
  const other = /url\(|conic-gradient\(|repeating-/.test(image);
  return [radial === 2 && linear === 1 && !other ? { id: "playImage", ok: true }
    : { id: "playImage", ok: false, why: `focused Play's background image is not Core's line alone (${radial} radial, ${linear} linear${other ? ", other" : ""})`, where: seen.where }];
}

// ---- AS7: the Library's focus line under the cover ----
// 17-library-retro.json: the focused box div.WYgDg9NyCcMIVuMyZ_NBC (portrait.LibraryItemBox, 43,161 176x264 lifted)
// clips (overflow hidden) and its ::after, the 28 x 3 crimson line, sat 4 px up inside the art, where Steam's badge row
// (div.tvCvyQrDNndbXWp_b5__b, its bottom 8 px) and bright art fought it. The line now sits LIBRARY_LINE_UNDER_PX under the
// cover, still the cover's own ::after (static CSS, the first frame, Kinetic Dock's scale-in): the box clips only
// sideways (overflow-x clip, overflow-y visible), its art children keep the rounded corners themselves, and the sheen
// (::before) spans the box's height only, so nothing else leaves the box downward. Room: the line reaches 9 px under
// the cover; Steam's rows are 42 px apart (17-library-retro: 172..430, next row 472) and the scroller's scroll margin
// (LIBRARY_COVER_BOTTOM_ROOM_PX) already keeps more than that above the footer.
export const LIBRARY_LINE_UNDER_PX = 6;
export function libraryLineUnder3427Css(boxes: string[]): string {
  if (!boxes.length) return "";
  const list = (tail: string) => boxes.map(sel => `${sel}${BOOST}${tail}`).join(",");
  return `${list("")}{${imp({ overflow: "visible", "overflow-x": "clip", "overflow-y": "visible" })}}` +
    `${list(" > *")}{${imp({ "border-radius": "inherit", overflow: "hidden" })}}` +
    `${list("::before")}{${imp({ top: "0", bottom: "0" })}}` +
    `${list("::after")}{${imp({ top: `calc(100% + ${LIBRARY_LINE_UNDER_PX}px)`, bottom: "auto" })}}`;
}
// The focused cover's line sits under it: its ::after starts at or below the cover's own bottom edge. Pure.
export function lineUnderVerdict3427(seen: { coverHeight: number; lineTop: number; where?: string } | undefined): CheckResult3427[] {
  if (!seen || !(seen.coverHeight > 0) || !Number.isFinite(seen.lineTop)) return [];
  return [seen.lineTop >= seen.coverHeight - 0.5 ? { id: "libraryLineUnder", ok: true }
    : { id: "libraryLineUnder", ok: false, why: `the focus line is ${Math.round(seen.coverHeight - seen.lineTop)} px inside the cover, not under it`, where: seen.where }];
}

// ---- AS8 / AS12: colour tests ----
type Rgba = { r: number; g: number; b: number; a: number };
export function rgba3427(value: unknown): Rgba | undefined {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return undefined;
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) };
}
// Steam's blue (the 1A9FFF family): the same test as coreSettingsSegments3421.ts isSteamBlue.
export const isSteamBlue3427 = (c: Rgba | undefined) => !!c && c.a > 0.4 && c.b >= 200 && c.r <= 120 && c.g >= 120 && c.b - c.r >= 100;
// Steam's cyan download bar on a Library cover (11-library-installed.jpg, Aliens: #34FFFD), and its blue relatives.
export const isSteamCyan3427 = (c: Rgba | undefined) => !!c && c.a > 0.4 && c.r <= 130 && c.g >= 150 && c.b >= 180;
// A resting slab: a dark, opaque-ish grey fill (Steam's controller page rows, 51-settings-core-controller-2.jpg:
// Controller Name, Connection, Battery, Identify Controller, Game rumble, Steam haptics on a #23262E-like plate). Pure.
export function isRestingSlab3427(seen: { fill: unknown; width: number; columnWidth: number; height: number }): boolean {
  const c = rgba3427(seen.fill);
  if (!c || c.a <= 0.05 || isSteamBlue3427(c)) return false;
  const light = (Math.max(c.r, c.g, c.b) + Math.min(c.r, c.g, c.b)) / 510;
  return light <= 0.45 && seen.columnWidth > 0 && seen.width >= seen.columnWidth * 0.7 && seen.height >= 30 && seen.height <= 160;
}
// A short status word in Steam's blue ("Active" on the Steam Controller's Pairing Info). Pure.
export const isBlueWord3427 = (seen: { colour: unknown; text: string; children: number }) =>
  seen.children === 0 && seen.text.trim().length > 0 && seen.text.trim().length <= 24 && isSteamBlue3427(rgba3427(seen.colour));

// ---- AS8: Steam Settings > Controller > Steam Controller ----
// No tour JSON holds this page (the 3.4.26 per-page set has no Settings capture); 51-settings-core-controller-2/-3.jpg
// show the rows on gunmetal plates at rest and "Active" in Steam's blue. As coreSettingsSegments3421.ts does for Steam's
// blue segments, the page is read by what it shows, inside Settings' page column: a wide dark plate at rest is marked
// data-core-settings-slab, a short blue word data-core-steam-blue-text, and (never while focused) their hashed classes are
// learned (coreLearnedClasses.ts), so the stylesheet draws them flat / crimson from the first frame on the next visit.
export const SETTINGS_SLAB_ATTRIBUTE = "data-core-settings-slab";
export const SETTINGS_BLUE_TEXT_ATTRIBUTE = "data-core-steam-blue-text";
export const SETTINGS_3427_SEEN = "data-core-3427-seen";
const SETTINGS_COLUMN = ".DialogContent_InnerWidth";
const SKIP_TAGS = new Set(["IMG", "SVG", "CANVAS", "VIDEO", "STYLE", "INPUT", "BUTTON", "PATH"]);
// 3.4.28 (AW3, 51-settings-core-controller-2.json): Core's merged pages (div.core-settings-merged[data-core-settings-page])
// hold Steam's own page in section.core-settings-steam[data-core-settings-steam]: that section is Steam's and is read;
// before, every Steam row and word there was skipped as Core's own (no slab or blue-word mark on the controller page).
const ownRoot = (element: any) => { try { return !!element.closest?.(".ph-controls,[data-core-page-root],[data-core-settings-page]") && !element.closest?.("[data-core-settings-steam]"); } catch { return false; } };
const classKey = (element: any) => { try { return String(element.className?.baseVal ?? element.className ?? "").split(/\s+/).filter(name => name && !/^(gpfocus|gpfocuswithin)$/.test(name)).sort().join(" "); } catch { return ""; } };
export function markSettings3427(doc: any, limit = 160): number {
  let column: any;
  try { column = doc?.querySelector?.(SETTINGS_COLUMN); } catch { column = undefined; }
  const view = doc?.defaultView;
  if (!column || !view) return 0;
  let columnWidth = 0;
  try { columnWidth = Number(column.getBoundingClientRect?.().width) || 0; } catch { columnWidth = 0; }
  let looked = 0, marked = 0;
  const queue: any[] = Array.from(column.children ?? []);
  for (let index = 0; index < queue.length && index < 3000 && looked < limit; index++) {
    const element = queue[index];
    const tag = String(element?.tagName ?? "").toUpperCase();
    if (SKIP_TAGS.has(tag)) continue;
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
    const key = classKey(element);
    if (element.getAttribute?.(SETTINGS_3427_SEEN) === key) continue;
    looked++;
    try {
      element.setAttribute(SETTINGS_3427_SEEN, key);
      if (ownRoot(element) || element.matches?.(".DialogButton,.DialogInput,.DialogDropDown,[role='button'],[role='slider'],[role='switch']")) continue;
      const style = view.getComputedStyle(element);
      const focused = !!element.closest?.(".gpfocus,.gpfocuswithin");
      if (isBlueWord3427({ colour: style?.color, text: String(element.textContent ?? ""), children: Number(element.children?.length ?? 0) })) {
        element.setAttribute(SETTINGS_BLUE_TEXT_ATTRIBUTE, "1"); marked++;
        if (!focused) learnSettingsText3427(element);
        continue;
      }
      if (element.matches?.(".gpfocus,.gpfocuswithin")) continue;
      const rect = element.getBoundingClientRect?.();
      if (isRestingSlab3427({ fill: style?.backgroundColor, width: Number(rect?.width) || 0, columnWidth, height: Number(rect?.height) || 0 })) {
        element.setAttribute(SETTINGS_SLAB_ATTRIBUTE, "1"); marked++;
        learnSettingsSlab3427(element);
      }
    } catch { /* Left as Steam drew it. */ }
  }
  return marked;
}
// Inside Settings' dialogs: a slab is clear at rest (the focused row keeps Core's row focus), a blue word is crimson.
export function settings3427Css(dialogs: string[], root = "html[data-core-ui]"): string {
  const slabs = [`[${SETTINGS_SLAB_ATTRIBUTE}]`, ...learnedSettingsSlab3427()];
  const words = [`[${SETTINGS_BLUE_TEXT_ATTRIBUTE}]`, ...learnedSettingsText3427()];
  const scopes = dialogs.length ? dialogs : [root];
  const at = (list: string[], tail: string) => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}${tail}${BOOST}`)).join(",");
  return `${at(slabs, ":not(.gpfocus):not(.gpfocuswithin)")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent" })}}` +
    `${at(words, "")}{${imp({ color: CORE_3427.crimson, "-webkit-text-fill-color": CORE_3427.crimson })}}`;
}

// ---- AS12: Steam's download bar on a Library cover ----
// 11-library-installed.jpg: Aliens: Fireteam Elite's cover carries Steam's cyan bar (#34FFFD) along its bottom, 4 px in;
// in 17-library-retro.json that is the box's badge row div.tvCvyQrDNndbXWp_b5__b (the bottom 8 px) and its child
// div._3BPFqWN5T-x8njyrRYM1CX (47,421, height 0 while nothing downloads). No class map names it: while <html> says
// something downloads (data-core-dl) and nothing is learned yet, the covers on screen are read once per pass (style only,
// at most LIBRARY_BAR_SCAN covers, the overlay's descendants), a cyan bar is marked data-core-cover-bar and its classes
// learned; the stylesheet then paints it crimson from the first frame. Once learned, the scan stops.
export const COVER_BAR_ATTRIBUTE = "data-core-cover-bar";
export const LIBRARY_BAR_SCAN = 48;
// 3.4.28 (AW7/AX1, core3428Perf.ts COVER_BAR_RESCAN_MS): a cover read without a bar is not read again for a while (each read
// is up to 16 computed styles), so a download that never shows a bar does not rescan 48 covers on every pass.
const coverBarSeen = new WeakMap<object, number>();
export function markLibraryBars3427(doc: any, library: string | undefined, box: string | undefined, now: number = Date.now()): number {
  const view = doc?.defaultView;
  if (!view || !library || !box) return 0;
  try { if (!doc.documentElement?.hasAttribute?.("data-core-dl") || learnedLibraryBar3427().length) return 0; } catch { return 0; }
  let marked = 0;
  let covers: any[] = [];
  try { covers = Array.from(doc.querySelectorAll(`${library} ${box}`)).slice(0, LIBRARY_BAR_SCAN) as any[]; } catch { covers = []; }
  for (const cover of covers) {
    const seen = cover && typeof cover === "object" ? coverBarSeen.get(cover) : undefined;
    if (seen !== undefined && now - seen < COVER_BAR_RESCAN_MS) continue;
    let parts: any[] = [];
    try { parts = Array.from(cover.querySelectorAll(":scope > :not(:first-child) *")).slice(0, 16) as any[]; } catch { parts = []; }
    for (const part of parts) {
      try {
        const style = view.getComputedStyle(part);
        const height = Number.parseFloat(String(style?.height ?? "")) || 0;
        if (height <= 0 || height > 10 || !isSteamCyan3427(rgba3427(style?.backgroundColor))) continue;
        if (part.getAttribute(COVER_BAR_ATTRIBUTE) !== "1") part.setAttribute(COVER_BAR_ATTRIBUTE, "1");
        marked++;
        learnLibraryBar3427(part);
      } catch { /* Next. */ }
    }
    try { if (cover && typeof cover === "object") coverBarSeen.set(cover, now); } catch { /* Read again next pass. */ }
  }
  return marked;
}
export function libraryBar3427Css(boxes: string[]): string {
  const bars = [`[${COVER_BAR_ATTRIBUTE}]`, ...learnedLibraryBar3427()];
  if (!boxes.length) return "";
  return `${boxes.flatMap(box => bars.map(bar => `${box} ${bar}${BOOST}`)).join(",")}{${imp({ "background-color": CORE_3427.crimson, "background-image": "none", "box-shadow": "none", filter: "none" })}}`;
}

// ---- This round's tour checks (coreUiChecks.ts pageChecks) ----
//   avatarArc         while <html> carries data-core-dl, the avatar's arc computes display block (AS1).
//   playImage         Steam's Play at rest draws no background image (AS2; the focused one is read by playColour).
//   libraryLineUnder  the focused Library cover's line sits under the cover (AS7).
//   appsGrid          Home > Apps: the grid fills its row (no column's worth of room on the right) and starts below the
//                     tab row like Favorites (AS3, AV7).
//   coverBar          a marked cover download bar is crimson (AS12).
const all3427 = (root: any, selector: string): any[] => { try { return Array.from(root?.querySelectorAll?.(selector) ?? []); } catch { return []; } };
const rectOf = (node: any) => { try { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 && r.height > 0 ? r : undefined; } catch { return undefined; } };
const labelOf = (node: any) => { try { return `${String(node.tagName ?? "").toLowerCase()}${Array.from(node.classList ?? []).slice(0, 2).map(name => `.${name}`).join("")}`; } catch { return "?"; } };
// The grid's top under the tab row: Favorites' starts ~78 px under it (02-home-favorites.jpg), Apps' started 33 (04).
export const APPS_GRID_TOP_MIN_PX = 48;
// Pure: the Apps grid's right gap against one column (a tile and a gap).
export function appsGridVerdict3427(seen: { gridRight: number; contentRight: number; tileWidth: number; gap: number; gridTop: number; rowBottom?: number }): CheckResult3427[] {
  const out: CheckResult3427[] = [];
  const room = seen.contentRight - seen.gridRight;
  out.push(room < seen.tileWidth / 2 ? { id: "appsGrid", ok: true } : { id: "appsGrid", ok: false, why: `the Apps grid leaves ${Math.round(room)} px free on the right` });
  if (seen.rowBottom !== undefined && seen.gridTop < seen.rowBottom + APPS_GRID_TOP_MIN_PX) out.push({ id: "appsGridTop", ok: false, why: `the Apps grid starts ${Math.round(seen.gridTop - seen.rowBottom)} px under the tab row` });
  return out;
}
export function checks3427Core(doc: any, dom: { header?: string; play?: string; capsule?: string; tabRow?: string } = {}): CheckResult3427[] {
  const out: CheckResult3427[] = [];
  const view = doc?.defaultView;
  if (!view) return out;
  const style = (node: any, pseudo?: string) => { try { return view.getComputedStyle(node, pseudo); } catch { return undefined; } };
  const steps: Array<() => CheckResult3427[]> = [
    () => {
      const arc = all3427(doc, ".avatarHolder [data-core-avatar-arc]")[0];
      return avatarArcVerdict3427({ downloading: !!doc.documentElement?.hasAttribute?.("data-core-dl"), arcDisplay: arc ? String(style(arc)?.display ?? "") : undefined });
    },
    () => {
      if (!dom.play || doc.documentElement?.getAttribute?.("data-core-page") !== "game") return [];
      const play = all3427(doc, dom.play).find(node => !node.closest?.(".romm-game-view") && !node.matches?.(".gpfocus,:focus-visible,:focus") && rectOf(node));
      return play ? playImageVerdict3427({ focused: false, image: String(style(play)?.backgroundImage ?? "none"), where: labelOf(play) }) : [];
    },
    () => {
      if (!dom.capsule) return [];
      const cover = all3427(doc, `[data-core-library-scroller] ${dom.capsule}`).find(node => node.matches?.(".gpfocus,.gpfocuswithin"));
      if (!cover) return [];
      const after = style(cover, "::after");
      if (!after || after.content === "none") return [];
      return lineUnderVerdict3427({ coverHeight: Number(cover.offsetHeight) || 0, lineTop: Number.parseFloat(String(after.top ?? "")), where: labelOf(cover) });
    },
    () => {
      const root = all3427(doc, '[data-core-apps="apps"]').find(node => !!rectOf(node));
      const grid = root ? all3427(root, ".core-apps-grid")[0] : undefined;
      const tiles = grid ? all3427(grid, "[data-core-app-id]").map(rectOf).filter(Boolean) as any[] : [];
      if (!root || !grid || !tiles.length) return [];
      const content = rectOf(root), box = rectOf(grid);
      const gap = Number.parseFloat(String(style(grid)?.columnGap ?? "16")) || 16;
      const row = dom.tabRow ? all3427(doc, dom.tabRow).map(rectOf).filter((r: any) => r && box && r.bottom <= box.top + 4).pop() : undefined;
      return appsGridVerdict3427({ gridRight: Math.max(...tiles.map((r: any) => r.right)), contentRight: content!.right, tileWidth: tiles[0].width, gap, gridTop: box!.top, rowBottom: row?.bottom });
    },
    () => {
      const bars = all3427(doc, `[${COVER_BAR_ATTRIBUTE}]`).filter(node => !!rectOf(node));
      if (!bars.length) return [];
      const cyan = bars.find(node => !/rgb\(224, 49, 74\)/.test(String(style(node)?.backgroundColor ?? "")));
      return [cyan ? { id: "coverBar", ok: false, why: `a cover's download bar is ${style(cyan)?.backgroundColor}`, where: labelOf(cyan) } : { id: "coverBar", ok: true }];
    },
  ];
  for (const step of steps) { try { out.push(...step()); } catch { /* The next check. */ } }
  return out;
}
