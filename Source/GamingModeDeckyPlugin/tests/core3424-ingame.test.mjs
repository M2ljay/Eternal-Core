// Eternal Core 3.4.24 (QUEUE-3.4.15 AD4, AD14-AD17; joint list P0 #2-#4, P1 #10): Warp held until the game's window,
// Walkthrough under Guides in the game overlay's menu, the 56 px rail while the game's sub-menu is open, the controller
// layout card only while Controller settings has the focus, the in-game UI Tour pass, and TV brightness in Quick Access.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const agent = (file) => readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", file), "utf8");

// ---- AD4: TV brightness ----

test("AD4: the agent asks the brightness key alone when the TV refused the combined picture read", () => {
  const tv = agent("TvControl.cs"), protocol = agent("LgWebOsProtocol.cs");
  assert.match(protocol, /GetPictureKeyMessage\(string id, string key\) =>\r?\n\s*key is "oledLight" or "backlight" \?/);
  assert.match(tv, /if \(picture\.OledLight is null && picture\.Backlight is null\)\r?\n\s*\{\r?\n\s*bool oledFirst = _brightnessIsOled \?\? true;/);
  assert.match(tv, /GetPictureKeyMessage\(id, name\)/);
});

test("AD4: Quick Access asks the picture again when it gave the mode but no brightness", () => {
  const panel = source("ControlCenter.tsx");
  assert.match(panel, /if \(next\?\.ok && next\.mode\) \{ setPictureMode\(next\.mode\); rememberPictureMode\(next\.mode\); if \(level !== null\) return; \}/);
  // 3.4.27 (AV11): the Brightness row shows once a source has a level (coreQam3427.ts quickBrightness).
  assert.match(panel, /rows\.includes\("brightness"\) && brightness \?/);
});

// ---- AD14: Warp ----

import { loadTs } from "./coreTsLoader.mjs";
const cache = new Map();
const launch = loadTs("coreLaunchScreen.ts", {}, cache);

function harness(extra = {}) {
  let now = 0; const queue = [];
  const timers = { set: (fn, ms) => { const h = { at: now + ms, fn }; queue.push(h); return h; }, clear: h => { const i = queue.indexOf(h); if (i >= 0) queue.splice(i, 1); } };
  const advance = ms => { const end = now + ms; for (;;) { queue.sort((a, b) => a.at - b.at); const next = queue[0]; if (!next || next.at > end) break; queue.shift(); now = next.at; next.fn(); } now = end; };
  const lines = [];
  const el = () => ({ children: [], classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } }, attrs: {}, style: { setProperty() {} },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); }, remove() { this.removed = true; },
    querySelector: () => null, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
  let root;
  const doc = { createElement: () => { const n = el(); root ??= n; return n; }, getElementById: () => null, head: el(), body: { appendChild(n) { root = n; } }, documentElement: el(), defaultView: undefined };
  const screen = launch.installLaunchScreen({
    settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS }), standDown: () => false,
    copy: () => ({ close: "Close", steps: { starting: "Starting", waitingGame: "Waiting for the game", controller: "Controller", license: "Licence", files: "Files", cloud: "Saves", stats: "Stats", installing: "Installing", delayed: "Waiting", updating: "Updating", preparing: "Preparing", confirm: "Confirm" } }),
    art: () => ({ logo: [], name: "Persona 3 Reload", subtitle: "Steam", icon: [] }), doc: () => doc, now: () => now, timers, log: line => lines.push(line), reduced: () => true, ...extra,
  });
  return { screen, advance, lines, root: () => root };
}
const step = (name) => [18, "2161700", "LaunchApp", name, ""];

test("AD14: Persona 3 Reload's launch (ShowLaunchOption with no dialog) keeps Warp up until the game's window takes the foreground", () => {
  let focused = true;
  const { screen, advance, lines, root } = harness({ dialog: () => false, focused: () => focused });
  screen.start([18, "2161700", "LaunchApp", 100]);
  advance(7);
  screen.task(step("ShowLaunchOption"));
  assert.equal(screen.visible(), true, "an empty ask-the-user step no longer closes Warp");
  assert.ok(lines.some(line => /ask-the-user step with no dialog on screen: Warp stays/.test(line)), lines.join(" | "));
  advance(launch.HANDBACK_WINDOW_MS + 100);
  assert.equal(screen.visible(), true, "no dialog came up within the window");
  for (const name of ["CheckShaderDepotManifest", "RunningInstallScript", "SynchronizingCloud", "SynchronizingStats", "ShowInterstitials", "SynchronizingControllerConfig", "SiteLicenseSeatCheckout", "DelayLaunch", "CreatingProcess"]) { screen.task(step(name)); advance(100); }
  screen.lifetime(2161700, true);
  screen.task(step("WaitingGameWindow")); screen.task(step("Completed")); screen.end([18]);
  assert.equal(screen.visible(), true, "running, waiting for the game's window: Warp holds");
  advance(5000);
  assert.equal(screen.visible(), true, "still no window after 5 s: Warp holds (the 30 s hint is armed from the start)");
  focused = false; screen.blur();
  assert.equal(screen.state().phase, "ready");
  advance(launch.DEFAULT_LAUNCH_SETTINGS.exit_delay_seconds * 1000 + 10);
  assert.equal(screen.visible(), false);
  assert.ok(lines.some(line => /Warp closed \(game ready, app 2161700/.test(line)));
  assert.equal(root().classList.contains("core-ls-slow"), false);
  const report = launch.readWarpReport();
  assert.equal(report.appid, 2161700); assert.equal(report.reason, "game ready"); assert.equal(report.ready, true); assert.equal(report.aside, 0);
  assert.ok(report.runningAt !== undefined && report.closedAt !== undefined);
});

test("AD14: a real launch-options dialog: Warp steps aside while it is up (B belongs to the dialog), and comes back when it closes or at the next step", () => {
  let dialog = true;
  const { screen, advance, lines, root } = harness({ dialog: () => dialog });
  screen.start(step("LaunchApp").slice(0, 3));
  advance(1000);
  screen.task(step("ShowLaunchOption"));
  assert.equal(screen.visible(), false, "aside while the dialog asks");
  assert.equal(root().classList.contains("core-ls-aside"), true);
  assert.equal(screen.state().phase, "aside");
  assert.ok(lines.some(line => /Warp steps aside \(ShowLaunchOption: a Steam dialog is on screen\)/.test(line)), lines.join(" | "));
  advance(launch.ASIDE_POLL_MS * 3);
  assert.equal(screen.visible(), false, "still asking");
  dialog = false; advance(launch.ASIDE_POLL_MS + 10);
  assert.equal(screen.visible(), true, "back once the dialog closed");
  assert.equal(root().classList.contains("core-ls-aside"), false);
  // A dialog that comes up a moment after the step, then the next step brings Warp back even if the dialog lingers.
  screen.task(step("ShowEula"));
  assert.equal(screen.visible(), true);
  advance(500); dialog = true; advance(launch.HANDBACK_POLL_MS + 10);
  assert.equal(screen.visible(), false, "aside when the dialog came up inside the window");
  screen.task(step("SynchronizingCloud"));
  assert.equal(screen.visible(), true, "the next launch step brings Warp back");
  assert.ok(lines.some(line => /Warp back \(step cloud\)/.test(line)));
  assert.equal(launch.readWarpReport().aside, 2);
});

test("AD14: without a dialog probe the ask-the-user step never takes Warp down; a cancel still closes it", () => {
  const { screen, advance } = harness();
  screen.start(step("LaunchApp").slice(0, 3)); advance(1000);
  screen.task(step("WaitingOnUserPrompts"));
  assert.equal(screen.visible(), true);
  screen.task([18, "2161700", "LaunchApp", "Cancelled", ""]);
  assert.equal(screen.visible(), false);
  assert.match(launch.LAUNCH_CSS, /#core-launch-screen\.core-ls-aside\{opacity:0!important;pointer-events:none!important/);
});

// The modal from tour 3.4.23's 75-store-front.json, as the snapshot recorded it: div.ModalOverlayContent.active, then
// div._16sYNwqxz6giarbVaRUl7R.DialogContent._DialogLayout.GenericDialogBase.GenericConfirmDialog at 344,64 660x664.
function modalDoc({ shown = true, own = false, width = 660 } = {}) {
  const overlay = { classes: ["ModalOverlayContent", "active"], parent: null };
  const node = { classes: ["_16sYNwqxz6giarbVaRUl7R", "DialogContent", "_DialogLayout", "GenericDialogBase", "GenericConfirmDialog", "DialogContentFullSize", "Panel", "Focusable", "gpfocuswithin"], parent: overlay,
    getBoundingClientRect: () => ({ left: 344, top: 64, right: 344 + width, bottom: 728, width, height: 664 }),
    closest: sel => (own && /data-core-own-dialog/.test(sel) ? {} : null), querySelector: () => null };
  const matches = (n, compound) => compound.split(".").filter(Boolean).every(c => n.classes.includes(c));
  return {
    defaultView: { innerWidth: 1348, innerHeight: 758, getComputedStyle: () => ({ visibility: shown ? "visible" : "hidden", display: "flex", opacity: "1" }) },
    querySelectorAll: selector => {
      const parts = selector.trim().split(/\s+/);
      if (parts.some(part => part.includes("["))) return [];
      const last = parts.pop();
      if (!matches(node, last)) return [];
      if (parts.length && !(node.parent && matches(node.parent, parts[0]))) return [];
      return [node];
    },
  };
}
test("AD14: the dialog probe matches Steam's modal as tour 3.4.23 recorded it, never a hidden or a Core dialog", () => {
  assert.equal(launch.launchDialogVisible(modalDoc()), true);
  assert.equal(launch.launchDialogVisible(modalDoc({ shown: false })), false);
  assert.equal(launch.launchDialogVisible(modalDoc({ own: true })), false);
  assert.equal(launch.launchDialogVisible(modalDoc({ width: 0 })), false);
  assert.equal(launch.launchDialogVisible({ querySelectorAll: () => [] }), false);
  assert.ok(launch.LAUNCH_DIALOG_SELECTORS.includes(".ModalOverlayContent.active .GenericDialogBase"));
  assert.match(source("coreFoldRuntime.ts"), /dialog: \(\) => \{ const doc = mainDoc\(\); return !!doc && launchDialogVisible\(doc\); \}/);
});

// ---- AD15, AD16: the game overlay's menu ----

const layout = loadTs("coreInGameLayout.ts", {}, cache);
const column = loadTs("coreGameColumn.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);
const plain = (value) => JSON.parse(JSON.stringify(value));
const MAPS = { mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_II", ItemLabel: "_IL", AppColumn: "_AC", AppColumnContent: "_ACC", ActiveContent: "_AX", FocusedColumn: "_FC", ControllerColumnFocused: "_CCF", NavigationColumn: "_NC", AppRunningControls: "_ARC", NavigationMenuItem: "_NMI" },
  configsummary: { ControllerConfiguratorSummary: "_CS" }, header: { Header: "_H" } };
const SEL = { menu: "._MM", app: "._AC", item: "._MI", nav: "._NC", running: "._ARC", navItem: "._NMI", panes: ["._CS"] };

// A fake overlay menu window as the 3.4.23 screenshot shows it (CSS px): the rail 0-240, the game's panel 240-544 with
// its list, the right column from 544. Rows carry their React key (what rowKeyOf reads from the fiber).
function overlayDoc({ rail = 240, keys = ["resume", "controller-settings", "details", "achievements", "guides", "notes", "recording", "exit"], focusKey = "", focusInPane = false, listShown = true } = {}) {
  const attrs = {}; const style = {};
  const node = (cls, r, extra = {}) => ({ cls, attrs: {}, children: [], parentElement: null, getBoundingClientRect: () => r, ...extra,
    getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = String(v); }, removeAttribute(k) { delete this.attrs[k]; },
    contains(other) { for (let n = other; n; n = n.parentElement) if (n === this) return true; return false; },
    matches(sel) { return sel.split(",").some(part => part.trim() === ".gpfocus" ? this.focused === true : part.trim() === ":focus" ? false : false); },
    querySelector(sel) { return sel === ".gpfocus" ? walk(this).find(n => n.focused) ?? null : null; },
    querySelectorAll(sel) { return walk(this).filter(n => n !== this && n.cls === sel.slice(1)); } });
  const walk = (root) => { const out = [root]; for (const c of root.children) out.push(...walk(c)); return out; };
  const add = (parent, child) => { child.parentElement = parent; parent.children.push(child); return child; };
  const R = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const body = node("body", R(0, 0, 1347, 758));
  const wide = add(body, node("wide", R(0, 0, 1347, 758)));
  const menu = add(wide, node("_MM", R(0, 40, rail, 679), { scrollHeight: 798, clientHeight: 758 }));
  const panel = add(wide, node("_ARC", R(rail, 40, 1347 - rail, 678)));
  const nav = add(panel, node("_NC", listShown ? R(rail, 40, 304, 678) : R(rail, 40, 0, 0)));
  const rows = keys.map((key, i) => { const row = add(nav, node("_NMI", R(rail + 4, 271 + i * 38, 280, 38), { key, textContent: key })); if (key === focusKey) row.focused = true; return row; });
  const right = add(panel, node("_AC", R(rail + 304, 40, 1347 - rail - 304, 678)));
  const summary = add(right, node("_CS", R(rail + 400, 80, 600, 400)));
  if (focusInPane) summary.focused = true;
  const doc = {
    title: "MainMenu_uid109", body,
    documentElement: { attrs, getAttribute: k => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = String(v); }, removeAttribute: k => { delete attrs[k]; },
      style: { getPropertyValue: k => style[k] ?? "", setProperty: (k, v) => { style[k] = v; }, removeProperty: k => { delete style[k]; } } },
    defaultView: { innerWidth: 1347, innerHeight: 758, getComputedStyle: n => ({ visibility: "visible", display: "flex", opacity: n === nav && !listShown ? "0" : "1", overflowY: "auto", backgroundColor: n === right ? "rgb(0, 0, 0)" : "rgba(0, 0, 0, 0)" }) },
    activeElement: null,
    querySelector(sel) { return sel === ".gpfocus" ? walk(body).find(n => n.focused) ?? null : null; },
    querySelectorAll(sel) { return walk(body).filter(n => n.cls === sel.slice(1)); },
  };
  return { doc, menu, nav, rows, right, wide, panel, attrs, style };
}
const keyOf = (node) => node?.key ?? "";

test("AD15: the game's list is found by its rows' keys (not AppColumn, which 3.4.23 read at 544 px), and Walkthrough's place is checked by key", () => {
  const { doc } = overlayDoc();
  const m = layout.measureInGameMenu3424(doc, SEL, keyOf);
  assert.equal(m.open, true);
  assert.deepEqual(m.rows.map(row => row.key), ["resume", "controller-settings", "details", "achievements", "guides", "notes", "recording", "exit"]);
  assert.equal(m.listLeft, 240, "the list from 240 px (beside the rail), not the right column's 544");
  assert.deepEqual(plain(m.walkthrough), { present: false, afterGuides: false, anchor: "guides" });
  const line = layout.inGameLine3424(2161700, m);
  assert.match(line, /^Core in-game: menu over app 2161700: game list open \(8 rows: resume,controller-settings,details,achievements,guides,notes,recording,exit\); rail 240 px/);
  assert.match(line, /Walkthrough missing \(anchor guides\)/);
  assert.match(line, /right side painted \(1\.00\)/);
  // Walkthrough right under Guides; a ROM's under Core's Guides; misplaced is named.
  assert.deepEqual(plain(layout.walkthroughPlacement(["resume", "guides", "core-game:walkthrough", "notes"])), { present: true, afterGuides: true, anchor: "guides" });
  assert.deepEqual(plain(layout.walkthroughPlacement(["resume", "controller-settings", "core-game:achievements", "core-game:guides", "core-game:walkthrough", "notes"])), { present: true, afterGuides: true, anchor: "core-game:guides" });
  assert.deepEqual(plain(layout.walkthroughPlacement(["resume", "guides", "notes", "core-game:walkthrough"])), { present: true, afterGuides: false, anchor: "guides" });
  assert.equal(layout.PREVIEW_ROW_CLASS, column.GAME_ROW_CONTROLLER_CLASS);
  for (const name of ["INGAME_FOCUS_ATTRIBUTE", "INGAME_CLEAR_ATTRIBUTE", "INGAME_LIST_ATTRIBUTE", "INGAME_RAIL_ATTRIBUTE"]) assert.equal(styles[name], layout[name], name);
});

test("AD16: the rail collapses whenever the game's list is on screen (both of Steam's widths); focus states; the right side marked clear", () => {
  for (const rail of [240, 44]) {
    const { doc, attrs, style, right, panel, wide, nav } = overlayDoc({ rail });
    const m = layout.measureInGameMenu3424(doc, SEL, keyOf);
    assert.equal(layout.applyInGame(doc, m), true);
    assert.equal(attrs[layout.INGAME_RAIL_ATTRIBUTE], "collapsed", `rail ${rail}`);
    assert.equal(style[layout.INGAME_SHIFT_VAR], "0px", "no shift: the panel is the rail's flex sibling");
    assert.equal(attrs[layout.INGAME_FOCUS_ATTRIBUTE], undefined);
    for (const node of [right, panel, wide]) assert.equal(node.attrs[layout.INGAME_CLEAR_ATTRIBUTE], "1");
    assert.equal(nav.attrs[layout.INGAME_LIST_ATTRIBUTE], "1");
    assert.equal(layout.applyInGame(doc, m), false, "nothing written twice");
  }
  const closed = overlayDoc({ listShown: false });
  const mc = layout.measureInGameMenu3424(closed.doc, SEL, keyOf);
  layout.applyInGame(closed.doc, mc);
  assert.equal(closed.attrs[layout.INGAME_RAIL_ATTRIBUTE], "open", "the list hidden (a rail row focused): the rail opens");
  const ctl = overlayDoc({ focusKey: "controller-settings" });
  const m2 = layout.measureInGameMenu3424(ctl.doc, SEL, keyOf);
  assert.equal(m2.focus, "controller");
  layout.applyInGame(ctl.doc, m2);
  assert.equal(ctl.attrs[layout.INGAME_FOCUS_ATTRIBUTE], "controller");
  const pane = overlayDoc({ focusInPane: true });
  assert.equal(layout.measureInGameMenu3424(pane.doc, SEL, keyOf).focus, "pane");
  layout.clearInGame(ctl.doc);
  assert.equal(ctl.attrs[layout.INGAME_FOCUS_ATTRIBUTE], undefined);
});

test("AD16: the stylesheet: 56 px rail, the clear right side and the card by markers only (no :has())", () => {
  const css = styles.buildCoreUiCss(MAPS, {}).css.split("\n").find(line => line.startsWith("/* ingame-menu-3424 */")) ?? "";
  assert.ok(css.length > 0, "the block is built");
  assert.ok(!css.includes(":has("), "AD1: no :has()");
  assert.match(css, /html\[data-core-ui\] \._MM[^{]*:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ad16\)\{width:56px !important;min-width:56px !important;max-width:56px !important;flex:0 0 56px !important/);
  assert.match(css, /html\[data-core-ui\] \[data-core-ingame-clear\]:is\(html\[data-core-ingame-rail="collapsed"\]:not\(\[data-core-ingame-focus="pane"\]\) \*\):not\(#core-ad16\)\{background-color:transparent !important;background-image:none !important/);
  assert.match(css, /\[data-core-ingame-focus="pane"\]\) \*\) > canvas\[data-core-ui-stars\]:not\(#core-ad16\)\{display:none !important\}/);
  assert.match(css, /html\[data-core-ui\] \[data-core-ingame-list\]:is\(html\[data-core-ingame-rail="collapsed"\] \*\):not\(#core-ad16\)\{background-color:#000000 !important\}/);
  assert.match(css, /html\[data-core-ui\] \._CS[^{]*:is\(html\[data-core-ingame-rail\]:not\(\[data-core-ingame-focus="pane"\]\) \*\):not\(#core-ad16\)\{visibility:hidden !important;pointer-events:none !important\}/);
  assert.match(css, /html\[data-core-ui\] \.core-ingame-preview:is\(html\[data-core-ingame-focus="controller"\] \*\):not\(#core-ad16\):not\(#core-ad16-card\)\{display:flex !important;[^}]*position:fixed !important;right:4vw/);
});

test("AD15: Core's row copies Steam's own row (its label prop and its handlers), and the list owner is hooked from a row's fiber", () => {
  function Row() {}
  const h = (type, props) => ({ type, key: props?.key ?? null, props: props ?? {} });
  // A client whose rows take a label and onClick: still recognised, Walkthrough placed under Guides.
  const items = ["resume", "controller-settings", "guides", "notes"].map(key => h(Row, { key, label: key, onClick() {}, onGamepadFocus() {} }));
  const merged = column.insertGameEntries(items, column.gameColumnEntries({ appid: 2161700 }, { walkthrough: "Walkthrough" }, { walkthrough() {} }), h);
  assert.deepEqual(merged.map(item => item.key), ["resume", "controller-settings", "guides", "core-game:walkthrough", "notes"]);
  const row = merged[3];
  assert.equal(row.props.label, "Walkthrough"); assert.equal(typeof row.props.onClick, "function"); assert.equal(typeof row.props.onGamepadFocus, "function");
  assert.equal(row.props.onActivate, undefined, "no handler the template does not have");
  // A row node's fiber: the keyed fiber, then the function component that renders the list.
  function List() { return null; }
  const owner = { type: List, key: null, return: null }; owner.alternate = { type: List };
  const host = { type: "div", key: null, return: owner };
  const keyed = { type: Row, key: "guides", return: host };
  const inner = { type: "div", key: null, return: keyed };
  const dom = { ["__reactFiber$abc"]: inner };
  assert.equal(column.rowKeyOf(dom), "guides");
  const found = column.findListOwner(dom);
  assert.equal(found.row, keyed); assert.equal(found.owner, owner);
  const entries = [];
  const patcher = column.createGameColumnPatcher(h, { entries: game => column.gameColumnEntries(game, { walkthrough: "Walkthrough" }, { walkthrough() {} }), app: () => ({ appid: 2161700 }), drawn: (_app, n) => entries.push(n) });
  assert.equal(patcher.patchFiber(owner), "patched");
  assert.equal(owner.alternate.type, owner.type, "the alternate too");
  assert.equal(patcher.patchFiber(owner), "already");
  assert.equal(patcher.ready(), true);
  // The wrapped owner, rendered with no app prop, merges Walkthrough for the running game.
  const native = (props) => h("div", { children: ["resume", "guides", "notes"].map(key => h(Row, { key, text: key, onActivate() {} })) });
  const wrapped = patcher.patchFiber({ type: native }) && null;
  void wrapped;
  const fiber = { type: native };
  patcher.patchFiber(fiber);
  const out = fiber.type({});
  assert.deepEqual(out.props.children.map(item => item.key), ["resume", "guides", "core-game:walkthrough", "notes"]);
  assert.equal(column.findListOwner({}).owner, undefined);
  class Klass { render() {} }
  Klass.prototype.isReactComponent = {};
  assert.equal(patcher.patchFiber({ type: Klass }), "refused", "never a class component");
});

// ---- AD17: the in-game pass ----

const tour = loadTs("coreUiTour.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);

test("AD17: the pass's verdicts: Warp held until the game ran, the 56 px rail and Walkthrough, the controller card", () => {
  const base = { appid: 2161700, shownAt: 1000, aside: 0 };
  assert.match(tour.warpVerdict(undefined, 2161700, true).failure, /Warp never showed/);
  assert.match(tour.warpVerdict({ ...base, closedAt: 1007, reason: "Steam asks the user" }, 2161700, true).failure, /Warp closed before the game ran \(Steam asks the user, after 7 ms\)/, "3.4.23's failure is caught");
  const ok = tour.warpVerdict({ ...base, runningAt: 3200, closedAt: 9000, reason: "game ready", ready: true }, 2161700, true);
  assert.equal(ok.failure, null); assert.match(ok.warning, /Warp up 8000 ms; the game ran after 2200 ms; stepped aside 0x; closed: game ready/);
  assert.match(tour.warpVerdict({ ...base, runningAt: 3200, closedAt: 40000, reason: "no window" }, 2161700, true).warning, /Warp ended by "no window"/);
  assert.match(tour.warpVerdict({ ...base }, 2161700, false).failure, /did not run within 120 s/);
  const seen = { open: true, railWidth: 56, railRight: 56, listLeft: 56, rows: ["resume", "guides", "core-game:walkthrough"], walkthrough: { present: true, afterGuides: true, anchor: "guides" }, focus: "", cardShown: false };
  assert.equal(tour.menuVerdict(seen).failure, null);
  assert.match(tour.menuVerdict({ ...seen, railWidth: 240, railRight: 240, listLeft: 240, walkthrough: { present: false, afterGuides: false, anchor: "guides" } }).failure, /rail 240 px with the game's list open \(56 px wanted\); Walkthrough missing \(anchor guides\)/);
  assert.match(tour.menuVerdict({ ...seen, open: false }).failure, /not on screen/);
  assert.match(tour.controllerVerdict({ ...seen, focus: "controller", cardShown: false }).failure, /card did not show/);
  assert.equal(tour.controllerVerdict({ ...seen, focus: "controller", cardShown: true }).failure, null);
  assert.match(tour.controllerVerdict(seen).failure, /did not take the focus/);
});

test("AD17: the game launched is the most recently played installed Steam game; the button's words in Core's 12 languages", () => {
  const apps = [
    { appid: 570, app_type: 1, rt_last_time_played: 50, per_client_data: [{ installed: true }], display_name: "Dota 2" },
    { appid: 2161700, app_type: 1, rt_last_time_played: 90, local_per_client_data: { installed: true }, display_name: "Persona 3 Reload" },
    { appid: 730, app_type: 1, rt_last_time_played: 99, installed: false, display_name: "CS2" },
    { appid: 0x80000005, app_type: 1, rt_last_time_played: 120, installed: true, display_name: "ROM" },
    { appid: 228980, app_type: 4, rt_last_time_played: 130, installed: true, display_name: "Redist" },
  ];
  assert.deepEqual(plain(tour.pickRecentInstalled(apps)), { appid: 2161700, name: "Persona 3 Reload" });
  assert.equal(tour.pickRecentInstalled([]), undefined);
  assert.equal(tour.inGameTourLanguages.length, 12);
  for (const language of tour.inGameTourLanguages) assert.ok(tour.inGameTourWords(language).run && tour.inGameTourWords(language).hint, language);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /onClick=\{\(\) => void startUiTour\(locale, undefined, \{ inGame: true \}\)\}/, "only when the user starts it");
  assert.match(panel, /SteamClient\.Apps\.RunGame\(String\(pick\.appid\), "", -1, 100\)/);
  assert.match(panel, /captureNow\(reason, inGame \? \(globalThis as any\)\[INGAME_TOUR_CONTROL_KEY\]\?\.docs\?\.\(\) : undefined\)/);
  assert.match(source("coreUiTour.ts"), /if \(deps\.inGame\) \{ await inGameSteps\(deps, \{ begin, record, log, until \}\); throw IN_GAME_DONE; \}/);
  assert.match(source("coreInGameRuntime.ts"), /\(globalThis as any\)\[Symbol\.for\("core\.inGame\.tour\.v1"\)\] = inGameTourControl/);
  assert.equal(tour.INGAME_TOUR_CONTROL_KEY, Symbol.for("core.inGame.tour.v1"));
});

test("AD17: the pass launches, waits for Warp and the game, opens the overlay's menu, focuses Controller settings, closes the menu and (3.5.8) exits the game through Steam's Exit Game", async () => {
  let now = 0, running = 0, report, menuOpen = false, focus = "", walk = false;
  const pages = [], logs = [];
  const game = {
    launch: () => { report = { appid: 2161700, shownAt: now, aside: 0 }; setTimeout0(() => { running = 2161700; report.runningAt = now; }, 3000); setTimeout0(() => { report.closedAt = now; report.reason = "game ready"; report.ready = true; }, 9000); return { appid: 2161700, name: "Persona 3 Reload" }; },
    runningApp: () => running, warp: () => report, warpVisible: () => !!report && report.closedAt === undefined,
    openMenu: () => { menuOpen = true; return true; },
    focusRow: key => { focus = key === "controller-settings" ? "controller" : ""; walk = true; return true; },
    state: () => menuOpen ? { open: true, railWidth: 56, railRight: 56, listLeft: 56, rows: ["resume", "controller-settings", "guides", ...(walk ? ["core-game:walkthrough"] : []), "exit"], walkthrough: { present: walk, afterGuides: walk, anchor: "guides" }, focus, cardShown: focus === "controller" } : undefined,
    closeMenu: () => { menuOpen = false; },
    // 3.4.26 (AN9): the overlay's documents, the rail's Down and Quick Access (core3426-ingame.test.mjs covers their failures).
    // 3.4.28 (BA5/BC4): the overlay draws no Starfield while the game runs.
    overlay: () => [{ title: "MainMenu_uid9", kind: "menu", sheet: true, stars: false, focused: true, rail: "collapsed" }, { title: "QuickAccess_uid9", kind: "qam", sheet: true, stars: false, focused: true, rail: "" }],
    railDown: async () => ({ result: "moved", from: "Persona 3 Reload", to: "Home" }), openQuickAccess: () => true, qamScroll: async () => ({ result: "fits", focus: "row" }),
    // 3.5.8 (Tour safety): Steam's Exit Game; Steam reports the game closed 2 s later.
    exitGame: appid => { exits.push(appid); setTimeout0(() => { running = 0; }, 2000); return true; },
  };
  const exits = [];
  const timers = [];
  const setTimeout0 = (fn, ms) => timers.push({ at: now + ms, fn });
  const wait = async ms => { const end = now + ms; for (;;) { timers.sort((a, b) => a.at - b.at); const next = timers[0]; if (!next || next.at > end) break; timers.shift(); now = next.at; next.fn(); } now = end; };
  const deps = { inGame: game, now: () => now, wait, cancelled: () => false, steam: { closeMenus() {} } };
  const helpers = { begin: async () => true, record: async (key, title, failure, capture, warning) => { pages.push({ key, failure, capture, warning }); return key; }, log: line => logs.push(line),
    until: async (test, ms) => { const started = now; while (!test() && now - started < ms) await wait(150); } };
  await tour.inGameSteps(deps, helpers);
  assert.deepEqual(pages.map(p => p.key), ["ingame-warp", "ingame-running", "ingame-menu", "ingame-controller", "ingame-overlay", "ingame-qam", "ingame-close"]);
  assert.ok(pages.every(p => p.failure === null), JSON.stringify(pages));
  assert.ok(pages.slice(0, 4).every(p => p.capture), "each step captured");
  assert.match(pages[1].warning, /closed: game ready/);
  assert.match(pages[6].warning, /exited through Steam's Exit Game after 2(\.\d)? s/);
  assert.deepEqual(exits, [2161700], "the game the pass launched is exited once, through Steam's Exit Game");
  assert.equal(running, 0, "3.5.8: the game is not left running");
  assert.equal(menuOpen, false);
  // A game already running: nothing is launched.
  const busy = []; running = 5;
  await tour.inGameSteps({ ...deps, inGame: { ...game, runningApp: () => 5 } }, { ...helpers, record: async (key, title, failure) => { busy.push({ key, failure }); return key; } });
  assert.deepEqual(busy.map(p => p.key), ["ingame-warp"]);
  assert.match(busy[0].failure, /already running/);
});

// A fake overlay window for the capture checks: the root's markers, the rail, the list with keyed rows, the card.
function checkDoc({ rail = 56, focus = "", cardShown = false, keys = ["resume", "guides", "core-game:walkthrough", "notes"], clearBg = "rgba(0, 0, 0, 0)" } = {}) {
  const R = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const rootAttrs = { "data-core-ingame-rail": "collapsed", ...(focus ? { "data-core-ingame-focus": focus } : {}) };
  const rows = keys.map((key, i) => ({ ["__reactFiber$t"]: { key: null, return: { key, return: null } }, getBoundingClientRect: () => R(rail + 4, 270 + i * 38, 280, 38) }));
  const list = { getBoundingClientRect: () => R(rail, 40, 304, 678), querySelectorAll: () => rows, tagName: "DIV", className: "list" };
  const menu = { getBoundingClientRect: () => R(0, 40, rail, 679), tagName: "DIV", className: "_MM" };
  const card = { getBoundingClientRect: () => (cardShown ? R(1000, 220, 400, 160) : R(0, 0, 0, 0)), tagName: "DIV", className: "core-ingame-preview" };
  const clear = { getBoundingClientRect: () => R(360, 40, 987, 678), tagName: "DIV", className: "right" };
  return {
    documentElement: { getAttribute: k => rootAttrs[k] ?? null },
    defaultView: { getComputedStyle: n => ({ display: n === card && !cardShown ? "none" : "flex", backgroundColor: n === clear ? clearBg : "rgba(0, 0, 0, 0)" }) },
    querySelectorAll: sel => sel === "._MM" ? [menu] : sel === "[data-core-ingame-list]" ? [list] : sel.startsWith(".core-ingame-preview") ? [card] : sel === "[data-core-ingame-clear]" ? [clear] : [],
  };
}
const verdicts = (results) => Object.fromEntries(results.map(r => [r.id, r.ok ? "ok" : r.why]));
test("AD17: checks3424InGame on a capture of the overlay's menu (wired into pageChecks)", () => {
  assert.deepEqual(verdicts(checks.checks3424InGame(checkDoc(), { menu: "._MM" })), { ingameRail: "ok", ingameListBeside: "ok", ingameWalkthrough: "ok", ingamePreview: "ok", ingameRightClear: "ok" });
  const bad = verdicts(checks.checks3424InGame(checkDoc({ rail: 240, keys: ["resume", "guides", "notes"], focus: "controller", clearBg: "rgb(0, 0, 0)" }), { menu: "._MM" }));
  assert.match(bad.ingameRail, /240 px/);
  assert.match(bad.ingameWalkthrough, /Walkthrough missing/);
  assert.match(bad.ingamePreview, /hidden with Controller settings focused/);
  assert.match(bad.ingameRightClear, /painted/);
  assert.match(verdicts(checks.checks3424InGame(checkDoc({ keys: ["resume", "guides", "notes", "core-game:walkthrough"] }), { menu: "._MM" })).ingameWalkthrough, /not right under guides/);
  assert.deepEqual(checks.checks3424InGame({ documentElement: { getAttribute: () => null }, defaultView: {} }, { menu: "._MM" }), [], "only on the overlay's menu with the list open");
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3424InGame\(doc, dom as Checks3424InGameDom\)/);
});
