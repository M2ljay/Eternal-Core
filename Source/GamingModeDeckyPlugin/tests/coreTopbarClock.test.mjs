import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import vm from "node:vm";

// Eternal Core 3.3.15: the top bar's clock, variant A (main.py _topbar_date_script; docs/eternal/CORE-UI.md "Top bar
// variant A"). The script runs in a small fake document: the clock's parts, the weather reading, the time-only state in
// a game, the Canon Event hook. Fake data only.

const PY = [
  "import json, re, sys, textwrap",
  "src = open(sys.argv[1], encoding='utf-8').read()",
  "ns = {'json': json, 're': re}",
  "for line in re.findall(r'^(_TOPBAR_(?:DATE_BADGE_ID|DATE_STYLE_ID|CLOCK_SELECTORS) = .*)$', src, re.M): exec(line, ns)",
  "exec(src[src.index('_TOPBAR_WEATHER_SVG ='):src.index('def _topbar_event_color')], ns)",
  "fn = src[src.index('def _topbar_event_color'):]",
  "exec(fn[:fn.index('\\n\\n\\n')], ns)",
  "body = src[src.index('    def _topbar_date_script'):src.index('    def _steam_browser_targets_for_date')]",
  "exec(re.sub(r'^    ', '', body, flags=re.M), ns)",
  "sys.stdout.write(ns['_topbar_date_script'](None, *json.loads(sys.argv[2])))",
].join("\n");
function script(args = [true, "auto", true]) {
  for (const python of ["python3", "python"]) {
    const run = spawnSync(python, ["-c", PY, new URL("../main.py", import.meta.url).pathname, JSON.stringify(args)], { encoding: "utf8" });
    if (run.status === 0 && run.stdout) return run.stdout;
    if (run.status) throw new Error(run.stderr);
  }
  return undefined;
}

class Node {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.childNodes = []; this.attrs = new Map(); this.style = { color: "" }; this.hidden = false; this.parentNode = null; this._text = ""; this.nodeType = 1; this.className = ""; this.id = ""; }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  get nextSibling() { const s = this.parentNode?.childNodes; return s ? s[s.indexOf(this) + 1] ?? null : null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get textContent() { return this._text + this.childNodes.map(n => n.textContent).join(""); }
  set textContent(v) { this._text = String(v); this.childNodes = []; }
  set innerHTML(v) { this._html = v; }
  get innerHTML() { return this._html ?? ""; }
  appendChild(n) { n.parentNode?.removeChild(n); this.childNodes.push(n); n.parentNode = this; return n; }
  insertBefore(n, ref) { n.parentNode?.removeChild(n); const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n); n.parentNode = this; return n; }
  removeChild(n) { this.childNodes = this.childNodes.filter(c => c !== n); n.parentNode = null; }
  remove() { this.parentNode?.removeChild(this); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === "id") this.id = String(v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  toggleAttribute(k, on) { if (on) this.attrs.set(k, ""); else this.attrs.delete(k); return on; }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  querySelectorAll(sel) {
    return this.all().filter(n => sel.split(",").some(one => { one = one.trim(); const last = one.split(" ").pop();
      return last.startsWith(".") ? n.className.split(" ").includes(last.slice(1)) : last.startsWith("#") ? n.id === last.slice(1) : n.tagName === last.toUpperCase(); }));
  }
}
function page({ title = "Steam Big Picture Mode", running = 0, weather } = {}) {
  const doc = { title, readyState: "complete", addEventListener() {}, removeEventListener() {} };
  doc.createElement = tag => new Node(tag, doc);
  doc.documentElement = new Node("html", doc);
  doc.head = doc.documentElement.appendChild(new Node("head", doc));
  doc.body = doc.documentElement.appendChild(new Node("body", doc));
  const header = doc.body.appendChild(new Node("div", doc)); header.setAttribute("id", "header");
  const clock = header.appendChild(new Node("div", doc)); clock.className = "_1HhLUvHH6BZLIOyOE80TVh"; clock._text = "12:00 AM";
  doc.getElementById = id => doc.documentElement.all().find(n => n.id === id) ?? null;
  doc.querySelector = sel => doc.documentElement.querySelector(sel);
  doc.querySelectorAll = sel => doc.documentElement.querySelectorAll(sel);
  const window = { document: doc, SteamUIStore: { MainRunningAppID: running }, __deckyWeatherTopbarState: weather, setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {}, addEventListener() {}, removeEventListener() {} };
  const context = { window, document: doc, navigator: { language: "en-US" }, Intl, Date, Number, String, Array, Math, isFinite, MutationObserver: class { observe() {} disconnect() {} } };
  context.window.window = context.window;
  return { doc, clock, window, context };
}
const run = (p, source) => { vm.runInNewContext(source.replace("const key = '__playhubTopbarDateRuntime';\nif (window[key])", "const key = '__playhubTopbarDateRuntime';\nif (false)"), p.context); return p; };
const SOURCE = script();

test("variant A: time in the display face, a divider, the date, the weather icon and the temperature without its unit", { skip: !SOURCE && "no Python" }, () => {
  const p = run(page({ weather: { enabled: true, iconText: "☁️", tempText: "44°F" } }), SOURCE);
  const badge = p.doc.getElementById("playhub-topbar-date") ?? p.clock.children.find(n => n.id);
  assert.ok(badge, "the date badge");
  assert.ok(p.clock.hasAttribute("data-core-clock") && p.clock.hasAttribute("data-playhub-clock-left"), "the clock, at the left");
  assert.deepEqual(badge.children.map(n => n.className), ["core-clock-divider", "core-clock-date", "core-clock-weather"]);
  // 3.4.8 (queue 17): "1:20 AM · Sat, Dec 5": the time (Steam's), a middle dot, the locale's short weekday, month and day.
  assert.equal(badge.querySelector(".core-clock-divider").textContent, "\u00b7");
  assert.match(badge.querySelector(".core-clock-date").textContent, /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/, "Mon, Nov 30");
  const weather = badge.querySelector(".core-clock-weather");
  assert.equal(weather.getAttribute("data-kind"), "cloud");
  assert.match(weather.querySelector(".core-clock-icon").innerHTML, /^<svg[^>]*stroke="currentColor"/, "a line icon, inline SVG");
  assert.equal(weather.querySelector(".core-clock-temp").textContent, "44°");
  assert.equal(weather.querySelector(".core-clock-hl").hidden, true, "no high and low in the reading: none shown");
  assert.ok(p.clock.hasAttribute("data-core-clock-weather"), "the weather plugin's own badge gives way");
  const css = p.doc.getElementById("playhub-topbar-date-style")?.textContent ?? p.doc.head.children[0].textContent;
  assert.match(css, /\[data-core-clock\]\{[^}]*font-family:var\(--core-font-display,inherit\)!important;font-weight:600!important;font-size:20px!important;[^}]*color:#D6DCE4/);
  assert.match(css, /\.core-clock-weather\[data-kind="storm"\] \.core-clock-icon\{color:#E0314A;\}/, "storms crimson");
});

// 3.4.15 (QUEUE-3.4.15 item 31, Vonn: "too much"): the current temperature and its icon only, never a high and a low.
test("variant A: a storm is crimson; a reading's high and low are never shown", { skip: !SOURCE && "no Python" }, () => {
  const p = run(page({ weather: { enabled: true, iconText: "⛈️", tempText: "9°", high: 12.4, low: 3.6 } }), SOURCE);
  const weather = p.clock.querySelector(".core-clock-weather");
  assert.equal(weather.getAttribute("data-kind"), "storm");
  assert.equal(weather.querySelector(".core-clock-temp").textContent, "9°");
  const hl = weather.querySelector(".core-clock-hl");
  assert.ok(!hl || hl.hidden === true || hl.textContent === "", "no H / L");
});

test("variant A: in a game the time alone; Quick Access's in-game header too", { skip: !SOURCE && "no Python" }, () => {
  for (const p of [run(page({ running: 1245620, weather: { enabled: true, iconText: "☀️", tempText: "20°" } }), SOURCE),
    run(page({ title: "QuickAccess_uid8" }), SOURCE)]) {
    assert.equal(p.clock.querySelector(".core-clock-date"), null, "no date");
    assert.ok(p.clock.hasAttribute("data-core-clock-time-only"));
    assert.equal(p.clock.hasAttribute("data-core-clock-weather"), false);
  }
});

test("variant A: the Canon Event hook tints the date; nothing active by default", { skip: !SOURCE && "no Python" }, () => {
  const plain = run(page(), SOURCE);
  assert.equal(plain.clock.querySelector(".core-clock-date").style.color, "");
  const event = run(page(), script([true, "auto", true, "#66BB6A"]));
  assert.equal(event.clock.querySelector(".core-clock-date").style.color, "#66BB6A");
  const refused = script([true, "auto", true, "red;background:url(x)"]);
  assert.match(refused, /"eventColor": null/, "only a #RRGGBB colour");
});
