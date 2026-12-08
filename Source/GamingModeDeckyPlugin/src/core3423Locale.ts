// Eternal Core 3.4.23 (QUEUE-3.4.15 AC3, AC6; Vonn and Gemini 01:21): the words of the game page's Community tab (its
// Walkthrough & Guides pane), Health's sub-pages, its Status strip and Task manager's filters and inline confirm, in
// Core's 12 languages. English is the fallback for a missing word.

export type Core3423Copy = {
  // AC3: Community's Walkthrough & Guides pane.
  continueWalkthrough: string; walkthroughStrip: string; resumeWalkthrough: string; startWalkthrough: string; lastOpenedToday: string; lastOpenedDays: string;
  fAll: string; fWalkthroughs: string; fTrophies: string; fChecklists: string;
  gWalkthrough: string; gSteamGuides: string; gAchievements: string; gBosses: string; gChecklists: string; sYoutube: string; sSteam: string;
  // AC6: Health's sub-pages.
  healthStatus: string; healthTasks: string; healthTools: string; healthAdvanced: string;
  // AC6: Health's Status strip.
  allHealthy: string; coreServices: string; displayOutput: string; gameStorage: string; thermals: string; stOk: string; stAttention: string; stUnknown: string; quickCheck: string; checked: string;
  // AC6: Task manager's filters and inline confirm.
  tmAll: string; tmGames: string; tmBackground: string; endTask: string; endTaskAsk: string; forceClose: string; cancel: string;
};

const en: Core3423Copy = {
  continueWalkthrough: "Continue Walkthrough", walkthroughStrip: "Walkthrough", resumeWalkthrough: "Resume Walkthrough", startWalkthrough: "Start Walkthrough",
  lastOpenedToday: "Last opened today", lastOpenedDays: "Last opened {n} days ago",
  fAll: "All", fWalkthroughs: "Walkthroughs", fTrophies: "Trophies & Bosses", fChecklists: "Checklists",
  gWalkthrough: "Full walkthrough", gSteamGuides: "Steam Community guides", gAchievements: "Achievement guide", gBosses: "Boss guide", gChecklists: "100% checklists",
  sYoutube: "Video · YouTube", sSteam: "Steam Community",
  healthStatus: "Status", healthTasks: "Task manager", healthTools: "Tools", healthAdvanced: "Advanced",
  allHealthy: "All systems healthy", coreServices: "Core services", displayOutput: "Display output", gameStorage: "Game storage", thermals: "Thermals",
  stOk: "OK", stAttention: "Needs attention", stUnknown: "Unknown", quickCheck: "Run quick check", checked: "Checked just now",
  tmAll: "All", tmGames: "Games & emulators", tmBackground: "Background", endTask: "End task", endTaskAsk: "End {name}?", forceClose: "Force close", cancel: "Cancel",
};

const COPY: Record<string, Partial<Core3423Copy>> = {
  en,
  it: { continueWalkthrough: "Continua la soluzione", walkthroughStrip: "Soluzione", resumeWalkthrough: "Riprendi la soluzione", startWalkthrough: "Inizia la soluzione", lastOpenedToday: "Aperta oggi", lastOpenedDays: "Aperta {n} giorni fa",
    fAll: "Tutto", fWalkthroughs: "Soluzioni", fTrophies: "Trofei e boss", fChecklists: "Liste", gWalkthrough: "Soluzione completa", gSteamGuides: "Guide della Comunità di Steam", gAchievements: "Guida agli obiettivi", gBosses: "Guida ai boss", gChecklists: "Liste per il 100%",
    sYoutube: "Video · YouTube", sSteam: "Comunità di Steam", healthStatus: "Stato", healthTasks: "Gestione attività", healthTools: "Strumenti", healthAdvanced: "Avanzate",
    allHealthy: "Tutti i sistemi funzionano", coreServices: "Servizi di Core", displayOutput: "Uscita video", gameStorage: "Spazio giochi", thermals: "Temperature", stOk: "OK", stAttention: "Da controllare", stUnknown: "Sconosciuto", quickCheck: "Controllo rapido", checked: "Controllato ora",
    tmAll: "Tutto", tmGames: "Giochi ed emulatori", tmBackground: "In background", endTask: "Termina", endTaskAsk: "Terminare {name}?", forceClose: "Chiudi forzatamente", cancel: "Annulla" },
  es: { continueWalkthrough: "Continuar la guía", walkthroughStrip: "Guía", resumeWalkthrough: "Reanudar la guía", startWalkthrough: "Empezar la guía", lastOpenedToday: "Abierta hoy", lastOpenedDays: "Abierta hace {n} días",
    fAll: "Todo", fWalkthroughs: "Guías completas", fTrophies: "Trofeos y jefes", fChecklists: "Listas", gWalkthrough: "Guía completa", gSteamGuides: "Guías de la Comunidad de Steam", gAchievements: "Guía de logros", gBosses: "Guía de jefes", gChecklists: "Listas para el 100%",
    sYoutube: "Vídeo · YouTube", sSteam: "Comunidad de Steam", healthStatus: "Estado", healthTasks: "Administrador de tareas", healthTools: "Herramientas", healthAdvanced: "Avanzado",
    allHealthy: "Todos los sistemas bien", coreServices: "Servicios de Core", displayOutput: "Salida de vídeo", gameStorage: "Almacenamiento", thermals: "Temperaturas", stOk: "OK", stAttention: "Requiere atención", stUnknown: "Desconocido", quickCheck: "Comprobación rápida", checked: "Comprobado ahora",
    tmAll: "Todo", tmGames: "Juegos y emuladores", tmBackground: "En segundo plano", endTask: "Finalizar", endTaskAsk: "¿Finalizar {name}?", forceClose: "Forzar cierre", cancel: "Cancelar" },
  fr: { continueWalkthrough: "Reprendre la soluce", walkthroughStrip: "Soluce", resumeWalkthrough: "Reprendre la soluce", startWalkthrough: "Commencer la soluce", lastOpenedToday: "Ouverte aujourd'hui", lastOpenedDays: "Ouverte il y a {n} jours",
    fAll: "Tout", fWalkthroughs: "Soluces", fTrophies: "Trophées et boss", fChecklists: "Listes", gWalkthrough: "Soluce complète", gSteamGuides: "Guides de la communauté Steam", gAchievements: "Guide des succès", gBosses: "Guide des boss", gChecklists: "Listes pour 100 %",
    sYoutube: "Vidéo · YouTube", sSteam: "Communauté Steam", healthStatus: "État", healthTasks: "Gestionnaire de tâches", healthTools: "Outils", healthAdvanced: "Avancé",
    allHealthy: "Tous les systèmes vont bien", coreServices: "Services de Core", displayOutput: "Sortie vidéo", gameStorage: "Stockage des jeux", thermals: "Températures", stOk: "OK", stAttention: "À vérifier", stUnknown: "Inconnu", quickCheck: "Vérification rapide", checked: "Vérifié à l'instant",
    tmAll: "Tout", tmGames: "Jeux et émulateurs", tmBackground: "Arrière-plan", endTask: "Fin de tâche", endTaskAsk: "Arrêter {name} ?", forceClose: "Forcer la fermeture", cancel: "Annuler" },
  de: { continueWalkthrough: "Komplettlösung fortsetzen", walkthroughStrip: "Komplettlösung", resumeWalkthrough: "Komplettlösung fortsetzen", startWalkthrough: "Komplettlösung starten", lastOpenedToday: "Heute geöffnet", lastOpenedDays: "Vor {n} Tagen geöffnet",
    fAll: "Alle", fWalkthroughs: "Komplettlösungen", fTrophies: "Trophäen & Bosse", fChecklists: "Checklisten", gWalkthrough: "Komplette Lösung", gSteamGuides: "Anleitungen der Steam-Community", gAchievements: "Errungenschaften-Guide", gBosses: "Boss-Guide", gChecklists: "100-%-Checklisten",
    sYoutube: "Video · YouTube", sSteam: "Steam-Community", healthStatus: "Status", healthTasks: "Task-Manager", healthTools: "Werkzeuge", healthAdvanced: "Erweitert",
    allHealthy: "Alle Systeme in Ordnung", coreServices: "Core-Dienste", displayOutput: "Bildausgabe", gameStorage: "Spielspeicher", thermals: "Temperaturen", stOk: "OK", stAttention: "Prüfen", stUnknown: "Unbekannt", quickCheck: "Schnellprüfung", checked: "Gerade geprüft",
    tmAll: "Alle", tmGames: "Spiele & Emulatoren", tmBackground: "Hintergrund", endTask: "Task beenden", endTaskAsk: "{name} beenden?", forceClose: "Erzwingen", cancel: "Abbrechen" },
  pt: { continueWalkthrough: "Continuar o detonado", walkthroughStrip: "Detonado", resumeWalkthrough: "Retomar o detonado", startWalkthrough: "Começar o detonado", lastOpenedToday: "Aberto hoje", lastOpenedDays: "Aberto há {n} dias",
    fAll: "Tudo", fWalkthroughs: "Detonados", fTrophies: "Troféus e chefes", fChecklists: "Listas", gWalkthrough: "Detonado completo", gSteamGuides: "Guias da Comunidade Steam", gAchievements: "Guia de conquistas", gBosses: "Guia de chefes", gChecklists: "Listas para 100%",
    sYoutube: "Vídeo · YouTube", sSteam: "Comunidade Steam", healthStatus: "Estado", healthTasks: "Gestor de tarefas", healthTools: "Ferramentas", healthAdvanced: "Avançado",
    allHealthy: "Todos os sistemas bem", coreServices: "Serviços do Core", displayOutput: "Saída de vídeo", gameStorage: "Armazenamento", thermals: "Temperaturas", stOk: "OK", stAttention: "Requer atenção", stUnknown: "Desconhecido", quickCheck: "Verificação rápida", checked: "Verificado agora",
    tmAll: "Tudo", tmGames: "Jogos e emuladores", tmBackground: "Em segundo plano", endTask: "Terminar", endTaskAsk: "Terminar {name}?", forceClose: "Forçar fecho", cancel: "Cancelar" },
  uk: { continueWalkthrough: "Продовжити проходження", walkthroughStrip: "Проходження", resumeWalkthrough: "Продовжити проходження", startWalkthrough: "Почати проходження", lastOpenedToday: "Відкрито сьогодні", lastOpenedDays: "Відкрито {n} дн. тому",
    fAll: "Усе", fWalkthroughs: "Проходження", fTrophies: "Трофеї та боси", fChecklists: "Списки", gWalkthrough: "Повне проходження", gSteamGuides: "Посібники спільноти Steam", gAchievements: "Посібник із досягнень", gBosses: "Посібник із босів", gChecklists: "Списки на 100%",
    sYoutube: "Відео · YouTube", sSteam: "Спільнота Steam", healthStatus: "Стан", healthTasks: "Диспетчер завдань", healthTools: "Інструменти", healthAdvanced: "Додатково",
    allHealthy: "Усі системи справні", coreServices: "Служби Core", displayOutput: "Вивід зображення", gameStorage: "Сховище ігор", thermals: "Температури", stOk: "OK", stAttention: "Потребує уваги", stUnknown: "Невідомо", quickCheck: "Швидка перевірка", checked: "Щойно перевірено",
    tmAll: "Усе", tmGames: "Ігри та емулятори", tmBackground: "Фонові", endTask: "Завершити", endTaskAsk: "Завершити {name}?", forceClose: "Примусово закрити", cancel: "Скасувати" },
  ru: { continueWalkthrough: "Продолжить прохождение", walkthroughStrip: "Прохождение", resumeWalkthrough: "Продолжить прохождение", startWalkthrough: "Начать прохождение", lastOpenedToday: "Открыто сегодня", lastOpenedDays: "Открыто {n} дн. назад",
    fAll: "Все", fWalkthroughs: "Прохождения", fTrophies: "Трофеи и боссы", fChecklists: "Списки", gWalkthrough: "Полное прохождение", gSteamGuides: "Руководства сообщества Steam", gAchievements: "Руководство по достижениям", gBosses: "Руководство по боссам", gChecklists: "Списки на 100%",
    sYoutube: "Видео · YouTube", sSteam: "Сообщество Steam", healthStatus: "Состояние", healthTasks: "Диспетчер задач", healthTools: "Инструменты", healthAdvanced: "Дополнительно",
    allHealthy: "Все системы в порядке", coreServices: "Службы Core", displayOutput: "Вывод изображения", gameStorage: "Хранилище игр", thermals: "Температуры", stOk: "OK", stAttention: "Требует внимания", stUnknown: "Неизвестно", quickCheck: "Быстрая проверка", checked: "Только что проверено",
    tmAll: "Все", tmGames: "Игры и эмуляторы", tmBackground: "Фоновые", endTask: "Снять задачу", endTaskAsk: "Завершить {name}?", forceClose: "Закрыть принудительно", cancel: "Отмена" },
  zh: { continueWalkthrough: "继续攻略", walkthroughStrip: "攻略", resumeWalkthrough: "继续攻略", startWalkthrough: "开始攻略", lastOpenedToday: "今天打开过", lastOpenedDays: "{n} 天前打开过",
    fAll: "全部", fWalkthroughs: "攻略", fTrophies: "奖杯与首领", fChecklists: "清单", gWalkthrough: "完整攻略", gSteamGuides: "Steam 社区指南", gAchievements: "成就指南", gBosses: "首领指南", gChecklists: "100% 清单",
    sYoutube: "视频 · YouTube", sSteam: "Steam 社区", healthStatus: "状态", healthTasks: "任务管理器", healthTools: "工具", healthAdvanced: "高级",
    allHealthy: "所有系统正常", coreServices: "Core 服务", displayOutput: "显示输出", gameStorage: "游戏存储", thermals: "温度", stOk: "正常", stAttention: "需要注意", stUnknown: "未知", quickCheck: "快速检查", checked: "刚刚检查",
    tmAll: "全部", tmGames: "游戏和模拟器", tmBackground: "后台", endTask: "结束任务", endTaskAsk: "结束 {name}？", forceClose: "强制关闭", cancel: "取消" },
  ja: { continueWalkthrough: "攻略の続き", walkthroughStrip: "攻略", resumeWalkthrough: "攻略を再開", startWalkthrough: "攻略を始める", lastOpenedToday: "今日開きました", lastOpenedDays: "{n} 日前に開きました",
    fAll: "すべて", fWalkthroughs: "攻略", fTrophies: "トロフィーとボス", fChecklists: "チェックリスト", gWalkthrough: "完全攻略", gSteamGuides: "Steam コミュニティのガイド", gAchievements: "実績ガイド", gBosses: "ボスガイド", gChecklists: "100% チェックリスト",
    sYoutube: "動画 · YouTube", sSteam: "Steam コミュニティ", healthStatus: "ステータス", healthTasks: "タスクマネージャー", healthTools: "ツール", healthAdvanced: "詳細設定",
    allHealthy: "すべて正常です", coreServices: "Core サービス", displayOutput: "映像出力", gameStorage: "ゲームの保存先", thermals: "温度", stOk: "正常", stAttention: "要確認", stUnknown: "不明", quickCheck: "クイックチェック", checked: "たった今確認",
    tmAll: "すべて", tmGames: "ゲームとエミュレーター", tmBackground: "バックグラウンド", endTask: "タスクの終了", endTaskAsk: "{name} を終了しますか？", forceClose: "強制終了", cancel: "キャンセル" },
  ko: { continueWalkthrough: "공략 이어 보기", walkthroughStrip: "공략", resumeWalkthrough: "공략 다시 보기", startWalkthrough: "공략 시작", lastOpenedToday: "오늘 열었음", lastOpenedDays: "{n}일 전에 열었음",
    fAll: "전체", fWalkthroughs: "공략", fTrophies: "트로피와 보스", fChecklists: "체크리스트", gWalkthrough: "전체 공략", gSteamGuides: "Steam 커뮤니티 가이드", gAchievements: "도전 과제 가이드", gBosses: "보스 가이드", gChecklists: "100% 체크리스트",
    sYoutube: "영상 · YouTube", sSteam: "Steam 커뮤니티", healthStatus: "상태", healthTasks: "작업 관리자", healthTools: "도구", healthAdvanced: "고급",
    allHealthy: "모든 시스템 정상", coreServices: "Core 서비스", displayOutput: "디스플레이 출력", gameStorage: "게임 저장소", thermals: "온도", stOk: "정상", stAttention: "확인 필요", stUnknown: "알 수 없음", quickCheck: "빠른 점검", checked: "방금 점검함",
    tmAll: "전체", tmGames: "게임 및 에뮬레이터", tmBackground: "백그라운드", endTask: "작업 끝내기", endTaskAsk: "{name}을(를) 끝낼까요?", forceClose: "강제 종료", cancel: "취소" },
  hi: { continueWalkthrough: "वॉकथ्रू जारी रखें", walkthroughStrip: "वॉकथ्रू", resumeWalkthrough: "वॉकथ्रू फिर शुरू करें", startWalkthrough: "वॉकथ्रू शुरू करें", lastOpenedToday: "आज खोला", lastOpenedDays: "{n} दिन पहले खोला",
    fAll: "सभी", fWalkthroughs: "वॉकथ्रू", fTrophies: "ट्रॉफ़ी और बॉस", fChecklists: "चेकलिस्ट", gWalkthrough: "पूरा वॉकथ्रू", gSteamGuides: "Steam समुदाय की गाइड", gAchievements: "उपलब्धि गाइड", gBosses: "बॉस गाइड", gChecklists: "100% चेकलिस्ट",
    sYoutube: "वीडियो · YouTube", sSteam: "Steam समुदाय", healthStatus: "स्थिति", healthTasks: "टास्क मैनेजर", healthTools: "टूल्स", healthAdvanced: "उन्नत",
    allHealthy: "सभी सिस्टम ठीक हैं", coreServices: "Core सेवाएँ", displayOutput: "डिस्प्ले आउटपुट", gameStorage: "गेम स्टोरेज", thermals: "तापमान", stOk: "ठीक", stAttention: "ध्यान दें", stUnknown: "अज्ञात", quickCheck: "त्वरित जाँच", checked: "अभी जाँचा",
    tmAll: "सभी", tmGames: "गेम और एमुलेटर", tmBackground: "बैकग्राउंड", endTask: "टास्क बंद करें", endTaskAsk: "{name} बंद करें?", forceClose: "ज़बरदस्ती बंद करें", cancel: "रद्द करें" },
};

export const CORE_3423_LANGUAGES = Object.keys(COPY);
export function core3423Copy(locale?: string): Core3423Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return { ...en, ...(COPY[language === "ua" ? "uk" : language] ?? {}) };
}
export function fill3423(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key) => key in values ? String(values[key]) : match);
}
