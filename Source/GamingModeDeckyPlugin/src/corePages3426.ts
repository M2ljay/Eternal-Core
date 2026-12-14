// Eternal Core 3.4.26 (agent m4/3426-pages): the stylesheet parts of queue AN1, AN2, AN3, AN5, AM11-AM18, each built
// from selectors coreUiStyles.ts resolves from Steam's class maps (or Core's own marks) and proved against the 3.4.25
// tour (ui-tour-3.4.25-20261208-230046, json/). Pure; imports only coreFocus.ts. No has-selector anywhere.
import { CORE_FOCUS, focusDeclarations, focusLineLayers, primaryFocusDeclarations } from "./coreFocus";

const ROOT = "html[data-core-ui]";
const BOOST = ":not(#core-ui-boost)";
const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");
const FOCUS_ROW = focusDeclarations("row");
const FOCUS_PRIMARY = primaryFocusDeclarations();
export const PAGES_3426 = { hairline: "rgba(255,255,255,.06)", settingsHairline: "rgba(255,255,255,.07)", crimson: "#E0314A", gunmetal: "#23282E", text: "#D6DCE4", white: "#FFFFFF" } as const;

// ---- AN2 (Vonn's VR photo 7f02d747: the open tab's line touched the NerveGear and spanned icon + label) ----
// The line is the tab title's ::after (libraryTabCss: CORE_FOCUS.line, 4 px up inside the label's 4 px padding: in
// json/12-library-vr the VR label span._1nq0ibcuVEbRv0z_wk9pIQ (tabbedpage.TabTitle) is 61..93, its 24 px icon 65..89 and
// the line 86..89, over the icon's bottom). On a tab with an icon the line sits LIBRARY_TAB_LINE_GAP_PX under the icon
// and the label (their content box ends at the label's bottom less its 4 px padding), centred on the label's box, which
// holds the icon and the name with equal padding either side, so it is centred under the two as one unit.
export const LIBRARY_TAB_LINE_GAP_PX = 7;
export const LIBRARY_TAB_LABEL_PAD_PX = 4;
export function libraryTabLineBottomPx(): number { return -(LIBRARY_TAB_LINE_GAP_PX - LIBRARY_TAB_LABEL_PAD_PX + CORE_FOCUS.line.heightPx); }
export function libraryTabLine3426Css(scopes: string[], tabs: string[], titles: string[]): string {
  if (!scopes.length || !tabs.length || !titles.length) return "";
  const L = CORE_FOCUS.line;
  // One id's weight (BOOST): over libraryTabCss's marker, scoped by the tabbed page's class and a Core mark.
  const lines = scopes.flatMap(scope => tabs.flatMap(tab => titles.map(title => `${scope} ${tab}[data-core-tab][data-core-icon]${BOOST} ${title}::after`)));
  return `${lines.join(",")}{${imp({ bottom: `${libraryTabLineBottomPx()}px`, left: "50%", right: "auto", width: `${L.lengthPx}px`, "margin-left": `-${L.lengthPx / 2}px`, transform: "none" })}}`;
}

// ---- AN2: Steam's Library Filters dialog (coreLibraryFilters3426.ts marks it; learned compounds style it at frame 0) ----
// Dark surface over the stars (the dialog is a Starfield host: coreUiStyles.ts CORE_UI_HOSTS "library-filters"),
// hairline rows, #4B545D plate with the 3 px crimson left bar on focus, crimson radio and check accents, no white row.
export function libraryFilters3426Css(roots: string[]): string {
  const list = roots.filter(Boolean);
  if (!list.length) return "";
  const at = (tail: string) => list.map(root => `${ROOT} ${root}${tail}`).join(",");
  const rows = ' :is(.Focusable,[role="radio"],[role="checkbox"],[role="option"],label)';
  return `${at(BOOST)}{${imp({ "background-color": "#000000", "background-image": "none", border: `1px solid rgba(255,255,255,.08)`, "border-radius": "10px", "box-shadow": "none", color: PAGES_3426.text, "accent-color": PAGES_3426.crimson })}}` +
    `${at(` :is(div,section,label,span,h1,h2,h3)${BOOST}`)}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent" })}}` +
    `${at(`${rows}${BOOST}`)}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": "0", "border-bottom": `1px solid ${PAGES_3426.hairline}`, color: PAGES_3426.text, "padding-left": `${CORE_FOCUS.gutterPx + 1}px` })}}` +
    `${at(`${rows}:is(.gpfocus,:focus-visible)${BOOST}${BOOST}`)}{${imp({ ...FOCUS_ROW, "border-radius": "6px", "border-bottom-color": "transparent" })}}` +
    `${at(`${rows}:is(.gpfocus,:focus-visible) *${BOOST}`)}{${imp({ color: PAGES_3426.white })}}` +
    // Radio and check accents: a checked control is crimson (border and fill), Steam's blue is never drawn.
    `${at(` :is([role="radio"],[role="checkbox"],.DialogCheckbox,.DialogRadioButton)[aria-checked="true"]${BOOST}`)}{${imp({ "border-color": PAGES_3426.crimson, color: PAGES_3426.crimson })}}` +
    `${at(` :is(.DialogCheckbox.Active,.DialogRadioButton.Active,[aria-checked="true"] > .DialogCheckbox)${BOOST}`)}{${imp({ "background-color": PAGES_3426.crimson })}}` +
    `${at(` :is(svg circle,svg path)[fill*="1a9fff" i]${BOOST}`)}{${imp({ fill: PAGES_3426.crimson })}}` +
    `${at(` :is(svg circle,svg path)[stroke*="1a9fff" i]${BOOST}`)}{${imp({ stroke: PAGES_3426.crimson })}}` +
    `${at(BOOST)}{${imp({ "--gpSystemLightBlue": PAGES_3426.crimson, "--gpColor-Blue": PAGES_3426.crimson, "--gpColor-BlueHi": PAGES_3426.crimson, "--gpStoreBlue": PAGES_3426.crimson })}}`;
}

// ---- AN3 / AM11 (json/30-game-rom: the focused ROM Play div._3ydigb6zZAjJ0JCDgHwSYA.romm-native-play.gpfocus computed
// rgb(224,49,74) with no background image, no white line). The Collector paints the fill with its two-id boost and draws
// its line as ::after, which Core's game-play-flat-3420 hides on every actionbutton.PlayButton; Core's line (the primary's
// background layers) then lost to The Collector's background shorthand. Three boosts: Core's crimson fill and white line.
export function romPlayLine3426Css(): string {
  const play = ":is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)";
  return `${ROOT} .romm-game-view ${play}:is(.gpfocus,:focus-visible,:focus)${BOOST}${BOOST}${BOOST}{${imp(FOCUS_PRIMARY)}}`;
}

// ---- AN3 / AM18 (json/28-game-steam-controller): View Layout (button.DialogButton.Primary.gpfocus, rgb(224,49,74) with
// FOCUS_UNDER's crimson line, invisible on crimson) takes the primary's white line; the Official Layout row
// (button._3lO3wa99qU2ExNsm6la1zR, configurator.CurrentConfigurationButton: gunmetal rgb(35,40,46), 9 px corners, from
// overlay-configurator) is a hairline row on the stars, the standard's row focus. `main` = configurator
// .ControllerConfiguratorMain (div.APY6jDS50MNUPuX38IgC0), `current` = CurrentConfigurationButton.
export function controllerPage3426Css(main: string[], current: string[]): string {
  const mains = main.filter(Boolean), currents = current.filter(Boolean);
  const primary = mains.map(sel => `${ROOT} ${sel} .DialogButton.Primary:is(.gpfocus,:focus-visible)${BOOST}${BOOST}${BOOST}`);
  const rows = currents.map(sel => `${ROOT} ${sel}${BOOST}${BOOST}`);
  return (primary.length ? `${primary.join(",")}{${imp(FOCUS_PRIMARY)}}` : "") +
    (rows.length ? `${rows.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": "0", border: "0", "border-bottom": `1px solid ${PAGES_3426.hairline}`, "padding-left": `${CORE_FOCUS.gutterPx + 9}px` })}}` +
      `${rows.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp({ ...FOCUS_ROW, "border-radius": "6px", "border-bottom-color": "transparent" })}}` : "");
}

// ---- AM17 (json/35-game-rom-mods: Forge's focused row button.forge-row.forge-navrow had the #4B545D plate with the
// line underneath, no left bar) and AM13 (json/23-game-steam-activity: Forge's Mods card button.forge-card
// [data-forge-steam-tab] drawn in Core's game page): Forge's rows take the standard's row focus (the 3 px crimson bar in
// its gutter); its card on Steam's Activity tab is a hairline row on the stars, not a gunmetal box. Forge's classes are
// its own (unhashed); styled from Core.
export function forgeRows3426Css(): string {
  const rows = `${ROOT} :is(.romm-game-view,[data-core-page="game"] *) button.forge-row`;
  const card = `${ROOT} button.forge-card[data-forge-steam-tab]`;
  return `${rows}:is(.gpfocus,:focus-visible)${BOOST}${BOOST}${BOOST}{${imp({ ...FOCUS_ROW, "border-radius": "6px" })}}` +
    `${card}${BOOST}${BOOST},${card}${BOOST}${BOOST}::before,${card}${BOOST}${BOOST}::after{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", "border-radius": "0", filter: "none", "backdrop-filter": "none" })}}` +
    `${card}${BOOST}${BOOST}{${imp({ width: "100%", "max-width": "100%", height: "auto", "min-height": "0", "border-bottom": `1px solid ${PAGES_3426.hairline}`, "padding-left": `${CORE_FOCUS.gutterPx + 1}px`, "justify-content": "flex-start" })}}` +
    `${card}${BOOST}${BOOST} *{${imp({ "background-color": "transparent", "box-shadow": "none" })}}` +
    `${card}:is(.gpfocus,:focus-visible)${BOOST}${BOOST}${BOOST}{${imp({ ...FOCUS_ROW, "border-radius": "6px", "border-bottom-color": "transparent" })}}`;
}

// ---- AM12 (json/50-settings-core-controller-2, 51-settings-core-notifications-5: Steam's own Controller and
// Notifications rows, gamepaddialog Field rows straight under the unhashed .DialogControlsSection, filled
// rgb(35,38,46) with 2 px corners): hairline rows on the stars; the focused row keeps the standard's plate and bar.
export function settingsRows3426Css(): string {
  const row = `${ROOT} .DialogControlsSection:is([data-core-route="settings"] *) > .Panel.Focusable${BOOST}${BOOST}`;
  return `${row}:not(.gpfocus):not(.gpfocuswithin):not(:focus-visible){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": "0", "border-bottom": `1px solid ${PAGES_3426.settingsHairline}` })}}`;
}

// ---- AM16 (json/40-settings-2: Settings' content pane, the unhashed .DialogContent scroller (div._16sYNwqxz6giarbVaRUl7R,
// 0..758) is clipped at 40 px (settings-header-clip-3424), so a row resting across that edge was cut): Steam's
// scroll-into-view keeps the focused row clear of the clip (scroll padding), and the pane rests on a row's top edge
// (proximity snap to each row of a section, so a scroll that ends near a row aligns it under the clip).
export const SETTINGS_REST_TOP_PX = 40 + 16;
export function settingsRest3426Css(panes: string[]): string {
  const list = panes.filter(Boolean);
  if (!list.length) return "";
  return `${list.map(pane => `${ROOT} ${pane} .DialogContent${BOOST}`).join(",")}{${imp({ "scroll-padding-top": `${SETTINGS_REST_TOP_PX}px`, "scroll-snap-type": "y proximity" })}}` +
    `${list.map(pane => `${ROOT} ${pane} .DialogContent .DialogControlsSection > .Panel${BOOST}`).join(",")}{${imp({ "scroll-snap-align": "start", "scroll-margin-top": `${SETTINGS_REST_TOP_PX}px` })}}`;
}

// ---- AM15 (tour 10-library-all-games-2: Aliens: Fireteam Elite drew Steam's blue default capsule) ----
// Steam's coverless capsule is its navy placeholder <img> with the game's name written over it in an element of its own
// (search tour: div._3CMVjtuNkVqNt8MqgR3j3j inside the art). That element's classes are learned the first time Core
// sees one (coreLearnedClasses.ts learnCoverlessName: Search's coverless tiles, a focused coverless Library cover) and
// the Library styles it from the stylesheet itself as Core's coverless tile: the obsidian gradient #21262D to #12151A
// over the whole capsule, a faint edge, the crimson tick and the name.
export const COVERLESS_3426 = { gradient: "linear-gradient(145deg,#21262D,#12151A)", edge: "rgba(255,255,255,0.08)", tick: "rgba(224,49,74,0.72)", tickW: 14, tickH: 2, inset: 12 } as const;
export function coverless3426Css(library: string, box: string, learned: string[]): string {
  const names = learned.filter(compound => /^(\.[A-Za-z_][\w-]*){1,4}$/.test(compound));
  if (!library || !box || !names.length) return "";
  const K = COVERLESS_3426;
  const at = names.map(name => `${ROOT} ${library} ${box} ${name}${BOOST}${BOOST}`);
  return `${at.join(",")}{${imp({ position: "absolute", left: "0", top: "0", right: "0", bottom: "0", width: "auto", height: "auto", margin: "0", "z-index": "3",
      display: "flex", "align-items": "flex-end", "justify-content": "flex-start", padding: `${K.inset}px ${K.inset}px ${K.inset + 8}px`, "box-sizing": "border-box", "border-radius": "inherit",
      "background-color": "#12151A", "background-image": `linear-gradient(${K.tick},${K.tick}), ${K.gradient}`, "background-size": `${K.tickW}px ${K.tickH}px, 100% 100%`,
      "background-position": `${K.inset}px calc(100% - ${K.inset}px), 0 0`, "background-repeat": "no-repeat", "box-shadow": `inset 0 0 0 1px ${K.edge}`,
      color: PAGES_3426.white, "font-size": "15px", "font-weight": "700", "line-height": "1.25", "text-align": "left", "text-shadow": "none", filter: "none", opacity: "1" })}}` +
    `${at.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: PAGES_3426.white, "text-shadow": "none" })}}`;
}

// ---- AN5 (Downloads; tour 39-downloads-2: the last Completed row ended at 717, the footer's top; photo cce0767c: the
// active download's header drew UPDATE ON LAUNCH, PATCH NOTES, "Updating files 3%" and "Estimated" over each other) ----
// Core's hero card (CoreDownloads3426.tsx) replaces Steam's top area while it shows (its own children are hidden there);
// Steam's rows are hairline rows on the stars with the standard's row focus; the lists clear the footer by
// DOWNLOADS_BOTTOM_PAD_PX and fade into it (the approved footer fade); Steam's speed graph never draws a light box; Steam's
// rows carry a STEAM badge while ROM rows are listed. `top` = downloads.TopSection (div._373v1eWNyaPKhgnea9FZSt), `row` =
// downloads.SectionItem (div._21P7c4MWmsU2QSZeL-uyZo), `name` = downloads.Name, `lists` = downloads.ItemLists.
export const DOWNLOADS_BOTTOM_PAD_PX = 41 + 48;
// The approved footer dark fade (the Library's and game pages': coreUiStyles.ts GAME_FOOTER_FADE), over the footer's band.
export const DOWNLOADS_FADE_PX = 41 + 48;
export const DOWNLOADS_FOOTER_FADE = "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.92) 45%, #000 100%)";
export function downloads3426Css(parts: { top?: string; row?: string; name?: string; lists?: string[]; graph?: string[] }): string {
  const page = `${ROOT} [data-react-nav-root]:is(html[data-core-page="downloads"] *)`;
  const out: string[] = [];
  if (parts.top) {
    out.push(`${ROOT} ${parts.top}[data-core-dl-hero]${BOOST}{${imp({ height: "auto", "min-height": "0", "max-height": "none", padding: "0", "background-color": "transparent", "background-image": "none", overflow: "visible" })}}`);
    out.push(`${ROOT} ${parts.top}[data-core-dl-hero] > :not(.core-dl-hero-host)${BOOST}{${imp({ display: "none" })}}`);
  }
  if (parts.row) {
    const row = `${ROOT} ${parts.row}${BOOST}${BOOST}`;
    out.push(`${row}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": "0", "border-bottom": `1px solid ${PAGES_3426.hairline}`, "padding-left": `${CORE_FOCUS.gutterPx + 1}px` })}}`);
    out.push(`${row}:is(.gpfocus,:focus-visible){${imp({ ...FOCUS_ROW, "border-radius": "6px", "border-bottom-color": "transparent" })}}`);
    if (parts.name) out.push(`${ROOT}[data-core-dl-mixed] ${parts.row} ${parts.name}::after{${imp({ content: '"STEAM"', display: "inline-flex", "align-items": "center", height: "18px", padding: "0 7px", "margin-left": "10px",
      "border-radius": "999px", "font-size": "10px", "font-weight": "800", "letter-spacing": ".08em", color: "#39D0FF", "background-color": "rgba(57,208,255,.14)", "vertical-align": "middle" })}}`);
  }
  // The lists' scroller is ItemLists > div > div (json/39-downloads-2: div._1l0LmmqDUXH19SjfELddn7 > div.Z6wLCsR5it0hjFblgrb6 >
  // div._1ugNiylO2vKXhirsGocAxa, overflow auto, 160..758 under the footer's 717); ItemLists clips and holds the fade.
  for (const list of (parts.lists ?? []).filter(Boolean)) {
    out.push(`${ROOT} ${list} > div > div${BOOST}{${imp({ "padding-bottom": `${DOWNLOADS_BOTTOM_PAD_PX}px`, "scroll-padding-bottom": `${DOWNLOADS_BOTTOM_PAD_PX}px`, "box-sizing": "border-box" })}}`);
    out.push(`${ROOT} ${list}${BOOST}{${imp({ position: "relative" })}}`);
    out.push(`${ROOT} ${list}${BOOST}::after{${imp({ content: '""', position: "absolute", left: "0", right: "0", bottom: "0", height: `${DOWNLOADS_FADE_PX}px`, "pointer-events": "none", "z-index": "5", "background-image": DOWNLOADS_FOOTER_FADE })}}`);
  }
  // 3.5.5 (item 6): every list scroller coreDownloads.ts marks (data-core-dl-scroller, the first scrolling ancestor of
  // its rows) keeps the footer's room too, however Steam nests the list.
  out.push(`${ROOT} [data-core-dl-scroller]:is(html[data-core-page="downloads"] *)${BOOST}${BOOST}{${imp({ "padding-bottom": `${DOWNLOADS_BOTTOM_PAD_PX}px`, "scroll-padding-bottom": `${DOWNLOADS_BOTTOM_PAD_PX}px`, "box-sizing": "border-box" })}}`);
  // The speed graph: whatever Steam fills behind it (a light box in photo cce0767c) is cleared; the lines stay.
  const graphs = [...(parts.graph ?? []), `${page} [data-core-dl-part="graph"]`].filter(Boolean);
  out.push(`${graphs.join(",")},${graphs.map(sel => `${sel} > *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0" })}}`);
  out.push(`${graphs.map(sel => `${sel} rect[fill]:not([fill="none"])`).join(",")}{${imp({ fill: "transparent" })}}`);
  return out.join("");
}
