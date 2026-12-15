// Core 3.5.7 (Mark V resilience, docs/eternal/ROADMAP.md: "a crash lands on a branded recovery screen with one fix"):
// Core's own pages and Quick Access tabs land on Core's recovery screen (CoreRecovery.tsx, coreRecoveryWords.ts), never
// Steam's raw error page: one plain sentence, exactly one fix, no error text, in Core's palette and 12 languages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const words = loadTs("coreRecoveryWords.ts", {}, new Map());

test("every language has the title, the line and both fixes; unknown locales fall back to English", () => {
  for (const language of words.RECOVERY_LANGUAGES) {
    const w = words.recoveryWords(language);
    for (const key of ["title", "line", "retry", "home", "again"]) assert.ok(w[key] && w[key].length <= 80, `${language}.${key}`);
    assert.doesNotMatch(Object.values(w).join(" "), /Playhub|Decky|plugin|error|exception|stack/i, language);
  }
  assert.equal(words.recoveryWords("pt-BR").retry, "Abrir de novo");
  assert.equal(words.recoveryWords("xx").title, "This page stopped");
  assert.equal(words.recoveryWords(undefined).retry, "Open it again");
});

test("one fix: open it again, or Home when it stopped again right after being reopened", () => {
  assert.equal(words.recoveryFix(50_000, undefined), "retry");
  assert.equal(words.recoveryFix(50_000, 45_000), "home");
  assert.equal(words.recoveryFix(50_000, 50_000 - words.REPEAT_MS), "retry");
  assert.equal(words.recoveryFix(50_000, 60_000), "retry");
});

test("the log line names the page and the error's type only, never its message", () => {
  const error = new TypeError("C:\\Users\\vonn\\secret-token abc123");
  const line = words.recoveryLogLine("Plugin store", error);
  assert.equal(line, "[Core] Plugin store stopped (TypeError); Core's recovery screen is shown");
  assert.doesNotMatch(line, /secret|Users|abc123/);
  assert.equal(words.recoveryLogLine("../evil<script>", { name: "x y" }), "[Core] page stopped (Error); Core's recovery screen is shown");
});

test("the screen draws no error text and offers exactly one fix, in Core's palette", () => {
  const screen = source("CoreRecovery.tsx");
  assert.match(screen, /static getDerivedStateFromError\(\) \{ return \{ failed: true \}; \}/);
  assert.equal((screen.match(/<button /g) ?? []).length, 1);
  assert.doesNotMatch(screen, /error\.message|\.stack|String\(error\)|\{error\}/);
  assert.match(screen, /background: CORE\.black/);
  assert.match(screen, /background: CORE\.crimson/);
});

test("Core's pages and Quick Access tabs are wrapped", () => {
  const index = source("index.tsx");
  for (const page of ["Plugin store", "Collection", "Jarvis", "Quick Access", "Jarvis tab", "Home tab"]) {
    assert.ok(index.includes(`withCoreRecovery("${page}", `), page);
  }
});
