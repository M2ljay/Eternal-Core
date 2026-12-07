// Eternal Core 3.4.20: the UI Tour (X4: the screensaver during the tour; X5: the home-favorites clip, the parity probe and
// the Community walk; the Notifications and Downloads captures). Queue: docs/eternal/QUEUE-3.4.15.md.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const guard = loadTs("coreTourGuard.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);

function storage() {
  const data = new Map();
  return { data, getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key) };
}

// ---- X4: the tour-running flag, the keep-alive and the screensaver probe ----

test("X4: the tour-running flag is set at the start, beaten each step, cleared at the end, and expires if the tour dies", () => {
  const store = storage();
  guard.clearTourRunning(store);
  assert.equal(guard.tourRunning(1000, store), false);
  guard.markTourRunning(1000, store);
  assert.equal(guard.tourRunning(1000, store), true);
  assert.ok(store.data.has(guard.TOUR_RUNNING_KEY), "kept in localStorage for a reload");
  guard.beatTour(1000 + guard.TOUR_FLAG_TIMEOUT_MS - 1, store);
  assert.equal(guard.tourRunning(1000 + guard.TOUR_FLAG_TIMEOUT_MS + 10, store), true, "a beat keeps it fresh");
  guard.clearTourRunning(store);
  assert.equal(guard.tourRunning(2000, store), false);
  assert.equal(store.data.has(guard.TOUR_RUNNING_KEY), false);
  // A crash: only the stored flag is left (the memory copy went with the old interface), and it goes stale.
  store.setItem(guard.TOUR_RUNNING_KEY, JSON.stringify({ since: 0, beat: 5000 }));
  assert.equal(guard.tourRunning(5000 + 1000, store), true);
  assert.equal(guard.tourRunning(5000 + guard.TOUR_FLAG_TIMEOUT_MS + 1, store), false, "stale after the timeout");
  assert.equal(store.data.has(guard.TOUR_RUNNING_KEY), false, "and removed");
  store.setItem(guard.TOUR_RUNNING_KEY, "not json");
  assert.equal(guard.tourRunning(1, store), false);
});

test("X4: Core's screensaver refuses to stay up while a tour runs", () => {
  assert.equal(guard.saverAction(true, true), "refuse");
  assert.equal(guard.saverAction(true, false), "show");
  assert.equal(guard.saverAction(false, true), "idle");
  assert.equal(guard.saverAction(undefined, true), "idle");
  const saver = source("circlesScreensaver.ts");
  assert.match(saver, /const touring=tourRunning\(Date\.now\(\)\);/);
  // 3.4.21 (Y9): refused the way Steam ends a screensaver, then real input (refuse()).
  assert.match(saver, /if\(saverAction\(active,touring\)==="refuse"\)\{[^}]*await refuse\(\);/, "refused");
  assert.match(saver, /async function refuse\(\)\{await dismissScreensaver\(\);await nudgeActivity\(/, "Steam's dismissal, then real input");
  assert.match(saver, /if\(touring\)return;/, "no state is sent while a tour runs");
  assert.match(saver, /export async function screensaverActive\(\)/);
});

test("X4: the keep-alive nudges real input (net zero) at most every 20 s and beats the flag every step", async () => {
  const moves = [];
  const pointer = async (dx, dy, buttons) => { moves.push([dx, dy, buttons.length]); return { ok: true }; };
  assert.equal(await guard.nudgeActivity(pointer), true);
  assert.deepEqual(moves, [[1, 0, 0], [-1, 0, 0]], "right one pixel and back");
  assert.equal(await guard.nudgeActivity(async () => { throw new Error("no agent"); }), false);
  moves.length = 0;
  let now = 0;
  const store = storage();
  guard.markTourRunning(0, store);
  const alive = guard.createKeepAlive({ now: () => now, pointer, storage: store });
  alive.beat(); await Promise.resolve(); await Promise.resolve();
  now = 5000; alive.beat(); await Promise.resolve();
  assert.equal(moves.length, 2, "one nudge (two moves) inside the window");
  assert.equal(JSON.parse(store.getItem(guard.TOUR_RUNNING_KEY)).beat, 5000, "the flag is beaten every step");
  now = guard.TOUR_KEEPALIVE_MS + 1; alive.beat(); await Promise.resolve(); await Promise.resolve();
  assert.equal(moves.length, 4);
  assert.equal(guard.keepAliveDue(undefined, 0), true);
  assert.equal(guard.keepAliveDue(100, 200), false);
  guard.clearTourRunning(store);
});

test("X4: a capture the screensaver covers fails with a clear reason; one woken in time is noted", async () => {
  assert.deepEqual(plain(tour.saverCaptureVerdict(false, undefined)), { failure: null, note: null });
  assert.match(tour.saverCaptureVerdict(true, true).failure, /^screensaver up at capture/);
  assert.match(tour.saverCaptureVerdict(true, false).note, /woken first/);
  let now = 0, woke = 0;
  const clock = { now: () => now, wait: async ms => { now += ms; } };
  const stays = await tour.saverProbe({ ...clock, screensaver: { active: async () => true, wake: async () => { woke++; } } });
  assert.match(stays.failure, /screensaver up at capture/);
  assert.equal(woke, 1);
  let up = true;
  const leaves = await tour.saverProbe({ ...clock, screensaver: { active: async () => up, wake: async () => { up = false; } } });
  assert.equal(leaves.failure, null);
  assert.match(leaves.note, /woken first/);
  const engine = source("coreUiTour.ts");
  assert.match(engine, /if \(capture && deps\.screensaver\) \{\r?\n\s+const verdict = await saverProbe\(deps\);/, "every capture runs the probe");
  assert.match(engine, /safe\(\(\) => deps\.keepAlive\?\.\(\), undefined\);\r?\n\s+deps\.overlay\.progress\(index, step\.title\);/, "every step sends the keep-alive");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /markTourRunning\(Date\.now\(\), storage\);/);
  assert.match(panel, /clearTourRunning\(storage\);/);
  assert.match(panel, /screensaver: \{ active: screensaverActive, wake: async \(\) => \{ await dismissScreensaver\(\); return keepAlive\.wake\(\); \} \}/);
});

// ---- X5 ----

test("X5: a focused cover that is not drawn (Home's screen one under screen two) is no clip", () => {
  const cover = { getBoundingClientRect: () => ({ left: 100, right: 260, top: -180, bottom: 60, width: 160, height: 240 }), parentElement: null };
  const visibleView = { innerWidth: 1348, innerHeight: 758, getComputedStyle: () => ({ opacity: "1", visibility: "visible", display: "block" }) };
  const doc = view => ({ defaultView: view, querySelectorAll: () => [] });
  assert.equal(checks.checkCoverOnScreen(cover, doc(visibleView)).ok, false, "a drawn cover cut at the top still fails");
  const hiddenView = { ...visibleView, getComputedStyle: () => ({ opacity: "0", visibility: "visible", display: "block" }) };
  assert.deepEqual(plain(checks.checkCoverOnScreen(cover, doc(hiddenView))), { id: "coverClip", ok: true, where: "not drawn" });
});

test("X5: the parity probe finds the tab row and Play as the tour does, and says why a part was not measured", () => {
  assert.equal(checks.descendantList("._A,._B", "._R,._W"), "._A ._R,._A ._W,._B ._R,._B ._W");
  assert.equal(checks.descendantList(undefined, "._R"), "._R");
  assert.equal(checks.descendantList("._A", undefined), undefined);
  assert.match(checks.ROM_TAB_ROW, /romm-core-page/);
  assert.match(checks.ROM_PLAY, /romm-core-page/);
  const snapshot = source("coreUiSnapshot.ts");
  assert.match(snapshot, /tabRow: anyOf\(maps, \["\{tabbedpage\.TabRow\}", "\{tabbedpage\.TabHeaderRowWrapper\}"\]\)/);
  assert.match(snapshot, /\{actionbutton\.PlayButtonContainer\} > \.DialogButton/);
  const steam = [{ rom: false, topBar: true, seen: { rows: 2, plays: 0 }, key: "game-steam-activity" }];
  const rom = [{ rom: true, topBar: true, tabRowTop: 120, seen: { rows: 1, plays: 1 }, play: { left: 38, top: 662, width: 126, height: 42 }, key: "game-rom" }];
  assert.deepEqual(plain(tour.gameParity(steam, rom)).missing, ["tab row (Steam: off screen)", "Play (Steam: not found)"]);
  assert.match(tour.parityOutcome([], []).warning, /^parity: not measured: tab row \(Steam: not read, ROM: not read\), Play \(Steam: not read, ROM: not read\)$/);
});

test("X5: the Community walk waits for Steam's late scroll and names where the focus went; the row's band stays clear", () => {
  assert.equal(tour.walkInView({ top: 10, bottom: 700 }, 758), true);
  assert.equal(tour.walkInView({ top: 600, bottom: 900 }, 758), false);
  assert.equal(tour.walkInView({ top: 0, bottom: 1200 }, 758), true, "taller than the screen and filling it");
  const steps = [{ moved: true, ms: 100, inView: false, delta: 300, top: 300, atEnd: false, side: "below", label: "Guide" },
    { moved: true, ms: 100, inView: false, delta: -50, top: 250, atEnd: false, side: "above", label: "Shot" }, { moved: false, ms: 0, inView: true, delta: 0, top: 250, atEnd: true }];
  const summary = plain(tour.walkSummary(steps, 758, [], 2));
  assert.equal(summary.outAbove, 1); assert.equal(summary.outBelow, 1); assert.deepEqual(summary.outLabels, ["Guide", "Shot"]);
  assert.match(tour.walkWarning(summary), /focus left the screen 2x \(1 above, 1 below\)/);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /export const WALK_STILL_FRAMES = 6;/);
  assert.match(panel, /still < WALK_STILL_FRAMES\)/);
  assert.match(panel, /performance\.now\(\) - waitedFrom < WALK_VIEW_WAIT_MS/);
  assert.equal(styles.GAME_TAB_ROW_CLEAR_PX, styles.GAME_TAB_ROW_TOP_PX + 56);
  const css = styles.buildCoreUiCss({ appview: { ScrollContainer: "_SC" } }, {}).css;
  assert.match(css, new RegExp(`scroll-padding-top:${styles.GAME_TAB_ROW_CLEAR_PX}px !important`));
});

// ---- Tour additions: Notifications with an unread entry and a live toast; Downloads active or idle ----

test("tour 3.4.20: Quick Access > Notifications is seeded with Core's test toast and records unread entries", () => {
  assert.equal(tour.NOTIFICATIONS_QAM_TAB, 0);
  assert.equal(tour.unreadVerdict(undefined), null);
  assert.equal(tour.unreadVerdict(2), null);
  assert.match(tour.unreadVerdict(0), /no unread entry/);
  const engine = source("coreUiTour.ts");
  assert.equal((engine.match(/if \(id === NOTIFICATIONS_QAM_TAB\) await seedNotification\(\);/g) ?? []).length, 2, "both rail paths");
  assert.match(engine, /deps\.steam\.toast!\(deps\.words\.notification \?\? `\$\{deps\.words\.toast\} · 1`\)/);
  assert.match(engine, /await runStep\(\{ key: "toast", title: t\.toastPage/, "the live toast keeps its own capture (key 'toast')");
  assert.match(source("CoreUiTourPanel.tsx"), /words: \{ notification: `\$\{text\.toast\} · \$\{stamp\} · 1`, toast: `\$\{text\.toast\} · \$\{stamp\}`/,
    "a body of its own, so Core's toast filter never drops the final toast as a repeat");
});

test("tour 3.4.20: Downloads records whether a download was running", () => {
  assert.equal(tour.downloadsNote("active"), null);
  assert.equal(tour.downloadsNote(undefined), null);
  assert.match(tour.downloadsNote("idle"), /^downloads idle/);
  assert.match(tour.downloadsNote("paused"), /paused/);
  assert.match(tour.downloadsNote("queued"), /queued/);
  assert.match(source("coreUiTour.ts"), /note: \(\) => downloadsNote\(safe\(\(\) => deps\.steam\.downloadState\?\.\(\), undefined\)\)/);
  assert.match(source("CoreUiTourPanel.tsx"), /root\?\.hasAttribute\(AVATAR_DL_ATTRIBUTE\)\) return root\.hasAttribute\(AVATAR_DL_PAUSED_ATTRIBUTE\) \? "paused" : "active";/);
});
