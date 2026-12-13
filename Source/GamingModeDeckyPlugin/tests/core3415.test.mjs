// Eternal Core 3.4.15: Vonn's photo feedback (docs/eternal/QUEUE-3.4.15.md) and his decisions.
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
const focus = loadTs("coreFocus.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCssSource(maps, {});

test("items 3, 12, 22, 23: one short line, 28 x 3, centred, 4 px up inside the box; art takes the same line, no ring", () => {
  const line = plain(focus.focusLineLayers());
  assert.equal(line["background-size"], "100% 100%, 100% 100%, 25px 3px");
  assert.equal(line["background-position"], "0 0, 0 0, 50% calc(100% - 4px)");
  const mark = plain(focus.focusMarkDeclarations());
  assert.equal(mark.width, "28px"); assert.equal(mark.height, "3px"); assert.equal(mark.bottom, "4px"); assert.equal(mark["margin-left"], "-14px");
  assert.equal(plain(focus.focusDeclarations("tile"))["box-shadow"], "none", "no ring on art");
  // The tab marker is the focus line itself, in the same place: a focused open tab shows one line.
  const tabs = part(sheet({ library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S" } }).css, "library-tabs");
  assert.match(tabs, /_TT\._TT::after\{content:"" !important;position:absolute !important;left:50% !important;bottom:4px !important;width:28px !important;height:3px !important;margin-left:-14px/);
  assert.doesNotMatch(tabs, /bottom:-8px/, "never under the plate");
});

test("item 18 (option B): containers never take focus styling; a container wider than 60% fails the tour", () => {
  const css = sheet({ appsection: { AppDetailsSectionContainer: "_AS" }, mainmenu: { Menu: "_MM" } }).css;
  assert.doesNotMatch(part(css, "game-sections"), /gpfocuswithin[^{]*\)\{background-color:#4B545D/, "focus inside a section never paints the section");
  const view = loadTs("coreGameView.ts", {}, cache);
  assert.equal(view.CORE_GAME_VIEW_STYLE.panel.focus.never, true);
  assert.equal(view.CORE_GAME_VIEW_STYLE.panel.fieldFill, "rgba(255,255,255,0.06)", "a small field keeps a subtle fill");
  const checks = loadTs("coreUiChecks.ts", {}, cache);
  assert.equal(checks.WIDE_FOCUS_SHARE, 0.6);
  const focusedStyle = { backgroundColor: "rgb(75, 84, 93)", backgroundImage: "none" };
  const wide = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 1000, bottom: 300 }), querySelector: () => ({}), tagName: "DIV", className: "section", querySelectorAll: () => [] };
  const results = plain(checks.checkFocused(wide, { innerWidth: 1348, getComputedStyle: () => focusedStyle }));
  assert.deepEqual(results.find(r => r.id === "wideFocus").ok, false);
  const row = { ...wide, getBoundingClientRect: () => ({ left: 0, top: 0, right: 600, bottom: 48 }) };
  assert.equal(plain(checks.checkFocused(row, { innerWidth: 1348, getComputedStyle: () => focusedStyle })).find(r => r.id === "wideFocus").ok, true);
});

test("item 32: the shared row reserves the bar's gutter and draws no ring on the control inside it", () => {
  assert.equal(styles.ROW_GUTTER_PX, 16);
  const css = part(sheet({ gamepaddialog: { Field: "_F", FieldLabel: "_FL" }, mainmenu: { Menu: "_MM" } }).css, "dialog-fields");
  assert.match(css, /_F\._F\{padding-left:16px !important;box-sizing:border-box !important\}/);
  assert.match(css, /:focus-visible\) :is\(\.DialogCheckbox,\[class\*="Toggle"\],input,\.DialogButton,\.DialogDropDown,\[role="switch"\],\[role="checkbox"\]\)\{outline:none !important;outline-offset:0 !important;box-shadow:none !important\}/);
  const checks = loadTs("coreUiChecks.ts", {}, cache);
  const row = { left: 0, top: 0, right: 400, bottom: 48 };
  assert.equal(checks.barCrossesText(row, [{ left: 8, top: 12, right: 60, bottom: 30 }]), true, "text under the bar (the AFMF photo)");
  assert.equal(checks.barCrossesText(row, [{ left: 16, top: 12, right: 60, bottom: 30 }]), false, "text in its gutter");
  assert.ok(checks.drawsLeftBar(plain(focus.focusDeclarations("row"))["background-image"]));
  assert.ok(checks.drawsLine(plain(focus.focusDeclarations("under"))["background-image"]));
});

test("probes: backdrops cover the viewport; one marker per tab row; a clipped cover fails", () => {
  const checks = loadTs("coreUiChecks.ts", {}, cache);
  assert.equal(checks.coversViewport({ left: 0, top: -20, right: 1348, bottom: 758 }, 1348, 758), true);
  assert.equal(checks.coversViewport({ left: 0, top: 24, right: 1348, bottom: 758 }, 1348, 758), false, "the dark band at the top (item 30)");
  const bleed = loadTs("coreBackdrop.ts", {}, cache);
  assert.deepEqual(plain(bleed.bleedInsets({ top: 24, left: 0, right: 1348, width: 1348, height: 700 }, 0, { width: 1348, height: 758 })), { top: 24, left: 0, right: 0 });
  assert.deepEqual(plain(bleed.bleedInsets({ top: -300, left: 0, right: 1348, width: 1348, height: 700 }, 324, { width: 1348, height: 758 })), { top: 24, left: 0, right: 0 }, "measured at scroll 0");
  assert.match(source("coreHomeScreen.tsx"), /\.core-screen-hero\{position:absolute;\$\{FULL_BLEED_CSS\}/);
  assert.match(source("coreHomeScreen.tsx"), /data-core-backdrop="home"/);
  // A tab with its plate's line and the label's marker shows two markers: the row fails.
  const line = plain(focus.focusLineLayers())["background-image"];
  const tab = { querySelectorAll: () => [label] }, label = {};
  const view = { getComputedStyle: (el, pseudo) => pseudo ? (el === label ? { content: '""', opacity: "1", display: "block", backgroundColor: "rgb(224, 49, 74)" } : { content: "none" })
    : { backgroundImage: el === tab ? line : "none" } };
  assert.equal(checks.tabMarkerCount(tab, view, ".t"), 2);
  const cover = { getBoundingClientRect: () => ({ left: 0, top: -7, right: 100, bottom: 150 }), parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 1000, bottom: 700 }), parentElement: null, tagName: "DIV" }, tagName: "DIV" };
  assert.equal(plain(checks.checkCoverClip(cover, { getComputedStyle: () => ({ overflowX: "hidden", overflowY: "auto" }) })).ok, false, "the lifted cover cut at the top (item 7)");
  assert.match(source("coreUiSnapshot.ts"), /const checks = safeChecks\(docs, sheet\);/);
  assert.match(source("coreUiTour.ts"), /if \(!failure && !warning\) warning = checksWarning\(snapshot\);/);
  const tour = loadTs("coreUiTour.ts", { "./decky": {} }, new Map());
  assert.equal(tour.checksWarning(JSON.stringify({ checks: { verdict: { backdrop: "ok", tabMarkers: "2 markers in the row (per tab: 2 0)" } } })), "checks: tabMarkers: 2 markers in the row (per tab: 2 0)");
  assert.equal(tour.checksWarning(JSON.stringify({ checks: { verdict: { backdrop: "ok" } } })), null);
});

test("items 7, 8: no lift on covers; Steam's badges on cover art are read by place and not drawn", () => {
  const dom = loadTs("coreUiDom.ts", {}, cache);
  const box = { left: 0, top: 0, width: 200, height: 300 };
  assert.equal(dom.isCoverBadgeRect(box, { left: 150, top: 250, width: 40, height: 30 }), true, "the controller badge, bottom right");
  // 3.4.16 (T4): any corner is a badge's place (the "2" sat at the bottom left); the middle of the bottom edge is not.
  assert.equal(dom.isCoverBadgeRect(box, { left: 10, top: 250, width: 40, height: 30 }), true, "bottom left is a badge too (3.4.16)");
  assert.equal(dom.isCoverBadgeRect(box, { left: 80, top: 250, width: 40, height: 30 }), false, "the middle of the bottom edge is not a badge");
  assert.equal(dom.isCoverBadgeRect(box, { left: 0, top: 0, width: 200, height: 300 }), false, "the art itself");
  assert.match(part(sheet({ library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" } }).css, "polish-343"), /\[data-core-cover-badge\]\{display:none/);
  assert.doesNotMatch(source("coreUiStyles.ts"), /translate: `0 -\$\{CORE_TILE_FOCUS\.liftPx\}px`/);
});

test("item 1 (Mark V): the CORE BY ETERNAL lockup shares the rows' icon column; the maker is part of the lockup", () => {
  const L = plain(styles.CORE_MENU_LOCKUP);
  assert.equal(Math.round((L.leftPx + L.inkInsetPx) * 10) / 10, styles.CORE_MENU_ICON_LEFT_PX);
  assert.match(decodeURIComponent(styles.CORE_MENU_WORDMARK), /viewBox="0 0 360 80"/, "the master's outlined lockup");
  assert.equal(L.wordWidthPx, Math.round(L.wordHeightPx * 4.5));
  assert.doesNotMatch(decodeURIComponent(styles.CORE_MENU_MAKER_ART), /<text/, "no separate \"by Eternal\" picture");
});

test("items 4, 5: Play's icon and label one centred group; the CONTROLLER stat's icon whole", () => {
  const css = part(sheet({ appdetails: { ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", AppButtons: "_AB" }, actionbutton: { PlayButton: "_PB" }, playsection: { GameStatsSection: "_GS" } }).css, "game-page-348");
  assert.match(css, /_PB\._PB,[^{]*\{justify-content:center !important;gap:12px !important;text-align:center !important;padding-left:28px !important;padding-right:28px/);
  assert.match(css, /_PB\._PB > \*,[^{]*\{flex:0 0 auto !important;width:auto !important/);
  assert.match(css, /_GS\._GS :has\(> svg\)\{overflow:visible !important;height:auto !important;min-height:24px/);
  assert.match(css, /_AR\._AR\{padding-bottom:10px !important\}/, "clear of the footer");
});

test("items 6, 10, 12, 22, 29: one bar per tab, inside the box; Home's tab names stay; the rail's tabs take the line", () => {
  const rom = part(sheet({ appdetails: { ActionRow: "_AR" } }).css, "rom-screen-two");
  assert.match(rom, /\.romm-tab-label::after\{content:none !important;display:none/);
  const rail = part(sheet({ quickaccess: { Tab: "_T", Tabs: "_Ts" } }).css, "qam-tabs");
  assert.doesNotMatch(rail, /circle at 7\.5px 9\.5px/, "never the left bar on a rail tab");
  const home = part(sheet({ gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_GTP", Tab: "_T", TabRow: "_TR", TabHeaderRowWrapper: "_TW" } }).css, "home-tabs");
  assert.doesNotMatch(home, /home-tabs="hidden"\] \*\)[^{]*\{opacity:0/);
  assert.match(source("coreHomeScreen.tsx"), /\.core-pages \.core-page\.active::after\{content:"";position:absolute;left:50%;bottom:2px;width:\$\{CORE_FOCUS\.line\.lengthPx\}px/);
});

test("item 2: the Library's tab row is not fought over while it holds the focus", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /const resetScroll = !overflowing && !focusedRow && scroller\.scrollLeft !== 0;/);
  assert.match(ui, /const agreed = tabCutVotes\.get\(scroller\) === vote;/, "a tab is hidden only when two passes agree");
});

test("item 11: The Collector's ROM page has its own drifting Starfield; item 21: the power menu's window drifts edge to edge", () => {
  const hosts = styles.CORE_UI_HOSTS;
  assert.equal(hosts.find(host => host.id === "collector-rom-page").alone, true);
  const screen = hosts.find(host => host.id === "power-menu-screen");
  assert.equal(screen.screen, true);
  assert.deepEqual(plain(styles.resolveHostSelector({}, screen)), { plain: "body:has([data-core-power-menu])", strong: "body:has([data-core-power-menu])" });
  assert.equal(styles.resolveHostSelector({}, { ...screen, when: "{x}" }), undefined, "only a plain attribute condition");
});

test("item 19: the downloading game's icon takes the avatar's circle; Steam's indicator is not drawn; Downloads' green is crimson", () => {
  const ring = loadTs("coreAvatarRing.ts", {}, cache);
  const store = { GetAppOverviewByAppID: id => ({ appid: id, icon_hash: "abc123" }) };
  assert.equal(ring.appIconUrl(store, 570), 'url("https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/570/abc123.jpg")');
  assert.equal(ring.appIconUrl({ GetAppOverviewByAppID: () => ({}), GetIconURLForApp: () => "javascript:alert(1)" }, 5), undefined, "only http(s) or Steam's own asset paths");
  assert.equal(ring.downloadAppId({ update_appid: 730 }), 730);
  const css = part(sheet({ header: { Header: "_H" }, mainmenu: { Menu: "_MM" } }).css, "avatar-ring");
  assert.match(css, /\._H\._H \.avatarHolder:is\(\[data-core-dl-icon\] \*\)::after\{opacity:1 !important;transform:none/);
  // 3.4.18 (V27b): always hidden, not only while Core shows a ring.
  assert.match(css, /\[data-core-header-download\]\{display:none/);
  const dom = loadTs("coreUiDom.ts", {}, cache);
  assert.deepEqual(plain(dom.paletteMarks({ backgroundColor: "rgb(91, 218, 155)", height: "6px", width: "300px" }, undefined, { greenAccent: true })), { pal: "accent" });
  assert.deepEqual(plain(dom.paletteMarks({ backgroundColor: "rgb(91, 218, 155)", height: "6px", width: "300px" })), { pal: "track" }, "elsewhere never crimson");
});

test("item 20: one settings menu: Steam Settings > Core; the Dashboard's Settings entry is a link", () => {
  const hub = loadTs("dashboardSections.ts", {}, new Map());
  // 3.4.16 (G8): Updates, Plugins, Health and System are links into Steam Settings > Core too; 3.4.17: Task manager as well.
  assert.deepEqual([...hub.LINK_SECTIONS], ["settings", "updates", "plugins", "health", "switcher", "system"]);
  const opened = [];
  hub.registerSectionOpener("apps", () => opened.push("apps"));
  const links = [];
  hub.registerSettingsLink(category => links.push(category ?? "core"));
  hub.openDashboardAt("settings", "home-assistant");
  assert.deepEqual(links, ["home-assistant"]);
  assert.deepEqual(opened, [], "the Dashboard is not opened for Settings");
  // 3.4.17 (G8): the Dashboard is gone; its route redirects here.
  assert.match(source("coreDashboardRedirect.tsx"), /export const DASHBOARD_ROUTE = "\/playhub-dashboard";/);
  const merge = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  assert.match(source("coreSettingsMerge.tsx"), /export function openCoreSettings\(category\?: unknown, options: \{ replace\?: boolean \} = \{\}\): void \{/);
  const status = { active: true, route: "/settings/core-voice", group: ["voice", "home-assistant", "look", "power", "health", "updates", "plugins"],
    pages: [{ title: "Audio", route: "/settings/audio", keys: [], merged: "sound" }] };
  assert.equal(merge.coreSettingsRoute(status), "/settings/core-voice");
  assert.equal(merge.coreSettingsRoute(status, "home-assistant"), "/settings/core-home-assistant");
  assert.equal(merge.coreSettingsRoute(status, "sound"), "/settings/audio", "a merged category opens Steam's page Core's card sits on");
  assert.equal(merge.coreSettingsRoute({ active: false }), "/settings");
});

test("item 26: no Plugins tab in Quick Access; every plugin's way in is the Dashboard's Plugins page and Settings > Core > Plugins", () => {
  const pref = loadTs("deckyNativeTabPreference.ts", {}, new Map());
  assert.equal(pref.PLUGINS_TAB_REMOVED, true);
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  // 3.4.16 (G8) made Plugins a page of Steam Settings > Core; 3.4.17 (U2) folds it into Updates & plugins.
  // 3.4.20 (X1, Gemini's restructure): Plugins is a page of its own again (CoreSettings3420.tsx PluginsPage).
  assert.ok(model.CORE_GROUP.includes("plugins") && model.CORE_PAGE_ALIASES.plugins === undefined);
  assert.match(source("CoreSettings3420.tsx"), /<CorePluginsSection locale=\{locale\} \/>/);
  const plugins = source("CorePluginsSection.tsx");
  assert.match(plugins, /data-core-plugins-store="true" onClick=\{\(\) => go\(PLUGIN_STORE_PATH\)\}/);
  assert.match(plugins, /data-core-plugins-loader="true" onClick=\{\(\) => go\(PLUGIN_LOADER_SETTINGS_PATH\)\}/);
  assert.match(plugins, /pluginPanel\(row\.installedName\) \? <DialogButton data-core-plugin-open/, "each plugin's own panel opens from its row");
  assert.match(source("PluginStorePage.tsx"), /export const PLUGIN_STORE_ROUTE = "\/playhub\/plugin-store";/);
  assert.match(plugins, /export const PLUGIN_STORE_PATH = "\/playhub\/plugin-store";/, "the same route as the store page");
  const merge = source("coreSettingsMerge.tsx");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.match(merge, new RegExp(`\\b${language}: "[^"]+"`), `Plugins line: ${language}`);
});

test("item 27: Steam's own toggles in Quick Access; Display mode and VRR, TV picture and OLED brightness, Do not disturb", () => {
  const center = source("ControlCenter.tsx");
  assert.doesNotMatch(center, /className=\{`ph-pill/, "no crimson pill toggles of Core's own");
  assert.match(center, /<ToggleField bottomSeparator="none" label=\{label\} description=\{hint\} checked=\{on\} disabled=\{disabled\}/);
  // 3.4.18 (V19): Do not disturb is one of the Quick icon tiles (its full name its accessible name).
  assert.match(center, /\{ id: "dnd", name: tvWords\.dnd, on: dnd, icon: <TbMoon \/>/);
  // 3.4.20 (X23): every row shows its live value (Display "4K · 120", TV picture its mode).
  // 3.4.27 (AV11): the Display row's value is the display mode, then the TV's picture mode.
  assert.match(center, /row\("display", <TbDeviceDesktop \/>, tvWords\.display, \(\) => setPane\("display"\),\s*displayAndPictureValue\(display \? displayRowValue\(display\) \|\| displayValue\(display, tvWords\) : "", tvPaired \? pictureValue : ""\)\)/);
  // 3.4.27 (AV11): TV picture is part of the Display row and pane (tests/core3427-qam.test.mjs).
  assert.doesNotMatch(center, /row\("tv",/);
  const quick = loadTs("coreQuickPanel.ts", {}, new Map());
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  for (const [height, scale] of [[1080, 1], [2160, 2]]) assert.ok(quick.fitsOnScreen(tallest, height, scale), "still fits on one screen");
  const tv = loadTs("coreQuickTv.ts", {}, new Map());
  assert.deepEqual(plain(tv.parseQuickDisplay({ modes: [{ id: "4k120", width: 3840, height: 2160, refreshHz: 120 }, { id: "8k", width: 1, height: 1 }], mode: "4k120", vrr: true })).modes.map(m => m.id), ["4k120"]);
  assert.equal(tv.displayValue(tv.parseQuickDisplay({ modes: [], mode: null, width: 2560, height: 1080, refreshHz: 100, vrr: null }), tv.quickTvCopy("en")), "2560 × 1080 · 100 Hz");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) {
    const words = tv.quickTvCopy(language);
    for (const key of ["dnd", "dndHint", "display", "vrr", "vrrHint", "tvPicture", "oled", "tvVolume", "back", "tvBusy"]) assert.ok(words[key], `${language}.${key}`);
    for (const mode of tv.PICTURE_MODES) assert.ok(words.pictures[mode]);
  }
  const dnd = loadTs("coreDoNotDisturb.ts", {}, new Map());
  const store = new Map();
  const setting = dnd.createDoNotDisturb({ getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
  assert.equal(setting.get(), false, "off by default");
  setting.set(true);
  assert.equal(store.get(dnd.DND_SETTING_KEY), "1");
  const filter = loadTs("coreToastFilter.ts", {}, new Map());
  const shown = [];
  const host = { DeckyPluginLoader: { toaster: { toast: data => { shown.push(data); return data; } } } };
  let quiet = true;
  filter.installToastFilter(host, undefined, () => 1, () => quiet);
  host.DeckyPluginLoader.toaster.toast({ title: "Forge", body: "3 new releases" });
  assert.equal(shown.length, 0, "Do not disturb: no plugin toast");
  quiet = false;
  host.DeckyPluginLoader.toaster.toast({ title: "Forge", body: "4 new releases" });
  assert.equal(shown.length, 1);
  assert.match(source("coreNotify.ts"), /try \{ quiet = deps\.quiet\?\.\(\) === true; \} catch \{ quiet = false; \}\r?\n\s+if \(quiet\) return false;/, "Steam's own toasts too");
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  for (const name of ["core_quick_display", "core_quick_display_set", "core_tv_audio", "core_tv_volume", "core_tv_picture", "core_tv_picture_set"]) assert.match(main, new RegExp(`async def ${name}\\(`));
});

test("item 28: while the output is the paired LG TV the slider is the TV's own volume, Windows held at 100%", () => {
  const tv = loadTs("coreQuickTv.ts", {}, new Map());
  assert.equal(tv.isPairedTvOutput("3 - LG TV (NVIDIA High Definition Audio)", { paired: true }), true);
  assert.equal(tv.isPairedTvOutput("3 - LG TV (NVIDIA High Definition Audio)", { paired: false }), false, "an unpaired TV is Windows' volume");
  assert.equal(tv.isPairedTvOutput("Speakers (Realtek(R) Audio)", { paired: true }), false);
  assert.equal(tv.isPairedTvOutput("OLED65C9PLA", { paired: true }), true);
  assert.equal(tv.windowsHoldLevel(100), undefined);
  assert.equal(tv.windowsHoldLevel(42), 100);
  assert.deepEqual(plain(tv.parseTvAudio({ ok: true, volume: 140, muted: false })), { ok: true, volume: 100, muted: false });
  assert.equal(tv.parseTvAudio({ volume: 3 }), null);
  const center = source("ControlCenter.tsx");
  assert.match(center, /const read = \(\) => void call<\[\], unknown>\("core_tv_audio"\)/, "read again while the panel is up (the remote's changes show)");
  assert.match(center, /const timer = window\.setInterval\(read, TV_AUDIO_POLL_MS\);/);
  assert.match(center, /parts\.quick\.windowsVolume\.set\(hold\)/);
  // The pairing never leaves the agent: the plugin asks the agent, which keeps the key DPAPI-protected.
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  const relays = main.slice(main.indexOf("async def core_quick_display("), main.indexOf("async def core_windows_updates("));
  assert.ok(relays.length > 200);
  assert.doesNotMatch(relays, /pairing|client[-_]key|dpapi|open\(/i, "the relays only ask the agent");
});

test("item 31: weather is the temperature and its icon only", () => {
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  assert.match(main, /return \{ kind: config\.icons\[w\.kind\] \? w\.kind : 'cloud', temp: w\.temp, hl: '' \};/);
  assert.doesNotMatch(main, /'H ' \+/);
  const shipped = readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py"), "utf8");
  assert.equal(shipped, main, "the shipped main.py is byte-identical");
});

test("item 33: the edge check on a focus move reads a few nodes, once a frame", () => {
  const ui = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  const leaf = (name, hidden = false) => ({ name, querySelector: () => null, getBoundingClientRect: () => hidden ? { width: 0, height: 0 } : { width: 10, height: 10 }, contains: other => other?.name === name });
  const items = [leaf("hidden", true), leaf("a"), leaf("b"), leaf("c")];
  let reads = 0;
  const root = { querySelectorAll: () => { reads++; return items; } };
  assert.equal(ui.edgeOf(root, items[1]), "first");
  assert.equal(ui.edgeOf(root, items[3]), "last");
  assert.equal(ui.edgeOf(root, items[2]), "");
  assert.equal(reads, 3, "one query a check");
  assert.match(source("coreUi.ts"), /frame = typeof view\?\.requestAnimationFrame === "function" \? view\.requestAnimationFrame\(check\)/);
});

test("Awesome Mix's finding: a plugin's own parts are never read in Quick Access; compact buttons take the line", () => {
  const dom = loadTs("coreUiDom.ts", {}, new Map());
  assert.equal(dom.isPluginOwnedClass("npSpeedDialTile Focusable"), true, "Awesome Mix");
  assert.equal(dom.isPluginOwnedClass("sc-row gpfocus"), true, "Assemble");
  assert.equal(dom.isPluginOwnedClass("quickaccesscontrols_PanelSection_2C0g0 Panel Focusable"), false, "Steam's own");
  assert.equal(dom.isPluginOwnedClass("ph-quick-row DialogButton"), false, "Core's own");
  const css = part(sheet({ quickaccess: { Menu: "_QM" }, mainmenu: { Menu: "_MM" } }).css, "qam-controls");
  assert.match(css, /:is\(:not\(:only-child\),:has\(> svg:only-child\),\[data-core-pal-shape="compact"\]\):is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\)/);
});

test("3.4.15: the release notes (the version moved on to 3.4.16)", () => {
  const release = readFileSync(join(here, "..", "..", "Shared", "EternalRelease.cs"), "utf8");
  assert.match(release, /internal const string Version = "3\.(?:4\.\d+|[5-9]\.\d+)";\r?\n/);
  const notes = readFileSync(join(here, "..", "..", "..", "docs", "eternal", "releases", "3.4.15.md"), "utf8");
  assert.match(notes, /^# Core 3\.4\.15/m);
});
