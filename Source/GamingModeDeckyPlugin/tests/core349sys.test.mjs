import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.9 (docs/eternal/WINDOWS-UPDATES.md, "3.4.9"): N4, AMD's Install "just flashed": the refusal was drawn
// at the top of the Windows and drivers card, out of view. It is now drawn in the row that was pressed, with Restart now
// there when the answer is restart-pending.
const wu = loadTs("windowsUpdates.ts");
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const AMD = "0b5e8f3c-1a2b-4c3d-8e9f-0a1b2c3d4e5f", WIN = "1c6f9a4d-2b3c-4d5e-9fa0-1b2c3d4e5f60";
const state = (job = { stage: "idle", progress: 0 }) => wu.parseWindowsUpdates({
  access: "helper", items: [
    { id: WIN, kind: "windows", category: "security", title: "Cumulative Update", installable: true, inAll: true },
    { id: AMD, kind: "graphics", category: "graphics", title: "AMD Software: Adrenalin Edition 26.11.1", installable: true, source: "amd" },
  ], job, restartNeeded: true,
});

test("N4. A refused Install belongs to its row, with Restart now when Windows waits for a restart", () => {
  const refused = wu.rowRefusal(state(), { id: AMD, code: "restart-pending" }, "en");
  assert.deepEqual({ ...refused }, { id: AMD, text: "Restart first, then install the graphics driver.", restart: true });
  const other = wu.rowRefusal(state(), { id: WIN, code: "offline" }, "it");
  assert.equal(other.id, WIN);
  assert.equal(other.restart, false);
  assert.equal(other.text, wu.errorLine("offline", "it"));
  assert.equal(wu.rowRefusal(state(), { id: "all", code: "offline" }, "en"), undefined, "Install all's answer stays at the top");
  assert.equal(wu.rowRefusal(state(), { id: "2d7a0b5e-3c4d-4e5f-a0b1-2c3d4e5f6071", code: "changed" }, "en"), undefined, "a row that is gone: at the top");
  assert.equal(wu.rowRefusal(state(), undefined, "en"), undefined);
});

test("N4. The helper's own refusal of AMD Software is shown in AMD's row", () => {
  const failed = wu.rowRefusal(state({ stage: "failed", progress: 0, error: "restart-pending", step: "install-amd", kind: "graphicsdriver" }), undefined, "en");
  assert.equal(failed.id, AMD);
  assert.equal(failed.restart, true);
  assert.equal(wu.rowRefusal(state({ stage: "failed", progress: 0, error: "offline", step: "install" }), undefined, "en"), undefined, "other jobs' failures stay at the top");
});

test("N4. The section draws the row's line beside its button, keeps the Restart offer, and never a disabled button", () => {
  const page = source("WindowsUpdatesSection.tsx");
  assert.match(page, /const refusal = rowRefusal\(state, line\?\.at \? \{ id: line\.at, code: line\.code \} : undefined, locale\);/);
  assert.match(page, /at: selection === "all" \? undefined : selection, code: String\(value\?\.result \?\? ""\)/, "the pressed row is remembered with the answer");
  const row = page.slice(page.indexOf("const row = (item: WuItemView) =>"), page.indexOf("return (\n    <Focusable className=\"core-wu\""));
  assert.ok(row.indexOf('className="core-wu-refusal" role="status"') > 0, "the line is in the row");
  const install = row.indexOf("{text.install}</DialogButton>"), restart = row.indexOf("void restart(\"now\"), \"core-primary\")}>{text.restartNow}"), retry = row.indexOf("{text.tryAgain}</DialogButton>");
  assert.ok(install > 0 && restart > install && retry > restart, "Restart now and Try again sit right after the row's Install button");
  assert.match(page, /\{state\.restartNeeded && !working && \(/, "the card's own Restart offer stays");
  assert.match(page, /const lineAtTop = line && !\(refusal && line\.at === refusal\.id\) \? line : undefined;/, "the same sentence is not repeated at the top");
  assert.doesNotMatch(page, /<DialogButton[^>]*\bdisabled=/);
});
