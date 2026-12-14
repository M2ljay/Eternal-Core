import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import path from "node:path";
import ts from "typescript";

// Eternal Core 3.4.5 (the 3.4.4 UI Tour's fixes and the approved improvements): pure modules loaded on their own,
// wiring checked by its shape.
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  const require = name => {
    if (!name.startsWith(".")) return {};
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
    for (const ext of [".ts", ".tsx"]) { try { readFileSync(new URL(`../src/${target}${ext}`, import.meta.url)); return load(target + ext); } catch { /* Next. */ } }
    return {};
  };
  vm.runInNewContext(code, { exports, require, Map, Set, WeakMap, Array, Object, JSON, Math, Number, String, RegExp, Date, Promise, Symbol, Error, TypeError,
    Intl, setTimeout, clearTimeout, console: { ...console, info: () => {} }, globalThis: {} });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const saverFile = file => readFileSync(new URL(`../screensaver/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value ?? null));

// ---- 1. The Quick panel's update notice ----

test("1. a plugin Decky already has at the release's version is no longer waiting; the notice is re-read and cleared", () => {
  const updates = load("coreUpdates.ts"), forks = load("forkUpdates.ts");
  const rows = forks.parseForkRows({ forks: [
    { id: "eternal-armory", name: "Armory", state: "update", installedVersion: "1.3.0", pluginName: "Armory", folder: "eternal-armory", latestVersion: "1.3.1" },
    { id: "eternal-mix", name: "Awesome Mix", state: "update", installedVersion: "1.2.0", pluginName: "Awesome Mix", installedName: "Awesome Mix", folder: "eternal-mix", latestVersion: "1.2.1" },
    { id: "eternal-forge", name: "Forge", state: "update", installedVersion: "1.21.0", pluginName: "Forge", folder: "eternal-forge", latestVersion: "1.22.0" },
  ] });
  const settled = updates.settleForks(rows, [{ name: "Armory", version: "1.3.1" }, { name: "Awesome Mix", version: "1.2.2" }, { name: "Forge", version: "1.21.0" }]);
  assert.deepEqual(plain(updates.waitingItems(undefined, settled)).map(item => item.name), ["Forge"], "installed ones drop out, the one still behind stays");
  assert.deepEqual(plain(updates.waitingItems(undefined, updates.settleForks(rows, rows.map(row => ({ name: row.pluginName, version: row.latestVersion }))))), [], "nothing waiting: no row");
  assert.equal(plain(updates.settleForks(rows, [{ name: "Armory", version: "nonsense" }]))[0].state, "update", "an unreadable version changes nothing");
  const center = source("ControlCenter.tsx");
  assert.match(center, /settleForks\(parseForkRows\(forks\), readInstalledPlugins\(\)\)/);
  assert.match(center, /subscribeInstalledPlugins\(read\)/);
  // 3.5 (tour 52 vs 64): the half-minute timer reads the health count again too.
  assert.match(center, /window\.setInterval\(\(\) => \{ read\(\); readHealth\(\); \}, 30_000\)/);
  assert.match(center, /\.catch\(\(\) => \{ if \(alive\) setWaiting\(\[\]\); \}\)/, "a failed read clears, never keeps the old line");
  assert.match(source("index.tsx"), /parseForks: answer => settleForks\(parseForkRows\(answer\), readInstalledPlugins\(\)\)/);
  assert.match(source("CoreUpdatesPanel.tsx"), /settleForks\(parseForkRows\(await call/);
});

// ---- 13. What's new for plugins ----

test("13. a waiting plugin's release notes are plain text and shown only when they reached Core", () => {
  const forks = load("forkUpdates.ts");
  const rows = forks.parseForkRows({ forks: [
    { id: "eternal-collector", name: "The Collector", state: "update", pluginName: "The Collector", latestVersion: "0.34.0", notes: "## Fixes\n- **Saves** sync <b>faster</b>" },
    { id: "eternal-mix", name: "Awesome Mix", state: "up-to-date", pluginName: "Awesome Mix", notes: "old notes" },
    { id: "eternal-forge", name: "Forge", state: "update", pluginName: "Forge", latestVersion: "1.22.0" },
  ] });
  const byId = Object.fromEntries(plain(rows).map(row => [row.id, row]));
  assert.equal(byId["eternal-collector"].notes, "Fixes\n• Saves sync faster");
  assert.equal(byId["eternal-mix"].notes, undefined, "no notes for a plugin that is up to date");
  assert.equal(byId["eternal-forge"].notes, undefined, "no notes field: no section");
  const panel = source("CoreUpdatesPanel.tsx");
  // 3.4.8 (queue 16): the notes sit under the compact two-column list, one block per waiting plugin that has them.
  assert.match(panel, /forks\.filter\(row => row\.state === "update" && row\.latestVersion && row\.notes\)\.map\(row => <div key=\{`notes-\$\{row\.id\}`\} className="core-updates-plugin-notes"/);
  assert.match(panel, /core\.notes \|\| text\.noNotes/, "Core's own notes stay for a waiting Core update");
});

// ---- 2. Non-Steam game pages ----

test("2. a non-Steam game: Community dropped, Core's activity summary from what Steam knows, Steam's notice hidden", () => {
  const view = load("coreGameView.ts");
  const tabs = [{ id: "activity", title: "Activity", content: 1 }, { id: "yourstuff", content: 2 }, { id: "community", title: "Community", content: 3 }, { id: "gameinfo", content: 4 }];
  assert.deepEqual(plain(view.planShortcutTabs(tabs)).map(tab => tab.id), ["activity", "yourstuff", "gameinfo"]);
  assert.equal(view.planShortcutTabs(tabs.filter(tab => tab.id !== "community")), undefined, "nothing to drop: unchanged");
  assert.equal(view.planShortcutTabs([{ id: "community", content: 1 }, { id: "forge.mods", title: "Mods", content: 2 }]), undefined, "never a row of Mods alone");
  assert.equal(view.isShortcutApp(0x80001234), true); assert.equal(view.isShortcutApp(42, { app_type: 1073741824 }), true); assert.equal(view.isShortcutApp(42, { app_type: 1 }), false);
  const words = { lastPlayed: "Last played {when}", playTime: "{hours} played", notPlayed: "Not played yet" };
  assert.deepEqual(plain(view.shortcutActivityLines({ rt_last_time_played: 1_764_000_000, minutes_playtime_forever: 90 }, words, () => "Nov 24", m => `${m / 60} h`)), ["Last played Nov 24", "1.5 h played"]);
  assert.deepEqual(plain(view.shortcutActivityLines({}, words, () => "", () => "")), ["Not played yet"], "nothing known: says so, never made up");
  const patterns = view.nonSteamNoticePatterns(new Map([["#AppDetails_NonSteamDisclaimer", "Alcune informazioni su %1$s non sono disponibili perché è un gioco non di Steam"], ["#AddNonSteamGame", "Aggiungi un gioco non di Steam alla libreria"]]).entries());
  assert.equal(patterns.length, 2, "English plus the disclaimer token; another non-Steam token is never a pattern");
  assert.ok(patterns.some(pattern => pattern.test("Alcune informazioni su Nuvio non sono disponibili perché è un gioco non di Steam o una mod.")));
  const dom = load("coreUiDom.ts");
  const node = (text, parent) => { const n = { children: [], textContent: text, parentElement: parent, attrs: {}, hasAttribute(k) { return k in this.attrs; }, setAttribute(k, v) { this.attrs[k] = v; } }; parent?.children.push(n); return n; };
  const block = node("", null); const line = node("Some detailed information on Nuvio is unavailable because it is a non-Steam game or mod.", block);
  block.textContent = line.textContent; const other = node("Play time 3 hours and a bit more text here", null);
  const root = { querySelectorAll: () => [line, other] };
  assert.equal(dom.hideNonSteamNotice(root, patterns), 1);
  assert.ok(dom.NONSTEAM_NOTICE_ATTRIBUTE in block.attrs, "its block is marked"); assert.deepEqual(other.attrs, {});
  assert.match(source("coreUiStyles.ts"), /\[data-core-nonsteam-note\]\{display:none !important\}|\[data-core-nonsteam-note\]\{\$\{imp\(\{ display: "none" \}\)\}\}/);
  const page = source("coreGamePage.tsx");
  assert.match(page, /const tabs = \(shortcut \? planShortcutTabs\(props\.tabs\) : undefined\) \?\? props\.tabs;/);
  assert.match(page, /<CoreShortcutActivity key="core-activity" appId=\{appId\} \/>/);
  assert.match(source("coreUi.ts"), /if \(route === "library"\) markNonSteamPage\(doc,/);
});

test("2. the tour's ROM steps open one of The Collector's ROMs, never just any shortcut; none is Skipped", () => {
  const tour = load("coreUiTour.ts");
  const apps = [
    { appid: 3000000001, app_type: 1073741824, rt_last_time_played: 900 },  // Nuvio, an app
    { appid: 3000000002, app_type: 1073741824, rt_last_time_played: 100 },  // a ROM in "RomM: SNES"
    { appid: 3000000003, app_type: 1073741824, rt_last_time_played: 500 },  // a ROM by its launcher
    { appid: 220, app_type: 1, rt_last_time_played: 999 },
  ];
  const collections = [{ name: "RomM: SNES", ids: [3000000002] }, { name: "Favorites", ids: [3000000001] }];
  const exe = id => id === 3000000003 ? "\"C:\\Users\\V\\homebrew\\plugins\\eternal-collector\\bin\\rom-launcher.exe\"" : id === 3000000001 ? "C:\\Program Files\\Nuvio\\Nuvio.exe" : undefined;
  assert.equal(tour.pickCollectorRom(apps, collections, exe), 3000000003, "the most recently played Collector ROM");
  assert.equal(tour.pickCollectorRom(apps, collections), 3000000002, "by collection alone");
  assert.equal(tour.pickCollectorRom(apps, [{ name: "Favorites", ids: [3000000001] }]), undefined, "an app is never the ROM");
  assert.ok(tour.COLLECTOR_COLLECTION.test("Installed ROMs (RomM)") && tour.COLLECTOR_COLLECTION.test("PlayStation 1 (RomM)") && !tour.COLLECTOR_COLLECTION.test("PlayStation 1"));
  const run = source("coreUiTour.ts");
  assert.match(run, /if \(!romGame && deps\.steam\.romGame\) await skip\("game-rom", deps\.words\.romGame, NO_COLLECTOR_ROM\);/);
  assert.match(source("CoreUiTourPanel.tsx"), /romGame: \(\) => collectorRom\(\),/);
});

// ---- 8. UI Tour: rail tabs and the toast ----

test("8. Quick Access tabs not on Core's rail are Skipped from the rail model; the toast waits only for its entrance", () => {
  const tour = load("coreUiTour.ts");
  assert.equal(tour.qamRailVerdict(1, { hidden: ["steam:1"], railKeys: ["1"] }), false, "a tab the editor hides");
  assert.equal(tour.qamRailVerdict(4, { railKeys: ["999", "5263435", "2"] }), false, "not among the ids the rail rendered");
  assert.equal(tour.qamRailVerdict(2, { railKeys: ["999", "2"] }), true);
  assert.equal(tour.qamRailVerdict(3, { node: "absent", railNodes: 5 }), false, "other rail buttons exist, this one not");
  assert.equal(tour.qamRailVerdict(3, { node: "absent", railNodes: 0 }), undefined, "nothing can tell");
  assert.equal(tour.qamRailVerdict(3, { node: "hidden" }), false);
  assert.match(source("qam.ts"), /\[Symbol\.for\("core\.qam\.rail"\)\] = \{ keys: tabs\.map\(\(tab\) => String\(tab\.key\)\), at: Date\.now\(\) \}/);
  assert.match(source("CoreUiTourPanel.tsx"), /return qamRailVerdict\(id, \{ hidden, railKeys, node, railNodes \}\);/);
  const anim = (end, iterations = 1) => ({ playState: "running", effect: { target: "t", getComputedTiming: () => ({ endTime: end, iterations }) } });
  const doc = { getElementsByTagName: () => [], images: [], getAnimations: () => [anim(300), anim(8000), anim(200, 3)] };
  const root = { getElementsByTagName: () => [], ownerDocument: doc, contains: () => true };
  assert.equal(tour.domSample([doc], true, [root], tour.TOAST_ENTRANCE_MAX_MS).animations, 1, "the 0.3 s entrance only; the toast-long one and the repeating one are not waited for");
  assert.equal(tour.domSample([doc], true, [root]).animations, 3, "other pages keep every finite animation");
  assert.match(source("coreUiTour.ts"), /step\.surface === "toast" \? TOAST_ENTRANCE_MAX_MS : undefined/);
});

// ---- 3, 9. Empty screens ----

test("3. Media's empty state shows on the first pass once the page's frame is drawn; 3.4.4's off-Media removal stays", () => {
  const dom = load("coreUiDom.ts");
  const appended = [];
  const el = tag => ({ tag, children: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute(k) { delete this.attrs[k]; } });
  const html = el("html");
  const doc = { documentElement: html, querySelector: selector => selector.includes(dom.MEDIA_EMPTY_ATTRIBUTE) ? appended[0] ?? null : { appendChild: node => appended.push(node) },
    querySelectorAll: selector => selector.includes(dom.MEDIA_EMPTY_ATTRIBUTE) ? [...appended] : [],
    createElement: tag => { const node = el(tag); node.append = (...kids) => kids.forEach(k => node.children.push(k)); node.remove = () => appended.splice(appended.indexOf(node), 1); return node; }, body: {} };
  const words = dom.mediaEmptyWords("en");
  assert.equal(dom.syncMediaEmpty(doc, false, false, words, true), "shown", "rendered, no tile, nothing loading: at once");
  assert.equal(dom.clearMediaEmpty(doc), true);
  assert.equal(dom.syncMediaEmpty(doc, false, true, words, true), "none", "never over a page still loading");
  assert.equal(dom.syncMediaEmpty(doc, false, false, words), "waiting", "frame not seen: the two-pass rule");
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(page !== "media"\) \{ clearMediaEmpty\(doc\); markMediaPlain3505\(doc, null, false\); \}/); // 3.5.5 (item 5)
  assert.match(ui, /loading = Array\.from\(root\.querySelectorAll\('\[class\*="Throbber"\], \[class\*="LoadingSpinner"\]'\)\)\.some\(shown\);/, "only a spinner on screen holds it back");
});

test("3, 9. Downloads with nothing downloading or queued is Core's empty screen, over Steam's idle line too", () => {
  const downloads = load("coreDownloads.ts");
  const made = [];
  const el = cls => { const node = { className: cls, children: [], textContent: "", attrs: {}, parent: null,
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { c.parent = node; node.children.push(c); }, remove() { if (node.parent) node.parent.children = node.parent.children.filter(c => c !== node); },
    querySelector(sel) {
      if (sel === "span") return node.children.find(c => c.tag === "span") ?? null;
      const want = sel.replace(/^:scope > /, "").replace(/^\./, "");
      const all = []; const walk = n => { for (const c of n.children) { all.push(c); walk(c); } }; walk(node);
      return all.find(c => c.className === want) ?? null;
    } }; return node; };
  const page = el("_DP"); page.appendChild(el(downloads.DOWNLOADS_LINE_CLASS));
  const doc = { querySelector: sel => (sel === "._DP" ? page : null), createElement: tag => { const n = el(); n.tag = tag; made.push(n); return n; } };
  const words = { ...downloads.coreDownloadsWords("en"), body: "Games you install or update show up here." };
  assert.equal(downloads.syncDownloadsEmpty(doc, { page: "._DP", item: "._SI" }, words), true, "the idle line no longer stops it");
  const empty = page.children.find(c => c.className === downloads.DOWNLOADS_EMPTY_CLASS);
  assert.equal(empty.children[0].textContent, "Nothing downloading");
  assert.equal(empty.children[1].textContent, "Games you install or update show up here.");
  assert.equal(empty.attrs.role, "status");
  const css = source("coreUiStyles.ts");
  assert.match(css, /:has\(> \.\$\{DOWNLOADS_EMPTY_CLASS\}\) \[data-core-downloads-idle\]\{\$\{imp\(\{ visibility: "hidden" \}\)\}\}/, "the words are said once");
  const locale = load("core345Locale.ts");
  assert.equal(locale.CORE345_LANGUAGES.length, 12);
  for (const language of locale.CORE345_LANGUAGES) { const copy = locale.core345Copy(language); assert.ok(copy.downloadsEmptyBody && copy.appsEmptyTitle && copy.restartPlugins && copy.closeApp, language); }
  // 3.4.17 (G8): Apps is Home's Apps tab (coreApps.tsx).
  const apps = source("coreApps.tsx");
  // 3.4.26 (AN1): the empty line only when neither Core nor Steam has an app.
  assert.match(apps, /\{empty \? <div className="core-apps-empty" role="status" data-core-apps-empty="">/);
  assert.ok(apps.indexOf('data-core-apps-empty=""') < apps.indexOf('<AppTile id="add" title={copy.addApp}'), "the empty line, then Add app");
});

// ---- 4, 23. The Club ----

test("4, 23. the Club fits: shorter cards while the name is asked, field and Save on one row, room for the footer", () => {
  const club = source("club/ClubTab.tsx");
  assert.match(club, /askCardVh: 40/); assert.match(club, /bottomPx: 96/);
  // 3.4.9 (tour 06: the chip under each pick cut off): the card holds its whole text; its old height is the least.
  assert.match(club, /\.ph-club-asks \.ph-club-card\{height:auto;min-height:\$\{CLUB_LAYOUT\.askCardVh\}vh\}/);
  assert.match(club, /\.ph-club-asks \.ph-club-art\{height:\$\{CLUB_LAYOUT\.askCardVh \* CLUB_LAYOUT\.artShare \/ 100\}vh\}/);
  assert.match(club, /\n\.ph-club-card\{height:auto;min-height:\$\{CLUB_LAYOUT\.cardVh\}vh;[^\n]*overflow:hidden/);
  assert.doesNotMatch(club, /\.ph-club-art\{[^}]*height:\$\{CLUB_LAYOUT\.artShare\}%/, "the art no longer takes a share of a fixed card");
  assert.match(club, /\.ph-club-details\{padding:14px 15px \$\{CLUB_LAYOUT\.detailsBottomPx\}px\}/);
  assert.match(club, /<Focusable className="ph-club-name-row" flow-children="row">\s*<TextField[\s\S]*?<DialogButton disabled=\{busy \|\| !value\.trim\(\)\}/);
  assert.match(club, /onFocusCapture=\{\(event: any\) => \{ try \{ event\?\.target\?\.scrollIntoView\?\.\(\{ block: "nearest"/);
  assert.match(club, /className=\{`ph-club\$\{snapshot && !name \? " ph-club-asks" : ""\}`\}/);
  // 3.4.19 (W7): the three are no boxes any more (no fill, no edge): their text sits on the Starfield.
  assert.match(club, /\.ph-club-box\{border:0;background:transparent;box-shadow:none/);
  assert.match(club, /\.ph-club-name input:focus,[^{]*\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/, "3.4.10: the field takes the line underneath");
});

// ---- 5, 10, 27. Task manager ----

test("5, 10. Task manager: apps by their window's name, helpers under Background; distinct hints; Restart plugins", () => {
  const tasks = load("dashboardTasks.ts");
  const processes = [
    { id: 1, name: "steamwebhelper.exe", cpuPercent: 9, memoryMb: 400 }, { id: 2, name: "Memory Compression", cpuPercent: 0, memoryMb: 900 },
    { id: 3, name: "Hades2.exe", cpuPercent: 30, memoryMb: 2000 }, { id: 4, name: "Nuvio.exe", cpuPercent: 2, memoryMb: 300 }, { id: 5, name: "SomeTray.exe", cpuPercent: 0, memoryMb: 10 },
  ];
  const windows = [{ handle: "a", processId: 3, title: "Hades II", processName: "Hades2.exe" }, { handle: "b", processId: 4, title: "Nuvio", processName: "Nuvio.exe" },
    { handle: "c", processId: 1, title: "Steam Big Picture Mode", processName: "steamwebhelper.exe" }];
  const split = tasks.splitProcesses(processes, windows);
  assert.deepEqual(plain(split.apps).map(row => row.title), ["Hades II", "Nuvio"], "games and apps by name, busiest first; Steam's own window is no app");
  assert.deepEqual(plain(split.background).map(p => p.id), [1, 2, 5]);
  assert.equal(tasks.isBackgroundProcess("svchost.exe"), true); assert.equal(tasks.isBackgroundProcess("Celeste.exe"), false);
  assert.equal(tasks.friendlyTitle("C:\\Games\\x.exe", "x.exe"), "X");
  // 3.4.17 (G8): Task manager is a page of Steam Settings > Core (CoreTaskManager.tsx).
  const page = source("CoreTaskManager.tsx");
  assert.match(page, /onOKActionDescription=\{words\.switchTo\} onSecondaryActionDescription=\{words\.closeApp\}/, "A Switch to, X Close app: never Close twice");
  assert.doesNotMatch(page, /\{copy\.restartDecky\}/);
  assert.match(page, /<span>\{words\.restartPlugins\}<\/span>/);
  assert.doesNotMatch(source("coreTasksLocale.ts"), /Decky/);
  // 3.4.23 (AC6): a row without a window asks to end in the row itself.
  assert.match(page, /onClick=\{\(\) => owner \? switchToWindow\(owner\) : setEnding\(process\.id\)\}/);
});

test("5, 27. the task cards fit the rail beside the section column; the rail fades at its right edge while it overflows", () => {
  const tasks = load("dashboardTasks.ts");
  assert.equal(tasks.railOverflowsRight(0, 1000, 1400), true);
  assert.equal(tasks.railOverflowsRight(400, 1000, 1400), false, "at the end: no fade");
  assert.equal(tasks.railOverflowsRight(0, 1000, 1000), false, "fits: no fade");
  // 3.4.17 (G8): Task manager's rail in Steam Settings > Core.
  const page = source("CoreTaskManager.tsx");
  assert.match(page, /\.core-task-card\{flex:0 0 260px;/);
  assert.match(page, /\.core-tasks-rail\[data-core-more-right\]\{-webkit-mask-image:linear-gradient\(90deg,/);
  assert.match(page, /element\.toggleAttribute\("data-core-more-right", railOverflowsRight\(/);
});

// ---- 6, 11. Usage ----

test("6, 11. Usage: 60 readings kept, sublabels that never repeat the title, temperatures only when read", () => {
  const tasks = load("dashboardTasks.ts");
  let history = {};
  for (let i = 0; i < 75; i++) history = tasks.pushSamples(history, { cpu: i, network: i * 1000 });
  assert.equal(history.cpu.length, 60); assert.equal(history.cpu[0], 15);
  const info = tasks.readPcInfo({ sCPUName: "AMD Ryzen 7 7800X3D 8-Core Processor", nCPULogicalCores: 16, sVideoCardName: "AMD Radeon RX 9070 XT", nVideoRAMSizeMB: 16384 });
  assert.deepEqual(plain(info), { cpuName: "AMD Ryzen 7 7800X3D 8-Core", gpuName: "AMD Radeon RX 9070 XT", cores: 16, vramMb: 16384 });
  const words = { peak: "Peak {value}", cores: "{n} cores", vram: "{n} GB" };
  const details = tasks.usageDetails(info, words, history, { cpu: 61, gpu: undefined }, v => `${Math.round(v / 1000)} KB/s`);
  assert.equal(details.cpu, "AMD Ryzen 7 7800X3D 8-Core · 61 °C");
  // 3.4.18 (V9): the GPU's name without its maker's prefix, the memory without "VRAM".
  assert.equal(details.gpu, "RX 9070 XT · 16 GB", "no GPU temperature read: none shown");
  assert.equal(details.network, "Peak 74 KB/s");
  assert.notEqual(details.gpu, "GPU"); assert.notEqual(details.network, "Network");
  assert.deepEqual(plain(tasks.usageDetails({}, words, {}, {}, String)), { cpu: "", gpu: "", network: "" }, "nothing known: no second line");
  assert.equal(tasks.temperature(null), undefined); assert.equal(tasks.temperature(300), undefined); assert.equal(tasks.temperature("54.4"), 54);
  assert.equal(tasks.sparkPoints([1]), ""); assert.equal(tasks.sparkPoints([0, 100], 100), "0.00,38.00 182.00,4.00");
  // 3.4.17 (G8): Usage is Quick Access > Core's pane (CoreUsage.tsx).
  const page = source("CoreUsage.tsx");
  assert.match(page, /setHistory\(current => \(usageHistory = pushSamples\(current, samples\)\)\);/);
  assert.match(source("CoreUsage.tsx"), /\{line\.detail \? <span className="core-usage-detail">\{usageDetailParts\(line\.detail\)/, "3.4.18 (V9): the name gives way, the values never");
  assert.doesNotMatch(page, /detail: usage\?\.gpuAvailable \? "GPU"/);
});

// ---- 12. Settings > Sound ----

test("12. Settings > Sound: volume, output and the per-app mixer on the page; the mixer only with a source", () => {
  const mixer = load("CoreAppMixer.tsx");
  assert.deepEqual(plain(mixer.parseMixerApps({ vecApps: [{ id: 7, strName: "Hades II", flVolume: 0.5 }, { id: 8, strName: "", flVolume: 1 }, { nAppID: 9, strName: "Music", volume: 80, bMuted: true }] })),
    [{ id: 7, name: "Hades II", volume: 0.5, muted: false }, { id: 9, name: "Music", volume: 0.8, muted: true }]);
  assert.deepEqual(plain(mixer.parseMixerApps(undefined)), []);
  const center = source("ControlCenter.tsx");
  const sound = center.slice(center.indexOf("sound: <div className=\"ph-sound-page\""), center.indexOf("display: <>"));
  assert.ok(sound.indexOf("parts.sound.volume") < sound.indexOf("<CoreAppMixer") && sound.includes("parts.sound.output"), "volume and output first, then the apps");
  assert.doesNotMatch(sound, /parts\.sections\.(mixer|devices)/, "no Mixer > / Devices > to open first");
  // 3.4.5 (fold step): the agent's mixer first, Steam's audio service only as the fallback; nothing drawn without a source.
  assert.match(source("CoreAppMixer.tsx"), /if \(!apps\.length\) return null;/);
  assert.match(source("CoreAppMixer.tsx"), /typeof service\?\.GetApps === "function" && typeof service\?\.SetAppVolume === "function"/);
});

// ---- 7. No plumbing words ----

test("7. Core's own words never say Decky: Steam channel, Steam updates, toasts, snapshot, voice, tab editor, store", () => {
  const card = load("SteamChannelCard.tsx");
  assert.equal(card.channelOptionLine({ id: "beta", current: false, recommended: false }, "en"), "Beta · Not recommended: Core has not checked this beta with your plugins");
  for (const file of ["SteamChannelCard.tsx", "SteamUpdateCard.tsx", "coreToastPlaceLocale.ts"]) {
    const strings = source(file).match(/"[^"\n]*"/g) ?? [];
    assert.deepEqual(strings.filter(text => /Decky|Playhub|CSS Loader/.test(text)), [], file);
  }
  assert.doesNotMatch(source("coreUiLocale.ts").match(/snapshotHint: "[^"]*"/g).join(" "), /Decky/);
  assert.doesNotMatch(source("voiceReport.ts").match(/discordInstalled: "[^"]*"/g).join(" "), /Decky/);
  assert.doesNotMatch(source("QamShortcutsView.tsx").match(/(waiting|unsupported|failed): "[^"]*"/g).join(" "), /Decky/);
  assert.match(source("PluginStorePage.tsx"), /if \(source === "playhub"\) return "Core";\s*if \(source === "decky-store"\) return "Community";/);
  assert.match(source("coreUiTour.ts"), /title: `Plugin: \$\{name\}`/);
});

// ---- 14 to 17. The screensaver ----

function saverLogic() {
  const context = { Math, Number, Array, Object, globalThis: {} };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(saverFile("logic.js"), context);
  return context.CoreSaverLogic;
}

test("14, 15. the bouncing emblem has no glow and the screen no corner counter; the DVD theme stays the default", () => {
  const main = saverFile("main.js"), html = saverFile("index.html");
  const bounce = main.slice(main.indexOf("function drawBounce"), main.indexOf("function drawOrbit"));
  assert.doesNotMatch(bounce, /glow\(/, "no glow round the emblem");
  assert.match(main, /split\('\{WORLD\}'\)\.join\(L\.FAMILY\[i\]\)/, "the emblem still takes the wall's colour");
  assert.match(bounce, /emblemSvg\(bounce\.colour\)/);
  assert.doesNotMatch(main + html, /core\.saver\.corners|id="corners"|\$\('corners'\)/, "no counter, nothing persisted for it");
  const L = saverLogic();
  assert.equal(L.mode("anything"), "bounce");
  assert.doesNotMatch(source("circlesScreensaver.ts"), /labels:\{corners/);
  assert.doesNotMatch(source("coreLookLocale.ts").match(/saverStyleHint: "[^"]*"/g).join(" "), /corner|angoli|esquinas|coins|Ecken/i);
});

test("16. the time forms from the stars in the middle once a minute, holds, and scatters; date and weather fade with it", () => {
  const L = saverLogic();
  assert.equal(L.clockAt(-1), null); assert.equal(L.clockAt(L.CLOCK_SPAN + 0.1), null);
  assert.equal(L.clockAt(L.CLOCK.GATHER / 2).stage, "gather"); assert.ok(Math.abs(L.clockAt(L.CLOCK.GATHER / 2).alpha - 0.5) < 1e-9);
  assert.equal(L.clockAt(L.CLOCK.GATHER + 1).stage, "hold"); assert.equal(L.clockAt(L.CLOCK.GATHER + 1).alpha, 1);
  assert.equal(L.clockAt(L.CLOCK.GATHER + L.CLOCK.HOLD + L.CLOCK.SCATTER / 2).stage, "scatter");
  const main = saverFile("main.js"), html = saverFile("index.html");
  assert.match(main, /else if \(minute !== lastMinute\) \{ lastMinute = minute; form\(now\); \}/, "every minute");
  assert.match(main, /points\.push\(\[width \/ 2 \+ \(x - CLOCK_CANVAS\.w \/ 2\) \* k, height \* 0\.43 \+ \(y - CLOCK_CANVAS\.h \/ 2\) \* k\]\)/, "in the middle of the screen (3.4.6: Gemini's place)");
  assert.match(main, /const CLOCK_CANVAS = \{ w: 640, h: 240 \};/, "drawn on a small fixed canvas, never read back at 4K");
  assert.doesNotMatch(main, /off\.width = Math\.ceil\(width\)/);
  assert.match(main, /clock\.style\.opacity = \(clockAlpha \* 0\.86\)\.toFixed\(3\);/, "the words under it fade with it");
  assert.match(html, /#clock\{position:absolute;left:50%;top:61vh;opacity:0;/, "no static clock in a corner");
});

test("17. the card takes the same beat half a minute later, somewhere new each minute (3.4.6: the Now Playing bar, songs only)", () => {
  const L = saverLogic();
  const cards = [{ kind: "Now playing", title: "Song One", music: true }, { kind: "Recently played", title: "Hades II" }, { kind: "Now playing", title: "Song Two", music: true }];
  const minute = 29_000_000 * 60_000;
  assert.equal(L.cardOnBeat(minute + 5_000, cards), null, "never with the clock");
  const shown = L.cardOnBeat(minute + 30_000 + L.CLOCK.GATHER * 1000 + 500, cards);
  assert.equal(shown.alpha, 1); assert.equal(shown.stage, "hold");
  assert.equal(L.cardOnBeat(minute + 30_000 + L.CLOCK_SPAN * 1000 + 100, cards), null, "and gone again");
  const next = L.cardOnBeat(minute + 60_000 + 30_000 + 4000, cards);
  assert.notEqual(next.card.title, shown.card.title, "cards in turn"); assert.notEqual(next.spot, shown.spot, "never the same place twice running");
  assert.ok([shown, next].every(beat => beat.card.music === true), "only a playing song takes the bar");
  assert.equal(L.cardOnBeat(minute + 30_000 + 4000, [{ kind: "Jarvis", title: "Door" }]), null);
  assert.equal(L.cardOnBeat(minute + 31_000, []), null);
});

// ---- 18 to 24, 26. Core's look ----

test("18, 19, 20, 24. sliders, checkboxes, Play and toasts in Core's look", () => {
  const styles = load("coreUiStyles.ts");
  const maps = {
    slider: { SliderControl: "_SC", SliderTrack: "_STK", SliderHandle: "_SH", SliderHandleContainer: "_SHC" },
    gamepaddialog: { Field: "_F", FieldLabel: "_FL", FieldChildrenInner: "_FC", FieldLeftColumn: "_FLC" },
    toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD" },
    appdetails: { ActionRow: "_AR", ActionButtonAndStatusPanel: "_ABP", AppButtons: "_AB" },
    actionbutton: { PlayButtonContainer: "_PBC", PlayButton: "_PB", Green: "_G" },
  };
  const css = styles.buildCoreUiCss(maps).css;
  assert.match(css, /_STK\._STK[^{]*\{[^}]*background-image:linear-gradient\(90deg, #E0314A 0%, #E0314A calc\(var\(--normalized-slider-value, 0\) \* 100%\), #2A2F36/);
  assert.match(css, /_SH\._SH[^{]*\{background-color:#D6DCE4/, "the knob platinum");
  assert.match(css, /input\[type="checkbox"\]:checked\{background-color:#E0314A/);
  const boxes = css.slice(css.indexOf("/* checkboxes */"), css.indexOf("/*", css.indexOf("/* checkboxes */") + 5));
  assert.ok(boxes.includes("rotate(45deg)") && !boxes.includes("url("), "the tick is drawn without an image");
  // 3.4.16 (G2): crimson only with focus; under the pointer and pressed it keeps its gunmetal rest.
  assert.match(css, /_PB\._PB[^{]*:is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#E0314A !important;background-image:none/);
  assert.match(css, /_PB\._PB[^{]*:is\(:hover,:active\)[^{]*\{background-color:#2A2F36 !important/);
  // 3.4.20 (X22): the frosted obsidian card.
  assert.match(css, /_ST\._ST[^{]*\{background-color:rgba\(12, 14, 18, 0\.92\)[^}]*backdrop-filter:blur\(16px\)[^}]*background-image:linear-gradient\(#E0314A, #E0314A\)/);
});

test("21, 22, 26. no hairline crimson at Media's edge; the L1/R1 row fades what scrolls under it; the Dashboard's emblem", () => {
  const dom = load("coreUiDom.ts");
  assert.equal(dom.paletteMarks({ backgroundColor: "rgb(26, 159, 255)", width: "1px", height: "900px", borderTopLeftRadius: "0px" }).pal, "sliver");
  assert.equal(dom.paletteMarks({ backgroundColor: "rgb(26, 159, 255)", width: "400px", height: "6px", borderTopLeftRadius: "0px" }).pal, "accent", "a progress fill stays the accent");
  const css = source("coreUiStyles.ts");
  assert.match(css, /\[data-core-pal="sliver"\]\{\$\{imp\(\{ "background-color": "transparent"/);
  assert.match(css, /homeTabFadeCss\(scopes, wrapper \|\| s\("tabbedpage", "TabRow"\)\)/);
  assert.match(css, /export const HOME_TAB_FADE_PX = 36;/);
  // 3.4.17 (G8): the Dashboard and its header are gone.
});

// ---- 25. Jarvis ----

test("25. Jarvis: asking and talking lead; the secrets wait in a collapsed Setup drawer at the bottom", () => {
  const jarvis = source("JarvisSection.tsx");
  const tab = jarvis.slice(jarvis.indexOf("if (tab) {"), jarvis.indexOf("const body = ("));
  // 3.4.20 (X21): the tab is one screen; its Setup (the footer's button) opens the same fields, below everything else.
  assert.ok(tab.indexOf("core-jarvis-ask") < tab.lastIndexOf("<SetupFields"), "Ask first, Setup last");
  assert.ok(tab.lastIndexOf("<SetupFields") > tab.lastIndexOf("{footer}"), "the fields open under the footer");
  assert.doesNotMatch(tab, /<SetupField /, "no field above the conversation");
  const body = jarvis.slice(jarvis.indexOf("const body = ("));
  assert.ok(body.indexOf("{input}") < body.indexOf("core-jarvis-log") && body.indexOf("core-jarvis-log") < body.indexOf("<SetupDrawer"));
  assert.match(jarvis, /const \[open, setOpen\] = React\.useState\(false\);/, "collapsed until opened");
  assert.match(jarvis, /\{needs\.length \? `\$\{words\.setup\} · \$\{words\.needed\}` : words\.setup\}/, "with both set: only the small row");
  assert.match(jarvis, /bIsPassword=\{true\}/, "masked");
  assert.doesNotMatch(jarvis, /console\.(log|info|warn)\([^)]*value/, "never logged");
});
