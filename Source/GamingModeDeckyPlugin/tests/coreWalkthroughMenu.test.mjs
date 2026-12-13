import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.17: "Walkthrough on YouTube" in Steam's in-game menu (docs/eternal/CORE-UI.md, "Walkthrough in the
// in-game menu"): the row only while a game runs, under the game's own row; its navigation read in each Steam window
// (Big Picture's and the game overlay's), the search opened and the window stepped back. Fake data only.

const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source(file), { compilerOptions }).outputText, { exports, require: () => ({}), URL, Symbol, setTimeout, Number, String });
  return exports;
}
const walk = load("coreWalkthroughMenu.ts");
const entries = load("coreMenuEntries.ts");

test("the row exists only while a game runs, under the game's row (Steam keys it by the app id)", () => {
  const mix = { plugins: [] };
  assert.deepEqual([...entries.coreSteamMenuEntries(mix, false).map(entry => entry.id)], [], "no game: no row");
  const list = entries.coreSteamMenuEntries(mix, true, { appId: 2161700, label: "Walkthrough on YouTube" });
  assert.deepEqual([...list.map(entry => entry.id)], ["core-walkthrough-2161700", "core-hide-friends"]);
  const row = list[0];
  assert.equal(row.route, entries.WALKTHROUGH_MENU_ROUTE);
  assert.equal(row.label, "Walkthrough on YouTube");
  assert.equal(row.after({ key: "2161700" }), true, "the running game's row (snapshot 001454: key 2161700)");
  assert.equal(row.after({ key: "home" }), false);
  assert.equal(entries.walkthroughMenuEntry({ appId: 0, label: "x" }), undefined);
  assert.equal(entries.walkthroughMenuEntry({ appId: 5, label: " " }), undefined);
  // Another game: another id, so the menu re-registers it under the new game's row.
  assert.notEqual(entries.walkthroughMenuEntry({ appId: 7, label: "W" }).id, row.id);
});

test("the registry puts an anchored entry right after its native item; no match, no row", () => {
  const registry = source("steamMenuRegistry.ts");
  assert.match(registry, /anchored = entries\.filter\(entry => typeof entry\.after === "function"\)/);
  assert.match(registry, /if \(at >= 0\) clean\.splice\(at \+ 1, 0, element\(entry\)\);/);
  assert.match(registry, /const IMPLEMENTATION = 6;/, "the shared contract is unchanged (copies without `after` draw it at the position)");
});

test("only the row's route is read; a push opens the search then steps back, a replace only opens it", () => {
  assert.equal(walk.isWalkthroughUrl("/routes/core/walkthrough"), true);
  assert.equal(walk.isWalkthroughUrl("/core/walkthrough/"), true);
  assert.equal(walk.isWalkthroughUrl("https://steamloopback.host/routes/core/walkthrough"), true);
  for (const url of ["/routes/library/home", "/core/walkthroughs", "/routes/core", undefined, null, ""]) assert.equal(walk.isWalkthroughUrl(url), false, String(url));
  const calls = [];
  const history = { pushState: (...args) => calls.push(["push", args[2]]), replaceState: (...args) => calls.push(["replace", args[2]]), back: () => calls.push(["back"]) };
  const view = { history };
  let opened = 0;
  const later = [];
  const stop = walk.watchWalkthroughHistory(view, () => { opened++; }, run => later.push(run));
  assert.equal(walk.watchWalkthroughHistory(view, () => {}), undefined, "once per window");
  history.pushState({}, "", "/routes/library/home");
  assert.equal(later.length, 0, "Steam's own navigation untouched");
  history.pushState({}, "", "/routes/core/walkthrough");
  assert.deepEqual(calls.at(-1), ["push", "/routes/core/walkthrough"], "Steam's router sees the navigation first");
  later.shift()();
  assert.equal(opened, 1);
  assert.deepEqual(calls.at(-1), ["back"], "back to where the menu was");
  history.replaceState({}, "", "/routes/core/walkthrough");
  later.shift()();
  assert.equal(opened, 2); assert.deepEqual(calls.at(-1), ["replace", "/routes/core/walkthrough"], "a replace has nothing to step back to");
  stop();
  history.pushState({}, "", "/routes/core/walkthrough");
  assert.equal(later.length, 0, "undone");
});

test("the game's name: Steam's display name; a shortcut's platform suffix dropped", () => {
  const host = { SteamUIStore: { MainRunningAppID: 2161700 }, appStore: { GetAppOverviewByAppID: id => id === 2161700 ? { display_name: "Persona 3 Reload" } : null } };
  assert.deepEqual({ ...walk.runningGame(host) }, { appId: 2161700, name: "Persona 3 Reload" });
  assert.equal(walk.runningGame({ SteamUIStore: { MainRunningAppID: 0 } }), undefined, "no game, nothing");
  assert.equal(walk.walkthroughGameName("Persona 4 (PS2)"), "Persona 4");
  assert.equal(walk.walkthroughGameName("Metroid Fusion [GBA]"), "Metroid Fusion");
  assert.equal(walk.walkthroughGameName("Halo 2 - Xbox"), "Halo 2");
  assert.equal(walk.walkthroughGameName("Spider-Man - Miles Morales"), "Spider-Man - Miles Morales", "a subtitle is not a platform");
  assert.equal(walk.walkthroughGameName("(PS2)"), "(PS2)", "never empty");
  const guides = source("coreGuides.tsx");
  assert.match(guides, /return game\.appId >= 0x80000000 \? walkthroughGameName\(game\.name\) : game\.name;/, "only shortcuts lose a suffix");
  // 3.5.1 (BF2): from a game overlay's window the page goes through Core's web hand-off (core3501-ingame.test.mjs).
  assert.match(guides, /const name = walkthroughSearchName\(runningGame\(host\)\);\s*if \(!name\) return false;/, "nothing outside a game");
});

test("wired: the label in every language Core ships, the row from the portal's refresh, the watch from index", () => {
  const portal = source("coreSteamMenu.tsx");
  // 3.4.22 (Z31): no navigation-column Walkthrough (it lives in the game's column only).
  assert.match(portal, /syncCoreSteamMenu\(menu,coreSteamMenuEntries\(state,coreUi\),register\);/);
  assert.doesNotMatch(portal, /coreSteamMenuEntries\(state,coreUi,game/);
  assert.match(source("index.tsx"), /installWalkthroughMenu\(\(\) => steamUiDocuments\(window, \(DFL as any\)\.Router, popups\), window\)/);
  const words = source("coreGuides.tsx");
  for (const lang of ["en", "it", "es", "fr", "de", "pt", "ru", "uk", "zh", "ja", "ko", "hi"]) assert.match(words, new RegExp(`\\b${lang}: "`), lang);
});
