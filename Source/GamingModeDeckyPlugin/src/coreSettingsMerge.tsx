import { controllerSettingsRoute } from "./controllerNative";
import { DFL, SP_REACT as React, routerHook } from "./decky";
import { CORE, CORE_RADII, coreAlpha, coreEdgeBarCss, coreFocus } from "./corePalette";
import { dashboardPanes, hubCopy, openDashboardAt } from "./dashboardSections";
import { dash348Copy, fill348 } from "./core348DashLocale";
import { FaArchive, FaBell, FaBroadcastTower, FaDesktop, FaDownload, FaGamepad, FaHeartbeat, FaHome, FaMicrochip, FaMicrophone, FaPalette, FaPlug, FaPowerOff, FaVolumeUp, FaWindowRestore } from "react-icons/fa";
import { CoreTaskManager } from "./CoreTaskManager";
import { CoreUpdatesPanel } from "./CoreUpdatesPanel";
import { WindowsUpdatesSection } from "./WindowsUpdatesSection";
import { CorePluginsSection } from "./CorePluginsSection";
import { CoreSystemPage } from "./CoreSystemPage";
import { CORE_LINKS, CORE_PAGE_PREFIX, CORE_SECTION_PAGES, GROUP_ICONS, coreSettingsRoute, corePageFor, sidebarTitleFor, sidebarRowIndexFor, sidebarRowMatches, MERGED_CATEGORIES, findSettingsPages, isAudioOutputHandler, isFieldRowClass, mergeSettingsPages, summarizePages, type CategoryTitles, type PageSummary, type SettingsEntry } from "./coreSettingsMergeModel";
import { coreUpdatesCopy } from "./coreUpdatesLocale";
import { forkUpdatesCopy } from "./forkUpdatesLocale";
import { windowsUpdatesCopy } from "./windowsUpdates";
import { steamUpdateCopy } from "./SteamUpdateCard";
import { HealthPage, PluginsPage, StreamingPage, SystemUpdatesCard, HAIRLINE } from "./CoreSettings3420";
import { core3420Copy } from "./core3420Locale";
// 3.5.1 (Mark V): Backup, the whole-console backup and restore (docs/eternal/BACKUP.md), drawn with Eternal's plugin kit.
import { CoreBackupPage } from "./CoreBackupPage";
import { coreBackupCopy } from "./coreBackupLocale";

// Eternal Core 3.4.8 (QUEUE item 66; docs/eternal/SETTINGS-MERGE.md, approved by Vonn): Core's settings in Steam's own
// Settings page. Core's group (Voice, Home Assistant, Look, Power & performance, and the links Health and Updates) sits
// at the top of Steam's list; Core's Sound, Display & performance, Controller and Notifications cards sit above Steam's
// matching pages. coreSettingsMergeModel.ts recognises Steam's list by its structure and composes the merged one.
//
// - Every Core card is ControlCenter in its page view (the Core Dashboard's settings pane, registered by index.tsx): the
//   same controls and the same saved preferences, drawn in a second place, so no setting is written twice.
// - Safe fallback: no list found, a list already merged, a draw error in the merged list (an error boundary around it)
//   or a Core card that throws (its own boundary): Steam's page as it was.
// - Controller: a merged page is one column (Core's card, then Steam's fields), so down moves from Core's last control
//   into Steam's first; a link page is one button. B is Steam's own (content, then the sidebar, then out).
// - 3.4.15 (item 20): this is Core's one settings menu. The Core Dashboard's Settings section is gone; its entry opens here.
const { Focusable, DialogButton, Navigation } = DFL as any;
const { cloneElement, createElement, forwardRef, isValidElement, memo } = React;

// The route forms Steam's Settings page may be registered under; a form Steam does not use is never rendered.
export const SETTINGS_ROUTES = ["/settings", "/settings/:category", "/settings/:page"];
// How many component levels below the route the list is looked for.
export const SETTINGS_SEARCH_DEPTH = 6;

// Seen by Quick Access > Core's gear: where Core's group opens once the merge has drawn this session. 3.4.11: also what
// the merge saw in Steam's list (the Core UI snapshot's `settingsMerge`), so a tour shows Steam's real routes.
export const settingsMergeStatus: { active: boolean; route?: string; pages?: PageSummary[]; group?: string[]; at?: number; follows?: number } = { active: false };

// The titles Core gives its merged categories, in the user's language and in English: the last way a Steam page is
// recognised as one of them (coreSettingsMergeModel.ts matchesPage).
export function categoryTitles(locale: string): CategoryTitles {
  const here = hubCopy(locale) as any, english = hubCopy("en") as any;
  // 3.4.20 (X18): Core's updates sit on Steam's System page, so that page is also known by Steam's word for System.
  const key = (category: string) => category === "updates" ? "system" : category;
  return Object.fromEntries(MERGED_CATEGORIES.map(({ category }) => [category, [here[key(category)], english[key(category)]].filter((value): value is string => typeof value === "string")]));
}

// 3.4.8 marked every page of Core's group with the Core emblem; on the TV (3.4.9 tour 31) that was a column of identical
// crimson dots. 3.5: each page carries its own icon in Steam's sidebar style: one filled glyph in the text colour
// (currentColor, 1em, like Steam's System and Internet), so focus and selection colour it as Steam does.
const GROUP_ICON_COMPONENTS: Record<string, any> = {
  mic: FaMicrophone, house: FaHome, palette: FaPalette, power: FaPowerOff, "heart-pulse": FaHeartbeat, download: FaDownload, plug: FaPlug, chip: FaMicrochip,
  speaker: FaVolumeUp, display: FaDesktop, gamepad: FaGamepad, bell: FaBell, windows: FaWindowRestore, cast: FaBroadcastTower, archive: FaArchive,
};
const groupIcon = (id: string) => {
  const Icon = GROUP_ICON_COMPONENTS[GROUP_ICONS[id] ?? ""] ?? FaHome;
  return <Icon data-core-settings-icon={GROUP_ICONS[id] ?? "house"} aria-hidden="true" style={{ width: "1em", height: "1em" }} />;
};

// 3.4.17 (tour 3.4.16 U12: Plugins' Check for updates and System's About line under the footer): every page of Core's
// group ends with room for Steam's footer, so its last row scrolls clear of it.
export const SETTINGS_FOOTER_CLEAR_PX = 96;
const css = `
.core-settings-merged{display:flex;flex-direction:column;gap:14px;min-width:0}
.core-settings-merged{padding-bottom:${SETTINGS_FOOTER_CLEAR_PX}px;scroll-padding-bottom:${SETTINGS_FOOTER_CLEAR_PX}px}
/* 3.4.18 (tour 3.4.17 V10: the About credit and Voice's last sub-label still under the footer): a flex column inside a
   scroller may drop its bottom padding from the scroll area, so the room is also a real box at the page's end. */
.core-settings-merged::after{content:"";display:block;flex:0 0 ${SETTINGS_FOOTER_CLEAR_PX}px;height:${SETTINGS_FOOTER_CLEAR_PX}px;margin-top:-14px;pointer-events:none}
/* 3.4.15 (item 18, option B): no gunmetal box; the card's items sit on the Starfield under its heading. */
.core-settings-card{background:transparent;border-radius:${CORE_RADII.panel}px;padding:12px 0 14px;min-width:0}
.core-settings-card-head{margin:2px 0 8px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
/* 3.5 (3.4.9 tour 31: Voice drew a card inside a card inside a card): Core's part draws no surface of its own; the
   settings pane already sits in its card (ControlCenter's page view, .ph-settings-card or Sound's groups). */
.core-settings-core{min-width:0}
.core-settings-core>.core-settings-card-head{padding:0 18px}
.core-settings-link p{margin:0 0 12px;font-size:15px;line-height:1.45;color:${CORE.steel}}
.core-settings-link ul{margin:0 0 14px;padding:0;list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 24px}
.core-settings-link li{font-size:15px;color:${CORE.white}}
/* No seams: Steam's own fields sit in the same gunmetal card as Core's, on one background; the redundant output picker
   (Core's Audio output is on the page) is hidden. */
.core-settings-steam [class*="Field"]{background:transparent!important}
[data-core-redundant]{display:none!important}
.core-settings-link .DialogButton{width:auto!important;min-width:220px!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;box-shadow:none!important}
.core-settings-link .DialogButton.gpfocus,.core-settings-link .DialogButton:focus-visible{${coreFocus("under", { important: true })}}
`;

let boundaryType: any;
// `pages` is not used here: it is the merged list, carried where Steam's list element had it (mergedSidebar).
function Boundary({ fallback, pages, children }: { fallback: any; pages?: unknown; children?: any }) {
  if (!boundaryType) {
    const Base = (React as any).Component;
    boundaryType = typeof Base === "function" ? class extends Base {
      state = { failed: false };
      static getDerivedStateFromError() { return { failed: true }; }
      componentDidCatch(error: unknown) { console.warn("[Core] Steam Settings shown without Core's part", error); }
      render() { return (this as any).state.failed ? (this as any).props.fallback ?? null : (this as any).props.children; }
    } : ({ children: inner }: any) => inner ?? null;
  }
  return createElement(boundaryType, pages === undefined ? { fallback } : { fallback, pages }, children);
}

function Pane({ category, locale }: { category: string; locale: string }) {
  const render = dashboardPanes().settings;
  return render ? (render({ category: category as any, onCategory: () => {}, locale }) ?? null) as any : null;
}

// Core's part of a page: a plain section title (none on a page of Core's own group, whose page title says it) and the
// category's controls, in the settings pane's own card (no second surface around it).
function CoreCard({ category, locale, title }: { category: string; locale: string; title?: string }) {
  return <section className="core-settings-core" data-core-settings-merged={category}>
    <style>{css}</style>
    {title ? <div className="core-settings-card-head">{title}</div> : null}
    <Boundary fallback={null}><Pane category={category} locale={locale} /></Boundary>
  </section>;
}

// Steam's own content on a merged page, in the same card with a plain title. On Audio, Steam's output-device picker is
// hidden while Core's Audio output picker is on the page and usable (one control per subject); otherwise Steam's stays.
function fiberOf(node: any): any {
  try { const key = Object.keys(node).find(name => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$")); return key ? node[key] : undefined; } catch { return undefined; }
}
function setsAudioOutput(element: Element): boolean {
  let fiber = fiberOf(element);
  for (let step = 0; fiber && step < 6; step += 1, fiber = fiber.return) {
    const props = fiber.memoizedProps;
    if (!props || typeof props !== "object") continue;
    for (const name of ["onChange", "onSelected", "onValueChanged", "onClick", "onActivate"]) {
      try { if (typeof props[name] === "function" && isAudioOutputHandler(Function.prototype.toString.call(props[name]))) return true; } catch { /* Next. */ }
    }
  }
  return false;
}
export function hideRedundantOutput(card: Element, page: Element | null): number {
  const core = page?.querySelector('[data-core-settings-merged="sound"] [data-core-audio-output]');
  const picker = core?.querySelector(".DialogButton, button, [role='combobox']");
  const usable = !!picker && !picker.hasAttribute("disabled") && picker.getAttribute("aria-disabled") !== "true" && !picker.closest("[disabled]");
  let hidden = 0;
  card.querySelectorAll("[data-core-redundant]").forEach(row => { if (!usable) row.removeAttribute("data-core-redundant"); });
  if (!usable) return 0;
  card.querySelectorAll(".DialogButton, button, [role='combobox']").forEach(control => {
    if (!setsAudioOutput(control)) return;
    for (let node = control.parentElement; node && node !== card; node = node.parentElement) {
      if (isFieldRowClass(node.className)) { node.setAttribute("data-core-redundant", "audio-output"); hidden += 1; break; }
    }
  });
  return hidden;
}
function SteamCard({ category, title, children }: { category: string; title: string; children?: any }) {
  const ref = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    const card = ref.current;
    if (category !== "sound" || !card) return;
    const view = card.ownerDocument?.defaultView;
    let timer: number | undefined;
    const scan = () => { timer = undefined; try { hideRedundantOutput(card, card.closest(".core-settings-merged")); } catch { /* Steam's picker stays. */ } };
    const later = () => { if (timer === undefined) timer = view?.setTimeout(scan, 120); };
    scan();
    const Observer = (view as any)?.MutationObserver;
    const observer = Observer ? new Observer(later) : null;
    observer?.observe(card.closest(".core-settings-merged") ?? card, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "aria-disabled"] });
    return () => { observer?.disconnect(); if (timer !== undefined) view?.clearTimeout(timer); };
  }, [category]);
  return <section ref={ref as any} className="core-settings-card core-settings-steam" data-core-settings-steam={category}>
    <div className="core-settings-card-head">{title}</div>
    {children}
  </section>;
}

// A link of Core's group: one line and one button that opens the Core Dashboard there (focusing the row never opens it).
// 3.4.15 (item 26): the Plugins link's line, in Core's 12 languages.
const PLUGINS_LINE: Record<string, string> = {
  en: "The plugin store, your plugins and their settings.", it: "Lo store dei plugin, i tuoi plugin e le loro impostazioni.",
  es: "La tienda de plugins, tus plugins y sus ajustes.", fr: "La boutique de plugins, vos plugins et leurs réglages.",
  de: "Der Plugin-Store, deine Plugins und ihre Einstellungen.", pt: "A loja de plugins, os teus plugins e as suas definições.",
  uk: "Магазин плагінів, ваші плагіни та їхні налаштування.", ru: "Магазин плагинов, ваши плагины и их настройки.",
  zh: "插件商店、你的插件及其设置。", ja: "プラグインストア、プラグインとその設定。", ko: "플러그인 스토어, 내 플러그인과 그 설정.", hi: "प्लगइन स्टोर, आपके प्लगइन और उनकी सेटिंग्स।",
};
export function pluginsLinkLine(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return PLUGINS_LINE[language === "ua" ? "uk" : language] ?? PLUGINS_LINE.en;
}
function CoreLink({ id, locale }: { id: "health" | "updates" | "plugins"; locale: string }) {
  const words = dash348Copy(locale);
  const name = hubCopy(locale)[id];
  // Updates & plugins: what the Dashboard's Updates page holds (Core, your plugins, Windows and drivers, and Steam's own
  // updates, which live there now); the button opens it. Not an inline copy.
  const parts = id === "updates" ? [coreUpdatesCopy(locale).core, forkUpdatesCopy(locale).title, windowsUpdatesCopy(locale).title, steamUpdateCopy(locale).title] : [];
  return <Focusable className="core-settings-card core-settings-link" flow-children="column" data-core-settings-link={id}>
    <style>{css}</style>
    <p>{id === "health" ? words.linkHealth : id === "plugins" ? pluginsLinkLine(locale) : words.linkUpdates}</p>
    {parts.length ? <ul data-core-settings-updates="">{parts.map(part => <li key={part}>{part}</li>)}</ul> : null}
    <DialogButton onClick={() => { openDashboardAt(id); }}>{fill348(words.open, { section: name })}</DialogButton>
  </Focusable>;
}

// 3.4.16 (G8): a section of the retired Core Dashboard as its own page here: Updates (Core and the plugins, Windows and
// drivers, Steam's own updates), Plugins (every plugin, the store, their settings), Health, System. The same components
// the Dashboard drew, moved, each in its own error boundary.
function SectionPage({ id, locale }: { id: string; locale: string }) {
  const body = id === "updates" ? <><CoreUpdatesPanel locale={locale} pluginList={false} /><Boundary fallback={null}><CorePluginsSection locale={locale} /></Boundary><Boundary fallback={null}><WindowsUpdatesSection locale={locale} /></Boundary>
      <div data-core-steam-updates=""><Boundary fallback={null}>{(dashboardPanes().settings?.({ category: "steam-updates", onCategory: () => {}, locale }) ?? null) as any}</Boundary></div></>
    // 3.4.17 (tour 3.4.16 U2): Plugins is part of this page (every plugin, the store, their settings), not a page of its own.
    : id === "plugins" ? <CorePluginsSection locale={locale} />
    // 3.4.17 (G8): Task manager, the last page of the retired Dashboard.
    : id === "task-manager" ? <CoreTaskManager locale={locale} />
    : id === "health" ? (dashboardPanes().health?.({ locale }) ?? null) as any
    : id === "system" ? <CoreSystemPage locale={locale} /> : null;
  // 3.4.20 (X1, X18): Streaming, Plugins and Health as the restructure draws them (CoreSettings3420.tsx); the bodies above
  // stay for the pages a link may still name before it reaches its alias.
  const restructured = id === "backup" ? <CoreBackupPage locale={locale} /> : id === "streaming" ? <StreamingPage locale={locale} /> : id === "plugins" ? <PluginsPage locale={locale} /> : id === "health" ? <HealthPage locale={locale} /> : undefined;
  return <Focusable className="core-settings-merged core-settings-section" flow-children="column" data-core-settings-merged={id} data-core-settings-section={id}>
    <style>{css}</style>
    <Boundary fallback={null}>{restructured ?? body}</Boundary>
  </Focusable>;
}

function corePage(id: string, route: string | undefined, locale: string) {
  const words = hubCopy(locale);
  const title = id === "updates" ? dash348Copy(locale).updatesTitle : id === "system" ? words.systemPage : id === "task-manager" ? words.switcher : id === "streaming" ? core3420Copy(locale).streaming : id === "backup" ? coreBackupCopy(locale).title : (words as any)[id] ?? id;
  const content = CORE_SECTION_PAGES.includes(id) ? <SectionPage id={id} locale={locale} />
    : CORE_LINKS.includes(id) ? <CoreLink id={id as "health" | "updates" | "plugins"} locale={locale} />
    : <Focusable className="core-settings-merged" flow-children="column"><CoreCard category={id} locale={locale} /></Focusable>;
  return { title, icon: groupIcon(id), content, ...(route ? { route } : {}) };
}

// A merged page: Core's card, then Steam's own content in the same kind of card. Plain titles, no badges, no seams.
function mergedContent(category: string, steam: unknown, locale: string) {
  const words = dash348Copy(locale) as any;
  // 3.4.20 (X18): Steam's System page: Core's updates and About first (CoreSettings3420.tsx SystemUpdatesCard), then
  // Steam's own System content, untitled (it is Steam's page).
  if (category === "updates") return <Focusable className="core-settings-merged" flow-children="column" data-core-settings-page={category}>
    <section className="core-settings-core" data-core-settings-merged={category}>
      <style>{css}</style>
      <Boundary fallback={null}><SystemUpdatesCard locale={locale} boundary={child => <Boundary fallback={null}>{child}</Boundary>} /></Boundary>
    </section>
    <section className="core-settings-card core-settings-steam" data-core-settings-steam={category}>{steam as any}</section>
  </Focusable>;
  return <Focusable className="core-settings-merged" flow-children="column" data-core-settings-page={category}>
    <CoreCard category={category} locale={locale} title={words[`${category}Core`]} />
    <SteamCard category={category} title={words[`${category}Steam`]}>{steam as any}</SteamCard>
  </Focusable>;
}

// 3.4.20 (X1): the sidebar's group headers (CORE above Core's pages, SYSTEM above Steam's) are drawn by the stylesheet
// (coreUiStyles.ts, settings-groups) from these words on Big Picture's <html>; Steam's own word for System in the user's
// language.
export const SETTINGS_GROUP_VARS = { core: "--core-settings-group-core", system: "--core-settings-group-system" } as const;
export const SETTINGS_HAIRLINE = HAIRLINE;
function markSettingsGroups(language: string) {
  try {
    const root = settingsDocument().documentElement;
    const words = { core: "Core", system: hubCopy(language).system };
    for (const key of ["core", "system"] as const) {
      const value = JSON.stringify(words[key]);
      if (root.style.getPropertyValue(SETTINGS_GROUP_VARS[key]) !== value) root.style.setProperty(SETTINGS_GROUP_VARS[key], value);
    }
  } catch { /* The headers fall back to English. */ }
}

// Steam's sidebar with Core's pages; Steam's own sidebar if anything about the merge fails.
// 3.5 (3.4.9 tour 64, TabMaster: "Couldn't find home element to patch in settings"): the merged sidebar is Steam's own
// element with the merged `pages` (inside an error boundary), built where the list is found, never a wrapper component
// of Core's whose props hold no pages. Another plugin that patches Settings after Core (TabMaster looks for Steam's Home
// page in that list) still finds the list, with every Steam page object in it unchanged.
// 3.4.11 (3.4.10 tour 66: TabMaster still "Couldn't find home element to patch in settings"): TabMaster
// (src/patches/SettingsPatch.tsx) reads the list at `ret2.props.children.props.pages` and looks for the page routed
// "/settings/home". 3.4.10 put Core's error boundary exactly there, and the boundary's props held no pages. The boundary
// now carries the merged list as `pages` too (it ignores them; Steam's page objects in it are unchanged), so a patch
// that reads the list where Steam had it finds Steam's Home page.
// 3.4.23 (AC6, Vonn's video 8986: the sidebar and the page fell out of step on a fast scroll): Steam's Settings dialog
// draws again on every focus move in its sidebar, and Core rebuilt its seven pages (new page objects, new content
// elements) and every merged page's wrapper each time, so each step re-rendered Core's pages and Steam's own slowed the
// page switch behind the focus. The pages Core adds are kept per language and route, the merged wrapper per Steam
// content element, and the whole list per Steam list: an unchanged list hands Steam the same objects as before.
const corePageCache = new Map<string, ReturnType<typeof corePage>>();
const mergedContentCache = new WeakMap<object, { key: string; element: any }>();
const mergedListCache = new WeakMap<object, { language: string; merged: SettingsEntry[] | undefined }>();
function cachedCorePage(id: string, route: string | undefined, language: string) {
  const key = `${id}|${route ?? ""}|${language}`;
  let page = corePageCache.get(key);
  if (!page) { page = corePage(id, route, language); corePageCache.set(key, page); }
  return page;
}
function cachedMergedContent(category: string, steam: unknown, language: string) {
  const key = `${category}|${language}`;
  if (!steam || typeof steam !== "object") return mergedContent(category, steam, language);
  const hit = mergedContentCache.get(steam as object);
  if (hit && hit.key === key) return hit.element;
  const element = mergedContent(category, steam, language);
  mergedContentCache.set(steam as object, { key, element });
  return element;
}
function mergedSidebar(native: any, language: string) {
  const steamPages = native.props.pages as SettingsEntry[];
  const listHit = steamPages && typeof steamPages === "object" ? mergedListCache.get(steamPages as any) : undefined;
  const merged = listHit && listHit.language === language ? listHit.merged : mergeSettingsPages<SettingsEntry>(steamPages, {
    corePage: (id, route) => cachedCorePage(id, route, language),
    mergedContent: (category, steam) => cachedMergedContent(category, steam, language),
    titles: categoryTitles(language),
    onPlan: plan => { settingsMergeStatus.pages = summarizePages(steamPages, plan); settingsMergeStatus.group = plan.group.slice(); settingsMergeStatus.at = Date.now(); },
  });
  if (steamPages && typeof steamPages === "object" && !(listHit && listHit.language === language)) mergedListCache.set(steamPages as any, { language, merged });
  if (!merged) return native;
  scheduleSidebarFollow();
  markSettingsGroups(language);
  const first = merged.find(entry => typeof entry === "object" && typeof (entry as any).identifier === "string" && (entry as any).identifier.startsWith(CORE_PAGE_PREFIX)) as any;
  settingsMergeStatus.active = true;
  settingsMergeStatus.route = typeof first?.route === "string" ? first.route : undefined;
  return <Boundary fallback={native} pages={merged}>{cloneElement(native, { pages: merged })}</Boundary>;
}

// Quick Access > Core's gear, and every "Settings" entry of Core's (3.4.15, item 20, Vonn's decision: Steam Settings with
// the Core group is the one settings menu; the Dashboard's Settings section is gone and its entry opens here). Core's group
// in Steam Settings, at `category` when one is named: a page of Core's group (Voice, Home Assistant, Look, Power) by its
// own route, a merged category (Sound, Display, Controller, Notifications) by the Steam page Core's card sits on. Before
// the merge has drawn this session the route is not known yet: Steam Settings opens, then Core's page once it has.
// 3.4.17: `replace` (the old Dashboard route's redirect) takes the route's place in Steam's history, so Back never lands on
// the redirect again. A page Steam reaches only from its sidebar (sidebarTitleFor, U7) is opened by its row.
export function openCoreSettings(category?: unknown, options: { replace?: boolean } = {}): void {
  const wanted = corePageFor(typeof category === "string" && category ? category : undefined);
  let replace = options.replace === true;
  const go = (route: string) => {
    try {
      const history = (DFL as any)?.Router?.WindowStore?.GamepadUIMainWindowInstance?.m_history;
      if (replace && typeof history?.replace === "function") history.replace(route); else Navigation?.Navigate?.(route);
    } catch { /* Stays. */ }
    replace = false;
    // 3.4.18 (V6): a merged Steam page is checked once the route has drawn: when Core's card for it is not on screen
    // (Steam fell back to the first page), its sidebar row is picked, by its title or by its place.
    const index = sidebarRowIndexFor(settingsMergeStatus, wanted);
    if (wanted && index !== undefined) pickSidebarRow(sidebarTitleFor(settingsMergeStatus, wanted) ?? settingsMergeStatus.pages?.find(page => page.merged === wanted)?.title, index, wanted);
  };
  try { Navigation?.CloseSideMenus?.(); } catch { /* Already closed. */ }
  // 3.4.19 (W3): the page already on screen is left as it is (a second open used to navigate to the Controller page's
  // bare route, which Steam answers with Core's first page, undoing the pick).
  if (wanted && settingsMergeStatus.active && settingsPageShown(wanted)) return;
  // 3.4.19 (W3, W15): Steam's Controller page by its concrete route, the connected controller's (controllerNative.ts);
  // with none connected, its sidebar row as before.
  const concrete = wanted === "controller" ? controllerSettingsRoute((window as any).ControllerStore) : undefined;
  if (concrete) { go(concrete); return; }
  if (settingsMergeStatus.active) { go(coreSettingsRoute(settingsMergeStatus, wanted)); return; }
  go("/settings");
  // The merge draws with Steam's page; then Core's group (or the named page) opens.
  let tries = 0;
  const follow = () => {
    if (settingsMergeStatus.active) { go(coreSettingsRoute(settingsMergeStatus, wanted)); return; }
    if (++tries < 10) setTimeout(follow, 120);
  };
  setTimeout(follow, 120);
}

// 3.4.17 (tour 3.4.16 U7): Steam's Controller page has only a parameterised route, so it is opened the way Steam opens it,
// by its own sidebar row (the row's click: Steam's handler), found by its title in Big Picture's document once Settings
// is drawn. Tried for a second and a half; nothing found leaves Settings where it is.
export const SIDEBAR_PICK_TRIES = 18;
const settingsDocument = () => ((DFL as any)?.Router?.WindowStore?.GamepadUIMainWindowInstance?.m_BrowserWindow?.document ?? document) as Document;
// Activates a sidebar row the way Steam's own handler does: its React onClick / onActivate when they can be read, else a
// DOM click.
function activateRow(row: HTMLElement) {
  try {
    for (let node: any = row, depth = 0; node && depth < 4; node = node.parentElement, depth++) {
      const key = Object.keys(node).find(name => name.startsWith("__reactProps$"));
      const props = key ? node[key] : undefined;
      const handler = props?.onActivate ?? props?.onClick;
      if (typeof handler === "function") { handler({ currentTarget: node, target: node, preventDefault() {}, stopPropagation() {} }); return; }
    }
  } catch { /* A DOM click below. */ }
  row.click();
}
// 3.4.19 (W3: settings-core-controller still "page not reached"): Steam's Controller page draws no Core card (it is a
// routed page of Steam's own), so "already there" is also the sidebar's open row naming the page; and a pick is checked
// after it lands: a row Steam did not take (the route still settling, a click that went nowhere) is picked again, by its
// title and then by its place, until SIDEBAR_PICK_TRIES runs out.
export const SIDEBAR_REPICK_EVERY = 3;
function sidebarRows(doc: Document): HTMLElement[] {
  const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
  const item = maps?.settings?.PagedSettingsDialog_PageListItem ?? maps?.settings?.PageListItem;
  const selector = typeof item === "string" && item ? "." + item.trim().split(/\s+/).join(".") : '[class*="PageListItem"]';
  return Array.from(doc.querySelectorAll(selector)) as HTMLElement[];
}
function activeSidebarRow(doc: Document): HTMLElement | undefined {
  const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
  const active = typeof maps?.settings?.Active === "string" && maps.settings.Active ? "." + maps.settings.Active.trim().split(/\s+/).join(".") : undefined;
  return sidebarRows(doc).find(row => (active && row.matches(active)) || row.getAttribute("aria-selected") === "true" || row.getAttribute("aria-current") === "page");
}
// Whether Steam Settings shows `category`'s page: Core's card for it, or the sidebar's open row carrying its title.
export function settingsPageShown(category: string, doc: Document = settingsDocument()): boolean {
  try {
    if (doc.querySelector(`[data-core-settings-merged="${category}"], [data-core-settings-link="${category}"]`)) return true;
    const title = sidebarTitleFor(settingsMergeStatus, category) ?? settingsMergeStatus.pages?.find(page => page.merged === category)?.title;
    const row = title ? activeSidebarRow(doc) : undefined;
    return !!row && sidebarRowMatches(String(row.textContent ?? ""), title!);
  } catch { return false; }
}
function pickSidebarRow(title: string | undefined, index: number, category: string) {
  let tries = 0, picks = 0;
  const attempt = () => {
    try {
      const doc = settingsDocument();
      if (settingsPageShown(category, doc)) return;
      if (tries % SIDEBAR_REPICK_EVERY === 0) {
        const rows = sidebarRows(doc);
        const byTitle = title ? rows.find(element => sidebarRowMatches(String(element.textContent ?? ""), title)) : undefined;
        const byPlace = rows.length > index ? rows[index] : undefined;
        const row = picks % 2 === 0 ? byTitle ?? byPlace : byPlace ?? byTitle;
        if (row) { activateRow(row); picks++; }
      }
    } catch { /* Next try. */ }
    if (++tries < SIDEBAR_PICK_TRIES) setTimeout(attempt, 120);
  };
  setTimeout(attempt, 240);
}

export function installSettingsMerge(locale: () => string): () => void {
  let alive = true;
  const caches = Array.from({ length: SETTINGS_SEARCH_DEPTH }, () => new WeakMap<object, any>());
  const isElement = (node: any) => isValidElement(node);
  const clone = (element: any, children: any) => cloneElement(element, {}, children);
  // Look for the list in this output; when it is not there, wrap the components in it so their own output is looked at
  // (at most SETTINGS_SEARCH_DEPTH levels). Steam's elements and types are never changed: wrappers are new types, made
  // once per original type and level, so the page keeps a stable identity.
  const transform = (tree: any, stage: number): any => {
    if (!alive) return tree;
    try {
      const found = findSettingsPages(tree, isElement, clone);
      if (found) return found.replace(mergedSidebar(found.element, locale()));
      return stage < SETTINGS_SEARCH_DEPTH ? wrap(tree, stage, 0) : tree;
    } catch (error) { console.warn("[Core] Steam Settings left as they are", error); return tree; }
  };
  const typeFor = (original: any, stage: number): any => {
    if (!original || (typeof original !== "function" && typeof original !== "object")) return original;
    const cache = caches[stage];
    if (cache.has(original)) return cache.get(original);
    const output = (tree: any) => transform(tree, stage + 1);
    let wrapped: any;
    if (typeof original === "function") {
      wrapped = original.prototype?.isReactComponent || typeof original.prototype?.render === "function"
        ? class extends original { render() { return output(super.render()); } }
        : function (this: any, ...args: any[]) { return output(original.apply(this, args)); };
      for (const key of ["defaultProps", "contextType", "displayName"]) {
        try { const descriptor = Object.getOwnPropertyDescriptor(original, key); if (descriptor) Object.defineProperty(wrapped, key, descriptor); } catch { /* Optional. */ }
      }
    } else if (original.$$typeof === Symbol.for("react.memo")) {
      const inner = typeFor(original.type, stage);
      wrapped = inner === original.type ? original : memo(inner, original.compare);
    } else if (original.$$typeof === Symbol.for("react.forward_ref") && typeof original.render === "function") {
      wrapped = forwardRef((props: any, ref: any) => output(original.render(props, ref)));
    } else return original;
    cache.set(original, wrapped);
    cache.set(wrapped, wrapped);
    return wrapped;
  };
  const wrap = (tree: any, stage: number, depth: number): any => {
    if (depth > 24) return tree;
    if (Array.isArray(tree)) {
      const result = tree.map(node => wrap(node, stage, depth + 1));
      return result.some((node, index) => node !== tree[index]) ? result : tree;
    }
    if (!isValidElement<any>(tree)) return tree;
    if (typeof tree.type !== "string") {
      const type = typeFor(tree.type, stage);
      if (type !== tree.type) {
        const props: any = { ...tree.props, key: tree.key };
        const ref = Object.getOwnPropertyDescriptor(tree, "ref");
        if (!("ref" in props) && ref && "value" in ref && ref.value) props.ref = ref.value;
        return createElement(type, props);
      }
      return tree;
    }
    const children = tree.props?.children;
    if (children === undefined) return tree;
    const result = wrap(children, stage, depth + 1);
    return result === children ? tree : cloneElement(tree, {}, result);
  };
  const patches: Array<[string, any]> = [];
  for (const path of SETTINGS_ROUTES) {
    try {
      const patch = routerHook?.addPatch?.(path, (props: any) => {
        if (!alive) return props;
        const children = transform(props.children, 0);
        return children === props.children ? props : { ...props, children };
      });
      if (patch) patches.push([path, patch]);
    } catch { /* That route form is not patched. */ }
  }
  return () => {
    alive = false;
    settingsMergeStatus.active = false;
    for (const [path, patch] of patches.splice(0)) { try { routerHook?.removePatch?.(path, patch); } catch { /* Gone. */ } }
  };
}

// ---- 3.4.23 (AC6): the page follows the sidebar's focus ----
// Steam switches the page when its sidebar's focus moves (the row's own focus handler). In Vonn's video a fast scroll
// left the focus on one row and the page on another (Audio focused, Display shown; System focused, Health shown). Once
// the sidebar's focus has rested SIDEBAR_FOLLOW_SETTLE_MS on a row that is not the open one, that row's own focus handler
// (onGamepadFocus / onFocus, never onActivate or a click, which would move the focus into the page) is called again,
// so the page catches up. Event-driven: a MutationObserver on the sidebar's class changes, attached once per sidebar.
export const SIDEBAR_FOLLOW_SETTLE_MS = 260;
export function sidebarFollowNeeded(focused: number, active: number): boolean {
  return focused >= 0 && focused !== active;
}
const followedSidebars = new WeakSet<object>();
let followScheduled = false;
function scheduleSidebarFollow() {
  if (followScheduled) return;
  followScheduled = true;
  setTimeout(() => { followScheduled = false; try { attachSidebarFollow(settingsDocument()); } catch { /* No follow. */ } }, 0);
}
function rowFocusHandler(row: HTMLElement): ((event: any) => void) | undefined {
  try {
    for (let node: any = row, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
      const key = Object.keys(node).find(name => name.startsWith("__reactProps$"));
      const props = key ? node[key] : undefined;
      const handler = props?.onGamepadFocus ?? props?.onFocus;
      if (typeof handler === "function") return handler;
    }
  } catch { /* None. */ }
  return undefined;
}
function attachSidebarFollow(doc: Document) {
  const rows = sidebarRows(doc);
  const list = rows[0]?.parentElement;
  if (!list || followedSidebars.has(list)) return;
  const view: any = doc.defaultView;
  const Observer = view?.MutationObserver;
  if (!Observer) return;
  followedSidebars.add(list);
  let timer: any;
  const check = () => {
    timer = undefined;
    try {
      const all = sidebarRows(doc);
      const focused = all.findIndex(row => row.classList.contains("gpfocus") || !!row.querySelector(".gpfocus"));
      const open = activeSidebarRow(doc);
      const active = open ? all.indexOf(open) : -1;
      if (!sidebarFollowNeeded(focused, active)) return;
      const handler = rowFocusHandler(all[focused]);
      if (!handler) return;
      handler({ currentTarget: all[focused], target: all[focused], preventDefault() {}, stopPropagation() {} });
      settingsMergeStatus.follows = (settingsMergeStatus.follows ?? 0) + 1;
    } catch { /* Steam's page stays. */ }
  };
  const observer = new Observer(() => { if (timer !== undefined) view.clearTimeout(timer); timer = view.setTimeout(check, SIDEBAR_FOLLOW_SETTLE_MS); });
  observer.observe(list, { subtree: true, attributes: true, attributeFilter: ["class"] });
}
