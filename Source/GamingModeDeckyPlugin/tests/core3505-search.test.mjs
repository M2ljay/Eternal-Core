// Eternal Core 3.5.5 (Mark V Wave 1): Search everything and plain-English error toasts with Ask Jarvis
// (docs/eternal/CORE-UI.md "3.5.5 Search everything and error toasts"). The pure halves (core3505Search.ts,
// core3505Errors.ts) are loaded alone; the drawing, the runtime and the wiring are read from the sources. Regexes that
// read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plugin = (file) => readFileSync(join(here, "..", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", "..", file), "utf8");
const search = loadTs("core3505Search.ts", {}, new Map());
const errors = loadTs("core3505Errors.ts", {}, new Map());
const plain = (value) => JSON.parse(JSON.stringify(value));
const LANGS = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

// A fake clock for the session: schedule() queues, tick() runs what is due.
function fakeClock() {
  let now = 0; let jobs = [];
  return {
    schedule: (run, ms) => { const job = { at: now + ms, run, live: true }; jobs.push(job); return () => { job.live = false; }; },
    async tick(ms) { now += ms; const due = jobs.filter(job => job.live && job.at <= now); jobs = jobs.filter(job => !due.includes(job)); for (const job of due) { job.live = false; job.run(); } await new Promise(done => setImmediate(done)); },
  };
}

// ---- Matching ----

test("Search: initials, accents, word starts and one typo find the game; nonsense does not", () => {
  const score = search.matchScore;
  assert.ok(score("rdr2", "Red Dead Redemption 2") >= 850, "rdr2");
  assert.ok(score("gta5", "Grand Theft Auto V") >= 850, "gta5 (Roman numeral counts as its number)");
  assert.ok(score("ff7", "Final Fantasy VII") >= 850, "ff7");
  assert.ok(score("pokemon", "Pokémon Emerald") >= 900, "accent-insensitive");
  assert.ok(score("POKÉMON", "pokemon emerald") >= 900, "both sides folded");
  assert.ok(score("zelda", "The Legend of Zelda: Breath of the Wild") >= 800, "a word start");
  assert.ok(score("eldn", "Elden Ring") >= 500, "one typo");
  assert.ok(score("legend wild", "The Legend of Zelda: Breath of the Wild") >= 700, "every word a prefix, any order");
  assert.equal(score("sound", "Sound"), 1000);
  assert.equal(score("", "Sound"), 0);
  assert.equal(score("qqqq", "Red Dead Redemption 2"), 0);
  assert.ok(score("red", "Red Dead Redemption 2") > score("red", "Dead Red Planet Remastered"), "a title that starts with it wins");
  assert.equal(search.foldText("Ōkami™ HD — Straße"), "okami hd strasse");
  assert.equal(search.initialsOf(search.foldText("Grand Theft Auto V")), "gta5");
  assert.equal(search.editDistance("helo", "halo", 1), 1);
});

test("Search: groups ranked best match first, each capped, Ask Jarvis always last", () => {
  const items = [
    ...search.settingsItems("en"), ...search.steamSettingsItems("en"), ...search.quickItems("en"),
    { id: "app:1", group: "games", title: "Red Dead Redemption 2", action: { kind: "game", appid: 1 } },
    { id: "app:2", group: "roms", title: "Red Faction", action: { kind: "game", appid: 2 } },
  ];
  const rdr = search.rankResults("rdr2", items);
  assert.deepEqual(rdr.map(group => group.group), ["games", "jarvis"]);
  assert.equal(rdr.at(-1).items[0].action.kind, "jarvis");
  assert.equal(rdr.at(-1).items[0].action.query, "rdr2");
  const sound = search.rankResults("sound", items);
  assert.equal(sound[0].group, "settings", "Core's Sound page is the exact match");
  assert.equal(sound[0].items[0].title, "Sound");
  assert.equal(sound.at(-1).group, "jarvis");
  for (const group of sound) assert.ok(group.items.length <= search.GROUP_LIMITS[group.group], group.group);
  assert.deepEqual(search.rankResults("   ", items), [], "no query, no results (not even Ask Jarvis)");
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `g${i}`, group: "games", title: `Halo ${i}`, action: { kind: "game", appid: i + 1 } }));
  assert.equal(search.rankResults("halo", many)[0].items.length, search.GROUP_LIMITS.games);
  assert.match(search.rankResults("wifi", items, "it").at(-1).items[0].title, /Chiedi a Jarvis/);
});

test("Search: Core settings by name and synonym jump to the row; Steam pages by route; Quick Access panes", () => {
  const items = search.settingsItems("en");
  const top = (query) => search.rankResults(query, items)[0]?.items[0];
  assert.equal(top("task manager").action.row, "task-manager");
  assert.equal(top("task manager").action.sub, "tasks");
  assert.equal(top("kill process").action.row, "task-manager", "by synonym");
  assert.equal(top("weather").action.anchor, "[data-core-weather-head]");
  assert.equal(top("toast position").action.page, "notifications");
  assert.equal(top("recent problems").action.anchor, "[data-core-errors-3505]");
  const german = search.settingsItems("de");
  assert.equal(search.rankResults("aufgaben", german).length > 0, true);
  assert.equal(search.rankResults("Task-Manager", german)[0].items[0].action.row, "task-manager");
  // Every page a row names exists, and every page openCoreSettings knows.
  const pages = new Set(search.SETTINGS_PAGES_3505.map(page => page.page));
  for (const row of search.SETTINGS_ROWS_3505) assert.ok(pages.has(row.page), row.id);
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  for (const page of pages) assert.ok(model.CORE_GROUP.includes(page) || model.MERGED_CATEGORIES.some(entry => entry.category === page), page);
  for (const row of search.SETTINGS_ROWS_3505) {
    if (row.sub) assert.ok(["status", "tasks", "tools", "advanced"].includes(row.sub), row.id);
    if (row.anchor) assert.doesNotMatch(row.anchor, /:has\(|\[class\*=/, row.id);
  }
  // Steam's own titles (as the settings merge records them) win over the English list; Core's pages never appear.
  const steam = search.steamSettingsItems("en", [{ title: "Anzeige", route: "/settings/display" }, { title: "Core", route: "/settings/core-voice", identifier: "core-voice" }, { title: "Ton", route: "/settings/audio", merged: "sound" }]);
  assert.equal(steam.find(item => item.id === "steam:display").title, "Anzeige");
  assert.ok(!steam.some(item => item.title === "Core"));
  assert.equal(steam.find(item => item.id === "steam:internet").action.route, "/settings/internet");
  const quick = search.quickItems("en", { gameRunning: false });
  assert.ok(!quick.some(item => item.id === "quick:game"), "Game settings only while a game runs");
  assert.ok(search.quickItems("en", { gameRunning: true }).some(item => item.id === "quick:game"));
  assert.equal(quick.find(item => item.id === "quick:players").action.pane, "players");
  assert.equal(quick.find(item => item.id === "quick:jarvis").action.tab, 0x4A5256);
});

test("Search words and catalogue names: Core's 12 languages, no plumbing", () => {
  const english = search.searchWords3505("en");
  for (const lang of LANGS) {
    const words = search.searchWords3505(lang);
    for (const key of Object.keys(english)) {
      assert.equal(typeof words[key], "string", `${lang}.${key}`);
      assert.ok(words[key].trim(), `${lang}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|homebrew|RomM|Forge\b|callable/i, `${lang}.${key}`);
    }
    assert.ok(words.askJarvis.includes("{q}") && words.noResults.includes("{q}") && words.modsFor.includes("{game}"), lang);
  }
  assert.equal(search.searchWords3505("ua").title, search.searchWords3505("uk").title);
  for (const entry of [...search.SETTINGS_PAGES_3505, ...search.SETTINGS_ROWS_3505]) {
    assert.equal(entry.names.length, 12, entry.page ?? entry.id);
    for (const name of entry.names) assert.ok(name && name.trim(), entry.page ?? entry.id);
  }
});

// ---- The session ----

test("Search session: debounced while typing, every source at once, a failing or slow source is 'unavailable'", async () => {
  const clock = fakeClock();
  let calls = 0;
  const sources = [
    { group: "games", key: "games", items: () => { calls++; return [{ id: "a", group: "games", title: "Hades", action: { kind: "game", appid: 1 } }]; } },
    { group: "music", key: "music", items: () => { throw new Error("Awesome Mix is not loaded"); } },
    { group: "mods", key: "mods", items: () => new Promise(() => {}) },
    { group: "settings", key: "settings", items: () => Promise.resolve(search.settingsItems("en")) },
  ];
  const session = search.createSearchSession({ sources, locale: () => "en", schedule: clock.schedule, debounceMs: 180, timeoutMs: 1500 });
  session.set("h"); session.set("ha"); session.set("had");
  await clock.tick(100);
  assert.equal(calls, 0, "nothing asked while the user types");
  await clock.tick(100);
  assert.equal(calls, 1, "asked once, after the pause");
  assert.equal(session.get().status, "searching");
  await clock.tick(1600);
  const state = session.get();
  assert.equal(state.status, "done");
  assert.equal(state.query, "had");
  assert.deepEqual(plain(state.sources), { games: "ok", music: "unavailable", mods: "unavailable", settings: "ok" });
  assert.equal(state.groups[0].items[0].title, "Hades");
  assert.equal(state.groups.at(-1).group, "jarvis");
  assert.equal(search.sourcesLine(state.sources), "games:ok mods:unavailable music:unavailable settings:ok");
  session.set("");
  await clock.tick(1);
  assert.equal(session.get().status, "idle");
  assert.deepEqual(session.get().groups, []);
  session.stop();
});

test("Search session: a slower, older query never overwrites a newer one", async () => {
  const clock = fakeClock();
  const waits = [];
  const source = { group: "games", key: "games", items: (q) => new Promise(done => waits.push(() => done([{ id: q, group: "games", title: q, action: { kind: "game", appid: 1 } }]))) };
  const session = search.createSearchSession({ sources: [source], locale: () => "en", schedule: clock.schedule });
  const first = session.now("halo");
  const second = session.now("hades");
  waits[1](); await second;
  waits[0](); await first;
  assert.equal(session.get().query, "hades");
  session.stop();
});

// ---- The sheet and the tour check ----

test("Search and error sheets: Option B (crimson, the #4B545D plate), no relational or substring selectors, no Steam blue", () => {
  const css = search.search3505Css({ focusRow: "background:#4B545D!important", focusUnder: "box-shadow:inset 0 -2px #E0314A", gutterPx: 16 });
  const errCss = errors.errors3505Css({ focusUnder: "box-shadow:inset 0 -2px #E0314A" });
  for (const sheet of [css, errCss]) {
    assert.doesNotMatch(sheet, /:has\(|\[class\*=|\[class\^=/);
    assert.doesNotMatch(sheet, /#1a9fff|#1999ff|#3d6c8d|#66c0f4|#2f89bc|#23262e/i, "no Steam blue");
    assert.match(sheet, /#E0314A/);
  }
  assert.match(css, /#4B545D/);
  assert.match(css, /\.core-se-row\.gpfocus/);
  for (const file of ["core3505Search.ts", "core3505SearchRuntime.ts", "CoreSearch3505.tsx", "core3505Errors.ts", "core3505ErrorsRuntime.ts", "CoreErrors3505.tsx"]) {
    assert.doesNotMatch(source(file), /\bgold\b/i, `${file}: no "gold"`);
  }
});

function dom(html) {
  const window = new JSDOM(`<!doctype html><body>${html}</body>`).window;
  window.Element.prototype.getBoundingClientRect = function () { return { width: 300, height: 40, top: 0, left: 0, right: 300, bottom: 40 }; };
  return window.document;
}
test("Tour: searchEverything3505 records the sources and the sample's groups; Ask Jarvis must be last", () => {
  const row = (id, action) => `<button data-core-search-result="${id}" data-core-search-action="${action}"></button>`;
  const good = dom(`<div data-core-search-3505="qam" data-core-search-query="sound" data-core-search-status="done" data-core-search-sources="games:ok music:unavailable">
    <div data-core-search-group="settings"></div>${row("s", "core-settings")}<div data-core-search-group="jarvis"></div>${row("j", "jarvis")}</div>`);
  const [ok] = search.checksSearch3505(good);
  assert.equal(ok.id, "searchEverything3505");
  assert.equal(ok.ok, true);
  assert.match(ok.where, /games:ok music:unavailable/);
  assert.match(ok.where, /settings > jarvis/);
  const wrong = dom(`<div data-core-search-3505="qam" data-core-search-query="x" data-core-search-status="done"><div data-core-search-group="jarvis"></div><div data-core-search-group="games"></div>${row("g", "game")}</div>`);
  assert.equal(search.checksSearch3505(wrong)[0].ok, false);
  const bare = dom(`<div data-core-search-3505="qam" data-core-search-query="x" data-core-search-status="done"><div data-core-search-group="jarvis"></div><button data-core-search-result="j"></button></div>`);
  assert.match(search.checksSearch3505(bare)[0].why, /without an action/);
  assert.deepEqual(search.checksSearch3505(dom("<div></div>")), [], "no panel, no verdict");
  assert.equal(search.SEARCH_SAMPLE_QUERY, "sound");
  search.requestSearchQuery("halo");
  assert.equal(search.takeSearchQuery(), "halo");
  assert.equal(search.takeSearchQuery(), undefined);
});

// ---- Error toasts: the catalogue and the classifier ----

test("Errors: the catalogue in Core's 12 languages, no plumbing, the unknown line carries its code", () => {
  assert.deepEqual(errors.errorCatalogueProblems(), []);
  for (const lang of LANGS) {
    const lines = errors.errorLines3505(lang);
    for (const key of errors.ERROR_KEYS_3505) assert.ok(lines[key].trim(), `${lang}.${key}`);
    const words = errors.errorWords3505(lang);
    for (const key of Object.keys(errors.errorWords3505("en"))) assert.ok(String(words[key]).trim(), `${lang}.${key}`);
  }
  assert.equal(errors.errorLine3505("homeServer", "E-HOME", "en"), "Couldn't reach the home server. Check it's on.");
  assert.equal(errors.errorLine3505("unknown", "E-1A2B", "en"), "Something went wrong (E-1A2B).");
  assert.match(errors.errorLine3505("unknown", "E-1A2B", "ja"), /E-1A2B/);
});

test("Errors: raw errors become one catalogue entry and a short code", () => {
  const c = (raw, ctx) => plain(errors.classifyError(raw, ctx));
  assert.equal(c(new TypeError("Failed to fetch"), { source: "agent" }).key, "agent");
  assert.equal(c(new Error("connect ECONNREFUSED 127.0.0.1:47991")).key, "agent");
  assert.equal(c({ success: false, reason: "server_unreachable", message: "x" }, { source: "collector" }).code, "E-HOME-SERVER_UNREACHABLE");
  assert.equal(c("Couldn't reach http://serverv3:8123 (Home Assistant)").key, "homeAssistant");
  assert.equal(c("HTTP 401 Unauthorized").code, "E-AUTH-401");
  assert.equal(c(new Error("ENOSPC: no space left on device")).code, "E-DISK-ENOSPC");
  assert.equal(c("PermissionError: [Errno 13] Permission denied").key, "permission");
  assert.equal(c("urlopen error timed out").key, "timeout");
  assert.equal(c("getaddrinfo ENOTFOUND github.com").key, "network");
  assert.equal(c({ error: "unreachable" }, { source: "jarvis" }).key, "jarvis");
  assert.equal(c({ eresult: 15 }, { source: "steam" }).code, "E-STEAM-ER15");
  assert.equal(c("Traceback (most recent call last): File main.py", { source: "backend" }).key, "plugin");
  assert.equal(c("Failed to install plugin: bad zip").key, "pluginInstall");
  const unknown = c("the flux capacitor wobbled");
  assert.equal(unknown.key, "unknown");
  assert.match(unknown.code, /^E-[0-9A-F]{4}$/);
  assert.equal(c("the flux capacitor wobbled").code, unknown.code, "the same unknown error, the same code");
  assert.equal(errors.rawErrorText({ reason: "x", token: "SECRET", nested: { password: "p" } }), "reason=x", "only the error fields of an answer are read");
});

// ---- Redaction ----

test("Redaction: tokens, keys, auth headers, cookies, JWTs and long opaque strings never leave", () => {
  const r = (text) => errors.redactText(text);
  assert.equal(r("Authorization: Bearer abcdefghijklmnop"), "Authorization: ***");
  assert.equal(r("curl -H 'x-api-key: sk-ant-api03-AAAAAAAAAAAAAAAAAAAA'"), "curl -H 'x-api-key: ***'");
  assert.equal(r('{"token":"abc123def456"}'), '{"token":"***"}');
  assert.equal(r("password=hunter22&user=me"), "password=***&user=me");
  assert.equal(r("Cookie: session=abcdef; theme=dark"), "Cookie: ***; theme=dark");
  assert.equal(r("key ghp_ABCDEFGHIJKLMNOPQRSTUV1234 leaked"), "key *** leaked");
  assert.equal(r("jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlMTIz end"), "jwt *** end");
  assert.equal(r("hash 0123456789abcdef0123456789abcdef01"), "hash ***");
  assert.equal(r("blob QWxhZGRpbjpvcGVuIHNlc2FtZQ9xYmFzZTY0aXNoc3RyaW5nMTIzNDU2"), "blob ***");
  assert.equal(r("HTTP 503 from agent"), "HTTP 503 from agent", "plain text untouched");
});
test("Redaction: URLs lose user info, query and fragment; user-profile paths shorten to ~; e-mails masked", () => {
  const r = (text, home) => errors.redactText(text, { home });
  assert.equal(r("GET https://user:pw@romm.local:8080/api/roms?api_key=1&x=2#top 404"), "GET https://romm.local:8080/api/roms 404");
  assert.equal(r("http://serverv3:8123/api/states"), "http://serverv3:8123/api/states", "a URL without a query is kept");
  assert.equal(r("C:\\Users\\Alex\\AppData\\Roaming\\GamingMode\\agent.log"), "~\\AppData\\Roaming\\GamingMode\\agent.log");
  assert.equal(r("c:/users/alex/Documents/x.txt"), "~/Documents/x.txt");
  assert.equal(r("open /home/alex/.config/x failed"), "open ~/.config/x failed");
  assert.equal(r("D:\\Games\\Steam\\steamapps"), "D:\\Games\\Steam\\steamapps", "a path outside the profile is kept");
  assert.equal(r("E:\\Profiles\\alex\\save.dat", "E:\\Profiles\\alex"), "~\\save.dat", "the profile folder the backend names");
  assert.equal(r("mail alex@example.com now"), "mail ***@*** now");
  assert.deepEqual(errors.redactionSelfTest(), { ok: true });
  assert.equal(errors.redactionSelfTest(text => text).ok, false, "an identity 'redaction' fails the self-test");
});
test("Redaction: the log lines for Jarvis are redacted, capped and the newest kept", () => {
  const lines = Array.from({ length: 50 }, (_, i) => `line ${i} token=SECRET${i}`);
  const out = errors.redactLines(lines, { limit: 5 });
  assert.equal(out.length, 5);
  assert.equal(out.at(-1), "line 49 token=***");
  assert.ok(out.every(line => !line.includes("SECRET")));
  assert.ok(errors.redactLines(["x".repeat(5000)], { lineChars: 100 })[0].length <= 100);
  assert.ok(errors.redactLines(lines, { limit: 60, maxChars: 300 }).join("\n").length <= 360);
  assert.deepEqual(errors.redactLines("a\r\nb\r\n", { limit: 5 }), ["a", "b"], "a CRLF text splits into lines");
});
test("Redaction: the backend's Python copy agrees with the frontend's on the self-test sample", (t) => {
  const python = ["python3", "python"].find(name => { try { return spawnSync(name, ["--version"]).status === 0; } catch { return false; } });
  if (!python) { t.skip("no Python here"); return; }
  const script = [
    "import re, os, sys, json",
    "src = open(sys.argv[1], encoding='utf-8').read()",
    "ns = {'re': re, 'os': os}",
    "exec(src[src.index('_CORE_LOGS_SECRET = re.compile('):src.index('def _error_log_lines(')], ns)",
    "print(json.dumps([ns['_error_redact'](line) for line in json.loads(sys.stdin.read())]))",
  ].join("\n");
  const sample = [...errors.REDACTION_SAMPLE_3505, "Bearer abcdefghijkl", "C:\\Users\\Alex\\x.log"];
  const run = spawnSync(python, ["-I", "-c", script, join(here, "..", "main.py")], { input: JSON.stringify(sample) });
  assert.equal(run.status, 0, String(run.stderr));
  const out = JSON.parse(String(run.stdout));
  const byLine = new Map(sample.map((line, i) => [line, out[i]]));
  assert.deepEqual(errors.redactionSelfTest(text => byLine.get(text)), { ok: true });
  assert.equal(byLine.get("Bearer abcdefghijkl"), "Bearer ***");
  assert.equal(byLine.get("C:\\Users\\Alex\\x.log"), "~\\x.log");
});

// ---- The reporter ----

test("Errors: deduped within a minute, at most three toasts a minute, the recent list kept for Health", () => {
  let now = 1_000_000; const shown = [];
  const reporter = errors.createErrorReporter({ now: () => now, show: entry => shown.push(entry.code), page: () => "/library/home?x=1" });
  assert.equal(reporter.report(new TypeError("Failed to fetch"), { source: "agent" }).toast, "shown");
  assert.equal(reporter.report(new TypeError("Failed to fetch"), { source: "agent" }).toast, "deduped");
  assert.equal(reporter.recent()[0].count, 2);
  assert.equal(reporter.recent()[0].page, "/library/home", "the page without its query");
  reporter.report("HTTP 401", {}); reporter.report("ENOSPC", {});
  assert.equal(reporter.report("the flux capacitor wobbled").toast, "rate-limited");
  assert.equal(shown.length, 3);
  assert.equal(reporter.recent().length, 4, "a rate-limited error is still listed");
  now += 61_000;
  assert.equal(reporter.report(new TypeError("Failed to fetch"), { source: "agent" }).toast, "shown", "after the window it may show again");
  assert.equal(reporter.report("ETIMEDOUT", {}, { external: true }).toast, "shown");
  assert.equal(shown.length, 4, "an external (plugin) toast is counted but not shown twice");
  const latest = reporter.latest();
  assert.ok(latest);
  reporter.dismiss(latest.id);
  assert.notEqual(reporter.latest()?.id, latest.id);
  for (let i = 0; i < 40; i++) reporter.report(`unknown thing ${String.fromCharCode(65 + i)}${i}`);
  assert.ok(reporter.recent().length <= errors.ERROR_RECENT_MAX);
  reporter.clear();
  assert.equal(reporter.recent().length, 0);
});
test("Errors: the toast and Jarvis's prompt carry the code and page, redacted, within the backend's cap", () => {
  const entry = { id: "e1", key: "homeServer", code: "E-HOME-503", detail: "503", page: "/library/app/123", source: "collector", action: "sync",
    first: 0, last: 0, count: 3, shown: true, raw: "GET https://romm.local/api?token=SECRET 503 C:\\Users\\Alex\\x" };
  const toast = errors.errorToastPayload(entry, "en", true);
  assert.equal(toast.title, "Core");
  assert.equal(toast.kicker, "E-HOME-503");
  assert.equal(toast.tone, "core");
  assert.match(toast.body, /^Couldn't reach the home server\. Check it's on\. Ask Jarvis from Quick Access\.$/);
  assert.doesNotMatch(errors.errorToastPayload(entry, "en", false).body, /Jarvis/);
  const prompt = errors.jarvisErrorPrompt(entry, ["agent: Authorization: Bearer abcdefghijkl", "core: GET http://x/y?key=1"], undefined);
  assert.match(prompt, /Code: E-HOME-503/);
  assert.match(prompt, /Page: \/library\/app\/123/);
  assert.match(prompt, /Seen 3 times/);
  assert.match(prompt, /Don't ask for keys or passwords/);
  for (const leak of ["SECRET", "abcdefghijkl", "key=1", "Alex", "?token"]) assert.ok(!prompt.includes(leak), leak);
  const long = errors.jarvisErrorPrompt({ ...entry, raw: "x".repeat(5000) }, Array.from({ length: 200 }, (_, i) => `line ${i} ${"y".repeat(200)}`));
  assert.ok(long.length <= 1900);
});
test("Errors: only a plugin toast that is a raw error is rewritten; plain sentences pass", () => {
  assert.equal(errors.isRawPluginError("Traceback (most recent call last): File \"main.py\", line 12"), true);
  assert.equal(errors.isRawPluginError("Error: ECONNREFUSED 127.0.0.1:8080"), true);
  assert.equal(errors.isRawPluginError("Sync failed: HTTP 503 from /api/roms/"), true);
  assert.equal(errors.isRawPluginError("Couldn't sync. Try again later."), false);
  assert.equal(errors.isRawPluginError("3 new VR releases"), false);
  assert.equal(errors.isRawPluginError("Downloaded Halo (12.3 GB)"), false);
});
test("Tour: errorToasts3505 passes with the catalogue and the redaction self-test, and lists recent codes", () => {
  const [ok] = errors.checksErrors3505([{ code: "E-HOME", count: 2 }]);
  assert.equal(ok.id, "errorToasts3505");
  assert.equal(ok.ok, true, ok.why);
  assert.match(ok.where, /17 entries x 12 languages; recent: E-HOME x2|E-HOMEx2/);
  const stop = errors.registerRecentErrors(() => [{ code: "E-CORE", count: 1 }]);
  assert.match(errors.checksErrors3505()[0].where, /E-COREx1/);
  stop();
  assert.match(errors.checksErrors3505()[0].where, /recent: none/);
});

// ---- Wiring (read from the sources) ----

test("Wiring: Quick Access pane and magnifier, the error card, Health's list, the Search page, the toast filter, the tour", () => {
  const cc = source("ControlCenter.tsx");
  assert.match(cc, /<SearchHeaderButton locale=\{locale\} onOpen=\{\(\) => setPane\("search"\)\} \/>/);
  assert.match(cc, /if \(pane === "search"\) return <SearchPane locale=\{locale\} onBack=\{\(\) => setPane\("main"\)\} \/>;/);
  assert.match(cc, /<ErrorCard3505 locale=\{locale\} \/>/);
  assert.match(source("coreQuickPanel.ts"), /"players" \| "search"/);
  assert.match(source("CoreSettings3420.tsx"), /<RecentErrors3505 locale=\{locale\} \/>/);
  const index = source("index.tsx");
  assert.match(index, /installErrorToasts\(\(\) => currentLocale,/);
  assert.match(index, /installSearchEverythingPage\(\(\) => currentLocale\)/);
  assert.match(index, /data => rewritePluginToast\(data, toastText\)/);
  assert.match(index, /reportError\(error, \{ source: "agent", action: title \}\)/);
  assert.match(index, /stopErrorToasts, stopSearchEverything,/);
  assert.match(source("coreToastFilter.ts"), /if \(next === null\) return \{ data, dismiss\(\) \{\} \};/);
  const checks = source("coreUiChecks.ts");
  assert.match(checks, /\.\.\.checksSearch3505\(doc\), \.\.\.checksErrors3505\(\)/);
  const tour = source("coreUiTour.ts");
  assert.match(tour, /safe\(\(\) => requestSearchQuery\(SEARCH_SAMPLE_QUERY \?\? "sound"\), undefined\); deps\.steam\.openQuickPane!\("search"\)/);
  assert.match(source("CoreUiTourPanel.tsx"), /else if \(pane === "search"\) requestQuickPane\(pane\);/);
  assert.match(source("CoreSearch3505.tsx"), /createPortal\(body, host\)/, "the Search page block is a portal (the D-pad reaches it)");
});
test("Wiring: no credentials pass through search; the mods bridge never yields a path; the backend reads only Core's logs", () => {
  const runtime = source("core3505SearchRuntime.ts");
  assert.doesNotMatch(runtime, /jarvis-secrets|settings\.json|homebrew[\\/]settings|\.path\b|game_folder/);
  assert.match(runtime, /entry\.name\.replace\(\/\[\\\\\/:\]\/g, " "\)/, "a mod name loses any separator");
  const py = plugin("main.py");
  assert.match(py, /async def core_error_context\(self\):/);
  assert.match(py, /os\.path\.join\(appdata, "GamingMode", "agent\.log"\)/);
  assert.doesNotMatch(py.slice(py.indexOf("def _error_context("), py.indexOf("def _core_logs_tail(")), /secrets|config\.json|settings/);
  assert.equal(py, repo("Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"), "main.py mirrored byte for byte");
  const errorsRuntime = source("core3505ErrorsRuntime.ts");
  assert.match(errorsRuntime, /jarvisErrorPrompt\(entry, context\?\.lines \?\? \[\], home\)/, "the log lines are redacted again in the frontend");
  assert.match(errorsRuntime, /if \(data\.coreError === true\) return data;/, "Core's own fallback toast is never rewritten (or dropped) a second time");
});
