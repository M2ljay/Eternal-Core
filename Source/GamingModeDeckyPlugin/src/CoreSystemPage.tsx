import { DFL, SP_REACT as React } from "./decky";
import { FiRefreshCw } from "react-icons/fi";
import { TbAdjustments, TbChevronRight, TbInfoCircle, TbRestore } from "react-icons/tb";
import { CORE, coreFocus } from "./corePalette";
import { dashboardPanes, hubCopy } from "./dashboardSections";
import { dash348Copy } from "./core348DashLocale";
import { foldCredit } from "./coreFoldLocale";
import { UiTourRow } from "./CoreUiTourPanel";
import { CoreCheckRow } from "./CoreCheckPanel";
import { call as backendCall } from "./controlBackend";
import { getOnboardingExtraCopy } from "./onboardingLocale";
import { replayPlayhubOnboarding } from "./onboardingIntegration";

// Eternal Core 3.4.16 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): System, moved out of the Dashboard
// (DashboardPage.tsx SystemPane) into its own page under Steam Settings > Core (coreSettingsMerge.tsx). Nothing it did is
// gone: the everyday settings (stream mode, startup mode; ControlCenter's "system" pane), one Advanced row that opens the
// rest (typing, the controller reference, stores, Quick Access shortcuts, the service controls, the UI Tour, the Core
// check and Core Repair: restart Core's plugins, replay the introduction), and About. Rows sit on the starfield (no
// boxes, option B); a wide row's focus is the grey fill with the crimson bar in its gutter. Restarting the plugins asks
// first, in Steam's own confirmation dialog.
const { Focusable, DialogButton, showModal, ConfirmModal } = DFL as any;
const { useEffect, useState } = React;

const css = `
.core-system{display:flex;flex-direction:column;gap:14px;min-width:0;color:${CORE.steel}}
.core-system-block{background:transparent;padding:4px 0 2px;min-width:0}
.core-system-block h3{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.core-system-block p{margin:6px 0;font-size:15px;line-height:1.45;color:${CORE.steel}}
.core-system .DialogButton.core-system-action{width:100%!important;min-width:0!important;min-height:52px!important;padding:0 16px!important;display:flex!important;align-items:center;gap:12px;text-align:left;
  background:transparent!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:16px!important;font-weight:500}
.core-system .DialogButton.core-system-action svg{width:20px;height:20px;flex:none}
.core-system .DialogButton.core-system-action:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
.core-system-advanced-copy{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}
.core-system-advanced-copy small{font-size:13px;font-weight:500;color:${CORE.hint};white-space:normal}
.core-system-chevron{transition:transform 120ms ease-out}.core-system-chevron.open{transform:rotate(90deg)}
`;

function confirm(title: string, description: string, action: () => void) {
  if (typeof showModal === "function" && ConfirmModal) {
    showModal(<ConfirmModal strTitle={title} strDescription={description} onOK={action} />);
    return;
  }
  action();
}

export function CoreSystemPage({ locale }: { locale: string }) {
  const words = hubCopy(locale);
  const more = dash348Copy(locale);
  const [version, setVersion] = useState("");
  const [note, setNote] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    void backendCall<[], any>("core_update_state").then((state) => { if (alive && typeof state?.current === "string" && /^\d+\.\d+\.\d+$/.test(state.current)) setVersion(state.current); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const settings = (category: "system" | "system-advanced") => (dashboardPanes().settings?.({ category, onCategory: () => {}, locale }) ?? null) as any;
  const restartPlugins = () => confirm(words.restartPlugins, words.restartPluginsHint, () => {
    void backendCall<[], any>("core_repair_restart_plugins").then((answer) => setNote(answer?.ok === false ? "" : words.restartPluginsHint)).catch(() => {});
  });
  return (
    <Focusable className="core-system" flow-children="column" data-core-system-page="">
      <style>{css}</style>
      <div className="core-system-block" data-core-system="settings">{settings("system")}</div>
      <DialogButton className="core-system-action" data-core-system="advanced" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen(open => !open)}>
        <TbAdjustments /><span className="core-system-advanced-copy"><span>{more.advanced}</span><small>{more.advancedHint}</small></span>
        <TbChevronRight className={`core-system-chevron${advancedOpen ? " open" : ""}`} />
      </DialogButton>
      {advancedOpen ? <>
        <div className="core-system-block" data-core-system="advanced-settings">{settings("system-advanced")}</div>
        <div className="core-system-block" data-core-system="tour"><UiTourRow locale={locale} /></div>
        {/* Mark IV safety net: the Core check on demand (CoreCheckPanel.tsx, docs/eternal/SAFETY-NET.md). */}
        <div className="core-system-block" data-core-system="core-check"><CoreCheckRow locale={locale} /></div>
        <div className="core-system-block" data-core-system="repair">
          <h3>{words.repair}</h3>
          <DialogButton className="core-system-action" onClick={restartPlugins}><FiRefreshCw /><span>{words.restartPlugins}</span></DialogButton>
          <p>{note || words.restartPluginsHint}</p>
          <DialogButton className="core-system-action" onClick={() => replayPlayhubOnboarding()}><TbRestore /><span>{getOnboardingExtraCopy(locale).replay}</span></DialogButton>
        </div>
      </> : null}
      <div className="core-system-block" data-core-system="about">
        <h3><TbInfoCircle /> {words.about}</h3>
        {version ? <p>{words.version.replace("{version}", version)}</p> : null}
        <p>{words.credit}</p>
        {/* 3.4.5: the credit for Core's notifications and launch screen (folded-in plugins). */}
        <p data-core-fold-credit="">{foldCredit(locale)}</p>
      </div>
    </Focusable>
  );
}
