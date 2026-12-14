// Eternal Core 3.5.2 (Mark V milestone 4): the in-game Controller menu (Control Map, core3502Control.ts and its runtime),
// the achievements leftovers (core3502Achievements.ts: the rarity ladder on game pages, Library > Completed's crest), and
// the auto-screenshot finding (Steam exposes no screenshot call). Source regexes normalise CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const source = file => readFileSync(join(plugin, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const cm = loadTs("core3502Control.ts", {}, cache);
const ach = loadTs("core3502Achievements.ts", {}, cache);
const rarity = loadTs("coreRarity.ts", {}, cache);
const words = cm.controlMapWords("en");

// ---- Controllers and buttons ----
test("Control Map: Steam's controller list read in its own order, with family, art, rumble and gyro", () => {
  const list = [
    { nControllerIndex: 2, strName: "DualSense Wireless Controller", eControllerType: 45, eRumblePreference: 1, unCapabilities: 1 << 11 },
    { nControllerIndex: 0, strName: "Xbox Wireless Controller", eControllerType: 32, eRumblePreference: 0, unCapabilities: 0 },
    { nControllerIndex: 2, strName: "dup" },
    { strName: "no index" },
  ];
  const seen = cm.readControllers(list);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.map(c => [c.index, c.family, c.art, c.rumble, c.gyro]), [[2, "playstation", "dualsense", 1, true], [0, "xbox", "xbox", 0, false]]);
  assert.equal(cm.controllerFamily(4, "Steam Deck"), "steam");
  assert.equal(cm.controllerFamily(38, ""), "nintendo");
  assert.equal(cm.controllerFamily(0, "8BitDo 64 Controller"), "nintendo");
  assert.equal(cm.controllerFamily(0, "Mystery pad", true), "nintendo");
  assert.equal(cm.controllerFamily(0, "Mystery pad"), "generic");
  assert.equal(cm.rumbleOn(0), true); assert.equal(cm.rumbleOn(1), false);
  assert.equal(cm.nextRumble(0), 1); assert.equal(cm.nextRumble(2), 1); assert.equal(cm.nextRumble(1), 2);
});

test("Control Map: controller-aware labels and columns (grips only on Steam's controllers)", () => {
  assert.equal(cm.buttonLabel("south", "playstation"), "✕");
  assert.equal(cm.buttonLabel("south", "nintendo"), "B");
  assert.equal(cm.buttonLabel("lt", "nintendo"), "ZL");
  assert.equal(cm.buttonLabel("lb", "xbox"), "LB");
  assert.equal(cm.buttonLabel("view", "playstation"), "Create");
  assert.deepEqual(cm.columnButtons("extra", "xbox"), ["view", "menu", "l3", "r3"]);
  assert.deepEqual(cm.columnButtons("extra", "steam"), ["view", "menu", "l3", "r3", "l4", "r4", "l5", "r5"]);
  assert.equal(cm.columnButtons("face", "xbox").length, 8);
});

test("Control Map: glyph and binding words name buttons; remaps are another button, a key or the mouse", () => {
  const cases = [["button_a.svg", "south"], ["Cross", "south"], ["shoulder_l", "lb"], ["Left Bumper", "lb"], ["Right Trigger", "rt"], ["DPad Up", "up"], ["dpad_left.png", "left"],
    ["Left Stick Click", "l3"], ["Right Stick", "rstick"], ["Select", "view"], ["Start", "menu"], ["L4", "l4"], ["Triangle", "north"], ["Left Trackpad", undefined], ["Jump", undefined]];
  for (const [text, want] of cases) assert.equal(cm.buttonFromWords(text), want, text);
  assert.equal(cm.isRemapped("south", "A Button"), false);
  assert.equal(cm.isRemapped("south", "Jump"), false, "a game's own action name is not a remap");
  assert.equal(cm.isRemapped("south", "Left Bumper"), true);
  assert.equal(cm.isRemapped("lb", "Space Bar"), true);
  assert.equal(cm.isRemapped("rt", "Left Mouse Click"), true);
  assert.equal(cm.isRemapped("west", "E"), true, "a single key");
});

test("Control Map: the map shows Steam's bindings when its summary gives them, the buttons as the game sets them otherwise", () => {
  const none = cm.buildColumns("xbox", new Map(), words);
  assert.deepEqual(none.map(c => c.title), ["Face & Action", "Shoulders & Triggers", "Shortcuts & Extra"]);
  assert.ok(none.every(c => c.rows.every(r => !r.known && !r.remapped && r.action === words.native)));
  const steam = cm.bindingsFromSummary([{ glyph: "button_a.svg", action: "Jump" }, { glyph: "button_a", action: "dup" }, { glyph: "shoulder_l", action: "Space" }, { glyph: "button_y", action: "--" }, { glyph: "?", action: "x" }]);
  assert.equal(steam.size, 3);
  const cols = cm.buildColumns("xbox", steam, words);
  const row = id => cols.flatMap(c => c.rows).find(r => r.id === id);
  assert.deepEqual([row("south").action, row("south").remapped], ["Jump", false]);
  assert.deepEqual([row("lb").action, row("lb").remapped], ["Space", true]);
  assert.equal(row("north").action, words.unbound);
  const model = cm.controlMapModel({ controllers: cm.readControllers([{ nControllerIndex: 0, strName: "Xbox Controller", eControllerType: 32 }]), pairs: [], layoutName: "", layouts: [], battery: 84 }, words);
  assert.equal(model.source, "buttons"); assert.equal(model.footer, words.fromButtons);
  assert.equal(model.battery, "84%"); assert.equal(model.player, "P1"); assert.equal(model.layout, "Steam Input");
  assert.equal(model.picture, undefined);
  assert.equal(cm.controlMapModel({ controllers: [], pairs: [], layoutName: "", layouts: [], picture: "not base64!" }, words).picture, undefined);
});

// ---- Quick Controls ----
test("Control Map: quick controls answer to X, Y, LB, RB and View; A and B stay Steam's", () => {
  const G = cm.GAMEPAD;
  assert.equal(cm.quickForButton(G.SECONDARY), "preset");
  assert.equal(cm.quickForButton(G.OPTIONS), "swap");
  assert.equal(cm.quickForButton(G.BUMPER_LEFT), "rumble");
  assert.equal(cm.quickForButton(G.BUMPER_RIGHT), "gyro");
  assert.equal(cm.quickForButton(G.SELECT), "ping");
  assert.equal(cm.quickForButton(G.OK), undefined);
  assert.equal(cm.quickForButton(G.CANCEL), undefined);
  assert.equal(cm.quickForButton(10), undefined, "directions stay Steam's");
  assert.equal(cm.quickKey("edit", "playstation"), "✕", "Edit bindings is Steam's A on the row");
});

test("Control Map: layouts from Steam's list (no community ones), cycled; swap needs two controllers", () => {
  const msgs = [
    { appID: 10, URL: "a", Title: "Official", eExportType: 5, bSelected: true },
    { appID: 10, URL: "b", Title: "Community", eExportType: 3 },
    { appID: 10, URL: "c", Title: "Gamepad", eExportType: 4 },
    { appID: 11, URL: "d", Title: "Other game", eExportType: 4 },
    { appID: 10, URL: "a", Title: "dup", eExportType: 5 },
  ];
  const list = cm.layoutsFrom(msgs, 10);
  assert.deepEqual(list.map(l => l.url), ["a", "c"]);
  assert.equal(cm.nextLayout(list).url, "c");
  assert.equal(cm.nextLayout([list[0]]), undefined);
  assert.equal(cm.nextLayout(list.map(l => ({ ...l, selected: false }))).url, "a");
  const two = cm.readControllers([{ nControllerIndex: 3, strName: "a" }, { nControllerIndex: 1, strName: "b" }]);
  assert.deepEqual(cm.swapPlan(two), { a: 3, b: 1 });
  assert.equal(cm.swapPlan(two.slice(0, 1)), undefined);
  const rows = cm.quickRows(two.slice(0, 1), { layouts: [], layoutName: "", gyroOn: undefined }, words);
  assert.deepEqual(rows.map(r => r.id), ["preset", "swap", "rumble", "gyro", "ping", "edit"]);
  assert.equal(rows.find(r => r.id === "swap").enabled, false);
  assert.equal(rows.find(r => r.id === "preset").value, words.noLayouts);
});

// ---- Rendering ----
const dom = () => new JSDOM("<!doctype html><html><body></body></html>").window.document;
test("Control Map: rendered as three columns and six quick controls, crimson marks on remaps, glyph without a photo", () => {
  const doc = dom();
  const card = doc.createElement("div");
  card.appendChild(doc.createElement("style"));
  doc.body.appendChild(card);
  const controllers = cm.readControllers([{ nControllerIndex: 0, strName: "DualSense", eControllerType: 45 }]);
  const model = cm.controlMapModel({ controllers, pairs: [{ glyph: "shoulder_l", action: "Space" }], layoutName: "Gamepad", layouts: [], battery: 50 }, words);
  assert.equal(cm.renderControlMap(doc, card, model), true);
  assert.equal(cm.renderControlMap(doc, card, model), false, "the same model is not redrawn");
  assert.equal(card.querySelectorAll("style").length, 1, "the keyframes stay");
  assert.equal(card.querySelectorAll(".ccm-col").length, 3);
  assert.equal(card.querySelectorAll(".ccm-qc").length, 6);
  assert.equal(card.querySelectorAll(".ccm-row[data-core-remapped]").length, 1);
  assert.equal(card.querySelector(".ccm-row[data-core-remapped] .ccm-key").textContent, "L1");
  assert.ok(card.querySelector(".ccm-pic svg"), "Core's own glyph");
  assert.equal(card.getAttribute(cm.CONTROL_MAP_PICTURE_ATTRIBUTE), "glyph");
  assert.equal(card.getAttribute(cm.CONTROL_MAP_SOURCE_ATTRIBUTE), "steam:1");
  assert.equal(card.querySelector(".ccm-side > .ccm-title").textContent, "Quick controls");
  assert.deepEqual(Array.from(card.querySelectorAll(".ccm-chip")).map(n => n.textContent), ["Gamepad", "P1", "50%"]);
  const photo = cm.controlMapModel({ controllers, pairs: [], layoutName: "", layouts: [], picture: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB" }, words);
  cm.renderControlMap(doc, card, photo);
  assert.equal(card.querySelector(".ccm-pic img").getAttribute("src").startsWith("data:image/png;base64,"), true);
  assert.equal(card.getAttribute(cm.CONTROL_MAP_PICTURE_ATTRIBUTE), "photo");
  let undo;
  cm.flashQuick(card, "rumble", run => { undo = run; });
  assert.ok(card.querySelector(`.ccm-qc[data-core-qc="rumble"][${cm.CONTROL_MAP_FLASH_ATTRIBUTE}]`));
  undo();
  assert.equal(card.querySelector(`[${cm.CONTROL_MAP_FLASH_ATTRIBUTE}]`), null);
});

test("Control Map: Steam's summary rows read as glyph and binding pairs", () => {
  const doc = dom();
  doc.body.innerHTML = '<div id="pane"><div class="sc"><span class="ig"><img src="/glyphs/shoulder_l.svg" alt=""></span>Space Bar</div><div class="sc"><span class="ig">A</span>A Button</div></div>';
  const pairs = cm.summaryPairs(doc.getElementById("pane"), ".sc", ".ig");
  assert.deepEqual(pairs, [{ glyph: "shoulder_l.svg", action: "Space Bar" }, { glyph: "A", action: "A Button" }]);
  assert.deepEqual(cm.summaryPairs(doc.getElementById("pane"), undefined, ".ig"), []);
  const map = cm.bindingsFromSummary(pairs);
  assert.equal(map.get("lb"), "Space Bar");
  assert.equal(map.get("south"), "A Button");
});

test("Control Map: the sheet is plain black, Option B, without relational or substring selectors", () => {
  const css = cm.controlMap3502Css({ root: "html[data-core-ui]", imp: b => Object.entries(b).map(([k, v]) => `${k}:${v} !important`).join(";"), focusAttribute: "data-core-ingame-focus" });
  assert.match(css, /\.core-control-map:is\(html\[data-core-ingame-focus="controller"\] \*\):not\(#core-3502-cm\):not\(#core-3502-cm-b\):not\(#core-3502-cm-c\)\{display:flex !important/);
  assert.match(css, /background-color:#000000 !important/);
  assert.match(css, /left:var\(--core-control-map-left, 30vw\) !important/);
  assert.match(css, /pointer-events:none !important/);
  assert.match(css, /\[data-core-remapped\] \.ccm-key\{[^}]*border-color:#E0314A/);
  assert.doesNotMatch(css, /gradient/, "no ramp without the edge bar handed in");
  const edged = cm.controlMap3502Css({ root: "html[data-core-ui]", imp: b => Object.entries(b).map(([k, v]) => `${k}:${v} !important`).join(";"), focusAttribute: "data-core-ingame-focus", edge: { "background-image": "EDGE" } });
  assert.match(edged, /\[data-core-qc-flash\]\{[^}]*background-image:EDGE !important;background-color:#4B545D/);
  assert.doesNotMatch(css, /:has\(|\[class\*=|\[class\^=/);
  assert.doesNotMatch(css, /#1A9FFF|#1a9fff|starfield/i);
});

test("Control Map: words in Core's 12 languages, every key, no plumbing", () => {
  const keys = JSON.stringify(Object.keys(words).sort());
  assert.equal(cm.controlMapLanguages.length, 12);
  for (const language of cm.controlMapLanguages) {
    const w = cm.controlMapWords(language);
    assert.equal(JSON.stringify(Object.keys(w).sort()), keys, language);
    assert.equal(Object.keys(w.columns).length, 3);
    assert.doesNotMatch(JSON.stringify(w), /Decky|Playhub|CSS Loader|plugin/i, language);
  }
  assert.equal(cm.controlMapWords("ua-UA").preset, cm.controlMapWords("uk").preset);
  assert.equal(cm.controlMapWords("xx").preset, "Layout preset");
});

test("Control Map: the tour check records the source and the picture and fails when the panel is missing or not black", () => {
  const card = { getAttribute: name => ({ [cm.CONTROL_MAP_SOURCE_ATTRIBUTE]: "buttons", [cm.CONTROL_MAP_PICTURE_ATTRIBUTE]: "glyph" })[name] ?? null,
    getBoundingClientRect: () => ({ left: 360, top: 0, width: 1000, height: 1080 }), querySelectorAll: sel => ({ length: sel === ".ccm-col" ? 3 : 6 }) };
  const make = ({ focus = "controller", present = true, bg = "rgb(0, 0, 0)" } = {}) => ({
    documentElement: { getAttribute: name => (name === "data-core-ingame-focus" ? focus : null) },
    defaultView: { getComputedStyle: () => ({ display: "flex", backgroundColor: bg }) },
    querySelector: () => (present ? card : null),
  });
  assert.deepEqual(cm.checks3502Control(make({ focus: "list" })), []);
  const ok = cm.checks3502Control(make());
  assert.equal(ok[0].ok, true);
  assert.match(ok[0].where, /source buttons, picture glyph/);
  assert.equal(cm.checks3502Control(make({ present: false }))[0].ok, false);
  assert.match(cm.checks3502Control(make({ bg: "rgba(8, 10, 14, 0.86)" }))[0].why, /not plain black/);
});

// ---- Achievements leftovers ----
test("Rarity: a share line names one percentage; a progress line names a count", () => {
  assert.equal(ach.percentFromText("84.9% of players have this achievement"), 84.9);
  assert.equal(ach.percentFromText("Il 4,2 % dei giocatori"), 4.2);
  assert.equal(ach.percentFromText("You've unlocked 2/56 (4%)"), undefined);
  assert.equal(ach.percentFromText("10% and 20%"), undefined);
  assert.equal(ach.percentFromText("no number"), undefined);
  assert.deepEqual(ach.progressFromText("You've unlocked 56/56 (100%)"), { unlocked: 56, total: 56 });
  assert.equal(ach.progressFromText("3/0"), undefined);
  const w = { rare: "Rare", ultra: "Ultra rare", mastered: "Mastered" };
  assert.equal(ach.pillText("rare", w), "Rare");
  assert.equal(ach.pillText("ultra", w), "✦ Ultra rare");
  assert.equal(ach.pillText("standard", w), "");
});

function achievementsPage(html) {
  const { window } = new JSDOM(`<!doctype html><html><body>${html}</body></html>`);
  window.Element.prototype.getBoundingClientRect = function () {
    const card = this.classList.contains("card");
    return card ? { left: 100, top: 500, width: 860, height: 128, right: 960, bottom: 628 } : this.tagName === "BODY" ? { width: 1920, height: 3000 } : { left: 0, top: 0, width: 300, height: 30, right: 300, bottom: 30 };
  };
  return window.document;
}
test("Rarity: Steam's achievement cards on the ladder, a pill of Core's own, the 100% line Mastered", () => {
  const doc = achievementsPage(`
    <div id="sec"><div class="row"><span>You've unlocked 56/56 (100%)</span><div class="bar"></div></div>
    <div class="card"><img src="x"><div><div>SEES the Day</div><div>Joined the squad.</div><div class="share">84.9% of players have this achievement</div></div></div>
    <div class="card"><img src="y"><div><div>Rare one</div><div class="share">12% of players have this achievement</div></div></div>
    <div class="card"><img src="z"><div><div>Ultra</div><div class="share">1.4% of players have this achievement</div></div></div></div>`);
  const words = { rare: "Rare", ultra: "Ultra rare", mastered: "Mastered" };
  const result = ach.markSteamAchievements(doc.body, words);
  assert.equal(result.cards, 3);
  assert.deepEqual(result.tiers, { standard: 1, rare: 1, ultra: 1 });
  const cards = Array.from(doc.querySelectorAll(".card"));
  assert.deepEqual(cards.map(c => c.getAttribute("data-core-rarity")), ["standard", "rare", "ultra"]);
  assert.ok(cards.every(c => c.getAttribute(ach.RARITY_CARD_ATTRIBUTE) === "steam"));
  assert.deepEqual(Array.from(doc.querySelectorAll(`.${ach.RARITY_PILL_CLASS}`)).map(p => p.textContent), ["Rare", "✦ Ultra rare"]);
  assert.equal(doc.querySelector(".row").getAttribute("data-core-rarity"), "mastered");
  // A second pass adds nothing.
  ach.markSteamAchievements(doc.body, words);
  assert.equal(doc.querySelectorAll(`.${ach.RARITY_PILL_CLASS}`).length, 2);
});

test("Rarity: The Collector's ROM rows keep its own tier, else earned is Standard and locked Progress", () => {
  const doc = dom();
  doc.body.innerHTML = '<div class="romm-cheevo-row romm-cheevo-row-earned"></div><div class="romm-cheevo-row"></div><div class="romm-cheevo-row" data-core-rarity="rare"></div>';
  assert.equal(ach.markRomAchievements(doc.body), 3);
  assert.deepEqual(Array.from(doc.querySelectorAll(".romm-cheevo-row")).map(r => r.getAttribute("data-core-rarity")), ["standard", "progress", "rare"]);
  assert.equal(doc.querySelectorAll(`[${ach.RARITY_CARD_ATTRIBUTE}="rom"]`).length, 2);
});

test("Library > Completed: the root marked while Completed is the open tab, the covers crowned by the sheet", () => {
  const doc = dom();
  doc.body.innerHTML = '<div class="lib"><div class="tab sel" data-core-tab="completed"></div></div>';
  assert.equal(ach.markCompletedLibrary(doc, ".lib .tab.sel", true), true);
  assert.ok(doc.documentElement.hasAttribute(ach.COMPLETED_ATTRIBUTE));
  doc.querySelector(".tab").setAttribute("data-core-tab", "vr");
  assert.equal(ach.markCompletedLibrary(doc, ".lib .tab.sel", true), false);
  assert.equal(doc.documentElement.hasAttribute(ach.COMPLETED_ATTRIBUTE), false);
  doc.querySelector(".tab").setAttribute("data-core-tab", "completed");
  assert.equal(ach.markCompletedLibrary(doc, ".lib .tab.sel", false), false, "off the Library");
  const css = ach.achievements3502Css({ root: "html[data-core-ui]", imp: b => Object.entries(b).map(([k, v]) => `${k}:${v} !important`).join(";"), library: "._lib", box: "._box" });
  // 3.5.3: the marker on the root's own compound, no :is() ancestor walk.
  assert.match(css, /html\[data-core-ui\]\[data-core-library-completed\] \._lib \._box > :first-child:not\(#core-3502-ach\)[^{]*::after\{/);
  assert.doesNotMatch(css, /:is\(/);
  assert.match(css, /data:image\/svg\+xml,/);
  assert.match(css, /#38BDF8, #B44CFF, #E0314A, #FF8A1F, #F5C451, #34D399\) left bottom \/ 100% 3px/);
  assert.match(css, /\[data-core-rarity-card\]\[data-core-rarity="rare"\][^{]*\{background-image:linear-gradient\(#F5C451, #F5C451\)/);
  assert.match(css, /\[data-core-rarity="ultra"\][^{]*\{border:1px solid transparent !important;border-image:linear-gradient\(90deg, #E0314A, #F5C451\) 1/);
  assert.doesNotMatch(css, /:has\(|\[class\*=|\[class\^=/);
  assert.doesNotMatch(ach.achievements3502Css({ root: "html", imp: () => "" }), /library-completed/, "no crest without the class maps");
  assert.equal(ach.MASTERY_CREST_SVG.split("<polygon").length - 1, 6, "six gems");
});

test("Rarity: the ladder's sheet lives in its own style element, written once and only when it changes", () => {
  const doc = dom();
  assert.equal(ach.ensureAchievementsSheet(doc, "a{}"), true);
  assert.equal(ach.ensureAchievementsSheet(doc, "b{}"), true);
  assert.equal(doc.querySelectorAll(`#${ach.ACHIEVEMENTS_SHEET_ID}`).length, 1);
  assert.equal(doc.getElementById(ach.ACHIEVEMENTS_SHEET_ID).textContent, "b{}");
  assert.equal(ach.ensureAchievementsSheet(doc, ""), false);
});

test("Rarity: the tour checks record what they found", () => {
  const doc = achievementsPage('<div class="card"><img><div class="share">2% of players have this achievement</div></div>');
  doc.documentElement.setAttribute("data-core-page", "game");
  doc.documentElement.setAttribute("data-core-game-tab", "yourstuff");
  let out = ach.checks3502Achievements(doc);
  assert.match(out[0].where, /Steam cards 0, ROM rows 0; no achievement share line found/);
  ach.markSteamAchievements(doc.body, { rare: "Rare", ultra: "Ultra rare", mastered: "Mastered" });
  out = ach.checks3502Achievements(doc);
  assert.equal(out[0].ok, true);
  assert.match(out[0].where, /Steam cards 1 \(ultra 1\)/);
});

// ---- Wiring ----
test("Wiring: the layout card is the Control Map, its quick controls and place; the passes, sheet and checks carry 3.5.2", () => {
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /try \{ drawControlMap\(doc, card, appId, lang, panes\); return; \}/);
  // 3.5.3: attached only while the menu is open with Controller settings focused, detached otherwise.
  assert.match(runtime, /if \(measured\.open && measured\.focus === "controller"\) \{\s+listenQuickControls\(doc, runningApp, INGAME_FOCUS_ATTRIBUTE, \(\) => \{/);
  assert.match(runtime, /\} else stopQuickControls\(doc\);/);
  const control = source("core3502ControlRuntime.ts");
  assert.match(control, /call<\[string\], \{ ok\?: boolean; data\?: string \}>\("core_controller_picture", name\)/);
  for (const steamCall of ["SetControllerRumbleSetting", "SwapControllerOrder", "RequestGyroActive", "SetSelectedConfigForApp", "QueryControllerConfigsForApp", "RegisterForControllerConfigInfoMessages", "RegisterForControllerBatteryChanges"])
    assert.ok(control.includes(steamCall), steamCall);
  assert.match(control, /event\.preventDefault\?\.\(\); event\.stopPropagation\?\.\(\);/);
  assert.match(source("coreUi.ts"), /markSteamAchievements\(doc\.body, toastWords/);
  assert.match(source("coreUi.ts"), /markCompletedLibrary\(doc,/);
  assert.match(source("coreUiStyles.ts"), /id: "control-map-3502", needs: \[\["mainmenu", "Menu"\]\]/);
  assert.match(source("coreUi.ts"), /ensureAchievementsSheet\(doc, achievementsSheetFor\(\{ root: "html\[data-core-ui\]", imp: achievementImp, library: dom\.library, box: dom\.capsule \}\), style\);/);
  assert.doesNotMatch(source("coreUiStyles.ts"), /achievements3502Css/, "Core UI's sheet carries no colour ramps");
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3502Control\(doc\), \.\.\.checks3502Achievements\(doc/);
});

test("Wiring: the backend reads the picture only through the allow-listed reader, and the shipped main.py is the same file", () => {
  const main = readFileSync(join(plugin, "main.py"), "utf8");
  assert.match(main, /async def core_controller_picture\(self, name=None\):/);
  assert.match(main, /path = module\.controller_image\(name if isinstance\(name, str\) else ""\)/);
  const shipped = join(plugin, "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py");
  assert.equal(readFileSync(shipped, "utf8"), main);
});

test("Wiring: the picture reader answers base64 for an allowed small PNG and nothing otherwise", { skip: spawnSync("python3", ["--version"]).status !== 0 }, () => {
  const script = `
import importlib.util, os, sys, tempfile, json, base64
spec = importlib.util.spec_from_file_location("n", os.path.join(sys.argv[1], "quick_settings", "core_notifications.py"))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d = tempfile.mkdtemp(); os.makedirs(os.path.join(d, "GamingMode", "controllers"))
open(os.path.join(d, "GamingMode", "controllers", "xbox.png"), "wb").write(b"\\x89PNG\\r\\n\\x1a\\n" + b"0" * 10)
open(os.path.join(d, "GamingMode", "controllers", "steam.png"), "wb").write(b"GIF89a")
print(json.dumps([bool(m.controller_image("xbox", d)), bool(m.controller_image("steam", d)), bool(m.controller_image("../x", d)), bool(m.controller_image("other", d))]))`;
  const run = spawnSync("python3", ["-I", "-c", script, plugin], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout.trim()), [true, false, false, false]);
});

test("Rules: no product photos in the plugin, no banned colour word in the new sources", () => {
  for (const file of ["core3502Control.ts", "core3502ControlRuntime.ts", "core3502Achievements.ts"]) assert.doesNotMatch(source(file), /gold/i, file);
  const banned = new Set(["dualsense.png", "xbox.png", "steam.png", "pro3.png", "n64.png", "gamecube.png", "wiimote.png", "arcade.png"]);
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === "dist" || name === ".git") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else assert.equal(banned.has(name.toLowerCase()), false, `product photo ${path}`);
    }
  };
  walk(plugin);
});

// ---- Auto-screenshot (stored only) ----
test("Auto-screenshot: Steam's client API offers no screenshot call, so the toggle stays stored", () => {
  const typings = join(plugin, "node_modules", "@decky", "ui", "dist", "globals", "steam-client", "Screenshots.d.ts");
  if (existsSync(typings)) {
    const text = readFileSync(typings, "utf8");
    assert.doesNotMatch(text, /\b(Take|Capture|Trigger)\w*\s*\(/, "a screenshot call appeared: wire the toggle (coreToastSend.ts autoShot)");
  }
  assert.match(source("coreToastSend.ts"), /deps\.autoShot\.take\(item\)/);
  assert.equal(rarity.celebratedTier("rare"), true);
});
