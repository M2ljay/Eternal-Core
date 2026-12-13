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
  // 3.5.1: placed inside the lane a Steam panel leaves; with no panel the lane is the whole work area.
  assert.match(ps, /else \{ \$laneR - \$w - \$gap \}/, "the right margin is unchanged");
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

test("3. Jarvis at small sizes (Mark V): the micro-alone orb, its heavier voice bars; the 3.4.14 glyph is retired", () => {
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  assert.equal(art.GLYPH_BELOW_PX, undefined, "no glyph threshold any more");
  assert.equal(art.FAMILY_GLYPHS, undefined, "the micro orb replaces the glyph");
  const micro = art.FAMILY_EMBLEMS.jarvis.micro;
  assert.ok(micro.includes(art.FAMILY_HEARTS.jarvis.micro.replace(/jarvis-heart-micro-/g, "jarvis-micro-")) || /<rect /.test(micro), "the voice bars, the master's micro drawing");
  assert.match(micro, /stroke-width="18"/, "the heavier bezel that reads at 16 px");
  const jarvis = source("JarvisSection.tsx");
  assert.match(jarvis, /export function JarvisOrbIcon\(\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{24\}/);
  assert.match(jarvis, /export function JarvisMark\(\{ size = 28 \}: \{ size\?: number \}\) \{\n  return <SmallFamilyMark branch="jarvis" size=\{size\} \/>;/);
  assert.match(source("coreMarks.tsx"), /return <CoreEmblem branch=\{branch\} variant="alone" size=\{size\}/, "below 64 px CoreEmblem picks the micro orb");
});
