// Eternal Core 3.4.6: Settings > Look > Boot sound (on by default). Stored as localStorage["core.ui.boot-sound"] = "on" |
// "off"; the boot sequence's sound (coreBootSound.ts) reads that key. Self-contained: tests/core346ui.test.mjs.

export const BOOT_SOUND_KEY = "core.ui.boot-sound";
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;
const defaultStore = (): Store => { try { return (globalThis as any).localStorage; } catch { return undefined; } };

export function createBootSoundSetting(store: () => Store = defaultStore) {
  const listeners = new Set<() => void>();
  return {
    // Anything but "off" (nothing saved yet included) is on.
    get(): boolean { try { return store()?.getItem(BOOT_SOUND_KEY) !== "off"; } catch { return true; } },
    set(on: boolean): void {
      try { store()?.setItem(BOOT_SOUND_KEY, on ? "on" : "off"); } catch { /* This session only. */ }
      listeners.forEach(listener => { try { listener(); } catch { /* Next. */ } });
    },
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export const bootSoundSetting = createBootSoundSetting();

type Words = { label: string; hint: string };
const WORDS: Record<string, Words> = {
  en: { label: "Boot sound", hint: "Core's sound while it starts up." },
  it: { label: "Suono di avvio", hint: "Il suono di Core mentre si avvia." },
  es: { label: "Sonido de inicio", hint: "El sonido de Core mientras se inicia." },
  fr: { label: "Son de démarrage", hint: "Le son de Core pendant son démarrage." },
  de: { label: "Startton", hint: "Cores Klang beim Starten." },
  pt: { label: "Som de arranque", hint: "O som do Core enquanto arranca." },
  uk: { label: "Звук запуску", hint: "Звук Core під час запуску." },
  ru: { label: "Звук запуска", hint: "Звук Core во время запуска." },
  zh: { label: "开机声音", hint: "Core 启动时的声音。" },
  ja: { label: "起動音", hint: "Core の起動中に鳴る音。" },
  ko: { label: "부팅 사운드", hint: "Core가 시작될 때 나는 소리." },
  hi: { label: "बूट ध्वनि", hint: "Core के शुरू होते समय की ध्वनि।" },
};
export const BOOT_SOUND_LANGUAGES = Object.keys(WORDS);
export function bootSoundWords(locale: string): Words {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}
