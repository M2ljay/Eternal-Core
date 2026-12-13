// Eternal Core 3.4.16: the 3.4.15 tour's findings (docs/eternal/QUEUE-3.4.15.md, T1-T5, G1-G4) and the owner's rules of
// 6 Dec (the high-resolution starfield behind every black background, Steam's toggle in Core's colours).
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCss(maps, {}).css;

test("G1: focus moving along a tab row opens that tab; the probe counts a plate as a marker", () => {
  const follow = loadTs("coreTabFollow.ts", { "./decky": {} }, new Map());
  let active = "all";
  const model = { tabs: [{ id: "all", title: "All Games" }, { id: "installed", title: "Installed" }], active: () => active, show: id => { active = id; } };
  assert.equal(follow.tabToOpen(model, 1, 2, "INSTALLED"), "installed", "by its title");
  assert.equal(follow.tabToOpen(model, 1, 2, ""), "installed", "by its place when the row draws the model's tabs");
  assert.equal(follow.tabToOpen(model, 0, 2, "All Games"), undefined, "already open");
  assert.equal(follow.tabToOpen(model, 1, 3, ""), undefined, "a row that hides tabs is matched by title only");
  assert.equal(follow.TAB_FOLLOW_DELAY_MS, 90);
  assert.match(source("coreUi.ts"), /installTabFollow\(doc, dom\)/);
  assert.match(source("CoreUiTourPanel.tsx"), /followOpenTab\(docs\(\)\)/, "the tour's tab switches carry the focus along");
  // ALL GAMES' line with INSTALLED's plate: two tabs marked (3.4.15's probe said one marker).
  assert.equal(checks.tabRowVerdict([{ lines: 1, plate: false }, { lines: 0, plate: true }]).ok, false);
  assert.match(checks.tabRowVerdict([{ lines: 1, plate: false }, { lines: 0, plate: true }]).why, /^2 tabs marked/);
  assert.equal(checks.tabRowVerdict([{ lines: 1, plate: true }, { lines: 0, plate: false }]).ok, true, "focused and open: one tab");
  assert.equal(checks.tabRowVerdict([{ lines: 2, plate: true }]).ok, false, "two lines on one tab");
});

test("G2: a primary button is gunmetal at rest, crimson with the short white line only when focused", () => {
  const focus = loadTs("coreFocus.ts", {}, cache);
  assert.deepEqual(plain(focus.CORE_PRIMARY), { rest: "#2A2F36", text: "#FFFFFF", focus: "#E0314A", line: "#FFFFFF" });
  const rest = plain(focus.primaryRestDeclarations()), focused = plain(focus.primaryFocusDeclarations());
  assert.equal(rest["background-color"], "#2A2F36"); assert.equal(rest["box-shadow"], "none");
  assert.equal(focused["background-color"], "#E0314A"); assert.match(focused["background-image"], /#FFFFFF/);
  // No gradient fill and no outer ring: a solid crimson; the background layers are only the short white line.
  assert.equal(focused.outline, "none"); assert.equal(focused["box-shadow"] ?? "none", "none"); assert.match(focused["background-color"], /^#E0314A$/);
  const css = part(sheet({ appdetails: { PlaySection: "_PS", ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", AppButtons: "_AB" }, actionbutton: { PlayButton: "_PB", PlayButtonContainer: "_PBC" } }), "game-actions");
  assert.match(css, /_PB\._PB[^{]*\{background-color:#2A2F36 !important/, "Play / Install at rest");
  assert.match(css, /_PB\._PB[^{]*:is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#E0314A/, "focused");
  for (const file of ["CoreRestartPrompt.tsx", "CoreUpdatesPanel.tsx", "CorePluginsSection.tsx", "WindowsUpdatesSection.tsx"]) {
    assert.match(source(file), /corePrimaryCss\(/, file);
    assert.doesNotMatch(source(file), /core-primary\{background:\$\{CORE\.crimson\}/, `${file}: never crimson at rest`);
  }
  assert.match(part(sheet({ mainmenu: { Menu: "_MM" } }), "game-palette"), /\[data-core-pal="accent"\]:is\(\.DialogButton,button,\[role="button"\]\)\{background-color:#2A2F36/, "Steam's accent buttons too");
});

test("G3: Quick Access > Core fits one 1080p screen with every row shown", () => {
  const quick = loadTs("coreQuickPanel.ts", {}, cache);
  const all = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  // 3.4.17 (U10): measured at Big Picture's layout on the 1080p TV (TV_SCALE); the toggles are a 2 x 2 grid.
  assert.ok(quick.fitsOnScreen(all, 1080, quick.TV_SCALE), `${quick.quickPanelHeight(all)} <= ${quick.quickAccessContentHeight(1080, quick.TV_SCALE)}`);
  // 3.4.18 (V19): the toggles are one row of icon tiles with a caption line under it.
  assert.equal(quick.ROW_HEIGHT.toggles, quick.QUICK_TILE_ROW_PX); assert.equal(quick.QUICK_TILE_ROW_PX, quick.QUICK_TILE_PX + quick.QUICK_TILE_CAPTION_PX, "3.4.20 (X23): the caption is inside the tile"); assert.equal(quick.ROW_GAP, 2);
  const control = source("ControlCenter.tsx");
  assert.match(control, /export const QUICK_ROW_PX = 44;/);
  assert.match(control, /\[data-core-quick-panel="true"\] \.ph-quick-toggle-row \[class\*="FieldDescription"\]\{display:none!important\}/, "one line per toggle row");
});

test("G4 and T1: the Dashboard's Settings opens Steam Settings > Core; a parameterised Steam route is never navigated to", () => {
  const model = loadTs("coreSettingsMergeModel.ts", {}, cache);
  assert.equal(model.concreteRoute({ route: "/settings/controller/:type/:controllerIndex" }), "/settings/controller", "tour 3.4.15 step 59");
  assert.equal(model.concreteRoute({ route: "/settings/:page", link: "/settings/display" }), "/settings/display", "its link first");
  assert.equal(model.concreteRoute({ route: "/settings/audio" }), "/settings/audio");
  const status = { active: true, route: "/settings/core-voice", group: ["voice", "look"], pages: [{ title: "Controller", route: "/settings/controller/:type/:controllerIndex", keys: [], merged: "controller" }] };
  assert.equal(model.coreSettingsRoute(status, "controller"), "/settings/controller");
  assert.equal(model.coreSettingsRoute(status), "/settings/core-voice", "no category: Core's group");
  const sections = source("dashboardSections.ts");
  assert.match(sections, /if \(isLinkSection\(section\)\) return openSettingsLink\(settingsPageFor\(section, category\)\);/);
});

test("T2: screen one's row fades on screen two; backdrops are measured at their page's scroll 0; a scrolled-away cover is no cut", () => {
  assert.equal(styles.homeRowOff(-30, 200), true); assert.equal(styles.homeRowOff(80, 300), false);
  assert.match(source("coreHomeScreen.tsx"), /html\[\$\{CORE_HOME_ONE_OFF_ATTRIBUTE\}\] \[data-core-home-one\] \.core-row\{opacity:0!important/);
  assert.match(source("coreUi.ts"), /toggleAttribute\(CORE_HOME_ONE_OFF_ATTRIBUTE, off\)/);
  // The 3.4.15 capture: rect -1,-670 to 1349,89 with the page scrolled 670 px is the viewport at scroll 0.
  const r = plain(checks.backdropRect({ left: -1, top: -670, right: 1349, bottom: 89 }, { x: 0, y: 670 }));
  assert.ok(checks.coversViewport(r, 1348, 758), JSON.stringify(r));
  const parent = { scrollTop: 670, scrollLeft: 0, parentElement: { scrollTop: 0, scrollLeft: 0, parentElement: null } };
  assert.deepEqual(plain(checks.scrollOffset({ parentElement: parent })), { x: 0, y: 670 });
  // A cover cut at the top of a box scrolled down: a scroll position. At the top of a box at scroll 0: a cut (item 7).
  const box = { left: 0, top: -197, right: 100, bottom: 50 }, clip = { left: 0, top: 0, right: 1000, bottom: 700 };
  const scroll = (top) => ({ scrollTop: top, scrollLeft: 0, scrollHeight: 2000, scrollWidth: 1000, clientHeight: 700, clientWidth: 1000, scrollsX: false, scrollsY: true });
  assert.equal(plain(checks.clipSides(box, clip, scroll(670))).top, 0);
  assert.equal(plain(checks.clipSides(box, clip, scroll(0))).top, 197);
  const hiddenCover = { getBoundingClientRect: () => box, parentElement: null, tagName: "DIV" };
  assert.equal(plain(checks.checkCoverClip(hiddenCover, { getComputedStyle: () => ({ opacity: "0" }) })).ok, true, "a faded cover is not cut");
});

test("T3, T4, T5: no family-tone dashes and no focus growth in the Library; badges in any corner; the footer band on game pages", () => {
  const tabs = part(sheet({ library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S" } }), "library-tabs");
  assert.doesNotMatch(tabs, /--core-tone/, "no tone on a tab");
  assert.match(tabs, /_TT\._TT::after\{[^}]*background-color:#E0314A/, "the one marker is crimson");
  const capsule = part(sheet({ library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_C" } }), "capsule-focus");
  // 3.4.18 (V17): the focused cover grows again, by the shared cover-focus amount, from its top edge (never over the tabs).
  // 3.4.19 (W12): the shared Kinetic Dock rule: one transform (lift and scale), Steam's own scale cleared.
  assert.match(capsule, /_C\._C:is\(\.gpfocus[^{]*\{z-index:20 !important;scale:none !important;translate:none !important;transform:translate3d\(0, -8px, 0\) scale\(1\.022\) !important/, "the focused cover lifts and scales, once");
  const dom = loadTs("coreUiDom.ts", {}, cache);
  const cover = { left: 0, top: 0, width: 200, height: 300 };
  assert.equal(dom.isCoverBadgeRect(cover, { left: 160, top: 10, width: 30, height: 30 }), true, "top right");
  assert.equal(dom.isCoverBadgeRect(cover, { left: 10, top: 250, width: 30, height: 30 }), true, "bottom left (the \"2\")");
  assert.equal(dom.isCoverBadgeRect(cover, { left: 85, top: 135, width: 30, height: 30 }), false, "the middle");
  const backing = part(sheet({ header: { Header: "_H" }, footer: { BasicFooter: "_F" } }), "chrome-backing");
  // 3.4.18 (V11): no band on game pages any more.
  assert.doesNotMatch(backing, /body:is\(\[data-core-page="game"\] \*\) \._F\._F::before/);
});

test("the starfield is backed at devicePixelRatio (sharp on a 4K TV), never upscaled", () => {
  const field = loadTs("coreStarfield.ts", {}, cache);
  assert.equal(field.backingScale(1920, 1080, 2), 2);
  assert.equal(field.backingScale(1920, 1080, 0), 1);
  assert.ok(field.backingScale(1920, 20000, 2) < 2 && field.backingScale(1920, 20000, 2) >= 1, "a tall page canvas stays under the cap");
  const calls = [];
  const canvas = { width: 0, height: 0, getContext: () => ({ setTransform: (...args) => calls.push(args) }) };
  field.prepareSurface(canvas, 960, 540, 2);
  assert.deepEqual([canvas.width, canvas.height], [1920, 1080], "CSS size x devicePixelRatio");
  assert.deepEqual(calls[0], [2, 0, 0, 2, 0, 0], "the context scaled by devicePixelRatio");
  field.prepareSurface(canvas, 960, 540, 1);
  assert.deepEqual([canvas.width, canvas.height], [960, 540], "measured again when devicePixelRatio changes");
  assert.match(source("CoreStars.tsx"), /prepareSurface\(element, width, height, Number\(view\.devicePixelRatio\) \|\| 1\)/);
  assert.match(source("coreUi.ts"), /prepareSurface\(canvas as any, width, height, dpr\)/);
  assert.doesNotMatch(source("CoreStars.tsx"), /element\.width !== width/, "no CSS-sized backing");
});

test("every black background has stars: Search is a host; the probe fails black without a star canvas", () => {
  assert.ok(styles.CORE_UI_HOSTS.some(host => host.id === "search" && host.key === "GamepadSearch"));
  assert.equal(checks.starsAt([{ tag: "div", star: false, fill: "0,0,0", alpha: 1, where: "div.page" }]).ok, false);
  assert.equal(checks.starsAt([{ tag: "div", star: false, fill: "", alpha: 0 }, { tag: "canvas", star: true, fill: "0,0,0", alpha: 1 }]).ok, true);
  assert.equal(checks.starsAt([{ tag: "img", star: false, fill: "", alpha: 0 }, { tag: "div", star: false, fill: "0,0,0", alpha: 1 }]).ok, true, "art");
  assert.equal(checks.starsAt([{ tag: "div", star: false, fill: "26,29,33", alpha: 1 }]).ok, true, "a gunmetal surface is not black");
  assert.equal(checks.starsAt([]).ok, true, "a transparent window");
});

test("toggles: Steam's own toggle, recoloured by one rule in Core's colours; the probe checks class, size and colours", () => {
  assert.deepEqual(plain(styles.CORE_TOGGLE), { onTrack: "#E0314A", onKnob: "#FFFFFF", offTrack: "#2A2F36", offKnob: "#D6DCE4" });
  const css = part(sheet({ gamepaddialog: { Toggle: "_G", ToggleRail: "_R", ToggleSwitch: "_K", On: "_O" } }), "toggles");
  assert.match(css, /_R\._R\{background-color:#2A2F36/); assert.match(css, /_K\._K\{background-color:#D6DCE4/);
  assert.match(css, /_G\._G\._O\._O \._R\._R[^{]*\{background-color:#E0314A/); assert.match(css, /_G\._G\._O\._O \._K\._K\{background-color:#FFFFFF/);
  assert.doesNotMatch(css, /width:|height:|border-radius:|transform:(?!none)|left:/, "colours only: Steam's shape stays");
  assert.match(css, /_G\._G:is\(\.gpfocus,:focus,:focus-visible\)\{outline:none !important;box-shadow:none !important\}/, "no ring around the toggle");
  const colours = styles.CORE_TOGGLE;
  assert.equal(checks.toggleVerdict([{ steam: true, on: true, track: "224,49,74", width: 48, height: 24 }, { steam: true, on: false, track: "42,47,54", width: 48, height: 24 }], colours)[0].ok, true);
  assert.equal(checks.toggleVerdict([{ steam: false, on: false, track: "", width: 54, height: 31 }], colours)[0].ok, false, "a Core pill");
  assert.equal(checks.toggleVerdict([{ steam: true, on: true, track: "26,159,255", width: 48, height: 24 }], colours)[0].ok, false, "Steam's blue");
  assert.equal(checks.toggleVerdict([{ steam: true, on: false, track: "42,47,54", width: 48, height: 24 }, { steam: true, on: false, track: "42,47,54", width: 60, height: 30 }], colours)[0].ok, false, "two sizes");
  // 3.4.17 (G8): the Dashboard (and its pill switch) is gone.
  assert.doesNotMatch(source("ControlCenter.tsx"), /\.ph-quick-toggle\{/, "and Quick Access's");
});

test("G8 (3.4.16 part): Updates, Health and System are pages of Steam Settings > Core; every link opens them there", () => {
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  // 3.4.17: Task manager joins them; Plugins is part of Updates & plugins (U2).
  // 3.4.20 (X1, X18): Voice, Home Assistant, Look, Power, Streaming, Plugins, Health; Updates on Steam's System page.
  assert.deepEqual([...model.CORE_GROUP], ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup"]); // 3.5.1: Backup joins
  assert.deepEqual([...model.CORE_LINKS], [], "no page of Core's group links into the Dashboard any more");
  const hub = loadTs("dashboardSections.ts", {}, new Map());
  const links = [];
  hub.registerSettingsLink(category => links.push(category ?? "core"));
  for (const section of ["updates", "plugins", "health", "system"]) assert.equal(hub.openDashboardAt(section), true, section);
  hub.openDashboardAt("settings", "home-assistant");
  assert.deepEqual(links, ["updates", "plugins", "health", "system", "home-assistant"], "notices, Health fixes and Open updates land on the page itself");
  assert.match(source("coreSettingsMerge.tsx"), /id === "system" \? <CoreSystemPage locale=\{locale\} \/>/);
  assert.match(hub.settingsUpdateSentence("en", "Steam is up to date."), /Updates & About, at the top of this page\.$/);
  for (const language of hub.hubLanguages) assert.doesNotMatch(hub.settingsUpdateSentence(language, "x"), /Dashboard|панель Core ›|控制面板|ダッシュボード|대시보드|डैशबोर्ड/, language);
});

test("3.4.16: the release notes", () => {
  const notes = readFileSync(join(here, "..", "..", "..", "docs", "eternal", "releases", "3.4.16.md"), "utf8");
  assert.match(notes, /^# Core 3\.4\.16/m);
  assert.doesNotMatch(notes, /Playhub|Decky/, "no plumbing in the notes");
});
