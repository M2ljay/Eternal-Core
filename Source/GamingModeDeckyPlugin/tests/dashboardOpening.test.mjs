// Eternal Core 3.4.17 (QUEUE-3.4.15 G8): the Dashboard shortcut (Ctrl + Alt + P) opens Task manager, a page of Steam
// Settings > Core. Steam comes to the front first (the focus helper), then Settings opens at the page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/index.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("index.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const opening = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "openTaskManager");
assert.ok(opening);
const compiled = ts.transpileModule(opening.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

async function run(enabled = true) {
  const calls = [];
  const context = {
    logToAgent: () => {}, readEnvironment: async () => ({ enabled }), currentLocale: "en",
    optionalAgentCopy: () => ({ AgentRequired: "agent" }), toaster: { toast: () => calls.push("toast") },
    requestDashboardSteamFocus: async () => calls.push("os-focus"),
    EWindowBringToFront_AndForceOS: 1,
    Navigation: { CloseSideMenus: () => calls.push("close-menus") },
    openSettingsLink: (page) => { calls.push(`settings:${page}`); return true; },
    // 3.4.26 (AN1): Health opens at its Task manager sub-page.
    requestHealthSubPage: (page) => calls.push(`health:${page}`),
    window: { SteamClient: { Window: { BringToFront: () => calls.push("bring-to-front") } } },
  };
  vm.createContext(context);
  vm.runInContext(compiled, context);
  await context.openTaskManager();
  return calls;
}

test("the shortcut brings Steam forward and opens Settings > Core > Task manager", async () => {
  assert.deepEqual(await run(), ["os-focus", "bring-to-front", "close-menus", "health:tasks", "settings:task-manager"]);
});
test("without the agent the shortcut says so and opens nothing", async () => {
  assert.deepEqual(await run(false), ["toast"]);
});
test("the agent's open request and Quick Access's button both open Task manager; no Dashboard route is drawn", () => {
  assert.match(source, /if \(signal\.open\) \{\r?\n\s+focusRecovery\.cancel\(signal\.focusRecovery\);\r?\n\s+void openTaskManager\("scorciatoia"\);/);
  assert.match(source, /onClick=\{\(\) => \{ void openTaskManager\("Quick Access"\); \}\}/);
  assert.doesNotMatch(source, /DashboardPage|openDashboard\(|prepareDashboardOverlay|markDashboardChrome/);
  assert.match(source, /addRoute\?\.\(DASHBOARD_ROUTE, \(\) => <DashboardRedirect open=\{options => openCoreSettings\(undefined, options\)\} \/>/);
  assert.match(source, /const EWindowBringToFront_AndForceOS = 1;/);
});
