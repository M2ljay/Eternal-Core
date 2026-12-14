// Eternal Core: Core UI (docs/eternal/CORE-UI.md). Builds the one stylesheet Core's plugin injects: phase 1 (the
// global chrome, the Steam menu, Quick Access, context menus) and phase 2 (Home, the Library's tab bar, grid and
// collection tiles).
//
// Steam's class names are hashed and change between builds, so no hashed name is written here. Every
// selector comes from one of Steam's class maps (readable key -> hashed class string), found through
// steamModules.ts: the classic class-map search on Decky 3, then the ES-module client's variables and module
// scopes (findVar / findModuleScopeByVar) on Decky 4. A rule whose map or key is missing on the running
// client is left out (and reported, so the runtime can log it once); the rest still apply.
//
// Every selector starts with html[data-core-ui] (set only while the "Core UI" setting is on) and repeats its
// target class, and every declaration is !important: Core UI wins over a CSS Loader theme on the areas it
// styles (see CORE-UI.md, "CSS Loader").
//
// Some rules key on attributes the runtime sets after looking at the live page (coreUi.ts, coreUiDom.ts,
// coreLibraryIcons.ts): which Quick Access element is the real panel, which large layers inside it are opaque,
// whether the top bar sits over art, which Library tab or collection tile is which console family.
//
// Pure on purpose (three imports, steamModules.ts, the generated marks coreMarkArt.ts and the focus standard coreFocus.ts,
// all pure): tests run it against fake Decky 3 and Decky 4 libraries.

import { findClassModule } from "./steamModules";
// 3.4.24 (AD1): the built sheet holds no :has(); each one becomes a Core-set attribute (coreHasMarks.ts).
import { expandHas, stripHas, type HasMark } from "./coreHasMarks";
// 3.4.22 (Z22): the controller stat's own class names, learned once by coreUiDom.ts markControllerStats.
import { learnedControllerStatClasses, learnedSettingsBlue, learnedLibraryFilters, learnedCoverlessName } from "./coreLearnedClasses";
// 3.4.27 (agent m4/3427-core): AS1, AS2, AS7, AS8, AS12.
import { libraryBar3427Css, libraryLineUnder3427Css, settings3427Css } from "./core3427Core";
// 3.4.28 (agent m4/3428-ingame): BA4/BB1/BB2/BC2, BA5/BC4, BC1.
import { inGame3428Css } from "./core3428InGame";
import { inGame3501Css } from "./core3501InGame";
import { perfOverlay3502Css } from "./core3502M1";
// 3.5.2 (Mark V milestone 4): the in-game Control Map and the achievements leftovers.
import { controlMap3502Css } from "./core3502Control";
// 3.4.28 (agent m4/3428-perf): AW5, the Power menu's own backdrop.
import { power3428Css } from "./core3428Perf";
// 3.4.26 (agent m4/3426-pages): the stylesheet parts of AN2, AN3, AN5, AM11-AM17.
import { controllerPage3426Css, coverless3426Css, downloads3426Css, forgeRows3426Css, libraryFilters3426Css, libraryTabLine3426Css, romPlayLine3426Css,
  settingsRest3426Css, settingsRows3426Css } from "./corePages3426";

import { FAMILY_EMBLEMS, WORDMARK_CORE_BY_ETERNAL } from "./coreMarkArt";
import { captureCss3427 } from "./coreCapture3427";
// 3.4.28 (agent m4/3428-pages: AW1, AW3): corePages3428.ts.
import { pagePlate3428Css, settingsRows3428Css } from "./corePages3428";
import { CORE_COVER_FOCUS, COVER_FOCUS_SCALE, coverFocusCss, CORE_MEDIA_COVER_FOCUS, CORE_FOCUS, focusDeclarations, focusEdgeLayers, focusLineLayers, focusMarkDeclarations, focusRingValue, primaryFocusDeclarations, primaryRestDeclarations } from "./coreFocus";
// Mark V: Core's micro-alone orb (the form the brand uses below ALONE_BELOW_PX, 64 px; the Steam menu's logo is 44 px).
const CORE_EMBLEM_SVG = FAMILY_EMBLEMS.core.micro;
export const CORE_UI_ATTRIBUTE = "data-core-ui";
export const CORE_UI_STYLE_ID = "core-ui-style";
export const CORE_UI_STARS_ATTRIBUTE = "data-core-ui-stars";
export const CORE_UI_HOST_ATTRIBUTE = "data-core-ui-host";
// 3.4.13 polish: set on the box of a dialog Core draws itself inside Steam's ModalRoot (the UI Tour's results, the restart
// prompt). Steam's dialog frame around such a box is cleared (no gunmetal plate, no padding, no Steam gradient): the box
// is the dialog, black with the Starfield and a gunmetal edge, never a Core page inside Steam's blue-grey frame.
export const CORE_OWN_DIALOG_ATTRIBUTE = "data-core-own-dialog";
// 3.4.8: equal to coreLabels.ts CORE_MANAGED_PLUGIN_ATTRIBUTE (a test keeps them equal; this module has two imports).
export const CORE_MANAGED_PLUGIN_ATTRIBUTE = "data-core-managed-plugin";
// 3.4.26 (AN2): equal to coreLibraryFilters3426.ts LIBRARY_FILTERS_ATTRIBUTE (a test keeps them equal).
export const LIBRARY_FILTERS_ATTRIBUTE_3426 = "data-core-library-filters";
// 3.4.8: equal to coreDownloads.ts DOWNLOADS_ROUTE_EMPTY_ATTRIBUTE (a test keeps them equal).
const DOWNLOADS_ROUTE_EMPTY = "data-core-downloads-route-empty";
// 3.3.8: set by the runtime on a Starfield canvas only while its surface is on screen; without it the canvas is hidden.
export const CORE_UI_LIVE_ATTRIBUTE = "data-core-ui-live";
// Set by the runtime on large opaque layers inside a black panel (they would hide the stars).
export const CORE_UI_CLEAR_ATTRIBUTE = "data-core-ui-clear";
// Set by the runtime on the top bar and the button-hint bar: "black" when Steam paints them over a plain page,
// "clear" over game art.
export const CORE_UI_CHROME_ATTRIBUTE = "data-core-ui-chrome";
// 3.3.10: set by the runtime on the top bar while the page under it has scrolled past its first screen ("hidden").
export const CORE_UI_HEADER_ATTRIBUTE = "data-core-ui-header";
// Library decoration (coreLibraryIcons.ts): the tab or tile's family and key; the icon arrives as --core-icon.
export const CORE_UI_TAB_ATTRIBUTE = "data-core-tab";
export const CORE_UI_TILE_ATTRIBUTE = "data-core-collection";
export const CORE_UI_TONE_ATTRIBUTE = "data-core-tone";
// 3.4.16: Steam's toggle in Core's colours (the "toggles" rule), and what the UI Tour's toggle probe expects.
export const CORE_TOGGLE = { onTrack: "#E0314A", onKnob: "#FFFFFF", offTrack: "#2A2F36", offKnob: "#D6DCE4" } as const;
export const CORE_UI_ICON_ATTRIBUTE = "data-core-icon";
const ROOT = `html[${CORE_UI_ATTRIBUTE}]`;
// 3.5.5 (item 5): the empty Media page's marks (written by coreUi.ts markMediaPlain3505; equal to core3505.ts's).
export const MEDIA_EMPTY_ON_3505 = "data-core-media-empty-on";
export const MEDIA_PLAIN_3505 = "data-core-media-plain";

// The corner rule (CORE-UI.md, "Corners"). 3.4.6 (queue 14b, the "middle ground" Vonn approved on Dec 4): one small
// set of radius tokens. Big panels and cards (context menus, dialogs, game-info cards) 8 px (the float token); things
// you touch more: buttons, rows and tabs 9 px, game covers and tiles 10 px, toasts 12 px; checkboxes and key glyphs
// 4 px; toggles stay pills. Square (0) only for what is anchored to the screen's edges: the full-height side panels,
// the top bar and the footer. Core's crimson edge is no longer a border-like inset shadow (a corner cut it into a
// crescent) but a 3 px bar with rounded ends set just inside the left edge (EDGE_BAR); a focus ring follows the
// element's corner at a small offset. corePalette.ts repeats the numbers for Core's own pages (a test keeps both equal).
export const CORE_RADII = { panel: 8, control: 9, tile: 10, toast: 12, small: 4 } as const;
export const CORE_RADIUS_VARS = { panel: "--core-r-panel", control: "--core-r-control", tile: "--core-r-tile", toast: "--core-r-toast", small: "--core-r-small" } as const;
export const CORE_EDGE_BAR = { widthPx: 3, insetPx: 6, endPx: 8 } as const;
export const CORE_FOCUS_RING = { offsetPx: 2, widthPx: 3 } as const;
export const CORE_RADIUS_FLOAT_VAR = "--core-radius-float";
export const CORE_RADIUS_FLOAT = `${CORE_RADII.panel}px`;
const FLOAT = `var(${CORE_RADIUS_FLOAT_VAR}, ${CORE_RADIUS_FLOAT})`;
const radiusVar = (name: keyof typeof CORE_RADII) => `var(${CORE_RADIUS_VARS[name]}, ${CORE_RADII[name]}px)`;
const PANEL = FLOAT;
const CONTROL = radiusVar("control");
const TILE = radiusVar("tile");
const TOAST_RADIUS = radiusVar("toast");
const SMALL = radiusVar("small");
const PILL = "999px";
const SQUARE = "0";
// The crimson edge bar as background layers (two round caps and the bar between them), so it needs no pseudo-element
// and survives any corner: CORE_EDGE_BAR.widthPx wide, insetPx from the left edge, endPx clear of the top and bottom.
// 3.4.10: coreFocus.ts owns the drawing (focusEdgeLayers); this name stays for callers.
export function edgeBarLayers(color: string, bar: { widthPx: number; insetPx: number; endPx: number } = CORE_EDGE_BAR): Record<string, string> {
  return focusEdgeLayers(color, bar);
}
const EDGE_BAR = edgeBarLayers("#E0314A");
// A focus ring that follows the element's own corner, CORE_FOCUS_RING.offsetPx off it (the gap in the page's black).
export function focusRingShadow(color = "#E0314A", ring: { offsetPx: number; widthPx: number } = CORE_FOCUS_RING): string {
  return focusRingValue(color, ring);
}

// Colours: corePalette.ts (CORE), repeated here so this file stays loadable on its own.
// 3.4.15 (item 18, option B): what a large box becomes (no fill, no frame), and the one fill a small input field keeps.
const NO_BOX = { "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", outline: "none" } as const;
export const FIELD_FILL = "rgba(255,255,255,0.06)";
const C = { black: "#000000", gunmetal: "#1A1D21", raised: "#2A2F36", raisedFocus: "#3A4048", steel: "#D6DCE4", hint: "#9AA4AE", text: "#E6EAEE", white: "#FFFFFF", crimson: "#E0314A", crimsonText: "#EA5A68" } as const;

// 3.4.10: the one focus and hover standard (coreFocus.ts; CORE-UI.md, "One focus standard (3.4.10)"). Every focus or
// hover rule below writes one of these and nothing else of its own (tests/coreFocus3410.test.mjs scans for strays).
// FOCUS_ROW: list-like items, the power menu's look (grey fill, crimson bar inside the left edge, white text).
// FOCUS_UNDER: what cannot take a left bar (tabs, segments, buttons in a row, top-bar items, fields): the grey fill and a
// crimson line underneath. FOCUS_PRIMARY: a crimson button keeps its fill; its line is white. FOCUS_TILE: art, the ring.
// FOCUS_ROW_LIFTED: inside Steam's context menus, where Steam brightens the focused item itself (CORE_FOCUS.liftedFill).
const FOCUS_ROW = focusDeclarations("row");
const FOCUS_UNDER = focusDeclarations("under");
// 3.4.16 (G2): a primary button is gunmetal at rest (PRIMARY_REST) and crimson only while focused (FOCUS_PRIMARY, with the
// short white line underneath); no gradient, no outer ring (coreFocus.ts CORE_PRIMARY).
const FOCUS_PRIMARY = primaryFocusDeclarations();
// 3.4.22 (Z33): a button at rest in the game overlay's windows (the guide's gunmetal).
const Z33_BUTTON_REST = "#23282E";
const PRIMARY_REST = primaryRestDeclarations();
const FOCUS_TILE = focusDeclarations("tile");
const FOCUS_ROW_LIFTED = focusDeclarations("row", { fill: CORE_FOCUS.liftedFill });
// 3.4.15 (item 32): the left padding a wide row keeps for its bar (CORE_FOCUS.gutterPx, plus 1 px of air).
export const ROW_GUTTER_PX = CORE_FOCUS.gutterPx + 1;
// 3.4.15 (item 3, Vonn: "we never agreed on the red border. A short red line underneath will suffice."): art's focus is
// the short crimson line inside the bottom of the art, drawn by the tile's ::after; never a ring, never a lift (item 7:
// a lifted cover was cut flat by the scroller's top edge). TILE_LINE: the same line as background layers, for a tile
// whose own background shows (Core's gunmetal console tiles, where ::before and ::after hold the icon and the name).
const TILE_MARK = focusMarkDeclarations();
const TILE_LINE = focusLineLayers();
function tileMarkCss(selectors: string[]): string {
  const list = selectors.filter(Boolean);
  return list.length ? `${list.map(sel => `${sel}::after`).join(",")}{${imp(TILE_MARK)}}` : "";
}

const DISPLAY_FONT_STACK = 'var(--core-font-display, "Rajdhani", "Motiva Sans", Arial, sans-serif)';
// Console-family tones (Library tabs and collection tiles; MAPPING.md of the Core icon set). All Games, Installed,
// VR and Completed are steel with no tone.
export const CORE_FAMILY_TONES = { playstation: "#6E8CB8", nintendo: "#B07A84", sega: "#5E9E9A", xbox: "#7FA36B", retro: "#8F7CB0" } as const;

// Core's ring mark (assets/playhub-logo-decky.svg): the only logo on the Steam menu, top left, in its own space.
// Mark V (Vonn, 13 Dec 2026): Core's small marks on Steam's pages (all under 64 px) are the micro-alone orb
// (docs/eternal/brand/marks/core-orb-micro-alone.svg, generated into coreMarkArt.ts); this file keeps the name every
// caller uses.
export const CORE_RING_MARK_SVG = CORE_EMBLEM_SVG;
export const CORE_RING_MARK = "data:image/svg+xml," + encodeURIComponent(CORE_RING_MARK_SVG);
// The mark's reserved band at the top of the Steam menu: no row and no focus highlight is ever inside it.
export const CORE_MENU_LOGO_BAND = 80;
// 3.4.8 (queue 18, design spec 1) put Core's family lock, CORE and "by Eternal" on the Steam menu. Mark V (13 Dec 2026):
// the band holds the master's outlined CORE BY ETERNAL lockup (marks/core-by-eternal-horizontal.svg), one picture, so
// the maker can never sit apart from the word. Its ink (the orb, from x 8 of its 360-unit box) starts where the rows'
// 24 px icons start (24 px row padding + 4 px in their 32 px cell = 28 px). Drawn wordHeightPx tall at leftPx, wordTopPx.
const CORE_MENU_WORD_HEIGHT = 36;
export const CORE_MENU_WORDMARK_SVG = WORDMARK_CORE_BY_ETERNAL.replace(/ width="360" height="80"/, ` width="${Math.round(CORE_MENU_WORD_HEIGHT * 4.5)}" height="${CORE_MENU_WORD_HEIGHT}"`);
const CORE_MENU_WORD_WIDTH = Math.round(CORE_MENU_WORD_HEIGHT * 4.5);
const CORE_MENU_INK_INSET = Math.round(CORE_MENU_WORD_HEIGHT * 8 / 80 * 10) / 10;
export const CORE_MENU_ICON_LEFT_PX = 28;
export const CORE_MENU_LOCKUP = { leftPx: Math.round((CORE_MENU_ICON_LEFT_PX - CORE_MENU_INK_INSET) * 10) / 10, inkInsetPx: CORE_MENU_INK_INSET, wordTopPx: 22, wordHeightPx: CORE_MENU_WORD_HEIGHT,
  wordWidthPx: CORE_MENU_WORD_WIDTH, makerPx: 11, makerTopPx: 50 } as const;
export const CORE_MENU_WORDMARK = "data:image/svg+xml," + encodeURIComponent(CORE_MENU_WORDMARK_SVG);
// White at 6% (0x0F of 0xFF), written as hex so the shadow has no commas.
export const CORE_MENU_HAIRLINE = "#FFFFFF0F";
export const CORE_MENU_MAKER = "by Eternal";
// Mark V: the lockup carries "BY ETERNAL" itself, so the band's second layer (3.4.9's "by Eternal" picture) is empty.
export const CORE_MENU_MAKER_SIZE = { width: 1, height: 1 } as const;
export const CORE_MENU_MAKER_ART = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"/>');

export type CoreUiMapName = "mainmenu" | "quickaccess" | "controls" | "footer" | "header" | "dropdown" | "contextmenu"
  | "gamepadui" | "tabbedpage" | "library" | "appgrid" | "portrait" | "recentgames" | "carousel" | "home" | "gamepaddialog"
  // 3.3.9: the game page, Settings, Downloads, the overlay and the controller configurator, search.
  | "appheader" | "appdetails" | "appsection" | "playsection" | "settings" | "toggle" | "downloads" | "downloadbar"
  | "overlay" | "configurator" | "configsummary" | "searchbar" | "searchresults" | "suggestions"
  // 3.3.10: the in-game Steam menu's own module (it was matched as mainmenu), Settings' text styles.
  | "settingstext"
  // 3.3.15 (in-game review I8): Steam's on-screen keyboard (key names from CSS Loader's translation table).
  | "keyboard"
  // 3.3.11: the game page's outer view (its overview panel and the "Glassy" panel Steam tints) and the Play button.
  | "appview" | "actionbutton"
  // 3.3.12 (second pass): Steam's notification templates (Quick Access's Notifications rows and the pop-up toasts).
  | "toasttemplates"
  // 3.3.13: Steam's focus ring element (not yet read live: hidden by focus-no-ring when this client has it).
  | "focusring"
  // 3.4.5: Steam's gamepad slider (@decky/ui's gamepadSliderClasses: SliderControl, SliderTrack, SliderHandle...).
  | "slider";
export type CoreUiMaps = Partial<Record<CoreUiMapName, Record<string, string>>>;

// How each class map is recognised (3.3.8): a signature of keys, never one key. `all` must all be present (kept to keys
// Steam has carried for years), each `any` group needs at least one of its keys (a key Steam renamed or dropped has
// siblings that stand in for it), and no `none` key may be present. 3.3.8 because Steam dropped quickaccess's
// TabContentColumn and gamepaddialog's FieldChildren, and the one-key matchers then disabled all of Quick Access.
// The real key lists of both modules are test fixtures (tests/fixtures/steam-class-maps.json); CORE-UI.md has them.
// 3.3.10: `prefer` names keys only the right module carries. When more than one module matches a signature (TV: the
// Steam menu's signature matched the in-game menu's module first), the one with the most `prefer` keys wins, then the
// one with the most signature keys, and the snapshot records the ambiguity (findCoreUiMapsDetailed).
export type CoreUiMapSignature = { all: string[]; any?: string[][]; none?: string[]; prefer?: string[] };
// Keys only the Steam menu's own module has (webpack 56461 on the November 2026 client, read live; "Runnning" is
// Steam's spelling).
const MAIN_MENU_UNIQUE = ["mainMenuCloseDurationMS", "MainMenuEmbedded", "RunnningAppSeparator", "RunningAppIcon", "CurrentUserAvatar"];
export const CORE_UI_MAP_SIGNATURES: Record<CoreUiMapName, CoreUiMapSignature> = {
  // The Steam menu and its in-game variant (AppRunningControls, NavigationColumn, AppColumn...) are one module
  // (3.3.11 snapshot: one module carries mainMenuCloseDurationMS and AppRunningControls together). It needs one of the
  // menu's own keys; Steam ships it twice (3.3.11: identical key lists), and the copies are merged (mergeMaps).
  mainmenu: { all: ["Menu", "ItemIcon", "ItemLabel"], any: [MAIN_MENU_UNIQUE], prefer: MAIN_MENU_UNIQUE },
  // @decky/ui's quickAccessMenuClasses (webpack 34544 on the November 2026 client: no TabContentColumn any more).
  quickaccess: { all: ["TabGroupPanel", "Tab", "Title"],
    any: [["Tabs", "TabsWithFooter", "BottomTabs", "TabList"], ["TabContentColumn", "AllTabContents", "ContentTransition"], ["QuickAccessMenu", "Menu", "Container"]],
    prefer: ["QuickAccessMenu", "QuickAccessMenuEmbedded", "AllTabContents", "TabGroupPanel"] },
  controls: { all: ["PanelSection"], any: [["PanelSectionTitle", "PanelSectionRow"]], none: ["TabGroupPanel", "QuickAccessMenu"] },
  footer: { all: ["BasicFooter"], any: [["QuickAccessFooter", "Opaque"]], prefer: ["QuickAccessFooter", "Opaque"] },
  header: { all: ["Header"], any: [["HeaderDownloadContainer", "HeaderOpaque"]], prefer: ["HeaderOpaque", "Clock"] },
  dropdown: { all: ["DropDownControlButton"], none: ["GamepadDialogContent"] },
  // Big Picture's context menus (gamepadcontextmenu_*), not the desktop client's (no BasicContextMenuHeader).
  contextmenu: { all: ["contextMenuContents", "contextMenuItem", "BasicContextMenuHeader"], any: [["Focused", "active"]] },
  // Phase 2 (readable names from the retired Core CSS Loader theme and @decky/ui's static class maps).
  gamepadui: { all: ["BasicHome"], any: [["MainNavMenuAnchor", "OpaqueBackground"]] },
  tabbedpage: { all: ["TabRow", "Tab", "TabTitle"], any: [["TabHeaderRowWrapper", "GamepadTabbedPage"]] },
  library: { all: ["GamepadLibrary"] },
  appgrid: { all: ["AppGridSectionLabel"], any: [["LibraryImageBackgroundGlow", "AppGrid", "LibraryAppGrid"]] },
  portrait: { all: ["LibraryItemBox"], none: ["TabRow"] },
  recentgames: { all: ["RecentGamesContainer"], any: [["RecentGamesBackgroundContainer", "RecentGamesBackgroundImages"]] },
  carousel: { all: ["CarouselCapsuleBackgroundGlow"] },
  home: { all: ["TabbedContent"], none: ["TabRow", "Tab", "BasicHome"] },
  // 3.3.4: Steam's dialog fields (@decky/ui's gamepadDialogClasses): the rows ButtonItem draws, Decky's plugin list too.
  // Webpack 2053 on the November 2026 client: no FieldChildren (FieldChildrenInner / FieldChildrenWithIcon instead).
  gamepaddialog: { all: ["Field", "FieldLabel"],
    any: [["FieldChildren", "FieldChildrenInner", "FieldChildrenWithIcon"], ["FieldDescription", "FieldLeftColumn", "FieldRightColumn"]],
    prefer: ["FieldChildrenInner", "FieldLeftColumn", "On", "ToggleRail"] },
  // 3.3.9, from the coordinator's live read (steam-class-signatures-2026-11-27; tests/fixtures/steam-class-maps.json).
  // The game page: Steam's header (sharedappdetailsheader), the page root and play bar (basicappdetailssectionstyler),
  // its sections (appdetailssection) and the play section's cloud status (appdetailsplaysection; key names from Clean
  // Gameview's readable class names, not yet read live: CORE-UI.md says how to confirm them from the snapshot).
  appheader: { all: ["TopCapsule", "HeaderBackgroundImage", "ImgSrc"], any: [["TopGradient", "BoxSizer"], ["FullscreenEnterStart", "FullscreenEnterDone"]] },
  appdetails: { all: ["AppDetailsContainer", "PlaySection"], any: [["AppActionButton", "ActionRow", "AppButtons"], ["AppDetailsRoot", "AppDetailsContent", "AppDetailSectionList"]] },
  appsection: { all: ["AppDetailsSection", "AppDetailsSectionContainer"], any: [["RightColumnSection", "AppDetailsSectionHasLabel", "Body"]] },
  playsection: { all: ["CloudStatusLabel"], any: [["CloudSyncProblem", "CloudSyncProblemIcon"]] },
  // 3.3.11 (the keys @decky/ui's appDetailsClasses and appActionButtonClasses find these modules by): the page's
  // outer view (AppDetailsOverviewPanel, InnerContainer, Glassy: Steam's tinted panel, the light blue under the
  // description and behind screen two) and the Play / Install button (green PlayButton, its container).
  appview: { all: ["HeaderLoaded", "InnerContainer"], any: [["AppDetailsOverviewPanel", "ScrollContainer", "Glassy", "ShowPlayBar"]] },
  actionbutton: { all: ["PlayButtonContainer", "PlayButton"], any: [["Green", "ButtonText", "ShowStreaming", "ButtonChild"]] },
  // 3.3.12 (second pass): the notification templates module, by the keys Decky Loader's own toasts read from it
  // (decky-loader frontend/src/components/Toast.tsx: findClassModule(m => m.ShortTemplate), then StandardTemplate,
  // StandardTemplateContainer, Header, Title, Body, Timestamp, NewIndicator...). Not yet read live: TV check.
  focusring: { all: ["FocusRing"], none: ["Menu", "TabRow", "Field"] },
  slider: { all: ["SliderControl", "SliderTrack", "SliderHandle"], any: [["SliderControlAndNotches", "SliderHandleContainer", "SliderNotchContainer"]] },
  toasttemplates: { all: ["ShortTemplate"], any: [["StandardTemplate", "StandardTemplateContainer"], ["Title", "Body", "Header"]],
    prefer: ["StandardTemplateContainer", "StandardNotificationDescription", "NewIndicator"] },
  // Settings (the paged settings dialog; an older module has the keys without the PagedSettingsDialog_ prefix).
  // 3.3.10: Settings stayed Steam's: the signature also matches an older module (PageListColumn / PageListItem without
  // the prefix) that is not the one on screen; the prefixed module is preferred.
  settings: { all: [], any: [["PagedSettingsDialog_PageListColumn", "PageListColumn"], ["PagedSettingsDialog_PageListItem", "PageListItem"],
    ["PageListItem_Title", "PagedSettingsDialog_PageList", "PageList"]],
    prefer: ["PagedSettingsDialog", "PagedSettingsDialog_PageListColumn", "PagedSettingsDialog_PageListItem", "PagedSettingsDialog_PageContent", "PagedSettingDialog_ContentColumn"] },
  // Settings' text (the coordinator's live read): sub-headers, body and description text, links.
  settingstext: { all: ["SettingsDialogSubHeader"], any: [["SettingsDialogBodyText", "SettingsDialogDescriptionText", "SettingsDialogButton"]] },
  // The small toggle map (Toggle, ToggleRail, ToggleSwitch, ToggleRow); gamepaddialog carries its own copy plus On.
  toggle: { all: ["Toggle", "ToggleRail", "ToggleSwitch"], any: [["ToggleRow"]], none: ["Field"] },
  downloads: { all: ["DownloadsPage", "SectionItem"], any: [["SectionTitle", "ItemLists"], ["ProgressBar", "SectionItemStatus"]] },
  downloadbar: { all: ["BottomBar", "DownloadStatus"], any: [["DetailedDownloadProgress", "ProgressBarWrapper"]] },
  overlay: { all: ["OverlayPopup", "ControllerConfiguratorWrapper"], any: [["BackToGame", "ExitGameBtn", "Toolbar"]] },
  configurator: { all: ["ControllerConfiguratorMain", "ControllerConfiguratorGamepadPage"], any: [["TopSectionHeader", "ConfigurationName", "MainOptionsButton"]] },
  configsummary: { all: ["ControllerConfiguratorSummary", "ControllerLayout"], any: [["ControlsListSection", "StandardControl"]] },
  searchbar: { all: ["SearchBox", "SearchFieldBackground"], any: [["SearchIconLeft", "SearchIconRight"], ["ShowingSearch", "SearchAndTitleContainer"]] },
  searchresults: { all: ["GamepadSearch", "ResultsRow"], any: [["ResultTemplate", "ResultsGridWrapper"]] },
  suggestions: { all: ["Suggestions", "Suggestion"] },
  keyboard: { all: ["Keyboard", "KeyboardKey", "KeyboardRow"], any: [["KeyboardSpacebar", "KeyboardEnter", "KeyboardBackspace"]] },
};

export function matchesSignature(map: any, signature: CoreUiMapSignature): boolean {
  return signature.all.every(key => has(map, key)) && (signature.any ?? []).every(group => group.some(key => has(map, key)))
    && !(signature.none ?? []).some(key => has(map, key));
}

export const CORE_UI_MAP_FILTERS: Record<CoreUiMapName, (map: any) => boolean> = Object.fromEntries(
  (Object.keys(CORE_UI_MAP_SIGNATURES) as CoreUiMapName[]).map(name => [name, (map: any) => matchesSignature(map, CORE_UI_MAP_SIGNATURES[name])]),
) as Record<CoreUiMapName, (map: any) => boolean>;

function has(map: any, key: string): boolean {
  try { return !!map && typeof map === "object" && typeof map[key] === "string" && map[key].length > 0; } catch { return false; }
}

function attempt<T>(run: () => T): T | undefined {
  try { return run(); } catch { return undefined; }
}

// How a class map was found (recorded in the Core UI snapshot): Decky 3's class-map search, Decky 4's findVar or
// findModuleScopeByVar, or not at all.
export type CoreUiMapRoute = "classic" | "findVar" | "scope" | "missing";

// One class map: the class-map search (Decky 3's findClassModule / classMap, then findModule, which on Decky 4
// walks module scopes and variables), then Decky 4's findVar and findModuleScopeByVar directly.
export function findCoreUiMapRoute(ui: any, filter: (map: any) => boolean): { map?: Record<string, string>; route: CoreUiMapRoute } {
  const accept = (value: any) => (value && typeof value === "object" && attempt(() => filter(value)) === true ? value : undefined);
  const classic = accept(attempt(() => findClassModule(ui, filter)));
  if (classic) return { map: classic, route: "classic" };
  const variable = typeof ui?.findVar === "function" ? accept(attempt(() => ui.findVar((value: any) => accept(value) !== undefined))) : undefined;
  if (variable) return { map: variable, route: "findVar" };
  const scope = typeof ui?.findModuleScopeByVar === "function"
    ? attempt(() => ui.findModuleScopeByVar((value: any) => accept(value) !== undefined)) : undefined;
  if (scope && typeof scope === "object") {
    for (const value of attempt(() => Object.values(scope)) ?? []) { const hit = accept(value); if (hit) return { map: hit, route: "scope" }; }
  }
  return { route: "missing" };
}

export function findCoreUiMap(ui: any, filter: (map: any) => boolean): Record<string, string> | undefined {
  return findCoreUiMapRoute(ui, filter).map;
}

// 3.3.8: for a map that was not found, the class map that comes closest to its signature (the share of the signature's
// keys it has), with that module's key names only (never its hashed classes), for the snapshot: the next fix is one look.
export type CoreUiMapCandidate = { score: number; matched: string[]; missing: string[]; keys: string[] };
export const CORE_UI_CANDIDATE_KEYS = 120;

function signatureKeys(signature: CoreUiMapSignature): string[] {
  return [...new Set([...signature.all, ...(signature.any ?? []).flat()])];
}

function looksLikeClassMap(value: any): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entries = attempt(() => Object.entries(value)) ?? [];
  return entries.length > 0 && entries.length <= 600 && entries.every(([, v]) => typeof v === "string");
}

export function scoreCandidate(map: any, signature: CoreUiMapSignature): CoreUiMapCandidate | undefined {
  if (!looksLikeClassMap(map)) return undefined;
  const wanted = signatureKeys(signature);
  const matched = wanted.filter(key => has(map, key));
  if (!matched.length) return undefined;
  const keys = (attempt(() => Object.keys(map)) ?? []).slice(0, CORE_UI_CANDIDATE_KEYS);
  return { score: Math.round(matched.length / wanted.length * 100) / 100, matched, missing: wanted.filter(key => !matched.includes(key)), keys };
}

// One walk over every class map the loader exposes (the filter never accepts, so the search visits them all), scoring
// each against every missing signature.
export function closestCoreUiCandidates(ui: any, names: CoreUiMapName[]): Partial<Record<CoreUiMapName, CoreUiMapCandidate>> {
  const best: Partial<Record<CoreUiMapName, CoreUiMapCandidate>> = {};
  if (!names.length) return best;
  const seen = new Set<any>();
  const visit = (value: any) => {
    if (!value || typeof value !== "object" || seen.has(value)) return false;
    seen.add(value);
    for (const name of names) {
      const found = attempt(() => scoreCandidate(value, CORE_UI_MAP_SIGNATURES[name]));
      if (found && (!best[name] || found.score > best[name]!.score)) best[name] = found;
    }
    return false;
  };
  attempt(() => findClassModule(ui, visit));
  if (typeof ui?.findVar === "function") attempt(() => ui.findVar(visit));
  if (typeof ui?.findModuleScopeByVar === "function") attempt(() => ui.findModuleScopeByVar((value: any) => { visit(value); return false; }));
  return best;
}

// 3.3.10: how well a matching module fits its signature: its `prefer` keys first (keys only the right module has), then
// how many of the signature's keys it carries. Used only to choose between two modules that both match.
export function signatureFit(map: any, signature: CoreUiMapSignature): number {
  const prefer = (signature.prefer ?? []).filter(key => has(map, key)).length;
  return prefer * 1000 + signatureKeys(signature).filter(key => has(map, key)).length;
}

// Every distinct module that matches each signature, in one walk over every class map the loader exposes (the walk
// never accepts, so it visits them all). Two references to equal maps count once.
export function allCoreUiMatches(ui: any, names: CoreUiMapName[]): Partial<Record<CoreUiMapName, Record<string, string>[]>> {
  const out: Partial<Record<CoreUiMapName, Record<string, string>[]>> = {};
  if (!names.length) return out;
  const seen = new Set<any>();
  const visit = (value: any) => {
    if (!value || typeof value !== "object" || seen.has(value) || !looksLikeClassMap(value)) return false;
    seen.add(value);
    for (const name of names) {
      if (attempt(() => CORE_UI_MAP_FILTERS[name](value)) !== true) continue;
      const list = out[name] ?? (out[name] = []);
      if (!list.some(other => sameMap(other, value)) && list.length < 8) list.push(value);
    }
    return false;
  };
  attempt(() => findClassModule(ui, visit));
  if (typeof ui?.findVar === "function") attempt(() => ui.findVar(visit));
  if (typeof ui?.findModuleScopeByVar === "function") attempt(() => ui.findModuleScopeByVar((value: any) => { visit(value); return false; }));
  return out;
}

function sameMap(a: any, b: any): boolean {
  if (a === b) return true;
  const ka = attempt(() => Object.keys(a)) ?? [], kb = attempt(() => Object.keys(b)) ?? [];
  return ka.length === kb.length && ka.every(key => a[key] === b[key]);
}

// 3.3.10: when two modules match one signature, which was taken and why (for the snapshot and the log). Key names
// only, never hashed classes.
export type CoreUiMapAmbiguity = { matches: number; switched: boolean; chosen: string[]; passedOver: string[][];
  // 3.3.11: how many equally fitting modules were merged into the map (1: the best one alone).
  merged: number };
const uniqueKeys = (map: any, signature: CoreUiMapSignature) => (signature.prefer ?? []).filter(key => has(map, key));

export function findCoreUiMapsDetailed(ui: any, options: { candidates?: boolean; ambiguity?: boolean } = {}): {
  maps: CoreUiMaps; routes: Record<string, CoreUiMapRoute>; candidates: Partial<Record<CoreUiMapName, CoreUiMapCandidate>>;
  ambiguous: Partial<Record<CoreUiMapName, CoreUiMapAmbiguity>>;
} {
  const maps: CoreUiMaps = {}, routes: Record<string, CoreUiMapRoute> = {};
  const missing: CoreUiMapName[] = [], found: CoreUiMapName[] = [];
  for (const name of Object.keys(CORE_UI_MAP_FILTERS) as CoreUiMapName[]) {
    const hit = findCoreUiMapRoute(ui, CORE_UI_MAP_FILTERS[name]);
    routes[name] = hit.route;
    if (hit.map) { maps[name] = hit.map; found.push(name); } else missing.push(name);
  }
  // The first module a search answers is not always the one on screen: every found map is checked for a second
  // module that matches the same signature, and the better fit wins.
  const ambiguous: Partial<Record<CoreUiMapName, CoreUiMapAmbiguity>> = {};
  if (options.ambiguity !== false) {
    const all = allCoreUiMatches(ui, found);
    for (const name of found) {
      const list = all[name] ?? [];
      if (list.length < 2) continue;
      const signature = CORE_UI_MAP_SIGNATURES[name];
      const first = maps[name]!;
      let best = first, bestFit = signatureFit(first, signature);
      for (const map of list) { const fit = signatureFit(map, signature); if (fit > bestFit) { best = map; bestFit = fit; } }
      // Every module as good as the best one is merged (Steam's duplicate copies); a worse fit is passed over.
      const ties = [best, ...list.filter(map => !sameMap(map, best) && signatureFit(map, signature) === bestFit)];
      maps[name] = ties.length > 1 ? mergeMaps(ties) : best;
      ambiguous[name] = { matches: list.length, switched: !sameMap(best, first), chosen: uniqueKeys(best, signature),
        passedOver: list.filter(map => !ties.some(tie => sameMap(tie, map))).map(map => uniqueKeys(map, signature)), merged: ties.length };
    }
  }
  const candidates = options.candidates === false ? {} : closestCoreUiCandidates(ui, missing);
  return { maps, routes, candidates, ambiguous };
}

export function findCoreUiMaps(ui: any): CoreUiMaps {
  return findCoreUiMapsDetailed(ui).maps;
}

const CLASS_NAME = /^-?[A-Za-z_][\w-]*$/;

// 3.3.4: every target also carries an id-level boost, `:not(#core-ui-boost)` (no element has that id, so it matches
// everything and adds an id's weight). A CSS Loader theme left on (the old Core theme was) used class selectors with
// !important; with the boost Core UI's !important rules out-rank any of them, however many classes deep.
export const CORE_UI_BOOST = ":not(#core-ui-boost)";

// ".hashed.hashed:not(#core-ui-boost)": the class from the map, repeated once, plus the boost. Undefined when the key
// is missing or its value is not a plain class list.
// 3.3.11: a merged map (mergeMaps: Steam ships the same module twice, either copy may be the one on screen) holds a
// key's alternatives separated by "|"; the selector is then :is(one, other), which keeps a single compound's weight.
export const ALTERNATIVES = "|";
function classAlternatives(value: string): string[][] | undefined {
  const out = String(value).split(ALTERNATIVES).map(part => part.trim().split(/\s+/).filter(Boolean)).filter(names => names.length);
  return out.length && out.every(names => names.every(name => CLASS_NAME.test(name))) ? out : undefined;
}
export function classSelector(map: Record<string, string> | undefined, key: string): string | undefined {
  if (!has(map, key)) return undefined;
  const alternatives = classAlternatives(map![key]);
  if (!alternatives) return undefined;
  const one = (names: string[]) => "." + names.join(".") + "." + names[0];
  return (alternatives.length === 1 ? one(alternatives[0]) : `:is(${alternatives.map(one).join(",")})`) + CORE_UI_BOOST;
}

// ---- The selector table (3.3.4) ----
//
// Every element Core UI aims at, by name, with each way of finding it, best first. A strategy is a selector
// template: `{map.Key}` stands for that class map's class (dropped when the map or key is missing), anything else is
// plain CSS (Steam's unhashed globals, attributes, links). Rules and the snapshot (coreUiSnapshot.ts) read this one
// table, so fixing a selector after the snapshot is one line here.
export const CORE_UI_TARGETS: Record<string, string[]> = {
  header: ["{header.Header}"],
  footer: ["{footer.BasicFooter}"],
  menu: ["{mainmenu.Menu}"],
  menuItem: ["{mainmenu.Item}"],
  qamMenu: ["{quickaccess.Menu}"],
  qamPanel: ["{quickaccess.Container}", "{quickaccess.QuickAccessMenu}", "{quickaccess.ViewPlaceholder}"],
  qamRail: ["{quickaccess.Tabs}", "{quickaccess.TabsWithFooter}", "{quickaccess.TabList}", "{quickaccess.BottomTabs}"],
  qamTab: ["{quickaccess.Tab}"],
  qamTabSelected: ["{quickaccess.Tab}{quickaccess.Selected}", '{quickaccess.Tab}[aria-selected="true"]', "{quickaccess.Tab}.Selected", "{quickaccess.Tab}.Active"],
  qamTitle: ["{quickaccess.Title}", "{quickaccess.HeaderContainer}"],
  qamContent: ["{quickaccess.TabContentColumn}", "{quickaccess.AllTabContents}", "{quickaccess.ContentTransition}"],
  // Decky's plugin list and every ButtonItem: Steam's dialog field rows and their DialogButton.
  // 3.3.8: each also under QuickAccessMenu and Container, so one missing key never drops the rows.
  qamRowField: ["{quickaccess.Menu} {gamepaddialog.Field}", "{quickaccess.QuickAccessMenu} {gamepaddialog.Field}", "{quickaccess.Container} {gamepaddialog.Field}"],
  qamRowButton: ['{quickaccess.Menu} .DialogButton:not([style*="background"])', "{quickaccess.Menu} {dropdown.DropDownControlButton}",
    '{quickaccess.QuickAccessMenu} .DialogButton:not([style*="background"])', "{quickaccess.QuickAccessMenu} {dropdown.DropDownControlButton}",
    '{quickaccess.Container} .DialogButton:not([style*="background"])'],
  qamTitleButton: ["{quickaccess.Title} .DialogButton"],
  context: ["{contextmenu.contextMenuContents}"],
  home: ["{gamepadui.BasicHome}"],
  library: ["{library.GamepadLibrary}"],
  libraryTabRow: ["{tabbedpage.TabRow}", "{tabbedpage.TabHeaderRowWrapper}"],
  libraryTab: ["{tabbedpage.Tab}"],
  libraryTabSelected: ["{tabbedpage.Tab}{tabbedpage.Selected}", '{tabbedpage.Tab}[aria-selected="true"]'],
  libraryTabTitle: ["{tabbedpage.TabTitle}"],
  // Home's tab row (3.3.8): Steam's tabbed page that holds Core Home's tab content (CoreHomeTabs marks each tab's
  // content with data-core-home-tab), so the Library's and a game page's tab bars are not touched.
  homeTabPage: ["{tabbedpage.GamepadTabbedPage}:has([data-core-home-tab])", "{gamepadui.BasicHome}:has([data-core-home-tab])"],
  // 3.3.15: on the TV neither AppGrid nor LibraryAppGrid matches an element (the snapshot fell back to the whole Library,
  // tab row first): the grid is also found as the element whose children are the tiles (portrait.LibraryItemBox).
  libraryGrid: ["{library.GamepadLibrary} {appgrid.AppGrid}", "{library.GamepadLibrary} {appgrid.LibraryAppGrid}",
    "{library.GamepadLibrary} :has(> {portrait.LibraryItemBox})", "{library.GamepadLibrary} :has(> * > {portrait.LibraryItemBox})", "{library.GamepadLibrary}"],
  libraryCapsule: ["{library.GamepadLibrary} {portrait.LibraryItemBox}"],
  collectionTile: ['a[href*="/library/collection/"]', "[data-collection-id]"],
  // 3.3.11: the game page's parts, for the snapshot (it recorded none of them, so a missing match could not be told
  // from a missing capture).
  gameHeader: ["{appheader.TopCapsule}"],
  gamePlayBar: ["{appdetails.PlaySection}"],
  gameScreenTwo: ["{appdetails.AppDetailsContainer} {tabbedpage.GamepadTabbedPage}", "{appdetails.AppDetailsContainer}"],
  gameSection: ["{appsection.AppDetailsSectionContainer}", "{appsection.AppDetailsSection}"],
  // Hosts from other plugins (3.3.7): The Collector's ROM game page (CORE_UI_HOSTS, "collector-rom-page").
  collectorRomPage: [".romm-core-page"],
  // 3.3.13: Settings for the snapshot: the dialog by its class map, else the page under Settings' route (coreUi.ts marks
  // every Steam document with data-core-route while Steam's route is /routes/settings).
  // 3.3.15: snapshot surfaces for the rest-of-pages review (toggles, Settings' rows, Downloads, Media).
  toggleRail: ["{gamepaddialog.ToggleRail}", "{toggle.ToggleRail}"],
  settingsRow: ['html[data-core-route="settings"] .DialogControlsSection > [class]'],
  downloadsPage: ["{downloads.DownloadsPage}"],
  mediaPage: ['html[data-core-page="media"] [data-react-nav-root]'],
  // 3.3.15 (K5): Media's tiles, one by one (the page's own tree runs out of nodes before the grid).
  // 3.3.17 (K5): the innermost focusable holding a picture (113853: `.Focusable:has(img)` caught the top bar's avatar and
  // the page's own wrappers, never a tile), never the top bar.
  mediaTile: ['html[data-core-page="media"] [data-react-nav-root] .Focusable:has(img):not(:has(.Focusable img)):not([data-core-ui-chrome] *)'],
  settingsPage: ["{settings.PagedSettingsDialog}", "{settings.PagedSettingDialog_ContentColumn}", "{settings.PagedSettingsDialog_PageListColumn}"],
  // 3.3.13 (item 17): Steam's controller configurator, for the snapshot (overlay-configurator styles it when its maps are found).
  configurator: ["{configurator.ControllerConfiguratorMain}", "{overlay.ControllerConfiguratorWrapper}", "{configsummary.ControllerConfiguratorSummary}"],
  // 3.3.13 (item 23): a Steam page Core styles only with the fallback look, for the snapshot.
  // 3.3.14: the page itself, not Home's nav root (it stays mounted under Settings and was recorded instead in 161749).
  fallbackPage: ["html[data-core-fallback] [data-react-nav-root]:not({gamepadui.BasicHome})", "html[data-core-fallback] [data-react-nav-root]"],
  settingsRoute: ['html[data-core-route="settings"] [data-react-nav-root]', 'html[data-core-route="settings"] body'],
  // 3.3.12 (second pass): the Discord plugin's page; Steam's notification rows and toasts; Core's game view parts.
  assemblePage: [".assemble-core-page"],
  notificationRow: ["{toasttemplates.StandardTemplateContainer}", "{toasttemplates.StandardTemplate}"],
  toast: ["{toasttemplates.ShortTemplate}"],
  gameBadges: ["{appheader.TopCapsule} {appheader.Features}"],
  gameHltb: [".core-hltb-card"],
  gameFavorite: [".core-favorite-btn"],
  // 3.4.12: Search's result tiles, for the snapshot (no 3.4.9-3.4.11 tour capture reached them: the page's own tree
  // spent its node budget before the grid).
  searchResult: ["{searchresults.ResultTemplate}"],
};

const TOKEN = /\{([a-z]+)\.([A-Za-z0-9_]+)\}/g;

// One template against the maps: the strong form (with Core UI's specificity) and the plain form (querySelector).
// Undefined when any {map.Key} in it is missing on this client.
export function resolveTemplate(maps: CoreUiMaps, template: string, plain = false): string | undefined {
  let missing = false;
  const out = template.replace(TOKEN, (_all, map: string, key: string) => {
    const value = plain ? plainSelector((maps as any)[map], key) : classSelector((maps as any)[map], key);
    if (!value) missing = true;
    return value ?? "";
  });
  return missing ? undefined : out;
}

// Every strategy of a target that resolves on this client, best first.
export function targetSelectors(maps: CoreUiMaps, id: string, plain = false): string[] {
  return (CORE_UI_TARGETS[id] ?? []).map(template => resolveTemplate(maps, template, plain)).filter((value): value is string => !!value);
}

// The whole table resolved, for the snapshot: per target, each strategy and whether it resolved.
export function resolvedTargetTable(maps: CoreUiMaps): Record<string, Array<{ strategy: string; selector?: string }>> {
  const out: Record<string, Array<{ strategy: string; selector?: string }>> = {};
  for (const [id, list] of Object.entries(CORE_UI_TARGETS)) out[id] = list.map(strategy => ({ strategy, selector: resolveTemplate(maps, strategy, true) }));
  return out;
}

type Need = [CoreUiMapName, string];
// needs: every class must exist. needsAny (3.3.8): at least one must (a rule with fallbacks never hangs on one key).
type Rule = { id: string; needs: Need[]; needsAny?: Need[]; targets?: string[]; css: (s: (map: CoreUiMapName, key: string) => string, t: (id: string) => string[]) => string };

const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");
const CLEAR = { "background-color": "transparent", "background-image": "none", "box-shadow": "none" };
// Pure black, opaque: no translucency, no tint, no blur behind, no gradient or shadow (item 6 of the TV list).
const SOLID_BLACK = { "background-color": C.black, "background-image": "none", "box-shadow": "none", "backdrop-filter": "none", filter: "none", opacity: "1" };
// 3.3.13 (item 21, TV: in a game Quick Access covered the whole screen): in a game's overlay Steam draws Quick Access and
// the Steam menu inside the overlay's full-screen window, where their Menu / Container can be a full-screen wrapper.
// coreUi.ts marks such a wrapper (wider than 75% of the screen: Big Picture's own popups are 240 and 855 of 1348 px)
// with data-core-wide, and the panel rules leave it alone:
// no black fill, no reversed row; Steam keeps the panel docked at its edge, and the Starfield host logic already skips
// full-screen wrappers. In Big Picture's own popup windows nothing is wide and nothing changes.
export const CORE_WIDE_ATTRIBUTE = "data-core-wide";
const NOT_WIDE = `:not([${CORE_WIDE_ATTRIBUTE}])`;
export const WIDE_SHARE = 0.75;
// 3.3.14: on the document of Big Picture's main window (as wide as the screen), set by coreUi.ts.
export const CORE_MAIN_WINDOW_ATTRIBUTE = "data-core-main-window";
export const MAIN_WINDOW_SHARE = 0.9;
export function isMainWindow(width: number, screenWidth: number): boolean { return screenWidth > 0 && width >= screenWidth * MAIN_WINDOW_SHARE; }
// 3.3.14 (item 8): a document whose title is Steam's Quick Access window (QuickAccess, QuickAccess_uid2...): Steam gives
// it a header only while a game runs. The top bar's date leaves that header on exactly this test (main.py,
// _topbar_date_script: /^QuickAccess(?:_|$)/ on document.title); the weather reading follows it (rule "weather-in-game").
export const CORE_IN_GAME_HEADER_ATTRIBUTE = "data-core-in-game-header";
export const IN_GAME_HEADER_TITLE = /^QuickAccess(?:_|$)/;
// 3.3.15 (in-game I3, I4, I5): a game's overlay document ("SP Overlay: <pid>/..."), full screen over the game. Its page
// hosts are never painted (the game shows through), and its own route decides its page (Guides, Achievements).
export const CORE_OVERLAY_ATTRIBUTE = "data-core-overlay";
export const OVERLAY_TITLE = /^SP Overlay(?::|$)/;
// Weather-Project's top-bar reading: its badge (the id the date script places itself before), else the element that
// holds its icon and temperature (its own classes). Never matched by its text.
export const WEATHER_BADGE_SELECTORS = ["#decky-weather-topbar-badge", ":has(> .decky-weather-topbar-temp)", ":has(> .decky-weather-topbar-icon)"];
// 3.3.14 (item 5): Decky's own settings (coreChromeState.ts routePage; equal to its CORE_PAGE_ATTRIBUTE, a test keeps them
// equal).
export const CORE_PAGE_ATTRIBUTE = "data-core-page";
// 3.3.14 (item 11): the avatar's geometry. 3.3.15 (Home review F3): everything inside the 32 px box, which sits 4 px
// below the 40 px bar's top: a 2 px ring (the box's border) around a 28 px picture, Core's arc on the ring, the battery
// pip 6 px below the picture (it ends on the bar's bottom edge), focus brightens the picture by focusBrightness.
// 3.3.14 (item 7): in a game's Steam menu the icon column is drawn above the game's column.
export const INGAME_LAYERS = { nav: 3, app: 1 } as const;
export const AVATAR_RING = { sizePx: 32, widthPx: 2, pictureVisiblePx: 28, pipBelowPx: 6, focusBrightness: 1.12 } as const;
export function isWideWrapper(width: number, screenWidth: number): boolean { return screenWidth > 0 && width > screenWidth * WIDE_SHARE; }
// 3.3.15: the Steam menu is open while its Menu holds the gamepad focus (gpfocuswithin in the open snapshots, gone in the
// closed ones, where the Menu sits at -240 px); this follows the close at once, unlike data-core-side-open (a 150 ms watch).
export const MENU_OPEN = ":is(.gpfocuswithin)";
const MENU_OPEN_HAS = (menu: string) => menu ? `:has(${menu}${MENU_OPEN})` : "";
// 3.3.13: equal to coreChromeState.ts CORE_SIDE_OPEN_ATTRIBUTE (a test keeps them equal; this module has one import).
export const CORE_SIDE_OPEN_ATTRIBUTE = "data-core-side-open";
// 3.3.13: elements whose focus is a lift (Core's tiles, Steam's library capsules and buttons): no ring in their
// pseudo-elements either.
const FOCUS_RING_TILES = ".core-tile,.core-ctile,.core-favorite,.core-hltb-card,.core-favorite-btn,.DialogButton,[role=button],img";
// 3.3.12: the footer has no edge (the thin white line where it starts).
const FOOTER_NO_EDGE = { "border-top": "0", "border-bottom": "0", "border-image": "none", outline: "none", "box-shadow": "none" };

// 3.3.12 (second pass): focus is a lift with no outline ring; icon buttons are plain glyphs over whatever is behind them.
// 3.3.14 (the user: the long white line under the top bar's search must go; with focus a short crimson underline under
// the field only): a 2 px crimson strip, at most SEARCH_UNDERLINE_PX long, from the field's left edge.
export const SEARCH_UNDERLINE_PX = 240;
// 3.3.15 (approved): 3 px, the height of Core's crimson focus bar on buttons (was 2).
export const SEARCH_UNDERLINE_HEIGHT_PX = 3;
// 3.3.15 (approved): the search field with focus (the top bar's on Home and the Library, the search page's own).
// 3.3.15 (B2, TV screenshots): the raised fill alone was too close to the idle field as the TV showed it (Media and Core's
// collection pages drew the idle field at rgb(50, 54, 61), focused rgb(58, 64, 72)): focus also draws Core's 3 px crimson
// bar along the field's whole bottom edge, and the magnifier turns white.
// 3.4.10: the field is a FOCUS_UNDER item (grey fill, crimson line underneath inside the corners); the short strip below
// (searchUnderline) is no longer drawn.
const SEARCH_FOCUS = FOCUS_UNDER;
// Idle is gunmetal whatever Steam layers over it: no hover tint, nothing drawn in ::before.
const SEARCH_IDLE = { "background-color": C.gunmetal, "background-image": "none", "box-shadow": "none", filter: "none" };
// Written before the focus rules (same weight), so a focused field under the pointer still shows its focus.
function searchIdleCss(field: string, fill: string = C.gunmetal): string {
  return `${field}:hover{${imp({ ...SEARCH_IDLE, "background-color": fill })}}` +
    `${field}::before{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", opacity: "0" })}}`;
}
function searchFocusIconCss(field: string): string {
  return `${SEARCH_FOCUSED(field).map(sel => `${sel} svg,${sel} svg *`).join(",")}{${imp({ color: C.white, fill: C.white })}}` + searchIdleIconCss(field);
}
// 3.4.12 (3.4.11 tour 07, 34: the magnifier 60 px left of where Home draws it): with the field closed, Steam shows its
// left magnifier on most pages (at the start of the 84 px field) and its right one on Home (at its end, beside the
// globe). Closed, the field always shows the right one, so the magnifier sits in one place on every page.
export function searchIdleIconCss(field: string): string {
  const idle = `${field}:not(:focus-within):not(.gpfocuswithin):not(:has(input:focus))`;
  return `${idle} > svg:first-of-type{${imp({ opacity: "0" })}}` +
    `${idle} > svg:last-of-type{${imp({ opacity: "1", transform: "none", translate: "none" })}}`;
}
const SEARCH_FOCUSED = (field: string) => [`${field}:focus-within`, `${field}:is(.gpfocuswithin)`, `${field}:has(input:focus)`, `${field}:has(input:is(.gpfocus))`];
// 3.4.10: the short crimson strip under the field's start (3.3.14) is gone: the focused field is a FOCUS_UNDER item, whose
// line runs inside its corners. Any ::after Steam or an older sheet drew there stays hidden.
function searchUnderline(_focused: string[], field: string): string {
  return `${field}::after{${imp({ content: "none", display: "none" })}}`;
}
const PLAIN_ICON = { "background-color": "transparent", "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", outline: "none", border: "0" };
// 3.4.10: icon buttons in a row (the play bar's) take the line underneath; Play itself is a crimson FOCUS_PRIMARY.
const ICON_FOCUS = FOCUS_UNDER;
// 3.3.13 (TV: Play was 324 of the bar's 1348 px, then the stats, the icons and empty space): one clean line. Play sized
// to its content (icon and label, 24 px each side, 140 to 170 px), crimson, square, the same 48 px height, focus a lift;
// right after it the stats as one quiet line in hint grey (Steam's own playtime, last played and achievements, no boxes
// or dividers); the icon group (Favorite star, cloud, controller, settings) at the far right, plain glyphs evenly spaced.
// The same rule is published for The Collector's ROM play bar (coreGameView.ts, CORE_PLAYBAR_LAYOUT; a test keeps the
// numbers equal).
// 3.4.15 (items 4, 5): Play's side padding (icon and label centred as one group), the gap kept above the footer, and the
// height of a stat whose value is an icon (the CONTROLLER stat's gamepad).
export const CORE_PLAY_PAD_PX = 28;
// 3.4.15 (item 9): how far the play bar's dark band reaches below the footer line, so no strip of art shows under it.
export const SCRIM_BLEED_PX = 40;
export const CORE_PLAY_FOOTER_GAP_PX = 10;
export const CORE_STAT_ICON_PX = 22;
// 3.4.19 (W19): Play is one locked size on both pages (CORE_PLAY_BUTTON: 126 x 42, 12 px each side), no longer 140 to 170 x 48.
export const CORE_PLAYBAR = { playMinPx: 126, playMaxPx: 126, playPadPx: 12, heightPx: 42, statsGapPx: 24, statsFontPx: 14, iconPx: 48, glyphPx: 26, iconGapPx: 8, barGapPx: 28 } as const;
export const CORE_PLAY_MIN_WIDTH = `${CORE_PLAYBAR.playMinPx}px`;

// Quick Access > Notifications. 3.4.8 (queue 62, Vonn: half the entries were Core-styled, half Steam's default, and
// Steam's looks better): every entry keeps Steam's own look, Core's included (Decky draws them with Steam's own
// template classes); Core adds only its colour where it helps, the unread dot in crimson.
// Queue 30: Core's entries showed the time twice ("Core · 01:20 1:20 AM"): Decky's QAM toast prints its own Timestamp
// (DeckyGamepadUIQAMToast, decky-loader frontend/src/components/Toast.tsx) next to the time Steam already shows; Decky's
// copy is hidden.
export const DECKY_QAM_TOAST_CLASS = "DeckyGamepadUIQAMToast";
function notificationsCss(s: (map: CoreUiMapName, key: string) => string): string {
  const t = (key: string) => s("toasttemplates", key);
  const row = [t("StandardTemplateContainer"), t("StandardTemplate")].filter(Boolean).map(sel => `${ROOT} ${sel}`);
  const inside = (key: string) => t(key) ? row.map(sel => `${sel} ${t(key)}`).join(",") : "";
  return (inside("NewIndicator") ? `${inside("NewIndicator")}{${imp({ color: C.crimson })}}` : "") +
    (t("Timestamp") ? `${ROOT} .${DECKY_QAM_TOAST_CLASS} ${t("Timestamp")}{${imp({ display: "none" })}}` : "") +
    notificationsX22Css(inside("NewIndicator")) + notifications3424Css(inside("NewIndicator"));
}
// 3.4.24 (AD11, tour 3.4.23 step 82: Quick Access > Notifications never settled, "6 animation(s) still running", one per
// entry): an entry in Core's list is still. Steam's unread indicator pulses (Core draws it as a plain crimson dot, so the
// pulse has nothing to show) and its entries carry entrance animations meant for the pop-up toast; in the list none is
// wanted, and none runs where nobody sees it. Focus still moves the plate (transitions are untouched).
function notifications3424Css(dot: string): string {
  const unit = `${ROOT} [data-core-notif]`;
  return `${unit},${unit} *,${unit}::before,${unit}::after${dot ? `,${dot},${dot.split(",").map(sel => `${sel} *`).join(",")}` : ""}{${imp({ animation: "none" })}}`;
}
// 3.4.20 (X22, Gemini's Notifications spec): Option B on Steam's own list. coreQamNotifications.ts marks each entry
// (data-core-notif="new" | "earlier") and adds the kickers, the icons, the unread pill and the empty line; here is their
// look. The unread dot is Core's: 7 px, crimson, never Steam's green (3.4.19 tour 55 still showed green: Steam paints it
// as a fill, not a text colour). Rows sit on the starfield; focus is the grey plate (5 px corners, 10 px 12 px padding) with
// the 3 px crimson bar in its own gutter, 6 px clear of the top and bottom.
export const NOTIF_X22 = { dotPx: 7, iconPx: 28, iconFill: "rgba(255, 255, 255, 0.06)", kicker: "#6E7782", hairline: "rgba(255, 255, 255, 0.07)", empty: "#9AA3AE", rowRadiusPx: 5 } as const;
function notificationsX22Css(dot: string): string {
  const unit = `${ROOT} [data-core-notif]`;
  const bar = focusEdgeLayers(C.crimson, { widthPx: CORE_FOCUS.edge.widthPx, insetPx: CORE_FOCUS.edge.insetPx, endPx: 6 });
  return (dot ? `${dot}{${imp({ width: `${NOTIF_X22.dotPx}px`, height: `${NOTIF_X22.dotPx}px`, "min-width": `${NOTIF_X22.dotPx}px`, "border-radius": "50%",
      "background-color": C.crimson, "background-image": "none", fill: C.crimson, "border-color": C.crimson, "box-shadow": "none", filter: "none" })}}` +
      `${dot} *{${imp({ fill: C.crimson, "background-color": C.crimson, color: C.crimson })}}` : "") +
    `${unit}{${imp({ "border-radius": `${NOTIF_X22.rowRadiusPx}px`, "background-color": "transparent" })}}` +
    `${unit}:is(.gpfocus,:focus-visible){${imp({ "background-color": CORE_FOCUS.fill, ...bar, color: C.white, "padding-left": `${CORE_FOCUS.gutterPx}px`, "padding-right": "12px" })}}` +
    `${ROOT} [data-core-notif-icon]{${imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", flex: "none", width: `${NOTIF_X22.iconPx}px`, height: `${NOTIF_X22.iconPx}px`,
      "margin-right": "10px", "border-radius": "6px", "background-color": NOTIF_X22.iconFill, color: C.steel, "vertical-align": "middle" })}}` +
    `${ROOT} [data-core-notif-kicker]{${imp({ margin: "10px 0 4px", padding: `0 ${CORE_FOCUS.gutterPx}px`, "font-size": "9.5px", "font-weight": "700", "letter-spacing": "0.12em",
      "text-transform": "uppercase", color: NOTIF_X22.kicker, background: "transparent" })}}` +
    `${ROOT} [data-core-notif-pill]{${imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", "min-width": "18px", height: "18px", "margin-left": "10px",
      padding: "0 6px", "border-radius": "999px", "background-color": C.crimson, color: C.white, "font-size": "11px", "font-weight": "800", "font-variant-numeric": "tabular-nums",
      "vertical-align": "middle", "line-height": "18px", "letter-spacing": "0" })}}` +
    `${ROOT} [data-core-notif-empty]{${imp({ padding: "48px 16px", "text-align": "center", "font-size": "13px", color: NOTIF_X22.empty, background: "transparent" })}}` +
    notificationsY14Css(dot);
}
// 3.4.21 (Y14, Gemini on tour 3.4.20 55; the snapshot's Quick Access document):
// - One unread dot. Steam's NewIndicator is a 7 px box holding an <svg> circle that sits under it (the box is 7 px tall,
//   its circle drawn 12 px down: scrollHeight 23), and 3.4.20 painted both crimson: a stacked double dot (":"). The box
//   is the dot; nothing inside it is drawn.
// - The row's icon inline, left of the text, as Download Complete's art: the tile Core adds is the row's first child and
//   Steam's text block (a flex box) its sibling, in a block row, so the tile stood on its own line above "Core". The row
//   that holds the tile is a flex row now. The text starts at the same place at rest and focused (the gutter is kept).
// 3.5.3: 3.4.21's "Clear all" is gone (Vonn's decision); its rules went with it.
function notificationsY14Css(dot: string): string {
  const unit = `${ROOT} [data-core-notif]`;
  const holder = [`${unit}:has(> [data-core-notif-icon])`, `${unit} :has(> [data-core-notif-icon])`];
  return (dot ? `${dot.split(",").map(sel => `${sel} *`).join(",")}{${imp({ display: "none" })}}` +
      `${dot}{${imp({ overflow: "hidden", "line-height": "0", "font-size": "0" })}}` : "") +
    `${holder.join(",")}{${imp({ display: "flex", "flex-direction": "row", "align-items": "center", gap: "0" })}}` +
    `${holder.map(sel => `${sel} > :not([data-core-notif-icon])`).join(",")}{${imp({ flex: "1 1 auto", "min-width": "0" })}}` +
    `${unit}{${imp({ "padding-left": `${CORE_FOCUS.gutterPx}px`, "padding-right": "12px", "box-sizing": "border-box" })}}` +
    notificationsZ5Css();
}
// 3.4.22 (Z5, tour 3.4.21 snapshot: Steam's title _34nl5vUoFCDYYnmHNL7axB is a 300 px flex box holding the text
// "Notifications", then Clear all (margin-left auto, x 162) and the unread pill appended last, which wrapped to a second
// line at x 26, y 92): one line. The title never wraps; the pill comes right after the text (order 1) and Clear all keeps
// the right end (order 2), a little tighter, shrinking before anything else does. Matched through the elements Core adds
// (the title is their parent), so it applies on the first paint they are in.
function notificationsZ5Css(): string {
  const title = [`${ROOT} :has(> [data-core-notif-pill])`];
  return `${title.join(",")}{${imp({ "flex-wrap": "nowrap", "align-items": "center", "padding-right": "12px", "min-width": "0", "white-space": "nowrap" })}}` +
    `${ROOT} [data-core-notif-pill]{${imp({ order: "1", flex: "none", "margin-left": "8px" })}}` +
    notificationsAb10Css();
}
// 3.4.23 (AB10, tour 3.4.22 56 and Vonn's photo: CLEAR ALL still wrapped under the title). The 3.4.22 snapshot shows why
// Z5 lost: Steam's title (_34nl5vUoFCDYYnmHNL7axB) kept qam-title's "flex-wrap: wrap" (the same specificity, a later rule),
// so the pill stayed on the line and Clear all dropped to x 16, y 92. Here the title that holds Core's Clear all or pill
// is one line at id strength (CORE_UI_BOOST twice): 20 px title, the pill after the text, Clear all at the right end
// (margin-left auto), compact enough that "Notifications", the pill and the button fit Quick Access's 300 px column.
export const NOTIF_AB10 = { titlePx: 20, clearPadPx: 6, gapPx: 8 } as const;
function notificationsAb10Css(): string {
  const boost = CORE_UI_BOOST.repeat(2);
  const title = [`${ROOT} :has(> [data-core-notif-pill])${boost}`];
  return `${title.join(",")}{${imp({ display: "flex", "flex-wrap": "nowrap", "flex-direction": "row", "align-items": "center", gap: `${NOTIF_AB10.gapPx}px`, "white-space": "nowrap",
      "min-width": "0", "font-size": `${NOTIF_AB10.titlePx}px`, "padding-right": "8px", "box-sizing": "border-box" })}}` +
    `${ROOT} [data-core-notif-pill]${boost}{${imp({ order: "1", flex: "none", "margin-left": "0" })}}`;
}

// 3.4.5: the toast's ground: gunmetal #1A1D21 at 92%, the blur behind it.
// 3.4.13 polish (tour 71, Vonn: a crimson left bar means focus only, and a toast is never focused): the toast's crimson
// accent was a thin line along its top edge.
// 3.4.20 (X22, Gemini's toast spec, approved with the Notifications panel): a 340 px frosted obsidian card,
// rgba(12, 14, 18, 0.92) over a 16 px blur, a 1 px white-10% border, 7 px corners and a deep soft shadow; Core's accent is a
// 3 px crimson bar down the whole left edge (barPx, replacing the top hairline); padding 13 16 13 18; the title 13 px bold
// near-white, the line under it 11.5 px steel. It lifts in once, when it arrives (TOAST_ENTRY): 18 px up and from 95 %
// over 220 ms with a slight overshoot, opacity over 180 ms; with reduced motion, opacity only.
export const CORE_TOAST = { background: "rgba(12, 14, 18, 0.92)", blurPx: 16, barPx: 3, textLeftPx: 18, padYPx: 13, padRightPx: 16, widthPx: 340, radiusPx: 7,
  border: "rgba(255, 255, 255, 0.1)", shadow: "0 18px 42px rgba(0, 0, 0, 0.75)", title: "#F5F7FA", line: "#9AA3AE" } as const;
export const CORE_TOAST_TEXT_LEFT_PX = CORE_TOAST.textLeftPx;
export const TOAST_ENTRY = { liftPx: 18, scale: 0.95, moveMs: 220, ease: "cubic-bezier(0.22, 1.25, 0.36, 1)", fadeMs: 180 } as const;
// The left bar as one background layer: crimson, barPx wide, the full height (the card's corners clip it).
export function toastLeftBarLayers(color: string = C.crimson): Record<string, string> {
  return { "background-image": `linear-gradient(${color}, ${color})`, "background-size": `${CORE_TOAST.barPx}px 100%`, "background-position": "0 0", "background-repeat": "no-repeat" };
}
// The pop-up toast: one floating card, the crimson bar at its left, the small header in crimson text, the title near-white
// and the line steel. Where on screen and for how long stays Steam's (its notification settings).
function toastCss(s: (map: CoreUiMapName, key: string) => string): string {
  const t = (key: string) => s("toasttemplates", key);
  const toast = `${ROOT} ${t("ShortTemplate")}`;
  const inside = (key: string) => t(key) ? `${toast} ${t(key)}` : "";
  const detail = [inside("Body"), inside("StandardNotificationDescription")].filter(Boolean).join(",");
  const E = TOAST_ENTRY;
  return `${toast}{${imp({ "background-color": CORE_TOAST.background, "backdrop-filter": `blur(${CORE_TOAST.blurPx}px)`,
      "-webkit-backdrop-filter": `blur(${CORE_TOAST.blurPx}px)`, "border-radius": `${CORE_TOAST.radiusPx}px`, ...toastLeftBarLayers(C.crimson),
      border: `1px solid ${CORE_TOAST.border}`, "box-shadow": CORE_TOAST.shadow, outline: "none", color: C.steel, overflow: "hidden", "box-sizing": "border-box",
      width: `${CORE_TOAST.widthPx}px`, "max-width": "100%",
      "padding-left": `${CORE_TOAST_TEXT_LEFT_PX}px`, "padding-right": `${CORE_TOAST.padRightPx}px`, "padding-top": `${CORE_TOAST.padYPx}px`, "padding-bottom": `${CORE_TOAST.padYPx}px`,
      // The entry plays when the card is created (its arrival), never again on a re-render.
      animation: `core-toast-lift ${E.moveMs}ms ${E.ease} both, core-toast-fade ${E.fadeMs}ms ease-out both` })}}` +
    `@keyframes core-toast-lift{from{transform:translate3d(0,${E.liftPx}px,0) scale(${E.scale})}to{transform:none}}` +
    `@keyframes core-toast-fade{from{opacity:0}to{opacity:1}}` +
    `@media (prefers-reduced-motion: reduce){${toast}{${imp({ animation: `core-toast-fade ${E.fadeMs}ms ease-out both` })}}}` +
    // The toast's own first box (Steam's content wrapper) starts at the toast's padding, never with a margin of its own.
    `${toast} > *{${imp({ "margin-left": "0", "padding-left": "0" })}}` +
    (inside("Header") ? `${inside("Header")}{${imp({ color: C.crimsonText, "font-size": "10px", "font-weight": "700", "letter-spacing": "0.12em", "text-transform": "uppercase" })}}` : "") +
    (inside("Title") ? `${inside("Title")}{${imp({ color: CORE_TOAST.title, "font-weight": "700", "letter-spacing": "0", "text-transform": "none", "font-size": "13px" })}}` : "") +
    // 3.3.15 (N1, TV 000029: a lone (i) stayed on screen after the text faded): no generic icon in Steam's toast, so nothing
    // of it outlives its text. 3.4.20 (X22): its art (avatar, game icon) is the 34 px contextual tile instead.
    (inside("Icon") ? `${inside("Icon")}{${imp({ display: "none" })}}` : "") +
    (inside("StandardLogoDimensions") ? `${inside("StandardLogoDimensions")}{${imp({ width: "34px", height: "34px", "min-width": "34px", "border-radius": "6px", "background-color": "rgba(255, 255, 255, 0.06)" })}}` : "") +
    (detail ? `${detail}{${imp({ color: CORE_TOAST.line, "font-size": "11.5px" })}}` : "");
}

// 3.4.5: the fade under Home's (and Consoles') L1/R1 row: a black box masked from solid to clear, above the content.
export const HOME_TAB_FADE_PX = 36;
// 3.4.7: the 3.4.6 solid mask above the row (queue 16) is gone: its "focus is in screen two" test also matched focus in
// screen one's shelf, so on the TV it blacked out most of Home. Slivers above the row are the lesser evil until a test
// that tells the two screens apart exists.
export const HOME_TOP_MASK_VH = 100;
// 3.4.8 (queue 38, Vonn: the L1/R1 bar hidden until Home is scrolled down to the tabs): coreUi.ts sets
// CORE_HOME_TABS_ATTRIBUTE="hidden" on the document while Home's page (screen one) sits at its top (the same scroll
// reading as the top bar's backing, homeScrolled); the row and its fade band are then not drawn, and fade in as the page
// scrolls to screen two. Not a focus test (3.4.6's mask keyed on focus and blacked out Home).
// 3.4.19 (W20b): which Home page is on screen ("home" or "consoles"), from Home's screen one (data-core-home-one); written
// by coreUi.ts on the root element. W20b hid Home's keys by it; since W23 no row draws keys, and it names the page only.
export const CORE_HOME_PAGE_ATTRIBUTE = "data-core-home-page";
export const CORE_HOME_TABS_ATTRIBUTE = "data-core-home-tabs";
// 3.4.16 (tour 3.4.15 T2: on screen two, screen one's tiles peeked in cut off at the top): set on <html> by coreUi.ts
// while screen one's row has scrolled up past the top of the screen (only on screen two: on screen one the row is never
// cut, coreUi.ts homeSnapTarget). The row fades out then (coreHomeScreen.tsx), so no cut tile shows above screen two.
export const CORE_HOME_ONE_OFF_ATTRIBUTE = "data-core-home-one-off";
export function homeRowOff(rowTop: number, rowBottom: number): boolean {
  return Number.isFinite(rowTop) && Number.isFinite(rowBottom) && rowBottom > rowTop && rowTop < -1;
}
// 3.4.12 (3.4.11 tour 19: a game page scrolled to its tabs ran under the hints, "MENU" over an update's icon): set on
// <html> by coreUi.ts while the page scroller has moved down past PAGE_SCROLLED_SHARE of the window, with the top bar
// still shown (the hidden bar already backs the footer). The footer gets the Library's black band there.
export const CORE_PAGE_SCROLLED_ATTRIBUTE = "data-core-page-scrolled";
export const PAGE_SCROLLED_SHARE = 0.3;
export function pageScrolledPast(scrollTop: number, viewportHeight: number): boolean {
  return scrollTop > 0 && viewportHeight > 0 && scrollTop > viewportHeight * PAGE_SCROLLED_SHARE;
}
export const HOME_TABS_FADE_MS = 150;
// 3.4.15 (item 29, Vonn: "only the L1/R1 button icons gone"): 3.4.8 hid the whole row at Home's top, names included. The
// tab names stay on screen below the shelf now; only the L1 / R1 keys are hidden there (tabRowExtrasCss's reveal: they show
// once the focus is in the tabbed page). The open tab keeps its one short crimson line inside its box.
function homeTabsHiddenCss(scopes: string[], row: string | undefined): string {
  if (!row || !scopes.length) return "";
  const rows = scopes.map(scope => `${scope} ${row}`);
  return `${rows.join(",")}{${imp({ transition: `opacity ${HOME_TABS_FADE_MS}ms ease-out`, opacity: "1", visibility: "visible" })}}` +
    `@media (prefers-reduced-motion: reduce){${rows.join(",")}{${imp({ transition: "none" })}}}`;
}
// V7: Home's L1 / R1 keys show while the focus is in Home's tabbed page (its tab row or the tab's content), and never on
// screen one (CORE_HOME_TABS_ATTRIBUTE="hidden": Home at its top, the focus on the shelf), whatever DOM focus says.
export const HOME_KEYS_FADE_MS = 180;
export function homeKeysReveal(tabbedPages: string[]): KeysReveal {
  const gate = `${ROOT} body:not(:is([${CORE_HOME_TABS_ATTRIBUTE}="hidden"] *))`;
  // Without Steam's tabbed page class the screen alone decides (screen two: the focus is at the tabs or under them).
  return { at: tabbedPages.length ? tabbedPages.map(sel => `${gate} ${sel}`) : [gate], fadeMs: HOME_KEYS_FADE_MS };
}
// 3.4.19 (W21, Gemini's Library polish, locked by the owner): the Library's tab row spacing: the row padded 4 / 28 / 8 px,
// the tabs centred one gap apart (clamp(6px, 1.35vw, 16px)), their names one line with 0.06em tracking. The names are
// 12 px, not the spec's 10.5: 12 px is Core's smallest text size (CORE_GAME_VIEW_STYLE.text.small, Steam's own tab size),
// and the nine tabs still fit on one line at 1348 px (about 1040 px of names, icons, gaps and padding in 1292).
// 3.4.20 (X7, tour 3.4.19 09/10: RETRO and COMPLETED ran under Search, the globe and the clock at 1920 wide): the row
// sits LIBRARY_TAB_ROW_DROP_PX lower (its top padding 4 + 20 px), under the status cluster instead of beside it; the
// strip and the grid follow the row's bottom edge (coreUi.ts libraryTopPad).
export const LIBRARY_TAB_ROW_DROP_PX = 20;
export const LIBRARY_TAB_ROW = { padding: `${4 + LIBRARY_TAB_ROW_DROP_PX}px 28px 8px`, gap: "clamp(6px,1.35vw,16px)", fontPx: 12, letterSpacing: "0.06em" } as const;
export function libraryTabRowCss(scopes: string[], t: (id: string) => string[]): string {
  const each = (list: string[]) => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}`)).join(",");
  const tabs = t("libraryTab"), titles = t("libraryTabTitle"), rows = t("libraryTabRow");
  if (!scopes.length || !tabs.length) return "";
  const R = LIBRARY_TAB_ROW;
  return (rows.length ? `${each(rows)}{${imp({ padding: R.padding, "box-sizing": "border-box" })}}` : "") +
    `${each(tabs.map(tab => `:has(> * > ${tab})`))}{${imp({ "justify-content": "center" })}}` +
    `${each(tabs.map(tab => `:has(> ${tab})`))}{${imp({ gap: R.gap, "justify-content": "center" })}}` +
    (titles.length ? `${each(tabs.flatMap(tab => titles.map(title => `${tab} ${title}`)))}{${imp({ "font-size": `${R.fontPx}px`, "letter-spacing": R.letterSpacing, "white-space": "nowrap" })}}` : "");
}

function homeTabFadeCss(scopes: string[], row: string | undefined): string {
  if (!row || !scopes.length) return "";
  const rows = scopes.map(scope => `${scope} ${row}`);
  const mask = "linear-gradient(180deg, #000000 0%, transparent 100%)";
  return `${rows.join(",")}{${imp({ position: "relative", "z-index": "2" })}}` +
    `${rows.map(sel => `${sel}::after`).join(",")}{${imp({ content: '""', display: "block", position: "absolute", left: "0", right: "0", top: "100%", height: `${HOME_TAB_FADE_PX}px`,
      "pointer-events": "none", "background-color": C.black, "background-image": "none", "-webkit-mask-image": mask, "mask-image": mask, "z-index": "2" })}}`;
}

function rules(mark: string | undefined): Rule[] {
  // Rule-local helper: one ROOT-prefixed list for a target.
  const under = (list: string[], tail = "") => list.map(sel => `${ROOT} ${sel}${tail}`).join(",");
  const list: Rule[] = [
    // The float radius token, inherited by everything in the page; Steam's global confirm dialogs use it.
    { id: "corners", needs: [], css: () =>
      `${ROOT} body{${imp({ [CORE_RADIUS_FLOAT_VAR]: CORE_RADIUS_FLOAT, ...Object.fromEntries(Object.entries(CORE_RADIUS_VARS).map(([name, variable]) => [variable, `${(CORE_RADII as any)[name]}px`])) })}}${ROOT} .GenericConfirmDialog{${imp({ "border-radius": FLOAT })}}` },
    // Global chrome: the top bar and the button-hint bar are clear over game art and pure black anywhere else
    // (the runtime says which: data-core-ui-chrome), and whenever Steam paints them opaque.
    // 3.3.9 (TV: "either fully black or fully transparent, including search"): the top bar is fully transparent
    // everywhere, over art and over black alike: no bar, no blur, no gradient, whatever Steam marks it (HeaderOpaque
    // included). Clock, icons and avatar steel or white, with one soft text shadow so they read over bright art.
    { id: "chrome-header", needs: [["header", "Header"]], css: s => {
      const header = `${ROOT} ${s("header", "Header")}`;
      const opaque = s("header", "HeaderOpaque") ? `${ROOT} ${s("header", "HeaderOpaque")}` : "";
      const all = [header, ...(opaque ? [opaque] : [])];
      return `${all.flatMap(sel => [sel, `${sel}::before`, `${sel}::after`, `${sel}[${CORE_UI_CHROME_ATTRIBUTE}]`]).join(",")}{${imp({ ...CLEAR, "backdrop-filter": "none", filter: "none",
          "border-bottom-color": "transparent", "border-radius": SQUARE, opacity: "1" })}}` +
        `${header}{${imp({ color: C.steel })}}${header} :is(svg,span,div){${imp({ "text-shadow": CORE_HEADER_TEXT_SHADOW })}}` +
        // 3.3.10 (TV photo: the clock, weather and search sat over the tiles): past the page's first screen the bar
        // slides up and fades out, whole (never a partial background); back near the top it returns.
        `${header}{${imp({ transition: `opacity ${CORE_HEADER_HIDE_MS}ms ease-out, translate ${CORE_HEADER_HIDE_MS}ms ease-out` })}}` +
        `${header}[${CORE_UI_HEADER_ATTRIBUTE}="hidden"]{${imp({ opacity: "0", translate: "0 -100%", "pointer-events": "none" })}}` +
        // 3.3.15 (Home review I4): the clock and the weather reading in steel (the date keeps its hint grey).
        (s("header", "Clock") ? `${ROOT} ${s("header", "Clock")}{${imp({ color: C.steel })}}` : "") +
        `${header} :is([data-playhub-clock-left],[data-decky-weather-clock]),${header} :is(.decky-weather-topbar-temp,.decky-weather-topbar-icon){${imp({ color: C.steel })}}` +
        `@media (prefers-reduced-motion: reduce){${header}{${imp({ transition: "none" })}}}`;
    } },
    { id: "chrome-footer", needs: [["footer", "BasicFooter"]], css: s => {
      const footer = `${ROOT} ${s("footer", "BasicFooter")}`;
      return `${footer},${footer}::before,${footer}::after{${imp({ ...CLEAR, "backdrop-filter": "none", filter: "none", "border-top-color": "transparent" })}}` +
        `${footer}[${CORE_UI_CHROME_ATTRIBUTE}="black"]{${imp(SOLID_BLACK)}}${footer}{${imp({ "border-radius": SQUARE })}}` +
        // 3.3.12 (TV: a thin white line where the footer starts): no edge of any kind on the footer, its pseudo-elements
        // or its inner rows (border, outline or a shadow drawn as a line); the hints' own pills keep their look.
        `${[footer, `${footer}::before`, `${footer}::after`, `${footer} > *`, `${footer} > *::before`, `${footer} > *::after`].join(",")}{${imp(FOOTER_NO_EDGE)}}` +
        // 3.3.15 (Home review I5, I3, N1, N2, N4): Steam's inherited text colours go: the footer, its hint labels and
        // their glyph boxes are steel (the labels were white, Home's tab names on the same line steel); the hint buttons
        // are square (were 6 px); the hints start at Home's inset (3.33vw, where the row, the page names and the tab row
        // start) instead of Steam's 23 px.
        `${footer}{${imp({ color: C.steel, "padding-left": "0", "padding-right": "0" })}}` +
        `${footer} > :not(canvas){${imp({ "margin-left": EDGE, "margin-right": EDGE, "padding-left": "0", "padding-right": "0", "box-sizing": "border-box" })}}` +
        `${footer} > :not(canvas) > div,${footer} > :not(canvas) > div::before,${footer} > :not(canvas) > div::after{${imp({ "border-radius": SQUARE })}}` +
        `${footer} > :not(canvas) > div,${footer} > :not(canvas) > div > div{${imp({ color: C.steel })}}` +
        // Library review (nitpick): every glyph at one size (Steam drew the Options glyph 1.125 times larger).
        `${footer} > :not(canvas) > div > div:first-child,${footer} > :not(canvas) > div > div:first-child *{${imp({ transform: "none", scale: "none" })}}`;
    } },
    { id: "chrome-footer-opaque", needs: [["footer", "Opaque"]], css: s => {
      const opaque = `${ROOT} ${s("footer", "Opaque")}`;
      return `${opaque}{${imp({ ...SOLID_BLACK, ...FOOTER_NO_EDGE })}}${opaque}::before,${opaque}::after{${imp({ ...CLEAR, "backdrop-filter": "none", ...FOOTER_NO_EDGE })}}`;
    } },

    // 3.3.15 (Home review P1, Library L4/L8/LP5): black bands that fade, drawn as black boxes whose lower (or upper) part
    // is masked away (the sheet paints no gradient colour; the mask is the one gradient allowed, as for the hero):
    // - behind the top bar while Home's page is scrolled (coreUi.ts marks the bar "backed"): solid under the bar, fading
    //   out CORE_BACKING.fadePx below it, so the scrolled-up row and the tiles never sit under the clock;
    // - behind the footer on the Library: solid under the hints, fading out CORE_BACKING.footerFadePx above them, so the
    //   last row of tiles never runs into the hints (the grid also scrolls CORE_BACKING.gridClearPx clear of them,
    //   coreUi.ts marks its scroller);
    // - under the Library's tab row: its black band ends in a CORE_BACKING.tabFadePx fade instead of a hard edge.
    { id: "chrome-backing", needs: [["header", "Header"]], css: s => {
      const header = `${ROOT} ${s("header", "Header")}`;
      const b = CORE_BACKING;
      const mask = (share: number) => ({ "-webkit-mask-image": `linear-gradient(180deg, #000000 ${share}%, transparent 100%)`, "mask-image": `linear-gradient(180deg, #000000 ${share}%, transparent 100%)` });
      const band = { content: '""', display: "block", position: "absolute", left: "0", right: "0", "z-index": "-1", "pointer-events": "none", opacity: "1", "background-color": C.black, "background-image": "none" };
      const library = s("library", "GamepadLibrary"), footer = s("footer", "BasicFooter");
      // 3.3.15 (M5): the Media page gets the same band behind the footer (its last row ran under the hints).
      // 3.4.8 (queue 24, 27): Search, and a game page scrolled to its tabs (the top bar hidden), get it too: the last
      // row of covers and the tabs' cards never sit hard under the hints.
      // 3.4.19 (W21): the Library takes the game pages' footer fade instead (game-footer-fade), not this band.
      // 3.4.19 (W22): Media too (game-footer-fade).
      const fadeScopes = [`${ROOT} body:is([data-core-page="search"] *)`,
        // 3.4.16 (tour 3.4.15 T5) gave a game page the band behind the footer. 3.4.18 (tour 3.4.17 V8, V11: a shadow over
        // the very bottom of every game view, and Install read as a vertical crimson gradient because that band's fade
        // ran up over its lower half): no band on a game page. Its content clears the footer by the scroller's own
        // bottom padding and scroll padding instead (game-footer-clear).
        ].filter(Boolean);
      const onLibrary = fadeScopes.length ? "x" : "";
      const atFooter = (tail = "") => fadeScopes.map(scope => `${scope} ${footer}${tail}`).join(",");
      const rows = library && s("tabbedpage", "TabRow") ? `${ROOT} ${library} ${s("tabbedpage", "TabRow")}` : "";
      // 3.4.12 (3.4.11 tour 19-23: a faint strip under the top bar's right half): a game page scrolled to its tabs showed
      // the bottom edge of its hero art there; the bar gets Home's backing band while the page is scrolled.
      const gameScrolled = `${ROOT} body:is([${CORE_PAGE_SCROLLED_ATTRIBUTE}][data-core-page="game"] *) ${s("header", "Header")}`;
      return `${header}[${CORE_UI_HEADER_ATTRIBUTE}="backed"]::before,${gameScrolled}::before{${imp({ ...band, top: "0", height: `${b.barPx + b.fadePx}px`, ...mask(Math.round(b.barPx / (b.barPx + b.fadePx) * 100)) })}}` +
        (onLibrary && footer ? `${atFooter()}{${imp({ isolation: "isolate" })}}` +
          `${atFooter("::before")}{${imp({ ...band, top: "auto", bottom: "0", height: `calc(100% + ${b.footerFadePx}px)`, transform: "rotate(180deg)", ...mask(Math.round(b.footerPx / (b.footerPx + b.footerFadePx) * 100)) })}}` : "") +
        (rows ? `${rows}{${imp({ position: "relative" })}}${rows}::after{${imp({ ...band, top: "100%", height: `${b.tabFadePx}px`, "z-index": "0", ...mask(0) })}}` : "") +
        `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}]{${imp({ "padding-bottom": `${b.gridClearPx}px`, "scroll-padding-bottom": `${b.gridClearPx}px`, "box-sizing": "border-box" })}}` +
        // 3.4.19 (W21, W14d: the first column cut at the left edge on All Games and PlayStation): the grid is padded the
        // same on both sides (LIBRARY_GRID_SIDE_PX), so column one is never cropped; its top clears the strip (coreUi.ts).
        `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}]{${imp({ "padding-left": `${LIBRARY_GRID_SIDE_PX}px`, "padding-right": `${LIBRARY_GRID_SIDE_PX}px`, "scroll-padding-inline": `${LIBRARY_GRID_SIDE_PX}px` })}}` +
        `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}]:not([${CORE_LIBRARY_SCROLLER_ATTRIBUTE}="top"])[style*="${CORE_LIBRARY_TOP_VAR}"]{${imp({ "padding-top": `var(${CORE_LIBRARY_TOP_VAR})`, "scroll-padding-top": `var(${CORE_LIBRARY_TOP_VAR})` })}}` +
        // ---- 3.4.21 (Y1, tour 3.4.20 10-*-2..6, 14-*-3: covers scrolled up under the tab row and the strip, and the focus
        // left the screen): an absolutely placed grid scroller (Steam's _TabContentsScroll, top 0 under the row) starts
        // under the strip itself (coreUi.ts libraryTopOffset), so nothing scrolls under the row or the strip and Steam's
        // scroll-into-view works on the box that shows; it keeps LIBRARY_TOP_CLEAR_PX of room for a lifted first row.
        `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}="top"][style*="${CORE_LIBRARY_TOP_VAR}"]{${imp({ top: `var(${CORE_LIBRARY_TOP_VAR})`, "padding-top": `${LIBRARY_TOP_CLEAR_PX}px`, "scroll-padding-top": `${LIBRARY_TOP_CLEAR_PX}px` })}}` +
        // 3.3.15 (Home review I1): on Home's screen one (the page at its top, the bar not backed) the footer's own stars are
        // not drawn over the hero's fade; on screen two the footer is black with its stars again.
        (footer ? `${ROOT} body:has([data-core-home-one]):not(:has([${CORE_UI_HEADER_ATTRIBUTE}="backed"])) ${footer}[${CORE_UI_HOST_ATTRIBUTE}] > canvas[${CORE_UI_STARS_ATTRIBUTE}]{${imp({ visibility: "hidden" })}}` : "");
    } },
    // 3.4.18 (V11): a game page's content (Steam's and a ROM's, the main view and every tab pane) never runs under the
    // footer: the page's scroller ends GAME_FOOTER_CLEAR_PX above the screen's bottom edge and keeps a focused item that
    // far up, with no overlay drawn over the page.
    { id: "game-footer-clear", needs: [["appview", "ScrollContainer"]], css: s =>
      `${ROOT} body:is([data-core-page="game"] *) ${s("appview", "ScrollContainer")}{${imp({ "padding-bottom": `${GAME_FOOTER_CLEAR_PX}px`, "scroll-padding-bottom": `${GAME_FOOTER_CLEAR_PX}px`, "box-sizing": "border-box" })}}` +
      `${ROOT} body:is([data-core-page="game"] *) .romm-core-page{${imp({ "scroll-padding-bottom": `${GAME_FOOTER_CLEAR_PX}px` })}}` +
      // 3.4.19 (W8, Gemini on capture 22: Community's cards scrolled under the footer and a bright card washed out SELECT /
      // BACK): once the page is scrolled past screen one, its scroller is clipped at the footer's top edge, so content
      // stops there (a clip, no band: 3.4.18 V8 took the band away because it shaded Install on screen one).
      `${ROOT} body:is([data-core-page-scrolled][data-core-page="game"] *) ${s("appview", "ScrollContainer")}{${imp({ "clip-path": `inset(0 0 ${CORE_BACKING.footerPx}px 0)` })}}` +
      // ---- 3.4.20 (X5, tour 3.4.19 Steam Community: "focus left the screen 10x"): the tab row is sticky under the top
      // bar (GAME_TAB_ROW_BACKING) but the page's scroller kept no room for it at the top, so a scroll into view that
      // aligns an item with the scroller's top (Community's tall cards, moving between its columns) parked it under the
      // opaque row and the top bar. The scroller keeps the row's band clear at the top as it keeps the footer's below.
      `${ROOT} body:is([data-core-page="game"] *) ${s("appview", "ScrollContainer")},${ROOT} body:is([data-core-page="game"] *) .romm-core-page{${imp({ "scroll-padding-top": `${GAME_TAB_ROW_CLEAR_PX}px` })}}` },
    // 3.4.19 (W19, the owner's approved exception to the no-gradient rule): on a game page (Steam's and a ROM's) a dark
    // fade sits behind the footer's row, inside the footer's own box only (never above it, so it never shades Install or
    // the page's bottom as 3.4.18 V8 / V11's band did), so a scrolled card never washes out the hints. The footer is
    // already positioned (the Library's band uses the same layer).
    // 3.4.19 (W21): the Library's footer takes the same fade (it had the masked band, chrome-backing).
    { id: "game-footer-fade", needs: [["footer", "BasicFooter"]], css: s => {
      const library = s("library", "GamepadLibrary");
      const scopes = [`${ROOT} body:is([data-core-page="game"] *) ${s("footer", "BasicFooter")}`, `${ROOT} body:is([data-core-page="media"] *) ${s("footer", "BasicFooter")}`, ...(library ? [`${ROOT} body:has(${library}) ${s("footer", "BasicFooter")}`] : [])];
      const footer = scopes.join(",");
      return `${footer}{${imp({ isolation: "isolate" })}}` +
        `${scopes.map(sel => `${sel}::before`).join(",")}{${imp({ content: '""', display: "block", position: "absolute", left: "0", right: "0", top: "0", bottom: "0", height: "auto", "z-index": "-1", "pointer-events": "none",
          opacity: "1", "background-color": "transparent", "background-image": GAME_FOOTER_FADE, transform: "none", "-webkit-mask-image": "none", "mask-image": "none" })}}`;
    } },
    // The top bar's universal search (3.3.8, TV: "the search bar is ugly"). Found through the header's class map plus
    // structure only (the field is the header's element that holds the <input>), never a hashed class: a square
    // gunmetal field with steel text, a #9AA4AE placeholder and a steel magnifier; focused, a 2px crimson underline and
    // no glow. Its height is the top bar's (Steam already sizes it to the bar); Steam's blue is gone.
    // 3.3.9: transparent like the bar: the steel magnifier and text over a 1px steel underline, 2px crimson when focused.
    { id: "search-field", needs: [["header", "Header"]], css: s => {
      const header = `${ROOT} ${s("header", "Header")}`;
      const field = `${header} div:has(> input)`;
      // 3.3.14 (TV photo, Decky's settings: a long light line along the top bar's bottom edge): no line at rest. The
      // field's holder spans the bar's middle (969 of 1348 px on the TV), so its 1px steel underline read as a line
      // under the whole top bar. The crimson underline while the field has focus stays.
      // 3.3.15 (decision: one search on every page): a gunmetal field at rest, at most CORE_SEARCH_MAX_PX wide (Steam's
      // holder spans the bar's middle), steel text instead of Steam's inherited #0E141B / #ACB2B8 (Library review L9).
      // 3.3.17 (decision): no fill at rest, so only the magnifier and placeholder show on the black bar; the raised
      // fill and crimson bar still appear with focus.
      return `${field}{${imp({ "background-color": "transparent", "background-image": "none", "border-radius": CONTROL, "box-shadow": "none", border: "0", outline: "none", filter: "none", "backdrop-filter": "none",
          "max-width": `${CORE_SEARCH_MAX_PX}px`, color: C.steel })}}` +
        `${field} > input{${imp({ color: C.steel, "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", outline: "none", "caret-color": C.crimson })}}` +
        `${field} > input::placeholder{${imp({ color: C.hint, opacity: "1" })}}` +
        `${field} > svg,${field} > svg *{${imp({ color: C.steel, fill: C.steel })}}` +
        // 3.3.14: with focus, a short crimson underline under the field's start only (SEARCH_UNDERLINE), never the
        // holder's full width.
        // 3.3.15 (approved: the focused field looked like the idle one): with focus, Core's raised fill and white text,
        // over the crimson underline (idle has none), so focus is never ambiguous. The input itself takes the gamepad's
        // focus (gpfocus on the <input>, gpfocuswithin on the holder, in the snapshots).
        searchIdleCss(field, "transparent") + `${SEARCH_FOCUSED(field).join(",")}{${imp(SEARCH_FOCUS)}}` +
        `${SEARCH_FOCUSED(field).map(sel => `${sel} > input`).join(",")}{${imp({ color: C.white })}}` +
        searchUnderline(SEARCH_FOCUSED(field), field) + searchFocusIconCss(field) + topBarLayoutCss(header, field);
    } },
    // 3.4.22 (Z20, Vonn's photos of the top-bar field on Library: a stray "--" left of the magnifier at rest; focused, a
    // light box with the magnifier, "--", the clear X and the mic stacked over the placeholder, the caret through them and
    // the 28x3 line under "friends"). The "--" bars were the Search page's clear and voice buttons (coreSearchPage.ts),
    // left in Steam's field after leaving Search and drawn as bare browser buttons (tour 3.4.21 top-bar snapshot:
    // button[data-core-search-clear] 16 x 6, rgb(240, 240, 240), outset). Outside Search they are never drawn (and the
    // runtime takes them out); focused, the field is Core's wide-row focus (grey plate, crimson bar in its gutter), never
    // the compact line. The Search page's pill keeps its own, heavier rules.
    { id: "search-field-3422", needs: [["header", "Header"]], css: s => {
      const offSearch = `:not(html[data-core-page="search"] *)`;
      const field = `${ROOT} ${s("header", "Header")}${offSearch} div:has(> input):not(#core-z20)`;
      const focused = SEARCH_FOCUSED(field);
      return `${ROOT} :is([${SEARCH_CLEAR_ATTRIBUTE}],[${SEARCH_VOICE_ATTRIBUTE}])${offSearch}{${imp({ display: "none" })}}` +
        `${focused.join(",")}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL, "padding-left": `${ROW_GUTTER_PX}px`, "box-sizing": "border-box" })}}` +
        `${field}::after,${focused.map(sel => `${sel}::after`).join(",")}{${imp({ content: "none", display: "none", "background-image": "none" })}}` +
        `${focused.map(sel => `${sel} > svg:first-of-type`).join(",")}{${imp({ position: "static", transform: "none", translate: "none", opacity: "1", flex: "none", "margin-right": "8px" })}}` +
        `${focused.map(sel => `${sel} > svg:not(:first-of-type)`).join(",")}{${imp({ display: "none" })}}` +
        // 3.4.23 (AC8, Vonn's photo 9002: the magnifier clipped at the field's left edge, the crimson bar through it): the
        // magnifier keeps its own place after the bar's gutter: never pulled left by Steam's offsets, never shrunk, SEARCH_ICON_GAP_PX
        // clear of the bar (the tour's searchIcon check measures it).
        `${focused.map(sel => `${sel} > svg:first-of-type`).join(",")}{${imp({ left: "auto", right: "auto", "margin-left": `${SEARCH_ICON_GAP_PX}px`, "flex-shrink": "0", "min-width": "18px", width: "18px", height: "18px", overflow: "visible" })}}` +
        `${focused.join(",")}{${imp({ "padding-left": `${ROW_GUTTER_PX}px`, overflow: "hidden" })}}` +
        // 3.4.24 (AD7, json/67-home-search-field: icon 754-772, field from 760): the gutter, the magnifier and its gaps
        // plus Steam's 300 px input are 26 px wider than the 320 px field, so focusing the input scrolled the field
        // (overflow hidden still scrolls) and the magnifier slid 26 px out of its left edge. The input takes the room
        // that is left (it shrinks, never the magnifier), and the field cannot be scrolled at all (overflow clip).
        `${focused.join(",")}{${imp({ overflow: "clip" })}}` +
        `${focused.map(sel => `${sel} > input`).join(",")}{${imp({ flex: "1 1 0", "min-width": "0", width: "auto", "max-width": "100%" })}}`;
    } },
    // Steam's dialog field rows everywhere (3.3.8: Settings rows, Downloads, any page built from DialogField): no blue
    // band; the focused row gunmetal with the square crimson left bar, like the Steam menu. Quick Access keeps its own
    // (more specific) row rules.
    { id: "dialog-fields", needs: [["gamepaddialog", "Field"]], css: s => {
      const field = `${ROOT} ${s("gamepaddialog", "Field")}`;
      const focus = `${field}:is(.gpfocus,.gpfocuswithin,:focus-visible)`;
      // 3.4.15 (item 32, TV photo of Settings > Display > AMD Radeon: the crimson bar sat on the "F" of AFMF and a crimson
      // ring, misaligned, stood around the toggle): the shared row. Every field row reserves the bar's gutter (its text
      // starts ROW_GUTTER_PX in, at rest too, so nothing moves on focus); focused, the standard's fill and bar and nothing
      // else: no ring or outline on the switch, checkbox, button or dropdown inside it (the row says it is focused).
      return `${field}::before,${field}::after{${imp({ "background-image": "none", "box-shadow": "none" })}}` +
        `${field}{${imp({ "padding-left": `${ROW_GUTTER_PX}px`, "box-sizing": "border-box" })}}` +
        `${focus} :is(.DialogCheckbox,[class*="Toggle"],input,.DialogButton,.DialogDropDown,[role="switch"],[role="checkbox"]){${imp({ outline: "none", "outline-offset": "0", "box-shadow": "none" })}}` +
        `${focus}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL })}}` +
        `${focus}::before,${focus}::after{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
        // 3.4.18 (V14, TV photo: a focused slider row's plate far lighter than #4B545D): Steam draws its own focus fill on
        // the field's inner boxes (its label row and its children's box, a slider's control panel) over Core's plate; those
        // layers are clear, so the row shows Core's fill only.
        `${focus} :is([class*="FieldLabelRow"],[class*="FieldChildren"],[class*="SliderControlPanelGroup"],[class*="SliderControlAndNotches"]){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none" })}}` +
        `${focus} ${s("gamepaddialog", "FieldLabel")}{${imp({ color: C.white })}}`;
    } },

    // Steam menu: AMOLED black panel (stars drawn behind the rows by coreUi.ts). Core's ring mark sits top left in a
    // band of its own: an in-flow block before every row, so no row and no focus fill can ever overlap it (the
    // runtime also checks the first row starts below it; coreUiDom.ts, keepBelowLogo).
    { id: "menu-panel", needs: [["mainmenu", "Menu"]], css: s => {
      const menu = `${ROOT} ${s("mainmenu", "Menu")}`;
      // 3.3.10: the menu window's outer box (Container, around Menu) is black too, never Steam's blue around the rows.
      // 3.3.14 (TV video: a large dark panel stayed over the left of Home after the menu closed, then went): only in the
      // menu's own window. In Big Picture's main window (data-core-main-window) Steam's menu wrapper spans much of the
      // screen and plays the close animation; painted black it lingered as an empty dark panel. Steam draws it there.
      // 3.3.15 (TV, the menu still lingered after closing): Steam closes the menu by sliding the Menu out of its window
      // (transform -240 px in the closed snapshots) and leaves the window up; the wrapper around it, painted black, stayed
      // as an empty black panel. The wrapper is black only while the Menu holds the focus (open), so it goes with the
      // close itself, and the Menu (black, with its stars) slides out in Steam's own motion.
      const outer = ["Container", "MainMenuEmbedded"].filter(key => s("mainmenu", key)).map(key => `${ROOT} ${s("mainmenu", key)}${NOT_WIDE}:not([${CORE_MAIN_WINDOW_ATTRIBUTE}] *)${MENU_OPEN_HAS(s("mainmenu", "Menu"))}`);
      return (outer.length ? `${outer.join(",")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "border-radius": SQUARE, "backdrop-filter": "none" })}}` : "") +
        `${menu}${NOT_WIDE}{${imp({ position: "relative", "background-color": C.black, "background-image": "none", "box-shadow": `inset -1px 0 0 ${CORE_MENU_HAIRLINE}`, "border-radius": SQUARE })}}` +
        // 3.4.8 (queue 18): the lockup, drawn by the band (::before), in flow before every row.
        // 3.4.9 (N7, 3.4.8 tour 36: "by Eternal" alone at the top, the lock and CORE about 160 px lower): 3.4.8 drew
        // "by Eternal" as the menu's absolute ::after at the menu's top, but Steam centres the rows in the column and the
        // band, in flow with order -1, moves down with them. The parts are one box: the band carries them all as
        // background layers, so they can never be apart, wherever Steam puts the rows. The menu's ::after is not used.
        // 3.5: the layers are the CORE wordmark (`mark`) and "by Eternal" under it; no text content, no lock.
        (mark ? `${menu}::before{${imp({ content: '""', display: "block", position: "relative", order: "-1", flex: `0 0 ${CORE_MENU_LOGO_BAND}px`,
          "box-sizing": "border-box", width: "100%", height: `${CORE_MENU_LOGO_BAND}px`, "min-height": `${CORE_MENU_LOGO_BAND}px`, margin: "0", padding: "0", overflow: "hidden",
          background: `url(${JSON.stringify(CORE_MENU_MAKER_ART)}) ${CORE_MENU_LOCKUP.leftPx}px ${CORE_MENU_LOCKUP.makerTopPx}px / ${CORE_MENU_MAKER_SIZE.width}px ${CORE_MENU_MAKER_SIZE.height}px no-repeat, ` +
            `url(${JSON.stringify(mark)}) ${CORE_MENU_LOCKUP.leftPx}px ${CORE_MENU_LOCKUP.wordTopPx}px / ${CORE_MENU_LOCKUP.wordWidthPx}px ${CORE_MENU_LOCKUP.wordHeightPx}px no-repeat`, "pointer-events": "none", "z-index": "1" })}}` : "");
    } },
    // One inset and a fixed-width icon cell for every row, so icons and labels line up. No transforms: the
    // rows must not drift sideways.
    { id: "menu-rows", needs: [["mainmenu", "Menu"], ["mainmenu", "Item"], ["mainmenu", "ItemIcon"], ["mainmenu", "ItemLabel"]], css: s => {
      const menu = `${ROOT} ${s("mainmenu", "Menu")}`;
      // 3.3.15 (in-game I2, TV screenshots 001527/001544/001553: the collapsed icon column clipped at the screen's left
      // edge; 3.3.14: covered by the game's column): in a game's Steam menu the icon column keeps Steam's own geometry,
      // all of it. Core's row inset, icon cell and label rules stop at the navigation column (Steam knows where its
      // collapsed strip shows an icon; every inset Core tried there was wrong for one state or the other).
      const navKeys = ["NavigationColumn", "NavigationBox"].map(key => s("mainmenu", key)).filter(Boolean);
      const x = navKeys.length ? `:not(:is(${navKeys.join(",")}) *)` : "";
      const outer = s("mainmenu", "ItemOuter") === "" ? "" : `${menu} ${s("mainmenu", "ItemOuter")}${x}{${imp({ "margin-left": "0", "padding-left": "0", transform: "none", left: "auto" })}}`;
      return outer +
        `${menu} ${s("mainmenu", "Item")}${x}{${imp({ display: "flex", "align-items": "center", "box-sizing": "border-box", "min-height": "48px", "margin-left": "0",
          "padding-left": "24px", "padding-right": "16px", transform: "none", left: "auto", "background-color": "transparent", "background-image": "none",
          "box-shadow": "none", "border-radius": "0", outline: "none", animation: "none" })}}` +
        `${menu} ${s("mainmenu", "Item")}${x}::before,${menu} ${s("mainmenu", "Item")}${x}::after{${imp({ "background-image": "none", "box-shadow": "none" })}}` +
        `${menu} ${s("mainmenu", "ItemIcon")}${x}{${imp({ flex: "0 0 32px", width: "32px", "min-width": "32px", "max-width": "32px", margin: "0 16px 0 0", padding: "0",
          display: "flex", "align-items": "center", "justify-content": "center", transform: "none", position: "static" })}}` +
        `${menu} ${s("mainmenu", "ItemIcon")}${x} :is(svg,img){${imp({ width: "24px", height: "24px", "max-width": "24px", "max-height": "24px" })}}` +
        // 3.3.13 (TV photo: Awesome Mix's icon smaller than the rest; snapshot 16 px against Steam's 24): a plugin's icon
        // wrapper (a 1em span or div) takes Steam's 24 px box too, its svg or image filling it, aspect kept, centred.
        `${menu} ${s("mainmenu", "ItemIcon")}${x} > :is(span,div){${imp({ width: "24px", height: "24px", "min-width": "24px", "min-height": "24px", "max-width": "24px", "max-height": "24px",
          display: "flex", "align-items": "center", "justify-content": "center", "font-size": "24px", "line-height": "1", margin: "0", padding: "0" })}}` +
        `${menu} ${s("mainmenu", "ItemIcon")}${x} > :is(span,div) :is(svg,img){${imp({ width: "100%", height: "100%", "object-fit": "contain" })}}` +
        `${menu} ${s("mainmenu", "ItemLabel")}${x}{${imp({ margin: "0", padding: "0", "text-align": "left", transform: "none", color: C.steel, "font-size": "16px" })}}` +
        // 3.4.18 (V25: "Walkthrough on YouTube" clipped and scrolling as a marquee): a label never scrolls.
        `${menu} ${s("mainmenu", "ItemLabel")}${x} *{${imp({ animation: "none", transform: "none", "text-overflow": "clip" })}}`;
    } },
    // Focused row: gunmetal with a 3px crimson bar on its left edge. No glow, no underline.
    { id: "menu-focus", needs: [["mainmenu", "Menu"], ["mainmenu", "Item"]], css: s => {
      const menu = `${ROOT} ${s("mainmenu", "Menu")}`;
      const item = s("mainmenu", "Item");
      // 3.3.15 (TV photo of the Steam menu): the focused row raised (#2A2F36) with the crimson bar (was gunmetal, which
      // the snapshot confirms it was drawing: the photo's light blue is the camera lifting dark greys), and while the menu
      // is open the page behind it under the game pages' scrim (CORE_GAME_VIEW_STYLE.backdrop.scrim), drawn as the open
      // panel's own outline (no blur: never a glow) so it covers everything beside the menu and nothing in it.
      // 3.4.15 (item 1: the menu did not follow the highlight rules): on some clients Steam puts the focus on the row's
      // outer wrapper (ItemOuter), not the row: the row inside a focused wrapper is the focused row too.
      const outer = s("mainmenu", "ItemOuter") ? `,${menu} ${s("mainmenu", "ItemOuter")}:is(.gpfocus,:focus,:focus-visible) ${item}` : "";
      // 3.4.18 (V13): the shared navigation-list rule (navListFocusCss), the Power menu's look.
      // The open submenu's entries (where Steam's map names them) follow the same rule.
      // 3.4.22 (Z19, Z32, Vonn's videos: moving up and down the Steam menu showed no focus at all, at home and in a game's
      // overlay): menu-rows' row rule carries `:not(:is(NavigationColumn, NavigationBox) *)`, whose boosted classes count
      // as one more id, so its transparent background (3 ids) outranked this rule's plate and bar (2 ids) on every row.
      // The focused row is now read with two more ids (`lift`), and the ItemOuter path names the row relative to its
      // wrapper (3.4.15's wrapper selector repeated the whole `html ... Menu` prefix after the wrapper and never matched).
      // Steam puts .gpfocus on the row itself (the tour snapshot: Item is the Panel Focusable, ItemOuter is not).
      const lift = ":not(#core-z19):not(#core-z19b)";
      const lifted = `${ROOT} ${s("mainmenu", "Menu")}${lift}`;
      const subLifted = ["SubItem", "SubMenuItem", "SubItems"].map(key => s("mainmenu", key)).filter(Boolean).map(sel => `${lifted} ${sel}`);
      const wrapperFocused = s("mainmenu", "ItemOuter") ? [`${lifted} ${s("mainmenu", "ItemOuter")}:is(.gpfocus,:focus-visible) ${item}`] : [];
      return navListFocusCss({ items: [`${lifted} ${item}`, ...subLifted],
          extraFocused: [`${lifted} ${item}:is(:focus,:focus-within)`, ...wrapperFocused] }) +
        // 3.3.15 (the lingering menu): the scrim also needs the focus in the menu, so it ends with the close, not with the
        // side-menu watch (up to 150 ms later).
        `${menu}${MENU_OPEN}:is(html[${CORE_SIDE_OPEN_ATTRIBUTE}="menu"] *){${imp({ outline: `100vmax solid ${CORE_PAGE_SCRIM}`, "outline-offset": "0" })}}` +
        `${menu} ${item}:is(.gpfocus,:focus,:focus-visible,:focus-within) *{${imp({ color: C.white, "text-shadow": "none" })}}`;
    } },
    // The page you are on (Home's marker): crimson, not Steam's blue. 3.3.10: the item Steam marks Active (the page you
    // are on) keeps no fill of Steam's; only the dot says it, and its label is white.
    // 3.3.13 (TV photo: a long crimson line down the menu's left edge, from above the logo to Store): Steam's ActiveDot is
    // drawn inside the focused row and placed with inline top/bottom offsets Steam computes for its own layout; with
    // Core's logo band and the full-height panel those offsets stretched it to 379 px (snapshot: top 157.7px,
    // bottom 221.8px). Only the focused row's square crimson bar (menu-focus) marks a row now; the dot is not drawn.
    { id: "menu-active", needs: [["mainmenu", "ActiveDot"]], css: s =>
      `${ROOT} ${s("mainmenu", "ActiveDot")}{${imp({ display: "none", "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent" })}}` +
      (s("mainmenu", "Item") && s("mainmenu", "Active") ? `${ROOT} ${s("mainmenu", "Item")}${s("mainmenu", "Active")}:not(.gpfocus,:focus,:focus-visible,:focus-within){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
        `${ROOT} ${s("mainmenu", "Item")}${s("mainmenu", "Active")} ${s("mainmenu", "ItemLabel")}{${imp({ color: C.white })}}` : "") },
    // 3.4.22 (Z32, Vonn's in-game video: the left menu looked stuck): Steam centres the rows in the menu column; with
    // Core's 80 px logo band in flow and a game's extra rows the list is taller than the column, and a centred flex column
    // clips its overflow at both ends where no scroll reaches. `safe center` starts an overflowing list at the top (under
    // the band) and the column scrolls (no scrollbar), so Steam's focus scrolls every row into view below the band.
    { id: "menu-scroll-3422", needs: [["mainmenu", "Menu"]], css: s => {
      const lists = [`${ROOT} ${s("mainmenu", "Menu")}${NOT_WIDE}`, ...(s("mainmenu", "NavigationBox") ? [`${ROOT} ${s("mainmenu", "NavigationBox")}`] : [])];
      return `${lists.join(",")}{${imp({ "justify-content": "safe center", "overflow-y": "auto", "overflow-x": "hidden", "scrollbar-width": "none", "scroll-padding-top": `${CORE_MENU_LOGO_BAND}px` })}}` +
        `${lists.map(sel => `${sel}::-webkit-scrollbar`).join(",")}{${imp({ display: "none", width: "0", height: "0" })}}`;
    } },
    // 3.4.22 (Z33, Vonn's in-game video, Persona 3 Reload: the game column's rows (Resume game ... Exit game) still focused
    // in Steam's blue, and the controller layout's Controller settings button stayed Steam blue). The column's
    // rows are found by structure as well as by key: every Focusable in the game's column that holds no other Focusable is
    // a row; focused it takes the row look (#4B545D plate, 3 px crimson bar in its gutter) with everything Steam draws in
    // or around it cleared, read with four more ids than any Steam or Core row rule. Controller settings (tour snapshot of
    // the overlay: a text-only Focusable, the last child of the summary's bottom bar, `_1T2RsCEMP1dxEe5SbHzxlL`, in no
    // class map Core reads) is a button: gunmetal at rest, flat crimson with the short white line when focused.
    { id: "ingame-focus-3422", needs: [], needsAny: [["mainmenu", "AppColumn"], ["mainmenu", "NavigationColumn"], ["configurator", "ControllerConfiguratorMain"], ["configsummary", "ControllerConfiguratorSummary"], ["overlay", "ControllerConfiguratorWrapper"]], css: s => {
      const z = ":not(#core-z33):not(#core-z33b):not(#core-z33c):not(#core-z33d)";
      const app = ["AppColumn", "AppColumnContent", "AppRunningControls"].map(key => s("mainmenu", key)).filter(Boolean).map(sel => `${ROOT} ${sel}${z}`);
      const keyed = ["NavigationMenuItem", "SelectableAppWindow"].map(key => s("mainmenu", key)).filter(Boolean).map(sel => `${ROOT} ${sel}${z}`);
      const leaf = ".Panel.Focusable:not(:has(.Panel.Focusable))";
      const rows = [...app.flatMap(column => [`${column} ${leaf}`, ...(s("mainmenu", "Item") ? [`${column} ${s("mainmenu", "Item")}`] : [])]), ...keyed];
      const focused = rows.flatMap(row => [`${row}:is(.gpfocus,:focus-visible)`, `${row}:has(.gpfocus)`]);
      const roots = [s("configsummary", "ControllerConfiguratorSummary"), s("configurator", "ControllerConfiguratorMain"), s("overlay", "ControllerConfiguratorWrapper")].filter(Boolean).map(sel => `${ROOT} ${sel}${z}`);
      const buttons = roots.map(root => `${root} .Panel.Focusable > .Panel.Focusable:last-child:not(:has(*))`);
      return (rows.length ? `${rows.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none" })}}` +
          `${focused.join(",")}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL })}}` +
          `${focused.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent", opacity: "0" })}}` +
          `${focused.map(sel => `${sel} *`).join(",")}{${imp({ color: C.white, "background-color": "transparent", "background-image": "none", "box-shadow": "none", "text-shadow": "none" })}}` : "") +
        (buttons.length ? `${buttons.join(",")}{${imp({ ...primaryRestDeclarations(), "background-color": Z33_BUTTON_REST, "border-radius": CONTROL, border: "0" })}}` +
          `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp({ ...FOCUS_PRIMARY, "border-radius": CONTROL })}}` : "") +
        (s("configsummary", "SettingsDialogButton") ? `${roots.map(root => `${root} ${s("configsummary", "SettingsDialogButton")}`).join(",")}{${imp({ ...primaryRestDeclarations(), "background-color": Z33_BUTTON_REST, "border-radius": CONTROL, border: "0" })}}` +
          `${roots.map(root => `${root} ${s("configsummary", "SettingsDialogButton")}:is(.gpfocus,:focus-visible)`).join(",")}{${imp({ ...FOCUS_PRIMARY, "border-radius": CONTROL })}}` : "");
    } },
    // The "MENU" footer under the panel: black.
    { id: "menu-footer", needs: [["mainmenu", "FooterBoxShadow"]], css: s =>
      `${ROOT} ${s("mainmenu", "FooterBoxShadow")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none" })}}` },
    { id: "menu-footer-bar", needs: [["mainmenu", "Menu"], ["footer", "BasicFooter"]], css: s =>
      `${ROOT} ${s("mainmenu", "Menu")} ${s("footer", "BasicFooter")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none" })}}` },

    // Quick Access: one black panel with the Starfield behind everything. Which element is the real panel differs
    // between clients (Menu, QuickAccessMenu or Container): each is a candidate, the runtime picks the outermost one
    // that is panel-sized (CORE_UI_HOSTS) and only that one is painted black; the others go clear.
    { id: "qam-panel", needs: [], needsAny: [["quickaccess", "Menu"], ["quickaccess", "QuickAccessMenu"], ["quickaccess", "Container"]], css: s => {
      const candidates = ["Container", "QuickAccessMenu", "ViewPlaceholder"].filter(key => s("quickaccess", key) !== "")
        .map(key => `${ROOT} ${s("quickaccess", key)}`);
      return (s("quickaccess", "Menu") ? `${ROOT} ${s("quickaccess", "Menu")}${NOT_WIDE}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "border-radius": SQUARE })}}` : "") +
        (candidates.length ? `${candidates.join(",")}{${imp({ ...CLEAR, "backdrop-filter": "none", "border-radius": SQUARE })}}` +
          `${candidates.map(sel => `${sel}[${CORE_UI_HOST_ATTRIBUTE}="1"]`).join(",")}{${imp({ "background-color": C.black, "background-image": "none" })}}` : "");
    } },
    // Everything over the stars is clear: the content column, plugin panels (Decky's and every plugin's own,
    // CSS Loader's included), and any large opaque layer the runtime finds inside the panel.
    // 3.3.8: TabContentColumn is gone on the November 2026 client; any one of the content layers is enough.
    { id: "qam-clear", needs: [], needsAny: [["quickaccess", "TabContentColumn"], ["quickaccess", "AllTabContents"], ["quickaccess", "ContentTransition"], ["quickaccess", "TabGroupPanel"]], css: s => {
      const keys = ["TabContentColumn", "AllTabContents", "ContentTransition", "TabGroupPanel", "PanelSection", "PanelOuterNav", "PopupBody", "FriendsListTabPanel"];
      const list = keys.filter(key => s("quickaccess", key) !== "").map(key => `${ROOT} ${s("quickaccess", key)}`);
      if (s("controls", "PanelSection") !== "") list.push(`${ROOT} ${s("controls", "PanelSection")}`);
      list.push(`${ROOT} [${CORE_UI_CLEAR_ATTRIBUTE}]`);
      return `${list.join(",")}{${imp({ ...CLEAR, "backdrop-filter": "none" })}}`;
    } },
    // The title strip: clear over the panel's black and stars (no gradient bars above or under it, no logo).
    { id: "qam-title", needs: [["quickaccess", "Title"]], css: s => {
      const keys = ["Title", "HeaderContainer"].filter(key => s("quickaccess", key) !== "").map(key => `${ROOT} ${s("quickaccess", key)}`);
      const pseudo = keys.flatMap(key => [`${key}::before`, `${key}::after`]);
      // 3.3.15 (QAM review Q3, Q6): one title style for every tab, Steam's own size and weight (22 px, bold), left-aligned
      // (a plugin's own title box that centred or right-aligned its name starts at the left too); the title's buttons
      // (TabMaster's three, Decky's Store and Settings) shrink and wrap instead of running off the panel's right edge.
      const title = s("quickaccess", "Title") ? `${ROOT} ${s("quickaccess", "Title")}` : "";
      return `${keys.join(",")}{${imp({ ...CLEAR, "border-color": "transparent", "backdrop-filter": "none" })}}` +
        `${pseudo.join(",")}{${imp({ "background-image": "none", "background-color": "transparent", "box-shadow": "none" })}}` +
        // 3.3.15 (in-game review I1, TV photos of Forge's and The Collector's pages): the title is Steam's sticky strip
        // (position sticky, z-index 5 in the snapshot) and was clear, so the page scrolled under it and its text sat over
        // the plugin's name. It is black (the panel's own black), so content passes behind it.
        (title ? `${title}{${imp({ "background-color": C.black, "background-image": "none" })}}` : "") +
        // 3.4.18 (V22): every panel title white and opaque (Steam dims an inactive tab's title; Jarvis's read grey).
        (title ? `${title},${title} .core-qam-title,${ROOT} .core-qam-title{${imp({ color: C.white, opacity: "1", filter: "none" })}}` : "") +
        (title ? `${title}{${imp({ "justify-content": "flex-start", "text-align": "left", "font-size": "22px", "font-weight": "700", "min-width": "0", "max-width": "100%", "box-sizing": "border-box", "flex-wrap": "wrap", "row-gap": "4px" })}}` +
          `${title} > :first-child{${imp({ "text-align": "left", "justify-content": "flex-start", "margin-left": "0", "font-weight": "700" })}}` +
          `${title} .DialogButton{${imp({ "min-width": "0", width: "auto", flex: "0 1 auto", "padding-left": "8px", "padding-right": "8px", "box-sizing": "border-box" })}}` : "");
    } },
    // The tab rail: clear over the panel's black and stars; the open tab gunmetal.
    // 3.3.8: the rail's inner list and bottom group (TabList, BottomTabs; new on the November 2026 client) go clear too.
    // 3.4.8 (queue 59, design spec 2): no divider at all beside the rail (Core's 1 px line and any border, shadow or
    // pseudo-element line of Steam's), and the open or focused tab's fill is drawn CORE_QAM_TAB_FILL_INSET_PX inside the
    // tab (its ::before), so its rounded corners never meet the screen's edge, the panel's clip or a neighbour.
    { id: "qam-tabs", needs: [["quickaccess", "Tab"]], needsAny: [["quickaccess", "Tabs"], ["quickaccess", "TabsWithFooter"], ["quickaccess", "TabList"]], css: s => {
      const rails = ["Tabs", "TabsWithFooter", "TabList", "BottomTabs"].filter(key => s("quickaccess", key)).map(key => `${ROOT} ${s("quickaccess", key)}`);
      const tab = `${ROOT} ${s("quickaccess", "Tab")}`;
      const inset = `${CORE_QAM_TAB_FILL_INSET_PX}px`;
      return `${rails.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", outline: "none", "border-image": "none" })}}` +
        `${rails.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", opacity: "0" })}}` +
        `${tab}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", position: "relative", isolation: "isolate", overflow: "visible" })}}` +
        `${tab}::before{${imp({ content: '""', display: "block", position: "absolute", inset, "border-radius": CONTROL, "background-color": "transparent", "background-image": "none",
          "box-shadow": "none", "pointer-events": "none", "z-index": "-1", opacity: "1", transform: "none" })}}` +
        `${tab}:is(.gpfocus,:focus-visible){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none", "border-radius": CONTROL })}}` +
        // 3.4.10: the focused tab's plate was a FOCUS_ROW. 3.4.15 (item 22, Vonn: rail tabs follow the tab rule, not the
        // list-row rule): the grey plate and the short crimson line underneath, inside the plate.
        `${tab}:is(.gpfocus,:focus-visible)::before{${imp(FOCUS_UNDER)}}`;
    } },
    // 3.3.10 (the approved board, QAMDecky): the rail on the RIGHT of the panel, the content to its left. Steam's Menu
    // holds the rail and the content column side by side; its row is reversed. The D-pad follows the picture
    // (coreQamRail.ts: left from the rail goes into the content, right from the content's edge into the rail).
    { id: "qam-rail-right", needs: [["quickaccess", "Menu"]], needsAny: [["quickaccess", "Tabs"], ["quickaccess", "TabsWithFooter"]], css: s =>
      `${ROOT} ${s("quickaccess", "Menu")}${NOT_WIDE}{${imp({ display: "flex", "flex-direction": "row-reverse" })}}` +
      // 3.3.11: Steam's Quick Access window is wider than the part of it on screen (855 px, about 350 px visible on
      // the TV), so the reversed row put the rail off screen. coreQamRail.ts measures the visible width and the Menu
      // takes exactly that: the rail sits at the right edge of what the user sees.
      `${ROOT} ${s("quickaccess", "Menu")}[${CORE_QAM_VISIBLE_ATTRIBUTE}]{${imp({ width: `var(${CORE_QAM_VISIBLE_VAR})`, "max-width": `var(${CORE_QAM_VISIBLE_VAR})`, "min-width": "0", "box-sizing": "border-box", overflow: "hidden" })}}` },
    { id: "panels-full-height", needs: [], needsAny: [["quickaccess", "ViewPlaceholder"], ["mainmenu", "ViewPlaceholder"]], css: s => {
      // 3.3.12: only with "Full-height Steam menu and Quick Access" on (coreUi.ts sets CORE_FULL_PANELS_ATTRIBUTE).
      const on = `html[${CORE_UI_ATTRIBUTE}][${CORE_FULL_PANELS_ATTRIBUTE}]`;
      const holders = [s("quickaccess", "ViewPlaceholder"), s("mainmenu", "ViewPlaceholder")].filter(Boolean).map(sel => `${on} ${sel}`);
      // 3.3.12 stopped the panels above the footer band (the footer cannot be raised over a popup window).
      // 3.3.13 (the user's choice, TV): top to bottom again, and the footer's button hints are hidden while the Steam
      // menu or Quick Access is open (coreUi.ts sets data-core-side-open from Steam's MenuStore), back when they close.
      const footer = s("footer", "BasicFooter");
      return `${holders.join(",")}{${imp({ top: "0", bottom: "0", "max-height": "none" })}}` +
        // 3.3.14: the hints only (the footer's children other than a Starfield canvas), never the footer itself: the
        // footer band keeps its look and its place, so nothing shows through where it should be.
        (footer ? `${on}[${CORE_SIDE_OPEN_ATTRIBUTE}] ${footer} > :not(canvas){${imp({ opacity: "0", "pointer-events": "none", transition: "opacity 120ms ease-out" })}}` : "") +
        (s("quickaccess", "Menu") ? `${on} ${s("quickaccess", "Menu")}[${CORE_QAM_FULL_ATTRIBUTE}]{${imp({ "padding-top": `${CORE_PANEL_SAFE_TOP}px`, "box-sizing": "border-box" })}}` : "");
    } },
    // The open tab: gunmetal, never Steam's grey-blue gradient (TV photo, 3.3.3). Every way Steam may mark it is in the
    // selector table (qamTabSelected).
    // 3.3.10: the fill is the tab's own box (48 x 64, square); any fill Steam draws in a pseudo-element goes.
    // 3.4.8 (queue 59): the fill is the inset ::before (qam-tabs), never the tab's own box.
    { id: "qam-tab-selected", needs: [], targets: ["qamTabSelected"], css: (_s, t) =>
      `${under(t("qamTabSelected"))}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none", "border-radius": CONTROL })}}` +
      `${under(t("qamTabSelected"), "::after")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": CONTROL })}}` +
      // 3.4.15 (items 12, 22): the open tab is the tab rule's open tab: no plate, the one short crimson line inside the
      // tab's box; focused, the grey plate with that same line (one bar, never two).
      `${under(t("qamTabSelected"), "::before")}{${imp({ "background-color": "transparent", ...focusLineLayers(), "border-radius": CONTROL })}}` +
      `${under(t("qamTabSelected"), ":is(.gpfocus,:focus-visible)::before")}{${imp(FOCUS_UNDER)}}` },
    // Rail icons. 3.3.10 (TV photo: plugin icons sat ~17px high, off the selected fill): live geometry, every tab is
    // 48 x 64; Steam's own svg icons are 24px centred by a 20px 12px margin, plugin icons a 30px span pinned to the
    // tab's top. Now every tab is a flex box that centres its child both ways, every icon (Steam's svg, a plugin's span,
    // Core's glyph) is CORE_RAIL_ICON_PX square with no margin, and the selected fill is the whole square tab.
    { id: "qam-rail-icons", needs: [], targets: ["qamTab"], css: (_s, t) => {
      const px = `${CORE_RAIL_ICON_PX}px`;
      const box = { width: px, height: px, "min-width": px, "min-height": px, "max-width": px, "max-height": px, margin: "0", padding: "0", flex: `0 0 ${px}` };
      return `${under(t("qamTab"))}{${imp({ display: "flex", "align-items": "center", "justify-content": "center", "box-sizing": "border-box", padding: "0", "border-radius": CONTROL })}}` +
        `${under(t("qamTab"), " > *")}{${imp({ margin: "0", "align-self": "center" })}}` +
        `${under(t("qamTab"), " > svg")},${under(t("qamTab"), " > :is(span,div):has(> :is(svg,img))")},${under(t("qamTab"), " [data-core-rail-icon]")}{${imp({ ...box, display: "flex", "align-items": "center", "justify-content": "center", position: "static", top: "auto", transform: "none" })}}` +
        // 3.3.11: icons that set no fill drew black; they take the tab's colour.
        `${under(t("qamTab"), " svg:not([fill])")}{${imp({ fill: "currentColor" })}}` +
        `${under(t("qamTab"), " > :is(span,div):has(> :is(svg,img)) > :is(svg,img)")},${under(t("qamTab"), " [data-core-rail-icon] svg")}{${imp({ width: "100%", height: "100%", margin: "0", "max-width": "100%", "max-height": "100%", "shape-rendering": "geometricPrecision" })}}`;
    } },
    { id: "qam-tabs-footer", needs: [["quickaccess", "TabsWithFooter"]], css: s =>
      `${ROOT} ${s("quickaccess", "TabsWithFooter")}{${imp({ "background-color": "transparent", "background-image": "none" })}}` },
    // The footer bar: black.
    { id: "qam-footer", needs: [["footer", "QuickAccessFooter"]], css: s =>
      `${ROOT} ${s("footer", "QuickAccessFooter")},${ROOT} ${s("footer", "QuickAccessFooter")}::before{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none" })}}` },
    { id: "qam-footer-shadow", needs: [["quickaccess", "FooterBoxShadow"]], css: s =>
      `${ROOT} ${s("quickaccess", "FooterBoxShadow")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none" })}}` },
    // Plugin content: Steam's buttons and dropdowns inside Quick Access lose the grey-blue gradient. Gunmetal,
    // raised plus a 2px crimson ring when focused. DialogButton and gpfocus are Steam's unhashed global classes.
    // 3.3.4 (TV photo of Decky's main page): rows are gunmetal with steel text, a focused row raised gunmetal with the
    // square crimson left bar (never Steam's white); the title's Store / Settings buttons gunmetal with the same bar.
    // A button that sets its own background inline (Jarvis's crimson "listening" buttons) keeps it.
    { id: "qam-controls", needs: [], targets: ["qamRowButton"], css: (_s, t) => qamRowCss(t("qamRowButton"), t("qamRowField")) },
    // 3.4.8 (queue 65): the plugins Core manages (CSS Loader, TabMaster, Weather) are not listed in Quick Access: their
    // rows in Decky's list carry CORE_MANAGED_PLUGIN_ATTRIBUTE (coreLabels.ts markManagedPluginRows); Core Dashboard >
    // Plugins still lists and manages them.
    { id: "qam-managed-plugins", needs: [], targets: ["qamRowField"], css: (_s, t) =>
      `${under(t("qamRowField"), `:has([${CORE_MANAGED_PLUGIN_ATTRIBUTE}])`)}{${imp({ display: "none" })}}` },

    // Context menus and their submenus (a game's Options / "..." menu, Manage, and the menus the Steam menu and
    // Quick Access open). The Context board: black panel with a 1px gunmetal edge and 10px corners, 8px top and
    // bottom, 48px rows with a 22px inset and 16px text, a 13px hint-grey header, hairline gunmetal separators.
    { id: "context-panel", needs: [["contextmenu", "contextMenuContents"]], css: s =>
      `${ROOT} ${s("contextmenu", "contextMenuContents")}{${imp({ "background-color": C.gunmetal, "background-image": "none", "box-shadow": "none", outline: "none", border: "0",
        "border-radius": FLOAT, overflow: "hidden", "padding-top": "8px", "padding-bottom": "8px", filter: "none", "backdrop-filter": "none" })}}` +
      (s("contextmenu", "contextMenu") ? `${ROOT} ${s("contextmenu", "contextMenu")}{${imp({ "background-color": "transparent", "background-image": "none" })}}` : "") },
    { id: "context-header", needs: [["contextmenu", "BasicContextMenuHeader"]], css: s => {
      const headers = ["BasicContextMenuHeader", "MenuSectionHeader"].filter(key => s("contextmenu", key)).map(key => `${ROOT} ${s("contextmenu", key)}`);
      return `${headers.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: C.hint, "font-size": "13px", padding: "12px 22px 10px" })}}`;
    } },
    { id: "context-separator", needs: [["contextmenu", "ContextMenuSeparator"]], css: s =>
      `${ROOT} ${s("contextmenu", "ContextMenuSeparator")}{${imp({ "background-color": C.gunmetal, "background-image": "none", height: "1px", "min-height": "1px", margin: "6px 0", border: "0", opacity: "1" })}}` },
    { id: "context-items", needs: [["contextmenu", "contextMenuItem"]], css: s => {
      const item = `${ROOT} ${s("contextmenu", "contextMenuItem")}`;
      return `${item}{${imp({ display: "flex", "align-items": "center", "box-sizing": "border-box", "min-height": "48px", padding: "0 22px", "font-size": "16px",
          color: C.steel, "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-radius": "0", "text-shadow": "none", animation: "none" })}}` +
        `${item} svg{${imp({ flex: "0 0 auto", "margin-right": "12px", fill: "currentColor" })}}` +
        `${item}:is([disabled],[aria-disabled="true"])${s("contextmenu", "Disabled") ? `,${item}${s("contextmenu", "Disabled")}` : ""}{${imp({ color: C.hint })}}`;
    } },
    // Focused (and an open submenu's item): gunmetal with the Steam menu's crimson left bar. No glow.
    { id: "context-focus", needs: [["contextmenu", "contextMenuItem"], ["contextmenu", "Focused"]], css: s => {
      const item = `${ROOT} ${s("contextmenu", "contextMenuItem")}`;
      const open = s("contextmenu", "SubMenu") && s("contextmenu", "active") ? `,${item}${s("contextmenu", "SubMenu")}${s("contextmenu", "active")}` : "";
      // 3.4.10: every context menu's focused row is the power menu's (FOCUS_ROW_LIFTED: Steam lifts it to CORE_FOCUS.fill).
      return `${item}${s("contextmenu", "Focused")},${item}:is(.gpfocus,:focus-visible)${open}{${imp({ ...FOCUS_ROW_LIFTED, "border-radius": CONTROL })}}`;
    } },
    // Danger items (Steam marks them Destructive: Uninstall, Remove...): crimson text, focused or not.
    { id: "context-danger", needs: [["contextmenu", "contextMenuItem"], ["contextmenu", "Destructive"]], css: s =>
      `${ROOT} ${s("contextmenu", "contextMenuItem")}${s("contextmenu", "Destructive")}{${imp({ color: C.crimsonText })}}` },
    // 3.3.12: Steam's power menu in Core's look (TV photo: Steam's blue-grey panel). powerMenuPatch.ts trims it to Sleep,
    // Restart, Turn Off and Switch to Desktop Mode and leaves a marker in it ([data-core-power-menu]); the context menu
    // holding the marker is black with the Starfield (CORE_UI_HOSTS "power-menu"), a 1px gunmetal edge and the float
    // radius; its rows steel (no danger red here: every row is a power action), the focused one raised gunmetal with the
    // square crimson bar and white text.
    { id: "power-menu", needs: [["contextmenu", "contextMenuContents"], ["contextmenu", "contextMenuItem"]], css: s => {
      const panel = `${ROOT} ${s("contextmenu", "contextMenuContents")}${POWER_MENU_HAS}`;
      const item = `${panel} ${s("contextmenu", "contextMenuItem")}`;
      const danger = s("contextmenu", "Destructive") ? `,${item}${s("contextmenu", "Destructive")}` : "";
      const focused = s("contextmenu", "Focused") ? `,${item}${s("contextmenu", "Focused")}` : "";
      const headers = ["BasicContextMenuHeader", "MenuSectionHeader"].filter(key => s("contextmenu", key)).map(key => `${panel} ${s("contextmenu", key)}`);
      // 3.3.15 (Home review I7): the panel is as tall as its rows (Steam sized it for its own taller rows, which left
      // 48 px empty under Cancel); N6: every row steel, Destructive ones included, the focused one raised with the bar
      // (a menu row brightens instead of lifting: the panel clips).
      // 3.3.15 (TV photo of the power menu, Vonn's 3.3.12 decision): a floating Core panel: gunmetal, the float radius (it
      // floats), a gunmetal edge (never Steam's white), no Starfield; the "Power" title in Core's title style (white,
      // bold, left-aligned); each row a small steel icon before its name. Steam's Cancel, which the menu draws after the
      // items Core gives it, is not shown (B closes the menu): every row or separator after Core's marker, or after the
      // box holding Core's rows. Only what comes after Core's list is hidden, never a row of it.
      const separator = s("contextmenu", "ContextMenuSeparator");
      const rows = [s("contextmenu", "contextMenuItem"), separator].filter(Boolean).join(",");
      const marker = `[${CORE_POWER_MENU_ATTRIBUTE}]`;
      const afterOurs = rows ? [`${panel} ${marker} ~ :is(${rows})`, `${panel} ${marker} ~ :is(${rows}) *`, `${panel} :has(> ${marker}) ~ :is(${rows})`, `${panel} :has(> ${marker}) ~ *`] : [];
      // 3.4.8 (queue 58, design spec 1): tighter (Vonn: too much spacing): 6 px above and below the list, 40 px rows with
      // an 18 px inset, no separator gaps; black with the live Starfield (CORE_UI_HOSTS "power-menu"), gunmetal edge.
      // 3.4.19 (W9): the menu's Starfield now covers the screen (CORE_UI_HOSTS "power-menu", cover): what Steam draws
      // beside the menu in the same box (its "Power" title) is lifted over it.
      const contents = s("contextmenu", "contextMenuContents");
      return `${ROOT} :has(> ${contents}${POWER_MENU_HAS}) > :not(${contents}){${imp({ position: "relative", "z-index": "1" })}}` +
        `${panel}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", border: `1px solid ${C.gunmetal}`, outline: "none",
          "border-radius": FLOAT, overflow: "hidden", filter: "none", "backdrop-filter": "none", height: "auto", "min-height": "0", "padding-top": `${CORE_POWER_MENU_SPACING.padPx}px`, "padding-bottom": `${CORE_POWER_MENU_SPACING.padPx}px` })}}` +
        `${item}${danger}{${imp({ color: C.steel, "background-color": "transparent", "background-image": "none", "box-shadow": "none",
          "min-height": `${CORE_POWER_MENU_SPACING.rowPx}px`, padding: `0 ${CORE_POWER_MENU_SPACING.insetPx}px`, margin: "0" })}}` +
        (separator ? `${panel} ${separator}{${imp({ margin: "2px 0" })}}` : "") +
        // 3.4.10: the reference look of the focus standard (CORE_FOCUS; Steam lifts the written fill to CORE_FOCUS.fill).
        // 3.4.18 (V13, V15): through the shared navigation-list rule, with the lifted fill Steam brightens to the standard.
        navListFocusCss({ items: [item], extraFocused: focused ? [focused.slice(1)] : [], fill: CORE_FOCUS.liftedFill }) +
        `${panel} .core-power-icon{${imp({ flex: "0 0 18px", width: "18px", height: "18px", "margin-right": "12px", color: C.steel, stroke: "currentColor", fill: "none" })}}` +
        `${panel} .core-power-label{${imp({ color: "inherit" })}}` +
        (afterOurs.length ? `${afterOurs.join(",")}{${imp({ display: "none" })}}` : "") +
        (headers.length ? `${headers.join(",")}{${imp({ color: C.white, "font-size": "16px", "font-weight": "700", "text-align": "left", "justify-content": "flex-start", "text-transform": "none", "letter-spacing": "0", padding: `10px ${CORE_POWER_MENU_SPACING.insetPx}px 4px` })}}` : "");
    } },

    // ---- Phase 2: Home (the Home board: more art, less chrome, black with stars behind the shelves). ----
    { id: "home-page", needs: [["gamepadui", "BasicHome"]], css: s => {
      const home = `${ROOT} ${s("gamepadui", "BasicHome")}`;
      return `${home}{${imp({ "background-color": C.black, "background-image": "none", color: C.steel })}}` +
        // 3.3.15 (in-game I3, snapshot 001512): a game's overlay document (SP Overlay) has the same root; painted black
        // with the Starfield it hid the game behind Quick Access and the Steam menu. There it stays clear.
        `${home}:is(html[${CORE_OVERLAY_ATTRIBUTE}] *){${imp({ "background-color": "transparent", "background-image": "none" })}}` +
        (s("home", "TabbedContent") ? `${ROOT} ${s("home", "TabbedContent")}{${imp(CLEAR)}}` : "");
    } },
    // Home is first about the art (3.3.9, TV: "more inspiration from the Art Hero theme", with the user's Art Hero options:
    // Expanded Hero, Linear Gradient, carousel height 5, larger carousel font, font height -4, cover/center). The focused
    // game's hero fills Home (the recent section is one screen tall) at full brightness, with a short fade at the bottom
    // only; the carousel sits low over the art, the focused game's name in larger type above its capsule; Steam's
    // "Recent games" header and the green play triangle are hidden. The tabs and shelves are below the fold, on black
    // with stars (the home host). Measures: CORE_HOME_ART.
    { id: "home-hero", needs: [["recentgames", "RecentGamesBackgroundContainer"]], css: s => {
      const a = CORE_HOME_ART;
      const r = (key: string) => s("recentgames", key) ? `${ROOT} ${s("recentgames", key)}` : "";
      const k = (key: string) => s("carousel", key) ? `${ROOT} ${s("carousel", key)}` : "";
      const mask = `linear-gradient(180deg, #000000 ${a.fadeFrom}%, transparent 100%)`;
      const art = [r("RecentGamesBackgroundContainer"), r("RecentGamesBackgroundImages")].filter(Boolean);
      const headers = [r("RecentGamesHeader"), r("RecentGamesHeaderLabel")].filter(Boolean);
      const label = k("CarouselGameLabelWrapper");
      const shown = label ? [`${ROOT} .gpfocuswithin > ${s("carousel", "CarouselGameLabelWrapper")}`,
        ...(s("carousel", "ShowAsHovered") ? [`${label}${s("carousel", "ShowAsHovered")}`] : [])] : [];
      // 3.3.10 (TV photo: the Collector's shelf showed through the Favorites grid): screen one is exactly one screen and
      // its own stacking context; the art is exactly one screen tall (it was a minimum, so it could run on under the
      // next rows) and the carousel row is taken out of the flow (it was moved down 50vh relatively inside a 70vh box, so
      // it reached 120vh, over whatever came next). The rows after screen one start at 100vh, in their own space.
      return (s("home", "RecentSection") ? `${ROOT} ${s("home", "RecentSection")}{${imp({ position: "relative", height: `calc(100vh - var(--core-home-cut, ${CORE_HOME_SCREEN_CUT_PX}px))`, "min-height": `calc(100vh - var(--core-home-cut, ${CORE_HOME_SCREEN_CUT_PX}px))`, "max-height": `calc(100vh - var(--core-home-cut, ${CORE_HOME_SCREEN_CUT_PX}px))`,
          padding: "0", isolation: "isolate", "z-index": "0", overflow: "visible" })}}` : "") +
        `${art.join(",")}{${imp({ "-webkit-mask-image": mask, "mask-image": mask, height: "100vh", "min-height": "0", "max-height": "100vh", "z-index": "0" })}}` +
        (r("RecentGamesBackground") ? `${r("RecentGamesBackground")}{${imp({ position: "absolute", left: "0", width: "100vw", "min-width": "100vw", height: "100vh", "max-height": "none",
          opacity: "1", filter: "none", "border-radius": SQUARE })}}` : "") +
        (r("RecentGamesBackgroundImage") ? `${r("RecentGamesBackgroundImage")}{${imp({ "object-fit": "cover", "object-position": "center", opacity: "1", filter: "none" })}}` : "") +
        (headers.length ? `${headers.join(",")}{${imp({ display: "none" })}}` : "") +
        (r("RecentGamesContainer") ? `${r("RecentGamesContainer")}{${imp({ "margin-top": "-1vh", "padding-top": "0" })}}` : "") +
        (r("RecentGamesInnerContainer") ? `${r("RecentGamesInnerContainer")}{${imp({ position: "absolute", left: "0", right: "0", top: `${a.carouselTop}vh`, bottom: "auto",
          height: "auto", "max-height": `${100 - a.carouselTop}vh`, "z-index": "1" })}}` : "") +
        // 3.3.10 (the approved board): no game name and no status line on screen one, Steam's own included.
        (shown.length || label ? `${[...shown, ...(label ? [label] : [])].join(",")}{${imp({ display: "none" })}}` : "") +
        (k("Play") && s("carousel", "ActionIcon") ? `${k("Play")} ${s("carousel", "ActionIcon")}{${imp({ display: "none" })}}` : "");
    } },
    { id: "home-glow", needs: [["carousel", "CarouselCapsuleBackgroundGlow"]], css: s =>
      `${ROOT} ${s("carousel", "CarouselCapsuleBackgroundGlow")}{${imp({ opacity: "0" })}}` },

    // ---- Phase 2: the Library (the Library board: black grid, tabs like Quick Access, crimson focus ring). ----
    { id: "library-page", needs: [["library", "GamepadLibrary"]], css: s => {
      const library = `${ROOT} ${s("library", "GamepadLibrary")}`;
      return `${library}{${imp({ "background-color": C.black, "background-image": "none" })}}` +
        (s("library", "CollectionHeader") ? `${ROOT} ${s("library", "CollectionHeader")}{${imp({ color: C.steel, "font-size": "12px", "letter-spacing": "0.1em", "text-transform": "uppercase" })}}` : "");
    } },
    { id: "library-grid", needs: [["appgrid", "AppGridSectionLabel"]], css: s =>
      // 3.4.21 (Y0d, tour 3.4.20 10-library-all-games-6.json, the grid's first cell): Steam keeps a second copy of each
      // cover behind it as its glow, `filter: saturate(3) brightness(2) blur(50px)` (142 device px of blur at the TV's
      // scale), z-index -99. 3.3 made it transparent; it is now not drawn at all (no box, no filter, no second image).
      (s("appgrid", "LibraryImageBackgroundGlow") ? `${ROOT} ${s("appgrid", "LibraryImageBackgroundGlow")}{${imp({ opacity: "0", display: "none", filter: "none" })}}` : "") +
      `${ROOT} ${s("appgrid", "AppGridSectionLabel")}{${imp({ color: C.steel, "font-size": "12px", "letter-spacing": "0.1em", "text-transform": "uppercase" })}}` +
      (s("appgrid", "Rule") ? `${ROOT} ${s("appgrid", "Rule")}{${imp({ "background-color": C.gunmetal, "background-image": "none", "border-color": C.gunmetal })}}` : "") },
    // Focused capsule. 3.3.10 (TV photo: the ring sat offset from Fight Night's tile, in Steam's accent colour): no
    // ring at all, Core's or Steam's, on the Library or Home; Steam's own focus lift says which capsule has focus. No
    // glow (Steam's capsule glow is off in home-glow and library-grid). Home keeps the 3.3.8 overflow fix: capsules
    // drawn at CORE_HOME_CAPSULE_SCALE inside their slots, so Steam's focus growth stays inside the row and the screen.
    { id: "capsule-focus", needs: [["portrait", "LibraryItemBox"]], css: s => {
      const box = s("portrait", "LibraryItemBox");
      const libraryScopes = [s("library", "GamepadLibrary")].filter(Boolean);
      const homeScopes = [s("home", "TabbedContent"), s("recentgames", "RecentGamesContainer"), s("gamepadui", "BasicHome")].filter(Boolean);
      if (!libraryScopes.length && !homeScopes.length) return "";
      // Never a Library capsule (Steam may nest the Library inside BasicHome's tree).
      const notLibrary = libraryScopes.length ? `:not(${libraryScopes[0]} *)` : "";
      const home = homeScopes.map(scope => `${ROOT} ${scope} ${box}${notLibrary}`);
      const all = [...libraryScopes.map(scope => `${ROOT} ${scope} ${box}`), ...home];
      const focused = all.map(item => `${item}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`);
      const ring = { outline: "none", "outline-offset": "0", "box-shadow": "none", animation: "none", filter: "none" };
      // 3.3.15 (Library review LP1: a focused tile showed no focus at all): a Library tile lifts and draws the 4 px crimson
      // bar along its bottom edge, like Home's row; IMPROVE 1: every tile is one 2:3 box with the cover letterboxed in
      // black (Steam drew each cover at its own shape; covers that carry their own bars, like Scarface's, stay as drawn).
      // 3.4.8 (queue 44, Vonn: the bar mixed into the art): the rounded crimson ring around the cover instead (Core's
      // focusRingShadow, following the tile's radius), like Home's row; no bar.
      const lib = libraryScopes.map(scope => `${ROOT} ${scope} ${box}`);
      // 3.4.19 (W12): Search's covers take the same rule (the look only; Search keeps its own layout).
      const searchCovers = s("searchresults", "GamepadSearch") ? [`${ROOT} ${s("searchresults", "GamepadSearch")} ${box}`] : [];
      // 3.4.20 (X11: the Library's tiles take Favorites' hover exactly): a cover whose focus Steam puts on the Focusable
      // around it (3.4.3 E2: Library > Sega, the covers without portrait art) is a focused cover too, through a plain
      // descendant selector (no :has()), so it gets the same Kinetic Dock as every other cover, not 3.4.3's static line.
      const libWrapped = libraryScopes.map(scope => `${ROOT} ${scope} .Focusable:is(.gpfocus,:focus-visible):not(${box}) ${box}`);
      const libFocused = [...libWrapped, ...lib.map(item => `${item}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`)];
      return `${focused.join(",")}{${imp(ring)}}` +
        `${focused.flatMap(item => [`${item}::before`, `${item} *`]).join(",")}{${imp({ outline: "none", "box-shadow": "none" })}}` +
        (home.length ? `${home.map(item => `${item}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)::after`).join(",")}{${imp({ outline: "none", "box-shadow": "none" })}}` +
          `${home.join(",")}{${imp({ position: "relative" })}}` + tileMarkCss(home.map(item => `${item}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`)) : "") +
        (lib.length ? `${lib.join(",")}{${imp({ position: "relative", "aspect-ratio": "2 / 3", "background-color": C.black, overflow: "hidden", "border-radius": TILE, transition: "translate 120ms ease-out" })}}` +
          `${lib.map(item => `${item} img`).join(",")}{${imp({ "object-fit": "contain", "object-position": "center" })}}` +
          `${libFocused.join(",")}{${imp({ ...FOCUS_TILE, translate: "none" })}}` +
          // 3.4.16 (tour 3.4.15 T3: the focused first cover drawn larger than its neighbours): Steam's own focus growth
          // (a scale on the capsule or on the Focusable around it) is off too; every cover keeps its size, the short line
          // is the only marker.
          // The grid may place its cells with a transform, so the cell around a cover loses only its scale.
          // 3.4.19 (W12, Vonn's locked decision): the shared cover-focus rule, Kinetic Dock (coreFocus.ts coverFocusCss):
          // the lift, the sheen, the bar that scales in, the neighbour dim and the edge-aware origin. It writes the
          // cover's transform itself and clears Steam's scale and translate on it, so only one scale applies.
          `@media (prefers-reduced-motion: reduce){${lib.join(",")}{${imp({ transition: "none" })}}}` +
          // 3.4.20 (X10: the Library's heavy slowdown): no :has() over the Library's cells (`.Focusable:has(> box)` was
          // matched against every cell on every grid mutation). The focused Focusables in the Library (the cell and its
          // focus-within ancestors) lose only Steam's scale property; Core's own rules never use it there.
          `${libraryScopes.map(scope => `${ROOT} ${scope} .Focusable:is(.gpfocus,.gpfocuswithin)`).join(",")}{${imp({ scale: "none" })}}` +
          coverFocusCss([...lib, ...searchCovers], [...libFocused, ...searchCovers.map(item => `${item}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`)]) +
          libraryLineCss(lib) + libraryLine3423Css(lib) : "") +
        (home.length ? `${home.join(",")}{${imp({ scale: String(CORE_HOME_CAPSULE_SCALE), "transform-origin": "50% 50%", translate: "none" })}}` : "");
    } },
    // The Library's tab bar (the game page has its own rule since 3.3.9, game-screen-two). 3.3.4, from the TV photos: one marker
    // per tab and no more. Built by libraryTabCss (below), from the selector table.
    { id: "library-tabs", needs: [["library", "GamepadLibrary"]], targets: ["libraryTab"], css: (s, t) => {
      const lib = s("library", "GamepadLibrary");
      const page = s("tabbedpage", "GamepadTabbedPage");
      const scopes = [`${ROOT} ${lib}`, ...(page ? [`${ROOT} ${page}:has(${lib})`] : [])];
      return libraryTabCss({ scopes, tab: t("libraryTab"), selected: t("libraryTabSelected"), title: t("libraryTabTitle"),
        row: t("libraryTabRow"), count: s("tabbedpage", "TabCount") || undefined }) + tabRowExtrasCss(scopes, t) + libraryTabSwitchCss(scopes, s) +
        libraryTabRowCss(scopes, t) + library3422Css(scopes, s, t) + libraryBrandIconCss(scopes, t) + libraryTabTint3424Css(scopes, t);
    } },
    // Home's tab row (3.3.8, TV: Steam's pill still showed on Jarvis brief / Consoles / Club / On this day): the same
    // single marker as the Library, over a clear row so Home's stars show through it.
    // 3.3.10 (TV photo: Favorites / Consoles / Club sat over the grid): Steam pins the row (its wrapper is absolute at the
    // tabbed page's top), and with the row clear the tiles scrolled under it showed through. The row is now in the flow,
    // so the tab content starts below it and scrolls with it; no fill is added.
    { id: "home-tabs", needs: [], targets: ["homeTabPage", "libraryTab"], css: (s, t) => {
      const scopes = t("homeTabPage").map(sel => `${ROOT} ${sel}`);
      const wrapper = s("tabbedpage", "TabHeaderRowWrapper");
      return libraryTabCss({ scopes, tab: t("libraryTab"), selected: t("libraryTabSelected"), title: t("libraryTabTitle"), row: t("libraryTabRow"), rowFill: "transparent" }) +
        (wrapper ? `${scopes.map(scope => `${scope} ${wrapper}`).join(",")}{${imp({ position: "relative", top: "auto", bottom: "auto", "z-index": "1" })}}` : "") +
        // 3.4.5 (approved): Favorites, Achievements, Recents and Club: whatever scrolls up under the L1/R1 row fades out
        // in a black band below it (masked, as the Library's row) instead of being cut hard at the row's edge.
        homeTabFadeCss(scopes, wrapper || s("tabbedpage", "TabRow")) +
        homeTabsHiddenCss(scopes, wrapper || s("tabbedpage", "TabRow")) +
        tabRowExtrasCss(scopes, t);
    } },
    // 3.3.10: Home's tabbed page is its own layer above the hero's art, in the flow: nothing is drawn over or under it.
    // (The Collector's family shelf, which also needed this, left Home in Collector win.36.)
    { id: "home-layers", needs: [["gamepadui", "BasicHome"]], targets: ["homeTabPage"], css: (s, t) => {
      const rows = t("homeTabPage").filter(sel => !sel.startsWith(s("gamepadui", "BasicHome"))).map(sel => `${ROOT} ${sel}`);
      // 3.3.15 (Home review P2, I6): Home's screen two is at least a screen tall, so the page can scroll until screen two
      // starts at the top. Favorites with two rows was shorter: Steam stopped the scroll early, the bottom of screen one's
      // row stayed under the top bar and the page could rest mid-way.
      return rows.length ? `${rows.join(",")}{${imp({ position: "relative", "z-index": "1", "background-color": "transparent", "background-image": "none" })}}` +
        `${rows.join(",")}{${imp({ "min-height": "100vh" })}}` : "";
    } },
    // 3.3.10 (the approved board): while Core's Home pages are on screen (screen one carries data-core-home-one), the top
    // bar's clock goes back to the right (the left belongs to L1 HOME CONSOLES R1) and the search field leaves the bar.
    // (Families appear nowhere on Home: The Collector's family shelf left Home in Collector win.36.)
    { id: "home-pages", needs: [["header", "Header"]], css: s => {
      const home = `${ROOT} body:has([data-core-home-one])`;
      const header = `${home} ${s("header", "Header")}`;
      // 3.3.15 (decision, Library review L10): the search field is the same on every page, Home included (it was hidden
      // here); only the clock's order stays Home's.
      return `${header} [data-playhub-clock-left]{${imp({ order: "0" })}}`;
    } },
    // ---- 3.3.9: Steam's game page as the clean game view (CORE-UI.md, "The game view"), matching The Collector's ROM
    // page. Screen one: the art fills the view above the footer (cover, 60% brightness, Steam's top gradient cleared),
    // the logo locked bottom-left at most 120px, an 80px transparent play bar. Measures: CORE_GAME_VIEW.
    { id: "game-hero", needs: [["appheader", "TopCapsule"], ["appheader", "ImgSrc"]], css: s => {
      const g = CORE_GAME_VIEW, screen = `calc(100vh - ${g.playbar + g.footer}px)`;
      const backdrop = s("appheader", "ImgBlurBackdrop") ? `${ROOT} ${s("appheader", "ImgBlurBackdrop")}`
        : s("appheader", "HeaderBackgroundImage") ? `${ROOT} ${s("appheader", "HeaderBackgroundImage")} > img${s("appheader", "ImgSrc")} ~ img${s("appheader", "ImgSrc")}` : "";
      const cap = `${ROOT} ${s("appheader", "TopCapsule")}`;
      const state = (key: string) => s("appheader", key) ? `${cap}${s("appheader", key)}` : "";
      const full = ["FullscreenEnterActive", "FullscreenEnterDone", "FullscreenExitStart"].map(state).filter(Boolean);
      const back = ["FullscreenExitActive", "FullscreenExitDone"].map(state).filter(Boolean);
      // Steam's fullscreen enter (Play pressed): Clean Gameview's fix as a transition from screen one's height to the
      // full screen and back, so the art grows instead of jumping (transitions out-rank !important in the cascade).
      return `${cap}{${imp({ height: screen, transition: `height ${g.enterMs}ms ease-out` })}}` +
        (full.length ? `${full.join(",")}{${imp({ height: "100vh" })}}` : "") +
        (back.length ? `${back.join(",")}{${imp({ height: screen })}}` : "") +
        (s("appheader", "HeaderBackgroundImage") ? `${ROOT} ${s("appheader", "HeaderBackgroundImage")}{${imp({ height: "100vh" })}}` : "") +
        `${ROOT} ${s("appheader", "ImgSrc")}{${imp({ "object-fit": "cover", "object-position": "center", filter: `brightness(${g.brightness})` })}}` +
        // 3.3.15 (game pages photos, the "white hue"): Steam's backdrop for screen two is a second copy of the art
        // (ImgBlurBackdrop: twice the size, mirrored, 20% opacity, blurred by Steam's own filter, which the brightness
        // above replaced) spread over the whole of screen two once the page scrolls, over the sections: their gunmetal read
        // light blue-grey and the empty page showed the art's blobs, on Steam's and The Collector's pages alike. It is
        // not drawn: screen two is black with Core's Starfield (CORE_GAME_VIEW_STYLE.backdrop). Without the class key,
        // the same image is the header's second ImgSrc image after the first.
        (backdrop ? `${backdrop}{${imp({ display: "none", opacity: "0" })}}` : "") +
        (s("appheader", "TopGradient") ? `${ROOT} ${s("appheader", "TopGradient")}{${imp({ "background-color": "transparent", "background-image": "none", background: "transparent" })}}` : "") +
        (s("appheader", "BoxSizer") ? `${ROOT} ${s("appheader", "BoxSizer")}{${imp({ top: `calc(100vh - ${g.logo}px * 1.3 - ${g.playbar + g.footer}px)`, "max-height": `${g.logo}px`, "z-index": "2" })}}` +
          // 3.3.15 (game pages review G18): the logo starts at the page's left margin (CORE_GAME_VIEW.logoLeftPx, where
          // the tabs and sections start), on Steam's page as on The Collector's; Steam centred it in its box (x 262).
          `${ROOT} ${s("appheader", "BoxSizer")}{${imp({ left: `${g.logoLeftPx - g.headerInsetPx}px`, right: "auto", "margin-left": "0" })}}` +
          `${ROOT} ${s("appheader", "BoxSizer")} img{${imp({ left: "0", right: "auto", "margin-left": "0", "object-position": "left bottom" })}}` : "") +
        heroFallbackCss(cap, `${ROOT} ${s("appheader", "ImgSrc")}`) +
        `@media (prefers-reduced-motion: reduce){${cap}{${imp({ transition: "none" })}}}`;
    } },
    { id: "game-playbar", needs: [["appdetails", "PlaySection"]], css: s => {
      const g = CORE_GAME_VIEW;
      const bar = `${ROOT} ${s("appdetails", "PlaySection")}`;
      const play = s("appdetails", "AppActionButton") ? `${ROOT} ${s("appdetails", "AppActionButton")}` : "";
      const buttons = s("appdetails", "AppButtons") ? `${ROOT} ${s("appdetails", "AppButtons")}` : "";
      const square = buttons ? [`${buttons} > *`, `${buttons} .DialogButton`] : [];
      return `${bar}{${imp({ height: `${g.playbar + g.footer}px`, "min-height": `${g.playbar + g.footer}px`, "padding-bottom": `${g.footer}px`, "box-sizing": "border-box",
          "background-color": "transparent", "background-image": "none", "backdrop-filter": "none", "box-shadow": "none", color: C.steel })}}` +
        (s("appdetails", "AppDetailsRoot") ? `${ROOT} ${s("appdetails", "AppDetailsRoot")}{${imp({ "background-color": "transparent", "background-image": "none", "backdrop-filter": "none" })}}` : "") +
        (play ? `${play}{${imp({ ...PRIMARY_REST, "border-radius": CONTROL })}}` +
          `${play} *{${imp({ color: C.white })}}` +
          `${play}:is(.gpfocus,:focus-visible,:focus){${imp(FOCUS_PRIMARY)}}` : "") +
        (square.length ? `${square.join(",")}{${imp({ "min-width": `${g.button}px`, height: `${g.button}px`, ...PLAIN_ICON })}}` +
          `${square.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(ICON_FOCUS)}}` : "");
    } },
    // The cloud as a button (Clean Gameview's "cloud as a button"): the status text hidden, its holder a 48px square.
    { id: "game-cloud", needs: [["playsection", "CloudStatusLabel"]], css: s => {
      const label = s("playsection", "CloudStatusLabel");
      const holder = `${ROOT} :has(> ${label})`;
      return `${ROOT} ${label}{${imp({ display: "none" })}}` +
        `${holder}{${imp({ width: `${CORE_GAME_VIEW.button}px`, height: `${CORE_GAME_VIEW.button}px`, "box-sizing": "border-box", display: "flex", "align-items": "center",
          "justify-content": "center", ...PLAIN_ICON })}}` +
        `${holder}::before,${holder}::after{${imp({ "background-color": "transparent", "background-image": "none" })}}` +
        `${holder}:is(.gpfocus,:focus-visible){${imp(ICON_FOCUS)}}`;
    } },
    // Screen two: Steam's sections and tabs over black and the Starfield ("game-page" host, stars only below the play
    // bar). The container itself stays clear, so the art behind the play bar is never covered.
    { id: "game-screen-two", needs: [["appdetails", "AppDetailsContainer"]], targets: ["libraryTab"], css: (s, t) => {
      const box = `${ROOT} ${s("appdetails", "AppDetailsContainer")}`;
      // 3.3.15 (game pages photos, item 5): Steam's white L1 / R1 pills at the page's corners are hidden and Core's
      // outlined L1 / R1 keys sit beside the tab names, as on Home and the Library (tabRowExtrasCss).
      return `${box}{${imp({ "background-color": "transparent", "background-image": "none" })}}` +
        libraryTabCss({ scopes: [box], tab: t("libraryTab"), selected: t("libraryTabSelected"), title: t("libraryTabTitle"), row: t("libraryTabRow"), rowFill: "transparent" }) +
        // 3.4.19 (W10, the rule: L1 / R1 on every tab row, except Home's bottom bar, which shows them only while the focus
        // is on it): a game page's keys always show (3.4.18 showed them only with the focus in the tabs, so Activity,
        // reached from the hero, had none).
        // 3.4.19 (W19, the owner's decision, superseding W10 for game pages): no L1 / R1 keys on a game page's tab row,
        // Steam's or a ROM's (L1 / R1 still switch tabs).
        tabRowExtrasCss([box], t) +
        // 3.4.19 (W19, superseding W8's scroll-away row): the row is sticky under the top bar (which a game page always
        // shows) at the place it rests on screen two (GAME_VIEW_TOP_INSET), on an opaque black backing that also covers
        // the band above it, so scrolled Activity and Community content never shows behind the tab names or the clock.
        `${t("libraryTabRow").map(row => `${box} ${row}`).join(",")}{${imp(GAME_TAB_ROW_BACKING)}}`;
    } },
    { id: "game-sections", needs: [["appsection", "AppDetailsSectionContainer"]], css: s => {
      const cards = ["AppDetailsSectionContainer", "RightColumnSection"].filter(key => s("appsection", key)).map(key => `${ROOT} ${s("appsection", key)}`);
      // 3.3.15 (game pages review G13): square, and focus raised with the crimson bar (was a 2 px crimson outline ring).
      // 3.4.15 (item 18, Vonn's decision: option B): no large gunmetal boxes. A section is no box at all: its items sit on
      // the Starfield under the section's heading (small grey caps), and a section never takes focus styling (gpfocuswithin
      // put the crimson bar down the whole Activity feed while an entry inside it had the focus). A section that is itself
      // the focus target and holds nothing focusable is an item: the standard's row.
      return `${cards.join(",")}{${imp({ ...NO_BOX, color: C.steel })}}` +
        `${cards.map(sel => `${sel}:is(.gpfocus,.gpfocuswithin,:focus-visible,:focus-within)`).join(",")}{${imp(NO_BOX)}}` +
        `${cards.map(sel => `${sel}:is(.gpfocus,:focus-visible):not(:has(.Focusable))`).join(",")}{${imp(FOCUS_ROW)}}`;
    } },

    // ---- 3.3.11: the game view, one look for Steam's page and The Collector's ROM page (CORE-UI.md, "The game view
    // in 3.3.11"). The Collector draws its play bar with Steam's own classes (ActionRow, ActionButtonAndStatusPanel,
    // AppButtons, StatusAndStats, GameStatsSection), so one set of rules styles both; its own parts are reached by its
    // fixed classes (.romm-game-view, .romm-tab, .romm-core-card).
    // Screen two: Steam's tinted panels clear. Glassy (the light blue under the description and behind Steam's tabs),
    // the overview panel and the scroll container are transparent on both pages; Steam's own page is black under them
    // (The Collector already paints its page), the Starfield showing where the game-page host is live.
    { id: "game-view-clear", needs: [["appview", "InnerContainer"]], css: s => {
      const v = (key: string) => s("appview", key) ? `${ROOT} ${s("appview", key)}` : "";
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const clear = [v("Glassy"), v("AppDetailsOverviewPanel"), v("ScrollContainer"), v("PlayBar"), d("AppDetailsContent"), d("AppDetailSectionList")].filter(Boolean);
      const box = s("appdetails", "AppDetailsContainer");
      const tabbed = box ? ["GamepadTabbedPage", "TabContents", "TabContentsScroll", "ContentTransition"].filter(key => s("tabbedpage", key))
        .map(key => `${ROOT} ${box} ${s("tabbedpage", key)}`) : [];
      const all = [...clear, ...tabbed];
      return (all.length ? `${all.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "backdrop-filter": "none", "box-shadow": "none" })}}` : "") +
        `${v("InnerContainer")}:not(:has(.romm-game-view)){${imp({ "background-color": C.black, "background-image": "none" })}}`;
    } },
    // Screen two's cards on Steam's page: gunmetal, the crimson focus bar (the sections' own cards are in game-sections).
    { id: "game-info-cards", needs: [["appdetails", "GameInfoContainer"]], css: s => {
      const cards = ["GameInfoContainer", "GameInfoQuickLinks", "GameInfoCollections"].filter(key => s("appdetails", key)).map(key => `${ROOT} ${s("appdetails", key)}`);
      return `${cards.join(",")}{${imp({ ...NO_BOX, color: C.steel })}}`;
    } },
    // 3.3.15 (game pages review G8, G14, G15): the marks coreUi.ts leaves on a Steam game page's sections (coreUiDom.ts,
    // markGamePalette) in Core's palette: Steam's blue fill crimson, its grey panels gunmetal, a thin track raised, no
    // gradient, shadow or corner, blue text steel, Steam's greys hint grey. Focused panels raised with the crimson bar.
    { id: "game-palette", needs: [], css: s => {
      // 3.4.18 (V14): a toggle's parts never take the palette's marks (a square radius, a fill), even ones marked before.
      const toggleParts = (["gamepaddialog", "toggle"] as CoreUiMapName[]).flatMap(map => ["Toggle", "ToggleRail", "ToggleSwitch"].map(key => s(map, key))).filter(Boolean);
      const notToggle = toggleParts.length ? `:not(:is(${toggleParts.join(",")}))` : "";
      const at = (attribute: string, value?: string) => `${ROOT} [${attribute}${value ? `="${value}"` : ""}]`;
      // 3.3.15 (items 2 to 4 of the game pages photos): Steam's buttons (Game Info's row, Manage my media, View all my
      // reviews) and the floating "Scroll to top" pill raised and square with steel text; focused, the brighter raised
      // fill and a 3 px crimson bar along the bottom, never a ring. A panel shows focus only for itself (.gpfocus), so
      // nested panels draw one bar, not one each. Any other element Core read that takes the focus (a row, a link) loses
      // Steam's ring and border colour for the crimson bar. Steel SVG icons are painted steel through their parts.
      const focus = ":is(.gpfocus,:focus-visible)";
      // 3.4.19 (W5, W8: the open tab on Community and Mods wore a grey pill plate and a second line): a tab the palette
      // reader marked is never given a focus look here; a tab row's only marker is libraryTabCss's.
      const tabSel = s("tabbedpage", "Tab");
      // 3.4.23 (AC9, Vonn's photo 66e26d30: two crimson lines under the focused Notifications and Awesome Mix rail icons):
      // Quick Access's rail tab (quickaccess Tab, _1S76C3gQf4oOTbLdTMVH0m in the 3.4.22 snapshot, read by the palette as
      // compact) drew this rule's short line on its own box while qam-tabs drew the plate and line on its inset ::before:
      // one line inside the plate and a second at the tab's bottom edge. A rail tab is never given a focus look here.
      const qamTabSel = s("quickaccess", "Tab");
      const notTab = [tabSel, qamTabSel].filter(Boolean).map(sel => `:not(${sel}):not(${sel} *)`).join("");
      const accentButton = `${at(CORE_PAL_ATTRIBUTE, "accent")}:is(.DialogButton,button,[role="button"])`;
      return `${at(CORE_PAL_ATTRIBUTE, "accent")}{${imp({ "background-color": C.crimson, "background-image": "none" })}}` +
        // 3.4.16 (G2): an accent that is a button (Steam's blue primary buttons) is a primary button: gunmetal at rest,
        // crimson with the short white line only while focused.
        `${accentButton}{${imp({ ...PRIMARY_REST, "border-radius": CONTROL })}}${accentButton} *{${imp({ color: C.white })}}` +
        `${accentButton}${focus}{${imp(FOCUS_PRIMARY)}}` +
        // 3.4.15 (item 18, option B): a panel Core read (Steam's grey boxes on game pages and plugin pages) is no box: its
        // items sit on the Starfield. A small field inside keeps a subtle translucent fill (FIELD_FILL).
        `${at(CORE_PAL_ATTRIBUTE, "panel")}{${imp({ "background-color": "transparent", "background-image": "none", border: "0", "box-shadow": "none" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "panel")} :is(input:not([type="checkbox"]):not([type="range"]):not([type="radio"]),textarea,.DialogInput){${imp({ "background-color": FIELD_FILL, "background-image": "none" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "track")}{${imp({ "background-color": C.raised, "background-image": "none" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "button")}{${imp({ "background-color": C.raised, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0", outline: "none", filter: "none" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "button")} *{${imp({ color: C.steel })}}` +
        // 3.4.15 (items 22-25): a read element's focus follows its shape: a wide row the left bar in its gutter, a compact
        // one (CORE_SHAPE "compact": an icon button, a small button, a tab) the short line underneath.
        `${at(CORE_PAL_ATTRIBUTE, "panel")}${focus}${notTab}:not(:has(.Focusable)){${imp({ ...FOCUS_ROW, "border-color": "transparent" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "panel")}[${CORE_SHAPE_ATTR}="compact"]${focus}${notTab}:not(:has(.Focusable)){${imp({ ...FOCUS_UNDER, "border-color": "transparent" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "button")}${focus}${notTab}{${imp({ ...FOCUS_UNDER, "border-color": "transparent" })}}` +
        `${at(CORE_PAL_ATTRIBUTE, "button")}${focus}${notTab} *{${imp({ color: C.white })}}` +
        `${at(CORE_FLAT_ATTR)}${notToggle}{${imp({ "background-image": "none", "box-shadow": "none", "border-radius": PANEL })}}` +
        `${ROOT} [${PALETTE_SEEN_ATTR}]:not([${CORE_PAL_ATTRIBUTE}])${focus}${notTab}:not(:has(.Focusable)){${imp({ ...FOCUS_ROW, "border-color": "transparent" })}}` +
        `${ROOT} [${PALETTE_SEEN_ATTR}][${CORE_SHAPE_ATTR}="compact"]:not([${CORE_PAL_ATTRIBUTE}])${focus}${notTab}:not(:has(.Focusable)){${imp({ ...FOCUS_UNDER, "border-color": "transparent" })}}` +
        `${ROOT} [${PALETTE_SEEN_ATTR}]${focus}::before,${ROOT} [${PALETTE_SEEN_ATTR}]${focus}::after{${imp({ outline: "none", "box-shadow": "none", "border-color": "transparent" })}}` +
        `${at(CORE_INK_ATTR, "steel")}{${imp({ color: C.steel })}}${at(CORE_INK_ATTR, "hint")}{${imp({ color: C.hint })}}` +
        `${ROOT} svg[${CORE_INK_ATTR}="steel"],${ROOT} svg[${CORE_INK_ATTR}="steel"] *{${imp({ fill: C.steel, color: C.steel })}}` +
        // 3.3.15 (QAM review Q1, Q9): Steam's blue or light rules gunmetal; Decky's "Unsupported Installation!" row not shown.
        `${ROOT} [data-core-rule]{${imp({ "border-color": C.gunmetal })}}` +
        // 3.4.18 (V5): a box outline (a border on all four sides of a wide element) is not drawn; its width stays, so
        // nothing moves.
        `${ROOT} [data-core-rule="box"]{${imp({ "border-color": "transparent" })}}` +
        `${ROOT} [data-core-hidden]{${imp({ display: "none" })}}`;
    } },
    // Screen one, both pages: Play / Install crimson with white text, square, one size; the stats right after it in one
    // row style (hint label over a steel value); the icon buttons square black right after the stats, never pushed to
    // the far right.
    { id: "game-actions", needs: [["appdetails", "ActionRow"]], css: s => {
      const g = CORE_GAME_VIEW;
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const p = (key: string) => s("playsection", key) ? `${ROOT} ${s("playsection", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const row = d("ActionRow"), panel = d("ActionButtonAndStatusPanel"), buttons = d("AppButtons");
      // 3.3.14 (TV: Play's focus did not look like Core's): the container (PlayButtonContainer) is only a holder,
      // clear and unpadded; the button inside it is the crimson part and lifts on focus. 3.3.13 painted both, so the
      // focused button lifted inside a crimson frame 24 px wider than itself.
      const holder = [a("PlayButtonContainer")].filter(Boolean);
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        // 3.4.17 (tour 3.4.16 U5, U9: Install a crimson gradient on Steam's page and on The Collector's): Install is not
        // always Steam's PlayButton (an uninstalled game's button sits in the container on its own), and The Collector's
        // Install is .romm-native-install: every primary in the holder is flat, gunmetal at rest, crimson only focused.
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : []),
        `${ROOT} .romm-game-view :is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)`].filter(Boolean);
      const green = s("actionbutton", "Green") ? play.map(sel => `${sel}${s("actionbutton", "Green")}`) : [];
      const stats = [p("StatusAndStats"), p("GameStatsSection")].filter(Boolean);
      const label = [p("PlayBarDetailLabel"), p("PlayBarLabel")].filter(Boolean);
      const icons = [buttons ? `${buttons} > *` : "", buttons ? `${buttons} .DialogButton` : "", p("MenuButton"), p("GameInfoButton"), p("FavoriteButton"), p("ControllerConfigButton"),
        `${ROOT} .romm-game-view .romm-core-playbar .romm-native-menu-btn`, `${ROOT} .core-favorite-btn.core-favorite-btn`].filter(Boolean);
      const side = [buttons, p("RightControls"), p("AppButtonsContainer")].filter(Boolean);
      return `${row}{${imp({ display: "flex", "align-items": "center", "justify-content": "flex-start", gap: `${CORE_PLAYBAR.barGapPx}px`, width: "100%", "box-sizing": "border-box" })}}` +
        `${row} > *{${imp({ "flex-grow": "0" })}}` +
        (holder.length ? `${holder.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", padding: "0", "min-width": "0", width: "auto",
          "max-width": "none", outline: "none", filter: "none", transform: "none", "border-radius": SQUARE })}}` : "") +
        `${[...play, ...green].join(",")}{${imp({ ...PRIMARY_REST, "border-radius": CONTROL, height: `${g.button}px`, "min-height": `${g.button}px`, "min-width": CORE_PLAY_MIN_WIDTH, width: "auto", "max-width": `${CORE_PLAYBAR.playMaxPx}px`,
          "padding-left": `${CORE_PLAYBAR.playPadPx}px`, "padding-right": `${CORE_PLAYBAR.playPadPx}px`, flex: "0 0 auto", "font-size": "18px", "font-weight": "600",
          transition: "transform 120ms ease-out" })}}` +
        `${play.map(sel => `${sel} *`).join(",")}{${imp({ color: C.white })}}` +
        // 3.4.5 (TV: Play looked magenta-pink): Steam lays its own gradient, glow and hover tint over the button (its
        // pseudo-elements, its children, a filter or opacity on hover/focus). All gone: Play is exactly Core crimson in
        // every state; focus is Core's lift plus the white 3 px bar along its bottom edge.
        `${play.map(sel => `${sel}::before,${sel}::after`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", opacity: "0" })}}` +
        `${play.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none", "-webkit-mask-image": "none", "mask-image": "none" })}}` +
        // 3.4.17 (U5, U9): no gradient from the button itself or its holder either (a mask, a filter, the holder's layers).
        `${[...play, ...green].join(",")}{${imp({ "-webkit-mask-image": "none", "mask-image": "none", filter: "none", "text-shadow": "none" })}}` +
        (holder.length ? `${holder.map(sel => `${sel}::before,${sel}::after`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", opacity: "0" })}}` : "") +
        // 3.4.16 (G2): gunmetal at rest and under Big Picture's parked pointer (:hover), crimson only with focus.
        `${[...play, ...green].map(sel => `${sel}:is(:hover,:active)`).join(",")}{${imp({ "background-color": PRIMARY_REST["background-color"], "background-image": "none", filter: "none", opacity: "1", "mix-blend-mode": "normal" })}}` +
        `${[...play, ...green].map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`).join(",")}{${imp({ "background-color": C.crimson, "background-image": "none", filter: "none", opacity: "1", "mix-blend-mode": "normal" })}}` +
        // 3.4.10: Play focused is FOCUS_PRIMARY (crimson fill, the white line underneath), no lift and no ring.
        `${play.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`).join(",")}{${imp(FOCUS_PRIMARY)}}` +
        // 3.3.14 (TV: "the text looks bad"): Steam's own typography in the stats (its sizes, weights, letter-spacing,
        // capitals and line height), Core's colours only: the values steel, the labels hint grey. 3.3.13 set 14 px hint
        // grey, no capitals and no letter-spacing on every element inside them and put a "·" inside each stat block
        // (GameStatsSection sits inside StatusAndStats), which flattened Steam's label over value into one grey line.
        (stats.length ? `${stats.join(",")}{${imp({ display: "flex", "align-items": "center", gap: `${CORE_PLAYBAR.statsGapPx}px`, flex: "0 1 auto", "min-width": "0", "background-color": "transparent", "background-image": "none", color: C.steel })}}` +
          `${stats.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", "border-radius": SQUARE })}}` : "") +
        (label.length ? `${label.join(",")}{${imp({ color: C.hint })}}` : "") +
        (side.length ? `${side.join(",")}{${imp({ "margin-left": "auto", flex: "0 0 auto", display: "flex", gap: `${CORE_PLAYBAR.iconGapPx}px`, "justify-content": "flex-end" })}}` : "") +
        // 3.3.12 (second pass, board_game_steam / board_game_rom): plain transparent icons, no black box behind the cloud,
        // the controller or the cog; focus gives the gunmetal fill and the lift.
        `${icons.join(",")}{${imp({ width: `${g.button}px`, "min-width": `${g.button}px`, height: `${g.button}px`, padding: "0", ...PLAIN_ICON })}}` +
        `${icons.map(sel => `${sel} svg`).join(",")}{${imp({ width: `${CORE_PLAYBAR.glyphPx}px`, height: `${CORE_PLAYBAR.glyphPx}px`, color: "inherit" })}}` +
        `${icons.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(ICON_FOCUS)}}` +
        `${ROOT} .core-favorite-btn.core-favorite-btn[data-core-favorite="on"]{${imp({ color: C.crimsonText })}}`;
    } },
    // The logo locked bottom-left on both pages, and still art only (no header video).
    { id: "game-still-art", needs: [["appheader", "TopCapsule"]], css: s => {
      const h = (key: string) => s("appheader", key) ? `${ROOT} ${s("appheader", key)}` : "";
      return `${h("TopCapsule")} video{${imp({ display: "none" })}}` +
        (h("BoxSizer") ? `${h("BoxSizer")}{${imp({ left: "2.8vw", right: "auto", transform: "none" })}}` : "") +
        (h("TitleLogo") ? `${h("TitleLogo")}{${imp({ "object-position": "left bottom" })}}` : "");
    } },
    // ---- 3.4.8: the game pages from Vonn's TV review of 3.4.7 and the 3.4.7 tour (queue 25, 26, 45 to 50). ----
    { id: "game-page-348", needs: [["appdetails", "ActionRow"]], css: s => {
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const p = (key: string) => s("playsection", key) ? `${ROOT} ${s("playsection", key)}` : "";
      const row = d("ActionRow"), panel = d("ActionButtonAndStatusPanel"), buttons = d("AppButtons");
      const stats = [p("StatusAndStats"), p("GameStatsSection")].filter(Boolean);
      const rom = `${ROOT} .romm-game-view`;
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        `${rom} :is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)`].filter(Boolean);
      // Everything around Play and the icons lets their lift and ring show (49: The Collector's Play was clipped at the
      // top on hover; 46: the controller icons were cut off at the bottom).
      const holders = [row, panel, a("PlayButtonContainer"), buttons, p("RightControls"), p("AppButtonsContainer"), d("PlaySection"), `${rom} .romm-core-playbar`].filter(Boolean);
      const icons = [buttons ? `${buttons} > *` : "", buttons ? `${buttons} .DialogButton` : "", p("MenuButton"), p("GameInfoButton"), p("FavoriteButton"), p("ControllerConfigButton"),
        `${rom} .romm-core-playbar .romm-native-menu-btn`].filter(Boolean);
      const sections = ["AppDetailsSectionContainer", "RightColumnSection"].filter(key => s("appsection", key)).map(key => `${ROOT} ${s("appsection", key)}`);
      const infoCards = ["GameInfoContainer", "GameInfoQuickLinks", "GameInfoCollections"].map(d).filter(Boolean);
      const cards = [...sections, ...infoCards];
      const onGame = `:is(html[data-core-page="game"] *)`;
      const scrim = CORE_PLAY_SCRIM;
      return `${holders.join(",")}{${imp({ overflow: "visible" })}}` +
        `${row}{${imp({ position: "relative", isolation: "isolate", "padding-top": `${CORE_FOCUS_RING.offsetPx + CORE_FOCUS_RING.widthPx + 2}px` })}}` +
        // 25: a soft dark band behind Play and the stats so they read over bright art, on both pages: a black layer
        // masked from solid to clear and turned over (the one allowed mask), rising from the row's bottom.
        // 3.4.15 (items 9, 30, TV photo of a ROM page: the art unshaded at the screen's edges and its bottom strip): the band
        // is full-bleed: it reaches past both screen edges (the viewport clips it) and below the footer to the screen's bottom.
        `${row}::before{${imp({ content: '""', display: "block", position: "absolute", left: "-100vw", right: "-100vw", bottom: `-${CORE_GAME_VIEW.footer + SCRIM_BLEED_PX}px`,
          height: `calc(100% + ${CORE_GAME_VIEW.footer + SCRIM_BLEED_PX + scrim.risePx}px)`, "background-color": C.black, "background-image": "none", opacity: String(scrim.opacity), transform: "rotate(180deg)",
          "-webkit-mask-image": `linear-gradient(180deg, #000000 ${scrim.solidPct}%, transparent 100%)`, "mask-image": `linear-gradient(180deg, #000000 ${scrim.solidPct}%, transparent 100%)`,
          "z-index": "-1", "pointer-events": "none" })}}` +
        // 45: Play / Install in Core's look: the control radius, a confident label, an icon gap; focus is the lift and a
        // platinum ring that follows the corner (crimson on crimson would not show), never Steam's glow.
        `${play.join(",")}{${imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", gap: "10px", "letter-spacing": "0.02em", "font-weight": "700", "border-radius": CONTROL })}}` +
        `${play.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(FOCUS_PRIMARY)}}` +
        `${play.map(sel => `${sel} svg`).join(",")}{${imp({ flex: "none", width: "22px", height: "22px" })}}` +
        // 3.4.10 (queue 8, tour 17 / 23 capture): the label is Steam's own element with its own 16 px / 500 (the button's
        // 18 px / 700 never reached it) and Install's glyph sat at Steam's 50% opacity, so Play read thin and Install
        // looked disabled. The label takes the button's type; the glyph is whole.
        `${play.map(sel => `${sel} :not(svg,svg *)`).join(",")}{${imp({ "font-size": "inherit", "font-weight": "inherit", "letter-spacing": "inherit", "line-height": "1.2" })}}` +
        `${play.map(sel => `${sel} svg`).join(",")},${play.map(sel => `${sel} svg *`).join(",")}{${imp({ opacity: "1" })}}` +
        // 3.4.15 (item 4, TV photo: the icon at the far left, the label off-centre, a wide gap between): Steam's parts inside
        // the button stretch (a label that grows, an icon cell of its own width). Every part takes its own size, so the icon
        // and the label are one group centred in the button, 12 px apart, with room on both sides; the focus line is the
        // short white one (FOCUS_PRIMARY), and the row keeps clear of the footer.
        `${play.join(",")}{${imp({ "justify-content": "center", gap: "12px", "text-align": "center", "padding-left": `${CORE_PLAY_PAD_PX}px`, "padding-right": `${CORE_PLAY_PAD_PX}px` })}}` +
        `${play.map(sel => `${sel} > *`).join(",")},${play.map(sel => `${sel} > * > *`).join(",")}{${imp({ flex: "0 0 auto", width: "auto", "min-width": "0", "max-width": "none", margin: "0",
          position: "static", "justify-content": "center", "text-align": "center" })}}` +
        `${play.map(sel => `${sel} > :has(svg)`).join(",")}{${imp({ display: "inline-flex", "align-items": "center", gap: "12px" })}}` +
        (row ? `${row}{${imp({ "padding-bottom": `${CORE_PLAY_FOOTER_GAP_PX}px` })}}` : "") +
        // 3.4.15 (item 5, TV photo: the CONTROLLER stat's gamepad cut flat at the bottom): the stat's value is a line box
        // Steam clips (its line height, overflow hidden); a value that is an icon gets a box its glyph fits in whole.
        (stats.length ? `${stats.map(sel => `${sel} :has(> svg)`).join(",")}{${imp({ overflow: "visible", height: "auto", "min-height": `${CORE_STAT_ICON_PX + 2}px`, "line-height": "normal", display: "flex", "align-items": "center" })}}` +
          `${stats.map(sel => `${sel} svg`).join(",")}{${imp({ display: "block", flex: "none", height: `${CORE_STAT_ICON_PX}px`, width: "auto", "max-height": "none", overflow: "visible" })}}` : "") +
        // 3.4.18 (V12): the controller-type stat (coreUiDom.ts markControllerStats) is not drawn; the row's flex gap keeps
        // the other stats evenly spaced.
        `${ROOT} [data-core-stat-controller]{${imp({ display: "none" })}}` +
        // 3.4.19 (W16, Vonn: the controller stat still showed for about a second as a game page opened, until the script
        // marked it): the same stat by its shape, in the sheet before the first paint: a stat of exactly a label and a
        // value that holds a picture alone (no other stat's value is a lone icon). The mark stays as the fallback.
        (stats.length ? `${stats.flatMap(sel => [`${sel} > ${STAT_ICON_ONLY}`, `${sel} > * > ${STAT_ICON_ONLY}`]).join(",")}{${imp({ display: "none" })}}` : "") +
        // 46: each icon is a centred box its glyph fits in whole.
        `${icons.join(",")}{${imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", "box-sizing": "border-box", "line-height": "0", "border-radius": CONTROL })}}` +
        `${icons.map(sel => `${sel} svg`).join(",")}{${imp({ display: "block", flex: "none", "max-height": "100%" })}}` +
        // 47, 48: the cards below get room inside (the text never runs to their edges) and one radius: their own corner
        // clips what they hold, so no square child shows at a rounded corner; panels Core read inside them follow it.
        (cards.length ? `${cards.join(",")}{${imp({ padding: `${CORE_GAME_CARD_PAD.yPx}px ${CORE_GAME_CARD_PAD.xPx}px`, "box-sizing": "border-box", overflow: "hidden", "border-radius": PANEL })}}` : "") +
        `${ROOT} [${CORE_PAL_ATTRIBUTE}="panel"]${onGame}{${imp({ "border-radius": PANEL })}}` +
        // 3.4.10 (queue 11, tour 18: Activity's update entries were square framed boxes inside the rounded card): every
        // selectable box inside a card takes the control radius (a box with no fill or frame shows no difference).
        (sections.length ? `${sections.map(sel => `${sel} .Panel.Focusable`).join(",")}{${imp({ "border-radius": CONTROL })}}` +
          // 3.4.19 (W8, Gemini: news and patch rows kept faint outlines; a focused one was a plain grey block): no outline
          // at rest, and the focused row is the standard's row (the grey plate with the crimson bar in its gutter).
          `${sections.map(sel => `${sel} .Panel.Focusable`).join(",")}{${imp({ "border-color": "transparent", outline: "none", "box-shadow": "none" })}}` +
          `${sections.map(sel => `${sel} .Panel.Focusable:is(.gpfocus,:focus-visible)`).join(",")}{${imp({ ...FOCUS_ROW, "border-color": "transparent" })}}` +
          // 3.4.19 (W19): the bar has its own gutter: a row that holds nothing focusable (a news or patch-notes row) keeps
          // its content ROW_GUTTER_PX in from its left edge, so the 3 px bar never touches the row's picture or text.
          `${sections.map(sel => `${sel} .Panel.Focusable:not(:has(.Focusable)):not([class*="forge-"]):not([class*="core-"]):not([class*="romm-"])`).join(",")}{${imp({ "padding-left": `${ROW_GUTTER_PX}px`, "box-sizing": "border-box" })}}` : "") +
        // 26: Steam's Game info cover inset from the card's edge on the tile radius, as on a ROM page's Game info card.
        (infoCards.length ? `${infoCards.map(sel => `${sel} img:is([src*="600x900"],[src*="library_capsule"],[src*="/customimages/"][src*="p."])`).join(",")}{${imp({ "border-radius": TILE, margin: "4px", "box-sizing": "border-box", "max-width": "calc(100% - 8px)" })}}` : "") +
        // 50: The Collector's Mods card drew a square box on top of its rounded card: nothing inside a card has a corner
        // or a fill of its own at the card's edge.
        `${rom} :is(.romm-core-card,.romm-ext-card){${imp({ overflow: "hidden" })}}` +
        `${rom} :is(.romm-core-card,.romm-ext-card) > :first-child:not(img){${imp({ "background-color": "transparent", "background-image": "none", "border-radius": "inherit", "box-shadow": "none", border: "0" })}}` +
        // 3.4.10 (queue 13, tour 24 capture): the slot's first child is a <style>, so the rule above never reached Forge's
        // card (the slot's second child). Forge 1.22.2 makes its card fill the slot; the slot itself stays clear and lets
        // the card lift whole, like The Collector's own cards.
        `${rom} .romm-ext-card:has(> .forge-card){${imp({ "background-color": "transparent", "background-image": "none", overflow: "visible" })}}` +
        // 3.4.19 (W7, Gemini on captures 24 and 26: the Steam game's Mods block and the ROM page's MODS summary card were
        // the last large gunmetal boxes): Forge's cards and panels are no boxes, on either page; their items sit on the
        // Starfield, and a card focused as a whole takes the standard's row.
        `${ROOT} ${FORGE_BOXES}{${imp(NO_BOX)}}` +
        `${ROOT} ${FORGE_BOXES}:is(.gpfocus,:focus-visible):not(:has(.Focusable)){${imp(FOCUS_ROW)}}`;
    } },
    // The Collector's screen two: tabs without Steam's focus box (the crimson underline marks the open tab), gunmetal
    // cards.
    { id: "rom-screen-two", needs: [["appdetails", "ActionRow"]], css: () => {
      const view = `${ROOT} .romm-game-view`;
      const tab = `${view} .romm-tab.romm-tab`;
      return `${tab},${tab}.gpfocus,${tab}:focus,${tab}:focus-visible{${imp({ outline: "none", "outline-offset": "0", border: "0", filter: "none", animation: "none", "border-radius": CONTROL })}}` +
        `${tab}::before,${tab}::after{${imp({ content: "none", display: "none" })}}` +
        `${tab}{${imp({ "background-color": "transparent", "background-image": "none", color: C.hint, "box-shadow": "none" })}}` +
        // 3.4.8 (queue 52): one marker whichever way the tab was reached. The stick focuses a tab (and The Collector
        // selects it on focus, PanelTabBar onGamepadFocus); L1 / R1 select it without moving the focus. Both show the
        // same thing: the white name over the crimson underline, never a focus fill.
        // 3.4.9 (3.4.8 tour 24, 27, 28: the open ROM tab wore two markers, a crimson "smile" and a short bar): 3.4.8's
        // underline was an inset shadow on the tab's rounded box, so it bent up at both corners, and The Collector draws
        // its own short centred bar under the label (.romm-tab-label::after, crimson on the open tab). That bar, the shape
        // Steam's tab rows use, is now the one marker; Core only keeps the name white and the box clear.
        // 3.4.15 (items 10, 12; Vonn: one bar, short, INSIDE the box): The Collector's bar under the label sat below the
        // plate. Core draws the one marker now, inside the tab's own box: the open tab = white name and the short crimson
        // line (no fill); the focused tab = the grey plate and the same line in the same place. The label's bar is not drawn.
        // The tab row centres its tabs (3.4.19 W10's L1 / R1 keys beside them were taken away again by W19, below).
        `${ROOT} .romm-game-view .romm-tab-bar{${imp({ display: "flex", "align-items": "center", "justify-content": "center" })}}` +
        // 3.4.19 (W19): no L1 / R1 keys on the ROM page's tab row either (supersedes W10 for game pages); the row rests on
        // the same opaque black backing as Steam's, at the same offset under the top bar.
        `${ROOT} .romm-game-view .romm-tab-bar::before,${ROOT} .romm-game-view .romm-tab-bar::after{${imp({ content: "none", display: "none" })}}` +
        `${ROOT} .romm-game-view .romm-tab-bar{${imp({ "background-color": GAME_TAB_ROW_BACKING["background-color"], "box-shadow": GAME_TAB_ROW_BACKING["box-shadow"], position: "relative", "z-index": GAME_TAB_ROW_BACKING["z-index"] })}}` +
        `${tab} .romm-tab-label::after{${imp({ content: "none", display: "none", opacity: "0" })}}` +
        `${tab}.romm-tab-active{${imp({ "background-color": "transparent", color: C.white, ...focusLineLayers() })}}` +
        // 3.4.19 (W14a): the marker is drawn from the open tab alone, never from the focus: a focused tab takes no plate.
        `${tab}:is(.gpfocus,:focus-visible):not(.romm-tab-active){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", color: C.white })}}` +
        // 3.4.15 (item 18, option B): The Collector's cards and chips are no boxes: their items sit on the Starfield under
        // the card's heading. A card focused as a whole (nothing focusable inside) is an item: the standard's row; a card
        // holding focusable items never takes focus styling itself.
        `${view} :is(.romm-core-card,.romm-ext-card,.romm-core-chip){${imp({ "background-color": "transparent", "background-image": "none", "border-radius": FLOAT, "box-shadow": "none", border: "0" })}}` +
        `${view} .romm-core-card:is(.gpfocus,.gpfocuswithin,:focus-visible,:focus-within){${imp(NO_BOX)}}` +
        `${view} .romm-core-card:is(.gpfocus,:focus-visible):not(:has(.Focusable)){${imp(FOCUS_ROW)}}`;
    } },
    // ---- 3.4.19 (W19, game view parity): Play / Install one size and one look on both pages (CORE_PLAY_BUTTON). Comes
    // after every earlier game rule, so it decides at equal specificity. Steam's Play read pinker than the ROM page's
    // (255, 86, 125 against 224, 49, 74 in tour 3.4.18's 19 and 25): a brightening filter, opacity or blend somewhere
    // from the button up to the play section let the bright art through. Nothing between the button and the page may
    // tint it.
    { id: "game-play-parity", needs: [["appdetails", "ActionRow"]], css: s => {
      const B = CORE_PLAY_BUTTON;
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : []),
        `${ROOT} .romm-game-view :is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)`].filter(Boolean);
      const green = s("actionbutton", "Green") ? play.map(sel => `${sel}${s("actionbutton", "Green")}`) : [];
      const all = [...play, ...green];
      const holders = [d("ActionRow"), panel, a("PlayButtonContainer"), d("PlaySection")].filter(Boolean);
      const line = focusLineLayers(B.line.color, { heightPx: B.line.heightPx, bottomPx: B.line.bottomPx, lengthPx: B.line.lengthPx });
      const focused = all.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`);
      return `${all.join(",")}{${imp({ width: `${B.widthPx}px`, "min-width": `${B.widthPx}px`, "max-width": `${B.widthPx}px`, height: `${B.heightPx}px`, "min-height": `${B.heightPx}px`,
          "max-height": `${B.heightPx}px`, "padding-left": `${B.padXPx}px`, "padding-right": `${B.padXPx}px`, "padding-top": "0", "padding-bottom": "0", "box-sizing": "border-box",
          "border-radius": `${B.radiusPx}px`, "background-color": B.rest, "background-image": "none", color: B.text, "box-shadow": "none", outline: "none", border: "0",
          filter: "none", opacity: "1", "mix-blend-mode": "normal", "backdrop-filter": "none", transform: "none", translate: "none", scale: "none",
          overflow: "hidden", "white-space": "nowrap", "text-overflow": "ellipsis", flex: "0 0 auto" })}}` +
        `${all.map(sel => `${sel}:is(:hover,:active)`).join(",")}{${imp({ "background-color": B.rest, "background-image": "none", filter: "none", opacity: "1" })}}` +
        `${focused.join(",")}{${imp({ "background-color": B.focus, ...line, color: B.text, outline: "none", "box-shadow": "none", filter: "none", opacity: "1", "mix-blend-mode": "normal", transform: "none" })}}` +
        `${all.map(sel => `${sel} svg`).join(",")}{${imp({ width: `${B.glyphPx}px`, height: `${B.glyphPx}px` })}}` +
        (holders.length ? `${holders.join(",")}{${imp({ filter: "none", opacity: "1", "mix-blend-mode": "normal", "backdrop-filter": "none" })}}` : "");
    } },
    // ==== 3.4.20 (QUEUE-3.4.15 X1, X2, X6, X8, X9, X17, X20): the agent m4/3420-ui block. Each rule names its item. ====
    // 3.4.20 (X1, Gemini's Settings restructure): Steam Settings' sidebar: 9.5 px grey caps group headers (CORE above
    // Core's pages, SYSTEM above Steam's) on a 1 px hairline, a vertical hairline between the sidebar and the page, and
    // the open page as a focused row (the translucent grey plate with the 3 px crimson bar in its gutter).
    { id: "settings-groups-3420", needs: [], needsAny: [["settings", "PagedSettingsDialog_PageListItem"], ["settings", "PageListItem"]], css: s => {
      const item = s("settings", "PagedSettingsDialog_PageListItem") || s("settings", "PageListItem");
      const column = [s("settings", "PagedSettingsDialog_PageListColumn"), s("settings", "PageListColumn")].filter(Boolean).map(sel => `${ROOT} ${sel}`);
      const separator = s("settings", "PageListSeparator");
      const core = `${ROOT} ${item}:has([data-core-settings-icon]):not(${item}:has([data-core-settings-icon]) ~ *)`;
      const system = [`${ROOT} ${item}:has([data-core-settings-icon]) + ${item}:not(:has([data-core-settings-icon]))`, ...(separator ? [`${ROOT} ${item}:has([data-core-settings-icon]) + ${separator} + ${item}`] : [])];
      const heads = [core, ...system];
      const active = [s("settings", "Active") ? `${ROOT} ${item}${s("settings", "Active")}` : "", `${ROOT} ${item}[aria-selected="true"]`, `${ROOT} ${item}[aria-current="page"]`].filter(Boolean);
      const open = { "background-color": SETTINGS_OPEN_FILL, ...focusEdgeLayers(C.crimson), color: C.white };
      return `${heads.join(",")}{${imp({ position: "relative", "margin-top": `${SETTINGS_GROUP_HEAD_PX}px`, overflow: "visible" })}}` +
        `${heads.map(sel => `${sel}::before`).join(",")}{${imp({ position: "absolute", left: "0", right: "0", top: `-${SETTINGS_GROUP_HEAD_PX - 2}px`, height: `${SETTINGS_GROUP_HEAD_PX - 8}px`,
          display: "block", padding: "0 12px", "box-sizing": "border-box", "font-size": "9.5px", "font-weight": "700", "letter-spacing": "0.14em", "text-transform": "uppercase", color: C.hint,
          "line-height": `${SETTINGS_GROUP_HEAD_PX - 14}px`, "border-bottom": `1px solid ${SETTINGS_HAIRLINE_3420}`, "background-color": "transparent", "background-image": "none", "pointer-events": "none", "box-shadow": "none", opacity: "1", filter: "none" })}}` +
        `${core}{${imp({ "margin-top": `${SETTINGS_LIST_TOP_PX + SETTINGS_GROUP_HEAD_PX}px` })}}` +
        `${core}::before{${imp({ content: `var(--core-settings-group-core, "Core")` })}}` +
        `${system.map(sel => `${sel}::before`).join(",")}{${imp({ content: `var(--core-settings-group-system, "System")` })}}` +
        (column.length ? `${column.join(",")}{${imp({ "border-right": `1px solid ${SETTINGS_HAIRLINE_3420}` })}}` : "") +
        `${active.map(sel => `${sel}${CORE_UI_BOOST}`).join(",")}{${imp(open)}}`;
    } },
    // 3.4.20 (X2, Gemini's "Starfield List", locked): the power menu is Core's list on the full-screen Starfield, no box:
    // Steam's panel clear (no border, no shadow, no float radius), the list centred, the emblem and the POWER kicker,
    // rows with a title, a subtitle and a 20 px icon, focus the grey plate with the 3 px crimson bar 7 px from each end;
    // the inline confirm under the list (flat crimson confirm with a 22 x 2 white line 3 px up, gunmetal Cancel).
    { id: "power-menu-3420", needs: [["contextmenu", "contextMenuContents"]], css: s => {
      const panel = `${ROOT} ${s("contextmenu", "contextMenuContents")}:has([data-core-power-list])`;
      const list = `${panel} .core-power-list`;
      const item = s("contextmenu", "contextMenuItem");
      const rows = [`${list} .core-power-row`, ...(item ? [`${list} ${item}`] : [])].map(sel => `${sel}${CORE_UI_BOOST}`);
      const focused = rows.flatMap(sel => [`${sel}:is(.gpfocus,:focus-visible)`, ...(s("contextmenu", "Focused") ? [`${sel}${s("contextmenu", "Focused")}`] : [])]);
      const headers = ["BasicContextMenuHeader", "MenuSectionHeader", "ContextMenuSeparator"].filter(key => s("contextmenu", key)).map(key => `${panel} ${s("contextmenu", key)}`);
      const bar = focusEdgeLayers(C.crimson, { widthPx: 3, insetPx: 6, endPx: POWER_LIST.barEndPx });
      const line = focusLineLayers(C.white, { heightPx: 2, bottomPx: 3, lengthPx: 22 });
      return `${panel}${CORE_UI_BOOST}{${imp({ "background-color": "transparent", "background-image": "none", border: "0", "box-shadow": "none", outline: "none", "border-radius": "0",
          overflow: "visible", width: `min(${POWER_LIST.maxWidthPx + 36}px, 92vw)`, "max-width": "92vw", padding: "0", filter: "none", "backdrop-filter": "none" })}}` +
        (headers.length ? `${headers.join(",")}{${imp({ display: "none" })}}` : "") +
        `${list}{${imp({ display: "flex", "flex-direction": "column", "align-items": "center", gap: `${POWER_LIST.gapPx}px`, padding: "18px", "box-sizing": "border-box", width: "100%" })}}` +
        `${list} .core-power-head{${imp({ display: "flex", "flex-direction": "column", "align-items": "center", gap: "8px", margin: "0 0 12px" })}}` +
        `${list} .core-power-emblem{${imp({ width: "36px", height: "36px", display: "block" })}}` +
        `${list} .core-power-kicker{${imp({ "font-size": "11px", "font-weight": "800", "letter-spacing": "0.18em", "text-transform": "uppercase", color: POWER_LIST.sub })}}` +
        `${rows.join(",")}{${imp({ display: "flex", "align-items": "center", gap: "14px", width: "100%", "max-width": `${POWER_LIST.maxWidthPx}px`, "box-sizing": "border-box", padding: "13px 18px",
          "min-height": "0", height: "auto", margin: "0", "border-radius": "5px", "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", color: POWER_LIST.title })}}` +
        `${focused.join(",")}{${imp({ "background-color": CORE_FOCUS.fill, ...bar, color: POWER_LIST.title })}}` +
        `${list} .core-power-row-icon{${imp({ flex: "0 0 20px", width: "20px", height: "20px", margin: "0", color: POWER_LIST.sub, stroke: "currentColor", fill: "none" })}}` +
        `${focused.map(sel => `${sel} .core-power-row-icon`).join(",")}{${imp({ color: C.white })}}` +
        `${list} .core-power-row-text{${imp({ display: "flex", "flex-direction": "column", gap: "2px", "min-width": "0", "text-align": "left" })}}` +
        `${list} .core-power-row-title{${imp({ "font-size": "15px", "font-weight": "700", color: POWER_LIST.title, "line-height": "1.25" })}}` +
        `${list} .core-power-row-sub{${imp({ "font-size": "11.5px", "font-weight": "500", color: POWER_LIST.sub, "line-height": "1.3" })}}` +
        `${list} .core-power-confirm{${imp({ display: "flex", "align-items": "center", gap: "10px", width: "100%", "max-width": `${POWER_LIST.maxWidthPx}px`, "box-sizing": "border-box", padding: "8px 18px 0", margin: "6px 0 0" })}}` +
        `${list} .core-power-confirm-title{${imp({ flex: "1 1 auto", "font-size": "13px", "font-weight": "700", color: POWER_LIST.title })}}` +
        `${list} .core-power-confirm .DialogButton{${imp({ width: "auto", "min-width": "96px", height: "36px", padding: "0 16px", "border-radius": "5px", border: "0", "box-shadow": "none", filter: "none", color: C.white, "font-size": "14px", "font-weight": "700" })}}` +
        `${list} .core-power-confirm .core-power-confirm-go{${imp({ "background-color": C.crimson, ...line })}}` +
        `${list} .core-power-confirm .core-power-confirm-cancel{${imp({ "background-color": CORE_PLAY_BUTTON.rest, "background-image": "none" })}}` +
        `${list} .core-power-confirm .core-power-confirm-cancel:is(.gpfocus,:focus-visible){${imp(FOCUS_UNDER)}}`;
    } },
    // 3.4.20 (X6, Gemini on tour 33: the Media empty state was one solid #4B545D plate with a crimson line at the bottom
    // centre): on an empty Media page nothing but a real control shows focus. A wrapper that holds the empty state, and
    // anything the capture-tile rule took for a capture (there are none), draws no plate, no lift, no line; the Starfield
    // shows through.
    { id: "media-empty-3420", needs: [], css: () => {
      const scope = `${ROOT} [data-react-nav-root]:is(html[data-core-page="media"]:has(.core-media-empty) *)`;
      // 3.4.21 (Y4): the empty state itself is no longer listed: "transform/translate: none" here outranked its own
      // centring (translate -50% -50%), so tour 33 drew it right of the middle (left edge at the page's centre).
      const false_ = [`${scope} .Focusable:has(.core-media-empty)`, `${scope} .Focusable:has(img):not(:has(.Focusable img))`, `${scope} [${PALETTE_SEEN_ATTR}]:has(.core-media-empty)`]
        .map(sel => `${sel}${CORE_UI_BOOST}${CORE_UI_BOOST}`);
      const states = false_.flatMap(sel => [sel, `${sel}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`]);
      return `${states.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", filter: "none", transform: "none", scale: "none", translate: "none" })}}` +
        `${states.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ display: "none", opacity: "0", animation: "none" })}}`;
    } },
    // 3.4.20 (X8, X16: Game Info's and Mods' first line scrolled up under the tab row and was cut through): the tab row's
    // black band above it is its own top border, so the row sticks at the scroller's very top with its names where they
    // were, and whatever Steam scrolls to the top lands under the row, not behind it (W19's offset shadow left the first
    // 40 px of a tab under the row whenever Steam put the row at the top itself). Every game page scroller (Steam's and the
    // ROM page's) keeps the row's height as its scroll padding plus 16 px (coreUi.ts markGameTabsClear), so a tab's
    // content, and the focus inside it, always starts below the row and is clipped there.
    { id: "game-tabs-clear-3420", needs: [["appdetails", "AppDetailsContainer"]], targets: ["libraryTabRow"], css: (s, t) => {
      const box = `${ROOT} ${s("appdetails", "AppDetailsContainer")}`;
      const rows = t("libraryTabRow");
      const outer = rows.map(row => `${box} ${row}:not(:is(${rows.join(",")}) *)${CORE_UI_BOOST}`);
      const scrollers = [s("appview", "ScrollContainer") ? `${ROOT} body:is([data-core-page="game"] *) ${s("appview", "ScrollContainer")}[style*="${GAME_TABS_CLEAR_VAR}"]` : "",
        `${ROOT} body:is([data-core-page="game"] *) [style*="${GAME_TABS_CLEAR_VAR}"]`].filter(Boolean);
      return `${outer.join(",")}{${imp({ top: "0", "border-top": `${GAME_TAB_ROW_TOP_PX}px solid #000000`, "margin-top": `-${GAME_TAB_ROW_TOP_PX}px`, "box-shadow": "none" })}}` +
        `${scrollers.join(",")}{${imp({ "scroll-padding-top": `calc(var(${GAME_TABS_CLEAR_VAR}) + ${GAME_TABS_CONTENT_GAP_PX}px)` })}}`;
    } },
    // 3.4.20 (X9: Steam's Play measured #FF567D on tour 20, the ROM page's exactly #E0314A): W19 cleared filters on the
    // button and its holders, so what still tinted it is drawn on it: Steam's focus shine and glow on the button's own
    // ::before / ::after and on its inner layers, and its focus animation. Focused, Play is the crimson fill alone (and
    // Core's white line, a background layer of the button itself).
    { id: "game-play-flat-3420", needs: [["appdetails", "ActionRow"]], css: s => {
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : [])].filter(Boolean).map(sel => `${sel}${CORE_UI_BOOST}`);
      if (!play.length) return "";
      const all = play.flatMap(sel => [sel, `${sel}:is(.gpfocus,:focus-visible,:focus)`]);
      return `${all.join(",")}{${imp({ animation: "none", "will-change": "auto" })}}` +
        `${all.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ display: "none", content: "none", opacity: "0", animation: "none", "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none" })}}` +
        `${all.map(sel => `${sel} :not(svg):not(svg *)`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none", opacity: "1", "mix-blend-mode": "normal", animation: "none" })}}`;
    } },
    // 3.4.20 (X17, "none of W17 landed"; root cause in coreDownloads.ts markDownloadsParts): the Downloads page by its
    // route (html[data-core-page="downloads"], /downloads and /library/downloads), never by class fragments. Steam's
    // blue variables are Core's crimson; buttons the primary form (gunmetal, crimson with the white line on focus); the
    // speed graph crimson (a canvas turned from Steam's blue, an svg's strokes); the hero banner a flat dark backing; the
    // status text whole; the right column inside the screen; label pills gunmetal; rows on the Starfield with the
    // standard's row focus. Steam's download indicator in the top bar is never drawn (the avatar's circle is the
    // download's place, W17 / V27b), found by the header's own class map key.
    { id: "downloads-route-3420", needs: [], css: s => {
      const page = `${ROOT} [data-react-nav-root]:is(html[data-core-page="downloads"] *)`;
      const not = ":not([data-core-ui-chrome]):not([data-core-ui-chrome] *)";
      const part = (name: string) => `${page} [${DOWNLOADS_PART_ATTR}="${name}"]${not}`;
      const buttons = [`${page} :is(button,.DialogButton,[role="button"])${not}`];
      const indicator = s("header", "HeaderDownloadContainer") ? `${ROOT} ${s("header", "HeaderDownloadContainer")}` : "";
      return `${page}{${imp({ "--gpSystemLightBlue": C.crimson, "--gpColor-Blue": C.crimson, "--gpStoreBlue": C.crimson })}}` +
        `${buttons.join(",")}{${imp({ ...PRIMARY_REST, "border-radius": CONTROL, "box-shadow": "none", filter: "none" })}}` +
        `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(FOCUS_PRIMARY)}}` +
        `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible) *`).join(",")}{${imp({ color: C.white })}}` +
        `${part("graph")}:is(canvas){${imp({ filter: "hue-rotate(146deg) saturate(0.85)" })}}` +
        `${page} svg[${DOWNLOADS_PART_ATTR}="graph"] :is(path,polyline,line)[stroke]:not([stroke="none"]){${imp({ stroke: C.crimson })}}` +
        `${page} svg[${DOWNLOADS_PART_ATTR}="graph"] :is([fill*="1a9fff" i],[fill*="26, 159, 255"],[fill*="26,159,255"]){${imp({ fill: DOWNLOADS_GRAPH_FILL })}}` +
        `${part("hero")}{${imp({ "background-color": DOWNLOADS_BANNER_FILL, "box-shadow": "none", "border-bottom": `1px solid ${NAV_DIVIDER}`, "padding-right": EDGE, "box-sizing": "border-box", "max-width": "100%" })}}` +
        `${part("hero")} *{${imp({ "min-width": "0" })}}` +
        `${part("edge")}{${imp({ "flex-shrink": "1", "max-width": "100%", overflow: "visible" })}}` +
        `${part("status")}{${imp({ overflow: "visible", "text-overflow": "clip", "white-space": "normal", "background-color": "transparent", "background-image": "none", padding: "0" })}}` +
        `${part("pill")}{${imp({ "background-color": C.gunmetal, "background-image": "none", "border-color": "transparent", color: C.steel, "box-shadow": "none" })}}` +
        `${page} [${PALETTE_SEEN_ATTR}]:is(.gpfocus,:focus-visible):has(img):not(:has(.Focusable))${not}{${imp({ ...FOCUS_ROW, "border-color": "transparent" })}}` +
        (indicator ? `${indicator}{${imp({ display: "none" })}}` : "");
    } },
    // 3.4.20 (X20, Gemini's patch): the Steam menu's Downloads row carries a live crimson percentage pill while something
    // downloads (coreAvatarRing.ts: --core-dl-label on <html>, the row marked data-core-menu-downloads); gone when idle
    // or complete (the property is removed).
    { id: "menu-downloads-pill-3420", needs: [], css: () => {
      const row = `${ROOT} [${MENU_DOWNLOADS_ATTR}]:is(html[data-core-dl] *)`;
      return `${row}{${imp({ display: "flex", "align-items": "center" })}}` +
        `${row}::after{${imp({ content: `var(${DL_LABEL_VAR}, "")`, "margin-left": "auto", padding: "2px 7px", "border-radius": "999px", "background-color": C.crimson, color: C.white,
          "font-size": "10px", "font-weight": "800", "font-variant-numeric": "tabular-nums", "line-height": "1.4", "flex": "0 0 auto", "pointer-events": "none" })}}` +
        `${ROOT} [${MENU_DOWNLOADS_ATTR}]:not(:is(html[style*="${DL_LABEL_VAR}"] *))::after{${imp({ display: "none" })}}`;
    } },
    // ==== 3.4.21 (QUEUE-3.4.15 Y4, Y5, Y6, Y8, Y12, Y15, Y17): the agent m4/3421-pages block. Each rule names its item. ====
    // 3.4.21 (Y4, tour 33: the Media empty state still one #4B545D slab with a crimson line). Two misses in X6: the empty
    // state hangs off the page host, beside Steam's empty list (never inside it), so ".Focusable:has(.core-media-empty)"
    // matched nothing; and the plate comes from game-palette's compact-panel focus, whose tab exclusion carries two
    // class-map boosts (two ids), outranking X6's own two. The focused wrapper (tour: div._1f9_BgoyE1cjqyeKD8dh9u.Panel,
    // palette-read, compact, no art) is reached here as any read or focusable element of the empty page that is not a
    // real control, with three boosts.
    { id: "media-empty-3421", needs: [["header", "Header"]], css: s => {
      const tab = s("tabbedpage", "Tab");
      const notControl = `:not(button,.DialogButton,[role="tab"],[role="button"],input,[data-core-ui-chrome],[data-core-ui-chrome] *)${tab ? `:not(${tab}):not(${tab} *)` : ""}:not(:has(img))`;
      const focused = `${ROOT} [data-react-nav-root]:is(html[data-core-page="media"]:has(.core-media-empty) *) :is(.Focusable,[${PALETTE_SEEN_ATTR}]):is(.gpfocus,:focus-visible)${notControl}${CORE_UI_BOOST.repeat(3)}`;
      return `${focused}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", "border-color": "transparent", filter: "none", transform: "none" })}}` +
        `${focused}::before,${focused}::after{${imp({ display: "none", opacity: "0", animation: "none" })}}`;
    } },
    // 3.5.5 (item 5, the 3.5.4 tour's mediaEmptyPlate on div._1f9_BgoyE1cjqyeKD8dh9u.Panel, the third time): X6 and Y4 key
    // on the root's ":has(.core-media-empty)", which Core's sheet turns into a mark its pass writes before Media's reader
    // adds the empty state, and an empty Media page starts no further pass: the mark came late or never, and the focused
    // wrapper kept the #4B545D plate and its line. Media's reader now marks the empty page's root and every wrapper of
    // the empty state and every focusable that is not a real control in the same pass (core3505.ts MEDIA_PLAIN), with
    // plain attributes and no relational selector.
    { id: "media-empty-3505", needs: [["header", "Header"]], css: () => {
      const plain = `${ROOT} [${MEDIA_PLAIN_3505}]:is(html[${MEDIA_EMPTY_ON_3505}] *)${CORE_UI_BOOST.repeat(5)}`;
      const states = [plain, `${plain}:is(.gpfocus,.gpfocuswithin,:focus,:focus-visible,:focus-within)`];
      return `${states.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", "border-color": "transparent", filter: "none", transform: "none", scale: "none" })}}` +
        `${states.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ display: "none", opacity: "0", animation: "none" })}}`;
    } },
    // 3.4.21 (Y5, tour 24 / 25: Game Info's and Mods' first line still cut under the tab row). The tour's snapshots show
    // where: a Steam tab's content is its own absolute scroller (TabContentsScroll, top 0 under the whole screen) whose
    // first line starts where Steam's own header ends (98 px), while Core's row band (X8: the 40 px top border above the
    // row) ends at 138 px. The scroller starts that band plus the gap lower, so its first line sits 16 px under the row and
    // a focus scrolled into view lands below the row too. The Collector's ROM page has its own tabs and is left alone.
    { id: "game-tabs-content-3421", needs: [["appdetails", "AppDetailsContainer"]], css: s => {
      const box = `${ROOT} ${s("appdetails", "AppDetailsContainer")}`;
      const notRom = ":not(.romm-game-view *)";
      const scrollers = [s("tabbedpage", "TabContentsScroll"), "._TabContentsScroll"].filter(Boolean).map(sel => `${box} ${sel}${notRom}${CORE_UI_BOOST}`);
      return `${scrollers.join(",")}{${imp({ top: `${GAME_TAB_CONTENT_SHIFT_PX}px`, "scroll-padding-top": `${STEAM_TAB_HEADER_PX}px` })}}`;
    } },
    // 3.4.21 (Y6, tour 20: Steam's Play still #FF567D with its computed fill exactly #E0314A, no filter, no opacity, its
    // own layers hidden; The Collector's Play, same classes, exact). The power menu showed the same: its focused Steam row
    // computed #4B545D and photographed #7F8D9A. Steam brightens its own focused components (a context-menu item, the Play
    // button) by about 1.7x where no style Core can read or clear shows it (coreFocus.ts CORE_FOCUS.liftedFill, measured
    // on the 3.4.9 tour); Core's and Decky's own Focusables are not lifted. So a focused Steam Play is written at the
    // value that lands on #E0314A (CORE_LIFTED.crimson); The Collector's stays exact.
    { id: "game-play-lifted-3421", needs: [["appdetails", "ActionRow"]], css: s => {
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : [])].filter(Boolean);
      if (!play.length) return "";
      const steam = ":not(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle):not(.romm-game-view *)";
      const focused = play.map(sel => `${sel}${steam}:is(.gpfocus,:focus-visible,:focus)${CORE_UI_BOOST.repeat(2)}`);
      // 3.4.22 (Z4): the 3.4.21 capture measured this Play #8B1C2C: Steam does not brighten it now, so the "lifted"
      // value showed as written. Steam's Play is written at the true crimson, as The Collector's.
      return `${focused.join(",")}{${imp({ "background-color": CORE_STEAM_FOCUS.crimson })}}`;
    } },
    // 3.4.21 (Y8, Y15, tour 54: the power menu sat over the blurred Home, Steam's "Power" title above the emblem, the
    // focused Sleep light grey). From the snapshot: the dim is Steam's own ModalOverlayBackground (rgba(0,0,0,.85), the
    // blur) inside the FullModalOverlay; the title is the context header, a child of BasicUIContextMenu beside the box
    // holding Core's list; that box carries a transform and clips, so no fixed layer inside it could cover the screen.
    // The overlay's background is opaque black, the title is not drawn, the box neither transforms nor clips, and the
    // list's own backdrop (powerMenuPatch.ts, .core-power-backdrop with Core's Starfield) covers the screen behind it.
    // Steam's own rows (Sleep, Switch to Desktop Mode: its context-menu items) are lifted by Steam like Play (Y6): their
    // focus fill is written at CORE_LIFTED.fill (the bar stays Core's crimson, as the brand guard requires); Core's own
    // rows (Restart, Turn off) keep the standard.
    { id: "power-menu-3421", needs: [["contextmenu", "contextMenuContents"]], css: s => {
      const marker = `[${CORE_POWER_MENU_ATTRIBUTE}]`;
      const menu = `${ROOT} .BasicUIContextMenu:has(${marker})`;
      const item = s("contextmenu", "contextMenuItem");
      const list = `${ROOT} ${s("contextmenu", "contextMenuContents")}:has(${marker}) .core-power-list`;
      const lifted = item ? [`${list} ${item}:is(.gpfocus,:focus-visible)`, ...(s("contextmenu", "Focused") ? [`${list} ${item}${s("contextmenu", "Focused")}`] : [])].map(sel => `${sel}${CORE_UI_BOOST.repeat(2)}`) : [];
      return `${ROOT} .FullModalOverlay:has(${marker}) > .ModalOverlayBackground${CORE_UI_BOOST}{${imp({ "background-color": C.black, "background-image": "none", "backdrop-filter": "none", opacity: "1" })}}` +
        `${menu} > :not(:has(${marker}))${CORE_UI_BOOST}{${imp({ display: "none" })}}` +
        `${menu} > :has(${marker})${CORE_UI_BOOST}{${imp({ transform: "none", "will-change": "auto", overflow: "visible", contain: "none", filter: "none", "backdrop-filter": "none" })}}` +
        `${ROOT} .core-power-list::before{${imp({ content: '""', position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", "z-index": "-1", "background-color": C.black, "pointer-events": "none" })}}` +
        `${ROOT} .core-power-list .core-power-backdrop{${imp({ position: "fixed", left: "0", top: "0", width: "100vw", height: "100vh", "z-index": "-1", "background-color": C.black, "pointer-events": "none", overflow: "hidden" })}}` +
        // 3.4.22 (Z4): the 3.4.21 capture measured the focused Steam rows #2A2F35 (as written, no brightening): they take
        // the standard's #4B545D plate, as Core's own rows.
        (lifted.length ? `${lifted.join(",")}{${imp({ "background-color": CORE_STEAM_FOCUS.fill, ...focusEdgeLayers(C.crimson, { widthPx: 3, insetPx: 6, endPx: POWER_LIST.barEndPx }) })}}` : "");
    } },
    // 3.4.22 (Z30, Vonn's photo: Steam's launch screen, "Launching executable" over the art, sat in a huge light plate with
    // a crimson left bar). Steam's launch status panel takes the focus while it launches, and on the game page's route
    // the palette reader's focus row (game-palette, [data-core-pal-seen]) gave it Core's wide-row plate, as Media's empty
    // state had (Y4). No class map Core knows names that panel (no snapshot of the launch screen exists yet), so it is
    // reached by the launch itself: while Steam launches (html[data-core-game-launching], set and cleared by Steam's
    // GameAction events, coreLaunchScreen.ts wireLaunchScreen) no focused element that is not a real control (a button, a
    // tab) draws a plate or a bar, so the spinner and its line float over the art. Buttons Steam shows meanwhile (an
    // agreement, launch options) keep their look.
    { id: "game-launch-3422", needs: [["header", "Header"]], css: () => {
      const notControl = ':not(button,.DialogButton,[role="tab"],[role="button"],input,[data-core-ui-chrome],[data-core-ui-chrome] *)';
      // 3.4.22 (Z36): anywhere in Big Picture's document (Steam's launch overlay may sit outside the nav root).
      const focused = `${ROOT} :is(.Focusable,[${PALETTE_SEEN_ATTR}]):is(html[${GAME_LAUNCHING_ATTR}] *):is(.gpfocus,:focus-visible)${notControl}${CORE_UI_BOOST.repeat(3)}`;
      return `${focused}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", "border-color": "transparent", filter: "none" })}}` +
        `${focused}::before,${focused}::after{${imp({ display: "none", opacity: "0", animation: "none" })}}`;
    } },
    // 3.4.22 (Z36, Vonn: Steam's "This game will use the Official Layout" controls overview during a launch is not wanted;
    // Warp is the launch look). Steam's ui.js shows that overview inside its launch overlay whenever the game has a
    // controller config (no setting turns it off: its only switches are two debug keys hard-wired to false), so it is
    // hidden here, while Steam launches (html[data-core-game-launching]). No class map names it (current ui.js inlines its
    // class names), so it is found by what it holds: the overview's box directly holds a box with Steam's own controller
    // animation (movies/controller_generic_*, steamdeck_*, steam_controller_*.webm) or still (images/controller_generic,
    // steamdeck, steam_controller_still .png). Steam sizes its launch panel by the overview's height, which is 0 then.
    { id: "launch-controls-overview-3422", needs: [["header", "Header"]], css: () => {
      const media = ':is(video:has(> source:is([src*="/movies/controller_generic"],[src*="/movies/steamdeck_"],[src*="/movies/steam_controller_"])),img:is([src*="/images/controller_generic"],[src*="/images/steamdeck."],[src*="/images/steam_controller_still"]))';
      const overview = `${ROOT} div:is(html[${GAME_LAUNCHING_ATTR}] *):has(> div > ${media})${CORE_UI_BOOST}`;
      return `${overview}{${imp({ display: "none" })}}`;
    } },
    // 3.4.22 (Z25, Vonn's video: Activity's "Say something about this game to your friends..." bar and the GAME RELEASE
    // card drawn as bright slate slabs as the tab opened, until the palette reader marked them). Option B from frame 0, by
    // the class maps alone: inside a Steam game page's sections (appsection AppDetailsSectionContainer; tour 20: the
    // composer is that section's textarea, div._31ptFGGMZrSQc5BCX1e5lm textarea._1JlC29Ic6L-QvL-39X_d-X, computed
    // #2A2F36 only once marked) the composer is clear with a hairline, and a selectable card at rest has no fill of its
    // own (its art, a background image, stays). Focus keeps the standard's look (these rules never touch a focused one).
    { id: "game-activity-slabs-3422", needs: [["appsection", "AppDetailsSectionContainer"]], css: s => {
      const sections = [`${ROOT} ${s("appsection", "AppDetailsSectionContainer")}`, ...(s("appsection", "RightColumnSection") ? [`${ROOT} ${s("appsection", "RightColumnSection")}`] : [])].map(sel => `${sel}:not(.romm-game-view *)`);
      const rest = ":not(.gpfocus):not(.gpfocuswithin):not(:focus):not(:focus-visible)";
      const composer = sections.map(sel => `${sel} textarea${rest}`);
      const cards = sections.map(sel => `${sel} .Panel.Focusable${rest}:not(button,.DialogButton,[role="button"],[role="tab"])`);
      return `${composer.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", border: `1px solid ${ACTIVITY_HAIRLINE}`, "box-shadow": "none" })}}` +
        `${cards.join(",")}{${imp({ "background-color": "transparent", "box-shadow": "none" })}}`;
    } },
    // 3.4.22 (Z24, Vonn's video: Steam's loading skeletons a wall of opaque grey blocks over the Starfield on every switch
    // to Community). The skeletons are empty blocks Steam fills and animates while the tab loads; on Community
    // (html[data-core-game-tab="community"], written with the route, coreChromeState.ts routeGameTab) every empty block in
    // the tab's scroller is near-invisible: rgba(255,255,255,.03) with a 1 px rgba(255,255,255,.06) edge and no shimmer.
    // A block whose art is set inline (style background-image) keeps it.
    { id: "game-community-skeletons-3422", needs: [["appdetails", "AppDetailsContainer"]], css: s => {
      const box = `${ROOT} ${s("appdetails", "AppDetailsContainer")}:is(html[data-core-game-tab="community"] *)`;
      const scrollers = [s("tabbedpage", "TabContentsScroll"), "._TabContentsScroll"].filter(Boolean).map(sel => `${box} ${sel}:not(.romm-game-view *)`);
      const blocks = scrollers.map(sel => `${sel} div:empty:not([style*="background-image"]):not([class*="core-"])`);
      return `${blocks.join(",")}{${imp({ "background-color": COMMUNITY_SKELETON.fill, "background-image": "none", "box-shadow": "none", outline: `1px solid ${COMMUNITY_SKELETON.edge}`, "outline-offset": "-1px", animation: "none", opacity: "1" })}}`;
    } },
    // 3.4.23 (AC4 / AB4, Vonn's TV photo and tour 3.4.22 27-31: the ROM tab row sat halfway down screen two on a black band
    // over the stars, 253.9 px down on Activity). 3.4.22's Z8 made the row sticky at a fixed 74 px with a 40 px black top
    // border and a black shadow reaching 74 px up; The Collector's screen two keeps its play bar at the top and scrolls its
    // page (.romm-core-page) below it, so that sticky offset counted from the page, not the screen. Withdrawn: the row is
    // back in the page's flow right under the play bar, 8 px below the play section as Steam's tab row header sits under
    // Steam's (tour 3.4.22 20: PlaySection bottom 756, TabHeaderRowWrapper top 764; 3.4.21 26 ROM: 758 / 766), and it draws
    // no black of its own (W19's backing and its 40 px shadow came off too), so the stars show above and behind its tabs.
    { id: "rom-tab-row-3423", needs: [["header", "Header"]], css: () => {
      const row = `${ROOT} .romm-game-view .romm-tab-bar${CORE_UI_BOOST.repeat(2)}`;
      return `${row}{${imp({ position: "relative", top: "auto", "border-top": "0", "margin-top": "0", "box-shadow": "none", "background-color": "transparent", "background-image": "none", "z-index": "auto" })}}`;
    } },
    // 3.4.23 (AC3, Vonn's TV photo: Resume slate grey and the X beside it a translucent box of another height and colour).
    // A running game's play holder (actionbutton PlayButtonContainer, or the first child of appdetails
    // ActionButtonAndStatusPanel; tour 3.4.22 20: div.QsZdWtHTlIK9KIKbscNTt holds Play, div._3ydigb6zZAjJ0JCDgHwSYA) holds
    // Resume (Steam's PlayButton, already the locked 126 x 42 gunmetal / crimson button) and Steam's stop button after it.
    // No class map names the stop button, so it is the holder's later focusable child (never Play itself). It is a square
    // of Play's height, 8 px after Resume, gunmetal #23282E at rest and flat crimson with the white short line on focus,
    // exactly Play's look. The Collector's ROM page draws its own (not touched here).
    { id: "game-resume-stop-3423", needs: [["appdetails", "ActionRow"]], css: s => {
      const B = CORE_PLAY_BUTTON;
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const steam = ":not(.romm-game-view *)";
      const holders = [a("PlayButtonContainer"), panel ? `${panel} > :first-child` : ""].filter(Boolean).map(sel => `${sel}${steam}`);
      if (!holders.length) return "";
      const play = s("actionbutton", "PlayButton");
      const notPlay = play ? `:not(${play})` : "";
      const control = ':is(.Focusable,.DialogButton,button,[role="button"])';
      const stop = holders.flatMap(holder => [`${holder} > ${control}:not(:first-child)${notPlay}`, `${holder} > :not(:first-child)${notPlay} > ${control}:only-child`])
        .map(sel => `${sel}${CORE_UI_BOOST.repeat(3)}`);
      const focused = stop.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`);
      const line = focusLineLayers(B.line.color, { heightPx: B.line.heightPx, bottomPx: B.line.bottomPx, lengthPx: B.line.lengthPx });
      return `${[...holders, ...(panel ? [`${panel}${steam}`] : [])].map(sel => `${sel}${CORE_UI_BOOST}`).join(",")}{${imp({ display: "flex", "flex-direction": "row", "align-items": "center", gap: `${PLAY_STOP_GAP_PX}px`, width: "auto", "max-width": "none", overflow: "visible", "flex-wrap": "nowrap" })}}` +
        `${stop.join(",")}{${imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", width: `${B.heightPx}px`, "min-width": `${B.heightPx}px`, "max-width": `${B.heightPx}px`,
          height: `${B.heightPx}px`, "min-height": `${B.heightPx}px`, "max-height": `${B.heightPx}px`, padding: "0", margin: "0", "box-sizing": "border-box", "border-radius": `${B.radiusPx}px`,
          "background-color": B.rest, "background-image": "none", color: B.text, border: "0", outline: "none", "box-shadow": "none", filter: "none", opacity: "1", "mix-blend-mode": "normal",
          "backdrop-filter": "none", transform: "none", translate: "none", scale: "none", flex: "0 0 auto", "align-self": "center", animation: "none" })}}` +
        `${stop.map(sel => `${sel}:is(:hover,:active)`).join(",")}{${imp({ "background-color": B.rest, "background-image": "none", filter: "none", opacity: "1" })}}` +
        `${focused.join(",")}{${imp({ "background-color": B.focus, ...line, color: B.text, outline: "none", "box-shadow": "none", filter: "none", opacity: "1", transform: "none" })}}` +
        `${stop.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ display: "none", content: "none", opacity: "0" })}}` +
        `${stop.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", filter: "none", opacity: "1", color: B.text })}}` +
        `${stop.map(sel => `${sel} svg`).join(",")}{${imp({ width: "18px", height: "18px", flex: "none" })}}`;
    } },
    // 3.4.23 (AC6, Vonn's video 8986: while the sidebar is moved fast, the focused row and the buttons on Steam's own pages
    // (Internet, Display, Customization, Cloud, Game Recording, Library, Interface, Home, In Game, Keyboard, System) and on
    // Core's newly opened pages showed Steam's blue rgb(26,159,255) until a later pass). Frame 0, by the settings class maps alone
    // (tour 3.4.22 36: the dialog div._33vqr13-jdnjTkKKTh414f, the sidebar row div._2mL2HfT5AkDXRi1YBnRWKa, the page in
    // div.DialogContent_InnerWidth), never by data-core-route (written by a pass) or a reader's marks:
    // - Steam's blue variables inside the dialog are Core's crimson (as Downloads, X17);
    // - a focused sidebar row is the standard's row (#4B545D plate, 3 px crimson bar), its children clear;
    // - a Steam button on a page is gunmetal #23282E at rest and flat crimson with the white short line focused; a dropdown
    //   gunmetal, focused the grey plate with the crimson line; Core's own controls (class core-* / ph-*) keep their own look;
    // - a toggle's rail is Core's (crimson on, gunmetal off) whatever Steam's rule order.
    { id: "settings-frame0-3423", needs: [], needsAny: [["settings", "PagedSettingsDialog"], ["settings", "PagedSettingsDialog_PageListColumn"], ["settings", "PageListColumn"]], css: s => {
      const dialogs = ["PagedSettingsDialog", "PagedSettingsDialog_PageListColumn", "PageListColumn", "PagedSettingDialog_ContentColumn", "PagedSettingsDialog_PageContent"]
        .map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel}`);
      const pages = ["PagedSettingDialog_ContentColumn", "PagedSettingsDialog_PageContent", "PagedSettingsDialog"].map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel}`);
      const item = s("settings", "PagedSettingsDialog_PageListItem") || s("settings", "PageListItem");
      const boost = CORE_UI_BOOST.repeat(2);
      const own = ':not([class*="core-"]):not([class*="ph-"]):not([class*="core-"] *):not([class*="ph-"] *)';
      const focus = ":is(.gpfocus,:focus-visible,:focus)";
      const rows = item ? [`${ROOT} ${item}${boost}${focus}`, `${ROOT} ${item}${boost}:has(.gpfocus)`] : [];
      const buttons = pages.map(page => `${page} .DialogButton${own}:not(.DialogDropDown)${boost}`);
      const drops = pages.map(page => `${page} .DialogDropDown${own}${boost}`);
      const out: string[] = [];
      if (dialogs.length) out.push(`${dialogs.join(",")}{${imp({ "--gpSystemLightBlue": C.crimson, "--gpColor-Blue": C.crimson, "--gpStoreBlue": C.crimson, "--gpColor-BlueHi": C.crimson })}}`);
      if (rows.length) {
        out.push(`${rows.join(",")}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL })}}`);
        out.push(`${rows.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", opacity: "0" })}}`);
        out.push(`${rows.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", color: C.white })}}`);
      }
      if (buttons.length) {
        out.push(`${buttons.join(",")}{${imp({ "background-color": SETTINGS_BUTTON_REST, "background-image": "none", color: C.steel, "box-shadow": "none", border: "0", outline: "none", filter: "none" })}}`);
        out.push(`${buttons.map(sel => `${sel}${focus}`).join(",")}{${imp(FOCUS_PRIMARY)}}`);
        out.push(`${buttons.map(sel => `${sel} *`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}`);
      }
      if (drops.length) {
        out.push(`${drops.join(",")}{${imp({ "background-color": SETTINGS_BUTTON_REST, "background-image": "none", color: C.steel, "box-shadow": "none", border: "0", outline: "none", filter: "none" })}}`);
        out.push(`${drops.map(sel => `${sel}${focus}`).join(",")}{${imp(FOCUS_UNDER)}}`);
      }
      for (const map of ["gamepaddialog", "toggle"] as CoreUiMapName[]) {
        if (!s(map, "ToggleRail")) continue;
        const rails = dialogs.map(scope => `${scope} ${s(map, "ToggleRail")}${boost}`);
        out.push(`${rails.join(",")}{${imp({ "background-color": CORE_TOGGLE.offTrack, "background-image": "none", "box-shadow": "none" })}}`);
        for (const on of [...new Set([s("gamepaddialog", "On"), s(map, "On")].filter(Boolean))]) {
          const lit = dialogs.flatMap(scope => [`${scope} ${s(map, "ToggleRail")}${on}${boost}`, ...(s(map, "Toggle") ? [`${scope} ${s(map, "Toggle")}${on} ${s(map, "ToggleRail")}${boost}`] : [])]);
          out.push(`${lit.join(",")}{${imp({ "background-color": CORE_TOGGLE.onTrack, "background-image": "none", "border-color": CORE_TOGGLE.onTrack })}}`);
        }
      }
      return out.join("");
    } },
    // 3.4.22 (Z22, Vonn's video: the controller stat flashed as a game page opened, then went): W16's shape selector never
    // matched Steam's stat (tour 20: div._2YTg3hVVde1EN1A4QVkvAE._38kosHRlxdvgwsxUEc7ubJ, hidden only by the script's
    // data-core-stat-controller mark after the first paint). The classes only that stat carries, learned from the mark
    // (coreLearnedClasses.ts) and kept across restarts, are hidden here inside the play bar's stats (playsection
    // StatusAndStats / GameStatsSection), in the sheet itself: the stat is never drawn, from frame 0. Re-built when a new
    // class is learned (coreUi.ts stylesheet). Nothing learned yet: a comment, so the rule never holds the rebuilds open.
    { id: "game-controller-stat-3422", needs: [], css: s => {
      const learned = learnedControllerStatClasses().map(name => `.${name.replace(/[^\w-]/g, "")}`);
      if (!learned.length) return "/* no controller stat class learned yet */";
      const stats = [s("playsection", "StatusAndStats"), s("playsection", "GameStatsSection")].filter(Boolean).map(sel => `${ROOT} ${sel}`);
      const scopes = stats.length ? stats : [`${ROOT} :is(html[data-core-page="game"] *)`];
      return `${scopes.map(scope => `${scope} :is(${learned.join(",")})`).join(",")}{${imp({ display: "none" })}}`;
    } },
    // 3.4.22 (Z7, tour 54: the stars check failed on ModalOverlayBackground, "a black background with no stars"): the list's
    // fixed Starfield (.core-power-backdrop) measured at 436,182, the corner of Steam's contextMenuContents
    // (div.oZw50c4oJ6-r0HP8UWv25 in the snapshot, the backdrop's containing block), so the left and top of the screen were
    // the overlay's bare black. That box, while it holds Core's list, neither transforms, filters nor contains, so a fixed
    // layer inside it is placed on the screen (powerMenuPatch.ts placePowerBackdrop corrects whatever remains).
    { id: "power-menu-3422", needs: [["contextmenu", "contextMenuContents"]], css: s =>
      `${ROOT} ${s("contextmenu", "contextMenuContents")}:has([data-core-power-list])${CORE_UI_BOOST},${ROOT} .BasicUIContextMenu:has([data-core-power-list])${CORE_UI_BOOST}{${imp({ transform: "none", "will-change": "auto", contain: "none", filter: "none", "backdrop-filter": "none", perspective: "none" })}}` },
    // 3.4.23 (AB7, tour 3.4.22 55: the stars probe still failed on ModalOverlayBackground at 12%,55%): Z7 cleared the
    // containing block on contextMenuContents and BasicUIContextMenu only, and Steam's opening animation transforms other
    // layers between the overlay and the list. Every box that holds Core's power list, up to the document, neither
    // transforms, filters, contains nor animates while it does, so the list's fixed Starfield (.core-power-backdrop)
    // covers the screen from its corner (powerMenuPatch.ts followPowerBackdrop corrects whatever is left, frame by frame).
    { id: "power-menu-3423", needs: [["contextmenu", "contextMenuContents"]], css: () => {
      const holders = `${ROOT} :is(div,body):has([data-core-power-list])${CORE_UI_BOOST}`;
      return `${holders}{${imp({ transform: "none", translate: "none", scale: "none", filter: "none", contain: "none", "will-change": "auto", perspective: "none", "backdrop-filter": "none", animation: "none" })}}` +
        `${ROOT} .core-power-backdrop${CORE_UI_BOOST}{${imp({ position: "fixed", left: "0", top: "0", right: "auto", bottom: "auto", width: "100vw", height: "100vh", "z-index": "-1" })}}`;
    } },
    // ==== 3.4.24 (agent m4/3424-pages: AD3, AD6, AD9, AD10, AD12 and joint list 6, 7, 9, 11, 12, 13). Each rule names its item. ====
    // 3.4.24 (AD3, joint list 6; tour 3.4.23 25: the Steam game page scrolled sideways on Community, the page's scroller
    // div._3lDczhulqraStjCitLYJ1K at scrollLeft 485, the tab row from "ITY"): Steam slides a newly opened tab's content in
    // from the side (the tabbedpage ContentTransition under TabContents, div.MGaAv8PlvR1-fOSrJ7-Hk with its transform),
    // and while it is out at the right it reaches past the page's right edge, so the page's scroller can be scrolled
    // sideways to it (Core's Walkthrough & Guides pane takes the focus during the slide). The tabbed page and its contents
    // clip sideways (overflow-x: clip makes no scroller: the sticky tab row still sticks to the page's scroller); the slide
    // is cut at the screen's edges, where it was off screen anyway. coreGamePage.tsx resetSideScroll undoes any rest.
    { id: "game-community-scroll-3424", needs: [["appdetails", "AppDetailsContainer"]], css: s => {
      const box = `${ROOT} ${s("appdetails", "AppDetailsContainer")}`;
      const parts = ["GamepadTabbedPage", "TabContents"].map(key => s("tabbedpage", key)).filter(Boolean).map(sel => `${box} ${sel}:not(.romm-game-view *)`);
      return parts.length ? `${parts.join(",")}{${imp({ "overflow-x": "clip" })}}` : "";
    } },
    // 3.4.24 (joint list 9; tour 3.4.23 47-settings-core-health-2: a scrolled row's value "Unknown" ran under the clock):
    // Settings' content pane (Steam's unhashed .DialogContent, div._16sYNwqxz6giarbVaRUl7R.DialogContent in the snapshot,
    // the scroller at the window's top, 0 to 758) is clipped hard below the top bar's band: nothing scrolled shows under
    // the clock, whether Steam's top bar is shown or slid away. The page's title starts 64 px down, so nothing at rest is cut.
    { id: "settings-header-clip-3424", needs: [], needsAny: [["settings", "PagedSettingsDialog"], ["settings", "PagedSettingDialog_ContentColumn"]], css: s => {
      const panes = ["PagedSettingsDialog", "PagedSettingDialog_ContentColumn"].map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel} .DialogContent`);
      return panes.length ? `${panes.join(",")}{${imp({ "clip-path": `inset(${SETTINGS_HEADER_CLIP_PX}px 0 0 0)` })}}` : "";
    } },
    // 3.4.24 (AD6, joint list 11; tour 3.4.23 22: Steam's focused Play computed rgb(224,49,74) but photographed
    // #FF557F, a 1.73x lift on every channel; The Collector's Play, the same classes, photographed exact): what lifts it is
    // not on the button's own computed style (no filter, no opacity: the snapshot records both). Whatever Steam layers over
    // or blends into it from its holders is taken away: the holders (PlayButtonContainer, ActionButtonAndStatusPanel and
    // its first child; never the ActionRow, whose ::before is Core's scrim) draw no pseudo-element, blend, filter or
    // animate, and the button is its own isolated, unblended, opaque layer: gunmetal #23282E at rest, flat #E0314A focused
    // (Core's white line stays: FOCUS_PRIMARY's own background layers). The snapshot now records mix-blend-mode and
    // backdrop-filter, and the tour's playOpaque probe names any blend, filter or overlay left above Play.
    { id: "game-play-opaque-3424", needs: [["appdetails", "ActionRow"]], css: s => {
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const steam = ":not(.romm-game-view *)";
      const holders = [a("PlayButtonContainer"), panel, panel ? `${panel} > :first-child` : ""].filter(Boolean).map(sel => `${sel}${steam}${CORE_UI_BOOST.repeat(2)}`);
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : [])].filter(Boolean)
        .map(sel => `${sel}:not(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)${steam}${CORE_UI_BOOST.repeat(2)}`);
      if (!play.length) return "";
      const B = CORE_PLAY_BUTTON;
      const flat = { filter: "none", "backdrop-filter": "none", "mix-blend-mode": "normal", opacity: "1", animation: "none" };
      return (holders.length ? `${holders.join(",")}{${imp(flat)}}` +
          `${holders.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ content: "none", display: "none", opacity: "0", "background-color": "transparent", "background-image": "none", "mix-blend-mode": "normal" })}}` : "") +
        `${play.join(",")}{${imp({ ...flat, isolation: "isolate", "background-color": B.rest })}}` +
        `${play.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`).join(",")}{${imp({ ...flat, "background-color": B.focus })}}`;
    } },
    // 3.4.24 (AD9, joint list 12): black backgrounds still without the Starfield.
    // - A game's Controller settings and Community Layouts (tour 28, 29: the fallback layers div.APY6jDS50MNUPuX38IgC0 and
    //   div._2FqpD91Xarb7f0uIOuXFOR, data-core-fallback-layer, painted black over Big Picture's root, itself a live host
    //   with its Starfield canvas): inside a live host a fallback layer is clear, so the host's stars show through.
    // - Awesome Mix's Now Playing (tour 72: div.npFullscreenRoot holds Mix's own copy of Core's Starfield, canvas
    //   [data-mix-stars], and its visual-effect layer, div.npFullscreenEffectLayer.npParticleLayer, is solid black over
    //   it): the effect layers are clear, their particles drawn over the stars.
    // - The power menu (tour 81: Steam's ModalOverlayContent.ModalOverlayBackground painted black under the menu, whose
    //   own Starfield layers, fixed and screen-sized, already cover the screen): clear while Core's list is open
    //   (powerMenuPatch.ts sets data-core-power-open on <html> in React's commit, before the first paint; no :has()).
    //   overlay-configurator paints the configurator's own parts black too (the first layer is ControllerConfiguratorMain's):
    //   on these pages, inside a live host, they are clear as well.
    { id: "starfield-gaps-3424", needs: [], css: s =>
      `${[`${ROOT} [${CORE_UI_HOST_ATTRIBUTE}="1"] [data-core-fallback-layer]`, ...[s("configurator", "ControllerConfiguratorBackgroundContainer"), s("configurator", "ControllerConfiguratorMain"), s("configsummary", "ControllerConfiguratorSummary")]
        .filter(Boolean).map(sel => `${ROOT} [${CORE_UI_HOST_ATTRIBUTE}="1"] ${sel}`)].map(sel => `${sel}:is(html[${CORE_PAGE_ATTRIBUTE}="controller-config"] *)${CORE_UI_BOOST.repeat(3)}`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none" })}}` +
      `${ROOT} .npFullscreenRoot .npFullscreenEffectLayer:is(.npParticleLayer,.npOceanLayer,.npReactiveParticlesLayer)${CORE_UI_BOOST}{${imp({ "background-color": "transparent", "background-image": "none" })}}` +
      `${ROOT} .FullModalOverlay:is(html[${CORE_POWER_OPEN_ATTRIBUTE}] *) > .ModalOverlayBackground${CORE_UI_BOOST.repeat(3)}{${imp({ "background-color": "#000000", "background-image": "none", "backdrop-filter": "none", isolation: "isolate" })}}` }, // 3.4.28 (AW5): opaque #000 (core3428Perf.ts power3428Css), not clear
    // 3.4.24 (AD10, joint list 13; tour 3.4.23 57: Game Recording's chosen-mode dot div._2sQtvR60AbFF5UzDwY9hit.
    // _1gKI37LOWj1Df3QSnxvKyF filled rgb(26,159,255)): no class map names it. coreSettingsSegments3421.ts marks a small
    // Steam-blue accent on Settings' page (data-core-steam-blue) and learns its classes (coreLearnedClasses.ts); the
    // learned compounds are Core's crimson in the stylesheet itself, inside Settings' dialog (frame 0 from then on).
    { id: "settings-steam-blue-3424", needs: [], css: s => {
      const dialogs = ["PagedSettingsDialog", "PagedSettingDialog_ContentColumn"].map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel}`);
      const learned = learnedSettingsBlue().map(compound => compound.replace(/[^\w.-]/g, "")).filter(Boolean);
      const paint = imp({ "background-color": C.crimson, "background-image": "none", "border-color": C.crimson, "box-shadow": "none" });
      return `${ROOT} [data-core-steam-blue]${CORE_UI_BOOST}{${paint}}` +
        (learned.length && dialogs.length ? `${dialogs.flatMap(scope => learned.map(compound => `${scope} ${compound}${CORE_UI_BOOST}`)).join(",")}{${paint}}` : "");
    } },
    // 3.4.24 (AD2, joint list P1 #8): the Library's crimson line paints above the cover art and every wrapper. The
    // focused cover's grid cell (coreCoverEdge.ts liftCell, written on the focus move) is raised above the cells around it,
    // and the line sits on the top layer of the cover's own stacking context. The focused cover never runs under the
    // footer either (11-library-installed-2: 25 px): every Library cell keeps the footer's height plus air below it when
    // Steam scrolls it into view (scroll-margin), as the keeper's band does (coreLibraryKeeper.ts KEEPER_BOTTOM_ROOM_PX).
    { id: "library-line-3424", needs: [["library", "GamepadLibrary"]], css: () => {
      const scroller = `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}]`;
      return `${scroller} [data-core-cover-cell]${CORE_UI_BOOST}{${imp({ position: "relative", "z-index": String(LIBRARY_CELL_LIFT_Z) })}}` +
        `${scroller} .Focusable${CORE_UI_BOOST}{${imp({ "scroll-margin-bottom": `${LIBRARY_COVER_BOTTOM_ROOM_PX}px` })}}` +
        `${scroller} .Focusable${CORE_UI_BOOST.repeat(6)}:is(.gpfocus,:focus-visible)::after{${imp({ "z-index": String(LIBRARY_LINE_Z) })}}`;
    } },
    // 3.4.21 (Y12, tour 35: "Nothing downloading · Next: ..." read as a monospace face): the line used Core's display face
    // (Rajdhani, the clock's subset), whose even figures look typed. It is Core's text face, as Media's empty title.
    { id: "downloads-font-3421", needs: [["header", "Header"]], css: () =>
      `${ROOT} .core-downloads-line.core-downloads-line${CORE_UI_BOOST.repeat(2)}{${imp({ "font-family": CORE_TEXT_FONT, "font-size": "20px", "font-weight": "700", "letter-spacing": "0" })}}` },
    // 3.4.21 (Y17, tour 47: "Flash window when I receive a chat message", Always | Only when minimized | Never, Steam's
    // blue on the chosen one). No class map names Steam's segmented control; coreSettingsSegments3421.ts marks the chosen
    // segment of a blue segmented group on Steam's Settings (data-core-steam-segment), drawn as Core's own segmented
    // control draws its chosen one (CoreSettings3420.tsx: the grey plate and the 28 x 3 crimson line 4 px up).
    { id: "settings-segments-3421", needs: [["header", "Header"]], css: () => {
      const on = `${ROOT} [${STEAM_SEGMENT_ATTR}="on"]${CORE_UI_BOOST.repeat(2)}`;
      return `${on}{${imp({ "background-color": CORE_FOCUS.fill, ...focusLineLayers(C.crimson, { heightPx: 3, bottomPx: 4, lengthPx: 28 }), color: C.white, "text-shadow": "none", filter: "none" })}}${on} *{${imp({ color: C.white, "text-shadow": "none" })}}`;
    } },
    // ---- 3.3.12 (second pass): the game view per board_game_steam / board_game_rom (CORE-UI.md, "3.3.12: the game view,
    // second pass"). No floating badges over the art (Steam's "VR required" sits in the header's Features box; Game Info
    // keeps "Hardware: VR"), no chips on The Collector's screen two.
    { id: "game-no-badges", needs: [["appheader", "TopCapsule"], ["appheader", "Features"]], css: s =>
      `${ROOT} ${s("appheader", "TopCapsule")} ${s("appheader", "Features")}{${imp({ display: "none" })}}` +
      `${ROOT} .romm-game-view .romm-core-chips{${imp({ display: "none" })}}` },
    // Core's How long to beat card (coreGamePage.tsx): gunmetal, the float radius, hint label, a big white number, steel
    // rows and the crimson-text progress line; focus is the raised fill and the lift. In Steam's Activity it sits above
    // Steam's sections, in Game Info below them, on a ROM page among The Collector's Overview cards.
    { id: "game-hltb", needs: [["appdetails", "AppDetailsContainer"]], css: () => {
      const card = `${ROOT} .core-hltb-card.core-hltb-card`;
      // 3.4.15 (item 18, option B): no gunmetal box; the card's lines sit on the Starfield. Focus on the card itself only.
      return `${card}{${imp({ display: "flex", "flex-direction": "column", gap: "6px", "box-sizing": "border-box", padding: "22px 24px", "background-color": "transparent",
          "background-image": "none", "border-radius": FLOAT, "box-shadow": "none", outline: "none", color: C.steel, "font-size": "16px", transition: "transform 120ms ease-out" })}}` +
        `${card}.core-hltb-activity,${card}.core-hltb-info{${imp({ width: "min(440px, 100%)", margin: "0 0 16px" })}}` +
        `${card}.core-hltb-info{${imp({ margin: "16px 0 0" })}}` +
        `${card}:is(.gpfocus,:focus-visible):not(:has(.Focusable)){${imp(FOCUS_ROW)}}` +
        `${card} .core-hltb-label{${imp({ color: C.hint, "font-size": "13px", "font-weight": "600", "letter-spacing": "0.14em", "text-transform": "uppercase" })}}` +
        `${card} .core-hltb-big{${imp({ color: C.white, "font-size": "30px", "font-weight": "600" })}}` +
        `${card} .core-hltb-row{${imp({ display: "flex", "justify-content": "space-between", gap: "16px" })}}` +
        `${card} .core-hltb-progress{${imp({ color: C.crimsonText })}}` +
        // On a ROM page The Collector's card slot is the card already: Core's fills it without a second box.
        `${ROOT} .romm-ext-card ${card.slice(ROOT.length + 1)}{${imp({ "background-color": "transparent", padding: "0", width: "100%", margin: "0" })}}`;
    } },
    // ---- 3.3.12 (second pass): notifications and toasts per the Notifications board. Steam's notification templates
    // (the module Decky's own toasts use: ShortTemplate for the pop-up toast, StandardTemplateContainer / StandardTemplate
    // for the rows in Quick Access's Notifications tab).
    { id: "notifications", needs: [["toasttemplates", "StandardTemplate"]], css: s => notificationsCss(s) },
    { id: "toasts", needs: [["toasttemplates", "ShortTemplate"]], css: s => toastCss(s) },

    // ---- 3.3.9: the surfaces still in Steam's blue (CORE-UI.md, "Steam's other pages"): black pages, gunmetal rows,
    // the square crimson focus bar, steel text.
    { id: "settings-pages", needs: [], needsAny: [["settings", "PagedSettingsDialog_PageListColumn"], ["settings", "PageListColumn"]], css: s => {
      const pick = (...keys: string[]) => keys.map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel}`);
      // 3.3.10: the responsive variants (Steam swaps to them at the TV's width) are black too.
      // 3.3.12 (TV: Settings had no stars): black means starfield. The dialog and its two columns are Starfield hosts
      // (CORE_UI_HOSTS "settings*", outermost first; an inner one inside an outer host is marked nested and goes clear);
      // every other layer of the page is clear, so the stars show behind the list and the page.
      const black = pick(...SETTINGS_HOST_KEYS);
      const clear = pick("PagedSettingsDialog_PageContent", "ResponsivePageList", "ResponsiveActivePage", "PagedSettingsDialog_PageList", "PageList", "PageListColumn");
      const title = pick("PagedSettingsDialog_Title");
      const contentPanes = pick("PagedSettingsDialog_PageContent", "ResponsiveActivePage");
      const separators = pick("PageListSeparator");
      const disabled = pick("DisabledItem");
      const items = pick("PagedSettingsDialog_PageListItem", "PageListItem");
      const column = pick("PagedSettingsDialog_PageListColumn", "PageListColumn");
      // 3.4.8 (queue 29, 31-settings.jpg: the active row, System, plain grey without Core's bar): every way Steam may mark
      // the page you are on carries the bar, and Steam's own fill behind the row (its pseudo-elements, its children) goes.
      const active = items.flatMap(item => [s("settings", "Active") ? `${item}${s("settings", "Active")}` : "", `${item}[aria-selected="true"]`, `${item}[aria-current="page"]`,
        `${item}.Active`, `${item}.Selected`].filter(Boolean));
      const focus = items.map(item => `${item}:is(.gpfocus,:focus-visible)`);
      return (black.length ? `${black.join(",")}{${imp(SOLID_BLACK)}}` : "") +
        (clear.length ? `${clear.join(",")}{${imp({ ...CLEAR, "backdrop-filter": "none" })}}` : "") +
        (items.length ? `${items.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` +
          `${items.map(item => `${item} *`).join(",")}{${imp({ color: "inherit" })}}` : "") +
        // 3.4.15 (the crimson left bar only ever means focus): the page you are on is white text, no fill, no bar.
        (active.length ? `${active.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: C.white })}}` +
          `${active.flatMap(sel => [`${sel}::before`, `${sel}::after`, `${sel} > *`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` : "") +
        // 3.4.18 (V15): the shared navigation-list rule; the open page keeps the plate without the bar while the focus is
        // in the page.
        (focus.length ? navListFocusCss({ items, active, list: column }) : "") +
        (title.length ? `${title.join(",")}{${imp({ color: C.white, "background-color": "transparent", "background-image": "none" })}}` : "") +
        // 3.4.18 (V10): every pane of Steam Settings (Steam's own pages and Core's) ends with room for the footer: a spacer
        // after the page's content inside its scroller, and the scroller keeps a focused row that far up.
        (contentPanes.length ? `${contentPanes.join(",")}{${imp({ "scroll-padding-bottom": `${SETTINGS_PANE_FOOTER_PX}px` })}}` +
          `${contentPanes.map(sel => `${sel}::after`).join(",")}{${imp({ content: '""', display: "block", flex: `0 0 ${SETTINGS_PANE_FOOTER_PX}px`, height: `${SETTINGS_PANE_FOOTER_PX}px`, "pointer-events": "none", "background-color": "transparent" })}}` : "") +
        // 3.4.18 (V15: the sidebar's dividers were Steam's blue): a subtle white at 11%, whichever layer Steam draws it on.
        (separators.length ? `${separators.join(",")}{${imp({ "background-color": NAV_DIVIDER, "background-image": "none", "border-color": NAV_DIVIDER, "box-shadow": "none" })}}` +
          `${separators.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "background-color": NAV_DIVIDER, "background-image": "none", "border-color": NAV_DIVIDER, "box-shadow": "none" })}}` : "") +
        (disabled.length ? `${disabled.join(",")}{${imp({ color: C.hint, opacity: "1" })}}` : "") +
        // 3.4.12 (3.4.11 tour 33: the list's first row sat right under the top bar, the page's title 17 px lower): the
        // list starts on the title's line (the 3.4.11 capture: the list's scroller starts its first row at 40 px, the
        // page title is centred at 78 px). The row after a separator keeps its place.
        (column.length ? `${column.map(col => `${col} > div > ${s("settings", "PagedSettingsDialog_PageListItem") || s("settings", "PageListItem") || "div"}:first-child`).join(",")}{${imp({ "margin-top": `${SETTINGS_LIST_TOP_PX}px` })}}` : "");
    } },
    // 3.3.13 (TV: Settings still Steam's blue on client 1794536281, no Settings surface in any snapshot): while Steam's
    // route is Settings (coreUi.ts, data-core-route), Steam's unhashed dialog layers are black and its focused fields get
    // Core's bar, whatever the class map found. The snapshot now records the page ("settings" surface) to confirm.
    { id: "settings-route", needs: [], css: () => {
      const on = (sel: string) => `${ROOT} :where([data-core-route="settings"] ${sel})`;
      // 3.3.15 (rest-of-pages review S1, TV photo of Settings > System: About's values one row below their labels, the
      // 24-hour clock's switch below its text). The 47 px rows (the snapshot: System Settings, About, Steam) are Steam's
      // inline fields whose control wraps under the label when the row is too narrow, and the row keeps its 47 px, so a
      // wrapped value lands on the next row. Their label and control stay on one line: the label column shrinks (its
      // text may wrap inside it), the control keeps its width at the right. Settings only.
      const fieldRow = on(".DialogBody .DialogControlsSection > [class]:is(.Panel, .Focusable)");
      // 3.4.17 (tour 3.4.16 U1: Steam Settings and every Core page in it flat black, the stars probe at
      // DialogContent_InnerWidth): only the dialog itself is black (the Starfield host, its canvas behind its content);
      // every layer inside it is clear, so nothing black sits between the stars and the page.
      const layers = [".ModalPosition_Content", ".PagedSettingsDialog"];
      const inner = [".DialogContent", ".DialogContent_InnerWidth", ".DialogBody", ".DialogContentTransition", ".PagedSettingsDialog_PageListColumn", ".PagedSettingsDialog_PageContent"];
      return `${layers.map(on).join(",")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none" })}}` +
        `${inner.map(on).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
        `${fieldRow}{${imp({ "flex-wrap": "nowrap", "align-items": "center" })}}` +
        // 3.3.15 (S2): Core's line under the Updates heading (coreSteamSettingsGuard.ts): steel, Core's medium size.
        `${ROOT} .core-settings-update-line{${imp({ display: "block", color: C.steel, "font-size": "13.6px", "line-height": "20px", padding: "8px 16px", "background-color": C.gunmetal })}}` +
        `${fieldRow} > :first-child:not(:last-child){${imp({ flex: "1 1 auto", "min-width": "0" })}}` +
        `${fieldRow} > :last-child:not(:first-child){${imp({ flex: "0 0 auto", width: "auto", "max-width": "60%", "margin-left": "auto", "margin-top": "0" })}}` +
        `${on(".DialogButton")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel })}}` +
        `${on(".DialogButton:is(.gpfocus)")}{${imp(FOCUS_UNDER)}}`;
    } },
    // 3.3.14 (item 8): the weather reading (Weather-Project's badge) leaves the top bar while a game runs, on the same
    // signal as Core's date (Steam's Quick Access header, which exists only then); it comes back when the game ends.
    { id: "weather-in-game", needs: [], css: () =>
      `${WEATHER_BADGE_SELECTORS.map(sel => `${ROOT} ${sel}:is([${CORE_IN_GAME_HEADER_ATTRIBUTE}] *)`).join(",")}{${imp({ display: "none" })}}` },
    // 3.3.14 (item 5, TV photo of Decky's General page: light blue-grey rows): Decky's own settings (General, Plugins,
    // Developer, Testing) are Steam's unhashed dialog parts (DialogBody, DialogControlsSection, Field) inside Steam's
    // settings sidebar, under /decky/settings (data-core-page="decky-settings"): neither Settings' route rule nor the
    // fallback reached them. Black page (the Starfield shows through: the settings hosts), gunmetal square rows, the
    // focused row raised with the square crimson bar, section headers steel small caps; buttons and dropdowns raised;
    // switches stay crimson (toggles).
    { id: "decky-settings", needs: [], css: s => {
      // The page condition sits on the target (":is([data-core-page] *)"): every selector starts with the root, and it
      // out-ranks Steam's own two-class rules for these parts.
      const on = (sel: string) => `${ROOT} ${sel}:is([${CORE_PAGE_ATTRIBUTE}="decky-settings"] *)`;
      const clear = [".DialogBody", ".DialogContent", ".DialogContent_InnerWidth", ".DialogContentTransition", ".DialogControlsSection", ".PagedSettingsDialog_PageContent"].map(on);
      // Rows: Steam's dialog field (its class map), else the unhashed Field class.
      const rows = [s("gamepaddialog", "Field"), ".Field"].filter(Boolean).map(sel => on(`.DialogBody ${sel}`));
      const controls = [".DialogButton", ".DialogDropDown", ".DialogInput"].map(on);
      return `${clear.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent", "backdrop-filter": "none" })}}` +
        // 3.4.15 (item 18, option B): Settings' rows sit on the Starfield (no gunmetal box each); focused, the standard's row.
        `${rows.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0", "margin-bottom": "2px" })}}` +
        `${rows.map(sel => `${sel}::before,${sel}::after`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0" })}}` +
        `${rows.map(sel => `${sel}:is(.gpfocus,.gpfocuswithin,:focus-visible)`).join(",")}{${imp(FOCUS_ROW)}}` +
        `${on(".DialogControlsSectionHeader")}{${imp({ color: C.steel, "letter-spacing": "0.1em", "text-transform": "uppercase", "background-color": "transparent", "border-color": C.gunmetal })}}` +
        `${controls.join(",")}{${imp({ "background-color": C.raised, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0" })}}` +
        `${controls.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`).join(",")}{${imp(FOCUS_UNDER)}}`;
    } },
    // 3.3.13 (item 11): the Steam avatar in the top bar inside a thin gunmetal ring (the Core logo's), with the download
    // arc, Jarvis's listening glow, the Canon Events colour hook and the low-battery pip (coreAvatarRing.ts). Steam's
    // online dot is steel, never Steam's blue.
    { id: "avatar-ring", needs: [["header", "Header"]], css: s => {
      const avatar = `${s("header", "Header")} .avatarHolder`;
      // 3.4.27 (AS1, 01-home.json: html carries data-core-dl, the arc svg [data-core-avatar-arc] sits in .avatarHolder with
      // computed display none): the state was wrapped in :where(), which weighs nothing, so every state rule lost to the
      // base rule it should override (both !important). coreAvatarRing.ts sets the state on <html>, so the state is read
      // from it as an ancestor with weight: <avatar>:is([data-core-dl] *) outranks <avatar> by one attribute (:is takes its
      // argument's weight; :where took none).
      // (Written here, not imported: core3427Core.ts avatarStateSelector3427 is the same rule, for its tests and checks.)
      const when = (attribute: string, tail = "") => `${ROOT} ${avatar}:is([${attribute}] *)${tail}`;
      // 3.3.14 (TV photo: the avatar in a light rectangular box, its square picture showing behind a dark ring that sat
      // off centre): every top-bar element holding the avatar (Steam's account button and its wrappers) has no fill,
      // frame or focus box; the picture fills the 32 px holder and is clipped to a circle on the picture itself (the
      // holder does not clip, so Core's arc and the battery pip outside it stay whole); the ring is centred on that
      // circle. Focus: the avatar lifts and its ring turns steel (no box).
      const holders = `${ROOT} ${s("header", "Header")} :is(.Panel,.Focusable,button,div):has(.avatarHolder)`;
      const picture = `${ROOT} ${avatar} :is(img,picture,video)`;
      const focused = `${ROOT} ${s("header", "Header")} :is(.gpfocus,:focus-visible):has(.avatarHolder) .avatarHolder,${ROOT} ${s("header", "Header")} .avatarHolder:is(.gpfocus,:focus-visible)`;
      // 3.3.15 (Home review F3/F4): the ring is drawn inside the 32 px box (a 2 px border around a 28 px picture), so
      // nothing reaches outside the 40 px bar that Steam's GamepadMode layer clips; no lift (it pushed the ring out of
      // the bar). Focus: the ring turns crimson and the picture brightens (never a white outline ring).
      // Library review (nitpick): Steam's account button inherits a salmon text colour (#EF806C, its persona state),
      // which the ring's currentColor parts picked up; steel now.
      return `${holders},${holders}::before,${holders}::after{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", border: "0", filter: "none", color: C.steel })}}` +
        `${ROOT} ${avatar}{${imp({ position: "relative", width: `${AVATAR_RING.sizePx}px`, height: `${AVATAR_RING.sizePx}px`, "min-width": `${AVATAR_RING.sizePx}px`, "box-sizing": "border-box",
          "border-radius": "50%", "background-color": "transparent", "background-image": "none", "box-shadow": "none", padding: "0", margin: "0",
          border: `${AVATAR_RING.widthPx}px solid var(--core-event-ring, ${C.gunmetal})`, outline: "none", translate: "none", transform: "none", transition: "border-color 120ms ease-out" })}}` +
        `${ROOT} ${avatar} :not(svg):not(svg *):not(img):not(picture):not(video){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", "border-radius": "50%" })}}` +
        `${picture}{${imp({ position: "absolute", inset: "0", width: "100%", height: "100%", "max-width": "100%", "max-height": "100%", margin: "0", padding: "0", border: "0",
          "box-shadow": "none", "border-radius": "50%", "object-fit": "cover", transform: "none", "clip-path": "circle(50% at 50% 50%)", transition: "filter 120ms ease-out" })}}` +
        `${focused}{${imp({ translate: "none", transform: "none", outline: "none", "border-color": C.crimson })}}` +
        // 3.4.10: the avatar is art: its own ring turning crimson is its tile form; the picture is not brightened.
        // The download arc is Core's own svg inside the avatar (coreAvatarRing.ts draws its length), shown only while
        // something downloads; it lies on the ring, inside the box.
        `${ROOT} ${avatar} [data-core-avatar-arc]{${imp({ position: "absolute", inset: `-${AVATAR_RING.widthPx}px`, width: `calc(100% + ${2 * AVATAR_RING.widthPx}px)`, height: `calc(100% + ${2 * AVATAR_RING.widthPx}px)`, "pointer-events": "none", display: "none", overflow: "visible", "z-index": "1" })}}` +
        `${when("data-core-dl", " [data-core-avatar-arc]")}{${imp({ display: "block" })}}` +
        // 3.4.15 (item 19): while a game downloads, its icon fills the circle in place of the avatar (the ::after over the
        // picture) and the ring under the arc is the arc's track; the avatar comes back with the last byte.
        // 3.4.19 (W17): the icon crossfades with the avatar over AVATAR_DL_FADE_MS (always drawn, transparent at rest; the
        // runtime keeps the icon for the fade before it lets it go); paused, the ring is steel and the icon dimmed.
        `${ROOT} ${avatar}::after{${imp({ content: '""', position: "absolute", inset: "0", "border-radius": "50%", "background-color": C.black, "background-image": `var(${"--core-dl-icon"}, none)`,
          "background-size": "cover", "background-position": "center", display: "block", opacity: "0", transform: "scale(1.08)", "pointer-events": "none", "z-index": "0",
          transition: `opacity ${AVATAR_DL_FADE_MS}ms ease, transform ${AVATAR_DL_FADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1), filter 180ms ease` })}}` +
        `${ROOT} ${avatar}:not(:where([data-core-dl-icon] *, [data-core-dl-fading] *))::after{${imp({ display: "none" })}}` +
        `${when("data-core-dl-icon", "::after")}{${imp({ opacity: "1", transform: "none" })}}` +
        `${when("data-core-dl-paused", "::after")}{${imp({ filter: "grayscale(0.6) brightness(0.65)" })}}` +
        `${when("data-core-dl-paused", " [data-core-avatar-arc] circle")}{${imp({ stroke: AVATAR_DL_PAUSED_STROKE })}}` +
        `@media (prefers-reduced-motion: reduce){${ROOT} ${avatar}::after{${imp({ transition: "none" })}}}` +
        // 3.4.18 (V27b): never drawn (the avatar's circle is the download's place).
        `${ROOT} [data-core-header-download]{${imp({ display: "none" })}}` +
        // Jarvis listening: the ring turns crimson (Core's sheet draws no blurred glow; Jarvis's orb in the top bar is
        // hidden while Jarvis is idle, so the ring is the listening sign).
        `${when("data-core-listening")}{${imp({ "border-color": C.crimson })}}` +
        `${ROOT} ${avatar}::before{${imp({ content: '""', position: "absolute", left: "50%", bottom: `-${AVATAR_RING.pipBelowPx}px`, width: "10px", height: "3px", translate: "-50% 0", "background-color": C.crimson, "border-radius": SQUARE, display: "none", "pointer-events": "none" })}}` +
        `${when("data-core-battery-low", "::before")}{${imp({ display: "block" })}}` +
        // 3.3.15 (Home review P4): Steam's online-status strip beside the avatar (a 3 x 32 px blue bar) is hidden.
        `${ROOT} ${s("header", "Header")} .avatarStatus{${imp({ display: "none" })}}` +
        // 3.3.15 (F3): nothing in the top bar lifts on focus (a lift pushes it out of the clipped bar); it brightens.
        // 3.4.10: top-bar items are a row of their own: FOCUS_UNDER (grey plate, crimson line underneath), never a lift.
        `${ROOT} ${s("header", "Header")} .Focusable:is(.gpfocus,:focus-visible):not(input):not(:has(input)):not(:has(.avatarHolder)){${imp({ ...FOCUS_UNDER, "border-radius": CONTROL })}}`;
    } },
    // 3.3.13 (item 23): the base look for Steam's pages without a rule of their own (coreChromeState.ts, needsFallback):
    // the layers coreUi.ts marks are black; Steam's unhashed buttons, inputs and dropdowns gunmetal, raised with the
    // crimson bar on focus; links crimson text. Toggles are crimson-on everywhere already (toggles).
    { id: "fallback-pages", needs: [], css: () => {
      const on = (sel: string) => `${ROOT} :where([data-core-fallback] ${sel})`;
      return `${ROOT} [data-core-fallback-layer]{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "backdrop-filter": "none", "border-color": C.gunmetal })}}` +
        `${[".DialogButton", ".DialogInput", ".DialogDropDown", "input[type=text]", "input[type=search]"].map(on).join(",")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-color": C.gunmetal, "box-shadow": "none", "border-radius": CONTROL })}}` +
        `${[".DialogButton:is(.gpfocus)", ".DialogDropDown:is(.gpfocus)", ".DialogInput:focus"].map(on).join(",")}{${imp(FOCUS_UNDER)}}` +
        `${on("a")}{${imp({ color: C.crimsonText })}}`;
    } },
    // 3.3.10: Settings' text (its own module): sub-headers steel small caps, body steel, descriptions hint grey, links
    // crimson text; Settings' own buttons gunmetal with the square crimson bar on focus.
    { id: "settings-text", needs: [["settingstext", "SettingsDialogSubHeader"]], css: s => {
      const k = (key: string) => s("settingstext", key) ? `${ROOT} ${s("settingstext", key)}` : "";
      const button = k("SettingsDialogButton");
      return `${k("SettingsDialogSubHeader")}{${imp({ color: C.steel, "letter-spacing": "0.1em", "text-transform": "uppercase", "background-color": "transparent", "background-image": "none" })}}` +
        [k("SettingsDialogBodyText")].filter(Boolean).map(sel => `${sel}{${imp({ color: C.steel })}}`).join("") +
        [k("SettingsDialogDescriptionText")].filter(Boolean).map(sel => `${sel}{${imp({ color: C.hint })}}`).join("") +
        [k("SettingsDialogLink")].filter(Boolean).map(sel => `${sel}{${imp({ color: C.crimsonText })}}`).join("") +
        (button ? `${button}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` +
          `${button}:is(.gpfocus,:focus-visible){${imp(FOCUS_UNDER)}}` : "");
    } },
    // 3.3.10: Steam's global dialogs (unhashed classes: confirm dialogs, the modal box around them) gunmetal with the float
    // radius, never the grey-blue gradient; their DialogButtons follow the Quick Access row look.
    { id: "steam-dialogs", needs: [], css: () => {
      // 3.4.13 polish (the UI Tour's results in a blue-grey frame on the TV): a dialog Core draws itself is not one of
      // Steam's, so its frame is cleared instead of painted, and its buttons are its own.
      const own = `:has([${CORE_OWN_DIALOG_ATTRIBUTE}])`;
      const box = [`.GenericConfirmDialog${CORE_UI_BOOST}:not(${own})`, `.ModalPosition_Content:not(${own}) .DialogContent${CORE_UI_BOOST}`].map(sel => `${ROOT} ${sel}`);
      const buttons = box.map(sel => `${sel} .DialogButton:not([style*="background"])`);
      const frame = [".ModalPosition_Content", ".DialogContent", ".DialogContent_InnerWidth", ".DialogBody", ".GenericConfirmDialog"]
        .map(sel => `${ROOT} .ModalPosition_Content${own}${CORE_UI_BOOST}${sel === ".ModalPosition_Content" ? "" : ` ${sel}${CORE_UI_BOOST}`}`);
      return `${box.join(",")}{${imp({ "background-color": C.gunmetal, "background-image": "none", "box-shadow": `inset 0 0 0 1px ${C.raised}`, "border-radius": FLOAT, color: C.steel })}}` +
        `${buttons.join(",")}{${imp({ "background-color": C.raised, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` +
        `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(FOCUS_UNDER)}}` +
        `${frame.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", padding: "0" })}}`;
    } },
    // 3.3.12: Steam's own updater controls in Settings > System (Check For Updates, the client beta / channel picker) are
    // hidden: Steam's updater bypasses Core's SteamUpdateHold gate. coreSteamSettingsGuard.ts finds them by what they do
    // (their handlers call Steam's update or beta functions), never by their text, and marks their rows. Core's own
    // Steam update card (Quick Access) is not in Settings and is never marked.
    { id: "steam-updater-hidden", needs: [], css: () =>
      `${ROOT} [${CORE_STEAM_UPDATER_ATTRIBUTE}]{${imp({ display: "none" })}}` },
    // Toggles (gamepaddialog's copy with On, and the small toggle map): the rail gunmetal, crimson when on, a white knob.
    // 3.4.16 (owner's rule): every toggle Core draws or restyles is Steam's own ToggleField: Steam's component, shape, size,
    // track and knob geometry and animation. This one rule recolours it in Core's colours (CORE_TOGGLE) everywhere: on,
    // a crimson track with a white knob; off, the raised gunmetal track with a light (platinum) knob. Only colours are
    // written here, never a size, radius, transform or position, and no ring around the toggle itself (a focused row
    // carries the focus). The UI Tour's toggle probe (coreUiChecks.ts checkToggles) checks the class, the size and these.
    { id: "toggles", needs: [], needsAny: [["gamepaddialog", "ToggleRail"], ["toggle", "ToggleRail"]], css: s => {
      const out: string[] = [];
      for (const map of ["gamepaddialog", "toggle"] as CoreUiMapName[]) {
        if (!s(map, "ToggleRail")) continue;
        const rail = `${ROOT} ${s(map, "ToggleRail")}`;
        out.push(`${rail}{${imp({ "background-color": CORE_TOGGLE.offTrack, "background-image": "none", "box-shadow": "none" })}}`);
        if (s(map, "ToggleSwitch")) out.push(`${ROOT} ${s(map, "ToggleSwitch")}{${imp({ "background-color": CORE_TOGGLE.offKnob, "background-image": "none", "box-shadow": "none" })}}`);
        if (s(map, "Toggle")) out.push(`${ROOT} ${s(map, "Toggle")},${ROOT} ${s(map, "Toggle")}:is(.gpfocus,:focus,:focus-visible){${imp({ outline: "none", "box-shadow": "none" })}}`);
        // 3.3.13 (TV: Quick Access's switches still Steam's blue when on): the On class of either map (the small toggle
        // module carries its own), on the toggle or the rail, and Steam's fill in the rail's pseudo-elements too.
        for (const on of [...new Set([s("gamepaddialog", "On"), s(map, "On")].filter(Boolean))]) {
          const lit = [...(s(map, "Toggle") ? [`${ROOT} ${s(map, "Toggle")}${on} ${s(map, "ToggleRail")}`] : []), `${rail}${on}`];
          out.push(`${lit.join(",")}{${imp({ "background-color": CORE_TOGGLE.onTrack, "background-image": "none", "border-color": CORE_TOGGLE.onTrack })}}`);
          out.push(`${lit.map(sel => `${sel}::before,${sel}::after`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}`);
          if (s(map, "Toggle") && s(map, "ToggleSwitch")) out.push(`${ROOT} ${s(map, "Toggle")}${on} ${s(map, "ToggleSwitch")}{${imp({ "background-color": CORE_TOGGLE.onKnob })}}`);
        }
        out.push(`${rail}::before,${rail}::after{${imp({ "background-image": "none", "box-shadow": "none" })}}`);
        // 3.4.22 (Z21): the Toggle around the rail never paints a box of its own (the 3.4.21 crimson rectangle was the
        // Toggle filled by the checkbox look, radius 4 px): clear, whatever else reaches it; the rail stays Steam's pill.
        if (s(map, "Toggle")) out.push(`${ROOT} ${s(map, "Toggle")}${CORE_UI_BOOST.repeat(2)},${ROOT} ${s(map, "Toggle")}${CORE_UI_BOOST.repeat(2)}:is([aria-checked],.gpfocus,:focus-visible){${imp({ "background-color": "transparent", "background-image": "none", "border-color": "transparent", "box-shadow": "none" })}}`);
      }
      return out.join("");
    } },
    // 3.4.5 (approved): every slider Core styles (Quick Access > Core's volume, Settings > Controller's feedback intensity,
    // any Steam page Core skins): the fill Core crimson up to the value (Steam's own --normalized-slider-value), the rest
    // of the track gunmetal raised, the knob platinum; native range inputs crimson too.
    { id: "sliders", needs: [["slider", "SliderTrack"]], css: s => {
      const out: string[] = [`${ROOT} input[type="range"]{${imp({ "accent-color": C.crimson })}}`];
      const k = (key: string) => s("slider", key) ? `${ROOT} ${s("slider", key)}` : "";
      if (k("SliderTrack")) {
        const value = "calc(var(--normalized-slider-value, 0) * 100%)";
        out.push(`${k("SliderTrack")}{${imp({ "background-color": C.raised, "background-image": `linear-gradient(90deg, ${C.crimson} 0%, ${C.crimson} ${value}, ${C.raised} ${value}, ${C.raised} 100%)`, "box-shadow": "none", border: "0" })}}`);
        out.push(`${k("SliderTrack")}::before,${k("SliderTrack")}::after{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}`);
      }
      if (k("SliderTrackDark")) out.push(`${k("SliderTrackDark")}{${imp({ "background-color": C.raised })}}`);
      if (k("SliderHandle")) out.push(`${k("SliderHandle")}{${imp({ "background-color": C.steel, "background-image": "none", "border-color": C.steel, "box-shadow": "none" })}}`);
      if (k("SliderNotchTick")) out.push(`${k("SliderNotchTick")}{${imp({ "background-color": C.raised })}}`);
      if (k("TickActive")) out.push(`${k("TickActive")}{${imp({ "background-color": C.crimson })}}`);
      return out.join("");
    } },
    // 3.4.22 (Z27, Vonn's video: Quick Access > Core's TV volume slider, focused, fell back to Steam's: no crimson fill, a
    // grey dotted notch track, Steam's chunky square thumb, and the row lost its crimson bar). ControlCenter.tsx's slider
    // rules used [class*="Slider..."] substrings, which never match Steam's hashed classes, and :focus-within, which
    // Steam's gamepad focus (.gpfocus) does not set. Core's slider in Core's own Quick Access rows, rest and focused
    // alike, from the slider class map: the crimson fill to the value (Steam's --normalized-slider-value), no notches,
    // a round 15 px white knob; the row (Core's .ph-quick-volume-row / .ph-quick-slider) takes the row focus (#4B545D
    // plate, 3 px crimson bar in its gutter) and Steam's field inside it draws nothing of its own.
    { id: "quick-slider-3422", needs: [["slider", "SliderTrack"]], css: s => {
      const z = ":not(#core-z27)";
      const scopes = [`${ROOT} .ph-controls .ph-quick-slider${z}`];
      const at = (key: string, map: CoreUiMapName = "slider") => s(map, key) ? scopes.map(scope => `${scope} ${s(map, key)}`) : [];
      const both = (list: string[]) => list.join(",");
      const value = "calc(var(--normalized-slider-value, 0) * 100%)";
      const track = at("SliderTrack"), handle = at("SliderHandle"), notches = [...at("SliderNotchContainer"), ...at("SliderNotch"), ...at("SliderNotchTick")];
      const rows = [`${ROOT} .ph-controls .ph-quick-volume-row${z}`, `${ROOT} .ph-controls :is([data-core-quick-panel="display"],[data-core-quick-panel="tv"],[data-core-quick-panel="game"]) .ph-quick-slider${z}`];
      const focused = rows.flatMap(row => [`${row}:has(.gpfocus)`, `${row}:focus-within`]);
      return (track.length ? `${both(track)},${both(track.map(sel => `${sel}:is(.gpfocus *,.gpfocuswithin *)`))}{${imp({ height: "4px", "border-radius": "2px", border: "0", "box-shadow": "none", "background-color": C.raised,
          "background-image": `linear-gradient(90deg, ${C.crimson} 0%, ${C.crimson} ${value}, ${C.raised} ${value}, ${C.raised} 100%)` })}}` +
          `${both(track.flatMap(sel => [`${sel}::before`, `${sel}::after`]))}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0" })}}` : "") +
        (notches.length ? `${both(notches)}{${imp({ display: "none" })}}` : "") +
        (handle.length ? `${both(handle)},${both(handle.map(sel => `${sel}:is(.gpfocus *,.gpfocuswithin *)`))}{${imp({ width: "15px", height: "15px", "min-width": "15px", "min-height": "15px", "border-radius": "50%",
          "background-color": C.white, "background-image": "none", border: "0", "box-shadow": "none", outline: "none", transform: "none", scale: "none" })}}` +
          `${both(handle.flatMap(sel => [`${sel}::before`, `${sel}::after`]))}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", border: "0", display: "none" })}}` : "") +
        `${focused.join(",")}{${imp({ ...FOCUS_ROW, "border-bottom-color": "transparent" })}}` +
        (s("gamepaddialog", "Field") ? `${rows.map(row => `${row} ${s("gamepaddialog", "Field")}`).join(",")},${rows.map(row => `${row} ${s("gamepaddialog", "Field")}:is(.gpfocus,.gpfocuswithin,:focus-visible)`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "padding-left": "0" })}}` : "");
    } },
    // ---- 3.4.23 (AC12, Vonn's photo 7094646c: Quick Access > Core's TV volume knob sat ~4 px above the track) ----
    // quick-slider-3422 made the track 4 px and the knob 15 px, but Steam keeps placing the knob for its own sizes (the
    // handle top-anchored in a container sized for Steam's knob), so its centre rose off the track's midline. In Core's
    // Quick Access sliders the control is a 16 px band with the track on its midline (6 px down, 4 px tall), the handle's
    // container spans the band and centres the knob vertically; nothing horizontal (Steam's own value position) changes.
    // The tour measures it (coreUiChecks.ts quickSliderKnob: knob centre within 2 px of the track's midline).
    { id: "quick-slider-3423", needs: [["slider", "SliderTrack"], ["slider", "SliderHandle"]], css: s => {
      const z = ":not(#core-ac12)";
      const scope = `${ROOT} .ph-controls .ph-quick-slider${z}`;
      const at = (key: string) => s("slider", key) ? `${scope} ${s("slider", key)}` : "";
      const control = at("SliderControl"), track = at("SliderTrack"), holder = at("SliderHandleContainer"), handle = at("SliderHandle");
      return (control ? `${control}{${imp({ position: "relative", height: `${AC12_SLIDER.bandPx}px`, "min-height": `${AC12_SLIDER.bandPx}px`, "padding-top": "0", "padding-bottom": "0" })}}` : "") +
        `${track}{${imp({ position: "absolute", left: "0", right: "0", width: "auto", top: `${(AC12_SLIDER.bandPx - AC12_SLIDER.trackPx) / 2}px`, bottom: "auto", height: `${AC12_SLIDER.trackPx}px`, margin: "0" })}}` +
        (holder ? `${holder}{${imp({ top: "0", bottom: "0", height: "auto", "margin-top": "0", "margin-bottom": "0", display: "flex", "align-items": "center" })}}` : "") +
        `${handle}{${imp({ top: "auto", bottom: "auto", "margin-top": "0", "margin-bottom": "0", "align-self": "center", translate: "none" })}}`;
    } },
    // 3.4.5 (approved): one checkbox everywhere Core styles (Steam Settings' boxes such as 24-hour clock, Core's pages,
    // plugin pages): square, raised, crimson with a white tick when on, the crimson bar on focus. A toggle (its rail) is
    // never taken for a checkbox.
    // 3.4.6 (queue 5: Steam Settings' 24-hour clock and The Collector's Skip Preview were still Steam's white squares):
    // those are Steam's DialogCheckbox (the unhashed .DialogCheckbox, .Active when ticked, @decky/ui's DialogCheckbox),
    // neither an input nor a role="checkbox": now styled too, and the rule no longer waits for a class map (a plugin's
    // page or a dialog window may have none). Its tick is Steam's own SVG, painted white on the crimson box.
    // 3.4.22 (Z21, Vonn's photo: toggles crimson RECTANGLES with a round knob again). The 3.4.21 snapshot shows why: the
    // rail (ToggleRail) is Steam's pill (radius 9001px) and the knob round, but the Toggle around them, role="checkbox"
    // aria-checked="true", computed crimson with a 4 px radius: this rule's role checkbox look, whose toggle exclusion
    // was [class*="Toggle"], a substring Steam's hashed class names never contain. The exclusion is now the class map's
    // own Toggle, ToggleRail and ToggleSwitch (both maps), and the substring stays only for plugin markup that spells it.
    { id: "checkboxes", needs: [], css: s => {
      const toggleParts = (["gamepaddialog", "toggle"] as CoreUiMapName[]).flatMap(map => ["Toggle", "ToggleRail", "ToggleSwitch"].map(key => s(map, key))).filter(Boolean);
      const notToggle = `:not(:has([class*="Toggle"])):not([class*="Toggle"])${toggleParts.length ? `:not(:is(${toggleParts.join(",")})):not(:has(${toggleParts.join(",")}))` : ""}`;
      const native = `${ROOT} input[type="checkbox"]`, role = `${ROOT} [role="checkbox"]${notToggle}`;
      const steam = `${ROOT} .DialogCheckbox`;
      const steamOn = `${steam}:is(.Active,[aria-checked="true"])`;
      const box = { width: "22px", height: "22px", "min-width": "22px", "background-color": C.raised, "background-image": "none", border: "0", "border-radius": SMALL, "box-shadow": "none", outline: "none" };
      return `${steam}{${imp(box)}}${steam} svg{${imp({ color: "transparent", fill: "transparent", stroke: "transparent" })}}` +
        `${steamOn}{${imp({ "background-color": C.crimson })}}${steamOn} svg,${steamOn} svg *{${imp({ color: C.white, fill: C.white, stroke: C.white })}}` +
        `${steam}.Disabled{${imp({ opacity: "0.45" })}}` +
        // 3.4.15 (item 32): only a checkbox that has the focus itself shows it; one inside a focused row draws nothing (the
        // row's fill and bar say it), never a ring around it.
        `${steam}:is(.gpfocus,:focus-visible):not(:is(.gpfocus,.gpfocuswithin) *){${imp({ "box-shadow": focusRingShadow(C.crimson) })}}` +
        `${ROOT} .DialogCheckbox_Container:is(.gpfocus,:focus-visible) .DialogCheckbox,${ROOT} .Focusable:is(.gpfocus,:focus-visible) > .DialogCheckbox{${imp({ "box-shadow": "none", outline: "none" })}}` +
      // The tick is drawn with borders (no image): two white strokes on the crimson box.
        `${native}{${imp({ appearance: "none", "-webkit-appearance": "none", width: "22px", height: "22px", position: "relative", "background-color": C.raised, "background-image": "none", border: "0", "border-radius": SMALL, "box-shadow": "none", "vertical-align": "middle" })}}` +
        `${native}:checked{${imp({ "background-color": C.crimson })}}` +
        `${native}:checked::after{${imp({ content: '""', position: "absolute", left: "7px", top: "3px", width: "6px", height: "11px", border: `solid ${C.white}`, "border-width": "0 2.5px 2.5px 0", transform: "rotate(45deg)" })}}` +
        `${role}{${imp({ "border-radius": SMALL, "border-color": C.raised, "box-shadow": "none" })}}` +
        `${role}[aria-checked="true"]{${imp({ "background-color": C.crimson, "border-color": C.crimson, color: C.white })}}` +
        `${role}[aria-checked="true"] svg{${imp({ color: C.white, fill: C.white })}}` +
        `${native}:is(.gpfocus,:focus-visible):not(:is(.gpfocus,.gpfocuswithin) *),${role}:is(.gpfocus,:focus-visible):not(:is(.gpfocus,.gpfocuswithin) *){${imp({ outline: "none", "box-shadow": focusRingShadow(C.crimson) })}}`;
    } },
    { id: "downloads-page", needs: [["downloads", "DownloadsPage"]], css: s => {
      const d = (key: string) => s("downloads", key) ? `${ROOT} ${s("downloads", key)}` : "";
      const item = d("SectionItem");
      const page = d("DownloadsPage");
      // 3.3.12 (TV: Downloads still in Steam's blue): the page is a Starfield host (CORE_UI_HOSTS "downloads"); every layer
      // between it and the items is clear; the items gunmetal; Steam's focus animations off; the page's buttons (pause,
      // remove, patch notes...) gunmetal with the crimson bar on focus; headers steel, counts hint grey, rules gunmetal.
      const clear = ["TopSection", "ItemLists", "SectionList", "ItemListWrapper", "Section", "SectionItemWrapper", "SectionItemContent", "SectionItemCenter",
        "SectionItemColumn", "SectionItemButtons", "Empty", "EmptyQueue"].map(d).filter(Boolean);
      const anims = ["ItemFocusAnim-darkerGrey", "ItemFocusAnim-darkGrey"].map(d).filter(Boolean);
      // 3.4.18 (V27c: Clear All and the scheduled item's download button still Steam's blue): every button on the page.
      const buttons = [`${page} .DialogButton`, d("Button"), d("PauseResumeButton"), d("RemoveAllButton"), d("RemoveFromQueue"), d("AutoUpdateSettings"), d("PatchNotes"), d("Throttle")].filter(Boolean);
      return `${page}{${imp(SOLID_BLACK)}}` +
        // 3.4.19 (W17, Gemini's Downloads spec, reconciled with V27c): Steam's blue variables on the page are Core's
        // crimson; the active download's banner is a flat dark backing with a subtle hairline (no gradient); the graph is
        // recoloured whichever way Steam draws it (an svg's blue fill and stroke; a canvas turned from Steam's blue to
        // crimson); status text is plain text, never a cut pill.
        `${page}{${imp({ "--gpSystemLightBlue": C.crimson, "--gpColor-Blue": C.crimson, "--gpStoreBlue": C.crimson })}}` +
        `${page} :is([class*="HeaderBackground"],[class*="ActiveDownload"]):not(.DialogButton){${imp({ "background-color": DOWNLOADS_BANNER_FILL, "background-image": "none", "box-shadow": "none", "border-bottom": `1px solid ${NAV_DIVIDER}` })}}` +
        `${page} :is([class*="Graph"],[class*="Chart"]) canvas{${imp({ filter: "hue-rotate(146deg) saturate(0.85)" })}}` +
        `${page} svg :is([fill*="1a9fff" i],[fill*="26, 159, 255"],[fill*="26,159,255"]){${imp({ fill: C.crimson })}}` +
        `${page} svg :is([stroke*="1a9fff" i],[stroke*="26, 159, 255"],[stroke*="26,159,255"]){${imp({ stroke: C.crimson })}}` +
        `${page} :is(${[d("SectionItemStatus"), d("SectionItemStatusLine")].filter(Boolean).map(sel => sel.replace(`${ROOT} `, "")).concat('[class*="StatusLabel"]', '[class*="DownloadStatus"]').join(",")}){${imp({ "background-color": "transparent", "background-image": "none", padding: "0", overflow: "visible", "text-overflow": "clip", "white-space": "normal", "box-shadow": "none" })}}` +
        // 3.4.0 (UI Tour 29-downloads.png: an empty black screen): with nothing downloading and nothing queued, Core's
        // one message in the page's middle, over its stars (coreDownloads.ts syncDownloadsEmpty).
        `${page}:has(> .${DOWNLOADS_EMPTY_CLASS}){${imp({ position: "relative", "min-height": "100vh" })}}` +
        `${page} > .${DOWNLOADS_EMPTY_CLASS}{${imp({ position: "absolute", inset: "0", "z-index": "1", display: "flex", "flex-direction": "column", "align-items": "center", "justify-content": "center",
          gap: "10px", "pointer-events": "none", "text-align": "center", padding: "0 10vw" })}}` +
        `${page} > .${DOWNLOADS_EMPTY_CLASS}::before,${ROOT} [${DOWNLOADS_ROUTE_EMPTY}]::before{${imp({ content: '""', display: "block", width: "48px", height: "48px", background: `url("${CORE_RING_MARK}") center / contain no-repeat`, opacity: "0.5" })}}` +
        // 3.4.5: the empty screen's second line, and Steam's idle top area hidden while it is up (one message, not two).
        `${page} > .${DOWNLOADS_EMPTY_CLASS} > .${DOWNLOADS_EMPTY_CLASS}-body{${imp({ "font-size": "16px", "line-height": "1.45", color: C.hint, "max-width": "560px" })}}` +
        `${page}:has(> .${DOWNLOADS_EMPTY_CLASS}) [data-core-downloads-idle]{${imp({ visibility: "hidden" })}}` +
        `${page} > .${DOWNLOADS_EMPTY_CLASS} > span{${imp({ "font-family": "var(--core-font-display, inherit)", "font-size": "28px", "font-weight": "600", "letter-spacing": "0.04em", color: C.steel, "line-height": "1.2" })}}` +
        (clear.length ? `${clear.join(",")}{${imp({ ...CLEAR, "backdrop-filter": "none" })}}` : "") +
        (anims.length ? `${anims.join(",")}{${imp({ animation: "none", "background-image": "none" })}}` : "") +
        `${buttons.join(",")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", filter: "none" })}}` +
        // 3.4.18 (V27c): gunmetal at rest, crimson only with focus, the short white line underneath (the primary form).
        `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(FOCUS_PRIMARY)}}` +
        `${buttons.map(sel => `${sel}:is(.gpfocus,:focus-visible) *`).join(",")}{${imp({ color: C.white })}}` +
        // 3.4.18 (V27c): the "Update on launch" pills and other small labels drawn as pills: gunmetal, steel text.
        `${page} :is([class*="UpdateOnLaunch"],[class*="Pill"],[class*="Badge"],[class*="Tag"]):not(.DialogButton){${imp({ "background-color": C.gunmetal, "background-image": "none", "border-color": "transparent", color: C.steel, "box-shadow": "none" })}}` +
        // The section rules beside UP NEXT, SCHEDULED and COMPLETED, whatever draws them: the subtle grey divider.
        `${page} :is([class*="Rule"],[class*="Divider"],[class*="Separator"],hr){${imp({ "background-color": NAV_DIVIDER, "background-image": "none", "border-color": NAV_DIVIDER, "box-shadow": "none" })}}` +
        // The speed graph: a crimson line on a faint crimson fill; disk usage in platinum.
        `${page} :is([class*="Graph"],[class*="Chart"]) svg :is(path,polyline,line)[stroke]:not([stroke="none"]){${imp({ stroke: C.crimson })}}` +
        `${page} :is([class*="Graph"],[class*="Chart"]) svg path[fill]:not([fill="none"]){${imp({ fill: DOWNLOADS_GRAPH_FILL })}}` +
        `${page} [class*="Disk"]:not(:is([class*="Graph"],[class*="Chart"]) *),${page} [class*="Disk"]:not(:is([class*="Graph"],[class*="Chart"]) *) *{${imp({ color: C.steel })}}` +
        `${page} [class*="Disk"] [data-core-pal="accent"],${page} :is([class*="Graph"],[class*="Chart"]) svg [class*="Disk"][stroke]{${imp({ "background-color": C.steel, stroke: C.steel })}}` +
        // 3.4.18 (V27a: "Download" and "Patching f…" cut at the screen's right edge): the top area keeps the top bar's right
        // inset, and its right column may shrink instead of running past the edge.
        (d("TopSection") ? `${d("TopSection")}{${imp({ "padding-right": EDGE, "box-sizing": "border-box", "max-width": "100%" })}}${d("TopSection")} *{${imp({ "min-width": "0" })}}` +
          `${d("TopSection")} > :last-child{${imp({ "flex-shrink": "1" })}}` : "") +
        (d("Title") ? `${d("Title")}{${imp({ color: C.white })}}` : "") +
        [d("Name")].filter(Boolean).map(sel => `${sel}{${imp({ color: C.steel })}}`).join("") +
        [d("Count"), d("ContentType"), d("SectionItemStatus"), d("SectionItemStatusLine")].filter(Boolean).map(sel => `${sel}{${imp({ color: C.hint })}}`).join("") +
        (d("Rule") ? `${d("Rule")}{${imp({ "background-color": C.gunmetal, "background-image": "none", "border-color": C.gunmetal })}}` : "") +
        (item ? `${item}{${imp({ "background-color": "transparent", "background-image": "none", "border-radius": PANEL, "box-shadow": "none", color: C.steel })}}` +
          `${item}:is(.gpfocus,:focus-visible){${imp(FOCUS_ROW)}}` : "") +
        (d("HoverRing") ? `${d("HoverRing")}{${imp({ display: "none" })}}` : "") +
        (d("SectionTitle") ? `${d("SectionTitle")}{${imp({ color: C.steel, "letter-spacing": "0.1em", "text-transform": "uppercase" })}}` : "") +
        (d("ProgressBar") ? `${d("ProgressBar")}{${imp({ "background-color": C.raised, "background-image": "none" })}}${d("ProgressBar")} > *{${imp({ "background-color": C.crimson, "background-image": "none" })}}` : "") +
        // 3.3.15 (rest-of-pages review, approved): D1 nothing downloading: Steam's empty top area shrinks to Core's one
        // line (coreDownloads.ts); D2 a queued or scheduled row on one line (name and size, then the date and its icon at
        // the right, the size on Core's small text, not Steam's tiny one); D3 "Auto-updates enabled" clear of the
        // divider and of the right edge (its own black ground over the rule, the page's 38 px margin, never cut).
        // 3.3.15 (K3, TV 000121: the line sat at the very top left, under the top bar): the page starts at the screen's
      // top, so the line clears the bar (CORE_BACKING.barPx) before its own 16 px.
      (d("TopSection") ? `${d("TopSection")}[data-core-downloads-idle]{${imp({ height: "auto", "min-height": "0", "max-height": "none", flex: "0 0 auto", padding: `${CORE_BACKING.barPx + 16}px 38px 12px` })}}` +
          `${d("TopSection")}[data-core-downloads-idle] > :not(.core-downloads-line){${imp({ display: "none" })}}` +
          // 3.4.6 (queue 4): the idle area is Core's empty screen in small: the emblem, the line in Core's display face,
          // and (nothing next) the line about what shows up here, centred, over the page's stars.
          `${d("TopSection")}[data-core-downloads-idle]{${imp({ display: "flex", "justify-content": "center", "padding-bottom": "28px" })}}` +
          `${d("TopSection")} .core-downloads-line{${imp({ display: "flex", "flex-direction": "column", "align-items": "center", gap: "10px", "text-align": "center", color: C.steel,
            "font-family": "var(--core-font-display, inherit)", "font-size": "24px", "font-weight": "600", "letter-spacing": "0.04em", "line-height": "1.25", "max-width": "760px" })}}` +
          `${d("TopSection")} .core-downloads-line::before{${imp({ content: '""', display: "block", width: "40px", height: "40px", background: `url("${CORE_RING_MARK}") center / contain no-repeat`, opacity: "0.5" })}}` +
          `${d("TopSection")} .core-downloads-line[data-core-body]::after{${imp({ content: "attr(data-core-body)", display: "block", "font-family": "Motiva Sans, Segoe UI, sans-serif", "font-size": "16px", "font-weight": "400",
            "letter-spacing": "0", color: C.hint, "line-height": "1.45" })}}` : "") +
        (d("SectionItemContent") ? `${d("SectionItemContent")}{${imp({ display: "flex", "flex-wrap": "nowrap", "align-items": "center" })}}` : "") +
        (d("SectionItemColumn") ? `${d("SectionItemColumn")}{${imp({ "flex-direction": "row", "align-items": "center", gap: "12px", "white-space": "nowrap" })}}` : "") +
        (d("SectionItemStatus") ? `${d("SectionItemStatus")}{${imp({ "white-space": "nowrap", "font-size": "13.6px" })}}` : "") +
        (d("ContentType") ? `${d("ContentType")}{${imp({ "font-size": "12px" })}}` : "") +
        (d("AutoUpdateSettings") ? `${d("AutoUpdateSettings")}{${imp({ position: "relative", "z-index": "1", "margin-right": "38px", "padding-left": "12px", "padding-right": "12px",
          "white-space": "nowrap", "max-width": "calc(100% - 76px)", overflow: "visible", "box-sizing": "border-box", "flex-shrink": "0" })}}` : "");
    } },
    { id: "download-bar", needs: [["downloadbar", "BottomBar"]], css: s => {
      const b = (key: string) => s("downloadbar", key) ? `${ROOT} ${s("downloadbar", key)}` : "";
      return `${b("BottomBar")}{${imp(SOLID_BLACK)}}` +
        (b("ProgressBar") ? `${b("ProgressBar")}{${imp({ "background-color": C.raised, "background-image": "none" })}}${b("ProgressBar")} > *{${imp({ "background-color": C.crimson, "background-image": "none" })}}` : "");
    } },
    // 3.3.15 (rest-of-pages review M3 to M5, approved): Steam's Media page (data-core-page="media"; no class map). Tiles are
    // painted from their own colours (coreUi.ts markMediaPage: frames gunmetal, the cyan REC badge crimson, its duration
    // steel); the focused tile loses Steam's white ring and blue glow for Core's focus (lifted, a 4 px crimson bar along
    // its bottom edge); the footer gets the Library's black band fading out above the hints (chrome-backing).
    { id: "media-page", needs: [], css: () => {
      const media = `${ROOT} :is([data-core-page="media"] *)`;
      const tile = `${ROOT} .Focusable:is([data-core-page="media"] *):has(img)`;
      const focused = `${tile}:is(.gpfocus,:focus-visible)`;
      // 3.4.10: a Media tile is art. 3.4.19 (W22, Gemini's Media polish, locked by the owner): the shared cover-focus rule
      // (Kinetic Dock) with Media's values (coreFocus.ts CORE_MEDIA_COVER_FOCUS: a 6 px lift, 1.026, the neighbours at
      // .8 / .9) and its inner bar, on a capture tile alone (one image, no tile inside it), with 6 px corners.
      const capture = `${tile}:not(:has(.Focusable img)):not([data-core-ui-chrome] *)`;
      return `${capture}{${imp({ "border-radius": `${MEDIA_TILE.radiusPx}px` })}}` +
        coverFocusCss(capture, [`${capture}:is(.gpfocus,:focus-visible)`], true, CORE_MEDIA_COVER_FOCUS) +
        // 3.3.17 (K5, 113853): the blue glow around a focused tile is drawn inside it (a shadow or filter on what it holds).
        `${focused} :not(img,video,canvas){${imp({ "box-shadow": "none", filter: "none" })}}` +
        // 3.4.19 (W22): a clip's badge (the accent Steam marks on a recording tile): top left, a translucent black chip with a
        // 6 px crimson dot before Steam's own duration.
        `${capture} [data-core-pal="accent"]{${imp({ position: "absolute", top: "8px", left: "8px", "z-index": "6", "background-color": MEDIA_TILE.badge, "background-image": "none", color: C.steel,
          "border-radius": SMALL, padding: "3px 8px 3px 20px", "font-size": "11px", "font-weight": "600", "letter-spacing": "0.06em" })}}` +
        `${capture} [data-core-pal="accent"]::before{${imp({ content: '""', position: "absolute", left: "8px", top: "50%", width: "6px", height: "6px", "margin-top": "-3px", "border-radius": "50%",
          "background-color": C.crimson, "background-image": "none", display: "block" })}}` +
        `${media}[data-core-pal="accent"]{${imp({ "border-radius": SQUARE })}}` +
        // 3.4.5 (the stray crimson line at Media's left edge): a Steam hairline is clear (coreUiDom.ts "sliver"), and on
        // Media a panel Core read (the page's own wide containers) never draws the crimson focus edge: tiles show focus.
        `${ROOT} [data-core-pal="sliver"]{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
        `${media}[data-core-pal="panel"]:is(.gpfocus,.gpfocuswithin,:focus-visible){${imp({ "box-shadow": "none" })}}` +
        // 3.4.6 (queue 3: the line was still there): its cause was the focus bar game-palette draws on any element Core
        // read and left unpainted ([data-core-pal-seen]:not([data-core-pal]) focused: an inset 3 px crimson edge). On
        // Media the page's own full-height wrapper takes Steam's focus when the page opens, so the bar stood down the
        // screen's left edge. On Media only the tiles show focus; a read accent there is never a hairline.
        `${media}[${PALETTE_SEEN_ATTR}]:is(.gpfocus,.gpfocuswithin,:focus-visible),${media}[${PALETTE_SEEN_ATTR}]:is(.gpfocus,.gpfocuswithin,:focus-visible)::before,` +
          `${media}[${PALETTE_SEEN_ATTR}]:is(.gpfocus,.gpfocuswithin,:focus-visible)::after{${imp({ "box-shadow": "none", outline: "none" })}}` +
        // 3.4.11 (3.4.10 tour 30: with no screenshots the whole page was the standard's grey with a crimson bar down its
        // left edge): 3.4.10 turned that focus edge into the row form (a fill and a bar drawn as background layers), and
        // the lines above clear only shadows and outlines. A wrapper Core read that takes the focus on Media and holds no
        // art and that Core left unpainted draws nothing. Tiles (with art) keep the ring.
        `${media}[${PALETTE_SEEN_ATTR}]:not([${CORE_PAL_ATTRIBUTE}]):is(.gpfocus,:focus-visible):not(:has(img)){${imp({ "background-color": "transparent", "background-image": "none" })}}` +
        // 3.3.15 (in-game review I4): on Guides, a guide row's embedded player (a video or a frame) stays inside its row:
        // rows Core read clip what they hold, players are at most their row's width.
        `${ROOT} :is([data-core-page="guides"] *)[data-core-pal]{${imp({ overflow: "hidden", contain: "paint" })}}` +
        `${ROOT} :is([data-core-page="guides"] *):is(iframe,video){${imp({ "max-width": "100%", "max-height": "100%" })}}`;
    } },
    // 3.4.19 (W22, Gemini's Media polish, locked by the owner): the filter tabs one line, one crimson underline under the
    // open one (libraryTabCss: never a plate), no L1 / R1; Steam's own page wrappers clear so the Starfield fills Media,
    // with captures as without (W6 did the empty page).
    { id: "media-polish", needs: [], targets: ["libraryTab"], css: (_s, t) => {
      const scope = `${ROOT} body:is([data-core-page="media"] *)`;
      const wrappers = [1, 2, 3].map(depth => `${ROOT} [data-react-nav-root]:is(html[data-core-page="media"] *)${" > :is(div,section)".repeat(depth)}:not(.Focusable):not(:has(> img)):not(.core-media-empty)`);
      return libraryTabCss({ scopes: [scope], tab: t("libraryTab"), selected: t("libraryTabSelected"), title: t("libraryTabTitle"), row: t("libraryTabRow"), rowFill: "transparent" }) +
        tabRowExtrasCss([scope], t) +
        `${wrappers.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "backdrop-filter": "none" })}}`;
    } },
    // The Steam menu while a game runs: its three columns black, the rows gunmetal on focus with the crimson bar.
    // The Steam menu's own module (3.3.11: the in-game keys are part of it; 3.3.10's separate map never matched).
    { id: "ingame-menu", needs: [], needsAny: [["mainmenu", "AppColumn"], ["mainmenu", "NavigationColumn"]], css: s => {
      const m = (key: string) => s("mainmenu", key) ? `${ROOT} ${s("mainmenu", key)}` : "";
      const black = ["AppRunningControls", "NavigationColumn", "NavigationBox", "AppColumn", "AppColumnContent", "FocusedColumn", "NavColumnFocused", "ControllerColumnFocused", "ActiveContent"].map(m).filter(Boolean);
      const rows = [m("NavigationMenuItem"), m("SelectableAppWindow")].filter(Boolean);
      // 3.3.13 (item 22, TV photo in Persona 3 Reload): in a game the Steam menu is a collapsed icon column beside the
      // game's panel. Core's row inset (24 px, the 32 px icon cell and its 16 px gap) widened that column's rows, so the
      // game's panel covered half of every icon. Inside the navigation column the rows keep Steam's geometry: no inset,
      // the icon centred, Core's logo centred too. The columns' edges are gunmetal, never a light line.
      const nav = [m("NavigationColumn"), m("NavigationBox")].filter(Boolean);
      // The game's column by its own keys only (FocusedColumn marks whichever column has focus, the icon column too).
      const app = [m("AppColumn"), m("AppColumnContent")].filter(Boolean);
      const item = s("mainmenu", "Item"), icon = s("mainmenu", "ItemIcon"), menu = s("mainmenu", "Menu");
      const inNav = (tail: string) => nav.map(column => `${column} ${tail}`).join(",");
      return (black.length ? `${black.join(",")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "backdrop-filter": "none", "border-color": C.gunmetal, "outline-color": C.gunmetal })}}` : "") +
        // 3.3.15 (in-game I2): the icon column's rows keep Steam's own geometry (menu-rows stops at this column; the
        // 3.3.13 centring and the 3.3.15 left inset each clipped the collapsed strip's icons in one state or another).
        (nav.length && menu ? `${inNav(`${menu}::before`)}{${imp({ "background-position": "center center" })}}` : "") +
        // 3.3.14 (TV: with a row of the game's panel focused, the panel covered half of every icon again): Steam lets the
        // game's column (AppColumn, and its focused state) run under the collapsed icon column's right edge behind a
        // soft edge; Core paints that column opaque black, so it hid the icons. The icon column is layered above the
        // game's column in every state. 3.3.15 (I2): Steam moves its rows itself (no Core transform or margin there).
        (nav.length ? `${nav.join(",")}{${imp({ position: "relative", "z-index": String(INGAME_LAYERS.nav), overflow: "visible" })}}` : "") +
        // 3.3.15 (I2): the game's column clips what it holds, so a focused row's fill ends at its edge (it ran past it).
        (app.length ? `${app.join(",")}{${imp({ position: "relative", "z-index": String(INGAME_LAYERS.app), overflow: "hidden", "box-sizing": "border-box" })}}` +
          (rows.length ? `${app.flatMap(column => rows.map(row => `${column} ${row}`)).join(",")}{${imp({ "box-sizing": "border-box", "max-width": "100%" })}}` : "") : "") +
        (m("CurrentGameBackground") ? `${m("CurrentGameBackground")}{${imp({ opacity: "0.35", filter: "none" })}}` : "") +
        (rows.length ? `${rows.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` : "") +
        // 3.4.18 (V24, TV photo in Persona 3 Reload: the game's column and the game entry still Steam's highlight and blue
        // lines): both columns' entries (the game entry, Resume game ... Exit game) take the shared navigation-list rule,
        // and every line between or under them is the subtle grey divider.
        (rows.length ? navListFocusCss({ items: rows, extraFocused: rows.map(row => `${row}:focus-within`) }) : "") +
        (app.length && item ? navListFocusCss({ items: app.map(column => `${column} ${item}`) }) : "") +
        (black.length ? `${black.join(",")}{${imp({ "border-color": NAV_DIVIDER, "outline-color": NAV_DIVIDER })}}` +
          `${black.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "border-color": NAV_DIVIDER, "box-shadow": "none" })}}` : "") +
        (m("AppRunningControls") ? `${m("AppRunningControls")} :is([class*="Separator"],[class*="Divider"],[class*="Underline"],hr){${imp({ "background-color": NAV_DIVIDER, "background-image": "none", "border-color": NAV_DIVIDER, "box-shadow": "none" })}}` : "") +
        (m("NavigationMenuItemSeparator") ? `${m("NavigationMenuItemSeparator")}{${imp({ "background-color": NAV_DIVIDER, "background-image": "none", "border-color": NAV_DIVIDER })}}` : "");
    } },
    // ---- 3.4.23 (AC14, Vonn's in-game photos 4f66845a / 6607b117, Persona 3 Reload) ----
    // 1. The left menu could not scroll in a game. In the game overlay's MainMenu window the nav list (Menu) is the same
    //    element as in Big Picture's 240 px menu window, but sits inside a full-screen wrapper (data-core-wide); here it is
    //    a column of its own height that starts at the top under the logo band and scrolls (no scrollbar), so Steam's
    //    focus can bring every row into view.
    // 2. The big controller diagram on the right of the in-game menu: Steam opens the game's panel on its Controller page
    //    (AppOverlay Root redirects there), so the layout filled the right half before anyone asked. It is hidden until the
    //    controller column is the focused one (Controller settings chosen: ControllerColumnFocused on the game's column, or
    //    Steam's FocusedColumn on the pane), so the paused game shows on the right.
    // 3. The collapsed icon rail: with the game's list focused the rail is INGAME_RAIL_PX wide, shows only the icons and
    //    Core's emblem (the CORE / by Eternal lockup was cut to "C / by"), and the game's list starts at its right edge
    //    instead of covering it. Steam's collapsed state is not in any class Core reads, so coreInGameLayout.ts measures the
    //    overlay's menu (the game column's left edge against the rail) and sets INGAME_RAIL_ATTRIBUTE and INGAME_SHIFT_VAR on
    //    that window's root; these rules only apply while it is set.
    { id: "ingame-menu-3423", needs: [["mainmenu", "Menu"]], needsAny: [["mainmenu", "AppColumn"], ["mainmenu", "NavigationColumn"]], css: s => {
      const z = ":not(#core-ac14)";
      const menu = `${ROOT} ${s("mainmenu", "Menu")}:is([${CORE_WIDE_ATTRIBUTE}] *)${z}`;
      const app = s("mainmenu", "AppColumn"), focusedCtl = s("mainmenu", "ControllerColumnFocused");
      const panes = [s("configsummary", "ControllerConfiguratorSummary"), s("configurator", "ControllerConfiguratorMain"), s("overlay", "ControllerConfiguratorWrapper")].filter(Boolean);
      const resting = app && focusedCtl ? `${ROOT} ${app}:not(${focusedCtl}):not(:has(${focusedCtl})):not(:has(.FocusedColumn))${z}` : "";
      // 3.4.23 (Vonn and Gemini 01:21): with Controller settings focused (coreGameColumn.ts tags that row), Core's compact
      // layout card (coreInGameRuntime.ts ControllerPreviewCard) slides in on the right; otherwise it is not drawn.
      const previewing = app ? `${ROOT} ${app}:has(.${INGAME_ROW_CONTROLLER_CLASS}:is(.gpfocus,:focus-visible))${z}` : "";
      const card = `${ROOT} .${INGAME_PREVIEW_CLASS}${z}`;
      const keep = [app, s("mainmenu", "AppColumnContent")].filter(Boolean).map(sel => `:not(${sel})`).join("");
      const diagram = resting && panes.length ? panes.flatMap(pane => [pane, `div:has(> ${pane})`, `div:has(> * > ${pane})`, `div:has(> * > * > ${pane})`, `div:has(> * > * > * > ${pane})`])
        .map(sel => `${resting} ${sel}${keep}`) : [];
      const collapsed = `:is(html[${INGAME_RAIL_ATTRIBUTE}="collapsed"] *)`;
      const rail = `${ROOT} ${s("mainmenu", "Menu")}${collapsed}${z}`;
      const label = s("mainmenu", "ItemLabel");
      const px = `${INGAME_RAIL_PX}px`;
      return `${menu}{${imp({ "justify-content": "flex-start", "overflow-y": "auto", "overflow-x": "hidden", "min-height": "0", "max-height": "100%", height: "100%", "box-sizing": "border-box",
          "padding-bottom": "24px", "scrollbar-width": "none", "scroll-padding-top": `${CORE_MENU_LOGO_BAND}px`, "scroll-padding-bottom": "24px", "overscroll-behavior": "contain" })}}` +
        `${menu}::-webkit-scrollbar{${imp({ display: "none", width: "0", height: "0" })}}` +
        (diagram.length ? `${diagram.join(",")}{${imp({ visibility: "hidden", "pointer-events": "none" })}}` : "") +
        `${card}{${imp({ display: "none" })}}` +
        (previewing ? `${previewing} .${INGAME_PREVIEW_CLASS}{${imp({ display: "flex", "flex-direction": "column", gap: "8px", position: "fixed", right: "4vw", top: "30vh", width: "min(30vw, 420px)",
          "box-sizing": "border-box", padding: "18px 20px", "border-radius": "12px", "background-color": "rgba(8,10,14,0.86)", border: `1px solid ${SETTINGS_HAIRLINE_3420}`, "box-shadow": "none",
          "pointer-events": "none", "z-index": "20", animation: "core-ingame-preview-in 220ms cubic-bezier(.22,1,.36,1) both" })}}` +
          `${previewing} .${INGAME_PREVIEW_CLASS}-kicker{${imp({ "font-size": "11px", "font-weight": "700", "letter-spacing": "0.12em", color: C.hint })}}` +
          `${previewing} .${INGAME_PREVIEW_CLASS}-name{${imp({ "font-size": "17px", "font-weight": "700", color: C.white, "line-height": "1.25" })}}` +
          `${previewing} .${INGAME_PREVIEW_CLASS}-binds{${imp({ display: "flex", "flex-wrap": "wrap", gap: "6px" })}}` +
          `${previewing} .${INGAME_PREVIEW_CLASS}-binds > span{${imp({ padding: "3px 8px", "border-radius": "6px", "background-color": FIELD_FILL, color: C.steel, "font-size": "12px" })}}` +
          `${previewing} .${INGAME_PREVIEW_CLASS}-hint{${imp({ "margin-top": "4px", "font-size": "12px", color: C.hint })}}` : "") +
        `${rail}{${imp({ width: px, "min-width": px, "max-width": px, "overflow-x": "hidden" })}}` +
        (label ? `${rail} ${label}{${imp({ opacity: "0", "max-width": "0", overflow: "hidden" })}}` : "") +
        // The icons centred in the 56 px rail.
        (s("mainmenu", "Item") ? `${rail} ${s("mainmenu", "Item")}{${imp({ "justify-content": "center", "padding-left": "0", "padding-right": "0", "margin-left": "0" })}}` : "") +
        (s("mainmenu", "ItemIcon") ? `${rail} ${s("mainmenu", "ItemIcon")}{${imp({ margin: "0", flex: "0 0 32px" })}}` : "") +
        `${rail}::before{${imp({ background: `url(${JSON.stringify(INGAME_RAIL_EMBLEM)}) center ${Math.round((CORE_MENU_LOGO_BAND - INGAME_RAIL_EMBLEM_PX) / 2)}px / ${INGAME_RAIL_EMBLEM_PX}px ${INGAME_RAIL_EMBLEM_PX}px no-repeat` })}}` +
        (app ? `${ROOT} ${app}${collapsed}${z}{${imp({ "margin-left": `var(${INGAME_SHIFT_VAR}, 0px)` })}}` : "");
    } },
    // ---- 3.4.24 (AD15, AD16, Vonn's in-game test of 3.4.23, Persona 3 Reload: the rail stayed 240 px open beside the
    // game's list, the right side was a black page over the paused game, the layout card never showed) ----
    // No :has() (AD1): every state is a marker coreInGameLayout.ts sets on the overlay's menu window (applyInGame).
    // 1. While the game's list is on screen (INGAME_RAIL_ATTRIBUTE "collapsed") the rail is INGAME_RAIL_PX exactly, in
    //    both of Steam's states (its 240 px menu and its own 44 px strip); ingame-menu-3423 hides its labels and draws the
    //    emblem. The game's panel is the rail's flex sibling, so the list starts at the rail's edge.
    // 2. The right side clear over the paused game: the right column, its content and every ancestor of it (marked
    //    INGAME_CLEAR_ATTRIBUTE) draw no fill and no stars, unless the focus is in that column (Steam's full controller
    //    pages, "pane"). The list (INGAME_LIST_ATTRIBUTE) keeps its black so its rows read.
    // 3. Steam's controller diagram hidden unless the focus is in the right column; the compact layout card (Core's own
    //    element, coreInGameRuntime.ts ensurePreviewCard) only while Controller settings has the focus.
    { id: "ingame-menu-3424", needs: [["mainmenu", "Menu"]], css: s => {
      const z = ":not(#core-ad16)";
      // The window root's markers as a scope of the target itself (every selector starts with Core UI's root).
      const collapsed = `:is(html[${INGAME_RAIL_ATTRIBUTE}="collapsed"] *)`;
      const clear = `:is(html[${INGAME_RAIL_ATTRIBUTE}="collapsed"]:not([${INGAME_FOCUS_ATTRIBUTE}="pane"]) *)`;
      const resting = `:is(html[${INGAME_RAIL_ATTRIBUTE}]:not([${INGAME_FOCUS_ATTRIBUTE}="pane"]) *)`;
      const previewing = `:is(html[${INGAME_FOCUS_ATTRIBUTE}="controller"] *)`;
      const px = `${INGAME_RAIL_PX}px`;
      const content = ["AppColumn", "AppColumnContent", "ActiveContent", "FocusedColumn", "ControllerColumnFocused"].map(key => s("mainmenu", key)).filter(Boolean);
      const app = s("mainmenu", "AppColumn");
      const panes = [s("configsummary", "ControllerConfiguratorSummary"), s("configurator", "ControllerConfiguratorMain"), s("overlay", "ControllerConfiguratorWrapper")].filter(Boolean);
      const none = imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "backdrop-filter": "none" });
      const card = `.${INGAME_PREVIEW_CLASS}`;
      return `${ROOT} ${s("mainmenu", "Menu")}${collapsed}${z}{${imp({ width: px, "min-width": px, "max-width": px, flex: `0 0 ${px}`, "overflow-x": "hidden" })}}` +
        `${ROOT} [${INGAME_CLEAR_ATTRIBUTE}]${clear}${z}{${none}}` +
        `${ROOT} [${INGAME_CLEAR_ATTRIBUTE}]${clear} > canvas[data-core-ui-stars]${z}{${imp({ display: "none" })}}` +
        (app ? `${content.map(sel => `${ROOT} ${app}${clear}${z}${sel === app ? "" : ` ${sel}`}`).join(",")}{${none}}` : "") +
        `${ROOT} [${INGAME_LIST_ATTRIBUTE}]${collapsed}${z}{${imp({ "background-color": C.black })}}` +
        (panes.length ? `${panes.map(pane => `${ROOT} ${pane}${resting}${z}`).join(",")}{${imp({ visibility: "hidden", "pointer-events": "none" })}}` : "") +
        `${ROOT} ${card}${previewing}${z}:not(#core-ad16-card){${imp({ display: "flex", "flex-direction": "column", gap: "8px", position: "fixed", right: "4vw", top: "30vh",
          width: "min(30vw, 420px)", "box-sizing": "border-box", padding: "18px 20px", "border-radius": FLOAT, "background-color": "rgba(8,10,14,0.86)", border: `1px solid ${SETTINGS_HAIRLINE_3420}`,
          "box-shadow": "none", "pointer-events": "none", "z-index": "20", animation: "core-ingame-preview-in 220ms cubic-bezier(.22,1,.36,1) both" })}}` +
        `${ROOT} ${card}-kicker${z}{${imp({ "font-size": "11px", "font-weight": "700", "letter-spacing": "0.12em", color: C.hint })}}` +
        `${ROOT} ${card}-name${z}{${imp({ "font-size": "17px", "font-weight": "700", color: C.white, "line-height": "1.25" })}}` +
        `${ROOT} ${card}-binds${z}{${imp({ display: "flex", "flex-wrap": "wrap", gap: "6px" })}}` +
        `${ROOT} ${card}-binds > span${z}{${imp({ padding: "3px 8px", "border-radius": CONTROL, "background-color": FIELD_FILL, color: C.steel, "font-size": "12px" })}}` +
        `${ROOT} ${card}-hint${z}{${imp({ "margin-top": "4px", "font-size": "12px", color: C.hint })}}`;
    } },
    // ---- 3.4.28 (agent m4/3428-ingame: BA4/BB1/BB2/BC2, BA5/BC4, BC1; core3428InGame.ts) ----
    // The overlay's collapsed rail shows its icons (rows the rail's width, the focused one compact), no edge lines in the
    // overlay's wide menu window, no Starfield in a game's overlay, and a Quick Access pane Steam is taking away is gone.
    { id: "ingame-3428", needs: [], needsAny: [["mainmenu", "Menu"], ["quickaccess", "Menu"]], css: s => inGame3428Css(s as (map: string, key: string) => string,
      { root: ROOT, imp, under: FOCUS_UNDER, control: CONTROL, divider: NAV_DIVIDER, railAttribute: INGAME_RAIL_ATTRIBUTE, wideAttribute: CORE_WIDE_ATTRIBUTE, railPx: INGAME_RAIL_PX }) },
    // ---- 3.5.1 (stream C, BE4; core3501InGame.ts) ----
    // The vertical lines at the overlay menu's column edges: the runtime marks each line it finds (data-core-ingame-edge,
    // by what draws it) and this clears exactly that, with plain attribute selectors.
    { id: "ingame-3501", needs: [["mainmenu", "Menu"]], css: () => inGame3501Css({ root: ROOT, imp }) },
    // ---- 3.5.2 (item 5; core3502M1.ts) ----
    // Steam's performance monitor in Core's look, on whatever element the in-game runtime found and marked
    // (data-core-perf-overlay); nothing is drawn when it is Steam's native overlay (no element to mark).
    { id: "perf-overlay-3502", needs: [["mainmenu", "Menu"]], css: () => perfOverlay3502Css({ root: ROOT, imp }) },
    // ---- 3.5.2 (Mark V milestone 4; core3502Control.ts, core3502Achievements.ts) ----
    // The in-game Controller menu (Control Map): the layout card's element as the full plain-black panel while Controller
    // settings has the focus. The rarity ladder's ramps (Ultra rare, Mastered, the Completed crest) are not this sheet's:
    // core3502Achievements.ts keeps them in its own small sheet (ensureAchievementsSheet), like Home > Achievements.
    { id: "control-map-3502", needs: [["mainmenu", "Menu"]], css: () => controlMap3502Css({ root: ROOT, imp, focusAttribute: INGAME_FOCUS_ATTRIBUTE, edge: EDGE_BAR }) },
    // ---- 3.4.23 (AC14, Vonn's photos b1102918 / 40478e76: Controller settings and Community Layouts all Steam blue) ----
    // A game's controller configurator pages (coreChromeState.ts routePage "controller-config") in Core's Option B look:
    // the page black (the stars of the fallback layer), Steam's blue panels and cards clear with a hairline under each
    // row, a focused row the #4B545D plate with the crimson bar in its gutter, every button gunmetal at rest and flat
    // crimson with the short white line when focused, fields the subtle translucent fill. No class map names these pages'
    // parts, so they are reached by the route and by Steam's own unhashed classes (.Panel, .Focusable, .DialogButton,
    // .DialogDropDown, input). The in-game overlay's configurator keeps overlay-configurator and ingame-focus-3422.
    { id: "controller-config-3423", needs: [["header", "Header"]], css: s => {
      const z = ":not(#core-ac14-config)";
      const toggleParts = (["gamepaddialog", "toggle"] as CoreUiMapName[]).flatMap(map => ["Toggle", "ToggleRail", "ToggleSwitch"].map(key => s(map, key))).filter(Boolean);
      const notToggle = toggleParts.length ? `:not(:is(${toggleParts.join(",")}))` : "";
      const page = `${ROOT} [data-react-nav-root]:is(html[${CORE_PAGE_ATTRIBUTE}="controller-config"] *)`;
      const leaf = `.Panel.Focusable:not(:has(.Panel.Focusable)):not(.DialogButton):not(button)`;
      const button = `:is(.DialogButton,button):not([role="switch"]):not([role="checkbox"])`;
      return `${page}${z}{${imp({ "background-color": C.black, "background-image": "none" })}}` +
        `${page} :is(.Panel,div:has(> .Panel)):not(.gpfocus):not(.gpfocuswithin):not(:focus-visible):not(${button}):not(.DialogDropDown)${notToggle}${z}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
        `${page} ${leaf}${z}{${imp({ "border-radius": CONTROL, "border-bottom": `1px solid ${SETTINGS_HAIRLINE_3420}`, outline: "none" })}}` +
        `${page} ${leaf}:is(.gpfocus,:focus-visible)${z}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL, "border-bottom-color": "transparent" })}}` +
        `${page} ${leaf}:is(.gpfocus,:focus-visible)${z} *{${imp({ color: C.white })}}` +
        `${page} ${button}${z}{${imp({ ...PRIMARY_REST, "background-color": Z33_BUTTON_REST, "border-radius": CONTROL, border: "0" })}}` +
        `${page} ${button}:is(.gpfocus,:focus-visible)${z}{${imp({ ...FOCUS_PRIMARY, "border-radius": CONTROL })}}` +
        `${page} .DialogDropDown${z}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0" })}}` +
        `${page} .DialogDropDown:is(.gpfocus,:focus-visible)${z}{${imp({ ...FOCUS_UNDER, "border-radius": CONTROL })}}` +
        `${page} :is(input:not([type="checkbox"]):not([type="range"]):not([type="radio"]),textarea,.DialogInput)${z}{${imp({ "background-color": FIELD_FILL, "background-image": "none", color: C.white, border: "0", "box-shadow": "none", "border-radius": CONTROL })}}` +
        `${page} :is(input,textarea,.DialogInput):is(:focus,.gpfocus)${z}{${imp({ "background-color": CORE_FOCUS.fill, ...focusEdgeLayers(C.crimson) })}}`;
    } },
    { id: "overlay-configurator", needs: [], needsAny: [["overlay", "OverlayPopup"], ["configurator", "ControllerConfiguratorMain"], ["configsummary", "ControllerConfiguratorSummary"]], css: s => {
      const k = (map: CoreUiMapName, key: string) => s(map, key) ? `${ROOT} ${s(map, key)}` : "";
      const black = [k("overlay", "OverlayPopup"), k("overlay", "OverlayPopupBody"), k("overlay", "Toolbar"), k("overlay", "SettingsModalRoot"),
        k("configurator", "ControllerConfiguratorBackgroundContainer"), k("configurator", "ControllerConfiguratorMain"), k("configsummary", "ControllerConfiguratorSummary")].filter(Boolean);
      const rows = [k("overlay", "ToolbarButton"), k("overlay", "BackToGame"), k("overlay", "ExitGameBtn"), k("configurator", "CurrentConfigurationButton"),
        k("configurator", "MainOptionsButton"), k("configsummary", "StandardControl")].filter(Boolean);
      return (black.length ? `${black.join(",")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "backdrop-filter": "none" })}}` : "") +
        (rows.length ? `${rows.join(",")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` +
          `${rows.map(row => `${row}:is(.gpfocus,:focus-visible)`).join(",")}{${imp(FOCUS_ROW)}}` : "") +
        // 3.3.15 (in-game review I6): the layout's "Controller settings" button was Steam's rgb(35, 38, 46) (the snapshot;
        // its label chips are already gunmetal): a raised square button, the crimson bar along its bottom with focus.
        (k("configsummary", "SettingsDialogButton") ? `${k("configsummary", "SettingsDialogButton")}{${imp({ "background-color": C.raised, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0" })}}` +
          `${k("configsummary", "SettingsDialogButton")}:is(.gpfocus,:focus-visible){${imp(FOCUS_UNDER)}}` : "");
    } },
    // Search: the field by its own map now (the 3.3.8 structural rule stays as the fallback), results and suggestions.
    { id: "search-pages", needs: [], needsAny: [["searchbar", "SearchFieldBackground"], ["searchresults", "GamepadSearch"], ["suggestions", "Suggestions"]], css: (s, t) => {
      const k = (map: CoreUiMapName, key: string) => s(map, key) ? `${ROOT} ${s(map, key)}` : "";
      const field = k("searchbar", "SearchFieldBackground");
      // 3.4.12 (3.4.11 tour 34/35, open since 3.4.9): a result is art, not a list row. Steam's card is taller than its
      // wide capsule (the space under it held the "In library" line Core hides), so the gunmetal card showed as an
      // empty box under every capsule, and focus drew the row form (grey fill, the bar at the card's bottom left).
      // The card is now clear; the capsule is the tile (rounded, the standard's ring and lift on focus, as Library
      // covers); a name or line Steam writes under it is set in Core's type. Suggestions stay list rows.
      const tile = k("searchresults", "ResultTemplate"), art = k("searchresults", "ResultTemplateImage");
      const results = [k("suggestions", "Suggestion")].filter(Boolean);
      const tileFocus = tile ? `${tile}:is(.gpfocus,:focus-visible)` : "";
      const tileText = tile ? [k("searchresults", "Title"), k("searchresults", "Description")].filter(Boolean) : [];
      // 3.3.14: no resting underline here either (search-field); crimson only while the field has focus.
      return (field ? `${field}{${imp({ "background-color": "transparent", "background-image": "none", "border-radius": CONTROL, "box-shadow": "none", border: "0", "backdrop-filter": "none" })}}` +
          searchIdleCss(field, "transparent") + `${SEARCH_FOCUSED(field).join(",")}{${imp(SEARCH_FOCUS)}}` +
          `${SEARCH_FOCUSED(field).map(sel => `${sel} input`).join(",")}{${imp({ color: C.white })}}` + searchUnderline(SEARCH_FOCUSED(field), field) + searchFocusIconCss(field) : "") +
        (k("searchbar", "SearchBox") ? `${k("searchbar", "SearchBox")}{${imp({ color: C.steel, "background-color": "transparent", "caret-color": C.crimson })}}` : "") +
        [k("searchbar", "SearchIconLeft"), k("searchbar", "SearchIconRight")].filter(Boolean).map(sel => `${sel},${sel} *{${imp({ color: C.steel, fill: C.steel })}}`).join("") +
        ([k("searchresults", "GamepadSearch"), k("suggestions", "Suggestions")].filter(Boolean).map(sel => `${sel}{${imp(SOLID_BLACK)}}`).join("")) +
        (results.length ? `${results.join(",")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none" })}}` +
          `${results.map(row => `${row}:is(.gpfocus,:focus-visible,:hover)`).join(",")}{${imp(FOCUS_ROW)}}` : "") +
        (tile ? `${tile},${tileFocus},${tile}:hover{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", color: C.steel, "border-radius": TILE, overflow: "visible" })}}` +
          `${tile}::before,${tile}::after{${imp({ "box-shadow": "none", outline: "none", "border-color": "transparent" })}}` +
          (art ? `${tile} ${s("searchresults", "ResultTemplateImage")}{${imp({ "border-radius": TILE, overflow: "hidden", transition: "translate 120ms ease-out" })}}` +
            `${tileFocus} ${s("searchresults", "ResultTemplateImage")}{${imp({ ...FOCUS_TILE, translate: "none", position: "relative" })}}` +
            tileMarkCss([`${tileFocus} ${s("searchresults", "ResultTemplateImage")}`])
            : `${tileFocus}{${imp(FOCUS_TILE)}}` + tileMarkCss([tileFocus])) +
          (tileText.length ? `${[s("searchresults", "Title"), s("searchresults", "Description")].filter(Boolean).map(sel => `${tile} ${sel}`).join(",")}{${imp({ opacity: "1", visibility: "visible", "white-space": "nowrap", overflow: "hidden", "text-overflow": "ellipsis", "text-align": "left", "text-shadow": "none" })}}` +
            (s("searchresults", "Title") ? `${tile} ${s("searchresults", "Title")}{${imp({ color: C.steel, "font-size": "15px", "font-weight": "600", "line-height": "20px", "padding-top": "6px" })}}${tileFocus} ${s("searchresults", "Title")}{${imp({ color: C.white })}}` : "") +
            (s("searchresults", "Description") ? `${tile} ${s("searchresults", "Description")}{${imp({ color: C.hint, "font-size": "13px", "line-height": "18px" })}}` : "") : "") : "") +
        // 3.4.13 polish (tour 35: about 60 px of black between rows of 81 px capsules, against the Library's ~41 px): a
        // result card and its row are only as tall as what they show (Steam sized them for the "In library" line Core
        // hides and the text under the capsule), and the rows stand SEARCH_ROW_GAP_PX apart, the Library's spacing. Room
        // for the focused tile's lift and ring is in the gap.
        (tile ? `${tile}{${imp({ height: "auto", "min-height": "0", "margin-bottom": "0", "padding-bottom": "0" })}}` : "") +
        (k("searchresults", "ResultsRow") ? `${k("searchresults", "ResultsRow")}{${imp({ height: "auto", "min-height": "0", "margin-top": "0", "margin-bottom": "0", "padding-top": `${SEARCH_ROW_LIFT_ROOM_PX}px`, "padding-bottom": `${SEARCH_ROW_GAP_PX - SEARCH_ROW_LIFT_ROOM_PX}px`, "align-items": "flex-start" })}}` +
          `${ROOT} :has(> ${s("searchresults", "ResultsRow")}){${imp({ "row-gap": "0" })}}` : "") +
        // 3.3.15 (in-game review I7, approved): a result without art (Steam's bright blue placeholder with the title) is a
        // gunmetal tile with the title in steel; the category row (ALL, LIBRARY, FRIENDS, STORE, TOOLS) in Core's tab
        // style (no pill: the open one white over its crimson marker) and without its counts, as the Library's tabs.
        (k("searchresults", "LibraryImageWithName") ? `${k("searchresults", "LibraryImageWithName")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": TILE, "box-shadow": "none" })}}` +
          `${k("searchresults", "LibraryImageWithName")} *{${imp({ color: C.steel, "text-shadow": "none" })}}` +
          // 3.4.12 (3.4.11 tour 34: "3-D Tetris" still on Steam's dark blue): the blue sits on a layer inside the tile.
          `${k("searchresults", "LibraryImageWithName")} :not(img,video,canvas){${imp({ "background-color": "transparent", "background-image": "none" })}}` : "") +
        (() => {
          const scopes = [k("searchresults", "GamepadSearch") ? `${ROOT} :is(${s("searchresults", "GamepadSearch")} *, [data-core-route="search"] *)` : `${ROOT} :is([data-core-route="search"] *)`];
          return libraryTabCss({ scopes, tab: t("libraryTab"), selected: t("libraryTabSelected"), title: t("libraryTabTitle"), row: t("libraryTabRow"), rowFill: "transparent", count: s("tabbedpage", "TabCount") || undefined });
        })() + searchPageCss(s, t);
    } },
    // 3.3.15 (in-game review I8): the on-screen keyboard keeps Steam's layout; its keys gunmetal, square, steel; a pressed
    // or focused key raised with the crimson bar along its bottom; the board itself black.
    { id: "osk", needs: [["keyboard", "KeyboardKey"]], css: s => {
      const k = (key: string) => s("keyboard", key) ? `${ROOT} ${s("keyboard", key)}` : "";
      const board = [k("Keyboard"), k("VirtualKeyboardContainer")].filter(Boolean);
      const key = k("KeyboardKey");
      return (board.length ? `${board.join(",")}{${imp({ "background-color": C.black, "background-image": "none", "box-shadow": "none", "border-radius": PANEL })}}` : "") +
        `${key}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0" })}}` +
        `${key}:is(.gpfocus,:focus-visible,:hover,:active){${imp(FOCUS_UNDER)}}` +
        (k("KeyboardKeyDeadKeyActive") ? `${k("KeyboardKeyDeadKeyActive")}{${imp({ "background-color": C.raised, "box-shadow": `inset 0 -3px 0 ${C.crimson}` })}}` : "");
    } },
    // Library grid (3.3.4): capsules drawn at CORE_LIBRARY_CAPSULE_SCALE inside their slots (3.4.6: the full slot, see
    // there), so even black gutters (and the stars) show between them. Steam's slots and focus order are untouched; art
    // stays art (no stars behind it).
    { id: "library-capsules", needs: [], targets: ["libraryCapsule"], css: (_s, t) => libraryCapsuleCss(t("libraryCapsule")) },
    // 3.3.13 (TV: Steam's square focus outline still around rounded tiles and buttons outside Home's row): focus is a lift
    // with no ring, everywhere Core UI is on. Every focused element (Steam's gpfocus, the keyboard's :focus-visible)
    // loses its outline; a ring Steam draws in ::before / ::after follows the element's own radius and is not drawn;
    // Steam's separate focus-ring element (the focusring map, when this client has it) is hidden. Core's own focus fills
    // and crimson bars are on more specific selectors and stay.
    // 3.4.3 (the owner's 3.4.2 review, E2, E5, F; CORE-UI.md, "3.4.3: the polish pass"): one focus style everywhere
    // (the lift and the crimson underline) and Core's look on what plugin pages draw themselves.
    { id: "polish-343", needs: [], css: s => {
      const out: string[] = [];
      const focus = ":is(.gpfocus,:focus-visible)";
      // E2 (Library > Sega: a 1 px red box around a tile without portrait art): Steam's focus sits on a wrapper around
      // the capsule there. The wrapper shows no box of its own; the capsule inside lifts and draws the bar.
      const box = s("portrait", "LibraryItemBox"), library = s("library", "GamepadLibrary");
      if (box && library) {
        // 3.4.20 (X10, X11): the wrapper is found inside the Library's grid scroller (coreUi.ts marks it), with no :has()
        // over every Focusable; its cover takes the shared Kinetic Dock (capsule-focus, libWrapped) instead of the static
        // line and FOCUS_TILE written here before, which cleared the dock's filter and froze its bar on these covers.
        const wrapper = `${ROOT} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}] .Focusable${focus}:not(${box})`;
        out.push(`${wrapper},${wrapper}::before,${wrapper}::after{${imp({ outline: "none", "box-shadow": "none", "border-color": "transparent", border: "0" })}}`);
      }
      // E5: plugin pages in Quick Access. Native checkboxes square, raised, crimson when ticked; range sliders crimson;
      // a plugin title's own buttons (Assemble's blank white square) raised with steel, never white.
      const panels = [s("quickaccess", "Menu"), s("quickaccess", "QuickAccessMenu"), s("quickaccess", "Container")].filter(Boolean).map(sel => `${ROOT} ${sel}`);
      if (panels.length) {
        const inPanel = (sel: string) => panels.map(panel => `${panel} ${sel}`).join(",");
        const tick = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#FFFFFF" stroke-width="2.2"/></svg>')}")`;
        out.push(`${inPanel('input[type="checkbox"]')}{${imp({ appearance: "none", "-webkit-appearance": "none", width: "22px", height: "22px", margin: "0 8px 0 0", "background-color": C.raised, "background-image": "none", border: "0", "border-radius": SMALL, "box-shadow": "none", "vertical-align": "middle", "flex": "none" })}}`);
        out.push(`${inPanel('input[type="checkbox"]:checked')}{${imp({ "background-color": C.crimson, "background-image": tick, "background-size": "16px 16px", "background-position": "center", "background-repeat": "no-repeat" })}}`);
        out.push(`${inPanel(`input[type="checkbox"]${focus}`)}{${imp({ outline: "none", "box-shadow": focusRingValue() })}}`);
        out.push(`${inPanel('input[type="range"]')}{${imp({ "accent-color": C.crimson })}}`);
        const title = s("quickaccess", "Title");
        if (title) {
          const buttons = panels.map(panel => `${panel} ${title} :is(.DialogButton,button)`).join(",");
          out.push(`${buttons}{${imp({ "background-color": C.raised, "background-image": "none", color: C.steel, "border-radius": CONTROL, "box-shadow": "none", border: "0" })}}`);
          out.push(`${panels.map(panel => `${panel} ${title} :is(.DialogButton,button)${focus}`).join(",")}{${imp(FOCUS_UNDER)}}`);
          out.push(`${panels.map(panel => `${panel} ${title} :is(.DialogButton,button) svg`).join(",")}{${imp({ fill: "currentColor", color: "inherit" })}}`);
        }
        // Panels a plugin draws on its page: square, no Steam blue border (the palette reader paints their fill).
        out.push(`${inPanel(`[data-core-pal="panel"]`)}{${imp({ "border-radius": PANEL })}}`);
      }
      // F: Search's "In library" badge on library results (coreUiDom.ts markSearchBadges); the Store tab keeps it.
      out.push(`${ROOT} [data-core-search-badge]:not([data-core-search-store] *){${imp({ display: "none" })}}`);
      // 3.4.15 (item 8): no badges on cover art (coreUiDom.ts markCoverBadges marks them).
      out.push(`${ROOT} [data-core-cover-badge]{${imp({ display: "none" })}}`);
      // 3.4.5: Steam's "non-Steam game" notice on a shortcut's page (coreUiDom.ts hideNonSteamNotice).
      out.push(`${ROOT} [data-core-nonsteam-note]{${imp({ display: "none" })}}`);
      // F: Media's empty state (coreUiDom.ts syncMediaEmpty), in the middle of the page.
      // 3.4.8 (queue 57: opening the Steam menu on Media drew "No screenshots yet" over the menu): the box sits just
      // above the page (z-index 1, was 2) and is not shown while the Steam menu or Quick Access
      // is open. The same for Downloads' empty screen when it hangs off the route's container (queue 8).
      const empties = `:is(.core-media-empty,[${DOWNLOADS_ROUTE_EMPTY}])`;
      // 3.4.21 (Y0b): only Core's own attribute (data-core-side-open, written from Steam's MenuStore). 3.4.8 also hid it
      // through `:is(html:has(<menu>.gpfocuswithin) *)`: a :has() anchored on <html> whose argument changes with the
      // focus, so every D-pad move anywhere (gpfocuswithin moves along the focus's ancestors) re-ran a whole-document
      // search from <html> for a focused Steam menu, on the Library too.
      out.push(`${ROOT} ${empties}:is(html[${CORE_SIDE_OPEN_ATTRIBUTE}] *){${imp({ visibility: "hidden" })}}`);
      out.push(`${ROOT} [${DOWNLOADS_ROUTE_EMPTY}]{${imp({ position: "absolute", left: "50%", top: "45%", translate: "-50% -50%", width: "min(640px, 80vw)", display: "flex", "flex-direction": "column",
        "align-items": "center", gap: "10px", "text-align": "center", "z-index": "1", "pointer-events": "none" })}}` +
        `${ROOT} [${DOWNLOADS_ROUTE_EMPTY}] > span{${imp({ "font-family": "var(--core-font-display, inherit)", "font-size": "28px", "font-weight": "600", "letter-spacing": "0.04em", color: C.steel, "line-height": "1.2" })}}` +
        `${ROOT} [${DOWNLOADS_ROUTE_EMPTY}] > .${DOWNLOADS_EMPTY_CLASS}-body{${imp({ "font-size": "16px", "line-height": "1.45", color: C.hint, "max-width": "560px" })}}`);
      // 3.4.19 (W6, Gemini, tour 3.4.18 capture 31: the empty Media page was one flat slate-grey slab, Steam's empty grid
      // drawn as a focused box): with nothing on the page, nothing on it is filled, focused or not; the Starfield shows.
      out.push(`${ROOT} [data-react-nav-root]:is(html[data-core-page="media"]:has(.core-media-empty) *) :is(div,section,span):not([data-core-ui-chrome]):not([data-core-ui-chrome] *):not(.core-media-empty):not(.core-media-empty *)${CORE_UI_BOOST}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "backdrop-filter": "none" })}}`);
      // 3.4.19 (W22, Gemini's Media polish): the empty state on the Starfield, centred and borderless (MEDIA_EMPTY).
      const E = MEDIA_EMPTY;
      out.push(`${ROOT} .core-media-empty{${imp({ position: "absolute", left: "50%", top: "45%", translate: "-50% -50%", "max-width": "560px", display: "flex", "flex-direction": "column", "align-items": "center",
          gap: "10px", "text-align": "center", color: C.steel, "z-index": "1", "pointer-events": "none", "background-color": "transparent", border: "0" })}}` +
        `${ROOT} .core-media-empty-icon{${imp({ width: `${E.iconPx}px`, height: `${E.iconPx}px`, "box-sizing": "border-box", "border-radius": "50%", border: `1.5px solid ${E.iconEdge}`, "background-color": E.iconFill,
          display: "flex", "align-items": "center", "justify-content": "center", color: C.steel, "margin-bottom": "4px" })}}` +
        `${ROOT} .core-media-empty-icon svg{${imp({ width: "22px", height: "22px" })}}` +
        `${ROOT} .core-media-empty-title{${imp({ "font-size": `${E.titlePx}px`, "font-weight": String(E.titleWeight), color: E.titleColor })}}` +
        `${ROOT} .core-media-empty-body{${imp({ "font-size": `${E.bodyPx}px`, "line-height": "1.45", color: E.bodyColor, "max-width": "440px" })}}` +
        `${ROOT} .core-media-pills{${imp({ display: "flex", "flex-wrap": "wrap", "justify-content": "center", gap: "8px", "margin-top": "6px" })}}` +
        `${ROOT} .core-media-pill{${imp({ display: "inline-flex", "align-items": "center", gap: "4px", padding: "6px 12px", "border-radius": "999px", "background-color": E.pillFill,
          border: `1px solid ${E.pillEdge}`, "font-size": "12px", color: C.steel, "white-space": "nowrap" })}}` +
        `${ROOT} .core-media-pill-key{${imp({ color: C.crimson, "font-weight": "700" })}}`);
      return out.join("");
    } },
    { id: "focus-no-ring", needs: [], css: s => {
      const focused = `${ROOT} :is(.gpfocus,:focus-visible)`;
      const ring = s("focusring", "FocusRing");
      return `${focused}{${imp({ outline: "none", "outline-offset": "0" })}}` +
        `${focused}::before,${focused}::after{${imp({ outline: "none", "border-radius": "inherit" })}}` +
        `${ROOT} :is(.gpfocus,:focus-visible):is(${FOCUS_RING_TILES})::before,${ROOT} :is(.gpfocus,:focus-visible):is(${FOCUS_RING_TILES})::after{${imp({ "box-shadow": "none", border: "0" })}}` +
        (ring ? `${ROOT} ${ring}{${imp({ display: "none" })}}` : "");
    } },
    // ---- 3.4.25 (AF2, AF3, AH4; agent m4/3425-core) ----
    { id: "core-frame-3425", needs: [], css: s => core3425FrameCss(s("appdetails", "PlaySection")) },
    // ---- 3.4.26 (AQ1; agent m4/3426-motion) ----
    { id: "menu-backing-3426", needs: [["mainmenu", "Menu"]], css: s => menuBacking3426Css(s("mainmenu", "Menu")) },
    // ---- 3.4.26 (agent m4/3426-pages: AN2, AN3, AN5, AM11-AM17; the builders and their proof are corePages3426.ts) ----
    { id: "library-tab-line-3426", needs: [], targets: ["libraryTab", "libraryTabTitle"], css: (_s, t) => libraryTabLine3426Css([ROOT], t("libraryTab"), t("libraryTabTitle")) },
    { id: "library-filters-3426", needs: [], css: () => libraryFilters3426Css([`[${LIBRARY_FILTERS_ATTRIBUTE_3426}]`, ...learnedLibraryFilters().map(compound => compound.replace(/[^\w.-]/g, "")).filter(Boolean)]) },
    { id: "library-coverless-3426", needs: [["library", "GamepadLibrary"], ["portrait", "LibraryItemBox"]], css: s => coverless3426Css(s("library", "GamepadLibrary"), s("portrait", "LibraryItemBox"), learnedCoverlessName()) },
    { id: "game-pages-3426", needs: [], css: s => romPlayLine3426Css() + forgeRows3426Css() +
      controllerPage3426Css([s("configurator", "ControllerConfiguratorMain")], [s("configurator", "CurrentConfigurationButton")]) },
    { id: "settings-rows-3426", needs: [], css: s => settingsRows3426Css() +
      settingsRest3426Css(["PagedSettingsDialog", "PagedSettingDialog_ContentColumn"].map(key => s("settings", key))) },
    { id: "downloads-3426", needs: [], css: s => downloads3426Css({ top: s("downloads", "TopSection") || undefined, row: s("downloads", "SectionItem") || undefined,
      name: s("downloads", "Name") || undefined, lists: [s("downloads", "ItemLists")] }) },
    // ---- 3.4.27 (agent m4/3427-core: AS2, AS7, AS8, AS12; the builders and their proof are core3427Core.ts) ----
    // AS2 (23-game-steam.json, Play div._3ydigb6zZAjJ0JCDgHwSYA at 38,664): Steam's Play carries no background image at
    // rest and exactly Core's white line focused (the same three layers The Collector's Play shows), whatever Steam or an
    // older rule layered on it; no background blend either. Steam's Play only (The Collector's has its own rules).
    { id: "game-play-image-3427", needs: [["appdetails", "ActionRow"]], css: s => {
      const d = (key: string) => s("appdetails", key) ? `${ROOT} ${s("appdetails", key)}` : "";
      const a = (key: string) => s("actionbutton", key) ? `${ROOT} ${s("actionbutton", key)}` : "";
      const panel = d("ActionButtonAndStatusPanel");
      const play = [a("PlayButton"), panel ? `${panel} > .DialogButton:first-child` : "", panel ? `${panel} > :first-child .DialogButton` : "",
        ...(a("PlayButtonContainer") ? [`${a("PlayButtonContainer")} > .DialogButton`, `${a("PlayButtonContainer")} > * > .DialogButton`] : [])].filter(Boolean)
        .map(sel => `${sel}:not(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle):not(.romm-game-view *)${CORE_UI_BOOST.repeat(3)}`);
      if (!play.length) return "";
      const B = CORE_PLAY_BUTTON;
      const line = focusLineLayers(B.line.color, { heightPx: B.line.heightPx, bottomPx: B.line.bottomPx, lengthPx: B.line.lengthPx });
      return `${play.join(",")}{${imp({ "background-image": "none", "background-blend-mode": "normal" })}}` +
        `${play.map(sel => `${sel}:is(.gpfocus,:focus-visible,:focus)`).join(",")}{${imp({ ...line, "background-color": B.focus, "background-blend-mode": "normal" })}}`;
    } },
    // AS7: the Library's focus line under the cover (17-library-retro.json, box div.WYgDg9NyCcMIVuMyZ_NBC).
    { id: "library-line-under-3427", needs: [["library", "GamepadLibrary"], ["portrait", "LibraryItemBox"]], css: s =>
      libraryLineUnder3427Css([`${ROOT} ${s("library", "GamepadLibrary")} ${s("portrait", "LibraryItemBox")}`]) },
    // AS12: Steam's cyan download bar on a Library cover is crimson.
    { id: "library-cover-bar-3427", needs: [["library", "GamepadLibrary"], ["portrait", "LibraryItemBox"]], css: s =>
      libraryBar3427Css([`${ROOT} ${s("library", "GamepadLibrary")} ${s("portrait", "LibraryItemBox")}`]) },
    // AS8: Steam Settings' resting row plates flat, Steam-blue status words crimson.
    { id: "settings-controller-3427", needs: [], css: s =>
      settings3427Css(["PagedSettingsDialog", "PagedSettingDialog_ContentColumn"].map(key => s("settings", key)).filter(Boolean).map(sel => `${ROOT} ${sel}`), ROOT) },
    // ---- 3.4.27 (AS4; agent m4/3427-capture): Steam's hidden top-bar download indicator runs no transition (coreCapture3427.ts) ----
    { id: "capture-3427", needs: [["header", "Header"]], css: s => captureCss3427(["HeaderDownloadContainer", "DownloadStarted", "DownloadStartedSVG", "DownloadStartedProgressBar"].map(key => s("header", key)).filter(Boolean)) },
    // ---- 3.4.28 (agent m4/3428-pages; the builders and their proof are corePages3428.ts) ----
    // AW1 (39-media-steam-menu.json, div.ClipManager.Panel.Focusable 0,40 1348x678 read as "compact"): no plate, line or
    // bar on a focused element the palette reader marked page-sized, nor on Media's ClipManager.
    { id: "page-plate-3428", needs: [], css: () => pagePlate3428Css() },
    // AW3 (51-settings-core-controller-2.json, div.eKmEXJCm_lgme24Fp_HWt...Panel.Focusable at 308,481, rgb(35, 38, 46) at
    // rest one wrapper under .DialogControlsSection): every Settings field row flat at rest.
    { id: "settings-rows-3428", needs: [], css: s => settingsRows3428Css([s("gamepaddialog", "Field")]) },
    // ---- 3.4.28 (AW5; agent m4/3428-perf): the Power menu on its own opaque #000 with the one Starfield from the first frame (core3428Perf.ts) ----
    { id: "power-backdrop-3428", needs: [], css: () => power3428Css(ROOT) },
  ];
  return list;
}

// ---- 3.4.26 (AQ1, Vonn + Gemini 00:13, video 9051: opening or closing the Steam menu over Media or Downloads, the page
// and the footer flashed and shifted behind the menu's edge while it slid) ----
// The Steam menu (mainmenu.Menu, div._23IDiI-F_FxXotrgpY71r8 in the full snapshot core-ui-snapshot-20261208-231133.json,
// its own window MainMenu_uid74) is an opaque black panel on its own compositor layer: isolated, so nothing it draws
// (Core's stars, the lockup band) blends with what moves behind it, and promoted (will-change: transform) only while it is
// open or opening (it holds the focus, or Steam's MenuStore says the menu is open), so Steam's slide moves one finished
// layer instead of repainting the panel over a page that repaints (Media's previews, Downloads' rows).
export function menuBacking3426Css(menu: string): string {
  if (!menu) return "";
  const at = `${ROOT} ${menu}${NOT_WIDE}`;
  return `${at}{${imp({ "background-color": C.black, isolation: "isolate", "backface-visibility": "hidden" })}}` +
    `${at}${MENU_OPEN},${at}:is(html[${CORE_SIDE_OPEN_ATTRIBUTE}="menu"] *){${imp({ "will-change": "transform" })}}`;
}

// ---- 3.4.25 (AF2, AH4: the whole Big Picture frame scrolled up under the top bar) ----
// Tour 3.4.24 22-game-steam: every surface sat 19 px too high (top bar at -19, footer 698..739 with a black band under
// it) because div.BasicUI.GamepadMode (overflow: hidden, scrollHeight 788 against 758: Steam's hidden toast host
// div._1J21tLst5SEhBPkVRT53UV, translateY(30)) was scrolled to 19 by a scroll-into-view; the page's own scroller
// (_3lDczhulqraStjCitLYJ1K, the appview ScrollContainer) was at 5. Play measured 640 there and 664 on the ROM page, where
// neither was scrolled: the two Play buttons lay out at the same place, the Steam page had moved. 21-styleab-core-2 shows
// the same frame scrolled 40 px on the Library (div.ZBBhezbBR4VJYysmVhF3_ is 798 tall). `overflow: clip` clips exactly as
// hidden does but is no scroll container, so nothing can scroll the frame (programmatic scrolls included) on the Library,
// Home and game pages (data-core-route="library"; the on-screen keyboard's own pages are elsewhere).
// The 5 px: Play's bottom (706) sat 5 px inside the page's GAME_FOOTER_CLEAR_PX scroll padding (57 px), so focusing Play
// scrolled the page. The play section's controls keep only the footer's own height clear (a negative scroll margin
// cancels the padding's 16 px of air), so Play focused on screen one moves nothing, on Steam's page and a ROM's.
// ---- 3.4.25 (AF3: Steam's focused Play photographed #FF567D over bright art) ----
// The 22-game-steam capture is lifted as a whole, not the button: the hint labels (#9AA4AE) and MENU (#D6DCE4) reach 255
// there and only there, Play's fill computes exactly #E0314A, and the hero (brightness 0.6) shows undimmed: every pixel
// x1.67-1.75 while that page's hero is on screen. That is the HDR swap chain Chromium switches to when HDR content
// (an HDR hero) is shown: SDR content is written above SDR white and the GDI capture (and the TV's tone map) lift it.
// Every image and video in Core's UI is held to the standard range, so the page never leaves SDR (inherited).
export const CORE_FRAME_3425 = { frame: ".BasicUI.GamepadMode", route: "library" } as const;
// The play section's scroll margin: minus the scroll padding's air (GAME_FOOTER_CLEAR_PX minus the footer, -16 px).
export function core3425PlayScrollMarginPx(): number { return -(GAME_FOOTER_CLEAR_PX - CORE_BACKING.footerPx); }
export function core3425FrameCss(playSection: string): string {
  const onRoute = `:is([${CORE_ROUTE_ATTRIBUTE_3425}="${CORE_FRAME_3425.route}"] *)`;
  return `${ROOT} ${CORE_FRAME_3425.frame}${onRoute}${CORE_UI_BOOST}{${imp({ overflow: "clip" })}}` +
    (playSection ? `${ROOT} ${playSection}:is([${CORE_PAGE_ATTRIBUTE}="game"] *) :is(.Focusable,.DialogButton,button)${CORE_UI_BOOST}{${imp({ "scroll-margin-bottom": `${core3425PlayScrollMarginPx()}px` })}}` : "") +
    `${ROOT} body,${ROOT} :is(img,video){${imp({ "dynamic-range-limit": "standard" })}}`;
}
const CORE_ROUTE_ATTRIBUTE_3425 = "data-core-route";

// Rules that need no class map (Steam's unhashed globals only): alone, they do not make a stylesheet.
// 3.4.20: "media-empty-3420", "downloads-route-3420" and "menu-downloads-pill-3420" need no class map (route and Core's own marks).
// 3.4.24: "starfield-gaps-3424" and "settings-steam-blue-3424" neither (Core's marks, a plugin's classes, learned classes).
const ALWAYS_ON = new Set(["checkboxes", "polish-343", "game-palette", "media-page", "corners", "steam-dialogs", "steam-updater-hidden", "settings-route", "focus-no-ring", "fallback-pages", "weather-in-game", "decky-settings", "media-empty-3420", "downloads-route-3420", "menu-downloads-pill-3420",
  // 3.4.22 (Z22): the learned controller-stat classes alone never make a stylesheet.
  "game-controller-stat-3422", "starfield-gaps-3424", "settings-steam-blue-3424",
  // 3.4.25 (AF2, AF3, AH4): the frame clip and the standard range need no class map either.
  "core-frame-3425",
  // 3.4.27 (AS8): Core's marks and learned classes in Settings alone never make a stylesheet.
  "settings-controller-3427",
  // 3.4.26 (AN2, AN3, AN5, AM12-AM17): Core's marks, plugin classes and unhashed globals alone never make a stylesheet.
  "library-filters-3426", "game-pages-3426", "settings-rows-3426", "downloads-3426",
  // 3.4.28 (AW1, AW3): Core's marks and Steam's unhashed globals alone never make a stylesheet.
  "page-plate-3428", "settings-rows-3428",
  // 3.4.28 (AW5): the Power menu's backdrop (Steam's unhashed modal classes, Core's own marks) alone never makes a stylesheet.
  "power-backdrop-3428"]);

// ---- Builders (pure; tests call them directly) ----

// 3.3.14 (item 12): Steam's controller battery indicator in the top bar is hidden while Core's avatar pip reads the
// controllers' battery (coreAvatarRing.ts sets data-core-battery-known when at least one connected controller reports a
// level). Unknown: Steam's indicator stays, so the level is never lost. Found by the header class map's own keys (any key
// named Controller... or Battery...), never by position or text; the button hidden is the smallest focusable element in
// the top bar holding such an element (never the avatar's, never the search field's). No such key: nothing hidden.
export const AVATAR_BATTERY_KNOWN_ATTRIBUTE = "data-core-battery-known";
export const HEADER_BATTERY_KEY = /^(Controller|Battery)/i;
// 3.3.15 (Home review F5): the hide no longer waits for the pip. 3.3.14 hid Steam's indicator only under
// data-core-battery-known, which was never set (the pip read the controller list, which carries no battery level), so
// the indicator stayed. The keys are the header map's own; no key, nothing hidden.
export function headerBatteryParts(maps: CoreUiMaps): { header: string; keys: string[]; selectors: string[] } | undefined {
  const header = plainSelector(maps.header, "Header");
  if (!header) return undefined;
  const keys = Object.keys(maps.header ?? {}).filter(key => HEADER_BATTERY_KEY.test(key)).sort();
  const selectors = keys.map(key => plainSelector(maps.header, key)).filter((sel): sel is string => !!sel);
  return selectors.length ? { header, keys, selectors } : undefined;
}
// The top-bar button holding one of `parts` (the smallest focusable: never the avatar's, never the search field's).
export function headerButtonSelector(header: string, parts: string[], tail = ""): string[] {
  return parts.map(sel => `${ROOT} ${header} .Focusable:has(${sel}):not(:has(.Focusable)):not(:has(.avatarHolder)):not(:has(input))${tail}`);
}
export function headerBatteryCss(maps: CoreUiMaps): { css: string; keys: string[] } | undefined {
  const found = headerBatteryParts(maps);
  if (!found) return undefined;
  return { css: `/* header-battery */${headerButtonSelector(found.header, found.selectors).join(",")}{${imp({ display: "none" })}}`, keys: found.keys };
}
// 3.3.15 (Home review P10): Steam's network (globe) icon in the top bar is hidden only while it shows Steam's ordinary
// connected state: the runtime marks html with CORE_NET_OK_ATTRIBUTE while the browser reports it is online, and a
// button holding one of the header map's problem keys (offline, disconnected, limited, error, warning) is never hidden.
// Found by the header map's own key names only; none: the icon stays as Steam draws it.
export const CORE_NET_OK_ATTRIBUTE = "data-core-net-ok";
export const HEADER_NETWORK_KEY = /^(Network|Wifi|WiFi|Wireless|Ethernet|Connection|Connectivity|Internet|Globe)/;
export const HEADER_NETWORK_PROBLEM_KEY = /(Offline|Disconnected|NoConnection|NoInternet|Limited|Error|Warning|Failed|Unavailable)/i;
export function headerNetworkCss(maps: CoreUiMaps): { css: string; keys: string[]; problems: string[] } | undefined {
  const header = plainSelector(maps.header, "Header");
  if (!header) return undefined;
  const all = Object.keys(maps.header ?? {});
  const problems = all.filter(key => HEADER_NETWORK_PROBLEM_KEY.test(key)).sort();
  const keys = all.filter(key => HEADER_NETWORK_KEY.test(key) && !HEADER_NETWORK_PROBLEM_KEY.test(key)).sort();
  const parts = keys.map(key => plainSelector(maps.header, key)).filter((sel): sel is string => !!sel);
  if (!parts.length) return undefined;
  const bad = problems.map(key => plainSelector(maps.header, key)).filter((sel): sel is string => !!sel);
  const tail = `${bad.length ? `:not(:has(${bad.join(",")}))` : ""}:is([${CORE_NET_OK_ATTRIBUTE}] *)`;
  return { css: `/* header-network */${headerButtonSelector(header, parts, tail).join(",")}{${imp({ display: "none" })}}`, keys, problems };
}

// 3.3.10: 24px, the size of Steam's own rail icons (were 30, which sat off-centre in the 48 x 64 tab).
export const CORE_RAIL_ICON_PX = 24;
// 3.4.8 (queue 59): how far inside the tab its rounded fill is drawn.
export const CORE_QAM_TAB_FILL_INSET_PX = 4;
// 3.3.11: the measured visible width of the Quick Access panel (coreQamRail.ts, measureQamVisible).
export const CORE_QAM_VISIBLE_ATTRIBUTE = "data-core-qam-visible";
export const CORE_QAM_VISIBLE_VAR = "--core-qam-visible";
// 3.3.11: the Steam menu and Quick Access fill the screen top to bottom. Steam lays each popup window over its
// ViewPlaceholder in the main window, which it inset by the top bar and the footer (top 40px, bottom 40px on the TV);
// Core sets the placeholder to the full height. A Quick Access window that came out full height (coreUi.ts, sizeQam)
// gets CORE_PANEL_SAFE_TOP of room at its top.
export const CORE_QAM_FULL_ATTRIBUTE = "data-core-qam-full";
export const CORE_PANEL_SAFE_TOP = 40;
// 3.3.12: the full-height rule is a switch of its own, off by default (coreUiSetting.ts, fullPanelsSetting).
export const CORE_FULL_PANELS_ATTRIBUTE = "data-core-full-panels";
// 3.3.12: the marker powerMenuPatch.ts (POWER_MENU_MARKER) leaves inside Steam's power menu; the context menu holding it
// is the power menu.
export const CORE_POWER_MENU_ATTRIBUTE = "data-core-power-menu";
// 3.4.8 (queue 58): the power menu's spacing (was 8 px padding, 48 px rows, a 22 px inset).
export const CORE_POWER_MENU_SPACING = { padPx: 6, rowPx: 40, insetPx: 18 } as const;
const POWER_MENU_HAS = `:has([${CORE_POWER_MENU_ATTRIBUTE}])`;
// 3.3.12: set by coreSteamSettingsGuard.ts on Steam's own updater rows in Settings (hidden while Core UI is on).
export const CORE_STEAM_UPDATER_ATTRIBUTE = "data-core-steam-updater";
// 3.3.12: Settings' Starfield hosts, outermost first (CORE_UI_HOSTS); settings-pages paints these black.
const SETTINGS_HOST_KEYS = ["PagedSettingsDialog", "PagedSettingsDialog_PageListColumn", "PagedSettingDialog_ContentColumn"];
// 3.3.9: Home after Art Hero with the user's options: the art fades out over its last 12%, the carousel 50vh down in a
// 70vh row (carousel height 5), the focused game's name 4em above its capsule (font height -4) at 22px (larger).
// 3.3.10: carouselHeight is gone: the row is out of the flow at carouselTop and sized by Steam (its box ran past screen
// one). The row's position and size wait for the approved Home row design.
// 3.3.11: screen one ends this far above the bottom; equal to coreHomePages.ts HOME_SCREEN_CUT_PX (a test keeps them
// equal). 3.3.12: 50 (half the footer band and half screen two's tab row: the tab names sit inside the footer band).
export const CORE_HOME_SCREEN_CUT_PX = 50;
export const CORE_HOME_ART = { fadeFrom: 88, carouselTop: 50, labelEm: 4, labelPx: 22 } as const;
// 3.3.10: how long the top bar takes to slide out and back.
export const CORE_HEADER_HIDE_MS = 200;
// 3.3.15 (Home review P1, Library review): the black bands behind the top bar (Home scrolled) and the footer (Library),
// and the fade under the Library's tab row (chrome-backing).
export const CORE_BACKING = { barPx: 40, fadePx: 32, footerPx: 41, footerFadePx: 48, tabFadePx: 16, gridClearPx: 72 } as const;
// 3.4.18 (V11): how far a game page's scroller ends above the screen's bottom edge: the footer and a 16 px gap.
export const GAME_FOOTER_CLEAR_PX = CORE_BACKING.footerPx + 16;
// 3.4.19 (W21): the Library grid's padding on each side (Gemini's 6px 36px 12px; the top clears the strip, the bottom
// keeps CORE_BACKING.gridClearPx for the footer).
export const LIBRARY_GRID_SIDE_PX = 36;
// 3.4.19 (W22): Media's capture tiles and its clip badge.
export const MEDIA_TILE = { radiusPx: 6, badge: "rgba(0,0,0,0.58)" } as const;
export const MEDIA_EMPTY = { iconPx: 46, iconEdge: "rgba(255,255,255,0.14)", iconFill: "rgba(255,255,255,0.03)", titlePx: 18, titleWeight: 800, titleColor: "#F5F7FA",
  bodyPx: 13, bodyColor: "#9AA3AE", pillFill: "rgba(35,40,46,0.72)", pillEdge: "rgba(255,255,255,0.08)" } as const;
// 3.4.19 (W19): the game page's tab row (Steam's and the ROM page's): sticky under the top bar at its resting offset
// (coreUi.ts GAME_VIEW_TOP_INSET, kept equal by a test), opaque black, and a solid black copy of itself drawn that far
// up (a plain offset box shadow, no blur), so the band between the screen's top and the row is black too.
export const GAME_TAB_ROW_TOP_PX = 40;
// 3.4.20 (X5): the band a game page's scroller keeps clear at its top: the top bar's room plus the sticky tab row.
export const GAME_TAB_ROW_CLEAR_PX = GAME_TAB_ROW_TOP_PX + 56;
export const GAME_TAB_ROW_BACKING = { position: "sticky", top: `${GAME_TAB_ROW_TOP_PX}px`, "z-index": "6", "background-color": "#000000", "background-image": "none",
  "box-shadow": `0 -${GAME_TAB_ROW_TOP_PX}px 0 0 #000000` } as const;
// 3.4.19 (W19, the owner's approved exception to the no-gradient rule): the dark fade behind a game page's footer row
// only (the footer's own box, never above it: 3.4.18 V11's band ran up over Install), so scrolled cards never wash out
// MENU / OPTIONS / SELECT / BACK.
export const GAME_FOOTER_FADE = "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.92) 45%, #000 100%)";
// 3.4.19 (W19): the Play / Install button, one size on both game pages: 126 x 42, 4 px corners, gunmetal #23282E at rest,
// flat crimson #E0314A on focus with a 28 x 2.5 white line 4 px up inside; no gradient, no ring, no lift.
// 3.4.24 (joint list 9): the band at the top of Settings' content pane kept clear of scrolled rows (the top bar's
// height, 40 px at the TV's 1348 x 758; the snapshot's top bar is 0 to 40).
export const SETTINGS_HEADER_CLIP_PX = 40;
// 3.4.24 (AD9): set on <html> by powerMenuPatch.ts while Core's power list is mounted (equal to its POWER_OPEN_ATTRIBUTE).
export const CORE_POWER_OPEN_ATTRIBUTE = "data-core-power-open";
export const CORE_PLAY_BUTTON = { widthPx: 126, heightPx: 42, radiusPx: 4, rest: "#23282E", focus: "#E0314A", text: "#FFFFFF", glyphPx: 20, padXPx: 12,
  line: { lengthPx: 28, heightPx: 2.5, bottomPx: 4, color: "#FFFFFF" } } as const;
// 3.3.15: set by coreUi.ts on the element that scrolls the Library's grid (its padding keeps the last row above the hints).
export const CORE_LIBRARY_SCROLLER_ATTRIBUTE = "data-core-library-scroller";
// 3.4.24 (AD2): the focused Library cell's layer, the line's layer inside its cover, and the room kept under a cover
// (the footer, 41 px, and 10 px of air: coreLibraryKeeper.ts KEEPER_BOTTOM_ROOM_PX).
export const LIBRARY_CELL_LIFT_Z = 30;
export const LIBRARY_LINE_Z = 2147483000;
export const LIBRARY_COVER_BOTTOM_ROOM_PX = 51;
// 3.3.15 (Library review: one left edge): the left edge of the Library's first tile, measured by coreUi.ts while the
// Library is shown; the footer's hints and the tab rows start there (Home's inset otherwise).
export const CORE_EDGE_VAR = "--core-edge";
// 3.3.15 (N4): Home's left and right inset in vw (equal to coreHomePages.ts HOME_ROW.insetVw; a test keeps them equal):
// the row, the page names, the tab row and the footer's hints all start here.
export const CORE_HOME_INSET_VW = 3.33;
// 3.3.15 (P3): the L1 / R1 keys beside Home's page names (screen one) and tab names (screen two): one look, beside the
// names they switch. Equal to coreHomeScreen.tsx's .core-key (a test keeps them equal).
// 3.4.0: equal to coreEmptyStates.ts's TAB_DENSITY, TAB_CLIPPED_ATTRIBUTE, HERO_FALLBACK_ATTRIBUTE, HERO_COVER_VAR and
// HERO_COVER, and to coreDownloads.ts's DOWNLOADS_EMPTY_CLASS (kept here so the sheet imports nothing new; a test keeps
// them equal).
// 3.4.19 (W14b: nine Library tabs overflowed the row and Steam scrolled it): a step for nine tabs.
export const TAB_DENSITY: Array<{ from: number; padPx: number; gapPx: number }> = [{ from: 1, padPx: 16, gapPx: 8 }, { from: 6, padPx: 12, gapPx: 8 }, { from: 8, padPx: 9, gapPx: 6 }, { from: 9, padPx: 7, gapPx: 5 }, { from: 10, padPx: 6, gapPx: 5 }];
export const TAB_CLIPPED_ATTRIBUTE = "data-core-tab-clipped";
export const TAB_DENSITY_ATTRIBUTE = "data-core-tab-density";
export const HERO_FALLBACK_ATTRIBUTE = "data-core-hero";
export const HERO_COVER_VAR = "--core-hero-cover";
export const HERO_COVER = { blurPx: 28, brightness: 0.45, scale: 1.12 } as const;
export const DOWNLOADS_EMPTY_CLASS = "core-downloads-empty";
// 3.3.15: the top bar's search field is at most this wide.
export const CORE_SEARCH_MAX_PX = 320;
// 3.4.0 (UI Tour 06-library.png): at rest the field is its magnifier alone, this wide; it opens to CORE_SEARCH_MAX_PX
// only while it holds the focus.
export const CORE_SEARCH_ICON_PX = 40;
export const CORE_SEARCH_OPEN_MS = 120;
// 3.4.23 (AC8): the air between the focused field's crimson bar gutter and its magnifier.
export const SEARCH_ICON_GAP_PX = 4;
// 3.4.0 (UI Tour: the top bar differed by page): one top bar everywhere. The clock group keeps Steam's own place at the
// right on every page (the date script's "Clock on the left" order is overridden while Core UI is on: on the Library
// it put the clock before a full-width search field, near the middle of the screen), and the search field is the
// magnifier at the right end of its holder until it takes the focus (Steam's Library drew its full field with "Search
// for games or profiles..." there, Home an icon). The input keeps a box at rest, so the D-pad still reaches it.
function topBarLayoutCss(header: string, field: string): string {
  const focused = SEARCH_FOCUSED(field);
  return `${header} [data-playhub-clock-left]{${imp({ order: "0" })}}` +
    `${header} :has(> div > input){${imp({ "justify-content": "flex-end" })}}` +
    `${field}{${imp({ "margin-left": "auto", "max-width": `${CORE_SEARCH_ICON_PX}px`, "min-width": `${CORE_SEARCH_ICON_PX}px`, overflow: "hidden", "flex-shrink": "0",
      transition: `max-width ${CORE_SEARCH_OPEN_MS}ms ease-out` })}}` +
    `${field} > input{${imp({ opacity: "0", "caret-color": "transparent" })}}` +
    `${focused.join(",")}{${imp({ "max-width": `${CORE_SEARCH_MAX_PX}px`, width: `${CORE_SEARCH_MAX_PX}px` })}}` +
    `${focused.map(sel => `${sel} > input`).join(",")}{${imp({ opacity: "1", "caret-color": C.crimson })}}` +
    `@media (prefers-reduced-motion: reduce){${field}{${imp({ transition: "none" })}}}`;
}
export const CORE_PAGE_KEY = { heightPx: 17, padPx: 5, gapPx: 12, borderPx: 1.5, fontPx: 9 } as const;
// One L1 / R1 key's declarations (a ::before / ::after body): the outlined key Core draws beside a tab row's names.
export function pageKeyCss(label: string): string {
  return imp({ content: `"${label}"`, display: "inline-flex", "align-items": "center", "justify-content": "center", "align-self": "center", flex: "none",
    height: `${CORE_PAGE_KEY.heightPx}px`, padding: `0 ${CORE_PAGE_KEY.padPx}px`, margin: `0 ${CORE_PAGE_KEY.gapPx}px`, border: `${CORE_PAGE_KEY.borderPx}px solid ${C.hint}`, "border-radius": SMALL,
    "font-size": `${CORE_PAGE_KEY.fontPx}px`, "font-weight": "700", color: C.hint, "line-height": "1", "letter-spacing": "0", "text-transform": "none", "background-color": "transparent", position: "static", opacity: "1" });
}
// 3.3.15 (B1): never past 15% of the screen, whatever was measured (coreUi.ts LIBRARY_EDGE_MAX_SHARE).
const EDGE = `min(var(${"--core-edge"}, ${CORE_HOME_INSET_VW}vw), 15vw)`;
// 3.3.10: whether the top bar is hidden for a page scrolled this far. Hidden once the page's first screen has scrolled
// under the bar (the content below the fold would reach it: the viewport less two bar heights, at least 80px); shown
// again once back above that line by more than HYSTERESIS, so a small scroll at the line does not flicker it.
export const CORE_HEADER_HYSTERESIS = 48;
export function headerHidden(scrollTop: number, viewportHeight: number, headerHeight: number, wasHidden: boolean): boolean {
  if (!(scrollTop > 0) || !(viewportHeight > 0)) return false;
  const line = Math.max(80, viewportHeight - 2 * Math.max(0, headerHeight || 0));
  if (scrollTop > line) return true;
  if (scrollTop < line - CORE_HEADER_HYSTERESIS) return false;
  return wasHidden;
}
// 3.4.19 (W19, game view parity: the top bar was missing on every ROM tab, 26-30, and on Steam's Activity once scrolled):
// a game page (Steam's or a ROM's, html[data-core-page="game"]) keeps the top bar on every tab, however far it is
// scrolled. The ROM page's hero is a whole screen tall, so its screen two always lay past the line where the bar hides;
// Steam's hero is shorter, so its tabs kept the bar until the page scrolled further. The sticky tab row's black backing
// (game-screen-two) keeps scrolled content from showing under the bar.
// 3.4.19 (W20, Home polish): Home's screen two (Favorites, Achievements, Apps, and the Consoles page's tabs) keeps the top
// bar too; coreUi.ts passes "home" while Home's screen one is in the document. The bar's backing band ("backed") keeps
// the scrolled tiles from showing under the clock.
export function headerHiddenOnPage(page: string | null | undefined, scrollTop: number, viewportHeight: number, headerHeight: number, wasHidden: boolean): boolean {
  // 3.4.19 (W22): Media too.
  if (page === "game" || page === "home" || page === "media") return false;
  // 3.4.21 (Y7): Search too: its pill lives in the top bar (centred under it, above the tabs) and is always shown.
  if (page === "search") return false;
  return headerHidden(scrollTop, viewportHeight, headerHeight, wasHidden);
}
// 3.3.9: the top bar's only shadow, for text over bright art (soft, dark, no glow colour).
export const CORE_HEADER_TEXT_SHADOW = "0 1px 3px rgba(0,0,0,0.65)";
// 3.3.9: the clean game view's measures (Clean Gameview v1.8 Lz's defaults, as The Collector's GAME_VIEW): an 80px play bar
// over the 40px footer, the logo at most 120px, the art at 60% brightness, 48px square buttons, a 600ms fullscreen enter.
// 3.3.15: logoLeftPx, the page's left margin (the tabs, the sections, the play bar start there; 38 px on the TV);
// headerInsetPx, the inset of Steam's header box that holds the logo (26 px on the TV, 3.3.14 snapshot).
export const CORE_GAME_VIEW = { playbar: 80, footer: 40, logo: 120, brightness: 0.6, button: 48, enterMs: 600, logoLeftPx: 38, headerInsetPx: 26 } as const;
// 3.4.8 (queue 25): the band behind Play and the stats: black at this opacity, solid for its lower solidPct, rising this far
// above the row. Queue 47: the inner room of a game page's cards.
export const CORE_PLAY_SCRIM = { opacity: 0.72, solidPct: 35, risePx: 140, sidePx: 64 } as const;
export const CORE_GAME_CARD_PAD = { xPx: 22, yPx: 18 } as const;
// 3.3.15: equal to coreUiDom.ts's CORE_PALETTE_ATTRIBUTE / CORE_FLAT_ATTRIBUTE / CORE_INK_ATTRIBUTE (a test keeps them equal).
// 3.3.15: the dark scrim over a page behind a floating panel or behind a game page's own art (equal to coreGameView.ts
// CORE_GAME_VIEW_STYLE.backdrop.scrim; a test keeps them equal).
export const CORE_PAGE_SCRIM = "rgba(0,0,0,0.72)";
// 3.3.15 (I2): the in-game icon column's icon inset (Steam's own, inside the collapsed strip).
export const INGAME_ICON_INSET_PX = 20;
export const CORE_PAL_ATTRIBUTE = "data-core-pal";
export const CORE_FLAT_ATTR = "data-core-flat";
export const CORE_INK_ATTR = "data-core-ink";
// 3.3.15: equal to coreUiDom.ts's PALETTE_SEEN_ATTRIBUTE (a test keeps them equal).
export const PALETTE_SEEN_ATTR = "data-core-pal-seen";
// 3.4.15: equal to coreUiDom.ts CORE_SHAPE_ATTRIBUTE.
export const CORE_SHAPE_ATTR = "data-core-pal-shape";
// 3.4.6 (queue 14c, Library density, approved Dec 4): six covers a row as before, each drawn the full size of Steam's
// slot (was 84%: about 19% larger), so the gaps between covers are Steam's own gutters (the Home row's spacing) and the
// gap between rows shrinks by the same amount; the stars still show in every gutter and margin (no panel behind them).
export const CORE_LIBRARY_CAPSULE_SCALE = 1;
// 3.3.15: a focused tile (Home's row, the Library) lifts this far and draws this crimson bar along its bottom edge
// (equal to coreHomePages.ts HOME_ROW.liftPx / focusBarPx; a test keeps them equal).
export const CORE_TILE_FOCUS = { liftPx: 7, barPx: 4 } as const;
// 3.4.13 polish: the space between two rows of Search results, the Library's row spacing on the TV (tour 07: about 59
// screenshot px at 1920 wide, 41 CSS px on the 1348 px wide TV).
export const SEARCH_ROW_GAP_PX = 40;
// Of that gap, the part above each row: the focused tile's lift and its ring (7 + 2 + 3 px) never reach the row above
// or the tab row's fade.
export const SEARCH_ROW_LIFT_ROOM_PX = 12;
// 3.4.12: set by coreUi.ts on the Library's scroller (its own top padding plus LIBRARY_TOP_CLEAR_PX: the lift, the ring's
// 5 px and the tab row's fade), applied by chrome-backing only while it is set.
export const CORE_LIBRARY_TOP_VAR = "--core-library-top";
// 3.4.22 (Z15): the Library grid scroller's top for the whole document (coreUi.ts markLibrary), read by
// libraryGridStartCss.
export const CORE_LIBRARY_TOP_ROOT_VAR = "--core-library-top-doc";
// 3.4.12: how much lower Steam Settings' page list starts (its first row on the page title's line).
export const SETTINGS_LIST_TOP_PX = 17;
// 3.4.18 (V10): the room at the end of every Settings pane: Steam's footer and a gap.
export const SETTINGS_PANE_FOOTER_PX = 72;
export const LIBRARY_TOP_CLEAR_PX = 16;
// Home's capsules (3.3.8): smaller at the TV's 1348 x 758 viewport, so Steam's focus growth stays inside the row.
export const CORE_HOME_CAPSULE_SCALE = 0.8;
// 3.4.18 (V17): how much a focused Library cover grows: the shared cover-focus amount (coreFocus.ts).
export const LIBRARY_FOCUS_SCALE = COVER_FOCUS_SCALE;
export const CORE_TAB_ICON_PX = 24;
// 3.4.23 (AC12): Core's Quick Access slider band: 16 px tall, the 4 px track on its midline, the 15 px knob centred on it.
// 3.4.23 (AC14): the in-game rail's state and the game list's shift, set by coreInGameLayout.ts on the overlay's menu
// window root (equal to coreInGameLayout.ts's own constants; a test keeps them equal); the collapsed rail's width and emblem.
export const INGAME_RAIL_ATTRIBUTE = "data-core-ingame-rail";
export const INGAME_SHIFT_VAR = "--core-ingame-shift";
export const INGAME_RAIL_PX = 56;
export const INGAME_RAIL_EMBLEM_PX = 30;
// 3.4.23 (Vonn and Gemini 01:21): equal to coreGameColumn.ts GAME_ROW_CONTROLLER_CLASS and coreInGameLayout.ts
// PREVIEW_CLASS (a test keeps them equal).
export const INGAME_ROW_CONTROLLER_CLASS = "core-game-row-controller";
export const INGAME_PREVIEW_CLASS = "core-ingame-preview";
// 3.4.24 (AD16): the overlay's menu window root's focus state ("controller": Controller settings focused; "pane": the
// focus in the right column, Steam's full controller pages), the elements to keep clear over the paused game and the
// game's list (equal to coreInGameLayout.ts's own; a test keeps them equal).
export const INGAME_FOCUS_ATTRIBUTE = "data-core-ingame-focus";
export const INGAME_CLEAR_ATTRIBUTE = "data-core-ingame-clear";
export const INGAME_LIST_ATTRIBUTE = "data-core-ingame-list";
export const INGAME_RAIL_EMBLEM = "data:image/svg+xml," + encodeURIComponent(CORE_EMBLEM_SVG);
export const AC12_SLIDER = { bandPx: 16, trackPx: 4, knobPx: 15 } as const;

// 3.4.18 (V13, V15, Vonn: the Steam menu and the Settings sidebar still showed Steam's highlight, the focused entry only
// turning white; the Power menu is the reference): one rule for every navigation list, so the three cannot drift apart.
// The focused entry is the grey plate (CORE_FOCUS.fill, or `fill` where Steam lifts what is written: its context menus)
// with the crimson left bar in its own gutter and white text. Steam's own highlight is drawn on layers Core did not
// clear (the entry's ::before / ::after, a filter, a child's fill), which sat over Core's plate and read as a white
// fill; every one is cleared here. Steam may also put its focus class on a child of the entry or on a wrapper around it:
// both count. `active` (the open page's entry) keeps one quiet marker, the plate without the bar, only while the list
// does not hold the focus (`list`); with the focus in the list only the focused entry is marked.
// ---- 3.4.20 (agent m4/3420-ui: X1, X2, X8, X17, X20) ----
// X1: the sidebar's group headers' room, their hairline (and the one between sidebar and page), the open page's plate.
export const SETTINGS_GROUP_HEAD_PX = 30;
export const SETTINGS_HAIRLINE_3420 = "rgba(255,255,255,.07)";
export const SETTINGS_OPEN_FILL = "rgba(75,84,93,.72)";
// X2: the Starfield List's measures (Gemini's spec).
export const POWER_LIST = { maxWidthPx: 440, gapPx: 6, barEndPx: 7, title: "#F5F7FA", sub: "#9AA3AE" } as const;
// X8: equal to coreUi.ts GAME_TABS_CLEAR_VAR (a test keeps them equal); the room between the row and a tab's content.
export const GAME_TABS_CLEAR_VAR = "--core-game-tabs-clear";
export const GAME_TABS_CONTENT_GAP_PX = 16;
// X17: equal to coreDownloads.ts DOWNLOADS_PART_ATTRIBUTE. X20: equal to coreAvatarRing.ts AVATAR_DL_LABEL_VAR and
// MENU_DOWNLOADS_ATTRIBUTE.
export const DOWNLOADS_PART_ATTR = "data-core-dl-part";
export const DL_LABEL_VAR = "--core-dl-label";
export const MENU_DOWNLOADS_ATTR = "data-core-menu-downloads";
export const NAV_DIVIDER = "rgba(255, 255, 255, 0.11)";
// 3.4.18 (V27c): the Downloads speed graph's faint crimson fill.
export const DOWNLOADS_GRAPH_FILL = "rgba(224, 49, 74, 0.12)";
export const NAV_LIST_FOCUS = ":is(.gpfocus,:focus-visible)";
export function navListFocusCss(parts: { items: string[]; wrappers?: string[]; extraFocused?: string[]; active?: string[]; list?: string[]; fill?: string }): string {
  const { items } = parts;
  if (!items.length) return "";
  const focused = [...items.flatMap(item => [`${item}${NAV_LIST_FOCUS}`, `${item}:has(.gpfocus)`]),
    ...(parts.wrappers ?? []).flatMap(wrapper => items.map(item => `${wrapper}${NAV_LIST_FOCUS} ${item}`)), ...(parts.extraFocused ?? [])];
  const plate = parts.fill ? focusDeclarations("row", { fill: parts.fill }) : FOCUS_ROW;
  const quiet = { "background-color": parts.fill ?? CORE_FOCUS.fill, "background-image": "none", "box-shadow": "none", color: C.white };
  return `${items.flatMap(item => [`${item}::before`, `${item}::after`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "border-color": "transparent", filter: "none" })}}` +
    `${focused.join(",")}{${imp({ ...plate, "border-radius": CONTROL })}}` +
    `${focused.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", opacity: "0" })}}` +
    `${focused.map(sel => `${sel} *`).join(",")}{${imp({ color: C.white, "text-shadow": "none", "background-color": "transparent", "background-image": "none", filter: "none" })}}` +
    `${focused.map(sel => `${sel} svg *`).join(",")}{${imp({ "background-color": "transparent" })}}` +
    ((parts.active ?? []).length && (parts.list ?? []).length
      ? `${parts.list!.flatMap(list => parts.active!.map(active => `${list}:not(:focus-within):not(:has(.gpfocus)) ${active}:not(${NAV_LIST_FOCUS})`)).join(",")}{${imp({ ...quiet, "border-radius": CONTROL })}}` : "");
}

// Quick Access rows (Decky's plugin list, every ButtonItem, dropdowns) and their dialog fields.
export function qamRowCss(buttons: string[], fields: string[] = []): string {
  if (!buttons.length) return "";
  const at = (list: string[], tail = "") => list.map(sel => `${ROOT} ${sel}${tail}`).join(",");
  const focus = ":is(.gpfocus,:focus-visible,:focus)";
  return `${at(buttons)}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.steel, "box-shadow": "none", "text-shadow": "none", "border-radius": CONTROL, filter: "none" })}}` +
    `${at(buttons, focus)}{${imp({ ...FOCUS_ROW, "border-radius": CONTROL })}}` +
    // 3.4.15 (items 23, 24; the Awesome Mix and Assemble jobs' finding): the left bar is for a wide row (a ButtonItem alone
    // in its row). A compact button (one beside others in a row: transport buttons, icon buttons, a pair of small
    // buttons; an icon alone; one the reader measured compact) takes the short line underneath, plugins' buttons included.
    `${at(buttons, `:is(:not(:only-child),:has(> svg:only-child),[${CORE_SHAPE_ATTR}="compact"])${focus}`)}{${imp({ ...FOCUS_UNDER, "border-radius": CONTROL })}}` +
    `${at(buttons, `${focus} *`)}{${imp({ color: C.white })}}` +
    // 3.3.15 (QAM review Q5, Q10): a disabled button is the same gunmetal with hint-grey text (Steam dimmed it to a blue
    // grey); Decky's plugin rows put the name right after the icon (Decky spreads them to the two ends).
    `${at(buttons, ":is(:disabled,[disabled],.Disabled)")}{${imp({ "background-color": C.gunmetal, "background-image": "none", color: C.hint, opacity: "1" })}}` +
    `${at(buttons, ' [style*="space-between"]')}{${imp({ "justify-content": "flex-start", gap: "12px" })}}` +
    (fields.length ? `${at(fields)},${at(fields, "::before")},${at(fields, "::after")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
      `${at(fields, ":is(.gpfocuswithin,:focus-within)")}{${imp({ "background-color": "transparent", "background-image": "none" })}}` : "");
}

// The Library's tab bar: icon (24px) and label on one line with even spacing; transparent tabs in steel; one marker
// per tab, a short 3px underline centred under the label, shown only on hover or focus (the family's tone) and on
// the open tab (crimson, which wins). Steam's or another theme's own underlines and markers on the tab are removed.
export function libraryTabCss(parts: { scopes: string[]; tab: string[]; selected?: string[]; title?: string[]; row?: string[]; count?: string; rowFill?: string }): string {
  const { scopes, tab } = parts;
  if (!scopes.length || !tab.length) return "";
  const each = (inner: string[], tail = "") => scopes.flatMap(scope => inner.map(sel => `${scope} ${sel}${tail}`)).join(",");
  const title = parts.title ?? [], selected = parts.selected ?? [], row = parts.row ?? [];
  const tagged = tab.map(sel => `${sel}[${CORE_UI_TAB_ATTRIBUTE}]`);
  const label = title.length ? tab.flatMap(sel => title.map(inner => `${sel} ${inner}`)) : tab;
  // 3.4.13 polish (tour 04, 07: a plate on a tab that was neither focused nor open, beside the open tab's line): the
  // plate is focus only (Steam's gpfocus, a keyboard's focus-visible), never :hover. Big Picture keeps a hidden mouse
  // pointer where it was last left, and :hover follows it, so a parked pointer put a plate on whatever tab sat under it.
  // The rule for every tab row (Home, Consoles, Library, Search, game pages): the open tab = white name + the crimson
  // line under it; the focused tab = the grey plate + the crimson line inside it; focused and open = the plate and its
  // one line (the short open-tab line gives way); neither = no plate, no line.
  // 3.4.17 (tour 3.4.16 U4, U8, 09-library-installed: the ALL GAMES plate while the focus was on a cover): a tab keeps the
  // DOM's :focus-visible after Steam's gamepad focus (.gpfocus, which a keyboard moves too) has gone elsewhere, so a tab's
  // plate follows .gpfocus alone.
  const hover = tab.map(sel => `${sel}:is(.gpfocus)`);
  const hoverLabel = title.length ? hover.flatMap(sel => title.map(inner => `${sel} ${inner}`)) : hover;
  const activeLabel = title.length ? selected.flatMap(sel => title.map(inner => `${sel} ${inner}`)) : selected;
  // 3.4.15 (items 6, 12; Vonn's rule for every tab row: ONE bar, SHORT, INSIDE the box): the open tab's marker is the focus
  // line itself (CORE_FOCUS.line: the same length, height and place, inside the bottom of the label's plate), so a focused
  // open tab shows one line, never the plate's line plus a second marker under the plate.
  const L = CORE_FOCUS.line;
  const marker = { content: '""', position: "absolute", left: "50%", bottom: `${L.bottomPx}px`, width: `${L.lengthPx}px`, height: `${L.heightPx}px`, "margin-left": `-${L.lengthPx / 2}px`, "border-radius": PILL,
    "background-image": "none", "pointer-events": "none", opacity: "0" };
  return (row.length ? `${each(row)},${each(row, "::before")},${each(row, "::after")}{${imp({ "background-color": parts.rowFill ?? C.black, "background-image": "none", "backdrop-filter": "none", "box-shadow": "none" })}}` : "") +
    `${each(tab)}{${imp({ position: "relative", "background-color": "transparent", "background-image": "none", color: C.steel, "box-shadow": "none",
      "border-radius": SQUARE, "border-bottom-color": "transparent", "text-decoration": "none" })}}` +
    // Nothing else draws on the tab: no second underline, no per-icon marker.
    `${each(tab, "::before")},${each(tab, "::after")}{${imp({ content: "none", display: "none" })}}` +
    `${each(label)}{${imp({ position: "relative", display: "inline-flex", "align-items": "center", gap: "8px", "line-height": `${CORE_TAB_ICON_PX}px`, "vertical-align": "middle",
      "border-bottom-color": "transparent", "text-decoration": "none", "box-shadow": "none", "background-image": "none" })}}` +
    // 3.4.16 (tour 3.4.15 T3: small dashes in the family tones under the PlayStation, Nintendo, Sega, Xbox and Retro tabs):
    // the marker is crimson only, and only the open tab's shows. No family tone on a tab, so one marker per row.
    `${each(label, "::after")}{${imp({ ...marker, "background-color": C.crimson })}}` +
    (title.length ? `${each(tagged.flatMap(sel => title.map(inner => `${sel} :not(${inner})::after`)))}{${imp({ content: "none", display: "none" })}}` : "") +
    // 3.4.8 (queue 39, Vonn: the highlight on the label itself, not only the underline): the hovered or focused tab's
    // name sits on a gunmetal pill-cornered plate (the control radius); the tab's own box stays clear.
    // 3.4.18 (tour 3.4.17 V1: a plate, without its line, on tab 0, or tab 1 when tab 0 was open, on every tab row): the
    // label's 120 ms fill and colour transition is gone. The plate's line is a background image, which never transitions,
    // so leaving focus took the line away at once and faded the fill and the white name out over 120 ms: for that long
    // the tab wore a plate without a line, a second marker beside the open tab's line. The UI Tour's focus probe draws the
    // first tab that is not open focused for one read (coreUiSnapshot.ts captureProbes picks it), and on Steam's client the
    // fade it then started stayed in the tab's style for the page's checks and its screenshot. Fill, name and line now
    // change in one step, so a tab is plated exactly while it holds Steam's focus.
    // 3.4.19 (W14a, Vonn's video of L1 / R1 on the Library with TabMaster: the grey plate and the crimson line tracked two
    // different states, lagged a step behind and traded places; W5: two lines on the open tab of a game page): a tab row's
    // one marker is drawn from ONE selector, the tab Steam itself marks open (Selected / aria-selected): its name white
    // and the crimson line as its label's ::after. Nothing is drawn from Steam's focus class or from a mark Core writes
    // later, so the marker moves with L1 / R1 in the same frame as the tab, and a focused tab never adds a plate.
    (title.length ? `${each(label)}{${imp({ padding: "4px 10px", margin: "-4px -10px", "border-radius": CONTROL, transition: "none", "background-color": "transparent", "background-image": "none" })}}` : "") +
    `${each(hover)}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` +
    (title.length ? `${each(hoverLabel)}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none" })}}` : "") +
    (activeLabel.length ? `${each(selected)}{${imp({ "background-color": "transparent", "background-image": "none", color: C.steel, "box-shadow": "none" })}}` +
      `${each(activeLabel, "::after")}{${imp({ opacity: "1", "background-color": C.crimson })}}` : "") +
    // The icon (the tagged tab's --core-icon) before the label, on the same line.
    (title.length ? `${each(tagged.flatMap(sel => title.map(inner => `${sel}[${CORE_UI_ICON_ATTRIBUTE}] ${inner}::before`)))}` : `${each(tagged.map(sel => `${sel}[${CORE_UI_ICON_ATTRIBUTE}]::before`))}`) +
    `{${imp({ content: '""', display: "inline-block", flex: `0 0 ${CORE_TAB_ICON_PX}px`, width: `${CORE_TAB_ICON_PX}px`, height: `${CORE_TAB_ICON_PX}px`, margin: "0", position: "static",
      background: "var(--core-icon) center / contain no-repeat" })}}` +
    (parts.count ? `${each([parts.count])}{${imp({ display: "none" })}}` : "");
}

// ---- 3.4.22 (Z18, Vonn and the 3.4.21 tour: no crimson line on Library covers, Cool Boarders Pocket and Sega's Batman
// none at all (black pixels where it belongs on the 15-library-sega capture), Among Us VR a faint sliver) ----
// The line is the focused cover's ::after (coverFocusCss, z-index 5 inside the cover's own stacking context). Steam's
// portrait box holds its art in an absolute child (json/10-library-all-games-3.json and 12-library-vr.json: the box
// .WYgDg9NyCcMIVuMyZ_NBC = portrait.LibraryItemBox, its art ._1R9r2OBCxAmtuUVrgBEUBw > img, then the badge row
// .tvCvyQrDNndbXWp_b5__b), whose own layers (a bottom shade over the art, the badge row) can stack above z-index 5: a
// dimmed line on bright art, none on dark art, as captured. In the Library the box is isolated (its own stacking
// context at rest too) and its line sits above every layer of the art (LIBRARY_LINE_LAYER), with a dark edge so it reads
// on white and red covers. Favorites, Home and Search keep coverFocusCss exactly; the settle guard still gates only the
// transition.
export const LIBRARY_LINE_LAYER = 60;
export const LIBRARY_LINE_EDGE = "0 1px 6px rgba(0, 0, 0, 0.9), 0 0 0 1px rgba(0, 0, 0, 0.45)";
export function libraryLineCss(boxes: string[]): string {
  if (!boxes.length) return "";
  return `${boxes.join(",")}{${imp({ isolation: "isolate" })}}` +
    `${boxes.map(sel => `${sel}::after`).join(",")}{${imp({ "z-index": String(LIBRARY_LINE_LAYER), "box-shadow": LIBRARY_LINE_EDGE })}}`;
}

// ---- 3.4.22 (Z12, Z14, Z15): the Library's tab row and grid start, as static CSS (applies on the first frame) ----
// Z12 (Vonn's photos: a coloured dash under the PlayStation, Nintendo, Sega, Xbox and Retro icons, in exactly the family
// tones): Core draws no tone on a tab since 3.4.16, so the dash is the bottom band of the user's own tab icons (map.json,
// get_core_icons: the family icons carry a tone bar under the glyph, measured at ~88% of the 24 px box on the 3.4.21
// capture, the glyph ending at ~66%). A family tab's icon is drawn without its bottom LIBRARY_TAB_ICON_CUT_PCT.
// Z14 (Vonn's video: the row lurched sideways on every L1 / R1 although all nine tabs fit): a row whose tabs all fit
// (coreUi.ts markTabRows writes TABS_FIT_ATTRIBUTE on its scroller) clips instead of scrolling, so Steam's
// scroll-into-view of the new tab cannot move it; only the marker moves. A row that overflows still scrolls.
// Z15 (Vonn's video: 1-game and multi-row tabs started the grid in different places): the grid scroller of every tab
// takes the document's measured top (CORE_LIBRARY_TOP_ROOT_VAR, coreUi.ts markLibrary) and Core's paddings from its first
// frame, through Steam's class (tabbedpage.TabContentsScroll inside the Library), with a stable scrollbar gutter; the
// art box of a cover still loading is black, not Steam's slate.
export const TABS_FIT_ATTRIBUTE = "data-core-tabs-fit";
export const LIBRARY_TAB_ICON_CUT_PCT = 22;
export function library3422Css(scopes: string[], s: (map: CoreUiMapName, key: string) => string, t: (id: string) => string[]): string {
  const each = (list: string[], tail = "") => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}${tail}`)).join(",");
  const tabs = t("libraryTab"), titles = t("libraryTabTitle");
  if (!scopes.length) return "";
  const toned = tabs.map(tab => `${tab}[${CORE_UI_TAB_ATTRIBUTE}][${CORE_UI_TONE_ATTRIBUTE}][${CORE_UI_ICON_ATTRIBUTE}]`);
  const icons = titles.length ? toned.flatMap(tab => titles.map(title => `${tab} ${title}::before`)) : toned.map(tab => `${tab}::before`);
  const scroll = s("tabbedpage", "TabContentsScroll");
  const box = s("portrait", "LibraryItemBox");
  const lib = s("library", "GamepadLibrary");
  const b = CORE_BACKING;
  return (tabs.length ? `${each(icons)}{${imp({ "clip-path": `inset(0 0 ${LIBRARY_TAB_ICON_CUT_PCT}% 0)` })}}` +
      `${each(tabs.map(tab => `:has(> ${tab})[${TABS_FIT_ATTRIBUTE}]`))}{${imp({ "overflow-x": "clip", "overflow-y": "clip", "scroll-behavior": "auto", transform: "none", translate: "none", transition: "none" })}}` : "") +
    (scroll && lib ? `${ROOT}[style*="${CORE_LIBRARY_TOP_ROOT_VAR}"] ${lib} ${scroll}{${imp({ top: `var(${CORE_LIBRARY_TOP_ROOT_VAR})`, "padding-top": `${LIBRARY_TOP_CLEAR_PX}px`, "scroll-padding-top": `${LIBRARY_TOP_CLEAR_PX}px`,
      "padding-left": `${LIBRARY_GRID_SIDE_PX}px`, "padding-right": `${LIBRARY_GRID_SIDE_PX}px`, "scroll-padding-inline": `${LIBRARY_GRID_SIDE_PX}px`,
      "padding-bottom": `${b.gridClearPx}px`, "scroll-padding-bottom": `${b.gridClearPx}px`, "box-sizing": "border-box", "scrollbar-gutter": "stable" })}}` : "") +
    (lib ? `${ROOT} ${lib} [${CORE_LIBRARY_SCROLLER_ATTRIBUTE}]{${imp({ "scrollbar-gutter": "stable" })}}` : "") +
    (box && lib ? `${ROOT} ${lib} ${box} > div:first-child{${imp({ "background-color": C.black })}}` : "");
}

// 3.4.19 (W14c, Vonn's video: rapid L1 / R1 caught Steam's sideways tab slide mid-way: black frames, clipped columns and
// flat grey placeholder tiles): the Library's tab content never slides (its transition track and the panes in it take no
// transition, animation or offset), and a placeholder tile Steam draws while covers load is near-black, never grey.
export const LIBRARY_PLACEHOLDER_FILL = "#0E1116";
// 3.4.19 (W17): the avatar's download icon crossfade and the paused ring's steel.
export const AVATAR_DL_FADE_MS = 280;
export const DOWNLOADS_BANNER_FILL = "rgba(12, 15, 20, 0.6)";
export const AVATAR_DL_PAUSED_STROKE = "#9AA3AE";
// 3.4.19 (W16): a play-bar stat that is a text label and a value holding one picture and nothing else (Steam's controller
// stat), never a button, a focusable or a group of buttons.
const NOT_CONTROL = ":not(:is(button,.DialogButton,[role=\"button\"],.Focusable))";
export const STAT_ICON_ONLY = `:is(div,span)${NOT_CONTROL}:not(:has(:is(button,.DialogButton,[role="button"],.Focusable))):has(> :first-child:not(:has(svg,img)):not(:empty)):has(> :nth-child(2):last-child${NOT_CONTROL} > svg:only-child)`;
// 3.4.19 (W7): Forge's boxes (its card and panel classes, on a Steam game's Mods tab and a ROM page's summary).
// 3.4.19 (W19, capture 24: Steam's Mods tab still one big box): the tab's root is .forge-mods.forge-tabpane, and Forge up to
// 1.22.3 drew its pane as .forge-pane, which no pattern above matched. From Forge 1.22.4 the tab is .forge-title, then
// .forge-section groups (a .forge-kicker over .forge-navrow rows) with no pane; Forge draws the rows' plate, bar and line
// itself, so Core only takes every box away (the root, a pane, a section) and styles nothing inside.
export const FORGE_BOXES = ':is(.forge-card,.forge-pane,.forge-tabpane,.forge-mods,[class*="forge-"][class*="card"],[class*="forge-"][class*="panel"],[class*="forge-"][class*="section"])';
export function libraryTabSwitchCss(scopes: string[], s: (map: CoreUiMapName, key: string) => string): string {
  const track = ["ContentTransition", "TabContents", "TabContentsScroll"].map(key => s("tabbedpage", key)).filter(Boolean);
  const each = (list: string[], tail = "") => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}${tail}`)).join(",");
  const placeholders = ['[class*="Placeholder"]', '[class*="placeholder"]', '[class*="Skeleton"]', '[class*="skeleton"]'];
  return (track.length ? `${each(track)},${each(track, " > *")}{${imp({ transition: "none", animation: "none", translate: "none" })}}` : "") +
    `${each(placeholders)}{${imp({ "background-color": LIBRARY_PLACEHOLDER_FILL, "background-image": "none", animation: "none", "box-shadow": "none" })}}`;
}

// 3.3.15 (Home review I2, P3, N4; Library review L3, L6/LP6, L7, nitpick): what Home's and the Library's tab rows share
// (their designs otherwise stay separate: Home's names centred on the footer's line, the Library's with icons and the
// console tones). The open tab's name is white over its crimson bar; Steam's own L1 / R1 pictures (white pills, the L1
// cut off at the left edge of the Library) are hidden and Core's L1 / R1 keys sit beside the tab names, the same outlined
// keys as Home's page names (CORE_PAGE_KEY); the tabs sit edge to edge (Steam left 1 to 3 px between them); the row
// starts at the page's left edge (EDGE).
// 3.3.15 (Vonn: the L1 / R1 keys only once you are at the tabs): `reveal` hides the keys beside the tab names until the
// focus is in the tabbed page (Home's Favorites / Achievements / Club, a game page's tabs): at the top of the page, in
// the hero or Home's row, they are not drawn; they fade in over KEYS_FADE_MS. "" is the scope itself; a selector is an
// element inside it (a game page's tabbed page, inside the page that also holds the hero and the play bar).
export const KEYS_FADE_MS = 120;
// 3.4.18 (V7, Vonn: Home's bottom bar keeps its names; L1 / R1 only while the bar or the content under it has the
// controller's focus, faded in and out, never moving the names): `reveal` may also be the full selectors of the element
// whose focus reveals the keys ({ at }), with its own fade. Home passes its tabbed page only, gated on screen two:
// 3.4.17 revealed on Home's scopes, and one of them is BasicHome, which also holds the shelf, so the keys showed while
// the focus sat on the shelf (tour 3.4.17, 01-home).
// 3.4.20 (X24): the Search page's marks (written by coreSearchPage.ts) and its look's values.
export const SEARCH_PILL_ATTRIBUTE = "data-core-search-pill";
export const SEARCH_EMPTY_ATTRIBUTE = "data-core-search-empty";
export const SEARCH_VOICE_ATTRIBUTE = "data-core-search-voice";
export const SEARCH_CLEAR_ATTRIBUTE = "data-core-search-clear";
export const SEARCH_STRIP_ATTRIBUTE = "data-core-search-strip";
export const SEARCH_SETTLED_ATTRIBUTE = "data-core-search-settled";
export const SEARCH_PILL = { maxWidthPx: 560, heightPx: 44, radiusPx: 10, rest: "rgba(35,40,46,0.62)", edge: "rgba(255,255,255,0.10)", placeholder: "#9AA3AE" } as const;
export const SEARCH_VOICE = { color: "#39D0FF", sizePx: 30, fill: "rgba(57,208,255,0.14)" } as const;
export const SEARCH_COVERLESS = { gradient: "linear-gradient(145deg,#21262D,#12151A)", edge: "rgba(255,255,255,0.08)", tick: "rgba(224,49,74,0.72)", tickW: 14, tickH: 2, tickInset: 8 } as const;

// 3.4.21 (Y7, Y13: "the 3.4.20 Search work mostly didn't land on the TV", tour 3.4.20 49 / 50 and their snapshots):
// - The pill is Steam's own top-bar field (header > div holding the <input>, json/49 top-bar). The 3.4.20 rules for it
//   were weight (0,3,1); the top bar's rules (search-field, topBarLayoutCss) carry the class map's boost (an id's weight),
//   so at rest the field stayed the 40 px magnifier (its clipped voice chip read as a stray "("), and focused it took
//   the 320 px top-bar width and FOCUS_UNDER's 28x3 line under the placeholder. Every pill rule now carries SEARCH_WEIGHT
//   (three boosts) and the pill leaves the bar's flow: absolute in the header, centred, SEARCH_PILL_PLACE.topPx down,
//   over a band the tabbed page makes room for (its margin-top).
// - The voice chip's glyph was filled white by searchFocusIconCss ("svg *{fill:white}" while the field has focus): it
//   is outlined cyan now, at the weight that wins.
// - The coverless rule matched LibraryImageWithName, which wraps EVERY result (json/49: the gradient and its 0.08 edge on
//   all four tiles), so the tick showed on every tile; and the coverless tile's navy is Steam's placeholder <img>, which
//   no background rule reached. coreSearchPage.ts now marks the art (SEARCH_ART_ATTRIBUTE) and, only where Steam writes
//   the game's name over it, SEARCH_COVERLESS_ATTRIBUTE; the gradient, the tick (a background layer: ::before is the
//   cover focus's sheen) and the hidden placeholder are for marked tiles only.
// - The focused result takes Core's cover focus on the marked art; its wrappers (Steam's 10 px overflow-hidden panel)
//   let the lift show, and the palette's compact-item plate and line stay off the tile.
export const SEARCH_ART_ATTRIBUTE = "data-core-search-art";
export const SEARCH_ART_WRAP_ATTRIBUTE = "data-core-search-art-wrap";
export const SEARCH_COVERLESS_ATTRIBUTE = "data-core-search-coverless";
export const SEARCH_PILL_PLACE = { topPx: 46, bandPx: 56, sideMarginPx: 48 } as const;
export const SEARCH_WEIGHT = CORE_UI_BOOST + CORE_UI_BOOST + CORE_UI_BOOST;
// ---- 3.4.21 (agent m4/3421-pages: Y5, Y6, Y8, Y12, Y17) ----
// Y5: Steam's own tab header (the content's first line starts there, tour 24 / 25) and how much lower a Steam game tab's
// content scroller starts so its first line clears Core's row band (X8's 40 px top border) by the content gap.
export const STEAM_TAB_HEADER_PX = 98;
export const GAME_TAB_CONTENT_SHIFT_PX = 40 + 16;
// Y6, Y8: what Core writes on a focused Steam component that Steam itself brightens (about 1.7x, measured on the 3.4.9
// and 3.4.20 tours: #2A2F36 lands on #4B545D, #E0314A on #FF567D), so it lands on the standard's colours.
// 3.4.22 (Z30): equal to coreLaunchScreen.ts LAUNCHING_ATTRIBUTE.
export const GAME_LAUNCHING_ATTR = "data-core-game-launching";
// 3.4.22 (Z25): the Activity composer's hairline at rest. (Z24): Community's loading skeletons, near-invisible.
export const ACTIVITY_HAIRLINE = "rgba(255,255,255,0.12)";
export const COMMUNITY_SKELETON = { fill: "rgba(255,255,255,0.03)", edge: "rgba(255,255,255,0.06)" } as const;
// 3.4.23 (AC4): Steam's tab row header sits this far under its play section (tour 3.4.22 20: 756 -> 764; 25 scrolled:
// 66 -> 74); the ROM page's row matches it, and the tour's parity compares this gap (coreUiTour.ts gameParity).
export const STEAM_TAB_ROW_GAP_PX = 8;
// 3.4.23 (AC3, Vonn's decision): the X stop button sits this far after Resume, at Play's height.
export const PLAY_STOP_GAP_PX = 8;
// 3.4.23 (AC6): a Steam button on a Settings page at rest (the primary buttons' gunmetal).
export const SETTINGS_BUTTON_REST = "#23282E";
// 3.4.22 (Z4): withdrawn. The 3.4.21 tour captured both written values unchanged (Play #8B1C2C, the power menu's rows
// #2A2F35): no brightening exists now, so Steam's focused Play and power-menu rows take the true colours.
export const CORE_STEAM_FOCUS = { fill: CORE_FOCUS.fill, crimson: "#E0314A" } as const;
// Y12: Core's text face (the one Media's empty state and Core's pages use).
export const CORE_TEXT_FONT = '"Motiva Sans", Arial, Helvetica, sans-serif';
// Y17: equal to coreSettingsSegments3421.ts STEAM_SEGMENT_ATTRIBUTE (a test keeps them equal).
export const STEAM_SEGMENT_ATTR = "data-core-steam-segment";

// ---- 3.4.20 (X24, Vonn 19:53, decisions 21:26): the Search page (coreSearchPage.ts marks the pill and adds the strip,
// the clear button and Jarvis's chip). Written last in "search-pages"; 3.4.21 (Y7, Y13) gives its rules the weight that
// decides (SEARCH_WEIGHT). ----
function searchPageCss(s: (map: CoreUiMapName, key: string) => string, t: (id: string) => string[]): string {
  const P = SEARCH_PILL, V = SEARCH_VOICE, N = SEARCH_COVERLESS, W = SEARCH_WEIGHT, L = SEARCH_PILL_PLACE;
  const page = `${ROOT}[data-core-page="search"]`;
  const pill = `${page} [${SEARCH_PILL_ATTRIBUTE}]${W}`;
  const pillFocus = [`${pill}:focus-within`, `${pill}.gpfocuswithin`, `${pill}.gpfocus`, `${pill}:has(input:focus)`, `${pill}:has(.gpfocus)`];
  const k = (map: CoreUiMapName, key: string) => s(map, key) ? `${page} ${s(map, key)}` : "";
  const root = k("searchresults", "GamepadSearch");
  const tile = k("searchresults", "ResultTemplate");
  const unsettled = `${ROOT}[data-core-page="search"]:not([${SEARCH_SETTLED_ATTRIBUTE}])`;
  const scope = root || `${page} [data-react-nav-root]`;
  const tabs = t("libraryTab"), tabTitles = t("libraryTabTitle");
  const tabbedPage = s("tabbedpage", "GamepadTabbedPage");
  const coverless = `${page} [${SEARCH_COVERLESS_ATTRIBUTE}]${W}`;
  const width = `min(${P.maxWidthPx}px, calc(100% - ${2 * L.sideMarginPx}px))`;
  // Y7: the pill: out of the top bar's flow, centred SEARCH_PILL_PLACE.topPx down (under the bar, above the tabs), one
  // size whether it has the focus or not; translucent gunmetal and a faint edge at rest; focused, the grey plate and the
  // crimson left bar in its gutter (FOCUS_ROW). Nothing inside it draws a focus mark of its own.
  // 3.4.22 (Z11, tour 3.4.21 49 / 50: the pill jumped about 280 px right when focused): centred by left / right 0 and auto
  // margins, not translateX(-50%): the focus look clears transform and translate (a focused row never moves), which
  // dropped the centring on focus. Now nothing moves it, focused or not.
  return `${pill}{${imp({ position: "absolute", top: `${L.topPx}px`, left: "0", right: "0", bottom: "auto", transform: "none", translate: "none", "z-index": "1",
      display: "flex", "align-items": "center", flex: "none", width, "min-width": width, "max-width": `${P.maxWidthPx}px`, height: `${P.heightPx}px`, "min-height": `${P.heightPx}px`,
      margin: "0 auto", "box-sizing": "border-box", "padding-left": `${ROW_GUTTER_PX + 12}px`, "padding-right": "7px", gap: "10px", overflow: "hidden", transition: "none",
      "border-radius": `${P.radiusPx}px`, "background-color": P.rest, "background-image": "none", border: `1px solid ${P.edge}`, "box-shadow": "none", outline: "none", "backdrop-filter": "none" })}}` +
    `${pillFocus.join(",")}{${imp({ ...FOCUS_ROW, "border-color": "transparent", "border-radius": `${P.radiusPx}px` })}}` +
    `${pill}::after,${pill}::before{${imp({ content: "none", display: "none" })}}` +
    `${pill} :is(input,div,span,label):not([${SEARCH_VOICE_ATTRIBUTE}]):not([${SEARCH_CLEAR_ATTRIBUTE}]){${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", border: "0" })}}` +
    `${pill} *::after,${pill} *::before{${imp({ content: "none", display: "none" })}}` +
    // Steam's input: shown at rest too (the top bar hides it until focused), the whole placeholder (no 248 px cut).
    `${pill} input{${imp({ opacity: "1", flex: "1 1 auto", width: "auto", "min-width": "0", "max-width": "none", height: "100%", margin: "0", padding: "0", color: C.white, "caret-color": C.crimson,
      "font-size": "16px", "text-overflow": "ellipsis", position: "static", transform: "none" })}}` +
    `${pill} input::placeholder{${imp({ color: P.placeholder, opacity: "1" })}}` +
    // One magnifier, at the start (Steam's left icon, out of its animation); Steam's right icon never.
    `${pill} > svg:first-of-type{${imp({ position: "static", transform: "none", translate: "none", opacity: "1", flex: "none", width: "18px", height: "18px", color: P.placeholder, fill: P.placeholder })}}` +
    `${pill} > svg:not(:first-of-type){${imp({ display: "none" })}}` +
    // Clear (x) only while the field holds text; Jarvis's chip cyan (Jarvis's accent, his only), always last.
    `${pill} [${SEARCH_CLEAR_ATTRIBUTE}]{${imp({ flex: "none", display: "inline-flex", "align-items": "center", "justify-content": "center", width: "28px", height: "28px", padding: "0", margin: "0",
      border: "0", "border-radius": "50%", "background-color": "transparent", "background-image": "none", color: P.placeholder, cursor: "pointer", position: "relative" })}}` +
    `${page} [${SEARCH_PILL_ATTRIBUTE}][${SEARCH_EMPTY_ATTRIBUTE}]${W} [${SEARCH_CLEAR_ATTRIBUTE}]{${imp({ display: "none" })}}` +
    `${pill} [${SEARCH_VOICE_ATTRIBUTE}]{${imp({ flex: "none", order: "99", position: "relative", display: "inline-flex", "align-items": "center", "justify-content": "center", width: `${V.sizePx}px`, height: `${V.sizePx}px`,
      padding: "0", margin: "0", border: `1px solid ${V.color}`, "border-radius": "50%", "background-color": V.fill, "background-image": "none", color: V.color, cursor: "pointer", "box-shadow": "none", opacity: "1" })}}` +
    // The glyphs are outlines: never filled (the white circle of tour 49), never moved by Steam's icon rules.
    `${pill} :is([${SEARCH_VOICE_ATTRIBUTE}],[${SEARCH_CLEAR_ATTRIBUTE}]) svg{${imp({ display: "block", position: "static", transform: "none", translate: "none", opacity: "1", width: "16px", height: "16px",
      fill: "none", stroke: "currentColor" })}}` +
    `${pill} :is([${SEARCH_VOICE_ATTRIBUTE}],[${SEARCH_CLEAR_ATTRIBUTE}]) svg *{${imp({ fill: "none", stroke: "currentColor" })}}` +
    `${pill} [${SEARCH_VOICE_ATTRIBUTE}] svg,${pill} [${SEARCH_VOICE_ATTRIBUTE}] svg *{${imp({ color: V.color })}}` +
    // The band the pill sits in: the tabbed page (the tabs and the results under them) starts that much lower.
    (tabbedPage ? `${scope} ${tabbedPage}${W}{${imp({ "margin-top": `${L.bandPx}px`, height: `calc(100% - ${L.bandPx}px)`, "max-height": `calc(100% - ${L.bandPx}px)`, "box-sizing": "border-box" })}}` : "") +
    // The tabs: names only (Steam's grid icons, Core's Library icons and L1 / R1 hidden), the one short line of
    // libraryTabCss inside the box.
    (tabs.length ? `${tabs.map(tab => `${scope} ${tab} :is(svg,img)`).join(",")}{${imp({ display: "none" })}}` +
      (tabTitles.length ? `${tabs.flatMap(tab => tabTitles.map(title => `${scope} ${tab}[${CORE_UI_ICON_ATTRIBUTE}]${W} ${title}::before`)).join(",")}{${imp({ content: "none", display: "none" })}}` : "") +
      tabRowExtrasCss([scope], t) : "") +
    // The title + count strip above the results (the Library's look; self-contained until the coordinator unifies them).
    `${page} [${SEARCH_STRIP_ATTRIBUTE}]{${imp({ display: "flex", "align-items": "baseline", "justify-content": "space-between", gap: "16px", margin: "4px 0 10px", padding: "0", "min-height": "22px",
      "background-color": "transparent", "background-image": "none" })}}` +
    `${page} [data-core-search-strip-title]{${imp({ color: C.white, "font-size": "17px", "font-weight": "600", "line-height": "22px", "white-space": "nowrap", overflow: "hidden", "text-overflow": "ellipsis", "min-width": "0" })}}` +
    `${page} [data-core-search-strip-count]{${imp({ flex: "none", color: P.placeholder, "font-size": "12px", "font-weight": "600", "letter-spacing": "0.12em", "text-transform": "uppercase" })}}` +
    // The results: Core's shared cover-focus rule (coreFocus.ts coverFocusCss) on the art coreSearchPage.ts marked, no
    // ring, no white border. Only the focused tile is promoted (will-change); no neighbour dim (X19); nothing animates
    // until the user moved the focus (X12). The tile and the wrappers between it and the art draw nothing of their own
    // (the palette's compact-item plate and line, Steam's 10 px clip that cut the lift).
    (tile ? (() => {
      const art = `${tile}${W} [${SEARCH_ART_ATTRIBUTE}]`;
      const tileFocus = `${tile}${W}:is(.gpfocus,.gpfocuswithin,:focus-visible,:focus-within)`;
      const artFocus = `${tileFocus} [${SEARCH_ART_ATTRIBUTE}]`;
      const quiet = `${unsettled} ${s("searchresults", "ResultTemplate")}${W} [${SEARCH_ART_ATTRIBUTE}]`;
      const plain = [`${tile}${W}`, `${tileFocus}`, `${tile}${W} [${SEARCH_ART_WRAP_ATTRIBUTE}]`, `${tileFocus} [${SEARCH_ART_WRAP_ATTRIBUTE}]`];
      return `${plain.join(",")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", outline: "none", "border-color": "transparent", overflow: "visible" })}}` +
        `${plain.map(sel => `${sel}::after`).join(",")},${plain.map(sel => `${sel}::before`).join(",")}{${imp({ content: "none", display: "none" })}}` +
        coverFocusCss([art], [artFocus]) +
        // Anything Steam or an older rule draws inside the art (a focus line on its image layer) stays hidden.
        `${art} *::after,${art} *::before{${imp({ content: "none", display: "none" })}}` +
        `${art}{${imp({ border: "0", outline: "none", "will-change": "auto" })}}${artFocus}{${imp({ "will-change": "transform" })}}` +
        // X19: no neighbour dim here; the focused cover keeps its brightening.
        `${art}:not(#core-search-dim){${imp({ filter: "none" })}}${artFocus}:not(#core-search-dim){${imp({ filter: CORE_COVER_FOCUS.focusedFilter })}}` +
        `${quiet},${quiet}::after{${imp({ transition: "none" })}}${quiet}::before{${imp({ animation: "none" })}}`;
    })() : "") +
    // Coverless results only (the approved gradient exception): the obsidian gradient, a faint edge, the crimson tick top
    // left (a background layer: the art's ::before is the cover focus's sheen), the name; Steam's navy placeholder hidden.
    `${coverless}{${imp({ "background-color": "transparent", "background-image": `linear-gradient(${N.tick},${N.tick}),${N.gradient}`,
      "background-size": `${N.tickW}px ${N.tickH}px,100% 100%`, "background-position": `${N.tickInset}px ${N.tickInset}px,0 0`, "background-repeat": "no-repeat,no-repeat",
      border: `1px solid ${N.edge}`, "box-sizing": "border-box", "box-shadow": "none" })}}` +
    `${coverless} img{${imp({ visibility: "hidden" })}}` +
    `${coverless} :not(img){${imp({ "background-color": "transparent", "background-image": "none" })}}` +
    `${coverless} *{${imp({ color: C.text, "text-shadow": "none", "font-weight": "600" })}}` +
    // Friends rows (option B): transparent at rest, the plate and left bar on focus.
    (k("suggestions", "Suggestion") ? `${k("suggestions", "Suggestion")}{${imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "padding-left": `${ROW_GUTTER_PX + 8}px` })}}` +
      `${k("suggestions", "Suggestion")}:is(.gpfocus,:focus-visible){${imp({ ...FOCUS_ROW })}}` : "");
}
export type KeysReveal = { at: string[]; fadeMs: number };
// 3.4.19 (W14b, Vonn: the Library's L1 / R1 glyphs may go so all nine tabs fit on one line): `keys` false draws none
// (L1 / R1 still switch tabs).
// 3.4.19 (W23, the owner's decision): no tab row shows L1 / R1 glyphs any more (game pages W19, Home W20b, the Library
// W14b, Media W22, the Consoles page W23): one shared rule, here, for every row. L1 / R1 still switch tabs. The keys'
// pseudo-elements are never drawn, so a row's width never depends on them.
export const TAB_ROW_KEYS = false;
function tabRowExtrasCss(scopes: string[], t: (id: string) => string[]): string {
  const keys = TAB_ROW_KEYS;
  const reveal: string | KeysReveal | undefined = undefined;
  const each = (list: string[], tail = "") => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}${tail}`)).join(",");
  const tabs = t("libraryTab"), titles = t("libraryTabTitle"), selected = t("libraryTabSelected"), rows = t("libraryTabRow");
  if (!scopes.length || !tabs.length) return "";
  const selectedTitles = titles.length ? selected.flatMap(sel => titles.map(inner => `${sel} ${inner}`)) : selected;
  // The tabs' scroller (Steam's: overflow-x auto, it holds the tabs and two 24 px spacers) and the box around it.
  const groups = tabs.map(tab => `:has(> ${tab})`);
  const holders = tabs.map(tab => `:has(> * > ${tab})`);
  const key = pageKeyCss;
  // 3.4.0 (UI Tour 06-library.png: a wide gap after L1, no R1, COMPLETED cut mid-word): the keys sit on the box around
  // the scroller, outside it, so they never scroll away; the scroller may shrink (min-width 0) and scrolls its tabs
  // between them (coreUi.ts keeps the selected tab in view and hides a tab the edges would cut, TAB_CLIPPED_ATTRIBUTE);
  // Steam's two 24 px spacers inside the scroller are gone; the tabs tighten as they are added (TAB_DENSITY).
  const density = TAB_DENSITY.map(step => {
    // 3.4.8 (queue 43): the step the runtime wrote (coreEmptyStates.ts tabDensityStep), never a count of tab elements.
    const at = step.from <= 1 ? groups : groups.map(group => `${group}[${TAB_DENSITY_ATTRIBUTE}="${step.from}"]`);
    return `${each(at.flatMap((group, i) => [`${group} > ${tabs[i]}`]))}{${imp({ "padding-left": `${step.padPx}px`, "padding-right": `${step.padPx}px` })}}` +
      (titles.length ? `${each(at.flatMap((group, i) => titles.map(title => `${group} > ${tabs[i]} ${title}`)))}{${imp({ gap: `${step.gapPx}px` })}}` : "");
  }).join("");
  return (selectedTitles.length ? `${each(selectedTitles)}{${imp({ color: C.white })}}` : "") +
    (rows.length ? `${each(rows.map(row => `${row} > :has(> img:only-child)`))}{${imp({ display: "none" })}}` +
      `${each(rows)}{${imp({ "padding-left": EDGE, "padding-right": EDGE, "box-sizing": "border-box", "max-width": "100%" })}}` +
      // Steam's wrapper between the row and the box around the scroller may not grow past the row either.
      `${each(rows.flatMap(row => tabs.map(tab => `${row} > :has(> * > * > ${tab})`)))}{${imp({ "min-width": "0", "max-width": "100%" })}}` : "") +
    `${each(tabs)}{${imp({ "margin-left": "0", "margin-right": "0", flex: "none", "white-space": "nowrap" })}}` +
    `${each(holders)}{${imp({ display: "flex", "align-items": "center", "min-width": "0", "max-width": "100%" })}}` +
    // 3.4.10 (queue 6): the scroller jumps, never glides: a smooth scroll measured mid-flight by the runtime cut and hid
    // tabs that were only passing the edge, and slid the whole row on every Retro / Completed switch.
    `${each(groups)}{${imp({ display: "flex", "align-items": "center", gap: "0", flex: "0 1 auto", "min-width": "0", "max-width": "100%", "overflow-x": "auto", "overflow-y": "hidden",
      "scrollbar-width": "none", "scroll-behavior": "auto" })}}` +
    `${each(groups, "::-webkit-scrollbar")}{${imp({ display: "none" })}}` +
    `${each(groups.map((group, i) => `${group} > :not(${tabs[i]})`))}{${imp({ flex: "0 0 0px", width: "0", "min-width": "0", margin: "0", padding: "0" })}}` +
    `${each(tabs.map(tab => `${tab}[${TAB_CLIPPED_ATTRIBUTE}]`))}{${imp({ visibility: "hidden" })}}` +
    density +
    (keys ? `${each(holders, "::before")}{${key("L1")}}${each(holders, "::after")}{${key("R1")}}` : `${each(holders, "::before")},${each(holders, "::after")}{${imp({ content: "none", display: "none" })}}`) +
    (reveal === undefined || !keys ? "" : typeof reveal === "object" ? keysRevealCss(scopes, holders, reveal) :
      `${each(holders, "::before")},${each(holders, "::after")}{${imp({ opacity: "0", transition: `opacity ${KEYS_FADE_MS}ms ease-out` })}}` +
      `${scopes.flatMap(scope => holders.flatMap(holder => [":is(.gpfocuswithin,:focus-within)"].flatMap(state => {
        const at = reveal ? `${scope} ${reveal}${state}` : `${scope}${state}`;
        return [`${at} ${holder}::before`, `${at} ${holder}::after`];
      }))).join(",")}{${imp({ opacity: "1" })}}`);
}

// The keys hidden by opacity (they keep their place: the names never move), shown while `at` holds the focus. With no
// `at` they stay hidden.
function keysRevealCss(scopes: string[], holders: string[], reveal: KeysReveal): string {
  const each = (list: string[], tail = "") => scopes.flatMap(scope => list.map(sel => `${scope} ${sel}${tail}`)).join(",");
  const fade = imp({ opacity: "0", visibility: "visible", transition: `opacity ${reveal.fadeMs}ms ease-in-out` });
  const shown = reveal.at.flatMap(at => [":is(.gpfocuswithin,:focus-within)"].flatMap(state =>
    holders.flatMap(holder => [`${at}${state} ${holder}::before`, `${at}${state} ${holder}::after`])));
  return `${each(holders, "::before")},${each(holders, "::after")}{${fade}}` +
    (shown.length ? `${shown.join(",")}{${imp({ opacity: "1" })}}` : "") +
    `@media (prefers-reduced-motion: reduce){${each(holders, "::before")},${each(holders, "::after")}{${imp({ transition: "none" })}}}`;
}

// 3.4.0 (UI Tour 22-game-rom.png: "Nuvio", a shortcut with no art, was a black page with its title): a game page whose
// header shows no art (coreUi.ts marks it, HERO_FALLBACK_ATTRIBUTE) shows the game's cover blurred and dimmed in its
// place ("cover", the cover's URL in HERO_COVER_VAR), else black with the Starfield ("stars": the header is then a
// Starfield host, CORE_UI_HOSTS "game-hero-stars"). Steam's broken images are not drawn; Steam's title or logo stays where
// Steam places a hero's logo (bottom left, over the play bar).
export function heroFallbackCss(cap: string, img: string): string {
  const marked = `${cap}[${HERO_FALLBACK_ATTRIBUTE}]`;
  return `${marked}{${imp({ position: "relative", overflow: "hidden", "background-color": C.black })}}` +
    `${marked} ${img.replace(`${ROOT} `, "")}{${imp({ visibility: "hidden" })}}` +
    `${cap}[${HERO_FALLBACK_ATTRIBUTE}="cover"]::before{${imp({ content: '""', position: "absolute", inset: "0", "z-index": "0", "pointer-events": "none",
      background: `var(${HERO_COVER_VAR}) center / cover no-repeat`, filter: `blur(${HERO_COVER.blurPx}px) brightness(${HERO_COVER.brightness})`, transform: `scale(${HERO_COVER.scale})` })}}`;
}

// Library capsules drawn smaller inside Steam's slots (about 16%), so the gutters are even and black.
export function libraryCapsuleCss(capsules: string[], factor = CORE_LIBRARY_CAPSULE_SCALE): string {
  if (!capsules.length) return "";
  const list = capsules.map(sel => `${ROOT} ${sel}`).join(",");
  return `${list}{${imp({ scale: String(factor), "transform-origin": "50% 50%" })}}`;
}

// --core-tone per family, on any element the runtime tagged with data-core-tone.
function toneVariables(prefix: string | string[]): string {
  const prefixes = Array.isArray(prefix) ? prefix : [prefix];
  if (!prefixes.length) return "";
  return Object.entries(CORE_FAMILY_TONES).map(([family, tone]) => `${prefixes.map(p => `${p}[${CORE_UI_TONE_ATTRIBUTE}="${family}"]`).join(",")}{${imp({ "--core-tone": tone })}}`).join("");
}

// Collection tiles in Steam's Collections view (tagged by coreLibraryIcons.ts by collection name). 3.3.4: one card shape
// for every console tile: gunmetal, the console's icon centred, its name below (data-core-name, set by the decorator),
// the family tone as a short bar along the bottom, a crimson ring on focus. Steam's collage and its own label are
// hidden only on a tile Core draws an icon for; a tile without one keeps Steam's look plus the tone bar.
export function collectionTileCss(tiles: string[] = [""]): string {
  const all = (tail = "") => tiles.map(sel => `${ROOT} ${sel}[${CORE_UI_TILE_ATTRIBUTE}]${CORE_UI_BOOST}${tail}`).join(",");
  const iconed = (tail = "") => tiles.map(sel => `${ROOT} ${sel}[${CORE_UI_TILE_ATTRIBUTE}][${CORE_UI_ICON_ATTRIBUTE}]${CORE_UI_BOOST}${tail}`).join(",");
  const toned = tiles.map(sel => `${ROOT} ${sel}[${CORE_UI_TILE_ATTRIBUTE}]${CORE_UI_BOOST}`);
  return `/* library-collection-tiles */${all()}{${imp({ position: "relative", "border-radius": TILE, overflow: "hidden", "box-shadow": "none" })}}` +
    `${iconed()}{${imp({ "background-color": C.gunmetal, "background-image": "none", "min-height": "160px" })}}` +
    `${iconed(" > *")}{${imp({ opacity: "0" })}}` +
    `${iconed("::before")}{${imp({ content: '""', position: "absolute", left: "50%", top: "18%", width: "44%", height: "44%", "max-width": "112px", "max-height": "112px", translate: "-50% 0",
      background: "var(--core-icon) center / contain no-repeat", "pointer-events": "none", "z-index": "2" })}}` +
    `${iconed("[data-core-name]::after")}{${imp({ content: "attr(data-core-name)", position: "absolute", left: "8px", right: "8px", top: "68%", "text-align": "center", color: C.steel,
      "font-size": "15px", "line-height": "20px", "white-space": "nowrap", overflow: "hidden", "text-overflow": "ellipsis", "pointer-events": "none", "z-index": "2" })}}` +
    // The tone: a 3px bar along the bottom edge (a background layer, so ::before and ::after stay free for icon and name).
    `${toned.map(sel => `${sel}[${CORE_UI_TONE_ATTRIBUTE}]`).join(",")}{${imp({ "box-shadow": "inset 0 -3px 0 var(--core-tone)" })}}` +
    // 3.4.10: a focused tile is FOCUS_TILE. 3.4.15 (item 3): no ring; the short crimson line inside its bottom edge, in place
    // of the tone bar while it has focus. A tile Core draws (gunmetal, its ::before and ::after hold the icon and the name)
    // takes the line as background layers; a tile that keeps Steam's collage takes it as its ::after.
    `${all(":is(.gpfocus,:focus)")}{${imp(FOCUS_TILE)}}` +
    `${iconed(":is(.gpfocus,:focus)")}{${imp(TILE_LINE)}}` +
    tileMarkCss(tiles.map(sel => `${ROOT} ${sel}[${CORE_UI_TILE_ATTRIBUTE}]:not([${CORE_UI_ICON_ATTRIBUTE}])${CORE_UI_BOOST}:is(.gpfocus,:focus)`)) + toneVariables(toned);
}

// Every surface Core UI paints black, and so gets the Starfield. Footers and the opaque top bar are thin:
// they get stars only when large enough (minArea, CSS pixels) to read as a surface. The clear top bar and
// hint bar over game art are not hosts: no stars behind art or video.
// fullHeight: the Steam menu and Quick Access run from the top edge of the screen to the bottom one (coreFullHeight.ts
// moves the panel; the canvas extension stays as the fallback).
// panel: only an element at most 60% of the screen wide counts (a Quick Access candidate that turns out to be a
// full-screen wrapper is never painted black). Earlier entries of one group are tried as the outer host first.
// selector (3.3.7): a host from another plugin, found by a fixed class selector instead of a Steam class map
// (CORE-UI.md, "Hosts from other plugins"). The plugin paints its own page black and keeps any art outside that
// element; Core only marks it (data-core-ui-host="1") and puts the Starfield inside it, over the part on screen.
// Such a host is never full height and never a panel, and is used only when Core UI found Steam's maps.
// 3.3.9: viewport (a Steam page that scrolls inside Steam's page, like a plugin's), exclude (a selector: an element
// holding one is not this host, e.g. a ROM page The Collector draws itself) and below (a selector, map tokens allowed:
// stars start under that child, so a transparent play bar over the art never gets any).
// 3.3.12: when (a selector suffix, e.g. a :has() condition: only an element that also matches it is this host) and alone
// (never marked nested inside another host: a floating menu over a page host).
export type CoreUiMapHostSpec = { id: string; map: CoreUiMapName; key: string; minArea: number; fullHeight?: boolean; panel?: boolean; page?: boolean;
  viewport?: boolean; exclude?: string; below?: string; when?: string; alone?: boolean;
  // 3.4.19 (W9): the host's Starfield covers the whole window (a fixed canvas the window's size) while the host shows:
  // a floating panel whose screen behind it must be the Starfield too, in whichever window Steam draws it.
  cover?: boolean };
// 3.4.15 (item 21): screen, the whole window of a document (its body) while `when` holds there, e.g. the power menu's
// window: black means starfield across the whole screen, not only inside the menu's box.
export type CoreUiSelectorHostSpec = { id: string; selector: string; minArea: number; page?: boolean; alone?: boolean; screen?: boolean; when?: string };
export type CoreUiHostSpec = CoreUiMapHostSpec | CoreUiSelectorHostSpec;
export const CORE_UI_HOSTS: CoreUiHostSpec[] = [
  { id: "menu", map: "mainmenu", key: "Menu", minArea: 0, fullHeight: true, panel: true },
  { id: "qam-container", map: "quickaccess", key: "Container", minArea: 0, fullHeight: true, panel: true },
  { id: "qam-panel", map: "quickaccess", key: "QuickAccessMenu", minArea: 0, fullHeight: true, panel: true },
  { id: "qam", map: "quickaccess", key: "Menu", minArea: 0, fullHeight: true, panel: true },
  { id: "menu-footer", map: "mainmenu", key: "FooterBoxShadow", minArea: 24000 },
  { id: "qam-footer", map: "footer", key: "QuickAccessFooter", minArea: 24000 },
  { id: "qam-footer-shadow", map: "quickaccess", key: "FooterBoxShadow", minArea: 24000 },
  { id: "footer-opaque", map: "footer", key: "Opaque", minArea: 24000 },
  // 3.3.9: the top bar is never black any more (chrome-header), so it is never a Starfield host.
  // Phase 2 pages: the canvas covers the visible part of the page only.
  { id: "home", map: "gamepadui", key: "BasicHome", minArea: 0, page: true },
  { id: "library", map: "library", key: "GamepadLibrary", minArea: 0, page: true },
  // 3.3.9: Steam's game page, screen two (CORE-UI.md, "The game view"): the app details container, below the play bar,
  // never a ROM page (The Collector's page is its own host).
  // 3.4.0: a game page whose header has no art and no cover (coreUi.ts, HERO_FALLBACK_ATTRIBUTE "stars").
  { id: "game-hero-stars", map: "appheader", key: "TopCapsule", minArea: 0, page: true, alone: true, when: '[data-core-hero="stars"]' },
  // 3.4.18 (tour 3.4.17 V5: "a black background with no stars" on every Steam game tab pane, at the page's black Panel):
  // the game page sits inside the Library's page host, so it was marked nested and went clear, and the black Steam's app
  // view is painted (game-view-clear, InnerContainer) covered the outer host's stars. Never nested now (as The
  // Collector's page since 3.4.15): its own drifting Starfield, inside that black, under the play bar.
  { id: "game-page", map: "appdetails", key: "AppDetailsContainer", minArea: 0, page: true, viewport: true, alone: true, exclude: ".romm-core-page", below: "{appdetails.PlaySection}" },
  // Hosts from other plugins (3.3.7). The Collector's ROM game page (Eternal-Collector, corePageStyles.ts): the
  // wrapper in place of Steam's overview panel, below the hero art.
  // 3.3.12: black means starfield. Settings (the dialog, else its list and content columns) and Downloads.
  { id: "settings", map: "settings", key: "PagedSettingsDialog", minArea: 0, page: true },
  { id: "settings-list", map: "settings", key: "PagedSettingsDialog_PageListColumn", minArea: 0, page: true },
  { id: "settings-content", map: "settings", key: "PagedSettingDialog_ContentColumn", minArea: 0, page: true },
  { id: "downloads", map: "downloads", key: "DownloadsPage", minArea: 0, page: true, viewport: true },
  // 3.4.16 (owner's rule: every black background has stars; the sweep found Search painted solid black with no Starfield
  // host): the search page's results.
  { id: "search", map: "searchresults", key: "GamepadSearch", minArea: 0, page: true, viewport: true },
  // 3.3.12: the power menu (a context menu holding powerMenuPatch.ts's marker). Never nested: it floats over whatever
  // page is behind it, and inside a page host it would otherwise go clear.
  // 3.3.15: the power menu is a floating gunmetal panel now (no Starfield host).
  // 3.4.8 (queue 58, design spec 1): the live "ui" Starfield behind it again (black means starfield), never nested.
  // 3.4.19 (W9, Gemini on capture 52: a floating menu over the blurred Home again, when Steam draws the power menu in Big
  // Picture's own window rather than a window of its own, where power-menu-screen covers it): `cover`, the menu's Starfield
  // is the whole screen behind it, wherever it is drawn.
  { id: "power-menu", map: "contextmenu", key: "contextMenuContents", minArea: 0, alone: true, cover: true, when: `:has([${"data-core-power-menu"}])` },
  // 3.4.15 (item 21, TV photo: the screen behind the power menu flat black, stars only inside the menu): the menu's window
  // itself drifts with the Starfield, edge to edge, while the power menu is open in it.
  { id: "power-menu-screen", selector: "body", minArea: 0, alone: true, screen: true, when: `:has([${"data-core-power-menu"}])` },
  // 3.4.15 (item 11, TV: the stars behind the ROM page's tab content stood still): The Collector's page sits inside Steam's
  // app page, itself inside the Library's page host, so it was marked nested and went clear, and only a still copy showed
  // through. Never nested: its own drifting Starfield, like Assemble's and Awesome Mix's full pages.
  { id: "collector-rom-page", selector: ".romm-core-page", minArea: 0, page: true, alone: true },
  { id: "awesome-mix-page", selector: ".awesome-mix-core-page", minArea: 0, page: true, alone: true },
  // 3.3.12: the Discord plugin's (Eternal-Assemble) page.
  // 3.3.15 (Assemble's request): never marked nested, so its full-page view always gets Core's animated Starfield.
  { id: "assemble-page", selector: ".assemble-core-page", minArea: 0, page: true, alone: true },
  // 3.4.26 (AN2): Steam's Library Filters dialog, as Core marks it (coreLibraryFilters3426.ts LIBRARY_FILTERS_CLASS): its
  // own drifting Starfield behind its rows, never nested.
  { id: "library-filters", selector: ".core-library-filters", minArea: 0, alone: true },
];

// A plugin host's selector: one or more plain class names, nothing else (no combinators, attributes or ids).
const PLUGIN_HOST_SELECTOR = /^(\.[A-Za-z_][\w-]*)+$/;

// Where a host is found: plain (querySelector) and strong (stylesheet: the class repeated plus the boost). Undefined
// when its class map or key is missing on this client, or a plugin host's selector is not a plain class list.
export function resolveHostSelector(maps: CoreUiMaps, host: CoreUiHostSpec): { plain: string; strong: string } | undefined {
  if ("selector" in host) {
    if (host.screen) {
      const when = host.when ?? "";
      return host.selector === "body" && /^:has\(\[[\w-]+\]\)$/.test(when) ? { plain: `body${when}`, strong: `body${when}` } : undefined;
    }
    const plain = String(host.selector ?? "").trim();
    if (!PLUGIN_HOST_SELECTOR.test(plain)) return undefined;
    const first = plain.slice(0, plain.indexOf(".", 1) > 0 ? plain.indexOf(".", 1) : undefined);
    return { plain, strong: plain + first + CORE_UI_BOOST };
  }
  const plain = plainSelector(maps[host.map], host.key), strong = classSelector(maps[host.map], host.key);
  const when = host.when ?? "";
  return plain && strong ? { plain: plain + when, strong: strong + when } : undefined;
}

// source: "steam" (a class map) or "plugin" (a fixed selector from a cooperating plugin). viewport: the canvas covers
// only the part of the element on screen (a plugin page scrolls inside Steam's page, not inside itself).
// 3.3.15 (in-game review I3, approved): while a game runs, Quick Access is an overlay: only the panel itself (Steam's
// Menu, the visible part) is black with the Starfield, and the window's wrappers around it (the outer panel candidates,
// wider than the panel: coreUi.ts, attach, isQamOverlayWrapper) are marked nested and dim the game behind instead of
// hiding it. Only the outermost one dims, so two wrappers never stack into black.
export const CORE_GAME_RUNNING_ATTRIBUTE = "data-core-game-running";
export const QAM_OVERLAY_HOSTS = ["qam-container", "qam-panel"];
export const QAM_OVERLAY_DIM = "rgba(0, 0, 0, 0.5)";
// A wrapper wider than the panel by more than this is not the panel (the rail's 1 px divider and rounding stay inside).
export const QAM_OVERLAY_SLACK_PX = 24;
export function isQamOverlayWrapper(width: number, panelWidth: number): boolean {
  return panelWidth > 0 && width > panelWidth + QAM_OVERLAY_SLACK_PX;
}
export function qamOverlayCss(hosts: { id: string; strong: string }[]): string {
  const wrappers = hosts.filter(host => QAM_OVERLAY_HOSTS.includes(host.id)).map(host => `${host.strong}[${CORE_UI_HOST_ATTRIBUTE}="nested"]`);
  if (!wrappers.length) return "";
  const inner = wrappers.map(sel => `${sel} *`).join(",");
  return `/* qam-overlay */${wrappers.map(sel => `${ROOT} ${sel}:is(html[${CORE_GAME_RUNNING_ATTRIBUTE}] *):not(${inner})`).join(",")}{${imp({ "background-color": QAM_OVERLAY_DIM, "background-image": "none" })}}`;
}
export type CoreUiHost = { id: string; selector: string; strong: string; minArea: number; fullHeight: boolean; panel: boolean; page: boolean; source: "steam" | "plugin" | "core"; viewport: boolean;
  exclude?: string; below?: string; alone?: boolean; cover?: boolean };
export type CoreUiSheet = {
  css: string; applied: string[]; skipped: string[]; hosts: CoreUiHost[]; clock?: string;
  // 3.3.4, for the snapshot: the maps found, how each was found, and per rule the plain selectors it targets.
  maps?: CoreUiMaps; routes?: Record<string, CoreUiMapRoute>; ruleTargets?: Record<string, string>;
  // 3.4.24 (AD1): the marks that stand for the sheet's former :has() rules (coreHasMarks.ts; coreUi.ts writes them).
  hasMarks?: HasMark[];
  // 3.3.8: per missing map, the closest class map's key names (closestCoreUiCandidates).
  candidates?: Partial<Record<CoreUiMapName, CoreUiMapCandidate>>;
  // 3.3.10: per map that more than one module matched, which was taken (findCoreUiMapsDetailed).
  ambiguous?: Partial<Record<CoreUiMapName, CoreUiMapAmbiguity>>;
  // Selectors the runtime needs (plain, no specificity repeat).
  dom: { header?: string; footer?: string; contextMenu?: string; qamPlaceholder?: string; menu?: string; menuItem?: string; qamTab?: string; tab?: string; tabTitle?: string; tabSelected?: string; tabCount?: string; library?: string; tabbedPage?: string;
    // 3.3.9: the game view's two screens (coreUi.ts, gameViewScroll).
    playSection?: string; appContainer?: string; tabRow?: string;
    // 3.4.18 (V12): the play bar's stats row (coreUi.ts marks its controller-type stat).
    stats?: string;
    // 3.3.10: Quick Access's row (rail on the right, coreQamRail.ts).
    qamMenu?: string; qamRail?: string; qamTabSelected?: string; qamTitle?: string;
    // 3.3.17: Steam's pop-up toast card (Decky's toasts use it too).
    toast?: string;
    // 3.3.12: Settings' page and Steam's dialog field row (coreSteamSettingsGuard.ts).
    settingsPage?: string; field?: string;
    // 3.3.13 (item 21): the panels' wrappers, checked for full-screen width in a game's overlay (coreUi.ts, markWide).
    panelWrappers?: string;
    // 3.3.15: the Library's tiles (coreUi.ts measures the Library's left edge and marks its grid's scroller).
    capsule?: string;
    // 3.4.0: the game page's header and its art images (coreUi.ts markGameHero).
    gameHeader?: string; gameHeaderImage?: string;
    // 3.3.15 (D1): Downloads' parts (coreDownloads.ts).
    downloads?: { page?: string; top?: string; section?: string; item?: string; name?: string; status?: string };
    // 3.4.20 (X22): Quick Access > Notifications' entries, their unread dot and title, and the tabs' content column
    // (coreQamNotifications.ts).
    notifRow?: string; notifNew?: string; notifTitle?: string; qamContent?: string };
};

// Jarvis's presence orb in the top bar, next to Steam's clock (jarvisPresence.ts decides its state). Hidden when idle
// (3.3.15), a slow crimson pulse (opacity only, no glow) while listening or thinking, a crimson ring when an answer
// is ready. Still under reduced motion.
export const CORE_UI_ORB_ID = "core-jarvis-orb";
function orbCss(): string {
  const orb = `${ROOT} #${CORE_UI_ORB_ID}`;
  return `/* jarvis-orb */${orb}{${imp({ display: "inline-block", width: "12px", height: "12px", margin: "0 10px", "border-radius": "50%", "box-sizing": "border-box",
      "vertical-align": "middle", flex: "none", border: `2px solid ${C.steel}`, "background-color": "transparent", opacity: "0.45", "box-shadow": "none", animation: "none" })}}` +
    // 3.3.15 (Home review F6, the user's call): hidden while Jarvis is idle (the avatar's ring already says when Jarvis
    // listens); shown only while busy or with an answer ready.
    `${orb}:not([data-state="busy"]):not([data-state="ready"]){${imp({ display: "none" })}}` +
    `${orb}[data-state="busy"]{${imp({ "border-color": C.crimson, "background-color": C.crimson, opacity: "1", animation: "core-jarvis-pulse 1.6s ease-in-out infinite" })}}` +
    `${orb}[data-state="ready"]{${imp({ "border-color": C.crimson, "background-color": "transparent", opacity: "1" })}}` +
    `@keyframes core-jarvis-pulse{0%,100%{opacity:0.4}50%{opacity:1}}` +
    `@media (prefers-reduced-motion: reduce){${orb}[data-state="busy"]{animation:none !important}}`;
}

// The stylesheet for the maps found, plus where the Starfield goes. `skipped` names each rule whose map or
// class is missing on this client. `mark` is the Steam menu's logo (the CORE wordmark by default; `wordmark`, the
// phase 1 name, is accepted too).
export function buildCoreUiCss(maps: CoreUiMaps, options: { mark?: string; wordmark?: string } = {}): CoreUiSheet {
  const applied: string[] = [], skipped: string[] = [], parts: string[] = [];
  const candidate = options.mark ?? options.wordmark ?? CORE_MENU_WORDMARK;
  const mark = typeof candidate === "string" && /^(https?:|data:image\/)/.test(candidate) ? candidate : undefined;
  const target = (id: string) => targetSelectors(maps, id);
  for (const rule of rules(mark)) {
    const anyOk = !rule.needsAny?.length || rule.needsAny.some(([map, key]) => classSelector(maps[map], key));
    if (!anyOk || !rule.needs.every(([map, key]) => classSelector(maps[map], key)) || !(rule.targets ?? []).every(id => target(id).length > 0)) { skipped.push(rule.id); continue; }
    const select = (map: CoreUiMapName, key: string) => classSelector(maps[map], key) ?? "";
    let css: string | undefined;
    try { css = rule.css(select, target); } catch { css = undefined; }
    if (!css) { skipped.push(rule.id); continue; }
    parts.push(`/* ${rule.id} */${css}`);
    applied.push(rule.id);
  }
  // Nothing of Steam found (no class map at all): no stylesheet, not even the always-on parts.
  if (applied.every(id => ALWAYS_ON.has(id))) { parts.length = 0; applied.length = 0; }
  const hosts: CoreUiHost[] = [];
  for (const host of CORE_UI_HOSTS) {
    const plugin = "selector" in host;
    // A plugin's page is a host only next to Steam's own surfaces: without any class map there is no Core UI.
    if (plugin && !applied.length) continue;
    const found = resolveHostSelector(maps, host);
    if (!found) continue;
    hosts.push({ id: host.id, selector: found.plain, strong: found.strong, minArea: host.minArea,
      fullHeight: !plugin && (host as CoreUiMapHostSpec).fullHeight === true, panel: !plugin && (host as CoreUiMapHostSpec).panel === true,
      page: host.page === true, source: plugin && (host as CoreUiSelectorHostSpec).screen ? "core" : plugin ? "plugin" : "steam", viewport: plugin || (host as CoreUiMapHostSpec).viewport === true,
      ...(!plugin && (host as CoreUiMapHostSpec).exclude ? { exclude: (host as CoreUiMapHostSpec).exclude } : {}),
      // 3.3.15: a plugin page may be alone too (Assemble's full page).
      ...(host.alone ? { alone: true } : {}),
      ...(!plugin && (host as CoreUiMapHostSpec).cover ? { cover: true } : {}),
      ...(!plugin && (host as CoreUiMapHostSpec).below ? { below: resolveTemplate(maps, (host as CoreUiMapHostSpec).below!, true) } : {}) });
  }
  // Black means starfield: every black surface above is a host. The runtime puts one canvas in each (the
  // shared field), behind the surface's content; a host inside another host stays clear instead.
  if (hosts.length) {
    const all = hosts.map(host => `${ROOT} ${host.selector}`);
    const strong = hosts.map(host => `${ROOT} ${host.strong}`);
    // 3.3.14 (TV: stars took over the bottom of the screen): every Starfield canvas is out of the flow and inside its
    // parent's box, whatever its parent is now. A canvas whose parent stopped matching its host (the footer without
    // Opaque) used to sit in the flow at its drawn size, the footer grew around it and pushed its hints off screen.
    // The host rules below are more specific and place a live host's canvas as before.
    parts.push(`/* starfield-base */${ROOT} canvas[${CORE_UI_STARS_ATTRIBUTE}]{${imp({ position: "absolute", left: "0", top: "0", width: "100%", height: "100%",
      "z-index": "-1", "pointer-events": "none", margin: "0", padding: "0", border: "0" })}}`);
    parts.push(`/* starfield-hosts */${all.map(sel => `${sel}[${CORE_UI_HOST_ATTRIBUTE}]`).join(",")}{${imp({ isolation: "isolate" })}}` +
      `${all.map(sel => `${sel}[${CORE_UI_HOST_ATTRIBUTE}] > canvas[${CORE_UI_STARS_ATTRIBUTE}]`).join(",")}{${imp({ position: "absolute", left: "0", right: "auto", bottom: "auto", width: "100%",
        // The canvas follows the surface's scroll position and, for full-height surfaces, reaches the screen's edges.
        top: "calc(var(--core-ui-scroll, 0px) - var(--core-ui-extend-top, 0px))",
        height: "calc(100% + var(--core-ui-extend-top, 0px) + var(--core-ui-extend-bottom, 0px))",
        "z-index": "-1", "pointer-events": "none", margin: "0", padding: "0", border: "0", "border-radius": "inherit", "background-color": C.black })}}` +
      // A page host's canvas covers only what is on screen (--core-ui-page-height, 0 until measured), never more than
      // its host (max-height 100% of the host, its containing block): 3.3.8, no viewport-tall fallback.
      `${hosts.filter(host => host.page).map(host => `${ROOT} ${host.selector}[${CORE_UI_HOST_ATTRIBUTE}] > canvas[${CORE_UI_STARS_ATTRIBUTE}]`).join(",") || `${ROOT} [data-core-ui-none]`}{${imp({ height: "var(--core-ui-page-height, 0px)", "max-height": "100%" })}}` +
      // 3.3.8: a canvas whose surface is not on screen (or that belongs to no live surface) is never drawn.
      `${ROOT} canvas[${CORE_UI_STARS_ATTRIBUTE}]:not([${CORE_UI_LIVE_ATTRIBUTE}]){${imp({ display: "none" })}}` +
      // A host inside another host (and a panel candidate that is not the panel) stays clear: the outer surface's
      // stars show through it. Repeats the host's class so it out-ranks the host's own black rule.
      `${strong.map(sel => `${sel}[${CORE_UI_HOST_ATTRIBUTE}="nested"]`).join(",")}{${imp({ "background-color": "transparent", "background-image": "none" })}}` +
      // 3.4.19 (W9): a cover host's canvas is the window's: fixed, edge to edge, behind the host's content.
      (hosts.some(host => host.cover) ? `${hosts.filter(host => host.cover).map(host => `${ROOT} ${host.selector}[${CORE_UI_HOST_ATTRIBUTE}] > canvas[${CORE_UI_STARS_ATTRIBUTE}]`).join(",")}{${imp({ position: "fixed", left: "0", top: "0", right: "auto", bottom: "auto", width: "100vw", height: "100vh", "max-height": "none", "border-radius": "0" })}}` : "") +
      qamOverlayCss(hosts));
  }
  if (applied.length) parts.push(collectionTileCss());
  // 3.3.14 (item 12): Steam's controller / battery indicator in the top bar, while Core's avatar pip knows the level.
  const battery = applied.length ? headerBatteryCss(maps) : undefined;
  if (battery) { parts.push(battery.css); applied.push("header-battery"); }
  const network = applied.length ? headerNetworkCss(maps) : undefined;
  if (network) { parts.push(network.css); applied.push("header-network"); }
  const clock = plainSelector(maps.header, "Clock");
  if (clock) parts.push(orbCss());
  const dom: CoreUiSheet["dom"] = {
    header: plainSelector(maps.header, "Header"), footer: plainSelector(maps.footer, "BasicFooter"),
    menu: plainSelector(maps.mainmenu, "Menu"), menuItem: plainSelector(maps.mainmenu, "Item"), qamTab: plainSelector(maps.quickaccess, "Tab"),
    tab: plainSelector(maps.tabbedpage, "Tab"), tabTitle: plainSelector(maps.tabbedpage, "TabTitle"), tabSelected: plainSelector(maps.tabbedpage, "Selected"), tabCount: plainSelector(maps.tabbedpage, "TabCount"),
    library: plainSelector(maps.library, "GamepadLibrary"), tabbedPage: plainSelector(maps.tabbedpage, "GamepadTabbedPage"),
    stats: [plainSelector(maps.playsection, "GameStatsSection"), plainSelector(maps.playsection, "StatusAndStats")].filter(Boolean).join(",") || undefined,
    playSection: plainSelector(maps.appdetails, "PlaySection"), appContainer: plainSelector(maps.appdetails, "AppDetailsContainer"), tabRow: plainSelector(maps.tabbedpage, "TabRow"),
    contextMenu: plainSelector(maps.contextmenu, "contextMenuContents"),
    qamPlaceholder: plainSelector(maps.quickaccess, "ViewPlaceholder") ?? plainSelector(maps.quickaccess, "Container"),
    qamTitle: plainSelector(maps.quickaccess, "Title"),
    toast: plainSelector(maps.toasttemplates, "ShortTemplate"),
    qamMenu: plainSelector(maps.quickaccess, "Menu"), qamRail: plainSelector(maps.quickaccess, "Tabs") ?? plainSelector(maps.quickaccess, "TabsWithFooter"),
    qamTabSelected: plainSelector(maps.quickaccess, "Tab") && plainSelector(maps.quickaccess, "Selected") ? `${plainSelector(maps.quickaccess, "Tab")}${plainSelector(maps.quickaccess, "Selected")}` : undefined,
    gameHeader: plainSelector(maps.appheader, "TopCapsule"), gameHeaderImage: plainSelector(maps.appheader, "ImgSrc"),
    settingsPage: settingsPageSelector(maps), field: plainSelector(maps.gamepaddialog, "Field"), capsule: plainSelector(maps.portrait, "LibraryItemBox"),
    downloads: { page: plainSelector(maps.downloads, "DownloadsPage"), top: plainSelector(maps.downloads, "TopSection"), section: plainSelector(maps.downloads, "Section"),
      item: plainSelector(maps.downloads, "SectionItem"), name: plainSelector(maps.downloads, "Name"), status: plainSelector(maps.downloads, "SectionItemStatus") },
    // 3.4.20 (X22): Quick Access > Notifications (coreQamNotifications.ts).
    notifRow: [plainSelector(maps.toasttemplates, "StandardTemplateContainer"), plainSelector(maps.toasttemplates, "StandardTemplate")].filter(Boolean).join(",") || undefined,
    notifNew: plainSelector(maps.toasttemplates, "NewIndicator"), notifTitle: plainSelector(maps.toasttemplates, "Title"),
    qamContent: plainSelector(maps.quickaccess, "TabContentColumn") ?? plainSelector(maps.quickaccess, "AllTabContents"),
    panelWrappers: [plainSelector(maps.quickaccess, "Menu"), plainSelector(maps.quickaccess, "Container"), plainSelector(maps.quickaccess, "QuickAccessMenu"),
      plainSelector(maps.mainmenu, "Menu"), plainSelector(maps.mainmenu, "Container"), plainSelector(maps.mainmenu, "MainMenuEmbedded")].filter(Boolean).join(",") || undefined,
  };
  // 3.4.24 (AD1, the Library's long tasks: 466 ms/s with the sheet's :has() rules, 0 without): every :has() in the
  // sheet becomes a Core-set attribute (coreHasMarks.ts); the in-game menu's focus-state classes are named so a mark that
  // tests one is also re-marked on focus moves.
  const stateClasses = ["FocusedColumn", "NavColumnFocused", "ControllerColumnFocused", "ActiveContent"]
    .flatMap(key => classAlternatives(has(maps.mainmenu, key) ? maps.mainmenu![key] : "") ?? []).flat();
  const source = parts.join("\n");
  const stripped = stripHas(source, { stateClasses });
  const css = stripped.css;
  // The snapshot's per-rule targets stay the rules as written (it matches them with a one-shot query).
  return { css, applied, skipped, hosts, clock, dom, maps, ruleTargets: ruleTargetsFromCss(source), hasMarks: stripped.marks };
}

// 3.4.24 (AD1): the sheet as its rules write it, every :has() in place (coreHasMarks.ts expandHas; a test proves that
// stripping and expanding Core's whole sheet gives it back unchanged). For tests that read rule shapes; Steam gets
// buildCoreUiCss's sheet, which holds no :has().
export function buildCoreUiCssSource(maps: CoreUiMaps, options: { mark?: string; wordmark?: string } = {}): CoreUiSheet {
  const sheet = buildCoreUiCss(maps, options);
  return { ...sheet, css: expandHas(sheet.css, sheet.hasMarks ?? []) };
}

const STATE = /^(\.gpfocus|\.gpfocuswithin|:hover|:focus|:focus-visible|:focus-within)$/;

// Splits a selector list on its top-level commas (not those inside :is(), :not() or :has()).
export function splitTopLevel(list: string): string[] {
  const out: string[] = [];
  let depth = 0, current = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(current); current = ""; } else current += ch;
  }
  if (current.trim()) out.push(current);
  return out;
}

// Per rule (the `/* id */` that starts each part of the stylesheet), one selector list Element.matches can test:
// pseudo-elements and the state pseudo-classes dropped, @media / @keyframes skipped. For the snapshot only.
export function ruleTargetsFromCss(css: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(css).split("\n")) {
    const head = /^\/\* ([\w-]+) \*\//.exec(part);
    if (!head) continue;
    const found = new Set<string>();
    let depth = 0, selector = "";
    const body = part.slice(head[0].length);
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === "{") {
        if (depth === 0 && !selector.trim().startsWith("@")) {
          for (const one of splitTopLevel(selector)) {
            // 3.4.18: a focus test written as :has(.gpfocus) (the nav-list rule) is a state too.
            const clean = one.replace(/::?(before|after|placeholder|-webkit-[\w-]+)/g, "").replace(/:not\(:has\(\.gpfocus\)\)|:has\(\.gpfocus\)/g, "")
              .replace(/:is\(([^()]*)\)/g, (all, inner: string) => inner.split(",").every(part => STATE.test(part.trim())) ? "" : all)
              .replace(/:(hover|focus|focus-visible|focus-within)(?![\w-])/g, "").trim();
            if (clean && !clean.startsWith("@")) found.add(clean);
          }
        }
        depth++; selector = "";
      } else if (ch === "}") { depth = Math.max(0, depth - 1); selector = ""; }
      else if (depth === 0) selector += ch;
    }
    if (found.size) out[head[1]] = [...found].join(",");
  }
  return out;
}

// 3.3.12: Settings' page (where Steam's updater rows are looked for): every content layer the settings map names.
export function settingsPageSelector(maps: CoreUiMaps): string | undefined {
  const list = ["PagedSettingDialog_ContentColumn", "PagedSettingsDialog_PageContent", "ResponsiveActivePage", "PagedSettingsDialog"]
    .map(key => plainSelector(maps.settings, key)).filter((value): value is string => !!value);
  return list.length ? list.join(",") : undefined;
}

// The same class without the specificity repeat, for querySelector.
export function plainSelector(map: Record<string, string> | undefined, key: string): string | undefined {
  if (!has(map, key)) return undefined;
  const alternatives = classAlternatives(map![key]);
  if (!alternatives) return undefined;
  const one = (names: string[]) => "." + names.join(".");
  return alternatives.length === 1 ? one(alternatives[0]) : `:is(${alternatives.map(one).join(",")})`;
}

// 3.3.11 (TV: the Steam menu, Settings and Downloads stayed Steam's although every rule was emitted): Steam ships some
// class modules twice, with the same keys and different hashed classes, and either copy may be the one a window draws
// (the Steam menu's MainMenu_uid2 window drew the copy that was not picked). Every module that fits a signature as well
// as the best one is merged: each key holds every copy's class, and each rule targets them all.
export function mergeMaps(maps: Array<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const map of maps) {
    for (const key of attempt(() => Object.keys(map)) ?? []) {
      const value = map[key];
      if (typeof value !== "string" || !value) continue;
      const parts = out[key] ? out[key].split(ALTERNATIVES) : [];
      if (!parts.includes(value)) out[key] = [...parts, value].join(ALTERNATIVES);
    }
  }
  return out;
}

// ---- 3.4.23 (agent m4/3423-perf, AC2: the crimson line on Library covers still invisible on the TV and in the 3.4.22
// tour's own capture, 10-library-all-games: 100% Orange Juice lifted, no line, while the libraryLine probe passed on
// computed content / opacity / z-index alone) ----
// Steam draws its own focus glow on the portrait box's ::after; every property Core's line does not set is Steam's.
// Within the box's isolated stacking context a blend mode, a clip or a mask left from Steam's glow mixes the line into
// the art (a faint sliver on dark covers, nothing on bright ones, exactly as captured). The line is drawn plain: normal
// blending, no clip, no mask, no backdrop filter, visible, absolutely placed. The tour's libraryLinePaint check
// (coreUiChecks.ts) hit-tests the line and names what paints over it, so the next build is decided by evidence.
export function libraryLine3423Css(boxes: string[]): string {
  if (!boxes.length) return "";
  return `${boxes.map(sel => `${sel}::after`).join(",")}{${imp({ "mix-blend-mode": "normal", "clip-path": "none", mask: "none", "-webkit-mask": "none", "backdrop-filter": "none",
    visibility: "visible", position: "absolute", display: "block", "background-image": "none" })}}`;
}
// ---- 3.4.23 (AC2, decision 7 Dec 23:45): the open console tab's icon in its brand colour, one crimson line only ----
// The icon is the tab's --core-icon (coreLibraryIcons.ts), drawn by the tab title's ::before. On the open family tab it
// becomes a mask over the brand colour (so the icon's own shape, filled with the brand), other tabs keep the icon as
// drawn; the crimson line under the open tab stays the row's only marker (libraryTabCss).
export const LIBRARY_BRAND_COLOURS: Record<string, string> = { playstation: "#3E8BFF", nintendo: "#E60012", sega: "#0089CF", xbox: "#107C10", retro: "#FF8A1F" };
// ---- 3.4.24 (Vonn's TV review C and E, agreed spec 8 Dec): Completed's trophy in #F5C451 and VR's NerveGear Aincrad purple
// when their tab is open, as the console tabs take their brand colour; white (their own drawing) at rest ----
// These tabs have no family tone: they are told by their key (coreLibraryIcons.ts data-core-tab). Same mask as the
// brand tint, so the icon's own shape is filled with the colour; the crimson line stays the row's one marker.
export const LIBRARY_TAB_TINTS: Record<string, string> = { completed: "#F5C451", vr: "#B44CFF" };
export function libraryTabTint3424Css(scopes: string[], t: (id: string) => string[]): string {
  const selected = t("libraryTabSelected"), titles = t("libraryTabTitle");
  if (!scopes.length || !selected.length) return "";
  return Object.entries(LIBRARY_TAB_TINTS).map(([key, colour]) => {
    const tabs = selected.map(sel => `${sel}[${CORE_UI_TAB_ATTRIBUTE}="${key}"][${CORE_UI_ICON_ATTRIBUTE}]`);
    const icons = titles.length ? tabs.flatMap(tab => titles.map(title => `${tab} ${title}::before`)) : tabs.map(tab => `${tab}::before`);
    return `${scopes.flatMap(scope => icons.map(icon => `${scope} ${icon}`)).join(",")}{${imp({ "background-color": colour, "background-image": "none",
      "-webkit-mask": "var(--core-icon) center / contain no-repeat", mask: "var(--core-icon) center / contain no-repeat" })}}`;
  }).join("");
}
export function libraryBrandIconCss(scopes: string[], t: (id: string) => string[]): string {
  const selected = t("libraryTabSelected"), titles = t("libraryTabTitle");
  if (!scopes.length || !selected.length) return "";
  return Object.entries(LIBRARY_BRAND_COLOURS).map(([family, colour]) => {
    const tabs = selected.map(sel => `${sel}[${CORE_UI_TAB_ATTRIBUTE}][${CORE_UI_TONE_ATTRIBUTE}="${family}"][${CORE_UI_ICON_ATTRIBUTE}]`);
    const icons = titles.length ? tabs.flatMap(tab => titles.map(title => `${tab} ${title}::before`)) : tabs.map(tab => `${tab}::before`);
    return `${scopes.flatMap(scope => icons.map(icon => `${scope} ${icon}`)).join(",")}{${imp({ "background-color": colour, "background-image": "none",
      "-webkit-mask": "var(--core-icon) center / contain no-repeat", mask: "var(--core-icon) center / contain no-repeat" })}}`;
  }).join("");
}
