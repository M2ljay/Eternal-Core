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
// 3.4.21 (Y9, tour 3.4.20 39-41): Steam's keys are system_idle_screensaver_ac_sec and system_idle_screensaver_battery_sec
// (steamui ui.js, the settings message and the Power page's "Screensaver after" row), which the 3.4.19 pattern (keys
// starting "screensaver_") never matched: the hold found no key and held nothing. Both are matched now, and both held.
const DELAY_KEY = /^(system_idle_screensaver_|screensaver_.*(idle|delay|timeout|time|seconds|minutes))/i;

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
export type ScreensaverHold = { key: string; value: number; more?: Array<{ key: string; value: number }> };
// 3.4.21 (Y9): Steam's settings store has no setter method of its own; its settings hook writes through a module
// function (circlesScreensaver.ts clientSettingWriter). A writer passed here is tried first.
export type SettingWriter = (key: string, value: number) => unknown;

// The screensaver's delay setting in Steam's client settings: the first key that names the screensaver and a time and
// holds a positive number (never the current-screensaver id).
export function screensaverDelayKey(store: any): string | undefined {
  return screensaverDelayKeys(store)[0];
}
// 3.4.21 (Y9): every such key (on AC and on battery).
export function screensaverDelayKeys(store: any): string[] {
  try {
    const settings = store?.clientSettings;
    if (!settings || typeof settings !== "object") return [];
    return Object.keys(settings).filter(key => DELAY_KEY.test(key) && key !== "screensaver_current_id" && typeof settings[key] === "number" && settings[key] > 0);
  } catch { return []; }
}
function write(store: any, key: string, value: number, writer?: SettingWriter): boolean {
  if (typeof writer === "function") { try { const result: any = writer(key, value); result?.catch?.(() => {}); return true; } catch { /* The store's own setters. */ } }
  for (const name of ["SetClientSetting", "SetSetting"]) {
    try { if (typeof store?.[name] === "function") { const result = store[name](key, value); result?.catch?.(() => {}); return true; } } catch { /* Next. */ }
  }
  for (const name of ["UpdateClientSettings", "SetClientSettings"]) {
    try { if (typeof store?.[name] === "function") { const result = store[name]({ [key]: value }); result?.catch?.(() => {}); return true; } } catch { /* Next. */ }
  }
  return false;
}
// Holds the screensaver off. Answers the hold (to release), or undefined when nothing was changed.
export function holdScreensaver(store: any, storage: Storage | undefined, writer?: SettingWriter): ScreensaverHold | undefined {
  const entries = screensaverDelayKeys(store).map(key => ({ key, value: Number(store.clientSettings[key]) })).filter(entry => entry.value < SCREENSAVER_HOLD_VALUE);
  if (!entries.length) return undefined;
  const [first, ...rest] = entries;
  const hold: ScreensaverHold = rest.length ? { ...first, more: rest } : { ...first };
  try { storage?.setItem(SCREENSAVER_HOLD_KEY, JSON.stringify(hold)); } catch { /* Released at the end of this tour only. */ }
  const held = entries.filter(entry => write(store, entry.key, SCREENSAVER_HOLD_VALUE, writer));
  if (!held.length) { try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Nothing held. */ } return undefined; }
  return hold;
}
export function releaseScreensaver(store: any, storage: Storage | undefined, hold: ScreensaverHold | undefined, writer?: SettingWriter): void {
  if (!hold) return;
  for (const entry of [{ key: hold.key, value: hold.value }, ...(Array.isArray(hold.more) ? hold.more : [])]) write(store, entry.key, entry.value, writer);
  try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ }
}
// At Core's start: a hold a tour left behind (Steam's interface reloaded under it) is released.
export function releaseStaleHold(store: any, storage: Storage | undefined, writer?: SettingWriter): boolean {
  let hold: ScreensaverHold | undefined;
  try { const text = storage?.getItem(SCREENSAVER_HOLD_KEY); hold = text ? JSON.parse(text) : undefined; } catch { hold = undefined; }
  if (!hold || typeof hold.key !== "string" || !DELAY_KEY.test(hold.key) || !(Number(hold.value) > 0) || Number(hold.value) >= SCREENSAVER_HOLD_VALUE) {
    try { if (hold) storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ }
    return false;
  }
  if (!store?.clientSettings || Number(store.clientSettings[hold.key]) !== SCREENSAVER_HOLD_VALUE) { try { storage?.removeItem(SCREENSAVER_HOLD_KEY); } catch { /* Gone. */ } return false; }
  const more = Array.isArray(hold.more) ? hold.more.filter(entry => typeof entry?.key === "string" && DELAY_KEY.test(entry.key) && Number(entry.value) > 0 && Number(entry.value) < SCREENSAVER_HOLD_VALUE)
    .map(entry => ({ key: entry.key, value: Number(entry.value) })) : [];
  releaseScreensaver(store, storage, { key: hold.key, value: Number(hold.value), ...(more.length ? { more } : {}) }, writer);
  return true;
}
