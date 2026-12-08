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
  assert.match(panel, /rows\.includes\("brightness"\) && tvLevel !== null/);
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
