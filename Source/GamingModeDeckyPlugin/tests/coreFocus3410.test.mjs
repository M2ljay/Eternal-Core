import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.10 (docs/eternal/CORE-UI.md, "One focus standard (3.4.10)"): one focus and hover look everywhere,
// the power menu's. Row: the grey fill, the crimson bar inside the left edge, white text. Under (what cannot take a left
// bar): the grey fill and a crimson line underneath. Tile (art): the rounded crimson ring. Built once (coreFocus.ts) and
// used everywhere: these tests pin the values and scan Steam's sheet and Core's own pages for any focus look of their own.

const cache = new Map();
const focus = loadTs("coreFocus.ts", {}, cache);
const palette = loadTs("corePalette.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);
const gameView = loadTs("coreGameView.ts", {}, cache);
const plain = value => JSON.parse(JSON.stringify(value));
const src = new URL("../src/", import.meta.url);

test("the standard's values: the power menu's grey (as the TV shows it), Core crimson, white text", () => {
  const F = plain(focus.CORE_FOCUS);
  assert.equal(F.fill, "#4B545D", "tour 3.4.9, 37-power-menu.jpg: the focused row rgb(75, 84, 93)");
  assert.equal(F.liftedFill, "#2A2F36", "what Core writes inside Steam's context menus, which Steam lifts to the fill");
  assert.deepEqual([F.bar, F.text], ["#E0314A", "#FFFFFF"]);
  assert.deepEqual(F.edge, { widthPx: 3, insetPx: 6, endPx: 8 });
  // 3.4.15 (items 3, 12, 22, 23): the line is short (28 px, centred), the same line marks art inside its bottom edge.
  assert.deepEqual(F.line, { heightPx: 3, bottomPx: 4, lengthPx: 28 });
  // 3.4.18 (V16): the mark sits above every layer of the art with a thin dark backing.
  assert.deepEqual(F.mark, { heightPx: 3, bottomPx: 4, lengthPx: 28, keyline: "rgba(0, 0, 0, 0.55)" });
  assert.deepEqual(F.ring, { offsetPx: 2, widthPx: 3 });
  assert.equal(F.gutterPx, 15, "a row's text starts clear of the bar (6 + 3 + 6)");
  // The older tokens are the standard's.
  assert.deepEqual(plain(palette.CORE_EDGE_BAR), F.edge);
  assert.deepEqual(plain(palette.CORE_FOCUS_RING), F.ring);
  assert.deepEqual(plain(styles.CORE_EDGE_BAR), F.edge);
  assert.deepEqual(plain(styles.CORE_FOCUS_RING), F.ring);
  assert.equal(palette.coreFocusRing(), focus.focusRingValue());
  assert.equal(styles.focusRingShadow(), focus.focusRingValue());
  assert.deepEqual(plain(styles.edgeBarLayers("#E0314A")), plain(focus.focusEdgeLayers()));
  // The Collector draws its own focus from the game view contract.
  const G = plain(gameView.CORE_GAME_VIEW_STYLE.focus);
  assert.deepEqual([G.fill, G.bar, G.text], [F.fill, F.bar, F.text]);
  assert.deepEqual([G.row.barWidthPx, G.row.insetPx, G.row.endPx], [F.edge.widthPx, F.edge.insetPx, F.edge.endPx]);
  assert.deepEqual([G.under.heightPx, G.under.bottomPx, G.under.lengthPx], [F.line.heightPx, F.line.bottomPx, F.line.lengthPx]);
  assert.deepEqual([G.tile.ringGapPx, G.tile.ringWidthPx], [0, 0], "no ring on art");
  assert.deepEqual([G.tile.line.heightPx, G.tile.line.bottomPx, G.tile.line.lengthPx], [F.mark.heightPx, F.mark.bottomPx, F.mark.lengthPx]);
  assert.equal(G.row.gutterPx, F.gutterPx);
  const S = plain(gameView.CORE_GAME_VIEW_STYLE);
  // 3.4.15 (item 18, option B): a panel is no box and never takes focus styling; its items do.
  assert.deepEqual([S.panel.focus.background, S.card.focus.background, S.button.focus.background], ["transparent", F.fill, F.fill]);
  assert.equal(S.panel.focus.never, true);
  assert.deepEqual([S.panel.background, S.card.background], ["transparent", "transparent"]);
  assert.equal(S.card.focus.liftPx, 0, "no lift on a card");
});

test("the three forms: nothing but the fill, the bar or line, white text; the ring for art", () => {
  const row = plain(focus.focusDeclarations("row"));
  assert.equal(row["background-color"], "#4B545D");
  assert.match(row["background-image"], /^radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px, transparent 1\.6px\), radial-gradient\(circle at 7\.5px calc\(100% - 9\.5px\), #E0314A 1\.5px, transparent 1\.6px\), linear-gradient\(#E0314A, #E0314A\)$/);
  assert.equal(row["background-position"], "0 0, 0 0, 6px 50%");
  assert.deepEqual([row.color, row["box-shadow"], row.outline, row.transform, row.translate, row.scale, row.filter], ["#FFFFFF", "none", "none", "none", "none", "none", "none"], "no ring, lift, glow or inset shadow");
  const under = plain(focus.focusDeclarations("under"));
  assert.equal(under["background-color"], "#4B545D");
  assert.match(under["background-image"], /^radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px, transparent 1\.6px\), radial-gradient\(circle at calc\(50% \+ 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px, transparent 1\.6px\), linear-gradient\(#E0314A, #E0314A\)$/);
  assert.equal(under["background-size"], "100% 100%, 100% 100%, 25px 3px", "a short line, 28 px with its round ends");
  assert.equal(under["background-position"], "0 0, 0 0, 50% calc(100% - 4px)");
  assert.deepEqual([under["box-shadow"], under.transform, under.outline], ["none", "none", "none"]);
  const primary = plain(focus.focusDeclarations("under", { fill: "#E0314A", bar: "#FFFFFF" }));
  assert.equal(primary["background-color"], "#E0314A");
  assert.match(primary["background-image"], /#FFFFFF/);
  const tile = plain(focus.focusDeclarations("tile"));
  assert.deepEqual(tile, { outline: "none", "outline-offset": "0", filter: "none", animation: "none", "box-shadow": "none" }, "3.4.15: no ring on art");
  const mark = plain(focus.focusMarkDeclarations());
  assert.deepEqual([mark.content, mark.position, mark.left, mark.bottom, mark.width, mark.height, mark["margin-left"], mark["background-color"]], ['""', "absolute", "50%", "4px", "28px", "3px", "-14px", "#E0314A"], "the short line inside the art");
  assert.match(focus.focusRule(".t", "tile"), /^\.t\{[^}]*box-shadow:none[^}]*\}\.t::after\{content:""/, "the tile rule carries its mark");
  assert.equal(palette.coreFocus("row", { important: true }).split(";").every(part => part.endsWith(" !important")), true);
  assert.equal(focus.focusRule([".a", ".b"], "row"), `.a,.b{${focus.focusCssText("row")}}`);
});

// ---- Steam's windows: the whole sheet, every focus or hover rule ----

const fixtures = JSON.parse(readFileSync(new URL("./fixtures/steam-class-maps.json", import.meta.url), "utf8")).maps;
const fake = (prefix, keys) => Object.fromEntries(keys.map(key => [key, `_${prefix}${key.replace(/\W/g, "")}`]));
function allMaps() {
  const maps = {};
  for (const [name, entry] of Object.entries(fixtures)) if (Array.isArray(entry?.keys)) maps[name] = fake(name.slice(0, 3), entry.keys);
  const extra = {
    mainmenu: ["Menu", "Item", "ItemIcon", "ItemLabel", "Active", "ActiveDot", "Container"], quickaccess: ["Menu", "QuickAccessMenu", "Container", "Tab", "Tabs", "TabGroupPanel", "Title", "AllTabContents"],
    contextmenu: ["contextMenuContents", "contextMenuItem", "BasicContextMenuHeader", "Focused", "Destructive", "SubMenu", "active", "ContextMenuSeparator"],
    header: ["Header", "HeaderOpaque"], footer: ["BasicFooter", "Opaque"], gamepaddialog: ["Field", "FieldLabel", "FieldChildrenInner", "FieldLeftColumn", "ToggleRail", "On"],
    tabbedpage: ["TabRow", "Tab", "TabTitle", "GamepadTabbedPage", "TabHeaderRowWrapper", "Selected"], library: ["GamepadLibrary"], portrait: ["LibraryItemBox"], gamepadui: ["BasicHome", "MainNavMenuAnchor"],
    appdetails: ["AppDetailsContainer", "PlaySection", "AppActionButton", "ActionRow", "AppButtons", "ActionButtonAndStatusPanel", "AppDetailsRoot"], appsection: ["AppDetailsSection", "AppDetailsSectionContainer", "RightColumnSection"],
    actionbutton: ["PlayButtonContainer", "PlayButton", "Green"], playsection: ["CloudStatusLabel", "CloudSyncProblem"], keyboard: ["KeyboardKey", "Keyboard"],
    searchbar: ["SearchFieldBackground"], searchresults: ["GamepadSearch", "ResultTemplate"], overlay: ["OverlayPopup", "ToolbarButton"], configsummary: ["ControllerConfiguratorSummary", "SettingsDialogButton"],
    settingstext: ["SettingsDialogSubHeader", "SettingsDialogButton"], downloads: ["DownloadsPage", "SectionItem", "Title"],
  };
  for (const [name, keys] of Object.entries(extra)) maps[name] = { ...fake(name.slice(0, 3), keys), ...(maps[name] ?? {}) };
  return maps;
}

// A rule's selector shows a focus or hover state of its own (not only a descendant of a focused element).
const STATE = /(\.gpfocus(?!within)|:focus(?!-within)|:hover|\._conFocused|\._conactive)(?![\w-])/;
const FILLS = new Set(["#4B545D", "#E0314A", "transparent"]);

test("Steam's sheet: every focus or hover rule is the standard (no inset-shadow edge, no ring of its own, no lift, no brightening)", () => {
  const css = styles.buildCoreUiCss(allMaps(), { wordmark: "w.png" }).css.replace(/\/\*[^*]*\*\//g, "");
  const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
  const focused = rules.filter(rule => rule.selector.split(",").some(part => STATE.test(part.replace(/:not\([^)]*\)/g, "")) && !/\s(?!\))[^,]*$/.test(part.slice(part.search(STATE)).replace(/\([^)]*\)/g, ""))));
  assert.ok(focused.length > 40, `found the focus rules (${focused.length})`);
  // 3.4.19 (W12, Vonn's locked decision): the one exception is the shared cover-focus rule (Kinetic Dock) on a cover:
  // its lift, scale, brightening, drop shadow, sheen and bar come only from coreFocus.ts CORE_COVER_FOCUS.
  const K = focus.CORE_COVER_FOCUS;
  // 3.4.19 (W22): Media's capture tiles take the same rule with Media's values (CORE_MEDIA_COVER_FOCUS).
  const M = focus.CORE_MEDIA_COVER_FOCUS;
  const kinetic = ({ selector, body }) => (/LibraryItemBox/.test(selector) && (
    body.includes(`transform:translate3d(0, -${K.liftPx}px, 0) scale(${K.scale})`) || body.includes(`filter:${K.neighborFilter}`) ||
    body.includes("translateX(-50%) scaleX(1)") || body.includes("animation:coreCoverSheen"))) ||
    // 3.4.20 (X24): Search's results take the shared rule too (the Library's values).
    (/data-core-page="search"/.test(selector) && (body.includes(`transform:translate3d(0, -${K.liftPx}px, 0) scale(${K.scale})`) || body.includes(`filter:${K.neighborFilter}`) ||
    body.includes(`filter:${K.focusedFilter}`) || body.includes("translateX(-50%) scaleX(1)") || body.includes("animation:coreCoverSheen"))) ||
    (/data-core-page="media"/.test(selector) && (body.includes(`transform:translate3d(0, -${M.liftPx}px, 0) scale(${M.scale})`) || body.includes(`filter:${M.neighborFilter}`) ||
    body.includes("translateX(-50%) scaleX(1)") || body.includes("animation:coreCoverSheen")));
  for (const { selector, body } of focused) {
    const where = selector.slice(0, 160);
    if (kinetic({ selector, body })) {
      assert.doesNotMatch(body, /rgba\(255, 255, 255, 0\.14\)/, `no white ring on art (Vonn's guide): ${where}`);
      continue;
    }
    assert.doesNotMatch(body, /box-shadow:inset/, `no inset-shadow edge or underline: ${where}`);
    assert.doesNotMatch(body, /outline:(?!none)/, `no outline ring: ${where}`);
    assert.doesNotMatch(body, /transform:(?!none)/, `no lift: ${where}`);
    // 3.4.18 (V17, V18): the one growth allowed is the shared cover-focus amount, on a cover.
    for (const [, value] of body.matchAll(/scale:([^;!]*)/g)) if (value.trim() !== "none") { assert.equal(Number(value), focus.COVER_FOCUS_SCALE, `growth is the shared amount: ${where}`); assert.match(selector, /LibraryItemBox/, `growth only on a cover: ${where}`); }
    assert.doesNotMatch(body, /filter:(?!none)/, `no brightening: ${where}`);
    const fill = body.match(/background-color:(#[0-9A-F]{6}|transparent)/)?.[1];
    // 3.4.16 (G2): a primary button keeps its gunmetal rest (#2A2F36) under the parked pointer and while pressed.
    if (fill === "#2A2F36") assert.ok(/_con/.test(selector) || /:is\(:hover,:active\)/.test(selector), `#2A2F36 only inside Steam's context menus (lifted by Steam), or a primary's rest under :hover: ${where}`);
    // 3.4.19 (W19): Play / Install keeps its own locked gunmetal rest (#23282E) under the parked pointer and while pressed.
    else if (fill === styles.CORE_PLAY_BUTTON.rest) assert.ok(/:is\(:hover,:active\)/.test(selector), `${fill} only as Play's rest under :hover: ${where}`);
    // 3.4.21 (Y6): Steam's own focused Play, which Steam brightens itself, is written at the lifted crimson.
    else if (fill === styles.CORE_LIFTED.crimson) assert.match(selector, /PlayButton|_P\b|\.DialogButton/, `${fill} only on Steam's Play: ${where}`);
    else if (fill) assert.ok(FILLS.has(fill), `fill ${fill} is the standard's: ${where}`);
    const ring = body.match(/box-shadow:([^;]*)/)?.[1];
    // 3.4.15 (items 3, 32): no ring on art and none on a control inside a focused row. What is left: the black hairline
    // that keeps art's short line readable (a ::after mark), and a checkbox that has the focus itself, alone.
    if (ring && !/^none/.test(ring)) {
      if (/::after/.test(selector)) assert.match(ring, /^0 0 0 1px rgba\(0, 0, 0, 0\.55\) !important$/, `a mark's keyline only: ${where}`);
      else { assert.match(ring, /^0 0 0 2px #000000, 0 0 0 5px #E0314A !important$/, `a ring is the standard's: ${where}`); assert.match(selector, /checkbox|Checkbox/i, `a ring only on a checkbox with the focus itself: ${where}`); }
    }
    // 3.4.15 (item 7): nothing lifts on focus, art included (a lifted cover was cut flat by its scroller).
    assert.doesNotMatch(body, /translate:0 -/, `no lift: ${where}`);
  }
});

// ---- Core's own pages: the components' style text ----

function files(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(tsx?|mts)$/.test(name) ? [path] : [];
  });
}
// ${...} expressions (balanced braces) become a placeholder; a coreFocus(...) call becomes CORE_FOCUS_STANDARD.
function flatten(text) {
  let out = "", i = 0;
  while (i < text.length) {
    if (text[i] === "$" && text[i + 1] === "{") {
      let depth = 1, j = i + 2;
      while (j < text.length && depth) { if (text[j] === "{") depth++; else if (text[j] === "}") depth--; j++; }
      const inner = text.slice(i + 2, j - 1);
      out += /coreFocus\(|focusRule\(|focusCssText\(/.test(inner) ? "CORE_FOCUS_STANDARD" : /HOME_TILE_RING|focusRingShadow|focusRingValue/.test(inner) ? "CORE_FOCUS_RING" : "X";
      i = j;
    } else { out += text[i]; i++; }
  }
  return out.replace(/'\s*\+\s*coreFocus\([^)]*\)\s*\+\s*'/g, "CORE_FOCUS_STANDARD");
}
// Art keeps its lift (the tile form); growth on a focused window card is its size, not a highlight.
const ART = /core-tile|ph-window-card|ph-app-tile\.ph-moving|core-favorite|core-ctile|core-home-tile/;

test("Core's pages: every focus or hover look comes from the builder; no stray underline, inset edge, ring, outline or lift", () => {
  const skip = new Set(["coreFocus.ts", "coreUiStyles.ts", "qamIcons.ts", "historyImages.ts"]);
  const offenders = [];
  let standard = 0;
  for (const path of files(src.pathname)) {
    const name = path.split(/[\\/]/).pop();
    if (skip.has(name)) continue;
    const text = flatten(readFileSync(path, "utf8"));
    for (const [, selector, body] of text.matchAll(/([^{};`'"]*(?:\.gpfocus|:focus|:hover|\.ph-focus)[^{};`'"]*)\{([^{}]*)\}/g)) {
      if (!/:/.test(body) && !/CORE_FOCUS/.test(body)) continue;
      // Only the element's own state, not a descendant of a focused element.
      const own = selector.split(",").some(part => !/(\.gpfocus|:focus(?:-visible)?|:hover|\.ph-focus)(\)|[\w-])*\s+[^\s]/.test(part.trim()));
      if (!own) continue;
      // The Dashboard's "moving an app" mode marks the tile being moved, focused or not: a mode, not a focus look.
      if (selector.split(",").every(part => /ph-moving/.test(part))) continue;
      if (/CORE_FOCUS_STANDARD/.test(body)) { standard++; continue; }
      const where = `${name}: ${selector.trim().slice(0, 110)}`;
      const bad = [/inset\s+0\s+-?\dpx/, /inset\s+\d+px\s+0\s+0/, /inset\s+0\s+0\s+0/, /outline\s*:\s*\d+px\s+solid/, /outline-color/, /border-color\s*:\s*(X|#E0314A)/,
        /translateY\(/, /scale\(1\.0/, /brightness\(/, /background(-color)?\s*:\s*(X|#2A2F36|#3A4048|#1A1D21)/];
      for (const pattern of bad) {
        if (pattern.test(body) && !(ART.test(selector) && /translate|scale/.test(pattern.source))) offenders.push(`${where} -> ${pattern}`);
      }
    }
  }
  assert.deepEqual(offenders, [], "focus looks of their own outside coreFocus.ts");
  assert.ok(standard >= 40, `Core's pages use the builder (${standard} rules)`);
});

test("every Core page that styles a focus imports the builder from corePalette", () => {
  for (const name of ["CoreTaskManager.tsx", "coreApps.tsx", "ControlCenter.tsx", "CoreUpdatesPanel.tsx", "WindowsUpdatesSection.tsx", "HealthSection.tsx", "CorePluginsSection.tsx", "coreSettingsMerge.tsx",
    "PluginStorePage.tsx", "CoreUiTourPanel.tsx", "JarvisSection.tsx", "VoiceSection.tsx", "StreamSection.tsx", "SwipeTypingSection.tsx", "AutomationsSection.tsx", "ControlsSection.tsx",
    "DailyHistory.tsx", "QamSettings.tsx", "coreHome.tsx", "coreCollectionPage.tsx", "CoreAchievementsTab.tsx", "club/ClubTab.tsx", "quickSettings/losslessProfiles.tsx", "PlayhubOnboarding.tsx", "CoreRestartPrompt.tsx"]) {
    const text = readFileSync(new URL(name, src), "utf8");
    assert.match(text, /import \{[^}]*\bcoreFocus\b[^}]*\} from "\.{1,2}\/corePalette"|import \{[^}]*\bcoreFocus\b[^}]*\} from '\.{1,2}\/corePalette'/, name);
  }
});
