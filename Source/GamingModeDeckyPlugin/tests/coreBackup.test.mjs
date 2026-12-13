// Core 3.5.1 (Mark V, docs/eternal/BACKUP.md): Steam Settings > Core > Backup. Its words in 12 languages, every agent
// code worded (never raw text), the page drawn with Eternal's plugin kit, the restore asked first, and the backend
// methods matching the agent's routes. Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", file), "utf8");
const locale = loadTs("coreBackupLocale.ts", {}, new Map());
const model = loadTs("coreBackupModel.ts", {}, new Map());
const merge = loadTs("coreSettingsMergeModel.ts", {}, new Map());

// Every code the agent (MarkIIIHost.ConsoleBackup.cs, ConsoleBackup.cs) can answer.
const AGENT_CODES = ["game-running", "busy", "no-destination", "empty", "not-absolute", "device-path", "bad-characters", "too-long", "inside-source",
  "unreachable", "too-large", "no-space", "exists", "verify-failed", "write-failed", "damaged", "unknown-backup", "bad-manifest", "steam-running",
  "agent-running", "partial", "no-safety-copy"];

test("Backup's words: every key in Core's 12 languages, no plumbing named, no raw error", () => {
  assert.deepEqual([...locale.BACKUP_LANGUAGES].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const english = locale.coreBackupCopy("en");
  for (const language of locale.BACKUP_LANGUAGES) {
    const words = locale.coreBackupCopy(language);
    for (const key of Object.keys(english)) {
      assert.equal(typeof words[key], "string", `${language}.${key}`);
      if (language !== "en" && !["backupLine", "title"].includes(key) && !/^(Backup|Core)$/.test(english[key])) assert.ok(words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|homebrew|exception|error/i, `${language}.${key} names no plumbing`);
    }
    assert.match(words.restoreBody, /\{date\}/, `${language}: the restore question names the backup's date`);
  }
  assert.equal(locale.coreBackupCopy("ua-UA").title, locale.coreBackupCopy("uk").title, "ua reads as Ukrainian");
  assert.equal(locale.coreBackupCopy("xx").title, english.title, "an unknown language reads English");
  assert.doesNotMatch(source("coreBackupLocale.ts") + source("coreBackupModel.ts") + source("CoreBackupPage.tsx"), /gold/i);
});

test("Backup: every agent code has its own sentence; anything else is 'Something went wrong'", () => {
  const words = locale.coreBackupCopy("en");
  for (const code of AGENT_CODES) assert.notEqual(model.backupErrorText(code, words), words.unexpected, code);
  assert.equal(model.backupErrorText("whatever", words), words.unexpected);
  assert.equal(model.backupErrorText(undefined, words), words.unexpected);
  assert.equal(model.backupErrorText("inside-source", words), words.badPlace);
  assert.equal(model.backupErrorText("damaged", words), words.damaged);
});

test("Backup: sizes, the header, the job line and when Back up now can be pressed", () => {
  const words = locale.coreBackupCopy("en");
  assert.equal(model.formatBytes(0), "0 B");
  assert.equal(model.formatBytes(1536), "1.5 KB");
  assert.equal(model.formatBytes(5 * 1024 ** 3), "5 GB");
  assert.equal(model.headerLine({ backups: [] }, words), words.never);
  assert.match(model.headerLine({ backups: [{ name: "20261213-210509-console", at: "2026-12-13T21:05:09Z", files: 3, bytes: 10 }] }, words), /^Last backup /);
  assert.equal(model.jobLine({ stage: "copying", progress: 0.42, job: "backup" }, words), "Backing up… 42%");
  assert.equal(model.jobLine({ stage: "verifying", progress: 0.5, job: "backup" }, words), "Checking the copy… 50%");
  assert.equal(model.jobLine({ stage: "verifying", progress: 0.5, job: "restore" }, words), "Checking the backup… 50%");
  assert.equal(model.jobLine({ stage: "stopping-steam", job: "restore" }, words), words.closingSteam);
  assert.equal(model.jobLine({ stage: "failed", error: "unreachable" }, words), words.unreachable);
  assert.equal(model.jobLine({ stage: "done", last: { files: 12, bytes: 2048 } }, words), "Backup made: 12 files, 2 KB.");
  assert.equal(model.jobLine({ stage: "idle", restore: { ok: true, restored: 7 } }, words), "Restored: 7 files put back.");
  assert.equal(model.jobLine({ stage: "idle", restore: { ok: false, code: "partial" } }, words), words.partial);
  assert.equal(model.runBlock({ ok: true, destination: "D:\\B", gameRunning: true }), "game-running");
  assert.equal(model.runBlock({ ok: true, destination: "D:\\B", stage: "copying" }), "busy");
  assert.equal(model.runBlock({ ok: true }), "no-destination");
  assert.equal(model.runBlock({ ok: true, destination: "D:\\B", destinationProblem: "unreachable" }), "unreachable");
  assert.equal(model.runBlock({ ok: true, destination: "D:\\B" }), null);
  assert.equal(model.runBlock(undefined), "unexpected", "no answer from the agent: nothing starts");
  assert.deepEqual([model.nextKeep(3), model.nextKeep(5), model.nextKeep(10), model.nextKeep(7)], [5, 10, 3, 3]);
  assert.ok(model.BACKUP_NAME.test("20261213-210509-console") && !model.BACKUP_NAME.test("../x"));
});

test("Backup is a page of Core's group, after Health, with its icon, and the UI Tour visits it", () => {
  assert.deepEqual([...merge.CORE_GROUP], ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup"]);
  assert.ok(merge.CORE_SECTION_PAGES.includes("backup"));
  assert.equal(merge.GROUP_ICONS.backup, "archive");
  assert.match(source("coreSettingsMerge.tsx"), /archive: FaArchive/);
  assert.match(source("coreSettingsMerge.tsx"), /id === "backup" \? <CoreBackupPage locale=\{locale\} \/>/);
  assert.match(source("coreUiTour.ts"), /"health", "backup", "sound"/);
});

test("Backup's page: drawn with Eternal's plugin kit, the restore asked first, the backend matching the agent", () => {
  const page = source("CoreBackupPage.tsx");
  assert.match(page, /from "\.\/eternalKit"/);
  assert.match(page, /<KitRow testId="run"/);
  assert.doesNotMatch(page, /<DialogButton/, "every control is a kit row");
  // The restore goes out only from the confirmation's OK, with confirm=1.
  const restore = page.slice(page.indexOf("const restore ="), page.indexOf("const running ="));
  assert.ok(restore.indexOf("<ConfirmModal") < restore.indexOf("core_backup_restore"), "the restore is asked first");
  assert.match(restore, /"core_backup_restore", name, 1\)/);
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  const agent = repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.ConsoleBackup.cs");
  for (const [method, route] of [["core_backup_state", "/core/backup/state"], ["core_backup_settings", "/core/backup/settings"], ["core_backup_run", "/core/backup/run"], ["core_backup_restore", "/core/backup/restore"]]) {
    assert.match(main, new RegExp(`async def ${method}\\(`), method);
    assert.ok(main.includes(`"${route}`), `${method} calls ${route}`);
    assert.ok(agent.includes(`"${route}"`), `the agent maps ${route}`);
    assert.ok(page.includes(`"${method}"`), `the page calls ${method}`);
  }
  assert.match(main, /not self\._BACKUP_NAME\.match\(name\) or isinstance\(confirm, bool\) or confirm != 1/, "the backend refuses a restore without confirm=1 and a backup name");
});

test("Smaller updates (3.5.1, off): the backend's component calls match the agent's routes", () => {
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  const agent = repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.ComponentUpdate.cs");
  for (const [method, route] of [["core_component_state", "/core/component/state"], ["core_component_install", "/core/component/install"]]) {
    assert.match(main, new RegExp(`async def ${method}\\(`), method);
    assert.ok(main.includes(`"${route}`) && agent.includes(`"${route}"`), route);
  }
});
