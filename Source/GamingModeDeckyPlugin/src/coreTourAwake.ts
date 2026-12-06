// Eternal Core 3.4.19 (W3, tour 3.4.18: Steam's screensaver started during the Quick Access captures): while a UI Tour
// runs, Steam's screensaver is held off. The tour presses nothing a person would (its presses are synthetic and every
// real button is swallowed), so Steam's idle timer runs out on a long tour. Steam keeps the delay in its client settings
// (a key named for the screensaver and a time); the hold writes a delay far longer than any tour through Steam's own
// settings setter, and the release writes the user's value back. The value held is kept in localStorage first, so a
// tour Steam's interface reloaded on is released at Core's next start (releaseStaleHold). A client without such a key,
// or without a setter Core knows, is left alone. Self-contained: tests/core3419.test.mjs drives it with fake stores.

export const SCREENSAVER_HOLD_KEY = "core.tour.screensaver-hold";
// Long enough for any tour whether the key counts seconds or minutes.
export const SCREENSAVER_HOLD_VALUE = 86400;
const DELAY_KEY = /^screensaver_.*(idle|delay|timeout|time|seconds|minutes)/i;

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
export type ScreensaverHold = { key: string; value: number };

// The screensaver's delay setting in Steam's client settings: the first key that names the screensaver and a time and
// holds a positive number (never the current-screensaver id).
export function screensaverDelayKey(store: any): string | undefined {
  try {
    const settings = store?.clientSettings;
    if (!settings || typeof settings !== "object") return undefined;
    return Object.keys(settings).find(key => DELAY_KEY.test(key) && key !== "screensaver_current_id" && typeof settings[key] === "number" && settings[key] > 0);
  } catch { return undefined; }
}
function write(store: any, key: string, value: number): boolean {
  for (const name of ["SetClientSetting", "SetSetting"]) {
    try { if (typeof store?.[name] === "function") { const result = store[name](key, value); result?.catch?.(() => {}); return true; } } catch { /* Next. */ }
  }
  for (const name of ["UpdateClientSettings", "SetClientSettings"]) {
    try { if (typeof store?.[name] === "function") { const result = store[name]({ [key]: value }); result?.catch?.(() => {}); return true; } } catch { /* Next. */ }
  }
  return false;
}
// Holds the screensaver off. Answers the hold (to release), or undefined when nothing was changed.
export function holdScreensaver(store: any, storage: Storage | undefined): ScreensaverHold | undefined {
  const key = screensaverDelayKey(store);
  if (!key) return undefined;
  const value = Number(store.clientSettings[key]);
  if (value >= SCREENSAVER_HOLD_VALUE) return undefined;
  const hold = { key, value };
  try { storage?.setItem(SCREENSAVER_HOLD_KEY, JSON.stringify(hold)); } catch { /* Released at the end of this tour only. */ }
  if (!write(store, key, SCREENSAVER_HOLD_VALUE)) { try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Nothing held. */ } return undefined; }
  return hold;
}
export function releaseScreensaver(store: any, storage: Storage | undefined, hold: ScreensaverHold | undefined): void {
  if (!hold) return;
  write(store, hold.key, hold.value);
  try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ }
}
// At Core's start: a hold a tour left behind (Steam's interface reloaded under it) is released.
export function releaseStaleHold(store: any, storage: Storage | undefined): boolean {
  let hold: ScreensaverHold | undefined;
  try { const text = storage?.getItem(SCREENSAVER_HOLD_KEY); hold = text ? JSON.parse(text) : undefined; } catch { hold = undefined; }
  if (!hold || typeof hold.key !== "string" || !DELAY_KEY.test(hold.key) || !(Number(hold.value) > 0) || Number(hold.value) >= SCREENSAVER_HOLD_VALUE) {
    try { if (hold) storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ }
    return false;
  }
  if (!store?.clientSettings || Number(store.clientSettings[hold.key]) !== SCREENSAVER_HOLD_VALUE) { try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ } return false; }
  releaseScreensaver(store, storage, { key: hold.key, value: Number(hold.value) });
  return true;
}
