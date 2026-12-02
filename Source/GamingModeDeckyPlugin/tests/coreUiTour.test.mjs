import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core UI Tour (docs/eternal/CORE-UI.md, "UI Tour"): page keys, tab discovery and the fallback list, the settle
// logic and its timeouts, the safety guard (what the tour may never activate), the store allowlist, a whole run
// against a fake Steam (cancel, failures, restore, the progress panel hidden for every capture), the 12 languages, and
// the snapshot probe's capture of the current screen only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const local = { "./steamModules": "steamModules.ts", "./coreUiStyles": "coreUiStyles.ts", "./coreUiDom": "coreUiDom.ts", "./coreFullHeight": "coreFullHeight.ts", "./coreFonts": "coreFonts.ts",
  "./coreArtwork": "coreArtwork.ts", "./coreStarfield": "coreStarfield.ts", "./coreUiSetting": "coreUiSetting.ts", "./coreInputPrompts": "coreInputPrompts.ts", "./coreQamRail": "coreQamRail.ts", "./coreLabels": "coreLabels.ts", "./coreHomePages": "coreHomePages.ts", "./coreChromeState": "coreChromeState.ts", "./coreNotes": "coreNotes.ts",
  "./coreHomeLocale": "coreHomeLocale.ts", "./coreBriefLocale": "coreBriefLocale.ts" };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  const require = name => local[name] ? load(local[name]) : {};
  vm.runInNewContext(code, { exports, require, Map, Set, WeakMap, Array, Object, JSON, Math, Number, String, Date, Intl, Promise, console, encodeURIComponent, Symbol, URL, RegExp, Error });
  cache.set(file, exports);
  return exports;
}

const tour = load("coreUiTour.ts");
const locale = load("coreUiTourLocale.ts");

// ---- Fake elements ----
function element({ tag = "div", text = "", className = "", attrs = {}, parent = null, children = [], onClick } = {}) {
  const el = {
    tagName: tag.toUpperCase(), textContent: text, className, isConnected: true, parentElement: parent, clicks: 0,
    getAttribute: name => (name in attrs ? attrs[name] : null),
    querySelectorAll: () => children,
    click() { el.clicks++; onClick?.(); },
    getBoundingClientRect: () => ({ width: 10, height: 10 }),
  };
  return el;
}

test("page keys: lower-case ASCII with single dashes, unique within a run", () => {
  assert.equal(tour.tourKey("Your Stuff"), "your-stuff");
  assert.equal(tour.tourKey("Favoriten · Ünïcode!"), "favoriten-unicode");
  assert.equal(tour.tourKey("お気に入り", "tab-2"), "tab-2");
  assert.ok(tour.tourKey("x".repeat(200)).length <= tour.KEY_MAX);
  assert.equal(tour.prefixed("library", "All Games", 0), "library-all-games");
  assert.equal(tour.prefixed("qam", "", 3), "qam-tab-4");
  const taken = new Set();
  assert.equal(tour.uniqueKey("home", taken), "home");
  assert.equal(tour.uniqueKey("home", taken), "home-2");
  assert.equal(tour.uniqueKey("home", taken), "home-3");
  assert.ok(tour.validKey("qam-core-look") && !tour.validKey("Qam") && !tour.validKey("a--b") && !tour.validKey("../x"));
});

test("tabs: live tabs are discovered by label; without them the fallback list is marked missing", () => {
  const live = [{ label: "Favorites", selected: true, element: {} }, { label: "Achievements", selected: false, element: {} }, { label: "Favorites", selected: false, element: {} }];
  const plan = tour.planTabs("home", live, [{ key: "home-club", title: "Club" }]);
  assert.deepEqual(plan.map(tab => tab.key), ["home-favorites", "home-achievements", "home-favorites-2"]);
  assert.ok(plan.every(tab => !tab.missing && tab.element));
  const fallback = tour.planTabs("home", [], [{ key: "home-favorites", title: "Favorites" }, { key: "home-club", title: "Club" }]);
  assert.deepEqual(fallback.map(tab => [tab.key, tab.missing]), [["home-favorites", true], ["home-club", true]]);
  // The fixed list covers every group the tour visits.
  for (const group of tour.TOUR_GROUPS) assert.ok(tour.FALLBACK_PAGES[group]?.length, group);
  assert.ok(tour.FALLBACK_PAGES.qam.includes("qam-core-look"));
});

test("safety guard: action controls are never activated", () => {
  const refused = [
    element({ text: "Play" }), element({ text: "Install" }), element({ text: "Uninstall" }), element({ text: "Buy now" }), element({ text: "Delete" }),
    element({ text: "Add to Cart" }), element({ text: "Stream" }), element({ text: "Update" }), element({ text: "Purchase" }), element({ text: "Turn off" }),
    element({ attrs: { "aria-label": "Play game" } }), element({ className: "_x appactionbutton PlayButton" }),
    element({ text: "Tab", parent: element({ className: "InstallButtonContainer" }) }),
    element({ tag: "input" }), element({ tag: "a", text: "Store" }), element({ tag: "select" }),
    element({ text: "Favorites", attrs: { "aria-disabled": "true" } }),
    element({ text: "Game", children: [element({ tag: "button", text: "Play" })] }),
    null, undefined, { ...element({ text: "Library" }), isConnected: false },
  ];
  for (const el of refused) {
    const verdict = tour.guardActivation(el);
    assert.equal(verdict.ok, false, el?.textContent ?? String(el));
    if (el) assert.equal(tour.safeActivate(el).ok, false);
    if (el && el.clicks !== undefined) assert.equal(el.clicks, 0, "never clicked");
  }
  for (const text of ["Favorites", "Achievements", "Club", "Consoles", "Your Stuff", "Activity", "Community", "Game Info", "Installed", "Collections", "Non-Steam", "Look", "PlayStation 2"]) {
    const el = element({ text });
    assert.equal(tour.safeActivate(el).ok, true, text);
    assert.equal(el.clicks, 1, text);
  }
});

test("store: only the front page and app pages on Steam's own store host", () => {
  for (const url of ["https://store.steampowered.com/", "https://store.steampowered.com/app/2161700/", "https://store.steampowered.com/app/10"]) assert.ok(tour.storeUrlAllowed(url), url);
  for (const url of ["https://store.steampowered.com/cart/", "https://store.steampowered.com/checkout/?purchasetype=self", "https://store.steampowered.com/login/",
    "https://store.steampowered.com/account/", "https://store.steampowered.com/steamaccount/addfunds", "https://store.steampowered.com/digitalgiftcards/",
    "https://store.steampowered.com/gift/", "https://store.steampowered.com/app/10/?snr=1", "http://store.steampowered.com/", "https://store.steampowered.com:8080/",
    "https://evil.example/app/10/", "https://store.steampowered.com//cart", "https://store.steampowered.com/app/10/../../cart", "https://user@store.steampowered.com/", "not a url", ""])
    assert.equal(tour.storeUrlAllowed(url), false, url);
  assert.ok(tour.storeUrlAllowed(tour.storeAppUrl(2161700)) && tour.storeUrlAllowed(tour.STORE_FRONT_URL));
});

test("settle: route reached, no images or finite animations, quiet for quietMs, never before minMs", () => {
  const options = { timeoutMs: 5000, quietMs: 500, minMs: 800, pollMs: 100 };
  const judge = tour.createSettle(options, 0);
  assert.equal(judge.push({ reached: false, pendingImages: 0, animations: 0, nodes: 10 }, 0).state, "wait");
  assert.equal(judge.push({ reached: true, pendingImages: 2, animations: 0, nodes: 10 }, 200).state, "wait");
  assert.equal(judge.push({ reached: true, pendingImages: 0, animations: 1, nodes: 10 }, 400).state, "wait");
  assert.equal(judge.push({ reached: true, pendingImages: 0, animations: 0, nodes: 12 }, 600).state, "wait");
  // Quiet since 600: not yet 500 ms at 1000.
  assert.equal(judge.push({ reached: true, pendingImages: 0, animations: 0, nodes: 12 }, 1000).state, "wait");
  const done = judge.push({ reached: true, pendingImages: 0, animations: 0, nodes: 12 }, 1100);
  assert.deepEqual([done.state, done.waitedMs], ["settled", 1100]);
  // minMs holds even when everything is quiet at once.
  const early = tour.createSettle({ ...options, quietMs: 0 }, 0);
  assert.equal(early.push({ reached: true, pendingImages: 0, animations: 0, nodes: 1 }, 100).state, "wait");
  assert.equal(early.push({ reached: true, pendingImages: 0, animations: 0, nodes: 1 }, 800).state, "settled");
});

test("settle: a timeout names what was missing", () => {
  const options = { timeoutMs: 1000, quietMs: 100, minMs: 0, pollMs: 100 };
  const cases = [
    [{ reached: false, pendingImages: 0, animations: 0, nodes: 1 }, "timeout: page not reached"],
    [{ reached: true, pendingImages: 3, animations: 0, nodes: 1 }, "timeout: 3 image(s) still loading"],
    [{ reached: true, pendingImages: 0, animations: 2, nodes: 1 }, "timeout: 2 animation(s) still running"],
  ];
  for (const [sample, reason] of cases) {
    const judge = tour.createSettle(options, 0);
    const verdict = judge.push(sample, 1000);
    assert.deepEqual([verdict.state, verdict.reason], ["timeout", reason]);
  }
  let nodes = 0;
  const judge = tour.createSettle(options, 0);
  let verdict;
  for (let t = 0; t <= 1000; t += 100) verdict = judge.push({ reached: true, pendingImages: 0, animations: 0, nodes: nodes++ }, t);
  assert.equal(verdict.reason, "timeout: page still changing");
});

test("waitForSettle: a fake clock, cancellation, and a sample that throws", async () => {
  let now = 0;
  const clock = { now: () => now, wait: async ms => { now += ms; } };
  const settled = await tour.waitForSettle(() => ({ reached: now >= 300, pendingImages: 0, animations: 0, nodes: 5 }), { timeoutMs: 3000, quietMs: 200, minMs: 0, pollMs: 100 }, clock);
  assert.equal(settled.ok, true);
  assert.ok(settled.waitedMs >= 500 && settled.waitedMs < 700, String(settled.waitedMs));
  now = 0;
  const timedOut = await tour.waitForSettle(() => { throw new Error("closed"); }, { timeoutMs: 500, quietMs: 100, minMs: 0, pollMs: 100 }, clock);
  assert.deepEqual([timedOut.ok, timedOut.reason], [false, "timeout: page not reached"]);
  now = 0;
  let calls = 0;
  const cancelled = await tour.waitForSettle(() => ({ reached: false, pendingImages: 0, animations: 0, nodes: 1 }), { timeoutMs: 5000, quietMs: 100, minMs: 0, pollMs: 100 }, clock, () => ++calls > 3);
  assert.deepEqual([cancelled.ok, cancelled.cancelled], [false, true]);
});

test("domSample: shown images still loading, finite running animations, element count", () => {
  const doc = {
    getElementsByTagName: () => ({ length: 42 }),
    images: [{ complete: false, getBoundingClientRect: () => ({ width: 5, height: 5 }) }, { complete: false, getBoundingClientRect: () => ({ width: 0, height: 0 }) }, { complete: true }],
    getAnimations: () => [
      { playState: "running", effect: { getComputedTiming: () => ({ endTime: 300 }) } },
      { playState: "running", effect: { getComputedTiming: () => ({ endTime: Infinity }) } },
      { playState: "finished", effect: { getComputedTiming: () => ({ endTime: 300 }) } },
    ],
  };
  assert.deepEqual({ ...tour.domSample([doc, doc], true) }, { reached: true, pendingImages: 2, animations: 2, nodes: 84 });
  assert.deepEqual({ ...tour.domSample([{}], false) }, { reached: false, pendingImages: 0, animations: 0, nodes: 0 });
});

test("restore: back to Big Picture's own starting route, else Home", () => {
  assert.equal(tour.restoreRoute("/library/app/2161700"), "/library/app/2161700");
  assert.equal(tour.restoreRoute("/media"), "/media");
  for (const route of ["", "/steamweb", "/externalweb/x", "https://store.steampowered.com/", "/library?x=1"]) assert.equal(tour.restoreRoute(route), "/library/home", route);
});

// ---- A whole run against a fake Steam ----
function fakeSteam({ brokenRoutes = [], cancelAfter = Infinity, noRail = false } = {}) {
  let now = 0;
  const state = { route: "/library/app/440", side: 0, qam: undefined, home: "home", decky: "Awesome Mix", power: false, toast: false, look: false, cancelled: false };
  const events = [];
  const pages = [];
  const tabSets = {
    home: [{ label: "Favorites" }, { label: "Achievements" }, { label: "Club" }],
    library: [{ label: "All Games" }, { label: "Installed" }, { label: "Collections" }, { label: "PlayStation 2" }, { label: "Play Next" }],
    game: [{ label: "Activity" }, { label: "Your Stuff" }, { label: "Game Info" }],
    qam: [{ label: "", id: 0 }, { label: "Friends", id: 3 }, { label: "", id: 0x50484B }, { label: "Decky", id: 999 }],
  };
  const selected = { home: 0, library: 0, game: 0, qam: 0 };
  const tabs = scope => (scope === "qam" && (noRail || state.side !== 2) ? [] : tabSets[scope].map((tab, i) => ({ label: tab.label, selected: selected[scope] === i,
    element: element({ text: tab.label, onClick: () => { selected[scope] = i; if (scope === "qam") state.qam = tab.id; events.push(`click ${scope}:${tab.label || tab.id}`); } }) })));
  const look = element({ text: "Look", onClick: () => { state.look = !state.look; events.push(`look ${state.look}`); } });
  const searchField = { tagName: "INPUT", focus() { searchField.ownerDocument.activeElement = searchField; events.push("search focus"); }, blur() { searchField.ownerDocument.activeElement = null; events.push("search blur"); }, ownerDocument: { activeElement: null } };
  const deps = {
    now: () => now,
    wait: async ms => { now += ms; },
    backend: {
      start: async () => ({ ok: true, run: "ui-tour-3.3.16-20261202-101500", version: "3.3.16", folder: "C:/diag/ui-tour-3.3.16-20261202-101500" }),
      page: async (run, index, key, title, route, snapshot, failure) => { pages.push({ index, key, title, route, snapshot, failure }); events.push(`page ${key}`); if (pages.length >= cancelAfter) state.cancelled = true; return { ok: true }; },
      finish: async (run, cancelled) => { events.push(`finish ${cancelled}`); return { ok: true, run, cancelled, counts: { unchanged: 0, changed: 0, new: pages.length, failed: 0 }, pages: [] }; },
    },
    steam: {
      route: () => state.route,
      navigate: route => { events.push(`navigate ${route}`); if (!brokenRoutes.includes(route)) state.route = route; },
      steamWeb: url => { events.push(`web ${url}`); state.route = "/steamweb"; },
      sideMenu: () => state.side,
      qamTab: () => state.qam,
      openSteamMenu: () => { state.side = 1; },
      openPowerMenu: () => { state.power = true; },
      openQam: tab => { state.side = 2; if (tab !== undefined) state.qam = tab; },
      closeMenus: () => { state.side = 0; },
      escape: () => { state.power = false; events.push("escape"); },
      homePage: () => state.home,
      setHomePage: page => { state.home = page; events.push(`home ${page}`); },
      homeTabs: () => [{ key: "favorites", title: "Favorites" }],
      deckyPlugins: () => ["Awesome Mix", "The Collector"],
      deckyActive: () => state.decky,
      openDeckyPlugin: name => { state.decky = name; },
      closeDeckyPlugin: () => { state.decky = undefined; },
      steamGame: () => 2161700,
      romGame: () => 2656731421,
      toast: body => { state.toast = true; events.push(`toast ${body}`); },
    },
    dom: {
      docs: () => [{ getElementsByTagName: () => ({ length: 100 }), images: [], getAnimations: () => [] }],
      tabs,
      visible: targets => (targets.includes("context") && state.power) || (targets.includes("toast") && state.toast),
      lookHeader: () => (state.side === 2 && state.qam === 0x50484B ? { element: look, open: state.look } : undefined),
      searchInput: () => (state.route === "/search" ? searchField : undefined),
    },
    capture: reason => JSON.stringify({ kind: "core-ui-snapshot", reason }),
    overlay: { progress: () => {}, hide: async () => { events.push("hide"); }, show: () => { events.push("show"); } },
    cancelled: () => state.cancelled,
    words: { toast: "Test toast", steamGame: "Steam game page", romGame: "ROM game page" },
  };
  return { deps, state, events, pages, look };
}

test("a whole run: every group in order, nothing but tabs clicked, the start page restored", async () => {
  const { deps, state, events, pages } = fakeSteam();
  const summary = await tour.runTour(deps);
  assert.equal(summary.ok, true);
  const keys = pages.map(page => page.key);
  assert.deepEqual(keys, [
    "home", "home-favorites", "home-achievements", "home-club", "home-consoles",
    "library", "library-all-games", "library-installed", "library-collections", "library-playstation-2", "library-play-next",
    "game-steam", "game-steam-activity", "game-steam-your-stuff", "game-steam-game-info",
    "game-rom", "game-rom-activity", "game-rom-your-stuff", "game-rom-game-info",
    "media", "downloads", "settings", "search", "search-focused", "store-front", "store-app", "steam-menu", "power-menu",
    "qam-notifications", "qam-friends", "qam-core", "qam-core-look", "qam-decky", "qam-decky-awesome-mix", "qam-decky-the-collector", "toast"]);
  // Numbered in order, from 1.
  assert.deepEqual(pages.map(page => page.index), keys.map((_, i) => i + 1));
  // The safety guard refused the "Play Next" collection tab: it is a Failed page, never clicked.
  const playNext = pages.find(page => page.key === "library-play-next");
  assert.match(playNext.failure, /action words/);
  assert.ok(!events.includes("click library:Play Next"));
  // Every capture happened with the progress panel hidden and shown again after.
  for (let i = 0; i < events.length; i++) if (events[i].startsWith("page ")) { assert.equal(events[i - 1], "hide", events[i]); assert.equal(events[i + 1], "show", events[i]); }
  // The store: allowlisted pages only.
  assert.deepEqual(events.filter(e => e.startsWith("web ")), ["web https://store.steampowered.com/", "web https://store.steampowered.com/app/2161700/"]);
  // Look was opened for its capture and closed again; the search field focused then blurred; the power menu escaped.
  assert.deepEqual(events.filter(e => e.startsWith("look")), ["look true", "look false"]);
  assert.ok(events.indexOf("search blur") > events.indexOf("search focus"));
  assert.ok(events.includes("escape"));
  // Restored: menus closed, Decky's open plugin back, Home's page back, the starting route.
  assert.equal(state.side, 0);
  assert.equal(state.decky, "Awesome Mix");
  assert.equal(state.home, "home");
  assert.equal(events.filter(e => e.startsWith("navigate ")).at(-1), "navigate /library/app/440");
  assert.equal(events.at(-1), "finish false");
  // Snapshots are the probe's JSON, recorded with the page's key.
  assert.equal(JSON.parse(pages[0].snapshot).reason, "tour: home");
});

test("page titles come in the user's language", async () => {
  const { deps, pages } = fakeSteam();
  deps.words.pages = { library: "Libreria", quickAccess: "Accesso rapido", look: "Aspetto" };
  await tour.runTour(deps);
  assert.equal(pages.find(page => page.key === "library").title, "Libreria");
  assert.equal(pages.find(page => page.key === "qam-core-look").title, "Accesso rapido: Core › Aspetto");
  assert.equal(pages.find(page => page.key === "media").title, "Media");
});

test("a page that never arrives is Failed without a capture, and the tour goes on", async () => {
  const { deps, pages } = fakeSteam({ brokenRoutes: ["/media"] });
  await tour.runTour(deps);
  const media = pages.find(page => page.key === "media");
  assert.equal(media.failure, "timeout: page not reached");
  assert.equal(media.snapshot, "");
  assert.ok(pages.some(page => page.key === "downloads" && !page.failure));
});

test("cancel: stops at once, still restores and finishes with what was captured", async () => {
  const { deps, events, pages, state } = fakeSteam({ cancelAfter: 3 });
  const summary = await tour.runTour(deps);
  assert.equal(summary.cancelled, true);
  assert.equal(pages.length, 3);
  assert.equal(events.at(-1), "finish true");
  assert.equal(state.route, "/library/app/440");
});

test("no Quick Access rail found: the fixed tab list by id", async () => {
  const { deps, pages } = fakeSteam({ noRail: true });
  await tour.runTour(deps);
  const qam = pages.filter(page => page.key.startsWith("qam-")).map(page => page.key);
  assert.deepEqual(qam.slice(0, 4), ["qam-notifications", "qam-friends", "qam-settings", "qam-performance"]);
  assert.ok(qam.includes("qam-core-look") && qam.includes("qam-jarvis") && qam.includes("qam-decky-the-collector"));
});

test("start refused: nothing is visited", async () => {
  const { deps, events } = fakeSteam();
  deps.backend.start = async () => ({ ok: false, error: "no_appdata" });
  const summary = await tour.runTour(deps);
  assert.deepEqual([summary.ok, summary.error], [false, "no_appdata"]);
  assert.equal(events.length, 0);
});

test("locale: every language has every string, the placeholders, and never the old product name", () => {
  const en = locale.coreUiTourCopy("en");
  assert.equal(locale.coreUiTourLanguages.length, 12);
  for (const language of locale.coreUiTourLanguages) {
    const text = locale.coreUiTourCopy(language);
    assert.deepEqual(Object.keys(text).sort(), Object.keys(en).sort(), language);
    assert.deepEqual(Object.keys(text.pages).sort(), Object.keys(tour.PAGE_TITLES).sort(), `${language}.pages`);
    for (const [key, value] of Object.entries(text.pages)) assert.ok(typeof value === "string" && value.trim() && !/playhub/i.test(value), `${language}.pages.${key}`);
    for (const [key, value] of Object.entries(text)) {
      if (key === "pages") continue;
      assert.ok(typeof value === "string" && value.trim(), `${language}.${key}`);
      assert.ok(!/playhub/i.test(value), `${language}.${key}`);
      for (const holder of en[key].match(/\{\w+\}/g) ?? []) assert.ok(value.includes(holder), `${language}.${key} keeps ${holder}`);
    }
  }
  assert.equal(locale.fill(en.finished, { changed: 2, failed: 1 }), "UI Tour finished: 2 changed, 1 failed");
  assert.equal(locale.coreUiTourCopy("ua-UA").run, locale.coreUiTourCopy("uk").run);
  assert.equal(locale.coreUiTourCopy("xx").run, "Run UI Tour");
  assert.deepEqual({ ...locale.coreUiTourCopy("en").pages }, { ...tour.PAGE_TITLES }, "English titles are the runner's defaults");
});

test("snapshot probe: captureNow records only what is on screen now and writes nothing", () => {
  const snap = load("coreUiSnapshot.ts");
  const writes = [];
  const probe = snap.createSnapshotProbe({ now: () => 0, version: "", styleId: "core-ui", main: () => undefined, sheet: () => ({ maps: {} }), write: async json => { writes.push(json); return { ok: true }; } });
  const json = JSON.parse(probe.captureNow([], "tour: home"));
  assert.equal(json.kind, "core-ui-snapshot");
  assert.equal(json.reason, "tour: home");
  assert.deepEqual(json.surfaces, []);
  assert.equal(writes.length, 0);
});

test("wiring: the System row, the backend methods and the progress panel's hiding", () => {
  const center = readFileSync(new URL("../src/ControlCenter.tsx", import.meta.url), "utf8");
  const system = center.slice(center.indexOf('group("group/system"'));
  assert.ok(system.includes("<UiTourRow locale={locale} />"));
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  for (const method of ["ui_tour_start", "ui_tour_page", "ui_tour_finish", "ui_tour_open_folder"]) assert.match(main, new RegExp(`async def ${method}\\(`), method);
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8");
  for (const method of ["ui_tour_start", "ui_tour_page", "ui_tour_finish", "ui_tour_open_folder"]) assert.ok(wiring.includes(`"${method}"`), method);
  assert.match(wiring, /panel\.style\.visibility = "hidden"/);
  // The only clicks in the tour go through safeActivate.
  const logic = readFileSync(new URL("../src/coreUiTour.ts", import.meta.url), "utf8");
  assert.equal((logic.match(/\.click\(\)/g) ?? []).length, 1);
  assert.ok(!/\.click\(/.test(wiring));
  assert.ok(!/playhub/i.test(wiring.replace(/name !== "Playhub"/g, "")), "no product name in the tour's UI");
});
