import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core: the Club tab (Play Retro Games Club on Home). Days-left maths, fuzzy title matching against a
// Steam library with The Collector's per-platform collections, the Jarvis brief line, availability, the 12
// languages, and the Core palette rules for the tab's styles. The feed itself is tests/test_club_feed.py.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
function load(file, stubs = {}) {
  const exports = {};
  const source = readFileSync(new URL(`../src/club/${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions }).outputText;
  const require = name => { if (name in stubs) return stubs[name]; throw new Error(`unexpected import ${name} from ${file}`); };
  vm.runInNewContext(code, { exports, require, Intl, Map, Set, Array, Object, JSON, Math, Number, String, Date, RegExp, Promise, console });
  return exports;
}

const time = load("clubTime.ts");
const match = load("clubMatch.ts");
const brief = load("clubBrief.ts");
const locale = load("clubLocale.ts");

const NOW = Date.UTC(2026, 10, 27, 8, 0); // Nov 27, 2026, 08:00 UTC: the day the site was read.
const s = ms => ms / 1000;

test("days left: whole days as the club leads with them, then the last day, then ended", () => {
  assert.deepEqual({ ...time.timeLeft(s(Date.UTC(2026, 10, 29)), NOW) }, { state: "days", days: 1 }); // 1 day 16 h
  assert.deepEqual({ ...time.timeLeft(s(Date.UTC(2026, 11, 1)), NOW) }, { state: "days", days: 3 }); // 3 days 16 h
  assert.deepEqual({ ...time.timeLeft(s(Date.UTC(2027, 0, 1)), NOW) }, { state: "days", days: 34 });
  assert.deepEqual({ ...time.timeLeft(s(NOW + 5 * 3600_000 + 1), NOW) }, { state: "last", hours: 6 });
  assert.deepEqual({ ...time.timeLeft(s(NOW + 86_400_000), NOW) }, { state: "days", days: 1 });
  assert.equal(time.timeLeft(s(NOW), NOW).state, "ended");
  assert.equal(time.timeLeft(null, NOW).state, "unknown");
  assert.equal(time.timeLeft(Number.NaN, NOW).state, "unknown");
});

test("days left reads naturally in every language, with Slavic plural forms", () => {
  assert.equal(locale.daysLeftText("en", 1), "1 day left");
  assert.equal(locale.daysLeftText("en-GB", 3), "3 days left");
  assert.equal(locale.daysLeftText("it", 2), "Mancano 2 giorni");
  assert.equal(locale.daysLeftText("ru", 1), "Остался 1 день");
  assert.equal(locale.daysLeftText("ru", 3), "Осталось 3 дня");
  assert.equal(locale.daysLeftText("ru", 5), "Осталось 5 дней");
  assert.equal(locale.daysLeftText("uk", 21), "Залишився 21 день");
  assert.equal(locale.daysLeftText("ja", 4), "残り4日");
  assert.equal(locale.daysLeftText("xx", 2), "2 days left");
});

test("updated X ago picks a sensible unit", () => {
  assert.deepEqual({ ...time.updatedAgo(s(NOW - 5 * 60_000), NOW) }, { value: -5, unit: "minute" });
  assert.deepEqual({ ...time.updatedAgo(s(NOW - 3 * 3600_000), NOW) }, { value: -3, unit: "hour" });
  assert.deepEqual({ ...time.updatedAgo(s(NOW - 3 * 86_400_000), NOW) }, { value: -3, unit: "day" });
  assert.equal(time.updatedAgo(null, NOW), null);
  assert.equal(time.formatAgo("en", { value: -3, unit: "hour" }), "3 hours ago");
});

test("title normalisation drops punctuation, The, regions and ROM tags, and folds roman numerals", () => {
  assert.equal(match.normalizeTitle("Super Metroid: GBA Edition"), "super metroid gba edition");
  assert.equal(match.normalizeTitle("Super Metroid - GBA Edition (USA) [!]"), "super metroid gba edition");
  assert.equal(match.normalizeTitle("Legend of Zelda, The - A Link to the Past (Europe) (Rev 1)"), "legend of zelda a link to the past");
  assert.equal(match.normalizeTitle("The Legend of Zelda: A Link to the Past"), "legend of zelda a link to the past");
  assert.equal(match.normalizeTitle("Pokémon Emerald (U) (V1.1)"), "pokemon emerald");
  assert.equal(match.normalizeTitle("Final Fantasy VI"), "final fantasy 6");
  assert.equal(match.normalizeTitle("Banjo & Kazooie"), "banjo and kazooie");
  assert.equal(match.normalizeTitle("Donkey Kong Country.sfc"), "donkey kong country");
});

test("similar titles match; sequels and different games do not", () => {
  assert.equal(match.titleSimilarity("Donkey Kong Country", "Donkey Kong Country (USA) (Rev 2)"), 1);
  assert.equal(match.titleSimilarity("Final Fantasy VI", "Final Fantasy 6"), 1);
  assert.ok(match.titleSimilarity("Mega Man", "MegaMan") > 0.9);
  assert.ok(match.titleSimilarity("Castlevania: Aria of Sorrow", "Castlevania - Aria of Sorow") > 0.9);
  assert.equal(match.titleSimilarity("Mega Man", "Mega Man 2"), 0);
  assert.equal(match.titleSimilarity("Mega Man X", "Mega Man X3"), 0);
  assert.equal(match.titleSimilarity("Paper Mario", "Super Mario 64"), 0);
  assert.equal(match.titleSimilarity("Galaga", "Gauge"), 0);
});

test("collections name the platform The Collector filed a shortcut under", () => {
  assert.equal(match.platformOf("SNES"), "SNES");
  assert.equal(match.platformOf("RomM: Super Nintendo"), "SNES");
  assert.equal(match.platformOf("Nintendo Entertainment System"), "NES");
  assert.equal(match.platformOf("Game Boy Advance"), "GBA");
  assert.equal(match.platformOf("Nintendo 64"), "N64");
  assert.equal(match.platformOf("PlayStation 2"), "PS2");
  assert.equal(match.platformOf("Favourites"), "");
  assert.equal(match.platformKey("GBA romhack"), "GBA");
});

test("a pick matches the shortcut on its platform first, never a shortcut filed under another platform", () => {
  const library = [
    { appId: 10, name: "Mega Man Legacy Collection", shortcut: false, platforms: [] },
    { appId: 2147483650, name: "Mega Man (USA)", shortcut: true, platforms: ["NES"] },
    { appId: 2147483651, name: "Mega Man", shortcut: true, platforms: ["GB"] },
    { appId: 2147483652, name: "Mega Man 2 (USA)", shortcut: true, platforms: ["NES"] },
    { appId: 2147483653, name: "Paper Mario", shortcut: true, platforms: [] },
    { appId: 20, name: "Paper Mario", shortcut: false, platforms: [] },
    { appId: 30, name: "Donkey Kong Country", shortcut: false, platforms: [] },
    { appId: 2147483654, name: "Super Metroid - GBA Edition", shortcut: true, platforms: ["SNES"] },
  ];
  assert.equal(match.matchPick({ title: "Mega Man", platform: "NES" }, library).appId, 2147483650);
  assert.equal(match.matchPick({ title: "Paper Mario", platform: "N64" }, library).appId, 2147483653);
  assert.equal(match.matchPick({ title: "Donkey Kong Country", platform: "SNES" }, library).appId, 30);
  // The romhack is a GBA pick; a shortcut filed under SNES is a different game.
  assert.equal(match.matchPick({ title: "Super Metroid: GBA Edition", platform: "GBA" }, library), null);
  assert.equal(match.matchPick({ title: "Kirby's Pinball Land", platform: "GB" }, library), null);
});

test("Jarvis's brief line: the nearest unbeaten pick ending within three days, or null", () => {
  const picks = [
    { kind: "week", slug: "mega-man-nes", ends_at: s(Date.UTC(2026, 10, 29)) },
    { kind: "month", slug: "donkey-kong-country-snes", ends_at: s(Date.UTC(2026, 11, 1)) },
    { kind: "season", slug: "paper-mario-n64", ends_at: s(Date.UTC(2027, 0, 1)) },
  ];
  assert.equal(brief.briefLineFor({ picks }, NOW), "One day left on this week's pick.");
  assert.equal(brief.briefLineFor({ picks }, NOW - 86_400_000), "Two days left on this week's pick.");
  assert.equal(brief.briefLineFor({ picks }, Date.UTC(2026, 10, 28, 12)), "Last day for this week's pick.");
  assert.equal(brief.briefLineFor({ picks, member: { beaten_slugs: ["mega-man-nes"] } }, NOW), "Three days left on this month's pick.");
  assert.equal(brief.briefLineFor({ picks: [picks[2]] }, NOW), null);
  assert.equal(brief.briefLineFor({ picks: [{ kind: "special", label: "Christmas Special", ends_at: s(NOW + 2 * 86_400_000 + 1) }] }, NOW), "Two days left on the Christmas Special.");
  assert.equal(brief.briefLineFor(null, NOW), null);
});

test("availability: off when the setting is off, and until there is club data", () => {
  let state = { settings: null, feed: null, loading: false, failed: false };
  let loads = 0;
  const store = { clubState: () => state, ensureClubLoaded: () => { loads++; return null; } };
  const available = load("clubAvailable.ts", { "./clubStore": store });
  assert.equal(available.clubAvailable(), false);
  assert.equal(loads, 1);
  const snapshot = { picks: [{ kind: "week", title: "Mega Man" }] };
  state = { ...state, settings: { enabled: true, display_name: "" }, feed: { enabled: true, snapshot: { picks: [] } } };
  assert.equal(available.clubAvailable(), false);
  state = { ...state, feed: { enabled: true, snapshot, stale: true } };
  assert.equal(available.clubAvailable(), true, "stale cached data still counts");
  state = { ...state, settings: { enabled: false, display_name: "" } };
  assert.equal(available.clubAvailable(), false);
  state = { ...state, settings: { enabled: true, display_name: "" }, feed: { enabled: false, snapshot: null } };
  assert.equal(available.clubAvailable(), false);
});

test("every language has every string, and the setting is on by default in the backend", () => {
  const en = locale.clubCopy("en");
  assert.equal(locale.clubLanguages.length, 12);
  for (const language of locale.clubLanguages) {
    const copy = locale.clubCopy(language);
    for (const key of Object.keys(en)) assert.ok(copy[key], `${language}.${key}`);
    assert.ok(copy.updated.includes("{ago}"), `${language}.updated keeps {ago}`);
    assert.ok(copy.rankOf.includes("{rank}") && copy.rankOf.includes("{of}"), `${language}.rankOf`);
    assert.ok(copy.notFound.includes("{name}"), `${language}.notFound`);
  }
  assert.equal(locale.clubCopy("pt-BR").play, "Jogar");
  assert.equal(locale.clubCopy("ua").tab, "Клуб");
  const backend = readFileSync(new URL("../quick_settings/club_feed.py", import.meta.url), "utf8");
  assert.match(backend, /return \{"enabled": True, "display_name": ""\}/);
});

test("the tab follows the Core palette and the approved board (3.3.15, HomeClubV2): lift without outline, square cards, the club's box art, no refresh", () => {
  const source = readFileSync(new URL("../src/club/ClubTab.tsx", import.meta.url), "utf8");
  // 3.4.10: the focus standard's line underneath (grey fill, crimson line), no lift, no outline, no shadow.
  assert.match(source, /\.ph-club-lift\.gpfocus,\.ph-club-lift:focus-visible\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/, "the standard's line underneath");
  assert.doesNotMatch(source, /\.ph-club-card\.gpfocus,\.ph-club-card:focus-visible\{box-shadow/, "no shadow on focus");
  assert.match(source, /\.ph-club-card\{height:auto;min-height:\$\{CLUB_LAYOUT\.cardVh\}vh;border-radius:\$\{CORE_RADII\.panel\}px;/, "3.4.6 (14b): cards on the panel radius; 3.4.9: the card holds its text");
  assert.match(source, /\.ph-club-picks\{display:grid;grid-auto-flow:column;grid-auto-columns:minmax\(0,1fr\)/, "one column per pick, however many");
  assert.doesNotMatch(source, /copy\.refresh|copy\.saved|loadClub\(true\)/, "no refresh button and no saved-data line");
  // Focus: the first pick first; picks, then the three boxes, each row left to right. 3.3.15: no inline buttons (the
  // footer names X, Y and A).
  assert.match(source, /<PickCard [^>]*first=\{index === 0\}/);
  assert.match(source, /autoFocus=\{first\}/);
  const order = ["ph-club-picks", "ph-club-boxes"].map(name => source.indexOf(`<Focusable className="${name}" flow-children="row"`));
  assert.ok(order.every(at => at > 0) && order[0] < order[1], "picks, boxes; each a row");
  assert.doesNotMatch(source, /ph-club-actions|ph-club-key/, "no inline X / Y buttons");
  assert.equal((source.match(/className="ph-club-box ph-club-lift" focusable=\{true\}/g) ?? []).length, 3, "every box is focusable");
  assert.match(source, /onSecondaryButton=\{[^}]*onLog\(\)/, "X logs the focused pick");
  assert.match(source, /onOptionsButton=\{match \? [^}]*onOpen\(\)/, "Y opens it in the Library");
  assert.match(source, /copy\.unreachable/, "the club unreachable: one line");
  assert.match(source, /<CoreStars \/>/);
  assert.match(source, /export const CLUB_SITE_ART_ALLOWED = true;/);
  assert.doesNotMatch(source, /copy\.updated/, "no \"Updated N minutes ago\" text (3.3.8)");
  assert.doesNotMatch(source, /#[0-9a-fA-F]{6}/, "colours come from corePalette");
});

const assemble = load("clubAssemble.ts");

function bridgeHost(openClubCompletion, version = 1) {
  const listeners = new Map();
  return {
    __eternalAssemble: openClubCompletion === undefined ? undefined : { version, openClubCompletion },
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: (name, fn) => { if (listeners.get(name) === fn) listeners.delete(name); },
    fire: name => listeners.get(name)?.(),
    listeners,
  };
}

test("Assemble bridge: found only when it is published with version 1 or later and the function", () => {
  assert.equal(assemble.assembleBridge(undefined), null);
  assert.equal(assemble.assembleBridge(bridgeHost(undefined)), null);
  assert.equal(assemble.assembleBridge(bridgeHost(async () => ({}), 0)), null);
  assert.equal(assemble.assembleBridge({ __eternalAssemble: { version: 1 } }), null);
  assert.ok(assemble.assembleBridge(bridgeHost(async () => ({}))));
  assert.ok(assemble.assembleBridge(bridgeHost(async () => ({}), 2)));
  const throwing = { get __eternalAssemble() { throw new Error("gone"); } };
  assert.equal(assemble.assembleBridge(throwing), null);
});

test("Assemble bridge: event codes come from the feed or the pick's kind", () => {
  assert.equal(assemble.assembleEventFor({ kind: "week" }), "gotw");
  assert.equal(assemble.assembleEventFor({ kind: "month" }), "gotm");
  assert.equal(assemble.assembleEventFor({ kind: "romhack" }), "rhotm");
  assert.equal(assemble.assembleEventFor({ kind: "season" }), "gots");
  assert.equal(assemble.assembleEventFor({ kind: "special", event: "special" }), "special");
  assert.equal(assemble.assembleEventFor({ kind: "week", event: "bogus" }), "gotw");
  assert.equal(assemble.assembleEventFor({ kind: "other" }), null);
  assert.equal(assemble.assembleEventFor(null), null);
});

test("Log completion asks Assemble to open the thread and passes its answer through", async () => {
  const calls = [];
  const ok = bridgeHost(async request => { calls.push(request); return { success: true, opened: "thread" }; });
  assert.deepEqual({ ...await assemble.openClubCompletion({ event: "gotw", title: "Mega Man" }, ok) }, { success: true, opened: "thread" });
  assert.deepEqual(calls.map(call => ({ ...call })), [{ event: "gotw", title: "Mega Man" }], "no RA username unless given");
  const channel = bridgeHost(async () => ({ success: true, opened: "channel" }));
  assert.equal((await assemble.openClubCompletion({ event: "special", title: "A Christmas Hack" }, channel)).opened, "channel");
  const refused = bridgeHost(async () => ({ success: false, reason: "not_signed_in", message: "Sign in to Discord in Assemble first." }));
  assert.deepEqual({ ...await assemble.openClubCompletion({ event: "gotm", title: "Donkey Kong Country" }, refused) },
    { success: false, reason: "not_signed_in", message: "Sign in to Discord in Assemble first." });
  const throws = bridgeHost(async () => { throw new Error("Discord view closed"); });
  assert.deepEqual({ ...await assemble.openClubCompletion({ event: "gots", title: "Paper Mario" }, throws) },
    { success: false, reason: "bridge_error", message: "Discord view closed" });
  const odd = bridgeHost(async () => "yes");
  assert.equal((await assemble.openClubCompletion({ event: "gotw", title: "Mega Man" }, odd)).reason, "bad_reply");
  assert.equal((await assemble.openClubCompletion({ event: "gotw", title: "Mega Man" }, bridgeHost(undefined))).reason, "assemble_unavailable");
  assert.equal((await assemble.openClubCompletion({ event: "nope", title: "Mega Man" }, ok)).reason, "invalid_request");
  assert.equal(calls.length, 1, "an invalid request never reaches Assemble");
});

test("Assemble's ready event is heard and the listener can be removed", () => {
  const target = bridgeHost(async () => ({ success: true, opened: "thread" }));
  let heard = 0;
  const stop = assemble.subscribeAssemble(() => heard++, target);
  target.fire("eternal_assemble_ready");
  assert.equal(heard, 1);
  stop();
  assert.equal(target.listeners.size, 0);
  assert.equal(typeof assemble.subscribeAssemble(() => {}, undefined), "function");
});

test("the Club tab offers Log completion only with the bridge and sends nothing itself", () => {
  const source = readFileSync(new URL("../src/club/ClubTab.tsx", import.meta.url), "utf8");
  assert.match(source, /if \(!bridge \|\| !event\) \{ setStatus\(\{ error: false, text: `\$\{copy\.logUnavailable\}: \$\{CLUB_COMPLETION_COMMAND\}` \}\); return; \}/,
    "without Assemble, the command to type instead");
  assert.match(source, /openClubCompletion\(\{ event, title: pick\.title \}\)/);
  assert.match(source, /result\.message \|\| copy\.logFailed/, "Assemble's own message on failure");
  assert.match(source, /subscribeAssemble\(/);
  const bridge = readFileSync(new URL("../src/club/clubAssemble.ts", import.meta.url), "utf8");
  assert.doesNotMatch(bridge, /sendMessage|\.send\(|fetch\(|discord\.com\/api/i, "Core never sends to Discord");
});
