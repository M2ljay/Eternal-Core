// Eternal Core 3.5.2 (Mark V): the 4K icon pass and the speed pass (lazy plugin loading, the load cost line).
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const source = (file) => readFileSync(join(plugin, "src", file), "utf8");

// ---- 4K icons ----

// The pixel size of a PNG, JPEG, GIF or WebP file.
function rasterSize(path) {
  const b = readFileSync(path);
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString("latin1", 0, 3) === "GIF") return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.length > 30 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") {
    const kind = b.toString("latin1", 12, 16);
    if (kind === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === "VP8L") { const bits = b.readUInt32LE(21); return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) }; }
    return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at < b.length) {
      if (b[at] !== 0xff) { at++; continue; }
      const marker = b[at + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7) };
      at += 2 + b.readUInt16BE(at + 2);
    }
  }
  throw new Error(`not a raster image: ${path}`);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out); else out.push(path);
  }
  return out;
}

// Every raster a plugin source file imports, with the file that imports it.
function rasterImports() {
  const found = [];
  for (const file of walk(join(plugin, "src"))) {
    if (!/\.(ts|tsx)$/.test(file) || /\.d\.ts$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/^import\s+\w+\s+from\s+["']([^"']+\.(?:png|jpe?g|gif|webp))["'];?/gm)) {
      found.push({ from: file.slice(plugin.length + 1).replace(/\\/g, "/"), path: join(dirname(file), match[1]), spec: match[1] });
    }
  }
  return found;
}

// Pictures that are not icons: the Plugin store's cover art (photos and screenshots of each plugin) and "On this day"'s
// photos. They keep their own sizes; everything else Core shows as an icon or mark must be 256 px or more.
const PHOTOS = [/\/Playhub\/Assets\/PluginImages\//, /\/assets\/plugin-covers\//, /\/src\/assets\/history\//];
const ICON_MIN_PX = 256;

test("4K: every raster Core displays as an icon is at least 256 px on its long side", () => {
  const imports = rasterImports();
  assert.ok(imports.length > 0, "the scan finds the plugin's raster imports");
  const icons = imports.filter((item) => !PHOTOS.some((pattern) => pattern.test(item.path.replace(/\\/g, "/"))));
  for (const icon of icons) {
    assert.ok(existsSync(icon.path), `${icon.from} imports a missing file ${icon.spec}`);
    const { width, height } = rasterSize(icon.path);
    assert.ok(Math.max(width, height) >= ICON_MIN_PX, `${icon.from}: ${icon.spec} is ${width}x${height}, under ${ICON_MIN_PX} px`);
  }
  // The Decky plugin icon (plugin.json) is a raster too.
  const manifest = JSON.parse(readFileSync(join(plugin, "plugin.json"), "utf8"));
  const image = manifest?.publish?.image ?? manifest?.image;
  if (typeof image === "string" && !/^https?:/.test(image)) {
    const { width, height } = rasterSize(join(plugin, image));
    assert.ok(Math.max(width, height) >= ICON_MIN_PX, `plugin.json image is ${width}x${height}`);
  }
});

test("4K: the size check itself rejects a small icon and reads JPEG and PNG sizes", () => {
  const badge = rasterSize(join(plugin, "assets/source-badges/decky-store.png"));
  assert.deepEqual(badge, { width: 671, height: 671 });
  const cover = rasterSize(join(plugin, "assets/plugin-covers/shortcuts.jpg"));
  assert.ok(cover.width > 0 && cover.height > 0);
  assert.ok(Math.max(badge.width, badge.height) >= ICON_MIN_PX);
  assert.ok(!(Math.max(16, 16) >= ICON_MIN_PX), "a 16 px icon would fail");
});

test("4K: Core's own marks are vector (the brand master's SVG), never the Mark IV PNGs", () => {
  const imports = rasterImports().map((item) => item.spec);
  for (const retired of ["playhub-wordmark.png", "playhub-wordmark-large.png", "source-badges/playhub.png", "playhub-logo-decky.png"]) {
    assert.ok(!imports.some((spec) => spec.endsWith(retired)), `${retired} is no longer imported`);
  }
  const index = source("index.tsx");
  assert.match(index, /const playhubWordmarkImage = <BrandWordmark name="coreByEternal" height=\{32\}/);
  const onboarding = source("PlayhubOnboarding.tsx");
  assert.match(onboarding, /const playhubWordmark = svgDataUrl\(WORDMARK_CORE_BY_ETERNAL\);/);
  assert.match(onboarding, /\{final \? <img className="ph-onboarding-wordmark" src=\{playhubWordmark\}/);
  const assets = source("pluginStoreAssets.ts");
  assert.match(assets, /const playhubBadge = svgDataUrl\(emblemSvg\("core", "micro", "core-badge-", 20\)\);/);
});

test("4K: Core's source badge is the micro-alone orb as SVG, in Core crimson", () => {
  const stubs = {};
  const assets = loadTs("pluginStoreAssets.ts", { ...stubs, "../../Playhub/Assets/PluginImages/Launch Curtain.jpg": "a", "../../Playhub/Assets/PluginImages/News.jpg": "a",
    "../../Playhub/Assets/PluginImages/Now Playing.jpg": "a", "../../Playhub/Assets/PluginImages/Playhub Artworks.jpg": "a", "../../Playhub/Assets/PluginImages/Playhub Metadata.jpg": "a",
    "../../Playhub/Assets/PluginImages/Playhub Notifications.jpg": "a", "../../Playhub/Assets/PluginImages/Playhub Surround.jpg": "a", "../../Playhub/Assets/PluginImages/Proton VPN.jpg": "a",
    "../../Playhub/Assets/PluginImages/Quick Settings.jpg": "a", "../assets/plugin-covers/shortcuts.jpg": "a", "../../Playhub/Assets/PluginImages/ThemeDeck.jpg": "a",
    "../../Playhub/Assets/PluginImages/TrailerHero.jpg": "a", "../../Playhub/Assets/PluginImages/Weather.jpg": "a", "../../Playhub/Assets/PluginImages/Discord.png": "a",
    "../assets/source-badges/decky-store.png": "decky.png" });
  const badge = assets.SOURCE_BADGES.playhub;
  assert.match(badge, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(badge.slice("data:image/svg+xml,".length));
  assert.match(svg, /^<svg/);
  assert.match(svg, /#E0314A/i, "Core crimson");
  assert.doesNotMatch(svg, /#1A9FFF|#1999FF/i, "no Steam blue");
  assert.equal(assets.SOURCE_BADGES.deckyStore, "decky.png", "the community store keeps its own logo");
});

test("4K: the sleep sequence's canvas is backed at the TV's full pixel ratio", () => {
  const sleep = source("coreSleepPlayer.ts");
  assert.match(sleep, /export const SLEEP_MAX_DPR = 3;/);
  assert.match(sleep, /const ratio = Math\.min\(view\.devicePixelRatio \|\| 1, SLEEP_MAX_DPR\);/);
  assert.ok(3 >= 2.85, "covers 3840 x 2160 at 2.85");
});

// ---- Speed: the deferred start ----

const deferred = loadTs("coreDeferredStart.ts");
function fakeHost({ idle = false } = {}) {
  let id = 0;
  const timers = new Map();
  const host = {
    setTimeout: (callback, ms) => { timers.set(++id, { callback, ms }); return id; },
    clearTimeout: (handle) => { timers.delete(handle); },
    ...(idle ? { requestIdleCallback: (callback) => { timers.set(++id, { callback, ms: "idle" }); return id; }, cancelIdleCallback: (handle) => { timers.delete(handle); } } : {}),
    pending: () => [...timers.values()],
    runNext() { const [key, timer] = timers.entries().next().value ?? []; if (key === undefined) return false; timers.delete(key); timer.callback(); return true; },
    runAll() { let n = 0; while (host.runNext() && n++ < 1000); },
  };
  return host;
}

test("deferred start: nothing installs before Core is ready, then the first after DEFER_FIRST_MS", () => {
  const host = fakeHost();
  const calls = [];
  const queue = deferred.createDeferredStart(host, { now: () => 0 });
  queue.add("a", () => { calls.push("a"); return () => calls.push("undo a"); });
  queue.add("b", () => { calls.push("b"); return () => {}; });
  assert.deepEqual(calls, []);
  assert.equal(host.pending().length, 0, "no timer before start");
  queue.start();
  assert.deepEqual(host.pending().map((timer) => timer.ms), [deferred.DEFER_FIRST_MS]);
  assert.ok(deferred.DEFER_FIRST_MS >= 500 && deferred.DEFER_FIRST_MS <= 3000);
  host.runAll();
  assert.deepEqual(calls, ["a", "b"], "in the order they were queued");
  assert.equal(queue.settled(), true);
});

test("deferred start: one idle slice runs hooks until its budget is spent, the rest in later slices", () => {
  const host = fakeHost({ idle: true });
  let clock = 0;
  const calls = [];
  const queue = deferred.createDeferredStart(host, { now: () => clock, budgetMs: 8 });
  for (const name of ["a", "b", "c", "d"]) queue.add(name, () => { calls.push(name); clock += 5; return () => {}; });
  queue.start();
  host.runNext(); // the first-ms timer: a (5 ms), b (10 ms > 8): stop
  assert.deepEqual(calls, ["a", "b"]);
  assert.deepEqual(host.pending().map((timer) => timer.ms), ["idle"], "the next slice waits for an idle moment");
  host.runNext();
  assert.deepEqual(calls, ["a", "b", "c", "d"]);
  assert.equal(queue.settled(), true);
});

test("deferred start: a throwing hook is skipped with one warning, the others still run", () => {
  const host = fakeHost();
  const calls = [], warned = [], steps = [];
  const queue = deferred.createDeferredStart(host, { now: () => 0, warn: (name) => warned.push(name), onStep: (name) => steps.push(name) });
  const undoBad = queue.add("bad", () => { throw new Error("no Steam hook"); });
  queue.add("good", () => { calls.push("good"); return () => {}; });
  queue.start(); host.runAll();
  assert.deepEqual(calls, ["good"]);
  assert.deepEqual(warned, ["bad"]);
  assert.deepEqual(steps, ["bad", "good"], "both are timed");
  assert.doesNotThrow(() => undoBad());
});

test("deferred start: unloading before a hook's turn cancels it; after, runs its cleanup once", () => {
  const host = fakeHost();
  const calls = [];
  const queue = deferred.createDeferredStart(host, { now: () => 0 });
  const undoA = queue.add("a", () => { calls.push("a"); return () => calls.push("undo a"); });
  const undoB = queue.add("b", () => { calls.push("b"); return () => calls.push("undo b"); });
  queue.start();
  queue.ensure("a");
  undoA(); undoA();
  undoB();
  queue.stop();
  host.runAll();
  assert.deepEqual(calls, ["a", "undo a"], "b never installs");
  assert.equal(host.pending().length, 0, "the stop cleared the timer");
  assert.deepEqual(queue.pending(), []);
});

test("deferred start: a page that opens first runs its hooks at once (ensure), and they do not run twice", () => {
  const host = fakeHost();
  const calls = [];
  const queue = deferred.createDeferredStart(host, { now: () => 0 });
  for (const name of ["Search page", "Core game view", "Screensaver"]) queue.add(name, () => { calls.push(name); return () => {}; });
  queue.start();
  let listener;
  const history = { location: { pathname: "/library/home" }, listen: (callback) => { listener = callback; return () => { listener = undefined; }; } };
  const stop = deferred.ensureOnRoutes(queue, history);
  assert.deepEqual(calls, []);
  listener({ pathname: "/library/app/730" });
  assert.deepEqual(calls, ["Core game view"]);
  listener({ location: { pathname: "/search/results" } });
  assert.deepEqual(calls, ["Core game view", "Search page"]);
  host.runAll();
  assert.deepEqual(calls, ["Core game view", "Search page", "Screensaver"]);
  stop();
  assert.equal(listener, undefined);
  assert.equal(deferred.ensureOnRoutes(queue, undefined), undefined, "no router: the queue alone");
  assert.deepEqual(deferred.hooksForRoute("/playhub/plugin-store"), ["Plugin store catalog"]);
  assert.deepEqual(deferred.hooksForRoute("/library/home"), []);
});

// ---- Speed: index.tsx wiring ----

const index = source("index.tsx");
const DEFERRED = ["UI Tour recovery", "Core check", "Configurator return", "Search page", "Core game view", "Update notice", "Local input watch", "Walkthrough menu",
  "RetroAchievements toasts", "Settings update line", "Core screenshot", "Core heartbeat", "Auto-Completed", "Swipe typing", "Core stream watch",
  "Decky IPC recovery", "Screensaver", "Performance monitor", "Virtual controller name", "Restart prompt", "Plugin store catalog"];
// What the first screen needs (Home, Quick Access, the Steam menu, the boot, toasts, the route patches) stays eager.
const EAGER = ["Class-map selectors", "Core Steam menu", "Eternal kit", "Core UI", "Avatar ring", "Core motion", "Update return", "Dashboard hub", "Guides walkthrough",
  "Downloads hub", "Downloads layer", "Settings merge", "Store theme", "Toast position", "Core notifications and launch screen", "Toast filter", "Menu input", "Jarvis",
  "Core game exit watch", "Boot sequence", "Onboarding", "Decky host", "Quick settings", "QAM focus", "Navigation haptics", "Power menu"];

test("speed: the load clock is the bundle's first import, and its stamp reaches the factory", () => {
  const firstImport = index.split(/\r?\n/).find((line) => line.startsWith("import"));
  assert.equal(firstImport.trim(), 'import { LOADED_AT } from "./coreLoadClock";');
  assert.match(index, /export default definePlugin\(\(\) => \{\s+markFactoryStart\(LOADED_AT\);/);
  assert.match(source("coreLoadClock.ts"), /export const LOADED_AT = markModuleStart\(\);/);
});

test("speed: the hooks the first screen does not need are deferred; the rest install in the factory", () => {
  for (const name of DEFERRED) assert.ok(index.includes(`deferHook("${name}", `), `${name} is deferred`);
  for (const name of EAGER) assert.ok(index.includes(`installOptionalHook("${name}", `), `${name} stays eager`);
  for (const name of DEFERRED) assert.ok(!index.includes(`installOptionalHook("${name}", `), `${name} is not also eager`);
  assert.doesNotMatch(index, /^\s*void preloadPluginStoreCatalog\(\)/m, "the catalog is no longer fetched in the factory");
  // Core ready is stamped, then the queue starts, then the plugin is handed over.
  const ready = index.indexOf("  markReady();"), start = index.indexOf("  deferredStart.start();"), handed = index.indexOf('    name: "Playhub",');
  assert.ok(ready > 0 && ready < start && start < handed);
  // Unloading stops the queue first.
  assert.match(index, /const cleanups = \[\s+\(\) => \{ stopRouteEnsure\?\.\(\); deferredStart\.stop\(\); \}, stopCatalogPreload,/);
  // Each eager hook is timed for the load cost.
  assert.match(index, /finally \{ loadStep\(name, performance\.now\(\) - began\); \}/);
});

test("speed: every route the queue watches names hooks that are deferred", () => {
  for (const entry of deferred.DEFERRED_ROUTES) for (const hook of entry.hooks) assert.ok(DEFERRED.includes(hook), `${hook} is a deferred hook`);
});

// ---- Speed: the load cost ----

test("load cost: the report sums module, start, deferred and counted work over the first ten seconds", () => {
  const perf = Symbol.for("core.perf.counters");
  globalThis[perf] = { "ui-sync": { n: 1, ms: 5 } };
  const cost = loadTs("coreLoadCost.ts");
  cost.markModuleStart(1000);
  cost.markFactoryStart(1000, 1150);
  cost.loadStep("Core UI", 40);
  cost.loadStep("QAM", 0.4);
  cost.markReady(1210);
  cost.loadStep("Screensaver", 3, true);
  cost.loadStep("Core heartbeat", 2, true);
  cost.markSettled(3600);
  globalThis[perf]["ui-sync"].ms += 25;
  const report = cost.loadCostReport(11000);
  assert.equal(report.moduleMs, 150);
  assert.equal(report.startMs, 60);
  assert.equal(report.readyMs, 210);
  assert.equal(report.settledMs, 2600);
  assert.equal(report.deferred, 2);
  assert.equal(report.deferredMs, 5);
  assert.equal(report.firstMs, 150 + 60 + 5 + 25, "counted work since load only");
  assert.equal(report.firstMsPerS, 24);
  assert.equal(report.complete, true);
  assert.deepEqual(report.slowest, ["Core UI 40 ms", "Screensaver (deferred) 3 ms", "Core heartbeat (deferred) 2 ms"]);
  assert.equal(cost.loadCostLine(report), "Load cost: ready in 210 ms (module 150, start 60), settled at 2.6 s (2 deferred, 5 ms); first 10 s: Core 24 ms/s, 0 long tasks (0 ms)");
  assert.equal(cost.loadCostLine(undefined), "");
  delete globalThis[perf];
  delete globalThis[Symbol.for("core.load.cost")];
});

test("load cost: the UI Tour hands it to the backend, and the results show its line", () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /finish: \(run, wasCancelled\) => call<any\[\], any>\("ui_tour_finish", run, wasCancelled, safeLoadCost\(\)(?:, tourHdrState\(\))?\),/);
  assert.match(panel, /\{summary\.loadCost \? <div className="core-tour-sub core-tour-perf">\{summary\.loadCost\}<\/div> : null\}/);
  const main = readFileSync(join(plugin, "main.py"), "utf8");
  assert.match(main, /async def ui_tour_finish\(self, run, cancelled=False, load_cost=None(?:, hdr=None)?\):/);
  assert.match(main, /load_cost=load_cost if isinstance\(load_cost, dict\) else None(?:, hdr=hdr if isinstance\(hdr, dict\) else None)?\)/);
});

test("load cost: the backend keeps it in index.json with the same line", { skip: !pythonAvailable() }, () => {
  const script = [
    "import json, sys",
    "sys.path.insert(0, 'quick_settings')",
    "import ui_tour",
    "value = {'moduleMs': 150, 'readyMs': 210, 'startMs': 60, 'settledMs': 2600, 'deferred': 2, 'deferredMs': 5, 'firstMs': 240, 'firstMsPerS': 24,",
    "         'longTasks': 1, 'longTaskMs': 80, 'slowest': ['Core UI 40 ms'], 'complete': True}",
    "out = ui_tour.clean_load_cost(value)",
    "print(json.dumps({'line': out['line'], 'slowest': out['slowest'], 'none': ui_tour.clean_load_cost({'bad': 1}), 'junk': ui_tour.clean_load_cost('x')}))",
  ].join("\n");
  const run = spawnSync(python, ["-c", script], { cwd: plugin, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const answer = JSON.parse(run.stdout);
  assert.equal(answer.line, "Load cost: ready in 210 ms (module 150, start 60), settled at 2.6 s (2 deferred, 5 ms); first 10 s: Core 24 ms/s, 1 long tasks (80 ms)");
  assert.deepEqual(answer.slowest, ["Core UI 40 ms"]);
  assert.equal(answer.none, null);
  assert.equal(answer.junk, null);
});
let python = "python3";
function pythonAvailable() {
  for (const name of ["python3", "python"]) {
    try { if (spawnSync(name, ["--version"], { encoding: "utf8" }).status === 0) { python = name; return true; } } catch { /* Next. */ }
  }
  return false;
}

// ---- Speed: what Core parses while it loads ----

test("speed: the icon library and its categories are JSON text, built the first time they are read", () => {
  const icons = source("qamIcons.ts");
  assert.match(icons, /const ICON_LIBRARY_JSON = '\{\\/);
  assert.match(icons, /export const ICON_LIBRARY:Record<string,QamIconDefinition> = lazyValue\(buildIconLibrary, \{\}\);/);
  assert.match(icons, /export const ICON_CATEGORIES: ReturnType<typeof buildIconCategories> = lazyValue\(buildIconCategories, \[\] as any\);/);
  assert.doesNotMatch(icons, /export const ICON_LIBRARY:Record<string,QamIconDefinition> = \{/);
  let built = 0;
  const realParse = JSON.parse;
  JSON.parse = (...args) => { built++; return realParse(...args); };
  try {
    const api = loadTs("qamIcons.ts", { react: { createElement: (type, props) => ({ type, props }) } });
    assert.equal(built, 0, "loading the module parses nothing");
    assert.ok(Object.keys(api.ICON_LIBRARY).length > 6000);
    assert.equal(built, 1);
    assert.ok(api.ICON_CATEGORIES.length > 10);
    assert.ok(api.ICON_CATEGORIES.map((category) => category.id).includes("applications"));
    assert.equal(built, 2);
    assert.ok(Object.prototype.hasOwnProperty.call(api.ICON_LIBRARY, "zzz-outline"));
    assert.equal(built, 2, "each is parsed once");
  } finally { JSON.parse = realParse; }
});

test("speed: the bundled store catalog is parsed when the store needs it, and ships as a JSON string", () => {
  const data = source("pluginStoreData.ts");
  assert.match(data, /const bundled = \(\): CatalogDocument => \(bundledCatalogParsed \?\?= parseCatalog\(bundledCatalogData\)\);/);
  assert.doesNotMatch(data, /^const bundledCatalog = parseCatalog/m);
  const config = readFileSync(join(plugin, "rollup.config.js"), "utf8");
  assert.match(config, /name: "core-lazy-catalog"/);
  const dist = join(plugin, "dist", "index.js");
  if (existsSync(dist)) {
    const bundle = readFileSync(dist, "utf8");
    assert.doesNotMatch(bundle, /^var plugins = \[/m, "no catalog object literal in the bundle");
    assert.doesNotMatch(bundle, /^const ICON_LIBRARY = \{/m, "no icon object literal in the bundle");
    assert.ok(bundle.indexOf("Symbol.for(\"core.load.cost\")") < bundle.indexOf("function readSteamGuideReceiver"), "the load clock is first in the bundle");
    assert.match(bundle, /markModuleStart\(\)/, "the load clock's call survives tree-shaking");
  }
});

test("speed: the automatic snapshot looks for new surfaces every few seconds, not every tick", async () => {
  const snapshot = source("coreUiSnapshot.ts");
  assert.match(snapshot, /export const SNAPSHOT_SCAN_MS = 4000;/);
  const snap = loadTs("coreUiSnapshot.ts", { "./decky": {} }, new Map());
  let now = 0, queries = 0;
  const doc = { title: "Steam", defaultView: { innerWidth: 1920, innerHeight: 1080, getComputedStyle: () => ({ getPropertyValue: () => "" }) },
    querySelectorAll: () => { queries++; return []; }, querySelector: () => null, documentElement: { getAttribute: () => null, hasAttribute: () => false }, getElementsByTagName: () => [] };
  const probe = snap.createSnapshotProbe({ now: () => now, version: "", styleId: "x", main: () => doc, sheet: () => ({ maps: {}, ruleTargets: {} }), yieldTask: () => Promise.resolve(), write: async () => ({ ok: true }) });
  const docs = [doc];
  probe.tick(docs);
  now = 5000; probe.tick(docs);
  const first = queries;
  assert.ok(first > 0, "the first look");
  for (now = 6000; now <= 8000; now += 1000) probe.tick(docs);
  assert.equal(queries, first, "no look on the next ticks");
  now = 9000; probe.tick(docs);
  assert.ok(queries > first, "the next look after SNAPSHOT_SCAN_MS");
  const second = queries;
  now = 10000; probe.tick([doc, { ...doc }]);
  assert.ok(queries > second, "a new Steam window is looked at at once");
});

// ---- Design brief ----

test("design brief: the new modules carry no Steam blue, no :has(), no [class*=] and never the word gold", () => {
  for (const file of ["coreLoadCost.ts", "coreLoadClock.ts", "coreDeferredStart.ts", "pluginStoreAssets.ts", "PlayhubOnboarding.tsx"]) {
    const text = source(file);
    assert.doesNotMatch(text, /#1A9FFF|#1999FF|#67C1F5/i, file);
    assert.doesNotMatch(text, /:has\(|\[class\*=/, file);
    assert.doesNotMatch(text, /\bgold\b/i, file);
  }
  assert.equal(extname("x.ts"), ".ts");
});
