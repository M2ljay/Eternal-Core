// Eternal Core 3.4.20 (X21, docs/eternal/QUEUE-3.4.15.md; Gemini's spec photos work/feedback-3420/X21-jarvis-qam-*.jpg):
// Jarvis in Quick Access, one screen instead of the 8-button wall. Regexes that read a source file never use a bare "\n".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const words = loadTs("jarvisTabLocale.ts", {}, cache);
const header = loadTs("coreQamHeader.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const jarvis = source("JarvisSection.tsx");
const tab = jarvis.slice(jarvis.indexOf("if (tab) {"), jarvis.indexOf("const body = ("));

test("X21: the header's status kicker (READY / LISTENING... / SETUP NEEDED)", () => {
  assert.equal(words.jarvisKicker(undefined, false), null, "nothing until the state is read");
  assert.equal(words.jarvisKicker({ status: "connected" }, false), "ready");
  assert.equal(words.jarvisKicker({ status: "ready" }, true), "listening");
  assert.equal(words.jarvisKicker({ status: "not-set-up" }, true), "setup", "setup wins");
  assert.equal(words.jarvisKicker({ status: "key-refused" }, false), "setup");
  assert.equal(words.jarvisKicker({ status: "ha-unreachable" }, false), "offline");
  assert.equal(words.jarvisKicker(null, false), "offline");
  const en = words.jarvisX21Copy("en");
  assert.equal(en.kickerReady, "Ready"); assert.equal(en.kickerListening, "Listening…"); assert.equal(en.kickerSetup, "Setup needed");
  assert.deepEqual([...words.jarvisX21Languages].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const language of words.jarvisX21Languages) {
    const copy = words.jarvisX21Copy(language);
    for (const key of Object.keys(en)) assert.ok(copy[key], `${language}.${key}`);
    assert.match(copy.keys, /\{keys\}/, `${language}: the keycaps' place`);
  }
  let heard = 0;
  const stop = header.jarvisKickerStore.subscribe(() => heard++);
  header.jarvisKickerStore.set("ready"); header.jarvisKickerStore.set("ready"); header.jarvisKickerStore.set(null);
  stop();
  assert.equal(heard, 2);
  assert.match(jarvis, /export function JarvisTitleKicker\(\{ locale \}: \{ locale: \(\) => string \}\)/);
  assert.match(jarvis, /textTransform: "uppercase", color: kicker === "offline" \? CORE_QAM\.steel : JARVIS_CYAN/, "10 px uppercase, Jarvis's cyan");
  assert.match(source("index.tsx"), /Jarvis<JarvisTitleKicker locale=\{\(\) => currentLocale\} \/><\/div>/, "on the title row, after the name");
});

test("X21: the voice core: 78 px orb, five 4 px bars (12/22/32/22/12), the bars move only while listening", () => {
  assert.match(jarvis, /export const JARVIS_ORB = \{ sizePx: 78, ringPx: 1\.5, bars: \[12, 22, 32, 22, 12\], barPx: 4, listenMs: 560 \} as const;/);
  assert.match(tab, /\{\[12, 22, 32, 22, 12\]\.map\(\(height, index\) => <span key=\{index\} className="core-jarvis-orb-bar"/);
  assert.match(jarvis, /\.core-jarvis-orb\[data-listening="true"\] \.core-jarvis-orb-bar\{animation:core-jarvis-bars \$\{JARVIS_ORB\.listenMs\}ms ease-in-out infinite alternate\}/);
  assert.match(jarvis, /@keyframes core-jarvis-bars\{from\{transform:scaleY\(0\.45\)\}to\{transform:scaleY\(1\.28\)\}\}/);
  assert.doesNotMatch(jarvis.replace(/\.core-jarvis-orb\[data-listening="true"\] \.core-jarvis-orb-bar\{[^}]*\}/g, ""), /\.core-jarvis-orb-bar\{[^}]*animation/, "no animation at rest");
  assert.match(jarvis, /\.core-jarvis-orb\[data-listening="true"\]\{border-color:\$\{JARVIS_CYAN\};box-shadow:0 0 26px \$\{coreAlpha\(JARVIS_CYAN, 0\.38\)\}\}/);
  assert.match(jarvis, /prefers-reduced-motion: reduce\)\{\.core-jarvis-orb\[data-listening="true"\] \.core-jarvis-orb-bar\{animation:none\}/);
  assert.match(tab, /const orbLabel = talking \? words\.orbListening : \(pending \|\| live\?\.working\) \? text\.thinking : words\.orb;/);
  assert.match(tab, /onActivate=\{needsSetup \? undefined : talk\}/, "A on the core talks");
});

test("X21: the hint row's keycaps (.core-pad-cap, the approved gradient)", () => {
  assert.deepEqual(plain(words.jarvisTalkKeys({ combos: { talk: "L5+R5" } })), ["L5", "R5"]);
  assert.deepEqual(plain(words.jarvisTalkKeys({ combos: { talk: null } })), []);
  assert.deepEqual(plain(words.jarvisTalkKeys({ combos: { talk: "<b>" } })), []);
  assert.equal(words.jarvisX21Copy("en").keys, "Tap {keys} to talk · Hold to open or close");
  assert.match(jarvis, /\.core-pad-cap\{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:19px;padding:0 6px;border-radius:5px;/);
  assert.match(jarvis, /background:linear-gradient\(180deg, \$\{CORE_QAM\.capTop\} 0%, \$\{CORE_QAM\.capBottom\} 100%\)/);
  assert.match(jarvis, /font-size:9\.5px;font-weight:800;color:#F5F7FA|font-size:9\.5px;font-weight:800;color:\$\{CORE_QAM\.ink\}/);
  assert.match(tab, /<span className="core-pad-cap">\{key\}<\/span>/);
});

test("X21: one screen: transcript, two rows, three footer buttons; no permanent input box", () => {
  for (const piece of ['data-core-jarvis-transcript="true"', 'data-core-jarvis-action="screen"', 'data-core-jarvis-action="type"', "core-jarvis-footer"]) assert.ok(tab.includes(piece), piece);
  assert.match(tab, /<DialogButton onClick=\{openPage\}>\{text\.page\}<\/DialogButton>\s*<DialogButton onClick=\{clear\}>\{text\.clear\}<\/DialogButton>\s*<DialogButton onClick=\{\(\) => setSetupOpen/, "Full page | Clear | Setup");
  assert.match(tab, /\{typing \? <Focusable className="core-jarvis-ask"/, "the field only after Type a question");
  assert.match(tab, /<TextField value=\{draft\} focusOnMount=\{true\}/, "focused on mount: Steam's keyboard comes up");
  assert.match(jarvis, /field\.current\?\.querySelector\("input"\)\?\.focus\(\)/);
  assert.match(jarvis, /if \(answer\?\.text\) \{ setDraft\(""\); setTyping\(false\); presence\?\.ready\(\); \}/, "and goes once sent");
  // The talk combo's hold still asks for the input (jarvisPresence takeJarvisFocus): it opens the field.
  assert.match(jarvis, /const focus = \(\) => \{ if \(takeJarvisFocus\(\)\) \{ setTyping\(true\); setTypeAsk\(\(value: number\) => value \+ 1\); \} \};/);
  // Transcript: the prompt steel, the reply near-white with a 2.5 px cyan bar; hairlines top and bottom.
  assert.match(jarvis, /\.core-jarvis-transcript\{[^}]*border-top:1px solid \$\{coreAlpha\(CORE\.white, 0\.07\)\};border-bottom:1px solid \$\{coreAlpha\(CORE\.white, 0\.07\)\}\}/);
  assert.match(jarvis, /\.core-jarvis-transcript-reply\{[^\r\n]*border-left:2\.5px solid \$\{JARVIS_CYAN\}/);
  // Rows: Option B (the standard row focus: plate and crimson bar); footer: plate and a short crimson line.
  assert.match(jarvis, /\.DialogButton:not\(#core-x21\)\.core-jarvis-action:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("row", \{ important: true \}\)\}\}/);
  assert.match(jarvis, /\.core-jarvis-footer \.DialogButton:not\(#core-x21\):is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\};\$\{X21_LINE\(18, 2, 3\)\}\}/);
  // Every function stays reachable: talk (the core), screen, type and send, more, clear, full page, setup; dictation and
  // Speak on the full page.
  for (const call of ["onClick={askScreen}", "onClick={send}", "onClick={more}", "onClick={clear}", "onClick={openPage}", "<SetupFields"]) assert.ok(tab.includes(call), call);
  const body = jarvis.slice(jarvis.indexOf("const body = ("));
  assert.ok(body.includes("onClick={dictate}") && body.includes("speak(lastAnswer)"), "the full page keeps Dictate and Speak");
});

test("X21: not set up: the muted core, the privacy line, one Open Setup row", () => {
  const en = words.jarvisX21Copy("en");
  assert.equal(en.privacy, "Nothing is sent until you ask. Locks, garage, and alarm always stay on your phone.");
  assert.equal(en.openSetup, "Open Setup · Add API key");
  const setup = tab.slice(tab.indexOf("if (needsSetup) return"), tab.indexOf('return shell(talking ? "listening" : "ready"'));
  assert.match(setup, /<div className="core-jarvis-privacy">\{words\.privacy\}<\/div>/);
  assert.match(setup, /data-core-jarvis-action="setup"/);
  assert.match(setup, /\{words\.openSetup\}/);
  assert.doesNotMatch(setup, /data-core-jarvis-action="(screen|type)"/, "no asking before setup");
  assert.match(jarvis, /\.core-jarvis-core\[data-core-jarvis-core="muted"\] \.core-jarvis-orb\{filter:grayscale\(1\);opacity:\.45\}/);
  assert.match(tab, /focusable=\{!needsSetup\}/, "the muted core takes no focus: the Setup row is the first stop");
});

test("X21 tour check: the wall never comes back and the bars rest", () => {
  assert.deepEqual(plain(checks.jarvisQamVerdict({ core: true, buttons: 5, animatedAtRest: 0, input: false, typing: false })), { id: "jarvisQam", ok: true });
  assert.match(checks.jarvisQamVerdict({ core: true, buttons: 8, animatedAtRest: 0, input: false, typing: false }).why, /8 buttons/);
  assert.match(checks.jarvisQamVerdict({ core: true, buttons: 5, animatedAtRest: 5, input: false, typing: false }).why, /bars move/);
  assert.match(checks.jarvisQamVerdict({ core: true, buttons: 5, animatedAtRest: 0, input: true, typing: false }).why, /input box/);
  assert.equal(checks.jarvisQamVerdict({ core: true, buttons: 6, animatedAtRest: 0, input: true, typing: true }).ok, true);
  assert.match(checks.jarvisQamVerdict({ core: false, buttons: 0, animatedAtRest: 0, input: false, typing: false }).why, /no voice core/);
});
