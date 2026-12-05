import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): wake the PC with any controller. The setting's status line and
// the Health row read the agent's answer; the words are in Core's 12 languages.
const health = loadTs("healthReport.ts");
const source = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const answer = (extra = {}) => ({
  enabled: true, state: "armed", armed: 2, sleep: "s3", running: false,
  paths: [
    { name: "Steam Controller Puck", connection: "receiver", armed: true, programmable: true },
    { name: "Xbox controller", connection: "usb", armed: true, programmable: true },
    { name: "Wireless Controller", connection: "bluetooth", armed: false, programmable: false },
    { name: "bad\u0007", connection: "serial", armed: true },
  ],
  bluetooth: ["Wireless Controller"], lastWake: "Device -USB Composite Device", ...extra,
});

test("the answer is read; anything unknown is dropped", () => {
  const view = health.parseControllerWake(answer());
  assert.equal(view.state, "armed");
  assert.equal(view.paths.length, 3, "a path with an unknown connection is dropped");
  assert.equal(health.parseControllerWake({ state: "format-disk" }), undefined);
  assert.equal(health.parseControllerWake(null), undefined);
  assert.equal(health.parseControllerWake({ ...answer(), fix: "controller-wake-arm", state: "not-armed" }).fix, true);
});

test("the one-line status: armed devices, or the plain reason", () => {
  const line = (extra, locale = "en") => health.controllerWakeLine(health.parseControllerWake(answer(extra)), locale);
  assert.equal(line({}), "On · 2 devices can wake the PC");
  assert.equal(line({ armed: 1 }), "On · 1 device can wake the PC");
  assert.equal(line({ state: "bluetooth-only", armed: 0 }), "Bluetooth controllers can't wake this PC from sleep; a USB receiver can");
  assert.equal(line({ state: "bios", armed: 0 }), "Turn on USB wake in the PC's BIOS");
  assert.equal(line({ state: "off" }), "Off");
  assert.equal(line({}, "it"), "Attivo · 2 dispositivi possono risvegliare il PC");
  assert.equal(health.controllerWakeLine(undefined, "en"), "Checking…");
});

test("details: each way to wake, the Bluetooth note, the BIOS check on S3, the last wake", () => {
  const details = health.controllerWakeDetails(health.parseControllerWake(answer()), "en");
  assert.deepEqual(details, [
    "Steam Controller Puck (receiver): can wake the PC",
    "Xbox controller (USB): can wake the PC",
    "Over Bluetooth (Wireless Controller): this PC's Bluetooth can't wake it. Use the controller's USB receiver or a cable.",
    "If the controller still doesn't wake the PC, check the BIOS once: turn on USB wake (Resume by USB device) and turn off ErP.",
    "Last woke from: Device -USB Composite Device",
  ]);
  const modern = health.controllerWakeDetails(health.parseControllerWake(answer({ sleep: "modern-standby" })), "en");
  assert.ok(!modern.some(line => line.includes("BIOS")), "no BIOS claim on Modern Standby");
});

test("Health draws the row with its title and the agent's fix", () => {
  const lines = health.healthLines({ rows: [
    { id: "controller-wake", level: "attention", state: "not-armed", data: answer({ armed: 1, fix: "controller-wake-arm" }), fix: { action: "controller-wake-arm", label: "Let controllers wake the PC", key: "controller-wake.not-armed" } },
  ] }, "en");
  assert.equal(lines.length, 1);
  assert.equal(lines[0].title, "Controller wake");
  assert.equal(lines[0].value, "Wake is off for a connected controller. Try again.");
  assert.equal(lines[0].fix.action.id, "controller-wake-arm");
  assert.equal(health.healthLines({ rows: [{ id: "controller-wake", level: "attention", state: "not-armed", data: answer({ fix: "controller-wake-arm" }), fix: { action: "controller-wake-arm", label: "Let controllers wake the PC" } }] }, "de")[0].fix.action.label, "Erneut versuchen", "the button in the TV's language");
});

test("every language has every word, and no product name but Core", () => {
  const en = health.controllerWakeWords("en");
  assert.equal(health.controllerWakeLanguages.length, 12);
  for (const language of health.controllerWakeLanguages) {
    const words = health.controllerWakeWords(language);
    for (const key of Object.keys(en)) assert.ok(words[key], `${language}.${key}`);
    assert.ok(!/Playhub|Decky/i.test(Object.values(words).join(" ")), language);
    assert.equal(health.healthCopy(language).r_cwake, words.health);
  }
});

test("wiring: Settings > Controller draws the setting; main.py relays it and the Health fix", () => {
  assert.match(source("src/ControlCenter.tsx"), /<MenuInputToggle [^\n]*\/><ControllerWakeSetting locale=\{locale\} \/>/);
  const setting = source("src/ControllerWakeSetting.tsx");
  for (const name of ["core_controller_wake", "core_controller_wake_set", "core_controller_wake_arm"]) assert.ok(setting.includes(`"${name}"`), name);
  for (const file of ["main.py", "../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"]) {
    const main = source(file);
    assert.ok(main.includes('"/controller/wake"') && main.includes('"/controller/wake?on="') && main.includes('"/controller/wake/arm"'), file);
    assert.ok(/_HEALTH_ACTIONS = \([^)]*"controller-wake-arm"[^)]*\)/.test(main), file);
  }
});
