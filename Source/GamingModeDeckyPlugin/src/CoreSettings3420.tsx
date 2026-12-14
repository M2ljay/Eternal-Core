import { DFL, SP_REACT as React } from "./decky";
import { FiRefreshCw } from "react-icons/fi";
import { TbRestore } from "react-icons/tb";
import { CORE, coreFocus } from "./corePalette";
import { dashboardPanes, hubCopy, takeHealthSubPage } from "./dashboardSections";
import { dash348Copy } from "./core348DashLocale";
import { foldCredit } from "./coreFoldLocale";
import { call as backendCall } from "./controlBackend";
import { healthSummary } from "./healthReport";
import { CoreTaskManager } from "./CoreTaskManager";
import { CoreUpdatesPanel } from "./CoreUpdatesPanel";
// 3.5.5 (docs/eternal/CORE-UI.md "3.5.5 foundations"): the Steam beta check (Health > Advanced) and small updates (Updates).
import { SmallUpdatesRows, SteamLabRow } from "./Core3505Foundations";
import { WindowsUpdatesSection } from "./WindowsUpdatesSection";
import { CorePluginsSection } from "./CorePluginsSection";
import { UiTourRow } from "./CoreUiTourPanel";
import { CoreCheckRow } from "./CoreCheckPanel";
import { getOnboardingExtraCopy } from "./onboardingLocale";
import { replayPlayhubOnboarding } from "./onboardingIntegration";
import { core3420Copy, fill3420 } from "./core3420Locale";
// 3.4.22 (Z13): "1 needs attention", the plural form per count in each language.
import { attentionText } from "./coreAttentionPlural";
import { API_BASE } from "./api";
import { KitPage, KitToggle } from "./eternalKit";
import { bootDescription, livingCopy, parseBoot, type BootState } from "./core3503Living";
// 3.4.23 (AC6): Health's sub-pages.
import { core3423Copy } from "./core3423Locale";
import { healthStrip, type StripCell } from "./coreHealthStrip";
import { healthLines } from "./healthReport";
import { readUsage } from "./api";
import { temperature } from "./dashboardTasks";
import { RecentErrors3505 } from "./CoreErrors3505";

// Eternal Core 3.4.20 (QUEUE-3.4.15 X1, Gemini's Settings restructure; X18, Vonn's decisions): the pages of Steam
// Settings > Core that the restructure makes or reshapes, drawn by coreSettingsMerge.tsx.
// - Streaming (new): its header with the live state, Stream mode and Apollo (StreamSection, the settings pane
//   "streaming"), sleep after streaming.
// - Plugins (own page again): its header and every plugin, the store and their settings (CorePluginsSection).
// - Health (gains Task manager): its header with "All good" or what needs attention, the status, Task manager, then the
//   old System page's tools (Restart plugins, replay the introduction, Advanced, the UI Tour, the Core check).
// - Steam's System page (X18): Core's card with Core's updates and rollback, your plugins' waiting notes, Windows and the
//   drivers, Steam's own updates as Core holds them, and About. The Updates page and the Power menu carry no update row.
// - Power gains Startup mode (StartupModeControl, a two-column segmented control) above Sleep & TV power.
// Nothing that existed is gone: every part is the same component the retired pages drew.
const { Focusable, DialogButton, showModal, ConfirmModal } = DFL as any;
const { useEffect, useState } = React;

export const STATUS_DOT = { ok: "#34D399", attention: "#F59E0B", idle: "#6E7782" } as const;
export const HAIRLINE = "rgba(255,255,255,.07)";

export const css3420 = `
.core-page-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 6px;padding:0 0 10px;border-bottom:1px solid ${HAIRLINE}}
.core-page-head h2{margin:0;font-size:20px;font-weight:700;color:${CORE.white};letter-spacing:0}
.core-page-head-state{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:${CORE.hint}}
.core-page-head-state::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--core-dot,${STATUS_DOT.idle})}
.core-page-head-state[data-core-state="ok"]{--core-dot:${STATUS_DOT.ok};color:${STATUS_DOT.ok}}
.core-page-head-state[data-core-state="attention"]{--core-dot:${STATUS_DOT.attention};color:${STATUS_DOT.attention}}
.core-page-head-state[data-core-state="idle"]{--core-dot:${STATUS_DOT.idle}}
.core-group-head{margin:14px 0 6px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-segmented{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;width:100%;box-sizing:border-box}
.core-segmented .DialogButton.core-segment{width:100%!important;min-width:0!important;height:44px!important;border-radius:5px!important;background:#23282E!important;background-image:none!important;
  color:${CORE.steel}!important;box-shadow:none!important;font-size:15px!important;font-weight:600;position:relative}
.core-segmented .DialogButton.core-segment[aria-pressed="true"]{background-color:#4B545D!important;color:${CORE.white}!important;
  background-image:linear-gradient(${CORE.crimson},${CORE.crimson})!important;background-size:28px 3px!important;background-position:50% calc(100% - 4px)!important;background-repeat:no-repeat!important}
.core-segmented .DialogButton.core-segment:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
/* 3.4.23 (AC6): Health's four sub-pages on one segmented row; the header state as a pill; Status's strip (four columns
   under one hairline, no boxes) and Run quick check. */
.core-page-head-state{padding:4px 12px;border-radius:999px;background:${HAIRLINE}}
.core-health-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid ${HAIRLINE};border-bottom:1px solid ${HAIRLINE};margin:4px 0 6px}
.core-health-cell{display:flex;flex-direction:column;gap:4px;padding:12px 14px;min-width:0}
.core-health-cell+.core-health-cell{border-left:1px solid ${HAIRLINE}}
.core-health-cell-name{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-health-cell-state{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:${CORE.white};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-health-cell-state::before{content:"";flex:none;width:7px;height:7px;border-radius:50%;background:${STATUS_DOT.idle}}
.core-health-cell[data-core-state="ok"] .core-health-cell-state::before{background:${STATUS_DOT.ok}}
.core-health-cell[data-core-state="attention"] .core-health-cell-state::before{background:${STATUS_DOT.attention}}
.core-health-check{display:flex;align-items:center;gap:12px;margin:0 0 6px}
.core-health-check .DialogButton.core-segment{width:auto!important;min-width:200px!important;height:40px!important;border-radius:4px!important;background:#23282E!important;color:${CORE.steel}!important}
.core-health-check .DialogButton.core-segment:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
.core-health-check span{font-size:13px;color:${CORE.hint}}
.core-segmented.core-health-tabs{grid-template-columns:repeat(4,minmax(0,1fr));margin:4px 0 10px}
.core-about-row{display:flex;flex-direction:column;gap:2px;padding:4px 0}
.core-about-row b{font-size:15px;color:${CORE.white};letter-spacing:.08em}
.core-about-row span,.core-about-row p{margin:0;font-size:13px;color:${CORE.hint}}
.core-health-tools .DialogButton.core-system-action{width:100%!important;min-width:0!important;min-height:52px!important;padding:0 16px!important;display:flex!important;align-items:center;gap:12px;text-align:left;
  background:transparent!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:16px!important;font-weight:500}
.core-health-tools .DialogButton.core-system-action svg{width:20px;height:20px;flex:none}
.core-health-tools .DialogButton.core-system-action:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
.core-health-tools small{font-size:13px;color:${CORE.hint};white-space:normal}
.core-health-tools p{margin:4px 16px 8px;font-size:13px;line-height:1.45;color:${CORE.hint}}
`;

// 3.4.21 (Y17, tour 41-43: "Streaming / Streaming", "Plugins / Plugins", "Health / Health"): these pages are drawn under
// Steam's own page header (DialogHeader), which already names them, so the head keeps only its state on the right (and
// is not drawn without one); the title stays for screen readers on the head.
export function PageHeader({ title, state, kind, right }: { title: string; state?: string; kind?: "ok" | "attention" | "idle"; right?: any }) {
  const side = right ?? (state ? <span className="core-page-head-state" role="status" data-core-state={kind ?? "idle"}>{state}</span> : null);
  if (!side) return null;
  return <div className="core-page-head" data-core-page-head="" aria-label={title} style={{ justifyContent: "flex-end" }}>{side}</div>;
}

// Streaming: whether Stream mode is live, polled like StreamSection polls it.
export function streamHeaderState(answer: unknown): "live" | "idle" {
  return !!answer && typeof answer === "object" && (answer as any).active === true ? "live" : "idle";
}
export function StreamingPage({ locale }: { locale: string }) {
  const words = core3420Copy(locale);
  const [live, setLive] = useState<"live" | "idle">("idle");
  useEffect(() => {
    let alive = true;
    const load = () => void backendCall<[], unknown>("core_stream_state").then(answer => { if (alive) setLive(streamHeaderState(answer)); }).catch(() => {});
    load();
    const timer = window.setInterval(load, 4000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const pane = (dashboardPanes().settings?.({ category: "streaming" as any, onCategory: () => {}, locale }) ?? null) as any;
  return <>
    <style>{css3420}</style>
    <PageHeader title={words.streaming} state={live === "live" ? words.streamingLive : words.streamingIdle} kind={live === "live" ? "ok" : "idle"} />
    <div data-core-streaming-page="">{pane}</div>
  </>;
}

export function PluginsPage({ locale }: { locale: string }) {
  return <>
    <style>{css3420}</style>
    <PageHeader title={hubCopy(locale).plugins} />
    <div className="core-group-head">{core3420Copy(locale).installedPlugins}</div>
    <CorePluginsSection locale={locale} />
  </>;
}

function confirm(title: string, description: string, action: () => void) {
  if (typeof showModal === "function" && ConfirmModal) { showModal(<ConfirmModal strTitle={title} strDescription={description} onOK={action} />); return; }
  action();
}

export function healthHeaderState(answer: unknown, locale: string): { state: string; kind: "ok" | "attention" } | undefined {
  if (!answer || typeof answer !== "object") return undefined;
  const words = core3420Copy(locale);
  const summary = healthSummary(answer as any, locale);
  // 3.4.23 (AC6): the header pill says "All systems healthy" when nothing needs attention.
  return summary.attention > 0 ? { state: attentionText(locale, summary.attention), kind: "attention" } : { state: core3423Copy(locale).allHealthy, kind: "ok" };
}
export function HealthPage({ locale }: { locale: string }) {
  const words = core3420Copy(locale), hub = hubCopy(locale), more = dash348Copy(locale);
  const [head, setHead] = useState<{ state: string; kind: "ok" | "attention" } | undefined>(undefined);
  const [note, setNote] = useState("");
  // 3.4.23 (AC6): the Status strip reads the same answer (and the PC's temperatures); Run quick check reads both again.
  const [answer, setAnswer] = useState<any>(undefined);
  const [temps, setTemps] = useState<{ cpu?: number; gpu?: number }>({});
  const [checkedAt, setCheckedAt] = useState(0);
  const loadRef = React.useRef<() => void>(() => {});
  useEffect(() => {
    let alive = true;
    const load = () => {
      void backendCall<[], unknown>("core_health").then(value => { if (alive) { setHead(healthHeaderState(value, locale)); setAnswer(value && typeof value === "object" ? value : null); } }).catch(() => { if (alive) setAnswer(null); });
      void readUsage().then(usage => { if (alive && usage) setTemps({ cpu: temperature((usage as any).cpuTemperatureC), gpu: temperature((usage as any).gpuTemperatureC) }); }).catch(() => {});
    };
    loadRef.current = load;
    load();
    const timer = window.setInterval(load, 30_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [locale]);
  const settings = (category: "system-advanced") => (dashboardPanes().settings?.({ category, onCategory: () => {}, locale }) ?? null) as any;
  const restartPlugins = () => confirm(hub.restartPlugins, hub.restartPluginsHint, () => {
    void backendCall<[], any>("core_repair_restart_plugins").then(answer => setNote(answer?.ok === false ? "" : hub.restartPluginsHint)).catch(() => {});
  });
  // 3.4.23 (AC6, Vonn: "Task manager is buried in Health"): Health is four sub-pages, Status | Task manager | Tools |
  // Advanced, chosen on a segmented row at the top (focus or A picks one), so Task manager is one move away.
  const sub = core3423Copy(locale);
  const tabs: Array<{ id: HealthSubPage; label: string }> = [{ id: "status", label: sub.healthStatus }, { id: "tasks", label: sub.healthTasks }, { id: "tools", label: sub.healthTools }, { id: "advanced", label: sub.healthAdvanced }];
  // 3.4.26 (AN1): a link (Home > Apps' Task manager tile) may open Health at a sub-page.
  const [opened] = useState<HealthSubPage>(() => { const asked = takeHealthSubPage(); return (HEALTH_SUB_PAGES as string[]).includes(asked ?? "") ? asked as HealthSubPage : "status"; });
  const [page, setPage] = useState<HealthSubPage>(opened);
  return <>
    <style>{css3420}</style>
    <PageHeader title={hub.health} state={head?.state} kind={head?.kind} />
    <Focusable className="core-segmented core-health-tabs" flow-children="row" data-core-health-tabs={page}>
      {tabs.map(tab => <DialogButton key={tab.id} className="core-segment" data-core-health-tab={tab.id} aria-pressed={page === tab.id} autoFocus={opened !== "status" && tab.id === opened}
        onClick={() => setPage(tab.id)} onGamepadFocus={() => setPage(tab.id)} onFocus={() => setPage(tab.id)}>{tab.label}</DialogButton>)}
    </Focusable>
    {page === "status" ? <>
      <HealthStrip cells={healthStrip(answer ? healthLines(answer, locale) as any : undefined, temps, { ok: sub.stOk, attention: sub.stAttention, unknown: sub.stUnknown }, answer === null)}
        labels={{ core: sub.coreServices, display: sub.displayOutput, storage: sub.gameStorage, thermals: sub.thermals }} />
      <Focusable className="core-health-check" flow-children="row" data-core-health-check="">
        <DialogButton className="core-segment" onClick={() => { loadRef.current(); setCheckedAt(Date.now()); }}>{sub.quickCheck}</DialogButton>
        {checkedAt ? <span>{sub.checked}</span> : null}
      </Focusable>
      <div data-core-health-status="">{(dashboardPanes().health?.({ locale }) ?? null) as any}</div>
      {/* 3.5.5: Recent problems, with Details and Ask Jarvis (CoreErrors3505.tsx). */}
      <RecentErrors3505 locale={locale} />
    </> : null}
    {/* X18: Task manager lives in Health. */}
    {page === "tasks" ? <><div className="core-group-head" data-core-health-tasks="">{words.taskManagerNow}</div><CoreTaskManager locale={locale} /></> : null}
    {page === "tools" ? <Focusable className="core-health-tools" flow-children="column" data-core-health-tools="">
      <div className="core-group-head">{hub.repair}</div>
      <DialogButton className="core-system-action" onClick={restartPlugins}><FiRefreshCw /><span>{hub.restartPlugins}</span></DialogButton>
      <p>{note || hub.restartPluginsHint}</p>
      <DialogButton className="core-system-action" onClick={() => replayPlayhubOnboarding()}><TbRestore /><span>{getOnboardingExtraCopy(locale).replay}</span></DialogButton>
    </Focusable> : null}
    {page === "advanced" ? <Focusable className="core-health-tools" flow-children="column" data-core-health-advanced="">
      <div className="core-group-head">{more.advanced}</div>
      <p>{more.advancedHint}</p>
      <div data-core-system="advanced-settings">{settings("system-advanced")}</div>
      <div data-core-system="tour"><UiTourRow locale={locale} /></div>
      <div data-core-system="core-check"><CoreCheckRow locale={locale} /></div>
      <div data-core-system="steam-lab"><SteamLabRow locale={locale} /></div>
    </Focusable> : null}
  </>;
}
export type HealthSubPage = "status" | "tasks" | "tools" | "advanced";
// 3.4.23 (AC6): Status's strip: four columns on one hairline, each its name, a state dot and a word or reading.
function HealthStrip({ cells, labels }: { cells: StripCell[]; labels: Record<StripCell["id"], string> }) {
  return <div className="core-health-strip" data-core-health-strip="">
    {cells.map(cell => <div key={cell.id} className="core-health-cell" data-core-health-cell={cell.id} data-core-state={cell.state}>
      <span className="core-health-cell-name">{labels[cell.id]}</span>
      <span className="core-health-cell-state">{cell.detail}</span>
    </div>)}
  </div>;
}
export const HEALTH_SUB_PAGES: HealthSubPage[] = ["status", "tasks", "tools", "advanced"];

// X18: Core's part of Steam's System page.
export function SystemUpdatesCard({ locale, boundary }: { locale: string; boundary: (child: any) => any }) {
  const words = core3420Copy(locale), hub = hubCopy(locale);
  const [version, setVersion] = useState("");
  useEffect(() => {
    let alive = true;
    void backendCall<[], any>("core_update_state").then(state => { if (alive && typeof state?.current === "string" && /^\d+\.\d+\.\d+$/.test(state.current)) setVersion(state.current); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return <>
    <style>{css3420}</style>
    <div className="core-group-head" data-core-updates-about="">{words.updatesAbout}</div>
    <div className="core-about-row" data-core-system="about">
      <b>CORE by ETERNAL</b>
      {version ? <span>{fill3420(words.versionLine, { version, status: words.upToDate })}</span> : null}
    </div>
    {boundary(<CoreUpdatesPanel locale={locale} pluginList={false} />)}
    <div data-core-small-updates="">{boundary(<SmallUpdatesRows locale={locale} />)}</div>
    {boundary(<WindowsUpdatesSection locale={locale} />)}
    <div data-core-steam-updates="">{boundary((dashboardPanes().settings?.({ category: "steam-updates", onCategory: () => {}, locale }) ?? null) as any)}</div>
    <div className="core-about-row" data-core-system="credits"><p>{hub.credit}</p><p data-core-fold-credit="">{foldCredit(locale)}</p></div>
  </>;
}

// X1: Power > Startup mode, Gaming Mode | Desktop Mode, the mode Core starts in (the agent's /default routes, as Quick
// Access's Default startup dropdown).
export type StartupMode = "Gaming" | "Desktop";
export const startupRoute = (mode: StartupMode) => mode === "Gaming" ? "/default/gaming" : "/default/desktop";
// 3.5.3 (Living room, docs/eternal/LIVING-ROOM.md): the Startup mode choice became one clearly named switch, Boot into
// Core (the agent's GET/POST /core/boot through main.py core_boot / core_boot_set). It reads what the PC does today and
// changes nothing until it is pressed; each change is asked first. On: Gaming Mode and Big Picture start after Windows signs
// in, from Core's startup entry, with the Windows shell left alone (Settings > Core never makes Core the shell). Off: the
// desktop at sign-in. An older setup that made Core the sign-in shell shows as on and says so; turning it off gives
// Windows its own shell back.
export function StartupModeControl({ locale }: { locale: string }) {
  const words = core3420Copy(locale);
  const living = livingCopy(locale);
  const [boot, setBoot] = useState<BootState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    void backendCall<[], unknown>("core_boot").then(answer => { if (alive) setBoot(parseBoot(answer)); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const apply = (on: boolean) => {
    setBusy(true);
    void backendCall<[boolean, number], unknown>("core_boot_set", on, 1).then(answer => { const next = parseBoot(answer); if (next) setBoot(next); })
      .catch(() => {}).finally(() => setBusy(false));
  };
  const ask = (on: boolean) => {
    if (busy || !boot) return;
    const { showModal, ConfirmModal } = DFL as any;
    if (typeof showModal !== "function" || !ConfirmModal) return;
    showModal(<ConfirmModal strTitle={on ? living.bootOnTitle : living.bootOffTitle} strOKButtonText={living.confirm} strCancelButtonText={living.cancel} onOK={() => apply(on)}>
      {on ? living.bootOnBody : living.bootOffBody}
    </ConfirmModal>);
  };
  return <div data-core-startup-mode="" data-core-boot={boot ? boot.route : ""}>
    <style>{css3420}</style>
    <div className="core-group-head">{words.startupMode}</div>
    <KitPage>
      <KitToggle testId="boot-into-core" label={living.boot} description={bootDescription(boot, living)} checked={boot?.on === true} disabled={busy || !boot} onChange={on => ask(on)} />
    </KitPage>
    <div className="core-group-head">{words.sleepTv}</div>
  </div>;
}
