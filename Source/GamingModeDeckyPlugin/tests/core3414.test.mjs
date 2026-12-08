// Eternal Core 3.4.14: Gemini's review of the 3.4.13 tour (docs/eternal/CORE-UI.md "3.4.14").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");

test("1. toasts clear the footer band: Core's toast window and Steam's toast window", () => {
  const ps = readFileSync(join(here, "..", "quick_settings", "helper", "core_toast.ps1"), "utf8").replace(/\r\n/g, "\n");
  assert.match(ps, /\$footerShare = 44 \/ 758/);
  assert.match(ps, /\$footer = \[int\]\[Math\]::Round\(\$footerShare \* \$workH\)\n\s+\$y = if \(\$position -like "top\*"\) \{ \$work\.Top \+ \$gap \} else \{ \$work\.Bottom - \$h - \$gap - \$footer \}/, "physical pixels, above the footer band");
  assert.match(ps, /else \{ \$work\.Right - \$w - \$gap - \$step \}/, "the right margin is unchanged");
  const shipped = readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "helper", "core_toast.ps1"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(shipped, ps.replace(/\r\n/g, "\n"), "the shipped copy matches");
  // At 4K the toast's bottom sits about 125 physical px above the footer band's top, plus the 24 px margin.
  assert.equal(Math.round((44 / 758) * 2160), 125);
  const place = loadTs("coreToastPosition.ts");
  const box = place.toastBounds("bottom-right", { width: 1348, height: 758 }, { width: 320, height: 80 }, { top: 56, bottom: 41 });
  assert.equal(box.y + box.height, 758 - 41 - place.EDGE_GAP, "Steam's toast window sits EDGE_GAP above the hints");
  assert.equal(box.x + box.width, 1348, "flush right, as Steam places it");
});

const failures = { id: "plugin-failures", level: "ok", state: "none", data: { items: [], count: 0 } };
const failuresFound = { id: "plugin-failures", level: "attention", state: "found", data: { items: [{ plugin: "Forge", stage: "load", error: "boom" }], count: 1 } };
const deckyErrors = { id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["TabMaster"], errors: 8, line: "Couldn't find home element" } };
const deckyHealthy = { id: "decky-plugins", level: "ok", state: "healthy", data: {} };

test("2. Health: one voice for plugins; 'None recorded' never sits beside a plugin reporting errors", () => {
  const health = loadTs("healthReport.ts", { "./decky": {} });
  const none = health.healthCopy("en").pfNone;
  const cases = [[deckyErrors, failures], [deckyHealthy, failures], [deckyErrors, failuresFound], [deckyHealthy, failuresFound], [failures], [deckyErrors]];
  for (const rows of cases) {
    for (const locale of ["en", "it", "ja"]) {
      const lines = health.healthLines({ rows }, locale);
      const plugins = lines.find(line => line.id === "decky-plugins"), loader = lines.find(line => line.id === "plugin-failures");
      const text = health.healthCopy(locale);
      // The two can never disagree: a Plugins row with errors is never followed by "None recorded".
      if (plugins && plugins.level === "attention") assert.ok(!loader || loader.value !== text.pfNone, `${locale}: ${rows.map(r => r.state).join("+")}`);
      // A plugin that failed to load is always shown, whatever the Plugins row says.
      if (rows.includes(failuresFound)) assert.match(loader?.value ?? "", /Forge/);
      // With nothing recorded and a Plugins row present, the loader's row is not drawn at all.
      if (rows.includes(failures) && rows.some(r => r.id === "decky-plugins")) assert.equal(loader, undefined);
    }
  }
  // Without a Plugins row the loader's row still says it found nothing.
  assert.equal(health.healthLines({ rows: [failures] }, "en").find(line => line.id === "plugin-failures")?.value, none);
  // The card count follows: one attention card for TabMaster's errors.
  assert.equal(health.healthAttentionCount({ rows: [deckyErrors, failures] }, "en"), 1);
});

test("3. Jarvis below 32 px: the voice core's glyph, generated from the heart, five bars filling the box, no bezel", () => {
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  assert.equal(art.GLYPH_BELOW_PX, 32);
  const glyph = art.FAMILY_GLYPHS.jarvis;
  assert.ok(glyph, "Jarvis has a glyph");
  assert.deepEqual(Object.keys(art.FAMILY_GLYPHS), ["jarvis"], "only Jarvis");
  assert.equal((glyph.match(/<rect /g) ?? []).length, 5, "five bars");
  assert.ok(!/<circle/.test(glyph), "no bezel");
  assert.ok(glyph.includes(art.FAMILY_HEARTS.jarvis.flat), "the heart's own flat drawing, unchanged");
  const scale = Number(/scale\(([\d.]+)\)/.exec(glyph)[1]);
  assert.ok(scale * 33.2 >= 180 * 0.85, "the bars fill most of the box");
  const bars = [...glyph.matchAll(/height="([\d.]+)" rx="[\d.]+" fill="(#[0-9A-F]+)"/gi)].map(m => [Number(m[1]), m[2].toUpperCase()]);
  const tallest = bars.reduce((a, b) => (b[0] > a[0] ? b : a));
  assert.equal(tallest[1], art.FAMILY_INFO.jarvis.light.toUpperCase(), "the centre bar the brightest");
  const jarvis = source("JarvisSection.tsx");
  assert.match(jarvis, /export function JarvisOrbIcon\(\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{24\}/);
  assert.match(jarvis, /export function JarvisMark\(\{ size = 28 \}: \{ size\?: number \}\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{size\} \/>;/);
  const marks = source("coreMarks.tsx");
  assert.match(marks, /const glyph = size < GLYPH_BELOW_PX \? FAMILY_GLYPHS\[branch\] : undefined;/);
  assert.match(marks, /if \(!glyph\) return <CoreEmblem branch=\{branch\} variant="alone"/, "32 px and up: the emblem alone");
  const svg = readFileSync(join(here, "..", "..", "..", "docs", "eternal", "brand", "marks", "2.5d", "jarvis-glyph.svg"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(svg, glyph + "\n", "the export matches the code's copy");
  assert.match(readFileSync(join(here, "..", "..", "..", "docs", "eternal", "brand", "README.md"), "utf8").replace(/\r\n/g, "\n"), /Jarvis at small sizes \(3\.4\.14\)/);
});
