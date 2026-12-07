// Eternal Core 3.4.20 (QUEUE-3.4.15 X1, X2, X18): the words of the restructured Settings group (Streaming, the page
// headers, Startup mode, Updates & About on Steam's System page) and of the Starfield List power menu, in Core's 12
// languages. English is the fallback for a missing word.

export type Core3420Copy = {
  // X1: Settings.
  streaming: string; streamingIdle: string; streamingLive: string;
  startupMode: string; gamingMode: string; desktopMode: string; sleepTv: string;
  updatesAbout: string; upToDate: string; versionLine: string;
  pluginStore: string; installedPlugins: string;
  allGood: string; needsAttention: string; taskManagerNow: string; advanced: string;
  voiceLine: string;
  // X2: the power menu.
  power: string; sleepSub: string; restartSub: string; turnOffSub: string; desktopSub: string;
  confirmRestart: string; confirmTurnOff: string; cancel: string;
};

const en: Core3420Copy = {
  streaming: "Streaming", streamingIdle: "Idle", streamingLive: "Streaming",
  startupMode: "Startup mode", gamingMode: "Gaming Mode", desktopMode: "Desktop Mode", sleepTv: "Sleep & TV power",
  updatesAbout: "Updates & About", upToDate: "Up to date", versionLine: "Version {version} · {status}",
  pluginStore: "Plugin store", installedPlugins: "Installed plugins",
  allGood: "All good", needsAttention: "{n} need attention", taskManagerNow: "Task manager · Open now", advanced: "Advanced",
  voiceLine: "Microphone live · Toggle from Quick Access or controller chord",
  power: "Power", sleepSub: "Play sleep sequence & turn off TV", restartSub: "Reboot PC back into Gaming Mode", turnOffSub: "Shut down PC & power off TV",
  desktopSub: "Exit to Windows desktop", confirmRestart: "Confirm Restart?", confirmTurnOff: "Confirm Turn off?", cancel: "Cancel",
};

const COPY: Record<string, Partial<Core3420Copy>> = {
  en,
  it: { streaming: "Streaming", streamingIdle: "Inattivo", streamingLive: "In streaming", startupMode: "Modalità di avvio", gamingMode: "Modalità Gioco", desktopMode: "Modalità Desktop",
    sleepTv: "Sospensione e TV", updatesAbout: "Aggiornamenti e informazioni", upToDate: "Aggiornato", versionLine: "Versione {version} · {status}", pluginStore: "Store dei plugin",
    installedPlugins: "Plugin installati", allGood: "Tutto a posto", needsAttention: "{n} da controllare", taskManagerNow: "Gestione attività · Aperte ora", advanced: "Avanzate",
    voiceLine: "Microfono attivo · Attivalo da Accesso rapido o con la combinazione del controller", power: "Alimentazione", sleepSub: "Sequenza di sospensione e TV spenta",
    restartSub: "Riavvia il PC in Modalità Gioco", turnOffSub: "Spegni il PC e la TV", desktopSub: "Esci al desktop di Windows", confirmRestart: "Confermi il riavvio?",
    confirmTurnOff: "Confermi lo spegnimento?", cancel: "Annulla" },
  es: { streaming: "Streaming", streamingIdle: "Inactivo", streamingLive: "Transmitiendo", startupMode: "Modo de inicio", gamingMode: "Modo Juego", desktopMode: "Modo Escritorio",
    sleepTv: "Suspensión y TV", updatesAbout: "Actualizaciones e información", upToDate: "Al día", versionLine: "Versión {version} · {status}", pluginStore: "Tienda de plugins",
    installedPlugins: "Plugins instalados", allGood: "Todo bien", needsAttention: "{n} necesitan atención", taskManagerNow: "Administrador de tareas · Abiertas ahora", advanced: "Avanzado",
    voiceLine: "Micrófono activo · Actívalo desde Acceso rápido o con la combinación del mando", power: "Energía", sleepSub: "Secuencia de suspensión y TV apagada",
    restartSub: "Reinicia el PC en Modo Juego", turnOffSub: "Apaga el PC y la TV", desktopSub: "Salir al escritorio de Windows", confirmRestart: "¿Confirmar reinicio?",
    confirmTurnOff: "¿Confirmar apagado?", cancel: "Cancelar" },
  fr: { streaming: "Streaming", streamingIdle: "Inactif", streamingLive: "En streaming", startupMode: "Mode de démarrage", gamingMode: "Mode Jeu", desktopMode: "Mode Bureau",
    sleepTv: "Veille et TV", updatesAbout: "Mises à jour et à propos", upToDate: "À jour", versionLine: "Version {version} · {status}", pluginStore: "Boutique de plugins",
    installedPlugins: "Plugins installés", allGood: "Tout va bien", needsAttention: "{n} à vérifier", taskManagerNow: "Gestionnaire des tâches · Ouvert maintenant", advanced: "Avancé",
    voiceLine: "Micro actif · À activer depuis l'Accès rapide ou la combinaison de la manette", power: "Alimentation", sleepSub: "Séquence de veille et TV éteinte",
    restartSub: "Redémarre le PC en Mode Jeu", turnOffSub: "Éteint le PC et la TV", desktopSub: "Quitter vers le bureau Windows", confirmRestart: "Confirmer le redémarrage ?",
    confirmTurnOff: "Confirmer l'extinction ?", cancel: "Annuler" },
  de: { streaming: "Streaming", streamingIdle: "Inaktiv", streamingLive: "Streamt", startupMode: "Startmodus", gamingMode: "Spielmodus", desktopMode: "Desktopmodus",
    sleepTv: "Ruhezustand & TV", updatesAbout: "Updates & Info", upToDate: "Aktuell", versionLine: "Version {version} · {status}", pluginStore: "Plugin-Store",
    installedPlugins: "Installierte Plugins", allGood: "Alles in Ordnung", needsAttention: "{n} brauchen Aufmerksamkeit", taskManagerNow: "Task-Manager · Jetzt geöffnet", advanced: "Erweitert",
    voiceLine: "Mikrofon aktiv · Über den Schnellzugriff oder die Controller-Kombination umschalten", power: "Energie", sleepSub: "Ruhesequenz abspielen & TV ausschalten",
    restartSub: "PC neu starten, zurück in den Spielmodus", turnOffSub: "PC herunterfahren & TV ausschalten", desktopSub: "Zum Windows-Desktop wechseln", confirmRestart: "Neustart bestätigen?",
    confirmTurnOff: "Ausschalten bestätigen?", cancel: "Abbrechen" },
  pt: { streaming: "Streaming", streamingIdle: "Inativo", streamingLive: "A transmitir", startupMode: "Modo de arranque", gamingMode: "Modo Jogo", desktopMode: "Modo Ambiente de trabalho",
    sleepTv: "Suspensão e TV", updatesAbout: "Atualizações e sobre", upToDate: "Atualizado", versionLine: "Versão {version} · {status}", pluginStore: "Loja de plugins",
    installedPlugins: "Plugins instalados", allGood: "Tudo bem", needsAttention: "{n} precisam de atenção", taskManagerNow: "Gestor de tarefas · Abertos agora", advanced: "Avançado",
    voiceLine: "Microfone ativo · Liga-o no Acesso rápido ou com a combinação do comando", power: "Energia", sleepSub: "Sequência de suspensão e TV desligada",
    restartSub: "Reinicia o PC no Modo Jogo", turnOffSub: "Desliga o PC e a TV", desktopSub: "Sair para o ambiente de trabalho do Windows", confirmRestart: "Confirmar reinício?",
    confirmTurnOff: "Confirmar encerramento?", cancel: "Cancelar" },
  uk: { streaming: "Трансляція", streamingIdle: "Неактивна", streamingLive: "Іде трансляція", startupMode: "Режим запуску", gamingMode: "Ігровий режим", desktopMode: "Режим робочого столу",
    sleepTv: "Сон і живлення ТВ", updatesAbout: "Оновлення та відомості", upToDate: "Актуальна", versionLine: "Версія {version} · {status}", pluginStore: "Магазин плагінів",
    installedPlugins: "Установлені плагіни", allGood: "Усе гаразд", needsAttention: "Потребують уваги: {n}", taskManagerNow: "Диспетчер завдань · Відкрито зараз", advanced: "Додатково",
    voiceLine: "Мікрофон увімкнено · Перемикайте у Швидкому доступі або комбінацією контролера", power: "Живлення", sleepSub: "Анімація сну та вимкнення ТВ",
    restartSub: "Перезапустити ПК в ігровий режим", turnOffSub: "Вимкнути ПК і ТВ", desktopSub: "Вийти на робочий стіл Windows", confirmRestart: "Підтвердити перезапуск?",
    confirmTurnOff: "Підтвердити вимкнення?", cancel: "Скасувати" },
  ru: { streaming: "Трансляция", streamingIdle: "Неактивна", streamingLive: "Идёт трансляция", startupMode: "Режим запуска", gamingMode: "Игровой режим", desktopMode: "Режим рабочего стола",
    sleepTv: "Сон и питание ТВ", updatesAbout: "Обновления и сведения", upToDate: "Актуальна", versionLine: "Версия {version} · {status}", pluginStore: "Магазин плагинов",
    installedPlugins: "Установленные плагины", allGood: "Всё в порядке", needsAttention: "Требуют внимания: {n}", taskManagerNow: "Диспетчер задач · Открыто сейчас", advanced: "Дополнительно",
    voiceLine: "Микрофон включён · Переключайте в Быстром доступе или комбинацией контроллера", power: "Питание", sleepSub: "Анимация сна и выключение ТВ",
    restartSub: "Перезагрузить ПК в игровой режим", turnOffSub: "Выключить ПК и ТВ", desktopSub: "Выйти на рабочий стол Windows", confirmRestart: "Подтвердить перезагрузку?",
    confirmTurnOff: "Подтвердить выключение?", cancel: "Отмена" },
  zh: { streaming: "串流", streamingIdle: "空闲", streamingLive: "正在串流", startupMode: "启动模式", gamingMode: "游戏模式", desktopMode: "桌面模式",
    sleepTv: "睡眠与电视电源", updatesAbout: "更新与关于", upToDate: "已是最新", versionLine: "版本 {version} · {status}", pluginStore: "插件商店",
    installedPlugins: "已安装的插件", allGood: "一切正常", needsAttention: "{n} 项需要注意", taskManagerNow: "任务管理器 · 当前打开", advanced: "高级",
    voiceLine: "麦克风已开启 · 可在快速访问或用控制器组合键切换", power: "电源", sleepSub: "播放睡眠动画并关闭电视",
    restartSub: "重启电脑并回到游戏模式", turnOffSub: "关闭电脑和电视", desktopSub: "退出到 Windows 桌面", confirmRestart: "确认重新启动？",
    confirmTurnOff: "确认关机？", cancel: "取消" },
  ja: { streaming: "ストリーミング", streamingIdle: "待機中", streamingLive: "ストリーミング中", startupMode: "起動モード", gamingMode: "ゲームモード", desktopMode: "デスクトップモード",
    sleepTv: "スリープとテレビの電源", updatesAbout: "アップデートと情報", upToDate: "最新", versionLine: "バージョン {version} · {status}", pluginStore: "プラグインストア",
    installedPlugins: "インストール済みのプラグイン", allGood: "問題なし", needsAttention: "要確認 {n} 件", taskManagerNow: "タスクマネージャー · 開いているもの", advanced: "詳細",
    voiceLine: "マイクはオン · クイックアクセスかコントローラーの組み合わせで切り替え", power: "電源", sleepSub: "スリープ演出を再生してテレビをオフ",
    restartSub: "PC を再起動してゲームモードへ", turnOffSub: "PC とテレビの電源を切る", desktopSub: "Windows デスクトップへ", confirmRestart: "再起動しますか？",
    confirmTurnOff: "電源を切りますか？", cancel: "キャンセル" },
  ko: { streaming: "스트리밍", streamingIdle: "대기 중", streamingLive: "스트리밍 중", startupMode: "시작 모드", gamingMode: "게임 모드", desktopMode: "데스크톱 모드",
    sleepTv: "절전 및 TV 전원", updatesAbout: "업데이트 및 정보", upToDate: "최신 상태", versionLine: "버전 {version} · {status}", pluginStore: "플러그인 스토어",
    installedPlugins: "설치된 플러그인", allGood: "모두 정상", needsAttention: "확인 필요 {n}개", taskManagerNow: "작업 관리자 · 지금 열린 항목", advanced: "고급",
    voiceLine: "마이크 켜짐 · 빠른 액세스나 컨트롤러 조합으로 전환", power: "전원", sleepSub: "절전 시퀀스 재생 후 TV 끄기",
    restartSub: "PC를 다시 시작해 게임 모드로", turnOffSub: "PC와 TV 끄기", desktopSub: "Windows 데스크톱으로 나가기", confirmRestart: "다시 시작할까요?",
    confirmTurnOff: "끌까요?", cancel: "취소" },
  hi: { streaming: "स्ट्रीमिंग", streamingIdle: "निष्क्रिय", streamingLive: "स्ट्रीम हो रहा है", startupMode: "स्टार्टअप मोड", gamingMode: "गेमिंग मोड", desktopMode: "डेस्कटॉप मोड",
    sleepTv: "स्लीप और TV पावर", updatesAbout: "अपडेट और परिचय", upToDate: "अद्यतन", versionLine: "संस्करण {version} · {status}", pluginStore: "प्लगइन स्टोर",
    installedPlugins: "इंस्टॉल किए गए प्लगइन", allGood: "सब ठीक है", needsAttention: "{n} पर ध्यान दें", taskManagerNow: "टास्क मैनेजर · अभी खुले", advanced: "उन्नत",
    voiceLine: "माइक्रोफ़ोन चालू · क्विक एक्सेस या कंट्रोलर कॉम्बो से बदलें", power: "पावर", sleepSub: "स्लीप सीक्वेंस चलाएँ और TV बंद करें",
    restartSub: "PC को फिर से गेमिंग मोड में शुरू करें", turnOffSub: "PC और TV बंद करें", desktopSub: "Windows डेस्कटॉप पर जाएँ", confirmRestart: "रीस्टार्ट की पुष्टि करें?",
    confirmTurnOff: "बंद करने की पुष्टि करें?", cancel: "रद्द करें" },
};

export const core3420Languages = Object.keys(COPY);
export function core3420Copy(locale: string): Core3420Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return { ...en, ...(COPY[language === "ua" ? "uk" : language] ?? {}) };
}
export const fill3420 = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
