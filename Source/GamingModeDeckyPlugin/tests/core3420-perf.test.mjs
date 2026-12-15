// Eternal Core 3.4.20: X7, X10, X11, X12, X13, X14, X15, X19 (docs/eternal/QUEUE-3.4.15.md). Regexes that read a source
// file never use a bare "\n": CI checks out with CRLF.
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
const focus = loadTs("coreFocus.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const settle = loadTs("coreSettleGuard.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const ach = loadTs("coreAchievements.ts", {}, cache);
const locale = loadTs("coreHomeLocale.ts", {}, cache);
const MAPS = { library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR", GamepadTabbedPage: "_P" },
  footer: { BasicFooter: "_F" }, header: { Header: "_H" }, searchresults: { GamepadSearch: "_G" } };
const css = styles.buildCoreUiCss(MAPS, {}).css.replace(/\/\*[^*]*\*\//g, "");
const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const selectors = rules.flatMap(rule => rule.selector.split(/,(?![^()]*\))/));

// ---- X10, X19: the Library's per-tile cost ----

test("X10: no :has() over the Library's covers or cells (every tile insertion re-ran it while the grid scrolled)", () => {
  const overBoxes = selectors.filter(sel => /:has\([^)]*_B/.test(sel));
  assert.deepEqual(overBoxes, [], "no :has() whose argument is a Library cover");
  assert.ok(!selectors.some(sel => sel.includes("_L") && /\.Focusable:has\(/.test(sel)), "no .Focusable:has() in a Library scope");
});

test("X10, X19: no cover is promoted or filtered at rest; no neighbour dim on any grid", () => {
  const cover = focus.coverFocusCss(".t", [".t.gpfocus"]);
  assert.match(cover, /^\.t\{[^}]*will-change:auto !important/, "nothing promoted at rest");
  assert.match(cover, /\.t\.gpfocus\{[^}]*will-change:transform !important/, "the focused cover alone");
  assert.doesNotMatch(cover, /will-change:transform, filter/);
  assert.equal(focus.CORE_COVER_FOCUS.neighborFilter, undefined);
  assert.deepEqual(plain(focus.CORE_MEDIA_COVER_FOCUS), { liftPx: 6, scale: 1.026 });
  assert.equal(focus.COVER_GRID_ATTRIBUTE, undefined, "the grid mark is gone");
  for (const rule of rules) {
    assert.doesNotMatch(rule.selector, /data-core-cover-grid/);
    if (/_B/.test(rule.selector) && !/gpfocus|focus/.test(rule.selector)) assert.doesNotMatch(rule.body, /filter:brightness\(0\.[0-9]+\)/, `no dim: ${rule.selector.slice(0, 80)}`);
  }
  for (const file of ["coreHome.tsx", "coreHomeScreen.tsx", "coreCollectionPage.tsx", "club/ClubTab.tsx"]) assert.doesNotMatch(source(file), /neighborFilter|CLUB_PICK\.dim\}/, file);
});

test("X10: the edge guard reads Steam's focused element, never the cover list over the document, and marks no grid", () => {
  const edge = source("coreCoverEdge.ts");
  assert.doesNotMatch(edge, /setAttribute\(COVER_GRID_ATTRIBUTE|querySelectorAll\(selector\)/);
  assert.match(edge, /const tile: any = coverOf\(focusedElement\(doc\), selector\(doc\)\);/);
  assert.match(edge, /CORE_COVER_SELECTORS\.filter\(sel => media \|\| sel !== MEDIA_CAPTURE_SELECTOR\)/, "Media's :has() selector only on Media");
  const lib = loadTs("coreCoverEdge.ts", {}, cache);
  const focused = { id: "f" };
  assert.equal(lib.focusedElement({ getElementsByClassName: () => [{ id: "stale" }, focused] }), focused, "the last mark");
  assert.equal(lib.focusedElement({ getElementsByClassName: () => [], activeElement: focused, body: {} }), focused);
});

test("X10: mutations and scrolls are handled once a frame; the stars hold still while a page scrolls; badges are not re-read", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(\(added \|\| removed\) && pending === undefined\)/, "one flush a frame");
  assert.match(ui, /\[\.\.\.surfaces\.values\(\)\]\.some\(surface => !surface\.element\.isConnected \|\| surface\.canvas\.parentElement !== surface\.element\)\) sweep\(\);/, "a sweep only when a surface left");
  assert.match(ui, /if \(frame === undefined\) frame = typeof view\?\.requestAnimationFrame === "function" \? view\.requestAnimationFrame\(run\)/, "the header once a frame");
  // 3.5.6 (item 1): the scroll hold and the press hold in one test (core3506.ts starsHeldByInput).
  assert.match(ui, /if \(starsHeldByInput\(\{ now: deps\.now\(\), scrollAt: lastScrollAt, inputAt: lastInputAt, scrollHoldMs: STAR_SCROLL_HOLD_MS, inputHoldMs: STAR_INPUT_HOLD_MS \}\)\) \{ place\(surface\); moving = true;/);
  const coreUi = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  assert.equal(coreUi.STAR_SCROLL_HOLD_MS, 180);
  const dom = loadTs("coreUiDom.ts", {}, cache);
  let reads = 0;
  const box = { querySelector: () => ({ getAttribute: () => "a.jpg" }), getBoundingClientRect: () => { reads++; return { left: 0, top: 0, width: 100, height: 150, right: 100, bottom: 150 }; }, querySelectorAll: () => [] };
  dom.markCoverBadges([box], 120, 1000);
  dom.markCoverBadges([box], 120, 2000);
  assert.equal(reads, 1, "the same cover is not scanned again within the rescan time");
  dom.markCoverBadges([box], 120, 1000 + dom.COVER_BADGES_RESCAN_MS);
  assert.equal(reads, 2, "rescanned later (a late badge)");
});

// ---- X11: the Library's tiles take Favorites' hover ----

test("X11: a Library cover focused through its wrapper takes the same Kinetic Dock; no static line or cleared filter", () => {
  const wrapped = (selector) => selector.includes(".Focusable:is(.gpfocus,:focus-visible):not(._B._B") && /\) \._B\._B/.test(selector);
  const capsule = rules.filter(rule => wrapped(rule.selector));
  assert.ok(capsule.some(rule => /transform:translate3d\(0, -8px, 0\) scale\(1\.022\)/.test(rule.body)), "the lift and scale");
  assert.ok(rules.some(rule => wrapped(rule.selector) && rule.selector.includes("::before") && /coreCoverSheen/.test(rule.body)), "the sheen");
  const kinetic = focus.coverFocusCss(".x", [".x.gpfocus"]);
  const lift = /\{z-index:20[^}]*\}/.exec(kinetic)[0];
  assert.ok(rules.some(rule => rule.selector.includes("_B") && rule.body === lift.slice(1, -1)), "the same declarations as Favorites' rule");
});

// ---- X12: the settle guard ----

test("X12: directions arm, every other button settles; one layered rule holds every focused thing still until a move", () => {
  assert.equal(settle.settleAction({ kind: "button", button: 10 }), "arm");
  assert.equal(settle.settleAction({ kind: "button", button: 1 }), "settle", "A opens a page");
  assert.equal(settle.settleAction({ kind: "button", button: 6 }), "settle", "R1 switches a tab");
  assert.equal(settle.settleAction({ kind: "key", key: "ArrowLeft" }), "arm");
  assert.equal(settle.settleAction({ kind: "key", key: "Enter" }), "settle");
  assert.equal(settle.settleAction({ kind: "key", key: "a" }), undefined);
  const rule = settle.settleCss([".B"]);
  assert.match(rule, /^@layer core-settle\{html:not\(\[data-core-moved\]\) /, "a layer beats every unlayered !important rule");
  assert.match(rule, /\{transition:none !important;animation:none !important\}\}$/);
  assert.match(rule, /:is\(\.core-tile,\.core-favorite,\.core-ctile,\.core-home-tile,\.B\):is\(\.gpfocuswithin,:focus-within\)/, "a cover holding the focus");
  assert.match(rule, /::before,/); assert.match(rule, /::after\{/);
  assert.doesNotMatch(rule.replaceAll(":is(.core-tile,.core-favorite,.core-ctile,.core-home-tile,.B):is(.gpfocuswithin,:focus-within)", ""), /focus-within|gpfocuswithin/, "a page container holding the focus is not held");
  assert.match(source("index.tsx"), /stopSettle = installSettleGuard\(\{/);
  assert.match(source("coreSettleGuard.ts"), /const onButtonUp = \(\) => \{ if \(armed\(\) && focused\(\) !== before\) move\(\); \};/, "a press that moves nothing arms nothing");
});

test("X12: the guard arms only on a real move and settles on any other button", () => {
  const listeners = {};
  const attrs = new Set();
  const head = { appendChild: () => {} };
  const doc = {
    documentElement: { hasAttribute: name => attrs.has(name), setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name) },
    head, getElementById: () => null, createElement: () => ({}), activeElement: null,
    marks: [{ id: "A" }], getElementsByClassName() { return this.marks; },
    addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: () => {},
  };
  let now = 0;
  const stop = settle.installSettleGuard({ docs: () => [doc], now: () => now, interval: 1e9 });
  const fire = (type, detail) => listeners[type]({ detail });
  fire("vgp_onbuttondown", { button: 10 }); now += 50; fire("vgp_onbuttonup", {});
  assert.equal(attrs.has("data-core-moved"), false, "the focus did not move: still settled");
  fire("vgp_onbuttondown", { button: 10 }); doc.marks = [{ id: "B" }]; now += 50; fire("vgp_onbuttonup", {});
  assert.equal(attrs.has("data-core-moved"), true, "a real move animates");
  fire("vgp_onbuttondown", { button: 1 });
  assert.equal(attrs.has("data-core-moved"), false, "A opened a page: it lands still");
  fire("vgp_onbuttondown", { button: 12 }); now += 1000; listeners.focusin({});
  assert.equal(attrs.has("data-core-moved"), false, "a focus move long after the press is not the user's");
  stop();
});

// ---- X7: the tab row clears the status cluster ----

test("X7: the Library's tab row sits 20 px lower; the grid starts under its real bottom edge", () => {
  assert.equal(styles.LIBRARY_TAB_ROW_DROP_PX, 20);
  assert.equal(styles.LIBRARY_TAB_ROW.padding, "24px 28px 8px");
  const coreUi = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  assert.equal(coreUi.libraryTopPad(10), 10 + 16 + 30, "Steam's padding, the clearance and the strip");
  assert.equal(coreUi.libraryTopPad(10, 120, 40), 80 + 16 + 30, "a row laid over the scroller pushes the grid down");
  assert.equal(coreUi.libraryTopPad(10, 30, 40), 10 + 16 + 30, "a row above the scroller changes nothing");
});

// ---- X15: the focus strip ----

test("X15: one shared strip (the Library now, Search later), inside its page, titled from the focused cover, checked by the tour", () => {
  assert.equal(strip.stripPlace({ left: 10, width: 500, bottom: 88.4 }, { left: 36, width: 1276 }), "top:88px;left:36px;width:1276px");
  assert.match(strip.FOCUS_STRIP_CSS, /\[data-core-focus-strip\]\{position:fixed;z-index:25;/);
  assert.match(strip.FOCUS_STRIP_CSS, /\.core-strip-title\{[^}]*font-size:15px;font-weight:800;/);
  const lib = loadTs("coreLibraryStrip.ts", {}, cache);
  assert.equal(lib.LIBRARY_STRIP.id, "core-library-strip");
  assert.equal(lib.setLibraryStripTitle, strip.setFocusStripTitle, "the title rule is the shared one");
  // Every strip of the document names the focused cover.
  const spans = [{ textContent: "" }, { textContent: "" }];
  const doc = { querySelectorAll: () => spans.map(span => ({ querySelector: () => span })) };
  strip.setFocusStripTitle(doc, { querySelector: () => ({ alt: "Hades" }) }, () => undefined);
  assert.deepEqual(spans.map(span => span.textContent), ["Hades", "Hades"]);
  assert.match(source("coreUi.ts"), /const host = route === "library" && dom\.library && scroller \? \(scroller\.closest\?\.\(dom\.library\) \?\? doc\.querySelector\(dom\.library\)\) : null;/);
  assert.equal(checks.focusStripVerdict({ shown: true, title: "Hades", top: true }).ok, true);
  assert.match(checks.focusStripVerdict({ shown: true, title: "Hades", top: false }).why, /covered/);
  assert.match(checks.focusStripVerdict({ shown: true, title: " ", top: true }).why, /does not name/);
  assert.match(source("coreUiChecks.ts"), /out\.push\(\.\.\.checkFocusStrip\(doc, cover\)\);/);
});

// ---- X13: the hero title ----

test("X13: no clipped shadow box behind the hero title; the same title on the Consoles row; the tour reads the text's box", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /\.core-hero-title-text\{position:absolute;left:-\$\{T\.clipPadPx\}px;bottom:-\$\{T\.clipPadPx\}px;max-width:100%;box-sizing:content-box;padding:\$\{T\.clipPadPx\}px;/);
  assert.doesNotMatch(home, /0 4px 20px rgba\(0,0,0,\.8\)/);
  // The shadow's reach (offset + blur) stays inside the padded clip.
  const reach = Math.max(...[[1, 2], [2, 8]].map(([y, blur]) => y + blur));
  assert.ok(reach <= 12, `${reach} px of shadow inside 12 px of padding`);
  assert.match(home, /\[data-core-home-one="consoles"\] \.core-hero-title\{bottom:calc\(.*\$\{R\.consoleFocusedVh\}vh \+ \$\{T\.gapPx\}px\)\}/);
  assert.match(home, /if \(item\.kind === "console"\) return String\(item\.card\.name/);
  assert.match(source("coreUiChecks.ts"), /'\[data-core-home-one="home"\], \[data-core-home-one="consoles"\]'/);
  assert.match(source("coreUiChecks.ts"), /box = \{ \.\.\.box, bottom: box\.bottom - pad \}/, "the clip's padding is not the text");
});

// ---- X14: the Achievements tab always shows something ----

test("X14: unlocks of any date from more games, else the next achievements to earn; the wording follows", () => {
  const answer = { data: { unachieved: [{ strName: "Hard", flAchieved: 2.1 }, { strName: "Easy", flAchieved: 61.4, strImage: "https://x/e.jpg" }, { strName: "Secret", flAchieved: 90, bHidden: true }] } };
  assert.deepEqual(plain(ach.steamNextUp(answer, { appid: 7, name: "Hades" })), { source: "steam", name: "Easy", game: "Hades", appId: 7, icon: "https://x/e.jpg", rarity: 61.4 });
  assert.equal(ach.steamNextUp({ data: { unachieved: [] } }, { appid: 7, name: "Hades" }), undefined);
  const cache2 = new Map([[1, { appid: 1, unlocked: 3, total: 3 }], [2, { appid: 2, unlocked: 0, total: 9 }], [3, { appid: 3, unlocked: 1, total: 9 }], [4, { appid: 4, unlocked: 2, total: 5 }]]);
  assert.deepEqual(ach.gamesWithUnlocks(cache2, id => ({ 1: 50, 3: 70, 4: 10 })[id] ?? 0, [4]), [3, 1], "finished games count; asked and empty ones do not; newest first");
  const stored = ach.storedModel({ recent: [], closest: [], month: 0, next: [{ name: "Easy", game: "Hades", appId: 7, rarity: 61.4, icon: "javascript:x" }] });
  assert.deepEqual(plain(stored.next), [{ source: "steam", name: "Easy", game: "Hades", appId: 7, rarity: 61.4 }], "re-validated, no unsafe image");
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /if \(all\.length < RECENT_LIMIT\) \{/);
  assert.match(tab, /if \(!all\.length\) \{/);
  assert.match(tab, /<h3>\{next\.length \? text\.nextToEarn : text\.recentUnlocks\}<\/h3>/);
  assert.match(tab, /text\.lastUnlock\.replace\("\{when\}", whenText\(recent\[0\]\.at, now, locale\)\)/, "no \"This month: 0\" over older unlocks");
  for (const language of locale.coreHomeLanguages) {
    const copy = locale.coreHomeCopy(language);
    for (const key of ["nextToEarn", "lastUnlock", "noUnlocksClosest"]) assert.ok(copy[key], `${language}.${key}`);
    assert.match(copy.lastUnlock, /\{when\}/, language);
  }
});
