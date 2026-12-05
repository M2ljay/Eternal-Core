// Builds preview/wordmarks-preview.html from the plugin's own modules (coreWordmarks.ts, coreMarkGeometry.ts,
// coreFonts.ts). Not shipped. Usage: node preview/build-wordmarks-preview.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "../Source/GamingModeDeckyPlugin/tests/coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const wm = loadTs("coreWordmarks.ts");
const geo = loadTs("coreMarkGeometry.ts");
const fonts = readFileSync(join(here, "..", "Source", "GamingModeDeckyPlugin", "src", "coreFonts.ts"), "utf8");
const rajdhani = /RAJDHANI_SEMIBOLD_SUBSET = "(data:font\/woff;base64,[A-Za-z0-9+/=]+)"/.exec(fonts)[1];

let serial = 0;
const id = () => `p${(serial++).toString(36)}-`;
const word = (branch, height, finish = "metal", tracking) => wm.buildFamilyWordmarkSvg(branch, { height, finish, tracking, idPrefix: id() });
const size = (svg, w, h) => svg.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`);
// Core's emblem at 40 px is the reactor alone (below 48 px), as CoreEmblem draws it.
const emblem40 = size(geo.emblemSvg("core", "hero", id(), 40), 40, 40);
const lock = (w) => size(geo.familyMarkSvg("core", { id: id() }), w, Math.round(w * 230 / 320));

const PLAT = "#D6DCE4", HINT = "#9AA4AE", DISPLAY = "'Core Display', 'Rajdhani', 'Motiva Sans', Arial, sans-serif";
// The prefix ("by") beside the ETERNAL wordmark: Core's body face in hint grey, a little larger than the wordmark's
// box so its x-height sits near the caps' middle.
const prefixPx = (h) => Math.max(11, Math.round(h * 1.1));
const maker = (h, tracking, finish = "metal", px = prefixPx(h)) =>
  `<span class="maker" style="gap:${Math.max(4, Math.round(h * 0.45))}px"><span style="font-size:${px}px;color:${HINT}">by</span>${word("eternal", h, finish, tracking)}</span>`;

// Section a: every wordmark in every finish at a 100 px cap (112 px box).
const finishes = wm.WORDMARK_FINISHES;
const gridRows = wm.WORDMARK_BRANCHES.map((b) => `<div class="row">${finishes.map((f) =>
  `<div class="cell ${f === "mono-black" ? "light" : ""}"><div class="tag">${b} / ${f}</div>${word(b, 112, f)}</div>`).join("")}</div>`).join("");

// Section b/c: the three surfaces, now (as Core 3.4.9 draws them) and proposed.
const dashNow = `<div class="dash"><div class="brand">${emblem40}<span style="font-family:${DISPLAY};font-size:28px;font-weight:600;letter-spacing:.04em;color:${PLAT};line-height:1">CORE</span></div><div class="section-name">Home</div><div class="clock">1:20 AM <span>· Sat, Dec 5</span></div></div>`;
const dashNew = `<div class="dash"><div class="brand">${word("core", 30)}</div><div class="section-name">Home</div><div class="clock">1:20 AM <span>· Sat, Dec 5</span></div></div>`;

const MENU = { leftPx: 20, widthPx: 56, heightPx: 40, textLeftPx: 88, wordPx: 22, makerPx: 11, makerTopPx: 47, wordTopPx: 22 };
const rows = ["Home", "Library", "Store", "Media", "Downloads", "Settings", "Power"].map((r) => `<div class="mrow"><span class="micon"></span>${r}</div>`).join("");
const menuNow = `<div class="rail"><div class="band">
  <div style="position:absolute;left:${MENU.leftPx}px;top:20px;width:56px;height:40px">${lock(56).replace(/height="\d+"/, 'height="40"').replace('width="56"', 'width="56" preserveAspectRatio="xMidYMid meet"')}</div>
  <div style="position:absolute;left:${MENU.textLeftPx}px;top:${MENU.wordTopPx}px;font-family:${DISPLAY};font-size:22px;font-weight:600;line-height:24px;letter-spacing:.2em;color:${PLAT}">CORE</div>
  <div style="position:absolute;left:${MENU.textLeftPx}px;top:${MENU.makerTopPx}px;font-family:'Segoe UI','Motiva Sans',Arial,sans-serif;font-size:11px;letter-spacing:.88px;color:${HINT};line-height:14px">by Eternal</div>
</div>${rows}</div>`;
const menuNew = `<div class="rail"><div class="band">
  <div style="position:absolute;left:26px;top:18px;line-height:0">${word("core", 26)}</div>
  <div style="position:absolute;left:26px;top:50px;font-family:'Segoe UI','Motiva Sans',Arial,sans-serif;font-size:11px;letter-spacing:.88px;color:${HINT};line-height:14px">by Eternal</div>
</div>${rows}</div>`;

const about = (title, makerLine, mark = true) => `<div class="about">${mark ? lock(340) : ""}<div class="about-text">
  ${title}${makerLine}
  <div style="display:flex;align-items:baseline;gap:16px;margin-top:10px"><span style="font-family:${DISPLAY};font-weight:600;font-size:30px;color:#E0314A">MARK IV</span><span style="font-size:16px;color:${HINT}">Update 9</span></div>
  <div style="font-size:17px;margin-top:8px">Your console, made for the couch.</div>
  <div style="font-size:13px;color:${HINT}">Based on Playhub by Andrea Sgarro (LoZazaMastro).</div>
</div></div>`;
const aboutNow = about(`<div style="font-family:${DISPLAY};font-weight:600;font-size:56px;letter-spacing:.04em;line-height:1">CORE</div>`, `<div style="font-size:20px;color:${HINT}">by Eternal</div>`);
const aboutNew = about(`<div style="line-height:0">${word("core", 44)}</div>`, `<div style="line-height:0;margin-top:4px">${maker(16, 28, "flat", 18)}</div>`, false);

const makerSizes = [10, 12, 14, 16, 20].map((h) => `<div class="msize"><div class="tag">${h} px box (cap ${(h * 100 / 112).toFixed(1)} px)</div>
  <div class="mline">${maker(h, h <= 11 ? 26 : 28)}</div><div class="mline">${maker(h, h <= 11 ? 26 : 28, "flat")}</div><div class="mline">${word("eternal", h, "metal", 34)} <span class="tag">tracking 34</span></div></div>`).join("");
const coreSizes = [18, 24, 32, 44].map((h) => `<div class="msize"><div class="tag">CORE ${h} px</div><div class="mline">${word("core", h)}</div><div class="mline">${word("core", h, "flat")}</div></div>`).join("");

const stars = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 7919) % 1913, y = (i * 104729) % 4200, r = i % 9 === 0 ? 1.6 : 1, a = 0.25 + ((i * 37) % 50) / 100;
  return `<i style="left:${x}px;top:${y}px;width:${r * 2}px;height:${r * 2}px;opacity:${a.toFixed(2)};${i % 13 === 0 ? "background:#E0314A" : ""}"></i>`;
}).join("");

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Core family wordmarks: preview</title>
<style>
@font-face{font-family:"Core Display";src:url(${rajdhani}) format("woff");font-weight:600;font-style:normal;font-display:block}
*{box-sizing:border-box}
html,body{margin:0;background:#000;color:#E6EAEE;font-family:"Motiva Sans","Segoe UI",Arial,sans-serif}
body{width:1920px;position:relative;overflow-x:hidden}
.stars{position:absolute;inset:0;pointer-events:none;z-index:0}.stars i{position:absolute;border-radius:50%;background:#D6DCE4}
main{position:relative;z-index:1;padding:40px 54px 80px}
h1{font-family:"Core Display",sans-serif;font-weight:600;font-size:34px;letter-spacing:.04em;margin:0 0 6px}
h2{font-family:"Core Display",sans-serif;font-weight:600;font-size:24px;letter-spacing:.06em;margin:56px 0 6px;color:#D6DCE4}
p.note{color:#9AA4AE;font-size:15px;max-width:1300px;line-height:1.45;margin:4px 0 16px}
.scale{display:inline-block;border:1px solid #2A2F36;background:#1A1D21;padding:10px 14px;border-radius:8px;font-size:15px;color:#E6EAEE}
.scale b{color:#E0314A}
.row{display:flex;gap:18px;margin:14px 0;flex-wrap:wrap}
.cell{padding:12px 14px 10px;border:1px solid #1A1D21;border-radius:8px;background:rgba(0,0,0,.6);line-height:0}
.cell.light{background:#fff}
.tag{font-size:12px;color:#9AA4AE;line-height:1.3;margin-bottom:6px;letter-spacing:.02em}
.cell.light .tag{color:#555}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:14px 0}
.side{border:1px solid #1A1D21;border-radius:8px;padding:14px;background:rgba(0,0,0,.55)}
.side > .tag{font-size:13px;color:#D6DCE4;margin-bottom:10px}
.side > .tag b{color:#E0314A;font-weight:600}
.dash{height:108px;padding:30px 30px 18px;display:grid;grid-template-columns:200px 1fr 200px;align-items:center;gap:16px;background:#000}
.brand{width:190px;height:54px;display:flex;align-items:center;gap:12px}
.section-name{font-size:26px;font-weight:600;text-align:center;color:#fff}
.clock{text-align:right;font-size:21px;font-weight:650;color:#D6DCE4}.clock span{font-size:16px;opacity:.72;font-weight:520}
.rail{width:340px;background:#000;box-shadow:inset -1px 0 0 #FFFFFF0F;padding-bottom:12px}
.band{position:relative;height:80px}
.mrow{height:48px;display:flex;align-items:center;padding-left:24px;font-size:20px;color:#E6EAEE}
.micon{width:24px;height:24px;margin:0 20px 0 4px;border-radius:5px;border:2px solid #9AA4AE;opacity:.6}
.mrow:nth-child(2){background:#1A1D21;box-shadow:inset 3px 0 0 #E0314A}
.about{display:flex;gap:48px;align-items:center;padding:32px 40px;background:#0B0710;border-radius:10px;color:#D6DCE4}
.about-text{display:flex;flex-direction:column;gap:10px;min-width:0}
.maker{display:inline-flex;align-items:center;line-height:1}
.msizes{display:flex;gap:28px;flex-wrap:wrap;align-items:flex-start}
.msize{border:1px solid #1A1D21;border-radius:8px;padding:12px 16px;background:rgba(0,0,0,.6)}
.mline{margin:8px 0;line-height:0;display:flex;align-items:center;gap:10px}
#dpr{margin-left:10px}
</style></head>
<body><div class="stars">${stars}</div><main>
<h1>Core family wordmarks: preview</h1>
<p class="note">Phase 2 (approved by Vonn, Dec 5: one brand mark per screen, never a wordmark beside its own emblem; the "proposed" columns are what Core 3.5 draws). Every wordmark on this page is drawn by
<code>src/coreWordmarks.ts</code>, the module Core would use; the "now" columns redraw what Core 3.4.9 shows today.</p>
<div class="scale"><b>View 1:1.</b> Open this page full-screen on the 1920 x 1080 TV (or any 1080p screen) at 100 % zoom: one CSS pixel here is one
TV pixel, so sections b and c show the real sizes. Big Picture renders at 1920 x 1080. <span id="dpr"></span></div>

<h2>a. The six wordmarks, four finishes (100 px cap height)</h2>
<p class="note">Metal (platinum gradient, hero hearts), Flat (platinum #D6DCE4, flat hearts), One colour white, One colour black (on white).</p>
${gridRows}

<h2>b + c. Where Core would use them, now vs proposed, at real TV size</h2>
<p class="note">Dashboard header: the 40 px Core emblem with CORE beside it (today: 28 px Core Display text; proposed: the CORE wordmark alone, 30 px box, no emblem beside it).</p>
<div class="pair"><div class="side"><div class="tag"><b>Now</b> (3.4.9)</div>${dashNow}</div><div class="side"><div class="tag"><b>Proposed</b>: FamilyWordmark core, height 30, alone</div>${dashNew}</div></div>

<p class="note">Steam menu rail (340 px wide, 80 px logo band): Core's family lock 56 x 40, then CORE and "by Eternal".
Today CORE is 22 px Core Display tracked 0.2em and "by Eternal" an 11 px picture of Segoe UI text (this page falls back to Arial off Windows).
Proposed: the CORE wordmark alone (26 px box, no lock), "by Eternal" stays small dim plain text under it.</p>
<div class="pair"><div class="side"><div class="tag"><b>Now</b> (3.4.9)</div>${menuNow}</div><div class="side"><div class="tag"><b>Proposed</b></div>${menuNew}</div></div>

<p class="note">About (the modal from Settings, Core's look): today CORE is 56 px text and "by Eternal" 20 px text. Proposed: CORE wordmark 44 px with no family mark beside it, "by" plus the ETERNAL wordmark (flat, 16 px), the only ETERNAL wordmark in Core.</p>
<div class="pair" style="grid-template-columns:1fr"><div class="side"><div class="tag"><b>Now</b> (3.4.9)</div>${aboutNow}</div><div class="side"><div class="tag"><b>Proposed</b></div>${aboutNew}</div></div>

<h2>b. The ETERNAL maker line at small sizes (is the diamond in the A still readable?)</h2>
<p class="note">Each block: metal with "by", flat with "by", and metal with wider tracking (34). Sizes are the SVG's box height; the cap height is 100/112 of it.</p>
<div class="msizes">${makerSizes}</div>
<h2>CORE at the sizes in play</h2>
<div class="msizes">${coreSizes}</div>
</main>
<script>
(function(){var el=document.getElementById("dpr");var ok=window.devicePixelRatio===1&&window.innerWidth>=1900;
el.textContent="This window: "+window.innerWidth+" px wide, device pixel ratio "+window.devicePixelRatio+(ok?" (1:1, good).":" (not 1:1: sizes below are scaled).");})();
</script>
</body></html>
`;
writeFileSync(join(here, "wordmarks-preview.html"), html);
console.log("Wrote preview/wordmarks-preview.html (" + Math.round(html.length / 1024) + " KB)");
