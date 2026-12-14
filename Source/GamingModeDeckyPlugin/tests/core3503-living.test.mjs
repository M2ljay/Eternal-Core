// Eternal Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md): "This game" (settings per game) on the game page and in Quick
// Access, Sleep with a game running and the wake toasts, Boot into Core. The pure half (core3503Living.ts) loaded alone, the
// drawing and wiring read from the sources, the backend matching the agent's routes. Regexes that read a source file never
// use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plugin = (file) => readFileSync(join(here, "..", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", file), "utf8");
const living = loadTs("core3503Living.ts", {}, new Map());

const TV = "{0.0.0.00000000}.{11111111-1111-1111-1111-111111111111}";
const HEADSET = "{0.0.0.00000000}.{22222222-2222-2222-2222-222222222222}";
const answer = (profile = {}, extra = {}) => ({
  hdr: { supported: true, on: true }, overlay: { supported: true, levels: ["off"], level: "off" },
  game: {
    appId: 1091500, name: "Cyberpunk 2077", running: true,
    supported: { frameLimit: true, antiLag: true, lossless: false, hdr: true, display: true, audio: true, volume: true },
    profile: { enabled: false, frameLimit: null, antiLag: false, lossless: false, hdr: false, hdrMode: "keep", display: null, audioOutput: null, audioOutputName: null, volume: null, ...profile },
    options: { displayModes: [{ id: "4k120", width: 3840, height: 2160, refreshHz: 120 }, { id: "4k60", width: 3840, height: 2160, refreshHz: 60 }],
      outputs: [{ id: TV, name: "LG TV" }, { id: HEADSET, name: "Headset" }] },
    ...extra,
  },
});

test("Living room words: every key in Core's 12 languages, no plumbing named", () => {
  assert.deepEqual([...living.LIVING_LANGUAGES].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const english = living.livingCopy("en");
  for (const language of living.LIVING_LANGUAGES) {
    const words = living.livingCopy(language);
    for (const key of Object.keys(english)) {
      assert.equal(typeof words[key], "string", `${language}.${key}`);
      assert.ok(words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|homebrew|registry|winlogon|exception|error/i, `${language}.${key} names no plumbing`);
    }
  }
  assert.equal(living.livingCopy("ua").boot, living.livingCopy("uk").boot);
  assert.equal(living.livingCopy("xx").thisGame, "This game");
  assert.equal(english.boot, "Boot into Core");
});

test("This game: the agent's answer read safely, rows only for what the PC supports", () => {
  const game = living.parseLivingGame(answer());
  assert.equal(game.appId, 1091500);
  assert.deepEqual(living.livingRows(game), ["use", "display", "hdr", "frameCap", "sound", "volume", "controller"]);
  const bare = living.parseLivingGame(answer({}, { supported: { hdr: false, frameLimit: false, display: true, audio: true, volume: true }, options: {} }));
  assert.deepEqual(living.livingRows(bare), ["use", "volume", "controller"], "no modes or outputs listed: those rows stay away");
  assert.equal(living.parseLivingGame({ game: { appId: 0 } }), null);
  assert.equal(living.parseLivingGame(null), null);
  const odd = living.parseLivingGame(answer({ display: "8k", volume: 400, hdrMode: "auto", hdr: true, audioOutput: "x".repeat(300) }));
  assert.equal(odd.profile.display, null); assert.equal(odd.profile.volume, null); assert.equal(odd.profile.hdrMode, "on"); assert.equal(odd.profile.audioOutput, null);
});

test("This game: each row steps through its values and back to 'As it is'; any change turns the profile on", () => {
  const words = living.livingCopy("en");
  let game = living.parseLivingGame(answer());
  const apply = (row) => { const patch = living.livingStep(game, row); game = { ...game, profile: { ...game.profile, ...patch } }; return patch; };
  assert.deepEqual(apply("display"), { enabled: true, display: "4k120" });
  assert.equal(living.livingValue(game, "display", words), "4K · 120 Hz");
  apply("display"); assert.equal(game.profile.display, "4k60");
  apply("display"); assert.equal(game.profile.display, null); assert.equal(living.livingValue(game, "display", words), "As it is");
  assert.deepEqual(["on", "off", "keep"].map(() => apply("hdr").hdrMode), ["on", "off", "keep"]);
  assert.deepEqual(apply("sound"), { enabled: true, audioOutput: TV, audioOutputName: "LG TV" });
  apply("sound"); assert.equal(living.livingValue(game, "sound", words), "Headset");
  assert.deepEqual(apply("sound"), { enabled: true, audioOutput: null, audioOutputName: null });
  assert.equal(apply("volume").volume, 10); assert.equal(living.livingValue(game, "volume", words), "10%");
  assert.equal(apply("frameCap").frameLimit, 30); assert.equal(living.livingValue(game, "frameCap", words), "30 FPS");
  assert.ok([...living.FRAME_CAPS].every(cap => cap >= 30 && cap <= 300), "every frame cap is one the agent accepts (30-300)");
  assert.deepEqual(apply("use"), { enabled: false });
  assert.equal(living.livingStep(game, "controller"), null, "the controller layout is Steam's own choice, not a stored value");
  assert.deepEqual(living.livingRequest(1091500, { enabled: true, display: null, volume: undefined }), { appId: 1091500, enabled: true, display: null });
  assert.match(living.livingFooter(game, words), /^Applied now\./);
  assert.match(living.livingFooter({ ...game, running: false }, words), /^Takes effect the next time/);
});

test("Sleep with a game running: the route, the wake toasts, Boot into Core's state", () => {
  assert.equal(living.sleepRoute(1091500), "game");
  assert.equal(living.sleepRoute(0), "steam"); assert.equal(living.sleepRoute(undefined), "steam"); assert.equal(living.sleepRoute(1.5), "steam");
  assert.equal(living.wakeToastGoesHome("wakehome-1765656000"), true);
  assert.equal(living.wakeToastGoesHome("welcomeback-1765656000"), false);
  assert.ok(living.WAKE_BEATS_MS.every(ms => ms > 0 && ms <= 60000));
  assert.deepEqual(living.parseBoot({ on: true, route: "shell" }), { on: true, route: "shell" });
  assert.deepEqual(living.parseBoot({ ok: true, view: { on: false, route: "startup" } }), { on: false, route: "off" });
  assert.deepEqual(living.parseBoot({ on: true, route: "?" }), { on: true, route: "startup" });
  assert.equal(living.parseBoot({}), null);
  const words = living.livingCopy("en");
  assert.match(living.bootDescription({ on: true, route: "shell" }, words), /sign-in shell/);
  assert.match(words.bootHint + words.bootOnBody, /Shift/, "the way out (Shift at sign-in) is said");
});

test("This game is drawn with Eternal's kit, on the game page and in Quick Access", () => {
  const page = source("CoreThisGame.tsx");
  assert.match(page, /import \{ KitHint, KitPage, KitRow, KitSection, KitToggle \} from "\.\/eternalKit";/);
  assert.match(page, /runQuick\("preset", game\.appId\)/, "the layout through Steam's own SetSelectedConfigForApp (core3502ControlRuntime.ts)");
  assert.match(source("core3502ControlRuntime.ts"), /SetSelectedConfigForApp\?\.\(appId, p1\.index, next\.url, false\)/);
  assert.doesNotMatch(page + source("core3503Living.ts"), /#1a9fff|#1999ff|#66c0f4|gold/i, "no Steam blue");
  // 3.5.4: the rows are the first group of Core game settings (CoreGameSettings.tsx; tests/core3504-gamesettings.test.mjs), on
  // the game page and in Quick Access' game pane.
  assert.match(source("coreGamePage.tsx"), /<CoreGameSettings key="core-game-settings" appId=\{appId\} locale=\{gameLocale\(\)\} \/>/);
  assert.match(source("CoreGameSettings.tsx"), /<CoreThisGame appId=\{id\} locale=\{locale\} title=\{false\} omit=\{\["frameCap"\]\} \/>/);
  const center = source("ControlCenter.tsx");
  const pane = center.slice(center.indexOf("function PerGamePane("), center.indexOf("function PerformanceExtras("));
  assert.match(pane, /<CoreGameSettings appId=\{game\.appId\} locale=\{locale\} title=\{false\} \/>/);
});

test("Sleep is routed through the agent while a game runs; wake toasts can take Big Picture Home", () => {
  const index = source("index.tsx");
  assert.match(index, /if \(sleepRoute\(running\) === "game"\) \{/);
  assert.match(index, /controlCall<\[number\], any>\("core_sleep_with_game", running\)\.then\(answer => \{ if \(answer\?\.ok !== true\) suspend\(\); \}\)\.catch\(\(\) => suspend\(\)\);/,
    "the agent's 'no' falls back to Steam's own sleep");
  assert.match(index, /if \(wakeToastGoesHome\(toast\.id\)\) \{ try \{ \(DFL as any\)\.Navigation\?\.Navigate\?\.\("\/library\/home"\);/);
  assert.match(index, /RegisterForOnResumeFromSuspend\?\.\(\(\) => \{\s+for \(const delay of WAKE_BEATS_MS\)/);
  assert.match(source("ControlCenter.tsx"), /call<\[number\], any>\("core_sleep_with_game", running\)/);
});

test("Boot into Core: one switch in Settings > Core > Power, asked first, never the shell", () => {
  const settings = source("CoreSettings3420.tsx");
  const control = settings.slice(settings.indexOf("export function StartupModeControl("), settings.indexOf("export function StartupModeControl(") + 3000);
  assert.match(control, /<KitToggle testId="boot-into-core" label=\{living\.boot\}/);
  assert.match(control, /showModal\(<ConfirmModal strTitle=\{on \? living\.bootOnTitle : living\.bootOffTitle\}/);
  assert.match(control, /backendCall<\[boolean, number\], unknown>\("core_boot_set", on, 1\)/);
  assert.doesNotMatch(control, /\/default\/gaming|\/default\/desktop/, "the old Startup mode routes (they write the sign-in shell) are not used here");
});

test("The backend relays match the agent's routes, and both plugin copies are the same", () => {
  const main = plugin("main.py");
  for (const name of ["core_game_settings", "core_game_settings_set", "core_sleep_with_game", "core_boot", "core_boot_set"]) assert.match(main, new RegExp(`async def ${name}\\(`), name);
  assert.match(main, /"\/core\/game\/settings"/); assert.match(main, /"\/core\/sleep\/game"/); assert.match(main, /"\/core\/boot\?on="/); assert.match(main, /"\/core\/boot", timeout/);
  assert.match(main, /if type\(on\) is not bool or isinstance\(confirm, bool\) or confirm != 1:/);
  const agent = repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.LivingRoom.cs");
  for (const route of ['"/core/game/settings"', '"/core/sleep/game"', '"/core/boot"']) assert.ok(agent.includes(route), route);
  for (const key of ["appId", "enabled", "frameLimit", "antiLag", "lossless", "hdr", "hdrMode", "display", "audioOutput", "audioOutputName", "volume"])
    assert.ok(repo("GamingModeAgent/GamingMode.Services/QuickSettings.cs").includes(`"${key}"`), `the agent reads ${key}`);
  for (const id of living.DISPLAY_IDS) assert.ok(main.includes(`"${id}"`) && repo("GamingModeAgent/GamingMode.Services/QuickDisplay.cs").includes(`new("${id}"`), id);
  assert.equal(main, repo("Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"), "main.py mirrored byte for byte");
});
