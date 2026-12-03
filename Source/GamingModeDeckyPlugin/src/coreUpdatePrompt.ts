// Eternal Core 3.4.2 (docs/eternal/CORE-UI.md, "UI Tour"): after Core updated itself (its version changed since its
// plugin last started), one Core notification offers the UI Tour: "Core updated to 3.4.2. Run the UI Tour?". Pressing it
// starts the tour. Once per version: the backend keeps the last version seen and the last one offered
// (quick_settings/ui_tour.py update_prompt). Not while a tour runs or one is waiting to be resumed.
//
// Pure apart from the deps passed in: tests/coreUpdatePrompt.test.mjs.

export const UPDATE_PROMPT_DELAY_MS = 14000;

const copy: Record<string, string> = {
  en: "Core updated to {version}. Run the UI Tour?",
  it: "Core è stato aggiornato alla {version}. Avviare l'UI Tour?",
  es: "Core se actualizó a la {version}. ¿Ejecutar el UI Tour?",
  fr: "Core a été mis à jour en {version}. Lancer l'UI Tour ?",
  de: "Core wurde auf {version} aktualisiert. UI Tour starten?",
  pt: "O Core foi atualizado para a {version}. Executar o UI Tour?",
  uk: "Core оновлено до {version}. Запустити UI Tour?",
  ru: "Core обновлён до {version}. Запустить UI Tour?",
  zh: "Core 已更新到 {version}。要运行 UI Tour 吗？",
  ja: "Core が {version} に更新されました。UI Tour を実行しますか？",
  ko: "Core가 {version}(으)로 업데이트되었습니다. UI Tour를 실행할까요?",
  hi: "Core {version} पर अपडेट हो गया है। UI Tour चलाएँ?",
};

export const coreUpdatePromptLanguages = Object.keys(copy);

export function coreUpdatePromptBody(locale: string, version: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return (copy[language === "ua" ? "uk" : language] ?? copy.en).replace("{version}", version);
}

export type UpdatePromptDeps = {
  ask: () => Promise<{ prompt?: boolean; version?: string } | undefined>;
  busy: () => boolean;
  notify: (body: string, onClick: () => void) => void;
  startTour: () => void;
  locale: () => string;
  schedule: (callback: () => void, ms: number) => unknown;
  cancel: (timer: unknown) => void;
};

export function installCoreUpdatePrompt(deps: UpdatePromptDeps): () => void {
  let alive = true;
  const timer = deps.schedule(async () => {
    if (!alive) return;
    let answer: { prompt?: boolean; version?: string } | undefined;
    try { answer = await deps.ask(); } catch { answer = undefined; }
    const version = answer?.version;
    if (!alive || answer?.prompt !== true || typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) return;
    // The backend counts it as offered already; a tour that runs (or waits to resume) is offer enough.
    if (deps.busy()) return;
    deps.notify(coreUpdatePromptBody(deps.locale(), version), () => { if (!deps.busy()) deps.startTour(); });
  }, UPDATE_PROMPT_DELAY_MS);
  return () => { alive = false; deps.cancel(timer); };
}
