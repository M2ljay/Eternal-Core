// Eternal Core 3.5.5 (Mark V Wave 1): plain-English error toasts with Ask Jarvis. The pure half (no imports;
// tests/core3505-search.test.mjs loads it alone): the catalogue of known errors with Core's wording in its 12 languages,
// the classifier that turns a raw error (an agent HTTP failure, a Python exception the backend handed up, a Decky call
// that failed, a Steam call Steam turned down, a plugin bridge's fixed reason) into one catalogue entry and a short code,
// the redaction every text passes before it may leave the PC for Jarvis (no tokens or keys, user-profile paths shortened,
// URLs without their query strings), the reporter that dedupes and rate-limits so a failure never becomes a storm, the
// prompt Jarvis gets, and the UI tour's errorToasts3505 check. core3505ErrorsRuntime.ts wires it to Core's toast sender,
// the backend and Jarvis; CoreSearch3505.tsx draws the Quick Access card and Settings > Core > Health > Status's details.

export const ERRORS_3505_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;
export type ErrorKey = "agent" | "homeServer" | "homeAssistant" | "signIn" | "network" | "timeout" | "plugin" | "pluginInstall" | "steam" | "launch"
  | "diskFull" | "permission" | "notFound" | "update" | "download" | "jarvis" | "unknown";
export const ERROR_KEYS_3505: readonly ErrorKey[] = ["agent", "homeServer", "homeAssistant", "signIn", "network", "timeout", "plugin", "pluginInstall", "steam", "launch",
  "diskFull", "permission", "notFound", "update", "download", "jarvis", "unknown"];
// The code's prefix per entry (shown after the line: "Couldn't reach the home server. Check it's on. · E-HOME-503").
export const ERROR_PREFIX_3505: Readonly<Record<ErrorKey, string>> = Object.freeze({
  agent: "E-CORE", homeServer: "E-HOME", homeAssistant: "E-HA", signIn: "E-AUTH", network: "E-NET", timeout: "E-TIME", plugin: "E-PLUG", pluginInstall: "E-INST",
  steam: "E-STEAM", launch: "E-PLAY", diskFull: "E-DISK", permission: "E-PERM", notFound: "E-GONE", update: "E-UPD", download: "E-DL", jarvis: "E-JRV", unknown: "E",
});

type Lines = Record<ErrorKey, string>;
type Words = {
  title: string; askJarvis: string; askHint: string; details: string; recent: string; none: string; dismiss: string; asking: string; askFailed: string;
  code: string; page: string; seen: string; clear: string; jarvisSays: string;
};
const LINES: Record<string, Lines> = {
  en: {
    agent: "Core's background service isn't answering. Give it a moment, then try again.", homeServer: "Couldn't reach the home server. Check it's on.",
    homeAssistant: "Couldn't reach Home Assistant. Check the server is on.", signIn: "The sign-in was refused. Add a new key in Settings > Core.",
    network: "No connection. Check the network and try again.", timeout: "That took too long. Try again in a moment.",
    plugin: "A plugin didn't answer. Try again, or restart plugins in Settings > Core > Health.", pluginInstall: "Couldn't install that plugin. Try again from Settings > Core > Plugins.",
    steam: "Steam turned that down. Try again from Steam's own menu.", launch: "The game didn't start. Try again from its page.",
    diskFull: "The drive is full. Free up some space and try again.", permission: "Windows blocked that. Restarting Core may help.", notFound: "That isn't there any more.",
    update: "Couldn't check for updates. Check the internet connection.", download: "The download stopped. Try it again from Downloads.",
    jarvis: "Jarvis can't be reached right now.", unknown: "Something went wrong ({code}).",
  },
  it: {
    agent: "Il servizio di Core non risponde. Attendi un momento e riprova.", homeServer: "Impossibile raggiungere il server di casa. Controlla che sia acceso.",
    homeAssistant: "Impossibile raggiungere Home Assistant. Controlla che il server sia acceso.", signIn: "Accesso rifiutato. Aggiungi una nuova chiave in Impostazioni > Core.",
    network: "Nessuna connessione. Controlla la rete e riprova.", timeout: "Ci è voluto troppo. Riprova tra un momento.",
    plugin: "Un plugin non ha risposto. Riprova, o riavvia i plugin in Impostazioni > Core > Stato.", pluginInstall: "Impossibile installare il plugin. Riprova da Impostazioni > Core > Plugin.",
    steam: "Steam ha rifiutato. Riprova dal menu di Steam.", launch: "Il gioco non è partito. Riprova dalla sua pagina.",
    diskFull: "L'unità è piena. Libera spazio e riprova.", permission: "Windows l'ha bloccato. Riavviare Core può aiutare.", notFound: "Non c'è più.",
    update: "Impossibile cercare aggiornamenti. Controlla la connessione a internet.", download: "Il download si è fermato. Riprova da Download.",
    jarvis: "Jarvis non è raggiungibile ora.", unknown: "Qualcosa è andato storto ({code}).",
  },
  es: {
    agent: "El servicio de Core no responde. Espera un momento e inténtalo de nuevo.", homeServer: "No se pudo conectar con el servidor de casa. Comprueba que esté encendido.",
    homeAssistant: "No se pudo conectar con Home Assistant. Comprueba que el servidor esté encendido.", signIn: "Se rechazó el acceso. Añade una clave nueva en Ajustes > Core.",
    network: "Sin conexión. Revisa la red e inténtalo de nuevo.", timeout: "Tardó demasiado. Inténtalo de nuevo en un momento.",
    plugin: "Un plugin no respondió. Inténtalo de nuevo o reinicia los plugins en Ajustes > Core > Estado.", pluginInstall: "No se pudo instalar el plugin. Inténtalo desde Ajustes > Core > Plugins.",
    steam: "Steam lo rechazó. Inténtalo desde el menú de Steam.", launch: "El juego no se inició. Inténtalo desde su página.",
    diskFull: "La unidad está llena. Libera espacio e inténtalo de nuevo.", permission: "Windows lo bloqueó. Reiniciar Core puede ayudar.", notFound: "Eso ya no está.",
    update: "No se pudieron buscar actualizaciones. Revisa la conexión a internet.", download: "La descarga se detuvo. Vuelve a intentarlo desde Descargas.",
    jarvis: "No se puede contactar con Jarvis ahora.", unknown: "Algo salió mal ({code}).",
  },
  fr: {
    agent: "Le service de Core ne répond pas. Patiente un instant, puis réessaie.", homeServer: "Impossible de joindre le serveur de la maison. Vérifie qu'il est allumé.",
    homeAssistant: "Impossible de joindre Home Assistant. Vérifie que le serveur est allumé.", signIn: "La connexion a été refusée. Ajoute une nouvelle clé dans Paramètres > Core.",
    network: "Pas de connexion. Vérifie le réseau et réessaie.", timeout: "C'était trop long. Réessaie dans un instant.",
    plugin: "Un plugin n'a pas répondu. Réessaie, ou redémarre les plugins dans Paramètres > Core > État.", pluginInstall: "Impossible d'installer ce plugin. Réessaie depuis Paramètres > Core > Plugins.",
    steam: "Steam a refusé. Réessaie depuis le menu de Steam.", launch: "Le jeu n'a pas démarré. Réessaie depuis sa page.",
    diskFull: "Le disque est plein. Libère de l'espace et réessaie.", permission: "Windows l'a bloqué. Redémarrer Core peut aider.", notFound: "Ce n'est plus là.",
    update: "Impossible de chercher les mises à jour. Vérifie la connexion internet.", download: "Le téléchargement s'est arrêté. Relance-le depuis Téléchargements.",
    jarvis: "Jarvis est injoignable pour le moment.", unknown: "Un problème est survenu ({code}).",
  },
  de: {
    agent: "Der Core-Dienst antwortet nicht. Warte kurz und versuche es erneut.", homeServer: "Der Heimserver ist nicht erreichbar. Prüfe, ob er eingeschaltet ist.",
    homeAssistant: "Home Assistant ist nicht erreichbar. Prüfe, ob der Server läuft.", signIn: "Die Anmeldung wurde abgelehnt. Füge unter Einstellungen > Core einen neuen Schlüssel hinzu.",
    network: "Keine Verbindung. Prüfe das Netzwerk und versuche es erneut.", timeout: "Das hat zu lange gedauert. Versuche es gleich noch einmal.",
    plugin: "Ein Plugin hat nicht geantwortet. Versuche es erneut oder starte die Plugins unter Einstellungen > Core > Status neu.", pluginInstall: "Das Plugin konnte nicht installiert werden. Versuche es unter Einstellungen > Core > Plugins erneut.",
    steam: "Steam hat das abgelehnt. Versuche es über Steams eigenes Menü.", launch: "Das Spiel ist nicht gestartet. Versuche es auf seiner Seite erneut.",
    diskFull: "Das Laufwerk ist voll. Schaffe Platz und versuche es erneut.", permission: "Windows hat das blockiert. Ein Neustart von Core kann helfen.", notFound: "Das ist nicht mehr da.",
    update: "Updates konnten nicht geprüft werden. Prüfe die Internetverbindung.", download: "Der Download wurde angehalten. Starte ihn unter Downloads neu.",
    jarvis: "Jarvis ist gerade nicht erreichbar.", unknown: "Etwas ist schiefgelaufen ({code}).",
  },
  pt: {
    agent: "O serviço do Core não está respondendo. Aguarde um momento e tente de novo.", homeServer: "Não foi possível alcançar o servidor de casa. Verifique se está ligado.",
    homeAssistant: "Não foi possível alcançar o Home Assistant. Verifique se o servidor está ligado.", signIn: "O acesso foi recusado. Adicione uma chave nova em Configurações > Core.",
    network: "Sem conexão. Verifique a rede e tente de novo.", timeout: "Demorou demais. Tente de novo em um momento.",
    plugin: "Um plugin não respondeu. Tente de novo ou reinicie os plugins em Configurações > Core > Status.", pluginInstall: "Não foi possível instalar o plugin. Tente de novo em Configurações > Core > Plugins.",
    steam: "O Steam recusou. Tente pelo menu do próprio Steam.", launch: "O jogo não iniciou. Tente de novo pela página dele.",
    diskFull: "A unidade está cheia. Libere espaço e tente de novo.", permission: "O Windows bloqueou isso. Reiniciar o Core pode ajudar.", notFound: "Isso não está mais lá.",
    update: "Não foi possível procurar atualizações. Verifique a conexão com a internet.", download: "O download parou. Tente de novo em Downloads.",
    jarvis: "Não é possível falar com o Jarvis agora.", unknown: "Algo deu errado ({code}).",
  },
  uk: {
    agent: "Служба Core не відповідає. Зачекайте хвилинку й спробуйте ще раз.", homeServer: "Не вдалося зв'язатися з домашнім сервером. Перевірте, чи він увімкнений.",
    homeAssistant: "Не вдалося зв'язатися з Home Assistant. Перевірте, чи сервер увімкнений.", signIn: "Вхід відхилено. Додайте новий ключ у Налаштування > Core.",
    network: "Немає з'єднання. Перевірте мережу й спробуйте ще раз.", timeout: "Це тривало надто довго. Спробуйте трохи згодом.",
    plugin: "Плагін не відповів. Спробуйте ще раз або перезапустіть плагіни в Налаштування > Core > Стан.", pluginInstall: "Не вдалося встановити плагін. Спробуйте в Налаштування > Core > Плагіни.",
    steam: "Steam відхилив це. Спробуйте з меню самого Steam.", launch: "Гра не запустилася. Спробуйте ще раз з її сторінки.",
    diskFull: "Диск заповнений. Звільніть місце й спробуйте ще раз.", permission: "Windows заблокувала це. Перезапуск Core може допомогти.", notFound: "Цього вже немає.",
    update: "Не вдалося перевірити оновлення. Перевірте з'єднання з інтернетом.", download: "Завантаження зупинилося. Спробуйте ще раз у Завантаженнях.",
    jarvis: "Jarvis зараз недоступний.", unknown: "Щось пішло не так ({code}).",
  },
  ru: {
    agent: "Служба Core не отвечает. Подождите немного и повторите.", homeServer: "Не удалось связаться с домашним сервером. Проверьте, включён ли он.",
    homeAssistant: "Не удалось связаться с Home Assistant. Проверьте, включён ли сервер.", signIn: "Вход отклонён. Добавьте новый ключ в Настройки > Core.",
    network: "Нет соединения. Проверьте сеть и повторите.", timeout: "Это заняло слишком много времени. Повторите чуть позже.",
    plugin: "Плагин не ответил. Повторите или перезапустите плагины в Настройки > Core > Состояние.", pluginInstall: "Не удалось установить плагин. Повторите в Настройки > Core > Плагины.",
    steam: "Steam отклонил это. Попробуйте из меню самого Steam.", launch: "Игра не запустилась. Попробуйте снова с её страницы.",
    diskFull: "Диск заполнен. Освободите место и повторите.", permission: "Windows заблокировала это. Перезапуск Core может помочь.", notFound: "Этого больше нет.",
    update: "Не удалось проверить обновления. Проверьте подключение к интернету.", download: "Загрузка остановилась. Повторите её в Загрузках.",
    jarvis: "Jarvis сейчас недоступен.", unknown: "Что-то пошло не так ({code}).",
  },
  zh: {
    agent: "Core 的后台服务没有响应。请稍等片刻再试。", homeServer: "无法连接家庭服务器。请确认它已开机。",
    homeAssistant: "无法连接 Home Assistant。请确认服务器已开机。", signIn: "登录被拒绝。请在 设置 > Core 中添加新的密钥。",
    network: "没有网络连接。请检查网络后重试。", timeout: "耗时太久。请稍后再试。",
    plugin: "有个插件没有响应。请重试，或在 设置 > Core > 状态 中重启插件。", pluginInstall: "无法安装该插件。请在 设置 > Core > 插件 中重试。",
    steam: "Steam 拒绝了此操作。请从 Steam 自己的菜单重试。", launch: "游戏没有启动。请从它的页面重试。",
    diskFull: "磁盘已满。请释放空间后重试。", permission: "Windows 阻止了此操作。重启 Core 也许有用。", notFound: "它已经不在了。",
    update: "无法检查更新。请检查网络连接。", download: "下载已停止。请在下载页面重试。",
    jarvis: "现在无法联系 Jarvis。", unknown: "出了点问题（{code}）。",
  },
  ja: {
    agent: "Core のバックグラウンドサービスが応答しません。少し待ってからもう一度お試しください。", homeServer: "ホームサーバーに接続できませんでした。電源が入っているか確認してください。",
    homeAssistant: "Home Assistant に接続できませんでした。サーバーの電源を確認してください。", signIn: "サインインが拒否されました。設定 > Core で新しいキーを追加してください。",
    network: "接続がありません。ネットワークを確認してもう一度お試しください。", timeout: "時間がかかりすぎました。少ししてからもう一度お試しください。",
    plugin: "プラグインが応答しませんでした。もう一度試すか、設定 > Core > 状態 でプラグインを再起動してください。", pluginInstall: "プラグインをインストールできませんでした。設定 > Core > プラグイン からもう一度お試しください。",
    steam: "Steam に拒否されました。Steam のメニューからもう一度お試しください。", launch: "ゲームが起動しませんでした。ゲームのページからもう一度お試しください。",
    diskFull: "ドライブがいっぱいです。空き容量を作ってからもう一度お試しください。", permission: "Windows にブロックされました。Core を再起動すると直ることがあります。", notFound: "それはもうありません。",
    update: "アップデートを確認できませんでした。インターネット接続を確認してください。", download: "ダウンロードが止まりました。ダウンロードからもう一度お試しください。",
    jarvis: "現在 Jarvis に接続できません。", unknown: "問題が発生しました（{code}）。",
  },
  ko: {
    agent: "Core 백그라운드 서비스가 응답하지 않습니다. 잠시 후 다시 시도하세요.", homeServer: "홈 서버에 연결할 수 없습니다. 켜져 있는지 확인하세요.",
    homeAssistant: "Home Assistant에 연결할 수 없습니다. 서버가 켜져 있는지 확인하세요.", signIn: "로그인이 거부되었습니다. 설정 > Core에서 새 키를 추가하세요.",
    network: "연결이 없습니다. 네트워크를 확인하고 다시 시도하세요.", timeout: "시간이 너무 오래 걸렸습니다. 잠시 후 다시 시도하세요.",
    plugin: "플러그인이 응답하지 않았습니다. 다시 시도하거나 설정 > Core > 상태에서 플러그인을 다시 시작하세요.", pluginInstall: "플러그인을 설치할 수 없습니다. 설정 > Core > 플러그인에서 다시 시도하세요.",
    steam: "Steam이 거부했습니다. Steam 메뉴에서 다시 시도하세요.", launch: "게임이 시작되지 않았습니다. 게임 페이지에서 다시 시도하세요.",
    diskFull: "드라이브가 가득 찼습니다. 공간을 확보한 뒤 다시 시도하세요.", permission: "Windows가 차단했습니다. Core를 다시 시작하면 도움이 될 수 있습니다.", notFound: "더 이상 존재하지 않습니다.",
    update: "업데이트를 확인할 수 없습니다. 인터넷 연결을 확인하세요.", download: "다운로드가 멈췄습니다. 다운로드에서 다시 시도하세요.",
    jarvis: "지금은 Jarvis에 연결할 수 없습니다.", unknown: "문제가 발생했습니다({code}).",
  },
  hi: {
    agent: "Core की बैकग्राउंड सेवा जवाब नहीं दे रही। थोड़ा रुककर फिर कोशिश करें।", homeServer: "होम सर्वर तक नहीं पहुँच सके। देखें कि वह चालू है।",
    homeAssistant: "Home Assistant तक नहीं पहुँच सके। देखें कि सर्वर चालू है।", signIn: "साइन-इन अस्वीकार हुआ। सेटिंग्स > Core में नई कुंजी जोड़ें।",
    network: "कोई कनेक्शन नहीं। नेटवर्क जाँचें और फिर कोशिश करें।", timeout: "बहुत समय लगा। थोड़ी देर में फिर कोशिश करें।",
    plugin: "एक प्लगइन ने जवाब नहीं दिया। फिर कोशिश करें, या सेटिंग्स > Core > स्थिति में प्लगइन फिर से शुरू करें।", pluginInstall: "प्लगइन इंस्टॉल नहीं हो सका। सेटिंग्स > Core > प्लगइन से फिर कोशिश करें।",
    steam: "Steam ने इसे मना कर दिया। Steam के अपने मेनू से फिर कोशिश करें।", launch: "गेम शुरू नहीं हुआ। उसके पेज से फिर कोशिश करें।",
    diskFull: "ड्राइव भरी हुई है। जगह खाली करें और फिर कोशिश करें।", permission: "Windows ने इसे रोक दिया। Core को फिर से शुरू करने से मदद मिल सकती है।", notFound: "वह अब वहाँ नहीं है।",
    update: "अपडेट नहीं जाँच सके। इंटरनेट कनेक्शन जाँचें।", download: "डाउनलोड रुक गया। डाउनलोड से फिर कोशिश करें।",
    jarvis: "अभी Jarvis से संपर्क नहीं हो पा रहा।", unknown: "कुछ गड़बड़ हो गई ({code})।",
  },
};
const WORDS: Record<string, Words> = {
  en: { title: "Core", askJarvis: "Ask Jarvis", askHint: "Ask Jarvis from Quick Access.", details: "Details", recent: "Recent problems", none: "No problems lately.", dismiss: "Dismiss",
    asking: "Asking Jarvis…", askFailed: "Jarvis couldn't look at it right now.", code: "Code", page: "Where", seen: "{n} times", clear: "Clear the list", jarvisSays: "Jarvis" },
  it: { title: "Core", askJarvis: "Chiedi a Jarvis", askHint: "Chiedi a Jarvis da Accesso rapido.", details: "Dettagli", recent: "Problemi recenti", none: "Nessun problema di recente.", dismiss: "Ignora",
    asking: "Chiedo a Jarvis…", askFailed: "Jarvis non può guardarlo ora.", code: "Codice", page: "Dove", seen: "{n} volte", clear: "Svuota l'elenco", jarvisSays: "Jarvis" },
  es: { title: "Core", askJarvis: "Pregunta a Jarvis", askHint: "Pregunta a Jarvis desde Acceso rápido.", details: "Detalles", recent: "Problemas recientes", none: "Sin problemas últimamente.", dismiss: "Descartar",
    asking: "Preguntando a Jarvis…", askFailed: "Jarvis no puede revisarlo ahora.", code: "Código", page: "Dónde", seen: "{n} veces", clear: "Vaciar la lista", jarvisSays: "Jarvis" },
  fr: { title: "Core", askJarvis: "Demander à Jarvis", askHint: "Demande à Jarvis depuis l'Accès rapide.", details: "Détails", recent: "Problèmes récents", none: "Aucun problème récemment.", dismiss: "Ignorer",
    asking: "Je demande à Jarvis…", askFailed: "Jarvis ne peut pas regarder pour le moment.", code: "Code", page: "Où", seen: "{n} fois", clear: "Vider la liste", jarvisSays: "Jarvis" },
  de: { title: "Core", askJarvis: "Jarvis fragen", askHint: "Frag Jarvis über den Schnellzugriff.", details: "Details", recent: "Letzte Probleme", none: "Zuletzt keine Probleme.", dismiss: "Ausblenden",
    asking: "Frage Jarvis…", askFailed: "Jarvis kann es sich gerade nicht ansehen.", code: "Code", page: "Wo", seen: "{n}-mal", clear: "Liste leeren", jarvisSays: "Jarvis" },
  pt: { title: "Core", askJarvis: "Perguntar ao Jarvis", askHint: "Pergunte ao Jarvis pelo Acesso rápido.", details: "Detalhes", recent: "Problemas recentes", none: "Nenhum problema recente.", dismiss: "Dispensar",
    asking: "Perguntando ao Jarvis…", askFailed: "O Jarvis não pode ver isso agora.", code: "Código", page: "Onde", seen: "{n} vezes", clear: "Limpar a lista", jarvisSays: "Jarvis" },
  uk: { title: "Core", askJarvis: "Запитати Jarvis", askHint: "Запитайте Jarvis у Швидкому доступі.", details: "Подробиці", recent: "Нещодавні проблеми", none: "Останнім часом проблем немає.", dismiss: "Сховати",
    asking: "Питаю Jarvis…", askFailed: "Jarvis зараз не може це переглянути.", code: "Код", page: "Де", seen: "{n} раз(и)", clear: "Очистити список", jarvisSays: "Jarvis" },
  ru: { title: "Core", askJarvis: "Спросить Jarvis", askHint: "Спросите Jarvis в Быстром доступе.", details: "Подробности", recent: "Недавние проблемы", none: "В последнее время проблем нет.", dismiss: "Скрыть",
    asking: "Спрашиваю Jarvis…", askFailed: "Jarvis сейчас не может это посмотреть.", code: "Код", page: "Где", seen: "{n} раз(а)", clear: "Очистить список", jarvisSays: "Jarvis" },
  zh: { title: "Core", askJarvis: "询问 Jarvis", askHint: "可在快速访问中询问 Jarvis。", details: "详情", recent: "最近的问题", none: "最近没有问题。", dismiss: "关闭",
    asking: "正在询问 Jarvis…", askFailed: "Jarvis 现在无法查看。", code: "代码", page: "位置", seen: "{n} 次", clear: "清空列表", jarvisSays: "Jarvis" },
  ja: { title: "Core", askJarvis: "Jarvis に聞く", askHint: "クイックアクセスから Jarvis に聞けます。", details: "詳細", recent: "最近の問題", none: "最近の問題はありません。", dismiss: "閉じる",
    asking: "Jarvis に聞いています…", askFailed: "Jarvis は今は確認できません。", code: "コード", page: "場所", seen: "{n} 回", clear: "一覧を消去", jarvisSays: "Jarvis" },
  ko: { title: "Core", askJarvis: "Jarvis에게 묻기", askHint: "빠른 액세스에서 Jarvis에게 물어보세요.", details: "세부 정보", recent: "최근 문제", none: "최근 문제가 없습니다.", dismiss: "닫기",
    asking: "Jarvis에게 묻는 중…", askFailed: "Jarvis가 지금은 확인할 수 없습니다.", code: "코드", page: "위치", seen: "{n}회", clear: "목록 지우기", jarvisSays: "Jarvis" },
  hi: { title: "Core", askJarvis: "Jarvis से पूछें", askHint: "क्विक एक्सेस से Jarvis से पूछें।", details: "विवरण", recent: "हाल की समस्याएँ", none: "हाल में कोई समस्या नहीं।", dismiss: "हटाएँ",
    asking: "Jarvis से पूछ रहे हैं…", askFailed: "Jarvis अभी इसे नहीं देख सकता।", code: "कोड", page: "कहाँ", seen: "{n} बार", clear: "सूची साफ़ करें", jarvisSays: "Jarvis" },
};
const languageOf = (locale: unknown) => { const raw = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return raw === "ua" ? "uk" : raw; };
export function errorWords3505(locale: string): Words { return { ...WORDS.en, ...(WORDS[languageOf(locale)] ?? {}) }; }
export function errorLines3505(locale: string): Lines { return { ...LINES.en, ...(LINES[languageOf(locale)] ?? {}) }; }
export function errorLine3505(key: ErrorKey, code: string, locale: string): string {
  const line = errorLines3505(locale)[key] ?? errorLines3505(locale).unknown;
  return line.replace("{code}", code);
}

// ---- Classifying a raw error ----

export type ErrorSource = "agent" | "backend" | "decky" | "steam" | "plugin" | "jarvis" | "collector" | "core";
export type ErrorContext = { source?: ErrorSource; page?: string; action?: string };
export type ClassifiedError = { key: ErrorKey; code: string; detail: string; raw: string };

// The raw error as one line of text: an Error's name and message, a string, or an answer object's reason / error /
// status / message fields (never anything else from it). Capped so a huge payload never travels further.
export function rawErrorText(raw: unknown): string {
  try {
    if (raw === null || raw === undefined) return "";
    if (typeof raw === "string") return raw.slice(0, 2000);
    if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
    if (raw instanceof Error || (typeof raw === "object" && typeof (raw as any).message === "string" && typeof (raw as any).name === "string")) {
      const error = raw as Error;
      return `${error.name}: ${error.message}`.slice(0, 2000);
    }
    if (typeof raw === "object") {
      const value = raw as Record<string, unknown>;
      const parts: string[] = [];
      for (const name of ["reason", "error", "error_code", "code", "status", "eresult", "result", "message", "detail"]) {
        const part = value[name];
        if (typeof part === "string" || typeof part === "number") parts.push(`${name}=${String(part)}`);
      }
      return parts.join(" ").slice(0, 2000);
    }
  } catch { /* Below. */ }
  return "";
}

const RULES: Array<[RegExp, ErrorKey]> = [
  [/\b(?:enospc|disk\s*full|no space left|not enough (?:disk )?space|0x80070070|insufficient storage)\b/i, "diskFull"],
  [/\b(?:401|unauthori[sz]ed|token[-_ ]?refused|key[-_ ]?refused|invalid[-_ ]?(?:api[-_ ]?)?(?:key|token)|authentication failed|forbidden|403)\b/i, "signIn"],
  [/\b(?:eacces|eperm|access is denied|access denied|permission denied|0x80070005|unauthorizedaccess\w*)\b/i, "permission"],
  [/\b(?:home[-_ ]?assistant|ha[-_ ]unreachable)|:8123\b/i, "homeAssistant"],
  [/\b(?:server[-_ ]unreachable|romm|home[-_ ]server|serverv\d)\b/i, "homeServer"],
  [/\b(?:enotfound|getaddrinfo|eai_again|network is unreachable|offline|no internet|err_internet_disconnected|name not resolved)\b/i, "network"],
  [/\b(?:timed?[-_ ]?out|etimedout|deadline exceeded|timeout)\b/i, "timeout"],
  [/127\.0\.0\.1:4799\d|localhost:4799\d|\bagent[-_ ](?:unreachable|down|required|offline)\b/i, "agent"],
  [/\b(?:install(?:ation)?\s+failed|failed to install|install[-_]plugin|could not install)\b/i, "pluginInstall"],
  [/\b(?:rungame|launch(?:ing)? failed|failed to (?:launch|start)|app (?:failed|did not start))\b/i, "launch"],
  [/\b(?:k_?eresult\w*|eresult\s*[=:]?\s*\d+|steamclient|steam (?:rejected|refused|said no))\b/i, "steam"],
  [/\b(?:update(?:s)? check failed|check(?:ing)? for updates failed|update[-_]check|github api rate)\b/i, "update"],
  [/\b(?:download(?:ing)? (?:failed|stopped|error)|download[-_]failed)\b/i, "download"],
  [/\b(?:404|not[-_ ]found|enoent|no such file|does not exist|gone)\b/i, "notFound"],
  [/\b(?:econnrefused|econnreset|failed to fetch|networkerror|connection (?:refused|reset)|unreachable|bridge[-_]error)\b/i, "agent"],
  [/\b(?:decky|callable|plugin[-_ ]?(?:error|failed|crashed)|websocket|method .{0,40} not found|py_modules|traceback)\b/i, "plugin"],
];

// A short, readable detail for the code: an HTTP status, an errno-style name or a plugin's fixed reason, letters, digits
// and underscores only (never a message, a path or a value).
export function errorDetail(text: string): string {
  const status = text.match(/\b(?:http|status)\s*[=:]?\s*([1-5]\d\d)\b/i) ?? text.match(/\b([45]\d\d)\b/);
  if (status) return status[1];
  const errno = text.match(/\b(E[A-Z]{3,12})\b/);
  if (errno) return errno[1];
  const hresult = text.match(/\b0x(8007[0-9a-f]{4})\b/i);
  if (hresult) return hresult[1].toUpperCase();
  const reason = text.match(/\breason=([a-z][a-z0-9_]{2,30})\b/i) ?? text.match(/\berror=([a-z][a-z0-9_-]{2,30})\b/i);
  if (reason) return reason[1].replace(/-/g, "_").toUpperCase().slice(0, 24);
  const eresult = text.match(/\beresult\s*[=:]?\s*(\d{1,3})\b/i);
  if (eresult) return `ER${eresult[1]}`;
  return "";
}
// Four hex digits from the text (FNV-1a), so the same unknown error carries the same code each time.
export function errorHash(text: string): string {
  let hash = 0x811c9dc5;
  const folded = text.toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ").trim();
  for (let i = 0; i < folded.length; i++) { hash ^= folded.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return (hash & 0xffff).toString(16).toUpperCase().padStart(4, "0");
}

export function classifyError(raw: unknown, context: ErrorContext = {}): ClassifiedError {
  const text = rawErrorText(raw);
  let key: ErrorKey = "unknown";
  for (const [rule, found] of RULES) { if (rule.test(text)) { key = found; break; } }
  // The source decides what a bare connection failure means: the agent, a plugin, Jarvis or Steam.
  if (key === "agent" && context.source && context.source !== "agent" && context.source !== "core") {
    if (context.source === "jarvis") key = "jarvis";
    else if (context.source === "collector") key = "homeServer";
    else if (context.source === "decky" || context.source === "plugin" || context.source === "backend") key = "plugin";
  }
  if (key === "unknown" && context.source === "steam") key = "steam";
  if (key === "unknown" && context.source === "jarvis") key = "jarvis";
  if (key === "unknown" && (context.source === "decky" || context.source === "backend") && text) key = "plugin";
  const detail = errorDetail(text);
  const prefix = ERROR_PREFIX_3505[key];
  const code = key === "unknown" ? `${prefix}-${detail || errorHash(text || "empty")}` : detail ? `${prefix}-${detail}` : prefix;
  return { key, code, detail, raw: text };
}

// ---- Redaction: what may leave the PC for Jarvis ----

const SECRET_NAMES = "authorization|proxy-authorization|x-api-key|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd|cookie|set-cookie|session[_-]?id|sig|signature|private[_-]?key|ha[_-]?token|anthropic[_-]?key";
const NAMED_SECRET = new RegExp(`(["']?\\b(?:${SECRET_NAMES})\\b["']?\\s*[:=]\\s*["']?)(?:(?:bearer|basic|token)\\s+)?([^\\s"'&,;}\\]]{3,})`, "gi");
const BEARER = /\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi;
const KNOWN_KEYS = /\b(?:sk-ant-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{4,})?)\b/g;
const LONG_HEX = /\b[0-9a-fA-F]{32,}\b/g;
const LONG_OPAQUE = /\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{40,}={0,2}/g;
const URL = /\b([a-z][a-z0-9+.-]{1,12}:\/\/)(?:[^\s/@?#]+@)?([^\s/?#"'<>]+)([^\s?#"'<>]*)(?:[?#][^\s"'<>]*)?/gi;
const WINDOWS_PROFILE = /\b[A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\\/\s"'<>:|?*]+/gi;
const UNIX_PROFILE = /(^|[\s"'(=])\/(?:home|Users)\/[^/\s"'<>]+/g;
const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
export const REDACTED = "***";

// One text made safe to send: named secrets and auth headers masked, known key shapes and long opaque strings masked,
// URLs without user info, query or fragment, user-profile paths shortened to "~", e-mail addresses masked. `home`, when
// the caller knows the profile folder, is shortened too.
export function redactText(input: unknown, options: { home?: string } = {}): string {
  let text = String(input ?? "");
  if (!text) return "";
  text = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ");
  text = text.replace(BEARER, (_m, kind) => `${kind} ${REDACTED}`);
  text = text.replace(NAMED_SECRET, (_m, name) => `${name}${REDACTED}`);
  text = text.replace(KNOWN_KEYS, REDACTED);
  text = text.replace(URL, (_m, scheme, host, path) => `${scheme}${host}${path}`);
  const home = String(options.home ?? "").replace(/[\\/]+$/, "");
  if (home.length > 3) text = text.split(home).join("~");
  text = text.replace(WINDOWS_PROFILE, "~");
  text = text.replace(UNIX_PROFILE, (_m, lead) => `${lead}~`);
  text = text.replace(EMAIL, `${REDACTED}@${REDACTED}`);
  text = text.replace(LONG_HEX, REDACTED);
  text = text.replace(LONG_OPAQUE, REDACTED);
  return text;
}
// The last log lines, each redacted and capped, at most `limit` lines and `maxChars` in all (the newest kept).
export function redactLines(lines: unknown, options: { home?: string; limit?: number; lineChars?: number; maxChars?: number } = {}): string[] {
  const list = Array.isArray(lines) ? lines : typeof lines === "string" ? lines.split(/\r?\n/) : [];
  const limit = Math.max(0, Math.min(Number(options.limit ?? 20) || 0, 60));
  const lineChars = Math.max(40, Math.min(Number(options.lineChars ?? 240) || 240, 600));
  const maxChars = Math.max(200, Math.min(Number(options.maxChars ?? 1200) || 1200, 4000));
  const out: string[] = [];
  let total = 0;
  for (const line of list.slice(-limit * 2).reverse()) {
    const clean = redactText(line, options).replace(/\s+/g, " ").trim().slice(0, lineChars);
    if (!clean) continue;
    if (total + clean.length > maxChars || out.length >= limit) break;
    out.push(clean); total += clean.length + 1;
  }
  return out.reverse();
}
// The redaction's own test, run by the tour check (and the unit tests): every planted secret gone, the useful parts kept.
export const REDACTION_SAMPLE_3505 = [
  "GET http://serverv3:8123/api/states?token=abc123SECRET456&x=1 -> 401",
  "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
  "x-api-key: sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ012345",
  "Reading C:\\Users\\Alex\\AppData\\Roaming\\GamingMode\\agent.log failed: EACCES",
  '{"api_key": "abcd1234efgh5678", "status": 503}',
  "user alex@example.com at https://user:pw@romm.local/rom/12?auth=zzz#frag",
] as const;
export function redactionSelfTest(redact: (text: string) => string = text => redactText(text)): { ok: boolean; why?: string } {
  const out = REDACTION_SAMPLE_3505.map(line => redact(line)).join("\n");
  const leaks = ["abc123SECRET456", "eyJhbGciOiJIUzI1NiJ9", "sk-ant-api03", "Alex", "abcd1234efgh5678", "alex@example.com", "user:pw", "auth=zzz", "#frag", "?token"];
  const leaked = leaks.filter(leak => out.includes(leak));
  if (leaked.length) return { ok: false, why: `${leaked.length} planted secret(s) survived redaction` };
  const kept = ["serverv3:8123/api/states", "401", "EACCES", "503", "romm.local/rom/12", "~"];
  const lost = kept.filter(part => !out.includes(part));
  if (lost.length) return { ok: false, why: `redaction removed useful text (${lost.join(", ")})` };
  return { ok: true };
}

// ---- The reporter: dedupe, rate limit, the recent list ----

export const ERROR_DEDUPE_MS = 60_000;
export const ERROR_RATE_WINDOW_MS = 60_000;
export const ERROR_RATE_MAX = 3;
export const ERROR_RECENT_MAX = 30;
export const ERROR_CARD_MS = 10 * 60_000;
export type ErrorEntry = { id: string; key: ErrorKey; code: string; detail: string; page: string; source: ErrorSource | ""; action: string;
  first: number; last: number; count: number; shown: boolean; raw: string };
export type ReportOutcome = { entry: ErrorEntry; toast: "shown" | "deduped" | "rate-limited" };
export type ErrorReporter = {
  // `external`: the toast is someone else's (a plugin's, rewritten by Core's toast filter): it is counted and limited
  // the same way, but the reporter does not show one of its own.
  report: (raw: unknown, context?: ErrorContext, options?: { external?: boolean }) => ReportOutcome;
  recent: () => ErrorEntry[];
  latest: (within?: number) => ErrorEntry | undefined;
  dismiss: (id: string) => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
};
export type ReporterDeps = { now: () => number; show: (entry: ErrorEntry) => void; page?: () => string; log?: (line: string) => void };

// The page Core was on, as a route only (no query, no fragment, numbers kept: "/library/app/1245620").
export function pageOf(route: unknown): string {
  const text = String(route ?? "").split(/[?#]/)[0].trim();
  return /^\/[\w\-/:.%]*$/.test(text) ? text.slice(0, 120) : "";
}

export function createErrorReporter(deps: ReporterDeps): ErrorReporter {
  const entries: ErrorEntry[] = [];
  let shownAt: number[] = [];
  const dismissed = new Set<string>();
  const listeners = new Set<() => void>();
  let serial = 0;
  const notify = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } } };
  return {
    report(raw, context = {}, options = {}) {
      const now = deps.now();
      const found = classifyError(raw, context);
      let page = pageOf(context.page);
      if (!page) { try { page = pageOf(deps.page?.()); } catch { page = ""; } }
      const same = entries.find(entry => entry.code === found.code && entry.page === page);
      let entry: ErrorEntry;
      let fresh = true;
      if (same) {
        fresh = now - same.last >= ERROR_DEDUPE_MS;
        same.count += 1; same.last = now; same.raw = redactText(found.raw).slice(0, 400);
        entries.splice(entries.indexOf(same), 1); entries.unshift(same);
        entry = same;
        if (fresh) dismissed.delete(same.id);
      } else {
        entry = { id: `e${now.toString(36)}${(serial++).toString(36)}`, key: found.key, code: found.code, detail: found.detail, page, source: context.source ?? "",
          action: String(context.action ?? "").replace(/[^\w .:/-]/g, "").slice(0, 60), first: now, last: now, count: 1, shown: false, raw: redactText(found.raw).slice(0, 400) };
        entries.unshift(entry);
        if (entries.length > ERROR_RECENT_MAX) entries.length = ERROR_RECENT_MAX;
      }
      let toast: ReportOutcome["toast"];
      if (!fresh) toast = "deduped";
      else {
        shownAt = shownAt.filter(at => now - at >= 0 && now - at < ERROR_RATE_WINDOW_MS);
        if (shownAt.length >= ERROR_RATE_MAX) toast = "rate-limited";
        else {
          shownAt.push(now); entry.shown = true; toast = "shown";
          if (!options.external) { try { deps.show(entry); } catch { /* The entry stays in the list. */ } }
        }
      }
      try { deps.log?.(`Core 3.5.5: error ${entry.code} on ${entry.page || "?"} (${toast})`); } catch { /* Diagnostics only. */ }
      notify();
      return { entry, toast };
    },
    recent: () => entries.slice(),
    latest(within = ERROR_CARD_MS) {
      const now = deps.now();
      return entries.find(entry => !dismissed.has(entry.id) && now - entry.last >= 0 && now - entry.last < within);
    },
    dismiss(id) { dismissed.add(id); notify(); },
    clear() { entries.length = 0; dismissed.clear(); notify(); },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

// A plugin's toast whose body is a raw error rather than a sentence: it names an error AND carries a technical mark (a
// stack frame, a path, braces, an errno or an HTTP status). A plain "Couldn't sync, try again" is left as the plugin wrote it.
const ERROR_WORD = /\b(?:error|exception|traceback|errno|failed to|refused|timed? ?out|unreachable|not found|denied)\b|\b(?:http|status)\s*[45]\d\d\b|\bE[A-Z]{3,12}\b/i;
const TECH_MARK = /[{}[\]<>]|\w+\.\w+\(|:\d+:\d+|\\|\/[\w.-]+\/|0x[0-9a-f]{4,}|\b(?:http|status)\s*[45]\d\d\b|\b[A-Z][a-zA-Z]+(?:Error|Exception)\b|\bE[A-Z]{3,12}\b|\bat\s+\S+\s*\(|\bline \d+\b|\.py\b|\.js\b/;
export function isRawPluginError(text: unknown): boolean {
  const line = String(text ?? "").trim();
  return !!line && ERROR_WORD.test(line) && TECH_MARK.test(line);
}

// The toast Core sends for an entry: its line, the code as the kicker, and the Ask Jarvis hint while Jarvis is set up.
export function errorToastPayload(entry: ErrorEntry, locale: string, jarvis: boolean): Record<string, any> {
  const words = errorWords3505(locale);
  const line = errorLine3505(entry.key, entry.code, locale);
  return { title: words.title, body: jarvis ? `${line} ${words.askHint}` : line,
    kicker: entry.code, tone: "core", kind: "warning", source: "core-error", code: entry.code };
}

// What Jarvis is asked: the code, the plain line, the page, what Core was doing and the last log lines, all redacted, in
// at most 1900 characters (the backend's own cap is 2000).
export function jarvisErrorPrompt(entry: ErrorEntry, logLines: unknown, home?: string): string {
  const line = errorLine3505(entry.key, entry.code, "en");
  const head = [
    "Core (my living-room PC's console front end) just showed me an error. Please tell me in two or three short sentences what most likely went wrong and what I should try. Don't ask for keys or passwords.",
    `Code: ${entry.code}`,
    `What Core said: ${line}`,
    entry.page ? `Page: ${entry.page}` : "",
    entry.action ? `Doing: ${entry.action}` : "",
    entry.raw ? `Raw error (redacted): ${redactText(entry.raw, { home }).slice(0, 300)}` : "",
    entry.count > 1 ? `Seen ${entry.count} times.` : "",
  ].filter(Boolean).join("\n");
  const room = Math.max(0, 1900 - head.length - 30);
  const lines = redactLines(logLines, { home, limit: 20, maxChars: Math.min(1200, room) });
  return (lines.length && room > 100 ? `${head}\nLast log lines (redacted):\n${lines.join("\n")}` : head).slice(0, 1900);
}

// ---- UI tour check ----
//   errorToasts3505  Recorded on Settings > Core > Health (and whenever checks run): the catalogue is loaded (every entry
//                    worded in all 12 languages, no plumbing named, the unknown line carries its code) and the redaction
//                    self-test passes. `where` records the entry count and the recent errors Core holds (codes only).
export type CheckResult3505 = { id: string; ok: boolean; why?: string; where?: string };
export function errorCatalogueProblems(): string[] {
  const problems: string[] = [];
  for (const language of ERRORS_3505_LANGUAGES) {
    const lines = LINES[language];
    if (!lines) { problems.push(`${language}: no lines`); continue; }
    for (const key of ERROR_KEYS_3505) {
      const line = lines[key];
      if (typeof line !== "string" || !line.trim()) problems.push(`${language}.${key} missing`);
      else if (/Decky|Playhub|traceback|exception|HTTP|callable|homebrew/i.test(line)) problems.push(`${language}.${key} names plumbing`);
    }
    if (!String(lines.unknown ?? "").includes("{code}")) problems.push(`${language}.unknown has no {code}`);
    if (!WORDS[language]) problems.push(`${language}: no words`);
  }
  return problems;
}
// The runtime registers where the recent entries live, so coreUiChecks.ts (which loads only pure modules) can ask.
let recentProvider: () => ErrorEntry[] = () => [];
export function registerRecentErrors(provider: () => ErrorEntry[]) { recentProvider = provider; return () => { if (recentProvider === provider) recentProvider = () => []; }; }
export function checksErrors3505(given?: ErrorEntry[]): CheckResult3505[] {
  try {
    let recent: ErrorEntry[] = [];
    try { recent = given ?? recentProvider(); } catch { recent = []; }
    const problems = errorCatalogueProblems();
    const self = redactionSelfTest();
    const where = `${ERROR_KEYS_3505.length} entries x ${ERRORS_3505_LANGUAGES.length} languages; recent: ${recent.slice(0, 5).map(entry => `${entry.code}x${entry.count}`).join(", ") || "none"}`;
    if (problems.length) return [{ id: "errorToasts3505", ok: false, why: `catalogue: ${problems.slice(0, 3).join("; ")}`, where }];
    if (!self.ok) return [{ id: "errorToasts3505", ok: false, why: self.why, where }];
    return [{ id: "errorToasts3505", ok: true, where }];
  } catch { return [{ id: "errorToasts3505", ok: false, why: "the check could not run" }]; }
}

// ---- The sheet (CoreErrors3505.tsx): Quick Access's card and Health's list. Core's own classes only. ----
export function errors3505Css(k: { focusUnder: string }): string {
  const z = ":not(#core-3505-e):not(#core-3505-f)";
  const at = (tail: string) => `html ${tail}${z}`;
  return [
    `${at(".core-err-card")}{display:flex;flex-direction:column;gap:6px;margin:0 0 8px;padding:10px 12px;border-radius:8px;background:rgba(11,13,18,0.86);border:1px solid rgba(255,255,255,0.10);box-shadow:inset 3px 0 0 #E0314A}`,
    `${at(".core-err-line")}{font-size:13.5px;line-height:1.35;color:#FFFFFF}`,
    `${at(".core-err-code")}{font-size:11px;letter-spacing:.06em;color:#9AA4AE}`,
    `${at(".core-err-actions")}{display:flex;gap:6px;flex-wrap:wrap}`,
    `${at(".core-err-action")}{flex:0 0 auto;width:auto!important;min-width:0!important;height:32px!important;min-height:32px!important;padding:0 12px!important;margin:0!important;font-size:13px!important;background:rgba(255,255,255,0.05)!important;border:0!important;border-radius:6px!important;box-shadow:none!important;color:#D6DCE4!important}`,
    `${at(".core-err-action.gpfocus")}{${k.focusUnder};color:#FFFFFF!important}`,
    `${at(".core-err-action:focus-visible")}{${k.focusUnder};color:#FFFFFF!important}`,
    `${at(".core-err-list")}{display:flex;flex-direction:column;gap:4px;margin:12px 0}`,
    `${at(".core-err-head")}{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#E0314A;padding:0 4px}`,
    `${at(".core-err-item")}{display:flex;flex-direction:column;gap:4px;padding:8px 4px;border-bottom:1px solid rgba(255,255,255,0.06)}`,
    `${at(".core-err-answer")}{font-size:12.5px;line-height:1.4;color:#D6DCE4;white-space:pre-wrap}`,
  ].join("\n");
}
