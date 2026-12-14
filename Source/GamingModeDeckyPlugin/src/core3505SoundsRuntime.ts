// Eternal Core 3.5.5 (Mark V wave 2, docs/eternal/CORE-UI.md "3.5.5 UI sounds"): Core's UI sound set, the runtime half.
// The cues and every decision are pure (core3505Sounds.ts); this file plays them and replaces Steam's navigation sounds.
//
// - One AudioContext for the session, made at the first cue (none while the set is off or nothing has played), suspended
//   after IDLE_SUSPEND_MS of quiet so the audio thread sleeps; one AudioBuffer per cue, rendered once at first use.
// - Steam's Big Picture plays its UI sounds through its playback manager (GamepadUIAudio's m_AudioPlaybackManager, found
//   the way navigationHaptics.ts finds it). PlayAudioURL and PlayAudioURLWithRepeats are wrapped (Decky's replacePatch):
//   a navigation URL (steamSoundCue) is not handed to Steam while Core's set is active, and Core's cue plays instead;
//   anything else, or the set inactive, goes to Steam untouched. No manager found: Steam's sounds stay, Core plays none.
// - The haptic tick: one light Steam haptic event on the controller last used, on a focus move or a toggle; off by default.
// - The tour reads the counts from globalThis.__coreUiSounds3505 (checksUiSounds3505).

import { DFL } from "./decky";
import { coreUiSetting } from "./coreUiSetting";
import { doNotDisturb } from "./coreDoNotDisturb";
import { getNavigationHapticsConfig } from "./navigationHaptics";
import {
  UI_CUES, renderCue, focusGate, soundDecision, steamSoundCue, hapticDue, uiSoundSetting,
  type FocusGate, type UiCue, type UiSoundStats,
} from "./core3505Sounds";

const IDLE_SUSPEND_MS = 8000;
const RETRY_MS = [1000, 2000, 4000, 8000, 15000, 30000, 60000];
const SAMPLE_GAP_MS = 320;

const stats: UiSoundStats = { on: false, patched: false, replaced: {}, played: 0, doubled: 0, passed: 0 };
try { (globalThis as any).__coreUiSounds3505 = stats; } catch { /* The tour records nothing. */ }

// ---- The player ----
let ac: any;
let idleTimer: any;
const buffers = new Map<UiCue, any>();
let lastPlayedAt = -Infinity;

function context(): any {
  try {
    if (!ac) {
      const Ctx = (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
      if (!Ctx) return undefined;
      ac = new Ctx({ latencyHint: "interactive" });
    }
    if (ac.state === "suspended") void ac.resume?.();
    return ac;
  } catch { return undefined; }
}

function bufferFor(audio: any, cue: UiCue): any {
  let buffer = buffers.get(cue);
  if (buffer) return buffer;
  const rate = Number(audio.sampleRate) || 48000;
  const samples = renderCue(cue, rate);
  buffer = audio.createBuffer(1, samples.length, rate);
  buffer.getChannelData(0).set(samples);
  buffers.set(cue, buffer);
  return buffer;
}

// Plays one cue at the set's volume (times `gain`). Never throws; answers whether it started.
export function playUiCue(cue: UiCue, gain = 1): boolean {
  const volume = uiSoundSetting.get().volume / 100;
  if (volume <= 0 || gain <= 0) return false;
  const audio = context();
  if (!audio) return false;
  try {
    const source = audio.createBufferSource(), level = audio.createGain();
    source.buffer = bufferFor(audio, cue);
    level.gain.value = Math.min(1, volume * gain);
    source.connect(level).connect(audio.destination);
    source.start();
    lastPlayedAt = performance.now();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { try { if (ac?.state === "running") void ac.suspend?.(); } catch { /* Next cue resumes. */ } }, IDLE_SUSPEND_MS);
    return true;
  } catch { return false; }
}

// Settings' "Play samples": every cue once, in order (a preview: it plays with Do Not Disturb on, at the set's volume).
let sampleTimers: any[] = [];
export function playUiSamples(): void {
  sampleTimers.forEach(clearTimeout);
  sampleTimers = UI_CUES.map((cue, index) => setTimeout(() => playUiCue(cue), index * SAMPLE_GAP_MS));
}

// ---- The haptic tick ----
let lastControllerIndex: number | undefined;
let lastHapticAt = -Infinity;
let inputRegistration: any;
function input(): any { try { return (globalThis as any).SteamClient?.Input; } catch { return undefined; } }
function syncInputRegistration(): void {
  const want = uiSoundSetting.get().on && uiSoundSetting.get().haptic;
  if (want && !inputRegistration) {
    try {
      inputRegistration = input()?.RegisterForControllerInputMessages?.((...args: any[]) => {
        const message = args[0] && typeof args[0] === "object" ? args[0] : undefined;
        const index = message?.nControllerIndex ?? message?.unControllerIndex ?? args[0];
        if (Number.isInteger(index) && index >= 0) lastControllerIndex = index;
      });
    } catch { inputRegistration = undefined; }
  } else if (!want && inputRegistration) {
    try { (inputRegistration.Unregister ?? inputRegistration.unregister)?.call(inputRegistration); } catch { /* Gone. */ }
    inputRegistration = undefined;
  }
}
function controllerIndex(): number | undefined {
  if (lastControllerIndex !== undefined) return lastControllerIndex;
  try {
    const controllers = Array.from((globalThis as any).ControllerStore?.GetControllers?.() ?? []) as any[];
    const index = Number(controllers[0]?.nControllerIndex);
    return Number.isInteger(index) ? index : undefined;
  } catch { return undefined; }
}
function hapticTick(cue: UiCue): void {
  const now = performance.now();
  let navigationHaptics = false;
  try { navigationHaptics = getNavigationHapticsConfig().enabled === true; } catch { navigationHaptics = false; }
  if (!hapticDue(cue, uiSoundSetting.get(), navigationHaptics, lastHapticAt, now)) return;
  const steam = input(), index = controllerIndex();
  const fire = steam?.TriggerSimpleHapticEvent ?? steam?.ForceSimpleHapticEvent;
  if (index === undefined || typeof fire !== "function") return;
  lastHapticAt = now;
  // Both sides, the short click, the lowest level, -8 dB: lighter than the Control Map's ping (2, 2, 2, 6).
  try { fire.call(steam, index, 2, 1, 0, -8); } catch { /* No pulse. */ }
}

// ---- Steam's navigation sounds ----
let focus: FocusGate = { last: -Infinity, run: 0 };
function gameRunning(): boolean {
  try { return Number((globalThis as any).SteamUIStore?.MainRunningAppID ?? 0) > 0; } catch { return false; }
}
// What to do with one Steam UI sound: true when Core took it (Steam does not play it).
function takeSteamSound(url: unknown): boolean {
  const cue = steamSoundCue(url);
  if (!cue) return false;
  const settings = uiSoundSetting.get();
  let coreUi = false;
  try { coreUi = coreUiSetting.get() === true; } catch { coreUi = false; }
  let dnd = false;
  try { dnd = doNotDisturb.get() === true; } catch { dnd = false; }
  const decision = soundDecision(cue, { settings, coreUi, gameRunning: gameRunning(), dnd });
  if (!decision.replace) {
    stats.passed += 1;
    if (performance.now() - lastPlayedAt < 40) stats.doubled += 1;
    return false;
  }
  stats.replaced[cue] = (stats.replaced[cue] ?? 0) + 1;
  let gain = 1, play = decision.play;
  if (cue === "focus") {
    const gate = focusGate(focus, performance.now());
    focus = gate.state; gain = gate.gain; play = play && gate.play;
  }
  if (play && playUiCue(cue, gain)) stats.played += 1;
  hapticTick(cue);
  return true;
}

const managers = new Set<any>();
const patches: any[] = [];
function findManagers(): void {
  try {
    const parent = (DFL as any)?.findModuleChild?.((module: any) => {
      if (!module || typeof module !== "object") return undefined;
      for (const key of Object.keys(module)) { try { if (module[key]?.GamepadUIAudio) return module[key]; } catch { /* Next. */ } }
      return undefined;
    });
    for (const manager of [parent?.GamepadUIAudio?.m_AudioPlaybackManager, parent?.m_GamepadUIAudioStore?.m_AudioPlaybackManager, parent?.m_AudioPlaybackManager]) {
      if (manager && (manager.PlayAudioURL || Object.getPrototypeOf(manager)?.PlayAudioURL)) managers.add(manager);
    }
  } catch { /* Not yet. */ }
}
function patchManagers(): boolean {
  findManagers();
  const replacePatch = (DFL as any)?.replacePatch, callOriginal = (DFL as any)?.callOriginal;
  if (typeof replacePatch !== "function" || typeof callOriginal !== "symbol") return false;
  const done = new Set<any>();
  for (const manager of managers) {
    const prototype = Object.getPrototypeOf(manager);
    if (!prototype || done.has(prototype)) continue;
    done.add(prototype);
    let depth = 0;
    for (const name of ["PlayAudioURL", "PlayAudioURLWithRepeats"]) {
      if (typeof prototype[name] !== "function") continue;
      try {
        const patch = replacePatch(prototype, name, function (this: any, args: any[]) {
          // PlayAudioURL may call PlayAudioURLWithRepeats: only the outer call decides, the inner one is Steam's.
          if (depth > 0) return callOriginal;
          // Taken: Steam's navigation sound is not played (its callers get no playback, as when Steam has none to give).
          // A settled promise: Steam awaits some of these calls, and a bare undefined would break a .then on it.
          if (takeSteamSound(args?.[0])) return Promise.resolve(undefined);
          depth += 1;
          try { return patch.original.call(this, ...(args ?? [])); } finally { depth -= 1; }
        });
        patches.push(patch);
      } catch { /* That method stays Steam's. */ }
    }
  }
  stats.patched = patches.length > 0;
  return stats.patched;
}

export function installUiSounds(): () => void {
  let stopped = false, retry = 0, retryTimer: any;
  const refresh = () => { stats.on = uiSoundSetting.get().on; syncInputRegistration(); };
  refresh();
  const unsubscribe = uiSoundSetting.subscribe(refresh);
  const attempt = () => {
    if (stopped || patchManagers()) return;
    if (retry < RETRY_MS.length) retryTimer = setTimeout(attempt, RETRY_MS[retry++]);
  };
  attempt();
  return () => {
    stopped = true;
    clearTimeout(retryTimer); clearTimeout(idleTimer);
    sampleTimers.forEach(clearTimeout); sampleTimers = [];
    try { unsubscribe(); } catch { /* Gone. */ }
    for (const patch of patches.splice(0)) { try { patch?.unpatch?.(); } catch { /* Gone. */ } }
    managers.clear();
    stats.patched = false;
    if (inputRegistration) { try { (inputRegistration.Unregister ?? inputRegistration.unregister)?.call(inputRegistration); } catch { /* Gone. */ } inputRegistration = undefined; }
    buffers.clear();
    try { void ac?.close?.(); } catch { /* Gone. */ }
    ac = undefined;
  };
}
