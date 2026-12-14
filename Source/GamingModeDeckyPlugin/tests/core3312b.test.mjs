import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.12, second pass (docs/eternal/CORE-UI.md, "3.3.12: the game view, second pass" and after): the game
// view for Steam games and ROMs (How long to beat, the Favorite star, no badges or chips, plain icon buttons, Core's
// class maps for Forge), Quick Access > Core per the QAMCore board, notifications and toasts per the Notifications
// board, and the Discord plugin's page as a Starfield host. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const ELEMENT = Symbol.for("test.element");
const Fragment = Symbol.for("test.fragment");
class Component { constructor(props) { this.props = props; } }
const fakeReact = {
  Fragment, Component,
  createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
    props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
  useState: initial => [typeof initial === "function" ? initial() : initial, () => {}],
  useEffect: () => {},
};
const sandboxWindow = { addEventListener() {}, removeEventListener() {} };
const fakeDfl = { Focusable: "Focusable", DialogButton: "DialogButton" };
const stubs = {
  "./decky": () => ({ SP_REACT: fakeReact, DFL: fakeDfl, fetchNoCors: undefined }),
  "react-icons/tb": () => ({ TbStar: "TbStar", TbStarFilled: "TbStarFilled" }),
  "./coreUiSetting": () => ({ coreUiSetting: { get: () => true, subscribe: () => () => {} } }),
};
const files = { "./steamModules": "steamModules.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreHltb": "coreHltb.ts", "./coreGameView": "coreGameView.ts",
  "./coreHomeTabs": "coreHomeTabs.ts" };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  vm.runInNewContext(code, { exports, require: name => stubs[name] ? stubs[name]() : files[name] ? load(files[name]) : {},
    Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl, Error, Promise, setTimeout, clearTimeout,
    console: { ...console, info: () => {}, warn: () => {}, debug: () => {} }, encodeURIComponent, Symbol, Function, window: sandboxWindow, localStorage: undefined });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const styles = load("coreUiStyles.ts");
const hltb = load("coreHltb.ts");
const view = load("coreGameView.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";

// ---- How long to beat ----

test("HLTB: names, the search path in the site's scripts, the token and the request", () => {
  assert.equal(hltb.normalizeGameName("Super Metroid (USA) [!]"), "super metroid");
  assert.equal(hltb.normalizeGameName("ELDEN RING™: Nightreign"), "elden ring nightreign");
  assert.equal(hltb.searchPathFromScript('x=fetch("/api/s/".concat(a),{method:"POST",body:b})'), "/api/s");
  assert.equal(hltb.searchPathFromScript('fetch("/api/finder/v2",{headers:h,method:"POST"})'), "/api/finder/v2");
  assert.equal(hltb.searchPathFromScript('fetch("/api/user",{method:"GET"})'), undefined, "only the POST call is the search");
  assert.deepEqual(plain(hltb.chunkScripts('<script src="/_next/static/chunks/pages/_app-1.js"></script><script src="/other.js"></script>')),
    ["https://howlongtobeat.com/_next/static/chunks/pages/_app-1.js"]);
  const token = hltb.tokenFromJson({ token: "T", hpKey: "k1", hpVal: "v1" });
  assert.deepEqual(plain(token), { token: "T", key: "k1", value: "v1" });
  assert.equal(hltb.tokenFromJson({ nothing: 1 }), undefined);
  const headers = hltb.searchHeaders(token);
  assert.equal(headers["x-auth-token"], "T"); assert.equal(headers["x-hp-key"], "k1"); assert.equal(headers["x-hp-val"], "v1");
  const body = JSON.parse(hltb.searchBody("Super Metroid", token));
  assert.deepEqual(body.searchTerms, ["super", "metroid"]);
  assert.equal(body.k1, "v1", "the token's key and value ride in the body too");
  // 3.5.4: the site's current search options (HLTB for Deck 1.5.1; tests/core3504-gamesettings.test.mjs).
  assert.equal(body.searchOptions.games.modifier, "");
  assert.deepEqual(body.searchOptions.games.platform, { mode: "include", values: [] });
});

test("HLTB: the right row (Steam id, exact name, close name; a far name is not this game) and its times", () => {
  const rows = [
    { game_id: 1, game_name: "Elden Ring Nightreign", comp_main: 3600 * 30, profile_steam: 2622380, comp_all_count: 10 },
    { game_id: 2, game_name: "Elden Ring", comp_main: 3600 * 55.4, comp_plus: 3600 * 99, comp_100: 3600 * 133, profile_steam: 1245620, comp_all_count: 900 },
    { game_id: 3, game_name: "Super Metroid", comp_main: 3600 * 7.6, comp_plus: 3600 * 9, comp_100: 3600 * 11, comp_all_count: 500 },
  ];
  assert.equal(hltb.pickRow(rows, { name: "whatever", appId: 1245620 }).game_id, 2, "the Steam app id wins");
  assert.equal(hltb.pickRow(rows, { name: "Super Metroid (USA)", rom: true }).game_id, 3);
  assert.equal(hltb.pickRow(rows, { name: "Super Metroyd", rom: true }).game_id, 3, "a close name");
  assert.equal(hltb.pickRow(rows, { name: "Castlevania Symphony of the Night", rom: true }), undefined);
  assert.equal(hltb.pickRow(rows, { name: "Elden Ring", appId: 0x80000001, rom: true }).game_id, 2, "a shortcut is matched by name");
  assert.deepEqual(plain(hltb.timesFromRow(rows[1])), { main: 55.4, extras: 99, completionist: 133, gameId: 2, name: "Elden Ring" });
  assert.equal(hltb.timesFromRow({ game_id: 9, game_name: "x" }), undefined, "no times: no card");
  assert.equal(hltb.formatHours(32), "32 h"); assert.equal(hltb.formatHours(7.6), "7.6 h"); assert.equal(hltb.formatHours(0.5), "30 min"); assert.equal(hltb.formatHours(0), "--");
});

test("HLTB: progress from the time played ('about 40% through the main story')", () => {
  const times = { main: 30, extras: 50, completionist: 90, gameId: 1, name: "x" };
  assert.deepEqual(plain(hltb.hltbProgress(times, 12 * 60)), { percent: 40, target: "main", beyond: false });
  assert.deepEqual(plain(hltb.hltbProgress(times, 45 * 60)), { percent: 100, target: "main", beyond: true });
  assert.equal(hltb.hltbProgress(times, 2), undefined, "not after a couple of minutes");
  assert.equal(hltb.hltbProgress({ main: 0, extras: 20, completionist: 0, gameId: 1, name: "x" }, 600).target, "extras");
  const page = load("coreGamePage.tsx");
  const copy = page.gameViewCopy("en");
  assert.equal(page.progressLine(copy, times, 12 * 60), "About 40% through the main story");
  assert.equal(page.progressLine(copy, times, 45 * 60), "Past the main story's usual length");
  assert.equal(page.gameViewCopy("it").title, "Quanto dura");
});

function memoryStorage() {
  const map = new Map();
  return { map, getItem: key => map.has(key) ? map.get(key) : null, setItem: (key, value) => { map.set(key, String(value)); } };
}
function fakeSite({ status = 200, rows } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, method: init?.method ?? "GET", headers: init?.headers, body: init?.body });
    const respond = (code, text) => ({ status: code, text: async () => text });
    if (status !== 200) return respond(status, "");
    if (url === "https://howlongtobeat.com/") return respond(200, '<script src="/_next/static/chunks/pages/_app-abc.js"></script>');
    if (url.endsWith("_app-abc.js")) return respond(200, 'fetch("/api/seek/".concat(k),{method:"POST"})');
    if (url.startsWith("https://howlongtobeat.com/api/seek/init?t=")) return respond(200, JSON.stringify({ token: "tok", hpKey: "kk", hpVal: "vv" }));
    if (url === "https://howlongtobeat.com/api/seek" && init?.method === "POST") return respond(200, JSON.stringify({ data: rows ?? [] }));
    return respond(404, "");
  };
  return { fetch, calls };
}

test("HLTB client: discovers the search, asks once, caches per game, spaces its requests", async () => {
  let clock = 1_000_000;
  const waits = [];
  const site = fakeSite({ rows: [{ game_id: 3, game_name: "Super Metroid", comp_main: 3600 * 7.6, comp_plus: 3600 * 9, comp_100: 3600 * 11 }] });
  const storage = memoryStorage();
  const client = hltb.createHltbClient({ fetch: site.fetch, storage, now: () => clock, wait: async ms => { waits.push(ms); clock += ms; } });
  const game = { name: "Super Metroid", appId: 0x80001234, rom: true };
  assert.equal(client.cached(game), undefined);
  const [a, b] = await Promise.all([client.lookup(game), client.lookup(game)]);
  assert.equal(a.main, 7.6); assert.equal(b, a, "two lookups for one game share one request");
  assert.deepEqual(site.calls.map(call => call.method), ["GET", "GET", "GET", "POST"], "page, chunk, token, search");
  assert.equal(site.calls[3].headers["x-auth-token"], "tok");
  assert.ok(waits.length >= 3 && waits.every(ms => ms <= hltb.HLTB_GAP_MS), "at most one request every 1.5 s");
  assert.equal((await client.lookup(game)).main, 7.6);
  assert.equal(site.calls.length, 4, "the cache answers");
  assert.ok([...storage.map.keys()][0].startsWith(hltb.HLTB_CACHE_PREFIX + "name:super metroid"));
  clock += hltb.HLTB_HIT_TTL_MS + 1;
  assert.equal(client.cached(game), undefined, "a week later it asks again");
});

test("HLTB client: no match is cached as no data for a day; a refusing site pauses every lookup", async () => {
  let clock = 5_000_000;
  const empty = fakeSite({ rows: [] });
  const storage = memoryStorage();
  const client = hltb.createHltbClient({ fetch: empty.fetch, storage, now: () => clock, wait: async ms => { clock += ms; } });
  assert.equal(await client.lookup({ name: "Nothing At All", appId: 10 }), null);
  assert.equal(client.cached({ name: "Nothing At All", appId: 10 }), null, "no data, cached");
  clock += hltb.HLTB_MISS_TTL_MS + 1;
  assert.equal(client.cached({ name: "Nothing At All", appId: 10 }), undefined);

  const refused = fakeSite({ status: 429 });
  const paused = hltb.createHltbClient({ fetch: refused.fetch, storage: memoryStorage(), now: () => clock, wait: async ms => { clock += ms; } });
  assert.equal(await paused.lookup({ name: "Elden Ring", appId: 1245620 }), null);
  const asked = refused.calls.length;
  assert.equal(await paused.lookup({ name: "Hades", appId: 1145360 }), null);
  assert.equal(refused.calls.length, asked, "paused: no request for 30 minutes");
  const none = hltb.createHltbClient({ fetch: undefined });
  assert.equal(await none.lookup({ name: "Hades" }), null, "no fetch: quietly nothing");
  assert.equal(await none.lookup({ name: "" }), null);
});

// ---- The game view's structure ----

test("game view: the route, the app a tab set is drawn for, which tab is Game Info, and Core's cards placed", () => {
  assert.equal(view.appIdFromPath("/routes/library/app/1245620"), 1245620);
  assert.equal(view.appIdFromPath("/library/app/2147483650/achievements"), 2147483650);
  assert.equal(view.appIdFromPath("/library/home"), 0);
  const tabs = [
    { id: "activity", title: "Activity", content: { props: { children: { props: { overview: { appid: 42 } } } } } },
    { id: "yourstuff", title: "Your Stuff", content: "yours" },
    { id: "community", title: "Community", content: "community" },
    { id: "gameinfo", title: "Game Info", content: "info" },
    { id: "forge-mods", title: "Mods", content: "mods" },
  ];
  assert.equal(view.overviewAppId(tabs[0].content), 42);
  assert.equal(view.isGameTabs(tabs, 0), true);
  assert.equal(view.isGameTabs(tabs.slice(1, 3), 42), false, "two tabs is not a game page");
  assert.equal(view.isGameTabs([{ content: 1 }, { content: 2 }, { content: 3 }], 0), false, "the Library's tabs: no app");
  assert.equal(view.gameInfoTabIndex(tabs), 3);
  assert.equal(view.gameInfoTabIndex([{ id: "a" }, { id: "b" }, { id: "forge.mods", title: "Mods" }]), 1, "else the last of Steam's own");
  const next = view.planGameTabs(tabs, { activity: content => ["core", content], info: content => [content, "core"] });
  assert.deepEqual(plain(next.map(tab => tab.content)), [["core", tabs[0].content], "yours", "community", ["info", "core"], "mods"]);
  assert.equal(tabs[0].content.props.children.props.overview.appid, 42, "Steam's tabs are not changed in place");
  assert.equal(view.GAME_VIEW_TABS.join(","), "Activity,Your Stuff,Community,Game Info,Mods");
});

test("game view: every part of a ROM page has a place on the five tabs", () => {
  const plan = view.ROM_TAB_PLAN;
  for (const tab of view.GAME_VIEW_TABS) assert.ok(plan.some(item => item.to === tab), `${tab} holds something`);
  for (const from of ["Overview", "Achievements", "Saves", "Media", "Details", "BIOS", "Mods (Forge)"])
    assert.ok(plan.some(item => item.from.includes(from)), `${from} is placed`);
  for (const id of ["info", "achievements", "saves", "media", "details", "bios", "ext:forge.mods"]) assert.ok(view.ROM_TAB_ID_MAP[id], id);
});

test("game view: Core wraps a memo once, keeps another plugin's wrapper inside, and unwraps only its own", () => {
  const steam = function SteamTabs() { return "steam"; };
  const memo = { $$typeof: Symbol.for("react.memo"), type: steam };
  const forge = function ForgeTabs(...args) { return "forge>" + steam(...args); };
  memo.type = forge;
  assert.equal(view.wrapMemo(memo, original => (...args) => "core>" + original(...args)), true);
  assert.equal(memo.type(), "core>forge>steam");
  assert.equal(view.wrapMemo(memo, original => (...args) => "core2>" + original(...args)), true, "a reload wraps the original, not Core's old wrapper");
  assert.equal(memo.type(), "core2>forge>steam");
  assert.equal(view.unwrapMemo(memo), true);
  assert.equal(memo.type, forge);
  assert.equal(view.unwrapMemo(memo), false, "not Core's: left");
  assert.equal(view.wrapMemo({ type: steam }, o => o), false, "not a memo");
  assert.equal(view.isPlayBarSource('function(e){return h.createElement("div",{className:c.ActionRow},h.createElement("div",{className:c.AppButtons}))}'), true);
  assert.equal(view.isPlayBarSource('function(){return c.AppButtons}'), false);
});

test("game view: the Favorite star goes into the AppButtons row once; Steam's Favorites read and written", () => {
  const row = { props: { className: "_AB1 Panel", children: [{ key: "cloud" }, { key: "cog" }] } };
  const tree = { props: { children: [{ props: { className: "_AR" , children: row } }] } };
  assert.equal(view.appendToRow(tree, ["_AB2", "_AB1"], { key: "core-favorite" }), true);
  assert.deepEqual(plain(row.props.children.map(child => child.key)), ["cloud", "cog", "core-favorite"]);
  assert.equal(view.appendToRow(tree, ["_AB1"], { key: "core-favorite" }), false, "once");
  assert.equal(view.appendToRow(tree, ["_nothing"], { key: "x" }), false);

  const collection = { apps: new Map([[10, {}]]), added: [], removed: [],
    AsDragDropCollection() { return { AddApps: list => collection.added.push(...list.map(o => o.appid)), RemoveApps: list => collection.removed.push(...list.map(o => o.appid)) }; } };
  assert.equal(view.isFavoriteApp(collection, 10), true);
  assert.equal(view.isFavoriteApp(collection, 11), false);
  assert.equal(view.isFavoriteApp({ allApps: [{ appid: 11 }] }, 11), true);
  assert.equal(view.setFavoriteApp({}, collection, { appid: 11 }, true), true);
  assert.equal(view.setFavoriteApp({}, collection, { appid: 10 }, false), true);
  assert.deepEqual([collection.added, collection.removed], [[11], [10]]);
  const calls = [];
  assert.equal(view.setFavoriteApp({ SetAppsAsFavorite: (ids, on) => calls.push([ids, on]) }, undefined, { appid: 12 }, true), true, "the store's setter when the collection has none");
  assert.deepEqual(plain(calls), [[[12], true]]);
  assert.equal(view.setFavoriteApp({}, undefined, { appid: 12 }, true), false);
});

test("game view: installCoreGamePage wraps Steam's tabbed page and play section, registers the ROM card, publishes the view", () => {
  const page = load("coreGamePage.tsx");
  // Steam's minified components name their class map keys; these fakes do the same in their source.
  const tabbed = { $$typeof: Symbol.for("react.memo"), type: function T(props) { void "activeTab TabRowTabs"; return { tabs: props.tabs }; } };
  const play = { $$typeof: Symbol.for("react.memo"), type: function P(props) { void "ActionRow AppButtons";
    return { props: { className: "_AR", children: { props: { className: "_AB", children: [] } } } }; } };
  fakeDfl.findModuleChild = take => { take({ Tabs: tabbed, PlaySection: play, other: 1 }); return undefined; };
  const registered = [];
  sandboxWindow.__eternalGamePage = { register: ext => { registered.push(ext); return () => { registered.splice(registered.indexOf(ext), 1); }; } };
  sandboxWindow[Symbol.for("core.ui.classMaps")] = () => ({ appdetails: { AppButtons: "_AB|_AB2" } });
  sandboxWindow.SteamUIStore = { WindowStore: { GamepadUIMainWindowInstance: { m_history: { location: { pathname: "/library/app/42" } } } } };
  const stop = page.installCoreGamePage();
  try {
    assert.equal(registered.length, 1);
    assert.equal(registered[0].id, "core.hltb"); assert.equal(registered[0].kind, "overviewCard"); assert.equal(registered[0].label("en"), "How long to beat");
    const out = tabbed.type({ tabs: [{ id: "a", content: "A" }, { id: "b", content: "B" }, { id: "gameinfo", content: "I" }] });
    assert.equal(out.tabs[0].content.type, Fragment, "Activity gets Core's card first");
    assert.equal(out.tabs[0].content.props.children[0].props.placement, "activity");
    assert.equal(out.tabs[2].content.props.children[1].props.placement, "info", "Game Info gets it last");
    const bar = play.type({ overview: { appid: 42 } });
    assert.equal(bar.props.children.props.children[0].key, "core-favorite");
    assert.equal(bar.props.children.props.children[0].props.appId, 42);
    const published = sandboxWindow[Symbol.for("core.gameView")];
    // 3.3.15: version 2 adds the style contract; version 1's fields stay.
    assert.equal(published.version, 3, "3.4.24 (AD3): version 3 adds WalkthroughGuides");
    // 3.4.15: version 3 of the style contract (the short line, no ring on art, no large boxes).
    assert.equal(published.style.version, 3);
    assert.equal(typeof published.FavoriteButton, "function"); assert.equal(typeof published.HowLongToBeat, "function");
    sandboxWindow.SteamUIStore.WindowStore.GamepadUIMainWindowInstance.m_history.location.pathname = "/library/home";
    const library = tabbed.type({ tabs: [{ content: "x" }, { content: "y" }, { content: "z" }] });
    assert.equal(library.tabs[0].content, "x", "not a game page: Steam's tabs as they were");
  } finally { stop(); }
  assert.equal(registered.length, 0, "unload unregisters");
  assert.equal(tabbed.type.name, "T", "unload unwraps");
  assert.equal(sandboxWindow[Symbol.for("core.gameView")], undefined);
});

// ---- Styles ----

const gameMaps = () => ({
  appheader: { TopCapsule: "_TC", HeaderBackgroundImage: "_HB", ImgSrc: "_IS", BoxSizer: "_BS", FullscreenEnterStart: "_FE", Features: "_FT" },
  appdetails: { AppDetailsContainer: "_ADC", PlaySection: "_PS", ActionRow: "_AR", AppButtons: "_AB", AppDetailsRoot: "_ADR", ActionButtonAndStatusPanel: "_AP" },
  actionbutton: { PlayButtonContainer: "_PBC", PlayButton: "_PB", Green: "_G" },
  playsection: { CloudStatusLabel: "_CSL", CloudSyncProblem: "_CSP" },
  header: { Header: "_H", HeaderOpaque: "_HO" },
});

test("styles: plain transparent icon buttons, Play without a ring (3.4.10: the crimson fill and the white line underneath), no badges or chips", () => {
  const sheet = styles.buildCoreUiCssSource(gameMaps(), {});
  const actions = part(sheet.css, "game-actions");
  assert.match(actions, /_AB\._AB:not\(#core-ui-boost\) > \*,[^{]*\{width:48px !important;min-width:48px !important;height:48px !important;padding:0 !important;background-color:transparent !important/);
  assert.doesNotMatch(actions, /background-color:#000000/, "no black boxes behind the icons");
  assert.doesNotMatch(actions, /solid #FFFFFF/, "no white ring on Play");
  assert.match(actions, /\.gpfocus,:focus-visible,:focus\)\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #FFFFFF 1\.5px/);
  // 3.3.13: Play is compact (140 to 180 px), no longer a quarter of the screen (core3313.test.mjs).
  // 3.4.19 (W19): Play is locked to 126 x 42 on both pages (game-play-parity decides, after this rule).
  assert.match(actions, /min-width:126px !important;width:auto !important;max-width:126px !important/);
  assert.match(actions, /\.core-favorite-btn\.core-favorite-btn/, "Core's star is one of the icons");
  assert.doesNotMatch(part(sheet.css, "game-playbar"), /#000000|solid #FFFFFF/);
  assert.doesNotMatch(part(sheet.css, "game-cloud"), /#000000/);
  const badges = part(sheet.css, "game-no-badges");
  assert.match(badges, /_TC\._TC:not\(#core-ui-boost\) \._FT\._FT:not\(#core-ui-boost\)\{display:none !important\}/, "the floating VR badge");
  assert.match(badges, /\.romm-game-view \.romm-core-chips\{display:none !important\}/);
  const card = part(sheet.css, "game-hltb");
  // 3.4.15 (item 18, option B): no gunmetal box.
  assert.match(card, /\.core-hltb-card\.core-hltb-card\{[^}]*background-color:transparent/);
  assert.match(card, /\.core-hltb-progress\{color:#EA5A68 !important\}/);
  assert.doesNotMatch(card, /outline:2px|outline: 2px/, "no outline ring on focus");
});

test("styles: notifications and toasts per the Notifications board", () => {
  const templates = { ShortTemplate: "_ST", StandardTemplate: "_STD", StandardTemplateContainer: "_STC", Header: "_HD", Title: "_TI", Body: "_BO", Timestamp: "_TS",
    StandardNotificationDescription: "_SND", NewIndicator: "_NI", StandardLogoDimensions: "_LG", Icon: "_IC" };
  assert.equal(styles.matchesSignature(templates, styles.CORE_UI_MAP_SIGNATURES.toasttemplates), true);
  assert.equal(styles.matchesSignature({ ShortTemplate: "_x" }, styles.CORE_UI_MAP_SIGNATURES.toasttemplates), false);
  const sheet = styles.buildCoreUiCssSource({ ...gameMaps(), toasttemplates: templates }, {});
  const rows = part(sheet.css, "notifications");
  // 3.4.8 (queue 62): Steam's own look for every entry; Core keeps only the crimson unread dot (core348ui).
  // 3.4.20 (X22): Option B rows on the starfield: still no Core card (no gunmetal), the row focus only while focused.
  assert.doesNotMatch(rows, /background-color:#1A1D21/, "no Core card over Steam's rows");
  assert.match(rows, /_NI\._NI:not\(#core-ui-boost\)\{color:#E0314A !important\}/, "unread: the crimson dot");
  const toast = part(sheet.css, "toasts");
  // 3.4.5: 92% over a blur. 3.4.20 (X22): frosted obsidian, 16 px blur, 7 px corners, the crimson left bar.
  assert.match(toast, /_ST\._ST:not\(#core-ui-boost\)\{background-color:rgba\(12, 14, 18, 0\.92\) !important;backdrop-filter:blur\(16px\) !important;-webkit-backdrop-filter:blur\(16px\) !important;border-radius:7px !important;background-image:linear-gradient\(#E0314A, #E0314A\)/);
  assert.match(toast, /_HD\._HD:not\(#core-ui-boost\)\{color:#EA5A68 !important/, "the tag in crimson text");
  assert.ok(!part(styles.buildCoreUiCssSource(gameMaps(), {}).css, "notifications"), "no templates module: nothing");
});

test("hosts: the Discord plugin's page takes the Starfield", () => {
  const host = styles.CORE_UI_HOSTS.find(entry => entry.id === "assemble-page");
  assert.deepEqual(plain(host), { id: "assemble-page", selector: ".assemble-core-page", minArea: 0, page: true, alone: true }, "3.3.15: never nested");
  const ids = styles.CORE_UI_HOSTS.map(entry => entry.id);
  assert.equal(ids.indexOf("assemble-page"), ids.indexOf("awesome-mix-page") + 1, "next to Awesome Mix's");
  const sheet = styles.buildCoreUiCssSource(gameMaps(), {});
  assert.ok(sheet.hosts.some(entry => entry.id === "assemble-page" && entry.source === "plugin" && entry.page));
});

test("Core's class maps for Forge: a copy, every duplicate class kept", () => {
  const ui = load("coreUi.ts");
  const maps = { appdetails: { AppDetailsContainer: "_a|_b" }, tabbedpage: { TabRow: "_t" }, missing: undefined };
  const copy = ui.publicClassMaps(maps);
  assert.deepEqual(plain(copy), { appdetails: { AppDetailsContainer: "_a|_b" }, tabbedpage: { TabRow: "_t" } });
  copy.appdetails.AppDetailsContainer = "changed";
  assert.equal(maps.appdetails.AppDetailsContainer, "_a|_b");
  assert.equal(ui.publicClassMaps(undefined), undefined);
  assert.equal(ui.CORE_UI_CLASS_MAPS_KEY, Symbol.for("core.ui.classMaps"));
  assert.match(source("coreUi.ts"), /host\[CORE_UI_CLASS_MAPS_KEY\] = \(\) => publicClassMaps\(runtime\.sheet\(\)\?\.maps\)/);
});

// ---- Quick Access > Core ----

test("Quick Access > Core: Quick is Display, Sound and Power (Sleep, Restart, Steam updates); the sections in the board's order", () => {
  const center = source("ControlCenter.tsx");
  const order = (list) => list.map(text => { const at = center.indexOf(text); assert.ok(at > 0, text); return at; });
  // 3.3.13: no Quick block (the user's choice); Power is its own section after Display & performance (core3313.test.mjs).
  assert.doesNotMatch(center, /<QuickRow /);
  // 3.4.8 (queue 67): on the Dashboard, Steam updates moved to the Updates page; Quick Access's tour keeps them under Power.
  assert.match(center, /power: view === "page" \? <><StartupModeControl locale=\{locale\} \/><PowerPage locale=\{locale\} updateNight=\{updateNight\} \/><\/> : <>[\s\S]*?\{steamUpdates && <div className="ph-power-updates"/);
  const groups = order(['group("group/sound"', 'group("group/display", text.displayPerformance', 'group("group/power"', 'group("group/controller"', 'group("group/voice"', 'group("group/home-assistant"',
    'group("group/look"', 'group("group/system"']);
  assert.deepEqual(groups, [...groups].sort((a, b) => a - b));
  const display = order(['id="performance-profile"', "{parts.sections.display}", 'id="measurement"', 'id="game-graphics"', "{parts.sections.nvidia}", "{parts.sections.radeon}", "{parts.sections.lossless}"]);
  assert.deepEqual(display, [...display].sort((a, b) => a - b), "Performance profile, display, Frame timing, This game's graphics, NVIDIA, AMD, Lossless Scaling");
  // 3.4.3: the categories' bodies are built once (bodies.controller holds it) and shown by Settings > Controller.
  assert.match(center, /controller: <>\{controller\}<MenuInputToggle /, "menu back buttons and trackpads under Controller");
  const copy = load("coreQamLocale.ts").coreQamCopy("en");
  assert.equal(copy.displayPerformance, "Display & performance"); assert.equal(copy.gameGraphics, "This game's graphics");
  assert.equal(copy.voice, "Voice"); assert.equal(copy.homeAssistant, "Home Assistant"); assert.equal(copy.steamUpdates, "Steam updates");
});

test("Quick Access > Core: nothing lost; every control of the old list has a place", () => {
  const center = source("ControlCenter.tsx"), index = source("index.tsx");
  // 3.3.13: parts.quick.display / .sound are the same controls the Display & performance and Sound sections hold.
  for (const piece of ["parts.quick.power", "parts.sound.volume", "parts.sound.output", "parts.sections.display",
    "parts.sections.shaders", "parts.sections.nvidia", "parts.sections.radeon", "parts.sections.lossless", "parts.sections.agent", "parts.status", "frameTiming",
    "SuspendPC", "RestartPC", "ShutdownPC", "<CoreUiSection", "<MenuInputToggle", "setting={fullPanelsSetting}", "<TopbarDateSettings", "<DeviceSettings", "<MsiChargeLimit",
    "{session}", "{store}", "<QamSettings", "replayPlayhubOnboarding", "{controller}", "text.voice, <TbMicrophone />, voice)", "homeAssistant)", "{steamUpdates}"])
    assert.ok(center.includes(piece), piece);
  for (const piece of ["<VoiceSection", "<JarvisSection", "<StreamSection", "<AutomationsSection", "<SwipeTypingSection", "<UpdateNightCard", "<SteamUpdateCard",
    "<ControlsSection", "<HealthSection", "Core Dashboard", "defaultStartup", "<TranslationControllerToggle", "local.haptics", "Plugin Store"])
    assert.ok(index.includes(piece), piece);
  assert.match(index, /voice=\{status \? <>\{<VoiceSection/);
  // 3.5.4: Home's connection and picker (HomeSettings3504) lead the Home Assistant page; the automations follow.
  assert.match(index, /homeAssistant=\{status \? <(>\{view === "page" \? <HomeSettings3504 locale=\{locale\} \/> : null\}<)?AutomationsSection/);
  assert.match(index, /steamUpdates=\{status \? <><SteamUpdateCard locale=\{locale\} \/><SteamChannelCard/, "3.3.13: Steam's channel beside the update card");
  const state = load("controlCenterState.ts");
  for (const id of ["performance-profile", "game-graphics", "group/voice", "group/home-assistant"]) assert.ok(state.CONTROL_SECTION_IDS.includes(id), id);
});

// ---- Toasts ----

test("toasts never show a raw error", () => {
  const toasts = load("coreToasts.ts");
  assert.equal(toasts.humanToastBody(new Error("TypeError: Cannot read properties of undefined (reading 'x')"), "Try again"), "Try again");
  assert.equal(toasts.humanToastBody("HTTP 500 at fetch (main.js:1:2)", "Try again"), "Try again");
  assert.equal(toasts.humanToastBody('{"ok":false}', "Try again"), "Try again");
  assert.equal(toasts.humanToastBody("Switching to Gaming Mode.", "Try again"), "Switching to Gaming Mode.");
  assert.equal(toasts.humanToastBody(new Error("Gaming Mode is not installed."), "Try again"), "Gaming Mode is not installed.");
  assert.equal(toasts.humanToastBody(undefined, "Try again"), "Try again");
  const index = source("index.tsx");
  assert.doesNotMatch(index, /body: String\(error\)/);
  assert.doesNotMatch(index, /error instanceof Error \? error\.message/);
});
