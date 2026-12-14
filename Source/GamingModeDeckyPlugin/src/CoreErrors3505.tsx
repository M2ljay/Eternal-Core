// Eternal Core 3.5.5: plain-English error toasts, drawn (core3505Errors.ts: catalogue, redaction, reporter; core3505ErrorsRuntime.ts:
// the wiring). Core's toast window takes no input, so Ask Jarvis lives where the controller can reach it:
// - Quick Access > Core: a card at the top while a problem from the last ten minutes is not dismissed (its line, its code,
//   Ask Jarvis, Dismiss);
// - Settings > Core > Health > Status: Recent problems, each with Details (the page, what Core was doing, how often, the
//   redacted raw text) and Ask Jarvis, whose answer shows under the entry.
import { DFL, SP_REACT as React } from "./decky";
import { coreFocus } from "./corePalette";
import { errorLine3505, errorWords3505, errors3505Css, type ErrorEntry } from "./core3505Errors";
import { askJarvisAbout, errorReporter } from "./core3505ErrorsRuntime";

const { Focusable, DialogButton } = DFL as any;
let sheet: string | undefined;
function Sheet() {
  sheet ??= errors3505Css({ focusUnder: coreFocus("under", { important: true }) });
  return <style data-core-sheet="errors-3505">{sheet}</style>;
}
function useErrors(): number {
  const reporter = errorReporter();
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => reporter.subscribe(() => setTick((n: number) => n + 1)), [reporter]);
  React.useEffect(() => { const timer = window.setInterval(() => setTick((n: number) => n + 1), 30_000); return () => window.clearInterval(timer); }, []);
  return tick;
}

export function ErrorCard3505({ locale }: { locale: string }) {
  useErrors();
  const words = errorWords3505(locale);
  const entry = errorReporter().latest();
  const [asking, setAsking] = React.useState(false);
  if (!entry) return null;
  const ask = () => { if (asking) return; setAsking(true); void askJarvisAbout(entry).finally(() => setAsking(false)); };
  return <Focusable className="core-err-card" flow-children="column" data-core-error-card={entry.code} role="status">
    <Sheet />
    <span className="core-err-line">{errorLine3505(entry.key, entry.code, locale)}</span>
    <span className="core-err-code">{words.code} {entry.code}{entry.count > 1 ? ` · ${words.seen.replace("{n}", String(entry.count))}` : ""}</span>
    <Focusable className="core-err-actions" flow-children="row">
      <DialogButton className="core-err-action" data-core-error-action="ask" disabled={asking} onClick={ask}>{asking ? words.asking : words.askJarvis}</DialogButton>
      <DialogButton className="core-err-action" data-core-error-action="dismiss" onClick={() => errorReporter().dismiss(entry.id)}>{words.dismiss}</DialogButton>
    </Focusable>
  </Focusable>;
}

function when(at: number): string {
  try { return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}
function RecentItem({ entry, locale }: { entry: ErrorEntry; locale: string }) {
  const words = errorWords3505(locale);
  const [open, setOpen] = React.useState(false);
  const [answer, setAnswer] = React.useState<string | undefined>(undefined);
  const [asking, setAsking] = React.useState(false);
  const ask = () => { if (asking) return; setAsking(true); void askJarvisAbout(entry).then(text => setAnswer(text ?? words.askFailed)).finally(() => setAsking(false)); };
  return <Focusable className="core-err-item" flow-children="column" data-core-error-item={entry.code}>
    <span className="core-err-line">{errorLine3505(entry.key, entry.code, locale)}</span>
    <span className="core-err-code">{when(entry.last)} · {words.code} {entry.code}{entry.count > 1 ? ` · ${words.seen.replace("{n}", String(entry.count))}` : ""}</span>
    {open ? <span className="core-err-code" data-core-error-details="">{[entry.page ? `${words.page}: ${entry.page}` : "", entry.action, entry.raw].filter(Boolean).join(" · ")}</span> : null}
    {answer ? <span className="core-err-answer" data-core-error-answer="">{answer}</span> : null}
    <Focusable className="core-err-actions" flow-children="row">
      <DialogButton className="core-err-action" data-core-error-action="details" aria-expanded={open} onClick={() => setOpen(!open)}>{words.details}</DialogButton>
      <DialogButton className="core-err-action" data-core-error-action="ask" disabled={asking} onClick={ask}>{asking ? words.asking : words.askJarvis}</DialogButton>
    </Focusable>
  </Focusable>;
}
// Settings > Core > Health > Status: the problems Core turned into toasts this session, newest first.
export function RecentErrors3505({ locale }: { locale: string }) {
  useErrors();
  const words = errorWords3505(locale);
  const recent = errorReporter().recent();
  return <Focusable className="core-err-list" flow-children="column" data-core-errors-3505={recent.length}>
    <Sheet />
    <div className="core-err-head">{words.recent}</div>
    {recent.length ? recent.slice(0, 12).map(entry => <RecentItem key={entry.id} entry={entry} locale={locale} />) : <span className="core-err-code">{words.none}</span>}
    {recent.length ? <Focusable className="core-err-actions" flow-children="row"><DialogButton className="core-err-action" data-core-error-action="clear" onClick={() => errorReporter().clear()}>{words.clear}</DialogButton></Focusable> : null}
  </Focusable>;
}
