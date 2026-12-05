// Eternal Core 3.4.5 (docs/eternal/CORE-UI.md, "3.4.5"): the words the 3.4.5 pass adds, in Core's 12 languages
// (English is the fallback for any other). Self-contained: tests load it on its own.

export type Core345Copy = {
  // Core Dashboard > Apps with no app added yet.
  appsEmptyTitle: string; appsEmptyBody: string;
  // Downloads with nothing downloading and nothing queued (the title is the Downloads idle words).
  downloadsEmptyBody: string;
  // Task manager.
  running: string; background: string; showBackground: string; hideBackground: string; switchTo: string; closeApp: string; restartPlugins: string;
  game: string; app: string;
  // Usage.
  peak: string; cores: string; vram: string;
  // A non-Steam game's Activity.
  activity: string; lastPlayed: string; playTime: string; notPlayed: string; added: string;
  // Settings > Sound.
  output: string; input: string; apps: string;
};

const en: Core345Copy = {
  appsEmptyTitle: "No apps yet", appsEmptyBody: "Add the apps you use on the TV and open them from here.",
  downloadsEmptyBody: "Games you install or update show up here.",
  running: "Running now", background: "Background", showBackground: "Show background apps", hideBackground: "Hide background apps", switchTo: "Switch to", closeApp: "Close app",
  restartPlugins: "Restart plugins", game: "Game", app: "App",
  peak: "Peak {value}", cores: "{n} cores", vram: "{n} GB VRAM",
  activity: "Your activity", lastPlayed: "Last played {when}", playTime: "{hours} played", notPlayed: "Not played yet", added: "Added {when}",
  output: "Output", input: "Input", apps: "Apps",
};

const copies: Record<string, Partial<Core345Copy>> = {
  it: { appsEmptyTitle: "Ancora nessuna app", appsEmptyBody: "Aggiungi le app che usi sulla TV e aprile da qui.", downloadsEmptyBody: "I giochi che installi o aggiorni compaiono qui.",
    running: "In esecuzione", background: "In background", showBackground: "Mostra le app in background", hideBackground: "Nascondi le app in background", switchTo: "Passa a", closeApp: "Chiudi app",
    restartPlugins: "Riavvia i plugin", game: "Gioco", app: "App", peak: "Picco {value}", cores: "{n} core", vram: "{n} GB di VRAM",
    activity: "La tua attività", lastPlayed: "Ultima partita {when}", playTime: "{hours} di gioco", notPlayed: "Non ancora giocato", added: "Aggiunto {when}", output: "Uscita", input: "Ingresso", apps: "App" },
  es: { appsEmptyTitle: "Aún no hay apps", appsEmptyBody: "Añade las apps que usas en la tele y ábrelas desde aquí.", downloadsEmptyBody: "Los juegos que instales o actualices aparecen aquí.",
    running: "En ejecución", background: "En segundo plano", showBackground: "Mostrar apps en segundo plano", hideBackground: "Ocultar apps en segundo plano", switchTo: "Cambiar a", closeApp: "Cerrar app",
    restartPlugins: "Reiniciar plugins", game: "Juego", app: "App", peak: "Pico {value}", cores: "{n} núcleos", vram: "{n} GB de VRAM",
    activity: "Tu actividad", lastPlayed: "Jugado por última vez {when}", playTime: "{hours} jugadas", notPlayed: "Aún sin jugar", added: "Añadido {when}", output: "Salida", input: "Entrada", apps: "Apps" },
  fr: { appsEmptyTitle: "Aucune app pour l'instant", appsEmptyBody: "Ajoute les apps que tu utilises sur la télé et ouvre-les d'ici.", downloadsEmptyBody: "Les jeux que tu installes ou mets à jour apparaissent ici.",
    running: "En cours", background: "Arrière-plan", showBackground: "Afficher les apps en arrière-plan", hideBackground: "Masquer les apps en arrière-plan", switchTo: "Passer à", closeApp: "Fermer l'app",
    restartPlugins: "Redémarrer les plugins", game: "Jeu", app: "App", peak: "Pic {value}", cores: "{n} cœurs", vram: "{n} Go de VRAM",
    activity: "Ton activité", lastPlayed: "Dernière partie {when}", playTime: "{hours} de jeu", notPlayed: "Pas encore joué", added: "Ajouté {when}", output: "Sortie", input: "Entrée", apps: "Apps" },
  de: { appsEmptyTitle: "Noch keine Apps", appsEmptyBody: "Füge die Apps hinzu, die du am Fernseher nutzt, und öffne sie von hier.", downloadsEmptyBody: "Spiele, die du installierst oder aktualisierst, erscheinen hier.",
    running: "Läuft gerade", background: "Hintergrund", showBackground: "Hintergrund-Apps zeigen", hideBackground: "Hintergrund-Apps ausblenden", switchTo: "Wechseln zu", closeApp: "App schließen",
    restartPlugins: "Plugins neu starten", game: "Spiel", app: "App", peak: "Spitze {value}", cores: "{n} Kerne", vram: "{n} GB VRAM",
    activity: "Deine Aktivität", lastPlayed: "Zuletzt gespielt {when}", playTime: "{hours} gespielt", notPlayed: "Noch nicht gespielt", added: "Hinzugefügt {when}", output: "Ausgabe", input: "Eingabe", apps: "Apps" },
  pt: { appsEmptyTitle: "Ainda sem apps", appsEmptyBody: "Adicione os apps que você usa na TV e abra-os daqui.", downloadsEmptyBody: "Os jogos que você instalar ou atualizar aparecem aqui.",
    running: "Em execução", background: "Em segundo plano", showBackground: "Mostrar apps em segundo plano", hideBackground: "Ocultar apps em segundo plano", switchTo: "Mudar para", closeApp: "Fechar app",
    restartPlugins: "Reiniciar plugins", game: "Jogo", app: "App", peak: "Pico {value}", cores: "{n} núcleos", vram: "{n} GB de VRAM",
    activity: "Sua atividade", lastPlayed: "Jogado por último {when}", playTime: "{hours} jogadas", notPlayed: "Ainda não jogado", added: "Adicionado {when}", output: "Saída", input: "Entrada", apps: "Apps" },
  uk: { appsEmptyTitle: "Програм ще немає", appsEmptyBody: "Додайте програми, якими користуєтеся на телевізорі, і відкривайте їх звідси.", downloadsEmptyBody: "Ігри, які ви встановлюєте чи оновлюєте, з'являються тут.",
    running: "Запущено", background: "У фоні", showBackground: "Показати фонові програми", hideBackground: "Сховати фонові програми", switchTo: "Перейти", closeApp: "Закрити програму",
    restartPlugins: "Перезапустити плагіни", game: "Гра", app: "Програма", peak: "Пік {value}", cores: "{n} ядер", vram: "{n} ГБ VRAM",
    activity: "Ваша активність", lastPlayed: "Остання гра {when}", playTime: "Зіграно {hours}", notPlayed: "Ще не грали", added: "Додано {when}", output: "Вихід", input: "Вхід", apps: "Програми" },
  ru: { appsEmptyTitle: "Приложений пока нет", appsEmptyBody: "Добавьте приложения, которыми пользуетесь на телевизоре, и открывайте их отсюда.", downloadsEmptyBody: "Игры, которые вы устанавливаете или обновляете, появляются здесь.",
    running: "Запущено", background: "В фоне", showBackground: "Показать фоновые приложения", hideBackground: "Скрыть фоновые приложения", switchTo: "Перейти", closeApp: "Закрыть приложение",
    restartPlugins: "Перезапустить плагины", game: "Игра", app: "Приложение", peak: "Пик {value}", cores: "{n} ядер", vram: "{n} ГБ VRAM",
    activity: "Ваша активность", lastPlayed: "Последний запуск {when}", playTime: "Сыграно {hours}", notPlayed: "Ещё не запускалась", added: "Добавлено {when}", output: "Выход", input: "Вход", apps: "Приложения" },
  zh: { appsEmptyTitle: "还没有应用", appsEmptyBody: "添加你在电视上使用的应用，从这里打开它们。", downloadsEmptyBody: "你安装或更新的游戏会显示在这里。",
    running: "正在运行", background: "后台", showBackground: "显示后台应用", hideBackground: "隐藏后台应用", switchTo: "切换到", closeApp: "关闭应用",
    restartPlugins: "重新启动插件", game: "游戏", app: "应用", peak: "峰值 {value}", cores: "{n} 核", vram: "{n} GB 显存",
    activity: "你的动态", lastPlayed: "上次游玩：{when}", playTime: "已玩 {hours}", notPlayed: "尚未游玩", added: "添加于 {when}", output: "输出", input: "输入", apps: "应用" },
  ja: { appsEmptyTitle: "アプリはまだありません", appsEmptyBody: "テレビで使うアプリを追加すると、ここから開けます。", downloadsEmptyBody: "インストールやアップデートをしたゲームがここに表示されます。",
    running: "実行中", background: "バックグラウンド", showBackground: "バックグラウンドのアプリを表示", hideBackground: "バックグラウンドのアプリを隠す", switchTo: "切り替え", closeApp: "アプリを閉じる",
    restartPlugins: "プラグインを再起動", game: "ゲーム", app: "アプリ", peak: "最大 {value}", cores: "{n} コア", vram: "VRAM {n} GB",
    activity: "アクティビティ", lastPlayed: "最終プレイ：{when}", playTime: "プレイ時間 {hours}", notPlayed: "まだプレイしていません", added: "{when} に追加", output: "出力", input: "入力", apps: "アプリ" },
  ko: { appsEmptyTitle: "아직 앱이 없습니다", appsEmptyBody: "TV에서 쓰는 앱을 추가하고 여기서 여세요.", downloadsEmptyBody: "설치하거나 업데이트하는 게임이 여기에 표시됩니다.",
    running: "실행 중", background: "백그라운드", showBackground: "백그라운드 앱 보기", hideBackground: "백그라운드 앱 숨기기", switchTo: "전환", closeApp: "앱 닫기",
    restartPlugins: "플러그인 다시 시작", game: "게임", app: "앱", peak: "최고 {value}", cores: "{n}코어", vram: "VRAM {n}GB",
    activity: "내 활동", lastPlayed: "마지막 플레이: {when}", playTime: "{hours} 플레이", notPlayed: "아직 플레이하지 않음", added: "{when} 추가됨", output: "출력", input: "입력", apps: "앱" },
  hi: { appsEmptyTitle: "अभी कोई ऐप नहीं", appsEmptyBody: "टीवी पर इस्तेमाल होने वाले ऐप जोड़ें और उन्हें यहाँ से खोलें।", downloadsEmptyBody: "आप जो गेम इंस्टॉल या अपडेट करते हैं, वे यहाँ दिखते हैं।",
    running: "अभी चल रहे", background: "पृष्ठभूमि", showBackground: "पृष्ठभूमि ऐप दिखाएँ", hideBackground: "पृष्ठभूमि ऐप छिपाएँ", switchTo: "इस पर जाएँ", closeApp: "ऐप बंद करें",
    restartPlugins: "प्लगइन फिर से शुरू करें", game: "गेम", app: "ऐप", peak: "अधिकतम {value}", cores: "{n} कोर", vram: "{n} GB VRAM",
    activity: "आपकी गतिविधि", lastPlayed: "पिछली बार खेला {when}", playTime: "{hours} खेला", notPlayed: "अभी नहीं खेला", added: "{when} जोड़ा गया", output: "आउटपुट", input: "इनपुट", apps: "ऐप" },
};

export const CORE345_LANGUAGES = ["en", ...Object.keys(copies)];

export function core345Copy(locale?: string): Core345Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return { ...en, ...(copies[language === "ua" ? "uk" : language] ?? {}) };
}

export const fill345 = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key) => values[key] === undefined ? match : String(values[key]));
