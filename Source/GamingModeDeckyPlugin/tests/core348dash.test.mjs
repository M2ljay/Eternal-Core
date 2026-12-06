import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.8, the Dashboard job (docs/eternal/QUEUE-3.4.8.md, docs/eternal/design-3.4.8-gemini-spec.md):
// Quick Access > Core's desktop-first redesign (queue 11, 19, 61), the Core Dashboard (14-17, 33-37, 66-72) and Health's
// suggested fixes (70). Pure modules run; the React files are checked by their source.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const cache = new Map();
function load(file, local = {}) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name], local) : {}, Intl, Date, Math, Number, String, Array, Object, JSON, RegExp, Set, Map, Symbol, Error, console });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

// ---- 17. One clock and date format ----

test("17. one clock line everywhere: \"1:20 AM · Sat, Dec 5\", locale-aware in every language", () => {
  const clock = load("coreClock.ts");
  const at = new Date(2026, 11, 5, 1, 20);
  assert.equal(clock.coreClockLine("en-US", at, true), "1:20 AM \u00B7 Sat, Dec 5");
  assert.equal(clock.coreDateText("en-US", at), "Sat, Dec 5");
  assert.equal(clock.coreTimeText("en-US", at, true), "1:20 AM", "no leading zero, as Steam's top bar");
  assert.match(clock.coreDateText("de-DE", at), /^Sa\.?, 5\. Dez\.?$/, "German order and punctuation");
  assert.match(clock.coreDateText("it-IT", at), /^Sab 5 dic$/i);
  // The settings' "Automatic" sample and main.py's top-bar script write the same date.
  const date = load("topbarDateLocale.ts");
  assert.equal(date.autoLabel("en-US", at), "Sat, Dec 5");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /new Intl\.DateTimeFormat\(navigator\.language \|\| undefined, \{weekday:'short', month:'short', day:'numeric'\}\)/);
  assert.match(main, /setText\(divider, '\\u00b7'\)/, "a middle dot between Steam's time and the date");
  assert.equal(main, readFileSync(new URL("../../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py", import.meta.url), "utf8"), "main.py mirrored");
  const page = source("DashboardPage.tsx");
  assert.match(page, /coreTimeText\(localeTag, now, !use24HourClock\)/);
  assert.match(page, /coreDateText\(localeTag, now\)/);
  assert.doesNotMatch(page, /hour: "2-digit"/, "the header's time has no leading zero either");
});

// ---- A. Quick Access > Core ----

test("A. the /core/quick answer: every part optional, unknown values refused, a feature not supported hides", () => {
  const quick = load("coreQuickPanel.ts");
  assert.equal(quick.parseCoreQuick(null), null);
  assert.equal(quick.parseCoreQuick([]), null);
  const full = quick.parseCoreQuick({
    hdr: { supported: true, on: true },
    overlay: { supported: true, levels: ["off", "fps", "compact", "full", "rainbow"], level: "compact" },
    game: { appId: 1245620, name: "ELDEN RING\u0007", supported: { frameLimit: true, antiLag: true, lossless: false, hdr: true },
      profile: { enabled: true, frameLimit: 999, antiLag: true, lossless: "yes", hdr: false } },
  });
  assert.deepEqual(plain(full.overlay), { supported: true, levels: ["off", "fps", "compact", "full"], level: "compact" });
  assert.equal(full.game.name, "ELDEN RING", "control characters dropped");
  assert.equal(full.game.profile.frameLimit, 240, "the frame limit is capped");
  assert.equal(full.game.profile.lossless, false, "only true is true");
  assert.deepEqual(plain(quick.quickFeatures(full)), { hdr: true, overlay: true, perGame: true });
  assert.deepEqual(plain(quick.quickFeatures(quick.parseCoreQuick({ hdr: { supported: false, on: true }, overlay: { supported: true, levels: ["off"], level: "off" },
    game: { appId: null, supported: { frameLimit: true } } }))), { hdr: false, overlay: false, perGame: false }, "unsupported, one level, no game: all hidden");
  assert.deepEqual(plain(quick.quickFeatures(null)), { hdr: false, overlay: false, perGame: false }, "no endpoint: nothing shown");
  assert.equal(quick.frameLimitValue(0), null, "0 is unlimited");
  assert.equal(quick.frameLimitValue(7), quick.FRAME_LIMIT.lowest);
  assert.equal(quick.frameLimitValue(60), 60);
  assert.deepEqual(plain(quick.OVERLAY_LEVELS), ["off", "fps", "compact", "full"]);
});

test("A. the panel: header, update line, audio card, toggles, overlay, per-game, controller and Jarvis; it fits at 1080p and 4K", () => {
  const quick = load("coreQuickPanel.ts");
  // 3.4.15 (item 27): Display and TV picture are rows that open a pane (so the panel still fits on one screen).
  assert.deepEqual(plain(quick.QUICK_ROWS), ["header", "updates", "audio", "toggles", "display", "tv", "overlay", "per-game", "controller", "jarvis"]);
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  for (const [height, scale] of [[1080, 1], [2160, 2]]) {
    assert.ok(quick.fitsOnScreen(tallest, height, scale));
    assert.ok(quick.GAME_PANE_HEIGHT + quick.PANEL_CHROME.padding <= quick.quickAccessContentHeight(height, scale), "the per-game pane fits too");
  }
  const center = source("ControlCenter.tsx");
  const panel = center.slice(center.indexOf("function QuickPanel("), center.indexOf("function PerGamePane("));
  // No logo, no Windows power mode, no Sleep/Restart/Shut down row (Power is the header's icon), no All settings row.
  assert.doesNotMatch(center, /CoreLockup|data-core-control-lockup/);
  assert.doesNotMatch(panel, /parts\.quick\.profile|row\("all-settings"|row\("health-entry"/);
  assert.match(panel, /data-core-quick-icon="settings"/);
  assert.match(panel, /data-core-quick-icon="power"[^\n]*openPowerMenu\(\)/);
  // 3.4.9 (N8, tour 52): one title, Steam's own (plain "Core", no logo); the header row has no second "Core".
  assert.doesNotMatch(panel, /<span className="ph-quick-title">Core<\/span>/);
  assert.match(source("index.tsx"), /return on \? <span className="core-qam-title" style=\{\{ \.\.\.CORE_QAM_TITLE_STYLE, color: "#FFFFFF" \}\}>Core<\/span>/);
  assert.doesNotMatch(source("index.tsx").slice(source("index.tsx").indexOf("function CoreTitle("), source("index.tsx").indexOf("const playhubTitle")), /PlayhubIcon/);
  // The overlay control: segments outrank Core's row rule (html + five classes against four and an element) and size
  // to their words, so "Compact" is never cut and the active one is crimson.
  assert.match(center, /\.ph-segmented\{display:flex;flex-wrap:nowrap/);
  assert.match(center, /\nhtml \.ph-controls \.ph-segmented \.ph-segment\.DialogButton\{flex:1 1 auto!important;[^\n]*white-space:nowrap;overflow:visible;text-overflow:clip/);
  // 3.4.15 (item 28): the chosen segment is the tab rule's open tab: raised, white, the one short line inside it.
  assert.match(center, /html \.ph-controls \.ph-segmented \.ph-segment\.DialogButton\.on\{background-color:\$\{CORE\.gunmetalRaised\}!important;\$\{coreFocusLine\(\)\};color:\$\{CORE\.white\}!important\}/);
  assert.doesNotMatch(center, /\.ph-segment\{[^}]*text-overflow:ellipsis/);
  assert.match(panel, /className="ph-quick-alerts"/, "the alert count, right-aligned");
  // 3.4.15 (item 28): the volume is the paired TV's own while the output is that TV, Windows' otherwise.
  assert.match(panel, /\{parts\.quick\.sound\}\s*\{tvOutput \? <div className="ph-quick-slider" data-core-quick-toggle="tv-volume">[\s\S]*?: parts\.quick\.volume\}/, "audio output and volume in one card");
  // The toggles use the existing endpoints: the microphone (Voice) and Stream mode's Keep TV out.
  assert.match(panel, /call<\[string\], VoiceAnswer>\("core_voice_mic", mute \? "mute" : "unmute"\)/);
  assert.match(panel, /call<\[boolean\], StreamAnswer>\("core_stream_keep_tv_out", on\)/);
  assert.match(panel, /setCoreQuick\(\{ hdr: on \}\)/);
  assert.match(panel, /setCoreQuick\(\{ overlay: level \}\)/);
  assert.match(center, /setCoreQuickGame\(\{ appId: game\.appId, \.\.\.patch \}\)/);
  // Order on screen: header, updates, audio, toggles, overlay, per-game, controller, Jarvis.
  const order = ['className="ph-quick-header"', 'row("updates"', 'data-core-quick="audio"', 'data-core-quick="toggles"', 'data-core-quick="overlay"', 'row("per-game"', 'row("controller"', 'row("jarvis"']
    .map(piece => { const at = panel.indexOf(piece); assert.ok(at > 0, piece); return at; });
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // Each toggle only when its feature answers.
  assert.match(panel, /\{voice \? <QuickToggle id="mic"/);
  assert.match(panel, /\{hdr \? <QuickToggle id="hdr"/);
  assert.match(panel, /\{stream \? <QuickToggle id="stream"/);
  // The per-game pane: Back, the profile switch, the frame limit, Anti-Lag, Lossless Scaling and HDR, each when supported.
  const pane = center.slice(center.indexOf("function PerGamePane("), center.indexOf("function openPowerMenu("));
  for (const piece of ['data-core-quick-icon="back"', 'id="game-profile"', "game.supported.frameLimit ?", "game.supported.antiLag ?", "game.supported.lossless ?", "game.supported.hdr ?"])
    assert.ok(pane.includes(piece), piece);
  // The cards hold Steam's slider strictly inside; one type size with the other panels; the no-scroll hold stays.
  assert.match(center, /\.ph-quick-card \[class\*="Field"\],\.ph-quick-card \[class\*="FieldChildren"\],\.ph-quick-card \[class\*="SliderControl"\]\{min-width:0!important;max-width:100%!important;margin-left:0!important;margin-right:0!important/);
  assert.match(center, /\n\.ph-quick-card\{background:[^\n]*overflow-x:clip\}/);
  assert.match(center, /\.ph-quick\{gap:6px;font-size:15px\}/);
  assert.match(center, /const stopHold=holdTopWhileFits\(onboardingRoot\.current\);/);
  // The agent calls go through api.ts's helpers.
  const api = source("api.ts");
  assert.match(api, /request<unknown>\("\/core\/quick"/);
  assert.match(api, /post<unknown>\("\/core\/quick", change\)/);
  assert.match(api, /post<unknown>\("\/core\/quick\/game", change\)/);
  const qs = source("quickSettings/index.tsx");
  assert.match(qs, /hdr: \{ supported: hdr\.available === true && hdr\.supported === true, on: Boolean\(hdr\.enabled\), set: onHdr \}/, "HDR falls back to Windows' switch");
});

test("A. words: the 3.4.8 panel and Dashboard words in Core's 12 languages; no plumbing", () => {
  const words = load("core348DashLocale.ts");
  assert.deepEqual(plain(words.qam348Languages), LANGUAGES);
  assert.deepEqual(plain(words.dash348Languages), LANGUAGES);
  for (const language of LANGUAGES) {
    for (const [key, value] of Object.entries(words.qam348Copy(language))) assert.ok(typeof value === "string" && value.trim(), `qam ${language}.${key}`);
    for (const [key, value] of Object.entries(words.dash348Copy(language))) assert.ok(typeof value === "string" && value.trim(), `dash ${language}.${key}`);
    const all = JSON.stringify([words.qam348Copy(language), words.dash348Copy(language)]);
    assert.doesNotMatch(all, /Decky|Playhub|CSS Loader|\bsir\b/i, language);
    assert.match(words.dash348Copy(language).removeBody, /\{name\}/);
    assert.match(words.dash348Copy(language).tryThis, /\{step\}/);
  }
  assert.equal(words.qam348Copy("en").keepTvOut, "Keep TV out");
  assert.equal(words.fill348("Try this: {step}", { step: "Restart" }), "Try this: Restart");
});

// ---- B. The Core Dashboard ----

test("B14. the UI starfield behind the Dashboard; cards at about 90% gunmetal; every Settings subpage in a rounded card", () => {
  const page = source("DashboardPage.tsx");
  assert.match(page, /<style>\{\(\(DFL as any\)\.coreClassSelectors\?\.\(STYLE\) \?\? STYLE\)\}<\/style>\s*\{\/\*[^*]*\*\/\}\s*<CoreStars \/>/);
  assert.match(page, /export const DASH_CARD_OPACITY = 0\.9;/);
  assert.match(page, /\.ph-dashboard \.ph-tile, \.ph-dashboard \.ph-history-card, \.ph-dashboard \.ph-system-block/);
  const center = source("ControlCenter.tsx");
  assert.match(center, /export const SETTINGS_IN_CARD: readonly string\[\] = \["display", "power", "controller", "voice", "home-assistant", "notifications", "look"\];/);
  assert.match(center, /<div className="ph-settings-card" data-core-settings-card=\{category\}>/);
  // 3.4.15 (item 18, option B): no gunmetal card; the rows sit on the Starfield.
  assert.match(center, /\.ph-controls-page \.ph-settings-card\{background:transparent;border-radius:\$\{CORE_RADII\.panel\}px/);
});

test("B15. Usage: CPU, GPU and Memory on top, disks and network below, a crimson sparkline with a soft fill, the telemetry strip", () => {
  const page = source("DashboardPage.tsx");
  const span = (() => { const code = page.slice(page.indexOf("export function usageLowerSpan"), page.indexOf("// 3.4.8 (queue 14, spec §5): the cards over"));
    const exports = {}; vm.runInNewContext(ts.transpileModule(code, { compilerOptions }).outputText, { exports, Math, Number }); return exports.usageLowerSpan; })();
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(span), [12, 6, 4, 3, 3, 3], "one disk and the network: two wide tiles");
  assert.match(page, /\{ key: "cpu", row: 1,/); assert.match(page, /\{ key: "gpu", row: 1,/); assert.match(page, /\{ key: "memory", row: 1,/);
  assert.match(page, /\{ key: "network", row: 2,/);
  assert.ok(page.indexOf('key: `disk:${disk.name}`, row: 2') < page.indexOf('{ key: "network", row: 2,'), "disks before the network");
  assert.match(page, /\.ph-usage-grid \.ph-history-card \{ grid-column: span 4; \}/);
  assert.match(page, /\.ph-history-card\.ph-focus \.ph-history-chart polyline, \.ph-history-card:focus \.ph-history-chart polyline \{ stroke: \$\{CORE\.crimson\}; \}/);
  assert.match(page, /<polygon className="ph-spark-fill" points=\{`0,40 \$\{points\} 182,40`\}/);
  assert.match(page, /className="ph-telemetry" data-ph-telemetry=\{telemetry\.key\}/);
});

test("B16/67. Updates: a compact two-column plugin list; Steam's updates move from Settings > Power to the Updates page", () => {
  const panel = source("CoreUpdatesPanel.tsx");
  assert.match(panel, /\.core-updates-plugins-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(panel, /className="core-updates-plugins-grid" flow-children="grid"/);
  // 3.4.16 (G8): the Updates page is in Steam Settings > Core (coreSettingsMerge.tsx SectionPage).
  const merge = source("coreSettingsMerge.tsx");
  const updates = merge.slice(merge.indexOf("function SectionPage("), merge.indexOf("function corePage("));
  const at = piece => { const index = updates.indexOf(piece); assert.ok(index > 0, piece); return index; };
  assert.ok(at("<CoreUpdatesPanel") < at("<WindowsUpdatesSection") && at("<WindowsUpdatesSection") < at('category: "steam-updates"'), "Core and plugins, Windows, then Steam");
  const center = source("ControlCenter.tsx");
  assert.match(center, /"steam-updates": steamUpdates \?\? null,/);
  assert.match(center, /power: view === "page" \? <PowerPage locale=\{locale\} streamSleep=\{powerExtras\} updateNight=\{updateNight\} \/> : <>[\s\S]*?\{steamUpdates && <div className="ph-power-updates"/, "Power on the Dashboard no longer shows them");
  const hub = load("dashboardSections.ts");
  assert.equal(hub.settingsUpdateSentence("en", "Steam is up to date."), "Steam is up to date. Core looks after Steam's updates: Settings › Core › Updates.");
  for (const language of hub.hubLanguages) assert.doesNotMatch(hub.settingsUpdateSentence(language, "x"), /Power|Alimentazione|Energ|Питание|Живлення|电源|電源|전원|पावर/, language);
});

test("B34/68/72. the A hint names the action; the left column scrolls back to its top; one selection marker (the left bar)", () => {
  const page = source("DashboardPage.tsx");
  const nav = page.slice(page.indexOf("function SectionNav("), page.indexOf("function AppIcon("));
  assert.match(nav, /onOKActionDescription=\{actions\.open\}/);
  assert.doesNotMatch(nav, /onOKActionDescription=\{words\[id\]\}/);
  // 3.4.16 (G8): the Dashboard has no Settings pane (Steam Settings > Core holds every category).
  assert.doesNotMatch(page, /function SettingsPane\(/);
  assert.match(page, /if \(rows\[0\] === item\) \{ list\.scrollTo\?\.\(\{ top: 0 \}\);/);
  assert.match(nav, /onFocus=\{revealInList\}/);
  // 3.4.10: one selection marker still the left bar; focus is the focus standard's row (grey, the crimson bar).
  assert.match(page, /\.ph-settings-cat\.ph-focus, \.ph-settings-cat:focus, \.ph-system-action\.ph-focus, \.ph-system-action:focus,[^{]*\{ \$\{coreFocus\("row"\)\}; \}/);
});

test("B37. pages that scroll fade out at the bottom", () => {
  const page = source("DashboardPage.tsx");
  // 3.4.9 (N6, tour 54-67): only a box that scrolls and has more below fades; never a card that fits or a page at its end.
  assert.match(page, /:is\(\.ph-pane, \.ph-settings-body, \.ph-settings-cats, \.ph-nav\)\[data-ph-more-below\] \{ -webkit-mask-image: linear-gradient\(180deg, \$\{CORE\.black\} 0, \$\{CORE\.black\} calc\(100% - \$\{DASH_FADE_PX\}px\), transparent 100%\)/);
  assert.doesNotMatch(page, /\n  \.ph-pane, \.ph-settings-body, \.ph-settings-cats, \.ph-nav \{ -webkit-mask-image/, "no unconditional fade");
  assert.match(page, /box\.toggleAttribute\(DASH_FADE_ATTRIBUTE, want\)/);
  const tasks = load("dashboardTasks.ts");
  assert.equal(tasks.moreBelow(0, 600, 600), false, "fits: no fade");
  assert.equal(tasks.moreBelow(0, 600, 603), false, "a rounding pixel is not more content");
  assert.equal(tasks.moreBelow(0, 600, 900), true, "more below");
  assert.equal(tasks.moreBelow(300, 600, 900), false, "at the end");
  assert.equal(tasks.moreBelow(299.4, 600, 900), false, "at the end, fractional scroll");
});

test("B35/69. Plugins lists every installed plugin; update where Core can; remove only through the loader's own uninstall", () => {
  const list = load("corePluginsList.ts");
  const installed = [
    { name: "Playhub", version: "3.0.0" }, { name: "Awesome Mix", version: "1.3.0" }, { name: "CSS Loader", version: "2.1.1" },
    { name: "TabMaster", version: "2.6.0", disabled: true }, { name: "Homebrew Thing", version: "0.1.0" }, { name: "Awesome Mix", version: "1.3.0" },
  ];
  const forks = [{ id: "eternal-mix", name: "Awesome Mix", state: "update", pluginName: "Awesome Mix", installedName: "Awesome Mix", latestVersion: "1.4.0" }];
  const catalog = [{ name: "CSS Loader", installFolder: "SDH-CssLoader", version: "2.2.0" }, { name: "TabMaster", version: "2.6.0" }];
  const rows = plain(list.pluginListRows(installed, forks, catalog));
  assert.deepEqual(rows.map(row => row.name), ["Awesome Mix", "CSS Loader", "Homebrew Thing", "TabMaster"], "Core itself left out, duplicates once, updates first");
  assert.equal(rows[0].kind, "fork"); assert.deepEqual(rows[0].update, { version: "1.4.0" });
  assert.equal(rows[1].kind, "store"); assert.deepEqual(rows[1].update, { version: "2.2.0" });
  assert.equal(rows[2].kind, "other"); assert.equal(rows[2].update, undefined);
  assert.equal(rows[3].disabled, true); assert.equal(rows[3].update, undefined, "same version: no update");
  assert.ok(rows.every(row => row.removable));
  const section = source("CorePluginsSection.tsx");
  assert.match(section, /requestDeckyUninstall\(row\.installedName, row\.name, words\.remove, fill348\(words\.removeBody, \{ name: row\.name \}\)\)/);
  assert.match(section, /installForkUpdate\(row\.fork,/);
  assert.match(section, /await requestDeckyInstall\(plugin, artifact, readInstalledPlugins\(\)\);/, "store plugins through the store's own path (it never replaces a fork)");
  assert.equal((section.match(/\{forkText\.hint\}/g) ?? []).length, 1, "the sentence once");
  const page = source("DashboardPage.tsx");
  const pane = page.slice(page.indexOf("function PluginsPane("), page.indexOf("function SystemPane("));
  assert.doesNotMatch(pane, /text\.hint/, "the pane no longer repeats it");
});

test("B36. plain words: no Home Assistant event slugs, no Vibepollo, \"Swipe typing\" once", () => {
  const report = load("batchTwoReport.ts");
  const lines = report.automationLines({ rules: [{ id: "lights", enabled: true, trigger: "game-start", actions: ["ha-event"], event: "game-start" }] }, "en");
  assert.deepEqual(plain(lines), ["When a game starts: tell Home Assistant"]);
  for (const language of LANGUAGES) assert.doesNotMatch(JSON.stringify(report.ruleSwitches({ rules: [{ id: "x", enabled: true, trigger: "stream-on", actions: ["ha-event"], event: "stream-on" }] }, language)), /stream-on|\{event\}/, language);
  const stream = load("streamReport.ts");
  const view = stream.streamView({ active: true, detected: true, source: "apollo", apollo: { installed: true, running: true, virtualDisplay: true, flavour: "vibepollo" } }, "en");
  assert.doesNotMatch(JSON.stringify(plain(view)), /Vibepollo/);
  const typing = source("SwipeTypingSection.tsx");
  assert.equal((typing.match(/\{text\.typing\}/g) ?? []).length, 1, "the section title only");
  assert.doesNotMatch(typing, /label=\{text\.typing\}/);
});

test("B71. System: the everyday settings, then one Advanced row with the rest; nothing removed", () => {
  // 3.4.16 (G8): System is a page of Steam Settings > Core (CoreSystemPage.tsx), moved whole.
  const system = source("CoreSystemPage.tsx");
  const at = piece => { const index = system.indexOf(piece); assert.ok(index > 0, piece); return index; };
  assert.ok(at('settings("system")') < at('data-core-system="advanced"') && at('data-core-system="advanced"') < at('settings("system-advanced")'));
  for (const piece of ["<UiTourRow", "core_repair_restart_plugins", "replayPlayhubOnboarding", 'data-core-system="about"']) at(piece);
  assert.ok(at("{advancedOpen ? <>") < at("<UiTourRow"), "the tour and repair under Advanced");
  const center = source("ControlCenter.tsx");
  const advanced = center.slice(center.indexOf('"system-advanced": <>'), center.indexOf('"steam-updates":'));
  for (const piece of ["{advanced}", "{store}", "<QamSettings", "{parts.sections.agent}"]) assert.ok(advanced.includes(piece), piece);
  const index = source("index.tsx");
  assert.match(index, /advanced=\{status && view === "page" \? <><SwipeTypingSection locale=\{locale\} \/><ControlsSection locale=\{locale\} \/><\/> : null\}/);
  assert.match(index, /\{status && view !== "page" && <SwipeTypingSection locale=\{locale\} \/>\}/, "Quick Access's tour still shows it");
});

// ---- D. Health: every red row suggests a fix ----

test("D70. Health: a red row's fix is a button when the agent names an action, else one plain step", () => {
  const health = load("healthReport.ts");
  const actions = [{ id: "display-restore", label: "Restore display settings", fix: false }];
  assert.deepEqual(plain(health.rowFix({ id: "tv", level: "attention", state: "x", fix: { action: "display-restore" } }, actions)),
    { action: { id: "display-restore", label: "Restore display settings", fix: true } }, "a known action keeps its words");
  assert.deepEqual(plain(health.rowFix({ id: "tv", level: "attention", state: "x", suggestion: { action: "tv-wake", label: "Wake the TV", step: "Turn the TV on." } })),
    { action: { id: "tv-wake", label: "Wake the TV", fix: true }, step: "Turn the TV on." });
  assert.deepEqual(plain(health.rowFix({ id: "pc", level: "attention", state: "x", fix: "Free up\u0000 space   on C:" })), { step: "Free up space on C:" });
  assert.equal(health.rowFix({ id: "pc", level: "attention", state: "x", fix: { action: "bad id!" } }), undefined, "an unsafe id without a step: nothing");
  assert.equal(health.rowFix({ id: "pc", level: "attention", state: "x", fix: { action: "new-thing" } }), undefined, "a new action needs its label");
  assert.equal(health.rowFix({ id: "pc", level: "attention", state: "x", data: { fix: "emu-fix-x" } }), undefined, "data.fix stays the emulator rows' action id");
  assert.equal(health.rowFix({ id: "pc", level: "attention", state: "x", fix: "x".repeat(400) }).step.length, 240);
  const section = source("HealthSection.tsx");
  assert.match(section, /if \(line\.fix\?\.action && !fixes\.some\(action => action\.id === line\.fix!\.action!\.id\)\) fixes\.push\(line\.fix\.action\);/);
  assert.match(section, /const step = fixes\.length === 0 && line\.fix\?\.step \? line\.fix\.step : "";/);
  assert.match(section, /tryThis=\{dash348Copy\(locale\)\.tryThis\}/);
});

// ---- 66. Core's settings in Steam's Settings page (approved Dec 5: Core's group at the top, Health and Updates as links) ----

const steamPages = (separator = true) => [
  { title: "System", route: "/settings/system", content: "system" },
  { title: "Security", route: "/settings/security", content: "security" },
  { title: "Notifications", route: "/settings/notifications", content: "notifications" },
  { title: "Display", route: "/settings/display", content: "display" },
  ...(separator ? ["separator"] : []),
  { title: "Audio", route: "/settings/audio", content: "audio" },
  { title: "Controller", route: "/settings/controller", content: "controller" },
  { title: "Downloads", route: "/settings/downloads", content: "downloads" },
];

test("66. Steam's settings list is recognised by its shape, never by its words", () => {
  const model = load("coreSettingsMergeModel.ts");
  assert.ok(model.isSettingsPages(steamPages()));
  assert.ok(model.isSettingsPages(steamPages().map(page => page === "separator" ? page : { ...page, title: "Système" })), "any language");
  assert.ok(!model.isSettingsPages(steamPages().slice(0, 3)), "too short to be Settings");
  assert.ok(!model.isSettingsPages([...steamPages(), { title: "Odd" }]), "an entry with no content or route");
  assert.ok(!model.isSettingsPages([...steamPages(), 42]));
  assert.ok(!model.isSettingsPages("pages"));
  assert.equal(model.pageKey({ title: "x", route: "/settings/audio/" }), "audio");
  assert.equal(model.pageKey({ title: "x", identifier: "Controller", content: 1 }), "controller");
  assert.equal(model.routePrefix(steamPages()), "/settings/");
  assert.equal(model.routePrefix([{ title: "a", content: 1 }]), undefined);
});

test("66. the merged list: Core's group first (Health and Updates as links), a separator, Steam's pages with Core's cards above the matching four", () => {
  const model = load("coreSettingsMergeModel.ts");
  const calls = [];
  const merged = plain(model.mergeSettingsPages(steamPages(), {
    corePage: (id, route) => ({ title: `core ${id}`, content: `page ${id}`, ...(route ? { route } : {}) }),
    mergedContent: (category, steam) => { calls.push(category); return `${category} card + ${steam}`; },
  }));
  const ids = merged.map(entry => entry === "separator" ? "|" : entry.identifier ?? entry.route);
  // 3.4.15 (item 26): Plugins joins the links (the plugin store and the plugins' settings, no Quick Access tab any more).
  // 3.4.16 (G8): Updates, Plugins, Health and System are pages of their own (the Dashboard is retiring).
  assert.deepEqual(ids.slice(0, 9), ["core-voice", "core-home-assistant", "core-look", "core-power", "core-updates", "core-plugins", "core-health", "core-system", "|"], "Core's group at the top");
  assert.equal(merged[0].route, "/settings/core-voice", "Core's pages get routes beside Steam's");
  assert.deepEqual(merged.slice(9).map(entry => entry === "separator" ? "|" : entry.title), ["System", "Security", "Notifications", "Display", "|", "Audio", "Controller", "Downloads"], "Steam's order kept");
  assert.equal(merged.find(entry => entry.title === "Audio").content, "sound card + audio");
  assert.equal(merged.find(entry => entry.title === "Display").content, "display card + display");
  assert.equal(merged.find(entry => entry.title === "Controller").content, "controller card + controller");
  assert.equal(merged.find(entry => entry.title === "Notifications").content, "notifications card + notifications");
  assert.equal(merged.find(entry => entry.title === "System").content, "system", "other Steam pages untouched");
  assert.deepEqual(calls.sort(), ["controller", "display", "notifications", "sound"]);
  // Each Core category is drawn once: in the group or above its Steam page, never both.
  const noAudio = plain(model.mergeSettingsPages(steamPages(false).filter(page => page.title !== "Audio"), {
    corePage: id => ({ title: id, content: id }), mergedContent: (category, steam) => `${category}+${steam}` }));
  assert.deepEqual(noAudio.filter(entry => entry.identifier).map(entry => entry.identifier),
    ["core-voice", "core-home-assistant", "core-look", "core-power", "core-sound", "core-updates", "core-plugins", "core-health", "core-system"], "a missing Steam page: Core's card joins the group");
  assert.ok(!noAudio.includes("separator"), "no separator unless Steam's own list uses them");
  // Already merged, or not Settings: no plan, Steam's page as it is.
  assert.equal(model.mergeSettingsPages(merged, { corePage: () => ({}), mergedContent: () => "" }), undefined);
  assert.equal(model.mergeSettingsPages([{ title: "a", content: 1 }], { corePage: () => ({}), mergedContent: () => "" }), undefined);
});

test("3.5 (tour 31): Core's controller settings sit on Steam's Controller page whatever its route name; the group has no Controller row", () => {
  const model = load("coreSettingsMergeModel.ts");
  for (const controller of [{ title: "Controller", route: "/settings/gamecontroller", content: "c" }, { title: "Controller", identifier: "ControllerSettings", content: "c" },
    { title: "Controller", route: "/settings/gamepad", content: "c" }]) {
    const pages = steamPages().map(page => page !== "separator" && page.title === "Controller" ? controller : page);
    const plan = model.planMerge(pages);
    assert.ok(!plan.group.includes("controller"), `${controller.route ?? controller.identifier}: no Controller row in Core's group`);
    assert.equal(plan.merged[pages.indexOf(controller)], "controller", "Core's card on Steam's page");
  }
  const none = model.planMerge(steamPages().filter(page => page === "separator" || page.title !== "Controller"));
  assert.ok(none.group.includes("controller"), "no Steam Controller page: Core's controller settings join the group");
  assert.ok(!model.matchesCategory(model.MERGED_CATEGORIES[0], "controller"), "sound does not take the controller page");
});

test("66. the list is found anywhere in the rendered tree; nothing found leaves the tree alone", () => {
  const model = load("coreSettingsMergeModel.ts");
  const el = (type, props) => ({ $el: true, type, props });
  const isElement = node => !!node && node.$el === true;
  const clone = (element, children) => ({ ...element, props: { ...element.props, children } });
  const sidebar = el("Sidebar", { pages: steamPages() });
  const tree = el("div", { children: [el("header", { children: "x" }), el("main", { children: el("section", { children: sidebar }) })] });
  const found = model.findSettingsPages(tree, isElement, clone);
  assert.equal(found.element, sidebar);
  const replaced = found.replace("MERGED");
  assert.equal(replaced.props.children[1].props.children.props.children, "MERGED");
  assert.equal(tree.props.children[1].props.children.props.children, sidebar, "Steam's elements are never changed");
  assert.equal(model.findSettingsPages(el("div", { children: [el("p", { pages: ["a"] })] }), isElement, clone), undefined);
});

test("66. the route patch: anchored on structure, safe fallbacks, one column per page, the gear, the Dashboard's Settings kept", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /export const SETTINGS_ROUTES = \["\/settings", "\/settings\/:category", "\/settings\/:page"\];/);
  assert.match(merge, /routerHook\?\.addPatch\?\.\(path,/);
  assert.match(merge, /const found = findSettingsPages\(tree, isElement, clone\);/);
  assert.match(merge, /if \(!merged\) return native;/, "no plan: Steam's sidebar");
  assert.match(merge, /<Boundary fallback=\{native\} pages=\{merged\}>\{cloneElement\(native, \{ pages: merged \}\)\}<\/Boundary>/, "a draw error: Steam's sidebar");
  assert.match(merge, /<Boundary fallback=\{null\}><Pane category=\{category\} locale=\{locale\} \/><\/Boundary>/, "a Core card that throws: Steam's fields alone");
  assert.match(merge, /catch \(error\) \{ console\.warn\("\[Core\] Steam Settings left as they are", error\); return tree; \}/);
  // No setting written twice: every card is the Dashboard's own settings pane (ControlCenter's page view).
  assert.match(merge, /const render = dashboardPanes\(\)\.settings;/);
  // One column: Core's card, then Steam's own content; a link is one button and opens nothing on focus.
  assert.match(merge, /<Focusable className="core-settings-merged" flow-children="column" data-core-settings-page=\{category\}>\s*<CoreCard [^\n]*\/>\s*<SteamCard [^\n]*>\{steam as any\}<\/SteamCard>/);
  assert.match(merge, /<DialogButton onClick=\{\(\) => \{ openDashboardAt\(id\); \}\}>/);
  assert.doesNotMatch(merge, /useEffect\([^)]*openDashboardAt/, "a link never opens by itself");
  const index = source("index.tsx");
  assert.match(index, /installOptionalHook\("Settings merge", \(\) => installSettingsMerge\(\(\) => currentLocale\)\)/);
  assert.match(index, /stopSettingsMerge,/);
  // The Core Dashboard keeps its Settings section this release.
  const hub = load("dashboardSections.ts");
  assert.equal(plain(hub.DASHBOARD_SECTIONS)[0], "settings");
  const words = load("core348DashLocale.ts");
  for (const language of LANGUAGES) for (const key of ["linkHealth", "linkUpdates", "open", "updatesTitle", "soundCore", "soundSteam", "displayCore", "displaySteam", "controllerCore", "controllerSteam", "notificationsCore", "notificationsSteam"]) assert.ok(words.dash348Copy(language)[key], `${language}.${key}`);
});

test("66 (review): no seams, plain titles, one control per subject, the real emblem, Updates & plugins as a link", () => {
  const model = load("coreSettingsMergeModel.ts");
  assert.ok(model.isAudioOutputHandler("e=>SteamClient.System.Audio.SetDefaultAudioDevice(e.data)"));
  assert.ok(model.isAudioOutputHandler("function(t){this.props.settings.SetOutputDevice(t)}"));
  assert.ok(!model.isAudioOutputHandler("e=>SetUISoundsVolume(e)"), "UI sounds stay");
  assert.ok(!model.isAudioOutputHandler(""));
  assert.ok(model.isFieldRowClass("gamepaddialog_Field_S-_La gamepaddialog_WithBottomSeparator_x"));
  assert.ok(!model.isFieldRowClass("gamepaddialog_FieldChildren_14_HB"));
  assert.ok(!model.isFieldRowClass("gamepaddialog_FieldLabel_3b0U-"));
  const merge = source("coreSettingsMerge.tsx");
  assert.doesNotMatch(merge, /"CORE"|"STEAM"|Steam \+ Core|coreCard/, "no badges or tags");
  assert.match(merge, /<CoreCard category=\{category\} locale=\{locale\} title=\{words\[`\$\{category\}Core`\]\} \/>\s*<SteamCard category=\{category\} title=\{words\[`\$\{category\}Steam`\]\}>/);
  assert.match(merge, /\.core-settings-steam \[class\*="Field"\]\{background:transparent!important\}/);
  assert.match(merge, /const usable = !!picker && !picker\.hasAttribute\("disabled"\)/, "Steam's picker hides only while Core's is usable");
  assert.match(merge, /if \(!usable\) row\.removeAttribute\("data-core-redundant"\)/, "and comes back when it is not");
  // 3.5 (tour 31): each page of Core's group has its own monochrome icon, not the Core emblem on every row.
  assert.doesNotMatch(merge, /CoreEmblem/);
  assert.match(merge, /icon: groupIcon\(id\)/);
  assert.deepEqual({ ...model.GROUP_ICONS }, { voice: "mic", "home-assistant": "house", look: "palette", power: "power", health: "heart-pulse", updates: "download", plugins: "plug", system: "chip",
    sound: "speaker", display: "display", controller: "gamepad", notifications: "bell" });
  for (const id of model.CORE_GROUP) assert.ok(model.GROUP_ICONS[id], `${id} has an icon`);
  for (const { category } of model.MERGED_CATEGORIES) assert.ok(model.GROUP_ICONS[category], `${category} has an icon (when it joins the group)`);
  assert.match(merge, /\[coreUpdatesCopy\(locale\)\.core, forkUpdatesCopy\(locale\)\.title, windowsUpdatesCopy\(locale\)\.title, steamUpdateCopy\(locale\)\.title\]/);
  assert.match(source("quickSettings/index.tsx"), /output: <div data-core-audio-output="">\{outputControl\}<\/div>/);
  const words = load("core348DashLocale.ts");
  assert.deepEqual(["soundCore", "soundSteam", "displayCore", "displaySteam"].map(key => words.dash348Copy("en")[key]), ["Sound", "UI sounds", "TV & HDR", "Scaling"]);
  // One control per subject in the page view (Dashboard and Steam Settings alike).
  const center = source("ControlCenter.tsx");
  assert.match(center, /\{view !== "page" && micGroup\}/, "Sound keeps output and mixer");
  assert.match(center, /voice: view === "page" \? <>\{micGroup\}\{voice \?\? null\}<\/> : voice \?\? null,/, "the microphone lives in Voice");
  assert.match(center, /\{view === "page" && <PerformanceExtras locale=\{locale\} \/>\}/, "overlay and this game's settings under Display & performance");
  assert.match(center, /power: view === "page" \? <PowerPage locale=\{locale\} streamSleep=\{powerExtras\} updateNight=\{updateNight\} \/>/, "3.5: Power is the sleep animation, sleep after streaming, update night and TV power (no duplicate action bar)");
  assert.match(center.slice(center.indexOf('"system-advanced": <>'), center.indexOf('"steam-updates":')), /<DeviceSettings locale=\{locale\}/, "the device panel under Advanced");
  const index = source("index.tsx");
  assert.match(index, /updateNight=\{status && view === "page" \? <UpdateNightCard locale=\{locale\} \/> : null\}/);
  assert.match(index, /\{status && view !== "page" && <UpdateNightCard locale=\{locale\} \/>\}/);
});
