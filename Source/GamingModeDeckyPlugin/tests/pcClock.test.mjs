import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.10 (docs/eternal/CLOCK.md): Health's "PC clock" row, the offset in plain words in Core's 12 languages.
const health = loadTs("healthReport.ts");
const now = new Date("2026-12-05T15:10:00Z");
const row = (state, offsetSeconds, extra = {}) => ({ id: "pc-clock", level: state === "ok" ? "ok" : state === "unknown" ? "info" : "attention", state,
  data: { offsetSeconds, source: "sntp", measuredAt: "2026-12-05T15:08:00Z", ...(state.startsWith("off") || state === "sync-failed" ? { fix: "clock-sync-now" } : {}), ...extra }, ...(state.startsWith("off") || state === "sync-failed" ? { fix: { action: "clock-sync-now", label: "Sync now", key: "pc-clock.off" } } : {}) });
const line = (r, locale = "en") => health.healthLines({ rows: [r] }, locale, now)[0];

test("the offset in plain words: behind, ahead, the unit that fits", () => {
  assert.equal(line(row("off", 120)).value, "2 minutes behind");
  assert.equal(line(row("off", -45)).value, "45 seconds ahead");
  assert.equal(health.clockLine("off", 3 * 3600, "en"), "3 hours behind");
  assert.equal(health.clockLine("off", 1, "en"), "1 second behind");
  assert.equal(line(row("ok", 2)).value, "On time");
  assert.equal(line(row("unknown", null, { source: "none" })).value, "Couldn't reach a time server");
  assert.equal(line(row("off", 120), "it").value, "Indietro di 2 minuti");
  assert.equal(line(row("off", -120), "de").value, "2 Minuten vor");
  assert.match(line(row("off", 180), "ru").value, /^Отстают на 3 минуты$/);
});

test("the row: its title, Sync now in the TV's language, and what it was checked against", () => {
  const off = line(row("off", 120), "es");
  assert.equal(off.title, "Reloj del PC");
  assert.equal(off.fix.action.id, "clock-sync-now");
  assert.equal(off.fix.action.label, "Sincronizar ahora");
  assert.ok(line(row("off", 120)).details.some(d => d.startsWith("Checked against time.windows.com")));
  assert.ok(line(row("sync-failed", 120)).details.includes("Windows didn't take the new time. Try Sync now again."));
  assert.ok(line(row("off-permission", 120)).details.some(d => d.includes("one-time permission")));
});

test("every language has every word", () => {
  const en = health.clockWords("en");
  assert.equal(health.clockLanguages.length, 12);
  for (const language of health.clockLanguages) {
    const words = health.clockWords(language);
    for (const key of Object.keys(en)) assert.ok(words[key], `${language}.${key}`);
    assert.ok(words.behind.includes("{amount}") && words.ahead.includes("{amount}"), language);
    assert.ok(!/Playhub|Decky/i.test(Object.values(words).join(" ")), language);
    assert.notEqual(health.clockLine("off", 120, language), "", language);
  }
});

test("main.py forwards Sync now (both copies)", () => {
  for (const file of ["../main.py", "../../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"]) {
    const main = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(/_HEALTH_ACTIONS = \([^)]*"clock-sync-now"[^)]*\)/.test(main), file);
  }
});
