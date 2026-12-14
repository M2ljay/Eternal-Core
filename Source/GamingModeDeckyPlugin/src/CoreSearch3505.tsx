// Eternal Core 3.5.5: Search everything, drawn (core3505Search.ts: matcher, catalogues, words, sheet, tour check;
// core3505SearchRuntime.ts: the sources and the jumps). Two places, one panel:
// - Quick Access > Core > Search (the magnifier on Core's title line): its own field (A opens Steam's on-screen keyboard,
//   results update as you type, debounced), then the groups, best match first, Ask Jarvis last.
// - Steam's Search page: Core's block above Steam's own results, following the top bar's field. Steam already lists the
//   library's games there, so the block shows everything else (ROMs, music, mods, settings, Quick Access, Ask Jarvis).
//   It is a React portal into a host Core inserts at the top of the page, so the D-pad reaches it.
import { DFL, SP_REACT as React, routerHook } from "./decky";
import { createPortal } from "react-dom";
import { TbArrowLeft, TbDeviceGamepad2, TbDisc, TbMusic, TbPuzzle, TbSettings, TbAdjustmentsHorizontal, TbLayoutSidebarRight, TbMessageCircle, TbSearch } from "react-icons/tb";
import { coreFocus } from "./corePalette";
import { CORE_FOCUS } from "./coreFocus";
import { createSearchSession, groupTitle, search3505Css, searchWords3505, sourcesLine, takeSearchQuery, type RankedItem, type SearchGroup, type SearchSession, type SearchState } from "./core3505Search";
import { runSearchAction, searchSources } from "./core3505SearchRuntime";

const { Focusable, DialogButton, TextField } = DFL as any;

let sheet: string | undefined;
function Sheet() {
  sheet ??= search3505Css({ focusRow: coreFocus("row", { important: true }), focusUnder: coreFocus("under", { important: true }), gutterPx: CORE_FOCUS.gutterPx });
  return <style data-core-sheet="search-3505">{sheet}</style>;
}
const ICONS: Record<SearchGroup, any> = { games: TbDeviceGamepad2, roms: TbDisc, music: TbMusic, mods: TbPuzzle, settings: TbSettings, steamSettings: TbAdjustmentsHorizontal, quick: TbLayoutSidebarRight, jarvis: TbMessageCircle };

function useSession(locale: () => string, skip: SearchGroup[]): [SearchSession, SearchState] {
  const session = React.useMemo(() => createSearchSession({ sources: searchSources(locale).filter(source => !skip.includes(source.group)), locale }), []);
  const state = React.useSyncExternalStore(session.subscribe, session.get, session.get);
  React.useEffect(() => () => session.stop(), [session]);
  return [session, state];
}

function Results({ state, locale, mode }: { state: SearchState; locale: string; mode: "qam" | "page" }) {
  const words = searchWords3505(locale);
  const off = Object.keys(state.sources).filter(key => state.sources[key] === "unavailable");
  const hits = state.groups.filter(group => group.group !== "jarvis").length;
  return <>
    {state.query.trim() && state.status === "done" && !hits ? <div className="core-se-hint" role="status">{words.noResults.replace("{q}", state.query.trim().slice(0, 60))}</div> : null}
    {state.groups.map(group => {
      const Icon = ICONS[group.group];
      return <React.Fragment key={group.group}>
        <div className="core-se-group" data-core-search-group={group.group} aria-hidden="true">{groupTitle(group.group, locale)}</div>
        {group.items.map((item: RankedItem) => <DialogButton key={item.id} className="core-se-row" data-core-search-result={item.id} data-core-search-action={item.action.kind}
          aria-label={[item.title, item.subtitle].filter(Boolean).join(" · ")} onOKActionDescription={item.action.kind === "jarvis" ? words.askJarvisHint : words.search}
          onClick={() => runSearchAction(item.action)}>
          <span className="core-se-icon" aria-hidden="true"><Icon /></span>
          <span className="core-se-text"><span className="core-se-name">{item.title}</span>{item.subtitle ? <span className="core-se-sub">{item.subtitle}</span> : null}</span>
        </DialogButton>)}
      </React.Fragment>;
    })}
    {state.query.trim() && off.length ? <div className="core-se-off" data-core-search-off={off.join(" ")}>{off.map(key => groupTitle(key as SearchGroup, locale)).join(", ")}: {words.unavailable}</div> : null}
    {mode === "qam" && !state.query.trim() ? <div className="core-se-hint">{words.typeToSearch}</div> : null}
  </>;
}

// Quick Access > Core > Search.
export function SearchPane({ locale, onBack }: { locale: string; onBack: () => void }) {
  const words = searchWords3505(locale);
  const localeRef = React.useRef(locale); localeRef.current = locale;
  const [session, state] = useSession(() => localeRef.current, []);
  const [text, setText] = React.useState<string>(() => takeSearchQuery() ?? "");
  const field = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (text) void session.now(text);
    // The field takes the focus, so A (or typing) brings up Steam's on-screen keyboard at once.
    const timer = window.setTimeout(() => { try { if (!text) field.current?.querySelector("input")?.focus(); } catch { /* Gone. */ } }, 80);
    return () => window.clearTimeout(timer);
  }, []);
  const change = (value: string) => { setText(value); session.set(value); };
  return <Focusable className="ph-quick core-se" flow-children="column" data-core-quick-panel="search" data-core-search-3505="qam" data-core-search-mode="qam"
    data-core-search-query={state.query} data-core-search-status={state.status} data-core-search-sources={sourcesLine(state.sources)}>
    <Sheet />
    <Focusable className="ph-quick-header core-se-head" flow-children="row">
      <DialogButton className="core-se-back" data-core-quick-icon="back" aria-label={words.back} onOKActionDescription={words.back} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="core-se-title">{words.title}</span>
    </Focusable>
    <div className="core-se-field" ref={field}>
      <TextField value={text} placeholder={words.placeholder} aria-label={words.title} bShowClearAction={true}
        onChange={(event: any) => change(String(event?.target?.value ?? ""))} />
    </div>
    <Results state={state} locale={locale} mode="qam" />
  </Focusable>;
}
// The magnifier on Core's title line.
export function SearchHeaderButton({ locale, onOpen }: { locale: string; onOpen: () => void }) {
  const words = searchWords3505(locale);
  return <DialogButton className="ph-quick-icon" data-core-quick-icon="search" aria-label={words.title} onOKActionDescription={words.title} onClick={onOpen}><TbSearch /></DialogButton>;
}

// ---- Steam's Search page ----

type Maps = Record<string, Record<string, string> | undefined>;
const classMaps = (): Maps => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return (typeof value === "function" ? value() : value) ?? {}; } catch { return {}; } };
const cls = (maps: Maps, map: string, key: string): string | undefined => {
  const value = maps?.[map]?.[key];
  return typeof value === "string" && value.trim() ? "." + value.trim().split(/\s+/).join(".") : undefined;
};
export const SEARCH_PAGE_HOST_CLASS = "core-se-host";
// The top bar's search field (the same one coreSearchPage.ts dresses): Steam's class map first.
export function steamSearchInput(doc: Document): HTMLInputElement | undefined {
  const maps = classMaps();
  const selectors = [cls(maps, "searchbar", "SearchBox"), '[data-react-nav-root] input[type="search"]'];
  for (const selector of selectors) {
    if (!selector) continue;
    try { const found = doc.querySelector(selector); if (found) return (found.tagName === "INPUT" ? found : found.querySelector("input")) as HTMLInputElement ?? undefined; } catch { /* Next. */ }
  }
  return undefined;
}
function SearchPageBlock({ locale }: { locale: () => string }) {
  const sentinel = React.useRef<HTMLSpanElement | null>(null);
  const [host, setHost] = React.useState<HTMLElement | undefined>(undefined);
  const [session, state] = useSession(locale, ["games"]);
  React.useLayoutEffect(() => {
    const doc = sentinel.current?.ownerDocument;
    if (!doc) return;
    const page = cls(classMaps(), "searchresults", "GamepadSearch");
    const parent = page ? doc.querySelector(page) : null;
    if (!parent) { if (host) setHost(undefined); return; }
    let next = parent.querySelector(`:scope > .${SEARCH_PAGE_HOST_CLASS}`) as HTMLElement | null;
    if (!next) { next = doc.createElement("div"); next.className = SEARCH_PAGE_HOST_CLASS; try { parent.insertBefore(next, parent.firstChild); } catch { return; } }
    if (next !== host) setHost(next);
  });
  React.useEffect(() => {
    const doc = sentinel.current?.ownerDocument;
    if (!doc) return undefined;
    let last = "";
    const read = () => { const value = String(steamSearchInput(doc)?.value ?? ""); if (value !== last) { last = value; session.set(value); } };
    const onInput = () => read();
    try { doc.addEventListener("input", onInput, true); } catch { /* The timer reads it. */ }
    const timer = window.setInterval(read, 500);
    read();
    return () => { window.clearInterval(timer); try { doc.removeEventListener("input", onInput, true); } catch { /* Closed. */ } };
  }, [session]);
  React.useEffect(() => () => { try { host?.remove(); } catch { /* Gone. */ } }, [host]);
  const words = searchWords3505(locale());
  const body = state.query.trim() ? <Focusable className="core-se" flow-children="column" data-core-search-3505="page" data-core-search-mode="page"
    data-core-search-query={state.query} data-core-search-status={state.status} data-core-search-sources={sourcesLine(state.sources)} aria-label={words.title}>
    <Sheet />
    <Results state={state} locale={locale()} mode="page" />
  </Focusable> : null;
  return <><span ref={sentinel} style={{ display: "none" }} />{host && body ? createPortal(body, host) : null}</>;
}
export const SEARCH_PAGE_ROUTES_3505 = ["/search", "/search/:query", "/search/:term"];
export function installSearchEverythingPage(locale: () => string): () => void {
  const patches: Array<[string, any]> = [];
  for (const path of SEARCH_PAGE_ROUTES_3505) {
    try {
      const patch = routerHook?.addPatch?.(path, (props: any) => ({ ...props, children: <>{props.children}<SearchPageBlock locale={locale} /></> }));
      if (patch) patches.push([path, patch]);
    } catch { /* That route form is not patched. */ }
  }
  return () => { for (const [path, patch] of patches.splice(0)) { try { routerHook?.removePatch?.(path, patch); } catch { /* Gone. */ } } };
}
