// Eternal Core 3.5.5, UI sounds and the haptic tick (docs/eternal/CORE-UI.md "3.5.5 UI sounds"). The pure half
// (core3505Sounds.ts) loaded alone; the runtime is loaded with a fake Decky and a fake Web Audio; the wiring is read from
// the sources. Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const docs = (file) => readFileSync(join(here, "..", "..", "..", "docs", "eternal", file), "utf8");
const sounds = loadTs("core3505Sounds.ts", {}, new Map());
const chimes = loadTs("coreChimes.ts", {}, new Map());

test("the set: every cue, navigation cues under 120 ms, quiet, under the chimes' peak", () => {
  assert.deepEqual([...sounds.UI_CUES], ["focus", "select", "back", "toggleOn", "toggleOff", "page", "qamOpen", "qamClose", "error", "wake"]);
  assert.ok(sounds.UI_PEAK_MAX < chimes.CHIME_PEAK_MAX, "UI sounds sit under the toast chimes");
  for (const cue of sounds.UI_CUES) {
    const samples = sounds.renderCue(cue, 48000);
    const peak = sounds.peakOf(samples);
    assert.ok(peak > 0.005, `${cue} is audible (${peak})`);
    assert.ok(peak <= sounds.UI_PEAK_MAX, `${cue} peaks at ${peak.toFixed(4)}, at most ${sounds.UI_PEAK_MAX}`);
    for (const part of sounds.UI_SOUNDS[cue]) assert.ok(part.peak <= sounds.UI_PEAK_MAX && ["sine", "triangle"].includes(part.type), `${cue}: the chimes' timbre`);
    assert.ok(Math.abs(samples[samples.length - 1]) < 1e-4, `${cue} ends in silence (no click)`);
    assert.ok(Math.abs(samples[0]) < 1e-3, `${cue} starts from silence`);
  }
  for (const cue of sounds.NAV_CUES) assert.ok(sounds.cueDurationMs(cue) < sounds.NAV_MAX_MS, `${cue}: ${sounds.cueDurationMs(cue)} ms`);
  assert.ok(sounds.cueDurationMs("focus") <= 50, "the focus tick is the shortest");
  assert.ok(sounds.peakOf(sounds.renderCue("focus")) < sounds.peakOf(sounds.renderCue("select")), "the focus tick is softer than select");
  // Rendering is deterministic (the runtime fills one buffer per cue, once).
  assert.deepEqual(Array.from(sounds.renderCue("back", 8000)), Array.from(sounds.renderCue("back", 8000)));
});

test("the set shares the chimes' notes and the boot's ignite chord", () => {
  const freqs = (cue) => sounds.UI_SOUNDS[cue].map(part => part.f0);
  const chimeNotes = chimes.CHIMES.system.map(note => note.freq);
  assert.ok(freqs("focus").includes(chimeNotes[0]) && freqs("focus").includes(chimeNotes[1]), "focus is the system chime's E6 and B6");
  assert.deepEqual(freqs("wake"), [293.66, 440.0, 739.99], "the wake accent is the ignite chord");
  assert.match(source("coreBootSound.ts"), /\[293\.66, 440\.0, 739\.99\]/);
});

test("Steam's navigation sounds map to Core's cues; every other sound stays Steam's", () => {
  const cue = sounds.steamSoundCue;
  assert.equal(cue("/sounds/deck_ui_navigation.wav"), "focus");
  assert.equal(cue("https://steamloopback.host/sounds/deck_ui_default_activation.wav"), "select");
  assert.equal(cue("sounds/deck_ui_hide_modal.wav"), "back");
  assert.equal(cue("/sounds/deck_ui_out_of_game_detail.wav"), "back");
  assert.equal(cue("/sounds/deck_ui_switch_toggle_on.wav"), "toggleOn");
  assert.equal(cue("/sounds/deck_ui_switch_toggle_off.wav"), "toggleOff");
  assert.equal(cue("/sounds/deck_ui_show_modal.wav"), "page");
  assert.equal(cue("/sounds/deck_ui_into_game_detail.wav"), "page");
  assert.equal(cue("/sounds/deck_ui_tab_transition_01.wav"), "page");
  assert.equal(cue("/sounds/deck_ui_side_menu_fly_in.wav"), "qamOpen");
  assert.equal(cue("/sounds/deck_ui_side_menu_fly_out.wav"), "qamClose");
  assert.equal(cue("/sounds/deck_ui_bumper_end_02.wav"), "error");
  assert.equal(cue("/sounds/deck_ui_slider_up.wav"), "focus");
  for (const kept of ["/sounds/deck_ui_achievement_toast.wav", "/sounds/deck_ui_message_toast.wav", "/sounds/deck_ui_toast.wav",
    "/sounds/deck_ui_launch_game.wav", "/sounds/deck_ui_volume.wav", "/sounds/deck_ui_typing.wav", "/sounds/deck_ui_misc_01.wav",
    "/sounds_custom/pack/deck_ui_navigation.wav", "/images/deck_ui_navigation.wav", "", undefined, null]) {
    assert.equal(cue(kept), undefined, `${kept} stays Steam's`);
  }
});

test("settings: defaults, clamping, stored once, listeners", () => {
  assert.deepEqual({ ...sounds.UI_SOUND_DEFAULTS }, { on: true, volume: 60, navigation: true, haptic: false, overlay: false });
  assert.deepEqual(sounds.normalizeUiSoundSettings({ volume: 250, haptic: "yes", overlay: true, on: 0 }), { on: true, volume: 100, navigation: true, haptic: false, overlay: true });
  assert.equal(sounds.normalizeUiSoundSettings({ volume: 33 }).volume, 35);
  const saved = new Map();
  const store = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const setting = sounds.createUiSoundSetting(() => store);
  let heard = 0;
  setting.subscribe(() => heard++);
  setting.set({ haptic: true, volume: 40 });
  assert.equal(heard, 1);
  assert.deepEqual(JSON.parse(saved.get(sounds.UI_SOUNDS_KEY)), { on: true, volume: 40, navigation: true, haptic: true, overlay: false });
  assert.equal(sounds.createUiSoundSetting(() => store).get().volume, 40, "read back");
  assert.deepEqual(sounds.createUiSoundSetting(() => { throw new Error("no storage"); }).get(), { ...sounds.UI_SOUND_DEFAULTS });
});

test("decisions: Core UI, master, navigation, games, the overlay opt-in, Do Not Disturb", () => {
  const settings = { ...sounds.UI_SOUND_DEFAULTS };
  const base = { settings, coreUi: true, gameRunning: false, dnd: false };
  const decide = (cue, change = {}) => sounds.soundDecision(cue, { ...base, ...change });
  assert.deepEqual(decide("focus"), { replace: true, play: true });
  assert.deepEqual(decide(undefined), { replace: false, play: false }, "not a navigation sound: Steam's");
  assert.deepEqual(decide("focus", { coreUi: false }), { replace: false, play: false }, "Core UI off: Steam's own");
  assert.deepEqual(decide("focus", { settings: { ...settings, on: false } }), { replace: false, play: false });
  assert.deepEqual(decide("select", { settings: { ...settings, navigation: false } }), { replace: false, play: false });
  assert.deepEqual(decide("focus", { gameRunning: true }), { replace: false, play: false }, "over a game: Core stays out");
  assert.deepEqual(decide("focus", { gameRunning: true, settings: { ...settings, overlay: true } }), { replace: true, play: true }, "opted in");
  assert.deepEqual(decide("back", { dnd: true }), { replace: true, play: false }, "Do Not Disturb: quiet, never Steam's instead");
  assert.deepEqual(decide("back", { settings: { ...settings, volume: 0 } }), { replace: true, play: false });
});

test("the focus tick never buzzes while a direction is held", () => {
  let state = { last: -Infinity, run: 0 };
  const at = (now) => { const gate = sounds.focusGate(state, now); state = gate.state; return gate; };
  assert.equal(at(0).play, true);
  assert.equal(at(20).play, false, "under 45 ms");
  // Held: Steam repeats every 60 ms; the tick plays at most once per 110 ms, quieter.
  const played = [];
  for (let now = 60; now <= 1200; now += 60) { const gate = at(now); if (gate.play) played.push([now, gate.gain]); }
  assert.ok(played.length <= Math.ceil(1140 / sounds.FOCUS_RUN_GAP_MS) + 1, `${played.length} ticks in 1.1 s`);
  for (let i = 1; i < played.length; i++) assert.ok(played[i][0] - played[i - 1][0] >= sounds.FOCUS_MIN_MS);
  assert.ok(played.slice(2).every(([, gain]) => gain < 1), "a held run is quieter");
  // A pause resets the run: full level again.
  assert.deepEqual([at(2000).play, at(2000 + 300).gain], [true, 1]);
});

test("the haptic tick: off by default, focus and toggles only, rate-limited, not over Navigation haptics", () => {
  const on = { ...sounds.UI_SOUND_DEFAULTS, haptic: true };
  assert.equal(sounds.hapticDue("focus", sounds.UI_SOUND_DEFAULTS, false, -Infinity, 0), false, "off by default");
  assert.equal(sounds.hapticDue("focus", on, false, -Infinity, 0), true);
  assert.equal(sounds.hapticDue("toggleOn", on, false, -Infinity, 0), true);
  assert.equal(sounds.hapticDue("select", on, false, -Infinity, 0), false);
  assert.equal(sounds.hapticDue("focus", on, false, 0, 50), false, "under 80 ms");
  assert.equal(sounds.hapticDue("focus", on, true, -Infinity, 0), false, "Navigation haptics already pulses");
});

test("words: Core's 12 languages, every key, no plumbing", () => {
  assert.deepEqual([...sounds.UI_SOUND_LANGUAGES].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const english = sounds.uiSoundWords("en");
  for (const language of sounds.UI_SOUND_LANGUAGES) {
    const words = sounds.uiSoundWords(language);
    for (const key of Object.keys(english)) {
      assert.ok(typeof words[key] === "string" && words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|CSS Loader|GamepadUIAudio|plugin|gold/i, `${language}.${key}`);
    }
  }
  assert.equal(sounds.uiSoundWords("ua-UA").volume, sounds.uiSoundWords("uk").volume);
  assert.equal(sounds.uiSoundWords("xx").title, "UI sounds");
});

test("tour check uiSounds3505", () => {
  const check = (stats) => sounds.checksUiSounds3505(stats)[0];
  assert.deepEqual(sounds.checksUiSounds3505(undefined), []);
  const stats = { on: true, patched: true, replaced: { focus: 12, select: 3, back: 2, toggleOn: 1 }, played: 17, doubled: 0, passed: 0 };
  assert.equal(check(stats).ok, true);
  assert.match(check(stats).where, /focus 12, select 3, back 2, toggleOn 1/);
  assert.equal(check({ ...stats, doubled: 1 }).ok, false);
  assert.equal(check({ ...stats, patched: false }).ok, false);
  assert.equal(check({ ...stats, on: false, patched: false }).ok, true);
  assert.match(source("coreUiChecks.ts"), /checksUiSounds3505\(\(globalThis as any\)\.__coreUiSounds3505\)/);
});

// ---- The runtime with a fake Steam ----
function runtime({ coreUi = true, dnd = false, game = 0, navHaptics = false } = {}) {
  const callOriginal = Symbol("callOriginal");
  const steamPlayed = [];
  class Manager {
    PlayAudioURL(url) { return this.PlayAudioURLWithRepeats(url, 0); }
    PlayAudioURLWithRepeats(url) { steamPlayed.push(url); return { url }; }
  }
  const manager = new Manager();
  const replacePatch = (object, property, handler) => {
    const patch = { original: object[property], unpatch() { object[property] = patch.original; } };
    object[property] = function (...args) { const ret = handler.call(this, args); return ret === callOriginal ? patch.original.call(this, ...args) : ret; };
    return patch;
  };
  const DFL = { callOriginal, replacePatch, findModuleChild: (filter) => filter({ audio: { GamepadUIAudio: { m_AudioPlaybackManager: manager } } }) };
  const started = [], haptics = [];
  class FakeContext {
    constructor() { this.state = "running"; this.sampleRate = 48000; this.currentTime = 0; this.destination = {}; FakeContext.made++; }
    createBuffer(channels, length, rate) { const data = new Float32Array(length); return { length, sampleRate: rate, getChannelData: () => data }; }
    createBufferSource() { const node = { connect: (next) => next, start: () => started.push(node.buffer) }; return node; }
    createGain() { const node = { gain: { value: 1 }, connect: (next) => next }; return node; }
    resume() {} suspend() {} close() {}
  }
  FakeContext.made = 0;
  const saved = new Map();
  globalThis.localStorage = { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  globalThis.AudioContext = FakeContext;
  globalThis.SteamUIStore = { MainRunningAppID: game };
  globalThis.SteamClient = { Input: { TriggerSimpleHapticEvent: (...args) => haptics.push(args), RegisterForControllerInputMessages: (cb) => { globalThis.__input = cb; return { Unregister() {} }; } } };
  const cache = new Map();
  const mod = loadTs("core3505SoundsRuntime.ts", {
    "./decky": { DFL },
    "./coreUiSetting": { coreUiSetting: { get: () => coreUi } },
    "./coreDoNotDisturb": { doNotDisturb: { get: () => dnd } },
    "./navigationHaptics": { getNavigationHapticsConfig: () => ({ enabled: navHaptics }) },
  }, cache);
  const pure = loadTs("core3505Sounds.ts", {}, cache);
  return { mod, pure, manager, steamPlayed, started, haptics, FakeContext };
}

test("runtime: Core takes Steam's navigation sounds, never both; the rest stays Steam's", () => {
  const { mod, manager, steamPlayed, started, FakeContext } = runtime();
  assert.equal(FakeContext.made, 0, "no AudioContext before a cue");
  const stop = mod.installUiSounds();
  const stats = globalThis.__coreUiSounds3505;
  assert.equal(stats.patched, true);
  manager.PlayAudioURL("/sounds/deck_ui_navigation.wav");
  manager.PlayAudioURLWithRepeats("/sounds/deck_ui_default_activation.wav", 0);
  manager.PlayAudioURL("/sounds/deck_ui_message_toast.wav");
  assert.deepEqual(steamPlayed, ["/sounds/deck_ui_message_toast.wav"], "Steam played only the toast");
  assert.equal(started.length, 2, "Core played focus and select");
  assert.equal(FakeContext.made, 1, "one AudioContext");
  manager.PlayAudioURL("/sounds/deck_ui_default_activation.wav");
  assert.equal(FakeContext.made, 1, "reused");
  assert.equal(stats.doubled, 0);
  assert.deepEqual({ focus: stats.replaced.focus, select: stats.replaced.select }, { focus: 1, select: 2 });
  stop();
  manager.PlayAudioURL("/sounds/deck_ui_navigation.wav");
  assert.equal(steamPlayed.at(-1), "/sounds/deck_ui_navigation.wav", "unpatched: Steam's again");
});

test("runtime: Core UI off or a game running hands every sound back to Steam; Do Not Disturb is quiet", () => {
  for (const options of [{ coreUi: false }, { game: 730 }]) {
    const { mod, manager, steamPlayed, started } = runtime(options);
    const stop = mod.installUiSounds();
    manager.PlayAudioURL("/sounds/deck_ui_navigation.wav");
    assert.deepEqual([steamPlayed.length, started.length], [1, 0], JSON.stringify(options));
    stop();
  }
  const { mod, manager, steamPlayed, started } = runtime({ dnd: true });
  const stop = mod.installUiSounds();
  manager.PlayAudioURL("/sounds/deck_ui_navigation.wav");
  assert.deepEqual([steamPlayed.length, started.length], [0, 0]);
  stop();
});

test("runtime: the haptic tick pulses lightly on focus and toggles when on", () => {
  const { mod, pure, manager, haptics } = runtime();
  const stop = mod.installUiSounds();
  manager.PlayAudioURL("/sounds/deck_ui_navigation.wav");
  assert.equal(haptics.length, 0, "off by default");
  pure.uiSoundSetting.set({ haptic: true });
  globalThis.__input({ nControllerIndex: 1, eButton: 4, bPressed: true });
  manager.PlayAudioURL("/sounds/deck_ui_switch_toggle_on.wav");
  assert.equal(haptics.length, 1);
  assert.deepEqual(haptics[0], [1, 2, 1, 0, -8], "light: the short click, lowest level");
  manager.PlayAudioURL("/sounds/deck_ui_default_activation.wav");
  assert.equal(haptics.length, 1, "not on select");
  stop();
});

test("wiring: Settings > Sound, the hook, no injected :has() or [class*=], the doc section", () => {
  const ui = source("Core3505SoundsUi.tsx"), center = source("ControlCenter.tsx"), index = source("index.tsx"), run = source("core3505SoundsRuntime.ts");
  assert.match(center, /view === "page" && <UiSoundsSettings locale=\{locale\} \/>/);
  assert.match(index, /deferHook\("UI sounds", installUiSounds\)/);
  assert.match(index, /uninstallNavigationHaptics, stopUiSounds,/);
  assert.match(ui, /playUiSamples\(\)/);
  for (const text of [ui, run, source("core3505Sounds.ts")]) {
    assert.doesNotMatch(text, /:has\(|\[class\*=|#1a9fff|gold/i);
  }
  assert.doesNotMatch(run, /enable_ui_sounds|SetSetting/, "Steam's own sound switch is never written");
  assert.doesNotMatch(run, /fetch\(|\.wav['"]/, "nothing downloaded");
  assert.match(docs("CORE-UI.md"), /## 3\.5\.5 UI sounds/);
});
