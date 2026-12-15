import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_STATUS, coreAlpha, coreFocus } from "./corePalette";
import { cleanUpStoreShortcuts, steamShortcutAccess, STORE_SHORTCUTS_ACTION } from "./storeShortcutCleanup";
import { actionResultKind, attentionFirst, CONTAINMENT_RESET, CONTAINMENT_UPDATE, containmentRetryPlugin, fill, healthCopy, healthLines, healthSummary, loadedPluginNames, tidySkipped, type HealthAction, type HealthAnswer, type HealthLine } from "./healthReport";
import { openDashboardAt } from "./dashboardSections";
import { serverInputOk, type TvSettingsAnswer } from "./coreTvSettings";
import { TextEntryModal } from "./CoreTvSettingsModal";
import { dash348Copy } from "./core348DashLocale";
import { openTvPairing } from "./CoreTvPair";
import { loadThemAgain, retryPlugin } from "./gauntletContainment";
// 3.4.26 (AN10)
import { parseTvBrightnessTest, tvBrightnessTestable, tvBrightnessTestCopy, tvBrightnessTestLine } from "./coreQuickTv";

// 3.3.18: the plugins Decky has loaded (Decky's own state), for moving stale plugin folders.
function deckyLoadedPlugins(): string[] {
  try { return loadedPluginNames((window as any).DeckyPluginLoader?.deckyState?.publicState?.()); } catch { return []; }
}

// Eternal Core: the Health section of Quick Access > Core. One line for the whole setup, then a
// row each for the home server's backup, restore check, drive and RomM (from the server's
// core-status.json), Windows restart, update night, the save backup before it (Ludusavi), Decky and the
// plugins whose logs report errors, the TV, streaming (Stream mode), the microphone, the PC's disk and
// Core's version (batch 1: docs/eternal/BATCH-1.md).
// The agent does the gathering (GamingMode.Services/MarkIIIHost.Health.cs); this only renders.
// Rows are focusable: D-pad moves between them, A shows or hides a row's details, and a row with
// an active alert offers "Dismiss alert" (it comes back only if the problem changes).
// Console guards (CONSOLE-GUARDS.md): a row that needs a fix offers its one button under the list
// ("Restore display settings", "Switch sound back"...); an open row also offers its other actions
// ("Save current display as normal"...). The agent runs them (POST /health/action) and answers with
// the new rows.
// 3.4.5: rows that need attention come first, each a crimson-edged card with the button that fixes it from the TV
// (the home server's address with the on-screen keyboard, Home Assistant's settings, the old folders of renamed
// plugins with one press...). The section is as wide as the Updates and Plugins pages, aligned left.
const { PanelSection, PanelSectionRow, ButtonItem, Focusable, ConfirmModal, showModal, DialogButton } = DFL as any;

const { black: BLACK, crimson: CRIMSON, crimsonText: CRIMSON_TEXT, steel: STEEL, gunmetal: GUNMETAL, white: WHITE } = CORE;

const style = `
.core-health-page{width:100%;max-width:980px;margin:0 auto 0 0;box-sizing:border-box}
.core-health{background:transparent;border-radius:8px;padding:6px 0;display:flex;flex-direction:column;gap:6px;width:100%}
/* 3.4.12 (Vonn: a crimson left bar means focus, and only focus): an attention card says so by its crimson label and value
   and a faint crimson tint over its gunmetal, never by a bar at its left edge. */
.core-health-card{background:transparent;background-image:linear-gradient(${coreAlpha(CRIMSON, 0.08)}, ${coreAlpha(CRIMSON, 0.08)});border-radius:6px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;outline:none}
/* 3.4.15 (item 18): a card is a container when it holds buttons: it never takes focus styling, only its buttons do.
   3.4.24 (AD1): told by the class Core renders on a card with buttons (core-health-card-actions), never by :has. */
.core-health-card.gpfocus:not(.core-health-card-actions){${coreFocus("row", { important: true })}}
.core-health-card .core-health-value{color:${CORE_STATUS.error};font-weight:600}
.core-health-card-label{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:${CRIMSON_TEXT}}
.core-health-card-buttons{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}
.core-health-fix-step{font-size:12px;line-height:1.45;color:${WHITE}}
.core-health-card-buttons .DialogButton{width:auto!important;min-width:0!important;padding:6px 14px!important;font-size:12px!important}
.core-health-summary{padding:8px 12px;font-size:14px;font-weight:650;color:${WHITE}}
.core-health-summary.problem{color:${CRIMSON_TEXT}}
.core-health-row{background:transparent;border-radius:6px;padding:9px 12px;outline:none;box-shadow:none;text-shadow:none}
.core-health-row.gpfocus,.core-health-row:focus-visible{${coreFocus("row", { important: true })}}
.core-health-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.core-health-title{font-size:13px;color:${WHITE};font-weight:600;white-space:nowrap}
.core-health-value{font-size:12px;color:${STEEL};text-align:right;overflow:hidden;text-overflow:ellipsis}
.core-health-row.ok .core-health-value{color:${CORE_STATUS.neutral}}
.core-health-row.info .core-health-value{color:${CORE_STATUS.warning}}
.core-health-row.attention .core-health-value,.core-health-row.crimson .core-health-value{color:${CORE_STATUS.error};font-weight:600}
.core-health-detail{margin-top:6px;font-size:11px;line-height:1.45;color:${STEEL};word-break:break-word}
.core-health-result{padding:0 12px 6px;font-size:12px;color:${STEEL}}
.core-health-result.problem{color:${CORE_STATUS.error}}
`;

type ActionAnswer = { ok?: boolean; action?: string; result?: string; health?: HealthAnswer };

// 3.4.5: a row that needs attention, open, with its fixes inside the card.
// 3.4.8 (queue 70): every red row suggests its fix: a button when the agent names an action, else one plain step.
function Card({ line, label, busy, onAction, tryThis }: { line: HealthLine; label: string; busy: boolean; onAction: (action: HealthAction) => void; tryThis: string }) {
  const fixes = (line.actions ?? []).filter(action => action.fix);
  if (line.fix?.action && !fixes.some(action => action.id === line.fix!.action!.id)) fixes.push(line.fix.action);
  const step = fixes.length === 0 && line.fix?.step ? line.fix.step : "";
  return (
    <Focusable className={fixes.length > 0 ? "core-health-card core-health-card-actions" : "core-health-card"} flow-children="column" data-core-health-card={line.id}>
      <span className="core-health-card-label">{label}</span>
      <div className="core-health-head">
        <span className="core-health-title">{line.title}</span>
        <span className="core-health-value">{line.value}</span>
      </div>
      {line.details.length > 0 && <div className="core-health-detail">{line.details.map((detail, index) => <div key={index}>{detail}</div>)}</div>}
      {step && <div className="core-health-fix-step" data-core-health-fix="step">{tryThis.replace("{step}", step)}</div>}
      {fixes.length > 0 && <Focusable className="core-health-card-buttons" flow-children="row" data-core-health-fix="action">
        {fixes.map(action => <DialogButton key={action.id} disabled={busy} onClick={() => onAction(action)}>{action.label}</DialogButton>)}
      </Focusable>}
    </Focusable>
  );
}

function Row({ line, open, onToggle }: { line: HealthLine; open: boolean; onToggle: () => void }) {
  return (
    <Focusable className={`core-health-row ${line.level}${line.tone ? " " + line.tone : ""}`} onActivate={onToggle}
      aria-expanded={open} noFocusRing={true}>
      <div className="core-health-head">
        <span className="core-health-title">{line.title}</span>
        <span className="core-health-value">{line.value}</span>
      </div>
      {open && line.details.length > 0 && <div className="core-health-detail">{line.details.map((detail, index) => <div key={index}>{detail}</div>)}</div>}
    </Focusable>
  );
}

export function HealthSection({ locale, page = false }: { locale: string; page?: boolean }) {
  const [answer, setAnswer] = React.useState<HealthAnswer | null | undefined>(undefined);
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<{ text: string; problem: boolean } | null>(null);
  const text = healthCopy(locale);
  React.useEffect(() => {
    let alive = true;
    const load = () => {
      call<[], HealthAnswer>("core_health")
        .then(value => { if (alive) setAnswer(value && Array.isArray(value.rows) ? value : null); })
        .catch(() => { if (alive) setAnswer(null); });
    };
    load();
    const timer = window.setInterval(load, 60000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const dismiss = async (id: string) => {
    setBusy(true);
    try { const value = await call<[string], HealthAnswer>("core_health_dismiss", id); if (value && Array.isArray(value.rows)) setAnswer(value); }
    catch { /* The next poll shows the current state. */ }
    finally { setBusy(false); }
  };
  // 3.4.5: the home server's address, typed with Steam's on-screen keyboard and checked as it is typed.
  const setServer = async () => {
    const current = await call<[], TvSettingsAnswer>("core_tv_settings").catch(() => undefined);
    if (typeof showModal !== "function") return;
    showModal(<TextEntryModal title={text.srvTitle} hint={text.srvHint} initial={typeof current?.server === "string" ? current.server : ""} valid={serverInputOk}
      saveLabel={text.srvSave} cancelLabel={text.srvCancel} badLabel={text.srvBad} onSave={(value: string) => { void saveServer(value); }} />);
  };
  const saveServer = async (value: string) => {
    setBusy(true);
    try {
      const answer = await call<[string, string], { ok?: boolean }>("core_tv_setting", "server", value);
      setResult({ text: answer?.ok ? text.srvSaved : text.srvBad, problem: answer?.ok !== true });
      const fresh = await call<[], HealthAnswer>("core_health");
      if (fresh && Array.isArray(fresh.rows)) setAnswer(fresh);
    }
    catch { setResult({ text: `${text.fxServer}: ${text.aFailed}`, problem: true }); }
    finally { setBusy(false); }
  };
  const containment = async (action: HealthAction) => {
    setBusy(true);
    setResult(null);
    try {
      const plugin = containmentRetryPlugin(answer, action.id);
      // Update plugin support after a stand-down: Core Repair's Update Decky job, started by the agent.
      const ok = action.id === CONTAINMENT_UPDATE ? (await call<[], { ok?: boolean }>("core_repair_update_decky").catch(() => undefined))?.ok === true
        : plugin ? await retryPlugin(plugin) : (await loadThemAgain()) !== undefined;
      setResult({ text: `${action.label}: ${ok ? text.aDone : text.aFailed}`, problem: !ok });
      const fresh = await call<[], HealthAnswer>("core_health").catch(() => undefined);
      if (fresh && Array.isArray(fresh.rows)) setAnswer(fresh);
    }
    finally { setBusy(false); }
  };
  // 3.3.12: an action with confirm (moving stale plugin folders) runs only after the user says yes in Steam's dialog.
  const ask = (action: HealthAction) => {
    if (action.id === "tv:server") { void setServer(); return; }
    if (action.id === "tv:home-assistant") { openDashboardAt("settings", "home-assistant"); return; }
    // 3.5.7: plugins held back after failed starts, loaded again by the loader itself (gauntletContainment.ts).
    if (action.id === CONTAINMENT_RESET || action.id === CONTAINMENT_UPDATE || containmentRetryPlugin(answer, action.id)) { void containment(action); return; }
    // 3.4.11: the TV pairs from here (Steam's dialog walks through it); Health reads its rows again when it ends.
    if (action.id === "tv:pair") {
      setResult(null);
      if (!openTvPairing(locale, outcome => {
        setResult({ text: outcome.text, problem: !outcome.ok });
        void call<[], HealthAnswer>("core_health").then(fresh => { if (fresh && Array.isArray(fresh.rows)) setAnswer(fresh); }).catch(() => {});
      })) setResult({ text: `${action.label}: ${text.aFailed}`, problem: true });
      return;
    }
    const confirm = action.confirm;
    if (!confirm) { void act(action); return; }
    if (typeof showModal !== "function" || !ConfirmModal) return;
    showModal(
      <ConfirmModal strTitle={confirm.title} strOKButtonText={confirm.ok} strCancelButtonText={confirm.cancel} onOK={() => { void act(action); }}
        strDescription={<div>{confirm.text}{confirm.items.map((item, index) => <div key={index}>{`• ${item}`}</div>)}</div>} />
    );
  };
  // Mark IV: the store shortcuts are removed here, in Big Picture (only it can change Steam's shortcuts); the agent
  // backs up its list first and forgets the ones that are gone (storeShortcutCleanup.ts).
  const cleanStoreShortcuts = async (action: HealthAction) => {
    const steam = steamShortcutAccess(window as any);
    if (!steam) { setResult({ text: `${action.label}: ${text.aFailed}`, problem: true }); return; }
    const outcome = await cleanUpStoreShortcuts<HealthAnswer>(action.id, {
      begin: id => call<[string], { ok?: boolean; result?: string; shortcuts?: unknown }>("core_store_shortcuts_begin", id),
      forget: (id, gone) => call<[string, number[]], ActionAnswer>("core_store_shortcuts_forget", id, gone),
    }, steam);
    if (outcome.health && Array.isArray(outcome.health.rows)) setAnswer(outcome.health);
    const parts = [] as string[];
    if (outcome.result === "changed") parts.push(text.scChanged);
    else if (outcome.result === "failed" && outcome.gone === 0) parts.push(`${action.label}: ${text.aFailed}`);
    else parts.push(fill(text.scDone, { n: outcome.removed }));
    if (outcome.kept.length) parts.push(fill(text.scKept, { names: outcome.kept.slice(0, 8).join(", ") }));
    setResult({ text: parts.join(" "), problem: !outcome.ok });
  };
  const act = async (action: HealthAction) => {
    setBusy(true);
    setResult(null);
    try {
      if (STORE_SHORTCUTS_ACTION.test(action.id)) { await cleanStoreShortcuts(action); return; }
      // 3.3.18: moving stale plugin folders sends the plugins Decky has loaded; the agent leaves their folders alone.
      // Mark IV: the same for putting the old Playhub Artworks away beside Armory.
      // 3.4.2: and for a renamed fork's old folders and the retired Playhub Metadata.
      const tidy = /^(?:(plugins|armory)-tidy-|fork-renames-|metadata-retire-)[0-9a-f]{8}$/.test(action.id);
      const value = tidy ? await call<[string, string[]], ActionAnswer>("core_health_action", action.id, deckyLoadedPlugins())
        : await call<[string], ActionAnswer>("core_health_action", action.id);
      if (value?.health && Array.isArray(value.health.rows)) setAnswer(value.health);
      const ok = value?.ok === true;
      const skipped = tidy ? tidySkipped(value?.result) : [];
      setResult({ text: skipped.length ? fill(text.tdSkipped, { names: skipped.join(", ") })
        : ok && actionResultKind(value?.result) === "restarting" ? text.rnRestarting
        : ok ? `${action.label}: ${text.aDone}` : value?.result === "not-while-playing" ? text.aNotWhilePlaying : `${action.label}: ${text.aFailed}`, problem: !ok });
    }
    catch { setResult({ text: `${action.label}: ${text.aFailed}`, problem: true }); }
    finally { setBusy(false); }
  };
  // ---- 3.4.26 (AN10): "Test TV brightness": the agent tries each write route (+5 and back) and answers which one moved it.
  const testTvBrightness = async () => {
    setBusy(true);
    setResult({ text: tvBrightnessTestCopy(locale).testing, problem: false });
    try { setResult(tvBrightnessTestLine(parseTvBrightnessTest(await call<[], unknown>("core_tv_brightness_test")), locale)); }
    catch { setResult(tvBrightnessTestLine(null, locale)); }
    finally { setBusy(false); }
  };
  // ---- end 3.4.26 (AN10) ----
  const lines = answer ? healthLines(answer, locale) : [];
  const { attention, rest } = attentionFirst(lines);
  // Below the list: fixes of the information rows, then the other actions of the open rows. A fix two rows share (the
  // plugin folders row and Renamed plugins) is offered once.
  const shown = new Set(attention.flatMap(line => (line.actions ?? []).filter(action => action.fix).map(action => action.id)));
  const buttons = rest.flatMap(line => (line.actions ?? [])
    .filter(action => action.fix ? line.level === "info" : !!open[line.id])
    .map(action => ({ line, action })))
    .filter(({ action }) => { if (shown.has(action.id)) return false; shown.add(action.id); return true; });
  const summary = answer ? healthSummary(answer, locale) : undefined;
  return (
    // 3.4.12 (3.4.11 tour 66): on the Dashboard's Health page the page's own title says Health; no "HEALTH" under it.
    <div className="core-health-page"><PanelSection title={page ? undefined : text.title}>
      <style>{style}</style>
      <PanelSectionRow>
        <Focusable className="core-health" flow-children="column">
          <div className={`core-health-summary${summary && summary.attention > 0 ? " problem" : ""}`} role="status">
            {answer === undefined ? text.checking : answer === null ? text.agentDown : summary!.line}
          </div>
          {attention.map(line => <Card key={`card-${line.id}`} line={line} label={text.needsYou} busy={busy} onAction={ask} tryThis={dash348Copy(locale).tryThis} />)}
          {rest.map(line => (
            <Row key={line.id} line={line} open={!!open[line.id]} onToggle={() => setOpen(state => ({ ...state, [line.id]: !state[line.id] }))} />
          ))}
          {result && <div className={`core-health-result${result.problem ? " problem" : ""}`} role="status">{result.text}</div>}
        </Focusable>
      </PanelSectionRow>
      {buttons.map(({ line, action }) => (
        <PanelSectionRow key={`action-${line.id}-${action.id}`}>
          <ButtonItem layout="below" disabled={busy} onClick={() => ask(action)}>
            {action.label}
          </ButtonItem>
        </PanelSectionRow>
      ))}
      {/* 3.4.26 (AN10) */}
      {tvBrightnessTestable(answer) && (
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => { void testTvBrightness(); }}>{tvBrightnessTestCopy(locale).test}</ButtonItem>
        </PanelSectionRow>
      )}
      {lines.filter(line => line.alertId).map(line => (
        <PanelSectionRow key={`dismiss-${line.alertId}`}>
          <ButtonItem layout="below" disabled={busy} onClick={() => dismiss(line.alertId!)}>
            {`${text.dismiss}: ${line.title}`}
          </ButtonItem>
        </PanelSectionRow>
      ))}
    </PanelSection></div>
  );
}
