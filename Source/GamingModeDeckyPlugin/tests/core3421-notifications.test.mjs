// Eternal Core 3.4.21 (Y14, Gemini on tour 3.4.20 55; the full snapshot's Quick Access document): one unread dot per
// row, Core rows' icon inline left of the text, and a "Clear all" the D-pad reaches (a Focusable in the Notifications
// tab's own panel, through Quick Access's tabs hook) that clears through Steam's NotificationStore.RemoveGroupFromTray.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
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
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
// React as a recorder: elements are plain objects.
const React = { createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } }), Fragment: "Fragment",
  useRef: () => ({ current: null }), useState: (value) => [value, () => {}], useEffect: () => {} };
const clear = loadTs("coreNotificationsClear.tsx", { "./decky": { DFL: { Focusable: "Focusable" }, SP_REACT: React }, "react-dom": { createPortal: (node) => node } }, new Map());

test("Y14: one unread dot: Steam's indicator box is the dot, the circle under it is not drawn", () => {
  const css = part(styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_STD", StandardTemplateContainer: "_STC", NewIndicator: "_NI", Timestamp: "_TS" } }, {}).css, "notifications")
    .replace(/(\.[A-Za-z0-9_-]+)\1/g, "$1");
  assert.match(css, /\._STC \._NI \*,html\[data-core-ui\] \._STD \._NI \*\{display:none !important\}/);
  assert.match(css, /\._STC \._NI,html\[data-core-ui\] \._STD \._NI\{overflow:hidden !important;line-height:0 !important;font-size:0 !important\}/);
  // The 3.4.20 rule painting the children crimson stays harmless: they are not drawn.
  assert.match(css, /\._NI\{width:7px !important;height:7px !important/);
});

test("Y14: the row holding Core's icon is a flex row: the icon inline, left of the text, as Download Complete's art", () => {
  const css = part(styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_STD", StandardTemplateContainer: "_STC", NewIndicator: "_NI", Timestamp: "_TS" } }, {}).css, "notifications");
  assert.match(css, /\[data-core-notif\]:has\(> \[data-core-notif-icon\]\),html\[data-core-ui\] \[data-core-notif\] :has\(> \[data-core-notif-icon\]\)\{display:flex !important;flex-direction:row !important;align-items:center !important/);
  assert.match(css, /:has\(> \[data-core-notif-icon\]\) > :not\(\[data-core-notif-icon\]\),[^{]*\{flex:1 1 auto !important;min-width:0 !important\}/);
  assert.match(css, /html\[data-core-ui\] \[data-core-notif\]\{padding-left:\d+px !important;padding-right:12px !important/, "the text starts at one place, at rest and focused");
});

test("Y14: Clear all clears through Steam's own tray call, every group, and touches nothing without it", () => {
  const removed = [];
  const groups = [{ notifications: [{ notificationID: 1 }] }, { notifications: [{ notificationID: 2 }] }];
  const store = { m_rgNotificationTray: groups, GetNotificationsInTray() { return [this.m_rgNotificationTray, {}]; },
    RemoveGroupFromTray(group) { removed.push(group.notifications[0].notificationID); this.m_rgNotificationTray = this.m_rgNotificationTray.filter(item => item !== group); } };
  assert.equal(clear.clearNotificationTray(store), 2);
  assert.deepEqual(removed, [1, 2], "a copy of the tray is walked, so splicing does not skip");
  assert.equal(clear.clearNotificationTray({}), 0);
  assert.equal(clear.clearNotificationTray(undefined), 0);
  assert.equal(clear.clearNotificationTray({ RemoveGroupFromTray() { throw new Error("x"); }, m_rgNotificationTray: [1] }), 0);
});

test("Y14: the Notifications tab's own panel is wrapped in a Focusable with Clear all first (in Steam's focus tree)", () => {
  const steamPanel = { type: "SteamNotifications" };
  const tabs = [{ key: 0, title: "Notifications", panel: steamPanel }, { key: 999, decky: true, panel: { type: "Decky" } }, { key: 0, decky: true, panel: { type: "x" } }];
  assert.equal(clear.wrapNotificationsTab(tabs, () => ({})), true);
  const wrapped = tabs[0].panel;
  assert.notEqual(wrapped, steamPanel);
  assert.equal(wrapped.props.panel, steamPanel, "Steam's own list kept as is");
  assert.equal(clear.wrapNotificationsTab(tabs, () => ({})), false, "once per panel");
  assert.equal(tabs[1].panel.type, "Decky");
  assert.equal(clear.isNotificationsTab(tabs[2]), false, "a Decky tab is never Steam's Notifications");
  // 3.5.1 (TV pass): no Focusable of Core's around Steam's list any more: a fragment of the focus-follow anchor, Clear all,
  // then Steam's list, so Steam's own scroll panel stays the one nearest the focus.
  const rendered = wrapped.type({ panel: steamPanel, store: () => ({}) });
  assert.equal(rendered.type, "Fragment");
  assert.equal(rendered.props.children[0].type, "span");
  assert.equal(rendered.props.children[2], steamPanel);
  const button = rendered.props.children[1].type({ store: () => ({}) }).props.children[1];
  assert.equal(button.type, "Focusable");
  assert.equal(button.props.className, clear.NOTIF_CLEAR_CLASS);
  assert.equal(typeof button.props.onActivate, "function", "the A button presses it");
  assert.equal(button.props.children[0], "Clear all");
  assert.equal(clear.wrapNotificationsTab([{ get key() { throw new Error("x"); } }]), false, "never throws");
});

test("Y14: Clear all wired through Core's tabs hook, worded in every language, styled as a compact action", () => {
  assert.match(source("qam.ts"), /const decorate = \(window as any\)\[QAM_TABS_DECORATOR\]; if \(typeof decorate === "function"\) decorate\(tabs\);/);
  assert.match(source("index.tsx"), /(?:installOptionalHook|deferHook)\("Notifications Clear all", installNotificationsClear\)/);
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.ok(clear.notifClearLabel(language), language);
  assert.equal(clear.notifClearLabel("it-IT"), "Cancella tutto");
  assert.equal(clear.notifClearLabel("xx"), "Clear all");
  const css = part(styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_STD", StandardTemplateContainer: "_STC", NewIndicator: "_NI", Timestamp: "_TS" } }, {}).css, "notifications");
  assert.match(css, /\[data-core-notif-clear\]\{display:inline-flex !important;align-items:center !important;margin-left:auto !important/, "the header's right end");
  assert.match(css, /\[data-core-notif-clear\]:is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\)/, "the compact item's line underneath");
  assert.match(source("coreNotificationsClear.tsx"), /closest\?\.\("\.tab_Notifications"\)\?\.previousElementSibling/, "the header found from the tab's own scroller");
});
