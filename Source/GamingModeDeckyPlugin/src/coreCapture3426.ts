// Eternal Core 3.4.26 (AR1, Vonn + Gemini 00:14): screenshots everywhere, not only in games. Steam's own chord (Steam
// button + R1) takes a screenshot only while a game runs. With no game running, Core sees the same chord here (Steam
// owns the controller, so it is read through SteamClient.Input.RegisterForControllerStateChanges, like Jarvis's L5+R5 in
// jarvisCombos.ts; bit 13 of ulButtons is the Steam button, bit 2 R1) and asks the agent for a screenshot of Big
// Picture (main.py core_screenshot -> POST /capture/screenshot; GamingMode.Services/CoreScreenshot.cs). While a game
// runs (Steam's MainRunningAppID, the overlay over it included) Core does nothing at all, so there are never two
// screenshots; the agent checks again on its side.
// Feedback: Core's toast "Screenshot saved" with the shot's picture (Core's toast window, or Steam's toast when Core does
// not draw toasts now) and a short shutter, silent when Core's notification sounds are off or Do Not Disturb is on.
// Self-contained on purpose: tests/core3426-capture.test.mjs loads this file alone.

export const CAPTURE_BITS = { GUIDE: 1 << 13, R1: 1 << 2 } as const;
// One shot per press, and at most one every this many ms (a bouncing button never takes two).
export const CAPTURE_MIN_GAP_MS = 1200;

// The chord's edge for one controller: R1 goes down while the Steam button is held (both in one packet counts too). The
// Steam button pressed while R1 is already held is not the chord (Steam's own chord is "hold Steam, press R1").
export function captureChordEdge(prior: number | undefined, now: number): boolean {
  const was = (prior ?? 0) >>> 0, is = now >>> 0;
  return (is & CAPTURE_BITS.GUIDE) !== 0 && (is & CAPTURE_BITS.R1) !== 0 && (was & CAPTURE_BITS.R1) === 0;
}

export type CaptureDecision = "capture" | "game" | "busy" | "none";
export function captureDecision(state: { edge: boolean; runningAppId: number; busy: boolean; now: number; lastAt: number | undefined }): CaptureDecision {
  if (!state.edge) return "none";
  // A game runs: Steam's own screenshot is in charge.
  if (Number(state.runningAppId) > 0) return "game";
  if (state.busy || (state.lastAt !== undefined && state.now - state.lastAt < CAPTURE_MIN_GAP_MS)) return "busy";
  return "capture";
}

export type CaptureAnswer = { ok?: boolean; reason?: string; name?: string; toast?: string; thumb?: string } | undefined;

// What the user hears and sees after an answer. A shot refused because a game started is silent (Steam took it).
export type CaptureFeedback = { shutter: boolean; toast: "none" | "steam-saved" | "saved-by-core" | "failed"; thumb?: string };
export function captureFeedback(answer: CaptureAnswer, sound: { sounds: boolean; quiet: boolean }): CaptureFeedback {
  const shutter = sound.sounds && !sound.quiet;
  if (!answer || answer.ok !== true) {
    if (answer?.reason === "gameRunning" || answer?.reason === "busy") return { shutter: false, toast: "none" };
    return { shutter: false, toast: "failed" };
  }
  const thumb = typeof answer.thumb === "string" && /^[A-Za-z0-9+/=]{16,131072}$/.test(answer.thumb) ? answer.thumb : undefined;
  if (answer.toast === "inactive") return { shutter, toast: "steam-saved", ...(thumb ? { thumb } : {}) };
  return { shutter, toast: "saved-by-core" };
}

export type CaptureCopy = { saved: string; where: string; failed: string; failedBody: string };
const COPY: Record<string, CaptureCopy> = {
  en: { saved: "Screenshot saved", where: "Pictures › Core Screenshots", failed: "Screenshot not saved", failedBody: "Core couldn't capture the screen. Try again." },
  it: { saved: "Screenshot salvato", where: "Immagini › Core Screenshots", failed: "Screenshot non salvato", failedBody: "Core non è riuscito a catturare lo schermo. Riprova." },
  es: { saved: "Captura guardada", where: "Imágenes › Core Screenshots", failed: "Captura no guardada", failedBody: "Core no pudo capturar la pantalla. Inténtalo de nuevo." },
  fr: { saved: "Capture enregistrée", where: "Images › Core Screenshots", failed: "Capture non enregistrée", failedBody: "Core n'a pas pu capturer l'écran. Réessaie." },
  de: { saved: "Screenshot gespeichert", where: "Bilder › Core Screenshots", failed: "Screenshot nicht gespeichert", failedBody: "Core konnte den Bildschirm nicht aufnehmen. Versuche es erneut." },
  pt: { saved: "Captura salva", where: "Imagens › Core Screenshots", failed: "Captura não salva", failedBody: "O Core não conseguiu capturar a tela. Tente de novo." },
  uk: { saved: "Знімок екрана збережено", where: "Зображення › Core Screenshots", failed: "Знімок не збережено", failedBody: "Core не вдалося зняти екран. Спробуйте ще раз." },
  ru: { saved: "Снимок экрана сохранён", where: "Изображения › Core Screenshots", failed: "Снимок не сохранён", failedBody: "Core не удалось снять экран. Попробуйте ещё раз." },
  zh: { saved: "截图已保存", where: "图片 › Core Screenshots", failed: "截图未保存", failedBody: "Core 无法截取屏幕。请重试。" },
  ja: { saved: "スクリーンショットを保存しました", where: "ピクチャ › Core Screenshots", failed: "スクリーンショットを保存できませんでした", failedBody: "Core は画面を取り込めませんでした。もう一度お試しください。" },
  ko: { saved: "스크린샷 저장됨", where: "사진 › Core Screenshots", failed: "스크린샷이 저장되지 않음", failedBody: "Core가 화면을 캡처하지 못했습니다. 다시 시도하세요." },
  hi: { saved: "स्क्रीनशॉट सहेजा गया", where: "चित्र › Core Screenshots", failed: "स्क्रीनशॉट सहेजा नहीं गया", failedBody: "Core स्क्रीन कैप्चर नहीं कर सका। फिर से कोशिश करें।" },
};
export const captureLanguages = Object.keys(COPY);
export function captureCopy(locale: string): CaptureCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return COPY[language === "ua" ? "uk" : language] ?? COPY.en;
}

// The shutter: a 90 ms filtered noise click and a short low tick, synthesised like the boot cues (coreBootSound.ts), so
// nothing ships as a file. Windows' volume and mute apply; quiet by design (peak 0.06).
export function playShutter(host: any = globalThis as any): boolean {
  try {
    const Ctx = host.AudioContext || host.webkitAudioContext;
    if (!Ctx) return false;
    const ac = new Ctx();
    const now = ac.currentTime;
    const length = Math.floor(ac.sampleRate * 0.09);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    const noise = ac.createBufferSource(); noise.buffer = buffer;
    const band = ac.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 3200; band.Q.value = 0.8;
    const gain = ac.createGain(); gain.gain.setValueAtTime(0.06, now); gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    noise.connect(band).connect(gain).connect(ac.destination);
    const tick = ac.createOscillator(), tickGain = ac.createGain();
    tick.type = "sine"; tick.frequency.setValueAtTime(220, now + 0.05);
    tickGain.gain.setValueAtTime(0.0001, now + 0.05); tickGain.gain.linearRampToValueAtTime(0.04, now + 0.056); tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    tick.connect(tickGain).connect(ac.destination);
    noise.start(now); tick.start(now + 0.05); tick.stop(now + 0.14);
    host.setTimeout?.(() => { try { ac.close?.(); } catch { /* Gone. */ } }, 400);
    return true;
  } catch { return false; }
}

export type CaptureDeps = {
  input: () => any;
  runningAppId: () => number;
  take: () => Promise<CaptureAnswer>;
  feedback: (result: CaptureFeedback) => void;
  sound: () => { sounds: boolean; quiet: boolean };
  now: () => number;
  log?: (line: string) => void;
};

export function installCoreCapture(deps: CaptureDeps): () => void {
  const prior = new Map<number, number>();
  let busy = false, lastAt: number | undefined, registration: any, stopped = false;
  const onChanges = (changes: any[]) => {
    if (stopped || !Array.isArray(changes)) return;
    for (const change of changes) {
      const index = Number(change?.unControllerIndex) || 0;
      const lower = Number(change?.ulButtons) >>> 0;
      const edge = captureChordEdge(prior.get(index), lower);
      prior.set(index, lower);
      if (!edge) continue;
      let running = 0;
      try { running = Number(deps.runningAppId()) || 0; } catch { running = 0; }
      const at = deps.now();
      const decision = captureDecision({ edge, runningAppId: running, busy, now: at, lastAt });
      if (decision !== "capture") continue;
      busy = true; lastAt = at;
      void Promise.resolve().then(() => deps.take()).catch(() => undefined).then(answer => {
        busy = false;
        if (stopped) return;
        let sound = { sounds: true, quiet: false };
        try { sound = deps.sound(); } catch { /* Defaults. */ }
        const result = captureFeedback(answer, sound);
        try { deps.log?.(`[Core] screenshot: ${answer?.ok === true ? "saved" : `not saved (${String(answer?.reason ?? "no answer").slice(0, 24)})`}`); } catch { /* No log. */ }
        try { deps.feedback(result); } catch { /* A toast that cannot show never breaks the next shot. */ }
      });
    }
  };
  try { registration = deps.input()?.RegisterForControllerStateChanges?.(onChanges); } catch { registration = undefined; }
  return () => {
    stopped = true;
    try { registration?.unregister?.(); } catch { /* Steam drops it with the page. */ }
  };
}
