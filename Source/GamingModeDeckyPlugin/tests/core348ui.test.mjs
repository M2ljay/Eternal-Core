import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.8, the UI half (docs/eternal/QUEUE-3.4.8.md and design-3.4.8-gemini-spec.md): pure helpers loaded
// on their own, wiring and styles checked by their shape.
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const repo = file => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Screensaver: the date line copies the top bar's date only, never Core's weather glued onto it ("December 552").
test("screensaver date text leaves the weather out of the date line", () => {
  const stubs = { "./decky": { DFL: {} }, "./controlBackend": { call: async () => ({}) },
    "./coreScreensaverDefault": { applyStarfieldDefault() {}, createScreensaverControl: () => ({}) },
    "./coreSaverCards": { saverModeSetting: {}, saverCards: () => [], readCardSources: () => ({}) },
    "./coreLookLocale": { coreLookCopy: () => ({}) }, "./coreBoot": { previewBoot() {} } };
  const { screensaverDateText } = loadTs("circlesScreensaver.ts", stubs);
  const text = value => ({ nodeType: 3, textContent: value });
  const span = (cls, value, kids = []) => ({ nodeType: 1, className: cls, textContent: value + kids.map(k => k.textContent).join(""), childNodes: kids });
  // main.py's badge: divider, date, weather (icon + temp + H/L).
  const date = span("core-clock-date", "sat, dec 5");
  const weather = span("core-clock-weather", "", [span("core-clock-temp", "52°"), span("core-clock-hl", "H 55 L 40")]);
  const badge = { childNodes: [span("core-clock-divider", ""), date, weather],
    get textContent() { return this.childNodes.map(n => n.textContent).join(""); },
    querySelector: selector => selector === ".core-clock-date" ? date : null };
  assert.match(badge.textContent, /52°/);
  assert.equal(screensaverDateText(badge), "Sat, Dec 5");
  // An older badge with the date as its own text, and a stray weather child.
  const legacy = { childNodes: [text(" december 5 "), span("x", "52°")], querySelector: () => null };
  assert.equal(screensaverDateText(legacy), "December 5");
  assert.equal(screensaverDateText(null), undefined);
  assert.doesNotMatch(source("circlesScreensaver.ts"), /date\?\.textContent/);
});
