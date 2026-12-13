// Eternal Core 3.5.2 (speed): a rough, repeatable load-cost estimate off the TV. Evaluates a built dist/index.js in a jsdom
// window with stub Decky globals and prints, as JSON, (a) how long the module took to evaluate (parse, compile, top-level
// code) and (b) definePlugin's factory, then the deferred start's numbers (coreLoadCost.ts). Estimates only: there is no
// Steam here, so hooks that look for Steam's objects return early. The TV's own numbers are the UI Tour's "Load cost" line.
//
// Usage (in Source/GamingModeDeckyPlugin, after `npx rollup -c`): node tools/measure-load-cost.mjs [bundle] [node_modules]
// Env: STEPS=1 lists each eager hook's time; WAIT=<ms> waits for the deferred start before the last line (default 2500).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const bundle = resolve(process.argv[2] ?? 'dist/index.js'), nm = resolve(process.argv[3] ?? 'node_modules');
const req = createRequire(nm + '/x.js');
const { JSDOM } = req('jsdom');
const React = req('react'); const JSX = req('react/jsx-runtime'); const RD = req('react-dom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:1337/', pretendToBeVisual: true });
const w = dom.window;
const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub(), apply: () => undefined, construct: () => ({}) });
let factory;
w.DeckyPluginLoader = new Proxy({}, { get: () => stub() });
w.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit = { connect: (v) => ({ _version: v, call: async () => undefined, callable: () => async () => undefined, addEventListener() {}, removeEventListener() {}, routerHook: { addRoute() {}, removeRoute() {}, addPatch() {}, removePatch() {} }, toaster: { toast() {} }, definePlugin: f => f, fetchNoCors: async () => ({ ok: false }), executeInTab: async () => undefined, injectCssIntoTab: async () => '', removeCssFromTab: async () => undefined, openFilePicker: async () => undefined, useQuickAccessVisible: () => true, getExternalResourceURL: u => u }) };
w.DeckyBackend = { call: async () => undefined, addEventListener() {}, removeEventListener() {} };
for (const [k, v] of Object.entries({ window: w, document: w.document, navigator: w.navigator, localStorage: w.localStorage, HTMLElement: w.HTMLElement, Node: w.Node, MutationObserver: w.MutationObserver, getComputedStyle: w.getComputedStyle, requestAnimationFrame: cb => setTimeout(cb, 16), cancelAnimationFrame: clearTimeout })) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
globalThis.SP_REACT = React; globalThis.SP_JSX = JSX; globalThis.SP_REACTDOM = RD;
globalThis.DFL = new Proxy({ findModuleChild: () => undefined, findModule: () => undefined, findModuleExport: () => undefined, staticClasses: {}, Router: {}, Navigation: {} }, { get: (t, k) => k in t ? t[k] : stub() });
w.SP_REACT = React; w.DFL = globalThis.DFL;
const t0 = performance.now();
const mod = await import(pathToFileURL(bundle).href + '?r=' + Math.random());
const t1 = performance.now();
let plugin, t2 = t1;
try { plugin = mod.default?.(); t2 = performance.now(); } catch (e) { t2 = performance.now(); console.error('factory threw', String(e).slice(0, 200)); }
const typeOf = typeof mod.default;
const lc = globalThis[Symbol.for('core.load.cost')];
if (process.env.STEPS) console.log(Object.entries(lc?.steps ?? {}).sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k,v])=>k+' '+v.toFixed(1)).join('\n'));
console.log(JSON.stringify({ evalMs: Math.round(t1 - t0), factoryMs: Math.round(t2 - t1), defaultType: typeOf, name: plugin?.name }));
setTimeout(() => { const lc2 = globalThis[Symbol.for('core.load.cost')]; console.log(JSON.stringify({ deferred: Object.keys(lc2?.deferred ?? {}).length, deferredMs: Math.round(Object.values(lc2?.deferred ?? {}).reduce((a,b)=>a+b,0)), settled: lc2?.settledAt !== undefined ? Math.round(lc2.settledAt - lc2.loadAt) : null })); process.exit(0); }, +(process.env.WAIT ?? 2500));
