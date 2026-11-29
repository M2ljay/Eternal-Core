// Eternal Core 3.3.13 (item 11): the Steam avatar in the top bar inside a thin gunmetal ring, like the Core logo's.
// The ring says three things, all on Steam's documents' <html> (the stylesheet draws them, coreUiStyles.ts
// "avatar-ring"):
// - data-core-dl + --core-dl (0..100): a crimson arc that fills with the active Steam download's progress, only while
//   something downloads (SteamClient.Downloads.RegisterForDownloadOverview, at most one write a second);
// - data-core-listening: a soft crimson glow while Jarvis listens or answers (Core's own orb state);
// - --core-event-ring: the colour hook for Canon Events (docs/eternal/CORE-EVENTS.md); gunmetal unless an event sets it.
// And data-core-battery-low: a small crimson pip under the avatar when a controller's battery is low (Steam's controller
// list; hidden when the level is unknown). No outline ring; the avatar's focus stays the top bar's (a lift).

export const AVATAR_DL_ATTRIBUTE = "data-core-dl";
export const AVATAR_DL_VAR = "--core-dl";
export const AVATAR_LISTENING_ATTRIBUTE = "data-core-listening";
export const AVATAR_BATTERY_ATTRIBUTE = "data-core-battery-low";
// 3.3.14 (item 12): at least one connected controller reports its level (equal to coreUiStyles.ts
// AVATAR_BATTERY_KNOWN_ATTRIBUTE): Steam's own battery indicator in the top bar steps aside for the pip.
export const AVATAR_BATTERY_KNOWN_ATTRIBUTE = "data-core-battery-known";
export const EVENT_RING_VAR = "--core-event-ring";
export const BATTERY_LOW_PERCENT = 20;

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : undefined; };

// The active download's progress (0..100), or undefined when nothing downloads (paused, done, or no total).
export function downloadProgress(overview: any): number | undefined {
  if (!overview || overview.paused === true || overview.update_is_paused === true) return undefined;
  const done = num(overview.update_bytes_downloaded ?? overview.bytes_downloaded);
  const total = num(overview.update_bytes_to_download ?? overview.bytes_to_download);
  const app = num(overview.update_appid ?? overview.appid);
  if (!app || !total || total <= 0 || done === undefined) return undefined;
  const percent = Math.max(0, Math.min(100, Math.floor((done / total) * 100)));
  return percent >= 100 ? undefined : percent;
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
export const AVATAR_ARC_ATTRIBUTE = "data-core-avatar-arc";
export function arcDash(progress: number | undefined): string | undefined {
  return progress === undefined ? undefined : `${Math.max(0, Math.min(100, Math.round(progress)))} 100`;
}
function drawArc(root: any, progress: number | undefined) {
  const holder = root?.ownerDocument?.querySelector?.(".avatarHolder") ?? root?.querySelector?.(".avatarHolder");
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
    circle.setAttribute("stroke", "#D7263D"); circle.setAttribute("stroke-width", "2"); circle.setAttribute("pathLength", "100");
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
export function installAvatarRing(host: any, docs: Docs, listening: () => boolean, subscribeListening?: (listener: () => void) => () => void): () => void {
  let progress: number | undefined, lastWrite = 0, low = false, known = false, heard = false;
  const paint = () => each(docs, root => {
    flag(root, AVATAR_DL_ATTRIBUTE, progress !== undefined);
    drawArc(root, progress);
    if (progress !== undefined) root.style.setProperty(AVATAR_DL_VAR, String(progress)); else root.style.removeProperty(AVATAR_DL_VAR);
    flag(root, AVATAR_LISTENING_ATTRIBUTE, heard);
    flag(root, AVATAR_BATTERY_ATTRIBUTE, low);
    flag(root, AVATAR_BATTERY_KNOWN_ATTRIBUTE, known);
  });
  const stops: Array<() => void> = [];
  try {
    const handle = host?.SteamClient?.Downloads?.RegisterForDownloadOverview?.((overview: any) => {
      const next = downloadProgress(overview);
      const now = Date.now();
      if (next === progress || (next !== undefined && progress !== undefined && now - lastWrite < 1000)) return;
      progress = next; lastWrite = now; paint();
    });
    if (handle?.unregister) stops.push(() => handle.unregister());
  } catch { /* No download progress on this client. */ }
  try {
    const handle = host?.SteamClient?.Input?.RegisterForControllerListChanges?.((controllers: unknown) => {
      const next = batteryLow(controllers), nextKnown = batteryKnown(controllers);
      if (next !== low || nextKnown !== known) { low = next; known = nextKnown; paint(); }
    });
    if (handle?.unregister) stops.push(() => handle.unregister());
  } catch { /* No controller list on this client. */ }
  const hear = () => { let next = false; try { next = listening(); } catch { next = false; } if (next !== heard) { heard = next; paint(); } };
  try { if (subscribeListening) stops.push(subscribeListening(hear)); } catch { /* Polled below. */ }
  const timer = host.setInterval?.(hear, 1000);
  hear(); paint();
  return () => {
    for (const stop of stops) { try { stop(); } catch { /* Gone. */ } }
    try { host.clearInterval?.(timer); } catch { /* Gone. */ }
    progress = undefined; heard = false; low = false; known = false; paint();
  };
}
