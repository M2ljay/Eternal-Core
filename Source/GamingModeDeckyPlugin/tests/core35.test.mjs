// Eternal Core 3.5 work after the 3.4.9 TV tour (docs/eternal/brand/README.md "Wordmarks"; tour images 31, 36, 52, 62).
// The wordmark wiring is pinned in coreWordmarks.test.mjs and coreUiPhase2.test.mjs, the Settings merge's icons and
// Controller row in core348dash.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const source = (file) => readFileSync(join(src, file), "utf8");

test("tour 52: the audio card holds the output picker and the volume at Steam's spacing, with nothing growing under the picker", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\]\{display:flex;flex-direction:column;gap:0;padding:2px 12px 6px\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \.qsCardBody\{padding:0!important;gap:0!important;min-height:0!important\}/);
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \.qsDropdownField \[class\*="FieldChildren"\]\{flex:0 0 auto!important;min-height:0!important;height:auto!important/,
    "the cards' FieldChildren flex does not stretch the picker");
  assert.match(center, /\.ph-quick-card\[data-core-quick="audio"\] \.qsDropdownField \[class\*="FieldDescription"\]\{display:none!important\}/);
  // The audio rule comes after the general card rules, so it wins at equal or higher specificity.
  assert.ok(center.indexOf('.ph-quick-card[data-core-quick="audio"]{') > center.indexOf('.ph-quick-card [class*="FieldChildren"]{flex:1 1 auto'));
});

test("tour 31: a Core page in Steam Settings is one surface (no card around the settings pane's own card)", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /return <section className="core-settings-core" data-core-settings-merged=\{category\}>/);
  assert.match(merge, /\.core-settings-core\{min-width:0\}/);
  assert.doesNotMatch(merge, /className="core-settings-card" data-core-settings-merged/, "Core's part has no card of its own");
  assert.match(merge, /className="core-settings-card core-settings-steam"/, "Steam's own fields keep their card");
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-controls-page \.ph-settings-card \.ph-sound-group\{background:transparent;padding:4px 0 0;border-radius:0\}/, "Voice's input group is a heading on the card");
  assert.match(center, /export const SETTINGS_IN_CARD: readonly string\[\] = \[[^\]]*"voice"/);
});

test("tour 62: Core's update card shows one line after an update, not 'up to date' and 'updated to' together", () => {
  const updates = loadTs("coreUpdates.ts");
  const done = { current: "3.4.9", available: false, version: "", result: { ok: true, version: "3.4.9" } };
  const status = updates.coreStatus(done);
  assert.equal(status.key, "updated");
  assert.equal(updates.upToDateFolded(done, false, status), true, "only 'Core updated to 3.4.9.'");
  assert.equal(updates.upToDateFolded({ ...done, result: { ok: true, version: "3.4.8", rollback: true } }, false, updates.coreStatus({ ...done, result: { ok: true, version: "3.4.8", rollback: true } })), true, "and after going back");
  assert.equal(updates.upToDateFolded(done, true, status), false, "while checking, the checking line shows");
  const newer = { ...done, available: true, version: "3.5.0" };
  assert.equal(updates.upToDateFolded(newer, false, updates.coreStatus(newer)), false, "a newer version waiting keeps its line");
  const failed = { current: "3.4.9", available: false, result: { ok: false, version: "3.5.0", error: "damaged" } };
  assert.equal(updates.upToDateFolded(failed, false, updates.coreStatus(failed)), false, "a problem keeps the up-to-date line");
  assert.equal(updates.upToDateFolded({ current: "3.4.9", available: false }, false, undefined), false, "no result: 'Core is up to date.'");
  const panel = source("CoreUpdatesPanel.tsx");
  assert.match(panel, /\{upToDateFolded\(core, checking, status\) \? null : <div className="core-updates-line" role="status">/);
});
