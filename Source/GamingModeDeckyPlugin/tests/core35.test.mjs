// Eternal Core 3.5 work after the 3.4.9 TV tour (docs/eternal/brand/README.md "Wordmarks"; tour images 31, 36, 52, 62).
// The wordmark wiring is pinned in coreWordmarks.test.mjs and coreUiPhase2.test.mjs, the Settings merge's icons and
// Controller row in core348dash.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const source = (file) => readFileSync(join(src, file), "utf8").replace(/\r\n/g, "\n");

test("tour 52 / 3.4.10 tour 54: the audio card holds the output picker and the volume at Steam's spacing, with nothing growing under the picker", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\]\{display:flex;flex-direction:column;gap:0;padding:2px 12px 6px\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \.qsCardBody\{padding:0!important;gap:0!important;min-height:0!important\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \[class\*="FieldDescription"\]\{display:none!important\}/);
  // The audio rule comes after the general card rules, so it wins at equal or higher specificity.
  assert.ok(center.indexOf('.ph-quick-card[data-core-quick="audio"]{') > center.indexOf('.ph-quick-card [class*="FieldChildren"]{flex:1 1 auto'));
});

test("tour 31: a Core page in Steam Settings is one surface (no card around the settings pane's own card)", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /return <section className="core-settings-core" data-core-settings-merged=\{category\}>/);
  assert.match(merge, /\.core-settings-core\{min-width:0\}/);
  assert.doesNotMatch(merge, /className="core-settings-card" data-core-settings-merged/, "Core's part has no card of its own");
  assert.match(merge, /className="core-settings-card core-settings-steam"/, "Steam's own fields keep their card");
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-controls-page \.ph-settings-card \.ph-sound-group\{background:transparent;padding:4px 0 0;border-radius:0\}/, "Voice's input group is a heading on the card");
  assert.match(center, /export const SETTINGS_IN_CARD: readonly string\[\] = \[[^\]]*"voice"/);
});

test("tour 62: Core's update card shows one line after an update, not 'up to date' and 'updated to' together", () => {
  const updates = loadTs("coreUpdates.ts");
  const done = { current: "3.4.9", available: false, version: "", result: { ok: true, version: "3.4.9" } };
  const status = updates.coreStatus(done);
  assert.equal(status.key, "updated");
  assert.equal(updates.upToDateFolded(done, false, status), true, "only 'Core updated to 3.4.9.'");
  assert.equal(updates.upToDateFolded({ ...done, result: { ok: true, version: "3.4.8", rollback: true } }, false, updates.coreStatus({ ...done, result: { ok: true, version: "3.4.8", rollback: true } })), true, "and after going back");
  assert.equal(updates.upToDateFolded(done, true, status), false, "while checking, the checking line shows");
  const newer = { ...done, available: true, version: "3.5.0" };
  assert.equal(updates.upToDateFolded(newer, false, updates.coreStatus(newer)), false, "a newer version waiting keeps its line");
  const failed = { current: "3.4.9", available: false, result: { ok: false, version: "3.5.0", error: "damaged" } };
  assert.equal(updates.upToDateFolded(failed, false, updates.coreStatus(failed)), false, "a problem keeps the up-to-date line");
  assert.equal(updates.upToDateFolded({ current: "3.4.9", available: false }, false, undefined), false, "no result: 'Core is up to date.'");
  const panel = source("CoreUpdatesPanel.tsx");
  assert.match(panel, /\{upToDateFolded\(core, checking, status\) \? null : <div className="core-updates-line" role="status">/);
});

// ---- Health hints name places that exist (tour 64: "Pair the TV in Core Dashboard > Settings > TV", no such tab) ----
const agentFix = readFileSync(join(src, "..", "..", "GamingModeAgent", "GamingMode.Services", "HealthFix.cs"), "utf8").replace(/\r\n/g, "\n");
const desktop = join(src, "..", "..", "Playhub");
function hintTexts() {
  const health = loadTs("healthReport.ts", { "./decky": {} }).healthCopy("en");
  const dash = loadTs("core348DashLocale.ts").dash348Copy("en");
  const agent = [...agentFix.matchAll(/\["[a-z0-9.-]+"\] = "([^"]+)"/g)].map((m) => m[1]);
  return [...Object.values(health), ...Object.values(dash), ...agent].filter((v) => typeof v === "string");
}
// "Core Dashboard > Settings > Power", "Quick Access > Core", "Core > Gaming Mode > Quiet Windows" (the desktop app).
export function hintPaths(text) {
  const out = [];
  for (const m of text.matchAll(/(Core Dashboard|Quick Access|Core)((?: > [^>.,;:]+?(?= > |[.,;:]|$))+)/g))
    out.push([m[1], ...m[2].split(" > ").slice(1).map((p) => p.replace(/\s(?:and|then|press|to|so|with|for|in|if)\s.*$/, "").trim())]);
  return out;
}
function desktopNames() {
  const en = JSON.parse(readFileSync(join(desktop, "Assets", "Localization", "en.json"), "utf8").replace(/\r\n/g, "\n"));
  const loc = readFileSync(join(desktop, "Services", "LocalizationService.cs"), "utf8").replace(/\r\n/g, "\n");
  const english = (it) => en[it] ?? /\["([^"]+)"\] = V\("([^"]+)"/.exec(loc.split("\n").find((l) => l.includes(`["${it}"] = V(`)) ?? "")?.[2] ?? it;
  const window = readFileSync(join(desktop, "MainWindow.xaml.cs"), "utf8").replace(/\r\n/g, "\n");
  const pages = [...window.matchAll(/NavItem\("([^"]+)"/g)].map((m) => english(m[1]));
  const cards = [];
  for (const file of readdirSync(desktop).filter((f) => /^MainWindow.*\.cs$/.test(f)))
    for (const m of readFileSync(join(desktop, file), "utf8").replace(/\r\n/g, "\n").matchAll(/IconHeader\([^,]+, "([^"]+)"/g)) cards.push(english(m[1]));
  return { pages, cards };
}

test("every Health hint's path names a section that exists (Dashboard, Settings category, Quick Access, desktop page and card)", () => {
  const hub = loadTs("dashboardSections.ts").hubCopy("en");
  const sections = ["settings", "updates", "plugins", "health", "apps", "switcher", "usage", "system"].map((id) => hub[id]);
  const categories = loadTs("dashboardSections.ts").SETTINGS_CATEGORIES.map((id) => hub[id]);
  const { pages, cards } = desktopNames();
  const paths = hintTexts().flatMap(hintPaths);
  assert.ok(paths.length >= 8, `hint paths found: ${paths.length}`);
  for (const [root, first, second] of paths) {
    const where = [root, first, second].filter(Boolean).join(" > ");
    if (root === "Core Dashboard") {
      assert.ok(sections.includes(first), `${where}: ${first} is a Dashboard section`);
      if (second) { assert.equal(first, "Settings", where); assert.ok(categories.includes(second), `${where}: ${second} is a Settings category`); }
    } else if (root === "Quick Access") {
      assert.ok(["Core", "Jarvis"].includes(first), `${where}: a Quick Access tab`);
    } else {
      assert.ok(pages.includes(first), `${where}: ${first} is a page of the desktop app`);
      if (second) assert.ok(cards.includes(second), `${where}: ${second} is a card on that page`);
    }
  }
  assert.ok(!hintTexts().some((t) => /Settings > TV\b/.test(t)), "no TV tab in Settings");
  // 3.4.11: no hint sends the user to the desktop for the TV; the TV row's fix is "Pair the TV", from the TV.
  assert.ok(!paths.some(([root, first, second]) => root === "Core" && first === "Gaming Mode" && second === "LG webOS"), "no TV hint points at the desktop's LG webOS card");
});

test("TabMaster (tour 64): the merged Settings sidebar is Steam's own element with the merged pages, so a later patch still finds the list", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /if \(found\) return found\.replace\(mergedSidebar\(found\.element, locale\(\)\)\);/);
  assert.doesNotMatch(merge, /<MergedSidebar /, "no wrapper component of Core's in place of Steam's list");
  // 3.4.11 (3.4.10 tour 66): the boundary in Steam's list's place carries the merged pages too (TabMaster reads
  // ret2.props.children.props.pages).
  assert.match(merge, /return <Boundary fallback=\{native\} pages=\{merged\}>\{cloneElement\(native, \{ pages: merged \}\)\}<\/Boundary>;/);
});

test("tour 52 vs 64: Quick Access's badge and Health count the same thing (the cards Health shows) and the badge is read again", () => {
  const report = loadTs("healthReport.ts", { "./decky": {} });
  const answer = { attention: 2, rows: [
    { id: "pc-disk", level: "attention", state: "low", data: { drive: "C:\\", freeBytes: 60e9 } },
    { id: "tv", level: "attention", state: "not-paired", data: {} },
    { id: "server-backup", level: "attention", state: "failed", data: {} },
  ], alerts: [] };
  const cards = report.attentionFirst(report.healthLines(answer, "en")).attention.length;
  assert.equal(report.healthAttentionCount(answer, "en"), cards, "one count: the cards");
  assert.equal(report.healthSummary(answer, "en").attention, cards, "Health's summary uses it");
  assert.equal(report.healthSummary(answer, "en").line, `Needs attention: ${cards}`);
  assert.equal(report.healthAttentionCount(undefined, "en"), 0);
  const center = source("ControlCenter.tsx");
  assert.match(center, /const summary = healthSummary\(answer, locale\);\n\s*setAttention\(summary\.attention > 0/, "the badge is healthSummary's count");
  assert.match(center, /const timer = window\.setInterval\(\(\) => \{ read\(\); readHealth\(\); \}, 30_000\);/, "read again every half minute");
});

test("tour 56: Settings > Power is the sleep animation, sleep after streaming, update night and TV power, with no duplicate action bar", () => {
  const power = loadTs("corePowerSettings.ts");
  const store = new Map();
  const setting = power.createSleepSequenceSetting(() => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }));
  assert.equal(setting.get(), true, "on by default");
  setting.set(false); assert.equal(store.get(power.SLEEP_SEQUENCE_KEY), "off"); assert.equal(setting.get(), false);
  for (const language of power.POWER_LANGUAGES) for (const [key, value] of Object.entries(power.powerWords(language))) assert.ok(value, `${language}.${key}`);
  assert.equal(power.POWER_LANGUAGES.length, 12);
  assert.match(power.powerWords("en").nightLine, /\{time\}/);
  assert.equal(power.UPDATE_NIGHT_HOUR, 5, "the agent's UpdateNight.RestartHour");
  assert.match(readFileSync(join(src, "..", "..", "GamingModeAgent", "GamingMode.Services", "UpdateNight.cs"), "utf8").replace(/\r\n/g, "\n"), /internal const int RestartHour = 5,/);
  const center = source("ControlCenter.tsx");
  const page = center.slice(center.indexOf("function PowerPage"), center.indexOf("function ToastPositionRow"));
  assert.match(page, /<SettingToggle setting=\{sleepSequenceSetting\}/);
  assert.match(page, /\{streamSleep \?\? null\}/);
  assert.match(page, /\{updateNight \?\? null\}/);
  assert.doesNotMatch(page, /PowerActions/, "no Sleep / Restart / Shut down bar on the page");
  assert.match(center, /power: view === "page" \? <><StartupModeControl locale=\{locale\} \/><PowerPage locale=\{locale\} updateNight=\{updateNight\} \/><\/>/);
  const index = source("index.tsx");
  assert.match(index, /powerExtras=\{status && view === "page" \? <AutomationsSection locale=\{locale\} part="power" \/> : null\}/);
  const autos = source("AutomationsSection.tsx");
  assert.match(autos, /if \(part === "power"\) return <Focusable className="core-autos" flow-children="column" data-core-power-stream-sleep="">/);
  const haPart = autos.slice(autos.indexOf('if (part === "power")'));
  assert.doesNotMatch(haPart.slice(haPart.indexOf("<PanelSection")), /text\.sleep/, "Home Assistant's page no longer holds sleep after streaming");
  // The sleep animation off: Steam's suspend at once, through the same cooldown.
  const sleep = source("coreSleepPlayer.ts");
  assert.match(sleep, /if \(options\.sequence === false \|\| \(options\.sequence === undefined && !sleepSequenceSetting\.get\(\)\)\) \{[^\n]*guardedSuspend\(suspend, wall, log\); return; \}/);
});

test("tour 67: Usage's crimson ring is controller focus only; a high reading tints its value", () => {
  // 3.4.17 (G8): Usage is Quick Access > Core's pane (CoreUsage.tsx); nothing in it takes focus, nothing reacts to hover.
  const usage = source("CoreUsage.tsx");
  assert.doesNotMatch(usage, /:hover/, "no ring on hover");
  assert.match(usage, /\.core-usage-value\.high\{color:\$\{CORE\.warning\}\}/);
  assert.match(source("coreTasksLocale.ts"), /export const USAGE_HIGH_PERCENT = 90;/);
  assert.match(usage, /high: usageHigh\(usage\?\.cpuPercent\)/);
  assert.match(usage, /high: usageHigh\(usage\?\.memoryPercent\)/);
});

test("tour 52: Core's Quick Access title is Steam's title style (22 px bold), the same as Jarvis's", () => {
  const index = source("index.tsx");
  assert.match(index, /const CORE_QAM_TITLE_STYLE = \{ fontSize: 22, fontWeight: 700, textAlign: "left", display: "flex", alignItems: "center", lineHeight: 1\.2, color: "#FFFFFF", opacity: 1 \} as const;/);
  // 3.4.20 (X23): with the mini emblem before "Core".
  assert.match(index, /<span className="core-qam-title" style=\{\{ \.\.\.CORE_QAM_TITLE_STYLE, [^}]*\}\}><SmallFamilyMark branch="core" size=\{22\} \/>Core<\/span>/);
  assert.match(index, /title: <div className="core-qam-title" style=\{\{ \.\.\.CORE_QAM_TITLE_STYLE, paddingInline: 16/);
  // Jarvis's header mark is its locked family mark, not an orb (3.4.14: the voice core's glyph below 32 px).
  assert.match(source("JarvisSection.tsx"), /export function JarvisMark\(\{ size = 28 \}: \{ size\?: number \}\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{size\} \/>;/);
});
