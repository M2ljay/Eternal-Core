// Eternal Core 3.5.4 (Mark V): console achievement sources (RPCS3, shadPS4, Xenia) beside Steam's and RetroAchievements'.
// The grade ladder, the toasts (only while a shortcut game runs, each once, through Core's one sender), Home's rows and
// the ROM page match, Achievement Companion's note, the online model staying off, the tour record, the wiring and the
// design brief. Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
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

const ach = loadTs("core3504Achieve.ts");
const words = loadTs("core3504AchieveLocale.ts");
const style = loadTs("coreToastStyle.ts");
const toastLocale = loadTs("core3501Locale.ts");

const W = { trophyUnlocked: "Trophy unlocked", achievementUnlocked: "Achievement unlocked", rare: "Rare", ultra: "Ultra rare", mastered: "Mastered", gamerscore: "{n} G" };

test("the grade ladder: bronze Standard, silver Rare, third grade Ultra rare, platinum Mastered; locked Progress", () => {
  assert.equal(ach.gradeTier({ grade: 1, unlocked: true }), "standard");
  assert.equal(ach.gradeTier({ grade: 2, unlocked: true }), "rare");
  assert.equal(ach.gradeTier({ grade: 3, unlocked: true }), "ultra");
  assert.equal(ach.gradeTier({ grade: 4, unlocked: true }), "mastered");
  assert.equal(ach.gradeTier({ grade: 3, unlocked: false }), "progress");
  assert.equal(ach.gradeTier({ grade: 0, unlocked: true }), "standard", "an Xbox 360 achievement");
  assert.equal(ach.gradeTier({ grade: 0, unlocked: true }, true), "mastered", "the unlock that completes a set");
});

test("toasts: the payload keeps its own tier and kicker through the one sender's decoration", () => {
  const payload = ach.localToastPayload({ id: 3, title: "Hero", description: "Beat it", grade: 3, gamerscore: 0, hidden: false, unlocked: true, at: 1, source: "rpcs3", setId: "NPWR00001_00", game: "Game", platform: "ps3" }, W);
  assert.equal(payload.tier, "ultra");
  assert.equal(payload.kicker, "Trophy unlocked · ✦ Ultra rare");
  const decorated = style.decorateToast(payload, { locale: "en" });
  assert.equal(decorated.tier, "ultra");
  assert.equal(decorated.kicker, "Trophy unlocked · ✦ Ultra rare");
  assert.equal(decorated.celebrate, true);
  const plat = ach.localToastPayload({ id: 0, title: "All", description: "", grade: 4, gamerscore: 0, hidden: false, unlocked: true, at: 1, source: "shadps4", setId: "NPWR1", game: "G", platform: "ps4" }, W);
  assert.equal(plat.tone, "mastery");
  assert.equal(style.chimeFor(style.decorateToast(plat, { locale: "en" })), "mastery");
  const xbox = ach.localToastPayload({ id: 1, title: "Finish", description: "", grade: 0, gamerscore: 10, hidden: false, unlocked: true, at: 1, source: "xenia", setId: "4D5307E6", game: "Halo 3", platform: "xbox360" }, W);
  assert.equal(xbox.kicker, "Achievement unlocked · 10 G");
  assert.equal(style.chimeFor(style.decorateToast(xbox, { locale: "en" })), "trophy");
  // Steam's own payloads still get the rarity kicker computed.
  assert.match(style.decorateToast({ kind: "achievement", rarity: 3 }, { locale: "en" }).kicker, /Ultra rare/);
});

test("toasts: polled only while a shortcut game runs, each unlock shown once", async () => {
  let running = false, polls = 0;
  const shown = [];
  const answer = { ok: true, running: ["rpcs3"], unlocks: [{ id: 2, title: "Second", description: "", grade: 2, gamerscore: 0, hidden: false, unlocked: true, at: 5, source: "rpcs3", setId: "NPWR00001_00", game: "Game", platform: "ps3" }] };
  const toaster = ach.installLocalToasts({ poll: async () => { polls++; return answer; }, shortcutRunning: () => running, show: p => shown.push(p), words: () => W,
    every: { start: () => 1, stop: () => {} } });
  assert.equal(await toaster.tick(), 0);
  assert.equal(polls, 0, "no read without a game");
  running = true;
  assert.equal(await toaster.tick(), 1);
  assert.equal(await toaster.tick(), 0, "the same unlock again is not shown");
  assert.equal(shown[0].tier, "rare");
  assert.deepEqual(plain(toaster.stats()), { polls: 2, shown: 1, running: ["rpcs3"] });
  toaster.stop();
});

test("summary: re-validated, Home rows and the ROM page match by name and console", () => {
  const summary = ach.cleanSummary({ enabled: true, games: [
    { source: "rpcs3", setId: "NPWR00001_00", title: "Demon's Souls", platform: "ps3", unlocked: 2, total: 3, mastered: false, platinum: false, lastAt: 20, items: [{ id: 1, grade: 1, unlocked: true, at: 10, title: "A" }, { id: 2, grade: 2, unlocked: true, at: 20, title: "B" }, { id: 0, grade: 4, unlocked: false, title: "" , hidden: true }] },
    { source: "xenia", setId: "4D5307E6", title: "Halo 3", platform: "xbox360", unlocked: 1, total: 1, mastered: true, platinum: false, lastAt: 30, items: [{ id: 1, unlocked: true, at: 30, title: "Finish", gamerscore: 10 }] },
    { source: "steam", title: "nope", unlocked: 0, total: 1 },
  ], recent: [{ id: 1, title: "Finish", unlocked: true, at: 30, source: "xenia", setId: "4D5307E6", game: "Halo 3" }, { id: 2, title: "B", grade: 2, unlocked: true, at: 20, source: "rpcs3", setId: "NPWR00001_00", game: "Demon's Souls" }] });
  assert.equal(summary.games.length, 2, "unknown sources dropped");
  const shortcuts = [{ appid: 0x80000001, name: "Halo 3 (USA)" }, { appid: 0x80000002, name: "Demons Souls" }];
  const rows = ach.homeUnlocks(summary, title => ach.shortcutFor(title, shortcuts));
  assert.equal(rows[0].tier, "mastered", "the unlock that completed Halo 3");
  assert.equal(rows[0].appId, 0x80000001);
  assert.equal(rows[1].tier, "rare");
  assert.deepEqual(plain(ach.homeProgress(summary).map(row => row.game)), ["Demon's Souls"]);
  assert.equal(ach.gameForPage(summary, { name: "Halo 3", platform: "xbox360" })?.setId, "4D5307E6");
  assert.equal(ach.gameForPage(summary, { name: "Halo 3", platform: "ps3" }), undefined);
});

test("Achievement Companion: the note shows only when it is loaded and Core's sources are on", () => {
  assert.equal(ach.companionLoaded({ plugins: [{ name: "Achievement Companion" }] }), true);
  assert.equal(ach.companionLoaded({ plugins: [{ name: "Achievement Companion" }], disabledPlugins: ["Achievement Companion"] }), false);
  assert.equal(ach.companionLoaded({ plugins: [{ name: "Other" }] }), false);
  assert.equal(ach.companionNoteWanted(false, true), false);
  assert.equal(ach.companionNoteWanted(true, true), true);
  const ui = source("Core3504AchieveUi.tsx");
  assert.match(ui, /Navigation\?\.Navigate\?\.\(PLUGIN_LIST_PATH\)/);
  assert.equal(ach.PLUGIN_LIST_PATH, "/decky/settings/plugins");
  assert.doesNotMatch(ui, /setPluginEnabled|disablePlugin|uninstall/i, "Core never changes the other plugin");
});

test("online accounts: a read-only model, off, no sign-in or token code", () => {
  assert.equal(ach.ONLINE_ENABLED_IN_THIS_BUILD, false);
  const titles = ach.cleanOnlineTitles("psn", [{ title: "Astro Bot", earned: 10, total: 40, accessToken: "x" }, { title: "", earned: 1, total: 2 }]);
  assert.deepEqual(plain(titles.map(t => [t.title, t.progress])), [["Astro Bot", 25]]);
  assert.equal(JSON.stringify(titles).includes("accessToken"), false);
  for (const file of ["core3504Achieve.ts", "Core3504AchieveUi.tsx"]) assert.doesNotMatch(source(file), /npsso|refresh_token|oauth|password/i, file);
  const py = plugin("quick_settings/core_achievement_sources.py");
  assert.match(py, /values\["online"\] = False/);
});

test("tour: achievementSources3504 records sources, emulators and unlocks", () => {
  const check = ach.check3504Achieve({ summary: ach.cleanSummary({ enabled: true, games: [{ source: "rpcs3", title: "G", unlocked: 1, total: 2, items: [] }], recent: [] }),
    emulators: [{ id: "rpcs3", found: true }, { id: "xenia", found: false }], toasts: { polls: 3, shown: 1 } });
  assert.equal(check.id, "achievementSources3504");
  assert.equal(check.ok, true);
  assert.match(check.where, /emulators detected: rpcs3; rpcs3 1 set\(s\) 1 unlock\(s\)/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3504Achieve\(\), \/\/ 3\.5\.4/);
});

test("words: 12 languages with every key, no plumbing words and no grade names", () => {
  assert.deepEqual([...words.achieveLanguages3504].sort(), [...toastLocale.toastWordLanguages].sort());
  const keys = Object.keys(words.achieveWords3504("en"));
  for (const language of words.achieveLanguages3504) {
    const set = words.achieveWords3504(language);
    assert.deepEqual(Object.keys(set), keys, language);
    for (const value of Object.values(set)) { assert.ok(value, language); assert.doesNotMatch(value, /Decky|Playhub|RetroAchievements/, language); }
  }
  assert.equal(words.fill3504("{a} of {b}", { a: 1, b: 2 }), "1 of 2");
});

test("wiring: backend callables, settings, Home, the toasts, the shipped copy", () => {
  const main = plugin("main.py");
  for (const name of ["core_achsrc_state", "core_achsrc_save", "core_achsrc_summary", "core_achsrc_poll", "core_achsrc_popups"]) {
    assert.match(main, new RegExp(`async def ${name}\\(`));
  }
  assert.equal(readFileSync(join(here, "..", "main.py"), "utf8"), readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py"), "utf8"));
  assert.equal(readFileSync(join(here, "..", "quick_settings", "core_achievement_sources.py"), "utf8"),
    readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "core_achievement_sources.py"), "utf8"));
  assert.match(source("CoreFoldSettings.tsx"), /<AchievementSourcesSettings locale=\{locale\} \/>/);
  assert.match(source("index.tsx"), /deferHook\("Console achievements", \(\) => installLocalAchievements\(/);
  assert.match(source("CoreAchievementsTab.tsx"), /\.\.\.local\.recent\]/);
  assert.match(source("coreToastStyle.ts"), /const own = isRarityTier\(payload\?\.tier\)/);
  // RetroAchievements is not duplicated here.
  assert.doesNotMatch(source("core3504Achieve.ts") + source("Core3504AchieveUi.tsx"), /__eternalCollectorAchievements|getLiveUnlocks/);
});

test("design brief: crimson and the #4B545D plate, no Steam blue, no :has(), no [class*=], never the word for the third grade's metal", () => {
  for (const file of ["core3504Achieve.ts", "Core3504AchieveUi.tsx", "core3504AchieveLocale.ts"]) {
    const text = source(file);
    assert.doesNotMatch(text, /:has\(/, file);
    assert.doesNotMatch(text, /\[class\*=/, file);
    assert.doesNotMatch(text, /#1a9fff|#1999ff|#66c0f4/i, file);
    assert.doesNotMatch(text, /gold/i, file);
  }
  assert.match(source("Core3504AchieveUi.tsx"), /background:#4B545D/);
  assert.doesNotMatch(plugin("quick_settings/core_achievement_sources.py"), /gold/i);
});
