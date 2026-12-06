import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.6, the UI half (docs/eternal/QUEUE-3.4.6.md items 1-7, 8, 9 (Check again), 14, 14b, 14c, 15-17,
// 19-21): pure modules loaded on their own, wiring checked by its shape.
const cache = new Map();
const load = file => loadTs(file, {}, cache);
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plugin = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value ?? null));

// A tiny DOM: elements with a box, classes, attributes, children and contains().
function el({ cls = "", attrs = {}, box = { width: 10, height: 10 }, text = "", kids = [] } = {}) {
  const node = {
    className: cls, attrs: { ...attrs }, children: [], parentElement: null, textContent: text,
    classList: { contains: name => node.className.split(/\s+/).includes(name) },
    dataset: {},
    getAttribute: k => (k in node.attrs ? node.attrs[k] : null), setAttribute: (k, v) => { node.attrs[k] = String(v); },
    hasAttribute: k => k in node.attrs, removeAttribute: k => { delete node.attrs[k]; },
    getBoundingClientRect: () => ({ ...box, top: 0, left: 0, bottom: box.height, right: box.width }),
    contains: other => { for (let n = other; n; n = n.parentElement) if (n === node) return true; return false; },
    appendChild: child => { child.parentElement = node; node.children.push(child); return child; },
    clicks: 0, click() { node.clicks++; },
  };
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith("data-")) node.dataset[k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  for (const kid of kids) node.appendChild(kid);
  return node;
}
const all = root => { const out = []; const walk = n => { for (const c of n.children) { out.push(c); walk(c); } }; walk(root); return out; };
const matches = (node, selector) => selector.split(",").some(part => {
  const s = part.trim();
  if (s.startsWith(".")) return s.slice(1).split(".").every(name => node.className.split(/\s+/).includes(name));
  const attr = s.match(/^\[([a-z-]+)\]$/); if (attr) return node.hasAttribute(attr[1]);
  const sub = s.match(/^\[class\*="([^"]+)"\]$/); if (sub) return node.className.includes(sub[1]);
  return false;
});

// ---- 21 and 8: the Dashboard steps under Steam's layers ----

test("21. Steam's modals, confirm dialogs, context menus and the power menu are the layers the Dashboard yields to", () => {
  const layers = load("dashboardLayers.ts");
  const selector = layers.steamLayerSelector({ contextmenu: { contextMenuContents: "_a1 _a2|_b1", contextMenu: "_c1" } });
  for (const want of [".ModalPosition", ".GenericConfirmDialog", "[data-core-power-menu]", "._a1._a2", "._b1", "._c1"]) assert.ok(selector.split(",").includes(want), want);
  assert.deepEqual(plain(layers.classMapSelectors("a b|c")), [".a.b", ".c"]);
  assert.deepEqual(plain(layers.classMapSelectors("not a class!")), []);
  assert.equal(layers.steamLayerSelector(undefined), layers.STEAM_LAYER_SELECTORS.join(","));
  assert.equal(layers.dashboardZ(false), 6500);
  assert.equal(layers.dashboardZ(true), 0);
  const css = layers.dashboardYieldCss();
  assert.match(css, /\.ph-dashboard\[data-ph-yield\]\{z-index:0 !important\}/);
  assert.match(css, /:root:has\(\.GenericConfirmDialog,\[data-core-power-menu\]\) \.ph-dashboard\{z-index:0 !important\}/);
});

test("21. a layer counts only on screen and outside the Dashboard", () => {
  const layers = load("dashboardLayers.ts");
  const dashboard = el({ cls: "ph-dashboard" });
  const own = dashboard.appendChild(el({ cls: "ModalPosition" }));
  const body = el({ kids: [dashboard] });
  const doc = { querySelectorAll: sel => all(body).filter(node => matches(node, sel)) };
  const selector = layers.steamLayerSelector({});
  assert.equal(layers.steamLayerOpen(doc, selector, dashboard), false, "a modal inside the Dashboard is its own");
  assert.ok(own);
  const hidden = body.appendChild(el({ cls: "ModalPosition", box: { width: 0, height: 0 } }));
  assert.equal(layers.steamLayerOpen(doc, selector, dashboard), false, "an empty, unlaid-out host is not a modal");
  hidden.getBoundingClientRect = () => ({ width: 800, height: 400 });
  assert.equal(layers.steamLayerOpen(doc, selector, dashboard), true);
});

test("21. the watcher lowers the Dashboard while a modal is open and raises it when the last one closes", () => {
  const layers = load("dashboardLayers.ts");
  const dashboard = el({ cls: "ph-dashboard" });
  const body = el({ kids: [dashboard] });
  let observerCallback;
  const view = { MutationObserver: class { constructor(cb) { observerCallback = cb; } observe() {} disconnect() {} } };
  const doc = { body, defaultView: view, querySelectorAll: sel => all(body).filter(node => matches(node, sel)) };
  const queued = [];
  const frame = { request: run => { queued.push(run); return queued.length; }, cancel: () => {} };
  const seen = [];
  const stop = layers.watchSteamLayers(doc, dashboard, () => layers.steamLayerSelector({}), yielding => seen.push(yielding), frame);
  assert.equal(dashboard.hasAttribute(layers.DASHBOARD_YIELD_ATTRIBUTE), false);
  const confirm = body.appendChild(el({ cls: "GenericConfirmDialog" }));
  observerCallback([{ target: body, addedNodes: [confirm], removedNodes: [] }]);
  queued.splice(0).forEach(run => run());
  assert.equal(dashboard.hasAttribute(layers.DASHBOARD_YIELD_ATTRIBUTE), true, "a plugin install's confirmation: the Dashboard steps aside");
  observerCallback([{ target: dashboard, addedNodes: [el()], removedNodes: [] }]);
  assert.equal(queued.length, 0, "the Dashboard's own redraws never trigger a check");
  body.children = body.children.filter(child => child !== confirm);
  observerCallback([{ target: body, addedNodes: [], removedNodes: [confirm] }]);
  queued.splice(0).forEach(run => run());
  assert.equal(dashboard.hasAttribute(layers.DASHBOARD_YIELD_ATTRIBUTE), false, "back on top once it closed");
  assert.deepEqual(seen, [true, false]);
  stop();
});

test("21. wiring: the Dashboard's z-index comes from dashboardLayers and the watcher runs on the Dashboard's document", () => {
  const page = source("DashboardPage.tsx");
  assert.match(page, /position: fixed; inset: 0; z-index: \$\{DASHBOARD_Z\}; overflow: hidden;/);
  assert.match(page, /\$\{dashboardYieldCss\(\)\}/);
  assert.match(page, /watchSteamLayers\(element\.ownerDocument, element, \(\) => steamLayerSelector\(classMaps\(\)\)/);
  assert.match(page, /Symbol\.for\("core\.ui\.classMaps"\)/);
});

// ---- 1: notifications ----

test("1. routine outcomes never toast; news and errors still do", () => {
  const filter = load("coreToastFilter.ts");
  for (const [title, body] of [["The Collector", "Library up to date"], ["The Collector · Library up to date", ""], ["Forge", "Already up to date"],
    ["Sync", "No changes"], ["Awesome Mix", "Nothing new"], ["The Collector", "Sync complete: 0 changes"], ["Plugin", "Libreria è aggiornata"]])
    assert.equal(filter.isRoutineToast(title, body), true, `${title} / ${body}`);
  for (const [title, body] of [["Forge", "3 new VR releases"], ["The Collector", "12 ROMs added"], ["Steam", "Download complete"], ["Core", "Update failed: try again"], ["", ""]])
    assert.equal(filter.isRoutineToast(title, body), false, `${title} / ${body}`);
  assert.equal(filter.toastDecision({ title: "The Collector", body: "Library up to date" }, new Map(), 1000), "drop");
  assert.equal(filter.toastDecision({ title: "The Collector", body: "12 ROMs added" }, new Map(), 1000), "keep");
});

test("1. Core's own toast drops a plugin's routine line, never Steam's achievements or friends", () => {
  const notify = load("coreNotify.ts");
  const guard = notify.newNotifyGuard();
  assert.equal(notify.shouldForward({ kind: "system", title: "The Collector", body: "Library up to date" }, guard, 1000), "routine");
  assert.equal(notify.shouldForward({ kind: "achievement", title: "Up to date", body: "Unlocked" }, guard, 1000), "ok");
  assert.equal(notify.shouldForward({ kind: "system", title: "Up to date", body: "", preview: true }, guard, 2000), "ok", "a preview always shows");
});

test("1. the toast never sits over Quick Access or the Steam menu, and is placed in physical pixels inside the screen", () => {
  const fold = source("coreFoldRuntime.ts");
  assert.match(fold, /export function sideFor\(open: unknown\): "left" \| "right" \| "" \{\n  return open === 2 \? "right" : open === 1 \? "left" : "";/, "Quick Access is side menu 2 (right), the Steam menu 1 (left)");
  assert.match(source("coreFoldRuntime.ts"), /call\("core_notify_emit", \{ \.\.\.payload, avoid: sidePanel\(\) \}\)/);
  const py = plugin("quick_settings/core_notifications.py");
  assert.match(py, /avoid = data\.get\("avoid"\) if data\.get\("avoid"\) in \("left", "right"\) else ""/);
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  // 3.5 (3.4.9 tour 69): the toast keeps its corner and steps in past the panel, never to the middle of the edge.
  assert.match(ps, /if \(\$avoid -eq "right" -and \$position -like "\*right"\) \{ \$inset = 0\.26 \} elseif \(\$avoid -eq "left" -and \$position -like "\*left"\) \{ \$inset = 0\.18 \}/);
  assert.doesNotMatch(ps, /\+ "-center"/, "an open panel no longer sends the toast to the middle");
  assert.match(ps, /public static RECT PrimaryWork\(\)/);
  assert.match(ps, /\$window\.Show\(\)\n[\s\S]*Place-Toast\n/);
  assert.match(ps, /\$x = if \(\$position -like "\*left"\) \{ \$work\.Left \+ \$gap \+ \$step \}[^\n]*else \{ \$work\.Right - \$w - \$gap - \$step \}/, "inside the work area's right edge");
  assert.match(ps, /\$W = 520; \$H = 104; \$margin = 24/, "3.5: tighter to the corner");
  // 14b: 12 px corners. 3.4.13 polish (tour 71): the crimson accent is a thin top edge, never a left bar (focus only).
  assert.match(ps, /\$card\.CornerRadius = \[System\.Windows\.CornerRadius\]::new\(12\)/);
  assert.match(ps, /\$accent\.Height = 2; \$accent\.CornerRadius = \[System\.Windows\.CornerRadius\]::new\(1\)/);
  assert.match(ps, /\$accent\.VerticalAlignment = "Top"/);
  assert.doesNotMatch(ps, /\$accent\.Width = /, "no left bar");
  const shipped = readFileSync(new URL("../../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/helper/core_toast.ps1", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(shipped, ps, "the shipped copy matches");
  assert.equal(readFileSync(new URL("../../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/core_notifications.py", import.meta.url), "utf8").replace(/\r\n/g, "\n"), py);
});

// ---- 2: Usage ----

test("2. Usage's tiles fit the page: a wrapping grid, Task manager keeps its scrolling row", () => {
  const page = source("DashboardPage.tsx");
  assert.match(page, /\.ph-system-usage \.ph-metrics-rail \{ flex: none; display: grid; grid-template-columns: repeat\(auto-fit, minmax\(\$\{USAGE_TILE_MIN_PX\}px, 1fr\)\);[^}]*overflow: visible;/);
  assert.match(page, /\.ph-system-usage \.ph-history-card \{ flex: none; min-width: 0;/);
  assert.match(page, /className=\{`ph-page ph-page-scroll ph-system-page ph-system-\$\{part\}`\}/, "the page carries its part");
});

// ---- 3: Media ----

test("3. on Media nothing Core read draws the crimson focus edge; only the tiles show focus", () => {
  const styles = load("coreUiStyles.ts");
  const css = styles.buildCoreUiCss({ mainmenu: { Menu: "_MM" } }).css;
  const media = css.split("\n").find(line => line.startsWith("/* media-page */"));
  assert.match(media, /:is\(\[data-core-page="media"\] \*\)\[data-core-pal-seen\]:is\(\.gpfocus,\.gpfocuswithin,:focus-visible\),[^{]*::after\{box-shadow:none !important;outline:none !important\}/);
  // It comes after game-palette's generic bar, so it wins at equal specificity.
  assert.ok(css.indexOf("/* media-page */") > css.indexOf("/* game-palette */"));
});

// ---- 4: Downloads ----

test("4. nothing downloading: the idle area is Core's empty screen in small (emblem, line, and what shows up here)", () => {
  const dl = load("coreDownloads.ts");
  const make = (cls, kids = [], text = "") => {
    const node = el({ cls, text, kids });
    node.querySelector = sel => {
      const want = sel.replace(/^:scope > /, "");
      return all(node).find(child => matches(child, want)) ?? null;
    };
    node.insertBefore = child => { child.parentElement = node; node.children.unshift(child); return child; };
    return node;
  };
  const top = make("_TOP");
  const page = make("_PAGE", [top]);
  const doc = { querySelector: sel => page.querySelector(sel), createElement: () => make("") };
  const words = { ...dl.coreDownloadsWords("en"), body: "Games you install or update show up here." };
  assert.equal(dl.syncDownloadsLine(doc, { top: "._TOP", item: "._ITEM", name: "._NAME", status: "._STATUS" }, words), true);
  const line = top.children[0];
  assert.equal(line.textContent, "Nothing downloading");
  assert.equal(line.getAttribute(dl.DOWNLOADS_BODY_ATTRIBUTE), words.body);
  const css = source("coreUiStyles.ts");
  assert.match(css, /\$\{d\("TopSection"\)\} \.core-downloads-line::before\{\$\{imp\(\{ content: '""', display: "block", width: "40px", height: "40px", background: `url\("\$\{CORE_RING_MARK\}"\)/);
  assert.match(css, /\.core-downloads-line\[data-core-body\]::after\{\$\{imp\(\{ content: "attr\(data-core-body\)"/);
  assert.match(source("coreUi.ts"), /syncDownloadsLine\(doc, dom\.downloads, \{ \.\.\.coreDownloadsWords\(lang\), body: core345Copy\(lang\)\.downloadsEmptyBody \}\)/);
});

// ---- 5: checkboxes ----

test("5. Steam's DialogCheckbox (24-hour clock, Skip Preview) is Core's: raised box, crimson and white when ticked, a ring on focus", () => {
  const styles = load("coreUiStyles.ts");
  const css = styles.buildCoreUiCss({ mainmenu: { Menu: "_MM" } }).css;
  const boxes = css.split("\n").find(line => line.startsWith("/* checkboxes */"));
  assert.ok(boxes, "applied without the dialog class map");
  assert.match(boxes, /html\[data-core-ui\] \.DialogCheckbox\{width:22px !important;height:22px !important;[^}]*background-color:#2A2F36 !important;[^}]*border-radius:var\(--core-r-small, 4px\)/);
  assert.match(boxes, /\.DialogCheckbox:is\(\.Active,\[aria-checked="true"\]\)\{background-color:#E0314A !important\}/);
  assert.match(boxes, /\.DialogCheckbox:is\(\.Active,\[aria-checked="true"\]\) svg,[^{]*\{color:#FFFFFF !important;fill:#FFFFFF !important/);
  assert.match(boxes, /\.DialogCheckbox:is\(\.gpfocus,:focus-visible\)[^{]*\{box-shadow:0 0 0 2px #000000, 0 0 0 5px #E0314A !important\}/);
  assert.ok(!/#FFFFFF !important;background-color:#FFFFFF/.test(boxes), "never Steam's white box");
});

// ---- 6: the UI Tour on a ROM's page ----

test("6. the tour reads The Collector's tab row on a ROM's page and opens its tabs with their own button", () => {
  const tour = load("coreUiTour.ts");
  const tab = (id, label, active = false) => el({ cls: `romm-tab${active ? " romm-tab-active" : ""}`, attrs: { "data-tab-id": id }, text: label });
  const tabs = [tab("activity", "Activity", true), tab("stuff", "Your stuff"), tab("community", "Community"), tab("gameinfo", "Game Info")];
  const bar = el({ cls: "romm-tab-bar", kids: tabs });
  bar.querySelectorAll = sel => (sel === tour.COLLECTOR_TAB ? tabs : []);
  const model = tour.collectorTabModel(bar);
  assert.deepEqual(plain(model.tabs), [{ id: "activity", title: "Activity" }, { id: "stuff", title: "Your stuff" }, { id: "community", title: "Community" }, { id: "gameinfo", title: "Game Info" }]);
  assert.equal(model.active(), "activity");
  model.show("community");
  assert.equal(tabs[2].clicks, 1);
  assert.equal(tour.collectorTabModel(undefined), undefined);
  const run = source("coreUiTour.ts");
  assert.match(run, /if \(!found\) safe\(\(\) => deps\.dom\.revealTabs\?\.\("game"\), undefined\);/, "revealed again on every look");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /if \(!row && scope === "game"\) \{ scrollPageDown\(\); return; \}/);
  assert.match(panel, /return steam \?\? \(scope === "game" \? collectorTabModel\(collectorTabBar\(\)\) : undefined\);/);
});

// ---- 7: What's new scrolls ----

test("7. What's new scrolls with the D-pad and lets the focus go only at its ends", () => {
  const updates = load("coreUpdates.ts");
  assert.equal(updates.notesScrollTarget(0, 300, 1000, "down"), 180);
  assert.equal(updates.notesScrollTarget(600, 300, 1000, "down"), 700);
  assert.equal(updates.notesScrollTarget(700, 300, 1000, "down"), undefined, "at the bottom: the focus moves on");
  assert.equal(updates.notesScrollTarget(0, 300, 1000, "up"), undefined, "at the top: the focus moves on");
  assert.equal(updates.notesScrollTarget(400, 300, 1000, "up"), 220);
  assert.equal(updates.notesScrollTarget(0, 300, 280, "down"), undefined, "short notes never hold the focus");
  // 3.4.9 (N1): the real end can sit short of scrollHeight - clientHeight at Big Picture's scale; a press that finds the
  // notes where the last one left them lets the focus go.
  assert.equal(updates.notesScrollTarget(698.6, 300, 1000, "down"), undefined, "within 2 px of the end: the focus moves on");
  assert.equal(updates.notesStalled({ direction: "down", top: 698.2 }, "down", 698.2), true);
  assert.equal(updates.notesStalled({ direction: "down", top: 500 }, "down", 680), false);
  assert.equal(updates.notesStalled({ direction: "up", top: 500 }, "down", 500), false);
  assert.equal(updates.notesStalled(undefined, "down", 0), false);
  assert.match(source("CoreUpdatesPanel.tsx"), /if \(notesStalled\(last\.current, direction, element\.scrollTop\)\) \{ last\.current = undefined; return; \}/);
  const panel = source("CoreUpdatesPanel.tsx");
  // 3.4.16 (N1, third report): the page shows a non-focusable preview and a "Read all" button; the scroller lives only
  // in the reader modal, so the page's focus order never meets a scroller with nothing below it.
  assert.match(panel, /<NotesBox text=\{core\.notes \|\| text\.noNotes\}/);
  assert.match(panel, /<NotesBox text=\{row\.notes!\}/);
  assert.match(panel, /<div className="core-updates-notes core-updates-notes-preview" data-core-notes="true">\{text\}<\/div>/, "the preview is not focusable");
  assert.match(panel, /data-core-notes-read-all="true">\{readAll\}<\/DialogButton>/);
  assert.match(panel, /<ModalRoot closeModal=\{done\} onCancel=\{done\}>/, "the reader is a modal Back closes");
  assert.match(panel, /onGamepadDirection=\{\(event: any\) => \{/);
  assert.doesNotMatch(panel, /<Focusable className="core-updates-notes" focusable=\{true\}/, "no focusable scroller in the page");
  const locale = source("coreUpdatesLocale.ts");
  assert.equal((locale.match(/readAll: "/g) ?? []).length, 12, "Read all in every language");
});

// ---- 9: Check again always asks ----

test("9. Check again always asks the agent with force (Core) and refresh (plugins)", () => {
  const panel = source("CoreUpdatesPanel.tsx");
  const check = panel.slice(panel.indexOf("const checkAgain = async () => {"), panel.indexOf("const installCore"));
  assert.match(check, /call<\[boolean\], unknown>\("core_update_check", true\)/);
  assert.match(check, /await readForks\(true\)/);
  assert.match(plugin("main.py"), /path = "\/core\/update\/check" \+ \("\?force=1" if force is True else ""\)/);
});

// ---- 14: Windows and drivers in Core's look ----

test("14. Windows and drivers: gunmetal panel, crimson primary, Core's focus; nothing pale", () => {
  const page = source("WindowsUpdatesSection.tsx");
  assert.match(page, /\.core-wu-card\{background:\$\{CORE\.gunmetal\}!important;background-image:none!important;border:1px solid \$\{CORE\.gunmetalRaised\};border-radius:\$\{CORE_RADII\.panel\}px;/);
  assert.match(page, /\.core-wu \.DialogButton\{[^}]*border-radius:\$\{CORE_RADII\.control\}px!important;background:\$\{CORE\.gunmetalRaised\}!important;background-image:none!important;color:\$\{CORE\.steel\}!important/);
  // 3.4.16 (G2): the primary is gunmetal at rest, crimson with the white line only with focus (corePrimaryCss).
  assert.match(page, /\$\{corePrimaryCss\("\.core-wu \.DialogButton\.core-primary", \[/);
  // 3.4.10: the focus standard: buttons the line underneath, the crimson primary a white one.
  assert.match(page, /\.core-wu \.DialogButton\.gpfocus,\.core-wu \.DialogButton:focus-visible\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/);
  assert.match(page, /"\.core-wu \.DialogButton\.core-primary\.gpfocus", "\.core-wu \.DialogButton\.core-primary:focus-visible"\]\)\}/);
  assert.doesNotMatch(page.slice(page.indexOf("const css"), page.indexOf("`;", page.indexOf("const css"))), /#[0-9a-f]{6}/i, "colours only from Core's palette");
});

// ---- 14b: corners ----

test("14b. one set of radius tokens, the same for Core's pages and Steam's surfaces", () => {
  const palette = load("corePalette.ts"), styles = load("coreUiStyles.ts");
  assert.deepEqual(plain(palette.CORE_RADII), plain(styles.CORE_RADII));
  assert.deepEqual(plain(palette.CORE_RADII), { panel: 8, control: 9, tile: 10, toast: 12, small: 4 });
  assert.deepEqual(plain(palette.CORE_EDGE_BAR), plain(styles.CORE_EDGE_BAR));
  assert.deepEqual(plain(palette.CORE_FOCUS_RING), plain(styles.CORE_FOCUS_RING));
  assert.equal(styles.CORE_RADIUS_FLOAT, "8px");
  // The edge bar: 3 px wide, 6 px inside the edge, rounded ends 8 px from top and bottom; never a border or an inset shadow.
  const layers = plain(styles.edgeBarLayers("#E0314A"));
  assert.equal(layers["background-size"], "100% 100%, 100% 100%, 3px calc(100% - 19px)");
  assert.equal(layers["background-position"], "0 0, 0 0, 6px 50%");
  assert.match(layers["background-image"], /^radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px, transparent 1\.6px\), radial-gradient\(circle at 7\.5px calc\(100% - 9\.5px\), #E0314A 1\.5px, transparent 1\.6px\), linear-gradient\(#E0314A, #E0314A\)$/);
  assert.equal(layers["box-shadow"], "none");
  assert.match(palette.coreEdgeBarCss(), /^background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px[^;]*;background-size:100% 100%, 100% 100%, 3px calc\(100% - 19px\);background-position:0 0, 0 0, 6px 50%;background-repeat:no-repeat;box-shadow:none$/);
  assert.equal(palette.coreFocusRing(), "0 0 0 2px #000000, 0 0 0 5px #E0314A");
  assert.equal(styles.focusRingShadow(), palette.coreFocusRing());
  const css = styles.buildCoreUiCss({ mainmenu: { Menu: "_MM", Item: "_MI" }, quickaccess: { Menu: "_QM" } }).css;
  // 3.4.10: no crimson edge is an inset shadow any more; game-palette's element Core read but did not paint takes the
  // focus standard's row too (tests/coreFocus3410.test.mjs).
  // 3.4.15 (item 18): only an element holding nothing focusable (an item, never a container).
  assert.match(css, /\[data-core-pal-seen\]:not\(\[data-core-pal\]\):is\(\.gpfocus,:focus-visible\):not\(:has\(\.Focusable\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px/);
  assert.doesNotMatch(css, /inset 3px 0 0 #E0314A/, "no crimson edge drawn as an inset shadow on Steam's surfaces");
});

test("14b. the Dashboard, Quick Access and Home take the tokens: panels 8, rows and buttons 9, tiles 10, bars rounded", () => {
  const page = source("DashboardPage.tsx");
  assert.match(page, /\.ph-tile, \.ph-history-card, \.ph-confirm, \.ph-system-block,[^{]*\{ border-radius: \$\{CORE_RADII\.panel\}px; \}/);
  assert.match(page, /\.ph-app-tile, \.ph-window-card \{ border-radius: \$\{CORE_RADII\.tile\}px; \}/);
  // 3.4.15: the page you are on is white text only (the crimson left bar only ever means focus).
  assert.match(page, /\.ph-nav \.ph-tab\.ph-active:not\(\.ph-focus\):not\(:focus\), \.ph-settings-cat\.ph-active:not\(\.ph-focus\):not\(:focus\) \{ background-color: transparent; background-image: none;/);
  assert.match(page, /\.ph-app-tile\.ph-focus, \.ph-app-tile:focus, \.ph-window-card\.ph-focus \.ph-window-frame, \.ph-window-card:focus \.ph-window-frame \{ \$\{coreFocus\("tile"\)\}; \}/, "art takes the tile form");
  assert.match(page, /\$\{coreFocusMark\(\["\.ph-app-tile\.ph-focus"/, "3.4.15: its short line inside the art");
  const qam = source("ControlCenter.tsx");
  assert.match(qam, /border-radius:\$\{CORE_RADII\.control\}px!important;box-shadow:none!important;transform:none!important;font-size:16px!important;text-align:left\}/);
  assert.match(qam, /\.ph-controls \.ph-quick-row\.gpfocus,[^{]*\{\$\{coreFocus\("row", \{ important: true \}\)\}\}/);
  assert.doesNotMatch(qam, /inset 3px 0 0 \$\{CORE\.crimson\}/);
  assert.match(source("coreHomeScreen.tsx"), /aspect-ratio:2\/3;border-radius:10px;overflow:hidden;/);
  // 3.4.8 (queue 21): the focus bar became the ring (core348ui).
  // 3.4.15 (item 3): the ring is gone; the short line inside the art (coreFocusMark).
  assert.match(source("coreHomeScreen.tsx"), /translate:none;outline:none;box-shadow:0 14px 30px rgba\(0,0,0,\.75\)\}/);
  assert.match(source("coreLaunchScreen.ts"), /\.core-ls-line\{[^}]*border-radius:999px;/);
  const gameView = plain(load("coreGameView.ts").CORE_GAME_VIEW_STYLE);
  assert.equal(plain(load("coreGameView.ts").CORE_PLAYBAR_LAYOUT).play.radiusPx, 9);
  assert.deepEqual([9, gameView.button.radiusPx, gameView.panel.radiusPx, gameView.card.radiusPx, gameView.chip.radiusPx], [9, 9, 8, 8, 4], "The Collector's ROM page follows");
});

// ---- 14c: Library density ----

test("14c. Library covers fill their slots (about 19% larger), on the tile radius, the bar inside the corner", () => {
  const styles = load("coreUiStyles.ts");
  assert.equal(styles.CORE_LIBRARY_CAPSULE_SCALE, 1);
  assert.match(styles.libraryCapsuleCss(["._Lib ._Box"]), /scale:1 !important/);
  const css = source("coreUiStyles.ts");
  assert.match(css, /"aspect-ratio": "2 \/ 3", "background-color": C\.black, overflow: "hidden", "border-radius": TILE,/);
  // 3.4.8 (queue 44): the focused cover wears the ring, no bar (core348ui).
  // 3.4.10: the ring is the focus standard's tile form (FOCUS_TILE).
  // 3.4.15 (items 3, 7): no lift (it was cut by the scroller), the short line inside the art (tileMarkCss).
  assert.match(css, /\$\{libFocused\.join\(","\)\}\{\$\{imp\(\{ \.\.\.FOCUS_TILE, translate: "none" \}\)\}\}/);
  assert.match(css, /tileMarkCss\(libFocused\)/);
});

// ---- 15: the stepper ----

test("15. Home Assistant's stepper buttons size to their word", () => {
  const section = source("AutomationsSection.tsx");
  assert.match(section, /export const STEPPER_MIN_PX = 104;/);
  assert.match(section, /\.core-autos-buttons \.DialogButton\{width:auto!important;min-width:\$\{STEPPER_MIN_PX\}px!important;flex:none!important;padding:8px 18px!important;[^}]*white-space:nowrap!important;overflow:visible!important;text-overflow:clip!important/);
  assert.match(section, /\.core-autos-buttons\{display:flex;gap:8px;flex:none\}/);
});

// ---- 16: Home's mask ----

test("3.4.7: no solid mask above Home's L1/R1 row (the 3.4.6 one blacked out Home on the TV); the fade below stays", () => {
  const css = source("coreUiStyles.ts");
  assert.doesNotMatch(css, /:is\(\.gpfocuswithin,:focus-within\) \$\{row\}::before/);
  assert.doesNotMatch(css, /bottom: "100%", height: `\$\{HOME_TOP_MASK_VH\}vh`/);
  assert.match(css, /top: "100%", height: `\$\{HOME_TAB_FADE_PX\}px`/);
});

// ---- 17: Jarvis's helper lines ----

test("17. Jarvis: one short not-set-up line pointing at Setup; the screen helper's line inside Setup", () => {
  const jarvis = source("JarvisSection.tsx");
  const languages = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];
  const table = jarvis.slice(jarvis.indexOf("const SETUP_WORDS"), jarvis.indexOf("export function jarvisSetupWords"));
  for (const language of languages) assert.match(table, new RegExp(`\\n  ${language}: \\{[^\\n]*notSetUp: "[^"]+"`), language);
  assert.match(table, /en: \{[^\n]*notSetUp: "Not set up yet: open Setup below\."/);
  assert.doesNotMatch(jarvis, /text\.helperOff/, "no helper line outside Setup");
  const drawer = jarvis.slice(jarvis.indexOf("function SetupDrawer"), jarvis.indexOf("export function JarvisPanel"));
  assert.match(drawer, /state\?\.screenHelper !== true \? <div className="core-jarvis-hint">\{jarvisCopy\(locale\)\.helperOff\}<\/div> : null/);
  assert.match(jarvis, /const status = state\?\.status === "not-set-up" \? jarvisSetupWords\(locale\)\.notSetUp : statusLine\(state, locale\);/);
});

// ---- 19: focus during a job ----

test("19. a button that cannot act now stays focusable, dimmed, and does nothing", () => {
  const buttons = load("coreButtons.ts");
  let pressed = 0;
  const live = plain({ ...buttons.inertButtonProps(false, () => pressed++, "core-primary"), onClick: undefined });
  assert.deepEqual(live, { className: "core-primary" });
  const inert = buttons.inertButtonProps(true, () => pressed++, "core-primary");
  assert.equal(inert.className, "core-primary core-inert");
  assert.equal(inert["aria-disabled"], true);
  inert.onClick();
  assert.equal(pressed, 0);
  buttons.inertButtonProps(false, () => pressed++).onClick();
  assert.equal(pressed, 1);
  for (const file of ["CoreUpdatesPanel.tsx", "WindowsUpdatesSection.tsx"]) assert.doesNotMatch(source(file), /<DialogButton[^>]*\bdisabled=/, `${file}: no disabled button (Steam's focus skips it)`);
});

// ---- 20: Quick Access > Core stays a fixed panel ----

test("20. the Quick panel is held at its top while it fits; a panel taller than the screen still scrolls", () => {
  const qs = load("coreQamScroll.ts");
  assert.equal(qs.quickPanelFits(640, 960), true);
  assert.equal(qs.quickPanelFits(961, 960), true, "a pixel of rounding");
  assert.equal(qs.quickPanelFits(1000, 960), false);
  assert.equal(qs.quickPanelFits(500, 0), false);
  const listeners = new Map();
  const panel = { getBoundingClientRect: () => ({ bottom: 700 - scroller.scrollTop }) };
  const scroller = { scrollTop: 24, clientHeight: 940, parentElement: null, getBoundingClientRect: () => ({ top: 60 }),
    addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
  const content = { parentElement: scroller, querySelector: sel => (sel === qs.QUICK_PANEL_SELECTOR ? panel : null) };
  const stop = qs.holdTopWhileFits(content);
  assert.equal(scroller.scrollTop, 0, "held at its top at once");
  scroller.scrollTop = 30; listeners.get("scroll")();
  assert.equal(scroller.scrollTop, 0, "Steam's scroll-into-view below the volume slider no longer moves it");
  scroller.clientHeight = 500; scroller.scrollTop = 30; listeners.get("scroll")();
  assert.equal(scroller.scrollTop, 30, "taller than the screen: every row stays reachable");
  stop();
  assert.equal(listeners.size, 0);
  const center = source("ControlCenter.tsx");
  assert.match(center, /const stopHold=holdTopWhileFits\(onboardingRoot\.current\);/);
  assert.match(center, /\.ph-controls:has\(\[data-core-quick-panel\]\)\{padding-bottom:0\}/);
  assert.match(center, /data-core-quick-panel="true"/);
});

// ---- Follow-ups from the other 3.4.6 jobs ----

test("follow-up 1. Look's Launch screen, Club and Weather sections can open", () => {
  const state = load("controlCenterState.ts");
  for (const id of ["launch-screen", "club", "weather"]) {
    assert.ok(state.CONTROL_SECTION_IDS.includes(id), id);
    assert.deepEqual(plain(state.toggleControlSection([], id)), [id]);
  }
});

test("follow-up 2. an AMD install refused for a pending restart offers no Try again", () => {
  const page = source("WindowsUpdatesSection.tsx");
  assert.match(page, /export const NO_RETRY_RESULTS = new Set\(\["game-running", "streaming", "restart-pending"\]\);/);
  assert.match(page, /retry: NO_RETRY_RESULTS\.has\(String\(value\?\.result\)\) \? undefined : \(\) => void install\(selection\)/);
});

test("follow-up 3. Core's small marks and the Quick Access tab icon are the generated emblem", () => {
  const styles = load("coreUiStyles.ts"), art = load("coreMarkArt.ts");
  // The generated Core emblem in its alone form (Core's small marks). 3.4.8: the Steam menu carries the family lock
  // (CORE by Eternal lockup) instead; core348ui and coreUiPhase2 pin it.
  assert.equal(styles.CORE_RING_MARK_SVG, art.FAMILY_EMBLEMS.core.alone);
  assert.equal(styles.CORE_RING_MARK, "data:image/svg+xml," + encodeURIComponent(art.FAMILY_EMBLEMS.core.alone));
  assert.match(source("PlayhubIcon.tsx"), /import \{ CoreEmblem \} from "\.\/coreMarks";/);
  assert.doesNotMatch(source("PlayhubIcon.tsx"), /const BLADES/, "no hand-copied paths");
});

test("follow-up 4. Settings > Look > Boot sound: on by default, stored as on / off", () => {
  const boot = load("coreBootSoundSetting.ts");
  const saved = new Map();
  const setting = boot.createBootSoundSetting(() => ({ getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }));
  assert.equal(boot.BOOT_SOUND_KEY, "core.ui.boot-sound");
  assert.equal(setting.get(), true, "on by default");
  let heard = 0;
  const stop = setting.subscribe(() => heard++);
  setting.set(false);
  assert.equal(saved.get("core.ui.boot-sound"), "off");
  assert.equal(setting.get(), false);
  setting.set(true);
  assert.equal(saved.get("core.ui.boot-sound"), "on");
  assert.equal(heard, 2);
  stop();
  assert.equal(boot.BOOT_SOUND_LANGUAGES.length, 12);
  for (const language of boot.BOOT_SOUND_LANGUAGES) assert.ok(boot.bootSoundWords(language).label, language);
  assert.match(source("ControlCenter.tsx"), /<SettingToggle setting=\{bootSoundSetting\} label=\{bootSoundWords\(locale\)\.label\}/);
});
