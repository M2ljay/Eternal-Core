// Renders key frames of the boot sequence and the marks to PNG (docs/eternal/brand/mockups/3.4.3/), from the same
// code the plugin runs. Needs rsvg-convert. Usage: node tools/render-core-frames.mjs [out_dir]
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "../tests/coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, "..", "..", "..", "docs", "eternal", "brand", "mockups", "3.4.6");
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

// 3.4.6: the master's 6.6 s sequence on its 1600 x 900 stage (the stars and the CORE wordmark are drawn outside the SVG
// on the TV; the frames show the vector stage on black).
const frames = [["boot-1-spark", 0.3], ["boot-2-eternal", 1.3], ["boot-3-worlds", 2.3], ["boot-4-light-arc", 2.85], ["boot-5-ignite", 3.4],
  ["boot-6-zoom", 4.15], ["boot-7-core-hero", 5.2], ["boot-8-home", 6.3]];
for (const [name, t] of frames) {
  const dom = new JSDOM("<!doctype html><body></body>");
  const host = dom.window.document.createElement("div");
  host.innerHTML = player.bootSceneMarkup("core");
  player.drawBootFrame(host, timeline.bootFrame("full", t, false));
  png(name, host.innerHTML.replace('width="100%" height="100%"', 'width="1920" height="1080"').replace(/ style="[^"]*"/, ""));
}
// The update screen's mark at 64 % and the family row (the six family marks).
png("orbit-progress-64", geometry.familyMarkSvg("core", { id: "p-", progress: 0.64 }).replace(/width="256" height="256"/, 'width="960" height="690"'), 960, 690);
const family = ["eternal", "core", "aincrad", "sunny", "netrunner", "jarvis", "latveria"].map((b, i) =>
  `<g transform="translate(${i * 270} 0)">${geometry.familyMarkSvg(b, { id: "f" + i + "-" }).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}</g>`).join("");
png("family-row", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1890 256" width="1890" height="256">${family}</svg>`, 1890, 256);
console.log("Wrote frames to " + out);
