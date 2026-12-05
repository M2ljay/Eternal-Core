// Builds preview/core-346-preview.html: one self-contained page (not shipped) for Vonn to review Core 3.4.6's brand work
// before release. Everything on it is the shipped code and art, inlined:
// - the emblem sheet: the generated marks (docs/eternal/brand/marks/2.5d) for all six branches and every variant, with
//   the 128, 64, 32 and 16 px renders shown at their true pixel size (Alone below 48 px);
// - the boot sequence: src/coreBoot*.ts, coreMarkArt.ts, coreStarfield.ts transpiled and run in a frame over a stand-in
//   Home, with a replay button;
// - the screensaver: screensaver/index.html, logic.js, marks.js, main.js in a frame, Bounce or Orbit, with a sample song;
// - Core's starfield behind sample UI text (the UI profile).
//   node preview/build-preview.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "..");
const plugin = join(root, "Source", "GamingModeDeckyPlugin");
const ts = createRequire(join(plugin, "package.json"))("typescript");
const read = (path) => readFileSync(path, "utf8");
const marksDir = join(root, "docs", "eternal", "brand", "marks", "2.5d");
const BRANCHES = ["eternal", "core", "aincrad", "log-pose", "netrunner", "jarvis"];
const NAMES = { eternal: "Eternal", core: "Core", aincrad: "Aincrad", "log-pose": "Log Pose", netrunner: "Netrunner", jarvis: "Jarvis" };
const ROLES = { eternal: "The maker", core: "Console", aincrad: "VR", "log-pose": "Handheld", netrunner: "Network, streaming, storage", jarvis: "Assistant and home" };
const font = Buffer.from(readFileSync(join(plugin, "screensaver", "core-display.woff"))).toString("base64");
const fontFace = `@font-face{font-family:"Core Display";src:url(data:font/woff;base64,${font}) format("woff");font-weight:600}`;
const escapeScript = (js) => js.replace(/<\/script/gi, "<\\/script");
const srcdoc = (html) => html.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// ---------- the emblem sheet ----------
const svg = (name) => read(join(marksDir, name)).trim();
// Ids are unique per branch and variant already; a per-tile prefix keeps repeated tiles apart too.
let tile = 0;
const inline = (text) => { const p = `t${tile++}-`; return text.replace(/\bid="([^"]+)"/g, `id="${p}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${p}$1)`); };
const fit = (text, w, h) => inline(text).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`);
const sheet = BRANCHES.map((b) => `
  <section class="branch"><header><h3>${NAMES[b]}</h3><span>${ROLES[b]}</span></header>
   <div class="variants">
    <figure><div class="cell">${fit(svg(`${b}-hero.svg`), 150, 150)}</div><figcaption>Hero</figcaption></figure>
    <figure><div class="cell">${fit(svg(`${b}-flat.svg`), 150, 150)}</div><figcaption>Flat</figcaption></figure>
    <figure><div class="cell mono">${fit(svg(`${b}-mono.svg`), 150, 150)}</div><figcaption>One colour</figcaption></figure>
    <figure><div class="cell wide">${fit(svg(`${b}-family.svg`), 230, 165)}</div><figcaption>Family mark</figcaption></figure>
    <figure><div class="cell">${fit(svg(`${b}-alone.svg`), 150, 150)}</div><figcaption>Alone</figcaption></figure>
    <figure class="sizes"><div class="cell strip">${[128, 64, 32, 16].map((px) => `<span class="px">${inline(svg(`${b}-${px}.svg`))}<i>${px}</i></span>`).join("")}</div><figcaption>128 · 64 · 32 · 16 px, true size (Alone below 48)</figcaption></figure>
   </div></section>`).join("");

// ---------- the boot sequence: the shipped modules, transpiled ----------
const modules = ["coreMarkArt", "coreMarkGeometry", "coreStarfield", "coreBootSound", "coreBootTimeline", "coreBootPlayer"];
const bundle = modules.map((name) => {
  const js = ts.transpileModule(read(join(plugin, "src", `${name}.ts`)), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
  return `defs[${JSON.stringify("./" + name)}]=function(exports,require){${js}\n};`;
}).join("\n");
const bootDoc = `<!doctype html><html><head><meta charset="utf-8"><style>${fontFace}
:root{--core-font-display:"Core Display","Rajdhani",sans-serif}
html,body{margin:0;height:100%;background:#000;color:#D6DCE4;font-family:"Segoe UI",Inter,sans-serif;overflow:hidden}
.home{position:absolute;inset:0;padding:5% 6%;box-sizing:border-box;background:radial-gradient(ellipse at 50% 120%,#140a10,#000 60%)}
.tabs{display:flex;gap:28px;font-weight:600;letter-spacing:.06em;font-size:15px;color:#9AA4AE}.tabs b{color:#fff;border-bottom:3px solid #E0314A;padding-bottom:6px}
.row{position:absolute;left:6%;right:6%;bottom:14%;display:flex;gap:16px}.row div{flex:1;aspect-ratio:2/3;border-radius:10px;background:linear-gradient(160deg,#2a2f3a,#12141a)}
.row div:first-child{outline:3px solid #E0314A;outline-offset:3px}
</style></head><body><div class="home" data-core-home-one="home"><div class="tabs"><b>HOME</b><span>CONSOLES</span><span>LIBRARY</span></div><div class="row"><div></div><div></div><div></div><div></div><div></div><div></div></div></div>
<script>(function(){var defs={},cache={};function req(n){if(cache[n])return cache[n].exports;var m={exports:{}};cache[n]=m;defs[n](m.exports,req);return m.exports;}
${escapeScript(bundle)}
var player=req("./coreBootPlayer"),current;
window.replay=function(variant,branch,silent){if(current)current.stop();current=player.playBoot(variant||"full",silent?{doc:document,branch:branch||"core",sound:false}:{doc:document,branch:branch||"core"});current.done.then(function(how){parent.postMessage({boot:how},"*");});};
window.replay("full","core",true);})();</script></body></html>`;

// ---------- the screensaver: the shipped page, in a frame ----------
const saverFiles = ["logic.js", "marks.js", "main.js"].map((name) => `<script>${escapeScript(read(join(plugin, "screensaver", name)))}</script>`).join("");
const saverPage = (offsetScript) => read(join(plugin, "screensaver", "index.html"))
  .replace(/@font-face\{font-family:"Core Display";src:url\("core-display\.woff"\) format\("woff"\);font-weight:600\}/, fontFace)
  .replace(/@font-face\{font-family:"Motiva Sans";src:url\("steam-ui-font\.ttf"\)[^}]*\}/, "")
  .replace('<script src="logic.js"></script><script src="marks.js"></script><script src="main.js"></script>', offsetScript + saverFiles);
// The preview shifts the frame's clock so the minute's beats (the clock at :00, the Now Playing bar at :30) come round
// soon after a button press; the page itself is unchanged.
const offsetScript = `<script>(function(){var target=Number((location.hash||"").slice(1))||0;if(!target)return;var real=Date.now,base=real(),shift=(target-(base%60000)+60000)%60000;var now=function(){return real()+shift;};var R=Date;window.Date=function(){var a=[].slice.call(arguments);return a.length?new (Function.prototype.bind.apply(R,[null].concat(a)))():new R(real()+shift);};window.Date.now=now;window.Date.UTC=R.UTC;window.Date.parse=R.parse;window.Date.prototype=R.prototype;})();</script>`;
const art = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3E8BFF"/><stop offset="1" stop-color="#E0314A"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="32" r="14" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/></svg>');

const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Core 3.4.6 · brand preview</title><style>${fontFace}
*{box-sizing:border-box}body{margin:0;background:#07070B;color:#D6DCE4;font-family:"Segoe UI",Inter,-apple-system,sans-serif}
main{max-width:1500px;margin:0 auto;padding:36px 32px 80px}h1{font-family:"Core Display",sans-serif;font-weight:600;font-size:40px;letter-spacing:.04em;margin:0}
h2{font-family:"Core Display",sans-serif;font-weight:600;font-size:26px;letter-spacing:.04em;margin:48px 0 6px}p.note{color:#9AA4AE;margin:4px 0 18px;max-width:980px;line-height:1.5}
.branch{background:#0E0F15;border-radius:8px;padding:16px 18px;margin:0 0 14px;position:relative}
.branch::before{content:"";position:absolute;left:6px;top:14px;bottom:14px;width:3px;border-radius:3px;background:#E0314A}
.branch header{display:flex;align-items:baseline;gap:12px;margin-bottom:10px}.branch h3{margin:0;font-family:"Core Display",sans-serif;font-size:20px;letter-spacing:.08em}.branch header span{color:#9AA4AE;font-size:13px}
.variants{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end}figure{margin:0;text-align:center}figcaption{font-size:12px;color:#9AA4AE;margin-top:6px}
.cell{width:170px;height:170px;display:flex;align-items:center;justify-content:center;background:#000;border-radius:8px}.cell.wide{width:250px}.cell.mono{background:#000}
.cell.strip{width:auto;padding:0 14px;gap:18px;align-items:flex-end;padding-bottom:12px}.px{display:flex;flex-direction:column;align-items:center;gap:4px}.px i{font-style:normal;font-size:11px;color:#6E7785}
.stage{position:relative;width:100%;aspect-ratio:16/9;border-radius:10px;overflow:hidden;border:1px solid #1d2029;background:#000}.stage iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.bar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}button{font:inherit;font-size:13px;color:#D6DCE4;background:#1A1C24;border:1px solid #2A2E3A;border-radius:9px;padding:8px 14px;cursor:pointer}
button.on,button:hover{border-color:#E0314A;color:#fff}button.primary{background:#E0314A;border-color:#E0314A;color:#fff}
.ui{position:relative;height:260px;border-radius:10px;overflow:hidden;background:#000;border:1px solid #1d2029}.ui canvas{position:absolute;inset:0;width:100%;height:100%}
.ui .panel{position:absolute;left:32px;top:28px;width:420px;color:#E6EAEE}.ui .panel h4{margin:0 0 10px;font-size:20px}.ui .panel div{padding:10px 14px;margin:6px 0;border-radius:8px;background:rgba(20,22,30,.55);color:#9AA4AE}
</style></head><body><main>
<h1>CORE 3.4.6 · BRAND PREVIEW</h1>
<p class="note">For review before release. Everything below is the shipped code and art: the family's 2.5D marks generated from the family sheets, the 6.6 s boot sequence, the rebuilt Core Starfield screensaver, and Core's starfield behind UI text.</p>

<h2>Emblems</h2>
<p class="note">Six branches, six variants each: Hero, Flat, One colour, Family mark, Alone, and the 128, 64, 32 and 16 px renders at their true pixel size (Alone below 48 px).</p>
${sheet}

<h2>Boot sequence</h2>
<p class="note">6.6 s, one continuous vector frame over the starfield: the spark, Eternal draws in, the five worlds, Core's heart ignites on the solid head, the zoom to Core's emblem, CORE, then Home rises into place. On the TV the Gaming Mode agent draws the first 0.42 s (the stars and the spark) before Big Picture is up, and Core's plugin carries on from that same frame. Click Replay to hear the sound (browsers need a click first).</p>
<div class="bar"><button class="primary" data-boot="full">Replay</button><button data-boot="wake">Wake (Core's part)</button><button data-branch="aincrad">Other branch: Aincrad</button></div>
<div class="stage"><iframe id="boot" title="Boot sequence" srcdoc="${srcdoc(bootDoc)}"></iframe></div>

<h2>Screensaver</h2>
<p class="note">Bounce (default) and Orbit. Every minute the stars gather into the time and scatter; half a minute later, while a song plays, the Now Playing bar fades in and out at the bottom. The buttons move the frame's clock so the next beat comes round in a second or two. 3.4.8: Corner hit plays a corner (double shockwave, spark spray, halo; its corner keeps a beacon); four different corners play the Eternal Unlock (6.8 s).</p>
<div class="bar"><button class="on" data-mode="bounce">Bounce</button><button data-mode="orbit">Orbit</button><button data-beat="59000">Gather the clock</button><button data-beat="29000">Show Now Playing</button><button data-corner="">Corner hit</button><button data-unlock="">Eternal Unlock</button></div>
<div class="stage"><iframe id="saver" title="Screensaver"></iframe></div>

<h2>Starfield behind Core's UI</h2>
<p class="note">The same stars and depth, slower and capped in brightness so Core's dimmest text keeps 4.5:1 contrast.</p>
<div class="ui"><canvas id="uistars"></canvas><div class="panel"><h4>Settings</h4><div>Display and sound</div><div>Controllers</div><div>Look</div></div></div>
</main>
<script>${escapeScript(`(function(){var defs={},cache={};function req(n){if(cache[n])return cache[n].exports;var m={exports:{}};cache[n]=m;defs[n](m.exports,req);return m.exports;}
${ts.transpileModule(read(join(plugin, "src", "coreStarfield.ts")), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText.replace(/^/, 'defs["./coreStarfield"]=function(exports,require){').concat("\n};")}
var S=req("./coreStarfield"),field=S.createStarfield(),c=document.getElementById("uistars");
function paint(t){var w=c.clientWidth,h=c.clientHeight,d=Math.min(2,devicePixelRatio||1);if(c.width!==Math.round(w*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}var x=c.getContext("2d");x.setTransform(d,0,0,d,0,0);field.advanceTo(t);field.draw(x,w,h);requestAnimationFrame(paint);}requestAnimationFrame(paint);
var boot=document.getElementById("boot");
document.querySelectorAll("[data-boot]").forEach(function(b){b.onclick=function(){boot.contentWindow.replay(b.dataset.boot,"core");};});
document.querySelector("[data-branch]").onclick=function(){boot.contentWindow.replay("full","aincrad");};
var saver=document.getElementById("saver"),mode="bounce",page=${JSON.stringify(saverPage(offsetScript))};
var song={kind:"Now playing",title:"Neon Skyline",subtitle:"Sample Artist",music:true,elapsed:72,total:214,image:${JSON.stringify(art)}};
var began=Date.now();function push(){try{var at=(72+(Date.now()-began)/1000)%214;saver.contentWindow.__playhubCircles.update({mode:mode,cards:[Object.assign({},song,{elapsed:Math.round(at*10)/10})],weatherTemp:"55°",weatherText:"Cloudy"});}catch(e){}}
var beatTimer=0;function load(beat){saver.onload=function(){push();clearInterval(beatTimer);var n=0;beatTimer=setInterval(function(){push();if(++n>200)clearInterval(beatTimer);},1500);};saver.srcdoc=page.replace("location.hash||\\"\\"",JSON.stringify("#"+(beat||0)));}
document.querySelectorAll("[data-mode]").forEach(function(b){b.onclick=function(){mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(function(x){x.classList.toggle("on",x===b);});push();};});
document.querySelectorAll("[data-beat]").forEach(function(b){b.onclick=function(){load(Number(b.dataset.beat));};});
var corners=["tl","tr","br","bl"],next=0;function hit(key){try{return saver.contentWindow.__playhubCircles.cornerHit(key);}catch(e){return false;}}
document.querySelector("[data-corner]").onclick=function(){hit(corners[next++%4]);};
document.querySelector("[data-unlock]").onclick=function(){corners.forEach(function(key,i){setTimeout(function(){hit(key);},i*450);});};
load(29000);})();`)}</script></body></html>`;

writeFileSync(join(here, "core-346-preview.html"), page);
console.log(`Wrote preview/core-346-preview.html (${Math.round(page.length / 1024)} KB)`);
