import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, coreFocus } from "./corePalette";
import { CoreStars } from "./CoreStars";
import { CORE_OWN_DIALOG_ATTRIBUTE } from "./coreUiStyles";
import { parseWindowsUpdates, type WuInstalledItem, type WuState } from "./windowsUpdates";
import { RESTART_PROMPT_STORAGE_KEY, rememberJobItem, restartPromptDecision, restartPromptDelay, restartPromptText } from "./coreRestartPolicy";

// Eternal Core 3.4.10 (docs/eternal/CORE-UI.md, "Restart to finish (3.4.10)"): the restart prompt. A centred Core dialog
// in Big Picture when a Windows update, a driver or AMD's graphics driver finished and Windows needs a restart: black
// with the Starfield, a gunmetal edge, the title, one sentence naming what was installed, and Restart now / Tonight /
// Later in a row (the focus standard's line underneath). Later has the focus when it opens: an A press that was meant for
// the page underneath must never restart the PC (a game's unsaved progress, a download, a stream would go with it);
// B is Later too. Restart now is one press to the left. Watched from plugin load (startRestartPrompt), so it appears
// wherever the user is, once per job, never during a game (it waits for the game to end).
const { ModalRoot, DialogButton, Focusable, showModal } = DFL as any;

export const RESTART_PROMPT_ATTRIBUTE = "data-core-restart-prompt";

const css = `
[${RESTART_PROMPT_ATTRIBUTE}]{position:relative;isolation:isolate;overflow:hidden;box-sizing:border-box;width:min(640px,86vw);padding:30px 32px 26px;background:${CORE.black};border:1px solid ${CORE.gunmetal};border-radius:${CORE_RADII.panel}px;color:${CORE.steel};font-family:"Motiva Sans","Segoe UI",sans-serif}
[${RESTART_PROMPT_ATTRIBUTE}] canvas{position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
[${RESTART_PROMPT_ATTRIBUTE}] h2{margin:0 0 10px;font-size:24px;font-weight:700;line-height:1.2;color:${CORE.white};letter-spacing:0}
[${RESTART_PROMPT_ATTRIBUTE}] p{margin:0 0 24px;font-size:16px;line-height:1.5;color:${CORE.steel}}
[${RESTART_PROMPT_ATTRIBUTE}] .core-restart-error{margin:-12px 0 18px;font-size:14px;color:${CORE.crimsonText}}
[${RESTART_PROMPT_ATTRIBUTE}] .core-restart-actions{display:flex;gap:12px;justify-content:flex-start}
[${RESTART_PROMPT_ATTRIBUTE}] .DialogButton{flex:1 1 0;min-width:0;width:auto!important;height:48px;margin:0!important;border:0!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;filter:none!important;font-size:16px!important;font-weight:600!important}
[${RESTART_PROMPT_ATTRIBUTE}] .DialogButton.core-primary{background:${CORE.crimson}!important;color:${CORE.white}!important}
[${RESTART_PROMPT_ATTRIBUTE}] .DialogButton:is(.gpfocus,:focus-visible,:hover){${coreFocus("under", { important: true })}}
[${RESTART_PROMPT_ATTRIBUTE}] .DialogButton.core-primary:is(.gpfocus,:focus-visible,:hover){${coreFocus("under", { important: true, fill: CORE.crimson, bar: CORE.white })}}
[${RESTART_PROMPT_ATTRIBUTE}] .DialogButton[disabled]{opacity:.5}
`;

type Answer = "now" | "tonight" | "later";

export function CoreRestartPromptDialog({ state, locale, remembered, onAnswer, closeModal }: {
  state: WuState; locale: string; remembered: WuInstalledItem[]; onAnswer: (answer: Answer) => Promise<boolean>; closeModal?: () => void;
}) {
  const text = restartPromptText(state, locale, remembered);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const later = React.useRef<HTMLElement | null>(null);
  const answer = async (choice: Answer) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const ok = await onAnswer(choice).catch(() => false);
    setBusy(false);
    if (ok) closeModal?.(); else setFailed(true);
  };
  // Later takes the focus once the dialog is up (autoFocus where Steam's focus tree honours it, and a DOM focus as well).
  React.useEffect(() => {
    const timer = window.setTimeout(() => { try { later.current?.focus?.(); } catch { /* Steam keeps its own focus. */ } }, 60);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <ModalRoot closeModal={() => { void answer("later"); }} onCancel={() => { void answer("later"); }} bAllowFullSize={false}
      style={{ width: "auto", maxWidth: "none", boxSizing: "border-box", padding: 0, background: "transparent", boxShadow: "none" }}>
      <style>{css}</style>
      <div {...{ [RESTART_PROMPT_ATTRIBUTE]: "true", [CORE_OWN_DIALOG_ATTRIBUTE]: "restart" }} role="alertdialog" aria-label={text.title}>
        <CoreStars />
        <h2>{text.title}</h2>
        <p>{text.body}</p>
        {failed ? <div className="core-restart-error" role="status">{text.failed}</div> : null}
        <Focusable className="core-restart-actions" flow-children="row">
          <DialogButton className="core-primary" disabled={busy} onClick={() => { void answer("now"); }}>{text.now}</DialogButton>
          <DialogButton disabled={busy} onClick={() => { void answer("tonight"); }}>{text.tonight}</DialogButton>
          <DialogButton ref={later} autoFocus={true} disabled={busy} onClick={() => { void answer("later"); }}>{text.later}</DialogButton>
        </Focusable>
      </div>
    </ModalRoot>
  );
}

function readAnswered(): string | undefined {
  try { return window.localStorage?.getItem(RESTART_PROMPT_STORAGE_KEY) ?? undefined; } catch { return undefined; }
}
function writeAnswered(key: string): void {
  try { window.localStorage?.setItem(RESTART_PROMPT_STORAGE_KEY, key); } catch { /* Asks again after a reload: harmless. */ }
}
function steamGameRunning(): boolean {
  try { return Number((window as any).SteamUIStore?.MainRunningAppID ?? 0) > 0; } catch { return false; }
}

// Watches the agent's Windows updates state from plugin load until unload. Returns the stop function.
export function startRestartPrompt(locale: () => string): () => void {
  let stopped = false, timer = 0, open = false;
  let remembered: WuInstalledItem[] = [];
  let lastJobAt: string | undefined;
  const tick = async () => {
    timer = 0;
    if (stopped) return;
    let state: WuState | undefined;
    try { state = parseWindowsUpdates(await call<[], unknown>("core_windows_updates")); } catch { state = undefined; }
    if (stopped) return;
    if (state) {
      // A new job starts a fresh memory of what it installs.
      if (state.job.stage === "working" && state.job.at !== lastJobAt && state.job.progress === 0) remembered = [];
      lastJobAt = state.job.at;
      remembered = rememberJobItem(state, remembered);
    }
    const decision = restartPromptDecision(state, readAnswered(), steamGameRunning());
    if (!decision.show && decision.reason === "chosen" && decision.key) writeAnswered(decision.key);
    if (decision.show && state && !open && typeof showModal === "function" && ModalRoot) {
      open = true;
      const key = decision.key, shown = state, items = remembered;
      const onAnswer = async (choice: Answer): Promise<boolean> => {
        if (choice !== "later") {
          const value = await call<[string], any>("core_windows_updates_restart", choice).catch(() => undefined);
          if (value?.ok !== true) return false;
        }
        writeAnswered(key);
        open = false;
        return true;
      };
      try { showModal(<CoreRestartPromptDialog state={shown} locale={locale()} remembered={items} onAnswer={onAnswer} />); }
      catch { open = false; }
    }
    timer = window.setTimeout(() => { void tick(); }, restartPromptDelay(state, decision));
  };
  timer = window.setTimeout(() => { void tick(); }, 8000);
  return () => { stopped = true; if (timer) window.clearTimeout(timer); };
}
