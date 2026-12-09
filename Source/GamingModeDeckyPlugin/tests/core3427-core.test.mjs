// Eternal Core 3.4.27 (agent m4/3427-core): queue AS1, AS2, AS3 + AV7, AS5, AS7, AS8, AS12, AV6, AV8, each against the
// 3.4.26 tour (ui-tour-3.4.26-20261209-020347: 01-home, 04-home-apps, 17-library-retro, 23-game-steam, 31-game-rom,
// 40-downloads json and jpgs). Regexes over source files never use a bare "\n" (CI checks out with CRLF): sources are
// normalised first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const core = loadTs("core3427Core.ts", {}, new Map());
const learned = loadTs("coreLearnedClasses.ts", {}, new Map());
const keeper = loadTs("coreLibraryKeeper.ts", {}, new Map());
const motion = loadTs("coreMotion3425.ts", {}, new Map());
const dl = loadTs("coreDownloads.ts", {}, new Map());
const reactStub = { createElement: () => null, Fragment: "f", useEffect() {}, useLayoutEffect() {}, useRef: () => ({}), useState: (v) => [v, () => {}], useCallback: (f) => f };
const apps = loadTs("coreApps.tsx", { "./decky": { DFL: {}, SP_REACT: reactStub }, "react-icons/fi": {} }, new Map());

const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const liveMaps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key, i) => [key, `_h${map.length}${i}x${key.length}`]))]));
const withMaps = { ...liveMaps, header: { Header: "_Hd" }, library: { GamepadLibrary: "_Lib" }, portrait: { LibraryItemBox: "_Box" },
  appdetails: { ...(liveMaps.appdetails ?? {}), ActionRow: "_AR", ActionButtonAndStatusPanel: "_P" }, actionbutton: { PlayButton: "_PB" } };
const sheet = styles.buildCoreUiCssSource(withMaps, {});
const part = (id) => { const css = sheet.css; const at = css.indexOf(`/* ${id} */`); assert.ok(at >= 0, `${id} applied`); const next = css.indexOf("/* ", at + 5); return css.slice(at, next < 0 ? undefined : next); };
const SHORTCUT = 1073741824;

// ---- AS1: the avatar ring's state rules ----

test("AS1 (01-home.json: html[data-core-dl], arc computed display none): every state rule reads <html> through :is(), never :where()", () => {
  const css = part("avatar-ring");
  assert.doesNotMatch(css, /:where\(\[data-core-(dl|dl-icon|dl-paused|listening|battery-low)\] \._/, "3.4.3 to 3.4.26 form: the state inside :where() before the avatar");
  assert.match(css, /\.avatarHolder:is\(\[data-core-dl\] \*\) \[data-core-avatar-arc\]\{display:block !important\}/);
  assert.match(css, /\.avatarHolder:is\(\[data-core-dl-icon\] \*\)::after\{opacity:1 !important;transform:none !important\}/);
  assert.match(css, /\.avatarHolder:is\(\[data-core-dl-paused\] \*\) \[data-core-avatar-arc\] circle\{stroke:/);
  assert.match(css, /\.avatarHolder:is\(\[data-core-listening\] \*\)\{border-color:#E0314A !important\}/);
  assert.match(css, /\.avatarHolder:is\(\[data-core-battery-low\] \*\)::before\{display:block !important\}/);
  assert.equal(core.avatarStateSelector3427("html[data-core-ui]", "data-core-dl", "._H .avatarHolder", " [data-core-avatar-arc]"), "html[data-core-ui] ._H .avatarHolder:is([data-core-dl] *) [data-core-avatar-arc]");
});

test("AS1: in a real cascade the arc shows while <html> has data-core-dl, and hides without it", () => {
  const css = part("avatar-ring").replace(/^\/\* avatar-ring \*\//, "");
  const dom = new JSDOM(`<!doctype html><html data-core-ui="1"><head><style>${css}</style></head><body><div class="_Hd"><div class="avatarHolder"><svg data-core-avatar-arc="1"></svg></div></div></body></html>`);
  const { document, getComputedStyle } = dom.window;
  const arc = document.querySelector("[data-core-avatar-arc]");
  assert.equal(getComputedStyle(arc).display, "none");
  document.documentElement.setAttribute("data-core-dl", "1");
  assert.equal(getComputedStyle(arc).display, "block");
  assert.deepEqual(plain(core.avatarArcVerdict3427({ downloading: true, arcDisplay: "none" }))[0].ok, false);
  assert.deepEqual(plain(core.avatarArcVerdict3427({ downloading: true, arcDisplay: "block" })), [{ id: "avatarArc", ok: true }]);
  assert.deepEqual(plain(core.avatarArcVerdict3427({ downloading: false, arcDisplay: "none" })), []);
});

// ---- AS2: Play's background image ----

test("AS2 (23-game-steam.json Play at 38,664 and 31-game-rom.json's: both radial+linear = Core's line): none at rest, Core's line alone focused", () => {
  const css = part("game-play-image-3427");
  assert.match(css, /\._PB\._PB:not\(#core-ui-boost\):not\(\.romm-native-play,\.romm-btn-play,\.romm-native-install,\.romm-btn-download-idle\):not\(\.romm-game-view \*\)(:not\(#core-ui-boost\)){3}[^{]*\{background-image:none !important;background-blend-mode:normal !important\}/);
  assert.match(css, /:is\(\.gpfocus,:focus-visible,:focus\)\{background-image:radial-gradient\(circle at calc\(50% - [\d.]+px\)[^;]*#FFFFFF[^;]*!important;[^}]*background-color:#E0314A !important;background-blend-mode:normal !important\}/);
  const line = "radial-gradient(circle at calc(50% - 12.75px) calc(100% - 5.25px), rgb(255, 255, 255) 1.25px, transparent 1.35px), radial-gradient(circle at calc(50% + 12.75px) calc(100% - 5.25px), rgb(255, 255, 255) 1.25px, transparent 1.35px), linear-gradient(rgb(255, 255, 255), rgb(255, 255, 255))";
  assert.equal(core.playImageVerdict3427({ focused: true, image: line })[0].ok, true);
  assert.equal(core.playImageVerdict3427({ focused: true, image: `${line}, url("glow.png")` })[0].ok, false);
  assert.equal(core.playImageVerdict3427({ focused: true, image: `radial-gradient(circle, red, blue), ${line}` })[0].ok, false);
  assert.equal(core.playImageVerdict3427({ focused: false, image: "none" })[0].ok, true);
  assert.equal(core.playImageVerdict3427({ focused: false, image: "linear-gradient(rgb(0,0,0), rgb(1,1,1))" })[0].ok, false);
  // playColour now fails a focused Play that carries any other image.
  const page = (image) => {
    const button = { classList: { contains: (name) => name === "gpfocus" }, matches: () => true, tagName: "DIV", className: "play" };
    return { documentElement: { getAttribute: () => "game" }, querySelector: () => null, querySelectorAll: () => [button],
      defaultView: { getComputedStyle: (_e, pseudo) => pseudo ? { content: "none" } : { backgroundColor: "rgb(224, 49, 74)", backgroundImage: image, filter: "none", opacity: "1" } } };
  };
  assert.equal(checks.checkPlayColour(page(line), "._PB")[0].ok, true);
  assert.equal(checks.checkPlayColour(page(`${line}, url("x.png")`), "._PB")[0].ok, false);
});

// ---- AS3 + AV7: Home > Apps ----

test("AS3/AV7 (04-home-apps.jpg): servers, SDKs, mod tools, editors, benchmarks, games and ROMs are no apps; software and user apps are", () => {
  const facts = { 2001: { exe: "C:\\Users\\M2lJa\\homebrew\\plugins\\eternal-collector\\bin\\rom-launcher.exe", args: "" },
    2002: { exe: "C:\\Program Files\\Stremio\\stremio.exe", args: "" }, 2003: { exe: "C:\\x\\eternal-collector\\bin\\something.exe", args: "" },
    2004: { exe: "C:\\Users\\M2lJa\\AppData\\Local\\Programs\\Eternal\\Core\\Playhub.GameSession.exe", args: "--game x" }, 2005: { exe: "C:\\Claude\\claude.exe", args: "" } };
  const list = [
    { appid: 2001, app_type: SHORTCUT, display_name: "Super Metroid" }, { appid: 2002, app_type: SHORTCUT, display_name: "Stremio" },
    { appid: 2003, app_type: SHORTCUT, display_name: "Chrono Trigger" }, { appid: 2004, app_type: SHORTCUT, display_name: "Fortnite" },
    { appid: 2005, app_type: SHORTCUT, display_name: "Claude AI" }, { appid: 2006, app_type: SHORTCUT, display_name: "Nuvio" },
    { appid: 2007, app_type: SHORTCUT, display_name: "Sonic 3" },
    { appid: 233780, app_type: 4, display_name: "Arma 3 Server" }, { appid: 223350, app_type: 4, display_name: "DayZ Server" },
    { appid: 1095200, app_type: 4, display_name: "Halo 3 Mod Tools - MCC" }, { appid: 1400, app_type: 4, display_name: "GECK - New Vegas Edition" },
    { appid: 9001, app_type: 2, display_name: "Far Cry 3 - Map Editor" }, { appid: 9002, app_type: 2, display_name: "Biohazard 6 Benchmark" },
    { appid: 380, app_type: 2, display_name: "Half-Life 2: Episode One", store_category: [2, 22] }, { appid: 420, app_type: 1, display_name: "Half-Life 2: Episode Two" },
    { appid: 431960, app_type: 2, display_name: "Wallpaper Engine", store_category: [23, 30] }, { appid: 250820, app_type: 4, display_name: "SteamVR" },
    { appid: 1493710, app_type: 4, display_name: "Proton Experimental" }, { appid: 365670, app_type: 2, display_name: "Blender", visible_in_game_list: false },
  ];
  const coll = { userCollections: [{ displayName: "Sega Genesis", allApps: [{ appid: 2007 }] }] };
  const collectorIds = apps.collectorAppIds3427(coll);
  assert.deepEqual([...collectorIds], [2007], "Windows names The Collector's collections plainly (Sega Genesis): its ROMs");
  const found = plain(apps.homeSteamApps3427(list, { factsOf: (id) => facts[id], collectorIds, own: ["claude"] }));
  assert.deepEqual(found.map((app) => app.name), ["Claude AI", "SteamVR", "Stremio", "Wallpaper Engine"]);
  assert.equal(apps.shortcutKind3427(2006, undefined, new Set()), "unknown", "Nuvio waits until Steam names its exe");
  assert.equal(apps.shortcutKind3427(2006, { exe: "C:\\Nuvio\\Nuvio.exe" }, new Set()), "app");
  assert.equal(apps.shortcutKind3427(2003, facts[2003], new Set()), "rom", "anything in The Collector's plugin folder");
  assert.equal(apps.collectorAppIds3427({ userCollections: [{ displayName: "PlayStation", allApps: [{ appid: 5 }] }, { displayName: "Favorites", allApps: [{ appid: 6 }] }] }).has(6), false);
});

test("AS3/AV7: the grid spans the row and starts where Favorites does; it is drawn once, whole, and fades in with opacity and transform only", () => {
  const text = source("coreApps.tsx");
  assert.match(text, /\.core-apps:not\(#core-apps-a\):not\(#core-apps-b\):not\(#core-apps-c\)\{padding-top:50px\}/);
  assert.match(text, /\.core-apps \.core-apps-grid:not\(#core-apps-a\):not\(#core-apps-b\):not\(#core-apps-c\)\{justify-content:space-between;padding-top:12px\}/);
  const fade = text.slice(text.indexOf('.core-apps[data-core-apps-in="1"]'), text.indexOf("\n", text.indexOf('.core-apps[data-core-apps-in="1"]')));
  assert.match(fade, /transition:opacity \$\{APPS_FADE_3427\.ms\}ms ease-out,transform/);
  assert.doesNotMatch(fade, /width|height|top|left|margin|padding/);
  assert.equal(apps.appsReady3427({ listed: false, asked: 0, told: 0, waitedMs: 0 }), false);
  assert.equal(apps.appsReady3427({ listed: true, asked: 3, told: 2, waitedMs: 200 }), false);
  assert.equal(apps.appsReady3427({ listed: true, asked: 3, told: 3, waitedMs: 200 }), true);
  assert.equal(apps.appsReady3427({ listed: true, asked: 3, told: 1, waitedMs: apps.APPS_READY_MAX_MS }), true);
  // Hooks before the Add app list's early return; the fade starts two frames after the grid was first drawn.
  assert.ok(text.indexOf("const ready = appsReady3427(") < text.indexOf("if (library) return"));
  assert.match(text, /window\.requestAnimationFrame\(\(\) => \{ second = window\.requestAnimationFrame\(\(\) => setShown\(true\)\); \}\)/);
  assert.deepEqual(plain(core.appsGridVerdict3427({ gridRight: 1066, contentRight: 1310, tileWidth: 128, gap: 16, gridTop: 115, rowBottom: 82 })).map((r) => r.ok), [false, false]);
  assert.deepEqual(plain(core.appsGridVerdict3427({ gridRight: 1308, contentRight: 1310, tileWidth: 128, gap: 16, gridTop: 160, rowBottom: 82 })), [{ id: "appsGrid", ok: true }]);
});

// ---- AS5: the Downloads line ----

test("AS5 (40-downloads.json: Up Next (0), Aliens under Completed, the line said Next): Next only for a queued item, else Last finished", () => {
  const names = { 1: "Aliens: Fireteam Elite", 2: "TEKKEN 8", 3: "Hades" };
  const nameOf = (id) => names[id];
  const done = { appid: 1, completed: true, active: false, completed_time: 1765263960 };
  assert.deepEqual(plain(dl.downloadsHeadline3427([done], [], nameOf)), { kind: "last", name: "Aliens: Fireteam Elite", at: 1765263960000 });
  assert.deepEqual(plain(dl.downloadsHeadline3427([done, { appid: 3, completed: false, queue_position: 1 }, { appid: 2, completed: false, queue_position: 0 }], [], nameOf)), { kind: "next", name: "TEKKEN 8" });
  assert.deepEqual(plain(dl.downloadsHeadline3427([done], [{ name: "Chrono Trigger", state: "queued", finishedAt: null }], nameOf)), { kind: "next", name: "Chrono Trigger" });
  assert.equal(dl.downloadsHeadline3427([], [], nameOf), undefined);
  const words = dl.coreDownloadsWords("en");
  assert.equal(dl.downloadsLine(words, "Aliens: Fireteam Elite", "2:06 AM", "last"), "Nothing downloading · Last finished: Aliens: Fireteam Elite, 2:06 AM");
  for (const language of dl.DOWNLOADS_LANGUAGES) assert.ok(dl.coreDownloadsWords(language).last, `${language} has "Last finished"`);
  const at = new Date(2026, 11, 9, 2, 6).getTime();
  assert.equal(dl.finishedWhen3427(at, "en-US", new Date(2026, 11, 9, 14, 0).getTime()), "2:06 AM");
  assert.match(dl.finishedWhen3427(at, "en-US", new Date(2026, 11, 11, 14, 0).getTime()), /^Dec 9, 2:06\sAM$/);
  assert.match(source("coreDownloadsHub3426.ts"), /items = Array\.isArray\(value\) \? value\.slice\(0, 400\) : \[\]; steamItems3427 = items;/);
});

// ---- AS7: the Library line under the cover ----

test("AS7 (17-library-retro.json box div.WYgDg9NyCcMIVuMyZ_NBC): the line is the cover's ::after under it; the box clips sideways only", () => {
  const css = part("library-line-under-3427");
  assert.match(css, /_Lib\._Lib:not\(#core-ui-boost\) \._Box\._Box:not\(#core-ui-boost\):not\(#core-ui-boost\)\{overflow:visible !important;overflow-x:clip !important;overflow-y:visible !important\}/);
  assert.match(css, /:not\(#core-ui-boost\) > \*\{border-radius:inherit !important;overflow:hidden !important\}/);
  assert.match(css, /::before\{top:0 !important;bottom:0 !important\}/);
  assert.match(css, /::after\{top:calc\(100% \+ 6px\) !important;bottom:auto !important\}/);
  assert.ok(sheet.css.indexOf("/* library-line-under-3427 */") > sheet.css.indexOf("/* capsule-focus */"), "after Kinetic Dock's own rule");
  assert.doesNotMatch(css, /:has\(|\[class\*=/);
  assert.deepEqual(plain(core.lineUnderVerdict3427({ coverHeight: 258, lineTop: 264 })), [{ id: "libraryLineUnder", ok: true }]);
  assert.equal(core.lineUnderVerdict3427({ coverHeight: 258, lineTop: 251 })[0].ok, false);
  // libraryLinePaint hit-tests the line where it now is (from its top, under the cover).
  assert.match(source("coreUiChecks.ts"), /const y = under \? box\.top \+ \(lineTop \+ \(parseFloat\(after\.height\) \|\| 3\) \/ 2\) \* scale : box\.bottom - bottom \* scale/);
});

// ---- AV8: one marker during a tab glide ----

test("AV8: while the marker glides, every tab line of its row is hidden, and the ghost flies at the real line's height", () => {
  assert.match(motion.MOTION_CSS ?? source("coreMotion3425.ts"), /data-core-glide-row/);
  const text = source("coreMotion3425.ts");
  assert.match(text, /`\[\$\{GLIDE_ROW_ATTRIBUTE\}\]:not\(#\$\{MOTION_SHEET_ID\}-none\) \[\$\{CORE_UI_TAB_ATTRIBUTE\}\]::after,\[\$\{GLIDE_ROW_ATTRIBUTE\}\]:not\(#\$\{MOTION_SHEET_ID\}-none\) \[\$\{CORE_UI_TAB_ATTRIBUTE\}\]>\*::after\{opacity:0!important\}`/);
  assert.match(text, /row\?\.setAttribute\(GLIDE_ROW_ATTRIBUTE, ""\)/);
  assert.match(text, /was\.row\?\.removeAttribute\(GLIDE_ROW_ATTRIBUTE\)/);
  // 3.4.26 AN2's line: bottom -6 px, 3 px tall (under the label); the ghost must fly there, not 4 px up inside it.
  const rect = { left: 100, top: 60, width: 120, height: 32, bottom: 92 };
  assert.deepEqual(plain(motion.markerSpot(rect)), { x: 146, y: 85 });
  assert.deepEqual(plain(motion.markerSpot(rect, { bottomPx: -6, heightPx: 3 })), { x: 146, y: 95 });
});

// ---- AV6: Right from Play on a game page ----

function fakeKeeperPage() {
  const timers = [];
  const listeners = {};
  const scroller = { scrollTop: 0, scrollHeight: 1524, clientHeight: 758, parentElement: null, scrolled: [], getBoundingClientRect: () => ({ top: 0, bottom: 758 }),
    scrollBy({ top }) { this.scrolled.push(top); this.scrollTop += top; } };
  const icon = { parentElement: scroller, closest: () => null, getBoundingClientRect: () => ({ top: 661, bottom: 712 }) };
  const view = { innerHeight: 758, setTimeout: (run) => { timers.push(run); return timers.length; }, clearTimeout: () => {}, getComputedStyle: () => ({ overflowY: "scroll" }), performance: { now: () => 0 } };
  const doc = { defaultView: view, documentElement: { getAttribute: (name) => (name === "data-core-page" ? "game" : null) }, body: {},
    getElementsByClassName: () => [icon], activeElement: icon, addEventListener: (type, run) => { listeners[type] = run; }, removeEventListener: () => {} };
  const flush = () => { while (timers.length) timers.shift()(); };
  return { doc, scroller, icon, listeners, flush };
}

test("AV6: the release of a D-pad move keeps the scroll read at the move itself: a page at its top is never scrolled by the keeper", () => {
  const page = fakeKeeperPage();
  keeper.installLibraryKeeper(page.doc);
  page.listeners.focusin({ type: "focusin", target: page.icon });
  page.scroller.scrollTop = 3; // Steam's own scroll-into-view has started by the button's release.
  page.listeners.vgp_onbuttonup({ type: "vgp_onbuttonup" });
  page.flush();
  assert.deepEqual(page.scroller.scrolled, [], "no keeper scroll from screen one");
});

test("AV6: a game page item a few px into the footer's air is left alone; one really under the footer is still brought up", () => {
  assert.equal(keeper.GAME_KEEPER_SLACK_PX, 10);
  assert.equal(keeper.gamePageDelta({ top: 661, bottom: 709 }, { top: 0, bottom: 758 }, 758), 0);
  assert.equal(keeper.gamePageDelta({ top: 661, bottom: 718 }, { top: 0, bottom: 758 }, 758), 11);
  assert.equal(keeper.gamePageDelta({ top: 661, bottom: 740 }, { top: 0, bottom: 758 }, 758), 33);
});

// ---- AS8: Steam Settings > Controller > Steam Controller ----

test("AS8 (51-settings-core-controller-2/-3.jpg): resting row plates are found and drawn flat, a Steam-blue status word crimson", () => {
  assert.equal(core.isRestingSlab3427({ fill: "rgb(35, 38, 46)", width: 1000, columnWidth: 1040, height: 64 }), true);
  assert.equal(core.isRestingSlab3427({ fill: "rgba(0, 0, 0, 0)", width: 1000, columnWidth: 1040, height: 64 }), false);
  assert.equal(core.isRestingSlab3427({ fill: "rgb(35, 38, 46)", width: 300, columnWidth: 1040, height: 40 }), false, "a field or button");
  assert.equal(core.isRestingSlab3427({ fill: "rgb(26, 159, 255)", width: 1000, columnWidth: 1040, height: 64 }), false);
  assert.equal(core.isBlueWord3427({ colour: "rgb(26, 159, 255)", text: "Active", children: 0 }), true);
  assert.equal(core.isBlueWord3427({ colour: "rgb(255, 255, 255)", text: "Inactive", children: 0 }), false);
  const dom = new JSDOM(`<!doctype html><html><body><div class="DialogContent_InnerWidth"><div class="_3RowPlateAb Panel Focusable" style="background-color: rgb(35, 38, 46)">Battery</div><div class="_3RowPlateAb2 Panel Focusable gpfocus" style="background-color: rgb(75, 84, 93)">Test</div><span class="_2StatusWordC" style="color: rgb(26, 159, 255)">Active</span></div></body></html>`);
  const { document } = dom.window;
  document.querySelector(".DialogContent_InnerWidth").getBoundingClientRect = () => ({ width: 1040, height: 900 });
  for (const node of document.querySelectorAll("._3RowPlateAb,._3RowPlateAb2")) node.getBoundingClientRect = () => ({ width: 1000, height: 64 });
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  learned.resetLearned3427();
  assert.equal(core.markSettings3427(document), 2);
  assert.equal(document.querySelector("._3RowPlateAb").getAttribute(core.SETTINGS_SLAB_ATTRIBUTE), "1");
  assert.equal(document.querySelector("._3RowPlateAb2").hasAttribute(core.SETTINGS_SLAB_ATTRIBUTE), false, "the focused row keeps its plate");
  assert.equal(document.querySelector("._2StatusWordC").getAttribute(core.SETTINGS_BLUE_TEXT_ATTRIBUTE), "1");
  assert.deepEqual(learned.learnedSettingsSlab3427(), ["._3RowPlateAb"]);
  assert.deepEqual(learned.learnedSettingsText3427(), ["._2StatusWordC"]);
  const css = core.settings3427Css(["html[data-core-ui] ._PSD"]);
  assert.match(css, /html\[data-core-ui\] \._PSD \._3RowPlateAb:not\(\.gpfocus\):not\(\.gpfocuswithin\):not\(#core-ui-boost\)/);
  assert.match(css, /\._2StatusWordC:not\(#core-ui-boost\)\{color:#E0314A !important/);
  assert.doesNotMatch(css, /:has\(|\[class\*=/);
  learned.resetLearned3427();
  delete globalThis.localStorage;
});

// ---- AS12: Steam's download bar on a Library cover ----

test("AS12 (11-library-installed.jpg, Aliens: #34FFFD bar; 17-library-retro.json badge row div.tvCvyQrDNndbXWp_b5__b > div._3BPFqWN5T-x8njyrRYM1CX): crimson", () => {
  assert.equal(core.isSteamCyan3427(core.rgba3427("rgb(52, 255, 253)")), true);
  assert.equal(core.isSteamCyan3427(core.rgba3427("rgb(224, 49, 74)")), false);
  const html = `<!doctype html><html><body><div class="_Lib"><div class="_Box"><div class="art"></div><div class="over"><div class="row"><div class="_3BPFqWN5T" style="background-color: rgb(52, 255, 253); height: 3px"></div><div class="_badge" style="background-color: rgb(52, 255, 253); height: 40px"></div></div></div></div></div></body></html>`;
  const dom = new JSDOM(html);
  const { document } = dom.window;
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  learned.resetLearned3427();
  assert.equal(core.markLibraryBars3427(document, "._Lib", "._Box"), 0, "nothing downloading: not scanned");
  document.documentElement.setAttribute("data-core-dl", "1");
  assert.equal(core.markLibraryBars3427(document, "._Lib", "._Box"), 1);
  assert.equal(document.querySelector("._3BPFqWN5T").getAttribute(core.COVER_BAR_ATTRIBUTE), "1");
  assert.equal(document.querySelector("._badge").hasAttribute(core.COVER_BAR_ATTRIBUTE), false, "a tall element is no bar");
  assert.deepEqual(learned.learnedLibraryBar3427(), ["._3BPFqWN5T"]);
  assert.equal(core.markLibraryBars3427(document, "._Lib", "._Box"), 0, "learned: the scan stops");
  assert.match(core.libraryBar3427Css(["html[data-core-ui] ._Lib ._Box"]), /html\[data-core-ui\] \._Lib \._Box \._3BPFqWN5T:not\(#core-ui-boost\)\{background-color:#E0314A !important;background-image:none !important/);
  learned.resetLearned3427();
  delete globalThis.localStorage;
  assert.ok(sheet.applied.includes("library-cover-bar-3427"));
});

// ---- Wiring ----

test("3.4.27 wiring: checks3427Core in pageChecks, the marks in Core UI's pass, no :has() in this round's CSS", () => {
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3427Core\(doc, dom\), \/\/ 3\.4\.27/);
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(route === "settings"\) \{ try \{ markSettings3427\(doc\); \}/);
  assert.match(ui, /if \(route === "library" && !holdLibrary\) \{ try \{ markLibraryBars3427\(doc, dom\.library, dom\.capsule\); \}/); // 3.4.28 (AW7/AX1): not mid-scroll
  assert.doesNotMatch(source("core3427Core.ts").replace(/^\s*\/\/.*$/gm, ""), /:has\(/);
  for (const id of ["game-play-image-3427", "library-line-under-3427", "library-cover-bar-3427", "settings-controller-3427"]) assert.doesNotMatch(part(id), /:has\(|\[class\*=/, id);
  assert.ok(Array.isArray(core.checks3427Core({ defaultView: { getComputedStyle: () => ({}) }, documentElement: { hasAttribute: () => false, getAttribute: () => null }, querySelectorAll: () => [] }, {})));
});
