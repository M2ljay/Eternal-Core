// Eternal Core 3.4.27 (agent m4/3427-capture: AS4, AV9; queue AS, AV in docs/eternal/QUEUE-3.4.15.md). Pure parts, no
// imports: the tour's animation wait (AS4), the stylesheet that stops Steam's hidden top-bar download indicator (AS4), and
// the hold that keeps Media and Downloads from flashing their empty state while the Steam menu opens over them (AV9).

const ROOT = "html[data-core-ui]";
const BOOST = ":not(#core-ui-boost)";
const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");

// ---- AS4 (tour ui-tour-3.4.26-20261209-020347, steps 1-15: "timeout: 1 animation(s) still running (stroke-dashoffset on
// circle)" while Aliens: Fireteam Elite downloaded; step 16, once it finished, settled) ----
// The element: Steam's own download indicator in the top bar (header.HeaderDownloadContainer with its DownloadStarted /
// DownloadStartedSVG / DownloadStartedProgressBar parts, 01-home.json top-bar: the item Core marks
// [data-core-header-download], display none). Its progress circle eases stroke-dashoffset on every progress update, a
// short transition started again and again, so the settle never saw "no finite animation running". Core's own avatar arc
// (coreAvatarRing.ts) sets stroke-dasharray with no transition, and its svg (01-home.json home|6|svg, gone at step 16)
// was display none too. Two fixes: the indicator Core never draws runs no transition or animation (CSS below), and the
// tour's wait leaves out an animation whose target is not drawn at all (display none or visibility hidden on it or an
// ancestor) and names the target's nearest identifiable holder when it times out.
export const HIDDEN_HOLDER_DEPTH = 40;
export const HEADER_DOWNLOAD_ATTRIBUTE_3427 = "data-core-header-download";
export function captureCss3427(headerParts: string[]): string {
  const holders = [`[${HEADER_DOWNLOAD_ATTRIBUTE_3427}]`, ...headerParts.filter(part => !!part && !/[{};]|:has\(|\[class\*=/.test(part))];
  const at = holders.flatMap(holder => [`${ROOT} ${holder}${BOOST}`, `${ROOT} ${holder}${BOOST} *`]);
  return `${at.join(",")}{${imp({ transition: "none", animation: "none" })}}`;
}

// Whether an element is drawn at all: false when it or an ancestor is display none, or it is visibility hidden (an
// inherited value, so its own computed style says it). checkVisibility answers both where Chromium has it; otherwise the
// computed styles are walked up (at most HIDDEN_HOLDER_DEPTH holders). Anything that cannot be read counts as drawn, so
// an unknown target is still waited for.
export function animationTargetHidden(target: any): boolean {
  if (!target || typeof target !== "object" || !target.tagName) return false;
  try {
    if (typeof target.checkVisibility === "function") return target.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true }) === false;
  } catch { /* The walk below. */ }
  try {
    const view = target.ownerDocument?.defaultView;
    if (!view?.getComputedStyle) return false;
    const own = view.getComputedStyle(target);
    if (own && (own.visibility === "hidden" || own.visibility === "collapse")) return true;
    for (let node = target, depth = 0; node && node.tagName && depth < HIDDEN_HOLDER_DEPTH; node = node.parentElement, depth++) {
      const style = node === target ? own : view.getComputedStyle(node);
      if (style && style.display === "none") return true;
    }
  } catch { /* Drawn, as far as anyone can tell. */ }
  return false;
}

// "circle in div[data-core-header-download]": for a target with no class or id of its own, the nearest holder that has
// one (a Core data attribute first, else its id, else its first two classes), so a timeout names where it runs.
function compound(node: any): string {
  try {
    const tag = String(node.tagName ?? "").toLowerCase();
    const attrs = Array.from(node.attributes ?? []) as any[];
    const core = attrs.map(attr => String(attr?.name ?? "")).find(name => /^data-core-/.test(name));
    if (core) return `${tag}[${core.slice(0, 40)}]`;
    const id = String(node.id ?? "");
    if (id) return `${tag}#${id.slice(0, 40)}`;
    const cls = String(node.className?.baseVal ?? node.className ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    return cls ? `${tag}.${cls}` : "";
  } catch { return ""; }
}
export function animationHolder(target: any): string {
  if (!target || typeof target !== "object" || !target.tagName) return "";
  if (compound(target)) return "";
  for (let node = target.parentElement, depth = 0; node && node.tagName && depth < 12; node = node.parentElement, depth++) {
    const named = compound(node);
    if (named) return named;
  }
  return "";
}

// ---- AV9 (Vonn's TV pass on 3.4.26, 9 Dec 14:18; with AQ): pressing Steam on Media or Downloads flashed the page and it
// showed its empty state ("No captures yet", "Nothing downloading"). While the Steam menu opens, Steam's page re-renders
// and for a moment holds no tile or item; Core's one-second pass read that moment as "empty" and put its empty state up
// (Media: coreUiDom.ts syncMediaEmpty, at once once the page's frame is drawn; Downloads: coreDownloads.ts idle line and
// empty screen), which reflowed the page behind the sliding menu. The hold below decides per pass:
//   "content"  something is shown: the empty state goes (as before);
//   "hold"     leave the page exactly as it is (no empty state added, none removed): a side menu (the Steam menu or Quick
//              Access) is open, Steam's window is hidden, the page is loading, the menu closed less than afterSideMs ago,
//              or nothing has been shown for less than the time below;
//   "empty"    the page has held nothing for confirmMs (afterContentMs once it showed something on this visit): the
//              first real answer, so the empty state may show.
// A visit is one stay on the page (a new route or a page change starts a new one).
export const HOLD_3427 = { confirmMs: 700, afterContentMs: 2500, afterSideMs: 900 } as const;
export type EmptyVerdict = "content" | "hold" | "empty";
export type HoldInput = { visit: string; content: boolean; loading?: boolean; sideOpen?: boolean; hidden?: boolean; now: number };
export function createEmptyHold(options: { confirmMs: number; afterContentMs: number; afterSideMs: number } = HOLD_3427) {
  let visit: string | undefined, sawContent = false, emptySince: number | undefined, sideClosedAt: number | undefined, sideWasOpen = false;
  return {
    judge(input: HoldInput): EmptyVerdict {
      if (input.visit !== visit) { visit = input.visit; sawContent = false; emptySince = undefined; sideClosedAt = undefined; sideWasOpen = false; }
      if (input.content) { sawContent = true; emptySince = undefined; return "content"; }
      if (input.sideOpen || input.hidden) { sideWasOpen = true; emptySince = undefined; return "hold"; }
      if (sideWasOpen) { sideWasOpen = false; sideClosedAt = input.now; }
      if (sideClosedAt !== undefined && input.now - sideClosedAt < options.afterSideMs) return "hold";
      if (input.loading) { emptySince = undefined; return "hold"; }
      if (emptySince === undefined) emptySince = input.now;
      return input.now - emptySince >= (sawContent ? options.afterContentMs : options.confirmMs) ? "empty" : "hold";
    },
    reset() { visit = undefined; sawContent = false; emptySince = undefined; sideClosedAt = undefined; sideWasOpen = false; },
  };
}
// Whether Steam's window shows a side menu (coreChromeState.ts CORE_SIDE_OPEN_ATTRIBUTE on the document) or is hidden.
export const SIDE_OPEN_ATTRIBUTE_3427 = "data-core-side-open";
export function pageCovered(doc: any): { sideOpen: boolean; hidden: boolean } {
  let sideOpen = false, hidden = false;
  try { sideOpen = !!doc?.documentElement?.getAttribute?.(SIDE_OPEN_ATTRIBUTE_3427); } catch { sideOpen = false; }
  try { hidden = doc?.visibilityState === "hidden" || doc?.hidden === true; } catch { hidden = false; }
  return { sideOpen, hidden };
}

// AV9 on the Downloads page's own layer (CoreDownloads3426.tsx): the hero card and the ROM rows keep their last drawn
// value for keepMs after the value went away, and for as long as a side menu covers the page, so a moment with no
// answer (Steam's overview re-sent, a bridge re-subscribing) never takes them off the page behind the menu. Pure.
export const KEEP_LAST_MS = 2500;
export function keepLast<T>(memory: { value?: T; at?: number }, next: T | undefined, now: number, covered: boolean, keepMs = KEEP_LAST_MS): T | undefined {
  if (next !== undefined) { memory.value = next; memory.at = now; return next; }
  if (memory.value === undefined) return undefined;
  if (covered || now - (memory.at ?? -Infinity) < keepMs) return memory.value;
  memory.value = undefined; memory.at = undefined;
  return undefined;
}
