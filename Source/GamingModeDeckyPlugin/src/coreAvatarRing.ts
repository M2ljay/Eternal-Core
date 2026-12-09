// Eternal Core 3.3.13 (item 11): the Steam avatar in the top bar inside a thin gunmetal ring, like the Core logo's.
// The ring says three things, all on Steam's documents' <html> (the stylesheet draws them, coreUiStyles.ts
// "avatar-ring"):
// - data-core-dl + --core-dl (0..100): a crimson arc that fills with the active Steam download's progress, only while
//   something downloads (SteamClient.Downloads.RegisterForDownloadOverview, at most one write a second);
// - data-core-listening: a soft crimson glow while Jarvis listens or answers (Core's own orb state);
// - --core-event-ring: the colour hook for Canon Events (docs/eternal/CORE-EVENTS.md); gunmetal unless an event sets it.
// And data-core-battery-low: a small crimson pip under the avatar when a controller's battery is low (Steam's controller
// battery messages since 3.3.15; hidden when the level is unknown). No outline ring; focus turns the ring crimson
// (3.3.15, coreUiStyles.ts avatar-ring).

export const AVATAR_DL_ATTRIBUTE = "data-core-dl";
export const AVATAR_DL_VAR = "--core-dl";
export const AVATAR_LISTENING_ATTRIBUTE = "data-core-listening";
export const AVATAR_BATTERY_ATTRIBUTE = "data-core-battery-low";
// 3.3.14 (item 12): at least one connected controller reports its level (equal to coreUiStyles.ts
// AVATAR_BATTERY_KNOWN_ATTRIBUTE): Steam's own battery indicator in the top bar steps aside for the pip.
export const AVATAR_BATTERY_KNOWN_ATTRIBUTE = "data-core-battery-known";
export const EVENT_RING_VAR = "--core-event-ring";
// 3.4.15 (QUEUE-3.4.15 item 19, Vonn's idea): while a game downloads, its icon takes the avatar's place in the top-right
// circle and the circle is the crimson progress ring; when nothing downloads the avatar comes back. Steam's own download
// indicator (a square icon over a thin blue bar between search and the globe) is not drawn (coreUiStyles.ts, header-download).
export const AVATAR_DL_ICON_VAR = "--core-dl-icon";
export const AVATAR_DL_ICON_ATTRIBUTE = "data-core-dl-icon";

// The downloading app's id, or undefined.
export function downloadAppId(overview: any): number | undefined {
  const app = num(overview?.update_appid ?? overview?.appid);
  return app && app > 0 ? app : undefined;
}
// The icon of an app as a CSS url(), from Steam's app store (its own icon URL, else the icon hash on Steam's CDN). Only
// http(s) and Steam's local asset URLs; anything else is no icon.
export function appIconUrl(appStore: any, appid: number | undefined): string | undefined {
  if (!appid) return undefined;
  let url: unknown;
  try { const overview = appStore?.GetAppOverviewByAppID?.(appid); url = appStore?.GetIconURLForApp?.(overview) ?? (overview?.icon_hash ? `https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/${appid}/${overview.icon_hash}.jpg` : undefined); }
  catch { url = undefined; }
  const text = typeof url === "string" ? url.trim() : "";
  if (!/^(https?:\/\/|\/assets\/|\/customimages\/)[^"'()\s\\]+$/i.test(text)) return undefined;
  return `url("${text}")`;
}
export const BATTERY_LOW_PERCENT = 20;

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : undefined; };

// The active download's progress (0..100), or undefined when nothing downloads (paused, done, or no total).
// 3.4.18 (tour 3.4.17 V27b, TV photo of Downloads: "Patching f…", Steam's square indicator in the bar and the avatar
// unchanged): once every byte was downloaded, Steam still patches, stages and commits, and 3.4.15 read that as "nothing
// downloads" (done = total). The work counts all of it: Steam's overall percent where it gives one, else the bytes
// downloaded and processed (patched) and staged against what there is to download, process and stage. Still working at
// 100 % reads as 99 until Steam's state says it stopped.
const IDLE_STATES = /^(none|stopped|stopping|complete|completed|done)$/i;
export function downloadProgress(overview: any): number | undefined {
  if (!overview || overview.paused === true || overview.update_is_paused === true) return undefined;
  const app = num(overview.update_appid ?? overview.appid);
  if (!app) return undefined;
  const state = typeof overview.update_state === "string" ? overview.update_state.trim() : "";
  if (state && IDLE_STATES.test(state)) return undefined;
  const parts: Array<[unknown, unknown]> = [[overview.update_bytes_downloaded ?? overview.bytes_downloaded, overview.update_bytes_to_download ?? overview.bytes_to_download],
    [overview.update_bytes_processed, overview.update_bytes_to_process], [overview.update_bytes_staged, overview.update_bytes_to_stage]];
  let done = 0, total = 0;
  // 3.4.26 (AE5/AC7, Vonn: the ring never showed): this client's overview carries its progress as a list of parts
  // ({ bytes_in_progress, bytes_total }, the shape quickSettings/downloadPowerController.ts reads), not update_bytes_*.
  if (Array.isArray(overview.progress)) for (const part of overview.progress.slice(0, 8)) parts.push([part?.bytes_in_progress ?? part?.bytes_done ?? part?.bytes_downloaded, part?.bytes_total ?? part?.bytes_to_download]);
  for (const [a, b] of parts) { const d = num(a), t = num(b); if (t !== undefined && t > 0 && d !== undefined) { done += Math.min(d, t); total += t; } }
  const overall = num(overview.overall_percent_complete);
  let percent: number | undefined = overall !== undefined && overall >= 0 && overall <= 100 ? overall : total > 0 ? (done / total) * 100 : undefined;
  if (percent === undefined) return undefined;
  percent = Math.max(0, Math.min(100, Math.floor(percent)));
  if (percent < 100) return percent;
  // Every byte through: still working only while Steam says so.
  return state ? 99 : undefined;
}

// A controller's battery level as a percentage, or undefined when Steam does not say.
export function batteryPercent(controller: any): number | undefined {
  for (const key of ["nBatteryLevel", "batteryLevel", "battery_level", "flBatteryLevel", "nBatteryPercent"]) {
    const value = num(controller?.[key]);
    if (value === undefined || value < 0) continue;
    return value <= 1 && key.startsWith("fl") ? value * 100 : value;
  }
  return undefined;
}

// 3.3.15 (Home review F5, why the pip never started): Steam's controller list (RegisterForControllerListChanges,
// ControllerInfo) carries no battery field at all (name, type, indexes, LED, haptics...), so batteryKnown was always
// false: the pip never showed and Steam's own indicator, hidden only while the level was known, always stayed. Levels
// come from SteamClient.Input.RegisterForControllerBatteryChanges (one message per controller, or a list), whose shape
// @decky/ui leaves untyped: it is read whatever it names the controller and the level, and the keys of the first
// message are kept for the snapshot's notes (avatarBatteryReport) so a TV snapshot shows what this client sends.
// A level 0..1 is a fraction; anything over 100 (millivolts) or negative is not a level.
const LEVEL_KEYS = ["nBatteryLevel", "flBatteryLevel", "nBatteryPercent", "flBatteryPercent", "batteryLevel", "battery_level", "nLevel", "flLevel", "level", "percent", "nPercent", "unBatteryLevel", "eBatteryLevel"];
const INDEX_KEYS = ["nControllerIndex", "unControllerIndex", "controllerIndex", "nIndex", "index", "unUniqueID"];
export function batteryUpdates(message: unknown): Array<{ index: string; level: number }> {
  const list = Array.isArray(message) ? message : message && typeof message === "object" && Array.isArray((message as any).controllers) ? (message as any).controllers : [message];
  const out: Array<{ index: string; level: number }> = [];
  for (const item of list.slice(0, 16)) {
    if (!item || typeof item !== "object") continue;
    let level: number | undefined;
    for (const key of LEVEL_KEYS) {
      const value = num((item as any)[key]);
      if (value === undefined || value < 0) continue;
      const scaled = value <= 1 && (key.startsWith("fl") || !Number.isInteger(value)) ? value * 100 : value;
      if (scaled <= 100) { level = scaled; break; }
    }
    if (level === undefined) continue;
    let index = "0";
    for (const key of INDEX_KEYS) { const value = (item as any)[key]; if (value !== undefined && value !== null && String(value) !== "") { index = String(value); break; } }
    out.push({ index, level: Math.round(level) });
  }
  return out;
}
// What the pip has seen, for the snapshot's notes (coreUi.ts notes it with the top bar's battery keys).
const report = { source: "none" as "none" | "battery-changes" | "controller-list", firstKeys: [] as string[], levels: 0, low: false, registered: false };
export function avatarBatteryReport() { return { ...report, firstKeys: report.firstKeys.slice() }; }

// Whether any connected controller reports a level at all (3.3.14).
export function batteryKnown(controllers: unknown): boolean {
  const list = Array.isArray(controllers) ? controllers : controllers && typeof (controllers as any).values === "function" ? Array.from((controllers as any).values()) : [];
  return list.some(controller => batteryPercent(controller) !== undefined);
}

// Whether any connected controller with a known level is low. Unknown everywhere: false (the pip stays hidden).
export function batteryLow(controllers: unknown): boolean {
  const list = Array.isArray(controllers) ? controllers : controllers && typeof (controllers as any).values === "function" ? Array.from((controllers as any).values()) : [];
  return list.some(controller => { const level = batteryPercent(controller); return level !== undefined && level <= BATTERY_LOW_PERCENT; });
}

// The download arc: Core's own svg inside Steam's avatar holder (not focusable, never in Steam's navigation), a crimson
// circle stroke whose length is the progress. Removed when nothing downloads.
// 3.4.19 (W17): a paused download keeps its ring (steel) and its dimmed icon; the icon fades out over AVATAR_DL_FADE_MS
// (coreUiStyles.ts) before the avatar's own picture is the only one left.
export const AVATAR_DL_PAUSED_ATTRIBUTE = "data-core-dl-paused";
export const AVATAR_DL_FADING_ATTRIBUTE = "data-core-dl-fading";
export const AVATAR_DL_ICON_RELEASE_MS = 300;
export type DownloadRingState = { percent: number; paused: boolean };
// The ring's state: the progress (as downloadProgress reads it, a pause included) and whether Steam paused it.
export function downloadRingState(overview: any): DownloadRingState | undefined {
  if (!overview) return undefined;
  const paused = overview.paused === true || overview.update_is_paused === true;
  const percent = downloadProgress(paused ? { ...overview, paused: false, update_is_paused: false } : overview);
  return percent === undefined ? undefined : { percent, paused };
}
// 3.4.20 (QUEUE-3.4.15 X20, Gemini's patch): while a download runs (0..99 %), the Steam menu's Downloads row carries a
// crimson percentage pill. `attr()` on the row's ::after would read the row's attributes, not <html>'s, so the label is
// an inherited custom property on <html> (--core-dl-label: "42%"), set next to data-core-dl and removed with it; the row
// is marked by markMenuDownloadsRow (Steam's own label for its "downloads" item, read by the menu registry).
export const AVATAR_DL_LABEL_VAR = "--core-dl-label";
export const MENU_DOWNLOADS_ATTRIBUTE = "data-core-menu-downloads";
export function downloadLabel(progress: number | undefined): string | undefined {
  if (progress === undefined || !Number.isFinite(progress) || progress < 0 || progress >= 100) return undefined;
  return JSON.stringify(`${Math.floor(progress)}%`);
}
export function markMenuDownloadsRow(doc: any, itemSelector: string | undefined, items: unknown): boolean {
  try {
    if (!itemSelector || !Array.isArray(items)) return false;
    const entry = items.find((item: any) => item?.key === "downloads" || (typeof item?.route === "string" && /\/downloads$/.test(item.route)));
    const label = typeof entry?.label === "string" ? entry.label.replace(/\s+/g, " ").trim() : "";
    if (!label) return false;
    const rows = Array.from(doc.querySelectorAll(itemSelector) as ArrayLike<any>).slice(0, 40);
    let found = false;
    for (const row of rows) {
      const is = String(row.textContent ?? "").replace(/\s+/g, " ").trim() === label;
      if (is) { found = true; if (!row.hasAttribute(MENU_DOWNLOADS_ATTRIBUTE)) row.setAttribute(MENU_DOWNLOADS_ATTRIBUTE, ""); }
      else if (row.hasAttribute(MENU_DOWNLOADS_ATTRIBUTE)) row.removeAttribute(MENU_DOWNLOADS_ATTRIBUTE);
    }
    return found;
  } catch { return false; }
}
export const AVATAR_ARC_ATTRIBUTE = "data-core-avatar-arc";
export function arcDash(progress: number | undefined): string | undefined {
  return progress === undefined ? undefined : `${Math.max(0, Math.min(100, Math.round(progress)))} 100`;
}
// 3.4.23 (AC7, Vonn: the avatar takes the downloads, a crimson arc around it, Steam's own icon hidden): the top bar's
// avatar first (Core marks the bar data-core-ui-header), any avatar holder only when the bar is not marked; and the arc is
// drawn again on the ring's one-second tick while a download runs, since Steam's re-render of the account button drops
// the svg Core appended (3.4.22 drew it once per progress change only).
export function avatarHolderIn(doc: any): any {
  try { return doc?.querySelector?.("[data-core-ui-header] .avatarHolder") ?? doc?.querySelector?.(".avatarHolder") ?? undefined; } catch { return undefined; }
}
function drawArc(root: any, progress: number | undefined) {
  const holder = avatarHolderIn(root?.ownerDocument) ?? root?.querySelector?.(".avatarHolder");
  if (!holder) return;
  let svg = holder.querySelector?.(`[${AVATAR_ARC_ATTRIBUTE}]`);
  const dash = arcDash(progress);
  if (!dash) { svg?.remove?.(); return; }
  if (!svg) {
    const doc = holder.ownerDocument;
    svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute(AVATAR_ARC_ATTRIBUTE, "1"); svg.setAttribute("viewBox", "0 0 36 36"); svg.setAttribute("aria-hidden", "true");
    const circle = doc.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", "18"); circle.setAttribute("cy", "18"); circle.setAttribute("r", "17"); circle.setAttribute("fill", "none");
    circle.setAttribute("stroke", "#E0314A"); circle.setAttribute("stroke-width", "2"); circle.setAttribute("pathLength", "100");
    circle.setAttribute("transform", "rotate(-90 18 18)");
    svg.appendChild(circle); holder.appendChild(svg);
  }
  const circle = svg.firstChild;
  if (circle?.getAttribute?.("stroke-dasharray") !== dash) circle?.setAttribute?.("stroke-dasharray", dash);
}

type Docs = () => Document[];
const each = (docs: Docs, run: (root: HTMLElement) => void) => { let list: Document[] = []; try { list = docs(); } catch { list = []; } for (const doc of list) { try { run(doc.documentElement); } catch { /* Next document. */ } } };
const flag = (root: HTMLElement, name: string, on: boolean) => { if (on) { if (root.getAttribute(name) !== "1") root.setAttribute(name, "1"); } else if (root.hasAttribute(name)) root.removeAttribute(name); };

// Wires the three states to Steam's documents. Each write happens only when its value changes.
// 3.4.26: how often the arc's length may be rewritten while a download moves on (the combined value comes up to 4 times a
// second).
export const RING_WRITE_MS = 250;
export type RingSource = { state(): { source: string; percent?: number; paused: boolean; app?: number }; subscribe(listener: (event: any) => void): () => void };
export function installAvatarRing(host: any, docs: Docs, listening: () => boolean, subscribeListening?: (listener: () => void) => () => void, source?: RingSource): () => void {
  let progress: number | undefined, paused = false, lastWrite = 0, low = false, known = false, heard = false, icon: string | undefined;
  let release: any;
  const paint = () => each(docs, root => {
    flag(root, AVATAR_DL_ATTRIBUTE, progress !== undefined);
    flag(root, AVATAR_DL_PAUSED_ATTRIBUTE, progress !== undefined && paused);
    const showIcon = progress !== undefined && icon !== undefined;
    const had = root.hasAttribute(AVATAR_DL_ICON_ATTRIBUTE);
    flag(root, AVATAR_DL_ICON_ATTRIBUTE, showIcon);
    if (showIcon) { flag(root, AVATAR_DL_FADING_ATTRIBUTE, false); if (root.style.getPropertyValue(AVATAR_DL_ICON_VAR) !== icon) root.style.setProperty(AVATAR_DL_ICON_VAR, icon!); }
    else if (had) {
      // 3.4.19 (W17): the icon fades out first; it is let go only after the fade.
      flag(root, AVATAR_DL_FADING_ATTRIBUTE, true);
      try { host.clearTimeout?.(release); } catch { /* None. */ }
      release = host.setTimeout?.(() => each(docs, later => { if (!later.hasAttribute(AVATAR_DL_ICON_ATTRIBUTE)) { later.style.removeProperty(AVATAR_DL_ICON_VAR); flag(later, AVATAR_DL_FADING_ATTRIBUTE, false); } }), AVATAR_DL_ICON_RELEASE_MS);
      if (release === undefined) { root.style.removeProperty(AVATAR_DL_ICON_VAR); flag(root, AVATAR_DL_FADING_ATTRIBUTE, false); }
    } else if (!root.hasAttribute(AVATAR_DL_FADING_ATTRIBUTE)) root.style.removeProperty(AVATAR_DL_ICON_VAR);
    drawArc(root, progress);
    if (progress !== undefined) root.style.setProperty(AVATAR_DL_VAR, String(progress)); else root.style.removeProperty(AVATAR_DL_VAR);
    flag(root, AVATAR_LISTENING_ATTRIBUTE, heard);
    flag(root, AVATAR_BATTERY_ATTRIBUTE, low);
    flag(root, AVATAR_BATTERY_KNOWN_ATTRIBUTE, known);
    // 3.4.20 (X20): the Steam menu's Downloads row shows the percentage (coreUiStyles.ts "3.4.20 (X20)").
    const label = downloadLabel(progress);
    const now = typeof root.style.getPropertyValue === "function" ? root.style.getPropertyValue(AVATAR_DL_LABEL_VAR) : undefined;
    if (label !== undefined) { if (now !== label) root.style.setProperty(AVATAR_DL_LABEL_VAR, label); }
    else root.style.removeProperty(AVATAR_DL_LABEL_VAR);
  });
  const stops: Array<() => void> = [];
  let applySource: (() => void) | undefined;
  // 3.4.26 (AE5/AC7): the ring follows Core's one download source (coreDownloadSource3426.ts: the combined Steam + ROM
  // value, else Steam's local overview or its downloads store), not its own overview listener; it is passed in by the
  // caller (a self-contained module here, tests load it alone).
  {
    const apply = (state: { source: string; percent?: number; paused: boolean; app?: number }) => {
      const next = state.source === "none" ? undefined : state.percent;
      const nextPaused = next !== undefined && state.paused;
      const nextIcon = next === undefined ? undefined : appIconUrl(host?.appStore, state.app);
      const now = Date.now();
      if (next === progress && nextPaused === paused && nextIcon === icon) return;
      // At most RING_WRITE_MS between progress writes while it only moves on (a start, a stop, a pause write at once).
      if (next !== undefined && progress !== undefined && nextPaused === paused && nextIcon === icon && now - lastWrite < RING_WRITE_MS) return;
      progress = next; paused = nextPaused; icon = nextIcon; lastWrite = now; paint();
    };
    if (source) {
      applySource = () => { try { apply(source.state()); } catch { /* The next event. */ } };
      applySource();
      try { stops.push(source.subscribe(event => { if (event.kind === "state") apply(event.state); })); } catch { /* No downloads shown. */ }
    } else {
      // No source handed in: Steam's own overview events (this PC's only), as before 3.4.26.
      try {
        const handle = host?.SteamClient?.Downloads?.RegisterForDownloadOverview?.((overview: any) => {
          const remote = overview?.remote_client_id;
          if (remote !== undefined && remote !== null && String(remote) !== "0") return;
          const state = downloadRingState(overview);
          apply(state ? { source: "steam", percent: state.percent, paused: state.paused, app: downloadAppId(overview) } : { source: "none", paused: false });
        });
        if (handle?.unregister) stops.push(() => handle.unregister());
      } catch { /* No download progress on this client. */ }
    }
  }
  // 3.3.15: levels per controller from either source; the controller list also says which controllers are gone.
  const levels = new Map<string, number>();
  const settle = () => {
    const values = [...levels.values()];
    const nextKnown = values.length > 0, next = values.some(level => level <= BATTERY_LOW_PERCENT);
    report.levels = values.length; report.low = next;
    if (next !== low || nextKnown !== known) { low = next; known = nextKnown; paint(); }
  };
  try {
    const handle = host?.SteamClient?.Input?.RegisterForControllerBatteryChanges?.((message: unknown) => {
      if (!report.firstKeys.length && message && typeof message === "object") {
        const first = Array.isArray(message) ? message[0] : message;
        try { report.firstKeys = Object.keys(first ?? {}).slice(0, 16).sort(); } catch { report.firstKeys = []; }
      }
      const found = batteryUpdates(message);
      if (!found.length) return;
      report.source = "battery-changes";
      for (const { index, level } of found) levels.set(index, level);
      settle();
    });
    if (handle?.unregister) { report.registered = true; stops.push(() => handle.unregister()); }
  } catch { /* No battery messages on this client. */ }
  try {
    const handle = host?.SteamClient?.Input?.RegisterForControllerListChanges?.((controllers: unknown) => {
      const list: any[] = Array.isArray(controllers) ? controllers : controllers && typeof (controllers as any).values === "function" ? Array.from((controllers as any).values()) : [];
      const present = new Set(list.map(controller => String(controller?.nControllerIndex ?? controller?.unUniqueID ?? "")).filter(Boolean));
      if (present.size) for (const index of [...levels.keys()]) if (!present.has(index)) levels.delete(index);
      // A client whose list does carry a level (none known today) still works.
      for (const controller of list) {
        const level = batteryPercent(controller);
        if (level === undefined) continue;
        report.source = report.source === "none" ? "controller-list" : report.source;
        levels.set(String(controller?.nControllerIndex ?? controller?.unUniqueID ?? "0"), level);
      }
      settle();
    });
    if (handle?.unregister) stops.push(() => handle.unregister());
  } catch { /* No controller list on this client. */ }
  const hear = () => {
    let next = false; try { next = listening(); } catch { next = false; } if (next !== heard) { heard = next; paint(); }
    // 3.4.26: a progress step the write limit held back is written on the next second.
    applySource?.();
    // 3.4.23 (AC7): the arc back on the avatar when Steam's re-render took it away.
    if (progress !== undefined) each(docs, root => { const holder = avatarHolderIn(root.ownerDocument); if (holder && !holder.querySelector?.(`[${AVATAR_ARC_ATTRIBUTE}]`)) drawArc(root, progress); });
  };
  try { if (subscribeListening) stops.push(subscribeListening(hear)); } catch { /* Polled below. */ }
  const timer = host.setInterval?.(hear, 1000);
  hear(); paint();
  return () => {
    for (const stop of stops) { try { stop(); } catch { /* Gone. */ } }
    try { host.clearInterval?.(timer); } catch { /* Gone. */ }
    try { host.clearTimeout?.(release); } catch { /* None. */ }
    progress = undefined; paused = false; icon = undefined; heard = false; low = false; known = false; levels.clear(); report.registered = false; paint();
  };
}
