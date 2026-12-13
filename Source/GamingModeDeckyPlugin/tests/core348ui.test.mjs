import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.8, the UI half (docs/eternal/QUEUE-3.4.8.md and design-3.4.8-gemini-spec.md): pure helpers loaded
// on their own, wiring and styles checked by their shape.
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const repo = file => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Screensaver: the date line copies the top bar's date only, never Core's weather glued onto it ("December 552").
test("screensaver date text leaves the weather out of the date line", () => {
  const stubs = { "./decky": { DFL: {} }, "./controlBackend": { call: async () => ({}) },
    "./coreScreensaverDefault": { applyStarfieldDefault() {}, createScreensaverControl: () => ({}) },
    "./coreSaverCards": { saverModeSetting: {}, saverCards: () => [], readCardSources: () => ({}) },
    "./coreLookLocale": { coreLookCopy: () => ({}) }, "./coreBoot": { previewBoot() {} } };
  const { screensaverDateText } = loadTs("circlesScreensaver.ts", stubs);
  const text = value => ({ nodeType: 3, textContent: value });
  const span = (cls, value, kids = []) => ({ nodeType: 1, className: cls, textContent: value + kids.map(k => k.textContent).join(""), childNodes: kids });
  // main.py's badge: divider, date, weather (icon + temp + H/L).
  const date = span("core-clock-date", "sat, dec 5");
  const weather = span("core-clock-weather", "", [span("core-clock-temp", "52°"), span("core-clock-hl", "H 55 L 40")]);
  const badge = { childNodes: [span("core-clock-divider", ""), date, weather],
    get textContent() { return this.childNodes.map(n => n.textContent).join(""); },
    querySelector: selector => selector === ".core-clock-date" ? date : null };
  assert.match(badge.textContent, /52°/);
  assert.equal(screensaverDateText(badge), "Sat, Dec 5");
  // An older badge with the date as its own text, and a stray weather child.
  const legacy = { childNodes: [text(" december 5 "), span("x", "52°")], querySelector: () => null };
  assert.equal(screensaverDateText(legacy), "December 5");
  assert.equal(screensaverDateText(null), undefined);
  assert.doesNotMatch(source("circlesScreensaver.ts"), /date\?\.textContent/);
});

const styles = loadTs("coreUiStyles.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCssSource(maps, {});

// Item 18 / spec 1 (the lockup) is pinned in coreUiPhase2; item 58: the power menu.
test("58. Power menu: tighter rows and padding, over the live Starfield (its own host, never nested)", () => {
  const built = sheet({ contextmenu: { contextMenuContents: "_CmC", contextMenuItem: "_CmI", BasicContextMenuHeader: "_CmH", ContextMenuSeparator: "_CmS" } });
  const css = part(built.css, "power-menu");
  const S = styles.CORE_POWER_MENU_SPACING;
  assert.ok(S.padPx < 8 && S.rowPx < 48 && S.insetPx < 22, "every spacing below 3.4.7's");
  assert.match(css, new RegExp(`\\{background-color:#000000 !important;[^}]*padding-top:${S.padPx}px !important;padding-bottom:${S.padPx}px`));
  assert.match(css, new RegExp(`_CmI\\._CmI\\{[^}]*min-height:${S.rowPx}px !important;padding:0 ${S.insetPx}px`));
  const host = JSON.parse(JSON.stringify(built.hosts)).find(entry => entry.id === "power-menu");
  assert.equal(host?.alone, true);
});

// Item 59 / spec 2 (rail part): no divider beside the rail; the rounded fill is inset so it never clips.
test("59. Quick Access rail: no divider line, the open and focused tab's rounded fill drawn inside the tab", () => {
  const css = part(sheet({ quickaccess: { Tab: "_T", Tabs: "_Ts", TabsWithFooter: "_Tw", TabList: "_Tl", Selected: "_S" } }).css, "qam-tabs");
  assert.doesNotMatch(css, /inset 1px 0 0/, "Core's 1 px divider is gone");
  assert.match(css, /_Ts\._Ts,[^{]*_Tw\._Tw,[^{]*_Tl\._Tl\{[^}]*box-shadow:none !important;border:0 !important/);
  assert.match(css, /_Ts\._Ts::before,[^{]*\{[^}]*opacity:0/, "no pseudo-element line on the rail");
  assert.match(css, new RegExp(`_T\\._T::before\\{content:"" !important;[^}]*position:absolute !important;inset:${styles.CORE_QAM_TAB_FILL_INSET_PX}px !important;border-radius:var\\(--core-r-control, 9px\\)`));
  assert.match(css, /_T\._T:is\(\.gpfocus,:focus-visible\)\{background-color:transparent/, "the tab's own box never fills");
  const selected = part(sheet({ quickaccess: { Tab: "_T", Tabs: "_Ts", Selected: "_S" } }).css, "qam-tab-selected");
  // 3.4.15 (items 12, 22): the open tab is no plate, the one short crimson line inside the tab; focused, the grey plate
  // with that same line underneath (never the left bar).
  assert.match(selected, /_T\._T\._S\._S::before[^{]*\{background-color:transparent !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\)/);
  assert.match(css, /_T\._T:is\(\.gpfocus,:focus-visible\)::before\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\)/);
  assert.match(selected, /_T\._T\._S\._S,[^{]*\{background-color:transparent/);
});

// Items 60 and 32 / spec 3: Jarvis's family mark in the rail and the header; "Full page".
test("60, 32. Jarvis: the family logo in the rail and the panel header; Full page keeps three buttons on one line", () => {
  const jarvis = source("JarvisSection.tsx");
  // Mark V: below 64 px the micro-alone orb (tests/core3414.test.mjs).
  assert.match(jarvis, /export function JarvisOrbIcon\(\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{24\}/);
  assert.match(jarvis, /export function JarvisMark\(/);
  assert.doesNotMatch(jarvis, /stroke=\{CRIMSON\}/, "no hand-drawn crimson orb");
  assert.match(jarvis, /\.core-jarvis-buttons \.DialogButton,[^}]*white-space:nowrap/);
  // 3.4.20 (X21): the status kicker follows the name on the same row.
  assert.match(source("index.tsx"), /<JarvisMark size=\{28\} \/>Jarvis<JarvisTitleKicker locale=\{\(\) => currentLocale\} \/><\/div>/);
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  assert.match(art.FAMILY_EMBLEMS.jarvis.micro, /#22B8FF/i, "Jarvis's brand master v6.3 blue");
  const { jarvisCopy } = loadTs("jarvisReport.ts", {}, new Map());
  assert.equal(jarvisCopy("en").page, "Full page");
  for (const locale of ["it", "es", "fr", "de", "pt", "uk", "zh", "ja", "ko", "hi", "ru"]) assert.ok(jarvisCopy(locale).page.length <= jarvisCopy("en").page.length + 8, locale);
});

// Item 12: a little more vertical padding. 3.4.13 polish (tour 71): the crimson accent is a thin top edge, not a left bar
// (a crimson left bar means focus only), so the text starts at the card's own left padding.
test("12. toasts: the crimson accent (3.4.20 X22: a 3 px left bar), the text at the card's left padding", () => {
  const T = styles.CORE_TOAST;
  assert.ok(T.padYPx >= 10 && T.barPx === 3 && T.textLeftPx >= 16 && T.textLeftPx <= 20);
  assert.equal(styles.CORE_TOAST_TEXT_LEFT_PX, T.textLeftPx);
  const css = part(sheet({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", Title: "_TI", Body: "_BO", Header: "_HD" } }).css, "toasts");
  assert.match(css, new RegExp(`_ST\\._ST\\{[^}]*padding-left:${styles.CORE_TOAST_TEXT_LEFT_PX}px !important;padding-right:16px !important;padding-top:${T.padYPx}px !important;padding-bottom:${T.padYPx}px`));
  assert.match(css, /_ST\._ST > \*\{margin-left:0 !important;padding-left:0/);
  assert.match(css, new RegExp(`_ST\\._ST\\{[^}]*background-image:linear-gradient\\(#E0314A, #E0314A\\) !important;background-size:${T.barPx}px 100% !important;background-position:0 0 !important`), "the left bar");
  assert.doesNotMatch(css.match(/_ST\._ST\{[^}]*\}/)?.[0] ?? "", /radial-gradient/, "no left bar's round caps");
});

// Items 62 and 30: Steam's own look for every notification entry; Core's (Decky-drawn) entries lose their extra time.
test("62, 30. Quick Access notifications: Steam's look for all entries, Core's colour on the unread dot only, one time", () => {
  const css = part(sheet({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", StandardTemplateContainer: "_STC", Title: "_TI", Timestamp: "_TS", NewIndicator: "_NI", Body: "_BO" } }).css, "notifications");
  // 3.4.20 (X22): still no Core card over an entry at rest; the X22 rules (the marked rows, Core's own nodes, the 7 px dot)
  // are checked in tests/core3420-notifications.test.mjs.
  const steamRules = css.split("}").filter(rule => !/data-core-notif|_NI\._NI(\{width| \*)/.test(rule)).join("}");
  assert.doesNotMatch(steamRules, /background|border-radius|font-weight|transform/, "no Core card");
  assert.match(css, /_NI\._NI\{color:#E0314A !important\}/);
  assert.match(css, /html\[data-core-ui\] \.DeckyGamepadUIQAMToast \._TS\._TS\{display:none !important\}/, "Decky's own time is hidden; Steam's stays");
  assert.equal(styles.DECKY_QAM_TOAST_CLASS, "DeckyGamepadUIQAMToast");
});

// Item 65: Core-managed plugins are not listed in Quick Access.
test("65. Quick Access plugin list: CSS Loader, TabMaster and Weather rows are hidden; nothing else", () => {
  const labels = loadTs("coreLabels.ts", {}, new Map());
  assert.equal(labels.CORE_MANAGED_PLUGIN_ATTRIBUTE, styles.CORE_MANAGED_PLUGIN_ATTRIBUTE);
  for (const name of ["CSS Loader", "CSSLoader", "TabMaster", "Tab Master", "Weather", "Minimal Weather", "Weather-Project"]) assert.ok(labels.managedPluginId(name), name);
  for (const name of ["The Collector", "Awesome Mix", "Core", "Weather Station Pro", "CSS Loader Themes", ""]) assert.equal(labels.managedPluginId(name), undefined, name);
  // A fake list: two rows shaped like Decky's PluginView, one text inside a plugin page.
  const make = (tag, cls = "") => { const el = { tag, className: cls, children: [], childNodes: [], attrs: {}, parentElement: null,
    classList: { contains: c => el.className.split(" ").includes(c) }, setAttribute(k, v) { el.attrs[k] = v; }, removeAttribute(k) { delete el.attrs[k]; } };
    return el; };
  const add = (parent, child) => { child.parentElement = parent; if (child.nodeType !== 3) parent.children.push(child); parent.childNodes.push(child); return child; };
  const text = (parent, value) => add(parent, { nodeType: 3, nodeValue: value, parentElement: parent });
  const root = make("div");
  const row = name => { const button = add(root, make("div", "DialogButton")); const flex = add(button, make("div")); add(flex, make("svg")); text(add(flex, make("div")), name); return button; };
  const css = row("CSS Loader"), collector = row("The Collector");
  const page = add(root, make("div")); text(add(page, make("p")), "Weather");
  const all = [];
  const walk = node => { for (const child of node.childNodes) { if (child.nodeType === 3) all.push(child); else walk(child); } };
  walk(root);
  const doc = { querySelectorAll: () => [root], createTreeWalker: () => { let i = -1; return { nextNode: () => all[++i] ?? null }; } };
  root.querySelectorAll = () => [css, collector].filter(el => "data-core-managed-plugin" in el.attrs);
  assert.equal(labels.markManagedPluginRows(doc, "._QaMenu"), 1);
  assert.equal(css.attrs["data-core-managed-plugin"], "css-loader");
  assert.equal(collector.attrs["data-core-managed-plugin"], undefined);
  const hide = part(sheet({ quickaccess: { Menu: "_QaMenu" }, gamepaddialog: { Field: "_F" } }).css, "qam-managed-plugins");
  assert.match(hide, /_QaMenu\._QaMenu \._F\._F:has\(\[data-core-managed-plugin\]\)[^{]*\{display:none !important\}/);
  assert.match(source("coreUi.ts"), /relabelQuickAccess\(doc, dom\.qamMenu\);\n[^\n]*\n\s*markManagedPluginRows\(doc, dom\.qamMenu\);/);
});

// Item 8: Downloads with nothing to show: Steam draws no Downloads page, so the empty screen hangs off the route.
function fakeDoc({ page = false, item = false } = {}) {
  const attrs = {};
  const made = [];
  const node = tag => { const el = { tag, className: "", attrs: {}, children: [], textContent: "", setAttribute(k, v) { el.attrs[k] = v; }, getAttribute: k => el.attrs[k] ?? null,
    appendChild(child) { el.children.push(child); child.parent = el; return child; }, remove() { el.parent.children.splice(el.parent.children.indexOf(el), 1); el.removed = true; } }; made.push(el); return el; };
  const root = node("nav");
  const doc = {
    documentElement: { getAttribute: k => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = String(v); }, removeAttribute: k => { delete attrs[k]; } },
    createElement: node, body: root,
    querySelector(sel) {
      if (sel === "._Page") return page ? {} : null;
      if (sel === "._Item") return item ? {} : null;
      if (sel === "[data-react-nav-root]") return root;
      if (sel === "[data-core-downloads-route-empty]") return root.children.find(el => "data-core-downloads-route-empty" in el.attrs) ?? null;
      return null;
    },
    querySelectorAll(sel) { return sel === "[data-core-downloads-route-empty]" ? root.children.filter(el => "data-core-downloads-route-empty" in el.attrs) : []; },
  };
  return { doc, root, attrs };
}
test("8. Downloads: on the route with no page and no item, Core's empty screen on the route container after two passes", () => {
  const dl = loadTs("coreDownloads.ts", {}, new Map());
  const words = { ...dl.coreDownloadsWords("en"), body: "What you download shows up here." };
  const parts = { page: "._Page", item: "._Item" };
  const { doc, root } = fakeDoc();
  assert.equal(dl.syncDownloadsRouteEmpty(doc, true, parts, words), "waiting", "Steam may still be drawing the page");
  assert.equal(dl.syncDownloadsRouteEmpty(doc, true, parts, words), "shown");
  const box = root.children[0];
  assert.equal(box.className, dl.DOWNLOADS_EMPTY_CLASS);
  assert.equal(box.children[0].textContent, "Nothing downloading");
  assert.equal(box.children[1].textContent, words.body);
  assert.equal(dl.syncDownloadsRouteEmpty(doc, true, parts, words), "shown", "mounted once");
  assert.equal(root.children.length, 1);
  assert.equal(dl.syncDownloadsRouteEmpty(doc, false, parts, words), "none", "any other route takes it away");
  assert.equal(root.children.length, 0);
  for (const state of [{ page: true }, { item: true }]) {
    const other = fakeDoc(state);
    dl.syncDownloadsRouteEmpty(other.doc, true, parts, words); dl.syncDownloadsRouteEmpty(other.doc, true, parts, words);
    assert.equal(other.root.children.length, 0, "Steam's own page or an item: Steam's page as it is");
  }
  const ui = source("coreUi.ts");
  assert.match(ui, /function markDownloadsIdle\(doc: Document, dom: CoreUiSheet\["dom"\]\) \{[\s\S]{0,400}syncDownloadsRouteEmpty\(doc, doc\.documentElement\.getAttribute\(CORE_PAGE_ATTRIBUTE\) === "downloads"/);
  const css = sheet({ downloads: { DownloadsPage: "_DP", SectionItem: "_SI", ItemLists: "_IL", ProgressBar: "_PB" }, mainmenu: { Menu: "_MM" } }).css;
  assert.match(css, /\[data-core-downloads-route-empty\]\{position:absolute !important;left:50% !important;top:45%/);
  assert.match(part(css, "downloads-page"), /\[data-core-downloads-route-empty\]::before\{content:"" !important;[^}]*url\(/);
});

// Item 57: Media's empty-state text never draws over the Steam menu.
test("57. Media's and Downloads' empty states sit just above the page and hide while the Steam menu or Quick Access is open", () => {
  const css = part(sheet({ mainmenu: { Menu: "_MM" } }).css, "polish-343");
  assert.match(css, /\.core-media-empty\{[^}]*z-index:1 !important/);
  // 3.4.21 (Y0b): Core's attribute only; the :has() at <html> that followed the focus is gone.
  assert.match(css, /:is\(\.core-media-empty,\[data-core-downloads-route-empty\]\):is\(html\[data-core-side-open\] \*\)\{visibility:hidden !important\}/);
});

// Items 21 and 44: one focus marker for covers, the rounded crimson ring with the lift.
test("21, 44. Home's tiles and Library covers: the rounded crimson ring with the lift, no bar inside the art", () => {
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, /export const HOME_TILE_RING = focusRingShadow\(\);/);
  // 3.4.19 (W12): the shelf and screen two take the shared cover-focus rule, its bar the ::after.
  assert.match(screen, /\$\{coverFocusCss\("\.core-row \.core-tile"/);
  assert.match(screen, /\.core-row\{[^\n]*padding:\$\{R\.liftPx \+ HOME_RING_PX \+ 4\}px \$\{R\.insetVw\}vw \$\{HOME_RING_PX\}px;/, "the row's scroller leaves room for the ring");
  assert.match(screen, /\.core-two \.core-two-row\{[^\n]*padding:\$\{R\.liftPx \+ HOME_RING_PX \+ 4\}px \$\{HOME_RING_PX \+ 1\}px 14px;/);
  const css = part(sheet({ library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" } }).css, "capsule-focus");
  // 3.4.15 (items 3, 7): no ring and no lift; the short crimson line inside the bottom of the cover (its ::after).
  assert.match(css, /:focus-within\)\{outline:none !important;outline-offset:0 !important;filter:none !important;animation:none !important;box-shadow:none !important;translate:none !important\}/);
  // 3.4.19 (W12): the Kinetic Dock bar: 28 x 3, 4 px up, scaling in.
  assert.match(css, /::after\{content:"" !important;display:block !important;position:absolute !important;left:50% !important;right:auto !important;top:auto !important;bottom:4px !important;width:28px !important;height:3px !important/);
  assert.doesNotMatch(css, /0 0 0 5px #E0314A/, "no ring");
  // 3.4.20 (X11): a wrapped capsule takes the same Kinetic Dock (capsule-focus), not polish-343's static line.
  assert.match(css, /\.Focusable:is\(\.gpfocus,:focus-visible\):not\(\._B\._B[^)]*\) \._B\._B[^,{]*,[^{]*\{z-index:20 !important;scale:none !important;translate:none !important;transform:translate3d\(0, -8px, 0\)/, "a wrapped capsule too");
  assert.doesNotMatch(part(sheet({ library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" } }).css, "polish-343"), /\._B\._B\{outline:none !important;outline-offset:0 !important;filter:none !important/);
});

// Items 22 and 40: achievements bars read, rounded.
test("22, 40. Home > Achievements: an 8 px pill bar on a visible gunmetal track, at least a pill of crimson once started", () => {
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /trackPx: 8 \}/);
  assert.match(tab, /\.core-ach-track\{[^\n]*background:#3A4048 !important;[^\n]*border-radius:999px;overflow:hidden\}/);
  assert.match(tab, /\.core-ach-track i\{[^\n]*border-radius:999px\}/);
  assert.match(tab, /\.core-ach-track i:not\(\[style\*="width: 0%"\]\):not\(\[style\*="width:0%"\]\)\{min-width:\$\{L\.trackPx\}px\}/);
});

// Items 23 and 42: the Club's name field.
test("23, 42. Club > Your standing: a gunmetal field with a border on the control radius, Save beside it, never clipped", () => {
  const club = source("club/ClubTab.tsx");
  assert.match(club, /\.ph-club-name input\{[^}]*border:1px solid \$\{coreAlpha\(CORE\.steel, 0\.18\)\}!important;border-radius:\$\{CORE_RADII\.control\}px!important;background:\$\{CORE\.gunmetalRaised\}!important/);
  assert.match(club, /\.ph-club-box\.ph-club-box-name\{overflow:visible;padding:14px 18px\}/);
  assert.match(club, /<Focusable className="ph-club-name-row" flow-children="row">\s*<TextField[\s\S]{0,300}<DialogButton/);
});

// Item 38 (with 16): Home's L1/R1 row is hidden until the page scrolls down from screen one.
test("38. Home's L1/R1 row: hidden while Home's page sits at its top, by its scroll (never a focus test)", () => {
  const ui = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  assert.equal(ui.homeTabsHidden(true, false), true);
  assert.equal(ui.homeTabsHidden(true, true), false);
  assert.equal(ui.homeTabsHidden(false, false), false, "no Home on screen: nothing hidden");
  assert.match(source("coreUi.ts"), /const want = homeTabsHidden\(!!doc\.querySelector\("\[data-core-home-one\]"\), scrolled\);/);
  const css = part(sheet({ gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_GTP", Tab: "_T", TabRow: "_TR", TabHeaderRowWrapper: "_TW" } }).css, "home-tabs");
  // 3.4.15 (item 29, Vonn: only the L1/R1 icons were to go): the tab names stay on screen; only the keys wait.
  assert.doesNotMatch(css, /data-core-home-tabs="hidden"\] \*\)[^{]*\{opacity:0/, "the names are never hidden");
  assert.match(css, /_TW\._TW[^{]*\{transition:opacity 150ms ease-out !important;opacity:1 !important;visibility:visible !important\}/);
  assert.doesNotMatch(css, /gpfocuswithin\)[^{]*_TW[^{]*\{[^}]*visibility:hidden/, "the row's visibility never keys on focus");
  // 3.4.9 (tour 68: L1 and R1 still beside HOME / CONSOLES at Home's top): the top keys wait for the same signal.
  assert.match(source("coreHomeScreen.tsx"), /\nhtml\[\$\{CORE_HOME_TABS_ATTRIBUTE\}="hidden"\] \.core-pages \.core-key\{visibility:hidden\}\n/);
  assert.equal(styles.CORE_HOME_TABS_ATTRIBUTE, "data-core-home-tabs");
});

// Item 39: the tab name itself shows hover and focus.
test("39. tab rows: the hovered or focused tab's name sits on the focus standard's plate (grey, the crimson line underneath; control radius); the tab's box stays clear", () => {
  const css = part(sheet({ gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_GTP", Tab: "_T", TabTitle: "_TT", TabRow: "_TR" } }).css, "home-tabs");
  assert.match(css, /_T\._T \._TT\._TT[^{]*\{padding:4px 10px !important;margin:-4px -10px !important;border-radius:var\(--core-r-control, 9px\)/);
  // 3.4.13 polish (tour 04, 07): focus only; a parked mouse pointer's :hover never plates a tab.
  // 3.4.19 (W14a): no plate from the focus; the marker is the open tab's line alone.
  assert.match(css, /_T\._T:is\(\.gpfocus\) \._TT\._TT[^{]*\{background-color:transparent !important;background-image:none/);
  assert.match(css, /_T\._T:is\(\.gpfocus\)(,[^{]*)?\{background-color:transparent !important;background-image:none/);
  assert.doesNotMatch(css, /_T\._T:[^{]*:hover/, "no hover plate");
});

// Item 41: one shape for the L1/R1 key glyphs.
test("41. Home's L1 / R1 keys: the tab rows' small radius, whole on every side", () => {
  assert.match(source("coreHomeScreen.tsx"), /\.core-pages \.core-key\{[^\n]*overflow:visible;border-radius:\$\{CORE_RADII\.small\}px\}/);
  assert.match(source("coreUiStyles.ts"), /border: `\$\{CORE_PAGE_KEY\.borderPx\}px solid \$\{C\.hint\}`, "border-radius": SMALL,/);
});

// Item 10: box art standing in as the hero becomes the blurred cover backdrop.
test("10. a hero that is only box art (ratio under 1.25) is shown as the blurred, darkened cover backdrop", () => {
  const empty = loadTs("coreEmptyStates.ts", {}, new Map());
  const art = (w, h, src = "https://cdn/x.png") => ({ naturalWidth: w, naturalHeight: h, complete: true, src });
  assert.equal(empty.heroBoxArt([art(600, 900)]), "https://cdn/x.png", "a portrait cover");
  assert.equal(empty.heroBoxArt([art(512, 512)]), "https://cdn/x.png", "a square box");
  assert.equal(empty.heroBoxArt([art(1920, 620)]), undefined, "a real hero stays");
  assert.equal(empty.heroBoxArt([art(600, 900), art(1920, 620)]), undefined, "any wide art keeps the header as it is");
  assert.equal(empty.heroBoxArt([{ naturalWidth: 0, naturalHeight: 0, complete: false }]), undefined, "still loading");
  assert.equal(empty.heroBoxArt([art(600, 900, "javascript:alert(1)")]), undefined, "never an unsafe address");
  const ui = source("coreUi.ts");
  assert.match(ui, /const state = boxArt \? "cover" : heroFallback\(/);
  assert.match(source("coreUiStyles.ts"), /filter: `blur\(\$\{HERO_COVER\.blurPx\}px\) brightness\(\$\{HERO_COVER\.brightness\}\)`/);
});

// Items 25, 45 to 50 and 52: the game pages.
test("25, 45-50, 52. game pages: the band behind Play, Play in Core's look, nothing clipped, roomy cards on one radius, one ROM tab marker", () => {
  const built = sheet({ appdetails: { ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", AppButtons: "_AB", PlaySection: "_PS", GameInfoContainer: "_GI" },
    actionbutton: { PlayButton: "_PB", PlayButtonContainer: "_PC" }, appsection: { AppDetailsSectionContainer: "_SC" } }).css;
  const css = part(built, "game-page-348");
  assert.match(css, /_AR\._AR::before\{content:"" !important;[^}]*background-color:#000000 !important;[^}]*opacity:0\.72 !important;transform:rotate\(180deg\) !important;[^}]*mask-image:linear-gradient\(180deg, #000000 35%, transparent 100%\)/, "25: the scrim");
  assert.match(css, /_PB\._PB:is\(\.gpfocus,:focus-visible\)[^{]*\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #FFFFFF 1\.5px/, "45, 3.4.10: Play focused is the standard's primary form (the white line underneath), no ring");
  assert.match(css, /_PB\._PB,[^{]*\{display:inline-flex !important;[^}]*border-radius:var\(--core-r-control, 9px\)/);
  assert.match(css, /\.romm-core-playbar\{overflow:visible !important\}/, "49: the ROM Play never clipped");
  assert.match(css, /_AR\._AR\{position:relative !important;isolation:isolate !important;padding-top:7px/, "room for the lift and the ring");
  assert.match(css, /_AB\._AB > \*,[^{]*\{display:inline-flex !important;align-items:center !important;justify-content:center/, "46: whole icons");
  assert.match(css, /_SC\._SC,[^{]*_GI\._GI\{padding:18px 22px !important;box-sizing:border-box !important;overflow:hidden !important;border-radius:var\(--core-radius-float, 8px\)/, "47, 48");
  assert.match(css, /\[data-core-pal="panel"\]:is\(html\[data-core-page="game"\] \*\)\{border-radius:var\(--core-radius-float, 8px\)/);
  assert.match(css, /_GI\._GI img:is\(\[src\*="600x900"\][^{]*\{border-radius:var\(--core-r-tile, 10px\) !important;margin:4px/, "26: the cover inset, rounded");
  assert.match(css, /\.romm-game-view :is\(\.romm-core-card,\.romm-ext-card\) > :first-child:not\(img\)\{background-color:transparent !important;[^}]*border-radius:inherit/, "50: no square box in a card");
  const rom = part(built, "rom-screen-two");
  // 3.4.15 (items 10, 12): one marker, Core's short line inside the tab's box; The Collector's bar under the label is not drawn.
  assert.match(rom, /\.romm-tab\.romm-tab\.romm-tab-active\{background-color:transparent !important;color:#FFFFFF !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\)/, "52: one marker");
  // 3.4.19 (W14a): a focused ROM tab takes no plate; the open tab keeps the one line.
  assert.match(rom, /\.romm-tab\.romm-tab:is\(\.gpfocus,:focus-visible\):not\(\.romm-tab-active\)\{background-color:transparent !important;background-image:none/);
  assert.match(rom, /\.romm-tab\.romm-tab \.romm-tab-label::after\{content:none !important;display:none !important/);
  assert.doesNotMatch(rom, /romm-tab[^{]*\{[^}]*box-shadow:inset 0 -3px/, "no underline drawn as a shadow on the rounded tab");
  assert.doesNotMatch(rom, /:focus-visible\)\{background-color:#1A1D21/, "no gunmetal focus fill on a ROM tab");
});

// Items 24 and 27: the footer's fade band on Search and on a game page scrolled to its tabs.
test("24, 27. Search and a game page's scrolled tabs fade out under the footer", () => {
  const css = part(sheet({ header: { Header: "_H" }, footer: { BasicFooter: "_F" } }).css, "chrome-backing");
  assert.match(css, /body:is\(\[data-core-page="search"\] \*\) \._F\._F::before/);
  // 3.4.16 (T5): a game page backs the footer always, scrolled or not.
  // 3.4.18 (V11): a game page has no footer band any more (its scroller keeps clear of the footer).
  assert.doesNotMatch(css, /body:is\(\[data-core-page="game"\] \*\) \._F\._F::before/);
});

// Item 29: Steam Settings' active row.
test("29. Steam Settings: the page you are on is white, however Steam marks it (3.4.15: the crimson left bar only means focus)", () => {
  const css = part(sheet({ settings: { PagedSettingsDialog_PageListColumn: "_PL", PagedSettingsDialog_PageListItem: "_PI", Active: "_A" } }).css, "settings-pages");
  assert.match(css, /_PI\._PI\._A\._A,[^{]*_PI\._PI\[aria-selected="true"\],[^{]*_PI\._PI\.Selected\{background-color:transparent !important;background-image:none !important;color:#FFFFFF !important\}/);
  assert.match(css, /_PI\._PI\._A\._A::before,[^{]*\{background-color:transparent !important;background-image:none/);
});
