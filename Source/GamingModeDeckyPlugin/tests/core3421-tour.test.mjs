// Eternal Core 3.4.21: the UI Tour's guard and probes.
// - Y9 (tour 3.4.20 39-41: the screensaver came up and "woken, still up after 2.5 s"): the hold now finds Steam's real
//   delay keys (system_idle_screensaver_ac_sec / _battery_sec) and writes through Steam's setting writer; the refusal and
//   the capture's wake end a screensaver the way Steam does (Screensaver.ForceScreensaver({ enabled: false })), at once
//   on Steam's own "started" notification.
// - Y10 (game-parity "not measured: tab row, Play" on both pages): the probe read Steam's 1 x 1 SharedJSContext.
// - Y18 (61-67 all on the Jarvis tab): Decky's tab is asked back for the plugin captures, which must show neither Core's
//   nor Jarvis's page.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const awake = loadTs("coreTourAwake.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const snapshot = loadTs("coreUiSnapshot.ts", { "./decky": {} }, cache);
const decky = loadTs("deckyNativeTabPreference.ts", {}, cache);

const memoryStorage = () => { const memory = new Map(); return { memory, getItem: key => memory.has(key) ? memory.get(key) : null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) }; };

test("Y9: the hold finds Steam's own delay keys (both) and writes through Steam's writer; release gives both back", () => {
  // Steam's settings store as the client has it: no setter method of its own (CSettingsStore), the keys of its message.
  const store = { clientSettings: { screensaver_current_id: "Core Starfield", system_idle_screensaver_ac_sec: 600, system_idle_screensaver_battery_sec: 300, system_idle_suspend_ac_sec: 1800 } };
  const written = [];
  const writer = (key, value) => { written.push([key, value]); store.clientSettings[key] = value; };
  const storage = memoryStorage();
  assert.deepEqual(awake.screensaverDelayKeys(store), ["system_idle_screensaver_ac_sec", "system_idle_screensaver_battery_sec"], "never the suspend delay");
  assert.equal(awake.holdScreensaver(store, storage), undefined, "without a writer nothing can be held (3.4.20 held nothing)");
  const hold = awake.holdScreensaver(store, storage, writer);
  assert.deepEqual(plain(hold), { key: "system_idle_screensaver_ac_sec", value: 600, more: [{ key: "system_idle_screensaver_battery_sec", value: 300 }] });
  assert.equal(store.clientSettings.system_idle_screensaver_ac_sec, awake.SCREENSAVER_HOLD_VALUE);
  assert.equal(store.clientSettings.system_idle_screensaver_battery_sec, awake.SCREENSAVER_HOLD_VALUE);
  // Steam's interface reloads mid-tour: Core's next start gives both back.
  assert.equal(awake.releaseStaleHold(store, storage, writer), true);
  assert.equal(store.clientSettings.system_idle_screensaver_ac_sec, 600);
  assert.equal(store.clientSettings.system_idle_screensaver_battery_sec, 300);
  assert.ok(!storage.memory.has(awake.SCREENSAVER_HOLD_KEY));
});

test("Y9: refused and woken the way Steam ends a screensaver, at once on Steam's notification; the writer found beside the store", () => {
  const saver = source("circlesScreensaver.ts");
  assert.match(saver, /await currentService\.ForceScreensaver\(\{enabled:false\}\)/, "Screensaver.ForceScreensaver false, as Steam's own input-blocked handler");
  assert.match(saver, /async function refuse\(\)\{await dismissScreensaver\(\);await nudgeActivity\(/);
  assert.match(saver, /RegisterForNotifyActiveStateChanged\?\.\(\(message:any\)=>\{\r?\n?\s*try\{if\(message\?\.Body\?\.\(\)\?\.active\?\.\(\)&&tourRunning\(Date\.now\(\)\)\)/, "refused the moment it starts while a tour runs");
  assert.match(saver, /unregister\(\);restore\(\);/, "the notification is released on unload");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /wake: async \(\) => \{ await dismissScreensaver\(\); return keepAlive\.wake\(\); \}/);
  assert.match(panel, /releaseStaleHold\(screensaverSettingsStore\(\), window\.localStorage, clientSettingWriter\(\)\)/);
  // The writer test: Steam's writer serialises and calls SteamClient.Settings.SetSetting; anything else is not it.
  const shared = loadTs("circlesScreensaver.ts", { "./decky": { DFL: {} }, "./controlBackend": { call: async () => ({}) }, "./coreScreensaverDefault": { applyStarfieldDefault() {}, createScreensaverControl: () => ({}) },
    "./coreSaverCards": { saverModeSetting: { get: () => "bounce" }, saverCards: () => [], readCardSources: () => ({}) }, "./coreLookLocale": { coreLookCopy: () => ({}) } }, new Map());
  assert.equal(shared.isSettingWriter(function J9(e, t) { const n = {}; return SteamClient.Settings.SetSetting(n); }), true);
  assert.equal(shared.isSettingWriter((key) => key), false);
  assert.equal(shared.isSettingWriter(undefined), false);
});

// A document as the tour's snapshot reads it: its window size, and rects for what is on screen.
function gameDoc({ width, height, rows = [], plays = [], header }) {
  const dom = new JSDOM(`<html data-core-page="game"><body>${header ? '<div class="_H"></div>' : ""}${rows.map(() => '<div class="_TR"></div>').join("")}${plays.map(() => '<button class="_PLAY"></button>').join("")}</body></html>`);
  const win = dom.window;
  Object.defineProperty(win, "innerWidth", { value: width });
  Object.defineProperty(win, "innerHeight", { value: height });
  const set = (element, [left, top, w, h]) => { element.getBoundingClientRect = () => ({ left, top, right: left + w, bottom: top + h, width: w, height: h }); };
  win.document.querySelectorAll("._TR").forEach((element, i) => set(element, rows[i]));
  win.document.querySelectorAll("._PLAY").forEach((element, i) => set(element, plays[i]));
  if (header) set(win.document.querySelector("._H"), [0, 0, width, 40]);
  return win.document;
}

test("Y10: the parity probe reads the document that shows the game page, never Steam's 1 x 1 SharedJSContext", () => {
  const shared = gameDoc({ width: 1, height: 1 });
  const bpm = gameDoc({ width: 1348, height: 758, rows: [[45, 98, 1258, 58]], plays: [[38, 659, 126, 42]], header: true });
  const dom = { header: "._H", tabRow: "._TR", play: "._PLAY" };
  assert.equal(checks.gameGeometry(shared, dom), undefined, "no page in a 1 x 1 window, whatever its route");
  const games = [shared, bpm].map(doc => checks.gameGeometry(doc, dom)).filter(Boolean);
  const picked = snapshot.gameGeometryPick(games);
  assert.deepEqual(plain(picked), { rom: false, topBar: true, seen: { rows: 1, plays: 1 }, tabRowTop: 98, play: { left: 38, top: 659, width: 126, height: 42 } });
  // Of two readable documents the measured one wins; a tie keeps the first.
  assert.equal(snapshot.gameGeometryPick([{ rom: false, topBar: true, seen: { rows: 0, plays: 0 } }, picked]), picked);
  assert.equal(snapshot.gameGeometryPick([]), undefined);
  // Steam's row read inside its details container first, else anywhere.
  assert.equal(checks.gameGeometry(bpm, { ...dom, steamContainer: "._NOPE" }).tabRowTop, 98);
  assert.match(source("coreUiSnapshot.ts"), /const game = gameGeometryPick\(games\);/);
});

test("Y18: Decky's tab is asked back for the plugin captures and retired again; each capture must show the plugin's page", () => {
  const tabs = [{ key: 0x50484B }, { key: 999 }, { key: 0 }];
  assert.equal(decky.filterNativeDeckyTabs(tabs).length, 2, "retired");
  decky.setDeckyTabTourReveal(true);
  assert.equal(decky.isDeckyTabTourRevealed(), true);
  assert.equal(decky.filterNativeDeckyTabs(tabs).length, 3, "kept for the tour");
  assert.equal(decky.deckyTabFilterState(), "kept: UI Tour");
  assert.equal(globalThis[Symbol.for("core.decky-tab.tour-reveal.v1")], true, "shared with the import-free standalone host");
  decky.setDeckyTabTourReveal(false);
  assert.equal(decky.filterNativeDeckyTabs(tabs).length, 2);
  assert.match(source("deckyHostStandalone.ts"), /if \(tourRevealed\(\)\) return;/, "the render path's removal stands down too");
  const engine = source("coreUiTour.ts");
  assert.match(engine, /safe\(\(\) => deps\.steam\.revealDeckyTab\?\.\(true\), undefined\);/);
  assert.match(engine, /\} finally \{ safe\(\(\) => deps\.steam\.revealDeckyTab\?\.\(false\), undefined\); \}/);
  assert.match(engine, /expect: \{ sideMenu: 2, qamTab: DECKY_QAM_TAB, deckyPlugin: name, selected: \(\) => isPage\(DECKY_QAM_TAB\) \}/, "Jarvis's page no longer passes as a plugin's");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /revealDeckyTab: on => \{ setDeckyTabTourReveal\(on\); \}/);
  assert.match(panel, /try \{ setDeckyTabTourReveal\(false\); \} catch/, "retired again whatever ends the tour");
});
