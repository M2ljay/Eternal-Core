// Eternal Core 3.4.22 (QUEUE-3.4.15 Z3, Z4, Z7, Z8, Z10, Z13, Z21, Z22, Z24, Z25, Z30; agent m4/3422-pages): Home >
// Achievements' Steam answers, the withdrawn "lift", the power menu's Starfield, the ROM tab row's place, the wideFocus and
// playColour probes, "1 needs attention", square toggles, the controller stat on frame 0, Community's skeletons,
// Activity's slabs and Steam's launch screen.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const maps = { header: { Header: "_H" }, tabbedpage: { Tab: "_T", TabRow: "_TR", TabTitle: "_TT", TabContentsScroll: "_TCS" },
  appdetails: { AppDetailsContainer: "_ADC", ActionRow: "_AR", ActionButtonAndStatusPanel: "_P" }, appsection: { AppDetailsSectionContainer: "_AS", AppDetailsSection: "_ASX" },
  actionbutton: { PlayButton: "_PB" }, contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI", Focused: "_F" },
  gamepaddialog: { Field: "_GF", Toggle: "_TG", ToggleRail: "_TGR", ToggleSwitch: "_TGS", On: "_ON" }, playsection: { StatusAndStats: "_SS", CloudStatusLabel: "_CL" } };
const sheet = styles.buildCoreUiCssSource(maps, {}).css;
const ach = loadTs("coreAchievements.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());

// ---- Z3 ----

const rg = (list) => ({ result: 1, data: { rgAchievements: list } });
const item = (name, achieved, extra = {}) => ({ strID: name, strName: name, bAchieved: achieved, bHidden: false, rtUnlocked: achieved ? 1796600000 : 0, flAchieved: 12.5, strImage: "https://cdn.example/a.jpg", ...extra });

test("Z3: Steam's GetMyAchievementsForApp answer (data.rgAchievements, one flat list) is read: unlocks, progress, next, rarity", () => {
  const answer = rg([item("First", true), item("Second", true), item("Third", false, { flAchieved: 40 }), item("Secret", false, { bHidden: true, flAchieved: 90 })]);
  const game = { appid: 12100, name: "GTA III" };
  assert.deepEqual(plain(ach.steamUnlocks(answer, game)).map(unlock => unlock.name), ["First", "Second"], "the 3.4.21 code read none of these");
  assert.deepEqual(plain(ach.steamProgress(answer, game)), { source: "steam", game: "GTA III", appId: 12100, unlocked: 2, total: 4 });
  assert.equal(ach.steamNextUp(answer, game).name, "Third", "a hidden locked one is never the next to earn");
  assert.equal(Object.keys(ach.ratesFrom(answer)).length, 4);
  // As a JSON string too, and the other shapes Steam uses.
  assert.equal(ach.steamUnlocks(JSON.stringify(answer), game).length, 2);
  assert.equal(ach.steamUnlocks({ data: { achieved: { a: item("Map", true) }, unachieved: {} } }, game).length, 1, "maps keyed by id");
  assert.equal(ach.steamUnlocks({ nAchieved: 1, nTotal: 2, vecHighlight: [item("Vec", true)], vecUnachieved: [item("Lock", false)], vecAchievedHidden: [] }, game).length, 1, "appDetailsStore's AppAchievements");
  assert.equal(ach.achievementLists({ result: 2 }), undefined, "a failed answer with no list is no list");
});

test("Z3: one log line per source with counts and codes only; the bridge's reason is kept, a message never", async () => {
  const bridge = { version: 2, getRecentUnlocks: async () => ({ ok: false, reason: "not_configured", message: "secret key abc" }), getClosestToComplete: async () => ({ ok: true, items: [{ game: "Ico", earned: 3, total: 10 }] }) };
  const recent = await ach.bridgeRead(bridge, "getRecentUnlocks", 50, ach.raUnlock);
  const closest = await ach.bridgeRead(bridge, "getClosestToComplete", 5, ach.raNearlyDone);
  assert.deepEqual(plain({ status: recent.status, raw: recent.raw }), { status: "not_configured", raw: 0 });
  assert.equal(closest.status, "ok"); assert.equal(closest.items.length, 1);
  assert.equal((await ach.bridgeRead(undefined, "getRecentUnlocks", 5, ach.raUnlock)).status, "absent");
  assert.equal((await ach.bridgeRead({ getRecentUnlocks: () => { throw new Error("x"); } }, "getRecentUnlocks", 5, ach.raUnlock)).status, "error");
  const counts = { steam: { games: 8, answered: 8, unlocks: 0, progress: 0, cache: 0 }, ra: { bridge: "v2", recent: { status: "not_configured", raw: 0, read: 0 }, closest: { status: "ok", raw: 1, read: 1 } } };
  const lines = ach.sourceLines(counts);
  assert.match(lines.steam, /^\[Core\] Home achievements, Steam: 8 game\(s\) asked, 8 answered, 0 unlock\(s\)/);
  assert.match(lines.ra, /bridge v2; recent not_configured 0\/0; closest ok 1\/1$/);
  assert.doesNotMatch(lines.ra + lines.steam, /secret|key abc|https?:/);
  assert.equal(ach.sourcesHaveData(counts), true);
  assert.equal(ach.modelHasData({ recent: [], closest: [] }), false, "an empty stored model is not drawn first");
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /coreNote\("home-achievements:steam", lines\.steam\); coreNote\("home-achievements:ra", lines\.ra\);/);
  assert.match(tab, /if \(!fresh && !modelHasData\(data\)\) data = null;/);
  assert.match(tab, /"data-core-achtab-state": fresh \? "read" : (?:partialOnly \? "partial" : )?"loading", "data-core-achtab-data":/);
});

test("Z3: the tour's achievementsData check fails an empty tab while a source answered", () => {
  assert.deepEqual(plain(checks.achievementsVerdict({ state: "read", data: "data", shown: 0 }))[0].ok, false);
  assert.deepEqual(plain(checks.achievementsVerdict({ state: "read", data: "none", shown: 0 }))[0].ok, true);
  assert.deepEqual(plain(checks.achievementsVerdict({ state: "read", data: "data", shown: 5 }))[0].ok, true);
  assert.deepEqual(plain(checks.achievementsVerdict({ state: "loading", data: "data", shown: 0 })), []);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checksPages3422\(doc, dom\),/);
});

// ---- Z4 ----

test("Z4: no brightening compensation: Steam's Play #E0314A, the power menu's focused Steam rows #4B545D, and the checks agree", () => {
  assert.match(part(sheet, "game-play-lifted-3421"), /\{background-color:#E0314A !important\}/);
  assert.match(part(sheet, "power-menu-3421"), /\._CI\._CI:is\(\.gpfocus,:focus-visible\)[^{]*\{background-color:#4B545D !important/);
  assert.doesNotMatch(sheet, /#8A1C2C/i);
  const code = source("coreUiChecks.ts");
  assert.match(code, /rgbIs\(view\.getComputedStyle\(focused\)\.backgroundColor, 75, 84, 93\)/);
  assert.doesNotMatch(code, /PLAY_LIFTED/);
});

// ---- Z7 ----

test("Z7: the power menu's Starfield is put on the screen's corner: the containing box is cleared and the layer moves by its offset", () => {
  assert.match(part(sheet, "power-menu-3422"), /\._CM\._CM:has\(\[data-core-power-list\]\),[^{]*\.BasicUIContextMenu:has\(\[data-core-power-list\]\)\{transform:none !important;will-change:auto !important;contain:none !important;filter:none !important/);
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: { createElement: () => null, cloneElement: () => null }, DFL: {} }, "./coreNotes": { coreNote: () => {} } }, new Map());
  const set = {};
  const node = { getBoundingClientRect: () => ({ left: 436, top: 182 }), style: { left: "", top: "", setProperty: (key, value, priority) => { set[key] = [value, priority]; } } };
  power.placePowerBackdrop(node);
  assert.deepEqual(set, { left: ["-436px", "important"], top: ["-182px", "important"] });
  const still = {}; power.placePowerBackdrop({ getBoundingClientRect: () => ({ left: 0, top: 0 }), style: { setProperty: (k) => { still[k] = 1; } } });
  assert.deepEqual(still, {}, "already on the corner: nothing written");
  assert.match(source("powerMenuPatch.ts"), /"data-core-power-backdrop": "starfield", ref: placePowerBackdrop \}/);
});

// ---- Z8 ----

test("Z8 (withdrawn by 3.4.23 AC4 / AB4): the ROM page's tab row is no longer sticky on a black band", () => {
  assert.equal(styles.GAME_TAB_ROW_STEAM_TOP_PX, undefined);
  assert.equal(part(sheet, "rom-tab-row-parity-3422"), "");
  assert.match(part(sheet, "rom-tab-row-3423"), /\.romm-game-view \.romm-tab-bar\{position:relative !important;top:auto !important;border-top:0 !important;margin-top:0 !important;box-shadow:none !important;background-color:transparent !important/);
});

// ---- Z10 ----

test("Z10: a wide activity entry holding only its avatar is a row, not a container; a holder's ::before under a positioned child is not over Play", () => {
  const box = { left: 60, top: 0, right: 1287, bottom: 44 };
  assert.equal(checks.wideRowItem(box, [{ left: 64, top: 4, right: 116, bottom: 40 }]), true, "tour 21: div.QCKBqF2k_sRLcXJ5qQIEl with a 52 x 36 avatar");
  assert.equal(checks.wideRowItem(box, [{ left: 64, top: 4, right: 116, bottom: 40 }, { left: 200, top: 4, right: 300, bottom: 40 }]), false, "two items: a container");
  assert.equal(checks.wideRowItem(box, [{ left: 60, top: 0, right: 1000, bottom: 40 }]), false, "a wide child should hold the focus");
  assert.equal(checks.wideRowItem(box, []), false, "nothing read: still a container");
  // blendCulprit: the ROM view's ::before (z auto) under the positioned page holding Play.
  const holder = { tagName: "DIV", className: "romm-game-view", parentElement: null };
  const page = { tagName: "DIV", className: "page", parentElement: holder };
  const button = { tagName: "BUTTON", className: "romm-native-play", parentElement: page, getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10 }) };
  const layer = { content: '""', display: "block", opacity: "1", backgroundColor: "rgb(0, 0, 0)", backgroundImage: "none", position: "absolute", zIndex: "auto" };
  const view = (pagePosition) => ({ getComputedStyle: (element, pseudo) => pseudo ? (element === holder && pseudo === "::before" ? layer : { content: "none" }) : element === page ? { position: pagePosition, transform: "none", opacity: "1", filter: "none" } : { mixBlendMode: "normal" } });
  assert.equal(checks.blendCulprit(button, view("relative")), undefined, "26-game-rom: the page under the view is relative");
  assert.equal(checks.blendCulprit(button, view("static")).why, "a holder's ::before is painted over it", "over a static child it still counts");
});

// ---- Z13 ----

test("Z13: \"1 needs attention\" with each language's plural form", () => {
  const plural = loadTs("coreAttentionPlural.ts", {}, new Map());
  assert.equal(Object.keys(plural.ATTENTION_FORMS).length, 12);
  assert.equal(plural.attentionText("en", 1), "1 needs attention");
  assert.equal(plural.attentionText("en-US", 3), "3 need attention");
  assert.equal(plural.attentionText("es", 1), "1 necesita atención");
  assert.equal(plural.attentionText("de", 2), "2 brauchen Aufmerksamkeit");
  assert.equal(plural.attentionText("pt", 1), "1 precisa de atenção");
  assert.equal(plural.attentionText("ru", 1), "1 требует внимания");
  assert.equal(plural.attentionText("ru", 21), "21 требует внимания");
  assert.equal(plural.attentionText("uk", 3), "3 потребують уваги");
  assert.equal(plural.attentionText("ua", 1), "1 потребує уваги");
  assert.equal(plural.attentionText("ja", 2), "要確認 2 件");
  assert.equal(plural.attentionText("xx", 1), "1 needs attention", "English for an unknown language");
  assert.match(source("CoreSettings3420.tsx"), /state: attentionText\(locale, summary\.attention\)/);
  assert.match(source("ControlCenter.tsx"), /aria-label=\{attentionText\(locale, attention\.count\)\}/);
});

// ---- Z21 ----

test("Z21: Steam's Toggle is never taken for a checkbox (class map, not [class*=Toggle]) and never paints a box", () => {
  const box = part(sheet, "checkboxes");
  assert.match(box, /\[role="checkbox"\]:not\(:has\(\[class\*="Toggle"\]\)\):not\(\[class\*="Toggle"\]\):not\(:is\(\._TG\._TG,\._TGR\._TGR,\._TGS\._TGS\)\):not\(:has\(\._TG\._TG,\._TGR\._TGR,\._TGS\._TGS\)\)/);
  assert.match(part(sheet, "toggles"), /\._TG\._TG,[^{]*\{background-color:transparent !important;background-image:none !important;border-color:transparent !important;box-shadow:none !important\}/);
  assert.doesNotMatch(part(sheet, "toggles"), /border-radius/, "the toggles rule writes no radius");
  // The tour's toggleShape check: the 3.4.21 snapshot's shape (round rail, crimson Toggle at 4 px) fails; a clear holder passes.
  assert.equal(plain(checks.toggleShapeVerdict([{ railWidth: 38, railHeight: 22, railRadius: 11, holderFill: 1, holderRadius: 4 }]))[0].ok, false);
  assert.equal(plain(checks.toggleShapeVerdict([{ railWidth: 38, railHeight: 22, railRadius: 2, holderFill: 0 }]))[0].why, "a square rail: radius 2 px on a 22 px rail");
  assert.equal(plain(checks.toggleShapeVerdict([{ railWidth: 38, railHeight: 22, railRadius: 11, holderFill: 0, holderRadius: 4 }]))[0].ok, true);
  assert.equal(checks.trackRadius("9001px", 22), 11);
});

// ---- Z22 ----

test("Z22: the controller stat's own classes are learned once and hidden by the stylesheet from frame 0", () => {
  const learned = loadTs("coreLearnedClasses.ts", {}, new Map());
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const classList = (names) => ({ [Symbol.iterator]: () => names[Symbol.iterator](), contains: name => names.includes(name) });
  const parent = { children: [] };
  const stat = { classList: classList(["_2YTg3hVVde1EN1A4QVkvAE", "_38kosHRlxdvgwsxUEc7ubJ"]), parentElement: parent };
  const other = { classList: classList(["_1kiZKVbDe-9Ikootk57kpA", "_1aKegVl9_lSdNAyWYZQlr9"]) };
  parent.children.push(other, stat);
  assert.deepEqual(learned.ownClasses(stat), ["_2YTg3hVVde1EN1A4QVkvAE", "_38kosHRlxdvgwsxUEc7ubJ"]);
  const before = learned.learnedRevision();
  assert.equal(learned.learnControllerStat(stat, storage), true);
  assert.equal(learned.learnControllerStat(stat, storage), false, "nothing new the second time");
  assert.equal(learned.learnedRevision(), before + 1);
  assert.deepEqual(JSON.parse(store.get(learned.LEARNED_STAT_KEY)), ["_2YTg3hVVde1EN1A4QVkvAE", "_38kosHRlxdvgwsxUEc7ubJ"]);
  // The sheet hides them inside the stats row.
  const cache = new Map();
  const shared = loadTs("coreLearnedClasses.ts", {}, cache);
  shared.learnControllerStat(stat, storage);
  const built = loadTs("coreUiStyles.ts", {}, cache).buildCoreUiCssSource(maps, {}).css;
  assert.match(part(built, "game-controller-stat-3422"), /\._SS\._SS :is\(\._2YTg3hVVde1EN1A4QVkvAE,\._38kosHRlxdvgwsxUEc7ubJ\)\{display:none !important\}/);
  assert.match(source("coreUiDom.ts"), /learnControllerStat\(stat\);/);
  assert.match(source("coreUi.ts"), /if \(sheet && learnedRevision\(\) !== sheetLearned\) \{ sheet = undefined; builds = 0;(?: builtMapsKey = "";)? \}/);
});

// ---- Z24, Z25 ----

test("Z24: Community's loading skeletons are near-invisible, keyed by the route's tab", () => {
  const chrome = loadTs("coreChromeState.ts", {}, new Map());
  assert.equal(chrome.routeGameTab("/routes/library/app/12100/tab/Community"), "community");
  assert.equal(chrome.routeGameTab("/library/app/12100"), "activity");
  assert.equal(chrome.routeGameTab("/library/home"), "");
  const css = part(sheet, "game-community-skeletons-3422");
  assert.match(css, /\._ADC\._ADC:is\(html\[data-core-game-tab="community"\] \*\) \._TCS\._TCS:not\(\.romm-game-view \*\) div:empty:not\(\[style\*="background-image"\]\)/);
  assert.match(css, /\{background-color:rgba\(255,255,255,0\.03\) !important;background-image:none !important;box-shadow:none !important;outline:1px solid rgba\(255,255,255,0\.06\) !important;outline-offset:-1px !important;animation:none !important/);
});

test("Z25: Activity's composer and cards carry no slab from frame 0 (class maps only); focus keeps its look", () => {
  const css = part(sheet, "game-activity-slabs-3422");
  assert.match(css, /\._AS\._AS:not\(\.romm-game-view \*\) textarea:not\(\.gpfocus\):not\(\.gpfocuswithin\):not\(:focus\):not\(:focus-visible\)\{background-color:transparent !important;background-image:none !important;border:1px solid rgba\(255,255,255,0\.12\) !important/);
  assert.match(css, /\.Panel\.Focusable:not\(\.gpfocus\)[^{]*:not\(button,\.DialogButton,\[role="button"\],\[role="tab"\]\)\{background-color:transparent !important;box-shadow:none !important\}/);
  assert.doesNotMatch(css, /\[class\*=/, "no substring selectors");
});

// ---- Z30 ----

test("Z30: while Steam launches, no focused non-control draws Core's plate; the attribute follows Steam's GameAction events", () => {
  const launch = loadTs("coreLaunchScreen.ts", {}, new Map());
  assert.equal(launch.LAUNCHING_ATTRIBUTE, styles.GAME_LAUNCHING_ATTR);
  assert.match(part(sheet, "game-launch-3422"), /:is\(\.Focusable,\[data-core-pal-seen\]\):is\(html\[data-core-game-launching\] \*\):is\(\.gpfocus,:focus-visible\):not\(button,\.DialogButton,\[role="tab"\],\[role="button"\],input/);
  const attrs = new Map();
  const root = { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k) };
  const handlers = {};
  const steam = { Apps: { RegisterForGameActionStart: fn => { handlers.start = fn; }, RegisterForGameActionEnd: fn => { handlers.end = fn; } } };
  const screen = { start() {}, end() {}, task() {}, error() {}, lifetime() {}, visible: () => false, close() {}, blur() {} };
  const undo = launch.wireLaunchScreen(screen, steam, () => ({ documentElement: root, defaultView: { addEventListener() {}, removeEventListener() {} }, addEventListener() {}, removeEventListener() {} }));
  handlers.start(1, "12100", "LaunchApp");
  assert.equal(attrs.get("data-core-game-launching"), launch.launchStart([1, "12100", "LaunchApp"]).launch ? "1" : undefined);
  handlers.end(1);
  assert.equal(attrs.has("data-core-game-launching"), false);
  undo();
});

// ---- Z36 ----

test("Z36: Warp stays up through Steam's interstitials; Steam's controls overview is hidden while launching", () => {
  const launch = loadTs("coreLaunchScreen.ts", {}, new Map());
  assert.equal(launch.launchTask(["ShowInterstitials"]), "controller");
  assert.equal(launch.launchTask(["ShowEula"]), "hand-back", "a real question still hands the screen back");
  assert.equal(launch.launchTask(["ShowLaunchOption"]), "hand-back");
  const css = part(sheet, "launch-controls-overview-3422");
  assert.match(css, /div:is\(html\[data-core-game-launching\] \*\):has\(> div > :is\(video:has\(> source:is\(\[src\*="\/movies\/controller_generic"\]/);
  assert.match(css, /img:is\(\[src\*="\/images\/controller_generic"\],\[src\*="\/images\/steamdeck\."\],\[src\*="\/images\/steam_controller_still"\]\)\)\)\{display:none !important\}/);
  assert.doesNotMatch(css, /\[class\*=/);
});

