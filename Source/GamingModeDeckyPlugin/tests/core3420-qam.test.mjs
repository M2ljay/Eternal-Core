// Eternal Core 3.4.20 (X23, docs/eternal/QUEUE-3.4.15.md; Gemini's spec work/feedback-3420/X23-qam-core-spec.txt):
// Quick Access > Core's polish. Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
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
const quick = loadTs("coreQuickPanel.ts", {}, cache);
const header = loadTs("coreQamHeader.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const languages = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

test("X23 §2: Windows' endpoint numbers are stripped from the output's name", () => {
  assert.equal(quick.cleanOutputName("3 - LG TV"), "LG TV");
  assert.equal(quick.cleanOutputName("12- Speakers (Realtek)"), "Speakers (Realtek)");
  assert.equal(quick.cleanOutputName("LG TV SSCR2"), "LG TV SSCR2", "a name without a number is kept");
  assert.equal(quick.cleanOutputName("7"), "7", "never an empty name");
  assert.equal(quick.cleanOutputName(undefined), "");
  // The pairing test still reads the raw name (its LG pattern knows "3 - LG TV").
  const tv = loadTs("coreQuickTv.ts", {}, cache);
  assert.equal(tv.isPairedTvOutput("3 - LG TV", { paired: true }), true);
  const center = source("ControlCenter.tsx");
  assert.match(center, /isPairedTvOutput\(parts\.quick\.soundLabel, \{ paired: tvPaired \}\)/, "the TV volume decision is unchanged");
  assert.match(center, /row\("audio-output", <TbVolume \/>, quickSettingsText\(locale\)\.audioOutput, \(\) => setPane\("audio"\), cleanOutputName\(parts\.quick\.soundLabel\)\)/);
  assert.match(center, /function AudioPane\(/);
  assert.match(center, /\{cleanOutputName\(output\.name\) \|\| title\}/, "the outputs pane too");
  const parts = source("quickSettings/index.tsx");
  assert.match(parts, /outputs: audio\.ok \? audio\.outputs\.map\(\(device\) => \(\{ id: String\(device\.id\), name: String\(device\.name \|\| ""\) \}\)\) : \[\], outputId: String\(audio\.default_output_id \|\| ""\), setOutput: onOutput/);
});

test("X23 §2: TV volume keeps its echo lockout and coalesced writes", () => {
  const tv = loadTs("coreQuickTv.ts", {}, cache);
  assert.equal(tv.TV_VOLUME_LOCKOUT_MS, 600);
  assert.equal(tv.TV_VOLUME_WRITE_MS, 120);
  const center = source("ControlCenter.tsx");
  assert.match(center, /const tvVolumeWriter = React\.useRef\(createTvVolumeWriter\(\{/);
  assert.match(center, /if \(alive && tvVolumeWriter\.current\.accepts\(\)\) setTvAudio\(parseTvAudio\(value\)\)/, "a report older than the slider is not taken");
  assert.match(center, /<div className="ph-quick-volume-row" data-core-quick-volume=\{tvOutput \? "tv" : "windows"\}>\s*\{tvOutput \? <div className="ph-quick-slider" data-core-quick-toggle="tv-volume">/);
  assert.match(center, /onChange=\{\(value: number\) => setTvVolume\(value\)\}/);
});

test("X23 §3: the four tiles as they really are, each with a one-word caption", () => {
  assert.deepEqual(plain(quick.QUICK_TILE_IDS), ["mic", "hdr", "stream", "dnd"]);
  const en = quick.quickTileLabels("en"), words = quick.quickTileWords("en");
  assert.equal(quick.quickTileLabel("mic", true, en, words), "Muted");
  assert.equal(quick.quickTileLabel("mic", false, en, words), "Mic");
  assert.equal(quick.quickTileLabel("hdr", true, en, words), "On");
  assert.equal(quick.quickTileLabel("hdr", false, en, words), "Off");
  assert.equal(quick.quickTileLabel("stream", false, en, words), "Stream");
  assert.equal(quick.quickTileLabel("dnd", true, en, words), "DND", "the fourth is Do not disturb, not Night");
  for (const language of languages) {
    const labels = quick.quickTileLabels(language);
    for (const key of ["mic", "muted", "stream", "dnd"]) assert.ok(labels[key] && labels[key].length <= 12, `${language}.${key}`);
  }
  assert.equal(quick.QUICK_TILE_PX, 58);
  const center = source("ControlCenter.tsx");
  assert.match(center, /<span className="ph-quick-tile-label" data-core-quick-tile-label=\{tile\.id\} aria-hidden="true">\{quickTileLabel\(tile\.id, tile\.on, labels, words\)\}<\/span>/);
  assert.match(center, /aria-label=\{tile\.name\}/, "the full name stays the tile's accessible name");
  assert.doesNotMatch(center, /data-core-quick-caption="true"/, "the old caption line is gone");
  // On: the crimson tint, border and a 5 px dot; focus: the plate and the 26 x 3 line, no ring.
  assert.match(center, /tileOn: coreAlpha\(CORE\.crimson, 0\.18\), tileOnBorder: coreAlpha\(CORE\.crimson, 0\.48\)/);
  assert.match(center, /\.ph-quick-tile\.on::before\{content:"";position:absolute;top:6px;right:6px;width:5px;height:5px;border-radius:50%;background:\$\{CORE\.crimson\}/);
  assert.match(center, /\.ph-quick-tile\.ph-quick-tile:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\};border-color:transparent!important;color:\$\{CORE\.white\}!important;\$\{X23_LINE\(26, 3, 4\)\}\}/);
  assert.match(center, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\);gap:\$\{X23\.tileGap\}px!important/);
});

test("X23 §1: Settings, Power and Jarvis on the title row", () => {
  let heard = 0;
  const stop = header.coreQamHeader.subscribe(() => heard++);
  header.coreQamHeader.set("buttons");
  header.coreQamHeader.set("buttons");
  assert.equal(header.coreQamHeader.get(), "buttons");
  assert.equal(heard, 1, "a change only");
  header.coreQamHeader.set(null);
  stop();
  const index = source("index.tsx");
  assert.match(index, /const header = React\.useSyncExternalStore\(coreQamHeader\.subscribe, coreQamHeader\.get, coreQamHeader\.get\)/);
  assert.match(index, /<SmallFamilyMark branch="core" size=\{22\} \/>Core<\/span>/, "the mini Core emblem, 22 px");
  // 3.4.22 (Z17): the title holds an empty slot; the panel portals its own Focusable row into it (in the panel's focus tree).
  assert.match(index, /<span className="core-qam-title-slot" \{\.\.\.\{ \[QAM_TITLE_SLOT_ATTRIBUTE\]: "core" \}\} style=\{\{ marginLeft: "auto"/, "right-aligned slot");
  const center = source("ControlCenter.tsx");
  // 3.4.23 (AC12): and only while there is an icon to draw (Jarvis, the update count, the alert).
  assert.match(center, /const headerButtons = pane === "main" \? \(headerIcons\.length \? <>/, "only the main view draws its buttons");
  assert.match(center, /\{headerButtons \? <QuickHeaderRow>\{headerButtons\}<\/QuickHeaderRow> : null\}/, "the panel's own row, first");
  assert.match(center, /<Focusable className="core-qam-title-buttons ph-quick-header-row" data-core-qam-title-buttons="core" data-core-qam-header-at=\{at \? "title" : "panel"\} flow-children="horizontal">/);
  assert.match(center, /at \? createPortal\(row, at\) : row/, "on the title line through a portal, else the panel's first row");
  assert.match(center, /React\.useLayoutEffect\(\(\) => \{ coreQamHeader\.set\(null\); \}\);/, "the title store stays empty");
  assert.equal(header.QAM_TITLE_SLOT_ATTRIBUTE, "data-core-qam-title-slot");
  assert.equal(header.findQamTitleSlot({ querySelector: sel => sel === '[data-core-qam-title-slot="core"]' ? "slot" : null }), "slot");
  assert.equal(header.findQamTitleSlot(undefined), null);
  // 3.4.23 (AC12, decision 23:45): Settings and Power left the title line; Jarvis, the update count and the alert stay.
  for (const icon of ["jarvis", "updates", "alerts"]) assert.match(center, new RegExp(`data-core-quick-icon="${icon}"`), icon);
  for (const icon of ["settings", "power"]) assert.doesNotMatch(center, new RegExp(`data-core-quick-icon="${icon}"`), icon);
  assert.match(center, /iconPx: 34, iconRadius: 8, iconRest: coreAlpha\(CORE_QAM\.slate, 0\.56\)/);
  assert.match(center, /\[data-core-quick-icon="jarvis"\]\{color:\$\{X23\.jarvis\}!important\}/, "Jarvis's mic in cyan");
  assert.match(center, /\[data-core-quick-icon="jarvis"\]:is\(\.gpfocus,:focus-visible\)\{color:\$\{X23\.jarvis\}!important;\$\{X23_LINE\(18, 2\.5, 3, X23\.jarvis\)\}\}/, "its line cyan");
  const palette = loadTs("corePalette.ts", {}, cache);
  assert.equal(palette.CORE_QAM.jarvis, "#39D0FF");
});

test("X23 §4: the performance overlay strip marks the mode in use at rest", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /<div className="ph-quick-caption ph-quick-overlay-heading">\{more\.overlay\}<\/div>/);
  assert.match(center, /\.ph-quick-overlay-heading\{height:16px;line-height:16px;padding:0 4px;font-size:10\.5px!important;font-weight:600;letter-spacing:\.1em!important;text-transform:uppercase;color:\$\{X23\.kicker\}\}/);
  assert.match(center, /\.ph-segment\.DialogButton:not\(#core-x23\)\.on\{background-color:\$\{X23\.segmentOn\}!important;background-image:none!important;color:\$\{X23\.ink\}!important\}/, "no line at rest: a tint");
  assert.match(center, /\.ph-segment\.on::before\{content:"";position:absolute;top:5px;right:5px;width:4px;height:4px;border-radius:50%;background:\$\{CORE\.crimson\}/, "and the 4 px dot");
  assert.match(center, /segmentOn: coreAlpha\(CORE\.crimson, 0\.22\)/);
});

test("X23 §5: every row carries a live value and a chevron", () => {
  assert.equal(quick.displayRowValue({ mode: "4k120" }), "4K · 120");
  assert.equal(quick.displayRowValue({ mode: null, width: 2560, height: 1440, refreshHz: 144 }), "1440p · 144");
  assert.equal(quick.displayRowValue(null), "");
  assert.equal(quick.usageRowValue(23.4, 57.2), "23% · 57°C");
  assert.equal(quick.usageRowValue(5, undefined), "5%");
  assert.equal(quick.usageRowValue(5, 400), "5%", "an implausible temperature is no reading");
  assert.equal(quick.controllerRowValue([{ name: "Xbox 360 Controller", hardware: "045e:7eb0" }, { name: "DualSense Wireless Controller", hardware: "054c:0ce6" }]), "DualSense", "never Core's virtual pad");
  assert.equal(quick.controllerRowValue([{ name: "Xbox 360 Controller", hardware: "045e:7eb0" }]), "Xbox 360", "the virtual pad when it is all there is");
  assert.equal(quick.controllerRowValue([]), "");
  const center = source("ControlCenter.tsx");
  assert.match(center, /<TbChevronRight className="ph-quick-chevron" aria-hidden="true" \/>/);
  assert.match(center, /row\("controller", <TbDeviceGamepad2 \/>, words\.controllerLayout, \(\) => openControllerLayout\(gameAppId\), controllerName\)/);
  assert.match(center, /font-size:12\.5px!important;color:\$\{X23\.steel\};font-variant-numeric:tabular-nums/);
  assert.match(center, /border-bottom:1px solid \$\{X23\.hairline\}!important/, "hairlines between the rows");
});

test("X23 §6: Usage: Storage instead of DISK C:, a thin bar per reading", () => {
  const tasks = loadTs("dashboardTasks.ts", { "./api": {} }, new Map());
  const usage = loadTs("CoreUsage.tsx", { "./decky": { DFL: {}, SP_REACT: {} }, "./api": {}, "react-icons/tb": {}, "./dashboardTasks": tasks, "./coreTasksLocale": { formatRate: v => `${v} B/s`, tasksCopy: () => ({}), usageHigh: () => false } }, new Map());
  const report = { cpuPercent: 40, gpuAvailable: true, gpuPercent: 10, memoryPercent: 50, memoryUsedMb: 1024, memoryTotalMb: 2048, networkBytesPerSecond: 50,
    disks: [{ name: "C:", kind: "nvme", bytesPerSecond: 100 }, { name: "D:", kind: "hdd", bytesPerSecond: 0 }] };
  const lines = plain(usage.usageLines(report, { network: [100] }, {}, { cpu: "CPU", gpu: "GPU", memory: "Memory", disk: usage.storageWord("en"), network: "Network" }));
  assert.deepEqual(lines.map(line => line.title), ["CPU", "GPU", "Memory", "Storage 1", "Storage 2", "Network"]);
  assert.ok(!lines.some(line => /C:|D:/.test(line.title + line.detail)), "no drive letters");
  assert.equal(lines[3].detail, "NVMe SSD");
  assert.equal(lines[4].detail, "HDD");
  assert.deepEqual(lines.map(line => line.tone), ["crimson", "crimson", "crimson", "steel", "steel", "steel"]);
  assert.equal(lines[0].fill, 0.4);
  // 3.4.21 (Y16): against its recent peak but never under a floor of real activity, so 50 B/s of noise reads empty.
  assert.ok(lines[5].fill < 0.01, "an idle network reads near empty");
  for (const language of languages) assert.ok(usage.storageWord(language));
  const pane = source("CoreUsage.tsx");
  assert.match(pane, /\.core-usage-bar\{grid-column:1 \/ -1;display:block;height:3\.5px;/);
  assert.match(pane, /disk: storageWord\(locale, copy\.disk\)/);
  assert.doesNotMatch(pane, /<svg className="core-usage-chart"/, "the sparkline's empty band is gone");
});

test("X23: the whole main view fits one 1080p screen (model and tour check)", () => {
  const all = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  assert.equal(quick.ROW_HEIGHT.header, 0, "the header is the title row");
  assert.ok(quick.fitsOnScreen(all, 1080, quick.TV_SCALE), `${quick.quickPanelHeight(all)} <= ${quick.quickAccessContentHeight(1080, quick.TV_SCALE)}`);
  assert.ok(quick.fitsOnScreen(all, 2160, quick.TV_SCALE * 2));
  const ok = { bottom: 600, footerTop: 700, overflow: 0, tiles: 4, captions: 4, output: "LG TV", titleButtons: true };
  assert.deepEqual(plain(checks.quickCoreVerdict(ok)), [{ id: "quickCore", ok: true }]);
  assert.match(checks.quickCoreVerdict({ ...ok, overflow: 40 })[0].why, /scrolls \(40 px more\)/);
  assert.match(checks.quickCoreVerdict({ ...ok, bottom: 720 })[0].why, /20 px under the footer/);
  assert.ok(checks.quickCoreVerdict({ ...ok, captions: 3 }).some(result => /1 of 4 tiles have no caption/.test(result.why ?? "")));
  assert.ok(checks.quickCoreVerdict({ ...ok, output: "3 - LG TV" }).some(result => /Windows' number/.test(result.why ?? "")));
  assert.ok(checks.quickCoreVerdict({ ...ok, titleButtons: false }).some(result => /title row/.test(result.why ?? "")));
  assert.match(source("coreUiChecks.ts"), /\.\.\.checkQuickCore\(doc\), \.\.\.checkJarvisQam\(doc\), \.\.\.checkQamNotifications\(doc\),/);
});
