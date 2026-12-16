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
const local = { "./steamModules": "steamModules.ts", "./coreLearnedClasses": "coreLearnedClasses.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreUiDom": "coreUiDom.ts", "./coreFullHeight": "coreFullHeight.ts", "./coreFonts": "coreFonts.ts",
  "./coreArtwork": "coreArtwork.ts", "./coreStarfield": "coreStarfield.ts", "./coreUiSetting": "coreUiSetting.ts", "./coreInputPrompts": "coreInputPrompts.ts", "./coreQamRail": "coreQamRail.ts", "./coreLabels": "coreLabels.ts", "./coreHomePages": "coreHomePages.ts", "./coreChromeState": "coreChromeState.ts", "./coreNotes": "coreNotes.ts",
  "./coreHomeLocale": "coreHomeLocale.ts", "./coreBriefLocale": "coreBriefLocale.ts",
  // 3.4.27 (agent m4/3427-capture: AS4).
  "./coreCapture3427": "coreCapture3427.ts", "./core3428Perf": "core3428Perf.ts",
  // 3.5.2 (milestone 1).
  "./core3502M1": "core3502M1.ts", "./coreQam3427": "coreQam3427.ts",
  // 3.5.6 (item 5c): settle does not wait for images that never finish.
  "./core3506": "core3506.ts", "./core3508": "core3508.ts",
  // 3.5.7: the HDR palette's in-game page key.
  "./core3507Hdr": "core3507Hdr.ts" };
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
function element({ tag = "div", text = "", className = "", attrs = {}, parent = null, children = [], onClick, link = false, react } = {}) {
  const el = {
    tagName: tag.toUpperCase(), textContent: text, className, isConnected: true, parentElement: parent, clicks: 0, focused: 0,
    getAttribute: name => (name in attrs ? attrs[name] : null),
    querySelectorAll: () => children,
    // closest("a[href],...") answers the element itself or an ancestor that is a link.
    closest: () => { for (let node = el; node; node = node.parentElement) if (node.link || (node.tagName === "A" && node.getAttribute("href"))) return node; return null; },
    link,
    click() { el.clicks++; onClick?.(); },
    focus() { el.focused++; },
    getBoundingClientRect: () => ({ width: 10, height: 10 }),
  };
  if (react) el["__reactProps$test"] = react;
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

test("tabs: live tabs are discovered from the tab model; without it the fallback list is marked missing", () => {
  const live = [{ id: "CoreFavorites", title: "Favorites" }, { id: "CoreAchievements", title: "Achievements" }, { id: "x", title: "Favorites" }];
  const plan = tour.planTabs("home", live, [{ key: "home-club", title: "Club" }]);
  assert.deepEqual(plan.map(tab => tab.key), ["home-favorites", "home-achievements", "home-favorites-2"]);
  assert.deepEqual(plan.map(tab => tab.id), ["CoreFavorites", "CoreAchievements", "x"]);
  assert.ok(plan.every(tab => !tab.missing));
  const fallback = tour.planTabs("home", [], [{ key: "home-favorites", title: "Favorites" }, { key: "home-club", title: "Club" }]);
  assert.deepEqual(fallback.map(tab => [tab.key, tab.missing]), [["home-favorites", true], ["home-club", true]]);
  // The fixed list covers every group the tour visits.
  for (const group of tour.TOUR_GROUPS) assert.ok(tour.FALLBACK_PAGES[group]?.length, group);
  assert.ok(tour.FALLBACK_PAGES.qam.includes("qam-core"));
});

test("tab titles: a localization token or an element is never shown raw (3.4.0 TV: #LibraryTab_AllGames)", () => {
  const raw = [{ id: "AllGames", title: "#LibraryTab_AllGames" }, { id: "#LibraryTab_Installed" }, { id: "VR", title: "#LibraryTab_VR" },
    { id: "PS", title: { props: { children: ["Play", "Station"] } } }, { id: "Retro", title: { props: { token: "#LibraryTab_Retro" } } }, { id: "CoreFavorites" }];
  const chain = [{ tabs: raw, activeTab: "AllGames", onShowTab: () => {} }];
  // Steam's label when it has one.
  const steam = { "#LibraryTab_AllGames": "Tutti i giochi", "#LibraryTab_Installed": "#LibraryTab_Installed" };
  const localized = JSON.parse(JSON.stringify(tour.tabModelFromProps(chain, token => steam[token]).tabs.map(tab => tab.title)));
  assert.deepEqual(localized, ["Tutti i giochi", "Installed", "VR", "PlayStation", "Retro", "Core favorites"]);
  // No localizer, or one that throws: a readable name.
  assert.deepEqual(JSON.parse(JSON.stringify(tour.tabModelFromProps(chain).tabs.map(tab => tab.title))), ["All games", "Installed", "VR", "PlayStation", "Retro", "Core favorites"]);
  assert.deepEqual(tour.tabModelFromProps(chain, () => { throw new Error("x"); }).tabs[0].title, "All games");
  // A numeric Quick Access id is not a name (the tour names it by Steam's tab id).
  assert.deepEqual(JSON.parse(JSON.stringify(tour.tabListFromProps([{ tabs: [{ key: 0 }, { key: 7, title: "Music" }] }]))), [{ id: "0", title: "" }, { id: "7", title: "Music" }]);
  // planTabs never keys or shows a token a model passed through.
  const plan = tour.planTabs("library", [{ id: "AllGames", title: "#LibraryTab_AllGames" }, { id: "x", title: "" }], []);
  assert.deepEqual(JSON.parse(JSON.stringify(plan.map(tab => [tab.key, tab.title]))), [["library-all-games", "All games"], ["library-x", "X"]]);
  for (const tab of [...localized, ...plan.map(item => item.title)]) assert.ok(!/^#|_/.test(tab), tab);
  assert.equal(tour.readableName("#LibraryTab_AllGames"), "All games");
});

test("results page: the rows fit inside Steam's dialog frame at any resolution (3.4.0 TV: rows ran past the frame)", () => {
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8");
  const css = wiring.slice(wiring.indexOf("export const resultsCss"), wiring.indexOf("function statusWord"));
  const rule = selector => (css.match(new RegExp(`^\\.core-tour${selector}\\{(.*)\\}\\r?$`, "m")) ?? [])[1] ?? "";
  for (const selector of ["", " \\.core-tour-list", " \\.core-tour-row"]) {
    const body = rule(selector);
    assert.match(body, /box-sizing:border-box/, selector);
    assert.match(body, /max-width:100%/, selector);
    assert.match(body, /min-width:0/, selector);
  }
  assert.match(rule(" \\.core-tour-list"), /overflow-x:hidden/);
  assert.match(rule(" \\.core-tour-row \\.core-tour-name"), /flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis/);
  // Nothing in the results page is sized by the viewport's width.
  const results = wiring.slice(wiring.indexOf("function TourResults"), wiring.indexOf("function showResults"));
  assert.ok(!/\d+vw/.test(css + results), "no vw widths");
  assert.match(results, /<ModalRoot [^>]*width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box"/);
  // Rows say a page's title through tabTitle, and Steam's localizer reaches every tab model.
  assert.equal((wiring.match(/FromProps\(fiberChain\([^)]*\)(, steamLocalize)?\)/g) ?? []).filter(call => !call.includes("steamLocalize")).length, 0);
});

test("tab models: Steam's tabbed page props (onShowTab / setActiveTab), switched through the setter only", () => {
  const shown = [];
  const chain = [{ className: "row" }, { children: [] }, { tabs: [{ id: "AllGames", title: "All Games" }, { id: "Installed", title: "Installed" }, { title: "no id" }], activeTab: "AllGames", onShowTab: id => shown.push(id) }];
  const model = tour.tabModelFromProps(chain);
  assert.deepEqual(JSON.parse(JSON.stringify(model.tabs)), [{ id: "AllGames", title: "All Games" }, { id: "Installed", title: "Installed" }]);
  assert.equal(model.active(), "AllGames");
  assert.equal(tour.switchTab(model, "Installed").ok, true);
  assert.deepEqual(shown, ["Installed"]);
  assert.equal(model.active(), "Installed");
  assert.match(tour.switchTab(model, "Elsewhere").reason, /no longer there/);
  assert.match(tour.switchTab(undefined, "x").reason, /not found/);
  // Home's own form, and a tabs list without a setter is not a model (the Quick Access rail's ids still read).
  const home = tour.tabModelFromProps([{ tabs: [{ id: "CoreClub", title: "Club" }], strActiveTab: "CoreClub", setActiveTab: () => {} }]);
  assert.equal(home.active(), "CoreClub");
  assert.equal(tour.tabModelFromProps([{ tabs: [{ key: 0, title: "Notifications" }] }]), undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(tour.tabListFromProps([{ tabs: [{ key: 0, title: "Notifications" }, { tab: 999, title: "Decky" }] }]))), [{ id: "0", title: "Notifications" }, { id: "999", title: "Decky" }]);
  // A setter that throws is a Failed page, not a stopped tour.
  assert.match(tour.switchTab({ tabs: [{ id: "a", title: "A" }], active: () => "b", show: () => { throw new Error("gone"); } }, "a").reason, /not switched: gone/);
});

// ---- A fake React: two fibers per element, swapped on every commit, as React does ----
// The DOM element keeps pointing at the fiber that created it (React never updates `__reactFiber$` on an update), so
// after a commit it may hold the alternate, whose props are one commit old.
function fakeReact(tabs, active) {
  const pair = props => { const a = { memoizedProps: props }, b = { memoizedProps: props }; a.alternate = b; b.alternate = a; return a; };
  const root = { current: null };
  const hostRoot = pair({}), page = pair(null), row = pair({ className: "row" });
  let commits = 0;
  const pageProps = activeTab => ({ tabs, activeTab, onShowTab: id => { if (id !== current.page.memoizedProps.activeTab) commit(id); } });
  const current = { hostRoot, page, row };
  const link = (r, p, h) => { r.child = p; p.return = r; p.child = h; h.return = p; r.stateNode = root; root.current = r; };
  page.memoizedProps = page.alternate.memoizedProps = pageProps(active);
  link(hostRoot, page, row);
  hostRoot.alternate.stateNode = root;
  // A commit: the alternates become current with the new props; the old fibers keep their old props and pointers.
  function commit(activeTab) {
    commits++;
    const next = { hostRoot: current.hostRoot.alternate, page: current.page.alternate, row: current.row.alternate };
    next.page.memoizedProps = pageProps(activeTab);
    next.row.memoizedProps = current.row.memoizedProps;
    link(next.hostRoot, next.page, next.row);
    Object.assign(current, next);
  }
  const element = { "__reactFiber$test": row };
  const naiveChain = () => { const out = []; for (let f = element["__reactFiber$test"]; f; f = f.return) if (f.memoizedProps) out.push(f.memoizedProps); return out; };
  return { element, naiveChain, active: () => current.page.memoizedProps.activeTab, commits: () => commits };
}

test("3.3.18 TV: every second tab read stale from the DOM node's fiber; the current tree reads it fresh", () => {
  const tabs = ["AllGames", "Installed", "VR", "PlayStation", "Nintendo", "Sega"].map(id => ({ id, title: id }));
  // The cause: walking `.return` from the element's own fiber reads the alternate after every other commit.
  const stale = fakeReact(tabs, "AllGames");
  const seen = [];
  for (const id of tabs.slice(1).map(tab => tab.id)) {
    tour.tabModelFromProps(stale.naiveChain()).show(id);
    seen.push(tour.tabModelFromProps(stale.naiveChain()).active() === id);
  }
  assert.deepEqual(seen, [false, true, false, true, false], "Installed, PlayStation, Sega never seen as active");
  // The fix: the props of the current tree, read from the fiber root down.
  const fresh = fakeReact(tabs, "AllGames");
  for (const id of tabs.slice(1).map(tab => tab.id)) {
    const model = tour.tabModelFromProps(tour.fiberPropsChain(fresh.element));
    assert.equal(tour.switchTab(model, id).ok, true);
    assert.equal(tour.tabModelFromProps(tour.fiberPropsChain(fresh.element)).active(), id, id);
    assert.equal(fresh.active(), id);
  }
  // Nearest first, as the plain walk.
  const chain = tour.fiberPropsChain(fresh.element);
  assert.equal(chain[0].className, "row");
  assert.ok(Array.isArray(chain[1].tabs));
  // Not attached to a root, or not React's: the plain walk, or nothing.
  const loose = { memoizedProps: { a: 1 }, return: { memoizedProps: { b: 2 } } };
  assert.deepEqual([...tour.fiberPropsChain({ "__reactFiber$x": loose }).map(props => Object.keys(props)[0])], ["a", "b"]);
  assert.equal(tour.fiberPropsChain({}).length, 0);
  assert.equal(tour.currentFiberPath(undefined), undefined);
  // A tab already active is not switched again (no second call into Steam's setter).
  const before = fresh.commits();
  let calls = 0;
  assert.equal(tour.switchTab({ tabs, active: () => "Sega", show: () => { calls++; } }, "Sega").ok, true);
  assert.deepEqual([calls, fresh.commits()], [0, before]);
});

test("a whole run over the fake React: every Library and game tab is reached (was every second one)", async () => {
  const library = ["All Games", "Installed", "VR", "PlayStation", "Nintendo", "Sega", "Xbox", "Retro", "Completed"].map(id => ({ id, title: id }));
  const game = ["Activity", "Your Stuff", "Game Info", "Community", "Mods"].map(id => ({ id, title: id }));
  const run = async read => {
    const { deps, pages } = fakeSteam();
    const trees = { library: fakeReact(library, "All Games"), game: fakeReact(game, "Activity") };
    const original = deps.dom.tabModel;
    deps.dom.tabModel = scope => (trees[scope] ? tour.tabModelFromProps(read(trees[scope])) : original(scope));
    // A new game page starts on its first tab.
    const navigate = deps.steam.navigate;
    deps.steam.navigate = route => { navigate(route); if (route.startsWith("/library/app/")) trees.game = fakeReact(game, "Activity"); };
    await tour.runTour(deps);
    return pages.filter(page => /^(library|game-steam|game-rom)-/.test(page.key));
  };
  const before = await run(tree => tree.naiveChain());
  assert.deepEqual(before.filter(page => page.failure).map(page => page.key),
    ["library-installed", "library-playstation", "library-sega", "library-retro", "game-steam-your-stuff", "game-steam-community", "game-rom-your-stuff", "game-rom-community"]);
  assert.ok(before.filter(page => page.failure).every(page => page.failure === "timeout: page not reached"));
  const after = await run(tree => tour.fiberPropsChain(tree.element));
  // 3.4.10: plus the Retro / Completed toggle page (library-tabs-toggle).
  // 3.4.23 (AC14): plus the Steam game's Controller settings and Community Layouts pages.
  assert.equal(after.length, library.length + 1 + 2 * game.length + 2);
  assert.deepEqual(after.filter(page => page.failure || page.warning).map(page => page.key), []);
});

test("a tab switch Steam dropped is made once more, and the page says so", async () => {
  const { deps, pages, events } = fakeSteam();
  const original = deps.dom.tabModel;
  let dropped = 0;
  deps.dom.tabModel = scope => {
    const model = original(scope);
    if (scope !== "library" || !model) return model;
    return { ...model, show: id => { if (id === "Installed" && dropped++ === 0) return; model.show(id); } };
  };
  await tour.runTour(deps);
  const page = pages.find(item => item.key === "library-installed");
  assert.deepEqual([page.failure, page.warning], [null, "tab switched a second time"]);
  assert.equal(events.filter(e => e === "show library:Installed").length, 1);
  // Only once: a switch that never takes is still Failed.
  const never = fakeSteam();
  const base = never.deps.dom.tabModel;
  let tries = 0;
  never.deps.dom.tabModel = scope => { const model = base(scope); return scope === "library" && model ? { ...model, show: id => { if (id === "Collections") { tries++; return; } model.show(id); } } : model; };
  await tour.runTour(never.deps);
  assert.equal(never.pages.find(item => item.key === "library-collections").failure, "timeout: page not reached");
  assert.equal(tries, 2);
});

test("safety guard: action controls are never activated", () => {
  const refused = [
    element({ text: "Play" }), element({ text: "Install" }), element({ text: "Uninstall" }), element({ text: "Buy now" }), element({ text: "Delete" }),
    element({ text: "Add to Cart" }), element({ text: "Stream" }), element({ text: "Update" }), element({ text: "Purchase" }), element({ text: "Turn off" }),
    element({ attrs: { "aria-label": "Play game" } }), element({ className: "_x appactionbutton PlayButton" }),
    element({ text: "Tab", parent: element({ className: "InstallButtonContainer" }) }),
    element({ tag: "a", text: "Store" }), element({ tag: "select" }), element({ tag: "textarea" }),
    element({ text: "Favorites", attrs: { "aria-disabled": "true" } }),
    element({ text: "Game", children: [element({ tag: "button", text: "Play" })] }),
    null, undefined, { ...element({ text: "Library" }), isConnected: false },
    // 3.3.17: a link, anything inside one, and anything with a navigation handler.
    element({ text: "Club", link: true }), element({ text: "Club", parent: element({ tag: "a", attrs: { href: "/routes/library/home" } }) }),
    element({ text: "Club", attrs: { href: "https://example.com/" } }),
    element({ text: "Club", react: { onClick: () => {}, href: "/library/home" } }), element({ text: "Club", react: { to: "/library" } }),
    element({ text: "Club", react: { onNavigate: () => {} } }),
  ];
  for (const el of refused) {
    const verdict = tour.guardActivation(el);
    assert.equal(verdict.ok, false, el?.textContent ?? String(el));
    if (el?.focus) { assert.equal(tour.safeFocus(el).ok, false); assert.equal(el.focused, 0, "never focused"); }
  }
  for (const text of ["Favorites", "Achievements", "Club", "Consoles", "Your Stuff", "Activity", "Community", "Game Info", "Installed", "Collections", "Non-Steam", "Look", "PlayStation 2"])
    assert.equal(tour.guardActivation(element({ text })).ok, true, text);
  // The one element the tour touches: the search field, focused (never clicked), and only an input outside any link.
  const field = element({ tag: "input", attrs: { type: "search" } });
  assert.equal(tour.safeFocus(field).ok, true);
  assert.deepEqual([field.focused, field.clicks], [1, 0]);
  assert.equal(tour.safeFocus(element({ text: "Search" })).ok, false, "not an input");
  assert.equal(tour.safeFocus(element({ tag: "input", parent: element({ tag: "a", attrs: { href: "/search" } }) })).ok, false, "an input inside a link");
  assert.equal(tour.safeActivate, undefined, "no click helper exists any more");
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
  assert.deepEqual(JSON.parse(JSON.stringify({ ...tour.domSample([doc, doc], true) })), { reached: true, pendingImages: 2, animations: 2, nodes: 84, running: ["animation", "animation"] });
  assert.deepEqual({ ...tour.domSample([{}], false) }, { reached: false, pendingImages: 0, animations: 0, nodes: 0 });
});

test("domSample: an image below the fold (lazy artwork never started) does not count; with roots only the surface counts", () => {
  // 3.3.18 TV: Home's lazy artwork below the fold kept `complete === false` for good.
  const below = stuckImage(2400), inView = stuckImage(100), offRight = { ...stuckImage(100), getBoundingClientRect: () => ({ top: 100, left: 2500, width: 200, height: 300, bottom: 400, right: 2700 }) };
  const page = { getElementsByTagName: () => ({ length: 100 }), images: [below, offRight], getAnimations: () => [] };
  assert.equal(tour.domSample([page], true).pendingImages, 0);
  page.images = [below, inView];
  assert.equal(tour.domSample([page], true).pendingImages, 1);
  // A menu open over that page: only what is inside the menu counts (its elements, images and animations).
  const own = stuckImage(50);
  const animations = [{ playState: "running", effect: { target: "behind", getComputedTiming: () => ({ endTime: 300 }) } }, { playState: "running", effect: { target: own, getComputedTiming: () => ({ endTime: 300 }) } }];
  const doc = { getElementsByTagName: () => ({ length: 100 }), images: [inView], getAnimations: () => animations };
  const menu = { ...surfaceRoot([]), ownerDocument: doc };
  assert.deepEqual({ ...tour.domSample([doc], true, [menu]) }, { reached: true, pendingImages: 0, animations: 0, nodes: 5 });
  const busy = { ...surfaceRoot([own]), ownerDocument: doc };
  assert.deepEqual(JSON.parse(JSON.stringify({ ...tour.domSample([doc], true, [busy]) })), { reached: true, pendingImages: 1, animations: 1, nodes: 5, running: ["animation"] });
  // No surface on screen: every document counts, as before.
  assert.equal(tour.domSample([doc], true, []).pendingImages, 1);
});

test("settle: a timeout with images as the only thing missing on an arrived, quiet page says so", () => {
  const options = { timeoutMs: 1000, quietMs: 100, minMs: 0, pollMs: 100 };
  const only = tour.createSettle(options, 0);
  only.push({ reached: true, pendingImages: 2, animations: 0, nodes: 5 }, 0);
  assert.deepEqual({ ...only.push({ reached: true, pendingImages: 2, animations: 0, nodes: 5 }, 1000) }, { state: "timeout", waitedMs: 1000, reason: "timeout: 2 image(s) still loading", imagesOnly: true });
  for (const [sample, why] of [
    [{ reached: false, pendingImages: 2, animations: 0, nodes: 5 }, "not reached"],
    [{ reached: true, pendingImages: 2, animations: 1, nodes: 5 }, "an animation too"],
  ]) {
    const judge = tour.createSettle(options, 0);
    judge.push(sample, 0);
    assert.equal(judge.push(sample, 1000).imagesOnly, false, why);
  }
  // Still changing as well: not images only.
  const moving = tour.createSettle(options, 0);
  let verdict;
  for (let t = 0, n = 0; t <= 1000; t += 100) verdict = moving.push({ reached: true, pendingImages: 1, animations: 0, nodes: n++ }, t);
  assert.equal(verdict.imagesOnly, false);
});

test("restore: back to Big Picture's own starting route, else Home", () => {
  assert.equal(tour.restoreRoute("/library/app/2161700"), "/library/app/2161700");
  assert.equal(tour.restoreRoute("/media"), "/media");
  for (const route of ["", "/steamweb", "/externalweb/x", "https://store.steampowered.com/", "/library?x=1"]) assert.equal(tour.restoreRoute(route), "/library/home", route);
});

// ---- A whole run against a fake Steam ----
// An image that never finishes loading, `top` px from the top of a 1920 x 1080 window.
function stuckImage(top = 100) {
  return { complete: false, ownerDocument: { defaultView: { innerWidth: 1920, innerHeight: 1080 } },
    getBoundingClientRect: () => ({ top, left: 0, width: 200, height: 300, bottom: top + 300, right: 200 }) };
}
// A surface's root element: `images` inside it, a few elements.
function surfaceRoot(images = []) {
  return { getElementsByTagName: tag => (tag === "img" ? images : { length: 5 }), contains: node => images.includes(node), ownerDocument: null };
}
// homeModelAt: Home's tab model exists only from that time on (Core Home records it when its tab row renders).
// qamKnown: the Quick Access tab ids Steam can open (others leave the open tab as it was). qamRail: the rail's ids.
// toastAt / toastFor: the toast shows that long after it is sent, for that long.
// 3.4.3: offRail: Quick Access tab ids not on Core's trimmed rail (Skipped); the Consoles page's tabs are Recents and Club;
// the Core Dashboard opens at a section through Core's opener.
function fakeSteam({ brokenRoutes = [], cancelAfter = Infinity, noRail = false, behind = [], surfaces = false, qamImages = [], homeModelAt = 0, qamKnown, qamRail, toastAt = 0, toastFor = Infinity, offRail = [], noDashboard = false, noCoreSettings = false } = {}) {
  let now = 0;
  const state = { route: "/library/app/440", side: 0, qam: undefined, home: "home", decky: "Awesome Mix", power: false, toast: false, look: false, cancelled: false };
  const events = [];
  const pages = [];
  const tabSets = {
    home: [{ label: "Favorites" }, { label: "Achievements" }],
    consoles: [{ label: "Recents" }, { label: "Club" }],
    library: [{ label: "All Games" }, { label: "Installed" }, { label: "Collections" }, { label: "PlayStation 2" }, { label: "Play Next" }],
    game: [{ label: "Activity" }, { label: "Your Stuff" }, { label: "Game Info" }],
    qam: (qamRail ?? [0, 3, 0x50484B, 999]).map(id => ({ label: id === 3 ? "Friends" : id === 999 ? "Decky" : "", id })),
  };
  const active = { home: "Favorites", consoles: "Recents", library: "All Games", game: "Activity" };
  // Steam's tab models: the setter Steam's own tab row calls. No element is ever clicked.
  const tabModel = scope => {
    if (scope === "qam") return noRail || state.side !== 2 ? undefined
      : { tabs: tabSets.qam.map(tab => ({ id: String(tab.id), title: tab.label })), active: () => String(state.qam), show: id => { state.qam = Number(id); } };
    if (scope === "home" && now < homeModelAt) return undefined;
    const set = scope === "home" && state.home === "consoles" ? "consoles" : scope;
    return { tabs: tabSets[set].map(tab => ({ id: tab.label, title: tab.label })), active: () => active[set], show: id => { active[set] = id; events.push(`show ${scope}:${id}`); } };
  };
  const look = { open: () => state.look, set: open => { state.look = open; events.push(`look ${open}`); } };
  Object.defineProperty(state, "toast", { get: () => state.toastSent !== undefined && now >= state.toastSent + toastAt && now < state.toastSent + toastAt + toastFor });
  const searchField = { ...element({ tag: "input" }), focus() { searchField.ownerDocument.activeElement = searchField; events.push("search focus"); }, blur() { searchField.ownerDocument.activeElement = null; events.push("search blur"); }, ownerDocument: { activeElement: null } };
  const steps = [];
  const deps = {
    now: () => now,
    wait: async ms => { now += ms; },
    backend: {
      start: async () => ({ ok: true, run: "ui-tour-3.3.16-20261202-101500", version: "3.3.16", folder: "C:/diag/ui-tour-3.3.16-20261202-101500" }),
      page: async (run, index, key, title, route, snapshot, failure, warning, skipped) => { pages.push({ index, key, title, route, snapshot, failure, warning: warning ?? null, skipped: skipped ?? null }); events.push(`page ${key}`); if (pages.length >= cancelAfter) state.cancelled = true; return { ok: true }; },
      step: async (run, index, key, title) => { steps.push({ index, key, title }); events.push(`step ${index} ${key}`); },
      finish: async (run, cancelled) => { events.push(`finish ${cancelled}`); return { ok: true, run, cancelled, counts: { unchanged: 0, changed: 0, new: pages.length, failed: 0 }, pages: [] }; },
    },
    steam: {
      route: () => state.route,
      // 3.4.17 (G8): the retired Dashboard's route redirects to Steam Settings > Core.
      navigate: route => { events.push(`navigate ${route}`); if (brokenRoutes.includes(route)) return; if (route === "/playhub-dashboard") { state.coreSettings = "voice"; state.route = "/settings/core-voice"; return; } state.route = route; },
      steamWeb: url => { events.push(`web ${url}`); state.route = "/steamweb"; },
      sideMenu: () => state.side,
      qamTab: () => state.qam,
      openSteamMenu: () => { state.side = 1; },
      openPowerMenu: () => { state.power = true; },
      openQam: tab => { state.side = 2; if (tab !== undefined && (!qamKnown || qamKnown.includes(tab))) state.qam = tab; },
      closeMenus: () => { state.side = 0; },
      escape: () => { state.power = false; events.push("escape"); },
      homePage: () => state.home,
      setHomePage: page => { state.home = page; events.push(`home ${page}`); },
      homeTabs: page => page === "consoles" ? [{ key: "recents", title: "Recents", id: "Recents" }, { key: "club", title: "Club", id: "Club" }] : [{ key: "favorites", title: "Favorites" }],
      qamTabShown: id => !offRail.includes(id),
      ...(noDashboard ? {} : {
        // 3.4.17 (G8): Quick Access > Core's Usage pane (the retired Dashboard's Usage).
        openQuickPane: pane => { state.pane = pane; events.push(`pane ${pane}`); },
        // 3.5.4: a game runs, so the game pane (Core game settings) is captured.
        runningGame: () => 1091500,
      }),
      ...(noCoreSettings ? {} : {
        openCoreSettings: category => { state.coreSettings = category ?? "voice"; state.route = `/settings/core-${state.coreSettings}`; events.push(`core settings ${category ?? "-"}`); },
      }),
      deckyPlugins: () => ["Awesome Mix", "The Collector"],
      deckyActive: () => state.decky,
      openDeckyPlugin: name => { state.decky = name; },
      closeDeckyPlugin: () => { state.decky = undefined; },
      steamGame: () => 2161700,
      romGame: () => 2656731421,
      toast: body => { state.toastSent = now; events.push(`toast ${body}`); },
    },
    dom: {
      // `behind`: images of Big Picture's own page (Home's artwork), there whatever menu is open over it.
      docs: () => [{ getElementsByTagName: () => ({ length: 100 }), images: behind, getAnimations: () => [] }],
      surface: surfaces ? kind => {
        if (kind === "menu") return state.side === 1 ? [surfaceRoot()] : [];
        if (kind === "context") return state.power ? [surfaceRoot()] : [];
        if (kind === "qam") return state.side === 2 ? [surfaceRoot(qamImages)] : [];
        if (kind === "toast") return state.toast ? [surfaceRoot()] : [];
        return [];
      } : undefined,
      tabModel,
      visible: targets => (targets.includes("context") && state.power) || (targets.includes("toast") && state.toast),
      look: () => (state.side === 2 && state.qam === 0x50484B ? look : undefined),
      quickPaneShows: pane => state.side === 2 && state.pane === pane,
      coreSettingsShows: category => /^\/settings/.test(state.route) && (!category || state.coreSettings === category),
      searchInput: () => (state.route === "/search" ? searchField : undefined),
    },
    capture: reason => JSON.stringify({ kind: "core-ui-snapshot", reason }),
    overlay: { progress: () => {}, hide: async () => { events.push("hide"); }, show: () => { events.push("show"); } },
    cancelled: () => state.cancelled,
    words: { toast: "Test toast", steamGame: "Steam game page", romGame: "ROM game page" },
  };
  return { deps, state, events, pages, look, steps };
}

test("a whole run: every group in order, tabs switched through their models, the start page restored", async () => {
  const { deps, state, events, pages } = fakeSteam();
  const summary = await tour.runTour(deps);
  assert.equal(summary.ok, true);
  const keys = pages.map(page => page.key);
  assert.deepEqual(keys, [
    "home", "home-favorites", "home-achievements", "home-consoles", "consoles-recents", "consoles-club",
    "library", "library-all-games", "library-installed", "library-collections", "library-playstation-2", "library-play-next", "library-tabs-toggle",
    "game-steam", "game-steam-activity", "game-steam-your-stuff", "game-steam-game-info",
    // 3.4.23 (AC14): the Steam game's Controller settings and Community Layouts pages.
    "game-steam-controller", "game-steam-layouts",
    "game-rom", "game-rom-activity", "game-rom-your-stuff", "game-rom-game-info",
    // 3.4.19 (W19): the parity step after both game pages (recorded, never captured).
    "game-parity",
    "media", "media-steam-menu", "downloads", "settings", ...tour.CORE_SETTINGS_TOUR.map(tour.coreSettingsKey),
    // 3.4.23 (AC6): Steam's own Settings pages, then the sidebar sync (recorded, never captured).
    ...tour.STEAM_SETTINGS_TOUR.map(tour.steamSettingsKey), tour.SETTINGS_SYNC_KEY, "search", "search-focused", "plugin-mix-home", "plugin-mix-now-playing", "plugin-collector-console", "store-front", "store-app", "steam-menu", "power-menu",
    "qam-notifications", "qam-friends", "qam-core", tour.QAM_USAGE_KEY, tour.QAM_PLAYERS_KEY, tour.QAM_SEARCH_KEY, tour.QAM_GAME_SETTINGS_KEY, "qam-decky-awesome-mix", "qam-decky-the-collector",
    tour.DASHBOARD_REDIRECT_KEY, "toast"]);
  // 3.4.19 (W3): the retired Plugins tab is no step of its own; its plugins' panels still are.
  assert.ok(!keys.includes("qam-decky"));
  assert.deepEqual([tour.DASHBOARD_REDIRECT_KEY], [...tour.FALLBACK_PAGES.dashboard], "the retired Dashboard: only its redirect");
  // Numbered in order, from 1.
  assert.deepEqual(pages.map(page => page.index), keys.map((_, i) => i + 1));
  // A tab is switched through Steam's own setter, whatever its name ("Play Next" is a collection, not a button).
  assert.equal(pages.find(page => page.key === "library-play-next").failure, null);
  // Favorites is already the active tab: not switched again.
  assert.deepEqual(events.filter(e => e.startsWith("show home:")), ["show home:Achievements", "show home:Club"]);
  assert.ok(!events.some(e => e.startsWith("click")), "nothing is ever clicked");
  // Each step is recorded with the backend before it runs, numbered like its page.
  for (let i = 0; i < events.length; i++) if (events[i].startsWith("page ")) {
    const key = events[i].slice(5);
    const recorded = events.slice(0, i).reverse().find(e => e.startsWith("step "));
    assert.ok(recorded.endsWith(` ${key}`) || recorded.includes(" step-"), `${key} recorded first (${recorded})`);
  }
  assert.ok(events.indexOf("step 6 consoles-club") < events.indexOf("show home:Club"), "the Club step is on disk before the tab switches");
  // 3.4.3: the Consoles page's tabs are visited on the Consoles page. 3.4.17 (G8): Usage through Core's own pane request,
  // the old Dashboard route by its URL (it lands in Steam Settings > Core).
  assert.ok(events.indexOf("home consoles") < events.indexOf("show home:Club"));
  assert.ok(events.includes("pane usage") && events.includes("navigate /playhub-dashboard"));
  assert.ok(events.includes("core settings voice") && events.includes("core settings controller"), "Steam Settings > Core's pages through Core's opener");
  // Every capture happened with the progress panel hidden and shown again after.
  for (let i = 0; i < events.length; i++) if (events[i].startsWith("page ")) { assert.equal(events[i - 1], "hide", events[i]); assert.equal(events[i + 1], "show", events[i]); }
  // The store: allowlisted pages only.
  assert.deepEqual(events.filter(e => e.startsWith("web ")), ["web https://store.steampowered.com/", "web https://store.steampowered.com/app/2161700/"]);
  // 3.4.3: Quick Access > Core is the Quick panel: no Look section to open. The search field focused then blurred; the
  // power menu escaped.
  assert.deepEqual(events.filter(e => e.startsWith("look")), []);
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

test("3.3.18 TV: artwork behind a menu no longer fails it; an arrived page with images still loading is noted, not Failed", async () => {
  // Before: every image of the page behind counted for every menu and Quick Access tab, and any image still loading at
  // the timeout made the page Failed.
  const before = fakeSteam({ behind: [stuckImage(100)] });
  delete before.deps.dom.surface;
  await tour.runTour(before.deps);
  for (const key of ["steam-menu", "power-menu", "qam-core", "qam-decky-the-collector"]) {
    const page = before.pages.find(item => item.key === key);
    assert.equal(page.failure, null, key);
    // 3.5.6 (item 5c): captured IMAGE_GRACE_MS after the page went quiet instead of at the timeout, with the same note.
    assert.match(page.warning, /^1 image\(s\) still loading, not waited for$/, key);
  }
  // With the surface known, the menus settle on their own content: no failure, no note.
  const { deps, pages } = fakeSteam({ behind: [stuckImage(100)], surfaces: true, brokenRoutes: ["/media"] });
  await tour.runTour(deps);
  for (const key of ["steam-menu", "power-menu", "qam-notifications", "qam-friends", "qam-core", "qam-decky-awesome-mix", "toast"]) {
    const page = pages.find(item => item.key === key);
    assert.deepEqual([page.failure, page.warning], [null, null], key);
  }
  // A page of Big Picture's own (Home) with the stuck image in view: arrived, captured, noted.
  const home = pages.find(item => item.key === "home");
  assert.equal(home.failure, null);
  assert.ok(home.snapshot, "captured");
  assert.match(home.warning, /^1 image\(s\) still loading, not waited for/);
  // A real failure still fails: a page never reached.
  assert.deepEqual([pages.find(item => item.key === "media").failure, pages.find(item => item.key === "media").warning], ["timeout: page not reached", null]);
  // Images of the open surface itself still count.
  const own = fakeSteam({ surfaces: true, qamImages: [stuckImage(10)] });
  await tour.runTour(own.deps);
  assert.match(own.pages.find(item => item.key === "qam-friends").warning, /^1 image\(s\) still loading, not waited for/);
  // Below the fold (lazy artwork never started): nothing to wait for at all.
  const lazy = fakeSteam({ behind: [stuckImage(2400)] });
  await tour.runTour(lazy.deps);
  // 3.4.19 (W19): the fake pages carry no game geometry, so the parity step says what it could not measure.
  // 3.4.23 (AC6): the fake has no Settings sidebar to drive, so the sync step says it was unavailable.
  const quiet = lazy.pages.filter(page => page.key !== "game-parity" && page.key !== tour.SETTINGS_SYNC_KEY);
  assert.equal(lazy.pages.find(page => page.key === tour.SETTINGS_SYNC_KEY).warning, "settings sync: unavailable");
  assert.ok(quiet.every(page => page.failure === null && page.warning === null), JSON.stringify(quiet.filter(page => page.failure || page.warning).map(page => page.key)));
  assert.match(lazy.pages.find(page => page.key === "game-parity").warning, /^parity: not measured: tab row \(Steam: not read, ROM: not read\), Play \(Steam: not read, ROM: not read\)$/);
});

test("3.3.18 TV: Home's tab model recorded after the route; Club and the other Home tabs are found, not failed", async () => {
  // 3.4.3: Club is the Consoles page's second tab.
  const homeTabs = page => page === "consoles" ? [{ key: "recents", title: "Recents", id: "Recents" }, { key: "club", title: "Club", id: "Club" }]
    : [{ key: "favorites", title: "Favorites", id: "Favorites" }, { key: "achievements", title: "Achievements", id: "Achievements" }];
  const homePages = pages => pages.filter(page => /^(home-(favorites|achievements)|consoles-club)$/.test(page.key)).map(page => [page.key, page.failure]);
  // The model comes 1.5 s after Home: waited for, every tab visited through it.
  const late = fakeSteam({ homeModelAt: 1500 });
  late.deps.steam.homeTabs = homeTabs;
  await tour.runTour(late.deps);
  assert.deepEqual(homePages(late.pages), [["home-favorites", null], ["home-achievements", null], ["consoles-club", null]]);
  // Later than the wait: planned from Core's list of Home's tabs (with their ids), each found again at its own step.
  const later = fakeSteam({ homeModelAt: tour.HOME_TABS_WAIT_MS + 1000 });
  later.deps.steam.homeTabs = homeTabs;
  await tour.runTour(later.deps);
  assert.deepEqual(homePages(later.pages), [["home-favorites", null], ["home-achievements", null], ["consoles-club", null]]);
  assert.ok(later.events.includes("show home:Club"));
  // Never there: each expected tab is still Failed (a real failure stays one), and nothing is switched.
  const never = fakeSteam({ homeModelAt: Infinity });
  never.deps.steam.homeTabs = homeTabs;
  await tour.runTour(never.deps);
  assert.deepEqual(homePages(never.pages), [["home-favorites", "tab not found on screen"], ["home-achievements", "tab not found on screen"], ["consoles-club", "tab not found on screen"]]);
  assert.ok(!never.events.some(e => e.startsWith("show home:")));
  // planTabs keeps a fallback entry's id.
  assert.deepEqual(tour.planTabs("home", [], [{ key: "home-club", title: "Club", id: "club" }]).map(tab => [tab.key, tab.id, tab.missing]), [["home-club", "club", true]]);
});

test("3.3.18 TV: Jarvis's Quick Access tab is opened by the id it carries now", async () => {
  // Through the Shortcuts bridge Core's and Jarvis's tabs carry the ids Shortcuts gave them; Steam cannot open 0x4A5256.
  const bridged = { core: 0x7001, jarvis: 0x7002 };
  const known = [0, 3, 4, 5, 6, 7, 999, bridged.core, bridged.jarvis];
  // Before: the fixed id, never reached.
  const before = fakeSteam({ noRail: true, qamKnown: known });
  await tour.runTour(before.deps);
  assert.equal(before.pages.find(page => page.key === "qam-jarvis").failure, "timeout: page not reached");
  // Now: the ids from Decky's tabs hook, with no rail read and with one.
  const fallback = fakeSteam({ noRail: true, qamKnown: known });
  fallback.deps.steam.ownQamTabs = () => bridged;
  fallback.deps.dom.look = () => (fallback.state.side === 2 && fallback.state.qam === bridged.core ? fallback.look : undefined);
  await tour.runTour(fallback.deps);
  for (const key of ["qam-core", "qam-jarvis"]) assert.equal(fallback.pages.find(page => page.key === key)?.failure, null, key);
  const rail = fakeSteam({ qamKnown: known, qamRail: [0, 3, bridged.core, bridged.jarvis, 999] });
  rail.deps.steam.ownQamTabs = () => bridged;
  rail.deps.dom.look = () => (rail.state.side === 2 && rail.state.qam === bridged.core ? rail.look : undefined);
  await tour.runTour(rail.deps);
  const qam = rail.pages.filter(page => page.key.startsWith("qam-")).map(page => [page.key, page.failure]);
  assert.deepEqual(qam.slice(0, 8), [["qam-notifications", null], ["qam-friends", null], ["qam-core", null], ["qam-core-usage", null], ["qam-core-players", null], ["qam-core-search", null], ["qam-core-game-settings", null], ["qam-jarvis", null]]);
  // Without the bridge Core's own ids stand.
  const plain = fakeSteam({ qamRail: [0, 0x50484B, 0x4A5256] });
  plain.deps.steam.ownQamTabs = () => ({});
  await tour.runTour(plain.deps);
  assert.deepEqual(plain.pages.filter(page => page.key.startsWith("qam-")).map(page => [page.key, page.failure]),
    [["qam-notifications", null], ["qam-core", null], ["qam-core-usage", null], ["qam-core-players", null], ["qam-core-search", null], ["qam-core-game-settings", null], ["qam-jarvis", null]]);
});

// ---- 3.4.3 (the 3.4.2 TV tour) ----

test("3.4.3: Quick Access tabs not on Core's rail are Skipped, never saved as another page", async () => {
  const { deps, pages } = fakeSteam({ qamRail: [0, 1, 3, 4, 0x50484B, 999], offRail: [1, 3, 4] });
  await tour.runTour(deps);
  const page = pages.find(item => item.key === "qam-remote-play-together");
  assert.deepEqual([page.skipped, page.failure, page.snapshot], ["not on the rail", null, ""]);
  // 3.4.27 (AS9): Friends and Settings are off the rail by design: no step at all.
  for (const key of ["qam-friends", "qam-settings"]) assert.equal(pages.find(item => item.key === key), undefined, key);
  assert.equal(pages.find(item => item.key === "qam-core").skipped, null);
  // On the rail but landing on another tab's page (3.4.2: the Jarvis page): never reached, nothing captured.
  const wrong = fakeSteam({ qamRail: [0, 5, 0x50484B, 999] });
  wrong.deps.dom.qamPageIs = id => id !== 5;
  await tour.runTour(wrong.deps);
  const performance = wrong.pages.find(item => item.key === "qam-performance");
  assert.deepEqual([performance.failure, performance.snapshot], ["timeout: page not reached", ""]);
});

test("3.4.3: the ROM page's tabs are waited for once its screen two is revealed, else looked for by the Steam game's", async () => {
  const { deps, pages, state } = fakeSteam();
  const tabModel = deps.dom.tabModel;
  let revealed = false;
  deps.dom.revealTabs = scope => { if (scope === "game") revealed = true; };
  deps.dom.tabsInView = () => true;
  deps.dom.tabModel = scope => (scope === "game" && state.route === "/library/app/2656731421" && !revealed ? undefined : tabModel(scope));
  deps.steam.navigate = (route => { const go = deps.steam.navigate; return value => { if (value.startsWith("/library/app/")) revealed = false; go(value); }; })(deps.steam.navigate);
  await tour.runTour(deps);
  for (const key of ["game-rom-activity", "game-rom-your-stuff", "game-rom-game-info"]) assert.equal(pages.find(item => item.key === key)?.failure, null, key);
  assert.deepEqual([...tour.GAME_TAB_FALLBACK], ["Activity", "Your stuff", "Community", "Game info"]);
});

test("3.4.3: Home's and the Consoles page's tabs are captured on screen two", async () => {
  const { deps, events } = fakeSteam();
  let shown = false;
  deps.dom.revealTabs = scope => { events.push(`reveal ${scope}`); shown = true; };
  deps.dom.tabsInView = () => shown;
  await tour.runTour(deps);
  const reveal = events.indexOf("reveal home"), achievements = events.indexOf("page home-achievements");
  assert.ok(reveal >= 0 && reveal < achievements, "screen two brought into view before the tab's capture");
});

test("3.4.3: Media and Downloads are captured once their content (or empty state) is drawn", async () => {
  const { deps, pages } = fakeSteam();
  const at = { media: 3000, downloads: 2500 };
  const page = deps.backend.page;
  const when = {};
  deps.backend.page = async (...args) => { when[args[2]] = deps.now(); return page(...args); };
  let mediaFrom, downloadsFrom;
  const navigate = deps.steam.navigate;
  deps.steam.navigate = route => { if (route === "/media") mediaFrom = deps.now(); if (route === "/library/downloads") downloadsFrom = deps.now(); navigate(route); };
  deps.dom.pageReady = name => deps.now() - (name === "media" ? mediaFrom : downloadsFrom) >= at[name];
  await tour.runTour(deps);
  assert.equal(pages.find(item => item.key === "media").failure, null);
  assert.ok(when.media - mediaFrom >= at.media);
  assert.ok(when.downloads - downloadsFrom >= at.downloads);
});

// 3.4.17 (G8): the Dashboard is retired. Usage is captured as Quick Access > Core's pane (through Core's own request),
// and the old route is checked to land in Steam Settings > Core.
test("3.4.17: Usage as Quick Access's pane and the old Dashboard route's redirect are captured", async () => {
  const { deps, pages, events } = fakeSteam();
  await tour.runTour(deps);
  for (const key of [tour.QAM_USAGE_KEY, tour.DASHBOARD_REDIRECT_KEY]) assert.equal(pages.find(item => item.key === key)?.failure, null, key);
  assert.ok(!events.some(e => e.startsWith("click")));
  assert.ok(events.indexOf("pane usage") > -1 && events.indexOf("pane main") > events.indexOf("pane usage"), "back to the main panel after");
  const none = fakeSteam({ noDashboard: true });
  await tour.runTour(none.deps);
  assert.equal(none.pages.find(item => item.key === tour.QAM_USAGE_KEY).failure, "unavailable");
});

// 3.4.16 (tour 3.4.15 T1: steps 56-63 "timeout: page not reached"): the Dashboard's Settings pages are gone; the tour
// visits Steam Settings > Core and each of its pages, and the Dashboard's Settings entry is checked to land there (G4).
test("3.4.16: Steam Settings > Core's pages replace the removed Dashboard Settings steps", async () => {
  const { deps, pages, events } = fakeSteam();
  await tour.runTour(deps);
  assert.ok(!pages.some(item => /^dashboard-settings-/.test(item.key)), "no removed Dashboard Settings page is visited");
  for (const key of tour.CORE_SETTINGS_TOUR.map(tour.coreSettingsKey)) assert.equal(pages.find(item => item.key === key)?.failure, null, key);
  assert.equal(pages.find(item => item.key === "dashboard-redirect")?.failure, null, "the old Dashboard route lands in Steam Settings > Core");
  assert.deepEqual([...tour.FALLBACK_PAGES.settings], ["settings", ...tour.CORE_SETTINGS_TOUR.map(tour.coreSettingsKey), ...tour.STEAM_SETTINGS_TOUR.map(tour.steamSettingsKey), tour.SETTINGS_SYNC_KEY]);
  // Every page of Core's group and every merged category (coreSettingsMergeModel.ts) is in the list.
  const model = readFileSync(new URL("../src/coreSettingsMergeModel.ts", import.meta.url), "utf8");
  const group = JSON.parse(model.match(/export const CORE_GROUP: readonly string\[\] = (\[[^\]]*\])/)[1]);
  for (const id of [...group, "sound", "display", "controller", "notifications"]) assert.ok(tour.CORE_SETTINGS_TOUR.includes(id), id);
  assert.ok(events.indexOf("core settings voice") > events.indexOf("navigate /settings"));
  const none = fakeSteam({ noCoreSettings: true });
  await tour.runTour(none.deps);
  assert.equal(none.pages.find(item => item.key === "settings-core-voice").failure, "unavailable");
});

test("the toast: found once its window is scanned, captured within the few seconds it shows", async () => {
  // Seen a second after it is sent (the tour rescans Steam's BrowserViews every second), on screen for three.
  const { deps, pages } = fakeSteam({ surfaces: true, toastAt: 1000, toastFor: 3000 });
  await tour.runTour(deps);
  assert.deepEqual([pages.at(-1).key, pages.at(-1).failure], ["toast", null]);
  // 3.4.2: never seen is a warning on a captured page, not a failure (the tour cannot tell a missing toast from one drawn
  // where it cannot look).
  const gone = fakeSteam({ toastAt: Infinity });
  await tour.runTour(gone.deps);
  assert.deepEqual([gone.pages.at(-1).key, gone.pages.at(-1).failure, gone.pages.at(-1).warning], ["toast", null, "toast not observable"]);
  assert.notEqual(gone.pages.at(-1).snapshot, "", "the screen is still captured");
});

// 3.4.9 (N5, 3.4.8 tour 68 showed Home and "not observable"): Core's notifications draw the toast in Core's own window,
// which no document holds but the whole-screen capture shows. The page is captured shortly after the toast is sent,
// well inside its shortest time on screen (2 s), never after the 6 s wait for a Steam card.
test("3.4.9: a toast Core draws itself is captured by time, inside its time on screen, with no warning", async () => {
  const { deps, state, pages } = fakeSteam({ toastAt: Infinity });
  deps.dom.toastDrawnByCore = () => true;
  let capturedAt = -1;
  const capture = deps.capture;
  deps.capture = reason => { if (/toast/.test(reason)) capturedAt = deps.now(); return capture(reason); };
  await tour.runTour(deps);
  const page = pages.at(-1);
  assert.deepEqual([page.key, page.failure, page.warning], ["toast", null, null]);
  const after = capturedAt - state.toastSent;
  assert.ok(after >= tour.CORE_TOAST_CAPTURE_MS && after < 2000, `captured ${after} ms after the toast was sent`);
  // Settings > Notifications is a page too (3.4.16: in Steam Settings > Core, where every Settings category now lives).
  assert.ok(pages.some(item => item.key === "settings-core-notifications"));
  const sections = readFileSync(new URL("../src/dashboardSections.ts", import.meta.url), "utf8");
  const categories = JSON.parse(sections.match(/export const SETTINGS_CATEGORIES = (\[[^\]]*\])/)[1]);
  for (const category of categories) assert.ok(tour.CORE_SETTINGS_TOUR.includes(category), `every Settings category is visited (${category})`);
  assert.match(readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8"), /toastDrawnByCore: coreDrawsToasts,/);
});

test("3.4.1 TV: the toast hidden by a notifications plugin is 'not observable', a warning (why it says), never a failure", async () => {
  // Steam's card carries the toast at opacity 0 (Playhub Notifications draws its own): the card is there, not shown.
  const hidden = fakeSteam({ toastAt: Infinity });
  const asked = [];
  hidden.deps.dom.toastState = text => { asked.push(text); return "hidden"; };
  await tour.runTour(hidden.deps);
  const page = hidden.pages.at(-1);
  assert.equal(page.failure, null);
  assert.match(page.warning, /^toast not observable: Steam's pop-up is hidden/);
  assert.deepEqual(asked, ["Test toast"], "asked once, about the tour's own toast");
  assert.equal(tour.toastNotObservable("absent"), "toast not observable: no pop-up window Core can read shows it");
  // A toast that is seen (Steam's own, or the replacement drawing its text) stays a normal page.
  const shown = fakeSteam({ surfaces: true, toastAt: 500, toastFor: 4000 });
  shown.deps.dom.toastState = () => "hidden";
  await tour.runTour(shown.deps);
  assert.deepEqual([shown.pages.at(-1).failure, shown.pages.at(-1).warning], [null, null]);
  // Every other page that never arrives is still Failed.
  const broken = fakeSteam({ brokenRoutes: ["/media"], toastAt: Infinity });
  await tour.runTour(broken.deps);
  assert.equal(broken.pages.find(item => item.key === "media").failure, "timeout: page not reached");
});

test("3.4.1 TV: a toast drawn by another plugin counts once its text is on screen; Quick Access's history never does", () => {
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(wiring, /return toastCards\(want\)\.some\(onScreen\) \|\| replacementToasts\(want\)\.some\(onScreen\);/);
  assert.match(wiring, /const history = \[\.\.\.selectors\("notificationRow"\), \.\.\.selectors\("qamMenu"\)\];/);
  assert.match(wiring, /return want && toastCards\(want\)\.length > 0 \? "hidden" : "absent";/);
  assert.match(wiring, /\n        toastState,\n/);
});

test("3.4.1 TV: Quick Access pages are titled by the tab's name, never its lower-case id", async () => {
  const { deps, pages } = fakeSteam({ qamRail: [0, 0x50484B, 0x4A5256, 999] });
  await tour.runTour(deps);
  const titles = pages.filter(page => /^qam-(notifications|core|jarvis|decky)$/.test(page.key)).map(page => page.title);
  assert.deepEqual(titles, ["Quick Access: Notifications", "Quick Access: Core", "Quick Access: Jarvis"], "3.4.19 (W3): no step for the retired Plugins tab");
  // No rail read: the fixed list is titled the same way.
  const fixed = fakeSteam({ noRail: true });
  await tour.runTour(fixed.deps);
  assert.equal(fixed.pages.find(page => page.key === "qam-core").title, "Quick Access: Core");
  // 3.4.27 (AS9): the fixed list no longer holds the tabs that are off the rail by design.
  assert.equal(fixed.pages.find(page => page.key === "qam-friends"), undefined);
  // A label Steam gives is kept; a label that is only the id is not.
  assert.equal(tour.qamTabLabel("core"), "Core");
  assert.equal(tour.qamTabLabel("jarvis", { jarvis: "Jarvis" }), "Jarvis");
  assert.equal(tour.qamTabLabel("remote-play-together"), "Remote Play Together");
  assert.equal(tour.qamTabLabel(undefined), "");
  const labelled = fakeSteam({ qamRail: [3] });
  await tour.runTour(labelled.deps);
  assert.equal(labelled.pages.find(page => page.key === "qam-friends").title, "Quick Access: Friends");
});

test("3.4.1 TV: the results window's two buttons are one column, navigated as one, and B closes it", () => {
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(wiring, /\.core-tour \.core-tour-actions\{display:flex;flex-direction:column;/);
  assert.match(wiring, /<Focusable className="core-tour-actions" flow-children="column" onCancelButton=\{done\}>/);
  assert.match(wiring, /<Focusable className="core-tour-list" flow-children="column" onCancelButton=\{done\}>/);
  assert.match(wiring, /<ModalRoot closeModal=\{done\} onCancel=\{done\}/);
  assert.match(wiring, /const done = \(\) => \{ if \(closeModal\) closeModal\(\); else close\?\.\(\); \};/);
  assert.match(wiring, /handle = showModal\(<TourResults summary=\{summary\} text=\{text\} close=\{close\} \/>\);/);
  assert.ok(!/flow-children="row"/.test(wiring.slice(wiring.indexOf("function TourResults"))), "no sideways flow left in the results window");
});

test("3.4.2: after Core updated itself, one notification offers the UI Tour (once per version, in Core's 12 languages)", async () => {
  const prompt = load("coreUpdatePrompt.ts");
  const run = async (answer, busy = false) => {
    const seen = { notes: [], started: 0, scheduled: undefined };
    const stop = prompt.installCoreUpdatePrompt({
      ask: async () => answer, busy: () => busy, locale: () => "en",
      notify: (body, onClick) => seen.notes.push({ body, onClick }),
      startTour: () => { seen.started++; },
      schedule: (callback, ms) => { seen.scheduled = ms; seen.callback = callback; return 1; }, cancel: () => {},
    });
    await seen.callback();
    seen.stop = stop;
    return seen;
  };
  const offered = await run({ prompt: true, version: "3.4.2" });
  assert.equal(offered.scheduled, prompt.UPDATE_PROMPT_DELAY_MS);
  assert.deepEqual(offered.notes.map(note => note.body), ["Core updated to 3.4.2. Run the UI Tour?"]);
  offered.notes[0].onClick();
  assert.equal(offered.started, 1, "its action starts the tour");
  assert.equal((await run({ prompt: false, version: "3.4.2" })).notes.length, 0, "not offered twice (the backend keeps the version)");
  assert.equal((await run({ prompt: true, version: "3.4.2" }, true)).notes.length, 0, "not while a tour runs or waits to resume");
  assert.equal((await run({ prompt: true, version: "<b>" })).notes.length, 0, "only a version is ever shown");
  assert.equal((await run(undefined)).notes.length, 0);
  assert.equal(prompt.coreUpdatePromptLanguages.length, 12);
  for (const language of prompt.coreUpdatePromptLanguages) {
    const body = prompt.coreUpdatePromptBody(language, "3.4.2");
    assert.ok(body.includes("3.4.2") && body.includes("UI Tour") && !/playhub/i.test(body), language);
  }
  assert.equal(prompt.coreUpdatePromptBody("it-IT", "3.4.2"), "Core è stato aggiornato alla 3.4.2. Avviare l'UI Tour?");
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8");
  assert.match(wiring, /ask: \(\) => call<\[\], any>\("ui_tour_update_prompt"\)/);
  assert.match(wiring, /busy: \(\) => running \|\| pendingTour !== undefined/);
  const index = readFileSync(new URL("../src/index.tsx", import.meta.url), "utf8");
  assert.match(index, /installUiTourRecovery\(\(\) => currentLocale\)/);
  assert.match(wiring, /stopPrompt = installUiTourUpdatePrompt\(getLocale\);/);
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def ui_tour_update_prompt\(self\):/);
});

test("wiring: surfaces, the rail and toasts are looked for in Steam's BrowserView documents too", () => {
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(wiring, /const tourPopups = popupDocuments\(undefined, undefined, undefined, 1000\);/);
  assert.match(wiring, /const lookupDocs = \(\) => \{ try \{ return steamUiDocuments\(window, \(DFL as any\)\.Router, tourPopups\);/);
  assert.match(wiring, /function first\(list: string\[\], within\?: any\[\]\): any \{\n  for \(const doc of within \?\? lookupDocs\(\)\)/);
  assert.match(wiring, /function surface\(kind: SurfaceKind\): any\[\] \{[\s\S]*?for \(const doc of lookupDocs\(\)\)/);
  // Every button is swallowed in those windows as well (Quick Access is one).
  assert.match(wiring, /const sweep = \(\) => \{ for \(const doc of lookupDocs\(\)\)/);
  // A page step still samples Big Picture's own documents.
  assert.match(wiring, /\n        docs,\n/);
  // Tab rows are read from React's current tree, and Core's and Jarvis's tab ids from Decky's tabs hook.
  assert.match(wiring, /const fiberChain = \(element: any, limit = 40\): any\[\] => fiberPropsChain\(element, limit\);/);
  assert.match(wiring, /currentCoreQamTabId\(\)/);
  assert.match(wiring, /currentJarvisTabId\(\)/);
  const preference = readFileSync(new URL("../src/deckyNativeTabPreference.ts", import.meta.url), "utf8");
  assert.match(preference, /__shortcutsPlugin === "Jarvis"/);
});

test("page titles come in the user's language", async () => {
  const { deps, pages } = fakeSteam();
  deps.words.pages = { library: "Libreria", quickAccess: "Accesso rapido", dashboard: "Dashboard di Core" };
  deps.words.dashboard = { sound: "Audio", updates: "Aggiornamenti" };
  await tour.runTour(deps);
  assert.equal(pages.find(page => page.key === "library").title, "Libreria");
  assert.equal(pages.find(page => page.key === "qam-core").title, "Accesso rapido: Core");
  assert.equal(pages.find(page => page.key === "settings-core-sound").title, "Settings: Core: Audio");
  assert.equal(pages.find(page => page.key === "settings-core-updates").title, "Settings: Core: Aggiornamenti");
  assert.equal(pages.find(page => page.key === "media").title, "Media");
});

test("resume: steps up to the one that reloaded Steam's interface are skipped, numbering goes on", async () => {
  const { deps, pages, steps } = fakeSteam();
  deps.resume = { after: 4, keys: ["home", "home-favorites", "home-achievements", "home-consoles"] };
  await tour.runTour(deps);
  assert.equal(pages[0].key, "consoles-recents");
  assert.equal(pages[0].index, 5);
  assert.equal(steps[0].index, 5);
  assert.ok(!pages.some(page => /^home(-favorites|-achievements|-consoles)?$/.test(page.key)));
  // Keys the run already holds stay unique.
  assert.ok(pages.every(page => !deps.resume.keys.includes(page.key)));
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
  // 3.4.27 (AS9): Friends, Settings, Performance, Help and Music are off the rail by design: not in the fixed list.
  assert.equal(qam[0], "qam-notifications");
  for (const key of ["qam-friends", "qam-settings", "qam-performance", "qam-help", "qam-music"]) assert.ok(!qam.includes(key), key);
  assert.ok(qam.includes("qam-core") && qam.includes("qam-jarvis") && qam.includes("qam-decky-the-collector"));
  assert.ok(!qam.includes("qam-core-look"), "3.4.3: no Look step (Quick Access > Core is the Quick panel)");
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
  // 3.4.3: the UI Tour row is on the System page (3.4.16, G8: System is a page of Steam Settings > Core, CoreSystemPage.tsx).
  const system = readFileSync(new URL("../src/CoreSystemPage.tsx", import.meta.url), "utf8");
  assert.ok(system.includes("<UiTourRow locale={locale} />"));
  void center;
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  const methods = ["ui_tour_start", "ui_tour_step", "ui_tour_page", "ui_tour_finish", "ui_tour_open_folder", "ui_tour_recover", "ui_tour_resume"];
  for (const method of methods) assert.match(main, new RegExp(`async def ${method}\\(`), method);
  const wiring = readFileSync(new URL("../src/CoreUiTourPanel.tsx", import.meta.url), "utf8");
  for (const method of methods) assert.ok(wiring.includes(`"${method}"`), method);
  assert.match(wiring, /panel\.style\.visibility = "hidden"/);
  // 3.3.17: nothing in the tour clicks an element or dispatches a click (Steam's interface reloaded after one).
  const logic = readFileSync(new URL("../src/coreUiTour.ts", import.meta.url), "utf8");
  for (const [name, text] of [["coreUiTour.ts", logic], ["CoreUiTourPanel.tsx", wiring]]) {
    const code = text.replace(/\/\/.*$/gm, "");
    assert.ok(!/\.click\(|dispatchEvent\([^)]*(click|mouse|pointer)|new (Mouse|Pointer)Event/i.test(code), `${name}: no clicks`);
    assert.ok(!/location\.(assign|replace|reload|href\s*=)|window\.open\(|history\.(go|back)\(/.test(code), `${name}: never moves the document`);
  }
  // The recovery check is installed at Core's start, and Look is handed over without an import cycle.
  const index = readFileSync(new URL("../src/index.tsx", import.meta.url), "utf8");
  assert.match(index, /installUiTourRecovery\(/);
  assert.match(center, /setUiTourLookSection\(coreLookSection\)/);
  assert.ok(!/playhub/i.test(wiring.replace(/name !== "Playhub"/g, "")), "no product name in the tour's UI");
});
