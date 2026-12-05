// Eternal Core 3.4.11: what the 3.4.10 UI Tour showed still wrong (docs/eternal/QUEUE-3.4.10.md, CORE-UI.md "3.4.11").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "src");
const source = (file) => readFileSync(join(src, file), "utf8");
const agent = (file) => readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", file), "utf8");
const LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

const steamPages = (controller) => [
  { title: "System", route: "/settings/system", content: "system" },
  { title: "Notifications", route: "/settings/notifications", content: "notifications" },
  { title: "Display", route: "/settings/display", content: "display" },
  "separator",
  { title: "Audio", route: "/settings/audio", content: "audio" },
  controller,
  { title: "Keyboard", route: "/settings/keyboard", content: "keyboard" },
  { title: "Home", route: "/settings/home", content: "home" },
];

test("1. tour 33: Steam's Controller page joins Core's controller card by any part of its route, its link, or (last) its exact title", () => {
  const model = loadTs("coreSettingsMergeModel.ts");
  const titles = { controller: ["Controller"], sound: ["Sound"], display: ["Display & performance"], notifications: ["Notifications"] };
  for (const controller of [
    { title: "Controller", route: "/settings/controller/:section?", content: "c" },
    { title: "Controller", route: "/settings/input/controller", content: "c" },
    { title: "Controller", link: "/controller/settings", content: "c" },
    { title: "Controller", content: "c" },
    { title: { props: { children: "Controller" } }, content: "c" },
  ]) {
    const pages = steamPages(controller);
    const plan = model.planMerge(pages, titles);
    assert.ok(!plan.group.includes("controller"), `${JSON.stringify(controller)}: no second Controller row in Core's group`);
    assert.equal(plan.merged[pages.indexOf(controller)], "controller");
  }
  assert.equal(model.planMerge(steamPages({ title: "Controller", content: "c" }), titles).via.controller, "title");
  assert.equal(model.planMerge(steamPages({ title: "Controller", route: "/settings/gamepad", content: "c" }), titles).via.controller, "route");
  // Without titles (and no name), Core's card joins the group as before: nothing goes missing.
  assert.ok(model.planMerge(steamPages({ title: "Controller", content: "c" })).group.includes("controller"));
  // A title only matches exactly: "Controller Shortcuts" is not the Controller page.
  assert.ok(model.planMerge(steamPages({ title: "Controller shortcuts", content: "c" }), titles).group.includes("controller"));
  // The snapshot records the list (no content).
  const pages = steamPages({ title: "Controller", content: "c" });
  const summary = model.summarizePages(pages, model.planMerge(pages, titles));
  assert.deepEqual(summary[5], { title: "controller", route: undefined, identifier: undefined, link: undefined, keys: [], merged: "controller", via: "title" });
  assert.equal(summary[3].title, "|");
  assert.ok(!JSON.stringify(summary).includes('"content"'));
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /titles: categoryTitles\(language\)/);
  assert.match(source("index.tsx"), /settingsMerge: \{ \.\.\.settingsMergeStatus \}/, "the Core UI snapshot carries what the merge saw");
});

test("5. tour 66: TabMaster finds Steam's Home page where it reads the list (ret2.props.children.props.pages)", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /return <Boundary fallback=\{native\} pages=\{merged\}>/);
  assert.match(merge, /createElement\(boundaryType, pages === undefined \? \{ fallback \} : \{ fallback, pages \}, children\)/);
  // Steam's page objects are kept as they are in the merged list (TabMaster patches the Home page's content in place).
  const model = loadTs("coreSettingsMergeModel.ts");
  const pages = steamPages({ title: "Controller", route: "/settings/controller", content: "c" });
  const merged = model.mergeSettingsPages(pages, { corePage: (id) => ({ title: id, content: id }), mergedContent: (category, steam) => `${category}+${steam}` });
  assert.equal(merged.find((page) => page.route === "/settings/home"), pages[7]);
});

test("2. tours 33/56/60: a settings page is one surface; no field or information row draws a box inside the page's card", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-controls-page \[class\*="Field"\]:not\(\.gpfocus\):not\(\.gpfocuswithin\):not\(:focus-visible\)\{background:transparent!important;background-image:none!important;box-shadow:none!important\}/);
  assert.match(center, /\.ph-controls-page \[class\*="PanelSection"\]\{background:transparent!important;margin-left:0!important;margin-right:0!important;padding-left:0!important;padding-right:0!important\}/);
  assert.match(center, /\.ph-controls-page \.core-voice \.core-voice-button:not\(\.muted\):not\(\.gpfocus\):not\(:focus-visible\),\.ph-controls-page \.core-voice-row,\.ph-controls-page \.core-stream-row:not\(\.gpfocus\):not\(:focus-visible\)\{background:transparent!important\}/);
  // Focus is untouched: the standard's row still draws on a focused field (dialog-fields) and Core's rows.
  assert.doesNotMatch(center, /\.ph-controls-page \[class\*="Field"\]\{background/);
});

test("3. tour 54: the audio card's parts carry no padding of their own; only the field rows keep Steam's rhythm", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \[class\*="Field"\]\{padding-top:0!important;padding-bottom:0!important;margin-top:0!important;margin-bottom:0!important;min-height:0!important;height:auto!important\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \.qsDropdownField>\[class\*="Field"\],\.ph-quick-card\[data-core-quick="audio"\]>\[class\*="Field"\]\{padding-top:8px!important;padding-bottom:4px!important\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \[class\*="Field"\] \[class\*="FieldChildren"\]\{flex:0 0 auto!important;margin-top:6px!important\}/);
  assert.doesNotMatch(center, /\.qsDropdownField \[class\*="Field"\]\{padding-top:8px/, "3.5's rule (8 + 6 px on every part) is gone");
});

test("4. tour 66: the TV pairs from the TV (Health's fix and Settings > Power), the desktop app's own pairing", async () => {
  const pairing = loadTs("coreTvPairing.ts");
  for (const language of LANGUAGES) {
    const words = pairing.tvPairCopy(language);
    for (const [key, value] of Object.entries(words)) assert.ok(typeof value === "string" && value.length > 1, `${language}.${key}`);
    assert.doesNotMatch(JSON.stringify(words), /Playhub|Decky|desktop app|Gaming Mode >/);
  }
  assert.equal(pairing.TV_PAIR_LANGUAGES.length, 12);
  const en = pairing.tvPairCopy("en");
  assert.equal(en.prompt, "Accept the prompt on your TV with its remote.");
  const msg = (outcome) => pairing.tvPairMessage({ ok: outcome === "Done", outcome }, en);
  assert.deepEqual(msg("Done"), { ok: true, text: en.done, outcome: "Done" });
  for (const [outcome, text] of [["NotFound", en.notFound], ["Rejected", en.rejected], ["PromptTimedOut", en.timedOut], ["Unreachable", en.unreachable], ["StreamMode", en.stream], ["Failed", en.failed], ["Odd", en.failed]])
    assert.equal(msg(outcome).text, text, outcome);
  assert.equal(pairing.tvPairMessage({}, en).text, en.agentDown, "an agent that does not answer");

  // The flow: find, then the prompt line, then the outcome. Each line is one sentence.
  const run = async (answers) => {
    const calls = [], lines = [];
    const result = await pairing.runTvPairing(async (method) => { calls.push(method); const value = answers[method]; if (value instanceof Error) throw value; return value; }, en, (line) => lines.push(line));
    return { calls, lines, result };
  };
  let flow = await run({ core_tv_find: { ok: true, outcome: "Ready", address: "192.168.1.50" }, core_tv_pair: { ok: true, outcome: "Done", paired: true } });
  assert.deepEqual(flow.calls, ["core_tv_find", "core_tv_pair"]);
  assert.deepEqual(flow.lines, [en.searching, en.prompt, en.done]);
  assert.equal(flow.result.ok, true);
  flow = await run({ core_tv_find: { ok: false, outcome: "NotFound" } });
  assert.deepEqual(flow.calls, ["core_tv_find"], "no TV: no pairing prompt is asked for");
  assert.deepEqual(flow.lines, [en.searching, en.notFound]);
  flow = await run({ core_tv_find: { ok: true, outcome: "Ready" }, core_tv_pair: { ok: false, outcome: "PromptTimedOut" } });
  assert.deepEqual(flow.lines, [en.searching, en.prompt, en.timedOut]);
  flow = await run({ core_tv_find: new Error("down") });
  assert.deepEqual(flow.lines, [en.searching, en.agentDown]);
  flow = await run({ core_tv_find: {} });
  assert.equal(flow.result.ok, false);

  // Health: the TV row's fix is a button that pairs here (never a step that sends the user to the PC).
  const health = loadTs("healthReport.ts", { "./decky": {} });
  const lines = health.healthLines({ rows: [{ id: "tv", level: "attention", state: "not-paired", data: {}, fix: { action: "tv:pair", label: "Pair the TV", step: null, key: "tv.not-paired" } }] }, "it");
  const tv = lines.find((line) => line.id === "tv");
  assert.ok(tv.actions.some((action) => action.id === "tv:pair" && action.fix && action.label === "Abbina la TV"), "Health offers Pair the TV, in the user's language");
  for (const language of LANGUAGES) assert.notEqual(health.healthCopy(language).fxTv, "fxTv", language);
  const section = source("HealthSection.tsx");
  assert.match(section, /if \(action\.id === "tv:pair"\) \{/);
  assert.match(section, /openTvPairing\(locale, outcome => \{/);
  // Settings > Power: the TV line is the settings and the button, not "set on the PC".
  const center = source("ControlCenter.tsx");
  assert.match(center, /<TvPowerSettings locale=\{locale\} title=\{words\.tvTitle\} \/>/);
  assert.doesNotMatch(source("corePowerSettings.ts"), /tvLine|LG webOS/);
  const dialog = source("CoreTvPair.tsx");
  assert.match(dialog, /void runTvPairing\(method => call\(method\), words,/);
  assert.match(dialog, /void save\("tvEnabled", on\)/);
  // The backend and the agent.
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  assert.match(main, /async def core_tv_find\(self\):\n        return await asyncio\.to_thread\(self\._agent_local, "POST", "\/tv\/find", timeout=12\)/);
  assert.match(main, /async def core_tv_pair\(self\):\n        return await asyncio\.to_thread\(self\._agent_local, "POST", "\/tv\/pair-here", timeout=80\)/);
  assert.match(main, /_TV_SETTING = r"\(\?:[^"]*\|tvEnabled\|tvTurnOn\|tvTurnOff\|tvInput\|/);
  const host = agent("MarkIIIHost.TvPairing.cs");
  assert.match(host, /app\.MapPost\("\/tv\/find"/);
  assert.match(host, /app\.MapPost\("\/tv\/pair-here"/);
  assert.match(host, /TvPairFromTv\.ChooseAddress\(tv\.Address, found\)/);
  assert.match(host, /TvPairFromTv\.MacToSave\(tv\.MacAddress, result\.MacAddress\)/);
  assert.match(agent("MarkIIIHost.cs"), /MapTvPairing\(app\);/);
  const fix = agent("HealthFix.cs");
  assert.match(fix, /\["tv\.not-paired"\] = TvPairAction,/);
  assert.doesNotMatch(fix, /Pair the TV on the PC/);
  assert.match(agent("MarkIIIHost.TvSettings.cs"), /case "tvInput":/);
});

test("6. tour 70: System's startup buttons are one-line buttons, and a System card ends with its last row", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-controls-page \.ph-mode-actions \.ph-mode-action\{height:52px!important;flex-direction:row!important;/);
  const dash = source("DashboardPage.tsx");
  assert.match(dash, /\.ph-system-block \.ph-controls\.ph-controls-page \{ padding-bottom: 0; \}/);
  assert.match(dash, /\.ph-system-block \.qsRedesign \{ padding-bottom: 0 !important; \}/);
  // The Stream mode line and the toggle under it share one row style on a page.
  assert.match(center, /\.ph-controls-page \.core-voice-row-title,\.ph-controls-page \.core-stream-title\{font-size:16px!important;font-weight:400!important\}/);
});

test("7. tour 30: Media's empty page is not one big focused row", () => {
  const styles = source("coreUiStyles.ts");
  assert.match(styles, /\$\{media\}\[\$\{PALETTE_SEEN_ATTR\}\]:not\(\[\$\{CORE_PAL_ATTRIBUTE\}\]\):is\(\.gpfocus,:focus-visible\):not\(:has\(img\)\)\{\$\{imp\(\{ "background-color": "transparent", "background-image": "none" \}\)\}\}/);
});
