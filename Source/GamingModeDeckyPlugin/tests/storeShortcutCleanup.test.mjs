import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Mark IV (docs/eternal/STEAM-ONLY.md): the Steam shortcuts Core made for store games. Health shows them and, after the
// user confirms, Big Picture removes exactly those still as Core made them; the agent backs up and forgets.
const load = file => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, setTimeout, clearTimeout, Promise });
  return exports;
};
const cleanup = load("storeShortcutCleanup.ts");
const report = load("healthReport.ts");
const ACTION = "store-shortcuts-0a1b2c3d";
const session = "C:\\Users\\vonn\\AppData\\Local\\Programs\\Playhub\\Playhub.GameSession.exe";
const dir = "C:\\Users\\vonn\\AppData\\Local\\Programs\\Playhub";
const shortcut = (appId, title, args) => ({ appId, title, executable: session, arguments: args, startDirectory: dir });

function fakeSteam(apps) {
  const removed = [];
  return {
    removed,
    present: appId => apps.has(appId),
    details: async appId => apps.get(appId) ?? null,
    remove: appId => { removed.push(appId); apps.delete(appId); },
    wait: async () => {},
  };
}

test("only shortcuts Steam still shows exactly as Core made them are removed; gone ones are forgotten too", async () => {
  const listed = [shortcut(3000000001, "Fortnite", "--store-library epic fn"), shortcut(3000000002, "Witcher 3", "--store-library gog 1"),
    shortcut(3000000003, "Halo", "--store-library xbox h"), shortcut(3000000004, "Edited", "--store-library amazon e")];
  const steam = fakeSteam(new Map([
    [3000000001, { unAppID: 3000000001, strShortcutExe: `"${session}"`, strShortcutLaunchOptions: "--store-library epic fn", strShortcutStartDir: `"${dir}\\"` }],
    [3000000002, { unAppID: 3000000002, strShortcutExe: session.toLowerCase(), strShortcutLaunchOptions: "--store-library gog 1", strShortcutStartDir: dir }],
    // Halo: the user removed it from Steam already. Edited: the user changed its launch options since.
    [3000000004, { unAppID: 3000000004, strShortcutExe: session, strShortcutLaunchOptions: "-windowed", strShortcutStartDir: dir }],
  ]));
  const calls = [];
  const outcome = await cleanup.cleanUpStoreShortcuts(ACTION, {
    begin: async id => { calls.push(["begin", id]); return { ok: true, result: "ready", shortcuts: listed }; },
    forget: async (id, gone) => { calls.push(["forget", id, [...gone]]); return { ok: true, result: "partial:3:1", health: { rows: [] } }; },
  }, steam);
  assert.deepEqual(steam.removed, [3000000001, 3000000002]);
  assert.deepEqual(calls, [["begin", ACTION], ["forget", ACTION, [3000000001, 3000000002, 3000000003]]], "backup first, then forget only what is gone");
  assert.equal(outcome.removed, 2);
  assert.deepEqual([...outcome.kept], ["Edited"]);
  assert.equal(outcome.ok, false, "a shortcut left alone is reported");
});

test("nothing is removed when the agent refuses (another list, or no backup)", async () => {
  const steam = fakeSteam(new Map([[1, { unAppID: 1, strShortcutExe: session, strShortcutLaunchOptions: "", strShortcutStartDir: dir }]]));
  let forgot = false;
  const outcome = await cleanup.cleanUpStoreShortcuts(ACTION, { begin: async () => ({ ok: false, result: "changed" }), forget: async () => { forgot = true; return {}; } }, steam);
  assert.equal(outcome.result, "changed");
  assert.deepEqual(steam.removed, []);
  assert.equal(forgot, false);
  const refused = await cleanup.cleanUpStoreShortcuts("plugins-tidy-0a1b2c3d", { begin: async () => { throw new Error("never"); }, forget: async () => ({}) }, steam);
  assert.equal(refused.result, "unknown-action");
});

test("a shortcut Steam keeps showing after the removal is reported, not forgotten", async () => {
  const apps = new Map([[7, { unAppID: 7, strShortcutExe: session, strShortcutLaunchOptions: "--store-library gog 7", strShortcutStartDir: dir }]]);
  const steam = { ...fakeSteam(apps), remove: () => {} };
  let gone;
  const outcome = await cleanup.cleanUpStoreShortcuts(ACTION, { begin: async () => ({ ok: true, shortcuts: [shortcut(7, "Stuck", "--store-library gog 7")] }),
    forget: async (_, list) => { gone = list; return { ok: true, result: "none-removed:0:1" }; } }, steam);
  assert.deepEqual([...gone], []);
  assert.deepEqual([...outcome.kept], ["Stuck"]);
});

test("Health: the row says how many no longer work, lists them and asks before removing", () => {
  const items = [{ title: "Fortnite", store: "epic" }, { title: "Witcher 3", store: "gog" }];
  const [line] = report.healthLines({ attention: 1, rows: [{ id: "store-shortcuts", level: "attention", state: "found", data: { count: 3, items, fix: ACTION } }] }, "en", new Date());
  assert.equal(line.title, "Store shortcuts");
  assert.equal(line.value, "Not working: 3");
  assert.ok(line.details.includes("Fortnite · Epic Games") && line.details.includes("Witcher 3 · GOG"));
  assert.equal(line.actions.length, 1);
  assert.equal(line.actions[0].id, ACTION);
  assert.equal(line.actions[0].confirm.title, "Remove store shortcuts?");
  assert.deepEqual([...line.actions[0].confirm.items], ["Fortnite · Epic Games", "Witcher 3 · GOG", "+1"]);
  const [forged] = report.healthLines({ attention: 1, rows: [{ id: "store-shortcuts", level: "attention", state: "found", data: { count: 1, items, fix: "display-restore" } }] }, "en", new Date());
  assert.equal(forged.actions?.length ?? 0, 0, "only a store-shortcuts token is offered");
  for (const language of report.healthLanguages) {
    const text = report.healthCopy(language);
    for (const key of ["r_storeShortcuts", "scFound", "scWhy", "aStoreShortcuts", "scConfirmTitle", "scConfirm", "scRemove", "scCancel", "scDone", "scKept", "scChanged"])
      assert.ok(typeof text[key] === "string" && text[key].length > 0, `${language} ${key}`);
    assert.ok(text.scFound.includes("{n}") && text.scDone.includes("{n}") && text.scKept.includes("{names}"), language);
  }
});

test("the backend relays only a store-shortcuts token and app ids", () => {
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /_STORE_SHORTCUTS_ACTION = r"store-shortcuts-\[0-9a-f\]\{8\}"/);
  assert.match(main, /async def core_store_shortcuts_begin\(self, action\)/);
  assert.match(main, /async def core_store_shortcuts_forget\(self, action, gone\)/);
  const section = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(section, /STORE_SHORTCUTS_ACTION\.test\(action\.id\)/);
});
