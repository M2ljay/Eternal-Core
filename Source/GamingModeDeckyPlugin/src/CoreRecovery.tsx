// Eternal Core 3.5.7 (Mark V resilience): Core's recovery screen. Wraps each of Core's own pages and Quick Access tabs
// (index.tsx withCoreRecovery); the words, the one fix and the log line are in coreRecoveryWords.ts.
import { DFL, SP_REACT as React } from "./decky";
import { CORE } from "./corePalette";
import { recoveryFix, recoveryLogLine, recoveryWords, type RecoveryFix } from "./coreRecoveryWords";

type Props = React.PropsWithChildren<{ page: string; locale?: () => string | undefined; goHome?: () => void }>;
type State = { failed: boolean; fix: RecoveryFix; generation: number; retriedAt?: number };

export class CoreRecovery extends React.Component<Props, State> {
  state: State = { failed: false, fix: "retry", generation: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    try { console.warn(recoveryLogLine(this.props.page, error)); } catch { /* Logged nowhere, shown anyway. */ }
    this.setState(state => ({ fix: recoveryFix(Date.now(), state.retriedAt) }));
  }
  private act = () => {
    if (this.state.fix === "home") {
      try { if (this.props.goHome) this.props.goHome(); else (DFL as any).Navigation?.Navigate?.("/library/home"); } catch { /* Steam's own B still backs out. */ }
      this.setState(state => ({ failed: false, fix: "retry", generation: state.generation + 1, retriedAt: undefined }));
      return;
    }
    this.setState(state => ({ failed: false, generation: state.generation + 1, retriedAt: Date.now() }));
  };
  render() {
    if (!this.state.failed) return <React.Fragment key={this.state.generation}>{this.props.children}</React.Fragment>;
    let locale: string | undefined;
    try { locale = this.props.locale?.(); } catch { locale = undefined; }
    const words = recoveryWords(locale);
    const Focusable = (DFL as any).Focusable ?? "div";
    const button = { background: CORE.crimson, color: CORE.white, border: 0, borderRadius: 8, padding: "10px 22px", fontSize: 16, fontWeight: 600, cursor: "pointer" };
    return (
      <div data-core-recovery={this.props.page} style={{ background: CORE.black, color: CORE.text, minHeight: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 32, boxSizing: "border-box" }}>
        <div style={{ background: CORE.gunmetal, border: `1px solid ${CORE.gunmetalRaised}`, borderRadius: 12, padding: "28px 32px", maxWidth: 520, textAlign: "center" }}>
          <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke={CORE.crimson} strokeWidth="3" /><circle cx="20" cy="20" r="4" fill={CORE.platinum} /></svg>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 12, color: CORE.white }}>{words.title}</div>
          <div style={{ fontSize: 15, marginTop: 8, color: CORE.hint }}>{this.state.fix === "home" ? words.again : words.line}</div>
          <Focusable style={{ marginTop: 20, display: "flex", justifyContent: "center" }} flow-children="horizontal">
            <button type="button" className="core-recovery-fix" style={button} onClick={this.act}>{this.state.fix === "home" ? words.home : words.retry}</button>
          </Focusable>
        </div>
      </div>
    );
  }
}

export function withCoreRecovery(page: string, node: React.ReactNode, locale?: () => string | undefined): React.ReactElement {
  return <CoreRecovery page={page} locale={locale}>{node}</CoreRecovery>;
}
