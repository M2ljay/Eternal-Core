import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { controllerWakeLine, controllerWakeWords, parseControllerWake, type ControllerWakeView } from "./healthReport";

// Eternal Core 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): Settings > Controller (Dashboard, Quick Access and Steam
// Settings' Controller page draw the same body): "Wake the PC with a controller", on by default, with its one-line status
// (how many devices can wake the PC, or the plain reason they can't). Try again appears only when Core can fix it.
const { ToggleField, DialogButton, Focusable } = DFL as any;

export function ControllerWakeSetting({ locale }: { locale: string }) {
  const words = controllerWakeWords(locale);
  const [view, setView] = React.useState<ControllerWakeView | undefined>(undefined);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    const refresh = () => { void call<[], unknown>("core_controller_wake").then(answer => { const read = parseControllerWake(answer); if (alive && read) setView(read); }).catch(() => {}); };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const toggle = (on: boolean) => {
    setView(current => current ? { ...current, enabled: on, state: on ? "checking" : "off" } : current);
    void call<[boolean], unknown>("core_controller_wake_set", on).then(answer => { const read = parseControllerWake(answer); if (read) setView(read); }).catch(() => {});
  };
  const again = () => {
    setBusy(true);
    void call<[], unknown>("core_controller_wake_arm").then(answer => { const read = parseControllerWake(answer); if (read) setView(read); }).catch(() => {}).finally(() => setBusy(false));
  };
  const enabled = view?.enabled ?? true;
  return <Focusable data-core-controller-wake={view?.state ?? "checking"} flow-children="column">
    <ToggleField bottomSeparator="none" label={words.title} description={enabled ? controllerWakeLine(view, locale) : words.hint} checked={enabled} onChange={toggle} />
    {enabled && view?.fix ? <DialogButton className="ph-settings-action" disabled={busy || view.running} onClick={again}>{words.tryAgain}</DialogButton> : null}
  </Focusable>;
}
