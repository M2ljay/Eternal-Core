// Renders key frames of the boot sequence and the marks to PNG (docs/eternal/brand/mockups/3.4.3/), from the same
// code the plugin runs. Needs rsvg-convert. Usage: node tools/render-core-frames.mjs [out_dir]
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "../tests/coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, "..", "..", "..", "docs", "eternal", "brand", "mockups", "3.4.3");
mkdirSync(out, { recursive: true });
const player = loadTs("coreBootPlayer.ts", {});
const timeline = loadTs("coreBootTimeline.ts", {});
const geometry = loadTs("coreMarkGeometry.ts", {});

const png = (name, svg, width = 1920, height = 1080) => {
  const file = join(out, name + ".svg");
  writeFileSync(file, svg);
  execFileSync("rsvg-convert", ["-w", String(width), "-h", String(height), "-b", "#000000", file, "-o", join(out, name + ".png")]);
  rmSync(file);
};

const frames = [["boot-1-glint", "full", 0.7], ["boot-2-eternal", "full", 1.7], ["boot-3-family", "full", 3.2], ["boot-4-dive", "full", 4.5], ["boot-4b-dive-end", "full", 4.69],
  ["boot-5-core-dark", "full", 5.2], ["boot-6-core-sweep", "full", 5.9], ["boot-7-core-ignite", "full", 6.45], ["boot-8-core-full", "full", 7.4], ["boot-9-home", "full", 8.2]];
for (const [name, variant, t] of frames) {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.createElement("div");
  host.innerHTML = player.bootSceneMarkup();
  player.drawBootFrame(host, timeline.bootFrame(variant, t, false));
  let svg = host.innerHTML.replace('width="100%" height="100%"', 'width="1920" height="1080"');
  png(name, svg);
}
// The update screen's mark at 64 % and the family row.
const progress = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -2 200 200" width="800" height="800">${geometry.familyMarkBody("core", { id: "p", progress: 0.64 })}</svg>`;
png("orbit-progress-64", progress, 800, 800);
const family = ["eternal", "core", "aincrad", "log-pose", "netrunner", "jarvis"].map((b, i) =>
  `<g transform="translate(${i * 210} 0)">${geometry.familyMarkBody(b, { id: "f" + i })}</g>`).join("");
png("family-row", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -2 1270 200" width="1270" height="200">${family}</svg>`, 1270, 200);
console.log("Wrote frames to " + out);
