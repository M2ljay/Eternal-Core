// Eternal Core 3.5.7: the regressions of Vonn's 3.5.6 tours (docs/eternal/CORE-UI.md, "3.5.7 fixes"). Evidence:
// work/tour356/a (UI tour), work/tour356/g (in-game tour), agent.log of 14 Dec (21:56-22:11 -05:00), core-smoke.json and
// performance-overlay.json; 3.5.5's tours (work/tour355) as the baseline.
//
// Pure: no imports, no DOM types at run time; tests/core3507.test.mjs loads it alone. coreUi.ts, coreGameColumn.ts,
// coreUiChecks.ts, coreFocusStrip.ts, core3505Smoke.ts and quickSettings/livePerformanceController.ts use it.

// ---- Items 1a, 1b and 4: where the sliced pass may run ----
// 3.5.6 ran a pass that follows the page (a mutation, a resize, the settle passes) in 4 ms slices, one a frame, through
// the main window's requestAnimationFrame (coreUi.ts frameIn, with a 250 ms timer when no frame comes). With a game in
// front Big Picture's windows are not painted, so the slices ran on that 250 ms timer, and every new DOM change (the
// in-game layout loop marks the overlay's menu every 400 ms) cancelled the pass in flight and started it again from the
// first document: the overlay's menu documents, last in the list, were reached late or not at all, so Core's marks on
// them came and went while Steam drew its list again (agent.log 22:08:21-22:08:33: the game list 8 rows, then 9, the
// rail 56 / 186 / 240 px).
// On the Library the slices did not pay either (tour356/a: Core up to 20.3 ms/s, 3.5.5 12.2; has-marks 10.6 ms/s on
// library-retro, two passes a second where 3.5.5 ran one): a sliced pass's later slices land while the grid scrolls,
// where the whole pass ran in one task between two of Steam's.
// So the pass is sliced only off the Library and with no game running; everywhere else it runs whole, as in 3.5.5. Core
// UI's install pass and the other pages keep the 3.5.6 slices (the startup gain: ready 229 ms, first 10 s 167.5 ms/s).
export function passMaySlice3507(seen: { route: string; gameRunning: boolean }): boolean {
  if (seen.gameRunning) return false;
  return seen.route !== "library";
}
// A game overlay's documents (SP Overlay, the overlay's MainMenu_ and QuickAccess_ windows; the same titles as
// core3428InGame.ts OVERLAY_DOC_3428): even in a sliced pass, each is passed whole and before the others.
export const OVERLAY_DOC_3507 = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export const passWhole3507 = (title: unknown): boolean => OVERLAY_DOC_3507.test(String(title ?? ""));
// The documents in the order the pass takes them: the overlay's first (stable otherwise).
export function passOrder3507<T>(docs: T[], titleOf: (doc: T) => unknown): T[] {
  const whole: T[] = [], rest: T[] = [];
  for (const doc of docs) { let title: unknown = ""; try { title = titleOf(doc); } catch { title = ""; } (passWhole3507(title) ? whole : rest).push(doc); }
  return [...whole, ...rest];
}

// ---- Item 1b: the game list's wrapper survives Steam drawing the list again ----
// The in-game Walkthrough reaches the overlay's list through its owner's fiber (coreGameColumn.ts patchFiber: the
// owner's `type` replaced by Core's wrapper). React keeps a fiber's type while it reuses the fiber, but the list's parent
// mounts a fresh owner whenever Steam draws the game panel again (the overlay opening, the rail opening and closing, a
// focus move into the panel), and a fresh fiber has Steam's own type: Walkthrough was gone until the next look found and
// hooked it again (agent.log: "game list hooked from its rows (... rendered again: class)" six times in 12 s, each
// followed by 8 rows, then 9). Now the owner's parent is wrapped too: its output names Core's wrapper wherever it names
// Steam's list owner, and the live owner fiber's elementType is set to the wrapper in the same step, so React reuses that
// fiber (no remount) and every later mount of the list is Core's from its first render.
// The helpers (ownerParent, anchorOwner) live in coreGameColumn.ts, which tests load without imports.

// ---- Item 1c: the stars check and Big Picture's own window behind a game ----
// The in-game tour's ingame-controller warning (3.5.4, 3.5.5 and 3.5.6 alike: "a black background with no stars at
// 50%,30% (div._3sa1NXudhvcc1U7HrlLdNQ._10UEltu4AI_3DLNZNxiwMb)") comes from the "Steam Big Picture Mode" document
// (work/ingame3427 snapshot: the failing stars result is the second document's, index 1), Big Picture's own window behind
// the game, not from the overlay. 3.5.6's exemption keyed on data-core-ingame-still, which only the overlay's documents
// carry. A window the user does not see (a game runs, it is not one of the overlay's documents, and it is hidden or does
// not hold the focus) is not asked for stars; Big Picture in front with a game running still is.
export function starsExempt3507(seen: { stillMarked: boolean; gameRunning: boolean; overlay: boolean; hidden: boolean; focused: boolean }): boolean {
  if (seen.stillMarked) return true;
  return seen.gameRunning && !seen.overlay && (seen.hidden || !seen.focused);
}

// ---- Item 3: the update check's "plugin" step ----
// core-smoke.json of 14 Dec 21:57:06: "Big Picture's plugins are NotApplicable", Undo offered, 16 s after the agent's
// "Decky heartbeat received". NotApplicable is the agent's Decky verdict before its Mark III loop has observed Gaming Mode
// with Decky expected (DeckyHeartbeat.cs: the initial value, and the answer while the agent's state says another mode);
// that session logged no "Decky health: Healthy" until the agent restarted into Gaming Mode at 22:11:30. The verdict is
// the agent's view of the notice, not of Core's plugin: the heartbeat is the proof that Core's plugin is loaded. Only
// "NotLoaded" fails on the verdict; any other verdict defers to the heartbeat's age.
export function pluginStep3507(seen: { decky: unknown; heartbeatAgoSeconds: unknown; maxSeconds: number; ownListed: boolean }): { status: "ok" | "failed"; reason?: string } {
  const decky = String(seen.decky ?? "unknown");
  if (decky === "NotLoaded") return { status: "failed", reason: "Big Picture's plugins did not load" };
  const beat = seen.heartbeatAgoSeconds === null || seen.heartbeatAgoSeconds === undefined ? Number.NaN : Number(seen.heartbeatAgoSeconds);
  if (!(Number.isFinite(beat) && beat <= seen.maxSeconds)) return { status: "failed", reason: Number.isFinite(beat) ? `no heartbeat for ${Math.round(beat)} s` : "no heartbeat yet" };
  if (!seen.ownListed) return { status: "failed", reason: "Core's plugin is not in the installed list" };
  return { status: "ok" };
}

// ---- Item 2: the performance overlay's level never reached the agent ----
// The in-game tour: "the level was not confirmed (status Off)", no agent log line, performance-overlay.json unchanged.
// 3.5.6 sent the strip's align, surface and lsfg with every configure, and the Python relay (main.py
// set_live_performance) refuses any field outside its list: it answered InvalidRequest before the agent was asked. And
// once the agent answered, the controller's confirmation compared the sent lsfg "" with the agent's null and refused
// it. The relay's fields (kept equal to the agent's LivePerformanceEndpoints.Fields by tests/core3507.test.mjs):
export const LIVE_PERFORMANCE_FIELDS = ["action", "appId", "lease", "enabled", "detail", "corner", "transparent", "refreshMs", "suspended", "textColor", "align", "surface", "lsfg"] as const;
// The LSFG pill as the agent keeps it: "" and null (no pill) are the same.
export const lsfgSame = (a: unknown, b: unknown): boolean => (typeof a === "string" ? a : "") === (typeof b === "string" ? b : "");

// ---- Item 5: Library > Completed's strip title ----
// library-completed-2 and library-tabs-toggle: 'title "" but the focused cover is "Milk inside a bag of milk ..."'. A tab
// change seen at a focus move (coreFocusStrip.ts keyNow) refuses the cover that named the previous tab for STALE_TILE_MS
// (1500 ms) and reads the focused cover again at STRIP_FOLLOW_MS (60 ... 1400 ms): every re-read fell inside the refusal,
// so when the focus stayed on that cover (Completed's first cover, the focus Steam keeps across the tab's late count)
// the title stayed empty until the next focus move. A refused cover is now read once more just after the refusal ends.
export const STALE_REREAD_SLACK_MS = 80;
export function staleRereadDelay(staleUntil: number | undefined, now: number): number | undefined {
  if (typeof staleUntil !== "number" || !Number.isFinite(staleUntil) || staleUntil <= now) return undefined;
  return Math.ceil(staleUntil - now) + STALE_REREAD_SLACK_MS;
}

// ---- Item 2: the in-game tour's three overlay modes ----
// The FPS and Compact captures were never taken: CoreUiTourPanel.tsx handed the tour perfOverlayOn and perfOverlayRestore
// but not 3.5.6's perfOverlayMode, so coreUiTour.ts skipped both pages. The modes the in-game pass captures, in order.
export const INGAME_OVERLAY_MODES = ["full", "fps", "compact"] as const;

// ---- Coordinator item 1: the starfield's cap per document ----
// coreUi.ts's frame loop is gated at STAR_UI_FPS frames a second, but each frame painted every surface: a game page with
// two surfaces (its page and its panel) drew 39.9-41.8 times a second (tour356/a game-steam-mods-2, game-rom-your-stuff-2).
// Per frame, each document paints one surface: the surfaces are taken painted-longest-ago first (never painted first,
// ties in their own order), and the first moving one of each document paints; the others keep their place.
export function starPaintOrder3507(items: Array<{ paintedAt?: number }>): number[] {
  const age = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
  return items.map((item, index) => ({ index, at: age(item.paintedAt) })).sort((a, b) => a.at - b.at || a.index - b.index).map(item => item.index);
}

// ---- Coordinator item 2: a mutation pass re-does only what changed ----
// tour356/a game-steam-your-stuff-2: Core 65.9 ms/s, every part of the pass ("pass-media", "pass-game", has-marks) run
// 10.7 times a second: a DOM change in one window (Steam's community content arriving in the main window) passed every
// styled document (Big Picture's main window, its menu, Quick Access, the toasts window ...), each in full. A pass asked
// for by a DOM change ("mutation") now re-does a document only when that document changed, its root's attributes changed
// in this pass, or it was never passed; every other reason (a route change, a settle pass, the install, a setting, a
// resize, the has-marks budget) still passes every document.
export function docNeedsPass3507(seen: { reason: string; passedBefore: boolean; dirty: boolean; rootChanged: boolean }): boolean {
  if (seen.reason !== "mutation") return true;
  return !seen.passedBefore || seen.dirty || seen.rootChanged;
}
