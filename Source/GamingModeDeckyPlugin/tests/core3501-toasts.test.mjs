// Eternal Core 3.5.1, Stream A (docs/eternal/BRIEF-3.5.1.md): toasts and achievements. One toast system (the Mark V
// pill and its tones), the five-tier rarity ladder, RetroAchievements unlocks as Core toasts, controller toasts and
// Core's chimes. Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = (file) => readFileSync(join(here, "..", file), "utf8").replace(/\r\n/g, "\n");
const source = (file) => plugin(join("src", file));
const plain = (value) => JSON.parse(JSON.stringify(value));

const rarity = loadTs("coreRarity.ts");
const style = loadTs("coreToastStyle.ts");
const locale = loadTs("core3501Locale.ts");

// ---- 1. One toast system ----

test("1. the pill: 270-420 px, 12 px corners, obsidian 94 %, white 12 % border, 4 px inset bar", () => {
  assert.deepEqual(plain(style.TOAST_PILL), { minWidthPx: 270, maxWidthPx: 420, radiusPx: 12, background: "rgba(11,13,18,0.94)", border: "rgba(255,255,255,0.12)", barPx: 4 });
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /\$minW = \[Math\]::Round\(270 \* \$px\); \$maxW = \[Math\]::Round\(420 \* \$px\)/);
  assert.match(ps, /\$card\.MinWidth = \$minW; \$card\.MaxWidth = \$maxW/);
  assert.match(ps, /\$window\.SizeToContent = "WidthAndHeight"/, "the window hugs the card");
  assert.match(ps, /\$radius = \[Math\]::Round\(12 \* \$px\)/);
  assert.match(ps, /\$card\.Background = Brush "#F00B0D12"/, "0.94 of 255 is 0xF0");
  assert.match(ps, /else \{ Brush "#1FFFFFFF" \}/, "0.12 of 255 is 0x1F");
  assert.match(ps, /\$accent\.Width = \[Math\]::Max\(3, \[Math\]::Round\(4 \* \$px\)\)/);
  assert.match(ps, /\$accent\.Margin = \[System\.Windows\.Thickness\]::new\(\[Math\]::Round\(8 \* \$px\), 0, 0, 0\)/, "inset from the edge");
  assert.doesNotMatch(ps, /RepeatBehavior/, "nothing loops");
  assert.doesNotMatch(ps, /[^\x00-\x7F]/, "ASCII only: Windows PowerShell reads a file without a BOM in the ANSI code page");
});

test("1. tones: each kind of toast gets its accent and its icon", () => {
  assert.equal(style.toneFor({ kind: "achievement", title: "First Blood" }), "achievement");
  assert.equal(style.toneFor({ kind: "achievement", nova: true }), "mastery");
  assert.equal(style.toneFor({ kind: "download", title: "Download complete" }), "download");
  assert.equal(style.toneFor({ kind: "controller", title: "DualSense", body: "Controller connected" }), "controller");
  assert.equal(style.toneFor({ kind: "controller", title: "DualSense", body: "Controller disconnected" }), "controller-off");
  assert.equal(style.toneFor({ kind: "system", title: "Jarvis", body: "Lights on" }), "jarvis");
  assert.equal(style.toneFor({ kind: "system", title: "Core", body: "Updated" }), "core");
  assert.equal(style.TOAST_ACCENTS.core, "#E0314A");
  assert.equal(style.TOAST_ACCENTS.download, "#E0314A");
  assert.equal(style.TOAST_ACCENTS.jarvis, "#39D0FF");
  assert.equal(style.TOAST_ACCENTS.achievement, "#E0314A");
  assert.equal(style.TOAST_ACCENTS.hardcore, "#F5C451");
  assert.equal(style.TOAST_ACCENTS["controller-off"], "#CBD5E1");
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /\$accentHex = switch \(\$tone\) \{ "jarvis" \{ "#FF39D0FF" \} "hardcore" \{ "#FFF5C451" \} "controller-off" \{ "#FFCBD5E1" \} default \{ "#FFE0314A" \} \}/);
  assert.match(ps, /elseif \(\$tone -eq "jarvis"\) \{ \$icon = VoiceBars \$markPx \}/);
  assert.match(ps, /elseif \(\$tone -eq "download"\) \{ \$icon = DownloadMark \$markPx \}/);
  assert.match(ps, /\$icon = Trophy \$markPx/);
});

test("1. Core's icon is the Mark V micro orb, drawn from the brand master's geometry", () => {
  const art = loadTs("coreMarkArt.ts");
  const micro = art.FAMILY_EMBLEMS.core.micro;
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  const blades = [...ps.matchAll(/^\s+"(M [^"]+ Z)",?$/gm)].map(m => m[1]);
  assert.equal(blades.length, 3, "three reactor blades");
  for (const d of blades) assert.ok(micro.includes(`d="${d}"`), `blade in FAMILY_EMBLEMS.core.micro: ${d}`);
  assert.ok(micro.includes('<circle cx="128" cy="128" r="83" fill="none" stroke="#DCE4EE" stroke-width="18"/>'));
  assert.match(ps, /\$c\.Children\.Add\(\(Circle 128 128 83 "" "#FFDCE4EE" 18\)\)/, "the platinum bezel");
  assert.ok(micro.includes('transform="translate(128 128) scale(1.66)"'));
  assert.match(ps, /ScaleTransform\]::new\(1\.66, 1\.66\)\); \$moves\.Children\.Add\(\[System\.Windows\.Media\.TranslateTransform\]::new\(128, 128\)\)/);
  assert.ok(micro.includes('<circle r="13" fill="none" stroke="#E0314A" stroke-width="3.6"/><circle r="9" fill="#FFFFFF"/>'));
  assert.match(ps, /Circle 0 0 13 "" "#FFE0314A" 3\.6/);
  assert.match(ps, /Circle 0 0 9 "#FFFFFFFF"/);
});

test("1. placements: four corners, Top center and Bottom center (the default), re-centred beside Quick Access", () => {
  const notify = loadTs("coreNotify.ts");
  assert.deepEqual([...notify.NOTIFY_POSITIONS].sort(), ["bottom-center", "bottom-left", "bottom-right", "top-center", "top-left", "top-right"]);
  assert.equal(notify.DEFAULT_NOTIFY_SETTINGS.position, "bottom-center");
  assert.equal(notify.normalizeNotifySettings({}).position, "bottom-center");
  assert.equal(notify.normalizeNotifySettings({ position: "top-left" }).position, "top-left");
  const py = plugin("quick_settings/core_notifications.py");
  assert.match(py, /DEFAULT_POSITION = "bottom-center"/);
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /elseif \(\$position -like "\*center"\) \{ \$laneL \+ \[int\]\(\(\$laneR - \$laneL - \$w\) \/ 2\) \}/, "centred in the lane a panel leaves");
  assert.match(ps, /\$position = \[string\]\$Payload\.position; if \(\[string\]::IsNullOrWhiteSpace\(\$position\)\) \{ \$position = "bottom-center" \}/);
});

test("1. decorate: an achievement's tier and kicker, a controller's lines, explicit tones win", () => {
  const steamRarity = (appid, name) => (appid === 570 && name === "First Blood" ? 3.2 : undefined);
  const a = style.decorateToast({ kind: "achievement", title: "First Blood", body: "Win once", appid: 570 }, { locale: "en", steamRarity });
  assert.equal(a.tone, "achievement");
  assert.equal(a.tier, "ultra");
  assert.equal(a.kicker, "Achievement unlocked · ✦ Ultra rare 3.2%");
  assert.equal(a.celebrate, true);
  const common = style.decorateToast({ kind: "achievement", title: "Hello", appid: 1 }, { locale: "en" });
  assert.equal(common.tier, "standard", "no rarity known: Standard");
  assert.equal(common.kicker, "Achievement unlocked");
  assert.equal(common.celebrate, false);
  const hard = style.decorateToast({ kind: "achievement", tone: "hardcore", title: "Big Jump", rarity: 18, points: 10 }, { locale: "en" });
  assert.equal(hard.tier, "rare");
  assert.equal(hard.badge, "Hardcore");
  assert.equal(hard.kicker, "Achievement unlocked · Rare 18%");
  const mastered = style.decorateToast({ kind: "achievement", nova: true, title: "Game" }, { locale: "it" });
  assert.equal(mastered.tone, "mastery");
  assert.equal(mastered.tier, "mastered");
  assert.equal(mastered.kicker, "Padroneggiato");
  const pad = style.decorateToast({ kind: "controller", title: "DualSense Wireless Controller", body: "Controller connected" }, { locale: "en" });
  assert.equal(pad.tone, "controller");
  assert.equal(pad.controller, "dualsense");
  assert.equal(pad.kicker, "Controller connected");
  assert.equal(pad.title, "DualSense Wireless Controller");
  const off = style.decorateToast({ kind: "controller", title: "Xbox Wireless Controller", body: "Controller disconnected" }, { locale: "en" });
  assert.equal(off.tone, "controller-off");
  assert.equal(off.kicker, "Controller disconnected");
  assert.equal(off.body, "Reconnect", "the same three-line footprint");
  const jarvis = style.decorateToast({ kind: "system", title: "Jarvis", body: "Good evening" }, { locale: "en" });
  assert.equal(jarvis.tone, "jarvis");
  assert.equal(jarvis.tier, undefined);
});

test("1. the one sender: decorated, sent with the panel's side, chimed only when shown and audible", async () => {
  const send = loadTs("coreToastSend.ts");
  const calls = [], chimes = [], fallbacks = [];
  let shown = true, sounds = true, quiet = false, active = true;
  const deps = {
    call: async (method, payload) => { calls.push([method, payload]); return { ok: true, shown }; },
    active: () => active, sounds: () => sounds, quiet: () => quiet, locale: () => "en", side: () => "right",
    chime: name => chimes.push(name), fallback: toast => fallbacks.push(toast),
  };
  assert.equal(await send.sendCoreToast({ kind: "achievement", title: "First Blood", rarity: 50 }, deps), "shown");
  assert.equal(calls[0][0], "core_notify_emit");
  assert.equal(calls[0][1].avoid, "right");
  assert.equal(calls[0][1].tone, "achievement");
  assert.deepEqual(chimes, ["trophy"]);
  sounds = false;
  await send.sendCoreToast({ kind: "system", title: "Core" }, deps);
  assert.deepEqual(chimes, ["trophy"], "sounds off: no chime");
  sounds = true; quiet = true;
  await send.sendCoreToast({ kind: "system", title: "Core" }, deps);
  assert.deepEqual(chimes, ["trophy"], "Do Not Disturb: no chime");
  quiet = false; shown = false;
  assert.equal(await send.sendCoreToast({ kind: "system", title: "Core" }, deps), "hidden");
  assert.deepEqual(chimes, ["trophy"], "a hidden toast is silent");
  active = false;
  assert.equal(await send.sendCoreToast({ kind: "achievement", tone: "hardcore", title: "Big Jump", body: "Jump" }, deps, true), "fallback");
  assert.equal(fallbacks[0].title, "Big Jump");
  assert.match(fallbacks[0].body, /Achievement unlocked/);
  assert.equal(await send.sendCoreToast({ kind: "system", title: "x" }, deps, false), "hidden", "Steam's own notification while Core stands down: Steam shows it");
});

test("1. wiring: the hook and Core's own toasts share the sender; the backend validates the window's fields", () => {
  const fold = source("coreFoldRuntime.ts");
  assert.match(fold, /emit: payload => \{ void withNova3425\(payload\)\.then\(payload => sendCoreToast\(payload, \{ \.\.\.deps, active: \(\) => true \}\)\)/);
  assert.match(fold, /export function showCoreToast\(payload: Record<string, any>\): Promise<string> \{/);
  assert.match(source("index.tsx"), /installCoreFold\(\(\) => currentLocale, toast => toaster\.toast\(\{ title: toast\.title, body: toast\.body, duration: 6000 \}\)\)/);
  const py = plugin("quick_settings/core_notifications.py");
  assert.match(py, /TONES = \("core", "download", "jarvis", "achievement", "hardcore", "mastery", "controller", "controller-off"\)/);
  assert.match(py, /TIERS = \("progress", "standard", "rare", "ultra", "mastered"\)/);
  assert.match(py, /"tone": tone, "tier": data\.get\("tier"\) if data\.get\("tier"\) in TIERS else "",/);
  // The tones in the frontend and the backend are the same list.
  const tones = /TONES = \(([^)]*)\)/.exec(py)[1].split(",").map(s => s.trim().replace(/"/g, ""));
  assert.deepEqual(tones, [...style.TOAST_TONES]);
  const tiers = /TIERS = \(([^)]*)\)/.exec(py)[1].split(",").map(s => s.trim().replace(/"/g, ""));
  assert.deepEqual(tiers, [...rarity.RARITY_TIERS]);
});

test("1. Settings > Notifications: Try them shows every tone; words in Core's 12 languages", () => {
  const samples = style.previewSamples({ title: "Achievement", body: "This is how it looks." });
  const tones = samples.map(s => style.decorateToast(s, { locale: "en" })).map(s => `${s.tone}/${s.tier ?? ""}`);
  assert.deepEqual(tones, ["achievement/standard", "achievement/rare", "achievement/ultra", "hardcore/rare", "mastery/mastered", "jarvis/", "controller/", "controller-off/"]);
  assert.ok(samples.every(s => s.preview === true));
  const fold = loadTs("coreFoldLocale.ts", { "./coreNotify": {} });
  assert.deepEqual([...locale.toastWordLanguages].sort(), [...fold.foldLanguages].sort());
  const keys = Object.keys(locale.toastWords("en"));
  for (const language of locale.toastWordLanguages) {
    const words = locale.toastWords(language);
    for (const key of keys) assert.ok(String(words[key] ?? "").trim(), `${language}.${key}`);
    assert.match(words.points, /\{n\}/); assert.match(words.player, /\{n\}/);
    assert.doesNotMatch(Object.values(words).join(" "), /\b(?:Decky|Playhub)\b/i, "no plumbing words");
  }
});
