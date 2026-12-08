import { DFL, SP_REACT as React } from "./decky";
import { FiMonitor, FiRefreshCw } from "react-icons/fi";
import { SiSteam } from "react-icons/si";
import { CORE, CORE_RADII, coreAlpha, coreFocus, coreFocusMark } from "./corePalette";
import { CoreEmblem } from "./coreMarks";
import { closeProcess, closeWindow, iconSource, killProcess, listProcesses, listWindows, loadImage, restartDecky, switchOverlayWindow,
  type ProcessEntry, type WindowEntry } from "./api";
import { isCoreProcess, railOverflowsRight, splitProcesses } from "./dashboardTasks";
import { core345Copy } from "./core345Locale";
import { detectSteamLocale, openNowWord, tasksCopy } from "./coreTasksLocale";
import { windowCloseCopy } from "./windowCloseCopy";
// 3.4.23 (AC6, Vonn and Gemini 01:21): the filter pills and the inline confirm.
import { core3423Copy, fill3423 } from "./core3423Locale";

// Eternal Core 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): Task manager, a page of Steam Settings > Core
// (coreSettingsMerge.tsx SectionPage). Everything the Dashboard's Task manager did (DashboardPage.tsx TaskSwitcher and
// SystemTab's process half, moved here): the open games and apps as cards (A switches to one, X closes it), what runs
// now by friendly name (A switches to its window, X closes or force-closes it), the background helpers on request, and
// Restart plugins. The agent's shortcut (Ctrl + Alt + P, index.tsx openTaskManager) opens this page.
//
// The owner's design rules: no box around anything (the items sit on the Starfield under small grey caps headings); a
// card is art, its focus the short crimson line inside the art; a process row is wide, its focus the grey plate with
// the crimson bar in its gutter; the buttons are compact, gunmetal, the short line underneath on focus. Confirmations
// are Steam's own dialog. It reads the agent only while the page is on screen.
const { Focusable, DialogButton, Navigation, showModal, ConfirmModal } = DFL as any;
const { useCallback, useEffect, useMemo, useRef, useState } = React;

export const TASKS_WINDOWS_POLL_MS = 3500;
export const TASKS_PROCESS_POLL_MS = 8000;
export const TASKS_ROWS_MAX = 40;
// 3.4.23 (AC6): the list's filters. Games & emulators: what owns a window (a game, an emulator, an app); Background: the
// helpers without one; All: both.
export type TaskFilter = "all" | "games" | "background";
export const TASK_FILTERS: TaskFilter[] = ["all", "games", "background"];
export type TaskRow = { process: ProcessEntry; title: string; window?: WindowEntry; background?: boolean };
export function taskRows(split: { apps: TaskRow[]; background: ProcessEntry[] }, filter: TaskFilter): TaskRow[] {
  const background = split.background.map(process => ({ process, title: process.name, background: true }));
  return filter === "games" ? split.apps : filter === "background" ? background : [...split.apps, ...background];
}

const css = `
.core-tasks{display:flex;flex-direction:column;gap:10px;min-width:0;color:${CORE.steel}}
.core-tasks h3{display:flex;align-items:center;gap:12px;margin:6px 0 4px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-tasks h3 span{flex:1 1 auto}
.core-tasks-notice{font-size:15px;line-height:1.4;color:${CORE.steel}}
.core-tasks-notice.failed{color:${CORE.crimsonText}}
.core-tasks-empty{font-size:15px;line-height:1.45;color:${CORE.hint};padding:4px 0 8px}
.core-tasks-rail{display:flex;gap:16px;overflow-x:auto;overflow-y:hidden;padding:4px 2px 10px;scrollbar-width:none}
.core-tasks-rail::-webkit-scrollbar{display:none}
.core-tasks-rail[data-core-more-right]{-webkit-mask-image:linear-gradient(90deg,${CORE.black} 0,${CORE.black} calc(100% - 64px),transparent 100%);mask-image:linear-gradient(90deg,${CORE.black} 0,${CORE.black} calc(100% - 64px),transparent 100%)}
.core-task-card{flex:0 0 260px;min-width:0;display:flex;flex-direction:column;gap:8px;background:transparent;outline:none}
.core-task-title{display:flex;align-items:center;gap:10px;min-width:0;font-size:15px;font-weight:600;color:${CORE.white}}
.core-task-title span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-task-title img,.core-task-title svg{flex:none;width:24px;height:24px;object-fit:contain}
.core-task-art{position:relative;aspect-ratio:920/430;border-radius:${CORE_RADII.tile}px;overflow:hidden;background:${coreAlpha(CORE.white, 0.04)};display:grid;place-items:center}
.core-task-art img{width:100%;height:100%;object-fit:cover;display:block}
.core-task-art .core-task-icon{width:56px;height:56px;object-fit:contain}
.core-task-art svg{width:48px;height:48px;opacity:.7}
.core-task-meta{position:absolute;right:10px;bottom:10px;padding:4px 8px;border-radius:${CORE_RADII.small}px;font-size:12px;color:${CORE.text};background:${coreAlpha(CORE.black, 0.62)}}
.core-task-card:is(.gpfocus,:focus-visible) .core-task-art{${coreFocus("tile", { important: true })}}
${coreFocusMark([".core-task-card.gpfocus .core-task-art", ".core-task-card:focus-visible .core-task-art"])}
.core-tasks .DialogButton.core-tasks-button{width:auto!important;min-width:0!important;height:40px!important;min-height:40px!important;padding:0 14px!important;display:inline-flex!important;align-items:center;gap:8px;
  border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetal}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:14px!important;font-weight:600;letter-spacing:0;text-transform:none}
.core-tasks .DialogButton.core-tasks-button svg{width:18px;height:18px}
.core-tasks .DialogButton.core-tasks-button.busy svg{animation:coreTasksSpin .72s linear infinite}
.core-tasks .DialogButton.core-tasks-button:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
.core-tasks-count{color:${CORE.hint};font-weight:500}
.core-tasks-list{display:flex;flex-direction:column;gap:2px}
.core-tasks .DialogButton.core-task-row{width:100%!important;min-width:0!important;height:48px!important;min-height:48px!important;padding:0 14px 0 18px!important;display:grid!important;grid-template-columns:minmax(0,1fr) 72px 88px;align-items:center;gap:12px;
  text-align:left;border-radius:${CORE_RADII.control}px!important;background:transparent!important;background-image:none!important;color:${CORE.white}!important;box-shadow:none!important;font-size:15px!important;font-weight:500;text-transform:none;letter-spacing:0}
.core-tasks .DialogButton.core-task-row.background{color:${CORE.hint}!important}
.core-tasks .DialogButton.core-task-row:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
.core-task-name{display:flex;align-items:center;gap:10px;min-width:0}
.core-task-name span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-task-name img,.core-task-name svg{flex:none;width:22px;height:22px;object-fit:contain}
.core-task-stat{text-align:right;color:${CORE.steel};font-variant-numeric:tabular-nums}
/* 3.4.23 (AC6): filter pills (All | Games & emulators | Background) and the inline confirm in a row's place. */
.core-tasks-filters{display:flex;gap:8px;flex-wrap:wrap}
.core-tasks .DialogButton.core-tasks-pill{width:auto!important;min-width:0!important;height:34px!important;min-height:34px!important;padding:0 16px!important;border-radius:999px!important;border:0!important;
  background:${coreAlpha(CORE.white, 0.06)}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:14px!important;font-weight:600}
.core-tasks .DialogButton.core-tasks-pill[aria-pressed="true"]{color:${CORE.white}!important;${coreFocus("under", { important: true })}}
.core-tasks .DialogButton.core-tasks-pill:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
.core-task-confirm{display:flex;align-items:center;gap:10px;min-height:52px;padding:0 14px 0 18px;border-bottom:1px solid ${coreAlpha(CORE.white, 0.07)}}
.core-task-confirm>span{flex:1 1 auto;min-width:0;color:${CORE.white};font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-tasks .core-task-confirm .DialogButton{width:auto!important;min-width:0!important;height:38px!important;min-height:38px!important;padding:0 14px!important;border-radius:4px!important;background:${CORE.gunmetal}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:14px!important}
.core-tasks .core-task-confirm .DialogButton:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
@keyframes coreTasksSpin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.core-tasks *{animation:none!important}}
`;

const isSteamProcess = (name: string) => /^(steam|steamwebhelper)$/i.test(String(name ?? ""));
export function sortWindows(windows: WindowEntry[]): WindowEntry[] {
  return windows.slice().sort((left, right) => Number(right.primary) - Number(left.primary) || Number(right.foreground) - Number(left.foreground));
}
function sameWindows(current: WindowEntry[], next: WindowEntry[]): boolean {
  return current.length === next.length && current.every((entry, index) => {
    const other = next[index];
    return other?.handle === entry.handle && other.title === entry.title && other.minimized === entry.minimized && other.primary === entry.primary
      && other.foreground === entry.foreground && other.heroPath === entry.heroPath && other.bannerPath === entry.bannerPath && other.iconBase64 === entry.iconBase64;
  });
}
async function windowArt(entry: WindowEntry): Promise<string> {
  // Steam's library banner (its 920 x 430 card) first; the hero only for a game without a cached banner.
  for (const path of [entry.bannerPath, entry.heroPath]) {
    if (!path) continue;
    const image = await loadImage(path).catch(() => "");
    if (image) return image;
  }
  return "";
}
function confirm(title: string, description: string, ok: string, action: () => void, middle?: { text: string; action: () => void }) {
  if (typeof showModal === "function" && ConfirmModal) {
    showModal(<ConfirmModal strTitle={title} strDescription={description} strOKButtonText={ok} onOK={action}
      {...(middle ? { strMiddleButtonText: middle.text, onMiddleButton: middle.action } : {})} />);
    return;
  }
  action();
}
// Switching to a window leaves Steam for it; Steam's own window is Steam: Home.
export function switchToWindow(entry: WindowEntry) {
  if (isSteamProcess(entry.processName)) { try { Navigation?.Navigate?.("/library/home"); } catch { /* Stays. */ } return; }
  void switchOverlayWindow(entry.handle);
}

// Reads while the page is on screen (the document visible), never while it is hidden.
function usePoll(read: () => void, interval: number) {
  useEffect(() => {
    let alive = true;
    const tick = () => { if (alive && typeof document !== "undefined" && document.visibilityState !== "hidden") read(); };
    tick();
    const timer = window.setInterval(tick, interval);
    return () => { alive = false; window.clearInterval(timer); };
  }, [read, interval]);
}

function WindowCard({ entry, art, words, minimized, onClose }: { entry: WindowEntry; art: string; words: ReturnType<typeof core345Copy>; minimized: string; onClose: () => void }) {
  const icon = iconSource(entry.iconBase64);
  const core = isCoreProcess(entry.processName);
  const glyph = core ? <CoreEmblem size={24} variant="alone" /> : icon ? <img src={icon} alt="" /> : isSteamProcess(entry.processName) ? <SiSteam /> : <FiMonitor />;
  return <Focusable className="core-task-card" data-core-task-window={entry.handle} data-core-task-primary={entry.primary ? "true" : "false"}
    onActivate={() => switchToWindow(entry)} onSecondaryButton={onClose} onOKActionDescription={words.switchTo} onSecondaryActionDescription={words.closeApp}
    onFocus={(event: any) => { try { event?.currentTarget?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } catch { /* Steam scrolls. */ } }}>
    <div className="core-task-title">{glyph}<span>{entry.title}</span></div>
    <div className="core-task-art">
      {art ? <img src={art} alt="" /> : core ? <CoreEmblem size={56} /> : icon ? <img className="core-task-icon" src={icon} alt="" /> : <FiMonitor />}
      {entry.minimized ? <div className="core-task-meta">{minimized}</div> : null}
    </div>
  </Focusable>;
}

export function CoreTaskManager({ locale }: { locale: string }) {
  const copy = tasksCopy(locale || detectSteamLocale());
  const words = core345Copy(locale || detectSteamLocale());
  const [windows, setWindows] = useState<WindowEntry[]>([]);
  const [art, setArt] = useState<Record<string, string>>({});
  const [processes, setProcesses] = useState<ProcessEntry[]>([]);
  // 3.4.23 (AC6): which processes the list shows (was a Show / Hide background apps button), and the row asking to end.
  const [filter, setFilter] = useState<TaskFilter>("games");
  const [ending, setEnding] = useState<number | null>(null);
  const more = core3423Copy(locale || detectSteamLocale());
  const [notice, setNotice] = useState<{ handle: string; text: string; failed: boolean } | null>(null);
  const [restarting, setRestarting] = useState(false);
  const closing = useRef(new Set<string>());
  const rail = useRef<any>(null);

  const readWindows = useCallback(() => {
    void listWindows().then(list => setWindows(current => { const next = sortWindows(list ?? []); return sameWindows(current, next) ? current : next; })).catch(() => {});
  }, []);
  const readProcesses = useCallback(() => {
    void listProcesses().then(next => {
      if (!Array.isArray(next)) return;
      // Rows keep their places between reads; new ones join at the end.
      setProcesses(current => {
        if (!current.length) return next;
        const incoming = new Map(next.map(entry => [entry.id, entry]));
        const known = new Set(current.map(entry => entry.id));
        return [...current.filter(entry => incoming.has(entry.id)).map(entry => incoming.get(entry.id)!), ...next.filter(entry => !known.has(entry.id))];
      });
    }).catch(() => {});
  }, []);
  usePoll(readWindows, TASKS_WINDOWS_POLL_MS);
  usePoll(readProcesses, TASKS_PROCESS_POLL_MS);

  // Each card's art, two at a time; art of a closed window is dropped.
  const artKey = windows.map(entry => `${entry.handle}:${entry.bannerPath}:${entry.heroPath}`).join("|");
  useEffect(() => {
    let alive = true;
    const live = new Set(windows.map(entry => entry.handle));
    setArt(current => { const kept = Object.fromEntries(Object.entries(current).filter(([handle]) => live.has(handle))); return Object.keys(kept).length === Object.keys(current).length ? current : kept; });
    void (async () => {
      for (let index = 0; index < windows.length && alive; index += 2) {
        await Promise.all(windows.slice(index, index + 2).map(async entry => {
          const image = await windowArt(entry);
          if (alive && image) setArt(current => current[entry.handle] === image ? current : { ...current, [entry.handle]: image });
        }));
      }
    })();
    return () => { alive = false; };
  }, [artKey]);
  useEffect(() => { if (notice && !windows.some(entry => entry.handle === notice.handle)) setNotice(null); }, [windows, notice]);

  // The rail fades at its right edge while cards run past it.
  useEffect(() => {
    const element = (rail.current?.getElement?.() ?? rail.current) as HTMLElement | null;
    const view = element?.ownerDocument?.defaultView;
    if (!element || !view || typeof element.addEventListener !== "function") return;
    const sync = () => element.toggleAttribute("data-core-more-right", railOverflowsRight(element.scrollLeft, element.clientWidth, element.scrollWidth));
    sync();
    element.addEventListener("scroll", sync, { passive: true });
    const timer = view.setInterval(sync, 500);
    return () => { element.removeEventListener("scroll", sync); view.clearInterval(timer); };
  }, [windows.length]);

  const closeEntry = useCallback(async (entry: WindowEntry) => {
    if (closing.current.has(entry.handle)) return;
    closing.current.add(entry.handle);
    setNotice(null);
    const message = windowCloseCopy(locale || detectSteamLocale());
    try {
      const result = await closeWindow(entry.handle, entry.processId);
      if (!result?.ok || result.pending || !result.closed) { setNotice({ handle: entry.handle, text: `${entry.title}: ${result?.pending ? message.pending : message.failed}`, failed: !result?.pending }); return; }
      setWindows(current => current.filter(candidate => candidate.handle !== entry.handle));
      readWindows();
    } catch { setNotice({ handle: entry.handle, text: `${entry.title}: ${message.failed}`, failed: true }); }
    finally { closing.current.delete(entry.handle); }
  }, [locale, readWindows]);

  // 3.4.23 (AC6): End task asks in the row itself (End task, Force close, Cancel), no dialog.
  const endTask = (process: ProcessEntry, force: boolean) => {
    setEnding(null);
    void (force ? killProcess(process.id) : closeProcess(process.id)).then(() => window.setTimeout(readProcesses, 450));
  };
  const restartPlugins = () => {
    if (restarting) return;
    confirm(copy.confirmAction, words.restartPlugins, copy.continue, () => {
      setRestarting(true);
      // The plugins reload and this page with them: the spinner stays for the rest of its life.
      void restartDecky();
    });
  };

  const split = useMemo(() => splitProcesses(processes, windows), [processes, windows]);
  const rows = taskRows(split, filter);
  return <Focusable className="core-tasks" flow-children="column" data-core-task-manager="">
    <style>{css}</style>
    <h3><span>{openNowWord(locale || detectSteamLocale())}</span></h3>
    {notice ? <div className={`core-tasks-notice${notice.failed ? " failed" : ""}`} role="status" aria-live="polite">{notice.text}</div> : null}
    {windows.length ? <Focusable ref={rail} className="core-tasks-rail" flow-children="row" data-core-task-rail="">
      {windows.map(entry => <WindowCard key={entry.handle} entry={entry} art={art[entry.handle] ?? ""} words={words} minimized={copy.minimized} onClose={() => void closeEntry(entry)} />)}
    </Focusable> : <div className="core-tasks-empty" role="status">{copy.noWindows}. {copy.noWindowsBody}</div>}
    <h3><span>{words.running}</span></h3>
    <Focusable className="core-tasks-filters" flow-children="row" data-core-task-filters={filter}>
      {TASK_FILTERS.map(id => <DialogButton key={id} className="core-tasks-pill" data-core-task-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
        <span>{id === "all" ? more.tmAll : id === "games" ? more.tmGames : more.tmBackground}</span>{id === "background" ? <span className="core-tasks-count">{split.background.length}</span> : null}
      </DialogButton>)}
      <DialogButton className={`core-tasks-button${restarting ? " busy" : ""}`} data-core-task-restart="" aria-busy={restarting ? "true" : "false"} onClick={restartPlugins}>
        <FiRefreshCw /><span>{words.restartPlugins}</span>
      </DialogButton>
    </Focusable>
    <Focusable className="core-tasks-list" flow-children="column" data-core-task-list="">
      {rows.slice(0, TASKS_ROWS_MAX).map(({ process, title, window: owner, background }) => ending === process.id
        ? <Focusable key={process.id} className="core-task-confirm" data-core-task-confirm={process.id} flow-children="row" onCancelButton={() => setEnding(null)}>
          <span>{fill3423(more.endTaskAsk, { name: title })}</span>
          <DialogButton data-core-task-end="close" onClick={() => endTask(process, false)}>{more.endTask}</DialogButton>
          <DialogButton data-core-task-end="force" onClick={() => endTask(process, true)}>{more.forceClose}</DialogButton>
          <DialogButton data-core-task-end="cancel" autoFocus={true} onClick={() => setEnding(null)}>{more.cancel}</DialogButton>
        </Focusable>
        : <DialogButton key={process.id} className={`core-task-row${background ? " background" : ""}`} data-core-task-process={background ? "background" : "app"}
          onClick={() => owner ? switchToWindow(owner) : setEnding(process.id)}
          onSecondaryButton={() => setEnding(process.id)} onOKActionDescription={owner ? words.switchTo : more.endTask} onSecondaryActionDescription={more.endTask}>
          <span className="core-task-name">{owner ? (iconSource(owner.iconBase64) ? <img src={iconSource(owner.iconBase64)} alt="" /> : <FiMonitor />) : null}<span>{title}</span></span>
          <span className="core-task-stat">{process.cpuPercent}%</span><span className="core-task-stat">{Math.round(process.memoryMb)} MB</span>
        </DialogButton>)}
      {rows.length ? null : <div className="core-tasks-empty">{copy.noWindows}</div>}
    </Focusable>
  </Focusable>;
}
