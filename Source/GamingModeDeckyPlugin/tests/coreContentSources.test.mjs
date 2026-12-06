import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core: the Plugin Store catalog and "On this day" are served from the fork. Every URL comes from
// Source/Shared/CoreContentSources.json, the file the app embeds and the backend mirrors.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sharedPath = join(root, "../Shared/CoreContentSources.json");
const shared = JSON.parse(readFileSync(sharedPath, "utf8"));
const warnings = [];
const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file);
  const exports = {};
  modules.set(file, exports);
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(compiled, {
    exports, URL, Set, Map, Date, Number, JSON, Intl, Promise, Error, String, AbortController,
    console: { warn: (message) => warnings.push(message), log() {}, error() {} },
    window: { setTimeout, clearTimeout, localStorage: undefined },
    require: (specifier) => {
      const path = resolve(dirname(file), specifier);
      if (/\.(png|jpg)$/.test(path)) return path;
      if (path.endsWith(".json")) return JSON.parse(readFileSync(path, "utf8"));
      return load(path + ".ts");
    },
  });
  return exports;
}
const sources = load(join(root, "src/coreContentSources.ts"));
const data = load(join(root, "src/pluginStoreData.ts"));

test("catalog and On this day URLs are built from the shared file, fork first", () => {
  const urls = sources.CONTENT_URLS;
  assert.equal(urls.pluginCatalog, `https://raw.githubusercontent.com/M2ljay/Eternal-Core/${shared.fork.ref}/catalog/plugins.json`);
  assert.equal(urls.upstreamPluginCatalog, "https://raw.githubusercontent.com/LoZazaMastro/Playhub/main/catalog/plugins.json");
  assert.equal(urls.onThisDay, `https://raw.githubusercontent.com/M2ljay/Eternal-Core/${shared.fork.ref}/catalog/on-this-day.json`);
  assert.equal(urls.onThisDayImageBase,
    `https://raw.githubusercontent.com/M2ljay/Eternal-Core/${shared.onThisDayImages.commit}/assets/on-this-day/v1/`);
  assert.match(shared.onThisDayImages.commit, /^[0-9a-f]{40}$/, "photos stay pinned to an immutable commit");
  assert.notEqual(shared.fork.ref, shared.onThisDayImages.commit);
});

test("a malformed shared file is refused", () => {
  const broken = [
    (s) => { s.host = "https://evil.example/"; },
    (s) => { s.fork.repository = "M2ljay"; },
    (s) => { s.fork.ref = "a/b"; },
    (s) => { s.upstream = null; },
    (s) => { s.pluginCatalog = "../plugins.json"; },
    (s) => { s.pluginCatalog = "catalog/../plugins.json"; },
    (s) => { s.onThisDayImages.commit = "main"; },
    (s) => { s.onThisDayImages.path = "assets/on-this-day/v1"; },
    (s) => { s.schemaVersion = 2; },
  ];
  for (const mutate of broken) {
    const copy = structuredClone(shared);
    mutate(copy);
    assert.throws(() => sources.contentUrls(copy), /Invalid Core content sources/);
  }
});

test("the backend's copies of the shared file are byte-identical", () => {
  const bytes = readFileSync(sharedPath);
  assert.deepEqual(readFileSync(join(root, "quick_settings/content_sources.json")), bytes);
  assert.deepEqual(readFileSync(join(root, "../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/content_sources.json")), bytes);
});

test("every bundled photo URL is on the fork's pinned commit", () => {
  const text = readFileSync(join(root, "src/historyImages.ts"), "utf8");
  const urls = new Set(text.match(/https:\/\/[^"]+?\/assets\/on-this-day\/v1\//g));
  assert.deepEqual([...urls], [sources.CONTENT_URLS.onThisDayImageBase]);
  assert.ok(!text.includes("LoZazaMastro"));
});

test("the fork's catalog and feed name no upstream-hosted content", () => {
  for (const file of ["../../catalog/plugins.json", "../../catalog/on-this-day.json"]) {
    assert.ok(!readFileSync(join(root, file), "utf8").includes("raw.githubusercontent.com/LoZazaMastro/Playhub/"), file);
  }
});

test("the store reads the fork's catalog and asks upstream only when the fork's copy is missing", async () => {
  const urls = sources.CONTENT_URLS;
  const asked = [];
  assert.equal(await data.fetchCatalogText(async (url) => { asked.push(url); return "fork"; }), "fork");
  assert.deepEqual(asked, [urls.pluginCatalog]);

  asked.length = 0;
  warnings.length = 0;
  const missing = async (url) => {
    asked.push(url);
    if (url === urls.pluginCatalog) throw new Error("HTTP 404");
    return "upstream";
  };
  assert.equal(await data.fetchCatalogText(missing), "upstream");
  assert.equal(await data.fetchCatalogText(missing), "upstream");
  assert.deepEqual(asked, [urls.pluginCatalog, urls.upstreamPluginCatalog, urls.pluginCatalog, urls.upstreamPluginCatalog]);
  assert.equal(warnings.length, 1, "the fallback is noted once");

  asked.length = 0;
  await assert.rejects(data.fetchCatalogText(async (url) => { asked.push(url); throw new Error("HTTP 500"); }), /HTTP 500/);
  assert.deepEqual(asked, [urls.pluginCatalog], "only a missing fork copy falls back");
});
