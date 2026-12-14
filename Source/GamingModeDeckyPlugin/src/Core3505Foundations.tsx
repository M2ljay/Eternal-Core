import { DFL, SP_REACT as React, toaster } from "./decky";
import { call } from "./controlBackend";
import { logToAgent } from "./api";
import { mainPath } from "./coreConfiguratorReturn";
import { homeTabModel } from "./coreHomeTabs";
import { uiTourRunning, uiTourSteam } from "./CoreUiTourPanel";
import { coreCheckRunning } from "./CoreCheckPanel";
import { CORE_QAM_TAB, restoreRoute } from "./coreUiTour";
import { CORE_UI_ATTRIBUTE, CORE_UI_STYLE_ID } from "./coreUiStyles";
import { coreUiSetting } from "./coreUiSetting";
import { BOOT_CUE_KEY } from "./core3502M1";
import { readInstalledPlugins } from "./pluginStoreDecky";
import { KitHint, KitPage, KitRow, KitSection, KitToggle } from "./eternalKit";
import { formatBytes } from "./coreBackupModel";
import { FIRST_LOOK_MS, IDLE_SECONDS, failedSummary, runUpdateSmoke, smokeBuild, smokeToast, SMOKE_STEPS, type SmokeReport } from "./core3505Smoke";
import { LAB_FIRST_LOOK_MS, LAB_LOOK_EVERY_MS, changeCount, keyNames, labOwed, labRecordAfter, labSnapshot, labSteam, labWaitReason, type LabRecord } from "./core3505SteamLab";
import { fillFoundations, foundationsCopy, type FoundationsCopy } from "./core3505Locale";

// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the Steam half of the
// update check (core3505Smoke.ts), the Steam beta check (core3505SteamLab.ts), the switch for smaller updates
// (Settings > Core > Updates), and the test restore (Settings > Core > Backup). Every row is drawn with Eternal's kit
// (Option B: rows on the starfield, the #4B545D plate and the crimson bar on focus). Core never changes Steam's beta
// setting: the Steam beta check reads Steam's version and branch, nothing more.
const { Navigation, showModal, ConfirmModal, ModalRoot } = DFL as any;
// coreUi.ts publishes its resolved class maps under this symbol (CORE_UI_CLASS_MAPS_KEY); read without importing coreUi.
const CLASS_MAPS_KEY = Symbol.for("core.ui.classMaps");
const sleep = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
const runningApp = () => { try { return Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) || 0; } catch { return 0; } };
const log = (line: string) => { try { console.info(line); } catch { /* Quiet. */ } logToAgent(line); };
const coreTab = (): number => { const own = uiTourSteam.ownQamTabs().core; return Number.isSafeInteger(own) ? own! : CORE_QAM_TAB; };
const sideMenu = () => Number(uiTourSteam.menuStore()?.GetOpenSideMenu?.() ?? 0);
const qamTab = () => { const tab = uiTourSteam.menuStore()?.GetQuickAccessTab?.(); return Number.isFinite(Number(tab)) ? Number(tab) : undefined; };
const openQam = (tab: number) => { const store = uiTourSteam.menuStore(); if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(tab); else Navigation?.OpenQuickAccessMenu?.(tab); };
const closeMenus = () => { try { Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ } };
const mainDoc = (): Document | undefined => { try { return uiTourSteam.docs()[0]; } catch { return undefined; } };
const classMaps = () => { try { return (window as any)[CLASS_MAPS_KEY]?.() ?? undefined; } catch { return undefined; } };

// ---- Input: who is at the controller ----

let lastInputAt = Date.now();
let pressedSince = 0;
function installInputWatch(): () => void {
  const seen = new Set<Document>();
  const removers: Array<() => void> = [];
  const note = (event: Event) => { if ((event as any).isTrusted) { lastInputAt = Date.now(); pressedSince++; } };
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
  const timer = window.setInterval(sweep, 2000);
  return () => { window.clearInterval(timer); for (const remove of removers) { try { remove(); } catch { /* Closed. */ } } };
}

// ---- 1. The update check ----

let smokeRunning = false;
export const updateCheckRunning = () => smokeRunning;

export async function runUpdateCheckNow(locale: string, force = false): Promise<SmokeReport | undefined> {
  if (smokeRunning || uiTourRunning() || coreCheckRunning()) return undefined;
  smokeRunning = true;
  try {
    const [conditions, facts] = await Promise.all([call<[], any>("core_smoke_conditions").catch(() => undefined), call<[], any>("core_update_check_facts").catch(() => undefined)]);
    const build = smokeBuild(conditions, facts);
    if (!build) { log("[Core update check] not run: the agent gave no version"); return undefined; }
    const due = await call<[string, string], any>("core_update_check_due", build.version, build.plugin).catch(() => undefined);
    if (!force && due?.due !== true) return undefined;
    const pressedAt = pressedSince;
    log(`[Core update check] checking Core ${build.version} (plugin ${build.plugin}${due?.from ? `, from ${due.from}` : ""})`);
    const { report } = await runUpdateSmoke({
      now: () => Date.now(),
      wait: sleep,
      agent: {
        conditions: async () => conditions,
        facts: async () => facts,
        health: () => call<[], any>("core_health"),
      },
      steam: { route: () => mainPath(window), runningApp, sideMenu, qamTab, openQam, closeMenus, coreTab },
      dom: {
        coreUiMarked: () => !coreUiSetting.get() ? undefined : mainDoc()?.documentElement?.getAttribute(CORE_UI_ATTRIBUTE) === "1",
        homeDrawn: () => !!uiTourSteam.homeTabRow() || !!homeTabModel(),
        qamDrawn: tab => uiTourSteam.qamPageIs(tab) !== false,
      },
      controllerIdleSeconds: () => (Date.now() - lastInputAt) / 1000,
      bootCue: () => { try { return (globalThis as any)[BOOT_CUE_KEY]; } catch { return undefined; } },
      installedPlugins: () => readInstalledPlugins().map(plugin => plugin.name),
      ownPluginNames: ["Playhub", "Core", "gaming-mode"],
      interrupted: () => pressedSince !== pressedAt,
    }, { version: build.version, plugin: build.plugin, from: typeof due?.from === "string" ? due.from : null });
    await call<[SmokeReport], any>("core_update_check_save", report).catch(() => undefined);
    log(`[Core update check] ${report.ok ? "passed" : "failed"} in ${report.ms} ms (${report.steps.map(step => `${step.key} ${step.status}`).join(", ")})`);
    notifySmoke(report, locale);
    return report;
  } catch (error) {
    log(`[Core update check] stopped: ${String((error as any)?.message ?? error).slice(0, 120)}`);
    return undefined;
  } finally { smokeRunning = false; }
}

function notifySmoke(report: SmokeReport, locale: string) {
  const kind = smokeToast(report);
  if (kind === "none") return;
  const words = foundationsCopy(locale);
  const what = failedSummary(report, key => words.steps[key]);
  // The time in the title: Core's toast filter drops the same title and body within six hours.
  toaster?.toast?.({ title: `Core · ${new Date().toTimeString().slice(0, 5)}`, body: fillFoundations(kind === "undo" ? words.problemUndo : words.problemDetails, { version: report.version, what }),
    onClick: () => { if (kind === "undo") askUndo(report, locale); else showSmokeDetails(report, locale); } });
}

export function askUndo(report: Pick<SmokeReport, "kind" | "from">, locale: string, done?: (line: string) => void) {
  const words = foundationsCopy(locale);
  if (typeof showModal !== "function" || !ConfirmModal) return;
  const component = report.kind === "component";
  showModal(<ConfirmModal strTitle={words.undoTitle} strOKButtonText={words.undo} strCancelButtonText={words.cancel}
    onOK={() => {
      const request = component ? call<[number], any>("core_component_rollback", 1) : call<[number], any>("core_update_rollback", 1);
      void request.then(answer => {
        const version = typeof answer?.version === "string" ? answer.version : report.from ?? "";
        const line = answer?.ok === true ? (component ? words.undoPlugin : fillFoundations(words.undoStarted, { version })) : words.undoFailed;
        log(`[Core update check] Undo ${component ? "of the small update" : "of the update"}: ${answer?.ok === true ? "started" : String(answer?.error ?? answer?.reason ?? "failed").slice(0, 40)}`);
        if (done) done(line); else toaster?.toast?.({ title: "Core", body: line });
      }).catch(() => { if (done) done(words.undoFailed); else toaster?.toast?.({ title: "Core", body: words.undoFailed }); });
    }}>
    {component ? words.undoBodyPlugin : fillFoundations(words.undoBody, { version: report.from ?? "" })}
  </ConfirmModal>);
}

function SmokeDetails({ report, locale, closeModal }: { report: SmokeReport; locale: string; closeModal?: () => void }) {
  const words = foundationsCopy(locale);
  const done = () => closeModal?.();
  return <ModalRoot closeModal={done} onCancel={done}>
    <KitPage>
      <KitSection title={words.checkTitle} />
      {SMOKE_STEPS.map(key => {
        const step = report.steps.find(item => item.key === key);
        const value = !step ? words.skipped : step.status === "ok" ? words.ok : step.status === "failed" ? words.failed : step.status === "warning" ? words.note : words.skipped;
        return <KitRow key={key} testId={"smoke-" + key} label={words.steps[key]} description={step?.status !== "ok" ? step?.reason : undefined} value={value} />;
      })}
      {report.undoOffered ? <KitRow testId="smoke-undo" label={words.undo} onActivate={() => { done(); askUndo(report, locale); }} /> : null}
      <KitRow testId="smoke-close" label={words.close} onActivate={done} />
    </KitPage>
  </ModalRoot>;
}

export function showSmokeDetails(report: SmokeReport, locale: string) {
  if (typeof showModal !== "function" || !ModalRoot) return;
  try { showModal(<SmokeDetails report={report} locale={locale} />); } catch { /* Health's row still says it. */ }
}

// Once, FIRST_LOOK_MS after Core's plugin starts (after the update return has gone to Home), if this build owes it.
export function installUpdateCheck(getLocale: () => string): () => void {
  const stopInput = installInputWatch();
  let alive = true;
  const timer = window.setTimeout(() => {
    if (!alive) return;
    // Busy with a tour or the Core check: look again once, a minute later.
    if (uiTourRunning() || coreCheckRunning()) { window.setTimeout(() => { if (alive) void runUpdateCheckNow(getLocale()); }, 60_000); return; }
    void runUpdateCheckNow(getLocale());
  }, FIRST_LOOK_MS);
  return () => { alive = false; window.clearTimeout(timer); stopInput(); };
}
export const UPDATE_CHECK_IDLE_SECONDS = IDLE_SECONDS;

// ---- 2. The Steam beta check ----

let labRunning = false;
const labListeners = new Set<() => void>();
const labPublish = () => { for (const listener of [...labListeners]) { try { listener(); } catch { /* Gone. */ } } };

async function steamNow() {
  const channel = await call<[], any>("core_steam_channel").catch(() => undefined);
  let info: any;
  try { info = await (window as any).SteamClient?.System?.GetSystemInfo?.(); } catch { info = undefined; }
  return labSteam(channel, info);
}

// One run of the quick subset. Answers what was saved, or undefined when it did not run (busy, interrupted).
export async function runSteamLab(locale: string, manual: boolean, accept = false): Promise<LabRecord | undefined> {
  if (labRunning || smokeRunning || uiTourRunning() || coreCheckRunning()) return undefined;
  if (!coreUiSetting.get()) return undefined;
  labRunning = true; labPublish();
  const pressedAt = pressedSince;
  const startRoute = mainPath(window);
  try {
    const steam = await steamNow();
    const state = await call<[], any>("core_steam_lab_state").catch(() => undefined);
    const record: LabRecord | null = state?.lab ?? null;
    if (!steam || (!manual && !labOwed(record, steam))) return undefined;
    const interrupted = () => pressedSince !== pressedAt && !manual;
    const until = async (test: () => boolean, ms: number) => { const began = Date.now(); while (!test() && Date.now() - began < ms && !interrupted()) await sleep(150); return (() => { try { return test(); } catch { return false; } })(); };
    const checks: Record<string, boolean> = {}, routes: Record<string, boolean> = {};
    const doc = mainDoc();
    const styles = (() => { try { return Array.from(doc?.head?.querySelectorAll?.("style,link[rel~='stylesheet']") ?? []) as any[]; } catch { return []; } })();
    const at = styles.findIndex(style => style?.id === CORE_UI_STYLE_ID);
    checks["core-style"] = at >= 0;
    checks["core-style-last"] = at >= 0 && at === styles.length - 1;
    if (runningApp() === 0) {
      closeMenus();
      try { Navigation?.Navigate?.("/library/home"); } catch { /* Checked below. */ }
      routes["/library/home"] = await until(() => /^\/library\/home/.test(mainPath(window)), 4000);
      checks.home = routes["/library/home"] && await until(() => !!uiTourSteam.homeTabRow() || !!homeTabModel(), 4000);
      const tab = coreTab();
      openQam(tab);
      checks["quick-access"] = await until(() => sideMenu() !== 0 && qamTab() === tab && uiTourSteam.qamPageIs(tab) !== false, 3000);
      closeMenus();
      await until(() => sideMenu() === 0, 2000);
      if (startRoute && mainPath(window) !== startRoute && !interrupted()) { try { Navigation?.Navigate?.(restoreRoute(startRoute)); } catch { /* Stay. */ } }
    }
    if (interrupted()) { log("[Steam beta check] interrupted by a button press; trying again later"); return undefined; }
    const maps = classMaps();
    const snapshot = labSnapshot(maps, checks, routes);
    const next = labRecordAfter(record, steam, snapshot, new Date().toISOString(), accept);
    await call<[LabRecord, Record<string, string[]>], any>("core_steam_lab_save", next, keyNames(maps)).catch(() => undefined);
    const changed = changeCount(next.last!.changes);
    log(`[Steam beta check] Steam ${steam.steamVersion} (${steam.branch}): ${changed ? `${changed} changes against ${next.last!.baseline ?? "the last good run"}` : "nothing Core relies on changed"}`);
    if (changed && !manual) {
      const words = foundationsCopy(locale);
      toaster?.toast?.({ title: `Core · ${new Date().toTimeString().slice(0, 5)}`, body: fillFoundations(words.labToast, { version: steam.steamVersion ?? "?", n: changed }) });
    }
    return next;
  } catch (error) {
    log(`[Steam beta check] stopped: ${String((error as any)?.message ?? error).slice(0, 120)}`);
    return undefined;
  } finally { labRunning = false; labPublish(); }
}

// After every Steam client update (its version or branch changed), at an idle moment with no game.
export function installSteamLab(getLocale: () => string): () => void {
  let alive = true, timer = 0;
  const next = (ms: number) => { if (alive) timer = window.setTimeout(look, ms); };
  async function look() {
    if (!alive) return;
    try {
      const conditions = await call<[], any>("core_smoke_conditions").catch(() => undefined);
      const why = labWaitReason({ gameRunning: runningApp() !== 0 || conditions?.gameRunning === true, visible: !mainDoc()?.hidden, busy: labRunning || smokeRunning || uiTourRunning() || coreCheckRunning(),
        controllerIdleSeconds: (Date.now() - lastInputAt) / 1000, inputIdleSeconds: conditions?.inputIdleSeconds });
      if (!why) await runSteamLab(getLocale(), false);
    } catch { /* Next look. */ }
    next(LAB_LOOK_EVERY_MS);
  }
  next(LAB_FIRST_LOOK_MS);
  return () => { alive = false; window.clearTimeout(timer); };
}

// Settings > Core > Health > Advanced: the Steam beta check's row.
export function SteamLabRow({ locale }: { locale: string }) {
  const words = foundationsCopy(locale);
  const [lab, setLab] = React.useState<LabRecord | null | undefined>(undefined);
  const [note, setNote] = React.useState("");
  const [, setTick] = React.useState(0);
  const read = React.useCallback(() => call<[], any>("core_steam_lab_state").then(answer => setLab(answer?.lab ?? null)).catch(() => setLab(null)), []);
  React.useEffect(() => {
    void read();
    const listener = () => { setTick(n => n + 1); if (!labRunning) void read(); };
    labListeners.add(listener);
    return () => { labListeners.delete(listener); };
  }, [read]);
  const last = lab?.last;
  const changed = last ? changeCount(last.changes) : 0;
  const branch = (value: string) => value === "stable" ? words.stable : value === "beta" ? words.beta : value;
  const lines: string[] = [];
  if (last && changed) {
    const list = (items: string[]) => items.length > 4 ? `${items.slice(0, 4).join(", ")} +${items.length - 4}` : items.join(", ");
    if (last.changes.maps.length) lines.push(fillFoundations(words.labMaps, { list: list(last.changes.maps) }));
    if (last.changes.keys.length) lines.push(fillFoundations(words.labKeys, { list: list(last.changes.keys) }));
    if (last.changes.targets.length) lines.push(fillFoundations(words.labTargets, { list: list(last.changes.targets) }));
    if (last.changes.checks.length) lines.push(fillFoundations(words.labChecks, { list: list(last.changes.checks) }));
    if (last.changes.routes.length) lines.push(fillFoundations(words.labRoutes, { list: list(last.changes.routes) }));
  }
  const run = (accept: boolean) => {
    setNote("");
    void runSteamLab(locale, true, accept).then(record => { if (!record) setNote(words.labBusy); else if (accept) setNote(words.labAccepted); void read(); });
  };
  return <KitPage>
    <KitSection title={words.labTitle} />
    <KitRow testId="steam-lab" label={last ? fillFoundations(words.labOn, { version: last.steamVersion ?? "?", branch: branch(last.branch) }) : words.labNever}
      description={last ? (changed ? fillFoundations(words.labChanged, { n: changed }) : words.labSame) : undefined}
      value={labRunning ? words.labRunning : words.labCheckNow} disabled={labRunning} onActivate={() => run(false)} />
    {lines.map(line => <KitHint key={line} tone="attention">{line}</KitHint>)}
    {changed ? <KitRow testId="steam-lab-accept" label={words.labAccept} disabled={labRunning} onActivate={() => run(true)} /> : null}
    {note ? <KitHint>{note}</KitHint> : null}
    <KitHint>{words.labHint}</KitHint>
  </KitPage>;
}

// ---- 3. Smaller updates (Settings > Core > Updates) ----

type ComponentState = { enabled?: boolean; installed?: string; available?: string | null; blocked?: string | null; stage?: string; error?: string | null; previous?: boolean; gameRunning?: boolean };

export function SmallUpdatesRows({ locale }: { locale: string }) {
  const words = foundationsCopy(locale);
  const [state, setState] = React.useState<ComponentState | undefined>(undefined);
  const [note, setNote] = React.useState("");
  const read = React.useCallback(() => call<[boolean], ComponentState>("core_component_state", false).then(answer => setState(answer && typeof answer === "object" ? answer : undefined)).catch(() => setState(undefined)), []);
  React.useEffect(() => {
    let alive = true;
    void read();
    const timer = window.setInterval(() => { if (alive) void read(); }, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [read]);
  const working = state?.stage === "downloading" || state?.stage === "verifying" || state?.stage === "installing" || state?.stage === "checking";
  const toggle = (on: boolean) => { setNote(""); void call<[boolean], any>("core_component_settings", on).then(() => read()).catch(() => setNote(words.smallFailed)); };
  const install = () => { setNote(""); void call<[], any>("core_component_install").then(answer => { if (answer?.ok !== true) setNote(words.smallFailed); void read(); }).catch(() => setNote(words.smallFailed)); };
  const ready = state?.enabled === true && typeof state.available === "string" && !state.blocked;
  const status = state?.stage === "failed" ? words.smallFailed : state?.stage === "done" ? words.smallDone : working && state?.available ? fillFoundations(words.smallInstalling, { version: state.available }) : "";
  return <KitPage>
    <KitToggle testId="small-updates" label={words.smallTitle} description={words.smallHint} checked={state?.enabled === true} disabled={!state || working} onChange={toggle} />
    {state && state.enabled !== true ? <KitHint>{words.smallTv}</KitHint> : null}
    {ready ? <KitRow testId="small-install" label={fillFoundations(words.smallReady, { version: state!.available! })} value={words.smallInstall} disabled={working || state?.gameRunning === true} onActivate={install} /> : null}
    {state?.previous ? <KitRow testId="small-undo" label={words.smallUndo} disabled={working || state?.gameRunning === true}
      onActivate={() => askUndo({ kind: "component", from: null }, locale, line => { setNote(line); void read(); })} /> : null}
    {status || note ? <KitHint tone={state?.stage === "failed" || note ? "attention" : undefined}>{note || status}</KitHint> : null}
  </KitPage>;
}

// ---- 4. The test restore (Settings > Core > Backup) ----

type TestState = { stage?: string; progress?: number; result?: { ok?: boolean; code?: string; files?: number; cleaned?: number; parsed?: number; bytes?: number } | null };

export function testRestoreLine(state: TestState | undefined, words: FoundationsCopy, locale: string): { text: string; problem: boolean } {
  if (!state) return { text: words.testHint, problem: false };
  if (state.stage === "verifying" || state.stage === "test-restoring") return { text: fillFoundations(words.testRunning, { pct: Math.round(Math.max(0, Math.min(1, Number(state.progress) || 0)) * 100) }), problem: false };
  const result = state.result;
  if (!result) return { text: words.testHint, problem: false };
  if (result.ok) return { text: fillFoundations(words.testOk, { files: Number(result.files) || 0, size: formatBytes(Number(result.bytes) || 0, locale), cleaned: Number(result.parsed) || 0 }), problem: false };
  const code = String(result.code ?? "");
  const text = code === "damaged" ? words.testDamaged : code === "parse-failed" ? words.testParse : code === "no-room" ? words.testNoRoom
    : code === "no-backup" || code === "unknown-backup" ? words.testNone : code === "game-running" ? words.testGame : code === "busy" ? words.testBusy : words.testFailed;
  return { text, problem: true };
}

export function TestRestoreRow({ locale, disabled }: { locale: string; disabled?: boolean }) {
  const words = foundationsCopy(locale);
  const [state, setState] = React.useState<TestState | undefined>(undefined);
  const stateRef = React.useRef<TestState | undefined>(undefined);
  stateRef.current = state;
  const read = React.useCallback(() => call<[], TestState>("core_backup_test_restore_state").then(answer => setState(answer && typeof answer === "object" ? answer : undefined)).catch(() => setState(undefined)), []);
  React.useEffect(() => {
    let alive = true, timer = 0;
    const tick = () => { if (!alive) return; void read().finally(() => { if (alive) timer = window.setTimeout(tick, /verifying|test-restoring/.test(String(stateRef.current?.stage)) ? 1500 : 15000); }); };
    tick();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [read]);
  const running = /verifying|test-restoring/.test(String(state?.stage));
  const start = () => {
    void call<[string], any>("core_backup_test_restore", "").then(answer => {
      if (answer?.ok !== true) setState({ stage: "failed", result: { ok: false, code: String(answer?.error ?? "unexpected") } });
      else void read();
    }).catch(() => setState({ stage: "failed", result: { ok: false, code: "unexpected" } }));
  };
  const line = testRestoreLine(state, words, locale);
  return <>
    <KitRow testId="test-restore" label={words.testTitle} description={line.text} disabled={disabled || running} onActivate={start} />
    {line.problem ? <KitHint tone="attention">{line.text}</KitHint> : null}
  </>;
}
