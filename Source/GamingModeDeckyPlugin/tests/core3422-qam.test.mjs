// Eternal Core 3.4.22 (QUEUE-3.4.15, tour 3.4.21 Z5, Z6, Z9, Z11, Z17, Z19, Z20, Z26, Z27, Z31-Z34): Quick Access > Core's
// header row and TV rows, Notifications' title line, the Steam menu's focus (home and in-game), the top-bar search field
// and the Search pill, Core's notification mark, the game column's ROM entries, the tour's Decky captures.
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
const tour = loadTs("coreUiTour.ts", {}, cache);
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const plain = (value) => JSON.parse(JSON.stringify(value));

// Specificity of one complex selector (ids, classes/attributes/pseudo-classes, types), :not/:is/:has by their argument.
function specificity(selector) {
  let ids = 0, classes = 0, types = 0;
  const strip = (text) => {
    let out = "", i = 0;
    while (i < text.length) {
      const m = /^:(not|is|has)\(/.exec(text.slice(i));
      if (m) {
        let depth = 1, j = i + m[0].length;
        while (j < text.length && depth) { if (text[j] === "(") depth++; else if (text[j] === ")") depth--; j++; }
        const inner = text.slice(i + m[0].length, j - 1).split(",").map(part => specificity(part.trim()));
        const best = inner.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0] ?? [0, 0, 0];
        ids += best[0]; classes += best[1]; types += best[2];
        i = j; continue;
      }
      out += text[i]; i++;
    }
    return out;
  };
  const rest = strip(selector);
  ids += (rest.match(/#[\w-]+/g) ?? []).length;
  classes += (rest.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length;
  types += (rest.replace(/\[[^\]]*\]/g, "").match(/(^|[\s>+~])[a-z][\w-]*/gi) ?? []).length + (rest.match(/::[\w-]+/g) ?? []).length;
  return [ids, classes, types];
}
const beats = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

test("Z19, Z32: the focused Steam menu row's plate and bar outrank menu-rows' transparent row; the wrapper path matches", () => {
  const maps = { mainmenu: { Menu: "_MM", Item: "_MI", ItemOuter: "_MO", ItemIcon: "_II", ItemLabel: "_IL", NavigationColumn: "_NC", NavigationBox: "_NB" } };
  const css = styles.buildCoreUiCssSource(maps, {}).css;
  const rows = part(css, "menu-rows"), focus = part(css, "menu-focus");
  const rowSel = /(html\[data-core-ui\] \._MM[^{,]*\._MI\._MI:not\(#core-ui-boost\):not\(:is\([^{]*?\) \*\))\{display:flex/.exec(rows)[1];
  const focusRule = /([^}]*)\{background-color:#4B545D !important;background-image:radial-gradient/.exec(focus)[1];
  const focusSel = /html\[data-core-ui\] \._MM[^,]*?\._MI\._MI:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)/.exec(focusRule)?.[0];
  assert.ok(focusSel, "the focused row's selector");
  assert.ok(beats(specificity(focusSel), specificity(rowSel)) > 0, `${specificity(focusSel)} > ${specificity(rowSel)}`);
  // The wrapper path names the row relative to its wrapper (3.4.15 repeated "html ... Menu" after the wrapper).
  assert.match(focusRule, /\._MO\._MO:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\) \._MI\._MI:not\(#core-ui-boost\)/);
  assert.doesNotMatch(focus, /:is\(\.gpfocus,:focus-visible\) html\[data-core-ui\]/);
  // Z32: the menu column scrolls below the logo band; an overflowing list starts at the top.
  const scroll = part(css, "menu-scroll-3422");
  assert.match(scroll, /justify-content:safe center !important;overflow-y:auto !important/);
  assert.match(scroll, /scroll-padding-top:80px !important/);
  assert.match(scroll, /\._NB\._NB:not\(#core-ui-boost\)\{/, "the in-game navigation box too");
});

test("Z19: the tour captures the Steam menu after one Down and checks the plate and the left bar", () => {
  assert.equal(tour.STEAM_MENU_DOWN_KEY, "steam-menu-down");
  const run = source("coreUiTour.ts");
  assert.match(run, /enter: \(\) => \{ deps\.steam\.closeMenus\(\); deps\.steam\.openSteamMenu!\(\); deps\.steam\.menuDown!\(\); \}/);
  assert.match(source("CoreUiTourPanel.tsx"), /menuDown: \(\) => menuDownSoon\(\),/);
  const ok = checks.steamMenuFocusVerdict({ classes: "_2w9T Panel Focusable gpfocus", background: "rgb(75, 84, 93)", image: "radial-gradient(circle, rgb(224, 49, 74) 1.5px, transparent 1.6px), linear-gradient(rgb(224, 49, 74), rgb(224, 49, 74))" });
  assert.deepEqual(plain(ok), { id: "steamMenuFocus", ok: true, where: "_2w9T Panel Focusable gpfocus" });
  assert.match(checks.steamMenuFocusVerdict({ classes: "x", background: "rgba(0, 0, 0, 0)", image: "none" }).why, /no focus/);
  assert.match(checks.steamMenuFocusVerdict({ classes: "x", background: "rgb(75, 84, 93)", image: "none" }).why, /no crimson left bar/);
  assert.deepEqual(plain(checks.checkSteamMenuFocus({ title: "Steam Big Picture Mode" })), [], "only in the menu's window");
});

test("Z33: the game column's rows and the overlay's Controller settings button take Core's look", () => {
  const maps = { mainmenu: { Menu: "_MM", Item: "_MI", AppColumn: "_AC", NavigationColumn: "_NC" }, configsummary: { ControllerConfiguratorSummary: "_CS", ControllerLayout: "_CL" } };
  const css = part(styles.buildCoreUiCssSource(maps, {}).css, "ingame-focus-3422");
  assert.match(css, /\._AC\._AC:not\(#core-ui-boost\):not\(#core-z33\):not\(#core-z33b\):not\(#core-z33c\):not\(#core-z33d\) \.Panel\.Focusable:not\(:has\(\.Panel\.Focusable\)\):is\(\.gpfocus,:focus-visible\)/);
  assert.match(css, /\{background-color:#4B545D !important;background-image:radial-gradient/, "the row look");
  assert.match(css, /\._CS\._CS[^{]* \.Panel\.Focusable > \.Panel\.Focusable:last-child:not\(:has\(\*\)\)\{[^}]*background-color:#23282E !important/, "gunmetal at rest");
  assert.match(css, /:last-child:not\(:has\(\*\)\):is\(\.gpfocus,:focus-visible\)\{background-color:#E0314A !important/, "flat crimson focused, the white short line");
});

test("Z27: Core's slider in Quick Access > Core's rows, rest and focused, from the slider class map", () => {
  const maps = { slider: { SliderControl: "_SC", SliderTrack: "_ST", SliderHandle: "_SH", SliderNotchContainer: "_SN" }, gamepaddialog: { Field: "_F", FieldLabel: "_FL" } };
  const css = part(styles.buildCoreUiCssSource(maps, {}).css, "quick-slider-3422");
  assert.match(css, /\.ph-controls \.ph-quick-slider:not\(#core-z27\) \._ST\._ST[^{]*\{height:4px !important;border-radius:2px[^}]*linear-gradient\(90deg, #E0314A 0%, #E0314A calc\(var\(--normalized-slider-value, 0\) \* 100%\)/);
  assert.match(css, /\._SN\._SN:not\(#core-ui-boost\)\{display:none !important\}/, "no notches");
  assert.match(css, /\._SH\._SH[^{]*\{width:15px !important;height:15px !important;[^}]*border-radius:50% !important;background-color:#FFFFFF !important/, "round 15 px white knob");
  assert.match(css, /\.ph-quick-volume-row:not\(#core-z27\):has\(\.gpfocus\)[^{]*\{background-color:#4B545D !important/, "the row's focus from Steam's gamepad focus");
  assert.doesNotMatch(css, /\[class\*=/, "never a substring class selector");
});

test("Z17: Quick Access > Core's icons are the panel's own Focusable row, one Up from Audio output", () => {
  const center = source("ControlCenter.tsx");
  const order = center.indexOf("<QuickHeaderRow>{headerButtons}</QuickHeaderRow>");
  assert.ok(order > 0 && order < center.indexOf('data-core-quick="audio" data-core-volume-source'), "before the audio block");
  assert.match(center, /flow-children="horizontal"/);
  const base = { bottom: 600, footerTop: 700, overflow: 0, tiles: 4, captions: 4, output: "LG TV", titleButtons: true };
  assert.deepEqual(plain(checks.quickCoreVerdict({ ...base, headerReach: true })), [{ id: "quickCore", ok: true }]);
  assert.match(checks.quickCoreVerdict({ ...base, headerReach: false }).find(result => !result.ok).why, /outside the panel's focus tree/);
});

test("Z5: Notifications' title on one line: pill after the text, Clear all at the right end", () => {
  const css = styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_S" } }, {}).css;
  const notif = part(css, "notifications");
  assert.match(notif, /:has\(> \[data-core-notif-pill\]\),html\[data-core-ui\] :has\(> \[data-core-notif-clear="header"\]\)\{flex-wrap:nowrap !important/);
  assert.match(notif, /\[data-core-notif-pill\]\{order:1 !important;flex:none !important;margin-left:8px !important\}/);
  assert.match(notif, /\[data-core-notif-clear="header"\]:not\(#core-ui-boost\)\{order:2 !important;flex:0 1 auto !important/);
});

test("Z20, Z11: the top-bar field off Search: no chips, Core's row focus; the Search pill centred without a transform", () => {
  const css = styles.buildCoreUiCssSource({ header: { Header: "_H" } }, {}).css;
  const field = part(css, "search-field-3422");
  assert.match(field, /html\[data-core-ui\] :is\(\[data-core-search-clear\],\[data-core-search-voice\]\):not\(html\[data-core-page="search"\] \*\)\{display:none !important\}/);
  assert.match(field, /:focus-within[^{]*\{background-color:#4B545D !important;background-image:radial-gradient/, "the wide-row focus");
  assert.match(field, /::after[^{]*\{content:none !important;display:none !important/, "no compact line");
  const page = source("coreUiStyles.ts");
  assert.match(page, /position: "absolute", top: `\$\{L\.topPx\}px`, left: "0", right: "0", bottom: "auto", transform: "none", translate: "none"/);
  assert.match(page, /margin: "0 auto", "box-sizing": "border-box"/);
  assert.deepEqual(plain(checks.searchChipsVerdict({ page: "library", chips: 2 })), [{ id: "searchChips", ok: false, why: "2 search chip(s) drawn off the Search page" }]);
  assert.deepEqual(plain(checks.searchChipsVerdict({ page: "search", chips: 2 })), []);
  assert.match(source("coreSearchPage.ts"), /const leave = \(doc: Document\) => \{\r?\n\s+if \(!painted\.has\(doc\)\) return;/, "chips taken out once per visit");
});

test("Z26: Core's notification and toast mark is Core's own emblem", () => {
  const geometry = loadTs("coreMarkGeometry.ts", {}, cache);
  const notif = loadTs("coreQamNotifications.ts", {}, cache);
  const brand = geometry.emblemSvg("core", "alone", "core-notif-", 20);
  assert.match(notif.NOTIF_ICONS.core, /stroke-width="18"/, "the brand art (Mark V: the micro-alone orb at 20 px), not a three-circle glyph");
  assert.equal(notif.NOTIF_ICONS.core.replace(/ width="20" height="20" aria-hidden="true"/, ""), brand.replace(/ width="[^"]*" height="[^"]*"/, ""));
  const decky = source("decky.ts");
  assert.match(decky, /emblemSvg\("core", "alone", "core-toast-", 32\)/);
  assert.match(decky, /coreToaster as toaster/);
});

test("Z31, Z34: a ROM's column: Achievements, Guides, Walkthrough after Controller settings; a guide search URL", () => {
  function Row() {}
  const h = (type, props) => ({ type, key: props?.key ?? null, props: props ?? {} });
  const items = ["resume", "controller-settings", "notes", "recording", "exit"].map(key => h(Row, { key, onActivate() {} }));
  const entries = column.gameColumnEntries({ appid: 0x80000005 }, { walkthrough: "Walkthrough", achievements: "Achievements", guides: "Guides" }, { walkthrough() {}, achievements() {}, guides() {} });
  const merged = column.insertGameEntries(items, entries, h);
  assert.deepEqual(merged.map(item => item.key), ["resume", "controller-settings", "core-game:achievements", "core-game:guides", "core-game:walkthrough", "notes", "recording", "exit"]);
  assert.deepEqual(column.gameColumnEntries({ appid: 2161700 }, { walkthrough: "W", achievements: "A", guides: "G" }, { walkthrough() {}, achievements() {}, guides() {} }).map(entry => entry.id), ["walkthrough"], "a Steam game: Walkthrough only");
  const strip = (name) => name.replace(/\s*\([^)]*\)$/, "");
  assert.deepEqual(plain(column.romTitleAndConsole("SoulCalibur III (PS2)", strip)), { title: "SoulCalibur III", console: "PS2" });
  assert.deepEqual(plain(column.romTitleAndConsole("Tetris", strip)), { title: "Tetris", console: "" });
  assert.equal(column.romGuideSearchUrl("SoulCalibur III", "PS2"), "https://www.google.com/search?q=SoulCalibur%20III%20PS2%20guide");
  assert.equal(column.romGuideSearchUrl(" "), undefined);
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /achievements: romAchievementsLabel\(locale\(\)\), guides: romGuidesLabel\(locale\(\)\)/, "Achievements no longer gated on the bridge at render");
  assert.match(runtime, /\$\{IN_GAME_LOG\}: ROM Guides chosen/);
  assert.match(runtime, /bringBigPictureForward\(`\/library\/app\/\$\{id\}`\)/, "the ROM page when the bridge is missing");
  const guides = /const GUIDES: Record<string, string> = \{[\s\S]*?\};/.exec(source("coreGuides.tsx"))[0];
  for (const lang of ["en", "it", "es", "fr", "de", "pt", "ru", "uk", "zh", "ja", "ko", "hi"]) assert.match(guides, new RegExp(`\\b${lang}: "`), lang);
});

test("Z31, Z34: the column patcher finds the list without the panel layer, and a miss is not kept for good", () => {
  function Row() {}
  const h = (type, props, ...children) => ({ type, key: props?.key ?? null, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } });
  const list = ["resume", "controller-settings", "exit"].map(key => h(Row, { key, onActivate() {} }));
  // A column that draws the list itself (no panel, no list owner), carrying its window instance (the overlay).
  function Column() { return h("div", null, list); }
  const menu = h("nav", null, h(Column, { app: { appid: 0x80000005 }, visible: true, instance: {} }));
  const drawn = [];
  const patcher = column.createGameColumnPatcher(h, { entries: app => column.gameColumnEntries(app, { walkthrough: "W" }, { walkthrough() {} }), drawn: (_app, n) => drawn.push(n) });
  const patched = patcher.patch(menu);
  const out = patched.props.children.type(patched.props.children.props);
  assert.deepEqual(out.props.children.map(item => item.key), ["resume", "controller-settings", "core-game:walkthrough", "exit"]);
  assert.deepEqual(drawn, [1]);
  assert.equal(patcher.ready(), true);
  assert.equal(column.outline(h(Row, { app: 1, visible: true })), "Row(app,visible)");
});

test("Z9: Decky's tab comes back for the plugin captures (tabs rendered on the reveal, a wait and a retry)", () => {
  assert.match(source("qam.ts"), /subscribeNativeDeckyHidden\(\(\) => \{ try \{ refresh\(\); \}/);
  assert.equal(tour.DECKY_REVEAL_WAIT_MS, 600);
  assert.match(source("coreUiTour.ts"), /surface: "qam", retryMs: DECKY_RETRY_MS,/);
});

test("Z6: the agent asks the TV for the picture mode alone when the combined read had none", () => {
  const agent = readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "TvControl.cs"), "utf8");
  assert.match(agent, /if \(picture\.Mode is null\)\r?\n\s+\{\r?\n\s+string single = await session\.RequestJsonAsync\(LgWebOsProtocol\.GetPictureModeMessage/);
  assert.match(agent, /TV: picture mode read answered/);
});
