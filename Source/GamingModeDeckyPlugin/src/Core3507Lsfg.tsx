import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { TbChevronRight, TbSparkles } from "react-icons/tb";
import { lsfgCopy, lsfgRequest, lsfgValue, nextMultiplier, parseLsfgQuick, type LsfgQuick } from "./core3507Living";
import { recheckOverlayLsfg } from "./coreQuickOverlay";

// Eternal Core 3.5.7 (Mark V milestone 5; docs/eternal/GAME-SETTINGS.md "3.5.7 In game"): Lossless Scaling from Quick
// Access > Core while a game runs. Two Option B rows (the panel's own row look: starfield, crimson, the #4B545D focus
// plate, never Steam's blue): "Lossless Scaling" (On / Off, with the multiplier) and "Frame generation" (a press steps the
// multiplier: 2x, 3x, 4x) while the profile is on and its generation offers a choice. Both write the running game's own
// profile through main.py core_lsfg_quick_set, which applies it now through the existing headless path; the overlay's
// pill follows at once. Shown only when Lossless Scaling is installed. Added latency appears in the value only when a
// real source measured it (none does yet).
const { DialogButton } = DFL as any;
const { useEffect, useState } = React;

export function LsfgInGameRows({ appId, locale }: { appId: number; locale: string }) {
  const words = lsfgCopy(locale);
  const [state, setState] = useState<LsfgQuick | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void call<[number], unknown>("core_lsfg_quick", appId).then(answer => { if (alive) setState(parseLsfgQuick(answer)); }).catch(() => { if (alive) setState(null); });
    return () => { alive = false; };
  }, [appId]);
  if (!state || !state.found) return null;
  const send = (what: "toggle" | "multiplier") => {
    const request = lsfgRequest(state, what);
    if (!request || busy) return;
    setBusy(true); setFailed(false);
    setState(current => current ? (what === "toggle" ? { ...current, on: !current.on } : { ...current, multiplier: nextMultiplier(current) ?? current.multiplier }) : current);
    void call<[Record<string, unknown>], unknown>("core_lsfg_quick_set", request).then(answer => {
      const next = parseLsfgQuick(answer);
      if (next) setState(next);
      setFailed(!next || !next.ok);
      recheckOverlayLsfg();
    }).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const row = (key: string, label: string, value: string, onClick: () => void) =>
    <DialogButton key={key} className="ph-quick-row" data-core-quick={key} data-core-lsfg-busy={busy ? "true" : undefined} onClick={onClick}>
      <TbSparkles /><span className="ph-quick-name">{label}</span>
      <span className="ph-quick-value" data-core-quick-value={key}><span className="ph-quick-value-text">{busy ? words.busy : value}</span><TbChevronRight className="ph-quick-chevron" aria-hidden="true" /></span>
    </DialogButton>;
  return <>
    {row("lsfg", words.title, lsfgValue(state, words), () => send("toggle"))}
    {state.on && nextMultiplier(state) ? row("lsfg-multiplier", words.multiplier, state.multiplier.replace("x", "×"), () => send("multiplier")) : null}
    {failed ? <div className="ph-quick-caption" data-core-quick="lsfg-failed">{words.failed}</div> : null}
  </>;
}
