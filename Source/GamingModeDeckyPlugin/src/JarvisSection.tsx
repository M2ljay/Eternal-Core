import { DFL, SP_REACT as React, toaster } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_QAM, CORE_RADII, CORE_STATUS, coreAlpha, coreFocus } from "./corePalette";
import { combosLine, errorLine, historyLines, jarvisCopy, statusLine, statusTone, type JarvisState } from "./jarvisReport";
import type { JarvisRuntime } from "./jarvisRuntime";
import { jarvisTabCopy, jarvisTapLine, jarvisKicker, jarvisTalkKeys, jarvisX21Copy } from "./jarvisTabLocale";
import { jarvisKickerStore } from "./coreQamHeader";
import { CORE_FOCUS, focusLineLayers } from "./coreFocus";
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

// 3.4.20 (X21, Gemini's Jarvis in Quick Access spec; decided: Jarvis's accent is cyan #39D0FF, Jarvis only; focus plates
// and lines stay crimson; the keycap and orb gradients are approved exceptions).
export const JARVIS_CYAN = CORE_QAM.jarvis;
export const JARVIS_ORB = { sizePx: 78, ringPx: 1.5, bars: [12, 22, 32, 22, 12], barPx: 4, listenMs: 560 } as const;
const X21_LINE = (lengthPx: number, heightPx: number, bottomPx: number) =>
  Object.entries(focusLineLayers(CORE.crimson, { lengthPx, heightPx, bottomPx })).map(([key, value]) => `${key}:${value}!important`).join(";");
const x21Style = `
.core-jarvis.x21{gap:10px;padding:2px 0 8px}
.core-jarvis-core{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 8px 10px;border-radius:10px;outline:none}
.core-jarvis-core.gpfocus,.core-jarvis-core:focus-visible{${coreFocus("under", { important: true })}}
.core-jarvis-orb{position:relative;display:flex;align-items:center;justify-content:center;gap:5px;width:${JARVIS_ORB.sizePx}px;height:${JARVIS_ORB.sizePx}px;border-radius:50%;box-sizing:border-box;
  background:radial-gradient(circle, ${coreAlpha(JARVIS_CYAN, 0.16)} 0%, transparent 72%);border:${JARVIS_ORB.ringPx}px solid ${coreAlpha(JARVIS_CYAN, 0.28)};transition:border-color 180ms ease-out, box-shadow 180ms ease-out}
.core-jarvis-orb-bar{display:block;width:${JARVIS_ORB.barPx}px;border-radius:2px;background:${JARVIS_CYAN};transform-origin:center}
.core-jarvis-orb[data-listening="true"]{border-color:${JARVIS_CYAN};box-shadow:0 0 26px ${coreAlpha(JARVIS_CYAN, 0.38)}}
/* The bars move only while Jarvis listens: no animation is attached at rest. */
.core-jarvis-orb[data-listening="true"] .core-jarvis-orb-bar{animation:core-jarvis-bars ${JARVIS_ORB.listenMs}ms ease-in-out infinite alternate}
@keyframes core-jarvis-bars{from{transform:scaleY(0.45)}to{transform:scaleY(1.28)}}
.core-jarvis-core[data-core-jarvis-core="muted"] .core-jarvis-orb{filter:grayscale(1);opacity:.45}
.core-jarvis-orb-label{font-size:14px;font-weight:600;color:${CORE.white};text-align:center}
.core-jarvis-keys{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px;font-size:12px;line-height:19px;color:${CORE_QAM.steel};text-align:center}
.core-pad-cap{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:19px;padding:0 6px;border-radius:5px;box-sizing:border-box;
  background:linear-gradient(180deg, ${CORE_QAM.capTop} 0%, ${CORE_QAM.capBottom} 100%);border:1px solid ${coreAlpha(CORE.white, 0.24)};border-bottom:2px solid ${coreAlpha(CORE.black, 0.6)};
  box-shadow:inset 0 1px 0 ${coreAlpha(CORE.white, 0.14)}, 0 1px 2px ${coreAlpha(CORE.black, 0.5)};font-size:9.5px;font-weight:800;color:${CORE_QAM.ink};line-height:1;letter-spacing:.02em}
.core-jarvis-transcript{display:flex;flex-direction:column;gap:6px;padding:9px 4px;border-top:1px solid ${coreAlpha(CORE.white, 0.07)};border-bottom:1px solid ${coreAlpha(CORE.white, 0.07)}}
.core-jarvis-transcript-user{font-size:12.5px;line-height:1.4;color:${CORE_QAM.steel};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.core-jarvis-transcript-reply{font-size:13px;line-height:1.45;color:${CORE_QAM.ink};padding-left:9px;border-left:2.5px solid ${JARVIS_CYAN};white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
html .core-jarvis.x21 .DialogButton:not(#core-x21).core-jarvis-action{display:flex!important;align-items:center;justify-content:space-between;gap:10px;width:100%!important;min-height:44px!important;margin:0!important;padding:0 12px 0 ${CORE_FOCUS.gutterPx}px!important;
  background:transparent!important;background-color:transparent!important;background-image:none!important;border:0!important;border-radius:5px!important;box-shadow:none!important;color:${CORE.steel}!important;font-size:14px!important;text-align:left}
html .core-jarvis.x21 .DialogButton:not(#core-x21).core-jarvis-action:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
html .core-jarvis.x21 .DialogButton:not(#core-x21).core-jarvis-action:disabled{opacity:.5!important;background:transparent!important}
.core-jarvis-action-hint{font-size:12px;color:${CORE_QAM.steel};white-space:nowrap}
.core-jarvis-action.gpfocus .core-jarvis-action-hint{color:${CORE.white}}
.core-jarvis-privacy{font-size:12.5px;line-height:1.45;color:${CORE_QAM.steel};text-align:center;padding:0 6px}
.core-jarvis-footer{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:4px}
html .core-jarvis.x21 .core-jarvis-footer .DialogButton:not(#core-x21){min-width:0!important;height:38px!important;min-height:38px!important;padding:0 6px!important;margin:0!important;border-radius:${CORE_RADII.control}px!important;
  background:${CORE.gunmetal}!important;background-color:${CORE.gunmetal}!important;background-image:none!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:13px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html .core-jarvis.x21 .core-jarvis-footer .DialogButton:not(#core-x21):is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};${X21_LINE(18, 2, 3)}}
.core-jarvis-title-kicker{margin-left:auto;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${JARVIS_CYAN};white-space:nowrap}
.core-jarvis-title-kicker[data-kicker="offline"]{color:${CORE_QAM.steel}}
@media (prefers-reduced-motion: reduce){.core-jarvis-orb[data-listening="true"] .core-jarvis-orb-bar{animation:none}.core-jarvis-orb{transition:none}}
`;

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
` + x21Style;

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
// 3.5.1: who answers (Home Assistant or Claude) and Home Assistant's address are set here, from the TV, and each secret's
// field says when it is stored (the value itself is never shown again).
const CONNECTION_WORDS: Record<string, { answers: string; address: string; saved: string; badAddress: string }> = {
  en: { answers: "Answers with", address: "Home Assistant address", saved: "saved", badAddress: "That address isn't valid. Use one like http://192.168.1.20:8123." },
  it: { answers: "Risponde con", address: "Indirizzo di Home Assistant", saved: "salvato", badAddress: "Indirizzo non valido. Usane uno come http://192.168.1.20:8123." },
  es: { answers: "Responde con", address: "Dirección de Home Assistant", saved: "guardado", badAddress: "Esa dirección no es válida. Usa una como http://192.168.1.20:8123." },
  fr: { answers: "Répond avec", address: "Adresse de Home Assistant", saved: "enregistré", badAddress: "Adresse non valide. Utilise par exemple http://192.168.1.20:8123." },
  de: { answers: "Antwortet mit", address: "Home-Assistant-Adresse", saved: "gespeichert", badAddress: "Diese Adresse ist ungültig. Nutze z. B. http://192.168.1.20:8123." },
  pt: { answers: "Responde com", address: "Endereço do Home Assistant", saved: "salvo", badAddress: "Endereço inválido. Use algo como http://192.168.1.20:8123." },
  uk: { answers: "Відповідає через", address: "Адреса Home Assistant", saved: "збережено", badAddress: "Неправильна адреса. Наприклад: http://192.168.1.20:8123." },
  ru: { answers: "Отвечает через", address: "Адрес Home Assistant", saved: "сохранено", badAddress: "Неверный адрес. Например: http://192.168.1.20:8123." },
  zh: { answers: "回答来源", address: "Home Assistant 地址", saved: "已保存", badAddress: "地址无效。例如：http://192.168.1.20:8123。" },
  ja: { answers: "応答元", address: "Home Assistant のアドレス", saved: "保存済み", badAddress: "アドレスが正しくありません。例: http://192.168.1.20:8123" },
  ko: { answers: "응답 방식", address: "Home Assistant 주소", saved: "저장됨", badAddress: "주소가 올바르지 않습니다. 예: http://192.168.1.20:8123" },
  hi: { answers: "जवाब देता है", address: "Home Assistant पता", saved: "सहेजा गया", badAddress: "यह पता मान्य नहीं है। जैसे http://192.168.1.20:8123।" },
};
export function jarvisConnectionWords(locale: string) {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return CONNECTION_WORDS[language === "ua" ? "uk" : language] ?? CONNECTION_WORDS.en;
}
// A typed address without a scheme ("192.168.1.20:8123") is taken as http; the agent cleans and checks it again.
export function jarvisAddress(value: string): string {
  const text = String(value || "").trim();
  if (!text) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
}
function ConnectionFields({ state, locale, onSaved }: { state: any; locale: string; onSaved: () => void }) {
  const words = jarvisConnectionWords(locale);
  const setup = jarvisSetupWords(locale);
  const [address, setAddress] = React.useState(String(state?.haUrl ?? ""));
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  React.useEffect(() => { setAddress(String(state?.haUrl ?? "")); }, [state?.haUrl]);
  const send = async (body: { backend?: string; haUrl?: string }) => {
    if (busy) return;
    setBusy(true); setProblem(null);
    const answer = await call<[string, string], { ok?: boolean; error?: string }>("core_jarvis_connection", body.backend ?? "", body.haUrl ?? "").catch(() => undefined);
    setBusy(false);
    if (answer?.ok) onSaved(); else setProblem(answer?.error === "bad-address" ? words.badAddress : setup.failed);
  };
  const backend = state?.backend === "claude" ? "claude" : "home-assistant";
  return <Focusable className="core-jarvis-setup" flow-children="column" data-core-jarvis-setup="connection">
    <div className="core-jarvis-hint">{words.answers}</div>
    <Focusable flow-children="row" style={{ display: "flex", gap: 8 }}>
      <DialogButton disabled={busy} aria-pressed={backend === "home-assistant"} data-core-jarvis-backend="home-assistant"
        onClick={() => void send({ backend: "home-assistant" })}>{backend === "home-assistant" ? "● " : ""}Home Assistant</DialogButton>
      <DialogButton disabled={busy} aria-pressed={backend === "claude"} data-core-jarvis-backend="claude"
        onClick={() => void send({ backend: "claude" })}>{backend === "claude" ? "● " : ""}Claude</DialogButton>
    </Focusable>
    {backend === "home-assistant" ? <>
      <TextField label={words.address} value={address} disabled={busy}
        onChange={(event: any) => setAddress(String(event?.target?.value ?? "").slice(0, 512))}
        onKeyDown={(event: any) => { if (event?.key === "Enter") void send({ haUrl: jarvisAddress(address) }); }} />
      <DialogButton disabled={busy || !address.trim() || jarvisAddress(address) === state?.haUrl}
        onClick={() => void send({ haUrl: jarvisAddress(address) })}>{setup.save}</DialogButton>
    </> : null}
    {problem ? <div className="core-jarvis-hint" role="status">{problem}</div> : null}
  </Focusable>;
}
function SetupField({ name, locale, onSaved, saved = false }: { name: "haToken" | "anthropicKey"; locale: string; onSaved: () => void; saved?: boolean }) {
  const words = jarvisSetupWords(locale);
  const savedWord = jarvisConnectionWords(locale).saved;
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
    <TextField label={`${name === "haToken" ? words.token : words.key}${saved ? ` · ${savedWord}` : ""}`} data-core-jarvis-saved={saved ? "true" : "false"} bIsPassword={true} value={value} disabled={busy}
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
    {open ? <SetupFields state={state} locale={locale} onSaved={onSaved} /> : null}
  </Focusable>;
}
// The two masked fields (the drawer's inside; 3.4.20 (X21): the tab's Setup button and its setup row open the same).
function SetupFields({ state, locale, onSaved }: { state: any; locale: string; onSaved: () => void }) {
  return <>
    <ConnectionFields state={state} locale={locale} onSaved={onSaved} />
    <SetupField name="haToken" locale={locale} onSaved={onSaved} saved={state?.saved?.haToken === true} />
    {/* 3.4.6 (queue 17): the screen helper's line lives here, right above the key it asks for. */}
    {state?.screenHelper !== true ? <div className="core-jarvis-hint">{jarvisCopy(locale).helperOff}</div> : null}
    <SetupField name="anthropicKey" locale={locale} onSaved={onSaved} saved={state?.saved?.anthropicKey === true} />
  </>;
}

// layout: "section" (inside Quick Access > Core), "page" (the full page) or "tab" (Jarvis's own Quick Access tab:
// the input first, then What's on screen?, the hold-to-talk hint, the last answer and the chat).
export function JarvisPanel({ locale, full = false, tab = false }: { locale: string; full?: boolean; tab?: boolean }) {
  const text = jarvisCopy(locale);
  const tabText = jarvisTabCopy(locale);
  const field = React.useRef<HTMLDivElement | null>(null);
  // 3.4.20 (X21): the tab keeps no input box on screen: "Type a question" (or the talk combo's hold, which asks for the
  // input) shows the field and puts the focus in it, which brings up Steam's on-screen keyboard; it goes again once sent.
  const [typing, setTyping] = React.useState(false);
  const [typeAsk, setTypeAsk] = React.useState(0);
  const [setupOpen, setSetupOpen] = React.useState(false);
  React.useEffect(() => {
    if (!tab) return;
    const focus = () => { if (takeJarvisFocus()) { setTyping(true); setTypeAsk((value: number) => value + 1); } };
    focus();
    return subscribeJarvisFocus(focus);
  }, [tab]);
  React.useEffect(() => {
    if (!tab || !typing) return;
    const timer = window.setTimeout(() => { try { field.current?.querySelector("input")?.focus(); } catch { /* Gone. */ } }, 60);
    return () => window.clearTimeout(timer);
  }, [tab, typing, typeAsk]);
  const [state, reload] = useJarvisState();
  const [draft, setDraft] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [screenText, setScreenText] = React.useState<{ text: string; more: boolean } | null>(null);
  const [, setTick] = React.useState(0);
  React.useEffect(() => runtime?.subscribe(() => setTick((value: number) => value + 1)), []);
  const liveNow = runtime?.snapshot();
  const listeningNow = liveNow?.listening ?? (state?.listening?.active ? (state.listening.mode as "dictate" | "talk") : null);
  // 3.4.20 (X21): the title row's status kicker (index.tsx, JarvisTitleKicker) follows what the tab reads.
  React.useEffect(() => { if (tab) jarvisKickerStore.set(jarvisKicker(state, !!listeningNow)); }, [tab, state, listeningNow]);
  React.useEffect(() => () => { if (tab) jarvisKickerStore.set(null); }, [tab]);
  if (state === undefined) return null;
  if (state && state.enabled === false) return full ? <div className="core-jarvis-hint">{text.stOff}</div> : null;
  const live = liveNow;
  const listening = listeningNow;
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
    if (answer?.text) { setDraft(""); setTyping(false); presence?.ready(); }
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
    // 3.4.20 (X21, Gemini's Jarvis in Quick Access spec): one screen instead of the 8-button wall. The voice core (A talks;
    // its bars move only while Jarvis listens), the hint row with the talk combo's keycaps, the last exchange on the
    // starfield, two rows (What's on screen?, Type a question) and Full page | Clear | Setup. Not set up: the muted core,
    // the privacy line and one row that opens Setup. Dictation and Speak stay on the full page.
    const words = jarvisX21Copy(locale);
    const keys = jarvisTalkKeys(state);
    const needsSetup = jarvisKicker(state, false) === "setup";
    const talking = listening === "talk" || listening === "dictate";
    const lastUser = [...turns].reverse().find(turn => turn.role === "user")?.text;
    const reply = screen ? screen.text : lastAnswer;
    const prompt = screen ? text.screen : lastUser;
    const orbLabel = talking ? words.orbListening : (pending || live?.working) ? text.thinking : words.orb;
    const orb = <Focusable className="core-jarvis-core" data-core-jarvis-core={needsSetup ? "muted" : talking ? "listening" : "idle"} role="button" aria-label={orbLabel}
      focusable={!needsSetup} noFocusRing={true} onActivate={needsSetup ? undefined : talk} onClick={needsSetup ? undefined : talk}>
      <span className="core-jarvis-orb" data-listening={talking ? "true" : "false"} aria-hidden="true">
        {[12, 22, 32, 22, 12].map((height, index) => <span key={index} className="core-jarvis-orb-bar" style={{ height, animationDelay: `${index * 90}ms` }} />)}
      </span>
      <span className="core-jarvis-orb-label">{orbLabel}</span>
    </Focusable>;
    const footer = <Focusable className="core-jarvis-footer" flow-children="row" data-core-jarvis-footer="true">
      <DialogButton onClick={openPage}>{text.page}</DialogButton>
      <DialogButton onClick={clear}>{text.clear}</DialogButton>
      <DialogButton onClick={() => setSetupOpen((open: boolean) => !open)} aria-expanded={setupOpen}>{words.setup}</DialogButton>
    </Focusable>;
    const shell = (mode: "setup" | "listening" | "ready", children: React.ReactNode) =>
      <Focusable className="core-jarvis tab x21" flow-children="column" data-core-jarvis-layout="x21" data-core-jarvis-state={mode}>
        <style>{jarvisStyle()}</style>
        {children}
      </Focusable>;
    if (needsSetup) return shell("setup", <>
        {orb}
        <div className="core-jarvis-privacy">{words.privacy}</div>
        <DialogButton className="core-jarvis-action core-jarvis-setup-open" data-core-jarvis-action="setup" onClick={() => setSetupOpen((open: boolean) => !open)} aria-expanded={setupOpen}>
          <span className="core-jarvis-action-title">{words.openSetup}</span></DialogButton>
        {setupOpen ? <Focusable className="core-jarvis-setup-drawer" flow-children="column" data-core-jarvis-drawer="open"><SetupFields state={state} locale={locale} onSaved={reload} /></Focusable> : null}
        {footer}
      </>);
    return shell(talking ? "listening" : "ready", <>
        {orb}
        {keys.length ? <div className="core-jarvis-keys" data-core-jarvis-keys={keys.join("+")}>{(state?.tapOpens === false ? words.keysOff : words.keys).split("{keys}").map((part, index) => index === 0 ? <span key={index}>{part}</span>
          : <React.Fragment key={index}>{keys.map((key, at) => <React.Fragment key={key}>{at ? " + " : null}<span className="core-pad-cap">{key}</span></React.Fragment>)}<span>{part}</span></React.Fragment>)}</div> : null}
        {reply || prompt ? <div className="core-jarvis-transcript" data-core-jarvis-transcript="true" role="status">
          {prompt ? <div className="core-jarvis-transcript-user">{prompt}</div> : null}
          {reply ? <div className="core-jarvis-transcript-reply">{reply}</div> : null}
        </div> : null}
        <DialogButton className="core-jarvis-action" data-core-jarvis-action="screen" onClick={askScreen} disabled={state?.screenHelper !== true}>
          <span className="core-jarvis-action-title">{text.screen}</span><span className="core-jarvis-action-hint">{words.screenHint}</span></DialogButton>
        <DialogButton className="core-jarvis-action" data-core-jarvis-action="type" onClick={() => { setTyping(true); setTypeAsk((value: number) => value + 1); }}>
          <span className="core-jarvis-action-title">{words.type}</span><span className="core-jarvis-action-hint">{words.typeHint}</span></DialogButton>
        {typing ? <Focusable className="core-jarvis-ask" flow-children="row" data-core-jarvis-typing="true">
          <div ref={field}><TextField value={draft} focusOnMount={true} onChange={(event: any) => setDraft(String(event?.target?.value ?? "").slice(0, 2000))}
            onKeyDown={(event: any) => { if (event?.key === "Enter") void send(); }} /></div>
          <DialogButton onClick={send} disabled={!draft.trim() || pending}>{text.send}</DialogButton>
        </Focusable> : null}
        {screen?.more ? <DialogButton className="core-jarvis-action" data-core-jarvis-action="more" onClick={more}><span className="core-jarvis-action-title">{text.more}</span></DialogButton> : null}
        {footer}
        {setupOpen ? <Focusable className="core-jarvis-setup-drawer" flow-children="column" data-core-jarvis-drawer="open"><SetupFields state={state} locale={locale} onSaved={reload} /></Focusable> : null}
      </>);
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

// 3.4.20 (X21): the status kicker on Jarvis's title row (READY / LISTENING... / SETUP NEEDED), from the tab's state.
export function JarvisTitleKicker({ locale }: { locale: () => string }) {
  const kicker = React.useSyncExternalStore(jarvisKickerStore.subscribe, jarvisKickerStore.get, jarvisKickerStore.get);
  if (!kicker) return null;
  const words = jarvisX21Copy(locale());
  const label = kicker === "ready" ? words.kickerReady : kicker === "listening" ? words.kickerListening : kicker === "setup" ? words.kickerSetup : words.kickerOffline;
  return <span className="core-jarvis-title-kicker" data-kicker={kicker} role="status"
    style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: kicker === "offline" ? CORE_QAM.steel : JARVIS_CYAN, whiteSpace: "nowrap" }}>{label}</span>;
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
