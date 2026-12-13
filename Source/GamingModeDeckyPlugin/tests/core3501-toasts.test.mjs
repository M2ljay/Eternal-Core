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

// ---- 2. The five-tier rarity ladder ----

test("2. one function: Progress, Standard (>25 %), Rare (5-25 %), Ultra Rare (<5 %), Mastered", () => {
  const t = rarity.rarityTier;
  assert.equal(t({ unlocked: false, percent: 1 }), "progress");
  assert.equal(t({ percent: 80 }), "standard");
  assert.equal(t({ percent: 25.01 }), "standard");
  assert.equal(t({ percent: 25 }), "rare", "25 % is Rare");
  assert.equal(t({ percent: 5 }), "rare", "5 % is Rare");
  assert.equal(t({ percent: 4.99 }), "ultra");
  assert.equal(t({ percent: 0 }), "ultra");
  assert.equal(t({}), "standard", "no rarity known");
  assert.equal(t({ percent: Number.NaN }), "standard");
  assert.equal(t({ percent: 140 }), "standard", "out of range is unknown");
  assert.equal(t({ percent: 1, mastered: true }), "mastered");
  assert.equal(t(undefined), "standard");
  assert.deepEqual([...rarity.RARITY_TIERS].filter(rarity.celebratedTier), ["rare", "ultra", "mastered"]);
});

test("2. tokens: silver, crimson, trophy, crimson-to-trophy, the six Infinity stones", () => {
  const c = rarity.RARITY_COLOURS;
  assert.equal(c.silver, "#CBD5E1"); assert.equal(c.crimson, "#E0314A"); assert.equal(c.trophy, "#F5C451");
  assert.deepEqual([...c.infinity], ["#38BDF8", "#B44CFF", "#E0314A", "#FF8A1F", "#F5C451", "#34D399"]);
  const s = rarity.RARITY_STYLES;
  assert.equal(s.progress.bar, "#CBD5E1");
  assert.equal(s.standard.bar, "#E0314A");
  assert.equal(s.rare.bar, "#F5C451");
  assert.equal(s.ultra.bar, "linear-gradient(180deg, #E0314A, #F5C451)");
  assert.equal(s.ultra.hairlineImage, "linear-gradient(90deg, #E0314A, #F5C451)");
  assert.match(s.mastered.bar, /^linear-gradient\(180deg, #38BDF8, #B44CFF, #E0314A, #FF8A1F, #F5C451, #34D399\)$/);
  assert.deepEqual(["progress", "standard", "rare", "ultra", "mastered"].map(k => s[k].pill), [false, false, true, true, true]);
  const css = rarity.rarityCss(".core-ach-row");
  assert.doesNotMatch(css, /:has\(|\[class\*=/, "no :has() and no [class*=]");
  assert.match(css, /\.core-ach-row\[data-core-rarity="ultra"\] \{ border: 1px solid transparent; border-image: linear-gradient\(90deg, #E0314A, #F5C451\) 1; \}/);
  assert.match(css, /\.core-ach-row\[data-core-rarity\] \.core-rarity-bar \{ position: absolute; left: 4px; top: 8px; bottom: 8px; width: 4px;/);
  assert.equal(rarity.rarityPercentText(6.14), "6.1%");
  assert.equal(rarity.rarityPercentText(42.4), "42%");
  assert.equal(rarity.rarityPercentText(undefined), "");
  // The toast window draws the same ladder.
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /\$Infinity = @\("#FF38BDF8", "#FFB44CFF", "#FFE0314A", "#FFFF8A1F", "#FFF5C451", "#FF34D399"\)/);
  assert.match(ps, /elseif \(\$tier -eq "ultra"\) \{ Gradient @\("#FFE0314A", "#FFF5C451"\) \$true \}/);
  assert.match(ps, /if \(-not \$nova -and \$tier -eq "rare"\) \{ \$accentHex = "#FFF5C451" \}/);
});

test("2. Home > Achievements: rows float on the starfield with the tier's bar, pill and hairline", () => {
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /\.core-ach-row\{background:transparent;padding-left:calc\(\$\{L\.stripGapVw\}vw \+ 12px\)\}\n\$\{rarityCss\("\.core-ach-row"\)\}/);
  assert.match(tab, /\{\.\.\.\{ \[RARITY_ATTRIBUTE\]: unlockTier\(unlock\) \}\}>\n\s+<span className="core-rarity-bar" aria-hidden="true" \/>/);
  assert.match(tab, /\{\.\.\.\{ \[RARITY_ATTRIBUTE\]: "progress" \}\}>/, "Next to earn is Progress");
  assert.match(tab, /<RarityPill tier=\{unlockTier\(unlock\)\} locale=\{locale\} \/>/);
  // RetroAchievements rows carry RetroAchievements' own rarity and the Mastery flag (The Collector's bridge, v3).
  const ach = loadTs("coreAchievements.ts");
  const ra = ach.raUnlock({ title: "Big Jump", game: "Mario", unlockedAt: "2026-12-13T10:00:00Z", rarity: 3.5, mastered: true, hardcore: true });
  assert.equal(ra.rarity, 3.5); assert.equal(ra.mastered, true);
  const none = ach.raUnlock({ title: "Big Jump", game: "Mario", unlockedAt: "2026-12-13T10:00:00Z", rarity: null });
  assert.equal(none.rarity, undefined, "null is unknown, never 0 %");
  const kept = ach.storedModel({ recent: [{ source: "ra", name: "Big Jump", at: 1765620000, rarity: 3.5, mastered: true }, { source: "steam", name: "X", at: 1765620000, rarity: 2 }], closest: [] });
  assert.equal(kept.recent[0].rarity, 3.5); assert.equal(kept.recent[0].mastered, true);
  assert.equal(kept.recent[1].rarity, undefined, "a Steam row's rarity comes from the rarity cache");
});

test("2. Library > Completed: the open tab's trophy is the ladder's trophy token", () => {
  const styles = loadTs("coreUiStyles.ts");
  assert.equal(styles.LIBRARY_TAB_TINTS.completed, rarity.RARITY_COLOURS.trophy);
});

// ---- 3. RetroAchievements unlocks as Core toasts ----

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: key => (key in data ? data[key] : null), setItem: (key, value) => { data[key] = String(value); } };
}
function raHarness({ items = [], running = true, showInCore = true, live = true, now = Date.parse("2026-12-13T20:00:00Z") } = {}) {
  const ra = loadTs("coreRaToasts.ts");
  const shown = [], calls = [];
  const state = { items, running, showInCore, now };
  const bridge = live
    ? { version: 3, getLiveUnlocks: async (...args) => { calls.push(["live", ...args]); return { ok: true, showInCore: state.showInCore, items: state.items }; }, getRecentUnlocks: async () => { throw new Error("not used"); } }
    : { version: 2, getRecentUnlocks: async (limit) => { calls.push(["recent", limit]); return { ok: true, items: state.items }; } };
  const storage = memoryStorage();
  let interval;
  const toaster = ra.installRaToasts({
    bridge: () => bridge, romRunning: () => state.running, storage: () => storage, show: p => shown.push(p), now: () => state.now,
    every: { start: (cb, ms) => { interval = ms; return 1; }, stop: () => {} },
  });
  return { ra, toaster, shown, calls, state, storage, interval: () => interval };
}
const unlock = (id, minutesAgo, extra = {}) => ({ achievementId: id, romId: 7, appId: 2147483650, game: "Super Mario World", platform: "SNES", title: `Ach ${id}`,
  description: "Do it", badgeUrl: `https://media.retroachievements.org/Badge/${id}.png`, unlockedAt: new Date(Date.parse("2026-12-13T20:00:00Z") - minutesAgo * 60000).toISOString(),
  hardcore: false, points: 10, rarity: 30, mastered: false, ...extra });

test("3. polls every 6 s, only while a ROM game runs", async () => {
  const h = raHarness({ running: false, items: [unlock(1, 0)] });
  assert.equal(h.interval(), 6000);
  assert.equal(await h.toaster.tick(), 0);
  assert.equal(h.calls.length, 0, "no game: the bridge is not asked");
  h.state.running = true;
  await h.toaster.tick();
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0], ["live"], "nothing is passed to the bridge: no key, no setting");
  const ra = h.ra;
  assert.equal(ra.romGameRunning({ SteamUIStore: { MainRunningAppID: 2147483650 } }), true, "a shortcut");
  assert.equal(ra.romGameRunning({ SteamUIStore: { MainRunningAppID: 570 }, appStore: { GetAppOverviewByAppID: () => ({ BIsShortcut: () => false }) } }), false, "a Steam game");
  assert.equal(ra.romGameRunning({ SteamUIStore: { MainRunningAppID: 0 } }), false);
});

test("3. each new unlock once: deduped by id, remembered across restarts, older ones taken as seen", async () => {
  const h = raHarness({ items: [unlock(1, 30), unlock(2, 0.5)] });
  assert.equal(await h.toaster.tick(), 1, "the unlock from before the session is not shown");
  assert.equal(h.shown[0].title, "Ach 2");
  assert.equal(await h.toaster.tick(), 0, "the same unlock is shown once");
  h.state.items = [unlock(2, 0.5), unlock(3, 0.2), unlock(4, 0.1, { hardcore: true, points: 25, rarity: 3 })];
  assert.equal(await h.toaster.tick(), 2);
  assert.deepEqual(h.shown.map(p => p.title), ["Ach 2", "Ach 3", "Ach 4"], "oldest first");
  const seen = JSON.parse(h.storage.data["core.ra.toasts.seen.v1"]);
  assert.deepEqual(seen.slice().sort(), ["ra:1:s", "ra:2:s", "ra:3:s", "ra:4:h"]);
  // A restart (a new poller over the same storage) shows none of them again.
  const ra = h.ra, shown = [];
  const again = ra.installRaToasts({ bridge: () => ({ getLiveUnlocks: async () => ({ ok: true, items: h.state.items }) }), romRunning: () => true, storage: () => h.storage,
    show: p => shown.push(p), now: () => h.state.now, every: { start: () => 1, stop: () => {} } });
  assert.equal(await again.tick(), 0);
  assert.equal(ra.unlockKey({ romId: 3, title: "X", unlockedAt: "t" }), "ra:3:X:t:s", "no id: ROM, title and time");
  // Storage that throws: the toast still shows, nothing breaks.
  const broken = ra.installRaToasts({ bridge: () => ({ getLiveUnlocks: async () => ({ ok: true, items: [unlock(9, 0)] }) }), romRunning: () => true,
    storage: () => ({ getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } }), show: p => shown.push(p), now: () => h.state.now, every: { start: () => 1, stop: () => {} } });
  assert.equal(await broken.tick(), 1);
});

test("3. the toast: hardcore with points and RetroAchievements' rarity, a Mastery as the Infinity toast", async () => {
  const ra = loadTs("coreRaToasts.ts");
  const hard = ra.raToastPayload(unlock(5, 0, { hardcore: true, points: 25, rarity: 3.4 }));
  assert.equal(hard.tone, "hardcore"); assert.equal(hard.points, 25); assert.equal(hard.rarity, 3.4);
  assert.equal(hard.image, "https://media.retroachievements.org/Badge/5.png");
  const decorated = style.decorateToast(hard, { locale: "en" });
  assert.equal(decorated.tier, "ultra"); assert.equal(decorated.badge, "Hardcore");
  const master = style.decorateToast(ra.raToastPayload(unlock(6, 0, { mastered: true, hardcore: true })), { locale: "en" });
  assert.equal(master.tone, "mastery"); assert.equal(master.tier, "mastered"); assert.equal(master.badge, "Hardcore"); assert.equal(master.nova, true);
  const soft = ra.raToastPayload(unlock(7, 0, { rarity: null, points: 0 }));
  assert.equal(soft.tone, "achievement"); assert.equal(soft.rarity, undefined); assert.equal(soft.points, undefined);
  assert.doesNotMatch(JSON.stringify(ra.raToastPayload(unlock(8, 0, { apiKey: "SECRET", token: "SECRET" }))), /SECRET/, "only the listed fields leave");
});

test("3. The Collector's switch: showInCore false shows nothing (the emulator shows its own); an older bridge still works", async () => {
  const off = raHarness({ items: [unlock(1, 0)], showInCore: false });
  assert.equal(await off.toaster.tick(), 0);
  off.state.showInCore = true;
  assert.equal(await off.toaster.tick(), 0, "an unlock passed while off is not shown later");
  const old = raHarness({ items: [{ romId: 7, appId: null, game: "Mario", platform: "SNES", title: "Old", description: "", badgeUrl: null, unlockedAt: new Date(Date.parse("2026-12-13T20:00:00Z")).toISOString(), hardcore: false }], live: false });
  assert.equal(await old.toaster.tick(), 1);
  assert.deepEqual(old.calls[0], ["recent", 10]);
  const ra = loadTs("coreRaToasts.ts");
  assert.deepEqual(plain(await ra.readLiveUnlocks({ getLiveUnlocks: async () => ({ ok: false, reason: "not_configured" }) })), { items: [], show: false, source: "none" });
  assert.deepEqual(plain(await ra.readLiveUnlocks({ getLiveUnlocks: async () => { throw new Error("x"); } })), { items: [], show: false, source: "none" });
  assert.deepEqual(plain(await ra.readLiveUnlocks(undefined)), { items: [], show: false, source: "none" });
});

test("3. wiring: installed at start beside Core's notifications, shown through the one sender", () => {
  const index = source("index.tsx");
  assert.match(index, /const stopRaToasts = (?:installOptionalHook|deferHook)\("RetroAchievements toasts", \(\) => \{ const toaster3501 = installRaToasts\(\{/);
  assert.match(index, /bridge: \(\) => collectorBridge\(window\), romRunning: \(\) => romGameRunning\(window\)/);
  assert.match(index, /show: payload => showCoreToast\(payload\)/);
  assert.match(index, /stopCoreFold, stopRaToasts,/, "stopped on dismount");
  assert.doesNotMatch(source("coreRaToasts.ts").replace(/^\s*\/\/.*$/gm, ""), /ra_web_api_key|apiKey|getSettings|token/i, "never asks for a key");
});

// ---- 5. Controller connected and disconnected ----

test("5. Steam's controller notification becomes Core's controller toast, same footprint both ways", () => {
  const notify = loadTs("coreNotify.ts");
  const on = notify.buildNotifyPayload({ strTest: "Controller Connected" }, { data: { controller_name: "DualSense Wireless Controller", connected: true } });
  const off = notify.buildNotifyPayload({ strTest: "Controller Disconnected" }, { data: { controller_name: "DualSense Wireless Controller", connected: false } });
  const a = style.decorateToast(on, { locale: "en" }), b = style.decorateToast(off, { locale: "en" });
  assert.deepEqual([a.tone, a.controller, a.kicker, a.title], ["controller", "dualsense", "Controller connected", "DualSense Wireless Controller"]);
  assert.deepEqual([b.tone, b.controller, b.kicker, b.title], ["controller-off", "dualsense", "Controller disconnected", "DualSense Wireless Controller"]);
  assert.deepEqual(["Xbox Wireless Controller", "Steam Controller", "8BitDo Pro 3", "8BitDo 64 Bluetooth Controller", "GameCube Controller (Spice Orange)", "Wii Remote", "8BitDo Arcade Stick", "Generic USB Pad"].map(style.controllerArt),
    ["xbox", "steam", "pro3", "n64", "gamecube", "wiimote", "arcade", ""]);
  assert.deepEqual([...style.CONTROLLER_ART], ["dualsense", "xbox", "steam", "pro3", "n64", "gamecube", "wiimote", "arcade"]);
});

test("5. pictures come from the PC, never from the plugin; disconnected is slate, grey, dimmed and struck through", () => {
  const py = plugin("quick_settings/core_notifications.py");
  assert.match(py, /CONTROLLER_ART = \("dualsense", "xbox", "steam", "pro3", "n64", "gamecube", "wiimote", "arcade"\)/);
  assert.match(py, /folder = os\.path\.join\(root, "GamingMode", "controllers"\)/);
  assert.match(py, /"image_path": controller_image\(data\.get\("controller"\)\) if tone in \("controller", "controller-off"\) else "",/);
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /if \(\$artSource -and \$tone -eq "controller-off"\) \{/);
  assert.match(ps, /FormatConvertedBitmap\]::new\(\$artSource, \[System\.Windows\.Media\.PixelFormats\]::Gray8, \$null, 0\)/);
  assert.match(ps, /\$pic\.OpacityMask = \[System\.Windows\.Media\.ImageBrush\]::new\(\$artSource\); \$pic\.Opacity = 0\.45/);
  assert.match(ps, /\$slash\.Stroke = Brush "#FFCBD5E1"/);
  assert.match(ps, /elseif \(\$tone -eq "controller-off"\) \{ "#FFCBD5E1" \}/, "the glyph fallback in slate too");
  assert.match(plugin("build-plugin.bat"), /quick_settings/);
});

// ---- 6. Chimes and Settings > Notifications ----

test("6. three synthesised chimes: subtle system, harmonic trophy, richer mastery chord; quiet", () => {
  const chimes = loadTs("coreChimes.ts");
  assert.deepEqual(Object.keys(chimes.CHIMES), ["system", "trophy", "mastery"]);
  assert.equal(chimes.CHIMES.system.length, 2);
  assert.ok(chimes.CHIMES.mastery.length > chimes.CHIMES.trophy.length);
  for (const notes of Object.values(chimes.CHIMES)) for (const n of notes) assert.ok(n.peak <= chimes.CHIME_PEAK_MAX && n.freq > 50 && n.freq < 4000);
  assert.equal(style.chimeFor({ kind: "achievement" }), "trophy");
  assert.equal(style.chimeFor({ kind: "achievement", tone: "hardcore" }), "trophy");
  assert.equal(style.chimeFor({ kind: "achievement", nova: true }), "mastery");
  assert.equal(style.chimeFor({ kind: "download" }), "system");
  assert.equal(style.chimeFor({ kind: "system", title: "Core" }), "system");
  assert.equal(style.chimeFor({ kind: "message" }), undefined, "messages keep Steam's sound");
  assert.equal(style.chimeReplacesSteam("Achievement"), true);
  assert.equal(style.chimeReplacesSteam("Friend Message"), false);
  // Played through Web Audio, nothing downloaded; a host without audio is fine.
  const started = [];
  class Ctx { constructor() { this.currentTime = 0; this.destination = {}; this.state = "running"; }
    createOscillator() { const o = { type: "", frequency: { setValueAtTime: f => started.push(f) }, connect: g => g, start() {}, stop() {} }; return o; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: d => d }; } }
  assert.equal(chimes.playChime("trophy", { AudioContext: Ctx, setTimeout: () => 0 }), true);
  assert.deepEqual(started, chimes.CHIMES.trophy.map(n => n.freq));
  assert.equal(chimes.playChime("trophy", {}), false);
  assert.equal(chimes.playChime(undefined, { AudioContext: Ctx }), false);
  assert.doesNotMatch(source("coreChimes.ts"), /fetch\(|\.wav|\.ogg|\.mp3|https?:/);
});

test("6. Settings > Notifications: inline right-aligned durations, the auto-screenshot toggle (stored)", () => {
  const settings = source("CoreFoldSettings.tsx");
  assert.match(settings, /label=\{<InlineValue label=\{text\.kinds\[kind\]\} value=\{secondsText\(text\.seconds, settings\.duration_by_kind\[kind\] \/ 1000\)\} \/>\}/);
  assert.doesNotMatch(settings, /label=\{text\.kinds\[kind\]\} description=\{secondsText/, "no description line under each slider");
  assert.match(settings, /justifyContent: "space-between"/);
  assert.match(settings, /<ToggleField bottomSeparator="none" label=\{words\.autoShot\} description=\{words\.autoShotHint\} checked=\{settings\.auto_screenshot\}/);
  const notify = loadTs("coreNotify.ts");
  assert.equal(notify.normalizeNotifySettings({}).auto_screenshot, false);
  assert.equal(notify.normalizeNotifySettings({ auto_screenshot: true }).auto_screenshot, true);
  assert.equal(style.wantsAutoShot({ celebrate: true }, true), true);
  assert.equal(style.wantsAutoShot({ celebrate: false }, true), false);
  assert.equal(style.wantsAutoShot({ celebrate: true }, false), false);
  assert.match(source("coreFoldRuntime.ts"), /auto-screenshot: wanted \(no in-game screenshot call yet\)/);
});
