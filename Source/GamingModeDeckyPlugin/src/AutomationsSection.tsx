import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, coreFocusRing } from "./corePalette";
import { batchTwoCopy, bridgeLine, fill, ruleSwitches, sleepLine, type AutomationsAnswer } from "./batchTwoReport";
import { brokerHostOk, nextSleepMinutes, passwordOk, portOk, userOk, type TvSettingName, type TvSettingsAnswer } from "./coreTvSettings";
import { TextEntryModal } from "./CoreTvSettingsModal";

// Eternal Core batch 2 (B17, B8, B13), 3.4.5: the automations, the Home Assistant bridge and sleep after streaming, set
// from the TV (Core Dashboard > Settings > Home Assistant, and Quick Access > Core). Each automation is a switch; the
// bridge's server, port, user name and password open Steam's on-screen keyboard; sleep after streaming is a switch and a
// length. The agent checks and saves every value (MarkIIIHost.TvSettings.cs); nothing here needs the desktop.
const { PanelSection, PanelSectionRow, Focusable, ToggleField, DialogButton, showModal } = DFL as any;
const { steel: STEEL, gunmetal: GUNMETAL, white: WHITE, crimson: CRIMSON, hint: HINT } = CORE;

// 3.4.6 (queue 15): the narrowest a stepper button gets (room for "Shorter" / "Longer" and their translations).
export const STEPPER_MIN_PX = 104;

const style = `
.core-autos{background:transparent;border-radius:8px;padding:6px 0;display:flex;flex-direction:column;gap:6px;width:100%;max-width:980px}
.core-autos-row{background:${GUNMETAL};border-radius:${CORE_RADII.control}px;padding:9px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;outline:none}
.core-autos-row.gpfocus,.core-autos-row:focus-visible{outline:none;box-shadow:${coreFocusRing()}}
.core-autos-title{font-size:13px;color:${WHITE};font-weight:600;white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis;flex:1 1 auto}
.core-autos-value{font-size:12px;color:${STEEL};text-align:right;overflow:hidden;text-overflow:ellipsis}
.core-autos-hint{padding:0 12px;font-size:11px;line-height:1.45;color:${HINT}}
.core-autos-result{padding:0 12px;font-size:12px;color:${STEEL}}
.core-autos-buttons{display:flex;gap:8px;flex:none}
/* 3.4.6 (queue 15: "Shorter" showed as "Shorte"): the stepper buttons size to their word, never shrink or clip it. */
.core-autos-buttons .DialogButton{width:auto!important;min-width:${STEPPER_MIN_PX}px!important;flex:none!important;padding:8px 18px!important;font-size:13px!important;white-space:nowrap!important;overflow:visible!important;text-overflow:clip!important;border-radius:${CORE_RADII.control}px!important}
`;

type Answer = { ok?: boolean; result?: string; settings?: TvSettingsAnswer };

// 3.5 (tour 56): `part` "power" draws only sleep after streaming (Settings > Power); the default, Home Assistant's page,
// draws the automations and the bridge.
export function AutomationsSection({ locale, part = "home-assistant" }: { locale: string; part?: "home-assistant" | "power" }) {
  const text = batchTwoCopy(locale);
  const [settings, setSettings] = React.useState<TvSettingsAnswer | null | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState("");
  const load = React.useCallback(() => {
    call<[], TvSettingsAnswer>("core_tv_settings")
      .then(value => setSettings(value && typeof value === "object" && value.automations ? value : null))
      .catch(() => setSettings(null));
  }, []);
  React.useEffect(() => {
    load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [load]);
  if (!settings) return null;
  const autos = settings.automations as AutomationsAnswer;
  const bridge = settings.bridge ?? {};
  const set = async (name: TvSettingName, value: string | boolean) => {
    setBusy(true);
    setResult("");
    try {
      const answer = await call<[string, string | boolean], Answer>("core_tv_setting", name, value);
      if (answer?.settings?.automations) setSettings(answer.settings);
      setResult(answer?.ok ? text.saved : answer?.result === "invalid" ? text.bad : text.failedSave);
    } catch { setResult(text.failedSave); }
    finally { setBusy(false); }
  };
  const enter = (name: TvSettingName, title: string, initial: string, valid: (value: string) => boolean, password = false) => {
    if (typeof showModal !== "function") return;
    showModal(<TextEntryModal title={title} initial={initial} password={password} valid={valid} saveLabel={text.save} cancelLabel={text.cancel}
      onSave={(value: string) => { void set(name, value); }} />);
  };
  const sleep = autos?.streamSleep ?? {};
  const minutes = Number(sleep.minutes) || 10;
  const host = typeof bridge.host === "string" ? bridge.host : "";
  const user = typeof bridge.user === "string" ? bridge.user : "";
  const sleepRows = <>
          <ToggleField label={text.sleep} description={sleepLine(autos, locale)} checked={sleep.enabled === true} disabled={busy} bottomSeparator="none"
            onChange={(on: boolean) => { void set("streamSleep", on); }} />
          {sleep.enabled === true && (
            <Focusable className="core-autos-row" flow-children="row">
              <span className="core-autos-title">{fill(text.minutes, { n: minutes })}</span>
              <span className="core-autos-buttons">
                <DialogButton disabled={busy || minutes <= 5} onClick={() => { void set("streamSleepMinutes", String(nextSleepMinutes(minutes, -1))); }}>{text.shorter}</DialogButton>
                <DialogButton disabled={busy || minutes >= 120} onClick={() => { void set("streamSleepMinutes", String(nextSleepMinutes(minutes, 1))); }}>{text.longer}</DialogButton>
              </span>
            </Focusable>
          )}
          {result ? <div className="core-autos-result" role="status">{result}</div> : null}
        </>;
  if (part === "power") return <Focusable className="core-autos" flow-children="column" data-core-power-stream-sleep=""><style>{style}</style>{sleepRows}</Focusable>;
  return (
    <PanelSection title={text.autos}>
      <style>{style}</style>
      <PanelSectionRow>
        <Focusable className="core-autos" flow-children="column">
          {ruleSwitches(autos, locale).map(rule => (
            <ToggleField key={rule.id} label={rule.label} checked={rule.enabled} disabled={busy} bottomSeparator="none"
              onChange={(on: boolean) => { void set(`rule:${rule.id}`, on); }} />
          ))}
          <ToggleField label={text.bridgeOn} description={bridgeLine(autos, locale)} checked={bridge.enabled === true} disabled={busy} bottomSeparator="none"
            onChange={(on: boolean) => { void set("bridge", on); }} />
          {[
            { name: "brokerHost" as const, label: text.broker, value: host || text.notSet, initial: host, valid: brokerHostOk },
            { name: "brokerPort" as const, label: text.port, value: String(Number(bridge.port) || 1883), initial: String(Number(bridge.port) || 1883), valid: portOk },
            { name: "brokerUser" as const, label: text.user, value: user || text.notSet, initial: user, valid: userOk },
            { name: "brokerPassword" as const, label: text.password, value: bridge.passwordSaved === true ? text.pwSaved : text.notSet, initial: "", valid: passwordOk, password: true },
          ].map(field => (
            <Focusable key={field.name} className="core-autos-row" flow-children="row">
              <span className="core-autos-title">{field.label}</span>
              <span className="core-autos-value">{field.value}</span>
              <DialogButton disabled={busy} style={{ width: "auto", minWidth: 0 }} onClick={() => enter(field.name, field.label, field.initial, field.valid, field.password === true)}>{text.change}</DialogButton>
            </Focusable>
          ))}
          {result ? <div className="core-autos-result" role="status">{result}</div> : null}
          <div className="core-autos-hint">{text.edit}</div>
        </Focusable>
      </PanelSectionRow>
    </PanelSection>
  );
}
