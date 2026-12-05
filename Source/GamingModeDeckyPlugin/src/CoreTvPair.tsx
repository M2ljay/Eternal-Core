import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, coreFocus } from "./corePalette";
import { TV_INPUTS, runTvPairing, tvInputLabel, tvPairCopy, type TvPairResult } from "./coreTvPairing";

// Eternal Core 3.4.11: pairing the LG TV from the TV (coreTvPairing.ts has the words and the flow; the agent does the
// pairing: MarkIIIHost.TvPairing.cs). Two places:
// - TvPairDialog: Steam's own dialog (ConfirmModal, alert form), opened by Health's "Pair the TV" and by the Power
//   page's button. It starts at once: "Looking for the TV…", then "Accept the prompt on your TV with its remote.", then
//   one sentence for the outcome. Close never cancels the pairing (the TV keeps its prompt; accepting it still pairs).
// - TvPowerSettings: Settings > Power's TV line. Whether the TV is paired, Pair the TV, and the TV's power settings
//   (the desktop app's LG webOS card, now here too: TV control, on with Core, off when Core sleeps, Core's input).
const { ConfirmModal, showModal, DialogButton, ToggleField, DropdownItem, Focusable } = DFL as any;

function TvPairDialog({ locale, closeModal, onDone }: { locale: string; closeModal?: () => void; onDone?: (result: TvPairResult) => void }) {
  const words = tvPairCopy(locale);
  const [line, setLine] = React.useState(words.searching);
  const [result, setResult] = React.useState<TvPairResult | null>(null);
  React.useEffect(() => {
    let alive = true;
    void runTvPairing(method => call(method), words, text => { if (alive) setLine(text); }).then(outcome => {
      if (alive) setResult(outcome);
      try { onDone?.(outcome); } catch { /* The caller's refresh only. */ }
    });
    return () => { alive = false; };
  }, []);
  return <ConfirmModal strTitle={words.pair} bAlertDialog={true} strOKButtonText={words.close} closeModal={closeModal} onOK={closeModal} onCancel={closeModal}>
    <div role="status" data-core-tv-pair={result ? (result.ok ? "done" : "failed") : "working"} style={{ fontSize: 16, lineHeight: 1.45, minHeight: 46 }}>{line}</div>
  </ConfirmModal>;
}

export function openTvPairing(locale: string, onDone?: (result: TvPairResult) => void): boolean {
  if (typeof showModal !== "function" || !ConfirmModal) return false;
  showModal(<TvPairDialog locale={locale} onDone={onDone} />);
  return true;
}

type TvView = { enabled: boolean; turnOn: boolean; turnOff: boolean; input: string; address?: string | null; paired: boolean };
const readTv = (answer: any): TvView | null => {
  const tv = answer?.tv ?? answer?.settings?.tv;
  return tv && typeof tv === "object" ? { enabled: tv.enabled === true, turnOn: tv.turnOn !== false, turnOff: tv.turnOff !== false,
    input: typeof tv.input === "string" ? tv.input : "HDMI_2", address: tv.address, paired: tv.paired === true } : null;
};

const style = `
.core-tv-power{display:flex;flex-direction:column;gap:2px}
.core-tv-power-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:6px 0 2px}
.core-tv-power-head b{font-size:15px;font-weight:600;color:${CORE.steel}}
.core-tv-power-state{font-size:14px;color:${CORE.hint}}
.core-tv-power-state.off{color:${CORE.crimsonText}}
.core-tv-power .core-tv-pair.DialogButton{align-self:flex-start;width:auto!important;min-width:220px!important;margin:6px 0 4px!important}
.core-tv-power .core-tv-pair.DialogButton:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
`;

export function TvPowerSettings({ locale, title }: { locale: string; title: string }) {
  const words = tvPairCopy(locale);
  const [tv, setTv] = React.useState<TvView | null | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => {
    call<[], unknown>("core_tv_settings").then(answer => setTv(readTv(answer))).catch(() => setTv(null));
  }, []);
  React.useEffect(() => { load(); }, [load]);
  const save = async (name: string, value: string | boolean) => {
    setBusy(true);
    try { const answer = await call<[string, string | boolean], any>("core_tv_setting", name, value); const next = readTv(answer?.settings); if (next) setTv(next); }
    catch { /* The next read shows what is saved. */ }
    finally { setBusy(false); }
  };
  // An agent without the TV view (older than 3.4.11): the title and the Pair button only.
  return <Focusable className="core-tv-power" flow-children="column" data-core-power-info="tv">
    <style>{style}</style>
    <div className="core-tv-power-head"><b>{title}</b>
      {tv ? <span className={`core-tv-power-state${tv.paired ? "" : " off"}`} role="status">{tv.paired ? words.paired : words.notPaired}</span> : null}</div>
    {tv ? <>
      <ToggleField bottomSeparator="none" label={words.control} description={words.controlHint} checked={tv.enabled} disabled={busy} onChange={(on: boolean) => void save("tvEnabled", on)} />
      <ToggleField bottomSeparator="none" label={words.turnOn} checked={tv.turnOn} disabled={busy || !tv.enabled} onChange={(on: boolean) => void save("tvTurnOn", on)} />
      <ToggleField bottomSeparator="none" label={words.turnOff} description={words.turnOffHint} checked={tv.turnOff} disabled={busy || !tv.enabled} onChange={(on: boolean) => void save("tvTurnOff", on)} />
      <DropdownItem bottomSeparator="none" label={words.input} disabled={busy || !tv.enabled} selectedOption={tv.input}
        rgOptions={TV_INPUTS.map(input => ({ data: input, label: tvInputLabel(input) }))} onChange={(option: { data: string }) => { if (option.data !== tv.input) void save("tvInput", option.data); }} />
    </> : null}
    <DialogButton className="core-tv-pair" disabled={busy} onClick={() => { openTvPairing(locale, () => load()); }}>{tv?.paired ? words.pairAgain : words.pair}</DialogButton>
  </Focusable>;
}
