// Eternal Core 3.5.1, stream C (in-game fixes; QUEUE-3.4.15 BF2, BE3, BE4, BE5; BRIEF-3.5.1.md stream C).
//
// Evidence: the 3.4.28 in-game tour (ui-tour-3.4.28-20261210-042613: /home/claude/work/tour3428/g, 03-ingame-menu.jpg,
// 04-ingame-controller.jpg), its snapshot (core-ui-snapshot-ingame-20261210-042705.json, overlayDocuments MainMenu_uid10)
// and the agent log of that run (GamingMode/agent.log, 04:26:13-04:27:55). Vonn's TV pass at 04:50 (BF1-BF3) left no log
// or snapshot: the log ends at 04:27:55, so the freeze itself was never captured.
//
// - BF2, Walkthrough over a game froze the system. What Core did: the game column's Walkthrough (and a ROM's Guides) only
//   closed the overlay's side menu, asked Steam for an external web page (NavigateToExternalWeb) while the game overlay
//   was the active window, and at the same moment forced Big Picture topmost over the game (the focus helper's
//   /focus/steam). The menu row's path (coreWalkthroughMenu.ts) navigated the overlay's own router to /core/walkthrough,
//   then opened the page and stepped back in that window. coreInGame.ts already records why that is wrong over a
//   full-screen game on Windows: a route that asks for the overlay's opaque state (Settings, Library, a web page) has no
//   compositor to hold it, and Steam sends it back to /apprunning. Settings and a ROM's Achievements avoid it by stepping
//   the overlay back to the game first (leaveOverlaySettings) and opening their page in Big Picture; Walkthrough did
//   not, and nothing stopped a second press from stacking a second page and hand-off. Now every web page Core opens from
//   a game's overlay goes through createWebHandoff: the overlay steps back to the game, Big Picture comes forward, and
//   only then the page opens there; one hand-off at a time (WEB_HANDOFF_GUARD_MS).
//   Core's own work in the overlay's documents was bounded too, and is now guarded: the palette reader walked every
//   element it had already read on every pass (its limit counted only new ones; coreUiDom.ts now stops at
//   PALETTE_VISIT_FACTOR times the limit), the game list's owner was re-hooked every 1.2 s for as long as the list was
//   open (the 3.4.28 log: "owner wrapped" at 04:26:50, :51, :58 and :59; now OWNER_TRIES_PER_OPEN per open), and no pass
//   in an overlay document had a ceiling. createOverlayGuard is that ceiling: Core's passes in one overlay document that
//   spend more than OVERLAY_GUARD_BUDGET_MS a second (or run more than OVERLAY_GUARD_RUNS times) for two seconds in a row
//   stop there for OVERLAY_GUARD_COOLDOWN_MS, the root says so (OVERLAY_GUARD_ATTRIBUTE) and the trip is kept for the
//   tour (OVERLAY_GUARD_KEY).
// - BE3, Controller settings did not take the focus (tour page 4, "focus: list"; 04-ingame-controller.jpg: no row and no
//   rail item focused). The pass asked the row's navigation node to take the focus and took the call's answer as the
//   result; Steam's focus never landed (and the list owner was re-hooked twice during that step). The pass now drives the
//   focus as the controller does when the direct request does not land: the list's first row, then Down until Controller
//   settings holds the focus (walkFocusToRow), and records how it got there (INGAME_CONTROLLER_ATTRIBUTE).
// - BE4, the thin light lines at the rail's and the game column's right edges (03/04-ingame-menu.jpg: 1-2 px at x 80-81
//   and 510-511 of 1920, css 56 and 358, from y 40 to 717, greys 44-77). The 3.4.28 rule cleared borders and shadows on
//   class-mapped columns and its check read only the rail's own box-shadow, so it passed with the lines on screen; the
//   snapshot records no right border or pseudo-element, so which element draws them is not in the evidence. Core now
//   finds them by what they are (edgeLines: a tall box's side border, shadow or outline, a thin tall ::before/::after, or
//   a thin tall element of its own, in the overlay's menu document) and clears exactly those (INGAME_EDGE_ATTRIBUTE);
//   the tour check names what it cleared and fails on any line left.
// - BE5, the Steam menu beside Jarvis (39-media-steam-menu, 3.4.28 tour). The captures on hand (3.4.28 and 3.5.0
//   39-media-steam-menu.jpg) show no Quick Access panel; the 3.5.0 snapshot of that page does show Core's Starfield
//   hosts in Quick Access's container counted while only the Steam menu is open (diagnostics.hosts qam-container,
//   full qam-container, sideMenu open "menu"). A closed Quick Access painted black by Core is a panel on screen, and its
//   last tab is Jarvis. Core's Quick Access hosts are now live only while Quick Access is the open side menu (outside a
//   game; the overlay's own menus answer to their own store), and qamBesideMenu3501 fails when one is live beside the menu.
//
// Pure apart from the DOM and the dependencies it is handed; it imports only the overlay titles.
import { OVERLAY_DOC_3428 } from "./core3428InGame";

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

// ---- The overlay guard (BF2) ----
export const OVERLAY_GUARD_ATTRIBUTE = "data-core-overlay-guard";
export const OVERLAY_GUARD_WINDOW_MS = 1000;
export const OVERLAY_GUARD_BUDGET_MS = 120;
export const OVERLAY_GUARD_RUNS = 24;
export const OVERLAY_GUARD_STRIKES = 2;
export const OVERLAY_GUARD_COOLDOWN_MS = 5000;
export const OVERLAY_GUARD_KEY = Symbol.for("core.overlayGuard.v1");
export type GuardTrip = { key: string; ms: number; runs: number; at: number };
export type OverlayGuard = {
  allow(key: string, now: number): boolean;
  spend(key: string, ms: number, now: number): GuardTrip | undefined;
  held(key: string, now: number): boolean;
  trips(): GuardTrip[];
  reset(): void;
};
export function createOverlayGuard(o: { windowMs?: number; budgetMs?: number; runs?: number; strikes?: number; cooldownMs?: number } = {}): OverlayGuard {
  const windowMs = o.windowMs ?? OVERLAY_GUARD_WINDOW_MS, budgetMs = o.budgetMs ?? OVERLAY_GUARD_BUDGET_MS, maxRuns = o.runs ?? OVERLAY_GUARD_RUNS;
  const strikesNeeded = o.strikes ?? OVERLAY_GUARD_STRIKES, cooldownMs = o.cooldownMs ?? OVERLAY_GUARD_COOLDOWN_MS;
  type Entry = { start: number; ms: number; runs: number; strikes: number; heldUntil: number };
  const state = new Map<string, Entry>();
  const trips: GuardTrip[] = [];
  const entry = (key: string, now: number): Entry => {
    let e = state.get(key);
    if (!e) { e = { start: now, ms: 0, runs: 0, strikes: 0, heldUntil: -Infinity }; state.set(key, e); if (state.size > 64) state.delete(state.keys().next().value as string); }
    return e;
  };
  return {
    allow(key, now) { const e = state.get(key); return !e || now >= e.heldUntil; },
    held(key, now) { const e = state.get(key); return !!e && now < e.heldUntil; },
    spend(key, ms, now) {
      const e = entry(key, now);
      if (now < e.heldUntil) return undefined;
      if (now - e.start >= windowMs) {
        // The window that ended: over budget is one strike, a calm window clears them.
        const over = e.ms > budgetMs || e.runs > maxRuns;
        e.strikes = over ? e.strikes + 1 : 0;
        e.start = now; e.ms = 0; e.runs = 0;
      }
      e.ms += Math.max(0, Number(ms) || 0); e.runs++;
      const overNow = e.ms > budgetMs || e.runs > maxRuns;
      if (overNow && e.strikes + 1 >= strikesNeeded) {
        const trip = { key: key.slice(0, 48), ms: Math.round(e.ms), runs: e.runs, at: now };
        trips.push(trip); if (trips.length > 20) trips.splice(0, trips.length - 20);
        e.heldUntil = now + cooldownMs; e.strikes = 0; e.start = e.heldUntil; e.ms = 0; e.runs = 0;
        return trip;
      }
      return undefined;
    },
    trips: () => trips.slice(),
    reset() { state.clear(); trips.length = 0; },
  };
}
// One guard for the whole plugin (Core UI's passes and the in-game runtime share it; the tour reads its trips).
export function overlayGuard(host: any = globalThis): OverlayGuard {
  const existing = safe(() => host[OVERLAY_GUARD_KEY], undefined) as OverlayGuard | undefined;
  if (existing && typeof existing.allow === "function") return existing;
  const guard = createOverlayGuard();
  try { host[OVERLAY_GUARD_KEY] = guard; } catch { /* Local only. */ }
  return guard;
}
// The guard's key for a document: its title when it is one of a game overlay's documents, else undefined (no guard).
export function overlayGuardKey(doc: any, prefix = "pass"): string | undefined {
  const title = String(safe(() => doc?.title, "") ?? "");
  return OVERLAY_DOC_3428.test(title) ? `${prefix}:${title.slice(0, 40)}` : undefined;
}
// Runs `work` under the guard for `key` (no key: just runs it). Answers "ran", "held" (not run) or "tripped" (ran, and
// the guard now holds this key).
export function runGuarded(guard: OverlayGuard, key: string | undefined, now: () => number, work: () => void): "ran" | "held" | "tripped" {
  if (!key) { work(); return "ran"; }
  const start = now();
  if (!guard.allow(key, start)) return "held";
  try { work(); } finally { /* Timed below. */ }
  const end = now();
  return guard.spend(key, end - start, end) ? "tripped" : "ran";
}
export function markGuard(doc: any, held: boolean): void {
  const root = safe(() => doc.documentElement, undefined) as any;
  if (!root) return;
  const now = safe(() => root.getAttribute(OVERLAY_GUARD_ATTRIBUTE), null);
  if (held && now !== "held") safe(() => root.setAttribute(OVERLAY_GUARD_ATTRIBUTE, "held"), undefined);
  else if (!held && now !== null) safe(() => root.removeAttribute(OVERLAY_GUARD_ATTRIBUTE), undefined);
}
export function guardLine(trip: GuardTrip): string {
  return `[Core] overlay guard: ${trip.key} spent ${trip.ms} ms in ${trip.runs} runs within a second, twice in a row; Core's work there paused for ${Math.round(OVERLAY_GUARD_COOLDOWN_MS / 1000)} s`;
}

// ---- The web hand-off from a game's overlay (BF2) ----
export const WEB_HANDOFF_GUARD_MS = 2500;
// After Big Picture is in front (or the helper gave up), before the page opens there.
export const WEB_HANDOFF_OPEN_DELAY_MS = 350;
export const WEB_HANDOFF_KEY = Symbol.for("core.inGame.webHandoff.v1");
export type WebHandoffStep = "no-url" | "busy" | "overlay-back" | "front" | "web";
export type WebHandoffDeps = {
  now(): number;
  defer(run: () => void, ms: number): void;
  log(line: string): void;
  // The overlay steps back to the running game and closes its menus (coreInGame.ts leaveOverlaySettings).
  leaveOverlay(): string;
  // Big Picture in front of the game (the focus helper, Steam's BringToFront). Answers whether it is confirmed.
  bringForward(): Promise<boolean> | boolean;
  // Steam's browser at `url`, in Big Picture (then the active window). Answers whether the call went through.
  openWeb(url: string): boolean;
};
// Answers the steps it takes for this request (the actions run in that order, the last ones after Big Picture is in front).
export function createWebHandoff(deps: WebHandoffDeps) {
  let busyUntil = -Infinity;
  return (url: string | undefined, what: string, overlay: boolean): WebHandoffStep[] => {
    if (!url) return ["no-url"];
    const now = Number(safe(() => deps.now(), 0)) || 0;
    if (now < busyUntil) { safe(() => deps.log(`Core in-game: ${what} ignored (a hand-off is already under way)`), undefined); return ["busy"]; }
    busyUntil = now + WEB_HANDOFF_GUARD_MS;
    if (!overlay) { const ok = safe(() => deps.openWeb(url), false); safe(() => deps.log(`Core in-game: ${what} opened in Big Picture${ok ? "" : " (the browser did not answer)"}`), undefined); return ["web"]; }
    // Never navigate inside the activation that asked for it (Steam's own handler, a history notification).
    deps.defer(() => {
      const left = safe(() => deps.leaveOverlay(), "none");
      Promise.resolve().then(() => deps.bringForward()).catch(() => false).then(front => {
        deps.defer(() => {
          const ok = safe(() => deps.openWeb(url), false);
          safe(() => deps.log(`Core in-game: ${what}: overlay back to the game (${left}), Big Picture ${front ? "in front" : "front not confirmed"}, page ${ok ? "opened there" : "did not open"}`), undefined);
        }, WEB_HANDOFF_OPEN_DELAY_MS);
      });
    }, 0);
    return ["overlay-back", "front", "web"];
  };
}
// The order a dry run of the hand-off saw (the tour's check): the overlay back, Big Picture in front, then the page.
export const WEB_HANDOFF_ORDER = ["overlay-back", "front", "web"] as const;
export function webHandoffVerdict(seen: { order: string[]; second: string[] } | undefined): { ok: boolean; why?: string } {
  if (!seen) return { ok: false, why: "the in-game runtime has no web hand-off (Walkthrough would open the page over the game)" };
  const order = Array.isArray(seen.order) ? seen.order : [];
  if (order.join(",") !== WEB_HANDOFF_ORDER.join(",")) return { ok: false, why: `Walkthrough's hand-off ran ${order.join(" > ") || "nothing"} (wanted ${WEB_HANDOFF_ORDER.join(" > ")})` };
  if (!(Array.isArray(seen.second) && seen.second[0] === "busy")) return { ok: false, why: "a second Walkthrough press during the hand-off was not refused" };
  return { ok: true };
}

// ---- Steam's focus driven like the controller (BE3) ----
export const INGAME_CONTROLLER_ATTRIBUTE = "data-core-ingame-controller";
export const PAD_DOWN = 10;
export type FocusWalk = { result: "nav" | "pad" | "lost" | "no row"; presses: number };
// Whether `node` holds Steam's gamepad focus (it or something inside it is .gpfocus, or it holds the DOM focus).
export function rowHoldsFocus(node: any, doc?: any): boolean {
  if (!node) return false;
  return safe(() => {
    if (node.matches?.(".gpfocus") || node.querySelector?.(".gpfocus")) return true;
    const owner = doc ?? node.ownerDocument;
    const active = owner?.activeElement;
    return !!active && active !== owner.body && active !== owner.documentElement && (active === node || !!node.contains?.(active));
  }, false);
}
// Puts the focus on the row `target()` answers: Steam's own request first (`take`); when the row does not hold the focus
// after it, the controller's way: the list's first row, then Down (`press`) until the row holds it (at most `max` presses).
export async function walkFocusToRow(o: {
  target: () => any; first: () => any; holds: (node: any) => boolean; take: (node: any) => void;
  press: (node: any, button: number) => void; focused: () => any; wait: (ms: number) => Promise<void>; max: number; settleMs?: number;
}): Promise<FocusWalk> {
  const settle = o.settleMs ?? 220;
  const target0 = safe(o.target, undefined);
  if (!target0) return { result: "no row", presses: 0 };
  safe(() => o.take(target0), undefined);
  await o.wait(settle);
  if (safe(() => o.holds(o.target()), false)) return { result: "nav", presses: 0 };
  const first = safe(o.first, undefined);
  if (first) { safe(() => o.take(first), undefined); await o.wait(settle); }
  let presses = 0;
  for (; presses < Math.max(0, o.max); presses++) {
    if (safe(() => o.holds(o.target()), false)) return { result: "pad", presses };
    safe(() => o.press(o.focused() ?? first ?? o.target(), PAD_DOWN), undefined);
    await o.wait(settle);
  }
  return safe(() => o.holds(o.target()), false) ? { result: "pad", presses } : { result: "lost", presses };
}

// ---- The lines at the overlay menu's column edges (BE4) ----
export const INGAME_EDGE_ATTRIBUTE = "data-core-ingame-edge";
export type EdgeSource = "border-left" | "border-right" | "shadow" | "outline" | "before" | "after" | "element";
export type EdgeLine = { node: any; sources: EdgeSource[]; x: number; where: string };
const alphaOf = (value: unknown): number => {
  const text = String(value ?? "").trim();
  if (!text || text === "transparent" || text === "none") return 0;
  const m = /rgba?\(([^)]+)\)/.exec(text);
  if (!m) return 1;
  const parts = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
  return parts.length >= 4 && Number.isFinite(parts[3]) ? parts[3] : 1;
};
const px = (value: unknown) => Number.parseFloat(String(value ?? "0")) || 0;
const sideLine = (cs: any, side: "Left" | "Right") => px(cs?.[`border${side}Width`]) > 0 && String(cs?.[`border${side}Style`] ?? "none") !== "none" && String(cs?.[`border${side}Style`] ?? "none") !== "hidden" && alphaOf(cs?.[`border${side}Color`]) > 0.02;
const nameOf = (node: any) => safe(() => `${String(node.tagName ?? "").toLowerCase()}${Array.from(node.classList ?? []).slice(0, 2).map((c: any) => `.${c}`).join("")}`, "?");
// A pseudo-element drawn as a thin vertical line (at most 3 px wide, at least half its box's height, something visible).
export function thinPseudo(ps: any, boxHeight: number): boolean {
  if (!ps) return false;
  const content = String(ps.content ?? "none");
  if (content === "none" || content === "normal") return false;
  const width = px(ps.width), height = px(ps.height);
  const visible = alphaOf(ps.backgroundColor) > 0.02 || /gradient/i.test(String(ps.backgroundImage ?? "")) || sideLine(ps, "Left") || sideLine(ps, "Right") || String(ps.boxShadow ?? "none") !== "none";
  return visible && width > 0 && width <= 3 && height >= boxHeight * 0.5;
}
// Every vertical line Steam or Core draws at a tall box's side in `doc` (boxes at least half the window tall): its side
// borders, its shadow, its outline, a thin tall ::before or ::after, or a thin tall element of its own. At most `limit`
// elements are read.
export function edgeLines(doc: any, limit = 800): EdgeLine[] {
  const view = safe(() => doc.defaultView, undefined) as any;
  const tall = (Number(view?.innerHeight) || 0) * 0.5;
  if (!view || !(tall > 0)) return [];
  const out: EdgeLine[] = [];
  const nodes = safe(() => (Array.from(doc.body?.querySelectorAll("div") ?? []) as any[]).slice(0, limit), [] as any[]);
  for (const node of nodes) {
    const r = safe(() => node.getBoundingClientRect(), undefined) as any;
    if (!r || !(r.height >= tall) || !(r.width > 0) || r.right <= 0 || r.left >= (Number(view.innerWidth) || Infinity)) continue;
    if (safe(() => node.hasAttribute("data-core-ui-host") && node.tagName === "CANVAS", false)) continue;
    const cs = safe(() => view.getComputedStyle(node), undefined) as any;
    if (!cs || cs.display === "none" || cs.visibility === "hidden") continue;
    const sources: EdgeSource[] = [];
    if (r.width <= 3 && (alphaOf(cs.backgroundColor) > 0.02 || /gradient/i.test(String(cs.backgroundImage ?? "")))) sources.push("element");
    if (sideLine(cs, "Left")) sources.push("border-left");
    if (sideLine(cs, "Right")) sources.push("border-right");
    if (String(cs.boxShadow ?? "none") !== "none" && String(cs.boxShadow ?? "") !== "") sources.push("shadow");
    if (String(cs.outlineStyle ?? "none") !== "none" && px(cs.outlineWidth) > 0 && alphaOf(cs.outlineColor) > 0.02) sources.push("outline");
    for (const pseudo of ["before", "after"] as const) if (thinPseudo(safe(() => view.getComputedStyle(node, `::${pseudo}`), undefined), r.height)) sources.push(pseudo);
    if (sources.length) out.push({ node, sources, x: Math.round(sources.includes("border-left") ? r.left : r.right), where: `${nameOf(node)} ${sources.join("+")} @${Math.round(r.right)}` });
  }
  return out;
}
// Marks every line edgeLines finds (the sheet clears exactly what is marked); a mark whose line is gone stays (harmless:
// it clears nothing). Answers the lines found.
export function markEdges3501(doc: any, limit = 800): EdgeLine[] {
  const lines = edgeLines(doc, limit);
  for (const line of lines) {
    const before = String(safe(() => line.node.getAttribute(INGAME_EDGE_ATTRIBUTE), "") ?? "");
    const merged = [...new Set([...before.split(/\s+/).filter(Boolean), ...line.sources])].sort().join(" ");
    if (merged !== before) safe(() => line.node.setAttribute(INGAME_EDGE_ATTRIBUTE, merged), undefined);
  }
  return lines;
}
// The sheet's half (coreUiStyles.ts rule "ingame-3501"): only what Core marked, with plain attribute selectors.
export function inGame3501Css(k: { root: string; imp: (block: Record<string, string>) => string }): string {
  const z = ":not(#core-3501-ig):not(#core-3501-ig-b)";
  const at = (source: EdgeSource) => `${k.root} [${INGAME_EDGE_ATTRIBUTE}~="${source}"]${z}`;
  const clearPseudo = { "background-color": "transparent", "background-image": "none", "border-color": "transparent", "box-shadow": "none", opacity: "0" };
  return `${at("border-left")}{${k.imp({ "border-left-color": "transparent" })}}`
    + `${at("border-right")}{${k.imp({ "border-right-color": "transparent" })}}`
    + `${at("shadow")}{${k.imp({ "box-shadow": "none" })}}`
    + `${at("outline")}{${k.imp({ "outline-color": "transparent" })}}`
    + `${at("element")}{${k.imp({ "background-color": "transparent", "background-image": "none" })}}`
    + `${at("before")}::before{${k.imp(clearPseudo)}}`
    + `${at("after")}::after{${k.imp(clearPseudo)}}`;
}

// ---- Quick Access beside the Steam menu (BE5) ----
export const QAM_HOST_IDS_3501 = ["qam-container", "qam-panel", "qam"];
// Whether a Quick Access Starfield host may be live: not while the Steam menu is the open side menu outside a game (in a
// game the overlay's own menus answer to their own store, which Big Picture's side-menu state does not follow).
export function qamHostLive(hostId: string, sideOpen: string | null | undefined, gameRunning: boolean): boolean {
  if (!QAM_HOST_IDS_3501.includes(hostId)) return true;
  return gameRunning || sideOpen !== "menu";
}

// ---- Tour checks (coreUiChecks.ts pageChecks: checks3501InGame) ----
//   qamBesideMenu3501     outside a game, with the Steam menu open, no Starfield of Core's is live in Quick Access;
//   ingameGuard3501       an overlay document the in-game pass drove is not held by the overlay guard, and no trip
//                         was recorded (OVERLAY_GUARD_KEY);
//   ingameEdges3501       the menu document draws no vertical line at a tall box's side (what Core cleared in `where`);
//   ingameController3501  Controller settings took the focus (INGAME_CONTROLLER_ATTRIBUTE, how);
//   ingameWalkthrough3501 the Walkthrough hand-off's dry run (data-core-ingame-web) ran overlay > front > page.
export const INGAME_WEB_ATTRIBUTE = "data-core-ingame-web";
export type CheckResult3501 = { id: string; ok: boolean; why?: string; where?: string };
export function checks3501InGame(doc: any, dom: { qamPanel?: string; qamMenu?: string } = {}, host: any = globalThis): CheckResult3501[] {
  const out: CheckResult3501[] = [];
  try {
    const root = doc?.documentElement, view = doc?.defaultView;
    if (!root || !view) return out;
    const attr = (name: string) => safe(() => root.getAttribute(name), null) as string | null;
    // BE5: outside a game, the Steam menu open, no live Core canvas in Quick Access.
    if (attr("data-core-side-open") === "menu" && !safe(() => root.hasAttribute("data-core-game-running"), false)) {
      const hosts = [dom.qamPanel, dom.qamMenu].filter(Boolean).join(",");
      const live = hosts ? safe(() => (Array.from(doc.querySelectorAll("canvas[data-core-ui-stars][data-core-ui-live]")) as any[]).filter(canvas => !!canvas.closest?.(hosts) && safe(() => view.getComputedStyle(canvas).display !== "none", false)), [] as any[]) : [];
      out.push(live.length ? { id: "qamBesideMenu3501", ok: false, why: `Quick Access is painted beside the open Steam menu (${live.length} live Starfield)`, where: nameOf(live[0].parentElement) } : { id: "qamBesideMenu3501", ok: true });
    }
    const pass = attr("data-core-ingame-pass");
    if (!pass || !OVERLAY_DOC_3428.test(String(doc.title ?? ""))) return out;
    const title = String(doc.title ?? "").slice(0, 40);
    const trips = safe(() => (host[OVERLAY_GUARD_KEY]?.trips?.() ?? []) as GuardTrip[], [] as GuardTrip[]).filter(trip => trip.key.endsWith(title));
    const held = attr(OVERLAY_GUARD_ATTRIBUTE) === "held";
    out.push(held || trips.length ? { id: "ingameGuard3501", ok: false, why: `Core's work in ${title} ran away (${trips.length ? `${trips[trips.length - 1].ms} ms in ${trips[trips.length - 1].runs} runs a second` : "held"}); the guard stopped it` } : { id: "ingameGuard3501", ok: true });
    if (pass === "menu") {
      const lines = edgeLines(doc, 800).filter(line => line.sources.length);
      const cleared = safe(() => (Array.from(doc.querySelectorAll(`[${INGAME_EDGE_ATTRIBUTE}]`)) as any[]).slice(0, 6).map(node => `${nameOf(node)} ${node.getAttribute(INGAME_EDGE_ATTRIBUTE)}`), [] as string[]);
      out.push(lines.length ? { id: "ingameEdges3501", ok: false, why: `${lines.length} vertical line(s) at the menu's column edges: ${lines.slice(0, 3).map(line => line.where).join("; ")}`.slice(0, 220) }
        : { id: "ingameEdges3501", ok: true, where: cleared.length ? `cleared: ${cleared.join("; ")}`.slice(0, 220) : "no line drawn" });
      const how = attr(INGAME_CONTROLLER_ATTRIBUTE);
      if (how) out.push(how === "nav" || how === "pad" ? { id: "ingameController3501", ok: true, where: how } : { id: "ingameController3501", ok: false, why: `Controller settings did not take the focus (${how})` });
      const web = attr(INGAME_WEB_ATTRIBUTE);
      if (web) out.push(web === "ok" ? { id: "ingameWalkthrough3501", ok: true } : { id: "ingameWalkthrough3501", ok: false, why: web.slice(0, 160) });
    }
  } catch { /* Checks only. */ }
  return out;
}
