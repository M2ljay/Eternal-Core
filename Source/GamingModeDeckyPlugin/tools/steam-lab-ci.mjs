// Core 3.5.5 (Mark V milestone 2, "Steam test lab"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the CI half of the
// Steam beta check. Steam's webhelper bundle cannot be fetched offline (CI has no Steam and no network to Valve), so
// this reads the class-map snapshots recorded in the repository instead:
//   tests/fixtures/steam-class-maps.json            the November 2026 live read (key names only)
//   tests/fixtures/steam-class-maps-<version>.json  later snapshots, exported by the Steam beta check on the PC
//                                                   (diagnostics\steam-lab\) and committed by hand
// For the newest snapshot it checks every class map Core recognises by signature still matches (keys a complete map
// lacks fail; a partial map only warns) and lists the keys Core relies on that the snapshot no longer has. When two or
// more snapshots exist it also diffs the newest against the one before: every key Core relies on that disappeared is a
// failure. Exit 0 when nothing Core relies on is gone, 1 otherwise. Run from Source/GamingModeDeckyPlugin:
//   node tools/steam-lab-ci.mjs
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "../tests/coreTsLoader.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "tests", "fixtures");
const lab = loadTs("core3505SteamLab.ts");
const styles = loadTs("coreUiStyles.ts");

const files = readdirSync(fixtures).filter((name) => /^steam-class-maps(-[0-9][0-9.]{0,23})?\.json$/.test(name))
  .sort((a, b) => { const v = (name) => name === "steam-class-maps.json" ? "" : name.slice(17, -5); return v(a).localeCompare(v(b), "en", { numeric: true }); });
const read = (name) => JSON.parse(readFileSync(join(fixtures, name), "utf8"));
const relied = lab.reliedKeys();
let failures = 0, warnings = 0;
const fail = (line) => { failures++; console.log(`FAIL ${line}`); };
const warn = (line) => { warnings++; console.log(`WARN ${line}`); };

if (files.length === 0) { console.log("No recorded Steam class-map snapshot: nothing to check offline (skipped)."); process.exit(0); }
const newestName = files[files.length - 1];
const newest = read(newestName).maps ?? {};
console.log(`Steam beta check (CI): ${files.length} recorded snapshot(s); newest ${newestName}; ${relied.length} keys Core relies on.`);

for (const [name, entry] of Object.entries(newest)) {
  const signature = styles.CORE_UI_MAP_SIGNATURES[name];
  if (!signature) continue;
  const keys = new Set(entry.keys ?? []);
  const map = Object.fromEntries([...keys].map((key) => [key, `_${key}`]));
  if (!styles.matchesSignature(map, signature)) {
    const missing = signature.all.filter((key) => !keys.has(key));
    (entry.partial ? warn : fail)(`${name}: Core's signature does not match the recorded keys${missing.length ? ` (missing: ${missing.join(", ")})` : ""}${entry.partial ? " (the recording is partial)" : ""}`);
  }
  if (!entry.partial) {
    const gone = relied.filter((full) => full.startsWith(`${name}.`) && !keys.has(full.slice(name.length + 1)));
    // A complete recording that lacks a key Core only prefers (or names as one of several) is a note; `all` keys fail above.
    if (gone.length) warn(`${name}: keys Core may use are not in the recording: ${gone.slice(0, 12).join(", ")}${gone.length > 12 ? ` +${gone.length - 12}` : ""}`);
  }
}

if (files.length >= 2) {
  const previousName = files[files.length - 2];
  const previous = read(previousName).maps ?? {};
  for (const full of relied) {
    const [name, key] = full.split(".");
    const before = previous[name], after = newest[name];
    if (!before || !after) continue;
    if ((before.keys ?? []).includes(key) && !(after.keys ?? []).includes(key) && !after.partial) fail(`${full}: in ${previousName}, gone in ${newestName}`);
  }
  for (const name of Object.keys(previous)) if (styles.CORE_UI_MAP_SIGNATURES[name] && !newest[name] && !read(previousName).maps[name]?.partial) warn(`${name}: recorded before, not in ${newestName}`);
} else {
  console.log("Only one recorded snapshot: no Steam-to-Steam diff yet (add the Steam beta check's export to tests/fixtures to start one).");
}

console.log(`${failures ? "FAILED" : "OK"}: ${failures} failure(s), ${warnings} note(s).`);
process.exit(failures ? 1 : 0);
