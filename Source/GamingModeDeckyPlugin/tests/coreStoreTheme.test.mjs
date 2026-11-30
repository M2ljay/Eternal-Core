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
