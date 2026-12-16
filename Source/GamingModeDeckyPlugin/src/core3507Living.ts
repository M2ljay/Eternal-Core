// Eternal Core 3.5.7 (Mark V milestones 4 and 5; docs/eternal/CORE-UI.md "3.5.7 Beaming down", LIVING-ROOM.md "3.5.7").
// Pure: no imports, so tests/core3507-living.test.mjs loads it alone and coreBootTimeline.ts can use it without a cycle.
//
// 1. The "beaming down" stem glow (ROADMAP milestone 4, decided): a band of the branch's light falls once down the
//    keyhole's opening at the boot (after the heart ignites, before the zoom), from the hero orb's heart at the wake, and
//    from Warp's ring at a game launch. It rides timelines that already run: nothing waits for it, no length changes, and
//    once it has fallen it is not drawn at all (the boot's group is display:none, Warp's element is removed). Reduced
//    motion: none (it is movement; the cross-fades carry the boot).
// 2. Lossless Scaling in game (milestone 5): Quick Access > Core's row while a game runs, its on/off and multiplier steps,
//    and the answer of main.py core_lsfg_quick read safely.
// 3. Living-room timings (milestone 5 gate): the agent's record of a cold boot and a mid-game sleep and wake
//    (/core/living/timings) as the UI Tour's "living" line.

// ---- 1. Beaming down ----

export type Beam = { travel: number; opacity: number };
export const NO_BEAM: Beam = { travel: 0, opacity: 0 };
// Where the beam runs, in each clock's seconds. Boot: master time, inside the keyhole's life (the heart ignites 2.88-3.48,
// the zoom and the keyhole's fade start at 3.55 and 3.65). Wake: the wake beat's own clock (1.7 s; the heart ignites
// 0-0.45, the hand-off starts at 1.0). Launch: Warp's own clock, after the ring and the logo settle in (150 ms delay).
export const STEM_BEAM = {
  boot: { start: 2.92, length: 0.7 },
  wake: { start: 0.1, length: 0.75 },
  launch: { delayMs: 180, lengthMs: 820 },
} as const;
// The brightest the band gets (its gradient carries the colour; this is the group's opacity at the middle of the fall).
export const BEAM_PEAK = 0.9;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// The beam at time t (any clock) for a fall starting at `start` and lasting `length`: how far down it has travelled
// (0 at the head, 1 at the sill) and its opacity (a sine envelope: it fades in at the top and out at the bottom). Outside
// its window it is NO_BEAM (not drawn).
export function stemBeam(t: number, start: number, length: number): Beam {
  if (!Number.isFinite(t) || !(length > 0)) return NO_BEAM;
  const k = (t - start) / length;
  if (k <= 0 || k >= 1) return NO_BEAM;
  return { travel: easeInOutCubic(clamp01(k)), opacity: Math.sin(Math.PI * k) * BEAM_PEAK };
}

// The keyhole's opening (the locked trace, core-reference-trace-spec.md): the band falls from above the head (y 38) to the
// sill (y 218), clipped to the opening, in the mark's 256-unit space.
export const BEAM_OPENING = "M 111.35 138.32 A 43.62 43.62 0 1 1 144.65 138.32 L 162.34 217.53 L 93.66 217.53 Z";
export const BEAM_BAND = { x: 88, width: 80, height: 70, top: 38 - 70 / 2, bottom: 218 - 70 / 2 } as const;
export const beamY = (travel: number) => BEAM_BAND.top + (BEAM_BAND.bottom - BEAM_BAND.top) * clamp01(travel);
// The wake's beam falls from the hero orb's heart (0, 0 in the hero group) 300 stage units down.
export const HERO_BEAM = { width: 54, height: 120, from: -60, to: 240 } as const;
export const heroBeamY = (travel: number) => HERO_BEAM.from + (HERO_BEAM.to - HERO_BEAM.from) * clamp01(travel);

// The SVG the boot's stage carries for the beam (ids are prefixed with the stage's own prefix by its caller): one vertical
// gradient (clear, the branch's colour, a white core, the colour, clear), a band of it clipped to the opening, and the
// wake's free-falling band. Both groups start hidden (display:none) and are shown only while their beam runs.
export function beamDefs(colour: string, light: string): string {
  const stops = (id: string) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${colour}" stop-opacity="0"/><stop offset="0.36" stop-color="${colour}" stop-opacity="0.62"/>` +
    `<stop offset="0.5" stop-color="${light}" stop-opacity="1"/><stop offset="0.64" stop-color="${colour}" stop-opacity="0.62"/>` +
    `<stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient>`;
  return stops("stemBeamFall") + stops("heroBeamFall") + `<clipPath id="stemBeamClip"><path d="${BEAM_OPENING}"/></clipPath>`;
}
export const STEM_BEAM_MARKUP = `<g id="stemBeam" opacity="0" style="display:none" clip-path="url(#stemBeamClip)">` +
  `<rect id="stemBeamBand" x="${BEAM_BAND.x}" y="${BEAM_BAND.top}" width="${BEAM_BAND.width}" height="${BEAM_BAND.height}" fill="url(#stemBeamFall)"/></g>`;
export const HERO_BEAM_MARKUP = `<g id="heroBeam" opacity="0" style="display:none">` +
  `<rect id="heroBeamBand" x="${-HERO_BEAM.width / 2}" y="${HERO_BEAM.from}" width="${HERO_BEAM.width}" height="${HERO_BEAM.height}" rx="${HERO_BEAM.width / 2}" fill="url(#heroBeamFall)"/></g>`;

// What drawBootFrame sets on a beam group: hidden (display none: nothing painted, nothing composited) or shown at a place.
export function beamAttributes(beam: Beam, y: number): { display: string; opacity: string; transform: string } {
  if (!(beam.opacity > 0.001)) return { display: "none", opacity: "0", transform: "" };
  return { display: "inline", opacity: beam.opacity.toFixed(3), transform: `translate(0, ${y.toFixed(2)})` };
}

// Warp's beam (coreLaunchScreen.ts): one element behind the ring, one CSS animation that runs once and ends invisible; the
// launch screen removes the element on animationend, so a finished beam costs nothing. Never in reduced motion (the
// element is not added, and the media rule hides it anyway). Its colour follows Warp's (crimson; Aincrad purple for VR).
export const LAUNCH_BEAM_CLASS = "core-ls-stemglow";
export function launchBeamCss(root: string, ringPx: number): string {
  const w = Math.round(ringPx * 0.42), h = Math.round(ringPx * 1.6);
  return `#${root} .${LAUNCH_BEAM_CLASS}{position:absolute;left:50%;top:${Math.round(ringPx / 2)}px;width:${w}px;height:${h}px;margin-left:-${Math.round(w / 2)}px;` +
    `border-radius:${w}px;pointer-events:none;opacity:0;--core-beam:224,49,74;` +
    `background:linear-gradient(180deg,rgba(var(--core-beam),0) 0%,rgba(var(--core-beam),.6) 36%,rgba(255,236,240,.95) 50%,rgba(var(--core-beam),.6) 64%,rgba(var(--core-beam),0) 100%);` +
    `will-change:transform,opacity;animation:core-ls-stemglow ${STEM_BEAM.launch.lengthMs}ms cubic-bezier(.65,0,.35,1) ${STEM_BEAM.launch.delayMs}ms 1 both}\n` +
    `#${root}.core-ls-vr .${LAUNCH_BEAM_CLASS}{--core-beam:180,76,255}\n` +
    `@keyframes core-ls-stemglow{0%{opacity:0;transform:translate3d(0,-${Math.round(h * 0.45)}px,0)}50%{opacity:${BEAM_PEAK}}100%{opacity:0;transform:translate3d(0,${Math.round(h * 1.1)}px,0)}}\n` +
    `@media (prefers-reduced-motion: reduce){#${root} .${LAUNCH_BEAM_CLASS}{display:none;animation:none}}\n`;
}
export const LAUNCH_BEAM_MARKUP = `<i class="${LAUNCH_BEAM_CLASS}" aria-hidden="true"></i>`;

// ---- 2. Lossless Scaling in game ----

export const LSFG_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;
export type LsfgWords = { title: string; on: string; off: string; multiplier: string; hint: string; busy: string; failed: string };
const LSFG_WORDS: Record<string, LsfgWords> = {
  en: { title: "Lossless Scaling", on: "On", off: "Off", multiplier: "Frame generation", hint: "For this game. Changes apply now and are kept for next time.", busy: "Applying…", failed: "Lossless Scaling didn't take the change. Try again in a moment." },
  it: { title: "Lossless Scaling", on: "Attivo", off: "Disattivato", multiplier: "Generazione di fotogrammi", hint: "Per questo gioco. Le modifiche valgono subito e restano per la prossima volta.", busy: "Applico…", failed: "Lossless Scaling non ha accettato la modifica. Riprova tra un momento." },
  es: { title: "Lossless Scaling", on: "Activado", off: "Desactivado", multiplier: "Generación de fotogramas", hint: "Para este juego. Los cambios se aplican ya y se guardan para la próxima vez.", busy: "Aplicando…", failed: "Lossless Scaling no aceptó el cambio. Vuelve a intentarlo en un momento." },
  fr: { title: "Lossless Scaling", on: "Activé", off: "Désactivé", multiplier: "Génération d'images", hint: "Pour ce jeu. Les changements s'appliquent tout de suite et sont gardés pour la prochaine fois.", busy: "Application…", failed: "Lossless Scaling n'a pas pris le changement. Réessaie dans un instant." },
  de: { title: "Lossless Scaling", on: "An", off: "Aus", multiplier: "Bildgenerierung", hint: "Für dieses Spiel. Änderungen gelten sofort und bleiben für das nächste Mal.", busy: "Wird angewendet…", failed: "Lossless Scaling hat die Änderung nicht übernommen. Versuch es gleich noch einmal." },
  pt: { title: "Lossless Scaling", on: "Ligado", off: "Desligado", multiplier: "Geração de fotogramas", hint: "Para este jogo. As alterações aplicam-se já e ficam para a próxima vez.", busy: "A aplicar…", failed: "O Lossless Scaling não aceitou a alteração. Tenta de novo daqui a pouco." },
  uk: { title: "Lossless Scaling", on: "Увімкнено", off: "Вимкнено", multiplier: "Генерація кадрів", hint: "Для цієї гри. Зміни діють одразу й зберігаються на наступний раз.", busy: "Застосування…", failed: "Lossless Scaling не прийняв зміну. Спробуй ще раз за мить." },
  ru: { title: "Lossless Scaling", on: "Включено", off: "Выключено", multiplier: "Генерация кадров", hint: "Для этой игры. Изменения применяются сразу и сохраняются на следующий раз.", busy: "Применение…", failed: "Lossless Scaling не принял изменение. Попробуй ещё раз через мгновение." },
  zh: { title: "Lossless Scaling", on: "开", off: "关", multiplier: "帧生成", hint: "仅此游戏。更改立即生效，并保留到下次。", busy: "正在应用…", failed: "Lossless Scaling 未接受此更改。请稍后再试。" },
  ja: { title: "Lossless Scaling", on: "オン", off: "オフ", multiplier: "フレーム生成", hint: "このゲーム用。変更はすぐに反映され、次回も保持されます。", busy: "適用中…", failed: "Lossless Scaling が変更を受け付けませんでした。少し待ってからもう一度お試しください。" },
  ko: { title: "Lossless Scaling", on: "켬", off: "끔", multiplier: "프레임 생성", hint: "이 게임 전용. 변경 사항은 바로 적용되고 다음에도 유지됩니다.", busy: "적용 중…", failed: "Lossless Scaling이 변경을 받지 않았습니다. 잠시 후 다시 시도하세요." },
  hi: { title: "Lossless Scaling", on: "चालू", off: "बंद", multiplier: "फ़्रेम जनरेशन", hint: "इस गेम के लिए। बदलाव अभी लागू होते हैं और अगली बार के लिए रहते हैं।", busy: "लागू हो रहा है…", failed: "Lossless Scaling ने बदलाव नहीं लिया। थोड़ी देर में फिर कोशिश करें।" },
};
export function lsfgCopy(locale: string): LsfgWords {
  const key = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return LSFG_WORDS[key] ?? LSFG_WORDS.en;
}

// main.py core_lsfg_quick's answer: whether Lossless Scaling is installed, the game's profile on or off, the frame
// generation it runs, the multiplier shown ("3x", "" when none), the multipliers a press steps through, the overlay's
// pill after the change, whether Lossless Scaling's own window was found on screen (and hidden), and the added latency
// in milliseconds when a real source measured it (none does yet: always null, and nothing is shown).
export type LsfgQuick = { appId: number; found: boolean; on: boolean; generation: string; multiplier: string; multipliers: string[];
  pill: string; ui: "none" | "hidden" | "unknown"; latencyMs: number | null; ok: boolean };
const MULTIPLIER = /^(?:[2-9]|1[0-9]|20)x$/;
export function parseLsfgQuick(raw: unknown): LsfgQuick | null {
  const a = raw as any;
  if (!a || typeof a !== "object" || !Number.isInteger(a.appId) || a.appId <= 0 || typeof a.found !== "boolean") return null;
  const multipliers = Array.isArray(a.multipliers) ? a.multipliers.filter((m: unknown) => typeof m === "string" && MULTIPLIER.test(m)) : [];
  const latency = typeof a.latencyMs === "number" && Number.isFinite(a.latencyMs) && a.latencyMs >= 0 && a.latencyMs < 1000 ? a.latencyMs : null;
  return {
    appId: a.appId, found: a.found, on: a.found && a.on === true,
    generation: typeof a.generation === "string" && /^(Off|LSFG1|LSFG2|LSFG3)$/.test(a.generation) ? a.generation : "Off",
    multiplier: typeof a.multiplier === "string" && MULTIPLIER.test(a.multiplier) ? a.multiplier : "",
    multipliers, pill: typeof a.pill === "string" && MULTIPLIER.test(a.pill) ? a.pill : "",
    ui: a.ui === "hidden" || a.ui === "none" ? a.ui : "unknown", latencyMs: latency, ok: a.ok !== false,
  };
}
// The next multiplier a press asks for (the list wraps), or null when the generation has no choice (LSFG 1, Off).
export function nextMultiplier(state: LsfgQuick): string | null {
  if (state.multipliers.length < 2) return null;
  const at = state.multipliers.indexOf(state.multiplier);
  return state.multipliers[(at + 1) % state.multipliers.length];
}
// The row's value: "Off", "On", or "On · 3×". Added latency is shown only when a real source measured it (Vonn, 14 Dec:
// no limit, no warning, just shown).
export function lsfgValue(state: LsfgQuick, words: LsfgWords): string {
  if (!state.on) return words.off;
  const parts = [words.on];
  if (state.multiplier) parts.push(state.multiplier.replace("x", "×"));
  if (state.latencyMs !== null) parts.push(`+${Math.round(state.latencyMs)} ms`);
  return parts.join(" · ");
}
// The request a press sends: a toggle, or a multiplier.
export function lsfgRequest(state: LsfgQuick, what: "toggle" | "multiplier"): { appId: number; on?: boolean; multiplier?: string } | null {
  if (!state.found) return null;
  if (what === "toggle") return { appId: state.appId, on: !state.on };
  const next = nextMultiplier(state);
  return next && state.on ? { appId: state.appId, multiplier: next } : null;
}

// ---- 3. Living-room timings (the agent's record; the UI Tour's "living" line) ----

export const LIVING_TOUR_KEY = "living";
export const LIVING_TOUR_TITLE = "Living room (cold boot, sleep and wake)";
// The baseline the ROADMAP's milestone 5 gate measures against (3.5.5's tours: boot frame to Home 14.4 s). No target is
// set for wake to game yet: the line says so instead of inventing one.
export const LIVING_BASELINE = { bootFrameToHomeMs: 14_400, wakeToGameMs: null as number | null };
export type LivingRecord = { kind: "boot" | "wake"; at: string; windowsStartToFrameMs?: number; frameToBigPictureMs?: number;
  resumeToGameMs?: number; outcome?: string; windowsUi: string[] };
export function parseLivingTimings(raw: unknown): LivingRecord[] {
  const list = Array.isArray((raw as any)?.records) ? (raw as any).records : [];
  const ms = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 3_600_000 ? Math.round(v) : undefined);
  return list.filter((r: any) => r && (r.kind === "boot" || r.kind === "wake") && typeof r.at === "string").slice(-12).map((r: any) => {
    const out: LivingRecord = { kind: r.kind, at: r.at.slice(0, 40), windowsUi: Array.isArray(r.windowsUi) ? r.windowsUi.filter((x: unknown) => typeof x === "string" && /^[a-z-]{1,32}$/.test(x)).slice(0, 8) : [] };
    for (const key of ["windowsStartToFrameMs", "frameToBigPictureMs", "resumeToGameMs"] as const) { const v = ms(r[key]); if (v !== undefined) out[key] = v; }
    if (typeof r.outcome === "string" && /^[a-z-]{1,32}$/.test(r.outcome)) out.outcome = r.outcome;
    return out;
  });
}
const sec = (ms: number) => `${Math.round(ms / 100) / 10} s`;
// 3.5.8 (item 6): what the user does to get each record (kept equal to core3508.ts COLD_START_DO / WAKE_DO by a test;
// this file takes no imports).
export const LIVING_COLD_START_DO = "turn the PC off and on, then run the tour";
export const LIVING_WAKE_DO = "sleep the PC during a game, wake it, then run the tour";
// One line for the tour (at most 200 characters): the last cold boot (Windows start to the boot frame, plus the tour's
// boot frame to Home when it has it, against the baseline), the last mid-game wake (resume to the game in front), and
// whether any Windows UI was seen during either.
export function livingLine(records: LivingRecord[], bootFrameToHomeMs?: number): string {
  const boot = [...records].reverse().find(r => r.kind === "boot"), wake = [...records].reverse().find(r => r.kind === "wake");
  const ui = (r: LivingRecord) => `Windows UI: ${r.windowsUi.length ? r.windowsUi.join(", ") : "none"}`;
  const parts: string[] = [];
  if (boot) {
    const start = boot.windowsStartToFrameMs, home = Number.isFinite(bootFrameToHomeMs) ? bootFrameToHomeMs! : undefined;
    const bits = [`Windows to frame ${start !== undefined ? sec(start) : "n/a"}`];
    if (home !== undefined) bits.push(`frame to Home ${sec(home)} (baseline ${sec(LIVING_BASELINE.bootFrameToHomeMs)}, ${home <= LIVING_BASELINE.bootFrameToHomeMs ? "within" : "over"})`);
    if (start !== undefined && home !== undefined) bits.push(`Windows to Home ${sec(start + home)}`);
    parts.push(`cold boot: ${bits.join(", ")}; ${ui(boot)}`);
  } else parts.push(`cold boot: none recorded (${LIVING_COLD_START_DO})`); // 3.5.8 (item 6): what to do, not 'no record'
  if (wake) parts.push(`wake: ${wake.resumeToGameMs !== undefined ? `resume to game ${sec(wake.resumeToGameMs)}` : wake.outcome ?? "no game"} (no target); ${ui(wake)}`);
  else parts.push(`wake: none recorded (${LIVING_WAKE_DO})`);
  return `Living room: ${parts.join(" | ")}`.slice(0, 200);
}
