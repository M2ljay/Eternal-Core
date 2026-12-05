import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII } from "./corePalette";
import { inertButtonProps } from "./coreButtons";
import { OrbitProgress } from "./coreMarks";
import { errorLine, fill, formatSize, groups, headline, isBusy, parseWindowsUpdates, rowRefusal, statusLine, subline, windowsUpdatesCopy, type WuItemView, type WuState } from "./windowsUpdates";

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): Windows updates and drivers on the Core Dashboard's Updates page,
// under Core's own card. What is waiting with friendly names and sizes; Install all (Windows' security and quality
// updates and Defender); each optional or feature update, the graphics driver and every other driver installed only when
// chosen, one at a time (the graphics driver after a restore point, with a way back); progress; Restart now (never
// during a game: it waits for the game to end) or tonight at 5:00 (update night). Nothing here opens anything on the
// desktop; failures are one sentence with Try again.
const { Focusable, DialogButton } = DFL as any;

const css = `
.core-wu{display:flex;flex-direction:column;gap:18px;max-width:1100px;margin-top:18px;color:${CORE.steel}}
.core-wu-card{background:${CORE.gunmetal}!important;background-image:none!important;border:1px solid ${CORE.gunmetalRaised};border-radius:${CORE_RADII.panel}px;padding:20px 24px;display:flex;flex-direction:column;gap:10px;box-shadow:none!important;color:${CORE.steel}}
.core-wu-card h3{margin:0;font-size:20px;font-weight:650;color:${CORE.white};display:flex;justify-content:space-between;gap:16px}
.core-wu-card h3 small{font-size:14px;font-weight:500;color:${CORE.hint}}
.core-wu-card h4{margin:8px 0 0;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.platinum}}
.core-wu-line{font-size:15px;line-height:1.45;color:${CORE.steel}}
.core-wu-line.problem{color:${CORE.crimsonText}}
.core-wu-hint{font-size:13px;line-height:1.45;color:${CORE.hint}}
.core-wu-ring{display:flex;justify-content:center;padding:8px 0 4px}
.core-wu-item{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:10px 12px;margin:0 -12px;border-radius:${CORE_RADII.control}px;background:transparent!important;border-top:1px solid ${CORE.black}}
.core-wu-item.gpfocuswithin,.core-wu-item:focus-within{background:${CORE.gunmetalRaised}!important}
.core-wu-item b{display:block;color:${CORE.white};font-weight:600;font-size:15px}
.core-wu-item span{display:block;font-size:13px;color:${CORE.hint}}
.core-wu-item .core-wu-refusal{display:block;margin-top:4px;font-size:14px;line-height:1.4;color:${CORE.crimsonText}}
.core-wu-row-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;flex:0 0 auto}
.core-wu-actions{display:flex;flex-wrap:wrap;gap:10px}
.core-wu .DialogButton{width:auto!important;min-width:180px;border:0!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;filter:none!important}
.core-wu .DialogButton.gpfocus,.core-wu .DialogButton:focus-visible{color:${CORE.white}!important;background:${CORE.gunmetalRaised}!important;box-shadow:inset 0 -3px 0 ${CORE.crimson}!important;transform:translateY(-2px);outline:none!important}
.core-wu .DialogButton.core-primary{background:${CORE.crimson}!important;color:${CORE.white}!important}
.core-wu .DialogButton.core-primary.gpfocus,.core-wu .DialogButton.core-primary:focus-visible{background:${CORE.crimson}!important;box-shadow:inset 0 -3px 0 ${CORE.white}!important}
.core-wu .DialogButton[disabled],.core-wu .DialogButton.core-inert{opacity:.45}
`;

// Refusals Try again cannot change: a game or a stream must end first, and (3.4.6) an install refused because Windows
// waits for a restart (restart-pending) needs the restart, which the page offers instead.
export const NO_RETRY_RESULTS = new Set(["game-running", "streaming", "restart-pending"]);

function whenText(value: string | undefined, locale: string): string {
  const when = value ? new Date(value) : undefined;
  if (!when || Number.isNaN(when.getTime())) return "";
  const minutes = Math.round((when.getTime() - Date.now()) / 60000);
  try {
    const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    return Math.abs(minutes) < 60 ? format.format(minutes, "minute") : Math.abs(minutes) < 48 * 60 ? format.format(Math.round(minutes / 60), "hour") : format.format(Math.round(minutes / 1440), "day");
  } catch { return when.toLocaleString(); }
}

function timeText(value: string | undefined, locale: string): string {
  const when = value ? new Date(value) : undefined;
  if (!when || Number.isNaN(when.getTime())) return "5:00";
  try { return when.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }); } catch { return "5:00"; }
}

export function WindowsUpdatesSection({ locale }: { locale: string }) {
  const text = windowsUpdatesCopy(locale);
  const [state, setState] = React.useState<WuState | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  // 3.4.9: `at` / `code`: the row whose Install was refused (its line is drawn in that row, beside the button).
  const [line, setLine] = React.useState<{ text: string; problem: boolean; retry?: () => void; at?: string; code?: string } | undefined>(undefined);
  const [confirmBack, setConfirmBack] = React.useState(false);
  const read = React.useCallback(async () => {
    try { const view = parseWindowsUpdates(await call<[], unknown>("core_windows_updates")); if (view) setState(view); return view; }
    catch { return undefined; }
  }, []);
  React.useEffect(() => {
    let alive = true;
    void read();
    // Every 2 s while something runs or a check is under way, else every 30 s.
    let timer = 0;
    const tick = async () => {
      const view = await read();
      if (!alive) return;
      timer = window.setTimeout(tick, view && (isBusy(view) || view.checking) ? 2000 : 30000);
    };
    timer = window.setTimeout(tick, 2000);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [read]);
  const answer = (value: any) => {
    const view = parseWindowsUpdates(value?.state ?? value);
    if (view) setState(view);
    return view;
  };
  const check = async () => {
    setLine(undefined);
    try { answer(await call<[], unknown>("core_windows_updates_check")); } catch { setLine({ text: text.e_failed, problem: true, retry: () => void check() }); }
  };
  const install = async (selection: string) => {
    setBusy(true);
    setLine(undefined);
    try {
      const value = await call<[string], any>("core_windows_updates_install", selection);
      answer(value);
      if (value?.ok !== true) setLine({ text: errorLine(value?.result, locale), problem: true, retry: NO_RETRY_RESULTS.has(String(value?.result)) ? undefined : () => void install(selection), at: selection === "all" ? undefined : selection, code: String(value?.result ?? "") });
    } catch { setLine({ text: text.e_failed, problem: true, retry: () => void install(selection), at: selection === "all" ? undefined : selection, code: "failed" }); }
    finally { setBusy(false); }
  };
  const restart = async (when: "now" | "tonight") => {
    setBusy(true);
    try { answer(await call<[string], any>("core_windows_updates_restart", when)); } catch { setLine({ text: text.e_failed, problem: true }); }
    finally { setBusy(false); }
  };
  const rollback = async () => {
    if (!confirmBack) { setConfirmBack(true); return; }
    setConfirmBack(false);
    setBusy(true);
    try {
      const value = await call<[number], any>("core_windows_updates_rollback", 1);
      answer(value);
      if (value?.ok !== true) setLine({ text: errorLine(value?.result, locale), problem: true });
    } catch { setLine({ text: text.e_failed, problem: true }); }
    finally { setBusy(false); }
  };
  if (!state) return null;
  const working = isBusy(state);
  const blocked = state.gameRunning ? text.gameBlocks : state.streaming ? text.streamBlocks : "";
  const status = statusLine(state, locale);
  const { windows, graphics, drivers } = groups(state);
  const all = windows.filter(item => item.inAll && item.installable);
  const allBytes = all.reduce((sum, item) => sum + item.bytes, 0);
  const disabled = busy || working || state.checking || !!blocked;
  // 3.4.9: a refusal that belongs to one row is drawn in that row (with Try again or Restart now there), not at the top.
  const refusal = rowRefusal(state, line?.at ? { id: line.at, code: line.code } : undefined, locale);
  const lineAtTop = line && !(refusal && line.at === refusal.id) ? line : undefined;
  const statusAtTop = status && !(refusal && !line?.at && state.job.stage === "failed") ? status : undefined;
  const shown = lineAtTop ?? (statusAtTop ? { text: statusAtTop.text, problem: statusAtTop.problem, retry: statusAtTop.retry ? () => void check() : undefined } : undefined);
  const rowRetry = refusal && line?.at === refusal.id ? line.retry : undefined;
  const row = (item: WuItemView) => (
    <Focusable key={item.id} className="core-wu-item" flow-children="row" data-core-wu-item={item.kind}>
      <div><b>{headline(item, locale)}</b><span>{subline(item, locale)}</span>
        {refusal?.id === item.id && <span className="core-wu-refusal" role="status" data-core-wu-refusal="true">{refusal.text}</span>}</div>
      <div className="core-wu-row-actions">
        {item.installable && <DialogButton {...inertButtonProps(disabled, () => void install(item.id))}>{text.install}</DialogButton>}
        {refusal?.id === item.id && refusal.restart && state.restartChoice !== "now" && <DialogButton {...inertButtonProps(busy, () => void restart("now"), "core-primary")}>{text.restartNow}</DialogButton>}
        {refusal?.id === item.id && rowRetry && !working && <DialogButton {...inertButtonProps(busy, rowRetry)}>{text.tryAgain}</DialogButton>}
      </div>
    </Focusable>
  );
  return (
    <Focusable className="core-wu" flow-children="vertical" data-core-windows-updates="true">
      <style>{css}</style>
      <div className="core-wu-card">
        <h3>{text.title}<small>{state.checking ? text.checking : state.checkedAt ? fill(text.checked, { when: whenText(state.checkedAt, locale) }) : ""}</small></h3>
        {working && <div className="core-wu-ring"><OrbitProgress progress={state.job.progress} /></div>}
        {shown && <div className={`core-wu-line${shown.problem ? " problem" : ""}`} role="status">{shown.text}</div>}
        {!state.items.length && !state.checking && !state.checkError && <div className="core-wu-line">{text.upToDate}</div>}
        {state.items.length > 0 && <div className="core-wu-line">{fill(text.waiting, { n: state.items.length })}</div>}
        {blocked && <div className="core-wu-hint">{blocked}</div>}
        {state.access === "windows" && (graphics.length > 0 || drivers.length > 0 || windows.some(item => !item.installable)) && <div className="core-wu-hint">{text.limited}</div>}
        {state.restartNeeded && !working && (
          <>
            <div className="core-wu-line">{state.restartChoice === "now" ? text.restartWaits : state.tonight ? fill(text.tonightSet, { time: timeText(state.tonight, locale) }) : text.restart}</div>
            {state.restartChoice !== "now" && (
              <Focusable className="core-wu-actions" flow-children="row">
                <DialogButton {...inertButtonProps(busy, () => void restart("now"), "core-primary")}>{text.restartNow}</DialogButton>
                {!state.tonight && <DialogButton {...inertButtonProps(busy, () => void restart("tonight"))}>{text.restartTonight}</DialogButton>}
              </Focusable>
            )}
          </>
        )}
        <Focusable className="core-wu-actions" flow-children="row">
          {all.length > 0 && <DialogButton {...inertButtonProps(disabled, () => void install("all"), "core-primary")}>{allBytes ? `${text.installAll} · ${formatSize(allBytes, locale)}` : text.installAll}</DialogButton>}
          {shown?.retry && !working && <DialogButton {...inertButtonProps(busy, shown.retry)}>{text.tryAgain}</DialogButton>}
          <DialogButton {...inertButtonProps(busy || working || state.checking, () => void check())}>{text.checkAgain}</DialogButton>
        </Focusable>
        {windows.length > 0 && <><h4>{text.secWindows}</h4>{windows.map(row)}</>}
        {(graphics.length > 0 || state.rollback) && <><h4>{text.secGraphics}</h4><div className="core-wu-hint">{text.graphicsHint}</div>{graphics.map(row)}</>}
        {state.rollback && state.access !== "windows" && (
          <Focusable className="core-wu-actions" flow-children="row">
            <DialogButton {...inertButtonProps(disabled, () => void rollback())} onBlur={() => setConfirmBack(false)}>
              {confirmBack ? fill(text.rollbackConfirm, { name: [state.rollback.provider, state.rollback.version].filter(Boolean).join(" ") || state.rollback.title }) : text.rollback}
            </DialogButton>
          </Focusable>
        )}
        {drivers.length > 0 && <><h4>{text.secDrivers}</h4><div className="core-wu-hint">{text.driverHint}</div>{drivers.map(row)}</>}
      </div>
    </Focusable>
  );
}
