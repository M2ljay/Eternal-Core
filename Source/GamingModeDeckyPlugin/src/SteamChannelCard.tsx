import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE } from "./corePalette";

// Eternal Core 3.3.13 (item 13): Steam's client channel in Quick Access > Core > Power, beside Core's Steam update card
// (agent SteamChannel.cs). The current channel (Stable, Beta or another branch) and, per option, Core's
// recommendation: Stable unless Core has evidence a beta works with Decky (it has none yet, so Beta is "Not
// recommended"). Switching asks for one confirmation, two for a channel that is not recommended, and runs the same job
// as "Update Steam now": a backup first, Steam updated on the new channel, Core's check, a rollback if it fails.
// Steam's own picker in Settings stays hidden (coreSteamSettingsGuard.ts).
const { PanelSection, PanelSectionRow, ButtonItem } = DFL as any;

export type SteamChannelState = { current?: "stable" | "beta" | "other"; branch?: string | null; busy?: boolean;
  options?: Array<{ id: "stable" | "beta"; current: boolean; recommended: boolean; reason: string }> };
type Copy = Record<"title" | "stable" | "beta" | "other" | "current" | "recommended" | "notRecommended" | "switchTo" | "confirm" | "confirmNot" | "again" | "started" | "busy", string>;

const copy: Record<string, Copy> = {
  en: { title: "Steam channel", stable: "Stable", beta: "Beta", other: "Other", current: "Current", recommended: "Recommended", notRecommended: "Not recommended: Core has not checked this beta with your plugins", switchTo: "Switch to {c}", confirm: "Press again to switch: Core saves a copy of Steam first and rolls back if its check fails.", confirmNot: "Not recommended: Core has not checked this beta with your plugins. Press again to switch anyway; Core saves a copy first.", again: "Last confirmation: press once more to switch.", started: "Switching: Core saves a copy, updates Steam and checks it. Back in a few minutes.", busy: "A Steam job is already running." },
  it: { title: "Canale di Steam", stable: "Stabile", beta: "Beta", other: "Altro", current: "Attuale", recommended: "Consigliato", notRecommended: "Sconsigliato: Core non ha verificato questa beta con i tuoi plugin", switchTo: "Passa a {c}", confirm: "Premi di nuovo per cambiare: Core salva prima una copia di Steam e torna indietro se il controllo fallisce.", confirmNot: "Sconsigliato: Core non ha verificato questa beta con i tuoi plugin. Premi di nuovo per cambiare comunque; Core salva prima una copia.", again: "Ultima conferma: premi ancora una volta per cambiare.", started: "Cambio in corso: Core salva una copia, aggiorna Steam e lo controlla. Torna tra qualche minuto.", busy: "C'è già un'operazione su Steam in corso." },
  es: { title: "Canal de Steam", stable: "Estable", beta: "Beta", other: "Otro", current: "Actual", recommended: "Recomendado", notRecommended: "No recomendado: Core no ha comprobado esta beta con tus plugins", switchTo: "Cambiar a {c}", confirm: "Pulsa de nuevo para cambiar: Core guarda antes una copia de Steam y vuelve atrás si la comprobación falla.", confirmNot: "No recomendado: Core no ha comprobado esta beta con tus plugins. Pulsa de nuevo para cambiar igualmente; Core guarda antes una copia.", again: "Última confirmación: pulsa una vez más para cambiar.", started: "Cambiando: Core guarda una copia, actualiza Steam y lo comprueba. Vuelve en unos minutos.", busy: "Ya hay una tarea de Steam en curso." },
  fr: { title: "Canal de Steam", stable: "Stable", beta: "Bêta", other: "Autre", current: "Actuel", recommended: "Recommandé", notRecommended: "Déconseillé : Core n'a pas vérifié cette bêta avec tes plugins", switchTo: "Passer à {c}", confirm: "Appuie de nouveau pour changer : Core fait d'abord une copie de Steam et revient en arrière si la vérification échoue.", confirmNot: "Déconseillé : Core n'a pas vérifié cette bêta avec tes plugins. Appuie de nouveau pour changer quand même ; Core fait d'abord une copie.", again: "Dernière confirmation : appuie encore une fois pour changer.", started: "Changement : Core fait une copie, met Steam à jour et le vérifie. Retour dans quelques minutes.", busy: "Une tâche Steam est déjà en cours." },
  de: { title: "Steam-Kanal", stable: "Stabil", beta: "Beta", other: "Anderer", current: "Aktuell", recommended: "Empfohlen", notRecommended: "Nicht empfohlen: Core hat diese Beta nicht mit deinen Plugins geprüft", switchTo: "Zu {c} wechseln", confirm: "Drücke erneut zum Wechseln: Core sichert Steam vorher und setzt zurück, wenn die Prüfung fehlschlägt.", confirmNot: "Nicht empfohlen: Core hat diese Beta nicht mit deinen Plugins geprüft. Drücke erneut, um trotzdem zu wechseln; Core sichert vorher.", again: "Letzte Bestätigung: Drücke noch einmal zum Wechseln.", started: "Wechsel läuft: Core sichert, aktualisiert Steam und prüft es. In ein paar Minuten zurück.", busy: "Eine Steam-Aufgabe läuft bereits." },
  pt: { title: "Canal do Steam", stable: "Estável", beta: "Beta", other: "Outro", current: "Atual", recommended: "Recomendado", notRecommended: "Não recomendado: o Core não verificou esta beta com os seus plugins", switchTo: "Mudar para {c}", confirm: "Pressione de novo para mudar: o Core salva uma cópia do Steam antes e volta atrás se a verificação falhar.", confirmNot: "Não recomendado: o Core não verificou esta beta com os seus plugins. Pressione de novo para mudar mesmo assim; o Core salva uma cópia antes.", again: "Última confirmação: pressione mais uma vez para mudar.", started: "Mudando: o Core salva uma cópia, atualiza o Steam e o verifica. Volta em alguns minutos.", busy: "Já há uma tarefa do Steam em andamento." },
  uk: { title: "Канал Steam", stable: "Стабільний", beta: "Бета", other: "Інший", current: "Поточний", recommended: "Рекомендовано", notRecommended: "Не рекомендовано: Core не перевіряв цю бету з вашими плагінами", switchTo: "Перейти на {c}", confirm: "Натисніть ще раз, щоб перейти: Core спершу збереже копію Steam і поверне її, якщо перевірка не пройде.", confirmNot: "Не рекомендовано: Core не перевіряв цю бету з вашими плагінами. Натисніть ще раз, щоб усе одно перейти; Core спершу збереже копію.", again: "Останнє підтвердження: натисніть ще раз, щоб перейти.", started: "Перехід: Core зберігає копію, оновлює Steam і перевіряє його. За кілька хвилин.", busy: "Завдання Steam уже виконується." },
  zh: { title: "Steam 通道", stable: "稳定版", beta: "测试版", other: "其他", current: "当前", recommended: "推荐", notRecommended: "不推荐：Core 尚未检查此测试版能否与你的插件配合使用", switchTo: "切换到{c}", confirm: "再按一次即切换：Core 会先备份 Steam，检查失败时自动回退。", confirmNot: "不推荐：Core 尚未检查此测试版能否与你的插件配合使用。再按一次仍然切换；Core 会先备份。", again: "最后确认：再按一次即切换。", started: "正在切换：Core 先备份，更新 Steam 并检查，几分钟后回来。", busy: "已有 Steam 任务在进行。" },
  ja: { title: "Steam のチャンネル", stable: "安定版", beta: "ベータ", other: "その他", current: "現在", recommended: "おすすめ", notRecommended: "非推奨：Core はこのベータがプラグインで動くか確認していません", switchTo: "{c}に切り替え", confirm: "もう一度押すと切り替えます。Core は先に Steam のコピーを保存し、チェックに失敗したら元に戻します。", confirmNot: "非推奨：Core はこのベータがプラグインで動くか確認していません。それでも切り替えるにはもう一度押してください。Core は先にコピーを保存します。", again: "最終確認：もう一度押すと切り替えます。", started: "切り替え中：Core はコピーを保存し、Steam を更新して確認します。数分で戻ります。", busy: "Steam の処理がすでに実行中です。" },
  ko: { title: "Steam 채널", stable: "안정", beta: "베타", other: "기타", current: "현재", recommended: "권장", notRecommended: "권장하지 않음: Core가 이 베타가 플러그인과 작동하는지 확인하지 않았습니다", switchTo: "{c}(으)로 전환", confirm: "전환하려면 다시 누르세요. Core가 먼저 Steam 사본을 저장하고 확인에 실패하면 되돌립니다.", confirmNot: "권장하지 않음: Core가 이 베타가 플러그인과 작동하는지 확인하지 않았습니다. 그래도 전환하려면 다시 누르세요. Core가 먼저 사본을 저장합니다.", again: "마지막 확인: 전환하려면 한 번 더 누르세요.", started: "전환 중: Core가 사본을 저장하고 Steam을 업데이트한 뒤 확인합니다. 몇 분 뒤 돌아옵니다.", busy: "이미 Steam 작업이 진행 중입니다." },
  hi: { title: "Steam चैनल", stable: "स्थिर", beta: "बीटा", other: "अन्य", current: "मौजूदा", recommended: "अनुशंसित", notRecommended: "अनुशंसित नहीं: Core ने इस बीटा को आपके प्लगइन के साथ नहीं जाँचा है", switchTo: "{c} पर जाएँ", confirm: "बदलने के लिए दोबारा दबाएँ: Core पहले Steam की कॉपी सहेजता है और जाँच विफल हो तो वापस लौटता है।", confirmNot: "अनुशंसित नहीं: Core ने इस बीटा को आपके प्लगइन के साथ नहीं जाँचा है। फिर भी बदलने के लिए दोबारा दबाएँ; Core पहले कॉपी सहेजता है।", again: "आख़िरी पुष्टि: बदलने के लिए एक बार और दबाएँ।", started: "बदल रहा है: Core कॉपी सहेजता है, Steam अपडेट करता है और जाँचता है। कुछ मिनट में लौटेगा।", busy: "एक Steam काम पहले से चल रहा है।" },
  ru: { title: "Канал Steam", stable: "Стабильный", beta: "Бета", other: "Другой", current: "Текущий", recommended: "Рекомендуется", notRecommended: "Не рекомендуется: Core не проверял эту бету с вашими плагинами", switchTo: "Перейти на {c}", confirm: "Нажмите ещё раз, чтобы перейти: Core сначала сохранит копию Steam и вернёт её, если проверка не пройдёт.", confirmNot: "Не рекомендуется: Core не проверял эту бету с вашими плагинами. Нажмите ещё раз, чтобы всё равно перейти; Core сначала сохранит копию.", again: "Последнее подтверждение: нажмите ещё раз, чтобы перейти.", started: "Переход: Core сохраняет копию, обновляет Steam и проверяет его. Через несколько минут.", busy: "Задача Steam уже выполняется." },
};

export function steamChannelCopy(locale: string): Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? copy.en;
}
export const steamChannelLanguages = Object.keys(copy);

// What an option's line says: its name, "Current", and Core's recommendation.
export function channelOptionLine(option: { id: "stable" | "beta"; current: boolean; recommended: boolean }, locale: string): string {
  const text = steamChannelCopy(locale);
  return [text[option.id], option.current ? text.current : "", option.recommended ? text.recommended : text.notRecommended].filter(Boolean).join(" · ");
}

// The message for the agent's answer to a switch: a confirmation to ask for, the job started, or busy.
export function channelAnswer(answer: any, locale: string): { message: string; confirm: boolean } {
  const text = steamChannelCopy(locale);
  switch (answer?.confirm) {
    case "confirm": return { message: text.confirm, confirm: true };
    case "not-recommended": return { message: text.confirmNot, confirm: true };
    case "not-recommended-again": return { message: text.again, confirm: true };
    case "already": return { message: "", confirm: false };
  }
  if (answer?.ok === true) return { message: text.started, confirm: false };
  return { message: text.busy, confirm: false };
}

export function SteamChannelCard({ locale }: { locale: string }) {
  const [state, setState] = React.useState<SteamChannelState | undefined>();
  const [pending, setPending] = React.useState<{ target: "stable" | "beta"; confirmations: number } | undefined>();
  const [message, setMessage] = React.useState<string | undefined>();
  const [busy, setBusy] = React.useState(false);
  const text = steamChannelCopy(locale);
  React.useEffect(() => {
    let alive = true;
    const load = () => { call<[], SteamChannelState>("core_steam_channel").then(value => { if (alive) setState(value); }).catch(() => undefined); };
    load();
    const timer = window.setInterval(load, 60000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  if (!state?.current || !Array.isArray(state.options)) return null;
  const press = async (target: "stable" | "beta") => {
    const confirmations = pending?.target === target ? pending.confirmations : 0;
    setBusy(true);
    try {
      const result = channelAnswer(await call<[string, number], any>("core_steam_channel_set", target, confirmations), locale);
      setMessage(result.message || undefined);
      setPending(result.confirm ? { target, confirmations: Math.min(confirmations + 1, 2) } : undefined);
    } catch { setMessage(text.busy); }
    finally { setBusy(false); }
  };
  const currentName = state.current === "other" ? `${text.other}${state.branch ? ` (${state.branch})` : ""}` : text[state.current];
  return (
    <PanelSection title={text.title}>
      <PanelSectionRow>
        <div className="ph-channel-line" style={{ fontSize: 13, lineHeight: 1.5, color: CORE.steel, margin: "0 0 8px", paddingLeft: 9, borderLeft: `3px solid ${CORE.gunmetalRaised}` }}>
          {message ?? `${text.current}: ${currentName}`}
        </div>
      </PanelSectionRow>
      {state.options.map(option => (
        <PanelSectionRow key={option.id}>
          <ButtonItem layout="below" disabled={busy || state.busy === true || option.current} onClick={() => press(option.id)}
            description={channelOptionLine(option, locale)}>
            {option.current ? text[option.id] : text.switchTo.replace("{c}", text[option.id])}
          </ButtonItem>
        </PanelSectionRow>
      ))}
    </PanelSection>
  );
}
