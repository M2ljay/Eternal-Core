// Eternal Core 3.5.3 (Mark V Wave 1 Quick switch, Wave 2 Players): core3503Players.ts (pure), its runtime and the panel's
// wiring. Source regexes normalise CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const source = file => readFileSync(join(plugin, "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value));
const cache = new Map();
const pl = loadTs("core3503Players.ts", {}, cache);
const quick = loadTs("coreQuickPanel.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const en = pl.playersWords("en");

// ---- Quick switch ----
const SHORTCUT = 1073741824;
const apps = [
  { appid: 10, display_name: "Old Game", app_type: 1, rt_last_time_played: 100 },
  { appid: 20, display_name: "Hades", app_type: 1, rt_last_time_played: 500 },
  { appid: 3000000001, display_name: "Super Metroid (SNES)", app_type: SHORTCUT, rt_last_time_played: 900 },
  { appid: 30, display_name: "Proton Experimental", app_type: 4, rt_last_time_played: 1000 },
  { appid: 40, display_name: "Celeste", app_type: 1, rt_last_time_played: 700 },
  { appid: 50, display_name: "Never played", app_type: 1, rt_last_time_played: 0 },
];
test("Quick switch: the last three games played, newest first; tools never, shortcuts (ROMs) yes", () => {
  const games = pl.quickSwitchGames(apps, 0);
  assert.deepEqual(games.map(game => [game.appid, game.shortcut, game.running]), [[3000000001, true, false], [40, false, false], [20, false, false]]);
  assert.equal(games.length, pl.QUICK_SWITCH_LIMIT);
  // A Map (Steam's allApps can be one) reads the same.
  assert.deepEqual(pl.quickSwitchGames(new Map(apps.map(app => [app.appid, app])), 0).map(game => game.appid), [3000000001, 40, 20]);
  assert.deepEqual(plain(pl.quickSwitchGames([], 0)), []);
  assert.deepEqual(plain(pl.quickSwitchGames(undefined, 0)), []);
});
test("Quick switch: the running game is marked, and kept first when Steam's times put it lower", () => {
  assert.equal(pl.quickSwitchGames(apps, 40).find(game => game.appid === 40).running, true);
  const games = pl.quickSwitchGames(apps, 10);
  assert.deepEqual(games.map(game => game.appid), [10, 3000000001, 40]);
  assert.equal(games[0].running, true);
});
test("Quick switch: Resume the running game, start when nothing runs, ask first when another game runs", () => {
  assert.equal(pl.quickSwitchPlan({ appid: 40 }, 40), "resume");
  assert.equal(pl.quickSwitchPlan({ appid: 40 }, 0), "launch");
  assert.equal(pl.quickSwitchPlan({ appid: 40 }, 20), "confirm");
  const text = pl.confirmText(en, "Hades", "Celeste\u0007");
  assert.equal(text.body, "Close Hades and start Celeste?");
  assert.equal(text.title, "Switch games?");
  assert.equal(pl.closeVerdict({ running: 20, closing: 20, elapsedMs: 100 }), "wait");
  assert.equal(pl.closeVerdict({ running: 0, closing: 20, elapsedMs: 100 }), "closed");
  assert.equal(pl.closeVerdict({ running: 99, closing: 20, elapsedMs: 100 }), "other", "something else runs: nothing is started");
  assert.equal(pl.closeVerdict({ running: 20, closing: 20, elapsedMs: pl.CLOSE_WAIT_MS }), "timeout");
});
test("Quick switch: the tallest Quick panel with three games still fits the TV's 1080p screen and 4K", () => {
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true, brightness: true });
  for (const [height, scale] of [[1080, quick.TV_SCALE], [2160, 2 * quick.TV_SCALE]]) {
    assert.ok(pl.quickPanelFitsWithSwitch(tallest, 3, height, scale), `${height}: ${quick.quickPanelHeight(tallest) + pl.quickSwitchHeight(3)} <= ${quick.quickAccessContentHeight(height, scale)}`);
  }
  assert.equal(pl.quickSwitchHeight(0), 0, "no block without games");
  assert.equal(pl.quickSwitchHeight(9), pl.quickSwitchHeight(3));
});

// ---- Players ----
const controllers = [
  { nControllerIndex: 2, strName: "DualSense Wireless Controller", eControllerType: 45, eRumblePreference: 1, bWireless: true },
  { nControllerIndex: 0, strName: "Xbox Wireless Controller", eControllerType: 32, eRumblePreference: 0, bWireless: false },
  { nControllerIndex: 5, strName: "Steam Deck", eControllerType: 4, bRemoteDevice: true },
  { nControllerIndex: 6, strName: "Pad 4" }, { nControllerIndex: 7, strName: "Pad 5" },
];
test("Players: P1 to P4 in Steam's order with battery, charging, connection and rumble", () => {
  const rows = pl.playersModel(controllers, index => ({ 2: 81.6, 0: 15 })[index], index => (index === 2 ? true : undefined));
  assert.equal(rows.length, 4, "at most four players");
  assert.deepEqual(rows.map(row => [row.player, row.index, row.connection, row.battery, row.charging, row.rumble]),
    [[1, 2, "wireless", 82, true, false], [2, 0, "usb", 15, undefined, true], [3, 5, "remote", undefined, undefined, true], [4, 6, "", undefined, undefined, true]]);
  assert.deepEqual(rows.map(row => [row.up, row.down]), [[false, true], [true, true], [true, true], [true, false]]);
  assert.equal(rows[0].art, "dualsense");
  assert.equal(pl.playerMeta(rows[0], en), "Wireless · 82% · Charging");
  assert.equal(pl.playerMeta(rows[3], en), "", "nothing Steam did not say");
  assert.equal(pl.batteryTone(rows[1].battery), "low");
  assert.deepEqual(plain(pl.playersModel(undefined, () => undefined, () => undefined)), []);
});
test("Players: move up / down swaps with the neighbour; rumble toggles Steam's setting; charging read from battery messages", () => {
  const rows = [{ index: 2 }, { index: 0 }, { index: 5 }];
  assert.deepEqual(plain(pl.movePlan(rows, 0, "up")), { a: 0, b: 2 });
  assert.deepEqual(plain(pl.movePlan(rows, 0, "down")), { a: 0, b: 5 });
  assert.equal(pl.movePlan(rows, 2, "up"), undefined);
  assert.equal(pl.movePlan(rows, 5, "down"), undefined);
  assert.equal(pl.movePlan(rows, 9, "up"), undefined);
  assert.equal(pl.nextRumbleSetting(0), 1); assert.equal(pl.nextRumbleSetting(1), 2);
  assert.deepEqual(plain(pl.chargingUpdates({ nControllerIndex: 3, bCharging: true })), [{ index: "3", charging: true }]);
  assert.deepEqual(plain(pl.chargingUpdates([{ nControllerIndex: 1, eBatteryState: "Discharging" }, { nControllerIndex: 2, nBatteryLevel: 50 }])), [{ index: "1", charging: false }]);
  assert.deepEqual(plain(pl.chargingUpdates(null)), []);
});

// ---- Words and sheet ----
test("Words: Core's 12 languages, complete, no plumbing words", () => {
  assert.deepEqual(pl.playersLanguages.sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const keys = Object.keys(en).sort();
  for (const language of pl.playersLanguages) {
    const words = pl.playersWords(language);
    assert.deepEqual(Object.keys(words).sort(), keys, language);
    for (const [key, value] of Object.entries(words)) if (typeof value === "string") assert.ok(value.length > 0, `${language}.${key}`);
    assert.match(words.confirmBody, /\{running\}/); assert.match(words.confirmBody, /\{next\}/);
    assert.doesNotMatch(JSON.stringify(words), /Decky|Playhub|plugin/i, language);
  }
  assert.equal(pl.playersWords("ua").players, pl.playersWords("uk").players);
  assert.equal(pl.playersWords("xx-YY").players, "Players");
});
test("Sheet: crimson, the #4B545D plate, sharp art; no Steam blue, no substring class selector, no :has()", () => {
  const css = pl.players3503Css({ focusRow: "background-color:#4B545D !important", focusUnder: "background-color:#4B545D !important", gutterPx: 15 });
  assert.match(css, /#E0314A/);
  assert.match(css, /#4B545D/);
  assert.match(css, /\.core-qs-art > img[^{]*\{[^}]*object-fit:cover[^}]*filter:none[^}]*opacity:1/);
  assert.doesNotMatch(css, /:has\(/);
  assert.doesNotMatch(css, /\[class\*=/);
  assert.doesNotMatch(css, /#1a9fff|76, ?180, ?255/i);
  for (const file of ["core3503Players.ts", "core3503PlayersRuntime.ts", "CoreQuickSwitch3503.tsx"]) {
    assert.doesNotMatch(source(file), /gold/i, file);
    assert.doesNotMatch(source(file), /:has\(|\[class\*=/, file);
  }
});

// ---- Tour checks ----
const page = html => {
  const doc = new JSDOM(`<!doctype html><html><body>${html}</body></html>`).window.document;
  for (const node of doc.querySelectorAll("*")) node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 });
  return doc;
};
const qsRow = (app, plan, img) => `<button class="core-qs-row" data-core-quick-switch-app="${app}" data-core-quick-switch-plan="${plan}"><span class="core-qs-art">${img}</span></button>`;
test("Tour: quickSwitch3503 records rows and art, players3503 the controllers listed", () => {
  const doc = page(`<div data-core-quick-layout="x23"><div data-core-quick-switch="3">${qsRow(40, "resume", "<img>")}${qsRow(20, "switch", "<img>")}${qsRow(10, "switch", "<svg></svg>")}</div></div>`);
  for (const img of doc.querySelectorAll("img")) { Object.defineProperty(img, "complete", { value: true }); Object.defineProperty(img, "naturalWidth", { value: 460 }); }
  const ok = pl.checks3503Players(doc).find(result => result.id === "quickSwitch3503");
  assert.equal(ok.ok, true);
  assert.match(ok.where, /3 row\(s\) of 3 given, art 2 loaded, 1 glyph, running 40/);
  const broken = page(`<div data-core-quick-layout="x23"><div data-core-quick-switch="1">${qsRow(40, "switch", "<img>")}</div></div>`);
  Object.defineProperty(broken.querySelector("img"), "complete", { value: true });
  assert.equal(pl.checks3503Players(broken)[0].ok, false);
  assert.equal(pl.checks3503Players(page('<div data-core-quick-layout="x23"></div>'))[0].ok, false, "the block is missing");
  assert.deepEqual(plain(pl.checks3503Players(page("<div></div>"))), [], "nothing to check elsewhere");
  const players = page('<div data-core-quick-panel="players" data-core-players-steam="2"><button data-core-player-row="true" data-core-player="1" data-core-player-name="DualSense" data-core-player-picture="glyph" data-core-player-battery="80%" data-core-player-connection="wireless"></button><button data-core-player-row="true" data-core-player="2"></button></div>');
  const listed = pl.checks3503Players(players).find(result => result.id === "players3503");
  assert.equal(listed.ok, true);
  assert.match(listed.where, /P1 DualSense \(glyph, battery 80%, wireless\)/);
  const short = page('<div data-core-quick-panel="players" data-core-players-steam="3"><button data-core-player-row="true" data-core-player="1"></button></div>');
  assert.equal(pl.checks3503Players(short)[0].ok, false);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3503Players\(doc\)/);
});
test("Tour: the Quick Access pass captures the Players pane after Usage", () => {
  assert.equal(tour.QAM_PLAYERS_KEY, "qam-core-players");
  assert.deepEqual(plain(tour.FALLBACK_PAGES.qam), ["qam-notifications", "qam-core", tour.QAM_USAGE_KEY, tour.QAM_PLAYERS_KEY, tour.QAM_SEARCH_KEY, tour.QAM_GAME_SETTINGS_KEY, "qam-jarvis"]);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /pane === "players"( \|\| pane === "game")?\) requestQuickPane\(pane\)/, "3.5.4 adds the game pane (Core game settings)");
});

// ---- Wiring ----
test("Wiring: Quick switch at the top of Quick Access > Core, Players on the title line and as a pane", () => {
  const center = source("ControlCenter.tsx");
  const panel = center.slice(center.indexOf("function QuickPanel("), center.indexOf("function QuickHeaderRow("));
  const at = panel.indexOf("<QuickSwitchSection locale={locale} />");
  assert.ok(at > panel.indexOf("<QuickHeaderRow>{headerButtons}</QuickHeaderRow>") && at < panel.indexOf('data-core-quick="audio" data-core-volume-source'), "after the title row, before Audio");
  assert.match(panel, /<PlayersHeaderButton locale=\{locale\} onOpen=\{\(\) => setPane\("players"\)\} \/>/);
  assert.match(panel, /if \(pane === "players"\) return <PlayersPane locale=\{locale\} onBack=\{\(\) => setPane\("main"\)\} \/>;/);
  assert.match(source("coreQuickPanel.ts"), /export type QuickPane = [^;]*"players"/);
});
test("Wiring: a running game is closed only from the confirm's OK, with Steam's own calls", () => {
  const view = source("CoreQuickSwitch3503.tsx");
  const runtime = source("core3503PlayersRuntime.ts");
  // switchGame (the only TerminateApp) is called in exactly one place: the ConfirmModal's onOK.
  assert.equal((view.match(/switchGame\(/g) ?? []).length, 1);
  assert.match(view, /showModal\(<ConfirmModal [^>]*\s+onOK=\{\(\) => \{\s+setBusy\(true\);\s+void switchGame\(running, game\.appid\)/);
  assert.match(view, /if \(typeof showModal !== "function" \|\| !ConfirmModal\) return;/, "no confirm dialog: nothing is closed");
  assert.equal((runtime.match(/TerminateApp\(/g) ?? []).length, 1);
  assert.ok(runtime.indexOf("TerminateApp(") > runtime.indexOf("export async function switchGame("));
  assert.match(runtime, /steam\.RunGame\(gameIdOf\(appid\), "", -1, 100\)/);
  assert.ok(!/TerminateApp/.test(source("ControlCenter.tsx")));
});
test("Wiring: Players reuses the Control Map's reader (battery, picture, pulse) and Steam's own controller calls", () => {
  const runtime = source("core3503PlayersRuntime.ts");
  assert.match(runtime, /from "\.\/core3502ControlRuntime"/);
  for (const call of ["SwapControllerOrder(plan.a, plan.b)", "SetControllerRumbleSetting(index, next)", "IdentifyController(index)", 'openControllerAction("settings"', "RegisterForControllerListChanges"]) assert.ok(runtime.includes(call), call);
  assert.doesNotMatch(runtime, /RegisterForControllerBatteryChanges/, "the battery messages are registered once, by the Control Map's runtime");
  const control = source("core3502ControlRuntime.ts");
  assert.match(control, /export function pictureFor\(/);
  assert.match(control, /export function pingController\(/);
  assert.match(control, /pingController\(p1\.index\); return "ping";/, "the Control Map's ping is the same pulse");
  assert.match(source("coreNotify.ts"), /new \(globalThis as any\)\.CustomEvent\("core:controller-notice"\)/);
  assert.match(runtime, /CONTROLLER_NOTICE_EVENT = "core:controller-notice"/);
});
