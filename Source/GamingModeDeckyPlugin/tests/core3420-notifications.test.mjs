// Eternal Core 3.4.20 (X22, docs/eternal/QUEUE-3.4.15.md; Gemini's spec work/feedback-3420/X22-notifications-toast-spec.txt):
// Quick Access > Notifications and the toast. Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = (file) => readFileSync(join(here, "..", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const notif = loadTs("coreQamNotifications.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const SEL = { row: "._STC", newIndicator: "._NI", title: "._TI", qamTitle: "._QT", content: "._COL", menu: "._QM" };

// Steam's Notifications tab, shaped like the 3.4.19 tour's capture: a title, then Focusable entries holding the template.
function tab(entries) {
  const rows = entries.map(([title, unread, art]) => `<div class="Focusable"><div class="_STC">${art ? '<img src="a.png">' : ""}<div class="_TI">${title}</div>${unread ? '<div class="_NI"></div>' : ""}</div></div>`).join("");
  const dom = new JSDOM(`<body><div class="_QM"><div class="_COL"><div class="_QT">Notifications</div><div class="list">${rows}</div></div></div></body>`);
  return dom.window.document;
}

test("X22: entries marked NEW / EARLIER, kickers before each group, the unread pill on the title", () => {
  const doc = tab([["Core", true], ["Core", true], ["Download Complete", false, true], ["Core · 15:00", false]]);
  const result = notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  assert.deepEqual(plain(result), { rows: 4, unread: 2, grouped: true, empty: false });
  const states = [...doc.querySelectorAll("[data-core-notif]")].map(node => node.getAttribute("data-core-notif"));
  assert.deepEqual(states, ["new", "new", "earlier", "earlier"]);
  const list = doc.querySelector(".list");
  assert.deepEqual([...list.children].map(node => node.getAttribute("data-core-notif-kicker") ?? node.getAttribute("data-core-notif")), ["new", "new", "new", "earlier", "earlier", "earlier"]);
  assert.equal(doc.querySelector('[data-core-notif-kicker="new"]').textContent, "New");
  assert.equal(doc.querySelector('[data-core-notif-kicker="earlier"]').textContent, "Earlier");
  const pill = doc.querySelector("._QT [data-core-notif-pill]");
  assert.equal(pill.textContent, "2");
  assert.equal(pill.getAttribute("aria-label"), "2 unread");
  // Icons: Core's reactor on Core's entries, none over Steam's own art.
  assert.equal(doc.querySelectorAll('[data-core-notif-icon="core"]').length, 3);
  assert.equal(doc.querySelectorAll("[data-core-notif-icon]").length, 3, "the download with its game art takes no icon");
  // A second pass changes nothing (no duplicates, no churn).
  const before = doc.body.innerHTML;
  notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  assert.equal(doc.body.innerHTML, before);
});

test("X22: Core never reorders Steam's list: a mixed order gets no kickers rather than wrong ones", () => {
  const doc = tab([["Core", false], ["Core", true]]);
  const result = notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  assert.equal(result.grouped, false);
  assert.equal(doc.querySelectorAll("[data-core-notif-kicker]").length, 0);
  assert.equal(doc.querySelector("[data-core-notif-pill]").textContent, "1", "the pill still counts");
});

test("X22: all read: EARLIER only, no pill; then everything gone: All caught up", () => {
  const doc = tab([["Download Complete", false], ["New inventory item", false]]);
  notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  assert.deepEqual([...doc.querySelectorAll("[data-core-notif-kicker]")].map(node => node.getAttribute("data-core-notif-kicker")), ["earlier"]);
  assert.equal(doc.querySelector("[data-core-notif-pill]"), null);
  assert.equal(doc.querySelector('[data-core-notif-icon="download"]') !== null, true, "a download arrow");
  doc.querySelector(".list").innerHTML = "";
  doc.querySelector("._COL").getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 600, width: 300, height: 600 });
  const empty = notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  assert.equal(empty.empty, true);
  assert.equal(doc.querySelector("[data-core-notif-empty]").textContent, "All caught up");
  notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 3);
  assert.equal(doc.querySelector("[data-core-notif-empty]"), null, "another tab open: no empty line");
});

test("X22: contextual icons by category; words in Core's 12 languages", () => {
  assert.equal(notif.notifKind("Core"), "core");
  assert.equal(notif.notifKind("Updates available: The Collector 0.34.6"), "core");
  assert.equal(notif.notifKind("Download Complete"), "download");
  assert.equal(notif.notifKind("Achievement unlocked"), "achievement");
  assert.equal(notif.notifKind("Assemble"), "assemble");
  assert.equal(notif.notifKind("1 Reply from Steam Support"), "steam");
  for (const kind of ["core", "download", "achievement", "assemble", "steam"]) assert.match(notif.NOTIF_ICONS[kind], /^<svg /);
  assert.match(notif.NOTIF_ICONS.core, /#E0314A/i, "Core's emblem, crimson heart");
  assert.equal(notif.NOTIF_ICONS.core, notif.CORE_NOTIF_EMBLEM, "3.4.22 (Z26): Core's own emblem");
  assert.deepEqual([...notif.notifLanguages].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const language of notif.notifLanguages) for (const key of ["fresh", "earlier", "empty", "unread"]) assert.ok(notif.notifWords(language)[key], `${language}.${key}`);
});

test("X22: the stylesheet: crimson 7 px dot, Option B row focus, kickers, 28 px icon tile, the pill, the empty line", () => {
  const css = part(styles.buildCoreUiCss({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", StandardTemplateContainer: "_STC", Title: "_TI", NewIndicator: "_NI" } }, {}).css, "notifications");
  assert.match(css, /_NI\._NI\{width:7px !important;height:7px !important;min-width:7px !important;border-radius:50% !important;background-color:#E0314A !important;background-image:none !important;fill:#E0314A/);
  assert.match(css, /\[data-core-notif\]:is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 7\.5px, #E0314A/, "the plate and the crimson bar, 6 px clear of the ends");
  assert.match(css, /\[data-core-notif\]\{border-radius:5px !important;background-color:transparent/, "straight on the starfield");
  assert.match(css, /\[data-core-notif-kicker\]\{[^}]*font-size:9\.5px !important;[^}]*text-transform:uppercase !important;color:#6E7782/);
  assert.match(css, /\[data-core-notif-icon\]\{[^}]*width:28px !important;height:28px !important;[^}]*border-radius:6px !important;background-color:rgba\(255, 255, 255, 0\.06\)/);
  assert.match(css, /\[data-core-notif-pill\]\{[^}]*background-color:#E0314A/);
  assert.match(css, /\[data-core-notif-empty\]\{[^}]*font-size:13px !important;color:#9AA3AE/);
  // The decorator and the stylesheet name the same attributes.
  for (const name of [notif.NOTIF_ATTRIBUTE, notif.NOTIF_KICKER_ATTRIBUTE, notif.NOTIF_ICON_ATTRIBUTE, notif.NOTIF_PILL_ATTRIBUTE, notif.NOTIF_EMPTY_ATTRIBUTE]) assert.ok(css.includes(`[${name}]`), name);
  const ui = readFileSync(join(here, "..", "src", "coreUi.ts"), "utf8");
  assert.match(ui, /syncQamNotifications\(doc, \{ row: dom\.notifRow, newIndicator: dom\.notifNew, title: dom\.notifTitle, qamTitle: dom\.qamTitle, content: dom\.qamContent, menu: dom\.qamMenu \}/);
});

test("X22 tour check: zero green dots, kickers around the groups, the pill while unread", () => {
  assert.equal(checks.isGreen("rgb(89, 191, 64)"), true, "Steam's green");
  assert.equal(checks.isGreen("rgb(224, 49, 74)"), false);
  assert.equal(checks.isGreen("rgba(0, 200, 0, 0)"), false, "transparent");
  assert.deepEqual(plain(checks.notificationsVerdict({ rows: 3, unread: 1, green: 0, kickers: ["new", "earlier"], grouped: true, pill: true })), [{ id: "notifications", ok: true }]);
  assert.equal(checks.notificationsVerdict({ rows: 3, unread: 1, green: 2, kickers: ["new", "earlier"], grouped: true, pill: true })[0].ok, false);
  assert.ok(checks.notificationsVerdict({ rows: 3, unread: 1, green: 0, kickers: [], grouped: true, pill: true }).some(result => /kickers none, wanted new earlier/.test(result.why ?? "")));
  assert.ok(checks.notificationsVerdict({ rows: 3, unread: 1, green: 0, kickers: ["new", "earlier"], grouped: true, pill: false }).some(result => /no unread pill/.test(result.why ?? "")));
  assert.deepEqual(plain(checks.notificationsVerdict({ rows: 0, unread: 0, green: 0, kickers: [], grouped: false, pill: false })), []);
  // The tour sends one of Core's test toasts just before Quick Access opens, so Notifications has an unread entry.
  const tour = readFileSync(join(here, "..", "src", "coreUiTour.ts"), "utf8");
  const qam = tour.slice(tour.indexOf("async function qamSteps("));
  assert.match(qam, /if \(id === NOTIFICATIONS_QAM_TAB\) await seedNotification\(\);/); // merged with X5's seeding: the toast goes out as the Notifications tab opens;
});

test("X22: the toast: 340 px frosted obsidian, a 3 px full-height crimson left bar, the lift-in only on arrival", () => {
  const T = styles.CORE_TOAST;
  assert.equal(T.widthPx, 340); assert.equal(T.radiusPx, 7); assert.equal(T.barPx, 3); assert.equal(T.blurPx, 16);
  assert.equal(T.background, "rgba(12, 14, 18, 0.92)");
  assert.deepEqual([T.padYPx, T.padRightPx, T.textLeftPx], [13, 16, 18]);
  const E = styles.TOAST_ENTRY;
  assert.deepEqual(plain(E), { liftPx: 18, scale: 0.95, moveMs: 220, ease: "cubic-bezier(0.22, 1.25, 0.36, 1)", fadeMs: 180 });
  const css = part(styles.buildCoreUiCss({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", Title: "_TI", Body: "_BO" } }, {}).css, "toasts");
  assert.match(css, /_ST\._ST\{[^}]*border-radius:7px !important;background-image:linear-gradient\(#E0314A, #E0314A\) !important;background-size:3px 100% !important;background-position:0 0 !important/);
  assert.match(css, /_ST\._ST\{[^}]*border:1px solid rgba\(255, 255, 255, 0\.1\) !important;box-shadow:0 18px 42px rgba\(0, 0, 0, 0\.75\) !important/);
  assert.match(css, /_ST\._ST\{[^}]*width:340px !important/);
  assert.match(css, /animation:core-toast-lift 220ms cubic-bezier\(0\.22, 1\.25, 0\.36, 1\) both, core-toast-fade 180ms ease-out both !important/);
  assert.match(css, /@keyframes core-toast-lift\{from\{transform:translate3d\(0,18px,0\) scale\(0\.95\)\}to\{transform:none\}\}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{[^{]*_ST\._ST\{animation:core-toast-fade 180ms ease-out both !important\}\}/, "reduced motion: the fade only");
  assert.doesNotMatch(css, /infinite/, "it plays once");
  assert.match(css, /_TI\._TI\{color:#F5F7FA !important;font-weight:700 !important;[^}]*font-size:13px/);
  assert.match(css, /_BO\._BO\{color:#9AA3AE !important;font-size:11\.5px/);
  // Core's own toast window draws the same card.
  const ps = plugin("quick_settings/helper/core_toast.ps1");
  assert.equal(plugin("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/helper/core_toast.ps1"), ps, "the shipped copy matches");
  // 3.5.1 (Mark V pill, supersedes X22's 340 px card): 270-420 px hugging its content, rgba(11, 13, 18, 0.94) and a
  // white 12% border; a 36 px icon tile.
  assert.match(ps, /\$minW = \[Math\]::Round\(270 \* \$px\); \$maxW = \[Math\]::Round\(420 \* \$px\)/);
  assert.match(ps, /\$card\.Background = Brush "#F00B0D12"; \$card\.BorderBrush = \$lineBrush/);
  assert.match(ps, /else \{ Brush "#1FFFFFFF" \}/, "the white 12% border");
  assert.match(ps, /\$iconPx = \[Math\]::Round\(36 \* \$px\)/);
  assert.match(ps, /\$tile\.Background = Brush "#0FFFFFFF"/, "the icon tile at white 6%");
  // 3.5.1: Core's Mark V micro orb, drawn from the brand master's geometry (never the old embedded PNG).
  assert.match(ps, /elseif \(\$isCore -or \(\$tone -eq "core" -and \$kind -eq "system"\)\) \{ \$icon = CoreOrb \$markPx \}/, "Core's orb for Core's toasts, no generic (i)");
  assert.doesNotMatch(ps, /\$coreEmblemPng/);
  assert.doesNotMatch(ps, /function Reactor/);
  assert.match(ps, /\$enterMs = 220; \$fadeMs = 180; \$exitMs = 280/);
  assert.match(ps, /\$back = \[System\.Windows\.Media\.Animation\.BackEase\]::new\(\); \$back\.EasingMode = "EaseOut"/, "the slight overshoot");
  assert.match(ps, /if \(\$motion\) \{/, "Windows' animations off: the fade only");
  assert.doesNotMatch(ps, /RepeatBehavior/, "the entry plays once");
});
