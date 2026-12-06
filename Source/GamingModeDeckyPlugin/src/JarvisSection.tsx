import { DFL, SP_REACT as React, toaster } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, CORE_STATUS, coreFocus } from "./corePalette";
import { combosLine, errorLine, historyLines, jarvisCopy, statusLine, statusTone, type JarvisState } from "./jarvisReport";
import type { JarvisRuntime } from "./jarvisRuntime";
import { jarvisTabCopy, jarvisTapLine } from "./jarvisTabLocale";
import { subscribeJarvisFocus, takeJarvisFocus, type Presence } from "./jarvisPresence";
import { CoreStars } from "./CoreStars";
import { SmallFamilyMark } from "./coreMarks";

// Eternal Core: Jarvis in Quick Access > Core and on its own full page (docs/eternal/JARVIS.md). Type with Steam's
// keyboard (swipe typing applies), dictate into the field, talk to Jarvis, or ask about the screen. The agent does the
// work (MarkIIIHost.Jarvis.cs); the combos and push-to-talk flow are jarvisRuntime.ts. Nothing is sent until asked.
const { PanelSection, PanelSectionRow, Focusable, TextField, DialogButton, Navigation } = DFL as any;
const { black: BLACK, steel: STEEL, gunmetal: GUNMETAL, gunmetalRaised: RAISED, white: WHITE, crimson: CRIMSON, crimsonText: CRIMSON_TEXT, hint: HINT, text: TEXT } = CORE;

export const JARVIS_ROUTE = "/core-jarvis";

let runtime: JarvisRuntime | undefined;
export function setJarvisRuntime(value: JarvisRuntime | undefined) { runtime = value; }
// 3.4.3: the Quick panel's "Talk to Jarvis" row.
export const jarvisRuntime = () => runtime;
let presence: Presence | undefined;
export function setJarvisPresence(value: Presence | undefined) { presence = value; }

const style = `
.core-jarvis-setup-drawer{display:flex;flex-direction:column;gap:8px;margin-top:6px}
/* 3.4.12 (3.4.11 tour 55): the Setup button is set like every other button (sentence case, Core's control radius), not in
   spaced capitals. */
.core-jarvis-setup-row{min-height:36px!important;padding:6px 12px!important;font-size:14px!important;letter-spacing:0;text-transform:none;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;border-radius:${CORE_RADII.control}px!important}
.core-jarvis{background:transparent;border-radius:8px;padding:6px 0;display:flex;flex-direction:column;gap:8px;width:100%}
/* 3.4.11 (3.4.10 tour 55: three left edges, 12 px status and hints, 2 px label, 0 px buttons): one edge. */
.core-jarvis-status{padding:0 2px;font-size:12px;line-height:1.4}
.core-jarvis-log{display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;padding:0 2px}
.core-jarvis.full .core-jarvis-log{max-height:none}
.core-jarvis-turn{background:${GUNMETAL};border-radius:6px;padding:8px 12px;font-size:13px;line-height:1.45;color:${TEXT};outline:none;white-space:pre-wrap}
.core-jarvis-turn.user{background:${BLACK};border:1px solid ${RAISED};color:${STEEL}}
.core-jarvis-turn.gpfocus,.core-jarvis-turn:focus-visible{${coreFocus("row", { important: true })}}
.core-jarvis-who{display:block;font-size:11px;font-weight:600;color:${HINT};margin-bottom:2px;text-transform:uppercase;letter-spacing:.04em}
.core-jarvis-buttons{display:flex;flex-wrap:wrap;gap:6px}
.core-jarvis-buttons > *{flex:1 1 30%;min-width:0}
.core-jarvis-buttons .DialogButton,.core-jarvis-buttons button{min-width:0!important;padding:8px 6px!important;font-size:12px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
.core-jarvis-live{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:6px;background:${BLACK};border:1px solid ${CRIMSON};color:${CRIMSON_TEXT};font-size:13px;font-weight:600}
.core-jarvis-dot{width:10px;height:10px;border-radius:50%;background:${CRIMSON};flex:none}
.core-jarvis-hint{padding:0 2px;font-size:12px;line-height:1.45;color:${HINT}!important}
.core-jarvis-label{padding:0 2px;font-size:12px;line-height:1.4;color:${HINT}}
.core-jarvis .DialogButton:disabled,.core-jarvis .DialogButton.Disabled,.core-jarvis .DialogButton[disabled]{background:${GUNMETAL}!important;color:${HINT}!important;opacity:1!important}
.core-jarvis-screen{border-left:3px solid ${CRIMSON}}
.core-jarvis-last{border-left:3px solid ${CRIMSON}}
.core-jarvis-ask{display:grid;grid-template-columns:1fr auto;gap:6px;align-items:stretch}
.core-jarvis-ask > *{display:flex;flex-direction:column;justify-content:center;min-width:0}
.core-jarvis-ask .DialogButton,.core-jarvis-ask button{height:100%!important;margin:0!important}
.core-jarvis-ask .gamepaddialog_Field,.core-jarvis-ask [class*="Field"]{padding-top:0!important;padding-bottom:0!important;margin:0!important}
.core-jarvis-ask .DialogButton,.core-jarvis-ask button{min-width:0!important;padding:8px 12px!important;font-size:12px!important}
`;

// Eternal Core (DECKY-4.md): [class*="Field"] through Steam's class map, for the ES-module client's hashed classes.
const jarvisStyle = (): string => (DFL as any).coreClassSelectors?.(style) ?? style;

function useJarvisState(): [JarvisState | null | undefined, () => void] {
  const [state, setState] = React.useState<JarvisState | null | undefined>(undefined);
  const load = React.useCallback(() => {
    call<[], JarvisState>("core_jarvis_state")
      .then(value => setState(value && typeof value === "object" && "status" in value ? value : null))
      .catch(() => setState(null));
  }, []);
  React.useEffect(() => {
    load();
    const timer = window.setInterval(load, 3000);
    const unsubscribe = runtime?.subscribe(load);
    return () => { window.clearInterval(timer); unsubscribe?.(); };
  }, [load]);
  return [state, load];
}

// 3.4.3 (E4, the owner's 3.4.2 review): Jarvis is set up from the TV, never the desktop. While the Home Assistant token
// (or, for the Claude backend and the screen helper, the Anthropic key) is missing or refused, a field takes it: A opens
// Steam's on-screen keyboard. Saved through the agent (sealed, never shown again); the field goes once it is saved.
const SETUP_WORDS: Record<string, { token: string; key: string; save: string; failed: string; setup: string; needed: string; notSetUp: string }> = {
  en: { token: "Home Assistant token", key: "Anthropic key", save: "Save", failed: "Couldn't save it. Check Core's service is running, then try again.", setup: "Setup", needed: "needs a key", notSetUp: "Not set up yet: open Setup below." },
  it: { token: "Token di Home Assistant", key: "Chiave di Anthropic", save: "Salva", failed: "Impossibile salvarlo. Controlla che il servizio di Core sia attivo, poi riprova.", setup: "Configurazione", needed: "manca una chiave", notSetUp: "Non ancora configurato: apri Configurazione qui sotto." },
  es: { token: "Token de Home Assistant", key: "Clave de Anthropic", save: "Guardar", failed: "No se pudo guardar. Comprueba que el servicio de Core esté en marcha e inténtalo de nuevo.", setup: "Configuración", needed: "falta una clave", notSetUp: "Aún sin configurar: abre Configuración abajo." },
  fr: { token: "Jeton Home Assistant", key: "Clé Anthropic", save: "Enregistrer", failed: "Impossible de l'enregistrer. Vérifie que le service de Core tourne, puis réessaie.", setup: "Configuration", needed: "clé manquante", notSetUp: "Pas encore configuré : ouvre Configuration ci-dessous." },
  de: { token: "Home-Assistant-Token", key: "Anthropic-Schlüssel", save: "Speichern", failed: "Konnte nicht gespeichert werden. Prüfe, ob der Core-Dienst läuft, und versuche es erneut.", setup: "Einrichtung", needed: "Schlüssel fehlt", notSetUp: "Noch nicht eingerichtet: öffne unten die Einrichtung." },
  pt: { token: "Token do Home Assistant", key: "Chave da Anthropic", save: "Salvar", failed: "Não foi possível salvar. Verifique se o serviço do Core está em execução e tente de novo.", setup: "Configuração", needed: "falta uma chave", notSetUp: "Ainda não configurado: abra Configuração abaixo." },
  uk: { token: "Токен Home Assistant", key: "Ключ Anthropic", save: "Зберегти", failed: "Не вдалося зберегти. Перевірте, чи працює служба Core, і спробуйте ще раз.", setup: "Налаштування", needed: "потрібен ключ", notSetUp: "Ще не налаштовано: відкрийте Налаштування нижче." },
  ru: { token: "Токен Home Assistant", key: "Ключ Anthropic", save: "Сохранить", failed: "Не удалось сохранить. Проверьте, что служба Core запущена, и повторите.", setup: "Настройка", needed: "нужен ключ", notSetUp: "Ещё не настроено: откройте Настройку ниже." },
  zh: { token: "Home Assistant 令牌", key: "Anthropic 密钥", save: "保存", failed: "无法保存。请确认 Core 的服务正在运行，然后重试。", setup: "设置", needed: "需要密钥", notSetUp: "尚未设置：请打开下方的设置。" },
  ja: { token: "Home Assistant のトークン", key: "Anthropic のキー", save: "保存", failed: "保存できませんでした。Core のサービスが動作しているか確認して、もう一度お試しください。", setup: "セットアップ", needed: "キーが必要です", notSetUp: "まだ設定されていません：下のセットアップを開いてください。" },
  ko: { token: "Home Assistant 토큰", key: "Anthropic 키", save: "저장", failed: "저장하지 못했습니다. Core 서비스가 실행 중인지 확인한 뒤 다시 시도하세요.", setup: "설정", needed: "키가 필요합니다", notSetUp: "아직 설정되지 않았습니다: 아래 설정을 여세요." },
  hi: { token: "Home Assistant टोकन", key: "Anthropic कुंजी", save: "सहेजें", failed: "सहेजा नहीं जा सका। देखें कि Core की सेवा चल रही है, फिर कोशिश करें।", setup: "सेटअप", needed: "कुंजी चाहिए", notSetUp: "अभी सेट अप नहीं है: नीचे सेटअप खोलें।" },
};
export function jarvisSetupWords(locale: string) {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return SETUP_WORDS[language === "ua" ? "uk" : language] ?? SETUP_WORDS.en;
}
// Which secret the panel asks for now, if any: the token (Home Assistant backend) or the key (Claude backend, or the
// screen helper without one).
export function jarvisSetupNeeds(state: { status?: string; backend?: string; screenHelper?: boolean } | null | undefined): Array<"haToken" | "anthropicKey"> {
  if (!state) return [];
  const out: Array<"haToken" | "anthropicKey"> = [];
  const missing = state.status === "not-set-up" || state.status === "token-refused" || state.status === "key-refused";
  if (missing && state.backend !== "claude") out.push("haToken");
  if ((missing && state.backend === "claude") || state.screenHelper !== true) out.push("anthropicKey");
  return out;
}
function SetupField({ name, locale, onSaved }: { name: "haToken" | "anthropicKey"; locale: string; onSaved: () => void }) {
  const words = jarvisSetupWords(locale);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const save = async () => {
    if (!value.trim() || busy) return;
    setBusy(true); setFailed(false);
    const answer = await call<[string, string], { ok?: boolean }>("core_jarvis_secret", name, value.trim()).catch(() => undefined);
    setBusy(false);
    if (answer?.ok) { setValue(""); onSaved(); } else setFailed(true);
  };
  return <Focusable className="core-jarvis-setup" flow-children="column" data-core-jarvis-setup={name}>
    <TextField label={name === "haToken" ? words.token : words.key} bIsPassword={true} value={value} disabled={busy}
      onChange={(event: any) => setValue(String(event?.target?.value ?? "").slice(0, 4096))}
      onKeyDown={(event: any) => { if (event?.key === "Enter") void save(); }} />
    <DialogButton disabled={busy || !value.trim()} onClick={() => void save()}>{words.save}</DialogButton>
    {failed ? <div className="core-jarvis-hint" role="status">{words.failed}</div> : null}
  </Focusable>;
}

// 3.4.5 (approved): the secrets sit in a "Setup" drawer at the bottom, collapsed: asking and talking lead the panel. The
// row says when something is missing; opened, it holds both fields (masked; values never kept in state after a save,
// never logged). With both set it is only the small row.
function SetupDrawer({ state, locale, onSaved }: { state: any; locale: string; onSaved: () => void }) {
  const words = jarvisSetupWords(locale);
  const [open, setOpen] = React.useState(false);
  const needs = jarvisSetupNeeds(state);
  return <Focusable className="core-jarvis-setup-drawer" flow-children="column" data-core-jarvis-drawer={open ? "open" : "closed"}>
    <DialogButton className="core-jarvis-setup-row" onClick={() => setOpen(!open)} aria-expanded={open}>
      {needs.length ? `${words.setup} · ${words.needed}` : words.setup}</DialogButton>
    {open ? <>
      <SetupField name="haToken" locale={locale} onSaved={onSaved} />
      {/* 3.4.6 (queue 17): the screen helper's line lives here, right above the key it asks for. */}
      {state?.screenHelper !== true ? <div className="core-jarvis-hint">{jarvisCopy(locale).helperOff}</div> : null}
      <SetupField name="anthropicKey" locale={locale} onSaved={onSaved} />
    </> : null}
  </Focusable>;
}

// layout: "section" (inside Quick Access > Core), "page" (the full page) or "tab" (Jarvis's own Quick Access tab:
// the input first, then What's on screen?, the hold-to-talk hint, the last answer and the chat).
export function JarvisPanel({ locale, full = false, tab = false }: { locale: string; full?: boolean; tab?: boolean }) {
  const text = jarvisCopy(locale);
  const tabText = jarvisTabCopy(locale);
  const field = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!tab) return;
    const focus = () => { if (takeJarvisFocus()) window.setTimeout(() => { try { field.current?.querySelector("input")?.focus(); } catch { /* Gone. */ } }, 60); };
    focus();
    return subscribeJarvisFocus(focus);
  }, [tab]);
  const [state, reload] = useJarvisState();
  const [draft, setDraft] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [screenText, setScreenText] = React.useState<{ text: string; more: boolean } | null>(null);
  const [, setTick] = React.useState(0);
  React.useEffect(() => runtime?.subscribe(() => setTick((value: number) => value + 1)), []);
  if (state === undefined) return null;
  if (state && state.enabled === false) return full ? <div className="core-jarvis-hint">{text.stOff}</div> : null;
  const live = runtime?.snapshot();
  const listening = live?.listening ?? (state?.listening?.active ? (state.listening.mode as "dictate" | "talk") : null);
  const screen = screenText ?? (state?.screen?.text ? { text: state.screen.text, more: state.screen.more === true } : null);
  const turns = historyLines(state, full ? 30 : 6);
  const lastAnswer = [...turns].reverse().find(turn => turn.role === "assistant")?.text;
  const toast = (body: string) => toaster.toast({ title: text.title, body });

  const send = async () => {
    const message = draft.trim();
    if (!message || pending) return;
    setPending(true);
    const answer = await call<[string, boolean], { ok?: boolean; text?: string; error?: string }>("core_jarvis_chat", message, false).catch(() => undefined);
    setPending(false);
    if (answer?.text) { setDraft(""); presence?.ready(); }
    else toast(errorLine(answer?.error ?? "unreachable", locale));
    reload();
  };
  const dictate = async () => {
    if (!runtime) return;
    if (listening === "dictate") {
      const answer = await runtime.stop({ intoField: true });
      if (answer?.ok && answer.text) setDraft((value: string) => (value ? `${value} ${answer.text}` : answer.text!));
    } else await runtime.start("dictate");
  };
  const talk = async () => {
    if (!runtime) return;
    if (listening === "talk") { await runtime.stop(); reload(); } else await runtime.start("talk");
  };
  const askScreen = async () => {
    if (!runtime) return;
    // Quick Access closes first, so the screenshot shows the game rather than this panel.
    try { Navigation?.CloseSideMenus?.(); } catch { /* Already closed. */ }
    await new Promise(resolve => window.setTimeout(resolve, 700));
    const answer = await runtime.screen(draft.trim());
    if (answer?.ok && answer.text) { setScreenText({ text: answer.text, more: answer.more === true }); setDraft(""); }
  };
  const more = async () => {
    const answer = await call<[], { ok?: boolean; text?: string; error?: string }>("core_jarvis_screen_more").catch(() => undefined);
    if (answer?.ok && answer.text) setScreenText({ text: answer.text, more: false });
    else toast(errorLine(answer?.error, locale));
  };
  const speak = (value: string) => { void call<[string], unknown>("core_jarvis_speak", value).catch(() => undefined); };
  const clear = async () => {
    await call<[], unknown>("core_jarvis_clear").catch(() => undefined);
    setScreenText(null);
    reload();
  };
  const openPage = () => {
    try { Navigation?.Navigate?.(JARVIS_ROUTE); Navigation?.CloseSideMenus?.(); } catch { /* Router unavailable. */ }
  };
  const tone = statusTone(state);
  // 3.4.6 (queue 17): the fields are inside the collapsed Setup now: not set up, the status says where, in one line.
  const status = state?.status === "not-set-up" ? jarvisSetupWords(locale).notSetUp : statusLine(state, locale);
  const input = (
    <div ref={field}>
      <TextField value={draft} onChange={(event: any) => setDraft(String(event?.target?.value ?? "").slice(0, 2000))} />
    </div>
  );
  if (tab) {
    const tapLine = jarvisTapLine(state, locale);
    return (
      <Focusable className="core-jarvis tab" flow-children="column">
        <style>{jarvisStyle()}</style>
        <div className="core-jarvis-status" role="status" style={{ color: CORE_STATUS[tone] }}>{status}</div>
        <div className="core-jarvis-label">{text.placeholder}</div>
        <Focusable className="core-jarvis-ask" flow-children="row">
          {input}
          <DialogButton onClick={send} disabled={!draft.trim() || pending}>{text.send}</DialogButton>
        </Focusable>
        <Focusable className="core-jarvis-buttons" flow-children="row">
          <DialogButton onClick={askScreen} disabled={state?.screenHelper !== true}>{text.screen}</DialogButton>
          <DialogButton onClick={talk} style={listening === "talk" ? { background: CRIMSON, color: WHITE } : undefined}>{listening === "talk" ? text.talkStop : text.talk}</DialogButton>
        </Focusable>
        {listening && <div className="core-jarvis-live" role="status"><span className="core-jarvis-dot" />{text.listening}</div>}
        {(pending || live?.working) && <div className="core-jarvis-hint">{text.thinking}</div>}
        {tapLine && <div className="core-jarvis-hint">{tapLine}</div>}
        {lastAnswer && (
          <Focusable className="core-jarvis-turn core-jarvis-last" noFocusRing={true} onActivate={() => speak(lastAnswer)}>
            <span className="core-jarvis-who">{tabText.last}</span>{lastAnswer}
          </Focusable>
        )}
        <div className="core-jarvis-log">
          {screen && (
            <Focusable className="core-jarvis-turn core-jarvis-screen" noFocusRing={true} onActivate={() => speak(screen.text)}>
              <span className="core-jarvis-who">{text.screen}</span>{screen.text}
            </Focusable>
          )}
          {turns.map((turn, index) => (
            <Focusable key={index} className={`core-jarvis-turn ${turn.role}`} noFocusRing={true} onActivate={() => { if (turn.role === "assistant") speak(turn.text); }}>
              <span className="core-jarvis-who">{turn.role === "user" ? text.you : text.title}</span>{turn.text}
            </Focusable>
          ))}
        </div>
        <Focusable className="core-jarvis-buttons" flow-children="row">
          {screen?.more && <DialogButton onClick={more}>{text.more}</DialogButton>}
          <DialogButton onClick={dictate} style={listening === "dictate" ? { background: CRIMSON, color: WHITE } : undefined}>{listening === "dictate" ? text.dictateStop : text.dictate}</DialogButton>
          <DialogButton onClick={clear}>{text.clear}</DialogButton>
          <DialogButton onClick={openPage}>{text.page}</DialogButton>
        </Focusable>
        <div className="core-jarvis-hint">{text.hint}</div>
        <SetupDrawer state={state} locale={locale} onSaved={reload} />
      </Focusable>
    );
  }

  const body = (
    <Focusable className={`core-jarvis${full ? " full" : ""}`} flow-children="column">
      <style>{jarvisStyle()}</style>
      <div className="core-jarvis-status" role="status" style={{ color: CORE_STATUS[tone] }}>{status}</div>
      <div className="core-jarvis-label">{text.placeholder}</div>
      {input}
      <Focusable className="core-jarvis-buttons" flow-children="row">
        <DialogButton onClick={send} disabled={!draft.trim() || pending}>{text.send}</DialogButton>
        <DialogButton onClick={talk} style={listening === "talk" ? { background: CRIMSON, color: WHITE } : undefined}>{listening === "talk" ? text.talkStop : text.talk}</DialogButton>
        <DialogButton onClick={dictate} style={listening === "dictate" ? { background: CRIMSON, color: WHITE } : undefined}>{listening === "dictate" ? text.dictateStop : text.dictate}</DialogButton>
        <DialogButton onClick={askScreen} disabled={state?.screenHelper !== true}>{text.screen}</DialogButton>
      </Focusable>
      {listening && <div className="core-jarvis-live" role="status"><span className="core-jarvis-dot" />{text.listening}</div>}
      {(pending || live?.working) && <div className="core-jarvis-hint">{text.thinking}</div>}
      <div className="core-jarvis-log">
        {turns.map((turn, index) => (
          <Focusable key={index} className={`core-jarvis-turn ${turn.role}`} noFocusRing={true} onActivate={() => { if (turn.role === "assistant") speak(turn.text); }}>
            <span className="core-jarvis-who">{turn.role === "user" ? text.you : text.title}</span>{turn.text}
          </Focusable>
        ))}
        {screen && (
          <Focusable className="core-jarvis-turn core-jarvis-screen" noFocusRing={true} onActivate={() => speak(screen.text)}>
            <span className="core-jarvis-who">{text.screen}</span>{screen.text}
          </Focusable>
        )}
      </div>
      <Focusable className="core-jarvis-buttons" flow-children="row">
        {screen?.more && <DialogButton onClick={more}>{text.more}</DialogButton>}
        {lastAnswer && <DialogButton onClick={() => speak(lastAnswer)}>{text.speak}</DialogButton>}
        <DialogButton onClick={clear}>{text.clear}</DialogButton>
        {!full && <DialogButton onClick={openPage}>{text.page}</DialogButton>}
      </Focusable>
      <div className="core-jarvis-hint">{combosLine(state, locale)}</div>
      <div className="core-jarvis-hint">{text.hint}</div>
      <SetupDrawer state={state} locale={locale} onSaved={reload} />
    </Focusable>
  );
  return full ? body : (
    <PanelSection title={text.title}>
      <PanelSectionRow>{body}</PanelSectionRow>
    </PanelSection>
  );
}

export function JarvisSection({ locale }: { locale: string }) {
  return <JarvisPanel locale={locale} />;
}

// Jarvis's own Quick Access tab (Core UI phase 1). The locale follows Steam's, read when the tab renders.
export function JarvisTab({ locale }: { locale: () => string }) {
  return <div style={{ padding: "8px 12px 16px", boxSizing: "border-box" }}><JarvisPanel locale={locale()} tab={true} /></div>;
}

// The tab's icon and the panel's header mark. 3.4.8 (queue 60, design spec 3): Jarvis's locked family logo, never a
// hand-drawn orb. 3.4.14 (3.4.13 tour 55: at 24 to 28 px the emblem alone, the voice core in its bezel, read as a
// sparkle orb on the TV): below GLYPH_BELOW_PX (32) both draw the voice core's glyph, its five cyan bars filling the box
// with the centre bar brightest and no bezel (FAMILY_GLYPHS.jarvis, generated from the same heart); larger, the emblem.
export function JarvisOrbIcon() {
  return <SmallFamilyMark branch="jarvis" size={24} style={{ width: "1em", height: "1em" }} />;
}
export function JarvisMark({ size = 28 }: { size?: number }) {
  return <SmallFamilyMark branch="jarvis" size={size} />;
}

// The full page (Decky route): the same panel with the whole session, on AMOLED black.
export function JarvisPage({ locale }: { locale: () => string }) {
  return (
    <div style={{ background: BLACK, color: WHITE, minHeight: "100%", boxSizing: "border-box", padding: "56px 64px 40px", overflowY: "auto", height: "100%", position: "relative", isolation: "isolate" }}>
      <CoreStars />
      <div style={{ maxWidth: 900, margin: "0 auto" }}>
        <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>{jarvisCopy(locale()).title}</div>
        <JarvisPanel locale={locale()} full={true} />
      </div>
    </div>
  );
}
