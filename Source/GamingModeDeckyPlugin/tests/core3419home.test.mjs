// Eternal Core 3.4.19, W20 / W20b: Home polish (Gemini's spec work/feedback-3418/W20-home-polish-spec.txt, locked by the
// owner: "all Home Mark IV polish settings ON, hero title only, no metadata line"; W20b: no L1 / R1 on Home's rows).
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
const focus = loadTs("coreFocus.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");

test("W20 1: Home's screen one names the focused Recent game above the shelf (title only, Gemini's type, 200 ms crossfade)", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /export const HOME_HERO_TITLE = \{ gapPx: 18, fadeMs: 200, font: "clamp\(24px,3vw,38px\)", weight: 900, letterSpacing: "-0\.02em", lineHeight: 1\.02, color: "#F5F7FA",/);
  // 3.4.20 (X13): a tighter shadow inside a padded clip box; both pages show the focused item's title.
  assert.match(home, /shadow: "0 1px 2px rgba\(0,0,0,\.9\), 0 2px 8px rgba\(0,0,0,\.65\)", clipPadPx: 12 \} as const;/);
  assert.match(home, /<HeroTitle title=\{rowItemTitle\(items\[index\]\)\} \/>/, "the focused item (not the rested one)");
  // 3.4.26 (AN1): a first title (none before it) shows at once ("core-title-still"); a change still crossfades.
  assert.match(home, /className=\{`core-hero-title-text \$\{layer\.id === next\.current \? \(layer\.still \? "core-title-still" : "core-title-in"\) : "core-title-out"\}`\}/, "the new title fades in while the old one fades out");
  assert.match(home, /\.core-hero-title-text\.core-title-in\{animation:core-title-in \$\{T\.fadeMs\}ms ease-out both\}/);
  assert.doesNotMatch(home, /core-hero-meta|core-hero-sub/, "no metadata line");
  assert.match(home, /html\[\$\{CORE_HOME_ONE_OFF_ATTRIBUTE\}\] \[data-core-home-one\] \.core-hero-title\{opacity:0!important\}/, "gone with the shelf on screen two");
  assert.match(home, /bottom:calc\(\$\{HOME_ROW_BOTTOM_CSS\} \+ \$\{R\.liftPx \+ 2 \* HOME_RING_PX \+ 4\}px \+ \$\{R\.gameFocusedVh\}vh \+ \$\{T\.gapPx\}px\)/, "18 px above the covers");
});

test("W20 1: the hero scrims (approved gradients, hero art only) and the shelf's Kinetic Dock origin at 50% 86%", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /"linear-gradient\(180deg, rgba\(0,0,0,\.52\) 0%, rgba\(0,0,0,\.06\) 24%, rgba\(0,0,0,\.04\) 46%, rgba\(0,0,0,\.84\) 76%, rgba\(0,0,0,\.98\) 100%\)",/);
  assert.match(home, /"linear-gradient\(90deg, rgba\(0,0,0,\.52\) 0%, rgba\(0,0,0,0\) 48%\)"\] as const;/);
  assert.match(home, /\.core-screen-fade\{[^\r\n]*background:\$\{HOME_HERO_SCRIMS\.join\(","\)\}\}/, "on the hero's tint layer only");
  assert.equal(focus.SHELF_ORIGIN_Y_PCT, 86);
  const css = focus.shelfOriginCss(".r .t");
  assert.match(css, /^\.r \.t\{transform-origin:50% 86% !important\}/);
  assert.match(css, /\.r \.t\[data-core-edge~="bottom"\]\{transform-origin:50% 86% !important\}/);
  assert.match(css, /\.r \.t\[data-core-edge~="bottom"\]\[data-core-edge~="left"\]\{transform-origin:24% 86% !important\}/);
  assert.match(home, /\$\{coverFocusCss\("\.core-row \.core-tile"[^\r\n]*\r?\n[^\r\n]*\r?\n\$\{shelfOriginCss\("\.core-row \.core-tile"\)\}/, "after the shared rule, so it decides");
});

test("W20 2: the top bar stays on Home's screen two; no L1 / R1 on Home's rows, hidden in place (no jump)", () => {
  assert.equal(styles.headerHiddenOnPage("home", 1200, 758, 56, false), false);
  assert.match(source("coreUi.ts"), /if \(!page && doc\.querySelector\("\[data-core-home-one\]"\)\) page = "home";/);
  const maps = { header: { Header: "_H" }, gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_TP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S", TabHeaderRowWrapper: "_W" } };
  const css = part(styles.buildCoreUiCss(maps, {}).css, "home-tabs");
  // 3.4.19 (W23): one shared rule, no row draws keys (Home's and the Consoles page's alike), so nothing moves between them.
  assert.equal(styles.TAB_ROW_KEYS, false);
  assert.doesNotMatch(css, /content:"L1"|content:"R1"/);
  assert.match(css, /::before,[^{]*::after\{content:none !important;display:none !important\}/);
  assert.match(source("coreUi.ts"), /root\.setAttribute\(CORE_HOME_PAGE_ATTRIBUTE, one\)/);
  assert.match(source("coreHomeScreen.tsx"), /\r?\n\.core-pages \.core-key\{display:none\}\r?\n/, "nor on the Home / Consoles switcher (W23)");
});

test("W20 2: Closest to 100% cards without slabs; Add app as a dashed 4:3 slot", () => {
  const ach = source("CoreAchievementsTab.tsx");
  assert.match(ach, /export const CORE_ACH_CLOSEST = \{ coverRadiusPx: 6, hairlinePx: 3, hairline: "#E0314A", track: "rgba\(255,255,255,\.14\)", gapPx: 10 \} as const;/);
  assert.match(ach, /\.core-ach-card,\.core-ach-card\.gpfocus,\.core-ach-card:focus-visible\{height:auto;background:transparent !important;background-image:none !important;box-shadow:none !important/);
  assert.match(ach, /\.core-ach-card \.core-ach-art\{height:auto;aspect-ratio:1\/1;border-radius:\$\{K\.coverRadiusPx\}px/);
  assert.match(ach, /\.core-ach-card \.core-ach-track\{margin-top:8px;height:\$\{K\.hairlinePx\}px;background:\$\{K\.track\} !important\}/);
  assert.doesNotMatch(ach, /\.core-ach-card\.gpfocus \.core-ach-track,[^{]*\{background:#1A1D21/, "no slab-coloured track on focus");
  const apps = source("coreApps.tsx");
  assert.match(apps, /export const APPS_ADD_SLOT = \{ aspect: "4\/3", fill: CORE_SLOT_FILL, edge: coreAlpha\(CORE\.white, 0\.16\), radiusPx: 8, liftPx: 4 \} as const;/);
  assert.match(apps, /\.core-app-tile\[data-core-app-id="add"\]\{height:auto;aspect-ratio:\$\{APPS_ADD_SLOT\.aspect\};[^\r\n]*border:1px dashed \$\{APPS_ADD_SLOT\.edge\};/);
  assert.match(apps, /\.core-app-tile\[data-core-app-id="add"\]:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\};transform:translateY\(-\$\{APPS_ADD_SLOT\.liftPx\}px\)!important/);
  assert.equal(loadTs("corePalette.ts", {}, new Map()).CORE_SLOT_FILL, "#181D24");
});

test("W20 tour: hero title, the top bar on screen two, and Home's tab row holding still are checked", () => {
  assert.equal(plain(checks.heroTitleVerdict({ text: "Persona 3 Reload", bottom: 400 }, 420)).ok, true);
  assert.equal(checks.heroTitleVerdict(undefined, 420).why, "no title above the shelf for the focused game");
  assert.match(checks.heroTitleVerdict({ text: "X", bottom: 440 }, 420).why, /runs 20 px into the shelf/);
  assert.deepEqual([...tour.FAILING_CHECKS], ["plumbing", "heroTitle", "homeTopBar"]);
  const still = [{ page: "home", top: 60, tabs: [400, 520, 680], key: "home-favorites" }, { page: "home", top: 60, tabs: [400, 520, 680], key: "home-achievements" },
    { page: "consoles", top: 60, tabs: [380, 520], key: "consoles-recents" }];
  assert.deepEqual(plain(tour.homeRowStability(still)), { ok: true, failures: [], measured: 3 });
  const jump = tour.homeRowStability([still[0], { page: "home", top: 60, tabs: [388, 508, 668], key: "home-apps" }]);
  assert.equal(jump.ok, false);
  assert.match(jump.failures[0], /^home: the tab row on home-apps sits at 60 px, tabs at 388\/508\/668; on home-favorites 60 px, 400\/520\/680$/);
  assert.equal(tour.isHomeTabCapture("home-favorites"), true);
  assert.equal(tour.isHomeTabCapture("home-favorites-2"), false, "a walk's later screenful scrolls the row away");
  assert.equal(tour.isHomeTabCapture("home-consoles"), false);
  assert.equal(tour.isHomeTabCapture("home"), false);
  const engine = source("coreUiTour.ts");
  assert.match(engine, /if \(homeShots\.length > 1 && !deps\.cancelled\(\) && await begin\("home-tab-row", HOME_ROW_TITLE\)\) \{/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checkHeroTitle\(doc\), \.\.\.checkHomeTopBar\(doc, dom\.header\),/);
  assert.match(source("coreUiSnapshot.ts"), /homeRow = homeRowGeometry\(doc, dom\);/);
});

// ---- W23: Consoles and Club (Gemini's spec work/feedback-3418/W23-consoles-club-spec.txt, locked by the owner) ----

test("W23: the top bar on Recents and Club; no tab row draws L1 / R1, one shared rule; the switcher's keys hidden", () => {
  assert.equal(styles.headerHiddenOnPage("home", 1500, 758, 56, true), false, "the Consoles page is Home's screen one too");
  assert.equal(styles.TAB_ROW_KEYS, false);
  const src = source("coreUiStyles.ts");
  assert.equal((src.match(/tabRowExtrasCss\([^)]*\)/g) ?? []).filter(call => !call.startsWith("tabRowExtrasCss(scopes: string[]")).every(call => /^tabRowExtrasCss\((scopes|\[box\]|\[scope\]), t\)$/.test(call)), true, "every row calls the one rule");
  assert.doesNotMatch(src, /homeKeysHiddenCss|homeKeysReveal\(t\(/);
  assert.match(source("coreHomeScreen.tsx"), /\r?\n\.core-pages \.core-key\{display:none\}\r?\n/);
});

test("W23: Recents shows the focused game's title above its shelf (Home's title, title only, 24 px) on the shared Kinetic Dock", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /export const HOME_RECENTS_TITLE_PX = 24;/);
  // 3.4.23 (AA2): the title sits in Recents' head, beside the context label.
  assert.match(home, /\{games\.length \? <div className="core-recents-head" data-core-recents-head="">\r?\n\s*<HeroTitle title=\{title\} \/>/);
  assert.match(home, /onFocus=\{\(\) => setFocusedGame\(game\.appid\)\}/);
  assert.match(home, /\.core-two \.core-hero-title\{position:relative;left:auto;right:auto;bottom:auto;/);
  assert.match(home, /\$\{coverFocusCss\("\.core-two \.core-two-row \.core-tile"/, "the shared rule on the shelf");
});

test("W23: Club's picks on the Starfield (no slab, no chip), lift, dim and bar; the columns unboxed under a hairline", () => {
  const club = source("club/ClubTab.tsx");
  assert.match(club, /export const CLUB_PICK = \{ artRatio: "16\/10", radiusPx: 6, shadow: "0 12px 24px rgba\(0,0,0,\.65\)", liftPx: 6, ms: 200, ease: "cubic-bezier\(\.2,1\.15,\.35,1\)",/);
  assert.match(club, /\.ph-club-card,\.ph-club-card\.gpfocus,\.ph-club-card:focus-visible\{min-height:0;height:auto;background:transparent!important;background-image:none!important;box-shadow:none!important/);
  assert.match(club, /\.ph-club-card\.gpfocus \.ph-club-art,\.ph-club-card:focus-visible \.ph-club-art\{transform:translateY\(-\$\{CLUB_PICK\.liftPx\}px\)\}/);
  assert.doesNotMatch(club, /\.ph-club-card:not\(\.gpfocus\):not\(:focus-visible\) \.ph-club-art\{filter/, "3.4.20 (X19): no neighbour dim");
  assert.match(club, /\.ph-club-card \.ph-club-chip,[^{]*\{display:block;height:auto;padding:0;margin-top:4px;border-radius:0;background:transparent;/, "a plain status line, no bordered pill");
  assert.match(club, /<div className="ph-club-meta">\{meta\}\{meta \? " · " : ""\}<span className=\{left\.soon \? "soon" : undefined\}>\{left\.text\}<\/span>\{beaten \? ` · \$\{beaten\}` : ""\}<\/div>/, "one meta line");
  assert.match(club, /\.ph-club-boxes\{border-top:1px solid \$\{CLUB_COLUMNS\.hairline\};padding-top:\$\{CLUB_COLUMNS\.padTopPx\}px;gap:\$\{CLUB_COLUMNS\.gapPx\}px\}/);
  assert.match(club, /\.ph-club-box h3\{font-size:\$\{CLUB_COLUMNS\.headingPx\}px;letter-spacing:\$\{CLUB_COLUMNS\.headingTracking\};text-transform:uppercase/);
  assert.match(club, /\.ph-club-name input\{background:\$\{CLUB_COLUMNS\.fieldFill\}!important;border:1px solid \$\{CLUB_COLUMNS\.fieldEdge\}!important\}/, "only the name field keeps a fill");
  assert.match(club, /\$\{corePrimaryCss\("\.ph-club-name \.DialogButton", \[/, "Save is a primary button");
});
