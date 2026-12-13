// Eternal Core 3.4.23 (QUEUE-3.4.15 AC14, AB6; Vonn's in-game photos 4f66845a / 6607b117 / b1102918 / 40478e76 and the
// 01:21 spec update): the in-game Steam menu scrolls, Walkthrough under Guides (ROMs: Achievements, Guides, Walkthrough),
// the 56 px rail beside the game list, the diagram hidden until Controller settings and the compact layout card while it
// has the focus, Controller settings and Community Layouts in Core's look, the tour's Steam menu steps.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const column = loadTs("coreGameColumn.ts", {}, cache);
const layout = loadTs("coreInGameLayout.ts", {}, cache);
const chrome = loadTs("coreChromeState.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const plain = (value) => JSON.parse(JSON.stringify(value));

const MAPS = { mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_II", ItemLabel: "_IL", AppColumn: "_AC", AppColumnContent: "_ACC", ControllerColumnFocused: "_CCF", NavigationColumn: "_NC" },
  configsummary: { ControllerConfiguratorSummary: "_CS" }, header: { Header: "_H" } };

test("AC14: the in-game menu list scrolls under the logo band (the overlay's wide window too)", () => {
  const css = part(styles.buildCoreUiCssSource(MAPS, {}).css, "ingame-menu-3423");
  assert.match(css, /\._MM[^{]*:is\(\[data-core-wide\] \*\):not\(#core-ac14\)\{justify-content:flex-start !important;overflow-y:auto !important;overflow-x:hidden !important;min-height:0 !important;max-height:100% !important/);
  assert.match(css, /scroll-padding-top:80px !important/);
});

test("AC14: the diagram stays hidden until Controller settings is the focused column; the card shows while that row has the focus", () => {
  const css = part(styles.buildCoreUiCssSource(MAPS, {}).css, "ingame-menu-3423");
  assert.ok(css.includes(":not(:has(._CCF._CCF:not(#core-ui-boost))):not(:has(.FocusedColumn)):not(#core-ac14) div:has(> ._CS"), "the pane's holders while the controller column is not focused");
  assert.match(css, /div:has\(> \* > \* > \* > \._CS[^{]*\{visibility:hidden !important;pointer-events:none !important\}/);
  assert.match(css, /\.core-ingame-preview:not\(#core-ac14\)\{display:none !important\}/);
  assert.match(css, /:has\(\.core-game-row-controller:is\(\.gpfocus,:focus-visible\)\):not\(#core-ac14\) \.core-ingame-preview\{display:flex !important;[^}]*position:fixed !important;right:4vw/);
  assert.equal(styles.INGAME_ROW_CONTROLLER_CLASS, column.GAME_ROW_CONTROLLER_CLASS);
  assert.equal(styles.INGAME_PREVIEW_CLASS, layout.PREVIEW_CLASS);
  // The card reads the layout's name and a few bindings from Steam's summary.
  assert.deepEqual(plain(layout.previewFromTexts(["Official Layout for Persona 3 Reload - Gamepad", "Left Bumper", "--", "Select", "DPad Up", "DPad Up", "DPad Down", "Right Stick Click"])),
    { name: "Official Layout for Persona 3 Reload - Gamepad", bindings: ["Left Bumper", "Select", "DPad Up", "DPad Down"] });
  for (const language of layout.previewLanguages) assert.ok(layout.previewWords(language).kicker && layout.previewWords(language).open, language);
  const runtime = source("coreInGameRuntime.ts");
  // 3.4.24 (AD16): the card is Core's own element in the overlay's window (tests/core3424-ingame.test.mjs).
  assert.match(runtime, /ensurePreviewCard\(doc, app, locale\(\), sel\.panes \?\? \[\], measured\.focus === "controller"\)/);
  assert.match(runtime, /card\.style\.display = "none";/, "hidden without Core UI's sheet");
});

test("AC14: Steam's Controller settings row is tagged so the stylesheet sees its focus (no stamping after mount)", () => {
  const row = (key) => ({ type: () => null, key, props: { text: key, onActivate() {}, className: "x" } });
  const items = [row("resume"), row("controller-settings"), row("guides")];
  const tagged = column.tagGameRows(items);
  assert.match(tagged[1].props.className, /^x core-game-row-controller$/);
  assert.equal(tagged[0], items[0]);
  assert.equal(column.tagGameRows(tagged), tagged, "already tagged: the same array");
});

test("AC14: Walkthrough under Guides for a Steam game; a ROM gets Achievements, Guides, Walkthrough; a menu without the column element is still hooked", () => {
  const actions = { walkthrough() {}, achievements() {}, guides() {} };
  const words = { walkthrough: "Walkthrough", achievements: "Achievements", guides: "Guides" };
  assert.deepEqual(column.gameColumnEntries({ appid: 2161700 }, words, actions).map(e => [e.id, e.after[0]]), [["walkthrough", "guides"]]);
  assert.deepEqual(column.gameColumnEntries({ appid: 0x80000001 }, words, actions).map(e => e.id), ["achievements", "guides", "walkthrough"]);
  // A menu output that renders the panel directly (no column element) is hooked at the panel.
  const createElement = (type, props) => ({ type, props, key: props.key });
  const Dai = () => null;
  const Entries = (props) => ({ type: "div", props: { children: [["resume", "controller-settings", "details", "achievements", "guides", "notes", "exit"].map(key => ({ type: Dai, key, props: { text: key, onActivate() {} } }))] } });
  const Panel = () => ({ type: "div", props: { children: { type: Entries, key: null, props: { app: { appid: 2161700 }, navRef: {}, collapsible: true } } } });
  const menu = { type: "div", props: { children: [{ type: Panel, key: null, props: { app: { appid: 2161700 }, instance: {}, collapsible: true, focusedColumn: 0, visible: true } }] } };
  let drawn = 0, missing = "";
  const patcher = column.createGameColumnPatcher(createElement, { entries: (app) => column.gameColumnEntries(app, words, actions), drawn: (_, count) => { drawn = count; }, missing: (stage) => { missing = stage; } });
  const patched = patcher.patch(menu);
  const panel = patched.props.children[0];
  assert.notEqual(panel.type, Panel, "the panel itself is wrapped");
  const entries = panel.type(panel.props).props.children;
  const list = entries.type(entries.props).props.children[0];
  assert.deepEqual(list.map(item => item.key), ["resume", "controller-settings", "details", "achievements", "guides", "core-game:walkthrough", "notes", "exit"]);
  assert.match(list[1].props.className, /core-game-row-controller/);
  assert.equal(drawn, 1);
  assert.equal(missing, "");
  assert.equal(patcher.ready(), true);
  // A running app with none of these shapes is reported (3.4.22 was silent there).
  const other = column.createGameColumnPatcher(createElement, { entries: () => [], missing: (stage, shape) => { missing = `${stage}:${shape}`; } });
  other.patch({ type: "div", props: { children: [{ type: function Odd() {}, key: null, props: { app: { appid: 5 }, foo: 1 } }] } });
  assert.match(missing, /^column:/);
  assert.equal(column.containsApp({ type: "div", props: { children: [{ type: "x", props: { app: { appid: 9 } } }] } }), true);
});

test("AC14: the rail collapses to 56 px with the emblem and centred icons; the list starts at its edge (measured)", () => {
  assert.equal(layout.INGAME_RAIL_PX, 56);
  assert.equal(styles.INGAME_RAIL_PX, layout.INGAME_RAIL_PX);
  assert.equal(styles.INGAME_RAIL_ATTRIBUTE, layout.INGAME_RAIL_ATTRIBUTE);
  assert.equal(styles.INGAME_SHIFT_VAR, layout.INGAME_SHIFT_VAR);
  assert.deepEqual(plain(layout.railPlan({ menuLeft: 0, appLeftRaw: 40 })), { collapsed: true, shift: 16 }, "the photo: the list 40 px in, over the icons");
  assert.deepEqual(plain(layout.railPlan({ menuLeft: 0, appLeftRaw: 240 })), { collapsed: false, shift: 0 }, "the menu open: the list beside the 240 px menu");
  assert.deepEqual(plain(layout.railPlan({ menuLeft: 0, appLeftRaw: 70 })), { collapsed: true, shift: 0 });
  const css = part(styles.buildCoreUiCssSource(MAPS, {}).css, "ingame-menu-3423");
  assert.match(css, /\._MM[^{]*:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ac14\)\{width:56px !important;min-width:56px !important;max-width:56px/);
  assert.match(css, /:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ac14\) \._IL[^{]*\{opacity:0 !important/);
  assert.match(css, /:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ac14\) \._MI[^{]*\{justify-content:center !important/);
  assert.match(css, /::before\{background:url\("data:image\/svg\+xml,/);
  assert.match(css, /\._AC[^{]*:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ac14\)\{margin-left:var\(--core-ingame-shift, 0px\) !important\}/);
  // Applied on Core's own root only when it changes.
  const root = { attrs: {}, props: {}, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    style: { values: {}, getPropertyValue(k) { return this.values[k] ?? ""; }, setProperty(k, v) { this.values[k] = v; }, removeProperty(k) { delete this.values[k]; } } };
  const doc = { documentElement: root };
  assert.equal(layout.applyRail(doc, { collapsed: true, shift: 16 }), true);
  assert.equal(layout.applyRail(doc, { collapsed: true, shift: 16 }), false);
  assert.equal(root.attrs["data-core-ingame-rail"], "collapsed");
  assert.equal(root.style.values["--core-ingame-shift"], "16px");
});

test("AC14: the \"Core in-game:\" line names the rail, the list, the scroll, Walkthrough and the diagram", () => {
  const line = layout.inGameLine(2161700, { railRight: 56, appLeft: 40, appLeftRaw: 40, shift: 16, collapsed: true, scroll: { height: 820, client: 680, overflowY: "hidden" }, lastRowVisible: false, walkthrough: false, guides: true, diagram: "shown" });
  assert.match(line, /^Core in-game: menu over app 2161700: rail collapsed, ends at 56 px; game list from 40 px \(covers the rail by 16 px, shift 16 px\); left menu cannot scroll \(overflow-y hidden\)/);
  assert.match(line, /last row off screen; Walkthrough missing; controller diagram shown$/);
  const runtime = source("coreInGameRuntime.ts");
  // 3.4.24 (AD15): with the overlay's own windows.
  // 3.4.26 (AN9): the in-game variant (core-ui-snapshot-ingame-<stamp>.json, with its screenshot), every overlay document.
  // 3.5.2 (item 6): through the hand-off gate (autoSnapshot), which calls saveInGame.
  assert.match(runtime, /autoSnapshot\(`\$\{app\}:menu`, overlayDocs\(\), `game list open over app \$\{app\}`/, "one snapshot (and screenshot) the first time the menu opens over a game");
  assert.match(runtime, /void coreUiSnapshotControl\.saveInGame\(docs, why\)/);
  assert.match(runtime, /filter\(doc => \/\^MainMenu\/i\.test\(String\(doc\.title \?\? ""\)\)\)/);
});

test("AC14: Controller settings and Community Layouts are a page of their own in Core's look; the tour visits both", () => {
  assert.equal(chrome.routePage("/app/2161700/controllerconfigurator/main"), "controller-config");
  assert.equal(chrome.routePage("/routes/app/2161700/controllerconfigurator/chooseconfiguration/community"), "controller-config");
  assert.equal(chrome.routePage("/library/app/2161700"), "game");
  const css = part(styles.buildCoreUiCssSource(MAPS, {}).css, "controller-config-3423");
  assert.match(css, /\[data-react-nav-root\]:is\(html\[data-core-page="controller-config"\] \*\):not\(#core-ac14-config\)\{background-color:#000000 !important/);
  assert.match(css, /:is\(\.DialogButton,button\):not\(\[role="switch"\]\):not\(\[role="checkbox"\]\):not\(#core-ac14-config\)\{background-color:#23282E/);
  assert.equal(tour.controllerSettingsRoute(2161700), "/app/2161700/controllerconfigurator/main");
  assert.equal(tour.communityLayoutsRoute(2161700), "/app/2161700/controllerconfigurator/chooseconfiguration/community");
  // The tour check: Steam's blue there fails.
  const view = { getComputedStyle: el => el.style };
  const blue = { style: { backgroundColor: "rgb(26, 159, 255)", backgroundImage: "none" }, getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10 }), closest: () => null, textContent: "View Layout" };
  const root = { querySelectorAll: () => [blue] };
  assert.equal(checks.firstSteamBlue(root, view), blue);
  blue.style.backgroundColor = "rgb(35, 40, 46)";
  assert.equal(checks.firstSteamBlue(root, view), undefined);
});

test("AB6, AC14: the Steam menu steps (one Down, the last row) find the menu on any client's classes", async () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /export function menuMapSelector\(value: unknown\)/);
  // The menuMapSelector logic, as the panel writes it.
  const body = /export function menuMapSelector\(value: unknown\): string \| undefined \{([\s\S]*?)\r?\n\}/.exec(panel)[1];
  const menuMapSelector = new Function("value", body.replace(/: string\b/g, ""));
  assert.equal(menuMapSelector("s1FCUcjnu-HHPONgHERgk|_23IDiI-F_FxXotrgpY71r8"), ":is(.s1FCUcjnu-HHPONgHERgk,._23IDiI-F_FxXotrgpY71r8)");
  assert.equal(menuMapSelector("_A _B"), "._A._B");
  assert.equal(menuMapSelector(""), undefined);
  assert.equal(tour.STEAM_MENU_LAST_KEY, "steam-menu-last");
  assert.match(source("coreUiTour.ts"), /key: STEAM_MENU_LAST_KEY,/);
  // The check: the focused last row on screen passes, off screen fails.
  assert.equal(checks.menuLastVerdict({ top: 600, bottom: 648 }, 758, { top: 40, bottom: 719 }).ok, true);
  assert.match(checks.menuLastVerdict({ top: 700, bottom: 748 }, 758, { top: 40, bottom: 719 }).why, /does not scroll/);
});
