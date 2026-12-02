import { DFL, SP_REACT as React, toaster } from "./decky";
import { call } from "./controlBackend";
import { CORE } from "./corePalette";
import { CoreStars } from "./CoreStars";
import { coreUiSnapshotControl } from "./coreUiSnapshot";
import { steamUiDocuments, CORE_UI_CLASS_MAPS_KEY } from "./coreUi";
import { targetSelectors, type CoreUiMaps } from "./coreUiStyles";
import { mainPath } from "./coreConfiguratorReturn";
import { homePage, setHomePage, type HomePage } from "./coreHomePages";
import { availableHomeTabs, FAVORITES_ID, ACHIEVEMENTS_ID } from "./coreHomeTabs";
import { coreUiTourCopy, fill, type TourCopy } from "./coreUiTourLocale";
import { runTour, type TabInfo, type TourDeps, type TourSummary, type PageStatus } from "./coreUiTour";

// Eternal Core: the UI Tour's Steam half (coreUiTour.ts holds the logic; docs/eternal/CORE-UI.md, "UI Tour").
// - UiTourRow: Quick Access > Core > System > Run UI Tour.
// - The progress panel: a small floating Core panel at the top right of Big Picture's window, hidden for every capture
//   (the PNG never shows it, as the snapshot toast never shows in its PNG).
// - Input: while a tour runs every controller button is swallowed; B (and Escape on a keyboard) cancels.
// - The results page: counts per status and every page with its status chip, Open folder, Close; plus one toast.
const { ButtonItem, PanelSectionRow, Navigation, showModal, ModalRoot, Focusable, DialogButton } = DFL as any;

const BUTTON_CANCEL = 2;
const OVERLAY_ATTRIBUTE = "data-core-ui-tour";
let running = false;

export function UiTourRow({ locale }: { locale: string }) {
  const text = coreUiTourCopy(locale);
  if (!coreUiSnapshotControl.available()) return null;
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={text.runHint} onClick={() => void startUiTour(locale)}>{text.run}</ButtonItem>
    </PanelSectionRow>
  );
}

// ---- Steam ----

const steamWindow = () => (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance ?? (DFL as any).Router?.WindowStore?.GamepadUIMainWindowInstance;
const menuStore = () => steamWindow()?.MenuStore;
const docs = () => { try { return steamUiDocuments(window, (DFL as any).Router); } catch { return [window.document]; } };
const deckyState = () => (window as any).DeckyPluginLoader?.deckyState;
// The class maps Core UI resolved on this client (coreUi.ts publishes them for cooperating plugins).
function maps(): CoreUiMaps {
  try { return ((window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}) as CoreUiMaps; } catch { return {} as CoreUiMaps; }
}
const selectors = (target: string): string[] => { try { return targetSelectors(maps(), target, true); } catch { return []; } };
function visibleElement(element: any): boolean {
  try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; }
}
function first(list: string[], within?: any[]): any {
  for (const doc of within ?? docs()) for (const selector of list) {
    try { const found = Array.from(doc.querySelectorAll(selector)).find(visibleElement); if (found) return found; } catch { /* Next. */ }
  }
  return undefined;
}
function label(element: any): string {
  try {
    const text = element.getAttribute?.("aria-label") || element.getAttribute?.("title") || element.textContent || "";
    return String(text).replace(/\s+/g, " ").trim().slice(0, 40);
  } catch { return ""; }
}
function isSelected(element: any, selected: string[]): boolean {
  try {
    if (element.getAttribute?.("aria-selected") === "true") return true;
    return selected.some(selector => { try { return element.matches(selector); } catch { return false; } });
  } catch { return false; }
}
// A tab row's tabs, read live: Home's (inside its tabbed page), the Library's, a game page's (screen two's, or any
// role="tab" on a ROM page), Quick Access's rail.
function readTabs(scope: "home" | "library" | "game" | "qam"): TabInfo[] {
  const tabSelector = scope === "qam" ? selectors("qamTab") : [...selectors("libraryTab"), '[role="tab"]'];
  const selected = scope === "qam" ? selectors("qamTabSelected") : selectors("libraryTabSelected");
  const scopeSelectors = scope === "home" ? selectors("homeTabPage") : scope === "library" ? selectors("library") : scope === "game" ? [...selectors("gameScreenTwo"), ...selectors("collectorRomPage")] : selectors("qamRail");
  const root = first(scopeSelectors);
  if (!root) return [];
  for (const selector of tabSelector) {
    let list: any[] = [];
    try { list = Array.from(root.querySelectorAll(selector)).filter(visibleElement).slice(0, 24); } catch { list = []; }
    if (list.length) return list.map(element => ({ element, label: label(element), selected: isSelected(element, selected) }));
  }
  return [];
}
function lookHeader(): { element: any; open: boolean } | undefined {
  const element = first(['[data-core-group="group/look"] .ph-control-section-title']);
  if (!element) return undefined;
  let open = false;
  try { open = element.getAttribute("aria-expanded") === "true" || !!element.querySelector(".ph-chevron.open"); } catch { open = false; }
  return { element, open };
}
function searchInput(): any {
  return first(['[data-react-nav-root] input[type="search"]', '[data-react-nav-root] input[type="text"]', 'input[type="search"]']);
}
function overviews(): any[] {
  try { const all = (window as any).appStore?.allApps; return Array.isArray(all) ? all : []; } catch { return []; }
}
const SHORTCUT_TYPE = 1073741824;
function lastPlayed(type: number): number | undefined {
  let best: { appid: number; played: number } | undefined;
  for (const app of overviews().slice(0, 20000)) {
    const appid = Number(app?.appid), played = Number(app?.rt_last_time_played ?? 0) || 0;
    if (!Number.isFinite(appid) || appid <= 0 || app?.app_type !== type) continue;
    if (type === 1 && appid > 0x7fffffff) continue;
    if (!best || played > best.played) best = { appid, played };
  }
  return best?.appid;
}
function homeTabList(locale: string): Array<{ key: string; title: string }> {
  try {
    return availableHomeTabs().map(tab => {
      const title = typeof tab.label === "function" ? tab.label(locale) : String(tab.label ?? tab.id);
      const key = tab.id === FAVORITES_ID ? "favorites" : tab.id === ACHIEVEMENTS_ID ? "achievements" : String(tab.id).replace(/^Core/, "");
      return { key, title };
    });
  } catch { return []; }
}
// Escape only in the window that holds a context menu (the power menu): Escape on Big Picture's page itself would be a
// Back.
function escapeMenus() {
  const menus = selectors("context");
  for (const doc of docs()) {
    if (!first(menus, [doc])) continue;
    try {
      const target = doc.activeElement ?? doc.body;
      target?.dispatchEvent(new (doc.defaultView?.KeyboardEvent ?? KeyboardEvent)("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
    } catch { /* That window closed. */ }
  }
}

// ---- The progress panel ----

function createOverlay(text: TourCopy) {
  const doc = window.document;
  const panel = doc.createElement("div");
  panel.setAttribute(OVERLAY_ATTRIBUTE, "progress");
  panel.style.cssText = `position:fixed;top:24px;right:24px;z-index:2147483646;min-width:260px;max-width:420px;padding:12px 16px 12px 19px;border-radius:10px;
    background:${CORE.gunmetal};color:${CORE.steel};box-shadow:inset 3px 0 0 ${CORE.crimson};font-size:13.6px;line-height:1.35;pointer-events:none;`;
  const title = doc.createElement("div");
  title.style.cssText = `font-family:var(--core-font-display, inherit);font-size:16px;font-weight:600;color:${CORE.white};`;
  title.textContent = text.running;
  const line = doc.createElement("div");
  line.style.cssText = "margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  const hint = doc.createElement("div");
  hint.style.cssText = `margin-top:6px;font-size:12px;color:${CORE.hint};`;
  hint.textContent = text.cancelHint;
  panel.append(title, line, hint);
  doc.body.appendChild(panel);
  const frame = () => new Promise<void>(resolve => { try { window.requestAnimationFrame(() => resolve()); } catch { resolve(); } });
  return {
    progress: (done: number, current: string) => { line.textContent = fill(text.progress, { done, title: current }); },
    // Hidden, then two frames and a little more so the compositor has drawn the screen without it.
    hide: async () => { panel.style.visibility = "hidden"; await frame(); await frame(); await new Promise(resolve => window.setTimeout(resolve, 120)); },
    show: () => { panel.style.visibility = "visible"; },
    remove: () => { try { panel.remove(); } catch { /* Gone. */ } },
  };
}

// ---- Input: swallow every button, B cancels ----

function installCancel(onCancel: () => void): () => void {
  const removers: Array<() => void> = [];
  const attach = (doc: Document) => {
    const down = (event: Event) => {
      if (!(event as any).isTrusted) return;
      const button = Number((event as CustomEvent).detail?.button);
      event.preventDefault(); event.stopPropagation();
      if (button === BUTTON_CANCEL) onCancel();
    };
    const up = (event: Event) => { if ((event as any).isTrusted) { event.preventDefault(); event.stopPropagation(); } };
    const key = (event: KeyboardEvent) => {
      if (!event.isTrusted) return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === "Escape" || event.key === "Backspace") onCancel();
    };
    doc.addEventListener("vgp_onbuttondown", down, true);
    doc.addEventListener("vgp_onbuttonup", up, true);
    doc.addEventListener("keydown", key, true);
    removers.push(() => { doc.removeEventListener("vgp_onbuttondown", down, true); doc.removeEventListener("vgp_onbuttonup", up, true); doc.removeEventListener("keydown", key, true); });
  };
  const seen = new Set<Document>();
  const sweep = () => { for (const doc of docs()) if (!seen.has(doc)) { seen.add(doc); try { attach(doc); } catch { /* Closed. */ } } };
  sweep();
  // Quick Access, the Steam menu and the power menu are windows of their own that appear during the tour.
  const timer = window.setInterval(sweep, 250);
  return () => { window.clearInterval(timer); for (const remove of removers) { try { remove(); } catch { /* Closed. */ } } };
}

// ---- The run ----

export async function startUiTour(locale: string): Promise<TourSummary | undefined> {
  const text = coreUiTourCopy(locale);
  if (running) { toaster?.toast?.({ title: "Core", body: text.busy }); return undefined; }
  running = true;
  let cancelled = false;
  let overlay: ReturnType<typeof createOverlay> | undefined;
  let stopCancel: (() => void) | undefined;
  try {
    try { Navigation?.CloseSideMenus?.(); } catch { /* Already closed. */ }
    await new Promise(resolve => window.setTimeout(resolve, 700));
    overlay = createOverlay(text);
    stopCancel = installCancel(() => { cancelled = true; });
    const steam: TourDeps["steam"] = {
      route: () => mainPath(window),
      navigate: route => Navigation.Navigate(route),
      steamWeb: typeof Navigation?.NavigateToSteamWeb === "function" ? url => Navigation.NavigateToSteamWeb(url) : undefined,
      sideMenu: () => Number(menuStore()?.GetOpenSideMenu?.() ?? 0),
      qamTab: () => { const tab = menuStore()?.GetQuickAccessTab?.(); return Number.isFinite(Number(tab)) ? Number(tab) : undefined; },
      openSteamMenu: () => { const store = menuStore(); if (typeof store?.OpenMainMenu === "function") store.OpenMainMenu(); else Navigation.OpenMainMenu(); },
      openPowerMenu: typeof Navigation?.OpenPowerMenu === "function" ? () => Navigation.OpenPowerMenu() : undefined,
      openQam: tab => { const store = menuStore(); if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(tab); else Navigation.OpenQuickAccessMenu(tab); },
      closeMenus: () => { try { Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ } },
      escape: escapeMenus,
      homePage: () => homePage(),
      setHomePage: page => setHomePage(page as HomePage),
      homeTabs: () => homeTabList(locale),
      deckyPlugins: () => {
        const state = deckyState()?.publicState?.();
        const hidden = new Set<string>(Array.isArray(state?.hiddenPlugins) ? state.hiddenPlugins : []);
        return (Array.isArray(state?.plugins) ? state.plugins : []).map((plugin: any) => String(plugin?.name ?? "")).filter((name: string) => name && name !== "Playhub" && !hidden.has(name));
      },
      deckyActive: () => { const active = deckyState()?.publicState?.()?.activePlugin; return active?.name ? String(active.name) : undefined; },
      openDeckyPlugin: name => deckyState()?.setActivePlugin?.(name),
      closeDeckyPlugin: () => deckyState()?.closeActivePlugin?.(),
      steamGame: () => lastPlayed(1),
      romGame: () => lastPlayed(SHORTCUT_TYPE),
      toast: body => toaster?.toast?.({ title: "Core", body }),
    };
    const stamp = new Date().toTimeString().slice(0, 8);
    const summary = await runTour({
      now: () => Date.now(),
      wait: ms => new Promise(resolve => window.setTimeout(resolve, ms)),
      backend: {
        start: () => call<[], any>("ui_tour_start"),
        page: (run, index, key, title, route, snapshot, failure) => call<any[], any>("ui_tour_page", run, index, key, title, route, snapshot, failure),
        finish: (run, wasCancelled) => call<any[], any>("ui_tour_finish", run, wasCancelled),
      },
      steam,
      dom: {
        docs,
        tabs: readTabs,
        visible: targets => !!first(targets.flatMap(selectors)),
        lookHeader,
        searchInput,
      },
      capture: reason => coreUiSnapshotControl.captureNow(reason) ?? "",
      overlay: { progress: (done, current) => overlay?.progress(done, current), hide: () => overlay?.hide() ?? Promise.resolve(), show: () => overlay?.show() },
      cancelled: () => cancelled,
      // The toast's body carries the time: Core's toast filter drops the same title and body within six hours.
      words: { toast: `${text.toast} · ${stamp}`, steamGame: text.steamGame, romGame: text.romGame, pages: text.pages },
      log: line => console.info(line),
    });
    overlay.remove(); overlay = undefined;
    stopCancel(); stopCancel = undefined;
    announce(summary, text);
    showResults(summary, text);
    return summary;
  } catch (error) {
    console.warn("[Core UI Tour] failed", error);
    toaster?.toast?.({ title: "Core", body: text.failedStart });
    return undefined;
  } finally {
    overlay?.remove();
    stopCancel?.();
    running = false;
  }
}
export const uiTourRunning = () => running;

function announce(summary: TourSummary, text: TourCopy) {
  if (!summary.ok) { toaster?.toast?.({ title: "Core", body: text.failedStart }); return; }
  const counts = summary.counts ?? { unchanged: 0, changed: 0, new: 0, failed: 0 };
  const body = summary.cancelled ? fill(text.cancelled, { count: summary.pages?.length ?? 0 }) : fill(text.finished, { changed: counts.changed, failed: counts.failed });
  // The time in the title: the toast filter would drop a second tour's identical line within six hours.
  toaster?.toast?.({ title: `Core · ${new Date().toTimeString().slice(0, 5)}`, body });
}

// ---- The results page ----

const STATUS_STYLE: Record<PageStatus, { background: string; color: string }> = {
  unchanged: { background: CORE.ok, color: CORE.onStatus },
  changed: { background: CORE.gunmetalRaised, color: CORE.white },
  new: { background: CORE.gunmetalRaised, color: CORE.steel },
  failed: { background: CORE.crimson, color: CORE.white },
};
export const resultsCss = `
.core-tour{position:relative;isolation:isolate;background:${CORE.black};color:${CORE.steel};padding:28px 38px;min-height:100%;box-sizing:border-box;font-size:13.6px}
.core-tour>canvas{position:absolute;inset:0;z-index:-1}
.core-tour h1{margin:0 0 4px;font-family:var(--core-font-display, inherit);font-size:16px;font-weight:600;color:${CORE.white};text-transform:uppercase;letter-spacing:.14em}
.core-tour .core-tour-sub{font-size:12px;color:${CORE.hint};margin-bottom:16px;overflow-wrap:anywhere}
.core-tour .core-tour-counts{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}
.core-tour .core-tour-chip{display:inline-flex;align-items:center;height:22px;padding:0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;border-radius:0;white-space:nowrap}
.core-tour .core-tour-list{display:flex;flex-direction:column;gap:4px;max-height:52vh;overflow-y:auto;margin-bottom:16px}
.core-tour .core-tour-row{display:flex;align-items:center;gap:12px;min-height:40px;padding:0 14px;background:${CORE.gunmetal};border-radius:0;transition:transform 120ms ease-out}
.core-tour .core-tour-row.gpfocus,.core-tour .core-tour-row:focus{background:${CORE.gunmetalRaised};color:${CORE.white};box-shadow:inset 3px 0 0 ${CORE.crimson};outline:none}
.core-tour .core-tour-row .core-tour-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.6px}
.core-tour .core-tour-row .core-tour-why{font-size:12px;color:${CORE.crimsonText};max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-tour .core-tour-row .core-tour-score{font-size:12px;color:${CORE.hint};min-width:44px;text-align:right}
.core-tour .core-tour-actions{display:flex;gap:8px}
.core-tour .core-tour-actions .DialogButton{min-width:160px!important;height:44px!important;border-radius:0!important;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;box-shadow:none!important;outline:none!important;transform:none;transition:transform 120ms ease-out}
.core-tour .core-tour-actions .DialogButton.gpfocus,.core-tour .core-tour-actions .DialogButton:focus{background:#3A4048!important;color:${CORE.white}!important;transform:translateY(-4px);box-shadow:inset 0 -3px 0 ${CORE.crimson}!important}
`;

function statusWord(status: PageStatus, text: TourCopy) {
  return status === "unchanged" ? text.unchanged : status === "changed" ? text.changed : status === "new" ? text.added : text.failed;
}
export function Chip({ status, text, count }: { status: PageStatus; text: TourCopy; count?: number }) {
  const style = STATUS_STYLE[status];
  return <span className="core-tour-chip" style={{ background: style.background, color: style.color }}>{count !== undefined ? `${statusWord(status, text)} ${count}` : statusWord(status, text)}</span>;
}

function TourResults({ summary, text, closeModal }: { summary: TourSummary; text: TourCopy; closeModal?: () => void }) {
  const [folderLine, setFolderLine] = React.useState<string | undefined>();
  const counts = summary.counts ?? { unchanged: 0, changed: 0, new: 0, failed: 0 };
  const pages = summary.pages ?? [];
  const openFolder = async () => {
    const answer = await call<[string], any>("ui_tour_open_folder", summary.run ?? "").catch(() => undefined);
    if (!answer?.ok) setFolderLine(text.folderFailed);
  };
  const sub = [summary.folder ?? summary.run ?? "", summary.previous ? fill(text.compared, { run: summary.previous }) : text.firstTour].filter(Boolean).join(" · ");
  return (
    <ModalRoot closeModal={closeModal} onCancel={closeModal} style={{ width: "80vw", maxWidth: "80vw", padding: 0, background: CORE.black, borderRadius: 10 }}>
      <style>{resultsCss}</style>
      <div className="core-tour">
        <CoreStars />
        <h1>{text.title}{summary.cancelled ? ` · ${fill(text.cancelled, { count: pages.length })}` : ""}</h1>
        <div className="core-tour-sub">{sub}</div>
        <div className="core-tour-counts">
          {(["unchanged", "changed", "new", "failed"] as PageStatus[]).map(status => <Chip key={status} status={status} text={text} count={counts[status] ?? 0} />)}
        </div>
        <Focusable className="core-tour-list" flow-children="column">
          {pages.map(page => (
            <Focusable key={page.key} className="core-tour-row" onActivate={() => undefined} noFocusRing={true}>
              <Chip status={page.status} text={text} />
              <span className="core-tour-name">{page.title || page.key}</span>
              {page.failure ? <span className="core-tour-why">{page.failure}</span> : null}
              <span className="core-tour-score">{typeof page.diffScore === "number" ? `${Math.round(page.diffScore * 1000) / 10}%` : ""}</span>
            </Focusable>
          ))}
        </Focusable>
        {folderLine ? <div className="core-tour-sub">{folderLine}</div> : null}
        <Focusable className="core-tour-actions" flow-children="row">
          {summary.run ? <DialogButton onClick={() => void openFolder()}>{text.openFolder}</DialogButton> : null}
          <DialogButton onClick={() => closeModal?.()}>{text.close}</DialogButton>
        </Focusable>
      </div>
    </ModalRoot>
  );
}

function showResults(summary: TourSummary, text: TourCopy) {
  if (!summary.ok || typeof showModal !== "function" || !ModalRoot) return;
  try { showModal(<TourResults summary={summary} text={text} />); } catch (error) { console.warn("[Core UI Tour] results not shown", error); }
}
