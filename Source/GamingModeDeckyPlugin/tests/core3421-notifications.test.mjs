// Eternal Core 3.4.21 (Y14, Gemini on tour 3.4.20 55; the full snapshot's Quick Access document): one unread dot per
// row, Core rows' icon inline left of the text. Its "Clear all" was removed in 3.5.3 (Vonn's decision).
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");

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

// 3.5.3 (Vonn's decision): "Clear all" is gone. Core no longer wraps or decorates Steam's Notifications tab: no panel of
// Core's around Steam's list, no tab decorator in Quick Access's tabs hook, no deferred install, no Clear all rules.
test("3.5.3: Steam's Notifications tab is left as Steam draws it (no Clear all, no wrapper, no decorator)", () => {
  assert.equal(existsSync(join(here, "..", "src", "coreNotificationsClear.tsx")), false, "the wrapper module is gone");
  assert.doesNotMatch(source("qam.ts"), /QAM_TABS_DECORATOR|tabs-decorator/, "Quick Access's tabs hook decorates nothing");
  assert.doesNotMatch(source("index.tsx"), /NotificationsClear|Notifications Clear all/);
  const css = part(styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_STD", StandardTemplateContainer: "_STC", NewIndicator: "_NI", Timestamp: "_TS" } }, {}).css, "notifications");
  assert.ok(css.length > 0, "the notifications rules are still built");
  assert.doesNotMatch(css, /data-core-notif-clear/, "no Clear all rules");
});
