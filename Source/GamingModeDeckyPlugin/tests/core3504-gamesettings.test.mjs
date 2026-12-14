// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md): one pane in Quick Access > Core and on the game page
// with Display & HDR, AMD Radeon, Lossless Scaling and OptiScaler. The pure half (core3504GameSettings.ts) loaded alone, the
// drawing and wiring read from the sources, the backend's relays matching the agent's routes, the Python rules
// (tests/test_core_game_settings.py) run here, the shipped copies byte-identical, and How long to beat's current search.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plugin = (file) => readFileSync(join(here, "..", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", file), "utf8");
const raw = (file) => readFileSync(join(here, "..", "..", file));
const gs = loadTs("core3504GameSettings.ts", {}, new Map());
const plain = (value) => JSON.parse(JSON.stringify(value));

test("Game settings words: every key in Core's 12 languages, no plumbing named", () => {
  assert.deepEqual([...gs.GS_LANGUAGES].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const english = gs.gsCopy("en");
  for (const language of gs.GS_LANGUAGES) {
    const words = gs.gsCopy(language);
    assert.deepEqual(Object.keys(words).sort(), Object.keys(english).sort(), language);
    for (const key of Object.keys(english)) {
      assert.ok(typeof words[key] === "string" && words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|homebrew|registry|exception|error|ADLX|\.dll|\.ini|Settings\.xml/i, `${language}.${key} names no plumbing`);
    }
  }
  assert.equal(gs.gsCopy("ua").title, gs.gsCopy("uk").title);
  assert.equal(gs.gsCopy("xx").title, "Game settings");
  assert.match(english.warnBody, /ban/, "the install warning says online games may ban");
});

const amdAnswer = (rows, available = true) => ({ appId: 1091500, amd: { available, legacy: false, rows } });
const ROWS = [
  { id: "rsr", kind: "tri", choice: null, now: false }, { id: "afmf", kind: "tri", choice: true, now: true },
  { id: "antilag", kind: "tri", choice: false, now: false }, { id: "sharpening", kind: "tri", choice: null, now: false },
  { id: "sharpening_value", kind: "level", choice: null, now: 80, values: [20, 40, 60, 80, 100] },
  { id: "wfvr", kind: "level", choice: 2, now: 2, values: [0, 1, 2, 3] }, { id: "chill", kind: "tri", choice: true, now: true },
];

test("AMD: only what the GPU supports, hidden on other GPUs, As it is / On / Off", () => {
  const amd = gs.parseAmd(amdAnswer(ROWS));
  assert.deepEqual(amd.rows.map(row => row.id), ["rsr", "afmf", "antilag", "sharpening", "sharpening_value", "wfvr"], "an unknown row (chill: the frame cap is the Living room's) is dropped");
  assert.deepEqual(gs.amdVisible(amd).map(row => row.id), ["rsr", "afmf", "antilag", "sharpening", "wfvr"], "the strength only while sharpening is chosen on");
  assert.equal(gs.amdNext(amd.rows[0]), true); assert.equal(gs.amdNext(amd.rows[1]), false); assert.equal(gs.amdNext(amd.rows[2]), null);
  assert.equal(gs.amdNext(amd.rows[5]), 3); assert.equal(gs.amdNext({ ...amd.rows[5], choice: 3 }), null);
  const words = gs.gsCopy("en");
  assert.equal(gs.amdValue(amd.rows[0], words), "As it is");
  assert.equal(gs.amdValue(amd.rows[5], words), "On unless the game asks");
  assert.equal(gs.parseAmd(amdAnswer(ROWS, false)).rows.length, 0);
  assert.deepEqual(gs.gsGroups(gs.parseAmd(amdAnswer([], false)), null, null), ["display"], "no AMD group on a non-AMD PC");
  assert.equal(gs.parseAmd({}), null);
});

test("Lossless Scaling: its main options as rows, only when it is installed", () => {
  const answer = { appId: 1, lossless: { found: true, on: true, rows: [
    { id: "scaling_type", value: "Off", values: ["Off", "LS1", "FSR"] }, { id: "frame_generation", value: "LSFG3", values: ["Off", "LSFG1", "LSFG2", "LSFG3"] },
    { id: "lsfg3_multiplier", value: 2, values: [2, 3, 4] }, { id: "lsfg_flow_scale", value: 100, values: [25, 50, 75, 100] }, { id: "hotkey", value: "F1", values: [] }] } };
  const ls = gs.parseLs(answer);
  assert.deepEqual(ls.rows.map(row => row.id), ["scaling_type", "frame_generation", "lsfg3_multiplier", "lsfg_flow_scale"]);
  assert.equal(gs.lsNext(ls.rows[1]), "Off", "the last value goes round to the first");
  assert.equal(gs.lsNext(ls.rows[2]), 3);
  const words = gs.gsCopy("en");
  assert.equal(gs.lsValue(ls.rows[0], words), "Off"); assert.equal(gs.lsValue(ls.rows[1], words), "LSFG 3"); assert.equal(gs.lsValue(ls.rows[2], words), "×2");
  assert.deepEqual(gs.gsGroups(null, gs.parseLs({ lossless: { found: false, rows: [] } }), null), ["display"]);
  assert.deepEqual(gs.gsGroups(null, ls, null), ["display", "lossless"]);
});

const optiView = (extra = {}) => ({ appId: 1091500, state: "installed", running: false, busy: false, rdna4: true, antiCheat: { protected: false, reason: "" },
  installed: { version: "0.9.5", proxy: "dxgi.dll" }, latest: "0.9.6", update: true,
  options: { dx12: "fsr", dx11: "auto", vulkan: "auto", fsr: "fsr4", fg: "off", output: "off", sharpness: "auto" },
  choices: { dx12: ["auto", "fsr", "xess"], fsr: ["auto", "fsr4", "fsr31"], fg: ["auto", "off", "optifg"], output: ["off", "1.25", "1.5", "2.0"] }, lastResult: null, ...extra });

test("OptiScaler: state, rows, and every result as one plain sentence", () => {
  const opti = gs.parseOpti(optiView());
  assert.equal(opti.version, "0.9.5"); assert.equal(opti.update, true);
  assert.equal(gs.optiNext(opti, "dx12"), "xess"); assert.equal(gs.optiNext(opti, "fg"), "optifg"); assert.equal(gs.optiNext(opti, "vulkan"), null, "no choices, no row");
  const words = gs.gsCopy("en");
  assert.equal(gs.optiValue(opti, "fsr", words), "FSR 4"); assert.equal(gs.optiLabel("dx12", words), "Upscaler · DirectX 12");
  assert.equal(gs.optiStatus(opti, words), "Installed · 0.9.5");
  assert.equal(gs.optiStatus(gs.parseOpti(optiView({ state: "refused", installed: null })), words), words.optiRefused);
  assert.equal(gs.parseOpti({ ok: false, result: "anti-cheat", view: optiView({ state: "refused" }) }).state, "refused", "a 409 carries the view");
  for (const code of ["install:installed", "update:updated", "restore:restored", "restore:restored-kept", "close-the-game", "anti-cheat", "download-failed",
    "hash-mismatch", "no-published-hash", "current", "install:backup-failed", "something-new"]) {
    const sentence = gs.optiResult(code, words);
    assert.ok(sentence.length > 0 && !/[a-z]-[a-z]/.test(sentence.replace(/Anti-Lag|anti-cheat/gi, "")), `${code}: ${sentence}`);
  }
  assert.equal(gs.optiResult("install:anti-cheat", words), words.rAntiCheat);
  assert.equal(gs.optiResult("busy", words), "");
  assert.equal(gs.parseOpti({ state: "installed" }), null);
});

test("The pane: Eternal's kit, four groups, the warning before every install, no Steam blue", () => {
  const pane = source("CoreGameSettings.tsx");
  assert.match(pane, /import \{ KitHint, KitPage, KitRow, KitSection, KitToggle \} from "\.\/eternalKit";/);
  assert.doesNotMatch(pane + source("core3504GameSettings.ts"), /#1a9fff|#1999ff|#66c0f4|#1a44c2/i, "no Steam blue");
  assert.match(pane, /<CoreThisGame appId=\{id\} locale=\{locale\} title=\{false\} omit=\{\["frameCap"\]\} \/>/, "Display & HDR: the Living room rows, the frame cap moved");
  assert.match(pane, /<CoreThisGame appId=\{id\} locale=\{locale\} title=\{false\} only=\{\["frameCap"\]\} label=\{words\.chill\} hint=\{false\} \/>/, "the frame cap in the AMD group, same store");
  assert.match(pane, /showModal\(<ConfirmModal strTitle=\{words\.warnTitle\} strDescription=\{words\.warnBody\}[\s\S]{0,240}?onOK=\{\(\) => optiAction\("install", true\)\}/, "install only after the warning");
  assert.doesNotMatch(pane, /optiAction\("install"\)/, "never an install without the confirmation");
  assert.match(pane, /data-core-game-settings=\{id\} data-core-gs-groups=\{groups\.join\(" "\)\}/);
  for (const call of ["core_game_settings_amd", "core_game_settings_amd_set", "core_game_settings_ls", "core_game_settings_ls_set", "core_optiscaler", "core_optiscaler_action", "core_optiscaler_option", "core_game_settings_set"])
    assert.match(pane, new RegExp(`backendCall<[^(]*\\("${call}"`), call);
  const center = source("ControlCenter.tsx");
  const quick = center.slice(center.indexOf("function PerGamePane("), center.indexOf("function PerformanceExtras("));
  assert.match(quick, /<CoreGameSettings appId=\{game\.appId\} locale=\{locale\} title=\{false\} \/>/);
  assert.doesNotMatch(quick, /QuickToggle id="anti-lag"|QuickToggle id="lossless"/, "the scattered switches are gone");
  assert.match(source("coreGamePage.tsx"), /<CoreGameSettings key="core-game-settings" appId=\{appId\} locale=\{gameLocale\(\)\} \/>/);
  const thisGame = source("CoreThisGame.tsx");
  assert.match(thisGame, /livingRows\(game\)\.filter\(row => !\(omit \?\? \[\]\)\.includes\(row\) && \(!only \|\| only\.includes\(row\)\)\)/);
});

test("Backend: the relays validate and reach the agent's OptiScaler routes", () => {
  const main = plugin("main.py");
  for (const name of ["core_game_settings_amd", "core_game_settings_amd_set", "core_game_settings_ls", "core_game_settings_ls_set", "core_optiscaler", "core_optiscaler_action", "core_optiscaler_option"])
    assert.match(main, new RegExp(`async def ${name}\\(self`), name);
  assert.match(main, /action not in \("install", "update", "restore", "check"\)/);
  assert.match(main, /"\/core\/game\/optiscaler\?appId=" \+ str\(app_id\)/);
  assert.match(main, /"POST", "\/core\/game\/optiscaler", body/);
  assert.match(main, /"POST", "\/core\/game\/optiscaler\/option"/);
  const host = repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.OptiScaler.cs");
  for (const route of ['app.MapGet("/core/game/optiscaler"', 'app.MapPost("/core/game/optiscaler"', 'app.MapPost("/core/game/optiscaler/option"']) assert.ok(host.includes(route), route);
  assert.match(main, /_GS = _runtime\._GS/);
  assert.match(main, /if control == "antilag":\s+body\["antiLag"\] = False/, "the Anti-Lag row clears the old switch, so the two never disagree");
});

test("Quick settings: Settings.xml written safely, AMD put back only where it still holds Core's value, WFVR in the helper", () => {
  const qs = plugin("quick_settings/main.py");
  const writers = ["def _write_lossless_profile_settings(", "def _write_lossless_autoscale_profile(", "def _remove_lossless_autoscale_profiles("];
  for (const writer of writers) {
    const start = qs.indexOf(writer);
    const body = qs.slice(start, qs.indexOf("\ndef ", start + 10));
    assert.ok(start > 0 && body.includes("_ls_safe_write(path, "), `${writer} writes through _ls_safe_write`);
    assert.ok(!body.includes("os.replace(temporary, path)"), `${writer} never replaces the file itself`);
  }
  const safe = qs.slice(qs.indexOf("def _ls_safe_write("), qs.indexOf("def _write_lossless_profile_settings("));
  assert.ok(safe.indexOf("_GS.ls_write_verdict(") < safe.indexOf("shutil.copyfile(path, backup)") && safe.indexOf("shutil.copyfile(path, backup)") < safe.indexOf("os.replace(temporary, path)"),
    "checked, then backed up, then replaced");
  assert.match(qs, /span = _ls_default_block_span\(text\)\s+if not span:\s+return \{"ok": False, "message": "Lossless Scaling Default profile was not found\."\}\s+default_block = text\[span\[0\]:span\[1\]\]/,
    "the Default profile found after the old managed profiles are removed");
  assert.match(qs, /target, restored, kept = _GS\.amd_restore_target\(baseline, applied, current, _normalize_amd_profile\)/);
  assert.match(qs, /self\._amd_record_load\(\)/, "a backend restart mid-game still puts Radeon back");
  const helper = plugin("quick_settings/amd/Program.cs");
  assert.match(helper, /services\.GetWaitForVerticalRefresh\(gpu, wfvrPtr\)/);
  assert.match(helper, /case "wfvr":/);
  assert.match(helper, /sb\.Append\(",\\"wfvr\\":\{"\);/);
});

test("Python rules (tests/test_core_game_settings.py)", { skip: spawnSync("python3", ["--version"]).status !== 0 }, () => {
  const run = spawnSync("python3", ["-m", "unittest", "tests/test_core_game_settings.py"], { cwd: join(here, ".."), encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
});

test("The shipped copies of the backend are byte-identical", () => {
  for (const file of ["main.py", "quick_settings/main.py", "quick_settings/core_game_settings.py", "quick_settings/amd/Program.cs"])
    assert.ok(raw(`GamingModeDeckyPlugin/${file}`).equals(raw(`Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/${file}`)), file);
});

test("Tour: gameSettings3504 records the groups, AMD controls, Lossless Scaling and OptiScaler", () => {
  const node = (attrs) => ({ getAttribute: name => attrs[name] ?? null, getBoundingClientRect: () => ({ width: 300, height: 400 }) });
  const doc = (attrs) => ({ querySelectorAll: () => attrs ? [node(attrs)] : [] });
  const seen = gs.checks3504GameSettings(doc({ "data-core-game-settings": "1091500", "data-core-gs-groups": "display amd lossless optiscaler", "data-core-gs-amd": "rsr afmf antilag", "data-core-gs-ls": "found", "data-core-gs-opti": "none" }));
  assert.equal(seen[0].id, "gameSettings3504"); assert.equal(seen[0].ok, true);
  assert.match(seen[0].where, /groups display, amd, lossless, optiscaler; AMD rsr afmf antilag; Lossless Scaling found; OptiScaler none/);
  assert.equal(gs.checks3504GameSettings(doc({ "data-core-gs-groups": "amd" }))[0].ok, false);
  assert.deepEqual(plain(gs.checks3504GameSettings(doc(null))), []);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3504GameSettings\(doc\), \/\/ 3\.5\.4/);
  const tour = source("coreUiTour.ts");
  assert.match(tour, /export const QAM_GAME_SETTINGS_KEY = "qam-core-game-settings";/);
  assert.match(tour, /deps\.steam\.openQuickPane!\("game"\)/);
  assert.match(tour, /if \(!safe\(\(\) => deps\.steam\.runningGame\?\.\(\) \?\? 0, 0\)\) \{ await skip\(QAM_GAME_SETTINGS_KEY, gameTitle, QAM_NO_GAME\); return; \}/, "skipped, with its reason, when no game runs");
  assert.match(source("CoreUiTourPanel.tsx"), /pane === "players" \|\| pane === "game"\) requestQuickPane\(pane\)/);
});

test("How long to beat: Core asks HowLongToBeat's current search (as HLTB for Deck 1.5.1 does)", () => {
  const hltb = loadTs("coreHltb.ts", {}, new Map());
  assert.deepEqual([...hltb.HLTB_SEARCH_PATHS], ["/api/search/site", "/api/search", "/api/s"]);
  assert.equal(hltb.HLTB_FALLBACK_SEARCH, "/api/search/site");
  const body = JSON.parse(hltb.searchBody("Persona 3 Reload", { token: "T", key: "hpKey", value: "v" }));
  assert.deepEqual(body.searchOptions.games.year, { mode: "include", values: [] });
  assert.deepEqual(body.searchOptions.games.gameplay.genre, { mode: "include", values: [] });
  assert.deepEqual(body.searchOptions.games.rangeTime, { min: null, max: null });
  assert.equal(body.hpKey, "v");
  assert.match(hltb.searchHeaders({ token: "T" })["User-Agent"], /^Mozilla\/5\.0/);
  assert.match(source("coreHltb.ts"), /SDH-Stewardship\/hltb-for-deck,\s*\/\/ MIT/);
});
