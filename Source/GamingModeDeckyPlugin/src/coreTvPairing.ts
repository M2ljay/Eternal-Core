// Eternal Core 3.4.11 (3.4.10 tour 66: Health's TV row said "Pair the TV on the PC: Core > Gaming Mode > LG webOS", and
// nothing in Core may need the desktop): pair the LG TV from the TV. The pure half: the words (Core's 12 languages), the
// one sentence for each outcome, and the two-step flow. CoreTvPair.tsx draws it (Health's "Pair the TV", Settings > Power).
//
// The flow is the desktop app's own pairing, run by the agent (MarkIIIHost.TvPairing.cs, TvPairFromTv.cs):
//   1. core_tv_find: the saved address, or the LG TV the network answers with (saved). "NotFound": no TV, stop.
//   2. Core says "Accept the prompt on your TV with its remote." and calls core_tv_pair: the TV shows its own prompt, the
//      agent waits up to a minute for the remote's answer, saves the TV's MAC address and answers with the outcome.
// Then one sentence: paired, declined, not accepted in time, not answering, Stream mode, or failed.
// Self-contained: tests/coreTvPairing3411.test.mjs.

export type TvPairWords = {
  pair: string; pairAgain: string; close: string; searching: string; prompt: string; done: string; notFound: string; rejected: string;
  timedOut: string; unreachable: string; stream: string; failed: string; agentDown: string; paired: string; notPaired: string;
  control: string; controlHint: string; turnOn: string; turnOff: string; turnOffHint: string; input: string;
};

const WORDS: Record<string, TvPairWords> = {
  en: { pair: "Pair the TV", pairAgain: "Pair the TV again", close: "Close", searching: "Looking for the TV on the network…",
    prompt: "Accept the prompt on your TV with its remote.", done: "The TV is paired.",
    notFound: "Core couldn't find an LG TV on the network. Turn the TV on and try again.", rejected: "The TV declined the pairing.",
    timedOut: "The prompt on the TV wasn't accepted in time. Try again.", unreachable: "The TV doesn't answer. Turn it on and check it's on the same network.",
    stream: "Stream mode is on, so Core leaves the TV alone. Try again when it's off.", failed: "The TV couldn't be paired. Try again.",
    agentDown: "Core's service isn't answering. Try again in a moment.", paired: "Paired", notPaired: "Not paired",
    control: "TV control", controlHint: "Core turns the TV on and switches it to Core's input when Gaming Mode starts.",
    turnOn: "Turn the TV on with Core", turnOff: "Turn the TV off when Core sleeps", turnOffHint: "Only while the TV shows Core.", input: "Core's TV input" },
  it: { pair: "Abbina la TV", pairAgain: "Abbina di nuovo la TV", close: "Chiudi", searching: "Cerco la TV in rete…",
    prompt: "Accetta la richiesta sulla TV con il telecomando.", done: "La TV è abbinata.",
    notFound: "Core non trova una TV LG in rete. Accendi la TV e riprova.", rejected: "La TV ha rifiutato l'abbinamento.",
    timedOut: "La richiesta sulla TV non è stata accettata in tempo. Riprova.", unreachable: "La TV non risponde. Accendila e controlla che sia sulla stessa rete.",
    stream: "La modalità streaming è attiva: Core lascia stare la TV. Riprova quando è spenta.", failed: "Non è stato possibile abbinare la TV. Riprova.",
    agentDown: "Il servizio di Core non risponde. Riprova tra un momento.", paired: "Abbinata", notPaired: "Non abbinata",
    control: "Controllo della TV", controlHint: "Core accende la TV e passa al suo ingresso quando parte la Gaming Mode.",
    turnOn: "Accendi la TV con Core", turnOff: "Spegni la TV quando Core si sospende", turnOffHint: "Solo se la TV sta mostrando Core.", input: "Ingresso TV di Core" },
  es: { pair: "Vincular la TV", pairAgain: "Volver a vincular la TV", close: "Cerrar", searching: "Buscando la TV en la red…",
    prompt: "Acepta el aviso en la TV con su mando.", done: "La TV está vinculada.",
    notFound: "Core no encuentra una TV LG en la red. Enciende la TV y vuelve a intentarlo.", rejected: "La TV rechazó la vinculación.",
    timedOut: "El aviso de la TV no se aceptó a tiempo. Vuelve a intentarlo.", unreachable: "La TV no responde. Enciéndela y comprueba que está en la misma red.",
    stream: "El modo streaming está activo: Core deja la TV en paz. Inténtalo cuando esté desactivado.", failed: "No se pudo vincular la TV. Vuelve a intentarlo.",
    agentDown: "El servicio de Core no responde. Inténtalo en un momento.", paired: "Vinculada", notPaired: "Sin vincular",
    control: "Control de la TV", controlHint: "Core enciende la TV y cambia a su entrada cuando arranca el Gaming Mode.",
    turnOn: "Encender la TV con Core", turnOff: "Apagar la TV cuando Core se suspende", turnOffHint: "Solo si la TV muestra Core.", input: "Entrada de la TV para Core" },
  fr: { pair: "Associer la TV", pairAgain: "Associer la TV à nouveau", close: "Fermer", searching: "Recherche de la TV sur le réseau…",
    prompt: "Acceptez la demande sur la TV avec sa télécommande.", done: "La TV est associée.",
    notFound: "Core ne trouve pas de TV LG sur le réseau. Allumez la TV et réessayez.", rejected: "La TV a refusé l'association.",
    timedOut: "La demande sur la TV n'a pas été acceptée à temps. Réessayez.", unreachable: "La TV ne répond pas. Allumez-la et vérifiez qu'elle est sur le même réseau.",
    stream: "Le mode streaming est actif : Core laisse la TV tranquille. Réessayez quand il sera désactivé.", failed: "La TV n'a pas pu être associée. Réessayez.",
    agentDown: "Le service de Core ne répond pas. Réessayez dans un instant.", paired: "Associée", notPaired: "Non associée",
    control: "Contrôle de la TV", controlHint: "Core allume la TV et passe sur son entrée au démarrage du Gaming Mode.",
    turnOn: "Allumer la TV avec Core", turnOff: "Éteindre la TV quand Core se met en veille", turnOffHint: "Seulement si la TV affiche Core.", input: "Entrée TV de Core" },
  de: { pair: "Fernseher koppeln", pairAgain: "Fernseher erneut koppeln", close: "Schließen", searching: "Fernseher im Netzwerk wird gesucht…",
    prompt: "Bestätige die Anfrage am Fernseher mit seiner Fernbedienung.", done: "Der Fernseher ist gekoppelt.",
    notFound: "Core findet keinen LG-Fernseher im Netzwerk. Schalte ihn ein und versuche es erneut.", rejected: "Der Fernseher hat das Koppeln abgelehnt.",
    timedOut: "Die Anfrage am Fernseher wurde nicht rechtzeitig bestätigt. Versuche es erneut.", unreachable: "Der Fernseher antwortet nicht. Schalte ihn ein und prüfe, ob er im selben Netzwerk ist.",
    stream: "Der Streaming-Modus ist an: Core lässt den Fernseher in Ruhe. Versuche es, wenn er aus ist.", failed: "Der Fernseher konnte nicht gekoppelt werden. Versuche es erneut.",
    agentDown: "Cores Dienst antwortet nicht. Versuche es gleich noch einmal.", paired: "Gekoppelt", notPaired: "Nicht gekoppelt",
    control: "Fernsehersteuerung", controlHint: "Core schaltet den Fernseher ein und wechselt auf seinen Eingang, wenn der Gaming Mode startet.",
    turnOn: "Fernseher mit Core einschalten", turnOff: "Fernseher ausschalten, wenn Core in den Standby geht", turnOffHint: "Nur wenn der Fernseher Core zeigt.", input: "Cores Fernseheingang" },
  pt: { pair: "Emparelhar a TV", pairAgain: "Emparelhar a TV de novo", close: "Fechar", searching: "A procurar a TV na rede…",
    prompt: "Aceita o pedido na TV com o comando.", done: "A TV está emparelhada.",
    notFound: "O Core não encontra uma TV LG na rede. Liga a TV e tenta de novo.", rejected: "A TV recusou o emparelhamento.",
    timedOut: "O pedido na TV não foi aceite a tempo. Tenta de novo.", unreachable: "A TV não responde. Liga-a e confirma que está na mesma rede.",
    stream: "O modo streaming está ativo: o Core deixa a TV em paz. Tenta quando estiver desligado.", failed: "Não foi possível emparelhar a TV. Tenta de novo.",
    agentDown: "O serviço do Core não responde. Tenta daqui a pouco.", paired: "Emparelhada", notPaired: "Não emparelhada",
    control: "Controlo da TV", controlHint: "O Core liga a TV e muda para a sua entrada quando o Gaming Mode arranca.",
    turnOn: "Ligar a TV com o Core", turnOff: "Desligar a TV quando o Core suspende", turnOffHint: "Só se a TV estiver a mostrar o Core.", input: "Entrada da TV do Core" },
  uk: { pair: "Підключити ТВ", pairAgain: "Підключити ТВ знову", close: "Закрити", searching: "Шукаю ТВ у мережі…",
    prompt: "Прийміть запит на ТВ за допомогою пульта.", done: "ТВ підключено.",
    notFound: "Core не знаходить ТВ LG у мережі. Увімкніть ТВ і спробуйте ще раз.", rejected: "ТВ відхилив підключення.",
    timedOut: "Запит на ТВ не прийнято вчасно. Спробуйте ще раз.", unreachable: "ТВ не відповідає. Увімкніть його й перевірте, що він у тій самій мережі.",
    stream: "Увімкнено режим стримінгу: Core не чіпає ТВ. Спробуйте, коли його вимкнено.", failed: "Не вдалося підключити ТВ. Спробуйте ще раз.",
    agentDown: "Служба Core не відповідає. Спробуйте за хвилину.", paired: "Підключено", notPaired: "Не підключено",
    control: "Керування ТВ", controlHint: "Core вмикає ТВ і перемикає його на свій вхід, коли запускається Gaming Mode.",
    turnOn: "Вмикати ТВ разом із Core", turnOff: "Вимикати ТВ, коли Core засинає", turnOffHint: "Лише коли ТВ показує Core.", input: "Вхід ТВ для Core" },
  ru: { pair: "Подключить ТВ", pairAgain: "Подключить ТВ заново", close: "Закрыть", searching: "Ищу ТВ в сети…",
    prompt: "Примите запрос на ТВ с помощью пульта.", done: "ТВ подключён.",
    notFound: "Core не находит ТВ LG в сети. Включите ТВ и попробуйте снова.", rejected: "ТВ отклонил подключение.",
    timedOut: "Запрос на ТВ не принят вовремя. Попробуйте снова.", unreachable: "ТВ не отвечает. Включите его и проверьте, что он в той же сети.",
    stream: "Включён режим стриминга: Core не трогает ТВ. Попробуйте, когда он выключен.", failed: "Не удалось подключить ТВ. Попробуйте снова.",
    agentDown: "Служба Core не отвечает. Попробуйте через минуту.", paired: "Подключён", notPaired: "Не подключён",
    control: "Управление ТВ", controlHint: "Core включает ТВ и переключает его на свой вход при запуске Gaming Mode.",
    turnOn: "Включать ТВ вместе с Core", turnOff: "Выключать ТВ, когда Core засыпает", turnOffHint: "Только когда ТВ показывает Core.", input: "Вход ТВ для Core" },
  zh: { pair: "配对电视", pairAgain: "重新配对电视", close: "关闭", searching: "正在网络中查找电视…",
    prompt: "请用遥控器在电视上接受配对请求。", done: "电视已配对。",
    notFound: "Core 在网络中找不到 LG 电视。请打开电视后重试。", rejected: "电视拒绝了配对。",
    timedOut: "电视上的请求未及时接受。请重试。", unreachable: "电视没有响应。请打开电视并确认它在同一网络中。",
    stream: "串流模式已开启，Core 不会操作电视。请在关闭后重试。", failed: "无法配对电视。请重试。",
    agentDown: "Core 的服务没有响应。请稍后重试。", paired: "已配对", notPaired: "未配对",
    control: "电视控制", controlHint: "Gaming Mode 启动时，Core 会打开电视并切换到 Core 的输入源。",
    turnOn: "随 Core 打开电视", turnOff: "Core 睡眠时关闭电视", turnOffHint: "仅在电视显示 Core 时。", input: "Core 的电视输入源" },
  ja: { pair: "テレビをペアリング", pairAgain: "テレビをもう一度ペアリング", close: "閉じる", searching: "ネットワークでテレビを探しています…",
    prompt: "テレビに表示された確認をリモコンで承認してください。", done: "テレビをペアリングしました。",
    notFound: "ネットワークに LG テレビが見つかりません。テレビをオンにしてもう一度お試しください。", rejected: "テレビがペアリングを拒否しました。",
    timedOut: "テレビの確認が時間内に承認されませんでした。もう一度お試しください。", unreachable: "テレビが応答しません。オンにして、同じネットワークにあるか確認してください。",
    stream: "ストリームモードがオンのため、Core はテレビを操作しません。オフになってからお試しください。", failed: "テレビをペアリングできませんでした。もう一度お試しください。",
    agentDown: "Core のサービスが応答しません。少し待ってからお試しください。", paired: "ペアリング済み", notPaired: "未ペアリング",
    control: "テレビの操作", controlHint: "Gaming Mode の開始時に、Core がテレビをオンにして Core の入力に切り替えます。",
    turnOn: "Core と一緒にテレビをオン", turnOff: "Core のスリープ時にテレビをオフ", turnOffHint: "テレビが Core を表示しているときのみ。", input: "Core のテレビ入力" },
  ko: { pair: "TV 페어링", pairAgain: "TV 다시 페어링", close: "닫기", searching: "네트워크에서 TV를 찾는 중…",
    prompt: "TV에 나타난 요청을 리모컨으로 수락하세요.", done: "TV가 페어링되었습니다.",
    notFound: "네트워크에서 LG TV를 찾을 수 없습니다. TV를 켜고 다시 시도하세요.", rejected: "TV가 페어링을 거부했습니다.",
    timedOut: "TV의 요청이 제때 수락되지 않았습니다. 다시 시도하세요.", unreachable: "TV가 응답하지 않습니다. TV를 켜고 같은 네트워크에 있는지 확인하세요.",
    stream: "스트림 모드가 켜져 있어 Core가 TV를 건드리지 않습니다. 꺼진 뒤 다시 시도하세요.", failed: "TV를 페어링하지 못했습니다. 다시 시도하세요.",
    agentDown: "Core 서비스가 응답하지 않습니다. 잠시 후 다시 시도하세요.", paired: "페어링됨", notPaired: "페어링 안 됨",
    control: "TV 제어", controlHint: "Gaming Mode가 시작되면 Core가 TV를 켜고 Core의 입력으로 전환합니다.",
    turnOn: "Core와 함께 TV 켜기", turnOff: "Core가 절전될 때 TV 끄기", turnOffHint: "TV가 Core를 표시하고 있을 때만.", input: "Core의 TV 입력" },
  hi: { pair: "TV पेयर करें", pairAgain: "TV फिर से पेयर करें", close: "बंद करें", searching: "नेटवर्क पर TV खोजा जा रहा है…",
    prompt: "TV पर आए अनुरोध को उसके रिमोट से स्वीकार करें।", done: "TV पेयर हो गया।",
    notFound: "Core को नेटवर्क पर LG TV नहीं मिला। TV चालू करें और फिर कोशिश करें।", rejected: "TV ने पेयरिंग अस्वीकार कर दी।",
    timedOut: "TV पर अनुरोध समय पर स्वीकार नहीं हुआ। फिर कोशिश करें।", unreachable: "TV जवाब नहीं दे रहा। उसे चालू करें और देखें कि वह उसी नेटवर्क पर है।",
    stream: "स्ट्रीम मोड चालू है, इसलिए Core TV को नहीं छूता। बंद होने पर फिर कोशिश करें।", failed: "TV पेयर नहीं हो सका। फिर कोशिश करें।",
    agentDown: "Core की सेवा जवाब नहीं दे रही। थोड़ी देर में फिर कोशिश करें।", paired: "पेयर है", notPaired: "पेयर नहीं है",
    control: "TV नियंत्रण", controlHint: "Gaming Mode शुरू होने पर Core TV चालू करता है और उसे Core के इनपुट पर ले जाता है।",
    turnOn: "Core के साथ TV चालू करें", turnOff: "Core के स्लीप होने पर TV बंद करें", turnOffHint: "सिर्फ़ तब जब TV पर Core दिख रहा हो।", input: "Core का TV इनपुट" },
};
export const TV_PAIR_LANGUAGES = Object.keys(WORDS);
export function tvPairCopy(locale: string): TvPairWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// The HDMI inputs the agent accepts (LgWebOsProtocol.NormalizeInput: HDMI_1 to HDMI_4).
export const TV_INPUTS = ["HDMI_1", "HDMI_2", "HDMI_3", "HDMI_4"] as const;
export const tvInputLabel = (input: string) => input.replace("_", " ");

// The agent's answers (TvOutcome names, plus "NotFound" from /tv/find).
export type TvPairAnswer = { ok?: boolean; outcome?: string; address?: string; name?: string; paired?: boolean } | null | undefined;
export type TvPairResult = { ok: boolean; text: string; outcome: string };

export function tvPairMessage(answer: TvPairAnswer, words: TvPairWords): TvPairResult {
  const outcome = typeof answer?.outcome === "string" ? answer.outcome : "";
  if (!answer || !outcome) return { ok: false, text: words.agentDown, outcome: "AgentDown" };
  const text = ({
    Done: words.done, NotFound: words.notFound, NotConfigured: words.notFound, Rejected: words.rejected, PromptTimedOut: words.timedOut,
    Unreachable: words.unreachable, StreamMode: words.stream,
  } as Record<string, string>)[outcome] ?? words.failed;
  return { ok: outcome === "Done", text, outcome };
}

// The flow. `call` is the backend (controlBackend's call); `status` receives each line as it changes. Never throws.
export async function runTvPairing(call: (method: string) => Promise<unknown>, words: TvPairWords, status: (text: string) => void): Promise<TvPairResult> {
  try {
    status(words.searching);
    const found = await call("core_tv_find") as TvPairAnswer;
    if (!found || found.ok !== true || found.outcome !== "Ready") {
      const result = tvPairMessage(found && found.outcome ? found : found ? { outcome: "NotFound" } : found, words);
      status(result.text);
      return result;
    }
    status(words.prompt);
    const result = tvPairMessage(await call("core_tv_pair") as TvPairAnswer, words);
    status(result.text);
    return result;
  } catch {
    status(words.agentDown);
    return { ok: false, text: words.agentDown, outcome: "AgentDown" };
  }
}
