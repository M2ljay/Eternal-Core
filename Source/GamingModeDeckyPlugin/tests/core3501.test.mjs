// Eternal Core 3.5.1: Mark V's first fix build (Vonn's TV pass on 3.5.0 and the carry-over from Mark IV).
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");

// React as a recorder whose effects run at once, so the panel's follower is installed on a fake DOM.
function recorder() {
  const effects = [];
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } }), Fragment: "Fragment",
    useRef: () => ({ current: null }), useState: (value) => [value, () => {}], useEffect: (fn) => { effects.push(fn); } };
  return { React, effects };
}

test("Notifications: the panel follows the controller's focus with Steam's tab scroller", () => {
  const { React, effects } = recorder();
  const clear = loadTs("coreNotificationsClear.tsx", { "./decky": { DFL: { Focusable: "Focusable" }, SP_REACT: React }, "react-dom": { createPortal: (node) => node } }, new Map());
  const tabs = [{ key: 0, title: "Notifications", panel: { type: "SteamList" } }];
  assert.equal(clear.wrapNotificationsTab(tabs, () => null), true);
  // Render the wrapper once: its first child is the anchor the effect reads.
  const element = tabs[0].panel;
  const tree = element.type(element.props);
  const anchor = tree.props.children[0];
  assert.equal(anchor.type, "span", "an anchor inside the panel");

  // Steam's tab scroller (overflow auto, 600 px tall at y 88) holds the panel; a row below the fold takes the focus.
  const listeners = {};
  const scroller = { scrollTop: 0, parentElement: null, getBoundingClientRect: () => ({ top: 88, bottom: 688 }), closest: () => null };
  const attrs = new Map();
  const panel = { parentElement: scroller, addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: (type) => { delete listeners[type]; },
    setAttribute: (name, value) => attrs.set(name, value), removeAttribute: (name) => attrs.delete(name), closest: () => null,
    ownerDocument: { defaultView: { getComputedStyle: (node) => ({ overflowY: node === scroller ? "auto" : "visible" }) } } };
  anchor.props.ref.current = { parentElement: panel };
  // The anchor's ref object is the one useRef handed the component: point it at the fake panel, then run the effect.
  const undo = effects[0]();
  assert.equal(attrs.get(clear.NOTIF_FOLLOW_ATTRIBUTE), "ready", "the container says it follows");
  listeners.focusin({ target: { getBoundingClientRect: () => ({ top: 700, bottom: 760 }) } });
  assert.equal(scroller.scrollTop, 760 - (688 - 12), "scrolled by the distance needed, 12 px clear of the edge");
  assert.equal(attrs.get(clear.NOTIF_FOLLOW_ATTRIBUTE), "scrolled");
  listeners.focusin({ target: { getBoundingClientRect: () => ({ top: 300, bottom: 360 }) } });
  assert.equal(scroller.scrollTop, 84, "a row already in view moves nothing");
  undo();
  assert.equal(listeners.focusin, undefined, "removed with the panel");
  assert.ok(!attrs.has(clear.NOTIF_FOLLOW_ATTRIBUTE));
  assert.match(source("coreNotificationsClear.tsx"), /followQuickFocus\(root, note\)/);
  assert.doesNotMatch(source("coreNotificationsClear.tsx"), /<Focusable flow-children="column" data-core-notif-panel/, "no wrapper between Steam's scroller and its list");
});

test("Media: an unshaped read element draws no focus (the page-sized plate and left bar)", () => {
  const pages = loadTs("corePages3428.ts", {}, new Map());
  const css = pages.pagePlate3428Css();
  assert.match(css, /html\[data-core-ui\] :is\(\[data-core-page="media"\] \*\)\[data-core-pal-seen\]:not\(\[data-core-pal\]\):not\(\[data-core-pal-shape\]\)(:not\(#core-ui-boost\)){4}:is\(\.gpfocus,:focus-visible\)/);
  assert.match(css, /background-color:transparent !important;background-image:none !important;box-shadow:none !important/);
  assert.doesNotMatch(css, /:has\(|\[class\*=/, "no has-selector, no class substring");
});

test("Apps: a row that is not full spreads its own tiles (auto-fit), so no empty tracks stand on the right", () => {
  const apps = source("coreApps.tsx");
  assert.match(apps, /:not\(#core-apps-d\)\{grid-template-columns:repeat\(auto-fit,\$\{APPS_TILE_3426\.sizePx\}px\)\}/);
});

test("Tour checks: a still hero title counts, a 2 px backdrop offset passes, a box that draws nothing does not paint over the line", () => {
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  assert.match(source("coreUiChecks.ts"), /\.core-hero-title \.core-title-in, \.core-hero-title \.core-title-still/);
  assert.equal(checks.coversViewport({ left: 0, top: 2, right: 1348, bottom: 760 }, 1348, 758, checks.BACKDROP_SLACK_PX), true);
  assert.equal(checks.coversViewport({ left: 0, top: 6, right: 1348, bottom: 760 }, 1348, 758, checks.BACKDROP_SLACK_PX), false, "a real gap still fails");
  const view = (style) => ({ getComputedStyle: () => ({ backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", boxShadow: "none",
    borderTopWidth: "0px", borderRightWidth: "0px", borderBottomWidth: "0px", borderLeftWidth: "0px", ...style }) });
  assert.equal(checks.drawsNothing3501({}, view({})), true);
  assert.equal(checks.drawsNothing3501({}, view({ backgroundColor: "rgb(26, 29, 33)" })), false, "a fill paints");
  assert.equal(checks.drawsNothing3501({}, view({ backgroundImage: "linear-gradient(red, red)" })), false);
  assert.equal(checks.drawsNothing3501({}, view({ borderBottomWidth: "1px", borderBottomStyle: "solid" })), false);
  assert.equal(checks.drawsNothing3501({}, undefined), false, "unmeasured is not passed");
});

test("Jarvis setup from the TV: answers-with, Home Assistant's address and saved markers", () => {
  const src = source("JarvisSection.tsx");
  assert.match(src, /call<\[string, string\], \{ ok\?: boolean; error\?: string \}>\("core_jarvis_connection"/);
  assert.match(src, /saved=\{state\?\.saved\?\.haToken === true\}/);
  assert.match(src, /saved=\{state\?\.saved\?\.anthropicKey === true\}/);
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  assert.match(main, /async def core_jarvis_connection\(self, backend="", ha_url=""\):/);
  assert.match(main, /"\/jarvis\/connection"/);
  const agent = readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "MarkIIIHost.Jarvis.cs"), "utf8");
  assert.match(agent, /app\.MapPost\("\/jarvis\/connection"/);
  assert.match(agent, /saved = new \{ haToken = saved\[JarvisSecretStore\.HaToken\], anthropicKey = saved\[JarvisSecretStore\.AnthropicKey\] \}/);
  assert.doesNotMatch(agent, /connection test \(.*(token|key)\b.*Secret\(/, "the probe log carries the outcome code only");
});

test("Jarvis address: a typed address without a scheme is taken as http", () => {
  const React = { createElement: () => null, useState: (v) => [v, () => {}], useEffect: () => {}, useRef: () => ({ current: null }), useCallback: (f) => f };
  const mod = loadTs("JarvisSection.tsx", { "./decky": { DFL: {}, SP_REACT: React, toaster: {} }, "./controlBackend": { call: async () => ({}) } }, new Map());
  assert.equal(mod.jarvisAddress("192.168.1.20:8123"), "http://192.168.1.20:8123");
  assert.equal(mod.jarvisAddress(" https://ha.local:8123 "), "https://ha.local:8123");
  assert.equal(mod.jarvisAddress(""), "");
  assert.equal(mod.jarvisConnectionWords("it-IT").saved, "salvato");
  assert.equal(mod.jarvisConnectionWords("xx").answers, "Answers with");
});

test("Quick Access scroller: a box that may scroll but has nothing to scroll is passed over", () => {
  const qam = loadTs("coreQam3427.ts", { "./decky": { DFL: {}, SP_REACT: { createElement: () => null } } }, new Map());
  const outer = { scrollHeight: 2000, clientHeight: 600, parentElement: null, closest: () => null };
  const inner = { scrollHeight: 400, clientHeight: 400, parentElement: outer, closest: () => null };
  const row = { parentElement: inner, closest: () => null, ownerDocument: { defaultView: { getComputedStyle: () => ({ overflowY: "auto" }) } } };
  assert.equal(qam.quickScroller(row), outer, "the inner box has nothing to scroll");
});

test("Settings > Core > Backup can be opened by name (the tour and Core's own links)", () => {
  assert.match(source("dashboardSections.ts"), /export const SETTINGS_PAGES = \[[^\]]*"backup"[^\]]*\] as const;/);
});
