import { DFL, SP_REACT as React, toaster } from "./decky";
import { call } from "./controlBackend";
import { logToAgent } from "./api";
import { CORE } from "./corePalette";
import { mainPath } from "./coreConfiguratorReturn";
import { homePage, setHomePage, type HomePage } from "./coreHomePages";
import { homeTabModel } from "./coreHomeTabs";
import { uiTourRunning, uiTourSteam } from "./CoreUiTourPanel";
import { CORE_QAM_TAB } from "./coreUiTour";
import { runCoreCheck, installCoreCheckScheduler, CHECK_STEPS, type CheckReport, type CheckTrigger, type CheckDeps } from "./coreCheck";
import { coreCheckCopy, fillCheck, problemLine, stepName, stepsLine } from "./coreCheckLocale";

// Eternal Core, Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check's Steam half (coreCheck.ts holds the
// logic). The scheduler runs it after every update at an idle moment; Core Dashboard > System > Advanced runs it on demand
// (CoreCheckRow). While it runs every button press and key stops it (and is swallowed, so a press meant for the screen
// the user expected never lands on the one the check put up). Only a failure raises a notification; pressing it opens
// the details.
const { ButtonItem, PanelSectionRow, Navigation, showModal, ModalRoot, Focusable, DialogButton } = DFL as any;

const SHORTCUT_TYPE = 1073741824;
const MANUAL_GRACE_MS = 1500;
let running = false;
let lastReport: CheckReport | undefined;
let lastFolder: string | undefined;
const listeners = new Set<() => void>();
const publish = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* Gone. */ } } };
export const coreCheckRunning = () => running;

// ---- Steam ----

const apps = () => (window as any).SteamClient?.Apps;
const overview = (appId: number) => { try { return (window as any).appStore?.GetAppOverviewByAppID?.(appId); } catch { return undefined; } };
const sleep = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
const runningApp = () => { try { return Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) || 0; } catch { return 0; } };
const unquote = (value: unknown) => String(value ?? "").trim().replace(/^"|"$/g, "");

function findShortcut(name: string, exe: string): number | undefined {
  const details = (window as any).appDetailsStore;
  for (const app of uiTourSteam.overviews().slice(0, 20000)) {
    if (app?.app_type !== SHORTCUT_TYPE || app?.display_name !== name) continue;
    const appid = Number(app.appid);
    let target: string | undefined;
    try { target = details?.GetAppDetails?.(appid)?.strShortcutExe; } catch { target = undefined; }
    if (target === undefined || unquote(target).toLowerCase() === exe.toLowerCase()) return appid;
  }
  return undefined;
}

async function addShortcut(info: { name: string; exe: string; startDir: string; launchOptions: string }): Promise<number | undefined> {
  const api = apps();
  if (typeof api?.AddShortcut !== "function") return undefined;
  const created = await Promise.resolve(api.AddShortcut(info.name, info.exe, info.startDir, info.launchOptions));
  if (!Number.isInteger(created) || created <= 0) return undefined;
  // Steam ignores most AddShortcut arguments until the overview exists; then each is set (coreHealth.ts does the same).
  for (let attempt = 0; attempt < 40 && !overview(created); attempt++) await sleep(250);
  const values: Record<string, string> = { SetShortcutName: info.name, SetShortcutExe: info.exe, SetShortcutStartDir: info.startDir, SetShortcutLaunchOptions: info.launchOptions };
  for (const [method, value] of Object.entries(values)) {
    if (typeof api[method] === "function") { await Promise.resolve(api[method](created, value)); await sleep(50); }
  }
  return created;
}

function launch(appId: number) {
  const item = overview(appId);
  const gameId = item?.m_gameid ?? item?.gameid;
  if (gameId === undefined) throw new Error("no game id");
  apps()?.RunGame?.(String(gameId), "", -1, 100);
}

function coreTab(): number {
  const own = uiTourSteam.ownQamTabs().core;
  return Number.isSafeInteger(own) ? own! : CORE_QAM_TAB;
}

// ---- Input: any trusted press stops the check ----

function watchInput(onInput: () => void, graceMs: number): () => void {
  const since = Date.now() + graceMs;
  const removers: Array<() => void> = [];
  const seen = new Set<Document>();
  const attach = (doc: Document) => {
    const stop = (event: Event) => {
      if (!(event as any).isTrusted || Date.now() < since) return;
      event.preventDefault(); event.stopPropagation();
      onInput();
    };
    doc.addEventListener("vgp_onbuttondown", stop, true);
    doc.addEventListener("keydown", stop, true);
    removers.push(() => { doc.removeEventListener("vgp_onbuttondown", stop, true); doc.removeEventListener("keydown", stop, true); });
  };
  const sweep = () => { for (const doc of uiTourSteam.lookupDocs()) if (!seen.has(doc)) { seen.add(doc); try { attach(doc); } catch { /* Closed. */ } } };
  sweep();
  // Quick Access is a window of its own that appears during the check.
  const timer = window.setInterval(sweep, 250);
  return () => { window.clearInterval(timer); for (const remove of removers) { try { remove(); } catch { /* Closed. */ } } };
}

// 3.4.13 polish: the check's lines go to the agent's log (agent.log) as well as Steam's console, which nobody reads.
function checkLog(line: string) {
  try { console.info(line); } catch { /* Quiet. */ }
  logToAgent(line);
}

// How long nobody has touched the controller or a key in Big Picture (counted all the time, never swallowed).
let lastInputAt = Date.now();
function installIdleWatch(): () => void {
  const seen = new Set<Document>();
  const removers: Array<() => void> = [];
  const note = (event: Event) => { if ((event as any).isTrusted) lastInputAt = Date.now(); };
  const sweep = () => {
    for (const doc of uiTourSteam.lookupDocs()) {
      if (seen.has(doc)) continue;
      seen.add(doc);
      try {
        doc.addEventListener("vgp_onbuttondown", note, true);
        doc.addEventListener("keydown", note, true);
        removers.push(() => { doc.removeEventListener("vgp_onbuttondown", note, true); doc.removeEventListener("keydown", note, true); });
      } catch { /* Closed. */ }
    }
  };
  sweep();
  const timer = window.setInterval(sweep, 5000);
  return () => { window.clearInterval(timer); for (const remove of removers) { try { remove(); } catch { /* Closed. */ } } };
}

// ---- The run ----

export async function startCoreCheck(locale: string, trigger: CheckTrigger): Promise<CheckReport | undefined> {
  const text = coreCheckCopy(locale);
  if (running || uiTourRunning()) return undefined;
  running = true;
  publish();
  let interrupted: string | undefined;
  const stopWatch = watchInput(() => { interrupted = interrupted ?? "input"; }, trigger === "manual" ? MANUAL_GRACE_MS : 0);
  try {
    if (trigger === "manual") toaster?.toast?.({ title: "Core", body: text.running });
    const deps: CheckDeps = {
      now: () => Date.now(),
      wait: ms => sleep(ms),
      trigger,
      agent: {
        conditions: () => call<[], any>("core_smoke_conditions"),
        shortcut: () => call<[], any>("core_smoke_shortcut"),
      },
      backend: {
        start: () => call<[], any>("core_check_start"),
        capture: (run, index, key) => call<any[], any>("core_check_capture", run, index, key),
        finish: async (run, report) => { const answer = await call<any[], any>("core_check_finish", run, report, trigger); if (typeof answer?.folder === "string") lastFolder = answer.folder; return answer; },
      },
      steam: {
        route: () => mainPath(window),
        navigate: route => Navigation.Navigate(route),
        homePage: () => homePage(),
        setHomePage: page => setHomePage(page as HomePage),
        closeMenus: () => { try { Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ } },
        sideMenu: () => Number(uiTourSteam.menuStore()?.GetOpenSideMenu?.() ?? 0),
        qamTab: () => { const tab = uiTourSteam.menuStore()?.GetQuickAccessTab?.(); return Number.isFinite(Number(tab)) ? Number(tab) : undefined; },
        openQam: tab => { const store = uiTourSteam.menuStore(); if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(tab); else Navigation.OpenQuickAccessMenu(tab); },
        coreTab,
        runningApp,
        findShortcut,
        addShortcut,
        removeShortcut: appId => { apps()?.RemoveShortcut?.(appId); },
        shortcutExists: appId => !!overview(appId),
        launch,
      },
      dom: {
        docs: uiTourSteam.docs,
        homeDrawn: () => !!uiTourSteam.homeTabRow() || !!homeTabModel(),
        qamPageIs: id => uiTourSteam.qamPageIs(id),
        coreTabDrawn: () => uiTourSteam.qamPageIs(coreTab()) === true,
      },
      interrupted: () => interrupted,
      log: checkLog,
    };
    const report = await runCoreCheck(deps);
    lastReport = report;
    if (trigger === "manual") {
      if (report.interrupted) toaster?.toast?.({ title: "Core", body: text.stopped });
      else if (report.ok) toaster?.toast?.({ title: "Core", body: text.passed });
      else if (!report.error) notifyProblems(report, locale);
    }
    return report;
  } catch (error) {
    console.warn("[Core check] failed", error);
    return undefined;
  } finally {
    stopWatch();
    running = false;
    publish();
  }
}

function notifyProblems(report: CheckReport, locale: string) {
  const count = report.failed.length;
  // The time in the title: Core's toast filter drops the same title and body within six hours.
  toaster?.toast?.({ title: `Core · ${new Date().toTimeString().slice(0, 5)}`, body: problemLine(count, locale), onClick: () => showCheckDetails(report, locale) });
}

// After every update (and the first start of a Core that has the check), at an idle moment (coreCheck.ts).
export function installCoreCheck(getLocale: () => string): () => void {
  const stopIdle = installIdleWatch();
  const stopScheduler = installCoreCheckScheduler({
    state: () => call<[], any>("core_safety_state"),
    conditions: () => call<[], any>("core_smoke_conditions"),
    facts: () => {
      let visible = true;
      try { const doc = uiTourSteam.docs()[0]; visible = !doc?.hidden; } catch { visible = true; }
      return { runningApp: runningApp(), controllerIdleSeconds: (Date.now() - lastInputAt) / 1000, visible, busy: running || uiTourRunning() };
    },
    run: () => startCoreCheck(getLocale(), "update"),
    notify: report => notifyProblems(report, getLocale()),
    now: () => Date.now(),
    schedule: (callback, ms) => window.setTimeout(callback, ms),
    cancel: timer => window.clearTimeout(timer as number),
    log: checkLog,
  });
  return () => { stopScheduler(); stopIdle(); };
}

// ---- The details ----

const detailsCss = `
.core-check{display:flex;flex-direction:column;gap:12px;padding:28px 32px;color:${CORE.steel};min-width:0}
.core-check h1{margin:0;font-size:26px;font-weight:650;color:${CORE.white}}
.core-check-row{display:flex;justify-content:space-between;gap:16px;padding:8px 12px;border-radius:8px;background:${CORE.gunmetal};font-size:16px}
.core-check-row b{color:${CORE.white};font-weight:600}
.core-check-row .bad{color:${CORE.crimsonText}}
.core-check-why{font-size:13px;color:${CORE.hint}}
.core-check-sub{font-size:13px;color:${CORE.hint};word-break:break-all}
`;

function CheckDetails({ report, locale, close, closeModal }: { report: CheckReport; locale: string; close?: () => void; closeModal?: () => void }) {
  const text = coreCheckCopy(locale);
  const done = () => { if (closeModal) closeModal(); else close?.(); };
  return (
    <ModalRoot closeModal={done} onCancel={done} style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", padding: 0, background: CORE.black, borderRadius: 10 }}>
      <style>{detailsCss}</style>
      <div className="core-check">
        <h1>{report.ok ? text.passed : report.failed.length ? problemLine(report.failed.length, locale) : text.title}</h1>
        <Focusable flow-children="column" onCancelButton={done}>
          {CHECK_STEPS.map(key => {
            const step = report.steps.find(item => item.key === key);
            return <Focusable key={key} className="core-check-row" onActivate={() => undefined} noFocusRing={true}>
              <span><b>{stepName(key, locale)}</b>{step && !step.ok && step.reason ? <div className="core-check-why">{step.reason}</div> : null}</span>
              <span className={step && !step.ok ? "bad" : ""}>{!step ? text.notRun : step.ok ? text.ok : text.failed}</span>
            </Focusable>;
          })}
        </Focusable>
        {lastFolder ? <div className="core-check-sub">{fillCheck(text.screenshots, { folder: lastFolder })}</div> : null}
        <Focusable flow-children="column" onCancelButton={done}><DialogButton onClick={done}>{text.close}</DialogButton></Focusable>
      </div>
    </ModalRoot>
  );
}

export function showCheckDetails(report: CheckReport, locale: string) {
  if (typeof showModal !== "function" || !ModalRoot) return;
  try {
    let handle: any;
    const close = () => { try { handle?.Close?.(); } catch { /* Already closed. */ } };
    handle = showModal(<CheckDetails report={report} locale={locale} close={close} />);
  } catch (error) { console.warn("[Core check] details not shown", error); }
}

// ---- Core Dashboard > System > Advanced ----

type SafetyCheck = { version?: string; ok?: boolean; failed?: string[] } | null | undefined;

export function CoreCheckRow({ locale }: { locale: string }) {
  const text = coreCheckCopy(locale);
  const [, setTick] = React.useState(0);
  const [check, setCheck] = React.useState<SafetyCheck>(undefined);
  const [current, setCurrent] = React.useState<string>("");
  const read = React.useCallback(async () => {
    const state = await call<[], any>("core_safety_state").catch(() => undefined);
    if (state && typeof state === "object") { setCheck(state.check ?? null); setCurrent(typeof state.current === "string" ? state.current : ""); }
  }, []);
  React.useEffect(() => {
    void read();
    const listener = () => { setTick(n => n + 1); if (!running) void read(); };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [read]);
  const line = !check || check.version !== current ? text.never
    : check.ok ? fillCheck(text.lastPassed, { version: check.version ?? "" })
    : fillCheck(text.lastFailed, { version: check.version ?? "", steps: stepsLine(check.failed ?? [], locale) });
  return (
    <>
      <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" description={`${text.runHint} ${line}`} disabled={running}
          onClick={() => void startCoreCheck(locale, "manual")}>{running ? text.running : text.run}</ButtonItem>
      </PanelSectionRow>
      {lastReport && !lastReport.interrupted ? <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" onClick={() => showCheckDetails(lastReport!, locale)}>{text.details}</ButtonItem>
      </PanelSectionRow> : null}
    </>
  );
}
