// Eternal Core 3.4.21 (QUEUE-3.4.15 Y4, Y5, Y6, Y8 + Y15, Y11 + Y16, Y12, Y17): Media's empty state, Steam game tabs
// clear of their row, Steam's lifted Play, the power menu's backdrop and title, Quick Access > Core's rows and Usage
// bars, the Downloads line's face, Settings' duplicate headings, segmented control, audio output and Health's plumbing.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const maps = { header: { Header: "_H" }, tabbedpage: { Tab: "_T", TabRow: "_TR", TabTitle: "_TT", TabContentsScroll: "_TCS" }, appdetails: { AppDetailsContainer: "_ADC", ActionRow: "_AR", ActionButtonAndStatusPanel: "_P" },
  actionbutton: { PlayButton: "_PB" }, contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI", Focused: "_F" } };
const sheet = styles.buildCoreUiCssSource(maps, {}).css;

test("Y5: a Steam game tab opened by route (/tab/GameInfo) is a game page; Guides and Achievements stay theirs", () => {
  const chrome = loadTs("coreChromeState.ts", {}, new Map());
  for (const path of ["/routes/library/app/35140/tab/GameInfo", "/library/app/35140/tab/Mods", "/library/app/35140", "/library/app/35140/activity"]) assert.equal(chrome.routePage(path), "game", path);
  assert.equal(chrome.routePage("/routes/library/app/35140/guides"), "guides");
  assert.equal(chrome.routePage("/routes/library/app/35140/achievements/my/individual"), "achievements");
  assert.equal(chrome.routePage("/library/app/35140/tab/GameInfo/extra"), "");
});

test("Y5: a Steam tab's content scroller starts below Core's row band (tour 24/25: first line at 98 px, band to 138 px)", () => {
  const css = part(sheet, "game-tabs-content-3421");
  assert.equal(styles.GAME_TAB_CONTENT_SHIFT_PX, 56);
  assert.ok(98 + styles.GAME_TAB_CONTENT_SHIFT_PX >= 138 + 16, "the first line clears the band by the content gap");
  assert.match(css, /\._ADC\._ADC \._TCS\._TCS:not\(\.romm-game-view \*\),html\[data-core-ui\] \._ADC\._ADC \._TabContentsScroll:not\(\.romm-game-view \*\)\{top:56px !important;scroll-padding-top:98px !important\}/);
});

test("Y4: the focused wrapper of an empty Media page draws nothing; the empty state keeps its centring", () => {
  const css = part(sheet, "media-empty-3421");
  assert.match(css, /\[data-react-nav-root\]:is\(html\[data-core-page="media"\]:has\(\.core-media-empty\) \*\) :is\(\.Focusable,\[data-core-pal-seen\]\):is\(\.gpfocus,:focus-visible\)/);
  assert.match(css, /:not\(\._T\._T\):not\(\._T\._T \*\):not\(:has\(img\)\)\{background-color:transparent !important;background-image:none !important/, "tabs keep their marker");
  assert.equal((styles.buildCoreUiCssSource(maps, {}).css.split("\n").find(line => line.startsWith("/* media-empty-3421 */")).match(/:not\(#core-ui-boost\)/g) ?? []).length >= 3 + 2, true, "three boosts above the tab exclusion's two");
  const x6 = part(sheet, "media-empty-3420");
  assert.doesNotMatch(x6, /\.core-media-empty(:is|\{|,)/, "X6 no longer clears the empty state's own translate");
  assert.match(part(sheet, "polish-343"), /\.core-media-empty\{[^}]*translate:-50% -50%/);
});

test("Y6: Steam's focused Play is written lifted, The Collector's exact; the check knows both", () => {
  const css = part(sheet, "game-play-lifted-3421");
  assert.match(css, /\._PB\._PB:not\(\.romm-native-play,\.romm-btn-play,\.romm-native-install,\.romm-btn-download-idle\):not\(\.romm-game-view \*\):is\(\.gpfocus,:focus-visible,:focus\)/);
  // 3.4.22 (Z4): the lift is withdrawn; Steam's Play is written at the true crimson.
  assert.match(css, /\{background-color:#E0314A !important\}/);
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  assert.equal(styles.CORE_STEAM_FOCUS.crimson, "#E0314A");
  assert.equal(styles.CORE_STEAM_FOCUS.fill, "#4B545D");
  // A blend mode on a holder is named.
  const holder = { tagName: "DIV", className: "holder", parentElement: null };
  const button = { tagName: "DIV", className: "play", parentElement: holder, getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10 }) };
  const view = { getComputedStyle: (element, pseudo) => pseudo ? { content: "none" } : element === holder ? { mixBlendMode: "screen" } : { mixBlendMode: "normal" } };
  assert.deepEqual(plain(checks.blendCulprit(button, view)), { why: "mix-blend-mode screen on a holder", where: "div.holder" });
});

test("Y8, Y15: the power menu: opaque backdrop, no Steam title, a box that neither clips nor transforms, Steam's rows lifted", () => {
  const css = part(sheet, "power-menu-3421");
  assert.match(css, /\.FullModalOverlay:has\(\[data-core-power-menu\]\) > \.ModalOverlayBackground\{background-color:#000000 !important;background-image:none !important;backdrop-filter:none !important;opacity:1 !important\}/);
  assert.match(css, /\.BasicUIContextMenu:has\(\[data-core-power-menu\]\) > :not\(:has\(\[data-core-power-menu\]\)\)\{display:none !important\}/, "Steam's \"Power\" header");
  assert.match(css, /\.BasicUIContextMenu:has\(\[data-core-power-menu\]\) > :has\(\[data-core-power-menu\]\)\{transform:none !important;will-change:auto !important;overflow:visible !important/);
  assert.match(css, /\.core-power-list::before\{content:"" !important;position:fixed !important;left:0 !important;top:0 !important;width:100vw !important;height:100vh !important;z-index:-1 !important;background-color:#000000/);
  assert.match(css, /\.core-power-list \._CI\._CI:is\(\.gpfocus,:focus-visible\),[^{]*\._CI\._CI\._F\._F\{background-color:#4B545D !important/, "3.4.22 (Z4): the standard's plate, no lift");
  // The list draws the registered Starfield as its last child.
  const created = [];
  const React = { createElement: (type, props, ...children) => { const node = { type, props: { ...(props ?? {}), children: children.length > 1 ? children : children[0] } }; created.push(node); return node; }, cloneElement: (node, props) => ({ ...node, props: { ...node.props, ...props } }), useState: value => [value, () => {}] };
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: React, DFL: { Focusable: "Focusable", DialogButton: "DialogButton" } }, "./coreNotes": { coreNote: () => {} } }, new Map());
  const Stars = () => null;
  power.setPowerBackdrop(Stars);
  const list = power.StarfieldPowerList({ rows: [{ kind: "sleep", label: "Sleep", action: () => {} }], words: { power: "Power", sleepSub: "s", restartSub: "r", turnOffSub: "t", desktopSub: "d", confirmRestart: "c", confirmTurnOff: "c", cancel: "x" }, menuItem: "MenuItem" });
  const last = [].concat(list.props.children).filter(Boolean).pop();
  assert.equal(last.props.className, "core-power-backdrop");
  assert.equal(last.props.children.type, Stars);
  assert.match(source("index.tsx"), /if \(typeof setPowerBackdrop === "function"\) setPowerBackdrop\(CoreStars\);/);
});

test("Y11: Quick Access > Core's rows have no box and take the row focus over Core UI's button rule; TV picture retries", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /html \.ph-controls\.ph-controls \.ph-quick \.DialogButton:not\(#core-y11\):not\(#core-y11-row\)\.ph-quick-row\{background:transparent!important;background-color:transparent!important;background-image:none!important/);
  assert.match(center, /\.ph-quick-row:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("row", \{ important: true \}\)\};border-bottom-color:transparent!important\}/);
  assert.match(center, /if \(\+\+tries <= 2\) timer = window\.setTimeout\(read, 1500\);/);
  assert.match(center, /setPictureMode\(current => current \?\? lastPictureMode\(\)\);/);
  assert.match(center, /if \(name === "mode"\) rememberPictureMode\(String\(value\)\);/);
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  assert.equal(checks.idleBarVerdict([{ key: "network", value: "3 KB/s", fill: 1 }])[0].ok, false);
  assert.equal(checks.idleBarVerdict([{ key: "network", value: "3 KB/s", fill: 0.01 }, { key: "disk:C:", value: "120.0 MB/s", fill: 1 }])[0].ok, true);
});

test("Y16: storage and network bars read real activity, not their own idle noise", () => {
  const tasks = loadTs("dashboardTasks.ts", { "./api": {} }, new Map());
  const usage = loadTs("CoreUsage.tsx", { "./decky": { DFL: {}, SP_REACT: {} }, "./api": {}, "react-icons/tb": {}, "./dashboardTasks": tasks, "./coreTasksLocale": { formatRate: v => `${v} B/s`, tasksCopy: () => ({}), usageHigh: () => false } }, new Map());
  const MB = 1024 * 1024;
  assert.ok(usage.activityShare(4096, [4000, 4096, 3900], usage.ACTIVITY_FLOOR.network) < 0.001, "idle: near empty");
  assert.equal(usage.activityShare(30 * MB, [5 * MB, 30 * MB], usage.ACTIVITY_FLOOR.network), 1, "a download fills it");
  assert.equal(usage.activityShare(32 * MB, [], usage.ACTIVITY_FLOOR.disk), 0.5);
});

test("Y12: Downloads' idle line is in Core's text face", () => {
  assert.match(part(sheet, "downloads-font-3421"), /\.core-downloads-line\.core-downloads-line\{font-family:"Motiva Sans", Arial, Helvetica, sans-serif !important;font-size:20px !important;font-weight:700 !important;letter-spacing:0 !important\}/);
});

test("Y17: Steam's segmented control: the chosen blue segment is found and drawn as Core's chosen segment", () => {
  const segments = loadTs("coreSettingsSegments3421.ts", {}, new Map());
  assert.equal(segments.STEAM_SEGMENT_ATTRIBUTE, styles.STEAM_SEGMENT_ATTR);
  assert.equal(segments.blueFill({ backgroundColor: "rgb(26, 159, 255)" }), true);
  assert.equal(segments.blueFill({ backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "linear-gradient(to right, rgb(0, 112, 255), rgb(26, 159, 255))" }), true);
  assert.equal(segments.blueFill({ backgroundColor: "rgb(75, 84, 93)" }), false);
  assert.equal(segments.isChosenSegment({ blue: true, label: "Always", siblings: 3, labelledSiblings: 3, height: 40 }), true);
  assert.equal(segments.isChosenSegment({ blue: true, label: "Always", siblings: 1, labelledSiblings: 1, height: 40 }), false, "a lone blue button is not a segment");
  assert.equal(segments.isChosenSegment({ blue: true, label: "", siblings: 3, labelledSiblings: 3, height: 4 }), false, "a progress fill is not a segment");
  assert.match(part(sheet, "settings-segments-3421"), /\[data-core-steam-segment="on"\]\{background-color:#4B545D !important;background-image:radial-gradient/);
  assert.match(source("coreUi.ts"), /if \(route === "settings"\) \{ try \{ markSteamSegments\(doc\); \}/);
  // The marker on a small DOM.
  const style = new Map();
  const node = (tag, className, text, kids = []) => { const element = { tagName: tag, className, textContent: text, children: kids, attrs: {}, parentElement: null,
    getAttribute(name) { return this.attrs[name] ?? null; }, setAttribute(name, value) { this.attrs[name] = String(value); }, removeAttribute(name) { delete this.attrs[name]; },
    getBoundingClientRect: () => ({ height: 40 }) }; kids.forEach(kid => { kid.parentElement = element; }); return element; };
  const always = node("DIV", "seg on", "Always"), minimized = node("DIV", "seg", "Only when minimized"), never = node("DIV", "seg", "Never");
  const group = node("DIV", "group", "AlwaysOnly when minimizedNever", [always, minimized, never]);
  style.set(always, { backgroundColor: "rgb(26, 159, 255)" });
  const column = node("DIV", "DialogContent_InnerWidth", "", [group]);
  const doc = { querySelector: () => column, defaultView: { getComputedStyle: element => style.get(element) ?? { backgroundColor: "rgba(0, 0, 0, 0)" } } };
  assert.equal(segments.markSteamSegments(doc), 1);
  assert.equal(always.attrs["data-core-steam-segment"], "on");
  // Steam moves the choice: both change their classes and are read again.
  always.className = "seg"; minimized.className = "seg on"; style.delete(always); style.set(minimized, { backgroundColor: "rgb(26, 159, 255)" });
  segments.markSteamSegments(doc);
  assert.equal(always.attrs["data-core-steam-segment"], undefined);
  assert.equal(minimized.attrs["data-core-steam-segment"], "on");
});

test("Y17: Core's pages in Steam Settings name themselves once; Settings' audio output drops Windows' number", () => {
  const pages = source("CoreSettings3420.tsx");
  assert.doesNotMatch(pages, /<h2>\{title\}<\/h2>/);
  assert.match(pages, /if \(!side\) return null;/);
  assert.match(source("quickSettings/index.tsx"), /label: cleanOutputName\(d\.name\) \|\| local\.audioOutput/);
  const quick = loadTs("coreQuickPanel.ts", {}, new Map());
  assert.equal(quick.cleanOutputName("3 - LG TV"), "LG TV");
});

test("Y17: Health shows no Windows path and no RomM", () => {
  const health = loadTs("healthReport.ts", {}, new Map());
  assert.equal(health.noPlumbing("C:\\", "Retro library"), "");
  assert.equal(health.noPlumbing("RomM is not answering at D:\\roms", "Retro library"), "Retro library is not answering at");
  const lines = health.healthLines({ rows: [{ id: "pc-disk", level: "attention", state: "low", data: { drive: "C:\\", freeBytes: 191e9 } }, { id: "romm", level: "ok", state: "unreachable", data: { message: "RomM timed out" } }] }, "en", new Date());
  const text = JSON.stringify(lines.map(line => [line.title, line.value, line.details]));
  assert.doesNotMatch(text, /RomM|C:\\\\/);
  assert.equal(lines[1].title, "Retro library");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.doesNotMatch(health.healthLines({ rows: [{ id: "romm", level: "ok", state: "reachable", data: {} }] }, language, new Date())[0].title, /RomM/, language);
});

test("the 3.4.21 tour checks: centring, the power menu, headings, Health, the Downloads face", () => {
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  // Tour 33's empty state: 440 px wide from x 674 on a 1348 px page.
  assert.equal(checks.centredVerdict({ left: 674, right: 1114, top: 341, bottom: 521 }, 1348).ok, false);
  assert.equal(checks.centredVerdict({ left: 454, right: 894, top: 341, bottom: 521 }, 1348).ok, true);
  assert.match(checks.HEALTH_PLUMBING.source, /RomM/);
  assert.ok(checks.HEALTH_PLUMBING.test("C:\\") && checks.HEALTH_PLUMBING.test("RomM") && !checks.HEALTH_PLUMBING.test("ROMs skipped"));
  const checkSource = source("coreUiChecks.ts");
  assert.match(checkSource, /\.\.\.checks3421\(doc\),/);
  for (const selector of [".FullModalOverlay:has([data-core-power-menu]) > .ModalOverlayBackground", ".BasicUIContextMenu:has([data-core-power-menu]) > :not(:has([data-core-power-menu]))",
    '[data-core-quick-layout="x23"]', ".core-downloads-line", ".DialogHeader", "[data-core-page-head] h2", ".DialogContent_InnerWidth", "[data-core-health-status]", ".core-media-empty"])
    assert.ok(checkSource.includes(selector), selector);
});
