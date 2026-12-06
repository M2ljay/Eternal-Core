// Eternal Core 3.4.0 (UI Tour findings, 3 December; docs/eternal/CORE-UI.md, "3.4.0: the UI Tour findings"): nothing
// in Core is ever blank, art is never shown blown up, and a tab row always fits between its L1 and R1 keys. The pure
// decisions behind those rules; the glue is coreHomeScreen.tsx and coreHome.tsx (tiles, Home's hero), coreUi.ts (the
// game page's hero, the tab rows, Downloads) and coreUiStyles.ts (the sheet).
//
// Self-contained (no imports): tests load it alone.

// ---- A tile with no art at all (TV: "Nuvio HTPC", a non-Steam shortcut Steam never fetches art for) ----

// The name tile: gunmetal, the game's name in Core's type, Core's ring mark faintly behind it.
export const NAME_TILE_CLASS = "core-name-tile";
export const NAME_TILE = { markOpacity: 0.08, markShare: 0.62, fontPx: 15, lineClamp: 4 } as const;
// What a tile draws once its sources have failed (coreFavoriteArt.ts favoriteLayers): its art while any is left, else
// the name tile. A fallback with neither hero nor logo left is the case that used to be a bare grey box.
export type TileLayers = { kind: "portrait"; src: string } | { kind: "fallback"; hero?: string; logo?: string };
export function tileShowsName(layers: TileLayers): boolean {
  return layers.kind === "fallback" && !layers.hero && !layers.logo;
}
// The name tile's rules under `scope` (a class selector of the tile). `mark` is Core's ring mark as a data: URL.
export function nameTileCss(scope: string, mark: string): string {
  const t = `${scope} .${NAME_TILE_CLASS}`;
  return `${t}{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:flex-start;padding:12px;box-sizing:border-box;background:#1A1D21;overflow:hidden}` +
    `${t}::before{content:"";position:absolute;left:50%;top:42%;width:${Math.round(NAME_TILE.markShare * 100)}%;aspect-ratio:1;translate:-50% -50%;background:url("${mark}") center/contain no-repeat;opacity:${NAME_TILE.markOpacity};pointer-events:none}` +
    `${t} span{position:relative;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${NAME_TILE.lineClamp};overflow:hidden;font-size:${NAME_TILE.fontPx}px;font-weight:700;line-height:1.25;color:#D6DCE4;text-align:left;overflow-wrap:anywhere;padding:0;background:transparent;text-shadow:none}`;
}

// ---- A game page with no hero art ----

// On Steam's game header (appheader.TopCapsule): "cover" (the game's cover, blurred and dimmed, stands in) or "stars"
// (no art at all: black with the Starfield; Steam's own title stays where it places a hero logo).
export const HERO_FALLBACK_ATTRIBUTE = "data-core-hero";
export const HERO_COVER_VAR = "--core-hero-cover";
export const HERO_COVER = { blurPx: 28, brightness: 0.45, scale: 1.12 } as const;
export type HeroImage = { naturalWidth: number; complete: boolean; width: number; height: number };
// Whether Steam's header shows any art: an image with a box that has loaded (a broken or missing image has no natural
// size). Images still loading count as art (decided again on the next pass).
export function heroHasArt(images: HeroImage[]): boolean {
  return images.some(image => image.width > 0 && image.height > 0 && (!image.complete || image.naturalWidth > 0));
}
// 3.4.8 (queue 10, Super Punch-Out!! on The Collector's ROM page): a header whose only art is box art (no wide hero
// exists, so the cover was set as the hero) showed that cover blown up across the screen. Art narrower than
// HERO_WIDE_MIN_RATIO (width / height; Steam's heroes are about 3:1, covers 2:3 to 1:1) counts as box art: the header then
// shows that same picture as the blurred, darkened backdrop ("cover") instead.
export const HERO_WIDE_MIN_RATIO = 1.25;
export type HeroArt = { naturalWidth: number; naturalHeight: number; complete: boolean; src?: string };
// The box art's address when every loaded hero picture is box art, else undefined (no picture loaded yet: undefined).
export function heroBoxArt(images: HeroArt[]): string | undefined {
  const loaded = images.filter(image => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0);
  if (!loaded.length || !loaded.every(image => image.naturalWidth / image.naturalHeight < HERO_WIDE_MIN_RATIO)) return undefined;
  return loaded.map(image => String(image.src ?? "")).find(src => /^(https?:|data:image\/|blob:)/i.test(src));
}
// The state for a header: undefined while it has art; "cover" once a cover loaded; "stars" when every cover failed (or
// there is none); "pending" while one is being tried.
export type HeroFallback = "cover" | "stars" | "pending" | undefined;
export function heroFallback(hasArt: boolean, covers: { tried: number; total: number; loaded?: string }): HeroFallback {
  if (hasArt) return undefined;
  if (covers.loaded) return "cover";
  return covers.tried >= covers.total ? "stars" : "pending";
}

// ---- Art far below the screen's size (TV: Home > Consoles, a 1280 px hero across a 3840 px screen) ----

// Softened (blurred and dimmed, as a backdrop) instead of shown sharp when the art has fewer than 1 / minScale of the
// screen's pixels across: on the 4K TV, art under 1600 px wide (Steam's 1920 px heroes and its 3840 px ones stay sharp).
// Measured across, not by object-fit's cover scale: a wide hero is always scaled up to fill a 16:9 screen's height, by
// design, and that crop is not what looks pixelated.
export const ART_SOFT = { minScale: 2.4, blurPx: 18, brightness: 0.55, scale: 1.06 } as const;
// box: the element's CSS size; dpr: device pixels per CSS pixel. How many times the art is stretched across.
export function artScale(natural: { width: number; height: number }, box: { width: number; height: number }, dpr = 1): number {
  const nw = Number(natural.width), nh = Number(natural.height), bw = Number(box.width) * (Number(dpr) > 0 ? Number(dpr) : 1);
  if (!(nw > 0 && nh > 0 && bw > 0)) return 1;
  return bw / nw;
}
export function artNeedsSoftening(natural: { width: number; height: number }, box: { width: number; height: number }, dpr = 1): boolean {
  return artScale(natural, box, dpr) >= ART_SOFT.minScale;
}
export const ART_SOFT_FILTER = `blur(${ART_SOFT.blurPx}px) brightness(${ART_SOFT.brightness})`;

// ---- Tab rows: always between L1 and R1 ----

// The tabs' side padding by how many there are: Steam's 16 px for a short row, tighter as tabs are added.
export const TAB_DENSITY: Array<{ from: number; padPx: number; gapPx: number }> = [
  { from: 1, padPx: 16, gapPx: 8 },
  { from: 6, padPx: 12, gapPx: 8 },
  { from: 8, padPx: 9, gapPx: 6 },
  // 3.4.19 (W14b): nine tabs on one line at 1348 px.
  { from: 9, padPx: 7, gapPx: 5 },
  { from: 10, padPx: 6, gapPx: 5 },
];
export function tabDensity(count: number): { padPx: number; gapPx: number } {
  let pick = TAB_DENSITY[0];
  for (const step of TAB_DENSITY) if (count >= step.from) pick = step;
  return { padPx: pick.padPx, gapPx: pick.gapPx };
}
export const TAB_CLIPPED_ATTRIBUTE = "data-core-tab-clipped";
// 3.4.8 (queue 43, Vonn: scrolling through the Library's tabs, often past All Games, squeezed every tab together and
// disturbed the footer): the density used to be chosen by the stylesheet from how many tab elements the row held
// (:nth-child(n + X of tab)), so any extra tab element Steam drew for a moment (its row re-rendering while it scrolls
// round) jumped every tab to the tightest step at once. The runtime now writes the step on the tabs' scroller, counted
// from the distinct tab names (TAB_DENSITY_ATTRIBUTE = the step's `from`), and the stylesheet reads only that.
export const TAB_DENSITY_ATTRIBUTE = "data-core-tab-density";
export function tabDensityStep(names: string[]): number {
  const distinct = new Set(names.map(name => String(name ?? "").replace(/\s+/g, " ").trim()).filter(Boolean)).size || names.length;
  let pick = TAB_DENSITY[0];
  for (const step of TAB_DENSITY) if (distinct >= step.from) pick = step;
  return pick.from;
}
// The tab row's scroller keeps this much room beside the selected tab when it scrolls it into view.
export const TAB_REVEAL_PAD_PX = 24;
type Span = { left: number; right: number };
// The scroll position that shows `tab` whole inside `view` (both in the same coordinates, the scroller's box), moving as
// little as possible; the same position when it already shows.
export function revealScrollLeft(scrollLeft: number, view: Span, tab: Span, pad = TAB_REVEAL_PAD_PX, max = Infinity): number {
  const width = view.right - view.left;
  let next = scrollLeft;
  if (tab.right - tab.left + 2 * pad > width) next = scrollLeft + (tab.left - view.left) - Math.max(0, (width - (tab.right - tab.left)) / 2);
  else if (tab.left < view.left + pad) next = scrollLeft - (view.left + pad - tab.left);
  else if (tab.right > view.right - pad) next = scrollLeft + (tab.right - (view.right - pad));
  return Math.round(Math.min(Math.max(0, next), Math.max(0, max)));
}
// 3.4.10 (queue 6, Vonn: "switching back and forth from Retro to Completed makes it happen every time"): whether the
// tabs themselves are wider than the scroller, from the tabs' own boxes. The scroller's scrollWidth also counts what
// bleeds out of the last tab (the hover plate around a tab's name sits 10 px outside its text, wider than the tightest
// density's 6 px padding), so with every tab fitting, COMPLETED (the last tab) read as "overflowing": selecting it
// scrolled the row by the bleed, ALL GAMES was then cut at the left edge and hidden, and selecting RETRO left it so.
export function tabsOverflow(view: Span, tabs: Span[], tolerance = 1): boolean {
  if (!tabs.length) return false;
  const left = Math.min(...tabs.map(tab => tab.left)), right = Math.max(...tabs.map(tab => tab.right));
  return right - left > view.right - view.left + tolerance;
}
// Which tabs are cut by the scroller's edges (never drawn half: hidden until scrolled fully into view). 1 px of
// tolerance for sub-pixel layout.
export function clippedTabs(view: Span, tabs: Span[]): number[] {
  const out: number[] = [];
  tabs.forEach((tab, index) => {
    const inside = tab.right > view.left + 1 && tab.left < view.right - 1;
    const whole = tab.left >= view.left - 1 && tab.right <= view.right + 1;
    if (inside && !whole) out.push(index);
  });
  return out;
}
