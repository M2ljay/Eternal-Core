import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15: the Store theme (docs/eternal/CORE-UI.md, "Store theme"): the in-page guard (served by
// quick_settings/store_theme.py, its decisions in tests/test_store_theme.py), the switch and its sync. Fake data only.

const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source(file), { compilerOptions }).outputText, { exports, require: () => ({}), Promise, Set, Map });
  return exports;
}

function guard() {
  for (const python of ["python3", "python"]) {
    const run = spawnSync(python, ["-c", "import importlib.util,sys;s=importlib.util.spec_from_file_location('st',sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);sys.stdout.write(m.guard_script())",
      new URL("../quick_settings/store_theme.py", import.meta.url).pathname], { encoding: "utf8" });
    if (run.status === 0 && run.stdout) return run.stdout;
  }
  return undefined;
}
const GUARD = guard();

function page(url, { gamepad = true, frame = false, existing } = {}) {
  const attrs = new Map(), classes = new Set(gamepad ? ["GamepadMode"] : []), listeners = [];
  let intervals = 0;
  const head = { children: [], get lastElementChild() { return this.children.at(-1) ?? null; },
    appendChild(node) { this.children = this.children.filter(child => child !== node); this.children.push(node); node.parentNode = this; } };
  const document = {
    readyState: "complete", head,
    documentElement: { classList: { contains: name => classes.has(name) }, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k) },
    getElementById: id => head.children.find(child => child.id === id) ?? null,
    createElement: () => ({ id: "", textContent: "", remove() { head.children = head.children.filter(child => child !== this); } }),
    addEventListener() {},
  };
  const u = new URL(url);
  const window = { location: { href: url, protocol: u.protocol, hostname: u.hostname, port: u.port, pathname: u.pathname, username: u.username, password: u.password },
    addEventListener: (...args) => listeners.push(args), setInterval: () => ++intervals };
  window.top = frame ? {} : window;
  if (existing) window.__coreStoreTheme = existing;
  const context = { window, document };
  vm.runInNewContext(GUARD, context);
  return { window, styled: attrs.has("data-core-store") && !!document.getElementById("core-store-theme"), page: attrs.get("data-core-store-page") ?? null,
    installed: !!window.__coreStoreTheme, listeners: listeners.length, intervals, run: () => vm.runInNewContext(GUARD, context) };
}

const S = "https://store.steampowered.com";
test("the guard styles allowlisted store pages in Big Picture only", { skip: !GUARD && "no Python" }, () => {
  assert.deepEqual([page(S + "/").page, page(S + "/app/730").page, page(S + "/search/").page], ["home", "app", "search"]);
  assert.equal(page(S + "/").styled, true);
  assert.equal(page(S + "/", { gamepad: false }).styled, false, "desktop Steam");
  assert.equal(page(S + "/", { frame: true }).styled, false, "a frame");
});

test("cart, checkout, sign-in, account, wallet and gift pages: nothing at all is installed", { skip: !GUARD && "no Python" }, () => {
  for (const url of [S + "/cart/", S + "/checkout/", S + "/login/", S + "/account/", S + "/wallet", S + "/gift/1", S + "/digitalgiftcards/",
    S + "/steamaccount/addfunds", "https://checkout.steampowered.com/", "https://login.steampowered.com/", "https://store.steampowered.com.evil.example/"]) {
    const result = page(url);
    assert.deepEqual([result.styled, result.installed, result.listeners, result.intervals], [false, false, 0, 0], url);
  }
});

test("the guard's own switch: disable removes the theme, a second run turns it back on", { skip: !GUARD && "no Python" }, () => {
  const result = page(S + "/");
  assert.equal(result.styled, true);
  result.window.__coreStoreTheme.disable();
  assert.equal(result.window.__coreStoreTheme.state().on, false);
  result.run();
  assert.equal(result.window.__coreStoreTheme.state().on, true, "the backend's re-run enables again (no second copy)");
});

test("the switch reaches the backend as Store theme AND Core UI, once per change", async () => {
  const { installStoreThemeSync, storeThemeWanted } = load("coreStoreTheme.ts");
  const flag = value => { const listeners = new Set(); return { get: () => value, set(v) { value = v; for (const l of listeners) l(); }, subscribe(l) { listeners.add(l); return () => listeners.delete(l); } }; };
  const store = flag(false), core = flag(true), sent = [];
  const stop = installStoreThemeSync(store, core, on => { sent.push(on); return Promise.resolve(); });
  assert.deepEqual(sent, [false], "told at startup");
  store.set(true); store.set(true);
  core.set(false); core.set(true);
  assert.deepEqual(sent, [false, true, false, true]);
  assert.equal(storeThemeWanted(flag(true), flag(false)), false);
  stop(); store.set(false);
  assert.equal(sent.length, 4, "no calls after stop");
});

test("the Store theme switch: off by default, in Look under the Core UI switches", () => {
  const setting = source("coreUiSetting.ts");
  assert.match(setting, /STORE_THEME_SETTING_KEY = "core\.ui\.storeTheme"/);
  assert.match(setting, /storeThemeSetting: CoreUiSetting = createFlagSetting\(STORE_THEME_SETTING_KEY/, "a flag: on only when \"1\"");
  assert.match(source("ControlCenter.tsx"), /<SettingToggle setting=\{storeThemeSetting\} label=\{text\.storeTheme\} hint=\{text\.storeThemeHint\} \/>/);
  assert.match(source("coreQamLocale.ts"), /storeTheme: "Store theme"/);
  assert.match(source("index.tsx"), /installStoreThemeSync\(storeThemeSetting, coreUiSetting, on => controlCall<\[boolean\], unknown>\("store_theme_set", on\)\)/);
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def store_theme_set\(self, enabled=False\):/);
  assert.match(main, /async def store_theme_state\(self\):/);
});

// 3.3.17 (N3, snapshots 113823 / 113831): the guard, its style and attribute all in place, yet v7's menu and capsules,
// the app page's tags and its purchase rows kept Valve's navy and blue (hashed or Big Picture-only classes the v1 rules
// never name). The guard's palette reader marks them from their computed colours.
function element(tag, className = "", css = {}, children = [], attrs = {}) {
  const map = new Map(Object.entries(attrs));
  const node = { tagName: tag, className, css, children,
    getAttribute: k => map.has(k) ? map.get(k) : null, hasAttribute: k => map.has(k), setAttribute: (k, v) => map.set(k, String(v)),
    removeAttribute: k => map.delete(k), attrs: map };
  return node;
}
function paletteRun(url, body) {
  const attrs = new Map(), head = { children: [], get lastElementChild() { return this.children.at(-1) ?? null; },
    appendChild(node) { this.children = this.children.filter(child => child !== node); this.children.push(node); node.parentNode = this; } };
  const view = { getComputedStyle: node => ({ backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", color: "rgb(255, 255, 255)", width: "100px", height: "40px",
    borderTopLeftRadius: "0px", position: "static", borderBottomWidth: "0px", borderBottomColor: "rgb(0, 0, 0)", ...node.css }) };
  const document = { readyState: "complete", head, body, defaultView: view,
    documentElement: { classList: { contains: name => name === "GamepadMode" }, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k) },
    getElementById: id => head.children.find(child => child.id === id) ?? null,
    createElement: () => ({ id: "", textContent: "", remove() { head.children = head.children.filter(child => child !== this); } }), addEventListener() {} };
  const u = new URL(url);
  const window = { location: { href: url, protocol: u.protocol, hostname: u.hostname, port: u.port, pathname: u.pathname, username: "", password: "" },
    addEventListener() {}, setInterval() {} };
  window.top = window;
  vm.runInNewContext(GUARD, { window, document });
  return window.__coreStoreTheme;
}

test("the store's palette reader marks Valve's navy and blue, never purchase buttons, dropdowns, dialogs or art", { skip: !GUARD && "no Python" }, () => {
  const menu = element("DIV", "uBWgOceIu6c-", { backgroundColor: "rgb(23, 36, 52)" });
  const capsuleInfo = element("DIV", "_2Hxbz8iKbWmbn0KQbRUzR9", { backgroundColor: "rgb(21, 37, 53)" });
  const tag = element("A", "app_tag", { backgroundColor: "rgba(103, 193, 245, 0.2)", color: "rgb(103, 193, 245)" });
  const link = element("A", "", { color: "rgb(102, 192, 244)" });
  const addToCart = element("A", "btn_addtocart btn_green_steamui", { backgroundColor: "rgb(26, 70, 160)" });
  const dropdown = element("DIV", "game_area_purchase_game_dropdown_selection", { backgroundColor: "rgb(23, 36, 52)" });
  const purchaseRow = element("DIV", "", { backgroundColor: "rgb(31, 51, 72)" }, [addToCart, dropdown]);
  const purchase = element("DIV", "game_area_purchase_game", { backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "linear-gradient(-60deg, rgba(226, 244, 255, 0.3) 5%, rgba(84, 107, 115, 0.3) 95%)" }, [purchaseRow]);
  const modalInner = element("DIV", "", { backgroundColor: "rgb(23, 36, 52)" });
  const modal = element("DIV", "FullModalOverlay", {}, [modalInner]);
  const dialogInner = element("DIV", "", { backgroundColor: "rgb(23, 36, 52)" });
  const dialog = element("DIV", "", {}, [dialogInner], { role: "dialog" });
  const art = element("DIV", "capsule_art", { backgroundColor: "rgb(23, 36, 52)", backgroundImage: "url(\"https://x/y.jpg\")" });
  const fade = element("DIV", "fade", { backgroundImage: "linear-gradient(rgba(0, 0, 0, 0) 0%, rgb(23, 36, 52) 100%)" });
  const greenButton = element("DIV", "", { backgroundColor: "rgb(91, 163, 30)" });
  const body = element("BODY", "v7", {}, [menu, capsuleInfo, tag, link, purchase, modal, dialog, art, fade, greenButton]);
  const theme = paletteRun("https://store.steampowered.com/app/2400430/Capcom/", body);
  const pal = node => node.attrs.get("data-core-store-pal") ?? null;
  assert.equal(pal(menu), "panel", "v7's navy menu");
  assert.equal(pal(capsuleInfo), "panel", "v7's capsule panel");
  assert.equal(pal(tag), "raised", "a translucent blue tag");
  assert.equal(link.attrs.get("data-core-store-ink"), "steel", "blue text");
  assert.equal(pal(purchase), "panel", "the purchase box's blue gradient");
  assert.equal(pal(purchaseRow), "panel");
  assert.equal(purchase.attrs.has("data-core-store-lift") || purchaseRow.attrs.has("data-core-store-lift"), false, "nothing lifts inside a purchase box");
  assert.equal(menu.attrs.has("data-core-store-lift"), true);
  for (const [name, node] of Object.entries({ addToCart, dropdown, modalInner, dialogInner }))
    assert.equal(node.attrs.size, 0, `${name} is never read`);
  assert.equal(pal(art), null, "art backgrounds stay");
  assert.equal(pal(fade), null, "a fade over art stays");
  assert.equal(pal(greenButton), null, "Valve's green stays");
  assert.ok(theme.state().marks >= 5);
});

test("the palette reader does nothing on a refused page, and its CSS paints only marks under the gate", { skip: !GUARD && "no Python" }, () => {
  const inner = element("DIV", "", { backgroundColor: "rgb(23, 36, 52)" });
  const theme = paletteRun("https://store.steampowered.com/cart/", element("BODY", "", {}, [inner]));
  assert.equal(theme, undefined);
  assert.equal(inner.attrs.size, 0);
  assert.match(GUARD, /\[data-core-store-pal=\\"panel\\"\]\{background-color:#1A1D21/);
  assert.match(GUARD, /\[data-core-store-lift\]\.gpfocus\{background-color:#2A2F36 !important;color:#FFFFFF !important;transform:translateY\(-6px\);box-shadow:inset 0 -3px 0 #D7263D/);
});
