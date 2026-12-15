// Core 3.5.7 (independence; docs/eternal/ARCHITECTURE-NOTES.md "Pinned third-party plugins"): Core's store never
// offers an update over CSS Loader or SteamGridDB, whatever version a catalog names, so an upstream change (or an
// upstream catalog copied into the content branch) cannot replace the build Core was tested with.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const exports = {};
vm.runInNewContext(ts.transpileModule(read("../src/pluginStoreCatalog.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, URL, Set, Map, Date, Number, JSON, Intl });
const catalog = JSON.parse(read("../../../catalog/plugins.json"));
const entries = Array.isArray(catalog) ? catalog : catalog.plugins;
const base = { version: "99.0.0", catalogReleaseUrl: "https://github.com/x/y/releases/download/v99.0.0/y.zip", releaseAssetName: "y.zip", aliases: [], keywords: [] };

test("CSS Loader is pinned: no update offered over the Windows build, under any of its names", () => {
  for (const plugin of [
    { ...base, name: "CSS Loader", installFolder: "SDH-CssLoader", repository: "DeckThemes/SDH-CssLoader" },
    { ...base, name: "CSS Loader — beallio fork", installFolder: "CSS Loader", repository: "beallio/SDH-CssLoader" },
  ]) {
    assert.equal(exports.pinnedThirdPartyPlugin(plugin), "css-loader");
    assert.equal(exports.pluginHasUpdate(plugin, [{ name: "CSS Loader", version: "2.1.5" }]), false);
  }
});

test("SteamGridDB is pinned", () => {
  const plugin = { ...base, name: "SteamGridDB", installFolder: "decky-steamgriddb", repository: "SteamGridDB/decky-steamgriddb" };
  assert.equal(exports.pinnedThirdPartyPlugin(plugin), "steamgriddb");
  assert.equal(exports.pluginHasUpdate(plugin, [{ name: "SteamGridDB", version: "1.0.0" }]), false);
});

test("other plugins still get their updates; the pin matches whole identities only", () => {
  const other = { ...base, name: "TabMaster", installFolder: "TabMaster", repository: "Tormak9970/TabMaster" };
  assert.equal(exports.pinnedThirdPartyPlugin(other), undefined);
  assert.equal(exports.pluginHasUpdate(other, [{ name: "TabMaster", version: "1.0.0" }]), true);
  assert.equal(exports.pinnedThirdPartyPlugin({ ...base, name: "SteamGridDB Helper", installFolder: "sgdb-helper", repository: "a/sgdb-helper" }), undefined);
});

test("the catalog's own CSS Loader and SteamGridDB entries are pinned", () => {
  const pinned = new Set(entries.map((plugin) => exports.pinnedThirdPartyPlugin({ aliases: [], ...plugin })).filter(Boolean));
  assert.ok(pinned.has("css-loader"));
  assert.ok(pinned.has("steamgriddb"));
});

test("Core's setup keeps CSS Loader's bundled Windows build pinned by SHA-256", () => {
  const service = read("../../Playhub/Services/CssLoaderInstallService.cs");
  assert.match(service, /BundledVersion = "2\.1\.5"/);
  assert.match(service, /BundledSha256 = "[0-9a-f]{64}"/);
  assert.match(service, /if \(File\.Exists\(BundledPackage\)\)\s*return new\(BundledVersion/);
});

test("SteamGridDB's web API is reached at a pinned version (v2)", () => {
  const icons = read("../../GamingModeAgent/GamingMode.Services/LaunchIcons.cs");
  assert.match(icons, /ApiBase = "https:\/\/www\.steamgriddb\.com\/api\/v2\/"/);
});
