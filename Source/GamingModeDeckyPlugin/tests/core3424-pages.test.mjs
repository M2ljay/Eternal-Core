// Eternal Core 3.4.24 (QUEUE-3.4.15 AD3, AD6, AD9, AD10, AD12; joint list 6, 7, 9, 11, 12, 13; agent m4/3424-pages):
// Community's sideways scroll and the Walkthrough & Guides pane on core.gameView, Settings' unreachable rows and its
// clip under the top bar, Steam's Play flat and opaque, the Starfield gaps, Game Recording's blue. Each fix's probe too.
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
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const view = loadTs("coreGameView.ts", {}, new Map());
const nav = loadTs("coreSettingsNav3424.ts", {}, new Map());
const learned = loadTs("coreLearnedClasses.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "").replace(/(\.[\w-]+)\1+/g, "$1");
// Class names as the 3.4.23 tour snapshots name them (25-game-steam-community, 22-game-steam, 47-settings-core-health-2,
// 28-game-steam-controller). TabContents / GamepadTabbedPage: the two layers game-view-clear matched above the slide.
const maps = {
  header: { Header: "_H" }, contextmenu: { contextMenuContents: "oZw50c4oJ6-r0HP8UWv25", contextMenuItem: "_CI" },
  appdetails: { AppDetailsContainer: "_2-ns_GqXzymHk0jsXBBWJ1", ActionRow: "_2Gj21aHb49txPLFed_iV9M", ActionButtonAndStatusPanel: "_1fHBRg7vFnKszK6EiOdIEY", PlaySection: "_3scbHORkYB7utTUGfkMCC_" },
  actionbutton: { PlayButtonContainer: "QsZdWtHTlIK9KIKbscNTt", PlayButton: "_3ydigb6zZAjJ0JCDgHwSYA" },
  tabbedpage: { GamepadTabbedPage: "_3IBLc81yyL08OJ7rfKtF00", TabContents: "WDa0_WKNSWIa38S26gl_T", TabContentsScroll: "_1X4dtbZ_AMX_DXT-SGiK01", ContentTransition: "MGaAv8PlvR1-fOSrJ7-Hk", Tab: "_3eEbSktrstBdLk0dVpnKVI" },
  settings: { PagedSettingsDialog: "_33vqr13-jdnjTkKKTh414f", PagedSettingsDialog_PageListColumn: "_1d6VIquCc410kNE7rDAje6", PagedSettingsDialog_PageListItem: "_2mL2HfT5AkDXRi1YBnRWKa" },
  configurator: { ControllerConfiguratorMain: "APY6jDS50MNUPuX38IgC0", TopSectionHeader: "_T" },
};
const sheet = styles.buildCoreUiCss(maps, {}).css;

// ---- 1. AD3: Community's sideways scroll, and the pane on core.gameView ----

test("AD3: the tabbed page and its contents clip sideways on Steam's game page (never on a ROM page)", () => {
  const rule = part(sheet, "game-community-scroll-3424");
  assert.match(rule, /\._2-ns_GqXzymHk0jsXBBWJ1 \._3IBLc81yyL08OJ7rfKtF00:not\(\.romm-game-view \*\),[^{]*\._2-ns_GqXzymHk0jsXBBWJ1 \.WDa0_WKNSWIa38S26gl_T:not\(\.romm-game-view \*\)\{overflow-x:clip !important\}/);
  assert.doesNotMatch(rule, /:has\(/, "no :has() (AD1)");
  const page = source("coreGamePage.tsx");
  assert.match(page, /export function resetSideScroll\(pane: any\): number \{/);
  assert.match(page, /if \(\/auto\|scroll\/\.test\(String\(style\?\.overflowX \?\? ""\)\)\) continue;/, "a scroller the user scrolls sideways is left alone");
  assert.match(page, /doc\.addEventListener\("scroll", onScroll, true\); pane\.addEventListener\("focusin", onFocus\);/);
});

test("AD3: resetSideScroll puts hidden-overflow scrollers above the pane back at 0 and leaves real horizontal scrollers", () => {
  // The function is tiny and self-contained: exercised on a fake tree.
  const src = source("coreGamePage.tsx");
  const body = /export function resetSideScroll\(pane: any\): number \{[\s\S]*?\r?\n\}/.exec(src)[0].replace(/^export function resetSideScroll\(pane: any\): number/, "function resetSideScroll(pane)").replace(/node\.scrollLeft = 0; reset\+\+;/, "node.scrollLeft = 0; reset++;");
  const resetSideScroll = new Function(`${body.replace(/: any/g, "")}; return resetSideScroll;`)();
  const styleOf = new Map();
  const body0 = { parentElement: null };
  const pageScroller = { scrollLeft: 485, parentElement: body0 };
  const carousel = { scrollLeft: 120, parentElement: pageScroller };
  const pane = { parentElement: carousel, ownerDocument: { body: body0, defaultView: { getComputedStyle: node => styleOf.get(node) ?? { overflowX: "visible" } } } };
  styleOf.set(pageScroller, { overflowX: "hidden" });
  styleOf.set(carousel, { overflowX: "auto" });
  assert.equal(resetSideScroll(pane), 1);
  assert.equal(pageScroller.scrollLeft, 0, "the page's scroller (overflow-x hidden, scrolled 485 px on tour 25) is back");
  assert.equal(carousel.scrollLeft, 120, "a scroller that scrolls sideways itself keeps its place");
});

test("AD3 / joint list 6: core.gameView version 3 publishes WalkthroughGuides { title, appId?, platform? }", () => {
  const page = source("coreGamePage.tsx");
  assert.match(page, /version: 3, style: CORE_GAME_VIEW_STYLE,/);
  assert.match(page, /WalkthroughGuides: CoreWalkthroughGuides,/);
  assert.match(page, /export function CoreWalkthroughGuides\(\{ name: given, title, appId, platform, rom \}: \{ name\?: string; title\?: string; appId\?: number; platform\?: string; rom\?: boolean \}\)/,
    "The Collector's props: { appId, name, platform, rom: true }");
  assert.match(page, /const rows = guideRows\(name, rom \? 0 : appId, console\);/, "rom: no Steam-only rows");
  assert.match(page, /export function CoreCommunityGuides\(\{ appId \}: \{ appId: number \}\) \{\r?\n  const name = String\(overviewOf\(appId\)\?\.display_name \?\? ""\)\.trim\(\);\r?\n  return <CoreWalkthroughGuides name=\{name\} appId=\{appId\} \/>;/);
  assert.match(page, /data-core-community-guides=\{rom \|\| console \? "rom" : "steam"\}/);
  assert.match(page, /if \(!rows\.length\) return null;/, "nothing to offer: nothing drawn");
  for (const field of ["HowLongToBeat: CoreHltbCard", "FavoriteButton: CoreFavoriteButton", "openWalkthrough,", "parity: CORE_GAME_PARITY,"]) assert.ok(page.includes(field), `${field} stays`);
});

test("AD3: a ROM's rows carry its console and no Steam guides; a Steam game's are as before", () => {
  const rom = plain(view.guideRows("Chrono Trigger", 3123456789, "Super Nintendo"));
  assert.deepEqual(rom.map(row => row.id), ["walkthrough", "achievements", "bosses"]);
  assert.equal(rom[0].url, "https://www.youtube.com/results?search_query=Chrono%20Trigger%20Super%20Nintendo%20walkthrough");
  assert.deepEqual(plain(view.shownGuideFilters(view.guideRows("Chrono Trigger", 0, "SNES"))), ["all", "walkthroughs", "trophies"]);
  assert.deepEqual(plain(view.guideRows("Doom", 2280, "PC")).map(row => row.kind), ["youtube", "youtube", "youtube"], "a platform means a ROM: no Steam rows even with an id");
  const steam = plain(view.guideRows("Persona 3 Reload", 2161700));
  assert.equal(steam.length, 5);
  assert.equal(steam[0].url, "https://www.youtube.com/results?search_query=Persona%203%20Reload%20walkthrough");
});

test("AD3: the Walkthrough memory is keyed by the app id, else by title and console", () => {
  const src = source("coreGamePage.tsx");
  const fn = /export function walkthroughKey\([\s\S]*?\r?\n\}/.exec(src)[0].replace("export function walkthroughKey(appId: unknown, title?: unknown, platform?: unknown): string", "function walkthroughKey(appId, title, platform)");
  const walkthroughKey = new Function("WALKTHROUGH_OPENED_KEY", `${fn}; return walkthroughKey;`)("core.walkthrough.opened.");
  assert.equal(walkthroughKey(2161700), "core.walkthrough.opened.2161700");
  assert.equal(walkthroughKey(undefined, "Chrono  Trigger", "SNES"), "core.walkthrough.opened.t:chrono trigger|snes");
  assert.equal(walkthroughKey(0, "", ""), "");
});

// ---- 2. AD12: Settings' unreachable rows ----

test("AD12: the next row below / above the focus, never one beside it", () => {
  const box = (top, height = 46, left = 308, width = 1002) => ({ top, bottom: top + height, left, right: left + width, width, height });
  // Tour 51-6: "There's a major sale" focused at 626-686, the inventory / gift / trade rows below.
  const from = box(626, 60);
  const rows = [box(400), box(632, 30, 1100, 200), box(700), box(752), box(0, 0, 0, 0)];
  assert.equal(nav.nextRowIndex(from, rows, nav.NAV_DIR_DOWN), 2, "the row starting under the focus, not the button beside it");
  assert.equal(nav.nextRowIndex(from, rows, nav.NAV_DIR_UP), 0);
  assert.equal(nav.nextRowIndex(from, [box(400)], nav.NAV_DIR_DOWN), -1);
  assert.equal(nav.nextRowIndex(from, rows, 11), -1, "left / right are Steam's");
});

test("AD12: with no row left, the pane scrolls to show the text under the last control", () => {
  assert.equal(nav.pageStep(nav.NAV_DIR_DOWN, { scrollTop: 0, scrollHeight: 2000, clientHeight: 700 }), 490);
  assert.equal(nav.pageStep(nav.NAV_DIR_DOWN, { scrollTop: 1200, scrollHeight: 2000, clientHeight: 700 }), 100);
  assert.equal(nav.pageStep(nav.NAV_DIR_DOWN, { scrollTop: 1300, scrollHeight: 2000, clientHeight: 700 }), 0, "at the end: nothing");
  assert.equal(nav.pageStep(nav.NAV_DIR_UP, { scrollTop: 200, scrollHeight: 2000, clientHeight: 700 }), -200);
});

test("AD12: the fallback acts only after Steam left the focus where it was, inside Settings' content pane", () => {
  const src = source("coreSettingsNav3424.ts");
  assert.match(src, /if \(now !== focused \|\| !focused\.isConnected \|\| !pane\.isConnected\) return;/);
  assert.match(src, /const pane = focused\?\.closest\?\.\("\.DialogContent"\);\r?\n      if \(!scope \|\| !pane \|\| !pane\.closest\?\.\(scope\)\) return;/);
  assert.equal(nav.SETTINGS_NAV_WAIT_MS < 700, true, "inside the tour walk's step wait");
  const ui = source("coreUi.ts");
  assert.match(ui, /settingsNavWatch\.set\(doc, installSettingsNav\(doc, \(\) => sheet\?\.dom\?\.settingsPage\)\)/);
  assert.match(ui, /watchWrap\(doc\);\r?\n        watchSettingsNav\(doc\);/);
  assert.match(ui, /for \(const stop of settingsNavWatch\.values\(\)\) stop\(\);/);
});

// ---- 3. Joint list 9: Settings' pane clipped under the top bar ----

test("joint list 9: Settings' content pane is clipped hard below the top bar", () => {
  assert.equal(styles.SETTINGS_HEADER_CLIP_PX, 40);
  assert.match(part(sheet, "settings-header-clip-3424"), /\._33vqr13-jdnjTkKKTh414f \.DialogContent\{clip-path:inset\(40px 0 0 0\) !important\}/);
  const doc = fakeDoc([{ sel: ".DialogContent", style: { clipPath: "inset(40px 0px 0px)" } }]);
  assert.deepEqual(plain(checks.checkSettingsClip(doc, "._33vqr13-jdnjTkKKTh414f")), [{ id: "settingsClip", ok: true }]);
  const bare = fakeDoc([{ sel: ".DialogContent", style: { clipPath: "none" } }]);
  assert.equal(plain(checks.checkSettingsClip(bare, "._33vqr13-jdnjTkKKTh414f"))[0].ok, false);
});

// ---- 4. AD6 / joint list 11: Steam's Play flat and opaque ----

test("AD6: Steam's Play is an isolated, unblended layer: gunmetal at rest, #E0314A focused; its holders draw nothing over it", () => {
  const rule = part(sheet, "game-play-opaque-3424");
  assert.match(rule, /\.QsZdWtHTlIK9KIKbscNTt:not\(\.romm-game-view \*\),[^{]*\._1fHBRg7vFnKszK6EiOdIEY:not\(\.romm-game-view \*\),[^{]*\._1fHBRg7vFnKszK6EiOdIEY > :first-child:not\(\.romm-game-view \*\)\{filter:none !important;backdrop-filter:none !important;mix-blend-mode:normal !important;opacity:1 !important;animation:none !important\}/);
  assert.match(rule, /::before,[^{]*::after\{content:none !important;display:none !important/);
  assert.match(rule, /isolation:isolate !important;background-color:#23282E !important\}/);
  assert.match(rule, /:is\(\.gpfocus,:focus-visible,:focus\)\{filter:none !important;backdrop-filter:none !important;mix-blend-mode:normal !important;opacity:1 !important;animation:none !important;background-color:#E0314A !important\}/);
  assert.doesNotMatch(rule, /_2Gj21aHb49txPLFed_iV9M[^{]*::before/, "the action row's ::before is Core's scrim: untouched");
  assert.doesNotMatch(rule, /:has\(/);
  assert.match(source("coreUiSnapshot.ts"), /\["mb", "mixBlendMode", \["normal"\]\],\r?\n  \["bf", "backdropFilter", \["none"\]\],/);
});

test("AD6 probe (playOpaque): names the fill, a blend, a filter or an overlay above Play", () => {
  const ok = { fill: "rgb(224, 49, 74)", layers: [{ where: "div.play", filter: "none", backdrop: "none", blend: "normal", opacity: "1" }], topmostInside: true };
  assert.equal(checks.playOpaqueCulprit(ok), undefined);
  assert.match(checks.playOpaqueCulprit({ ...ok, fill: "rgb(255, 85, 127)" }), /not #E0314A/);
  assert.match(checks.playOpaqueCulprit({ ...ok, layers: [...ok.layers, { where: "div.holder::after", blend: "color-dodge" }] }), /div\.holder::after blends \(color-dodge\)/);
  assert.match(checks.playOpaqueCulprit({ ...ok, layers: [{ where: "div.holder", filter: "brightness(1.7)" }] }), /filter brightness/);
  assert.match(checks.playOpaqueCulprit({ ...ok, topmostInside: false, topmost: "div.shine" }), /div\.shine lies over Play/);
});

// ---- 5. AD9 / joint list 12: the Starfield gaps ----

test("AD9: controller pages' black layers clear inside a live host; Mix's effect layers clear; the power menu's overlay clear", () => {
  const rule = part(sheet, "starfield-gaps-3424");
  assert.match(rule, /\[data-core-ui-host="1"\] \[data-core-fallback-layer\]:is\(html\[data-core-page="controller-config"\] \*\)/);
  assert.match(rule, /\[data-core-ui-host="1"\] \.APY6jDS50MNUPuX38IgC0:is\(html\[data-core-page="controller-config"\] \*\)[^{]*\{background-color:transparent !important;background-image:none !important\}/);
  assert.match(rule, /\.npFullscreenRoot \.npFullscreenEffectLayer:is\(\.npParticleLayer,\.npOceanLayer,\.npReactiveParticlesLayer\)\{background-color:transparent !important/);
  // 3.4.28 (AW5): opaque #000 and a stacking context while Core's list is open (was clear: the page showed through).
  assert.match(rule, /html\[data-core-ui\] \.FullModalOverlay:is\(html\[data-core-power-open\] \*\) > \.ModalOverlayBackground\{background-color:#000000 !important;background-image:none !important;backdrop-filter:none !important;isolation:isolate !important/);
  assert.doesNotMatch(rule, /:has\(/);
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: { createElement: () => null, cloneElement: () => null }, DFL: {} }, "./coreNotes": { coreNote: () => {} } }, new Map());
  assert.equal(power.POWER_OPEN_ATTRIBUTE, styles.CORE_POWER_OPEN_ATTRIBUTE);
  const attrs = new Map();
  const root = { setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k) };
  power.markPowerOpen({ ownerDocument: { documentElement: root } });
  assert.equal(attrs.get("data-core-power-open"), "1");
  power.markPowerOpen(null);
  assert.equal(attrs.has("data-core-power-open"), false, "the list unmounted: Steam's overlay black again");
});

test("AD9: the stars probe counts Awesome Mix's copy of Core's Starfield", () => {
  const canvas = { tagName: "CANVAS", hasAttribute: name => name === "data-mix-stars" };
  assert.equal(checks.isStarCanvas(canvas), true);
  assert.match(source("coreUiChecks.ts"), /canvas\[data-core-ui-stars\], canvas\[data-core-stars\], canvas\[data-mix-stars\]/);
});

// ---- 6. AD10 / joint list 13: Game Recording's blue dot ----

test("AD10: a small Steam-blue accent on Settings is marked, and its classes learned for frame 0 (never while focused)", () => {
  const store = new Map();
  const ls = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  learned.resetLearnedSettingsBlue();
  const dot = { classList: ["_2sQtvR60AbFF5UzDwY9hit", "_1gKI37LOWj1Df3QSnxvKyF", "Focusable"] };
  assert.equal(learned.blueCompound(dot), "._2sQtvR60AbFF5UzDwY9hit._1gKI37LOWj1Df3QSnxvKyF");
  const before = learned.learnedRevision();
  assert.equal(learned.learnSettingsBlue(dot, ls), true);
  assert.equal(learned.learnSettingsBlue(dot, ls), false, "once");
  assert.ok(learned.learnedRevision() > before, "the stylesheet is rebuilt");
  assert.deepEqual(JSON.parse(store.get(learned.LEARNED_BLUE_KEY)), ["._2sQtvR60AbFF5UzDwY9hit._1gKI37LOWj1Df3QSnxvKyF"]);
  assert.equal(learned.blueCompound({ classList: ["Panel", "Focusable"] }), "", "no hashed class: nothing learned");
  const seg = loadTs("coreSettingsSegments3421.ts", {}, new Map());
  assert.equal(seg.isBlueAccent({ width: 20, height: 20 }), true);
  assert.equal(seg.isBlueAccent({ width: 1002, height: 295 }), false, "a page-wide panel is not an accent");
  const src = source("coreSettingsSegments3421.ts");
  assert.match(src, /if \(!element\.closest\?\.\("\.gpfocus,:focus"\)\) learnSettingsBlue\(element\);/);
  assert.match(src, /if \(element\.getAttribute\(STEAM_BLUE_ATTRIBUTE\) !== null\) element\.removeAttribute\(STEAM_BLUE_ATTRIBUTE\);/, "read without Core's own paint");
  const rule = part(sheet, "settings-steam-blue-3424");
  assert.match(rule, /html\[data-core-ui\] \[data-core-steam-blue\]\{background-color:#E0314A !important/);
});

// ---- The probes are wired into the tour ----

test("checks3424Pages runs in pageChecks; sideScroll names a scroller scrolled sideways", () => {
  const src = source("coreUiChecks.ts");
  assert.match(src, /\.\.\.checks3424Pages\(doc, dom\),/);
  assert.deepEqual(plain(checks.sideScrollVerdict([])), { id: "sideScroll", ok: true });
  const bad = plain(checks.sideScrollVerdict([{ where: "div._3lDczhulqraStjCitLYJ1K", left: 485 }]));
  assert.equal(bad.ok, false);
  assert.match(bad.why, /485 px sideways/);
  assert.match(source("coreUiSnapshot.ts"), /Object\.assign\(dom, \{ settingsPage: anyOf\(maps, \["\{settings\.PagedSettingsDialog\}", "\{settings\.PagedSettingDialog_ContentColumn\}"\]\) \}\);/);
});

function fakeDoc(nodes) {
  const make = (spec) => ({ spec, getBoundingClientRect: () => ({ left: 270, top: 0, right: 1348, bottom: 758 }), querySelectorAll: () => [] });
  const pane = make(nodes[0]);
  const page = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 1348, bottom: 758 }), querySelectorAll: sel => sel === ".DialogContent" ? [pane] : [] };
  return { defaultView: { getComputedStyle: node => node.spec?.style ?? {} }, querySelectorAll: () => [page] };
}

// ---- Coordinator items F and G (Vonn's TV review) ----

test("F: Club picks are portrait 2:3 art drawn whole on black, no blurred fill (as Home > Achievements)", () => {
  const club = source("club/ClubTab.tsx");
  assert.match(club, /export const CLUB_PICK_PORTRAIT = \{ cardVw: 13\.5, aspect: "2\/3" \} as const;/);
  assert.match(source("CoreAchievementsTab.tsx"), /export const CORE_ACH_PORTRAIT = \{ cardVw: 13\.5, aspect: "2\/3" \} as const;/, "the same scale as Achievements");
  assert.match(club, /\.ph-club-picks\{grid-auto-columns:\$\{CLUB_PICK_PORTRAIT\.cardVw\}vw;justify-content:start\}/);
  assert.match(club, /\.ph-club-card \.ph-club-art,\.ph-club-asks \.ph-club-card \.ph-club-art\{aspect-ratio:\$\{CLUB_PICK_PORTRAIT\.aspect\};background:\$\{CORE\.black\}\}/);
  assert.match(club, /\.ph-club-card \.ph-club-card-art\{object-fit:contain;object-position:center;filter:none\}/);
  assert.doesNotMatch(club, /<img className="ph-club-art-fill"/, "no blurred copy is drawn");
});

test("G: Recents' letterboxed case art is shown without its black bars; portrait tiles have no backing", () => {
  const src = source("coreHomeScreen.tsx");
  const constant = /export const LETTERBOX_ART = [^;]+;/.exec(src)[0].replace("export const", "const").replace(" as const", "");
  const fn = /export function letterboxBars\([\s\S]*?\r?\n\}/.exec(src)[0].replace("export function letterboxBars(dark: boolean[]): { top: number; bottom: number } | undefined", "function letterboxBars(dark)");
  const letterboxBars = new Function(`${constant}; ${fn}; return letterboxBars;`)();
  const rows = (top, middle, bottom) => [...Array(top).fill(true), ...Array(middle).fill(false), ...Array(bottom).fill(true)];
  assert.deepEqual(letterboxBars(rows(4, 82, 4)), { top: 4 / 90, bottom: 4 / 90 }, "a PS2 case's equal bars");
  assert.equal(letterboxBars(rows(5, 85, 0)), undefined, "dark art at the top only: drawn as it is");
  assert.equal(letterboxBars(rows(2, 80, 8)), undefined, "unequal: not a letterbox");
  assert.equal(letterboxBars(rows(0, 90, 0)), undefined);
  assert.match(src, /objectViewBox: `inset\(\$\{pct\(bars\.top\)\} 0 \$\{pct\(bars\.bottom\)\} 0\)`/);
  assert.match(src, /if \(img\?\.naturalWidth !== L\.width \|\| img\?\.naturalHeight !== L\.height\) return undefined;/, "only The Collector's 600 x 900 case art");
  assert.match(src, /\.core-tile\.core-tile-art,[^{]*\{background:transparent!important;background-image:none!important\}/);
});
