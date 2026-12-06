import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, coreEdgeBarCss, coreFocus, corePrimaryCss } from "./corePalette";
import { OrbitProgress } from "./coreMarks";
import { coreBusy, coreStatus, installPlan, notesScrollTarget, notesStalled, parseCoreUpdate, type NotesPress, settleForks, upToDateFolded, type CoreUpdateView } from "./coreUpdates";
import { coreUpdatesCopy, fillCopy } from "./coreUpdatesLocale";
import { forkUpdatesCopy } from "./forkUpdatesLocale";
import { inertButtonProps } from "./coreButtons";
import { forkStatusLine, installForkUpdate, installResultLine, parseForkRows, fill, type ForkRow } from "./forkUpdates";
import { readInstalledPlugins } from "./pluginStoreDecky";
import { coreCheckCopy, fillCheck, backupDate } from "./coreCheckLocale";

// Eternal Core 3.4.3 (docs/eternal/UPDATES.md): the Core Dashboard's Updates page. What is waiting (Core and the owner's
// plugins, with Core's release notes), Install (the agent downloads, checks and runs the setup unattended; the page
// follows the download and says when Core restarts), Install all (the plugins first, each through Decky's own install
// route and its confirmation, then Core), Check again, Go back to the previous Core (two presses), and every failure in
// plain words with Try again. Never during a game: the install buttons say why they wait instead.
const { Focusable, DialogButton, GamepadButton } = DFL as any;

// 3.4.16 (N1, reported three times: "it still gets stuck on what's new and can't scroll past it"): the notes are no
// longer a focusable scroller inside the page. A focusable box with nothing focusable below it (plugin notes sit last)
// left the focus nowhere to go. The page shows a short, non-focusable preview and a "Read all" button; the reader is a
// modal, where up and down scroll the text and Back closes it, so the page's own focus order never meets a scroller.
const { showModal, ModalRoot } = DFL as any;

function NotesReader({ text, title, closeModal }: { text: string; title: string; closeModal?: () => void }) {
  const box = React.useRef<HTMLElement | null>(null);
  const last = React.useRef<NotesPress | undefined>(undefined);
  const up = GamepadButton?.DIR_UP ?? 9, down = GamepadButton?.DIR_DOWN ?? 10;
  const done = () => closeModal?.();
  return <ModalRoot closeModal={done} onCancel={done}>
    <div className="core-updates-reader-title">{title}</div>
    <Focusable className="core-updates-notes core-updates-reader" focusable={true} noFocusRing={true} data-core-notes-reader="true"
      ref={(element: any) => { box.current = element instanceof HTMLElement ? element : element?.ref ?? null; }}
      onCancelButton={done}
      onGamepadDirection={(event: any) => {
        const button = Number(event?.detail?.button);
        if (button !== up && button !== down) return;
        const element = (box.current ?? event?.currentTarget) as HTMLElement | null;
        if (!element) return;
        const direction = button === up ? "up" : "down";
        try { event.preventDefault?.(); event.stopPropagation?.(); } catch { /* the modal has nowhere else to go */ }
        if (notesStalled(last.current, direction, element.scrollTop)) { last.current = undefined; return; }
        const next = notesScrollTarget(element.scrollTop, element.clientHeight, element.scrollHeight, direction);
        if (next === undefined) { last.current = undefined; return; }
        last.current = { direction, top: element.scrollTop };
        try { element.scrollTo({ top: next, behavior: "auto" }); } catch { element.scrollTop = next; }
      }}>{text}</Focusable>
  </ModalRoot>;
}

function NotesBox({ text, title, readAll }: { text: string; title: string; readAll: string }) {
  const open = () => { if (typeof showModal === "function" && ModalRoot) showModal(<NotesReader text={text} title={title} />); };
  return <>
    <div className="core-updates-notes core-updates-notes-preview" data-core-notes="true">{text}</div>
    {typeof showModal === "function" && ModalRoot ? <Focusable className="core-updates-actions" flow-children="row">
      <DialogButton onClick={open} data-core-notes-read-all="true">{readAll}</DialogButton>
    </Focusable> : null}
  </>;
}

const css = `
.core-updates{display:flex;flex-direction:column;gap:18px;max-width:1100px;color:${CORE.steel}}
/* 3.4.17 (tour 3.4.16 U3, the owner's rule: no large gunmetal boxes): each part sits on the Starfield under its heading
   in small grey caps; only a focused item gets the grey plate. */
.core-updates-card{background:transparent;background-image:none;border:0;box-shadow:none;border-radius:0;padding:4px 0 6px;display:flex;flex-direction:column;gap:10px}
.core-updates-card h3{margin:0;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint};display:flex;justify-content:space-between;gap:16px}
.core-updates-card h3 small{font-size:12px;font-weight:500;letter-spacing:0;text-transform:none;color:${CORE.hint}}
.core-updates-line{font-size:15px;line-height:1.45}
.core-updates-line.problem{color:${CORE.crimsonText}}
.core-updates-ring{display:flex;justify-content:center;padding:8px 0 4px}
.core-updates-notes{max-height:40vh;overflow:auto;white-space:pre-wrap;font-size:14px;line-height:1.5;color:${CORE.steel};background:${CORE.black};border-radius:${CORE_RADII.panel}px;padding:14px 16px 14px 20px;outline:none;scrollbar-width:thin;scrollbar-color:${CORE.gunmetalRaised} transparent}
.core-updates-notes-preview{max-height:9.5em;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)}
.core-updates-reader{max-height:70vh}
.core-updates-reader-title{font-size:16px;font-weight:600;color:#fff;margin:0 0 12px}
.core-updates-actions{display:flex;flex-wrap:wrap;gap:10px}
.core-updates .DialogButton{width:auto!important;min-width:220px;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;box-shadow:none!important}
.core-updates .DialogButton.gpfocus,.core-updates .DialogButton:focus-visible{${coreFocus("under", { important: true })}}
${corePrimaryCss(".core-updates .DialogButton.core-primary", [".core-updates .DialogButton.core-primary.gpfocus", ".core-updates .DialogButton.core-primary:focus-visible"])}
.core-updates .DialogButton[disabled],.core-updates .DialogButton.core-inert{opacity:.45}
.core-updates-plugins-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:28px;row-gap:2px}
.core-updates-plugin{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:36px;padding:4px 10px;font-size:15px;min-width:0}
.core-updates-plugin b{color:${CORE.white};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.core-updates-plugin-state{color:${CORE.hint};font-size:13px;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.core-updates .DialogButton.core-updates-plugin{min-width:0!important;width:100%!important;height:auto!important;display:flex!important;justify-content:space-between!important;padding:4px 10px!important;background:transparent!important}
.core-updates .DialogButton.core-updates-plugin .core-updates-plugin-state{color:${CORE.crimsonText}}
.core-updates-plugin-notes{display:flex;flex-direction:column;gap:8px;padding:0 0 10px}
.core-updates-plugin-notes .core-updates-notes-preview{max-height:6em}
`;

const gameRunningNow = () => {
  try { return Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) > 0; } catch { return false; }
};

// 3.4.18 (tour 3.4.17 V4: Updates & plugins listed every plugin twice, "Your plugins" here and "Installed plugins" under
// it): on that page the one plugin list is CorePluginsSection's (name, version and status, Open, Update, Remove), so this
// panel draws no plugin list there (`pluginList` false); a waiting plugin update's notes still show.
export function CoreUpdatesPanel({ locale, pluginList = true }: { locale: string; pluginList?: boolean }) {
  const text = coreUpdatesCopy(locale);
  const forkText = forkUpdatesCopy(locale);
  const [core, setCore] = React.useState<CoreUpdateView | undefined>(undefined);
  const [forks, setForks] = React.useState<ForkRow[]>([]);
  const [checking, setChecking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [line, setLine] = React.useState<{ text: string; problem: boolean; retry?: () => void } | undefined>(undefined);
  const [confirmBack, setConfirmBack] = React.useState(false);
  const [confirmBackData, setConfirmBackData] = React.useState(false);
  const safety = coreCheckCopy(locale);
  const [lostAgent, setLostAgent] = React.useState(false);
  const readCore = React.useCallback(async () => {
    try {
      const view = parseCoreUpdate(await call<[], unknown>("core_update_state"));
      if (view) { setCore(view); setLostAgent(false); }
      else setLostAgent(true);
      return view;
    } catch { setLostAgent(true); return undefined; }
  }, []);
  const readForks = React.useCallback(async (refresh = false) => {
    try { setForks(settleForks(parseForkRows(await call<[boolean], unknown>("core_plugin_updates", refresh)), readInstalledPlugins()).filter(row => row.state !== "not-installed")); } catch { /* Keep the rows. */ }
  }, []);
  React.useEffect(() => {
    let alive = true;
    void (async () => {
      const first = await readCore();
      if (alive && first && !first.known) { setChecking(true); try { setCore(parseCoreUpdate(await call<[boolean], unknown>("core_update_check", false)) ?? first); } finally { if (alive) setChecking(false); } }
    })();
    // 3.4.17 (tour 3.4.16 U6: The Collector 0.34.3 "Up to date" twenty minutes after 0.34.4 was published): the agent
    // answers from its cache at once, then the page asks GitHub again (the forced check: at most every two minutes per
    // plugin, an ETag so an unchanged answer costs nothing) and shows what it says.
    void readForks(false).then(() => { if (alive) void readForks(true); });
    return () => { alive = false; };
  }, [readCore, readForks]);
  // While the agent downloads or starts the setup, the page follows it every second. Once the setup has stopped the
  // agent, the page keeps saying Core restarts by itself (the plugin reloads when the new Core is up).
  React.useEffect(() => {
    if (!coreBusy(core) && !(lostAgent && core?.stage === "starting")) return;
    const timer = window.setInterval(() => void readCore(), 1000);
    return () => window.clearInterval(timer);
  }, [core?.stage, lostAgent, readCore]);

  const inGame = gameRunningNow() || core?.gameRunning === true;
  const checkAgain = async () => {
    setChecking(true); setLine(undefined);
    try {
      const view = parseCoreUpdate(await call<[boolean], unknown>("core_update_check", true));
      if (view) setCore(view); else setLine({ text: text.error_offline, problem: true });
      await readForks(true);
    } catch { setLine({ text: text.error_offline, problem: true }); }
    finally { setChecking(false); }
  };
  const installCore = async (): Promise<boolean> => {
    if (gameRunningNow()) { setLine({ text: text.error_gameRunning, problem: true }); return false; }
    let answer: any;
    try { answer = await call<[], unknown>("core_update_install"); } catch { answer = undefined; }
    if (answer?.ok !== true) {
      const error = typeof answer?.error === "string" ? answer.error : "offline";
      const status = coreStatus({ ...(core ?? parseCoreUpdate({ current: "0.0.0" })!), stage: "failed", error: error as any });
      setLine({ text: status ? fillCopy((text as any)[status.key] ?? text.error_unexpected, status.values) : text.error_unexpected, problem: true, retry: () => void installCore() });
      return false;
    }
    setLine(undefined);
    await readCore();
    return true;
  };
  const installFork = async (row: ForkRow): Promise<boolean> => {
    if (gameRunningNow()) { setLine({ text: text.error_gameRunning, problem: true }); return false; }
    setLine({ text: fill(forkText.updating, { name: row.name }), problem: false });
    const outcome = await installForkUpdate(row, {
      prepare: id => call<[string], unknown>("core_plugin_update_prepare", id),
      decky: (route, ...args) => {
        const router = (window as any).DeckyBackend;
        if (typeof router?.call !== "function") return Promise.reject(new Error("unavailable"));
        return router.call(route, ...args);
      },
      loaded: () => readInstalledPlugins().map(plugin => plugin.name),
      log: entry => console.info(entry),
    });
    setLine({ text: installResultLine(row, outcome, forkText), problem: !outcome.ok, ...(outcome.ok ? {} : { retry: () => void installFork(row) }) });
    return outcome.ok;
  };
  const installAll = async () => {
    setBusy(true);
    try {
      for (const step of installPlan(core, forks)) {
        if (gameRunningNow()) { setLine({ text: text.error_gameRunning, problem: true }); return; }
        const ok = step.kind === "fork" ? await installFork(step.row) : await installCore();
        if (!ok) return;
      }
      await readForks(false);
    } finally { setBusy(false); }
  };
  const goBack = async () => {
    if (!core?.previous) return;
    if (!confirmBack) { setConfirmBack(true); return; }
    setConfirmBack(false);
    let answer: any;
    try { answer = await call<[number], unknown>("core_update_rollback", 1); } catch { answer = undefined; }
    if (answer?.ok === true) setLine({ text: fillCopy(text.previousStarting, { version: core.previous }), problem: false });
    else {
      const reason = typeof answer?.reason === "string" ? answer.reason : "start-failed";
      const key = reason === "none" ? "error_none" : reason === "damaged" ? "error_damaged" : reason === "game-running" ? "error_gameRunning" : "error_startFailed";
      setLine({ text: (text as any)[key], problem: true, ...(key === "error_startFailed" ? { retry: () => void goBack() } : {}) });
    }
  };

  // Mark IV safety net: going back together with the settings saved while that Core was installed. Two presses; the agent
  // verifies the kept setup and the copy of the settings, then Core's own setup puts the settings back and runs the
  // previous Core (PlayhubSetup/DataRestore.cs).
  const goBackWithData = async () => {
    if (!core?.previous || !core.previousData) return;
    if (!confirmBackData) { setConfirmBackData(true); return; }
    setConfirmBackData(false);
    const date = backupDate(core.previousData.at, locale);
    let answer: any;
    try { answer = await call<[number, boolean], unknown>("core_update_rollback", 1, true); } catch { answer = undefined; }
    if (answer?.ok === true) setLine({ text: fillCheck(safety.backWithDataStarting, { version: core.previous, date }), problem: false });
    else {
      const reason = typeof answer?.reason === "string" ? answer.reason : "start-failed";
      const message = reason === "no-backup" ? safety.errorNoBackup : reason === "backup-damaged" ? safety.errorBackupDamaged : reason === "none" ? text.error_none
        : reason === "damaged" ? text.error_damaged : reason === "game-running" ? text.error_gameRunning : text.error_startFailed;
      setLine({ text: message, problem: true, ...(reason === "start-failed" ? { retry: () => void goBackWithData() } : {}) });
    }
  };
  const restoreLine = core?.dataRestore ? (core.dataRestore.ok && core.dataRestore.code !== "rollback-failed"
    ? fillCheck(safety.restoreDone, { date: backupDate(core.dataRestore.at, locale) }) : safety.restoreFailed) : undefined;

  const status = coreStatus(core);
  const statusText = status ? fillCopy((text as any)[status.key] ?? text.error_unexpected, status.values) : undefined;
  const pending = installPlan(core, forks);
  const working = busy || coreBusy(core);
  return <Focusable className="core-updates" flow-children="column" data-core-updates="true">
    <style>{css}</style>
    <section className="core-updates-card" data-core-updates-core="true">
      <h3><span>{text.core}</span><small>{core ? fillCopy(text.current, { version: core.current }) : ""}</small></h3>
      {upToDateFolded(core, checking, status) ? null : <div className="core-updates-line" role="status">
        {checking ? text.checking : !core ? text.notChecked : core.available && core.version ? fillCopy(text.available, { version: core.version })
          + (core.size > 0 ? ` · ${fillCopy(text.size, { size: Math.max(1, Math.round(core.size / 1048576)) })}` : "") : text.upToDate}
      </div>}
      {statusText ? <div className={`core-updates-line${status!.problem ? " problem" : ""}`} role="status">{statusText}</div> : null}
      {/* Mark IV form: the update screen's progress is Core's mark, its orbit filling with crimson (downloading); while
          the download is checked and the setup starts, a short crimson arc travels round the orbit instead. */}
      {coreBusy(core) ? <div className="core-updates-ring" data-core-updates-ring={core!.stage}>
        <OrbitProgress progress={core!.stage === "downloading" ? core!.progress : undefined} size={240} label={statusText ?? text.core} />
      </div> : null}
      {core?.available && core.blocked && !core.installable ? <div className="core-updates-line problem">{fillCopy((text as any)[`error_${core.blocked.replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase())}`] ?? text.error_unexpected, {})}</div> : null}
      {inGame && core?.available ? <div className="core-updates-line problem">{text.gameRunning}</div> : null}
      {core?.available && core.version ? <>
        <div className="core-updates-line"><b>{fillCopy(text.whatsNew, { version: core.version })}</b></div>
        <NotesBox text={core.notes || text.noNotes} title={fillCopy(text.whatsNew, { version: core.version })} readAll={text.readAll} />
      </> : null}
      <Focusable className="core-updates-actions" flow-children="row">
        {core?.available && core.version ? <DialogButton {...inertButtonProps(working || inGame || !core.installable, () => void installCore(), "core-primary")}>
          {fillCopy(text.installCore, { version: core.version })}</DialogButton> : null}
        {status?.retry && !working ? <DialogButton onClick={() => void installCore()}>{text.retry}</DialogButton> : null}
        <DialogButton {...inertButtonProps(checking || working, () => void checkAgain())}>{text.checkAgain}</DialogButton>
        {core?.previous ? <DialogButton {...inertButtonProps(working || inGame, () => void goBack())} onBlur={() => setConfirmBack(false)}>
          {fillCopy(text.previous, { version: core.previous })}</DialogButton> : null}
        {core?.previous && core.previousData ? <DialogButton {...inertButtonProps(working || inGame, () => void goBackWithData())} onBlur={() => setConfirmBackData(false)} data-core-updates-back-data="true">
          {fillCheck(safety.backWithData, { version: core.previous, date: backupDate(core.previousData.at, locale) })}</DialogButton> : null}
      </Focusable>
      {confirmBack && core?.previous ? <div className="core-updates-line" role="status">{fillCopy(text.previousConfirm, { version: core.previous })}</div> : null}
      {confirmBackData && core?.previous && core.previousData ? <div className="core-updates-line" role="status">{fillCheck(safety.backWithDataConfirm, { version: core.previous, date: backupDate(core.previousData.at, locale) })}</div> : null}
      {restoreLine ? <div className={`core-updates-line${core?.dataRestore?.ok ? "" : " problem"}`} role="status">{restoreLine}</div> : null}
    </section>
    {pluginList ? <section className="core-updates-card" data-core-updates-plugins="true">
      <h3><span>{text.plugins}</span></h3>
      <div className="core-updates-line">{text.pluginsLine}</div>
      {forks.length === 0 ? <div className="core-updates-line">{forkText.none}</div> : null}
      {/* 3.4.8 (queue 16, spec §5): a compact two-column list (name left, version and state right, muted), so Windows and
          drivers sit on screen without scrolling. A waiting update is its own cell's button. */}
      <Focusable className="core-updates-plugins-grid" flow-children="grid" data-core-updates-grid="true">
        {forks.map(row => row.state === "update" && row.latestVersion
          ? <DialogButton key={row.id} {...inertButtonProps(working || inGame, () => { setBusy(true); void installFork(row).finally(() => { setBusy(false); void readForks(false); }); }, "core-updates-plugin core-updates-plugin-update")}
              data-core-updates-plugin={row.id} aria-label={fill(forkText.update, { name: row.name, version: row.latestVersion })}>
              <b>{row.name}</b><span className="core-updates-plugin-state">{fill(forkText.available, { version: row.latestVersion })}</span></DialogButton>
          : <div key={row.id} className="core-updates-plugin" data-core-updates-plugin={row.id}><b>{row.name}</b><span className="core-updates-plugin-state">{forkStatusLine(row, forkText)}</span></div>)}
      </Focusable>
    </section> : null}
    {forks.some(row => row.state === "update" && row.latestVersion && row.notes) ? <section className="core-updates-card" data-core-updates-plugin-notes="true">
      {/* 3.4.5: "What's new" for a waiting plugin update, only when its release notes reached Core. */}
      {forks.filter(row => row.state === "update" && row.latestVersion && row.notes).map(row => <div key={`notes-${row.id}`} className="core-updates-plugin-notes" data-core-updates-notes={row.id}>
        <div className="core-updates-line"><b>{fillCopy(text.whatsNew, { version: `${row.name} ${row.latestVersion}` })}</b></div>
        <NotesBox text={row.notes!} title={fillCopy(text.whatsNew, { version: `${row.name} ${row.latestVersion}` })} readAll={text.readAll} />
      </div>)}
    </section> : null}
    {line ? <div className={`core-updates-line${line.problem ? " problem" : ""}`} role="status">{line.text}
      {line.retry && !working ? <> <DialogButton onClick={() => { const retry = line.retry; setLine(undefined); retry?.(); }}>{text.retry}</DialogButton></> : null}</div> : null}
    {pending.length > 1 ? <Focusable className="core-updates-actions" flow-children="row">
      <DialogButton {...inertButtonProps(working || inGame, () => void installAll(), "core-primary")}>{text.installAll}</DialogButton>
    </Focusable> : null}
  </Focusable>;
}
