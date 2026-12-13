// Eternal Core 3.4.5: the words of Core's notifications and launch screen (Core Dashboard > Settings > Notifications and
// Look > Launch screen; the launch screen's own steps) in Core's 12 languages. No plumbing words: never Decky, Playhub
// or a folder name. Self-contained: tests/core345fold.test.mjs loads it alone.

import type { NotifyKind } from "./coreNotify";

export type NotifyCopy = {
  title: string; on: string; onHint: string; place: string; volume: string; volumeHint: string; sounds: string; soundsHint: string;
  durations: string; durationsHint: string; seconds: string; show: string; showHint: string; preview: string; previewHint: string;
  sample: string; standDown: string; kinds: Record<NotifyKind, string>;
};
export type LaunchSteps = { starting: string; license: string; files: string; installing: string; cloud: string; stats: string; controller: string; preparing: string; delayed: string; confirm: string; waitingGame: string; updating: string;
  // 3.5.2 (Warp): Steam's first-run install scripts, shader processing and update checks in Core's words.
  firstRun: string; shaders: string; checkingUpdates: string };
export type LaunchCopy = {
  title: string; on: string; onHint: string; info: string; infoHint: string; timeout: string; timeoutHint: string; timeoutAfter: string;
  exitDelay: string; exitDelayHint: string; seconds: string; standDown: string; close: string; steps: LaunchSteps;
};

const notify: Record<string, NotifyCopy> = {
  en: { title: "Notifications", on: "Core notifications", onHint: "Steam's pop-ups in Core's look, over games too.", place: "Where they appear",
    volume: "Volume on screen", volumeHint: "Shows the volume in Core's look when it changes.", sounds: "Notification sounds", soundsHint: "Steam's sound plays with each notification.",
    durations: "How long they stay", durationsHint: "A different time for each kind.", seconds: "{n} s", show: "What to show", showHint: "Turn a kind off and it no longer pops up; Steam still keeps it in your notifications.",
    preview: "Try them", previewHint: "Shows one now, as it will look.", sample: "This is how it looks.",
    standDown: "The separate Notifications plugin is still running, so Core's own stay off for now. Put it away in Health to switch to Core's.",
    kinds: { achievement: "Achievement", message: "Message", invite: "Invite", friend: "Friend status", download: "Download", screenshot: "Screenshot", controller: "Controller", warning: "Warning", system: "System", community: "Community" } },
  it: { title: "Notifiche", on: "Notifiche di Core", onHint: "I pop-up di Steam con l'aspetto di Core, anche sopra i giochi.", place: "Dove compaiono",
    volume: "Volume a schermo", volumeHint: "Mostra il volume con l'aspetto di Core quando cambia.", sounds: "Suoni delle notifiche", soundsHint: "Il suono di Steam accompagna ogni notifica.",
    durations: "Quanto restano", durationsHint: "Un tempo diverso per ogni tipo.", seconds: "{n} s", show: "Cosa mostrare", showHint: "Un tipo spento non compare più; Steam lo tiene comunque tra le notifiche.",
    preview: "Provale", previewHint: "Ne mostra una adesso, così come apparirà.", sample: "Ecco come appare.",
    standDown: "Il plugin Notifiche separato è ancora attivo, quindi quelle di Core restano spente per ora. Mettilo da parte in Stato per passare a Core.",
    kinds: { achievement: "Obiettivo", message: "Messaggio", invite: "Invito", friend: "Stato amici", download: "Download", screenshot: "Screenshot", controller: "Controller", warning: "Avviso", system: "Sistema", community: "Comunità" } },
  es: { title: "Notificaciones", on: "Notificaciones de Core", onHint: "Los avisos de Steam con el aspecto de Core, también sobre los juegos.", place: "Dónde aparecen",
    volume: "Volumen en pantalla", volumeHint: "Muestra el volumen con el aspecto de Core cuando cambia.", sounds: "Sonidos de notificación", soundsHint: "Cada notificación suena con el sonido de Steam.",
    durations: "Cuánto duran", durationsHint: "Un tiempo distinto para cada tipo.", seconds: "{n} s", show: "Qué mostrar", showHint: "Un tipo desactivado ya no aparece; Steam lo sigue guardando en tus notificaciones.",
    preview: "Probarlas", previewHint: "Muestra una ahora, tal como se verá.", sample: "Así se ve.",
    standDown: "El plugin de notificaciones separado sigue activo, así que las de Core están apagadas por ahora. Apártalo en Estado para pasar a las de Core.",
    kinds: { achievement: "Logro", message: "Mensaje", invite: "Invitación", friend: "Estado de amigos", download: "Descarga", screenshot: "Captura", controller: "Mando", warning: "Aviso", system: "Sistema", community: "Comunidad" } },
  fr: { title: "Notifications", on: "Notifications de Core", onHint: "Les pop-ups de Steam au style de Core, même par-dessus les jeux.", place: "Où elles apparaissent",
    volume: "Volume à l'écran", volumeHint: "Affiche le volume au style de Core quand il change.", sounds: "Sons des notifications", soundsHint: "Le son de Steam accompagne chaque notification.",
    durations: "Durée d'affichage", durationsHint: "Une durée différente pour chaque type.", seconds: "{n} s", show: "Quoi afficher", showHint: "Un type désactivé n'apparaît plus ; Steam le garde quand même dans tes notifications.",
    preview: "Les essayer", previewHint: "En affiche une maintenant, telle qu'elle apparaîtra.", sample: "Voici à quoi ça ressemble.",
    standDown: "Le plugin Notifications séparé tourne encore, donc celles de Core restent éteintes pour l'instant. Écarte-le dans État pour passer à celles de Core.",
    kinds: { achievement: "Succès", message: "Message", invite: "Invitation", friend: "Statut des amis", download: "Téléchargement", screenshot: "Capture d'écran", controller: "Manette", warning: "Alerte", system: "Système", community: "Communauté" } },
  de: { title: "Benachrichtigungen", on: "Core-Benachrichtigungen", onHint: "Steams Pop-ups im Core-Look, auch über Spielen.", place: "Wo sie erscheinen",
    volume: "Lautstärke auf dem Bildschirm", volumeHint: "Zeigt die Lautstärke im Core-Look, wenn sie sich ändert.", sounds: "Benachrichtigungstöne", soundsHint: "Steams Ton erklingt bei jeder Benachrichtigung.",
    durations: "Wie lange sie bleiben", durationsHint: "Eine eigene Zeit für jede Art.", seconds: "{n} s", show: "Was erscheint", showHint: "Eine ausgeschaltete Art erscheint nicht mehr; Steam behält sie trotzdem in deinen Benachrichtigungen.",
    preview: "Ausprobieren", previewHint: "Zeigt jetzt eine, so wie sie aussehen wird.", sample: "So sieht es aus.",
    standDown: "Das separate Benachrichtigungs-Plugin läuft noch, deshalb bleiben die von Core vorerst aus. Räume es unter Zustand weg, um zu Core zu wechseln.",
    kinds: { achievement: "Erfolg", message: "Nachricht", invite: "Einladung", friend: "Freundesstatus", download: "Download", screenshot: "Screenshot", controller: "Controller", warning: "Warnung", system: "System", community: "Community" } },
  pt: { title: "Notificações", on: "Notificações do Core", onHint: "Os pop-ups do Steam com o visual do Core, também sobre os jogos.", place: "Onde aparecem",
    volume: "Volume no ecrã", volumeHint: "Mostra o volume com o visual do Core quando muda.", sounds: "Sons das notificações", soundsHint: "O som do Steam acompanha cada notificação.",
    durations: "Quanto tempo ficam", durationsHint: "Um tempo diferente para cada tipo.", seconds: "{n} s", show: "O que mostrar", showHint: "Um tipo desligado deixa de aparecer; o Steam continua a guardá-lo nas notificações.",
    preview: "Experimentar", previewHint: "Mostra uma agora, tal como vai aparecer.", sample: "É assim que fica.",
    standDown: "O plugin de notificações separado ainda está ativo, por isso as do Core ficam desligadas por agora. Afaste-o em Estado para passar às do Core.",
    kinds: { achievement: "Conquista", message: "Mensagem", invite: "Convite", friend: "Estado dos amigos", download: "Transferência", screenshot: "Captura de ecrã", controller: "Comando", warning: "Aviso", system: "Sistema", community: "Comunidade" } },
  uk: { title: "Сповіщення", on: "Сповіщення Core", onHint: "Спливні вікна Steam у стилі Core, навіть поверх ігор.", place: "Де з'являються",
    volume: "Гучність на екрані", volumeHint: "Показує гучність у стилі Core, коли вона змінюється.", sounds: "Звуки сповіщень", soundsHint: "Кожне сповіщення супроводжує звук Steam.",
    durations: "Скільки тримаються", durationsHint: "Окремий час для кожного виду.", seconds: "{n} с", show: "Що показувати", showHint: "Вимкнений вид більше не з'являється; Steam усе одно зберігає його у сповіщеннях.",
    preview: "Спробувати", previewHint: "Показує одне зараз, так, як воно виглядатиме.", sample: "Ось як це виглядає.",
    standDown: "Окремий плагін сповіщень ще працює, тому сповіщення Core поки вимкнені. Приберіть його в розділі Стан, щоб перейти на Core.",
    kinds: { achievement: "Досягнення", message: "Повідомлення", invite: "Запрошення", friend: "Статус друзів", download: "Завантаження", screenshot: "Знімок екрана", controller: "Контролер", warning: "Попередження", system: "Система", community: "Спільнота" } },
  ru: { title: "Уведомления", on: "Уведомления Core", onHint: "Всплывающие окна Steam в стиле Core, даже поверх игр.", place: "Где появляются",
    volume: "Громкость на экране", volumeHint: "Показывает громкость в стиле Core, когда она меняется.", sounds: "Звуки уведомлений", soundsHint: "Каждое уведомление сопровождает звук Steam.",
    durations: "Сколько держатся", durationsHint: "Своё время для каждого вида.", seconds: "{n} с", show: "Что показывать", showHint: "Выключенный вид больше не появляется; Steam всё равно хранит его в уведомлениях.",
    preview: "Попробовать", previewHint: "Показывает одно сейчас, так, как оно будет выглядеть.", sample: "Вот как это выглядит.",
    standDown: "Отдельный плагин уведомлений ещё работает, поэтому уведомления Core пока выключены. Уберите его в разделе Состояние, чтобы перейти на Core.",
    kinds: { achievement: "Достижение", message: "Сообщение", invite: "Приглашение", friend: "Статус друзей", download: "Загрузка", screenshot: "Снимок экрана", controller: "Контроллер", warning: "Предупреждение", system: "Система", community: "Сообщество" } },
  zh: { title: "通知", on: "Core 通知", onHint: "以 Core 的外观显示 Steam 弹出通知，游戏中也一样。", place: "显示位置",
    volume: "屏幕音量", volumeHint: "音量变化时以 Core 的外观显示。", sounds: "通知声音", soundsHint: "每条通知都会播放 Steam 的提示音。",
    durations: "停留时间", durationsHint: "每种通知可设不同时间。", seconds: "{n} 秒", show: "显示内容", showHint: "关闭的类型不再弹出；Steam 仍会保留在通知中。",
    preview: "试一下", previewHint: "立即显示一条，看看效果。", sample: "效果如此。",
    standDown: "独立的通知插件仍在运行，因此 Core 的通知暂时关闭。在“状态”中将其移开即可切换到 Core。",
    kinds: { achievement: "成就", message: "消息", invite: "邀请", friend: "好友状态", download: "下载", screenshot: "截图", controller: "控制器", warning: "警告", system: "系统", community: "社区" } },
  ja: { title: "通知", on: "Core の通知", onHint: "Steam のポップアップを Core のデザインで表示します。ゲーム中も。", place: "表示する位置",
    volume: "画面の音量表示", volumeHint: "音量が変わると Core のデザインで表示します。", sounds: "通知音", soundsHint: "通知ごとに Steam の音が鳴ります。",
    durations: "表示時間", durationsHint: "種類ごとに時間を変えられます。", seconds: "{n} 秒", show: "表示するもの", showHint: "オフにした種類はポップアップしません。Steam の通知には残ります。",
    preview: "試す", previewHint: "実際の見た目で今ひとつ表示します。", sample: "このように表示されます。",
    standDown: "別の通知プラグインがまだ動いているため、Core の通知は今はオフです。「状態」で片付けると Core に切り替わります。",
    kinds: { achievement: "実績", message: "メッセージ", invite: "招待", friend: "フレンドの状態", download: "ダウンロード", screenshot: "スクリーンショット", controller: "コントローラー", warning: "警告", system: "システム", community: "コミュニティ" } },
  ko: { title: "알림", on: "Core 알림", onHint: "Steam 팝업을 Core 디자인으로 표시합니다. 게임 중에도요.", place: "표시 위치",
    volume: "화면 볼륨 표시", volumeHint: "볼륨이 바뀌면 Core 디자인으로 보여 줍니다.", sounds: "알림 소리", soundsHint: "알림마다 Steam 소리가 납니다.",
    durations: "표시 시간", durationsHint: "종류마다 다른 시간을 정할 수 있습니다.", seconds: "{n}초", show: "표시할 항목", showHint: "끈 종류는 더 이상 팝업되지 않지만 Steam 알림에는 남습니다.",
    preview: "미리 보기", previewHint: "실제 모습으로 지금 하나를 보여 줍니다.", sample: "이렇게 보입니다.",
    standDown: "별도의 알림 플러그인이 아직 실행 중이라 Core 알림은 지금 꺼져 있습니다. 상태에서 치우면 Core 알림으로 바뀝니다.",
    kinds: { achievement: "도전 과제", message: "메시지", invite: "초대", friend: "친구 상태", download: "다운로드", screenshot: "스크린샷", controller: "컨트롤러", warning: "경고", system: "시스템", community: "커뮤니티" } },
  hi: { title: "सूचनाएँ", on: "Core सूचनाएँ", onHint: "Steam के पॉप-अप Core के रूप में, गेम के ऊपर भी।", place: "कहाँ दिखें",
    volume: "स्क्रीन पर वॉल्यूम", volumeHint: "वॉल्यूम बदलने पर उसे Core के रूप में दिखाता है।", sounds: "सूचना ध्वनियाँ", soundsHint: "हर सूचना के साथ Steam की ध्वनि बजती है।",
    durations: "कितनी देर रहें", durationsHint: "हर प्रकार के लिए अलग समय।", seconds: "{n} से.", show: "क्या दिखाएँ", showHint: "बंद किया प्रकार अब पॉप-अप नहीं होगा; Steam उसे सूचनाओं में फिर भी रखता है।",
    preview: "आज़माएँ", previewHint: "अभी एक दिखाता है, जैसी वह दिखेगी।", sample: "यह ऐसी दिखती है।",
    standDown: "अलग सूचना प्लगइन अभी चल रहा है, इसलिए Core की सूचनाएँ फ़िलहाल बंद हैं। Core पर जाने के लिए उसे स्थिति में हटा दें।",
    kinds: { achievement: "उपलब्धि", message: "संदेश", invite: "आमंत्रण", friend: "मित्र स्थिति", download: "डाउनलोड", screenshot: "स्क्रीनशॉट", controller: "कंट्रोलर", warning: "चेतावनी", system: "सिस्टम", community: "समुदाय" } },
};

const launch: Record<string, LaunchCopy> = {
  en: { title: "Launch screen", on: "Launch screen", onHint: "Core's screen while a game starts, until the game is ready.", info: "Launch steps", infoHint: "Shows what Steam is doing: checking files, syncing saves…",
    timeout: "Close after a while", timeoutHint: "Closes even if the game has not shown up yet.", timeoutAfter: "Close after", exitDelay: "Stay once the game is ready", exitDelayHint: "Hides the game's first black frames.", seconds: "{n} s",
    standDown: "The separate Launch Curtain plugin is still running, so Core's launch screen stays off for now. Put it away in Health to switch to Core's.", close: "Close",
    steps: { starting: "Starting", license: "Checking your licence", files: "Checking files", installing: "Installing components", cloud: "Syncing your saves", stats: "Syncing stats", controller: "Syncing controller settings", preparing: "Getting ready", delayed: "Waiting for another task", confirm: "Waiting for your answer", waitingGame: "Waiting for the game", updating: "Updating", firstRun: "Setting up for first launch", shaders: "Preparing shaders", checkingUpdates: "Checking for updates" } },
  it: { title: "Schermata di avvio", on: "Schermata di avvio", onHint: "La schermata di Core mentre un gioco parte, finché il gioco è pronto.", info: "Fasi dell'avvio", infoHint: "Mostra cosa sta facendo Steam: controllo dei file, sincronizzazione dei salvataggi…",
    timeout: "Chiudi dopo un po'", timeoutHint: "Si chiude anche se il gioco non è ancora comparso.", timeoutAfter: "Chiudi dopo", exitDelay: "Resta quando il gioco è pronto", exitDelayHint: "Nasconde i primi fotogrammi neri del gioco.", seconds: "{n} s",
    standDown: "Il plugin Launch Curtain separato è ancora attivo, quindi la schermata di Core resta spenta per ora. Mettilo da parte in Stato per passare a Core.", close: "Chiudi",
    steps: { starting: "Avvio", license: "Controllo della licenza", files: "Controllo dei file", installing: "Installazione dei componenti", cloud: "Sincronizzazione dei salvataggi", stats: "Sincronizzazione delle statistiche", controller: "Sincronizzazione del controller", preparing: "Preparazione", delayed: "In attesa di un'altra operazione", confirm: "In attesa della tua risposta", waitingGame: "In attesa del gioco", updating: "Aggiornamento", firstRun: "Preparazione al primo avvio", shaders: "Preparazione degli shader", checkingUpdates: "Ricerca di aggiornamenti" } },
  es: { title: "Pantalla de inicio", on: "Pantalla de inicio", onHint: "La pantalla de Core mientras arranca un juego, hasta que está listo.", info: "Pasos del inicio", infoHint: "Muestra lo que hace Steam: comprobar archivos, sincronizar partidas…",
    timeout: "Cerrar tras un tiempo", timeoutHint: "Se cierra aunque el juego aún no haya aparecido.", timeoutAfter: "Cerrar tras", exitDelay: "Seguir cuando el juego esté listo", exitDelayHint: "Oculta los primeros fotogramas negros del juego.", seconds: "{n} s",
    standDown: "El plugin Launch Curtain separado sigue activo, así que la pantalla de Core está apagada por ahora. Apártalo en Estado para pasar a la de Core.", close: "Cerrar",
    steps: { starting: "Iniciando", license: "Comprobando tu licencia", files: "Comprobando archivos", installing: "Instalando componentes", cloud: "Sincronizando tus partidas", stats: "Sincronizando estadísticas", controller: "Sincronizando el mando", preparing: "Preparando", delayed: "Esperando otra tarea", confirm: "Esperando tu respuesta", waitingGame: "Esperando al juego", updating: "Actualizando", firstRun: "Preparando el primer inicio", shaders: "Preparando sombreadores", checkingUpdates: "Buscando actualizaciones" } },
  fr: { title: "Écran de lancement", on: "Écran de lancement", onHint: "L'écran de Core pendant le démarrage d'un jeu, jusqu'à ce qu'il soit prêt.", info: "Étapes du lancement", infoHint: "Montre ce que fait Steam : vérification des fichiers, synchronisation des sauvegardes…",
    timeout: "Fermer au bout d'un moment", timeoutHint: "Se ferme même si le jeu n'est pas encore apparu.", timeoutAfter: "Fermer après", exitDelay: "Rester quand le jeu est prêt", exitDelayHint: "Cache les premières images noires du jeu.", seconds: "{n} s",
    standDown: "Le plugin Launch Curtain séparé tourne encore, donc l'écran de Core reste éteint pour l'instant. Écarte-le dans État pour passer à celui de Core.", close: "Fermer",
    steps: { starting: "Démarrage", license: "Vérification de ta licence", files: "Vérification des fichiers", installing: "Installation des composants", cloud: "Synchronisation des sauvegardes", stats: "Synchronisation des statistiques", controller: "Synchronisation de la manette", preparing: "Préparation", delayed: "En attente d'une autre tâche", confirm: "En attente de ta réponse", waitingGame: "En attente du jeu", updating: "Mise à jour", firstRun: "Préparation du premier lancement", shaders: "Préparation des shaders", checkingUpdates: "Recherche de mises à jour" } },
  de: { title: "Startbildschirm", on: "Startbildschirm", onHint: "Cores Bildschirm, während ein Spiel startet, bis es bereit ist.", info: "Startschritte", infoHint: "Zeigt, was Steam gerade tut: Dateien prüfen, Spielstände synchronisieren…",
    timeout: "Nach einer Weile schließen", timeoutHint: "Schließt auch, wenn das Spiel noch nicht erschienen ist.", timeoutAfter: "Schließen nach", exitDelay: "Bleiben, wenn das Spiel bereit ist", exitDelayHint: "Verdeckt die ersten schwarzen Bilder des Spiels.", seconds: "{n} s",
    standDown: "Das separate Launch-Curtain-Plugin läuft noch, deshalb bleibt Cores Startbildschirm vorerst aus. Räume es unter Zustand weg, um zu Core zu wechseln.", close: "Schließen",
    steps: { starting: "Wird gestartet", license: "Lizenz wird geprüft", files: "Dateien werden geprüft", installing: "Komponenten werden installiert", cloud: "Spielstände werden synchronisiert", stats: "Statistiken werden synchronisiert", controller: "Controller wird synchronisiert", preparing: "Wird vorbereitet", delayed: "Wartet auf eine andere Aufgabe", confirm: "Wartet auf deine Antwort", waitingGame: "Wartet auf das Spiel", updating: "Wird aktualisiert", firstRun: "Erster Start wird vorbereitet", shaders: "Shader werden vorbereitet", checkingUpdates: "Suche nach Updates" } },
  pt: { title: "Ecrã de arranque", on: "Ecrã de arranque", onHint: "O ecrã do Core enquanto um jogo arranca, até estar pronto.", info: "Passos do arranque", infoHint: "Mostra o que o Steam está a fazer: verificar ficheiros, sincronizar jogos guardados…",
    timeout: "Fechar após algum tempo", timeoutHint: "Fecha mesmo que o jogo ainda não tenha aparecido.", timeoutAfter: "Fechar após", exitDelay: "Ficar quando o jogo estiver pronto", exitDelayHint: "Esconde as primeiras imagens pretas do jogo.", seconds: "{n} s",
    standDown: "O plugin Launch Curtain separado ainda está ativo, por isso o ecrã do Core fica desligado por agora. Afaste-o em Estado para passar ao do Core.", close: "Fechar",
    steps: { starting: "A iniciar", license: "A verificar a licença", files: "A verificar ficheiros", installing: "A instalar componentes", cloud: "A sincronizar os jogos guardados", stats: "A sincronizar estatísticas", controller: "A sincronizar o comando", preparing: "A preparar", delayed: "À espera de outra tarefa", confirm: "À espera da tua resposta", waitingGame: "À espera do jogo", updating: "A atualizar", firstRun: "A preparar o primeiro arranque", shaders: "A preparar shaders", checkingUpdates: "A procurar atualizações" } },
  uk: { title: "Екран запуску", on: "Екран запуску", onHint: "Екран Core, поки гра запускається, доки вона не буде готова.", info: "Етапи запуску", infoHint: "Показує, що робить Steam: перевірка файлів, синхронізація збережень…",
    timeout: "Закрити через деякий час", timeoutHint: "Закривається, навіть якщо гра ще не з'явилася.", timeoutAfter: "Закрити через", exitDelay: "Лишатися, коли гра готова", exitDelayHint: "Приховує перші чорні кадри гри.", seconds: "{n} с",
    standDown: "Окремий плагін Launch Curtain ще працює, тому екран Core поки вимкнений. Приберіть його в розділі Стан, щоб перейти на Core.", close: "Закрити",
    steps: { starting: "Запуск", license: "Перевірка ліцензії", files: "Перевірка файлів", installing: "Встановлення компонентів", cloud: "Синхронізація збережень", stats: "Синхронізація статистики", controller: "Синхронізація контролера", preparing: "Підготовка", delayed: "Очікування іншого завдання", confirm: "Очікування вашої відповіді", waitingGame: "Очікування гри", updating: "Оновлення", firstRun: "Підготовка до першого запуску", shaders: "Підготовка шейдерів", checkingUpdates: "Перевірка оновлень" } },
  ru: { title: "Экран запуска", on: "Экран запуска", onHint: "Экран Core, пока игра запускается, до её готовности.", info: "Этапы запуска", infoHint: "Показывает, что делает Steam: проверка файлов, синхронизация сохранений…",
    timeout: "Закрыть через некоторое время", timeoutHint: "Закрывается, даже если игра ещё не появилась.", timeoutAfter: "Закрыть через", exitDelay: "Оставаться, когда игра готова", exitDelayHint: "Скрывает первые чёрные кадры игры.", seconds: "{n} с",
    standDown: "Отдельный плагин Launch Curtain ещё работает, поэтому экран Core пока выключен. Уберите его в разделе Состояние, чтобы перейти на Core.", close: "Закрыть",
    steps: { starting: "Запуск", license: "Проверка лицензии", files: "Проверка файлов", installing: "Установка компонентов", cloud: "Синхронизация сохранений", stats: "Синхронизация статистики", controller: "Синхронизация контроллера", preparing: "Подготовка", delayed: "Ожидание другой задачи", confirm: "Ожидание вашего ответа", waitingGame: "Ожидание игры", updating: "Обновление", firstRun: "Подготовка к первому запуску", shaders: "Подготовка шейдеров", checkingUpdates: "Проверка обновлений" } },
  zh: { title: "启动画面", on: "启动画面", onHint: "游戏启动时显示 Core 的画面，直到游戏就绪。", info: "启动步骤", infoHint: "显示 Steam 正在做什么：检查文件、同步存档……",
    timeout: "一段时间后关闭", timeoutHint: "即使游戏尚未出现也会关闭。", timeoutAfter: "关闭时间", exitDelay: "游戏就绪后停留", exitDelayHint: "遮住游戏开头的黑屏。", seconds: "{n} 秒",
    standDown: "独立的 Launch Curtain 插件仍在运行，因此 Core 的启动画面暂时关闭。在“状态”中将其移开即可切换到 Core。", close: "关闭",
    steps: { starting: "正在启动", license: "正在检查许可", files: "正在检查文件", installing: "正在安装组件", cloud: "正在同步存档", stats: "正在同步统计", controller: "正在同步控制器设置", preparing: "正在准备", delayed: "正在等待其他任务", confirm: "正在等待你的回答", waitingGame: "正在等待游戏", updating: "正在更新", firstRun: "正在为首次启动做准备", shaders: "正在准备着色器", checkingUpdates: "正在检查更新" } },
  ja: { title: "起動画面", on: "起動画面", onHint: "ゲームの起動中、準備ができるまで Core の画面を表示します。", info: "起動の手順", infoHint: "Steam の処理内容を表示します：ファイルの確認、セーブの同期…",
    timeout: "しばらくしたら閉じる", timeoutHint: "ゲームがまだ表示されていなくても閉じます。", timeoutAfter: "閉じるまで", exitDelay: "準備完了後も表示", exitDelayHint: "ゲーム冒頭の黒い画面を隠します。", seconds: "{n} 秒",
    standDown: "別の Launch Curtain プラグインがまだ動いているため、Core の起動画面は今はオフです。「状態」で片付けると Core に切り替わります。", close: "閉じる",
    steps: { starting: "起動中", license: "ライセンスを確認中", files: "ファイルを確認中", installing: "コンポーネントをインストール中", cloud: "セーブを同期中", stats: "統計を同期中", controller: "コントローラー設定を同期中", preparing: "準備中", delayed: "他の処理を待機中", confirm: "応答を待っています", waitingGame: "ゲームを待っています", updating: "アップデート中", firstRun: "初回起動の準備中", shaders: "シェーダーを準備中", checkingUpdates: "アップデートを確認中" } },
  ko: { title: "실행 화면", on: "실행 화면", onHint: "게임이 시작되는 동안 준비될 때까지 Core 화면을 보여 줍니다.", info: "실행 단계", infoHint: "Steam이 하는 일을 보여 줍니다: 파일 확인, 저장 동기화…",
    timeout: "잠시 후 닫기", timeoutHint: "게임이 아직 나타나지 않아도 닫힙니다.", timeoutAfter: "닫기까지", exitDelay: "게임 준비 후 유지", exitDelayHint: "게임 첫 검은 화면을 가립니다.", seconds: "{n}초",
    standDown: "별도의 Launch Curtain 플러그인이 아직 실행 중이라 Core 실행 화면은 지금 꺼져 있습니다. 상태에서 치우면 Core 화면으로 바뀝니다.", close: "닫기",
    steps: { starting: "시작 중", license: "라이선스 확인 중", files: "파일 확인 중", installing: "구성 요소 설치 중", cloud: "저장 동기화 중", stats: "통계 동기화 중", controller: "컨트롤러 설정 동기화 중", preparing: "준비 중", delayed: "다른 작업 대기 중", confirm: "응답을 기다리는 중", waitingGame: "게임을 기다리는 중", updating: "업데이트 중", firstRun: "첫 실행 준비 중", shaders: "셰이더 준비 중", checkingUpdates: "업데이트 확인 중" } },
  hi: { title: "लॉन्च स्क्रीन", on: "लॉन्च स्क्रीन", onHint: "गेम शुरू होते समय, तैयार होने तक Core की स्क्रीन।", info: "लॉन्च के चरण", infoHint: "दिखाता है कि Steam क्या कर रहा है: फ़ाइलें जाँचना, सेव सिंक करना…",
    timeout: "कुछ देर बाद बंद करें", timeoutHint: "गेम न दिखा हो तब भी बंद हो जाती है।", timeoutAfter: "बंद होने में", exitDelay: "गेम तैयार होने पर रुकें", exitDelayHint: "गेम के शुरुआती काले फ़्रेम छिपाती है।", seconds: "{n} से.",
    standDown: "अलग Launch Curtain प्लगइन अभी चल रहा है, इसलिए Core की लॉन्च स्क्रीन फ़िलहाल बंद है। Core पर जाने के लिए उसे स्थिति में हटा दें।", close: "बंद करें",
    steps: { starting: "शुरू हो रहा है", license: "लाइसेंस जाँचा जा रहा है", files: "फ़ाइलें जाँची जा रही हैं", installing: "घटक इंस्टॉल हो रहे हैं", cloud: "सेव सिंक हो रहे हैं", stats: "आँकड़े सिंक हो रहे हैं", controller: "कंट्रोलर सेटिंग सिंक हो रही हैं", preparing: "तैयारी हो रही है", delayed: "दूसरे काम का इंतज़ार", confirm: "आपके जवाब का इंतज़ार", waitingGame: "गेम का इंतज़ार", updating: "अपडेट हो रहा है", firstRun: "पहली बार चलाने की तैयारी", shaders: "शेडर तैयार हो रहे हैं", checkingUpdates: "अपडेट जाँचे जा रहे हैं" } },
};

const language = (locale: string) => { const l = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return l === "ua" ? "uk" : l; };
export const foldLanguages = Object.keys(notify);
export const notifyCopy = (locale: string): NotifyCopy => notify[language(locale)] ?? notify.en;
export const launchCopy = (locale: string): LaunchCopy => launch[language(locale)] ?? launch.en;
export const secondsText = (template: string, value: number) => template.replace("{n}", (Math.round(value * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 }));

// About (Core Dashboard > System): the credit for what Core folded in. Names stay as their authors wrote them.
const credit: Record<string, string> = {
  en: "Notifications and the launch screen are based on Playhub Notifications and Launch Curtain by Andrea Sgarro (LoZazaMastro), MIT licence.",
  it: "Le notifiche e la schermata di avvio si basano su Playhub Notifications e Launch Curtain di Andrea Sgarro (LoZazaMastro), licenza MIT.",
  es: "Las notificaciones y la pantalla de inicio se basan en Playhub Notifications y Launch Curtain de Andrea Sgarro (LoZazaMastro), licencia MIT.",
  fr: "Les notifications et l'écran de lancement reposent sur Playhub Notifications et Launch Curtain d'Andrea Sgarro (LoZazaMastro), licence MIT.",
  de: "Benachrichtigungen und Startbildschirm basieren auf Playhub Notifications und Launch Curtain von Andrea Sgarro (LoZazaMastro), MIT-Lizenz.",
  pt: "As notificações e o ecrã de arranque baseiam-se em Playhub Notifications e Launch Curtain de Andrea Sgarro (LoZazaMastro), licença MIT.",
  uk: "Сповіщення та екран запуску засновані на Playhub Notifications і Launch Curtain від Andrea Sgarro (LoZazaMastro), ліцензія MIT.",
  ru: "Уведомления и экран запуска основаны на Playhub Notifications и Launch Curtain от Andrea Sgarro (LoZazaMastro), лицензия MIT.",
  zh: "通知和启动画面基于 Andrea Sgarro (LoZazaMastro) 的 Playhub Notifications 和 Launch Curtain，MIT 许可证。",
  ja: "通知と起動画面は Andrea Sgarro (LoZazaMastro) による Playhub Notifications と Launch Curtain をもとにしています（MIT ライセンス）。",
  ko: "알림과 실행 화면은 Andrea Sgarro (LoZazaMastro)의 Playhub Notifications와 Launch Curtain을 기반으로 합니다(MIT 라이선스).",
  hi: "सूचनाएँ और लॉन्च स्क्रीन Andrea Sgarro (LoZazaMastro) के Playhub Notifications और Launch Curtain पर आधारित हैं, MIT लाइसेंस।",
};
export const foldCredit = (locale: string): string => credit[language(locale)] ?? credit.en;
