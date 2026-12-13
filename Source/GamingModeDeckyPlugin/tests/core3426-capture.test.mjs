// Eternal Core 3.4.26 (AR1, agent m4/3426-capture): Core's screenshot outside games (src/coreCapture3426.ts). Steam
// button + R1 with no game running asks the backend (main.py core_screenshot -> the agent); in a game Core does nothing
// (Steam's own chord). Source regexes normalise CRLF first (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(join(here, "..", path), "utf8").replace(/\r\n/g, "\n");
const capture = loadTs("coreCapture3426.ts", {}, new Map());
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const GUIDE = 1 << 13, R1 = 1 << 2, A = 1 << 7;

function rig({ running = 0, answer = { ok: true, toast: "shown", name: "Core 2026-12-09 00-14-05.png" }, sounds = true, quiet = false } = {}) {
  let handler, unregistered = false, clock = 10000;
  const state = { running, takes: 0, feedback: [] };
  const stop = capture.installCoreCapture({
    input: () => ({ RegisterForControllerStateChanges: fn => { handler = fn; return { unregister: () => { unregistered = true; } }; } }),
    runningAppId: () => state.running,
    take: async () => { state.takes++; return answer; },
    feedback: result => state.feedback.push(result),
    sound: () => ({ sounds, quiet }),
    now: () => clock,
  });
  const send = (buttons, index = 0) => handler([{ unControllerIndex: index, ulButtons: buttons, ulUpperButtons: 0 }]);
  return { state, send, stop, advance: ms => { clock += ms; }, unregistered: () => unregistered };
}

test("the chord is Steam button held, then R1 pressed", () => {
  assert.equal(capture.captureChordEdge(GUIDE, GUIDE | R1), true, "hold Steam, press R1");
  assert.equal(capture.captureChordEdge(0, GUIDE | R1), true, "both in one packet");
  assert.equal(capture.captureChordEdge(GUIDE | R1, GUIDE | R1), false, "held is not a new press");
  assert.equal(capture.captureChordEdge(R1, GUIDE | R1), false, "Steam pressed while R1 is held is not the chord");
  assert.equal(capture.captureChordEdge(0, R1), false, "R1 alone is R1");
  assert.equal(capture.captureChordEdge(0, GUIDE | A), false, "Steam + A is something else");
  assert.equal(capture.CAPTURE_BITS.GUIDE, GUIDE);
  assert.equal(capture.CAPTURE_BITS.R1, R1, "the same bits as Jarvis's combos (jarvisCombos.ts)");
  assert.match(read("src/jarvisCombos.ts"), /R1: \[false, 2\]/);
});

test("outside games the chord takes one screenshot, with feedback", async () => {
  const r = rig();
  r.send(GUIDE); r.send(GUIDE | R1);
  await tick(); await tick();
  assert.equal(r.state.takes, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(r.state.feedback)), [{ shutter: true, toast: "saved-by-core" }]);
  r.send(GUIDE | R1); await tick();
  assert.equal(r.state.takes, 1, "holding the chord takes no second shot");
  r.send(GUIDE); r.advance(200); r.send(GUIDE | R1); await tick();
  assert.equal(r.state.takes, 1, "a bounce inside the gap takes none");
  r.send(GUIDE); r.advance(2000); r.send(GUIDE | R1); await tick(); await tick();
  assert.equal(r.state.takes, 2, "a fresh press later takes the next");
  r.stop();
  assert.equal(r.unregistered(), true);
});

test("inside a game Core does nothing (Steam's own screenshot)", async () => {
  const r = rig({ running: 1245620 });
  r.send(GUIDE); r.send(GUIDE | R1);
  await tick();
  assert.equal(r.state.takes, 0, "no capture");
  assert.equal(r.state.feedback.length, 0, "no toast, no sound");
  r.state.running = 0; r.send(GUIDE); r.advance(2000); r.send(GUIDE | R1); await tick(); await tick();
  assert.equal(r.state.takes, 1, "back in Big Picture after the game, the chord is Core's again");
  assert.equal(capture.captureDecision({ edge: true, runningAppId: 2147483650, busy: false, now: 0, lastAt: undefined }), "game", "a non-Steam shortcut counts as a game");
});

test("each controller has its own chord state", async () => {
  const r = rig();
  r.send(GUIDE | R1, 1); r.send(GUIDE | R1, 0);
  await tick(); await tick();
  assert.equal(r.state.takes, 1, "two pads pressing at once still take one (one in flight)");
});

test("feedback: sounds and toasts follow the answer and Core's settings", () => {
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(capture.captureFeedback({ ok: true, toast: "shown" }, { sounds: false, quiet: false })), { shutter: false, toast: "saved-by-core" }, "Core's sounds off, silent");
  assert.deepEqual(plain(capture.captureFeedback({ ok: true, toast: "hidden" }, { sounds: true, quiet: true })), { shutter: false, toast: "saved-by-core" }, "Do Not Disturb, silent; a hidden kind shows nothing more");
  assert.deepEqual(plain(capture.captureFeedback({ ok: true, toast: "inactive", thumb: "/9j/4AAQSkZJRgABAQAAAQABAAD" }, { sounds: true, quiet: false })),
    { shutter: true, toast: "steam-saved", thumb: "/9j/4AAQSkZJRgABAQAAAQABAAD" }, "Core not drawing toasts: Steam's toast with the picture");
  assert.equal(capture.captureFeedback({ ok: true, toast: "inactive", thumb: "<svg onload=x>" }, { sounds: true, quiet: false }).thumb, undefined, "only base64 reaches the image");
  assert.deepEqual(plain(capture.captureFeedback({ ok: false, reason: "gameRunning" }, { sounds: true, quiet: false })), { shutter: false, toast: "none" }, "a game started: nothing");
  assert.deepEqual(plain(capture.captureFeedback({ ok: false, reason: "noCapture" }, { sounds: true, quiet: false })), { shutter: false, toast: "failed" }, "a failure says so, briefly");
  assert.deepEqual(plain(capture.captureFeedback(undefined, { sounds: true, quiet: false })), { shutter: false, toast: "failed" }, "no agent: the same short line");
});

test("copy in Core's 12 languages, no plumbing", () => {
  assert.equal(capture.captureLanguages.length, 12);
  for (const language of capture.captureLanguages) {
    const copy = capture.captureCopy(language);
    for (const text of Object.values(copy)) assert.doesNotMatch(text, /Playhub|Decky|agent|CDP|error/i, `${language}: ${text}`);
    assert.match(copy.where, /Core Screenshots$/, "the folder's real name");
  }
  assert.equal(capture.captureCopy("en-US").saved, "Screenshot saved");
  assert.equal(capture.captureCopy("xx").saved, "Screenshot saved");
});

test("wiring: index.tsx installs it, the backend and agent take it", () => {
  const index = read("src/index.tsx");
  assert.match(index, /(?:installOptionalHook|deferHook)\("Core screenshot", \(\) => installCoreCapture\(/);
  assert.match(index, /controlCall<\[string, string\], any>\("core_screenshot"/);
  assert.match(index, /MainRunningAppID/);
  assert.match(index, /stopCapture3426, \/\/ 3\.4\.26 \(AR1\)/, "stopped on dismount");
  const main = read("main.py");
  assert.match(main, /async def core_screenshot\(self, title="", body=""\):/);
  assert.match(main, /_native_session_post\("\/capture\/screenshot"/, "through the token-checked session route");
  assert.equal(read("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"), main, "the shipped main.py is byte-identical");
  const notify = read("quick_settings/core_notifications.py");
  assert.match(notify, /def emit_screenshot\(self, title, body, image_path=""\):/);
  assert.match(notify, /visible_kinds"\]\.get\("screenshot", True\)/, "the user's screenshot-toast setting applies");
  assert.equal(read("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/core_notifications.py"), notify, "the shipped backend matches");
  const host = read("../GamingModeAgent/GamingMode.Services/AgentHost.cs");
  assert.match(host, /app\.MapPost\("\/capture\/screenshot"[\s\S]{0,200}IsAuthorized/);
});
