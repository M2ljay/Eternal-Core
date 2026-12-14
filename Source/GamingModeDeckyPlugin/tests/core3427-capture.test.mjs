// Eternal Core 3.4.27 (agent m4/3427-capture: AS4, AS6, AS9, AV9, AV10; queue AS and AV in docs/eternal/QUEUE-3.4.15.md).
// Source regexes normalise CRLF first (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = file => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value));
const cache = new Map();
const cap = loadTs("coreCapture3427.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const hubMod = loadTs("coreDownloadsHub3426.ts", {}, cache);
const snap = loadTs("coreUiSnapshot.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);

// ---- AS4 ----

// A fake element tree with computed styles: { tag, cls, attrs, style, parent }.
function el(tag, { cls = "", attrs = {}, style = {}, parent, checkVisibility } = {}) {
  const node = { tagName: tag.toUpperCase(), className: cls, id: "", parentElement: parent, style,
    attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })) };
  const view = { getComputedStyle: n => ({ display: "block", visibility: "visible", ...n.style }) };
  node.ownerDocument = { defaultView: view };
  if (checkVisibility) node.checkVisibility = checkVisibility;
  return node;
}
const running = (target, name = "stroke-dashoffset", end = 300) => ({ playState: "running", transitionProperty: name, effect: { target, getComputedTiming: () => ({ endTime: end, iterations: 1 }) } });

test("AS4: an animation inside a display:none or visibility:hidden subtree is not waited for; a drawn one still is", () => {
  const indicator = el("div", { attrs: { "data-core-header-download": "" }, style: { display: "none" } });
  const svg = el("svg", { parent: indicator });
  const hiddenCircle = el("circle", { parent: svg });
  const invisible = el("circle", { style: { visibility: "hidden" }, parent: el("div", { cls: "x" }) });
  const shown = el("circle", { parent: el("div", { cls: "ring" }) });
  assert.equal(cap.animationTargetHidden(hiddenCircle), true, "display none on a holder");
  assert.equal(cap.animationTargetHidden(invisible), true, "visibility hidden");
  assert.equal(cap.animationTargetHidden(shown), false);
  assert.equal(cap.animationTargetHidden("t"), false, "an unknown target is still waited for");
  assert.equal(cap.animationTargetHidden(el("circle", { checkVisibility: () => false })), true, "Chromium's checkVisibility answers first");
  const doc = { getAnimations: () => [running(hiddenCircle), running(invisible)] };
  assert.equal(tour.domSample([doc], true).animations, 0, "the 3.4.26 tour's endless restart on the hidden indicator never blocks the settle");
  const drawn = { getAnimations: () => [running(hiddenCircle), running(shown)] };
  const sample = tour.domSample([drawn], true);
  assert.equal(sample.animations, 1);
  assert.deepEqual(plain(sample.running), ["stroke-dashoffset on circle in div.ring"], "a classless target is named with its nearest holder");
});

test("AS4: a timeout names the element's holder (Core data attribute first)", () => {
  const circle = el("circle", { parent: el("svg", { parent: el("div", { attrs: { "data-core-header-download": "" }, cls: "_2Hn Panel" }) }) });
  assert.equal(cap.animationHolder(circle), "div[data-core-header-download]");
  assert.equal(tour.animationLabel(running(circle)), "stroke-dashoffset on circle in div[data-core-header-download]");
  assert.equal(cap.animationHolder(el("div", { cls: "own" })), "", "a target with its own class needs no holder");
  // 3.4.24 (AD11)'s label is unchanged for a classed target.
  assert.equal(tour.animationLabel({ animationName: "pulse", effect: { target: { tagName: "DIV", className: "row new" } } }), "pulse on div.row.new");
});

test("AS4: Steam's top-bar download indicator runs no transition or animation (Core never draws it)", () => {
  const css = cap.captureCss3427([".hdc:not(#core-ui-boost)", "", ":has(.x)", ".a.b"]);
  assert.match(css, /html\[data-core-ui\] \[data-core-header-download\]:not\(#core-ui-boost\) \*/);
  assert.match(css, /\.hdc:not\(#core-ui-boost\):not\(#core-ui-boost\) \*/);
  assert.match(css, /\{transition:none !important;animation:none !important\}$/);
  assert.doesNotMatch(css, /:has\(|\[class\*=/);
  const built = styles.buildCoreUiCssSource({ header: { Header: "hdr", HeaderDownloadContainer: "hdc", DownloadStartedSVG: "dss" } }, {}).css;
  assert.match(built, /\[data-core-header-download\]:not\(#core-ui-boost\) \*[^{]*\{transition:none !important;animation:none !important\}/);
  assert.match(source("coreUiStyles.ts"), /\{ id: "capture-3427", needs: \[\["header", "Header"\]\], css: s => captureCss3427\(\["HeaderDownloadContainer", "DownloadStarted", "DownloadStartedSVG", "DownloadStartedProgressBar"\]/);
  assert.match(source("coreUiTour.ts"), /if \(animationTargetHidden\(animation\.effect\?\.target\)\) continue;/);
});

// ---- AS6 ----

function overlayDoc(title, html) {
  const dom = new JSDOM(`<!doctype html><html><head><title>${title}</title></head><body>${html}</body></html>`);
  return dom.window.document;
}

test("AS6: an in-game snapshot records the overlay's MainMenu_* and QuickAccess_* documents whole, labelled per document", () => {
  const menu = overlayDoc("MainMenu_uid253", `<style id="core-ui-style"></style><div class="Menu _23ID"><div class="Item row">Home</div><div class="Item row">Library</div><div class="Other">x</div></div>`);
  const qam = overlayDoc("QuickAccess_uid253", `<div class="Panel"><div class="Tab gpfocus">Notifications</div><div style="display:none" class="hidden"><span>a</span><span>b</span></div></div>`);
  const main = overlayDoc("Steam Big Picture Mode", `<div class="Menu">not overlay</div>`);
  const overlay = snap.captureOverlayTrees([main, menu, qam], { "menu-row": ".Item" });
  assert.equal(overlay.documents.length, 2);
  const [m, q] = overlay.documents;
  assert.deepEqual([m.doc, m.title, m.kind, m.sheet, q.doc, q.kind, q.sheet], [1, "MainMenu_uid253", "menu", true, 2, "qam", false]);
  const nodes = [];
  const walk = node => { nodes.push(node); for (const kid of node.k ?? []) walk(kid); };
  walk(m.tree);
  const rows = nodes.filter(node => (node.c ?? []).includes("Item"));
  assert.deepEqual(rows.map(node => [node.l, node.m]), [["Home", ["menu-row"]], ["Library", ["menu-row"]]], "labels and matched Core rule groups, same node format");
  assert.equal(m.ruleNodes, 2);
  assert.deepEqual(m.rules, { "menu-row": 2 });
  assert.ok(m.unmatched.some(([name]) => name === "Menu"), "classes no Core rule matched are tallied for the class map");
  assert.match(overlay.note, /^overlay documents recorded: MainMenu_uid253 \(menu, (?:focused, )?sheet, no stars, \d+ nodes, 2 matched a Core rule\); QuickAccess_uid253 \(qam, (?:focused, )?no sheet, no stars, \d+ nodes, 0 matched a Core rule\); up to 2000 nodes each$/);
  assert.equal(snap.captureOverlayTrees([main], {}), undefined, "no overlay document, no block");
});

test("AS6: the block is halved until it fits its byte cap", () => {
  const rows = Array.from({ length: 300 }, (_, i) => `<div class="row r${i}">Row ${i}</div>`).join("");
  const big = overlayDoc("QuickAccess_uid9", `<div class="list">${rows}</div>`);
  const limits = { nodes: 400, depth: 40, docs: 4, maxBytes: 12_000, minNodes: 10, unmatched: 40 };
  const overlay = snap.captureOverlayTrees([big], {}, limits);
  assert.ok(overlay.nodesPerDoc < 400 && overlay.documents[0].truncated);
  assert.ok(JSON.stringify(overlay.documents).length <= 12_000 || overlay.nodesPerDoc === 10);
  assert.equal(snap.OVERLAY_TREE_3427.nodes, 2000);
  assert.ok(snap.OVERLAY_TREE_3427.maxBytes < snap.SNAPSHOT_MAX_BYTES);
});

test("AS6: only the in-game variant carries overlayDocuments", () => {
  const src = source("coreUiSnapshot.ts");
  assert.match(src, /if \(variant\) \{ try \{ overlay = captureOverlayTrees\(docs, sheet\?\.ruleTargets \?\? \{\}\); \} catch \{ overlay = undefined; \} \}/);
  assert.match(src, /\.\.\.\(overlay \? \{ overlayDocuments: overlay \} : \{\}\)/);
});

// ---- AS9 ----

test("AS9: Friends, Settings, Performance, Help and Music are no tour steps (off the rail by design)", () => {
  assert.deepEqual(plain(tour.QAM_OFF_RAIL_BY_DESIGN), [3, 4, 5, 6, 7]);
  for (const id of tour.QAM_OFF_RAIL_BY_DESIGN) assert.ok(!tour.QAM_FALLBACK_TABS.includes(id));
  assert.deepEqual(plain(tour.FALLBACK_PAGES.qam), ["qam-notifications", "qam-core", tour.QAM_USAGE_KEY, tour.QAM_PLAYERS_KEY, tour.QAM_SEARCH_KEY, tour.QAM_GAME_SETTINGS_KEY, "qam-jarvis"]);
  assert.match(source("coreUiTour.ts"), /if \(!onRail\(id\) && QAM_OFF_RAIL_BY_DESIGN\.includes\(id\)\) continue;\n      if \(!onRail\(id\)\) \{ await skip\(key, title, QAM_NOT_ON_RAIL\); continue; \}/);
});

test("AS9: tabsClear warns on a game tab at rest, not on a scroll walk's later capture", () => {
  const verdict = { tabsClear: "a line of the tab's content runs 12 px under the tab row", stars: "ok" };
  assert.match(tour.checksWarning(JSON.stringify({ checks: { verdict } })), /tabsClear/);
  assert.equal(tour.checksWarning(JSON.stringify({ checks: { verdict }, scroll: { captures: 2 } })), null);
  assert.match(tour.checksWarning(JSON.stringify({ checks: { verdict: { ...verdict, stars: "no stars" } }, scroll: {} })), /^checks: stars: no stars$/, "other checks still warn on walks");
});

test("AS9: settingsCut counts a row only when a line of its text crosses the clip (tour 3.4.26 52-6, 53-4, 53-5)", () => {
  // The three warned rows: their text wholly below (or above) the 40 px clip.
  assert.equal(checks.settingsCutVerdict([{ top: 34, bottom: 95, where: "r", text: [{ top: 53, bottom: 76 }] }])[0].ok, true);
  assert.equal(checks.settingsCutVerdict([{ top: -13, bottom: 52, where: "r", text: [{ top: -2, bottom: 20 }] }])[0].ok, true);
  assert.equal(checks.settingsCutVerdict([{ top: 34, bottom: 81, where: "r", text: [{ top: 46, bottom: 68 }] }])[0].ok, true);
  // A line cut by the clip still fails; with no text read, the box decides as before.
  assert.equal(checks.settingsCutVerdict([{ top: 20, bottom: 80, where: "r", text: [{ top: 30, bottom: 52 }] }])[0].ok, false);
  assert.equal(checks.settingsCutVerdict([{ top: 34, bottom: 95, where: "r" }])[0].ok, false);
  assert.match(source("coreUiChecks.ts"), /settingsCutVerdict\(rows\.map\(node => \(\{ \.\.\.shownRect\(node\)!, where: label\(node\), text: lineBoxes3427\(doc, node\) \}\)\)\)/);
});

// ---- AV9 ----

test("AV9: Media's empty state never shows while the Steam menu is open over it, nor before a real answer", () => {
  const hold = cap.createEmptyHold();
  const at = (now, input = {}) => hold.judge({ visit: "media:/media", content: false, now, ...input });
  // Tiles on screen.
  assert.equal(at(0, { content: true }), "content");
  // Steam pressed: Steam's page re-renders with no tile while the menu slides in.
  assert.equal(at(1000, { sideOpen: true }), "hold");
  assert.equal(at(2000, { sideOpen: true }), "hold");
  // Closed: the page has a moment to draw again, then (having shown tiles) a long wait before it may say empty.
  assert.equal(at(2500), "hold");
  assert.equal(at(3500), "hold");
  assert.equal(at(4000, { content: true }), "content");
  // A first visit with nothing: empty only once it held for confirmMs.
  assert.equal(at(0, { visit: "media:2" }), "hold");
  assert.equal(at(500, { visit: "media:2" }), "hold");
  assert.equal(at(800, { visit: "media:2" }), "empty");
  // Loading holds; Steam's window hidden holds.
  assert.equal(at(0, { visit: "media:3", loading: true }), "hold");
  assert.equal(at(5000, { visit: "media:3", hidden: true }), "hold");
});

test("AV9: a visit that showed something needs afterContentMs of nothing (and no menu) before the empty state", () => {
  const hold = cap.createEmptyHold({ confirmMs: 700, afterContentMs: 2500, afterSideMs: 900 });
  const at = (now, input = {}) => hold.judge({ visit: "downloads:/downloads", content: false, now, ...input });
  assert.equal(at(0, { content: true }), "content");
  assert.equal(at(1000), "hold");
  assert.equal(at(3400), "hold");
  assert.equal(at(3600), "empty");
  hold.reset();
  assert.equal(at(0), "hold");
  assert.equal(at(700), "empty");
});

test("AV9: the downloads layer keeps its last hero and ROM rows while covered and for KEEP_LAST_MS", () => {
  const memory = {};
  assert.equal(cap.keepLast(memory, "hero", 0, false), "hero");
  assert.equal(cap.keepLast(memory, undefined, 1000, false), "hero", "a moment with no answer keeps it");
  assert.equal(cap.keepLast(memory, undefined, 9000, true), "hero", "covered by the Steam menu: kept");
  assert.equal(cap.keepLast(memory, undefined, 9000, false), undefined, "uncovered and old: gone");
  assert.equal(cap.keepLast({}, undefined, 0, true), undefined, "nothing was ever drawn");
  assert.equal(cap.pageCovered({ documentElement: { getAttribute: () => "menu" } }).sideOpen, true);
  assert.equal(cap.pageCovered({ documentElement: { getAttribute: () => null }, visibilityState: "hidden" }).hidden, true);
});

test("AV9: Media and Downloads go through the hold; the layer through keepLast", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /const mediaHold = createEmptyHold\(\), downloadsHold = createEmptyHold\(\);/);
  assert.match(ui, /if \(verdict === "content"\) syncMediaEmpty\(doc, true,[^\n]*\n\s*else if \(verdict === "empty"\) syncMediaEmpty\(doc, false, false,/);
  assert.match(ui, /if \(downloadsHold\.judge\(\{ visit: visitOf\("downloads"\), content, \.\.\.pageCovered\(doc\), now: Date\.now\(\) \}\) === "hold"\) \{/);
  assert.match(ui, /function markDownloadsIdle\(doc: Document, dom: CoreUiSheet\["dom"\]\) \{\n    if \(downloadsHeld3427\(doc, dom\)\) return;/);
  assert.doesNotMatch(ui, /syncMediaEmpty\(doc, tiles, loading,/, "no direct empty-state write from a single pass any more");
  const layer = source("CoreDownloads3426.tsx");
  assert.match(layer, /const item = keepLast\(heroMemory\.current, liveItem, now, covered\);/);
  assert.match(layer, /const roms = keepLast\(romsMemory\.current, liveRoms, now, covered\) \?\? \[\];/);
});

// ---- AV10 ----

// The Collector's bridge as it ships (0.34.12): list() answers { ok, items }, romId a number, finishedAt ISO.
function collectorBridge(items, calls = []) {
  const subscribers = new Set();
  return {
    version: 1,
    list: async () => ({ ok: true, items }),
    pause: async romId => { calls.push(["pause", romId]); return typeof romId === "number" ? { ok: true } : { ok: false, reason: "bad_request" }; },
    resume: async romId => { calls.push(["resume", romId]); return { ok: true }; },
    cancel: async romId => { calls.push(["cancel", romId]); return { ok: true }; },
    clearCompleted: async () => { calls.push(["clear"]); return { ok: true }; },
    subscribe: cb => { subscribers.add(cb); return () => subscribers.delete(cb); },
    send: list => { for (const cb of subscribers) cb(list); },
    subscribers,
  };
}
const romItem = (romId, state, extra = {}) => ({ romId, appId: null, name: `Game ${romId}`, console: "PS2", state, bytes: 10, total: 100, speedBps: null, coverUrl: null, finishedAt: null, ...extra });
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function fakeHost() {
  const listeners = new Map();
  return { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name), fire: name => listeners.get(name)?.(), listeners };
}

test("AV10: the hub reads list()'s { ok, items } answer (3.4.26 read it as no items)", async () => {
  assert.deepEqual(plain(hubMod.listItems({ ok: true, items: [1] })), [1]);
  assert.equal(hubMod.listItems({ ok: false, reason: "backend_error" }), undefined);
  const host = fakeHost();
  host.__eternalCollectorDownloads = collectorBridge([romItem(7, "done", { finishedAt: "2026-12-09T07:00:00.000Z" })]);
  const hub = hubMod.installDownloadsHub(host, 60_000);
  await tick(); await tick();
  const roms = hub.snapshot().roms;
  assert.deepEqual(roms.map(rom => [rom.romId, rom.state, rom.finishedAt]), [["7", "done", Date.parse("2026-12-09T07:00:00.000Z")]]);
  assert.deepEqual(plain(host.__coreDownloadProgress), { active: false, fraction: 0 }, "published once the bridge answered");
  hub.stop();
});

test("AV10: a reloaded Collector's new bridge is followed (3.4.26 kept the dead one); its ready event subscribes at once", async () => {
  const host = fakeHost();
  const first = collectorBridge([]);
  host.__eternalCollectorDownloads = first;
  const hub = hubMod.installDownloadsHub(host, 60_000);
  await tick();
  assert.equal(first.subscribers.size, 1);
  first.send([romItem(1, "active")]);
  assert.deepEqual(hub.snapshot().roms.map(rom => rom.romId), ["1"]);
  // The Collector reloads: its old bridge is withdrawn, a new one published and announced.
  const second = collectorBridge([]);
  host.__eternalCollectorDownloads = second;
  host.fire(hubMod.COLLECTOR_DOWNLOADS_READY_EVENT);
  await tick();
  assert.equal(first.subscribers.size, 0, "the dead bridge is let go");
  assert.equal(second.subscribers.size, 1);
  assert.equal(hub.bridge(), second);
  second.send([romItem(2, "active", { bytes: 50 })]);
  assert.deepEqual(hub.snapshot().roms.map(rom => [rom.romId, rom.bytes]), [["2", 50]]);
  await new Promise(resolve => setTimeout(resolve, hubMod.PROGRESS_MIN_GAP_MS + 30));
  assert.equal(host.__coreDownloadProgress.active, true, "the avatar ring sees the ROM download");
  // Withdrawn without a successor: the rows go.
  delete host.__eternalCollectorDownloads;
  host.fire(hubMod.COLLECTOR_DOWNLOADS_READY_EVENT);
  assert.deepEqual(hub.snapshot().roms, []);
  hub.stop();
  assert.equal(host.listeners.size, 0);
});

test("AV10: actions reach the bridge with a numeric romId (3.4.26 sent a string: bad_request)", async () => {
  const calls = [];
  const bridge = collectorBridge([], calls);
  assert.equal(await hubMod.bridgeAction(bridge, "pause", "42"), true);
  assert.equal(await hubMod.bridgeAction(bridge, "cancel", 42), true);
  assert.equal(await hubMod.bridgeAction(bridge, "resume", "4x"), false, "a malformed id never reaches the bridge");
  assert.deepEqual(calls, [["pause", 42], ["cancel", 42]]);
});

test("AV10: finished ROMs the last list() knows stay when a delivery from the Collector's store lacks them; Clear empties them", async () => {
  const host = fakeHost();
  const calls = [];
  const bridge = collectorBridge([romItem(5, "done")], calls);
  host.__eternalCollectorDownloads = bridge;
  const hub = hubMod.installDownloadsHub(host, 60_000);
  await tick(); await tick();
  bridge.send([romItem(6, "active")]);
  assert.deepEqual(hub.snapshot().roms.map(rom => [rom.romId, rom.state]), [["6", "active"], ["5", "done"]]);
  bridge.list = async () => ({ ok: true, items: [romItem(6, "active")] });
  assert.equal(await hub.clearCompleted(), true);
  await tick(); await tick();
  assert.deepEqual(hub.snapshot().roms.map(rom => rom.romId), ["6"]);
  assert.deepEqual(calls, [["clear"]]);
  assert.deepEqual(plain(hubMod.mergeRomItems([], [{ romId: "1", state: "queued" }])), [], "only finished ones are kept");
  assert.equal(hubMod.finishedAtOf("not a date"), null);
  assert.equal(hubMod.bridgeRomId("0"), undefined);
  hub.stop();
});

// ---- Tour checks (checks3427Capture) ----

test("checks3427Capture: dlBridge fails while Core's hub holds a bridge other than the published one; wired into pageChecks", () => {
  assert.deepEqual(plain(checks.dlBridgeVerdict(undefined)), []);
  assert.deepEqual(plain(checks.dlBridgeVerdict({ published: false, followed: false, roms: 0 })), [], "no Collector bridge: Steam only, nothing to say");
  assert.equal(checks.dlBridgeVerdict({ published: true, followed: false, roms: 0 })[0].ok, false);
  assert.deepEqual(plain(checks.dlBridgeVerdict({ published: true, followed: true, roms: 2 })), [{ id: "dlBridge", ok: true, where: "2 ROM item(s)" }]);
  const src = source("coreUiChecks.ts");
  assert.match(src, /\.\.\.checks3427Capture\(doc\), \/\/ 3\.4\.27/);
  assert.match(src, /if \(empty \|\| tile\) out\.push\(empty && tile \? \{ id: "mediaEmptyOver", ok: false/);
});
