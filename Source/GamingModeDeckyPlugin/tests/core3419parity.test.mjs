// Eternal Core 3.4.19, W19: game view parity (Gemini's spec work/feedback-3418/W19-game-view-parity-spec.txt with the
// owner's decisions in docs/eternal/QUEUE-3.4.15.md W19). Core's part: the shell on both pages (top bar, tab row, footer,
// Play), Steam's Activity / Community / Mods styling, and the UI Tour's parity and plumbing probes.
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
const tour = loadTs("coreUiTour.ts", {}, cache);
const view = loadTs("coreGameView.ts", {}, cache);
const ui = loadTs("coreUi.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCssSource(maps, {}).css;

const GAME = { appdetails: { AppDetailsContainer: "_ADC", ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", PlaySection: "_PS", AppButtons: "_AB" },
  actionbutton: { PlayButton: "_PB", PlayButtonContainer: "_PBC", Green: "_G" }, playsection: { StatusAndStats: "_SS" },
  appview: { ScrollContainer: "_SC" }, footer: { BasicFooter: "_BF" }, header: { Header: "_H" },
  tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" } };

// ---- 1. The shared shell ----

test("W19 1: the top bar shows on every tab of a game page, Steam's or a ROM's, however far it is scrolled", () => {
  // Tour 3.4.18, 26-30: a ROM page's screen two lies a whole screen down, past the line where the bar hides.
  assert.equal(styles.headerHidden(900, 758, 56, false), true, "other pages still hide it past screen one");
  assert.equal(styles.headerHiddenOnPage("game", 900, 758, 56, false), false);
  assert.equal(styles.headerHiddenOnPage("game", 4000, 758, 56, true), false, "never, even deep in Community");
  assert.equal(styles.headerHiddenOnPage("library", 900, 758, 56, false), true);
  assert.equal(styles.headerHiddenOnPage(null, 900, 758, 56, false), true);
  assert.match(source("coreUi.ts"), /page = doc\.documentElement\.getAttribute\("data-core-page"\);[^\r\n]*(\r?\n[^\r\n]*){2}\r?\n\s+hidden = headerHiddenOnPage\(page,/);
});

test("W19 1: no L1 / R1 on either game tab row; one sticky row on an opaque black backing at the same offset", () => {
  const game = part(sheet(GAME), "game-screen-two");
  assert.doesNotMatch(game, /content:"L1"|content:"R1"/, "Steam's row: no keys");
  const B = styles.GAME_TAB_ROW_BACKING;
  assert.equal(styles.GAME_TAB_ROW_TOP_PX, ui.GAME_VIEW_TOP_INSET, "the row sticks where the reveal scroll rests it");
  assert.match(game, /\._ADC\._ADC \._TR\._TR\{position:sticky !important;top:40px !important;z-index:6 !important;background-color:#000000 !important;background-image:none !important;box-shadow:0 -40px 0 0 #000000 !important\}/);
  assert.equal(B["box-shadow"], "0 -40px 0 0 #000000", "a solid copy, no blur: the band above the row is black too");
  const rom = part(sheet(GAME), "rom-screen-two");
  assert.match(rom, /\.romm-game-view \.romm-tab-bar::before,html\[data-core-ui\] \.romm-game-view \.romm-tab-bar::after\{content:none !important;display:none !important\}/, "the ROM row: no keys");
  assert.match(rom, /\.romm-game-view \.romm-tab-bar\{background-color:#000000 !important;box-shadow:0 -40px 0 0 #000000 !important;position:relative !important;z-index:6 !important\}/);
  // One 28 x 3 crimson line, no plate (W5 / W8 stand): the open tab's marker only.
  assert.match(rom, /\.romm-tab\.romm-tab\.romm-tab-active\{background-color:transparent !important;color:#FFFFFF !important;background-image:radial-gradient/);
  assert.match(rom, /\.romm-tab\.romm-tab:is\(\.gpfocus,:focus-visible\):not\(\.romm-tab-active\)\{background-color:transparent !important;background-image:none/);
  assert.match(part(sheet({ ...GAME, library: { GamepadLibrary: "_L" } }), "game-palette"), /:not\(\._T\._T\):not\(\._T\._T \*\)/, "no grey pill from the palette on Community or Mods");
});

// ---- 2. The footer ----

test("W19 2: the footer's dark fade sits behind the footer row only, on game pages (V11's band does not come back)", () => {
  assert.equal(styles.GAME_FOOTER_FADE, "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.92) 45%, #000 100%)");
  const fade = part(sheet(GAME), "game-footer-fade");
  assert.match(fade, /body:is\(\[data-core-page="game"\] \*\) \._BF\._BF,[^{]*\{isolation:isolate !important\}/);
  assert.match(fade, /\._BF\._BF::before(,[^{]*)?\{content:"" !important;display:block !important;position:absolute !important;left:0 !important;right:0 !important;top:0 !important;bottom:0 !important;height:auto !important;z-index:-1 !important/,
    "inside the footer's own box: top 0, bottom 0, never above it");
  assert.match(fade, /background-image:linear-gradient\(180deg, transparent 0%, rgba\(0,0,0,0\.92\) 45%, #000 100%\) !important/);
  assert.doesNotMatch(fade, /calc\(100% \+/, "never taller than the footer (3.4.18 V11)");
  // The content clip and the scroller's clearance stand (3.4.18 V11, 3.4.19 W8).
  assert.match(part(sheet(GAME), "game-footer-clear"), /clip-path:inset\(0 0 41px 0\)/);
});

// ---- 3. The play bar ----

test("W19 3: Play / Install is 126 x 42 with 4 px corners on both pages, gunmetal #23282E at rest, flat crimson focused, a 28 x 2.5 white line", () => {
  const B = styles.CORE_PLAY_BUTTON;
  assert.deepEqual([B.widthPx, B.heightPx, B.radiusPx, B.rest, B.focus, B.line.lengthPx, B.line.heightPx, B.line.bottomPx, B.line.color], [126, 42, 4, "#23282E", "#E0314A", 28, 2.5, 4, "#FFFFFF"]);
  const css = part(sheet(GAME), "game-play-parity");
  for (const target of ["\\._PB\\._PB", "\\.romm-game-view :is\\(\\.romm-native-play,\\.romm-btn-play,\\.romm-native-install,\\.romm-btn-download-idle\\)"])
    assert.match(css, new RegExp(`${target}[^{]*\\{width:126px !important;min-width:126px !important;max-width:126px !important;height:42px !important;min-height:42px !important;max-height:42px !important;`), target);
  assert.match(css, /border-radius:4px !important;background-color:#23282E !important;background-image:none !important;color:#FFFFFF !important;box-shadow:none !important;outline:none !important;border:0 !important;filter:none !important;opacity:1 !important;mix-blend-mode:normal !important/);
  // Focused: flat crimson and the short white line (2.5 px tall: caps of 1.25 px, 4 px up), no ring, no lift, no gradient.
  assert.match(css, /:is\(\.gpfocus,:focus-visible,:focus\)\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.75px\) calc\(100% - 5\.25px\), #FFFFFF 1\.25px, transparent 1\.35px\)[^}]*background-size:100% 100%, 100% 100%, 25\.5px 2\.5px !important;background-position:0 0, 0 0, 50% calc\(100% - 4px\)[^}]*box-shadow:none !important[^}]*transform:none !important/);
  // Steam's pink tint: nothing from the button up to the play section filters, fades or blends it.
  assert.match(css, /\._AR\._AR,[^{]*\._AP\._AP,[^{]*\._PBC\._PBC,[^{]*\._PS\._PS\{filter:none !important;opacity:1 !important;mix-blend-mode:normal !important;backdrop-filter:none !important\}/);
  // The rule comes after every earlier game rule, so it decides at equal specificity.
  const all = sheet(GAME);
  for (const id of ["game-actions", "game-page-348", "game-playbar", "rom-screen-two"]) assert.ok(all.indexOf(`/* ${id} */`) < all.indexOf("/* game-play-parity */"), id);
});

test("W19 3: the contract tells The Collector the same Play, the three stats with their icons, the three icons (no cloud)", () => {
  const L = plain(view.CORE_PLAYBAR_LAYOUT);
  assert.deepEqual([L.play.minWidthPx, L.play.maxWidthPx, L.play.heightPx, L.play.radiusPx, L.play.background, L.play.focusBackground], [126, 126, 42, 4, "#23282E", "#E0314A"]);
  assert.deepEqual(L.play.focusLine, { widthPx: 28, heightPx: 2.5, bottomPx: 4, color: "#FFFFFF" });
  assert.deepEqual(L.stats.items, ["lastPlayed", "playtime", "achievements"]);
  assert.deepEqual(L.stats.icons, { lastPlayed: "calendar", playtime: "clock", achievements: "trophy" });
  assert.deepEqual(L.icons.order, ["favorite", "controller", "settings"]);
  assert.deepEqual(plain(view.CORE_PLAY_BAR), { playMinWidth: 126, playMaxWidth: 126, playHeight: 42, statSeparator: "\u00B7", iconsAtEnd: true });
  const P = plain(view.CORE_GAME_PARITY);
  assert.equal(P.topBar, "always");
  assert.equal(P.tabs.keys, false);
  assert.equal(P.tabs.topInsetPx, styles.GAME_TAB_ROW_TOP_PX);
  assert.equal(P.heading.case, "title");
  assert.equal(P.footer.fade, styles.GAME_FOOTER_FADE);
  assert.deepEqual(P.plumbing, [...checks.PLUMBING_WORDS], "the tour's probe and the contract name the same words");
  assert.match(source("coreGamePage.tsx"), /parity: CORE_GAME_PARITY,/);
});

// ---- 4. Steam's Activity, Community and Mods ----

test("W19 4: Activity rows keep a gutter for the bar; Forge's tab and its boxes are no box (Forge 1.22.4 classes)", () => {
  const maps = { ...GAME, appsection: { AppDetailsSectionContainer: "_SEC" } };
  const css = part(sheet(maps), "game-page-348");
  assert.match(css, /\._SEC\._SEC \.Panel\.Focusable:not\(:has\(\.Focusable\)\):not\(\[class\*="forge-"\]\):not\(\[class\*="core-"\]\):not\(\[class\*="romm-"\]\)\{padding-left:16px !important;box-sizing:border-box !important\}/);
  assert.match(css, /\._SEC\._SEC \.Panel\.Focusable\{border-color:transparent !important;outline:none !important;box-shadow:none !important\}/, "no row outlines");
  for (const cls of [".forge-pane", ".forge-tabpane", ".forge-mods"]) assert.ok(styles.FORGE_BOXES.includes(cls), cls);
  // Forge 1.22.4's section (a kicker over its rows) is matched by the section pattern; its rows are Forge's own.
  assert.match(styles.FORGE_BOXES, /\[class\*="forge-"\]\[class\*="section"\]/);
  assert.doesNotMatch(styles.FORGE_BOXES, /navrow|forge-row|forge-btn|forge-title|forge-kicker/, "Forge draws its rows' focus itself");
  assert.match(css, /\.forge-tabpane,\.forge-mods,[^{]*\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;border:0 !important;outline:none !important\}/);
});

// ---- The UI Tour's probes ----

test("W19 tour: the plumbing probe names what a main game tab must not show; the tour fails the page on it", () => {
  assert.deepEqual(checks.plumbingIn("EMULATOR PCSX2 · Synced with RomM · Soulcalibur III.chd · C:\\Emulation\\saves · 0A1B.pnach · No mods installed by Forge yet"),
    ["PCSX2", "RomM", "Forge", ".chd", ".pnach", "C:\\"]);
  assert.deepEqual(checks.plumbingIn("Automatic Cloud Sync · Synced 1 hour ago · Up to date"), []);
  assert.deepEqual(checks.plumbingIn("romm-core-page Forgery"), [], "words, not class names or parts of words");
  const snapshot = JSON.stringify({ checks: { verdict: { plumbing: "shows PCSX2 (div.romm-game-view)", tabMarkers: "ok" } } });
  assert.equal(tour.checksFailure(snapshot), "checks: plumbing: shows PCSX2 (div.romm-game-view)");
  assert.equal(tour.checksFailure(JSON.stringify({ checks: { verdict: { plumbing: "ok", stars: "no stars" } } })), null, "other checks stay warnings");
  assert.match(source("coreUiTour.ts"), /if \(!failure\) failure = checksFailure\(snapshot\);/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checkFooterClear\(doc\), \.\.\.checkPlumbing\(doc, dom\.steamContainer\),/);
});

test("W19 tour: the parity step compares the top bar, the tab row's offset and Play's box between the two pages", () => {
  const steam = [{ rom: false, topBar: true, play: { left: 38, top: 680, width: 126, height: 42 }, key: "game-steam" },
    { rom: false, topBar: true, tabRowTop: 40, key: "game-steam-activity" }, { rom: false, topBar: true, tabRowTop: 40, key: "game-steam-mods" }];
  const rom = [{ rom: true, topBar: true, play: { left: 38, top: 680, width: 126, height: 42 }, key: "game-rom" },
    { rom: true, topBar: true, tabRowTop: 41, key: "game-rom-activity" }];
  assert.deepEqual(plain(tour.gameParity(steam, rom)), { ok: true, failures: [], missing: [] });
  // Tour 3.4.18: no top bar on the ROM tabs, Steam's Play 140 x 48 against a ROM's of another size.
  const before = tour.gameParity(
    [{ rom: false, topBar: true, play: { left: 38, top: 671, width: 140, height: 48 }, key: "game-steam" }, { rom: false, topBar: true, tabRowTop: 40, key: "game-steam-activity" }],
    [{ rom: true, topBar: true, play: { left: 38, top: 662, width: 140, height: 48 }, key: "game-rom" }, { rom: true, topBar: false, tabRowTop: 52, key: "game-rom-activity" }]);
  assert.equal(before.ok, false);
  assert.ok(before.failures.some(line => /top bar missing on ROM game-rom-activity/.test(line)));
  assert.ok(before.failures.some(line => /tab row at 40 px on Steam, 52 px on the ROM page/.test(line)));
  assert.ok(before.failures.some(line => /Steam Play is 140x48, not 126x42/.test(line)));
  assert.ok(before.failures.some(line => /^Play 140x48 at 38,671 on Steam, 140x48 at 38,662/.test(line)));
  // Nothing measured: no failure, the step says so.
  assert.deepEqual(plain(tour.parityOutcome([], [])), { failure: null, warning: "parity: not measured: tab row (Steam: not read, ROM: not read), Play (Steam: not read, ROM: not read)" });
  assert.match(tour.parityOutcome(before.ok ? [] : [{ rom: false, topBar: false, tabRowTop: 40, key: "x" }], [{ rom: true, topBar: true, tabRowTop: 40 }]).failure, /^parity: top bar missing on Steam x/);
  assert.equal(tour.gameGeometryOf(JSON.stringify({ checks: { game: { rom: true, topBar: true, tabRowTop: 40 } } }), "game-rom-mods").key, "game-rom-mods");
  const engine = source("coreUiTour.ts");
  assert.match(engine, /if \(steamGame && romGame && !deps\.cancelled\(\) && await begin\("game-parity", GAME_PARITY_TITLE\)\) \{\r?\n\s+const outcome = parityOutcome\(gameShots\.steam, gameShots\.rom\);/);
  // 3.4.21 (Y10): every document is read; the one that shows the page wins.
  assert.match(source("coreUiSnapshot.ts"), /const found = gameGeometry\(doc, shell\); if \(found\) games\.push\(found\);/);
});
