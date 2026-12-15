// Eternal Core: Core Health in Quick Access. Turns the agent's GET /health answer
// (GamingMode.Services/CoreHealth.cs) into the lines HealthSection.tsx shows, in Core's 12
// languages, including the console guards' rows and buttons (CONSOLE-GUARDS.md). Self-contained on purpose:
// tests/coreHealthSection.test.mjs and tests/consoleGuards.test.mjs load this file alone.

export type HealthLevel = "ok" | "attention" | "info" | "unknown";
// 3.4.8 (queue 70): a row that needs attention may carry its suggested fix: `fix` (or `suggestion`) as { action?, label?,
// step? } or a plain one-line step. An action is a Health action id (POST /health/action) shown as a button; without one
// the step is shown as one plain line. healthLines parses it into HealthLine.fix.
export type HealthFixData = { action?: unknown; actionId?: unknown; label?: unknown; step?: unknown; text?: unknown } | string;
export type HealthRowData = { id: string; level: HealthLevel; state: string; data?: Record<string, unknown>; fix?: HealthFixData; suggestion?: HealthFixData };
export type HealthAlert = { id: string; rowId: string; dismissed: boolean };
export type HealthAnswer = { attention?: number; alertsEnabled?: boolean; rows?: HealthRowData[]; alerts?: HealthAlert[] };
// tone "crimson": shown in Core crimson (a muted microphone; a partly muted one also counts as attention).
// actions: the console guards' buttons (POST /health/action). A fix shows under the list while the row needs it;
// the others (save as normal, mark as expected, check now) only while the row is open.
// confirm (3.3.12): the section asks before running it (moving plugin folders), with this title, text and list.
export type HealthAction = { id: string; label: string; fix: boolean; confirm?: { title: string; text: string; items: string[]; ok: string; cancel: string } };
export type HealthLine = { id: string; level: HealthLevel; title: string; value: string; details: string[]; alertId?: string; tone?: "crimson"; actions?: HealthAction[];
  // 3.4.8 (queue 70): the suggested fix: a button (action) when there is one, else one plain step.
  fix?: { action?: HealthAction; step?: string } };

type Copy = Record<string, string>;

const en: Copy = {
  title: "Health", allGood: "All good", attention: "Needs attention: {n}", checking: "Checking…", agentDown: "Core's service is not answering.", dismiss: "Dismiss alert",
  r_backup: "Server backup", r_restore: "Restore check", r_drive: "Server drive", r_romm: "Retro library", r_restart: "Windows restart", r_night: "Update night", r_tv: "TV", r_pc: "PC disk space", r_core: "Core update",
  notConfigured: "Set the server in Core > Gaming Mode", unreachable: "Server not reachable", missing: "No status file on the server", unreadable: "Status file unreadable", stale: "Last news {when}", unknown: "Unknown",
  bOk: "OK · {when}", bPartial: "Partly failed", bFailed: "Failed", bNever: "No backup yet", lastSuccess: "Last success {when}", failures: "{n} runs in a row not OK", skipped: "ROMs skipped: {list}",
  rOk: "Passed {when}", rFailed: "Failed", rOverdue: "Overdue (last {when})", rNever: "Not run yet",
  dHealthy: "Healthy · {free} free", dWarning: "Warning", dUnhealthy: "Failing",
  mUp: "Running", mDown: "Not answering", pending: "Pending", notNeeded: "Not needed",
  nScheduled: "Restart at {time}", nWaiting: "Updates waiting", nNothing: "Nothing waiting",
  tOff: "TV control off", tNotPaired: "Not paired", tOk: "Paired, answering", tDown: "Not answering",
  pcOk: "{free} free", pcLow: "Only {free} free", cAvail: "Core {latest} available", cCurrent: "Up to date · {current}",
  r_mic: "Microphone", micMuted: "Muted", micLive: "Live", micNone: "No microphone", micPartial: "Partly muted",
  micCalls: "Calls mic: {name}", micAway: "calls mic not connected", micAwayDetail: "Not connected. Calls use Windows' default microphone.", micActiveDetail: "Connected and used for calls.", micChangedDetail: "Connected; Windows uses another microphone for calls.", micFailedDetail: "Windows did not let Core make it the default.",
  r_stream: "Streaming", sIdle: "Idle", sTo: "Streaming to {device}", sVia: "Streaming · {source}", sKept: "Stream mode · held on by you", tHeld: "Left alone (Stream mode)", sThrough: "Through {source}", sVd: "Apollo's virtual display is active",
  r_steam: "Steam update", stPostponed: "Postponed: {reason}", stUnsupported: "the new Steam doesn't work with the installed Decky", stUnknown: "Core can't tell yet if the new Steam works with Decky", stCantCheck: "Core can't check compatibility with Decky", stFailed: "the last try failed its check and was undone", stPending: "Waiting version: {version}",
};

const copy: Record<string, Copy> = {
  en,
  it: {
    title: "Salute", allGood: "Tutto a posto", attention: "Da controllare: {n}", checking: "Controllo…", agentDown: "Il servizio di Core non risponde.", dismiss: "Ignora l'avviso",
    r_backup: "Backup del server", r_restore: "Prova di ripristino", r_drive: "Disco del server", r_romm: "Libreria retro", r_restart: "Riavvio di Windows", r_night: "Notte degli aggiornamenti", r_tv: "TV", r_pc: "Spazio sul PC", r_core: "Aggiornamento di Core",
    notConfigured: "Imposta il server in Core > Gaming Mode", unreachable: "Server non raggiungibile", missing: "Nessun file di stato sul server", unreadable: "File di stato illeggibile", stale: "Ultime notizie {when}", unknown: "Sconosciuto",
    bOk: "OK · {when}", bPartial: "In parte fallito", bFailed: "Fallito", bNever: "Ancora nessun backup", lastSuccess: "Ultimo riuscito {when}", failures: "{n} esecuzioni di fila non OK", skipped: "ROM saltate: {list}",
    rOk: "Superata {when}", rFailed: "Fallita", rOverdue: "In ritardo (l'ultima {when})", rNever: "Mai eseguita",
    dHealthy: "In salute · {free} liberi", dWarning: "Attenzione", dUnhealthy: "Si sta guastando",
    mUp: "Attivo", mDown: "Non risponde", pending: "In attesa", notNeeded: "Non serve",
    nScheduled: "Riavvio alle {time}", nWaiting: "Aggiornamenti in attesa", nNothing: "Niente in attesa",
    tOff: "Controllo TV spento", tNotPaired: "Non abbinata", tOk: "Abbinata, risponde", tDown: "Non risponde",
    pcOk: "{free} liberi", pcLow: "Solo {free} liberi", cAvail: "Core {latest} disponibile", cCurrent: "Aggiornato · {current}",
    r_mic: "Microfono", micMuted: "Silenziato", micLive: "Attivo", micNone: "Nessun microfono", micPartial: "Silenziato in parte",
    micCalls: "Microfono per le chiamate: {name}", micAway: "microfono per le chiamate non collegato", micAwayDetail: "Non collegato. Le chiamate usano il microfono predefinito di Windows.", micActiveDetail: "Collegato e usato per le chiamate.", micChangedDetail: "Collegato; Windows usa un altro microfono per le chiamate.", micFailedDetail: "Windows non ha permesso a Core di impostarlo come predefinito.",
    r_stream: "Streaming", sIdle: "Inattivo", sTo: "Streaming verso {device}", sVia: "Streaming · {source}", sKept: "Modalità streaming · tenuta accesa da te", tHeld: "Lasciata stare (modalità streaming)", sThrough: "Tramite {source}", sVd: "Lo schermo virtuale di Apollo è attivo",
    r_steam: "Aggiornamento di Steam", stPostponed: "Rimandato: {reason}", stUnsupported: "il nuovo Steam non funziona con il Decky installato", stUnknown: "Core non sa ancora se il nuovo Steam funziona con Decky", stCantCheck: "Core non riesce a verificare la compatibilità con Decky", stFailed: "l'ultimo tentativo non ha superato il controllo ed è stato annullato", stPending: "Versione in attesa: {version}",
  },
  es: {
    title: "Estado", allGood: "Todo bien", attention: "Necesita atención: {n}", checking: "Comprobando…", agentDown: "El servicio de Core no responde.", dismiss: "Descartar aviso",
    r_backup: "Copia del servidor", r_restore: "Prueba de restauración", r_drive: "Disco del servidor", r_romm: "Biblioteca retro", r_restart: "Reinicio de Windows", r_night: "Noche de actualizaciones", r_tv: "TV", r_pc: "Espacio en el PC", r_core: "Actualización de Core",
    notConfigured: "Configura el servidor en Core > Gaming Mode", unreachable: "Servidor inaccesible", missing: "No hay archivo de estado en el servidor", unreadable: "Archivo de estado ilegible", stale: "Últimas noticias {when}", unknown: "Desconocido",
    bOk: "OK · {when}", bPartial: "Falló en parte", bFailed: "Falló", bNever: "Aún no hay copia", lastSuccess: "Último correcto {when}", failures: "{n} ejecuciones seguidas sin OK", skipped: "ROM omitidas: {list}",
    rOk: "Superada {when}", rFailed: "Falló", rOverdue: "Atrasada (la última {when})", rNever: "Aún no se ha hecho",
    dHealthy: "Sano · {free} libres", dWarning: "Advertencia", dUnhealthy: "Fallando",
    mUp: "En marcha", mDown: "No responde", pending: "Pendiente", notNeeded: "No hace falta",
    nScheduled: "Reinicio a las {time}", nWaiting: "Actualizaciones pendientes", nNothing: "Nada pendiente",
    tOff: "Control de TV desactivado", tNotPaired: "Sin vincular", tOk: "Vinculada, responde", tDown: "No responde",
    pcOk: "{free} libres", pcLow: "Solo {free} libres", cAvail: "Core {latest} disponible", cCurrent: "Actualizado · {current}",
    r_mic: "Micrófono", micMuted: "Silenciado", micLive: "Activo", micNone: "No hay micrófono", micPartial: "Silenciado en parte",
    micCalls: "Micrófono de llamadas: {name}", micAway: "micrófono de llamadas no conectado", micAwayDetail: "No conectado. Las llamadas usan el micrófono predeterminado de Windows.", micActiveDetail: "Conectado y usado para llamadas.", micChangedDetail: "Conectado; Windows usa otro micrófono para llamadas.", micFailedDetail: "Windows no dejó que Core lo pusiera como predeterminado.",
    r_stream: "Streaming", sIdle: "Inactivo", sTo: "Transmitiendo a {device}", sVia: "Transmitiendo · {source}", sKept: "Modo streaming · lo mantienes tú", tHeld: "Sin tocar (modo streaming)", sThrough: "Mediante {source}", sVd: "La pantalla virtual de Apollo está activa",
    r_steam: "Actualización de Steam", stPostponed: "Aplazada: {reason}", stUnsupported: "el nuevo Steam no funciona con el Decky instalado", stUnknown: "Core aún no sabe si el nuevo Steam funciona con Decky", stCantCheck: "Core no puede comprobar la compatibilidad con Decky", stFailed: "el último intento no pasó la comprobación y se deshizo", stPending: "Versión en espera: {version}",
  },
  fr: {
    title: "Santé", allGood: "Tout va bien", attention: "À vérifier : {n}", checking: "Vérification…", agentDown: "Le service de Core ne répond pas.", dismiss: "Ignorer l'alerte",
    r_backup: "Sauvegarde du serveur", r_restore: "Test de restauration", r_drive: "Disque du serveur", r_romm: "Bibliothèque rétro", r_restart: "Redémarrage de Windows", r_night: "Nuit des mises à jour", r_tv: "TV", r_pc: "Espace sur le PC", r_core: "Mise à jour de Core",
    notConfigured: "Indiquez le serveur dans Core > Gaming Mode", unreachable: "Serveur injoignable", missing: "Aucun fichier d'état sur le serveur", unreadable: "Fichier d'état illisible", stale: "Dernières nouvelles {when}", unknown: "Inconnu",
    bOk: "OK · {when}", bPartial: "Échec partiel", bFailed: "Échec", bNever: "Pas encore de sauvegarde", lastSuccess: "Dernière réussite {when}", failures: "{n} exécutions de suite non OK", skipped: "ROM ignorées : {list}",
    rOk: "Réussi {when}", rFailed: "Échec", rOverdue: "En retard (dernier {when})", rNever: "Jamais lancé",
    dHealthy: "Sain · {free} libres", dWarning: "Avertissement", dUnhealthy: "Défaillant",
    mUp: "En marche", mDown: "Ne répond pas", pending: "En attente", notNeeded: "Inutile",
    nScheduled: "Redémarrage à {time}", nWaiting: "Mises à jour en attente", nNothing: "Rien en attente",
    tOff: "Contrôle de la TV désactivé", tNotPaired: "Non appairée", tOk: "Appairée, répond", tDown: "Ne répond pas",
    pcOk: "{free} libres", pcLow: "Seulement {free} libres", cAvail: "Core {latest} disponible", cCurrent: "À jour · {current}",
    r_mic: "Micro", micMuted: "Coupé", micLive: "Actif", micNone: "Aucun micro", micPartial: "Coupé en partie",
    micCalls: "Micro des appels : {name}", micAway: "micro des appels non connecté", micAwayDetail: "Non connecté. Les appels utilisent le micro par défaut de Windows.", micActiveDetail: "Connecté et utilisé pour les appels.", micChangedDetail: "Connecté ; Windows utilise un autre micro pour les appels.", micFailedDetail: "Windows n'a pas laissé Core le définir par défaut.",
    r_stream: "Streaming", sIdle: "Inactif", sTo: "Streaming vers {device}", sVia: "Streaming · {source}", sKept: "Mode streaming · maintenu par vous", tHeld: "Laissée tranquille (mode streaming)", sThrough: "Via {source}", sVd: "L'écran virtuel d'Apollo est actif",
    r_steam: "Mise à jour de Steam", stPostponed: "Reportée : {reason}", stUnsupported: "le nouveau Steam ne fonctionne pas avec le Decky installé", stUnknown: "Core ne sait pas encore si le nouveau Steam fonctionne avec Decky", stCantCheck: "Core ne parvient pas à vérifier la compatibilité avec Decky", stFailed: "la dernière tentative n'a pas passé la vérification et a été annulée", stPending: "Version en attente : {version}",
  },
  de: {
    title: "Status", allGood: "Alles in Ordnung", attention: "Zu prüfen: {n}", checking: "Wird geprüft…", agentDown: "Der Core-Dienst antwortet nicht.", dismiss: "Warnung ausblenden",
    r_backup: "Server-Backup", r_restore: "Wiederherstellungstest", r_drive: "Server-Laufwerk", r_romm: "Retro-Bibliothek", r_restart: "Windows-Neustart", r_night: "Update-Nacht", r_tv: "TV", r_pc: "Speicher am PC", r_core: "Core-Update",
    notConfigured: "Server unter Core > Gaming Mode eintragen", unreachable: "Server nicht erreichbar", missing: "Keine Statusdatei auf dem Server", unreadable: "Statusdatei unlesbar", stale: "Letzte Meldung {when}", unknown: "Unbekannt",
    bOk: "OK · {when}", bPartial: "Teilweise fehlgeschlagen", bFailed: "Fehlgeschlagen", bNever: "Noch kein Backup", lastSuccess: "Zuletzt erfolgreich {when}", failures: "{n} Läufe in Folge nicht OK", skipped: "ROMs übersprungen: {list}",
    rOk: "Bestanden {when}", rFailed: "Fehlgeschlagen", rOverdue: "Überfällig (zuletzt {when})", rNever: "Noch nie ausgeführt",
    dHealthy: "Gesund · {free} frei", dWarning: "Warnung", dUnhealthy: "Fällt aus",
    mUp: "Läuft", mDown: "Antwortet nicht", pending: "Ausstehend", notNeeded: "Nicht nötig",
    nScheduled: "Neustart um {time}", nWaiting: "Updates warten", nNothing: "Nichts ausstehend",
    tOff: "TV-Steuerung aus", tNotPaired: "Nicht gekoppelt", tOk: "Gekoppelt, antwortet", tDown: "Antwortet nicht",
    pcOk: "{free} frei", pcLow: "Nur {free} frei", cAvail: "Core {latest} verfügbar", cCurrent: "Aktuell · {current}",
    r_mic: "Mikrofon", micMuted: "Stumm", micLive: "An", micNone: "Kein Mikrofon", micPartial: "Teilweise stumm",
    micCalls: "Anruf-Mikrofon: {name}", micAway: "Anruf-Mikrofon nicht verbunden", micAwayDetail: "Nicht verbunden. Anrufe nutzen das Standardmikrofon von Windows.", micActiveDetail: "Verbunden und für Anrufe genutzt.", micChangedDetail: "Verbunden; Windows nutzt ein anderes Mikrofon für Anrufe.", micFailedDetail: "Windows hat Core nicht erlaubt, es als Standard festzulegen.",
    r_stream: "Streaming", sIdle: "Inaktiv", sTo: "Streamt an {device}", sVia: "Streamt · {source}", sKept: "Streaming-Modus · von dir eingeschaltet", tHeld: "In Ruhe gelassen (Streaming-Modus)", sThrough: "Über {source}", sVd: "Der virtuelle Bildschirm von Apollo ist aktiv",
    r_steam: "Steam-Update", stPostponed: "Verschoben: {reason}", stUnsupported: "das neue Steam funktioniert nicht mit dem installierten Decky", stUnknown: "Core weiß noch nicht, ob das neue Steam mit Decky funktioniert", stCantCheck: "Core kann die Kompatibilität mit Decky nicht prüfen", stFailed: "der letzte Versuch hat die Prüfung nicht bestanden und wurde rückgängig gemacht", stPending: "Wartende Version: {version}",
  },
  pt: {
    title: "Saúde", allGood: "Tudo certo", attention: "Precisa de atenção: {n}", checking: "Verificando…", agentDown: "O serviço do Core não responde.", dismiss: "Dispensar alerta",
    r_backup: "Backup do servidor", r_restore: "Teste de restauração", r_drive: "Disco do servidor", r_romm: "Biblioteca retro", r_restart: "Reinício do Windows", r_night: "Noite de atualizações", r_tv: "TV", r_pc: "Espaço no PC", r_core: "Atualização do Core",
    notConfigured: "Defina o servidor em Core > Gaming Mode", unreachable: "Servidor inacessível", missing: "Nenhum arquivo de estado no servidor", unreadable: "Arquivo de estado ilegível", stale: "Últimas notícias {when}", unknown: "Desconhecido",
    bOk: "OK · {when}", bPartial: "Falhou em parte", bFailed: "Falhou", bNever: "Ainda sem backup", lastSuccess: "Último sucesso {when}", failures: "{n} execuções seguidas sem OK", skipped: "ROMs ignoradas: {list}",
    rOk: "Aprovado {when}", rFailed: "Falhou", rOverdue: "Atrasado (último {when})", rNever: "Ainda não feito",
    dHealthy: "Saudável · {free} livres", dWarning: "Aviso", dUnhealthy: "Falhando",
    mUp: "Funcionando", mDown: "Não responde", pending: "Pendente", notNeeded: "Não é preciso",
    nScheduled: "Reinício às {time}", nWaiting: "Atualizações pendentes", nNothing: "Nada pendente",
    tOff: "Controle da TV desligado", tNotPaired: "Não pareada", tOk: "Pareada, responde", tDown: "Não responde",
    pcOk: "{free} livres", pcLow: "Só {free} livres", cAvail: "Core {latest} disponível", cCurrent: "Atualizado · {current}",
    r_mic: "Microfone", micMuted: "Silenciado", micLive: "Ativo", micNone: "Sem microfone", micPartial: "Silenciado em parte",
    micCalls: "Microfone das chamadas: {name}", micAway: "microfone das chamadas não conectado", micAwayDetail: "Não conectado. As chamadas usam o microfone padrão do Windows.", micActiveDetail: "Conectado e usado nas chamadas.", micChangedDetail: "Conectado; o Windows usa outro microfone nas chamadas.", micFailedDetail: "O Windows não deixou o Core defini-lo como padrão.",
    r_stream: "Streaming", sIdle: "Inativo", sTo: "Transmitindo para {device}", sVia: "Transmitindo · {source}", sKept: "Modo streaming · mantido por você", tHeld: "Deixada em paz (modo streaming)", sThrough: "Via {source}", sVd: "A tela virtual do Apollo está ativa",
    r_steam: "Atualização do Steam", stPostponed: "Adiada: {reason}", stUnsupported: "o novo Steam não funciona com o Decky instalado", stUnknown: "o Core ainda não sabe se o novo Steam funciona com o Decky", stCantCheck: "o Core não consegue verificar a compatibilidade com o Decky", stFailed: "a última tentativa não passou na verificação e foi desfeita", stPending: "Versão em espera: {version}",
  },
  uk: {
    title: "Стан", allGood: "Усе гаразд", attention: "Потребує уваги: {n}", checking: "Перевірка…", agentDown: "Служба Core не відповідає.", dismiss: "Приховати сповіщення",
    r_backup: "Резервна копія сервера", r_restore: "Перевірка відновлення", r_drive: "Диск сервера", r_romm: "Ретро-бібліотека", r_restart: "Перезапуск Windows", r_night: "Ніч оновлень", r_tv: "Телевізор", r_pc: "Місце на ПК", r_core: "Оновлення Core",
    notConfigured: "Укажіть сервер у Core > Gaming Mode", unreachable: "Сервер недоступний", missing: "На сервері немає файлу стану", unreadable: "Файл стану не читається", stale: "Останні вісті {when}", unknown: "Невідомо",
    bOk: "OK · {when}", bPartial: "Частково не вдалося", bFailed: "Не вдалося", bNever: "Ще немає копії", lastSuccess: "Остання вдала {when}", failures: "{n} запусків поспіль не OK", skipped: "Пропущені ROM: {list}",
    rOk: "Пройдено {when}", rFailed: "Не вдалося", rOverdue: "Прострочено (остання {when})", rNever: "Ще не запускалася",
    dHealthy: "Справний · вільно {free}", dWarning: "Попередження", dUnhealthy: "Виходить з ладу",
    mUp: "Працює", mDown: "Не відповідає", pending: "Очікує", notNeeded: "Не потрібен",
    nScheduled: "Перезапуск о {time}", nWaiting: "Оновлення очікують", nNothing: "Нічого не очікує",
    tOff: "Керування ТВ вимкнено", tNotPaired: "Не з'єднано", tOk: "З'єднано, відповідає", tDown: "Не відповідає",
    pcOk: "Вільно {free}", pcLow: "Вільно лише {free}", cAvail: "Доступний Core {latest}", cCurrent: "Актуальний · {current}",
    r_mic: "Мікрофон", micMuted: "Вимкнено", micLive: "Увімкнено", micNone: "Немає мікрофона", micPartial: "Вимкнено частково",
    micCalls: "Мікрофон для дзвінків: {name}", micAway: "мікрофон для дзвінків не підключено", micAwayDetail: "Не підключено. Дзвінки використовують мікрофон Windows за замовчуванням.", micActiveDetail: "Підключено й використовується для дзвінків.", micChangedDetail: "Підключено; Windows використовує інший мікрофон для дзвінків.", micFailedDetail: "Windows не дозволила Core зробити його мікрофоном за замовчуванням.",
    r_stream: "Трансляція", sIdle: "Немає", sTo: "Трансляція на {device}", sVia: "Трансляція · {source}", sKept: "Режим трансляції · увімкнено вами", tHeld: "Не чіпаємо (режим трансляції)", sThrough: "Через {source}", sVd: "Віртуальний екран Apollo активний",
    r_steam: "Оновлення Steam", stPostponed: "Відкладено: {reason}", stUnsupported: "новий Steam не працює з установленим Decky", stUnknown: "Core ще не знає, чи працює новий Steam з Decky", stCantCheck: "Core не може перевірити сумісність із Decky", stFailed: "остання спроба не пройшла перевірку й була скасована", stPending: "Версія в очікуванні: {version}",
  },
  ru: {
    title: "Состояние", allGood: "Всё в порядке", attention: "Требует внимания: {n}", checking: "Проверка…", agentDown: "Служба Core не отвечает.", dismiss: "Скрыть оповещение",
    r_backup: "Резервная копия сервера", r_restore: "Проверка восстановления", r_drive: "Диск сервера", r_romm: "Ретро-библиотека", r_restart: "Перезагрузка Windows", r_night: "Ночь обновлений", r_tv: "Телевизор", r_pc: "Место на ПК", r_core: "Обновление Core",
    notConfigured: "Укажите сервер в Core > Gaming Mode", unreachable: "Сервер недоступен", missing: "На сервере нет файла состояния", unreadable: "Файл состояния не читается", stale: "Последние вести {when}", unknown: "Неизвестно",
    bOk: "OK · {when}", bPartial: "Частично не удалось", bFailed: "Не удалось", bNever: "Копий ещё нет", lastSuccess: "Последняя удачная {when}", failures: "{n} запусков подряд не OK", skipped: "Пропущены ROM: {list}",
    rOk: "Пройдена {when}", rFailed: "Не удалась", rOverdue: "Просрочена (последняя {when})", rNever: "Ещё не запускалась",
    dHealthy: "Исправен · свободно {free}", dWarning: "Предупреждение", dUnhealthy: "Выходит из строя",
    mUp: "Работает", mDown: "Не отвечает", pending: "Ожидает", notNeeded: "Не нужна",
    nScheduled: "Перезагрузка в {time}", nWaiting: "Обновления ждут", nNothing: "Ничего не ждёт",
    tOff: "Управление ТВ выключено", tNotPaired: "Не сопряжён", tOk: "Сопряжён, отвечает", tDown: "Не отвечает",
    pcOk: "Свободно {free}", pcLow: "Свободно всего {free}", cAvail: "Доступен Core {latest}", cCurrent: "Актуален · {current}",
    r_mic: "Микрофон", micMuted: "Выключен", micLive: "Включён", micNone: "Нет микрофона", micPartial: "Выключен частично",
    micCalls: "Микрофон для звонков: {name}", micAway: "микрофон для звонков не подключён", micAwayDetail: "Не подключён. Звонки используют микрофон Windows по умолчанию.", micActiveDetail: "Подключён и используется для звонков.", micChangedDetail: "Подключён; Windows использует другой микрофон для звонков.", micFailedDetail: "Windows не позволила Core сделать его микрофоном по умолчанию.",
    r_stream: "Трансляция", sIdle: "Нет", sTo: "Трансляция на {device}", sVia: "Трансляция · {source}", sKept: "Режим трансляции · включён вами", tHeld: "Не трогаем (режим трансляции)", sThrough: "Через {source}", sVd: "Виртуальный экран Apollo активен",
    r_steam: "Обновление Steam", stPostponed: "Отложено: {reason}", stUnsupported: "новый Steam не работает с установленным Decky", stUnknown: "Core пока не знает, работает ли новый Steam с Decky", stCantCheck: "Core не может проверить совместимость с Decky", stFailed: "последняя попытка не прошла проверку и была отменена", stPending: "Ожидающая версия: {version}",
  },
  zh: {
    title: "健康", allGood: "一切正常", attention: "需要注意：{n}", checking: "正在检查…", agentDown: "Core 服务没有响应。", dismiss: "忽略提醒",
    r_backup: "服务器备份", r_restore: "恢复测试", r_drive: "服务器硬盘", r_romm: "复古游戏库", r_restart: "Windows 重启", r_night: "更新之夜", r_tv: "电视", r_pc: "电脑磁盘空间", r_core: "Core 更新",
    notConfigured: "请在 Core > Gaming Mode 中设置服务器", unreachable: "无法连接服务器", missing: "服务器上没有状态文件", unreadable: "状态文件无法读取", stale: "最后消息 {when}", unknown: "未知",
    bOk: "正常 · {when}", bPartial: "部分失败", bFailed: "失败", bNever: "尚无备份", lastSuccess: "上次成功 {when}", failures: "连续 {n} 次未成功", skipped: "已跳过的 ROM：{list}",
    rOk: "已通过 {when}", rFailed: "失败", rOverdue: "已逾期（上次 {when}）", rNever: "尚未运行",
    dHealthy: "健康 · 剩余 {free}", dWarning: "警告", dUnhealthy: "正在损坏",
    mUp: "运行中", mDown: "没有响应", pending: "待处理", notNeeded: "不需要",
    nScheduled: "{time} 重启", nWaiting: "有更新等待中", nNothing: "没有等待项",
    tOff: "电视控制已关闭", tNotPaired: "未配对", tOk: "已配对，有响应", tDown: "没有响应",
    pcOk: "剩余 {free}", pcLow: "仅剩 {free}", cAvail: "Core {latest} 可用", cCurrent: "已是最新 · {current}",
    r_mic: "麦克风", micMuted: "已静音", micLive: "已开启", micNone: "没有麦克风", micPartial: "部分静音",
    micCalls: "通话麦克风：{name}", micAway: "通话麦克风未连接", micAwayDetail: "未连接。通话使用 Windows 的默认麦克风。", micActiveDetail: "已连接，用于通话。", micChangedDetail: "已连接；Windows 正在用另一个麦克风通话。", micFailedDetail: "Windows 不允许 Core 将其设为默认。",
    r_stream: "串流", sIdle: "空闲", sTo: "正在串流到 {device}", sVia: "正在串流 · {source}", sKept: "串流模式 · 由你保持开启", tHeld: "不动电视（串流模式）", sThrough: "通过 {source}", sVd: "Apollo 虚拟显示器已启用",
    r_steam: "Steam 更新", stPostponed: "已推迟：{reason}", stUnsupported: "新版 Steam 无法与已安装的 Decky 配合使用", stUnknown: "Core 还无法判断新版 Steam 是否能与 Decky 配合使用", stCantCheck: "Core 无法检查与 Decky 的兼容性", stFailed: "上次尝试未通过检查，已被撤销", stPending: "等待中的版本：{version}",
  },
  ja: {
    title: "状態", allGood: "問題なし", attention: "要確認: {n}", checking: "確認中…", agentDown: "Core のサービスが応答しません。", dismiss: "お知らせを閉じる",
    r_backup: "サーバーのバックアップ", r_restore: "復元テスト", r_drive: "サーバーのドライブ", r_romm: "レトロライブラリ", r_restart: "Windows の再起動", r_night: "更新の夜", r_tv: "テレビ", r_pc: "PC の空き容量", r_core: "Core の更新",
    notConfigured: "Core > Gaming Mode でサーバーを設定してください", unreachable: "サーバーに接続できません", missing: "サーバーに状態ファイルがありません", unreadable: "状態ファイルを読めません", stale: "最後の連絡 {when}", unknown: "不明",
    bOk: "OK · {when}", bPartial: "一部失敗", bFailed: "失敗", bNever: "まだバックアップなし", lastSuccess: "最後の成功 {when}", failures: "{n} 回続けて OK でない", skipped: "スキップした ROM: {list}",
    rOk: "合格 {when}", rFailed: "失敗", rOverdue: "期限切れ（前回 {when}）", rNever: "未実行",
    dHealthy: "正常 · 空き {free}", dWarning: "警告", dUnhealthy: "故障しかけています",
    mUp: "動作中", mDown: "応答なし", pending: "保留中", notNeeded: "不要",
    nScheduled: "{time} に再起動", nWaiting: "更新が待機中", nNothing: "待機中のものなし",
    tOff: "テレビ操作はオフ", tNotPaired: "未ペアリング", tOk: "ペアリング済み・応答あり", tDown: "応答なし",
    pcOk: "空き {free}", pcLow: "空きは {free} のみ", cAvail: "Core {latest} を利用可能", cCurrent: "最新 · {current}",
    r_mic: "マイク", micMuted: "ミュート中", micLive: "オン", micNone: "マイクなし", micPartial: "一部ミュート中",
    micCalls: "通話用マイク：{name}", micAway: "通話用マイク未接続", micAwayDetail: "未接続です。通話には Windows の既定のマイクが使われます。", micActiveDetail: "接続済みで、通話に使われています。", micChangedDetail: "接続済み。Windows は通話に別のマイクを使っています。", micFailedDetail: "Windows が Core による既定の設定を許可しませんでした。",
    r_stream: "ストリーミング", sIdle: "待機中", sTo: "{device} にストリーミング中", sVia: "ストリーミング中 · {source}", sKept: "ストリーミングモード · 手動でオン", tHeld: "触れていません（ストリーミングモード）", sThrough: "{source} 経由", sVd: "Apollo の仮想ディスプレイが有効です",
    r_steam: "Steam の更新", stPostponed: "延期：{reason}", stUnsupported: "新しい Steam はインストール済みの Decky では動作しません", stUnknown: "新しい Steam が Decky で動くか Core にはまだわかりません", stCantCheck: "Core は Decky との互換性を確認できません", stFailed: "前回の試行はチェックに通らず、元に戻されました", stPending: "待機中のバージョン：{version}",
  },
  ko: {
    title: "상태", allGood: "모두 정상", attention: "확인 필요: {n}", checking: "확인 중…", agentDown: "Core 서비스가 응답하지 않습니다.", dismiss: "알림 닫기",
    r_backup: "서버 백업", r_restore: "복원 테스트", r_drive: "서버 드라이브", r_romm: "레트로 라이브러리", r_restart: "Windows 다시 시작", r_night: "업데이트의 밤", r_tv: "TV", r_pc: "PC 디스크 공간", r_core: "Core 업데이트",
    notConfigured: "Core > Gaming Mode에서 서버를 설정하세요", unreachable: "서버에 연결할 수 없음", missing: "서버에 상태 파일이 없음", unreadable: "상태 파일을 읽을 수 없음", stale: "마지막 소식 {when}", unknown: "알 수 없음",
    bOk: "정상 · {when}", bPartial: "일부 실패", bFailed: "실패", bNever: "아직 백업 없음", lastSuccess: "마지막 성공 {when}", failures: "{n}회 연속 정상 아님", skipped: "건너뛴 ROM: {list}",
    rOk: "통과 {when}", rFailed: "실패", rOverdue: "기한 지남(마지막 {when})", rNever: "아직 실행 안 함",
    dHealthy: "정상 · {free} 남음", dWarning: "경고", dUnhealthy: "고장 중",
    mUp: "실행 중", mDown: "응답 없음", pending: "대기 중", notNeeded: "필요 없음",
    nScheduled: "{time}에 다시 시작", nWaiting: "업데이트 대기 중", nNothing: "대기 중인 항목 없음",
    tOff: "TV 제어 꺼짐", tNotPaired: "페어링 안 됨", tOk: "페어링됨, 응답함", tDown: "응답 없음",
    pcOk: "{free} 남음", pcLow: "{free}만 남음", cAvail: "Core {latest} 사용 가능", cCurrent: "최신 · {current}",
    r_mic: "마이크", micMuted: "음소거됨", micLive: "켜짐", micNone: "마이크 없음", micPartial: "일부 음소거됨",
    micCalls: "통화용 마이크: {name}", micAway: "통화용 마이크 연결 안 됨", micAwayDetail: "연결되지 않았습니다. 통화에는 Windows 기본 마이크가 쓰입니다.", micActiveDetail: "연결되어 통화에 쓰이고 있습니다.", micChangedDetail: "연결됨. Windows가 통화에 다른 마이크를 쓰고 있습니다.", micFailedDetail: "Windows가 Core의 기본값 설정을 허용하지 않았습니다.",
    r_stream: "스트리밍", sIdle: "대기 중", sTo: "{device}(으)로 스트리밍 중", sVia: "스트리밍 중 · {source}", sKept: "스트리밍 모드 · 직접 켬", tHeld: "건드리지 않음 (스트리밍 모드)", sThrough: "{source} 통해", sVd: "Apollo 가상 디스플레이 사용 중",
    r_steam: "Steam 업데이트", stPostponed: "연기됨: {reason}", stUnsupported: "새 Steam은 설치된 Decky와 작동하지 않습니다", stUnknown: "Core는 새 Steam이 Decky와 작동하는지 아직 알 수 없습니다", stCantCheck: "Core가 Decky와의 호환성을 확인할 수 없습니다", stFailed: "마지막 시도가 확인을 통과하지 못해 취소되었습니다", stPending: "대기 중인 버전: {version}",
  },
  hi: {
    title: "हेल्थ", allGood: "सब ठीक है", attention: "ध्यान चाहिए: {n}", checking: "जाँच हो रही है…", agentDown: "Core की सेवा जवाब नहीं दे रही।", dismiss: "अलर्ट हटाएँ",
    r_backup: "सर्वर बैकअप", r_restore: "रीस्टोर जाँच", r_drive: "सर्वर ड्राइव", r_romm: "रेट्रो लाइब्रेरी", r_restart: "Windows रीस्टार्ट", r_night: "अपडेट की रात", r_tv: "टीवी", r_pc: "पीसी डिस्क स्पेस", r_core: "Core अपडेट",
    notConfigured: "Core > Gaming Mode में सर्वर सेट करें", unreachable: "सर्वर तक नहीं पहुँच सके", missing: "सर्वर पर स्टेटस फ़ाइल नहीं है", unreadable: "स्टेटस फ़ाइल पढ़ी नहीं जा सकी", stale: "आख़िरी खबर {when}", unknown: "अज्ञात",
    bOk: "ठीक · {when}", bPartial: "आंशिक रूप से विफल", bFailed: "विफल", bNever: "अभी कोई बैकअप नहीं", lastSuccess: "आख़िरी सफलता {when}", failures: "लगातार {n} बार ठीक नहीं", skipped: "छोड़े गए ROM: {list}",
    rOk: "पास {when}", rFailed: "विफल", rOverdue: "देर हो गई (पिछली {when})", rNever: "अभी नहीं चली",
    dHealthy: "स्वस्थ · {free} खाली", dWarning: "चेतावनी", dUnhealthy: "ख़राब हो रही है",
    mUp: "चल रहा है", mDown: "जवाब नहीं", pending: "बाकी है", notNeeded: "ज़रूरत नहीं",
    nScheduled: "{time} बजे रीस्टार्ट", nWaiting: "अपडेट इंतज़ार में", nNothing: "कुछ बाकी नहीं",
    tOff: "टीवी कंट्रोल बंद", tNotPaired: "पेयर नहीं है", tOk: "पेयर है, जवाब दे रहा है", tDown: "जवाब नहीं",
    pcOk: "{free} खाली", pcLow: "सिर्फ़ {free} खाली", cAvail: "Core {latest} उपलब्ध", cCurrent: "अप टू डेट · {current}",
    r_mic: "माइक्रोफ़ोन", micMuted: "म्यूट", micLive: "चालू", micNone: "कोई माइक्रोफ़ोन नहीं", micPartial: "आंशिक रूप से म्यूट",
    micCalls: "कॉल माइक: {name}", micAway: "कॉल माइक कनेक्ट नहीं", micAwayDetail: "कनेक्ट नहीं है। कॉल Windows का डिफ़ॉल्ट माइक्रोफ़ोन इस्तेमाल करती हैं।", micActiveDetail: "कनेक्ट है और कॉल के लिए इस्तेमाल हो रहा है।", micChangedDetail: "कनेक्ट है; Windows कॉल के लिए दूसरा माइक्रोफ़ोन इस्तेमाल कर रहा है।", micFailedDetail: "Windows ने Core को इसे डिफ़ॉल्ट बनाने नहीं दिया।",
    r_stream: "स्ट्रीमिंग", sIdle: "निष्क्रिय", sTo: "{device} पर स्ट्रीमिंग", sVia: "स्ट्रीमिंग · {source}", sKept: "स्ट्रीम मोड · आपने चालू रखा", tHeld: "नहीं छुआ गया (स्ट्रीम मोड)", sThrough: "{source} के ज़रिए", sVd: "Apollo का वर्चुअल डिस्प्ले चालू है",
    r_steam: "Steam अपडेट", stPostponed: "टाला गया: {reason}", stUnsupported: "नया Steam इंस्टॉल किए गए Decky के साथ काम नहीं करता", stUnknown: "Core अभी नहीं बता सकता कि नया Steam Decky के साथ काम करता है या नहीं", stCantCheck: "Core Decky के साथ संगतता नहीं जाँच पा रहा", stFailed: "पिछली कोशिश जाँच में पास नहीं हुई और वापस ले ली गई", stPending: "इंतज़ार में संस्करण: {version}",
  },
};

// Console guards (CONSOLE-GUARDS.md): the rows that keep the PC a console, merged into each language below.
const consoleCopy: Record<string, Copy> = {
  en: {
    r_display: "Display", r_sound: "Sound output", r_controllers: "Controllers", r_steamSign: "Steam sign-in", r_autoSign: "Automatic sign-in", r_bitlocker: "BitLocker",
    r_prompts: "Windows setup screens", r_updPolicy: "Update policy", r_launchUpd: "Launcher updates", r_launchFocus: "Launcher pop-ups", r_wake: "After waking",
    dpNormal: "Normal · {mode}", dpChanged: "Changed: {what}", dpNotSaved: "Not saved yet", dpMissing: "TV not connected", dpSaved: "Normal: {mode}", dpNow: "Now: {mode}",
    dpResolution: "resolution", dpRefresh: "refresh rate", dpHdr: "HDR", dpPrimary: "main display", dpVrr: "variable refresh",
    dpVrrNote: "G-Sync and FreeSync can't be read from Windows; only Windows' variable refresh switch is compared.",
    soNormal: "{name}", soChanged: "Now: {name}", soNotSaved: "Not saved yet", soMissing: "{name} not connected", soStream: "Left to Stream mode", soSaved: "Normal: {name}",
    coSeen: "{n} connected", coNone: "None connected", coMissing: "Expected, not seen: {n}",
    siSigned: "Signed in · {name}", siOffline: "Offline mode · {name}", siOut: "Not signed in", siOutDetail: "A sign-in or Steam Guard screen is probably on the TV: sign in there with the controller.",
    siNoRemember: "Signed in; the next start will ask for the password", siNoRememberDetail: "Sign out and back in with Remember me ticked.", siNotRunning: "Steam not running",
    asOn: "On · {user}", asOff: "Off: Windows will ask for the password", asExpires: "Ends after {n} more sign-ins", asHello: "Blocked by Windows Hello-only sign-in",
    asGuide: "Set it up again on the desktop: Core > Gaming Mode > Stays a console.", asPlain: "Windows keeps this password in plain text; Sysinternals Autologon keeps it encrypted.",
    blOff: "Off", blOn: "On · recovery key protector", blEncrypting: "Encrypting · recovery key protector", blUnchecked: "On · check it on the desktop", blNoKey: "On · no recovery key",
    blFw: "Firmware update waiting", blFwNoGuard: "Firmware update waiting: may ask for the key", blSuspended: "Suspended", blSuspendedUpd: "Suspended for one restart", blWaiting: "Waiting for activation",
    blConfirm: "Confirm the key backup at {url}", blBackup: "Windows logged a backup {when}", blCheckDesktop: "Check it on the desktop: Core > Gaming Mode > Stays a console.",
    blGuardHint: "Turn on BitLocker protection on the desktop so Core can suspend it for one restart.", blNoKeyDetail: "Add a recovery key on the desktop, then back it up to your Microsoft account.",
    blSuspendedDetail: "Resume it on the desktop: Control Panel > BitLocker > Resume protection.",
    prOff: "Off", prOn: "On", prDetail: "Undo it any time from Core > Gaming Mode > Quiet Windows.",
    upApplied: "Drivers held · feature updates stay on {version}", upHome: "Drivers held · Home can't hold feature updates", upNot: "Not applied",
    upNotDetail: "Apply it on the desktop: Core > Gaming Mode > Quiet Windows.", upHomeDetail: "Windows Home ignores the feature-update pin.",
    luNone: "Nothing waiting", luPending: "Waiting: {list}", luDetail: "These may ask for administrator rights: let them finish on the desktop.",
    lfOn: "Watching · {n} today", lfOff: "Off", lfLast: "Last pushed back: {name}",
    wkNone: "No wake checked yet", wkOk: "OK · {when}", wkFixed: "Fixed by Core · {when}", wkProblem: "Needs a look · {when}", wkNet: "Network cable unplugged", wkOff: "Off",
    wkFocus: "Big Picture was brought back to the front.", wkInput: "The TV input switch was sent again.", wkNoBp: "Big Picture was not visible.", wkTvNo: "The TV was not on Core's input.",
    wkTemps: "Temperatures: not shown (Windows has no driver-free reading).", wkAdapter: "Adapter: {name}",
    aDisplayRestore: "Restore display settings", aDisplaySave: "Save current display as normal", aSoundRestore: "Switch sound back", aSoundSave: "Save current sound output as normal",
    aControllersExpect: "Mark these controllers as expected", aPromptsOff: "Turn off setup screens", aBitlockerSuspend: "Suspend BitLocker for one restart", aWakeNow: "Run the wake check now",
    aDone: "Done", aFailed: "That didn't work", aNotWhilePlaying: "Not while a game runs",
  },
  it: {
    r_display: "Schermo", r_sound: "Uscita audio", r_controllers: "Controller", r_steamSign: "Accesso a Steam", r_autoSign: "Accesso automatico", r_bitlocker: "BitLocker",
    r_prompts: "Schermate di configurazione", r_updPolicy: "Criteri di aggiornamento", r_launchUpd: "Aggiornamenti dei launcher", r_launchFocus: "Finestre dei launcher", r_wake: "Dopo il risveglio",
    dpNormal: "Normale · {mode}", dpChanged: "Cambiato: {what}", dpNotSaved: "Non ancora salvato", dpMissing: "TV non collegata", dpSaved: "Normale: {mode}", dpNow: "Ora: {mode}",
    dpResolution: "risoluzione", dpRefresh: "frequenza", dpHdr: "HDR", dpPrimary: "schermo principale", dpVrr: "frequenza variabile",
    dpVrrNote: "G-Sync e FreeSync non si leggono da Windows; si confronta solo l'interruttore della frequenza variabile di Windows.",
    soNormal: "{name}", soChanged: "Ora: {name}", soNotSaved: "Non ancora salvata", soMissing: "{name} non collegato", soStream: "Lasciata alla modalità streaming", soSaved: "Normale: {name}",
    coSeen: "{n} collegati", coNone: "Nessuno collegato", coMissing: "Attesi, non visti: {n}",
    siSigned: "Connesso · {name}", siOffline: "Modalità offline · {name}", siOut: "Non connesso", siOutDetail: "Sulla TV c'è probabilmente l'accesso o Steam Guard: accedi lì con il controller.",
    siNoRemember: "Connesso; al prossimo avvio chiederà la password", siNoRememberDetail: "Esci e rientra con Ricordami selezionato.", siNotRunning: "Steam non è avviato",
    asOn: "Attivo · {user}", asOff: "Spento: Windows chiederà la password", asExpires: "Finisce tra {n} accessi", asHello: "Bloccato dall'accesso solo con Windows Hello",
    asGuide: "Configuralo di nuovo dal desktop: Core > Gaming Mode > Resta una console.", asPlain: "Windows conserva questa password in chiaro; Autologon di Sysinternals la conserva cifrata.",
    blOff: "Spento", blOn: "Attivo · chiave di ripristino presente", blEncrypting: "Crittografia in corso · chiave di ripristino presente", blUnchecked: "Attivo · controllalo dal desktop", blNoKey: "Attivo · nessuna chiave di ripristino",
    blFw: "Aggiornamento del firmware in attesa", blFwNoGuard: "Firmware in attesa: potrebbe chiedere la chiave", blSuspended: "Sospeso", blSuspendedUpd: "Sospeso per un riavvio", blWaiting: "In attesa di attivazione",
    blConfirm: "Conferma il backup della chiave su {url}", blBackup: "Windows ha registrato un backup {when}", blCheckDesktop: "Controllalo dal desktop: Core > Gaming Mode > Resta una console.",
    blGuardHint: "Attiva la protezione BitLocker dal desktop così Core può sospenderlo per un riavvio.", blNoKeyDetail: "Aggiungi una chiave di ripristino dal desktop e salvala nel tuo account Microsoft.",
    blSuspendedDetail: "Riattivalo dal desktop: Pannello di controllo > BitLocker > Riprendi la protezione.",
    prOff: "Spente", prOn: "Attive", prDetail: "Puoi annullare quando vuoi da Core > Gaming Mode > Windows tranquillo.",
    upApplied: "Driver bloccati · funzionalità ferme alla {version}", upHome: "Driver bloccati · Home non può fermare le funzionalità", upNot: "Non applicati",
    upNotDetail: "Applicali dal desktop: Core > Gaming Mode > Windows tranquillo.", upHomeDetail: "Windows Home ignora il blocco della versione.",
    luNone: "Niente in attesa", luPending: "In attesa: {list}", luDetail: "Potrebbero chiedere i permessi di amministratore: lasciali finire sul desktop.",
    lfOn: "Attivo · {n} oggi", lfOff: "Spento", lfLast: "Ultima rimandata dietro: {name}",
    wkNone: "Nessun risveglio controllato", wkOk: "OK · {when}", wkFixed: "Sistemato da Core · {when}", wkProblem: "Da controllare · {when}", wkNet: "Cavo di rete scollegato", wkOff: "Spento",
    wkFocus: "La Big Picture è stata riportata in primo piano.", wkInput: "Il cambio di ingresso della TV è stato ripetuto.", wkNoBp: "La Big Picture non era visibile.", wkTvNo: "La TV non era sull'ingresso di Core.",
    wkTemps: "Temperature: non mostrate (Windows non le legge senza driver).", wkAdapter: "Scheda: {name}",
    aDisplayRestore: "Ripristina le impostazioni dello schermo", aDisplaySave: "Salva lo schermo attuale come normale", aSoundRestore: "Riporta indietro l'audio", aSoundSave: "Salva l'uscita audio attuale come normale",
    aControllersExpect: "Segna questi controller come attesi", aPromptsOff: "Spegni le schermate di configurazione", aBitlockerSuspend: "Sospendi BitLocker per un riavvio", aWakeNow: "Controlla ora il risveglio",
    aDone: "Fatto", aFailed: "Non ha funzionato", aNotWhilePlaying: "Non durante un gioco",
  },
  es: {
    r_display: "Pantalla", r_sound: "Salida de sonido", r_controllers: "Mandos", r_steamSign: "Sesión de Steam", r_autoSign: "Inicio de sesión automático", r_bitlocker: "BitLocker",
    r_prompts: "Pantallas de configuración", r_updPolicy: "Directiva de actualizaciones", r_launchUpd: "Actualizaciones de launchers", r_launchFocus: "Ventanas de launchers", r_wake: "Al despertar",
    dpNormal: "Normal · {mode}", dpChanged: "Cambiado: {what}", dpNotSaved: "Aún sin guardar", dpMissing: "TV no conectada", dpSaved: "Normal: {mode}", dpNow: "Ahora: {mode}",
    dpResolution: "resolución", dpRefresh: "frecuencia", dpHdr: "HDR", dpPrimary: "pantalla principal", dpVrr: "frecuencia variable",
    dpVrrNote: "G-Sync y FreeSync no se pueden leer desde Windows; solo se compara el interruptor de frecuencia variable de Windows.",
    soNormal: "{name}", soChanged: "Ahora: {name}", soNotSaved: "Aún sin guardar", soMissing: "{name} no conectado", soStream: "En manos del modo streaming", soSaved: "Normal: {name}",
    coSeen: "{n} conectados", coNone: "Ninguno conectado", coMissing: "Esperados, no vistos: {n}",
    siSigned: "Sesión iniciada · {name}", siOffline: "Modo sin conexión · {name}", siOut: "Sin sesión", siOutDetail: "Probablemente hay una pantalla de inicio de sesión o Steam Guard en la TV: inicia sesión allí con el mando.",
    siNoRemember: "Sesión iniciada; el próximo arranque pedirá la contraseña", siNoRememberDetail: "Cierra sesión y vuelve a entrar con Recordarme marcado.", siNotRunning: "Steam no está abierto",
    asOn: "Activado · {user}", asOff: "Desactivado: Windows pedirá la contraseña", asExpires: "Termina tras {n} inicios más", asHello: "Bloqueado por el inicio solo con Windows Hello",
    asGuide: "Vuelve a configurarlo en el escritorio: Core > Gaming Mode > Sigue siendo una consola.", asPlain: "Windows guarda esta contraseña en texto plano; Autologon de Sysinternals la guarda cifrada.",
    blOff: "Desactivado", blOn: "Activado · con clave de recuperación", blEncrypting: "Cifrando · con clave de recuperación", blUnchecked: "Activado · compruébalo en el escritorio", blNoKey: "Activado · sin clave de recuperación",
    blFw: "Actualización de firmware pendiente", blFwNoGuard: "Firmware pendiente: puede pedir la clave", blSuspended: "Suspendido", blSuspendedUpd: "Suspendido durante un reinicio", blWaiting: "Esperando activación",
    blConfirm: "Confirma la copia de la clave en {url}", blBackup: "Windows registró una copia {when}", blCheckDesktop: "Compruébalo en el escritorio: Core > Gaming Mode > Sigue siendo una consola.",
    blGuardHint: "Activa la protección de BitLocker en el escritorio para que Core pueda suspenderlo durante un reinicio.", blNoKeyDetail: "Añade una clave de recuperación en el escritorio y guárdala en tu cuenta Microsoft.",
    blSuspendedDetail: "Reanúdalo en el escritorio: Panel de control > BitLocker > Reanudar protección.",
    prOff: "Desactivadas", prOn: "Activadas", prDetail: "Puedes deshacerlo cuando quieras en Core > Gaming Mode > Windows tranquilo.",
    upApplied: "Controladores retenidos · características en {version}", upHome: "Controladores retenidos · Home no puede retener características", upNot: "No aplicada",
    upNotDetail: "Aplícala en el escritorio: Core > Gaming Mode > Windows tranquilo.", upHomeDetail: "Windows Home ignora la fijación de versión.",
    luNone: "Nada pendiente", luPending: "Pendiente: {list}", luDetail: "Pueden pedir permisos de administrador: deja que terminen en el escritorio.",
    lfOn: "Vigilando · {n} hoy", lfOff: "Desactivado", lfLast: "Última enviada detrás: {name}",
    wkNone: "Ningún despertar comprobado", wkOk: "OK · {when}", wkFixed: "Arreglado por Core · {when}", wkProblem: "Revisar · {when}", wkNet: "Cable de red desconectado", wkOff: "Desactivado",
    wkFocus: "Big Picture volvió al frente.", wkInput: "Se repitió el cambio de entrada de la TV.", wkNoBp: "Big Picture no estaba visible.", wkTvNo: "La TV no estaba en la entrada de Core.",
    wkTemps: "Temperaturas: no se muestran (Windows no las lee sin controladores).", wkAdapter: "Adaptador: {name}",
    aDisplayRestore: "Restaurar la configuración de pantalla", aDisplaySave: "Guardar la pantalla actual como normal", aSoundRestore: "Volver al sonido anterior", aSoundSave: "Guardar la salida de sonido actual como normal",
    aControllersExpect: "Marcar estos mandos como esperados", aPromptsOff: "Desactivar las pantallas de configuración", aBitlockerSuspend: "Suspender BitLocker durante un reinicio", aWakeNow: "Comprobar el despertar ahora",
    aDone: "Hecho", aFailed: "No funcionó", aNotWhilePlaying: "No durante una partida",
  },
  fr: {
    r_display: "Affichage", r_sound: "Sortie audio", r_controllers: "Manettes", r_steamSign: "Connexion Steam", r_autoSign: "Connexion automatique", r_bitlocker: "BitLocker",
    r_prompts: "Écrans de configuration", r_updPolicy: "Stratégie de mise à jour", r_launchUpd: "Mises à jour des launchers", r_launchFocus: "Fenêtres des launchers", r_wake: "Au réveil",
    dpNormal: "Normal · {mode}", dpChanged: "Modifié : {what}", dpNotSaved: "Pas encore enregistré", dpMissing: "TV non connectée", dpSaved: "Normal : {mode}", dpNow: "Actuel : {mode}",
    dpResolution: "résolution", dpRefresh: "fréquence", dpHdr: "HDR", dpPrimary: "écran principal", dpVrr: "fréquence variable",
    dpVrrNote: "G-Sync et FreeSync ne sont pas lisibles depuis Windows ; seul l'interrupteur de fréquence variable de Windows est comparé.",
    soNormal: "{name}", soChanged: "Actuel : {name}", soNotSaved: "Pas encore enregistrée", soMissing: "{name} non connecté", soStream: "Laissée au mode streaming", soSaved: "Normal : {name}",
    coSeen: "{n} connectées", coNone: "Aucune connectée", coMissing: "Attendues, non vues : {n}",
    siSigned: "Connecté · {name}", siOffline: "Mode hors ligne · {name}", siOut: "Non connecté", siOutDetail: "Un écran de connexion ou Steam Guard est sans doute sur la TV : connectez-vous là avec la manette.",
    siNoRemember: "Connecté ; le prochain démarrage demandera le mot de passe", siNoRememberDetail: "Déconnectez-vous puis reconnectez-vous en cochant Se souvenir de moi.", siNotRunning: "Steam n'est pas lancé",
    asOn: "Active · {user}", asOff: "Désactivée : Windows demandera le mot de passe", asExpires: "S'arrête après {n} connexions", asHello: "Bloquée par la connexion Windows Hello uniquement",
    asGuide: "Reconfigurez-la depuis le bureau : Core > Gaming Mode > Reste une console.", asPlain: "Windows garde ce mot de passe en clair ; Autologon de Sysinternals le garde chiffré.",
    blOff: "Désactivé", blOn: "Actif · clé de récupération présente", blEncrypting: "Chiffrement en cours · clé de récupération présente", blUnchecked: "Actif · vérifiez-le depuis le bureau", blNoKey: "Actif · aucune clé de récupération",
    blFw: "Mise à jour du firmware en attente", blFwNoGuard: "Firmware en attente : la clé pourrait être demandée", blSuspended: "Suspendu", blSuspendedUpd: "Suspendu pour un redémarrage", blWaiting: "En attente d'activation",
    blConfirm: "Vérifiez la sauvegarde de la clé sur {url}", blBackup: "Windows a noté une sauvegarde {when}", blCheckDesktop: "Vérifiez-le depuis le bureau : Core > Gaming Mode > Reste une console.",
    blGuardHint: "Activez la protection BitLocker depuis le bureau pour que Core puisse le suspendre pour un redémarrage.", blNoKeyDetail: "Ajoutez une clé de récupération depuis le bureau, puis sauvegardez-la dans votre compte Microsoft.",
    blSuspendedDetail: "Reprenez-le depuis le bureau : Panneau de configuration > BitLocker > Reprendre la protection.",
    prOff: "Désactivés", prOn: "Actifs", prDetail: "Annulable à tout moment dans Core > Gaming Mode > Windows tranquille.",
    upApplied: "Pilotes bloqués · fonctionnalités en {version}", upHome: "Pilotes bloqués · Famille ne peut pas bloquer les fonctionnalités", upNot: "Non appliquée",
    upNotDetail: "Appliquez-la depuis le bureau : Core > Gaming Mode > Windows tranquille.", upHomeDetail: "Windows Famille ignore le blocage de version.",
    luNone: "Rien en attente", luPending: "En attente : {list}", luDetail: "Elles peuvent demander les droits d'administrateur : laissez-les finir sur le bureau.",
    lfOn: "Surveillance · {n} aujourd'hui", lfOff: "Désactivé", lfLast: "Dernière renvoyée derrière : {name}",
    wkNone: "Aucun réveil vérifié", wkOk: "OK · {when}", wkFixed: "Corrigé par Core · {when}", wkProblem: "À vérifier · {when}", wkNet: "Câble réseau débranché", wkOff: "Désactivé",
    wkFocus: "Big Picture a été ramené au premier plan.", wkInput: "Le changement d'entrée de la TV a été renvoyé.", wkNoBp: "Big Picture n'était pas visible.", wkTvNo: "La TV n'était pas sur l'entrée de Core.",
    wkTemps: "Températures : non affichées (Windows ne les lit pas sans pilote).", wkAdapter: "Carte : {name}",
    aDisplayRestore: "Restaurer les réglages d'affichage", aDisplaySave: "Enregistrer l'affichage actuel comme normal", aSoundRestore: "Revenir à la sortie audio", aSoundSave: "Enregistrer la sortie audio actuelle comme normale",
    aControllersExpect: "Marquer ces manettes comme attendues", aPromptsOff: "Désactiver les écrans de configuration", aBitlockerSuspend: "Suspendre BitLocker pour un redémarrage", aWakeNow: "Vérifier le réveil maintenant",
    aDone: "Fait", aFailed: "Cela n'a pas marché", aNotWhilePlaying: "Pas pendant une partie",
  },
  de: {
    r_display: "Anzeige", r_sound: "Tonausgabe", r_controllers: "Controller", r_steamSign: "Steam-Anmeldung", r_autoSign: "Automatische Anmeldung", r_bitlocker: "BitLocker",
    r_prompts: "Windows-Einrichtungsseiten", r_updPolicy: "Update-Richtlinie", r_launchUpd: "Launcher-Updates", r_launchFocus: "Launcher-Fenster", r_wake: "Nach dem Aufwachen",
    dpNormal: "Normal · {mode}", dpChanged: "Geändert: {what}", dpNotSaved: "Noch nicht gespeichert", dpMissing: "TV nicht verbunden", dpSaved: "Normal: {mode}", dpNow: "Jetzt: {mode}",
    dpResolution: "Auflösung", dpRefresh: "Bildwiederholrate", dpHdr: "HDR", dpPrimary: "Hauptanzeige", dpVrr: "variable Bildwiederholrate",
    dpVrrNote: "G-Sync und FreeSync sind unter Windows nicht lesbar; verglichen wird nur der Windows-Schalter für variable Bildwiederholrate.",
    soNormal: "{name}", soChanged: "Jetzt: {name}", soNotSaved: "Noch nicht gespeichert", soMissing: "{name} nicht verbunden", soStream: "Dem Streaming-Modus überlassen", soSaved: "Normal: {name}",
    coSeen: "{n} verbunden", coNone: "Keiner verbunden", coMissing: "Erwartet, nicht gesehen: {n}",
    siSigned: "Angemeldet · {name}", siOffline: "Offlinemodus · {name}", siOut: "Nicht angemeldet", siOutDetail: "Auf dem Fernseher ist wohl eine Anmeldung oder Steam Guard zu sehen: melde dich dort mit dem Controller an.",
    siNoRemember: "Angemeldet; der nächste Start fragt nach dem Passwort", siNoRememberDetail: "Ab- und wieder anmelden, dabei Angemeldet bleiben ankreuzen.", siNotRunning: "Steam läuft nicht",
    asOn: "An · {user}", asOff: "Aus: Windows fragt nach dem Passwort", asExpires: "Endet nach {n} weiteren Anmeldungen", asHello: "Blockiert durch Anmeldung nur mit Windows Hello",
    asGuide: "Am Desktop neu einrichten: Core > Gaming Mode > Bleibt eine Konsole.", asPlain: "Windows speichert dieses Passwort im Klartext; Sysinternals Autologon speichert es verschlüsselt.",
    blOff: "Aus", blOn: "An · Wiederherstellungsschlüssel vorhanden", blEncrypting: "Verschlüsselt gerade · Wiederherstellungsschlüssel vorhanden", blUnchecked: "An · am Desktop prüfen", blNoKey: "An · kein Wiederherstellungsschlüssel",
    blFw: "Firmware-Update wartet", blFwNoGuard: "Firmware wartet: fragt evtl. nach dem Schlüssel", blSuspended: "Ausgesetzt", blSuspendedUpd: "Für einen Neustart ausgesetzt", blWaiting: "Wartet auf Aktivierung",
    blConfirm: "Prüfe die Schlüsselsicherung unter {url}", blBackup: "Windows hat {when} eine Sicherung vermerkt", blCheckDesktop: "Am Desktop prüfen: Core > Gaming Mode > Bleibt eine Konsole.",
    blGuardHint: "Schalte am Desktop den BitLocker-Schutz ein, damit Core BitLocker für einen Neustart aussetzen kann.", blNoKeyDetail: "Füge am Desktop einen Wiederherstellungsschlüssel hinzu und sichere ihn in deinem Microsoft-Konto.",
    blSuspendedDetail: "Am Desktop fortsetzen: Systemsteuerung > BitLocker > Schutz fortsetzen.",
    prOff: "Aus", prOn: "An", prDetail: "Jederzeit rückgängig unter Core > Gaming Mode > Ruhiges Windows.",
    upApplied: "Treiber gesperrt · Funktionsupdates bleiben bei {version}", upHome: "Treiber gesperrt · Home kann Funktionsupdates nicht halten", upNot: "Nicht angewendet",
    upNotDetail: "Am Desktop anwenden: Core > Gaming Mode > Ruhiges Windows.", upHomeDetail: "Windows Home ignoriert die Versionsfixierung.",
    luNone: "Nichts wartet", luPending: "Wartet: {list}", luDetail: "Diese fragen evtl. nach Administratorrechten: lass sie am Desktop fertig werden.",
    lfOn: "Wacht · {n} heute", lfOff: "Aus", lfLast: "Zuletzt nach hinten geschoben: {name}",
    wkNone: "Noch kein Aufwachen geprüft", wkOk: "OK · {when}", wkFixed: "Von Core behoben · {when}", wkProblem: "Bitte prüfen · {when}", wkNet: "Netzwerkkabel getrennt", wkOff: "Aus",
    wkFocus: "Big Picture wurde wieder nach vorn geholt.", wkInput: "Der Eingangswechsel des Fernsehers wurde erneut gesendet.", wkNoBp: "Big Picture war nicht sichtbar.", wkTvNo: "Der Fernseher war nicht auf dem Eingang von Core.",
    wkTemps: "Temperaturen: nicht angezeigt (Windows liest sie nicht ohne Treiber).", wkAdapter: "Adapter: {name}",
    aDisplayRestore: "Anzeigeeinstellungen wiederherstellen", aDisplaySave: "Aktuelle Anzeige als normal speichern", aSoundRestore: "Ton zurückwechseln", aSoundSave: "Aktuelle Tonausgabe als normal speichern",
    aControllersExpect: "Diese Controller als erwartet markieren", aPromptsOff: "Einrichtungsseiten ausschalten", aBitlockerSuspend: "BitLocker für einen Neustart aussetzen", aWakeNow: "Aufwach-Prüfung jetzt ausführen",
    aDone: "Erledigt", aFailed: "Hat nicht geklappt", aNotWhilePlaying: "Nicht während eines Spiels",
  },
  pt: {
    r_display: "Tela", r_sound: "Saída de som", r_controllers: "Controles", r_steamSign: "Login no Steam", r_autoSign: "Login automático", r_bitlocker: "BitLocker",
    r_prompts: "Telas de configuração", r_updPolicy: "Política de atualizações", r_launchUpd: "Atualizações de launchers", r_launchFocus: "Janelas de launchers", r_wake: "Ao despertar",
    dpNormal: "Normal · {mode}", dpChanged: "Alterada: {what}", dpNotSaved: "Ainda não salva", dpMissing: "TV não conectada", dpSaved: "Normal: {mode}", dpNow: "Agora: {mode}",
    dpResolution: "resolução", dpRefresh: "taxa de atualização", dpHdr: "HDR", dpPrimary: "tela principal", dpVrr: "taxa variável",
    dpVrrNote: "G-Sync e FreeSync não podem ser lidos pelo Windows; só o botão de taxa variável do Windows é comparado.",
    soNormal: "{name}", soChanged: "Agora: {name}", soNotSaved: "Ainda não salva", soMissing: "{name} não conectado", soStream: "Deixada ao modo streaming", soSaved: "Normal: {name}",
    coSeen: "{n} conectados", coNone: "Nenhum conectado", coMissing: "Esperados, não vistos: {n}",
    siSigned: "Conectado · {name}", siOffline: "Modo offline · {name}", siOut: "Não conectado", siOutDetail: "Provavelmente há uma tela de login ou do Steam Guard na TV: entre lá com o controle.",
    siNoRemember: "Conectado; a próxima inicialização pedirá a senha", siNoRememberDetail: "Saia e entre de novo com Lembrar de mim marcado.", siNotRunning: "Steam não está aberto",
    asOn: "Ativo · {user}", asOff: "Desativado: o Windows pedirá a senha", asExpires: "Termina após mais {n} logins", asHello: "Bloqueado pela entrada somente com Windows Hello",
    asGuide: "Configure de novo na área de trabalho: Core > Gaming Mode > Continua sendo um console.", asPlain: "O Windows guarda esta senha em texto simples; o Autologon do Sysinternals a guarda criptografada.",
    blOff: "Desativado", blOn: "Ativo · com chave de recuperação", blEncrypting: "Criptografando · com chave de recuperação", blUnchecked: "Ativo · verifique na área de trabalho", blNoKey: "Ativo · sem chave de recuperação",
    blFw: "Atualização de firmware aguardando", blFwNoGuard: "Firmware aguardando: pode pedir a chave", blSuspended: "Suspenso", blSuspendedUpd: "Suspenso por um reinício", blWaiting: "Aguardando ativação",
    blConfirm: "Confirme o backup da chave em {url}", blBackup: "O Windows registrou um backup {when}", blCheckDesktop: "Verifique na área de trabalho: Core > Gaming Mode > Continua sendo um console.",
    blGuardHint: "Ative a proteção do BitLocker na área de trabalho para o Core poder suspendê-lo por um reinício.", blNoKeyDetail: "Adicione uma chave de recuperação na área de trabalho e salve-a na sua conta Microsoft.",
    blSuspendedDetail: "Retome na área de trabalho: Painel de Controle > BitLocker > Retomar proteção.",
    prOff: "Desativadas", prOn: "Ativas", prDetail: "Desfaça quando quiser em Core > Gaming Mode > Windows tranquilo.",
    upApplied: "Drivers retidos · recursos ficam na {version}", upHome: "Drivers retidos · o Home não retém recursos", upNot: "Não aplicada",
    upNotDetail: "Aplique na área de trabalho: Core > Gaming Mode > Windows tranquilo.", upHomeDetail: "O Windows Home ignora a fixação de versão.",
    luNone: "Nada aguardando", luPending: "Aguardando: {list}", luDetail: "Podem pedir permissão de administrador: deixe terminar na área de trabalho.",
    lfOn: "Vigiando · {n} hoje", lfOff: "Desativado", lfLast: "Última mandada para trás: {name}",
    wkNone: "Nenhum despertar verificado", wkOk: "OK · {when}", wkFixed: "Corrigido pelo Core · {when}", wkProblem: "Verificar · {when}", wkNet: "Cabo de rede desconectado", wkOff: "Desativado",
    wkFocus: "O Big Picture voltou para a frente.", wkInput: "A troca de entrada da TV foi enviada de novo.", wkNoBp: "O Big Picture não estava visível.", wkTvNo: "A TV não estava na entrada do Core.",
    wkTemps: "Temperaturas: não mostradas (o Windows não as lê sem driver).", wkAdapter: "Adaptador: {name}",
    aDisplayRestore: "Restaurar as configurações de tela", aDisplaySave: "Salvar a tela atual como normal", aSoundRestore: "Voltar o som", aSoundSave: "Salvar a saída de som atual como normal",
    aControllersExpect: "Marcar estes controles como esperados", aPromptsOff: "Desativar as telas de configuração", aBitlockerSuspend: "Suspender o BitLocker por um reinício", aWakeNow: "Verificar o despertar agora",
    aDone: "Feito", aFailed: "Não funcionou", aNotWhilePlaying: "Não durante um jogo",
  },
  uk: {
    r_display: "Екран", r_sound: "Виведення звуку", r_controllers: "Контролери", r_steamSign: "Вхід у Steam", r_autoSign: "Автоматичний вхід", r_bitlocker: "BitLocker",
    r_prompts: "Екрани налаштування Windows", r_updPolicy: "Політика оновлень", r_launchUpd: "Оновлення лаунчерів", r_launchFocus: "Вікна лаунчерів", r_wake: "Після пробудження",
    dpNormal: "Звичайно · {mode}", dpChanged: "Змінено: {what}", dpNotSaved: "Ще не збережено", dpMissing: "Телевізор не підключено", dpSaved: "Звичайно: {mode}", dpNow: "Зараз: {mode}",
    dpResolution: "роздільна здатність", dpRefresh: "частота оновлення", dpHdr: "HDR", dpPrimary: "основний екран", dpVrr: "змінна частота",
    dpVrrNote: "G-Sync і FreeSync не читаються з Windows; порівнюється лише перемикач змінної частоти Windows.",
    soNormal: "{name}", soChanged: "Зараз: {name}", soNotSaved: "Ще не збережено", soMissing: "{name} не підключено", soStream: "Залишено режиму трансляції", soSaved: "Звичайно: {name}",
    coSeen: "Підключено: {n}", coNone: "Немає підключених", coMissing: "Очікувані, не видно: {n}",
    siSigned: "Вхід виконано · {name}", siOffline: "Офлайн-режим · {name}", siOut: "Вхід не виконано", siOutDetail: "На телевізорі, мабуть, екран входу або Steam Guard: увійдіть там контролером.",
    siNoRemember: "Вхід виконано; наступний запуск попросить пароль", siNoRememberDetail: "Вийдіть і увійдіть знову з позначкою Запам'ятати мене.", siNotRunning: "Steam не запущено",
    asOn: "Увімкнено · {user}", asOff: "Вимкнено: Windows попросить пароль", asExpires: "Закінчиться через {n} входів", asHello: "Заблоковано входом лише через Windows Hello",
    asGuide: "Налаштуйте знову на робочому столі: Core > Gaming Mode > Лишається консоллю.", asPlain: "Windows зберігає цей пароль відкритим текстом; Autologon від Sysinternals зберігає його зашифрованим.",
    blOff: "Вимкнено", blOn: "Увімкнено · є ключ відновлення", blEncrypting: "Шифрування · є ключ відновлення", blUnchecked: "Увімкнено · перевірте на робочому столі", blNoKey: "Увімкнено · немає ключа відновлення",
    blFw: "Оновлення прошивки чекає", blFwNoGuard: "Прошивка чекає: може знадобитися ключ", blSuspended: "Призупинено", blSuspendedUpd: "Призупинено на один перезапуск", blWaiting: "Чекає активації",
    blConfirm: "Перевірте резервну копію ключа на {url}", blBackup: "Windows записала резервну копію {when}", blCheckDesktop: "Перевірте на робочому столі: Core > Gaming Mode > Лишається консоллю.",
    blGuardHint: "Увімкніть захист BitLocker на робочому столі, щоб Core міг призупинити його на один перезапуск.", blNoKeyDetail: "Додайте ключ відновлення на робочому столі й збережіть його в обліковому записі Microsoft.",
    blSuspendedDetail: "Відновіть на робочому столі: Панель керування > BitLocker > Відновити захист.",
    prOff: "Вимкнено", prOn: "Увімкнено", prDetail: "Скасувати можна будь-коли в Core > Gaming Mode > Тихий Windows.",
    upApplied: "Драйвери затримано · функції лишаються на {version}", upHome: "Драйвери затримано · Home не може затримати функції", upNot: "Не застосовано",
    upNotDetail: "Застосуйте на робочому столі: Core > Gaming Mode > Тихий Windows.", upHomeDetail: "Windows Home ігнорує фіксацію версії.",
    luNone: "Нічого не чекає", luPending: "Чекають: {list}", luDetail: "Вони можуть попросити права адміністратора: дайте їм завершитися на робочому столі.",
    lfOn: "Стежить · {n} сьогодні", lfOff: "Вимкнено", lfLast: "Останнє відсунуте: {name}",
    wkNone: "Пробудження ще не перевірялося", wkOk: "OK · {when}", wkFixed: "Виправлено Core · {when}", wkProblem: "Варто глянути · {when}", wkNet: "Мережевий кабель від'єднано", wkOff: "Вимкнено",
    wkFocus: "Big Picture повернуто наперед.", wkInput: "Перемикання входу телевізора надіслано знову.", wkNoBp: "Big Picture не було видно.", wkTvNo: "Телевізор був не на вході Core.",
    wkTemps: "Температури: не показано (Windows не читає їх без драйвера).", wkAdapter: "Адаптер: {name}",
    aDisplayRestore: "Відновити налаштування екрана", aDisplaySave: "Зберегти поточний екран як звичайний", aSoundRestore: "Повернути звук", aSoundSave: "Зберегти поточне виведення звуку як звичайне",
    aControllersExpect: "Позначити ці контролери як очікувані", aPromptsOff: "Вимкнути екрани налаштування", aBitlockerSuspend: "Призупинити BitLocker на один перезапуск", aWakeNow: "Перевірити пробудження зараз",
    aDone: "Готово", aFailed: "Не вдалося", aNotWhilePlaying: "Не під час гри",
  },
  ru: {
    r_display: "Экран", r_sound: "Вывод звука", r_controllers: "Контроллеры", r_steamSign: "Вход в Steam", r_autoSign: "Автоматический вход", r_bitlocker: "BitLocker",
    r_prompts: "Экраны настройки Windows", r_updPolicy: "Политика обновлений", r_launchUpd: "Обновления лаунчеров", r_launchFocus: "Окна лаунчеров", r_wake: "После пробуждения",
    dpNormal: "Обычно · {mode}", dpChanged: "Изменено: {what}", dpNotSaved: "Ещё не сохранено", dpMissing: "Телевизор не подключён", dpSaved: "Обычно: {mode}", dpNow: "Сейчас: {mode}",
    dpResolution: "разрешение", dpRefresh: "частота обновления", dpHdr: "HDR", dpPrimary: "основной экран", dpVrr: "переменная частота",
    dpVrrNote: "G-Sync и FreeSync не читаются из Windows; сравнивается только переключатель переменной частоты Windows.",
    soNormal: "{name}", soChanged: "Сейчас: {name}", soNotSaved: "Ещё не сохранено", soMissing: "{name} не подключено", soStream: "Оставлено режиму трансляции", soSaved: "Обычно: {name}",
    coSeen: "Подключено: {n}", coNone: "Нет подключённых", coMissing: "Ожидаемые, не видны: {n}",
    siSigned: "Вход выполнен · {name}", siOffline: "Автономный режим · {name}", siOut: "Вход не выполнен", siOutDetail: "На телевизоре, вероятно, экран входа или Steam Guard: войдите там с контроллера.",
    siNoRemember: "Вход выполнен; следующий запуск спросит пароль", siNoRememberDetail: "Выйдите и войдите снова с отметкой Запомнить меня.", siNotRunning: "Steam не запущен",
    asOn: "Включён · {user}", asOff: "Выключен: Windows спросит пароль", asExpires: "Закончится через {n} входов", asHello: "Заблокирован входом только через Windows Hello",
    asGuide: "Настройте снова на рабочем столе: Core > Gaming Mode > Остаётся консолью.", asPlain: "Windows хранит этот пароль открытым текстом; Autologon от Sysinternals хранит его зашифрованным.",
    blOff: "Выключен", blOn: "Включён · есть ключ восстановления", blEncrypting: "Шифрование · есть ключ восстановления", blUnchecked: "Включён · проверьте на рабочем столе", blNoKey: "Включён · нет ключа восстановления",
    blFw: "Обновление прошивки ждёт", blFwNoGuard: "Прошивка ждёт: может понадобиться ключ", blSuspended: "Приостановлен", blSuspendedUpd: "Приостановлен на одну перезагрузку", blWaiting: "Ждёт активации",
    blConfirm: "Проверьте резервную копию ключа на {url}", blBackup: "Windows записала резервную копию {when}", blCheckDesktop: "Проверьте на рабочем столе: Core > Gaming Mode > Остаётся консолью.",
    blGuardHint: "Включите защиту BitLocker на рабочем столе, чтобы Core мог приостановить его на одну перезагрузку.", blNoKeyDetail: "Добавьте ключ восстановления на рабочем столе и сохраните его в учётной записи Microsoft.",
    blSuspendedDetail: "Возобновите на рабочем столе: Панель управления > BitLocker > Возобновить защиту.",
    prOff: "Выключены", prOn: "Включены", prDetail: "Отменить можно в любой момент в Core > Gaming Mode > Тихий Windows.",
    upApplied: "Драйверы задержаны · компоненты остаются на {version}", upHome: "Драйверы задержаны · Home не может задержать компоненты", upNot: "Не применена",
    upNotDetail: "Примените на рабочем столе: Core > Gaming Mode > Тихий Windows.", upHomeDetail: "Windows Home игнорирует фиксацию версии.",
    luNone: "Ничего не ждёт", luPending: "Ждут: {list}", luDetail: "Они могут запросить права администратора: дайте им завершиться на рабочем столе.",
    lfOn: "Следит · {n} сегодня", lfOff: "Выключено", lfLast: "Последнее отодвинутое: {name}",
    wkNone: "Пробуждение ещё не проверялось", wkOk: "OK · {when}", wkFixed: "Исправлено Core · {when}", wkProblem: "Стоит взглянуть · {when}", wkNet: "Сетевой кабель отключён", wkOff: "Выключено",
    wkFocus: "Big Picture возвращён вперёд.", wkInput: "Переключение входа телевизора отправлено снова.", wkNoBp: "Big Picture не был виден.", wkTvNo: "Телевизор был не на входе Core.",
    wkTemps: "Температуры: не показаны (Windows не читает их без драйвера).", wkAdapter: "Адаптер: {name}",
    aDisplayRestore: "Восстановить настройки экрана", aDisplaySave: "Сохранить текущий экран как обычный", aSoundRestore: "Вернуть звук", aSoundSave: "Сохранить текущий вывод звука как обычный",
    aControllersExpect: "Отметить эти контроллеры как ожидаемые", aPromptsOff: "Выключить экраны настройки", aBitlockerSuspend: "Приостановить BitLocker на одну перезагрузку", aWakeNow: "Проверить пробуждение сейчас",
    aDone: "Готово", aFailed: "Не получилось", aNotWhilePlaying: "Не во время игры",
  },
  zh: {
    r_display: "显示", r_sound: "声音输出", r_controllers: "控制器", r_steamSign: "Steam 登录", r_autoSign: "自动登录", r_bitlocker: "BitLocker",
    r_prompts: "Windows 设置页面", r_updPolicy: "更新策略", r_launchUpd: "启动器更新", r_launchFocus: "启动器弹窗", r_wake: "唤醒后",
    dpNormal: "常用 · {mode}", dpChanged: "已更改：{what}", dpNotSaved: "尚未保存", dpMissing: "电视未连接", dpSaved: "常用：{mode}", dpNow: "当前：{mode}",
    dpResolution: "分辨率", dpRefresh: "刷新率", dpHdr: "HDR", dpPrimary: "主显示器", dpVrr: "可变刷新率",
    dpVrrNote: "Windows 无法读取 G-Sync 和 FreeSync；只比较 Windows 的可变刷新率开关。",
    soNormal: "{name}", soChanged: "当前：{name}", soNotSaved: "尚未保存", soMissing: "{name} 未连接", soStream: "交给串流模式", soSaved: "常用：{name}",
    coSeen: "已连接 {n} 个", coNone: "未连接", coMissing: "预期但未见：{n}",
    siSigned: "已登录 · {name}", siOffline: "离线模式 · {name}", siOut: "未登录", siOutDetail: "电视上可能是登录或 Steam 令牌页面：请用控制器在那里登录。",
    siNoRemember: "已登录；下次启动会要求密码", siNoRememberDetail: "退出后勾选“记住我”重新登录。", siNotRunning: "Steam 未运行",
    asOn: "已开启 · {user}", asOff: "已关闭：Windows 会要求密码", asExpires: "再登录 {n} 次后结束", asHello: "被“仅允许 Windows Hello 登录”阻止",
    asGuide: "请在桌面上重新设置：Core > Gaming Mode > 保持主机体验。", asPlain: "Windows 以明文保存此密码；Sysinternals Autologon 会加密保存。",
    blOff: "已关闭", blOn: "已开启 · 有恢复密钥", blEncrypting: "正在加密 · 有恢复密钥", blUnchecked: "已开启 · 请在桌面上检查", blNoKey: "已开启 · 没有恢复密钥",
    blFw: "固件更新等待中", blFwNoGuard: "固件等待中：可能要求输入密钥", blSuspended: "已暂停", blSuspendedUpd: "暂停一次重启", blWaiting: "等待激活",
    blConfirm: "请在 {url} 确认密钥备份", blBackup: "Windows 于 {when} 记录了备份", blCheckDesktop: "请在桌面上检查：Core > Gaming Mode > 保持主机体验。",
    blGuardHint: "请在桌面上开启 BitLocker 保护，以便 Core 暂停它一次重启。", blNoKeyDetail: "请在桌面上添加恢复密钥，并备份到你的 Microsoft 帐户。",
    blSuspendedDetail: "请在桌面上恢复：控制面板 > BitLocker > 恢复保护。",
    prOff: "已关闭", prOn: "已开启", prDetail: "可随时在 Core > Gaming Mode > 安静的 Windows 中撤销。",
    upApplied: "驱动已暂缓 · 功能更新保持在 {version}", upHome: "驱动已暂缓 · 家庭版无法暂缓功能更新", upNot: "未应用",
    upNotDetail: "请在桌面上应用：Core > Gaming Mode > 安静的 Windows。", upHomeDetail: "Windows 家庭版会忽略版本固定。",
    luNone: "没有等待中的更新", luPending: "等待中：{list}", luDetail: "它们可能会要求管理员权限：请在桌面上让它们完成。",
    lfOn: "监视中 · 今天 {n} 次", lfOff: "已关闭", lfLast: "上次移到后面：{name}",
    wkNone: "尚未检查唤醒", wkOk: "正常 · {when}", wkFixed: "已由 Core 修复 · {when}", wkProblem: "需要查看 · {when}", wkNet: "网线已断开", wkOff: "已关闭",
    wkFocus: "Big Picture 已调回前台。", wkInput: "已重新发送电视输入切换。", wkNoBp: "Big Picture 不可见。", wkTvNo: "电视不在 Core 的输入源。",
    wkTemps: "温度：不显示（Windows 无驱动时无法读取）。", wkAdapter: "网卡：{name}",
    aDisplayRestore: "恢复显示设置", aDisplaySave: "将当前显示保存为常用", aSoundRestore: "切换回声音设备", aSoundSave: "将当前声音输出保存为常用",
    aControllersExpect: "将这些控制器标为预期", aPromptsOff: "关闭设置页面", aBitlockerSuspend: "暂停 BitLocker 一次重启", aWakeNow: "立即检查唤醒",
    aDone: "完成", aFailed: "没有成功", aNotWhilePlaying: "游戏运行时不可用",
  },
  ja: {
    r_display: "画面", r_sound: "サウンド出力", r_controllers: "コントローラー", r_steamSign: "Steam のサインイン", r_autoSign: "自動サインイン", r_bitlocker: "BitLocker",
    r_prompts: "Windows の設定画面", r_updPolicy: "更新ポリシー", r_launchUpd: "ランチャーの更新", r_launchFocus: "ランチャーのポップアップ", r_wake: "スリープ解除後",
    dpNormal: "通常 · {mode}", dpChanged: "変更あり：{what}", dpNotSaved: "まだ保存していません", dpMissing: "テレビ未接続", dpSaved: "通常：{mode}", dpNow: "現在：{mode}",
    dpResolution: "解像度", dpRefresh: "リフレッシュレート", dpHdr: "HDR", dpPrimary: "メイン ディスプレイ", dpVrr: "可変リフレッシュレート",
    dpVrrNote: "G-Sync と FreeSync は Windows から読めません。Windows の可変リフレッシュレートの設定だけを比べます。",
    soNormal: "{name}", soChanged: "現在：{name}", soNotSaved: "まだ保存していません", soMissing: "{name} は未接続", soStream: "ストリーミング モードに任せています", soSaved: "通常：{name}",
    coSeen: "{n} 台接続", coNone: "接続なし", coMissing: "見当たらない予定のもの：{n}",
    siSigned: "サインイン中 · {name}", siOffline: "オフライン モード · {name}", siOut: "サインインしていません", siOutDetail: "テレビにサインインか Steam Guard の画面が出ているはずです。コントローラーでサインインしてください。",
    siNoRemember: "サインイン中。次回起動時にパスワードを求められます", siNoRememberDetail: "「ログイン情報を保存」にチェックして入り直してください。", siNotRunning: "Steam は起動していません",
    asOn: "オン · {user}", asOff: "オフ：Windows がパスワードを求めます", asExpires: "あと {n} 回のサインインで終了", asHello: "Windows Hello のみのサインインでブロック",
    asGuide: "デスクトップで設定し直してください：Core > Gaming Mode > ゲーム機のまま。", asPlain: "Windows はこのパスワードを平文で保管しています。Sysinternals Autologon なら暗号化されます。",
    blOff: "オフ", blOn: "オン · 回復キーあり", blEncrypting: "暗号化中 · 回復キーあり", blUnchecked: "オン · デスクトップで確認してください", blNoKey: "オン · 回復キーなし",
    blFw: "ファームウェア更新が待機中", blFwNoGuard: "ファームウェア待機中：キーを求められる可能性", blSuspended: "一時停止中", blSuspendedUpd: "再起動 1 回分だけ一時停止", blWaiting: "アクティブ化待ち",
    blConfirm: "キーのバックアップを {url} で確認してください", blBackup: "Windows が {when} にバックアップを記録", blCheckDesktop: "デスクトップで確認してください：Core > Gaming Mode > ゲーム機のまま。",
    blGuardHint: "デスクトップで BitLocker 保護をオンにすると、Core が再起動 1 回分だけ一時停止できます。", blNoKeyDetail: "デスクトップで回復キーを追加し、Microsoft アカウントにバックアップしてください。",
    blSuspendedDetail: "デスクトップで再開してください：コントロール パネル > BitLocker > 保護の再開。",
    prOff: "オフ", prOn: "オン", prDetail: "Core > Gaming Mode > 静かな Windows からいつでも元に戻せます。",
    upApplied: "ドライバーを保留 · 機能更新は {version} のまま", upHome: "ドライバーを保留 · Home は機能更新を保留できません", upNot: "未適用",
    upNotDetail: "デスクトップで適用してください：Core > Gaming Mode > 静かな Windows。", upHomeDetail: "Windows Home はバージョンの固定を無視します。",
    luNone: "待機中のものはありません", luPending: "待機中：{list}", luDetail: "管理者権限を求められる場合があります。デスクトップで完了させてください。",
    lfOn: "監視中 · 今日 {n} 回", lfOff: "オフ", lfLast: "最後に後ろへ回したもの：{name}",
    wkNone: "まだスリープ解除を確認していません", wkOk: "OK · {when}", wkFixed: "Core が修正 · {when}", wkProblem: "確認が必要 · {when}", wkNet: "LAN ケーブルが抜けています", wkOff: "オフ",
    wkFocus: "Big Picture を前面に戻しました。", wkInput: "テレビの入力切り替えをもう一度送りました。", wkNoBp: "Big Picture が見えていませんでした。", wkTvNo: "テレビが Core の入力になっていませんでした。",
    wkTemps: "温度：表示しません（Windows はドライバーなしで読めません）。", wkAdapter: "アダプター：{name}",
    aDisplayRestore: "画面の設定を元に戻す", aDisplaySave: "今の画面を通常として保存", aSoundRestore: "音を元に戻す", aSoundSave: "今のサウンド出力を通常として保存",
    aControllersExpect: "これらのコントローラーを予定として登録", aPromptsOff: "設定画面をオフにする", aBitlockerSuspend: "BitLocker を再起動 1 回分だけ一時停止", aWakeNow: "今すぐスリープ解除チェック",
    aDone: "完了", aFailed: "うまくいきませんでした", aNotWhilePlaying: "ゲーム中はできません",
  },
  ko: {
    r_display: "디스플레이", r_sound: "소리 출력", r_controllers: "컨트롤러", r_steamSign: "Steam 로그인", r_autoSign: "자동 로그인", r_bitlocker: "BitLocker",
    r_prompts: "Windows 설정 화면", r_updPolicy: "업데이트 정책", r_launchUpd: "런처 업데이트", r_launchFocus: "런처 팝업", r_wake: "절전 해제 후",
    dpNormal: "기본 · {mode}", dpChanged: "변경됨: {what}", dpNotSaved: "아직 저장 안 함", dpMissing: "TV 연결 안 됨", dpSaved: "기본: {mode}", dpNow: "현재: {mode}",
    dpResolution: "해상도", dpRefresh: "주사율", dpHdr: "HDR", dpPrimary: "주 디스플레이", dpVrr: "가변 주사율",
    dpVrrNote: "G-Sync와 FreeSync는 Windows에서 읽을 수 없습니다. Windows의 가변 주사율 스위치만 비교합니다.",
    soNormal: "{name}", soChanged: "현재: {name}", soNotSaved: "아직 저장 안 함", soMissing: "{name} 연결 안 됨", soStream: "스트리밍 모드에 맡김", soSaved: "기본: {name}",
    coSeen: "{n}개 연결됨", coNone: "연결된 컨트롤러 없음", coMissing: "예상했지만 안 보임: {n}",
    siSigned: "로그인됨 · {name}", siOffline: "오프라인 모드 · {name}", siOut: "로그인 안 됨", siOutDetail: "TV에 로그인 또는 Steam Guard 화면이 떠 있을 것입니다. 컨트롤러로 로그인하세요.",
    siNoRemember: "로그인됨. 다음 시작 때 암호를 묻습니다", siNoRememberDetail: "로그아웃한 뒤 '로그인 정보 기억'을 체크하고 다시 로그인하세요.", siNotRunning: "Steam 실행 안 됨",
    asOn: "켜짐 · {user}", asOff: "꺼짐: Windows가 암호를 묻습니다", asExpires: "로그인 {n}번 후 종료", asHello: "Windows Hello 전용 로그인으로 차단됨",
    asGuide: "데스크톱에서 다시 설정하세요: Core > Gaming Mode > 콘솔처럼 유지.", asPlain: "Windows가 이 암호를 일반 텍스트로 보관합니다. Sysinternals Autologon은 암호화해 보관합니다.",
    blOff: "꺼짐", blOn: "켜짐 · 복구 키 있음", blEncrypting: "암호화 중 · 복구 키 있음", blUnchecked: "켜짐 · 데스크톱에서 확인하세요", blNoKey: "켜짐 · 복구 키 없음",
    blFw: "펌웨어 업데이트 대기 중", blFwNoGuard: "펌웨어 대기 중: 키를 물을 수 있음", blSuspended: "일시 중단됨", blSuspendedUpd: "재시작 한 번 동안 일시 중단", blWaiting: "활성화 대기 중",
    blConfirm: "{url}에서 키 백업을 확인하세요", blBackup: "Windows가 {when} 백업을 기록함", blCheckDesktop: "데스크톱에서 확인하세요: Core > Gaming Mode > 콘솔처럼 유지.",
    blGuardHint: "데스크톱에서 BitLocker 보호를 켜면 Core가 재시작 한 번 동안 일시 중단할 수 있습니다.", blNoKeyDetail: "데스크톱에서 복구 키를 추가하고 Microsoft 계정에 백업하세요.",
    blSuspendedDetail: "데스크톱에서 다시 시작하세요: 제어판 > BitLocker > 보호 다시 시작.",
    prOff: "꺼짐", prOn: "켜짐", prDetail: "Core > Gaming Mode > 조용한 Windows에서 언제든 되돌릴 수 있습니다.",
    upApplied: "드라이버 보류 · 기능 업데이트는 {version} 유지", upHome: "드라이버 보류 · Home은 기능 업데이트를 보류할 수 없음", upNot: "적용 안 됨",
    upNotDetail: "데스크톱에서 적용하세요: Core > Gaming Mode > 조용한 Windows.", upHomeDetail: "Windows Home은 버전 고정을 무시합니다.",
    luNone: "대기 중인 항목 없음", luPending: "대기 중: {list}", luDetail: "관리자 권한을 요구할 수 있습니다. 데스크톱에서 마치게 하세요.",
    lfOn: "감시 중 · 오늘 {n}회", lfOff: "꺼짐", lfLast: "마지막으로 뒤로 보냄: {name}",
    wkNone: "아직 확인한 절전 해제 없음", wkOk: "정상 · {when}", wkFixed: "Core가 해결 · {when}", wkProblem: "확인 필요 · {when}", wkNet: "네트워크 케이블 빠짐", wkOff: "꺼짐",
    wkFocus: "Big Picture를 다시 앞으로 가져왔습니다.", wkInput: "TV 입력 전환을 다시 보냈습니다.", wkNoBp: "Big Picture가 보이지 않았습니다.", wkTvNo: "TV가 Core의 입력에 있지 않았습니다.",
    wkTemps: "온도: 표시 안 함(Windows는 드라이버 없이 읽을 수 없음).", wkAdapter: "어댑터: {name}",
    aDisplayRestore: "디스플레이 설정 복원", aDisplaySave: "현재 디스플레이를 기본으로 저장", aSoundRestore: "소리 되돌리기", aSoundSave: "현재 소리 출력을 기본으로 저장",
    aControllersExpect: "이 컨트롤러를 예상 목록에 추가", aPromptsOff: "설정 화면 끄기", aBitlockerSuspend: "재시작 한 번 동안 BitLocker 일시 중단", aWakeNow: "지금 절전 해제 확인",
    aDone: "완료", aFailed: "실패했습니다", aNotWhilePlaying: "게임 중에는 안 됨",
  },
  hi: {
    r_display: "डिस्प्ले", r_sound: "आवाज़ आउटपुट", r_controllers: "कंट्रोलर", r_steamSign: "Steam साइन-इन", r_autoSign: "अपने-आप साइन-इन", r_bitlocker: "BitLocker",
    r_prompts: "Windows सेटअप स्क्रीन", r_updPolicy: "अपडेट नीति", r_launchUpd: "लॉन्चर अपडेट", r_launchFocus: "लॉन्चर पॉप-अप", r_wake: "जागने के बाद",
    dpNormal: "सामान्य · {mode}", dpChanged: "बदला: {what}", dpNotSaved: "अभी सेव नहीं", dpMissing: "TV जुड़ा नहीं", dpSaved: "सामान्य: {mode}", dpNow: "अभी: {mode}",
    dpResolution: "रिज़ॉल्यूशन", dpRefresh: "रिफ़्रेश रेट", dpHdr: "HDR", dpPrimary: "मुख्य डिस्प्ले", dpVrr: "वेरिएबल रिफ़्रेश",
    dpVrrNote: "G-Sync और FreeSync को Windows से पढ़ा नहीं जा सकता; सिर्फ़ Windows का वेरिएबल रिफ़्रेश स्विच मिलाया जाता है।",
    soNormal: "{name}", soChanged: "अभी: {name}", soNotSaved: "अभी सेव नहीं", soMissing: "{name} जुड़ा नहीं", soStream: "स्ट्रीम मोड पर छोड़ा", soSaved: "सामान्य: {name}",
    coSeen: "{n} जुड़े", coNone: "कोई नहीं जुड़ा", coMissing: "अपेक्षित, नहीं दिखे: {n}",
    siSigned: "साइन-इन · {name}", siOffline: "ऑफ़लाइन मोड · {name}", siOut: "साइन-इन नहीं", siOutDetail: "TV पर शायद साइन-इन या Steam Guard स्क्रीन है: कंट्रोलर से वहीं साइन-इन करें।",
    siNoRemember: "साइन-इन है; अगली बार शुरू होने पर पासवर्ड माँगेगा", siNoRememberDetail: "साइन-आउट करके 'मुझे याद रखें' चुनकर फिर साइन-इन करें।", siNotRunning: "Steam नहीं चल रहा",
    asOn: "चालू · {user}", asOff: "बंद: Windows पासवर्ड माँगेगा", asExpires: "{n} और साइन-इन के बाद खत्म", asHello: "सिर्फ़ Windows Hello साइन-इन ने रोका",
    asGuide: "डेस्कटॉप पर फिर से सेट करें: Core > Gaming Mode > कंसोल बना रहे।", asPlain: "Windows यह पासवर्ड सादे टेक्स्ट में रखता है; Sysinternals Autologon इसे एन्क्रिप्ट करके रखता है।",
    blOff: "बंद", blOn: "चालू · रिकवरी कुंजी मौजूद", blEncrypting: "एन्क्रिप्ट हो रहा · रिकवरी कुंजी मौजूद", blUnchecked: "चालू · डेस्कटॉप पर जाँचें", blNoKey: "चालू · कोई रिकवरी कुंजी नहीं",
    blFw: "फ़र्मवेयर अपडेट इंतज़ार में", blFwNoGuard: "फ़र्मवेयर इंतज़ार में: कुंजी माँग सकता है", blSuspended: "रुका हुआ", blSuspendedUpd: "एक रीस्टार्ट के लिए रुका", blWaiting: "सक्रिय होने का इंतज़ार",
    blConfirm: "कुंजी का बैकअप {url} पर पक्का करें", blBackup: "Windows ने {when} बैकअप दर्ज किया", blCheckDesktop: "डेस्कटॉप पर जाँचें: Core > Gaming Mode > कंसोल बना रहे।",
    blGuardHint: "डेस्कटॉप पर BitLocker सुरक्षा चालू करें ताकि Core इसे एक रीस्टार्ट के लिए रोक सके।", blNoKeyDetail: "डेस्कटॉप पर रिकवरी कुंजी जोड़ें और उसे अपने Microsoft खाते में बैकअप करें।",
    blSuspendedDetail: "डेस्कटॉप पर फिर शुरू करें: कंट्रोल पैनल > BitLocker > सुरक्षा फिर शुरू करें।",
    prOff: "बंद", prOn: "चालू", prDetail: "Core > Gaming Mode > शांत Windows से कभी भी वापस लें।",
    upApplied: "ड्राइवर रोके · फ़ीचर अपडेट {version} पर", upHome: "ड्राइवर रोके · Home फ़ीचर अपडेट नहीं रोक सकता", upNot: "लागू नहीं",
    upNotDetail: "डेस्कटॉप पर लागू करें: Core > Gaming Mode > शांत Windows।", upHomeDetail: "Windows Home वर्ज़न पिन को नहीं मानता।",
    luNone: "कुछ इंतज़ार में नहीं", luPending: "इंतज़ार में: {list}", luDetail: "ये एडमिनिस्ट्रेटर अनुमति माँग सकते हैं: इन्हें डेस्कटॉप पर पूरा होने दें।",
    lfOn: "निगरानी · आज {n}", lfOff: "बंद", lfLast: "आख़िरी बार पीछे भेजा: {name}",
    wkNone: "अभी कोई जागना नहीं जाँचा", wkOk: "ठीक · {when}", wkFixed: "Core ने ठीक किया · {when}", wkProblem: "देखना चाहिए · {when}", wkNet: "नेटवर्क केबल निकला है", wkOff: "बंद",
    wkFocus: "Big Picture को फिर सामने लाया गया।", wkInput: "TV का इनपुट बदलना फिर भेजा गया।", wkNoBp: "Big Picture दिख नहीं रहा था।", wkTvNo: "TV, Core के इनपुट पर नहीं था।",
    wkTemps: "तापमान: नहीं दिखाया (Windows बिना ड्राइवर के इसे नहीं पढ़ता)।", wkAdapter: "अडैप्टर: {name}",
    aDisplayRestore: "डिस्प्ले सेटिंग्स वापस लाएँ", aDisplaySave: "मौजूदा डिस्प्ले को सामान्य के रूप में सेव करें", aSoundRestore: "आवाज़ वापस बदलें", aSoundSave: "मौजूदा आवाज़ आउटपुट को सामान्य के रूप में सेव करें",
    aControllersExpect: "इन कंट्रोलरों को अपेक्षित चिह्नित करें", aPromptsOff: "सेटअप स्क्रीन बंद करें", aBitlockerSuspend: "BitLocker को एक रीस्टार्ट के लिए रोकें", aWakeNow: "अभी जागने की जाँच करें",
    aDone: "हो गया", aFailed: "काम नहीं हुआ", aNotWhilePlaying: "गेम चलते समय नहीं",
  },
};
for (const [language, table] of Object.entries(consoleCopy)) Object.assign(copy[language] ?? {}, table);

// Batch 1 (BATCH-1.md): the save backup before update night and Decky with the plugins that report errors.
const batchCopy: Record<string, Copy> = {
  en: {
    r_saves: "Save backup", svOkNight: "Last night OK", svOkWhen: "OK {when}", svFailedNight: "Last night failed", svFailedWhen: "Failed {when}", svNone: "Ludusavi not installed", svOff: "Off", svNever: "Not run yet", svGames: "{n} games backed up", svLimit: "Took longer than 10 minutes and was stopped", svSome: "Some games' saves could not be copied", svNoAnswer: "Ludusavi gave no answer", svExit: "Ludusavi stopped with code {code}", svNotStarted: "Ludusavi could not start", svInstall: "Install it on the desktop: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugins loaded", dkWaiting: "Waiting for plugins", dkNa: "Not in Gaming Mode", dkNotLoaded: "Plugins not loaded", dkErrOne: "{name} is reporting errors", dkErrMany: "{names} are reporting errors", dkLast: "Last error: {line}", dkCount: "{n} errors in the last 6 hours", dkFrom: "Errors from: {names}",
  },
  it: {
    r_saves: "Backup dei salvataggi", svOkNight: "Stanotte OK", svOkWhen: "OK {when}", svFailedNight: "Stanotte non riuscito", svFailedWhen: "Non riuscito {when}", svNone: "Ludusavi non installato", svOff: "Spento", svNever: "Non ancora eseguito", svGames: "Backup di {n} giochi", svLimit: "Ci ha messo più di 10 minuti ed è stato fermato", svSome: "Non è stato possibile copiare i salvataggi di alcuni giochi", svNoAnswer: "Ludusavi non ha risposto", svExit: "Ludusavi si è fermato con il codice {code}", svNotStarted: "Ludusavi non è partito", svInstall: "Installalo sul desktop: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugin caricati", dkWaiting: "In attesa dei plugin", dkNa: "Non in Gaming Mode", dkNotLoaded: "Plugin non caricati", dkErrOne: "{name} segnala errori", dkErrMany: "{names} segnalano errori", dkLast: "Ultimo errore: {line}", dkCount: "{n} errori nelle ultime 6 ore", dkFrom: "Errori da: {names}",
  },
  es: {
    r_saves: "Copia de partidas", svOkNight: "Anoche OK", svOkWhen: "OK {when}", svFailedNight: "Anoche falló", svFailedWhen: "Falló {when}", svNone: "Ludusavi no está instalado", svOff: "Desactivado", svNever: "Aún no se ha hecho", svGames: "Copia de {n} juegos", svLimit: "Tardó más de 10 minutos y se detuvo", svSome: "No se pudieron copiar las partidas de algunos juegos", svNoAnswer: "Ludusavi no respondió", svExit: "Ludusavi se detuvo con el código {code}", svNotStarted: "Ludusavi no pudo iniciarse", svInstall: "Instálalo en el escritorio: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugins cargados", dkWaiting: "Esperando a los plugins", dkNa: "Fuera de Gaming Mode", dkNotLoaded: "Plugins no cargados", dkErrOne: "{name} informa de errores", dkErrMany: "{names} informan de errores", dkLast: "Último error: {line}", dkCount: "{n} errores en las últimas 6 horas", dkFrom: "Errores de: {names}",
  },
  fr: {
    r_saves: "Sauvegarde des parties", svOkNight: "Cette nuit OK", svOkWhen: "OK {when}", svFailedNight: "Échec cette nuit", svFailedWhen: "Échec {when}", svNone: "Ludusavi n'est pas installé", svOff: "Désactivé", svNever: "Pas encore lancé", svGames: "{n} jeux sauvegardés", svLimit: "A duré plus de 10 minutes et a été arrêté", svSome: "Les parties de certains jeux n'ont pas pu être copiées", svNoAnswer: "Ludusavi n'a pas répondu", svExit: "Ludusavi s'est arrêté avec le code {code}", svNotStarted: "Ludusavi n'a pas pu démarrer", svInstall: "Installe-le sur le bureau : winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugins chargés", dkWaiting: "En attente des plugins", dkNa: "Hors Gaming Mode", dkNotLoaded: "Plugins non chargés", dkErrOne: "{name} signale des erreurs", dkErrMany: "{names} signalent des erreurs", dkLast: "Dernière erreur : {line}", dkCount: "{n} erreurs ces 6 dernières heures", dkFrom: "Erreurs de : {names}",
  },
  de: {
    r_saves: "Spielstand-Backup", svOkNight: "Letzte Nacht OK", svOkWhen: "OK {when}", svFailedNight: "Letzte Nacht fehlgeschlagen", svFailedWhen: "Fehlgeschlagen {when}", svNone: "Ludusavi nicht installiert", svOff: "Aus", svNever: "Noch nicht gelaufen", svGames: "{n} Spiele gesichert", svLimit: "Dauerte länger als 10 Minuten und wurde gestoppt", svSome: "Die Spielstände einiger Spiele konnten nicht kopiert werden", svNoAnswer: "Ludusavi hat nicht geantwortet", svExit: "Ludusavi wurde mit Code {code} beendet", svNotStarted: "Ludusavi konnte nicht starten", svInstall: "Auf dem Desktop installieren: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugins geladen", dkWaiting: "Warte auf Plugins", dkNa: "Nicht im Gaming Mode", dkNotLoaded: "Plugins nicht geladen", dkErrOne: "{name} meldet Fehler", dkErrMany: "{names} melden Fehler", dkLast: "Letzter Fehler: {line}", dkCount: "{n} Fehler in den letzten 6 Stunden", dkFrom: "Fehler von: {names}",
  },
  pt: {
    r_saves: "Backup dos jogos salvos", svOkNight: "Ontem à noite OK", svOkWhen: "OK {when}", svFailedNight: "Falhou ontem à noite", svFailedWhen: "Falhou {when}", svNone: "Ludusavi não instalado", svOff: "Desligado", svNever: "Ainda não executado", svGames: "Backup de {n} jogos", svLimit: "Demorou mais de 10 minutos e foi parado", svSome: "Não foi possível copiar os jogos salvos de alguns jogos", svNoAnswer: "O Ludusavi não respondeu", svExit: "O Ludusavi parou com o código {code}", svNotStarted: "O Ludusavi não conseguiu iniciar", svInstall: "Instale-o na área de trabalho: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Plugins carregados", dkWaiting: "Aguardando os plugins", dkNa: "Fora do Gaming Mode", dkNotLoaded: "Plugins não carregados", dkErrOne: "{name} está relatando erros", dkErrMany: "{names} estão relatando erros", dkLast: "Último erro: {line}", dkCount: "{n} erros nas últimas 6 horas", dkFrom: "Erros de: {names}",
  },
  uk: {
    r_saves: "Резервна копія збережень", svOkNight: "Минулої ночі OK", svOkWhen: "OK {when}", svFailedNight: "Минулої ночі не вдалося", svFailedWhen: "Не вдалося {when}", svNone: "Ludusavi не встановлено", svOff: "Вимкнено", svNever: "Ще не запускалося", svGames: "Збережено {n} ігор", svLimit: "Тривало понад 10 хвилин і було зупинено", svSome: "Збереження деяких ігор не вдалося скопіювати", svNoAnswer: "Ludusavi не відповів", svExit: "Ludusavi зупинився з кодом {code}", svNotStarted: "Ludusavi не запустився", svInstall: "Установіть його на робочому столі: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Плагіни завантажено", dkWaiting: "Очікування плагінів", dkNa: "Не в Gaming Mode", dkNotLoaded: "Плагіни не завантажено", dkErrOne: "{name} повідомляє про помилки", dkErrMany: "{names} повідомляють про помилки", dkLast: "Остання помилка: {line}", dkCount: "{n} помилок за останні 6 годин", dkFrom: "Помилки від: {names}",
  },
  ru: {
    r_saves: "Резервная копия сохранений", svOkNight: "Прошлой ночью OK", svOkWhen: "OK {when}", svFailedNight: "Прошлой ночью не удалось", svFailedWhen: "Не удалось {when}", svNone: "Ludusavi не установлен", svOff: "Выключено", svNever: "Ещё не запускалось", svGames: "Сохранено игр: {n}", svLimit: "Длилось больше 10 минут и было остановлено", svSome: "Сохранения некоторых игр не удалось скопировать", svNoAnswer: "Ludusavi не ответил", svExit: "Ludusavi остановился с кодом {code}", svNotStarted: "Ludusavi не запустился", svInstall: "Установите его на рабочем столе: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "Плагины загружены", dkWaiting: "Ожидание плагинов", dkNa: "Не в Gaming Mode", dkNotLoaded: "Плагины не загружены", dkErrOne: "{name} сообщает об ошибках", dkErrMany: "{names} сообщают об ошибках", dkLast: "Последняя ошибка: {line}", dkCount: "Ошибок за последние 6 часов: {n}", dkFrom: "Ошибки от: {names}",
  },
  zh: {
    r_saves: "存档备份", svOkNight: "昨晚成功", svOkWhen: "成功 {when}", svFailedNight: "昨晚失败", svFailedWhen: "失败 {when}", svNone: "未安装 Ludusavi", svOff: "已关闭", svNever: "尚未运行", svGames: "已备份 {n} 个游戏", svLimit: "超过 10 分钟，已停止", svSome: "部分游戏的存档无法复制", svNoAnswer: "Ludusavi 没有响应", svExit: "Ludusavi 以代码 {code} 退出", svNotStarted: "Ludusavi 无法启动", svInstall: "请在桌面安装：winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "插件已加载", dkWaiting: "正在等待插件", dkNa: "不在 Gaming Mode", dkNotLoaded: "插件未加载", dkErrOne: "{name} 正在报告错误", dkErrMany: "{names} 正在报告错误", dkLast: "最近的错误：{line}", dkCount: "过去 6 小时 {n} 个错误", dkFrom: "错误来自：{names}",
  },
  ja: {
    r_saves: "セーブのバックアップ", svOkNight: "昨夜 OK", svOkWhen: "OK {when}", svFailedNight: "昨夜は失敗", svFailedWhen: "失敗 {when}", svNone: "Ludusavi 未インストール", svOff: "オフ", svNever: "まだ実行していません", svGames: "{n} 本のゲームをバックアップ", svLimit: "10 分を超えたため停止しました", svSome: "一部のゲームのセーブをコピーできませんでした", svNoAnswer: "Ludusavi が応答しませんでした", svExit: "Ludusavi がコード {code} で終了しました", svNotStarted: "Ludusavi を起動できませんでした", svInstall: "デスクトップでインストール: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "プラグイン読み込み済み", dkWaiting: "プラグインを待っています", dkNa: "Gaming Mode ではありません", dkNotLoaded: "プラグイン未読み込み", dkErrOne: "{name} がエラーを報告しています", dkErrMany: "{names} がエラーを報告しています", dkLast: "最新のエラー: {line}", dkCount: "過去 6 時間のエラー: {n}", dkFrom: "エラーの発生元: {names}",
  },
  ko: {
    r_saves: "세이브 백업", svOkNight: "어젯밤 정상", svOkWhen: "정상 {when}", svFailedNight: "어젯밤 실패", svFailedWhen: "실패 {when}", svNone: "Ludusavi 미설치", svOff: "꺼짐", svNever: "아직 실행 안 함", svGames: "게임 {n}개 백업", svLimit: "10분이 넘게 걸려 중지됨", svSome: "일부 게임의 세이브를 복사하지 못함", svNoAnswer: "Ludusavi가 응답하지 않음", svExit: "Ludusavi가 코드 {code}로 종료됨", svNotStarted: "Ludusavi를 시작하지 못함", svInstall: "데스크톱에서 설치: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "플러그인 로드됨", dkWaiting: "플러그인 기다리는 중", dkNa: "Gaming Mode 아님", dkNotLoaded: "플러그인 로드 안 됨", dkErrOne: "{name}에서 오류 보고 중", dkErrMany: "{names}에서 오류 보고 중", dkLast: "마지막 오류: {line}", dkCount: "최근 6시간 오류 {n}개", dkFrom: "오류 출처: {names}",
  },
  hi: {
    r_saves: "सेव बैकअप", svOkNight: "कल रात ठीक", svOkWhen: "ठीक {when}", svFailedNight: "कल रात विफल", svFailedWhen: "विफल {when}", svNone: "Ludusavi इंस्टॉल नहीं है", svOff: "बंद", svNever: "अभी तक नहीं चला", svGames: "{n} गेम का बैकअप", svLimit: "10 मिनट से ज़्यादा लगा और रोक दिया गया", svSome: "कुछ गेम के सेव कॉपी नहीं हो सके", svNoAnswer: "Ludusavi ने जवाब नहीं दिया", svExit: "Ludusavi कोड {code} के साथ रुका", svNotStarted: "Ludusavi शुरू नहीं हो सका", svInstall: "डेस्कटॉप पर इंस्टॉल करें: winget install -e --id mtkennerly.ludusavi", r_decky: "Decky", dkOk: "प्लगइन लोड हैं", dkWaiting: "प्लगइन का इंतज़ार", dkNa: "Gaming Mode में नहीं", dkNotLoaded: "प्लगइन लोड नहीं हुए", dkErrOne: "{name} त्रुटियाँ बता रहा है", dkErrMany: "{names} त्रुटियाँ बता रहे हैं", dkLast: "आख़िरी त्रुटि: {line}", dkCount: "पिछले 6 घंटों में {n} त्रुटियाँ", dkFrom: "त्रुटियाँ इनसे: {names}",
  },
};
for (const [language, table] of Object.entries(batchCopy)) Object.assign(copy[language] ?? {}, table);

// Batch 2 (BATCH-2.md): sleep after streaming, Wake-on-LAN readiness and the Home Assistant bridge.
const batchTwoCopy: Record<string, Copy> = {
  en: {
    r_streamSleep: "Sleep after streaming", ssOff: "Off", ssReady: "On · after {n} min", ssCounting: "Sleeping at {time} unless someone plays here", ssLast: "Last slept {when}", r_wol: "Wake-on-LAN", wolReady: "Ready", wolCheck: "Check the network adapter", wolWifi: "Wi-Fi only", wolNone: "No network adapter", wolUnknown: "Unknown", wolMac: "Wake address (MAC): {mac}", wolMagic: "Turn on \"Wake on Magic Packet\" in the adapter's Advanced settings (Device Manager)", wolPower: "Let the adapter wake the PC: Device Manager > adapter > Power Management", wolArmed: "Windows does not let the adapter wake the PC (Power Management)", wolCable: "Network cable unplugged", wolFast: "Fast startup is on: waking from shutdown may fail; waking from sleep works", wolCableHint: "Use a network cable to wake the PC from a handheld", r_ha: "Home Assistant", haOff: "Off", haNotConfigured: "Set the server in Core > Gaming Mode", haConnected: "Connected · {host}", haConnecting: "Connecting…", haRefused: "Login refused by {host}", haUnreachable: "Can't reach {host}",
  },
  it: {
    r_streamSleep: "Sospensione dopo lo streaming", ssOff: "Spenta", ssReady: "Attiva · dopo {n} min", ssCounting: "Sospensione alle {time}, a meno che qualcuno giochi qui", ssLast: "Ultima sospensione {when}", r_wol: "Wake-on-LAN", wolReady: "Pronto", wolCheck: "Controlla la scheda di rete", wolWifi: "Solo Wi-Fi", wolNone: "Nessuna scheda di rete", wolUnknown: "Sconosciuto", wolMac: "Indirizzo di risveglio (MAC): {mac}", wolMagic: "Attiva \"Wake on Magic Packet\" nelle impostazioni avanzate della scheda (Gestione dispositivi)", wolPower: "Lascia che la scheda risvegli il PC: Gestione dispositivi > scheda > Risparmio energia", wolArmed: "Windows non permette alla scheda di risvegliare il PC (Risparmio energia)", wolCable: "Cavo di rete scollegato", wolFast: "Avvio rapido attivo: il risveglio da spento può non riuscire; da sospensione funziona", wolCableHint: "Usa un cavo di rete per risvegliare il PC da una console portatile", r_ha: "Home Assistant", haOff: "Spento", haNotConfigured: "Imposta il server in Core > Gaming Mode", haConnected: "Collegato · {host}", haConnecting: "Collegamento…", haRefused: "Accesso rifiutato da {host}", haUnreachable: "{host} non raggiungibile",
  },
  es: {
    r_streamSleep: "Suspensión tras la transmisión", ssOff: "Desactivada", ssReady: "Activa · tras {n} min", ssCounting: "Suspensión a las {time} salvo que alguien juegue aquí", ssLast: "Última suspensión {when}", r_wol: "Wake-on-LAN", wolReady: "Listo", wolCheck: "Revisa el adaptador de red", wolWifi: "Solo Wi-Fi", wolNone: "Sin adaptador de red", wolUnknown: "Desconocido", wolMac: "Dirección de activación (MAC): {mac}", wolMagic: "Activa \"Wake on Magic Packet\" en las opciones avanzadas del adaptador (Administrador de dispositivos)", wolPower: "Deja que el adaptador active el PC: Administrador de dispositivos > adaptador > Administración de energía", wolArmed: "Windows no deja que el adaptador active el PC (Administración de energía)", wolCable: "Cable de red desconectado", wolFast: "El inicio rápido está activado: activar desde apagado puede fallar; desde suspensión funciona", wolCableHint: "Usa un cable de red para activar el PC desde una portátil", r_ha: "Home Assistant", haOff: "Desactivado", haNotConfigured: "Configura el servidor en Core > Gaming Mode", haConnected: "Conectado · {host}", haConnecting: "Conectando…", haRefused: "{host} rechazó el inicio de sesión", haUnreachable: "No se puede contactar con {host}",
  },
  fr: {
    r_streamSleep: "Veille après le streaming", ssOff: "Désactivée", ssReady: "Active · après {n} min", ssCounting: "Veille à {time} sauf si quelqu'un joue ici", ssLast: "Dernière veille {when}", r_wol: "Wake-on-LAN", wolReady: "Prêt", wolCheck: "Vérifie la carte réseau", wolWifi: "Wi-Fi uniquement", wolNone: "Aucune carte réseau", wolUnknown: "Inconnu", wolMac: "Adresse de réveil (MAC) : {mac}", wolMagic: "Active « Wake on Magic Packet » dans les paramètres avancés de la carte (Gestionnaire de périphériques)", wolPower: "Autorise la carte à réveiller le PC : Gestionnaire de périphériques > carte > Gestion de l'alimentation", wolArmed: "Windows n'autorise pas la carte à réveiller le PC (Gestion de l'alimentation)", wolCable: "Câble réseau débranché", wolFast: "Le démarrage rapide est activé : réveiller depuis l'arrêt peut échouer ; depuis la veille, ça marche", wolCableHint: "Utilise un câble réseau pour réveiller le PC depuis une console portable", r_ha: "Home Assistant", haOff: "Désactivé", haNotConfigured: "Configure le serveur dans Core > Gaming Mode", haConnected: "Connecté · {host}", haConnecting: "Connexion…", haRefused: "Connexion refusée par {host}", haUnreachable: "{host} injoignable",
  },
  de: {
    r_streamSleep: "Standby nach dem Streamen", ssOff: "Aus", ssReady: "An · nach {n} Min.", ssCounting: "Standby um {time}, außer jemand spielt hier", ssLast: "Zuletzt im Standby {when}", r_wol: "Wake-on-LAN", wolReady: "Bereit", wolCheck: "Netzwerkadapter prüfen", wolWifi: "Nur WLAN", wolNone: "Kein Netzwerkadapter", wolUnknown: "Unbekannt", wolMac: "Weckadresse (MAC): {mac}", wolMagic: "„Wake on Magic Packet“ in den erweiterten Adaptereinstellungen einschalten (Geräte-Manager)", wolPower: "Adapter darf den PC wecken: Geräte-Manager > Adapter > Energieverwaltung", wolArmed: "Windows lässt den Adapter den PC nicht wecken (Energieverwaltung)", wolCable: "Netzwerkkabel getrennt", wolFast: "Schnellstart ist an: Wecken aus dem ausgeschalteten Zustand kann fehlschlagen; aus dem Standby klappt es", wolCableHint: "Nimm ein Netzwerkkabel, um den PC vom Handheld aus zu wecken", r_ha: "Home Assistant", haOff: "Aus", haNotConfigured: "Server in Core > Gaming Mode festlegen", haConnected: "Verbunden · {host}", haConnecting: "Verbinde…", haRefused: "Anmeldung von {host} abgelehnt", haUnreachable: "{host} nicht erreichbar",
  },
  pt: {
    r_streamSleep: "Suspensão após a transmissão", ssOff: "Desligada", ssReady: "Ligada · após {n} min", ssCounting: "Suspensão às {time}, a menos que alguém jogue aqui", ssLast: "Última suspensão {when}", r_wol: "Wake-on-LAN", wolReady: "Pronto", wolCheck: "Verifique o adaptador de rede", wolWifi: "Só Wi-Fi", wolNone: "Nenhum adaptador de rede", wolUnknown: "Desconhecido", wolMac: "Endereço de ativação (MAC): {mac}", wolMagic: "Ative \"Wake on Magic Packet\" nas configurações avançadas do adaptador (Gerenciador de Dispositivos)", wolPower: "Deixe o adaptador ativar o PC: Gerenciador de Dispositivos > adaptador > Gerenciamento de Energia", wolArmed: "O Windows não deixa o adaptador ativar o PC (Gerenciamento de Energia)", wolCable: "Cabo de rede desconectado", wolFast: "A inicialização rápida está ligada: ativar a partir de desligado pode falhar; da suspensão funciona", wolCableHint: "Use um cabo de rede para ativar o PC a partir de um portátil", r_ha: "Home Assistant", haOff: "Desligado", haNotConfigured: "Defina o servidor em Core > Gaming Mode", haConnected: "Conectado · {host}", haConnecting: "Conectando…", haRefused: "Login recusado por {host}", haUnreachable: "Não foi possível alcançar {host}",
  },
  uk: {
    r_streamSleep: "Сон після трансляції", ssOff: "Вимкнено", ssReady: "Увімкнено · через {n} хв", ssCounting: "Сон о {time}, якщо тут ніхто не грає", ssLast: "Востаннє засинав {when}", r_wol: "Wake-on-LAN", wolReady: "Готово", wolCheck: "Перевірте мережевий адаптер", wolWifi: "Лише Wi-Fi", wolNone: "Немає мережевого адаптера", wolUnknown: "Невідомо", wolMac: "Адреса пробудження (MAC): {mac}", wolMagic: "Увімкніть «Wake on Magic Packet» у додаткових параметрах адаптера (Диспетчер пристроїв)", wolPower: "Дозвольте адаптеру будити ПК: Диспетчер пристроїв > адаптер > Керування живленням", wolArmed: "Windows не дозволяє адаптеру будити ПК (Керування живленням)", wolCable: "Мережевий кабель від’єднано", wolFast: "Швидкий запуск увімкнено: пробудження з вимкненого стану може не спрацювати; зі сну працює", wolCableHint: "Щоб будити ПК з портативної консолі, використовуйте мережевий кабель", r_ha: "Home Assistant", haOff: "Вимкнено", haNotConfigured: "Вкажіть сервер у Core > Gaming Mode", haConnected: "Підключено · {host}", haConnecting: "Підключення…", haRefused: "{host} відхилив вхід", haUnreachable: "{host} недоступний",
  },
  ru: {
    r_streamSleep: "Сон после трансляции", ssOff: "Выключено", ssReady: "Включено · через {n} мин", ssCounting: "Сон в {time}, если здесь никто не играет", ssLast: "Последний сон {when}", r_wol: "Wake-on-LAN", wolReady: "Готово", wolCheck: "Проверьте сетевой адаптер", wolWifi: "Только Wi-Fi", wolNone: "Нет сетевого адаптера", wolUnknown: "Неизвестно", wolMac: "Адрес пробуждения (MAC): {mac}", wolMagic: "Включите «Wake on Magic Packet» в дополнительных параметрах адаптера (Диспетчер устройств)", wolPower: "Разрешите адаптеру будить ПК: Диспетчер устройств > адаптер > Управление электропитанием", wolArmed: "Windows не разрешает адаптеру будить ПК (Управление электропитанием)", wolCable: "Сетевой кабель отключён", wolFast: "Быстрый запуск включён: пробуждение из выключенного состояния может не сработать; из сна работает", wolCableHint: "Чтобы будить ПК с портативной консоли, используйте сетевой кабель", r_ha: "Home Assistant", haOff: "Выключено", haNotConfigured: "Укажите сервер в Core > Gaming Mode", haConnected: "Подключено · {host}", haConnecting: "Подключение…", haRefused: "{host} отклонил вход", haUnreachable: "{host} недоступен",
  },
  zh: {
    r_streamSleep: "串流后睡眠", ssOff: "已关闭", ssReady: "已开启 · {n} 分钟后", ssCounting: "将在 {time} 睡眠，除非有人在这里玩", ssLast: "上次睡眠 {when}", r_wol: "网络唤醒", wolReady: "就绪", wolCheck: "请检查网络适配器", wolWifi: "仅 Wi-Fi", wolNone: "没有网络适配器", wolUnknown: "未知", wolMac: "唤醒地址（MAC）：{mac}", wolMagic: "在适配器的高级设置中打开“Wake on Magic Packet”（设备管理器）", wolPower: "允许适配器唤醒电脑：设备管理器 > 适配器 > 电源管理", wolArmed: "Windows 不允许适配器唤醒电脑（电源管理）", wolCable: "网线已拔出", wolFast: "快速启动已开启：从关机唤醒可能失败；从睡眠唤醒没问题", wolCableHint: "要从掌机唤醒电脑，请使用网线", r_ha: "Home Assistant", haOff: "已关闭", haNotConfigured: "在 Core > Gaming Mode 中设置服务器", haConnected: "已连接 · {host}", haConnecting: "正在连接…", haRefused: "{host} 拒绝登录", haUnreachable: "无法连接 {host}",
  },
  ja: {
    r_streamSleep: "ストリーミング後にスリープ", ssOff: "オフ", ssReady: "オン · {n} 分後", ssCounting: "{time} にスリープ（ここで誰かが遊ばない限り）", ssLast: "前回のスリープ {when}", r_wol: "Wake-on-LAN", wolReady: "準備完了", wolCheck: "ネットワークアダプターを確認してください", wolWifi: "Wi-Fi のみ", wolNone: "ネットワークアダプターがありません", wolUnknown: "不明", wolMac: "復帰用アドレス（MAC）：{mac}", wolMagic: "アダプターの詳細設定で「Wake on Magic Packet」をオンにします（デバイス マネージャー）", wolPower: "アダプターで PC を復帰できるようにします：デバイス マネージャー > アダプター > 電源の管理", wolArmed: "Windows がアダプターによる復帰を許可していません（電源の管理）", wolCable: "ネットワークケーブルが抜けています", wolFast: "高速スタートアップがオン：シャットダウンからの起動は失敗することがあります。スリープからの復帰は問題ありません", wolCableHint: "携帯機から PC を起こすにはネットワークケーブルを使ってください", r_ha: "Home Assistant", haOff: "オフ", haNotConfigured: "Core > Gaming Mode でサーバーを設定してください", haConnected: "接続済み · {host}", haConnecting: "接続しています…", haRefused: "{host} にログインを拒否されました", haUnreachable: "{host} に接続できません",
  },
  ko: {
    r_streamSleep: "스트리밍 후 절전", ssOff: "꺼짐", ssReady: "켜짐 · {n}분 후", ssCounting: "여기서 누가 플레이하지 않으면 {time}에 절전", ssLast: "마지막 절전 {when}", r_wol: "Wake-on-LAN", wolReady: "준비됨", wolCheck: "네트워크 어댑터를 확인하세요", wolWifi: "Wi-Fi만 있음", wolNone: "네트워크 어댑터 없음", wolUnknown: "알 수 없음", wolMac: "깨우기 주소(MAC): {mac}", wolMagic: "어댑터의 고급 설정에서 \"Wake on Magic Packet\"을 켜세요(장치 관리자)", wolPower: "어댑터가 PC를 깨울 수 있게 하세요: 장치 관리자 > 어댑터 > 전원 관리", wolArmed: "Windows가 어댑터의 PC 깨우기를 허용하지 않음(전원 관리)", wolCable: "네트워크 케이블 분리됨", wolFast: "빠른 시작이 켜져 있음: 종료 상태에서 깨우기는 실패할 수 있고, 절전에서는 됩니다", wolCableHint: "휴대용 기기에서 PC를 깨우려면 네트워크 케이블을 쓰세요", r_ha: "Home Assistant", haOff: "꺼짐", haNotConfigured: "Core > Gaming Mode에서 서버를 설정하세요", haConnected: "연결됨 · {host}", haConnecting: "연결하는 중…", haRefused: "{host}에서 로그인 거부", haUnreachable: "{host}에 연결할 수 없음",
  },
  hi: {
    r_streamSleep: "स्ट्रीमिंग के बाद स्लीप", ssOff: "बंद", ssReady: "चालू · {n} मिनट बाद", ssCounting: "{time} पर स्लीप, जब तक कोई यहाँ न खेले", ssLast: "पिछली बार स्लीप {when}", r_wol: "Wake-on-LAN", wolReady: "तैयार", wolCheck: "नेटवर्क एडैप्टर जाँचें", wolWifi: "सिर्फ़ Wi-Fi", wolNone: "कोई नेटवर्क एडैप्टर नहीं", wolUnknown: "अज्ञात", wolMac: "जगाने का पता (MAC): {mac}", wolMagic: "एडैप्टर की Advanced सेटिंग में \"Wake on Magic Packet\" चालू करें (Device Manager)", wolPower: "एडैप्टर को PC जगाने दें: Device Manager > एडैप्टर > Power Management", wolArmed: "Windows एडैप्टर को PC जगाने नहीं देता (Power Management)", wolCable: "नेटवर्क केबल निकली हुई है", wolFast: "फ़ास्ट स्टार्टअप चालू है: बंद PC को जगाना विफल हो सकता है; स्लीप से जगाना ठीक है", wolCableHint: "हैंडहेल्ड से PC जगाने के लिए नेटवर्क केबल लगाएँ", r_ha: "Home Assistant", haOff: "बंद", haNotConfigured: "Core > Gaming Mode में सर्वर सेट करें", haConnected: "जुड़ा · {host}", haConnecting: "जुड़ रहा है…", haRefused: "{host} ने लॉगिन ठुकराया", haUnreachable: "{host} तक नहीं पहुँच पा रहे",
  },
};
for (const [language, table] of Object.entries(batchTwoCopy)) Object.assign(copy[language] ?? {}, table);

// Jarvis (JARVIS.md): connected, not set up, Home Assistant unreachable, and how it answers.
const jarvisCopy: Record<string, Copy> = {
  en: { r_jarvis: "Jarvis", jvOff: "Off", jvNotSetUp: "Not set up", jvConnected: "Connected", jvReady: "Ready", jvHaDown: "Home Assistant unreachable", jvClaudeDown: "Claude API unreachable", jvToken: "Token refused", jvKey: "Key refused", jvAgent: "Agent not found", jvViaHa: "Through Home Assistant · {host}", jvViaClaude: "Through the Claude API", jvNoHelper: "Screen helper: needs the Anthropic key" },
  it: { r_jarvis: "Jarvis", jvOff: "Spento", jvNotSetUp: "Non configurato", jvConnected: "Collegato", jvReady: "Pronto", jvHaDown: "Home Assistant non raggiungibile", jvClaudeDown: "API di Claude non raggiungibile", jvToken: "Token rifiutato", jvKey: "Chiave rifiutata", jvAgent: "Agente non trovato", jvViaHa: "Tramite Home Assistant · {host}", jvViaClaude: "Tramite l'API di Claude", jvNoHelper: "Aiuto sullo schermo: serve la chiave di Anthropic" },
  es: { r_jarvis: "Jarvis", jvOff: "Desactivado", jvNotSetUp: "Sin configurar", jvConnected: "Conectado", jvReady: "Listo", jvHaDown: "Home Assistant no responde", jvClaudeDown: "La API de Claude no responde", jvToken: "Token rechazado", jvKey: "Clave rechazada", jvAgent: "Agente no encontrado", jvViaHa: "Mediante Home Assistant · {host}", jvViaClaude: "Mediante la API de Claude", jvNoHelper: "Ayuda en pantalla: necesita la clave de Anthropic" },
  fr: { r_jarvis: "Jarvis", jvOff: "Désactivé", jvNotSetUp: "Non configuré", jvConnected: "Connecté", jvReady: "Prêt", jvHaDown: "Home Assistant injoignable", jvClaudeDown: "API Claude injoignable", jvToken: "Jeton refusé", jvKey: "Clé refusée", jvAgent: "Agent introuvable", jvViaHa: "Via Home Assistant · {host}", jvViaClaude: "Via l'API Claude", jvNoHelper: "Aide à l'écran : il faut la clé Anthropic" },
  de: { r_jarvis: "Jarvis", jvOff: "Aus", jvNotSetUp: "Nicht eingerichtet", jvConnected: "Verbunden", jvReady: "Bereit", jvHaDown: "Home Assistant nicht erreichbar", jvClaudeDown: "Claude-API nicht erreichbar", jvToken: "Token abgelehnt", jvKey: "Schlüssel abgelehnt", jvAgent: "Agent nicht gefunden", jvViaHa: "Über Home Assistant · {host}", jvViaClaude: "Über die Claude-API", jvNoHelper: "Bildschirmhilfe: braucht den Anthropic-Schlüssel" },
  pt: { r_jarvis: "Jarvis", jvOff: "Desligado", jvNotSetUp: "Não configurado", jvConnected: "Conectado", jvReady: "Pronto", jvHaDown: "Home Assistant inacessível", jvClaudeDown: "API do Claude inacessível", jvToken: "Token recusado", jvKey: "Chave recusada", jvAgent: "Agente não encontrado", jvViaHa: "Pelo Home Assistant · {host}", jvViaClaude: "Pela API do Claude", jvNoHelper: "Ajuda na tela: precisa da chave da Anthropic" },
  uk: { r_jarvis: "Jarvis", jvOff: "Вимкнено", jvNotSetUp: "Не налаштовано", jvConnected: "Під’єднано", jvReady: "Готово", jvHaDown: "Home Assistant недоступний", jvClaudeDown: "API Claude недоступне", jvToken: "Токен відхилено", jvKey: "Ключ відхилено", jvAgent: "Агента не знайдено", jvViaHa: "Через Home Assistant · {host}", jvViaClaude: "Через API Claude", jvNoHelper: "Допомога з екраном: потрібен ключ Anthropic" },
  zh: { r_jarvis: "Jarvis", jvOff: "已关闭", jvNotSetUp: "未设置", jvConnected: "已连接", jvReady: "就绪", jvHaDown: "无法连接 Home Assistant", jvClaudeDown: "无法连接 Claude API", jvToken: "令牌被拒绝", jvKey: "密钥被拒绝", jvAgent: "找不到代理", jvViaHa: "通过 Home Assistant · {host}", jvViaClaude: "通过 Claude API", jvNoHelper: "屏幕助手：需要 Anthropic 密钥" },
  ja: { r_jarvis: "Jarvis", jvOff: "オフ", jvNotSetUp: "未設定", jvConnected: "接続済み", jvReady: "準備完了", jvHaDown: "Home Assistant に接続できません", jvClaudeDown: "Claude API に接続できません", jvToken: "トークンが拒否されました", jvKey: "キーが拒否されました", jvAgent: "エージェントが見つかりません", jvViaHa: "Home Assistant 経由 · {host}", jvViaClaude: "Claude API 経由", jvNoHelper: "画面ヘルパー：Anthropic のキーが必要です" },
  ko: { r_jarvis: "Jarvis", jvOff: "꺼짐", jvNotSetUp: "설정 안 됨", jvConnected: "연결됨", jvReady: "준비됨", jvHaDown: "Home Assistant에 연결할 수 없음", jvClaudeDown: "Claude API에 연결할 수 없음", jvToken: "토큰 거부됨", jvKey: "키 거부됨", jvAgent: "에이전트를 찾을 수 없음", jvViaHa: "Home Assistant 경유 · {host}", jvViaClaude: "Claude API 경유", jvNoHelper: "화면 도우미: Anthropic 키가 필요해요" },
  hi: { r_jarvis: "Jarvis", jvOff: "बंद", jvNotSetUp: "सेट नहीं है", jvConnected: "जुड़ा", jvReady: "तैयार", jvHaDown: "Home Assistant तक नहीं पहुँच पा रहे", jvClaudeDown: "Claude API तक नहीं पहुँच पा रहे", jvToken: "टोकन ठुकराया गया", jvKey: "कुंजी ठुकराई गई", jvAgent: "एजेंट नहीं मिला", jvViaHa: "Home Assistant से · {host}", jvViaClaude: "Claude API से", jvNoHelper: "स्क्रीन सहायक: Anthropic कुंजी चाहिए" },
  ru: { r_jarvis: "Jarvis", jvOff: "Выключено", jvNotSetUp: "Не настроено", jvConnected: "Подключено", jvReady: "Готово", jvHaDown: "Home Assistant недоступен", jvClaudeDown: "API Claude недоступен", jvToken: "Токен отклонён", jvKey: "Ключ отклонён", jvAgent: "Агент не найден", jvViaHa: "Через Home Assistant · {host}", jvViaClaude: "Через API Claude", jvNoHelper: "Помощь с экраном: нужен ключ Anthropic" },
};
for (const [language, table] of Object.entries(jarvisCopy)) Object.assign(copy[language] ?? {}, table);

// 3.3.5 (CONSOLE-GUARDS.md "Exiting games", "Back paddles", "Emulators"; EMULATOR-UPDATES.md): exiting games, the back
// paddles, emulator updates, one row per emulator and one hotkeys row per emulator. Emulator rows are titled with the
// emulator's own name.
const emuCopy: Record<string, Copy> = {
  en: {
    r_gameExit: "Exiting games", r_paddles: "Back paddles", r_emuUpdates: "Emulator updates", r_hotkeys: "Hotkeys · {name}",
    geWatching: "Watching", geClean: "{title} closed cleanly", geCleaned: "{title}: Core closed {n} leftover processes", geLeft: "{title} did not exit: {n} still running", geUntracked: "Steam lost track of {title}",
    geUntrackedDetail: "Steam no longer offers Exit Game for it. Use the Exit button below.", geNames: "Processes: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Not set in Steam's layout", bpUnknown: "Steam's layouts not found", bpDetail: "In Steam's controller layout, set L4 to A and R4 to B (the button below opens it; use the controller).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Desktop", bpSet: "set", bpUnset: "not set",
    euCurrent: "Up to date", euSoaking: "Waiting: {list}", euNeeds: "Needs you: {list}", euSoakItem: "{name} {version} ({n} days left)", euConfirm: "{name} {version}: confirm it once on the desktop (only GitHub's own digest vouches for this download)", euRolled: "{name}: the last update was rolled back", euNotOffered: "Updated by EmuDeck: {list}",
    emOk: "All set · {version}", emOkNoVersion: "All set", emCheck: "Check: {what}", emSettings: "settings", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Starts fullscreen", "k_exit-prompt": "No exit prompt", k_shaders: "Shaders prepared before starting", sYes: "yes", sNo: "no", sNoConfig: "start it once first",
    emRaIn: "RetroAchievements: signed in", emRaOut: "RetroAchievements: not signed in", emRaOff: "RetroAchievements: off", emBiosOk: "BIOS {system}: present", emBiosMissing: "BIOS {system}: missing", emBiosNone: "No BIOS needed", emVersion: "Version {version}", emRunning: "Running now: fixes wait until it closes",
    hkMatch: "Match the shared table", hkDrift: "Drifted: {list}", hkNoConfig: "Start it once, then Core applies them", hkUnsupported: "Can't: {reason}", hkCant: "Can't do: {list}", hkGuard: "a quit or clashing combo",
    "hr_keyboard-only": "its hotkeys are keyboard-only", "hr_no-save-states": "it has no save states", hr_unknown: "unknown emulator",
    fn_save: "save state", fn_load: "load state", "fn_slot-next": "next slot", "fn_slot-prev": "previous slot", "fn_fast-forward": "fast-forward", fn_rewind: "rewind", fn_pause: "pause", fn_menu: "emulator menu", fn_fps: "FPS display",
    aEmuFix: "Fix {name} settings", aEmuHotkeys: "Re-apply hotkeys to {name}", aEmuUpdate: "Update {name} now", aGameExit: "Exit {title}", aPaddles: "Open Steam's controller layout",
  },
  it: {
    r_gameExit: "Uscita dai giochi", r_paddles: "Tasti posteriori", r_emuUpdates: "Aggiornamenti emulatori", r_hotkeys: "Scorciatoie · {name}",
    geWatching: "In osservazione", geClean: "{title} chiuso correttamente", geCleaned: "{title}: Core ha chiuso {n} processi rimasti", geLeft: "{title} non si è chiuso: {n} ancora attivi", geUntracked: "Steam ha perso traccia di {title}",
    geUntrackedDetail: "Steam non offre più Esci dal gioco. Usa il pulsante Esci qui sotto.", geNames: "Processi: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Non impostati nel layout di Steam", bpUnknown: "Layout di Steam non trovati", bpDetail: "Nel layout del controller di Steam imposta L4 su A e R4 su B (il pulsante qui sotto lo apre; usa il controller).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Desktop", bpSet: "impostati", bpUnset: "non impostati",
    euCurrent: "Aggiornati", euSoaking: "In attesa: {list}", euNeeds: "Serve te: {list}", euSoakItem: "{name} {version} (mancano {n} giorni)", euConfirm: "{name} {version}: confermalo una volta sul desktop (lo garantisce solo l'impronta di GitHub)", euRolled: "{name}: l'ultimo aggiornamento è stato annullato", euNotOffered: "Aggiornati da EmuDeck: {list}",
    emOk: "Tutto a posto · {version}", emOkNoVersion: "Tutto a posto", emCheck: "Da controllare: {what}", emSettings: "impostazioni", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Si avvia a schermo intero", "k_exit-prompt": "Nessuna conferma all'uscita", k_shaders: "Shader preparati prima di avviare", sYes: "sì", sNo: "no", sNoConfig: "avvialo prima una volta",
    emRaIn: "RetroAchievements: accesso eseguito", emRaOut: "RetroAchievements: accesso non eseguito", emRaOff: "RetroAchievements: spento", emBiosOk: "BIOS {system}: presente", emBiosMissing: "BIOS {system}: mancante", emBiosNone: "Nessun BIOS necessario", emVersion: "Versione {version}", emRunning: "In esecuzione: le correzioni aspettano che si chiuda",
    hkMatch: "Uguali alla tabella comune", hkDrift: "Diverse: {list}", hkNoConfig: "Avvialo una volta, poi Core le applica", hkUnsupported: "Non possibile: {reason}", hkCant: "Non può: {list}", hkGuard: "una combinazione di uscita o in conflitto",
    "hr_keyboard-only": "le sue scorciatoie sono solo da tastiera", "hr_no-save-states": "non ha salvataggi rapidi", hr_unknown: "emulatore sconosciuto",
    fn_save: "salva stato", fn_load: "carica stato", "fn_slot-next": "slot successivo", "fn_slot-prev": "slot precedente", "fn_fast-forward": "avanti veloce", fn_rewind: "riavvolgi", fn_pause: "pausa", fn_menu: "menu dell'emulatore", fn_fps: "indicatore FPS",
    aEmuFix: "Correggi le impostazioni di {name}", aEmuHotkeys: "Riapplica le scorciatoie a {name}", aEmuUpdate: "Aggiorna {name} ora", aGameExit: "Esci da {title}", aPaddles: "Apri il layout del controller di Steam",
  },
  es: {
    r_gameExit: "Salir de los juegos", r_paddles: "Botones traseros", r_emuUpdates: "Actualizaciones de emuladores", r_hotkeys: "Atajos · {name}",
    geWatching: "Vigilando", geClean: "{title} se cerró bien", geCleaned: "{title}: Core cerró {n} procesos sobrantes", geLeft: "{title} no se cerró: {n} siguen abiertos", geUntracked: "Steam perdió el rastro de {title}",
    geUntrackedDetail: "Steam ya no ofrece Salir del juego. Usa el botón Salir de abajo.", geNames: "Procesos: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Sin asignar en el diseño de Steam", bpUnknown: "No se encontraron los diseños de Steam", bpDetail: "En el diseño del mando de Steam asigna A a L4 y B a R4 (el botón de abajo lo abre; usa el mando).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Escritorio", bpSet: "asignados", bpUnset: "sin asignar",
    euCurrent: "Al día", euSoaking: "En espera: {list}", euNeeds: "Te necesita: {list}", euSoakItem: "{name} {version} (faltan {n} días)", euConfirm: "{name} {version}: confírmalo una vez en el escritorio (solo lo avala el resumen de GitHub)", euRolled: "{name}: la última actualización se deshizo", euNotOffered: "Los actualiza EmuDeck: {list}",
    emOk: "Todo listo · {version}", emOkNoVersion: "Todo listo", emCheck: "Revisar: {what}", emSettings: "ajustes", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Arranca en pantalla completa", "k_exit-prompt": "Sin confirmación al salir", k_shaders: "Sombreadores preparados antes de empezar", sYes: "sí", sNo: "no", sNoConfig: "ábrelo antes una vez",
    emRaIn: "RetroAchievements: sesión iniciada", emRaOut: "RetroAchievements: sin sesión", emRaOff: "RetroAchievements: desactivado", emBiosOk: "BIOS {system}: presente", emBiosMissing: "BIOS {system}: falta", emBiosNone: "No necesita BIOS", emVersion: "Versión {version}", emRunning: "En marcha: los arreglos esperan a que se cierre",
    hkMatch: "Iguales a la tabla común", hkDrift: "Diferentes: {list}", hkNoConfig: "Ábrelo una vez y Core los aplica", hkUnsupported: "No puede: {reason}", hkCant: "No puede: {list}", hkGuard: "una combinación de salida o en conflicto",
    "hr_keyboard-only": "sus atajos son solo de teclado", "hr_no-save-states": "no tiene guardados rápidos", hr_unknown: "emulador desconocido",
    fn_save: "guardar estado", fn_load: "cargar estado", "fn_slot-next": "ranura siguiente", "fn_slot-prev": "ranura anterior", "fn_fast-forward": "avance rápido", fn_rewind: "rebobinar", fn_pause: "pausa", fn_menu: "menú del emulador", fn_fps: "indicador de FPS",
    aEmuFix: "Corregir ajustes de {name}", aEmuHotkeys: "Volver a aplicar atajos a {name}", aEmuUpdate: "Actualizar {name} ahora", aGameExit: "Salir de {title}", aPaddles: "Abrir el diseño del mando de Steam",
  },
  fr: {
    r_gameExit: "Quitter les jeux", r_paddles: "Palettes arrière", r_emuUpdates: "Mises à jour des émulateurs", r_hotkeys: "Raccourcis · {name}",
    geWatching: "Surveillance", geClean: "{title} s'est bien fermé", geCleaned: "{title} : Core a fermé {n} processus restants", geLeft: "{title} ne s'est pas fermé : {n} encore actifs", geUntracked: "Steam a perdu la trace de {title}",
    geUntrackedDetail: "Steam ne propose plus Quitter le jeu. Utilisez le bouton Quitter ci-dessous.", geNames: "Processus : {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Non réglées dans la configuration Steam", bpUnknown: "Configurations Steam introuvables", bpDetail: "Dans la configuration de manette Steam, réglez L4 sur A et R4 sur B (le bouton ci-dessous l'ouvre ; utilisez la manette).", bpLayout: "{layout} : {state}", bpBig: "Big Picture", bpDesktop: "Bureau", bpSet: "réglées", bpUnset: "non réglées",
    euCurrent: "À jour", euSoaking: "En attente : {list}", euNeeds: "Votre avis : {list}", euSoakItem: "{name} {version} (encore {n} jours)", euConfirm: "{name} {version} : confirmez une fois sur le bureau (seule l'empreinte de GitHub garantit ce téléchargement)", euRolled: "{name} : la dernière mise à jour a été annulée", euNotOffered: "Mis à jour par EmuDeck : {list}",
    emOk: "Tout est prêt · {version}", emOkNoVersion: "Tout est prêt", emCheck: "À vérifier : {what}", emSettings: "réglages", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Démarre en plein écran", "k_exit-prompt": "Pas de confirmation pour quitter", k_shaders: "Shaders préparés avant le lancement", sYes: "oui", sNo: "non", sNoConfig: "lancez-le d'abord une fois",
    emRaIn: "RetroAchievements : connecté", emRaOut: "RetroAchievements : non connecté", emRaOff: "RetroAchievements : désactivé", emBiosOk: "BIOS {system} : présent", emBiosMissing: "BIOS {system} : manquant", emBiosNone: "Aucun BIOS nécessaire", emVersion: "Version {version}", emRunning: "En cours : les corrections attendent sa fermeture",
    hkMatch: "Conformes au tableau commun", hkDrift: "Différents : {list}", hkNoConfig: "Lancez-le une fois, puis Core les applique", hkUnsupported: "Impossible : {reason}", hkCant: "Ne peut pas : {list}", hkGuard: "une combinaison pour quitter ou en conflit",
    "hr_keyboard-only": "ses raccourcis sont au clavier uniquement", "hr_no-save-states": "il n'a pas de sauvegardes instantanées", hr_unknown: "émulateur inconnu",
    fn_save: "sauvegarde d'état", fn_load: "chargement d'état", "fn_slot-next": "emplacement suivant", "fn_slot-prev": "emplacement précédent", "fn_fast-forward": "avance rapide", fn_rewind: "retour arrière", fn_pause: "pause", fn_menu: "menu de l'émulateur", fn_fps: "affichage des FPS",
    aEmuFix: "Corriger les réglages de {name}", aEmuHotkeys: "Réappliquer les raccourcis à {name}", aEmuUpdate: "Mettre à jour {name} maintenant", aGameExit: "Quitter {title}", aPaddles: "Ouvrir la configuration de manette Steam",
  },
  de: {
    r_gameExit: "Spiele beenden", r_paddles: "Rücktasten", r_emuUpdates: "Emulator-Updates", r_hotkeys: "Tastenkürzel · {name}",
    geWatching: "Wird beobachtet", geClean: "{title} sauber beendet", geCleaned: "{title}: Core hat {n} übrige Prozesse beendet", geLeft: "{title} wurde nicht beendet: {n} laufen noch", geUntracked: "Steam hat {title} aus den Augen verloren",
    geUntrackedDetail: "Steam bietet „Spiel beenden“ dafür nicht mehr an. Nutze die Beenden-Taste unten.", geNames: "Prozesse: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Im Steam-Layout nicht belegt", bpUnknown: "Steam-Layouts nicht gefunden", bpDetail: "Belege im Controller-Layout von Steam L4 mit A und R4 mit B (die Taste unten öffnet es; mit dem Controller).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Desktop", bpSet: "belegt", bpUnset: "nicht belegt",
    euCurrent: "Aktuell", euSoaking: "Wartet: {list}", euNeeds: "Braucht dich: {list}", euSoakItem: "{name} {version} (noch {n} Tage)", euConfirm: "{name} {version}: einmal am Desktop bestätigen (nur GitHubs eigener Hash bürgt für diesen Download)", euRolled: "{name}: das letzte Update wurde zurückgenommen", euNotOffered: "Aktualisiert EmuDeck: {list}",
    emOk: "Alles bereit · {version}", emOkNoVersion: "Alles bereit", emCheck: "Prüfen: {what}", emSettings: "Einstellungen", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Startet im Vollbild", "k_exit-prompt": "Keine Rückfrage beim Beenden", k_shaders: "Shader vor dem Start vorbereitet", sYes: "ja", sNo: "nein", sNoConfig: "erst einmal starten",
    emRaIn: "RetroAchievements: angemeldet", emRaOut: "RetroAchievements: nicht angemeldet", emRaOff: "RetroAchievements: aus", emBiosOk: "BIOS {system}: vorhanden", emBiosMissing: "BIOS {system}: fehlt", emBiosNone: "Kein BIOS nötig", emVersion: "Version {version}", emRunning: "Läuft gerade: Korrekturen warten, bis es geschlossen ist",
    hkMatch: "Wie in der gemeinsamen Tabelle", hkDrift: "Abweichend: {list}", hkNoConfig: "Einmal starten, dann setzt Core sie", hkUnsupported: "Geht nicht: {reason}", hkCant: "Kann nicht: {list}", hkGuard: "eine Beenden- oder doppelte Kombination",
    "hr_keyboard-only": "seine Tastenkürzel gehen nur mit der Tastatur", "hr_no-save-states": "es hat keine Speicherstände", hr_unknown: "unbekannter Emulator",
    fn_save: "Zustand speichern", fn_load: "Zustand laden", "fn_slot-next": "nächster Platz", "fn_slot-prev": "vorheriger Platz", "fn_fast-forward": "Vorspulen", fn_rewind: "Zurückspulen", fn_pause: "Pause", fn_menu: "Emulatormenü", fn_fps: "FPS-Anzeige",
    aEmuFix: "Einstellungen von {name} korrigieren", aEmuHotkeys: "Tastenkürzel für {name} neu setzen", aEmuUpdate: "{name} jetzt aktualisieren", aGameExit: "{title} beenden", aPaddles: "Steam-Controller-Layout öffnen",
  },
  pt: {
    r_gameExit: "Sair dos jogos", r_paddles: "Botões traseiros", r_emuUpdates: "Atualizações de emuladores", r_hotkeys: "Atalhos · {name}",
    geWatching: "Observando", geClean: "{title} fechou corretamente", geCleaned: "{title}: o Core fechou {n} processos restantes", geLeft: "{title} não fechou: {n} ainda abertos", geUntracked: "O Steam perdeu o rastro de {title}",
    geUntrackedDetail: "O Steam não oferece mais Sair do jogo. Use o botão Sair abaixo.", geNames: "Processos: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Não definidos no layout do Steam", bpUnknown: "Layouts do Steam não encontrados", bpDetail: "No layout do controle no Steam, defina L4 como A e R4 como B (o botão abaixo abre; use o controle).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Área de trabalho", bpSet: "definidos", bpUnset: "não definidos",
    euCurrent: "Atualizados", euSoaking: "Aguardando: {list}", euNeeds: "Precisa de você: {list}", euSoakItem: "{name} {version} (faltam {n} dias)", euConfirm: "{name} {version}: confirme uma vez na área de trabalho (só o resumo do próprio GitHub garante este download)", euRolled: "{name}: a última atualização foi desfeita", euNotOffered: "Atualizados pelo EmuDeck: {list}",
    emOk: "Tudo pronto · {version}", emOkNoVersion: "Tudo pronto", emCheck: "Verificar: {what}", emSettings: "configurações", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Abre em tela cheia", "k_exit-prompt": "Sem confirmação ao sair", k_shaders: "Shaders preparados antes de iniciar", sYes: "sim", sNo: "não", sNoConfig: "abra-o uma vez antes",
    emRaIn: "RetroAchievements: conectado", emRaOut: "RetroAchievements: não conectado", emRaOff: "RetroAchievements: desligado", emBiosOk: "BIOS {system}: presente", emBiosMissing: "BIOS {system}: faltando", emBiosNone: "Não precisa de BIOS", emVersion: "Versão {version}", emRunning: "Em execução: as correções esperam ele fechar",
    hkMatch: "Iguais à tabela comum", hkDrift: "Diferentes: {list}", hkNoConfig: "Abra-o uma vez e o Core os aplica", hkUnsupported: "Não dá: {reason}", hkCant: "Não faz: {list}", hkGuard: "uma combinação de saída ou em conflito",
    "hr_keyboard-only": "os atalhos dele são só de teclado", "hr_no-save-states": "ele não tem save states", hr_unknown: "emulador desconhecido",
    fn_save: "salvar estado", fn_load: "carregar estado", "fn_slot-next": "próximo slot", "fn_slot-prev": "slot anterior", "fn_fast-forward": "avanço rápido", fn_rewind: "rebobinar", fn_pause: "pausa", fn_menu: "menu do emulador", fn_fps: "indicador de FPS",
    aEmuFix: "Corrigir configurações do {name}", aEmuHotkeys: "Reaplicar atalhos no {name}", aEmuUpdate: "Atualizar {name} agora", aGameExit: "Sair de {title}", aPaddles: "Abrir o layout do controle no Steam",
  },
  uk: {
    r_gameExit: "Вихід з ігор", r_paddles: "Задні кнопки", r_emuUpdates: "Оновлення емуляторів", r_hotkeys: "Гарячі клавіші · {name}",
    geWatching: "Спостереження", geClean: "{title} закрито коректно", geCleaned: "{title}: Core закрив {n} залишкових процесів", geLeft: "{title} не закрився: ще працює {n}", geUntracked: "Steam втратив стеження за {title}",
    geUntrackedDetail: "Steam більше не пропонує «Вийти з гри». Скористайтеся кнопкою «Вийти» нижче.", geNames: "Процеси: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Не призначено в розкладці Steam", bpUnknown: "Розкладки Steam не знайдено", bpDetail: "У розкладці контролера Steam призначте L4 на A і R4 на B (кнопка нижче відкриває її; використовуйте контролер).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Робочий стіл", bpSet: "призначено", bpUnset: "не призначено",
    euCurrent: "Актуальні", euSoaking: "Очікують: {list}", euNeeds: "Потрібні ви: {list}", euSoakItem: "{name} {version} (залишилось днів: {n})", euConfirm: "{name} {version}: підтвердьте один раз на робочому столі (за це завантаження ручається лише відбиток GitHub)", euRolled: "{name}: останнє оновлення скасовано", euNotOffered: "Оновлює EmuDeck: {list}",
    emOk: "Усе готово · {version}", emOkNoVersion: "Усе готово", emCheck: "Перевірити: {what}", emSettings: "налаштування", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Запуск на весь екран", "k_exit-prompt": "Без підтвердження виходу", k_shaders: "Шейдери готуються перед запуском", sYes: "так", sNo: "ні", sNoConfig: "спершу запустіть один раз",
    emRaIn: "RetroAchievements: вхід виконано", emRaOut: "RetroAchievements: вхід не виконано", emRaOff: "RetroAchievements: вимкнено", emBiosOk: "BIOS {system}: є", emBiosMissing: "BIOS {system}: немає", emBiosNone: "BIOS не потрібен", emVersion: "Версія {version}", emRunning: "Зараз працює: виправлення чекають, доки він закриється",
    hkMatch: "Збігаються зі спільною таблицею", hkDrift: "Відрізняються: {list}", hkNoConfig: "Запустіть один раз, потім Core їх застосує", hkUnsupported: "Неможливо: {reason}", hkCant: "Не вміє: {list}", hkGuard: "комбінація виходу або конфлікт",
    "hr_keyboard-only": "його гарячі клавіші лише для клавіатури", "hr_no-save-states": "у нього немає збережень стану", hr_unknown: "невідомий емулятор",
    fn_save: "зберегти стан", fn_load: "завантажити стан", "fn_slot-next": "наступний слот", "fn_slot-prev": "попередній слот", "fn_fast-forward": "прискорення", fn_rewind: "перемотування", fn_pause: "пауза", fn_menu: "меню емулятора", fn_fps: "показ FPS",
    aEmuFix: "Виправити налаштування {name}", aEmuHotkeys: "Знову застосувати гарячі клавіші до {name}", aEmuUpdate: "Оновити {name} зараз", aGameExit: "Вийти з {title}", aPaddles: "Відкрити розкладку контролера Steam",
  },
  ru: {
    r_gameExit: "Выход из игр", r_paddles: "Задние кнопки", r_emuUpdates: "Обновления эмуляторов", r_hotkeys: "Горячие клавиши · {name}",
    geWatching: "Наблюдение", geClean: "{title} закрыта корректно", geCleaned: "{title}: Core закрыл {n} оставшихся процессов", geLeft: "{title} не закрылась: ещё работает {n}", geUntracked: "Steam потерял {title} из виду",
    geUntrackedDetail: "Steam больше не предлагает «Выйти из игры». Используйте кнопку «Выйти» ниже.", geNames: "Процессы: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Не назначены в раскладке Steam", bpUnknown: "Раскладки Steam не найдены", bpDetail: "В раскладке контроллера Steam назначьте L4 на A и R4 на B (кнопка ниже открывает её; используйте контроллер).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "Рабочий стол", bpSet: "назначены", bpUnset: "не назначены",
    euCurrent: "Актуальны", euSoaking: "Ожидают: {list}", euNeeds: "Нужны вы: {list}", euSoakItem: "{name} {version} (осталось дней: {n})", euConfirm: "{name} {version}: подтвердите один раз на рабочем столе (за эту загрузку ручается только отпечаток GitHub)", euRolled: "{name}: последнее обновление отменено", euNotOffered: "Обновляет EmuDeck: {list}",
    emOk: "Всё готово · {version}", emOkNoVersion: "Всё готово", emCheck: "Проверить: {what}", emSettings: "настройки", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "Запуск во весь экран", "k_exit-prompt": "Без подтверждения выхода", k_shaders: "Шейдеры готовятся перед запуском", sYes: "да", sNo: "нет", sNoConfig: "сначала запустите один раз",
    emRaIn: "RetroAchievements: вход выполнен", emRaOut: "RetroAchievements: вход не выполнен", emRaOff: "RetroAchievements: выключено", emBiosOk: "BIOS {system}: есть", emBiosMissing: "BIOS {system}: нет", emBiosNone: "BIOS не нужен", emVersion: "Версия {version}", emRunning: "Сейчас работает: исправления ждут, пока он закроется",
    hkMatch: "Совпадают с общей таблицей", hkDrift: "Отличаются: {list}", hkNoConfig: "Запустите один раз, затем Core их применит", hkUnsupported: "Невозможно: {reason}", hkCant: "Не умеет: {list}", hkGuard: "комбинация выхода или конфликт",
    "hr_keyboard-only": "его горячие клавиши только для клавиатуры", "hr_no-save-states": "у него нет сохранений состояния", hr_unknown: "неизвестный эмулятор",
    fn_save: "сохранить состояние", fn_load: "загрузить состояние", "fn_slot-next": "следующий слот", "fn_slot-prev": "предыдущий слот", "fn_fast-forward": "ускорение", fn_rewind: "перемотка", fn_pause: "пауза", fn_menu: "меню эмулятора", fn_fps: "показ FPS",
    aEmuFix: "Исправить настройки {name}", aEmuHotkeys: "Снова применить горячие клавиши к {name}", aEmuUpdate: "Обновить {name} сейчас", aGameExit: "Выйти из {title}", aPaddles: "Открыть раскладку контроллера Steam",
  },
  zh: {
    r_gameExit: "退出游戏", r_paddles: "背键", r_emuUpdates: "模拟器更新", r_hotkeys: "快捷键 · {name}",
    geWatching: "监视中", geClean: "{title} 已正常关闭", geCleaned: "{title}：Core 关闭了 {n} 个残留进程", geLeft: "{title} 没有退出：仍有 {n} 个在运行", geUntracked: "Steam 已失去对 {title} 的跟踪",
    geUntrackedDetail: "Steam 不再为它提供“退出游戏”。请使用下方的退出按钮。", geNames: "进程：{list}",
    bpIn: "L4 = A，R4 = B", bpNot: "Steam 布局中未设置", bpUnknown: "未找到 Steam 布局", bpDetail: "在 Steam 的控制器布局中把 L4 设为 A、R4 设为 B（下方按钮可打开；用手柄操作）。", bpLayout: "{layout}：{state}", bpBig: "Big Picture", bpDesktop: "桌面", bpSet: "已设置", bpUnset: "未设置",
    euCurrent: "已是最新", euSoaking: "等待中：{list}", euNeeds: "需要你处理：{list}", euSoakItem: "{name} {version}（还剩 {n} 天）", euConfirm: "{name} {version}：请在桌面确认一次（此下载仅有 GitHub 自身的摘要作保证）", euRolled: "{name}：上次更新已回滚", euNotOffered: "由 EmuDeck 更新：{list}",
    emOk: "一切就绪 · {version}", emOkNoVersion: "一切就绪", emCheck: "需检查：{what}", emSettings: "设置", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "以全屏启动", "k_exit-prompt": "退出时不确认", k_shaders: "启动前预编译着色器", sYes: "是", sNo: "否", sNoConfig: "请先启动一次",
    emRaIn: "RetroAchievements：已登录", emRaOut: "RetroAchievements：未登录", emRaOff: "RetroAchievements：已关闭", emBiosOk: "BIOS {system}：已有", emBiosMissing: "BIOS {system}：缺失", emBiosNone: "无需 BIOS", emVersion: "版本 {version}", emRunning: "正在运行：修复会等它关闭后进行",
    hkMatch: "与通用表一致", hkDrift: "不一致：{list}", hkNoConfig: "先启动一次，之后 Core 会应用", hkUnsupported: "无法：{reason}", hkCant: "不支持：{list}", hkGuard: "退出或冲突的组合键",
    "hr_keyboard-only": "它的快捷键只能用键盘", "hr_no-save-states": "它没有即时存档", hr_unknown: "未知模拟器",
    fn_save: "即时存档", fn_load: "读取存档", "fn_slot-next": "下一个存档位", "fn_slot-prev": "上一个存档位", "fn_fast-forward": "快进", fn_rewind: "倒带", fn_pause: "暂停", fn_menu: "模拟器菜单", fn_fps: "FPS 显示",
    aEmuFix: "修复 {name} 的设置", aEmuHotkeys: "重新为 {name} 应用快捷键", aEmuUpdate: "立即更新 {name}", aGameExit: "退出 {title}", aPaddles: "打开 Steam 控制器布局",
  },
  ja: {
    r_gameExit: "ゲームの終了", r_paddles: "背面ボタン", r_emuUpdates: "エミュレーターの更新", r_hotkeys: "ホットキー · {name}",
    geWatching: "監視中", geClean: "{title} は正常に閉じました", geCleaned: "{title}：Core が残ったプロセスを {n} 個閉じました", geLeft: "{title} が終了していません：{n} 個が実行中", geUntracked: "Steam が {title} を見失いました",
    geUntrackedDetail: "Steam はこのゲームの「ゲームを終了」を出さなくなりました。下の終了ボタンを使ってください。", geNames: "プロセス：{list}",
    bpIn: "L4 = A、R4 = B", bpNot: "Steam のレイアウトで未設定", bpUnknown: "Steam のレイアウトが見つかりません", bpDetail: "Steam のコントローラーレイアウトで L4 を A、R4 を B に設定してください（下のボタンで開きます。コントローラーで操作）。", bpLayout: "{layout}：{state}", bpBig: "Big Picture", bpDesktop: "デスクトップ", bpSet: "設定済み", bpUnset: "未設定",
    euCurrent: "最新", euSoaking: "待機中：{list}", euNeeds: "確認が必要：{list}", euSoakItem: "{name} {version}（残り {n} 日）", euConfirm: "{name} {version}：デスクトップで一度確認してください（このダウンロードを保証するのは GitHub 自身のダイジェストだけです）", euRolled: "{name}：前回の更新は元に戻されました", euNotOffered: "EmuDeck が更新：{list}",
    emOk: "準備完了 · {version}", emOkNoVersion: "準備完了", emCheck: "確認：{what}", emSettings: "設定", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "全画面で起動", "k_exit-prompt": "終了時の確認なし", k_shaders: "起動前にシェーダーを準備", sYes: "はい", sNo: "いいえ", sNoConfig: "先に一度起動してください",
    emRaIn: "RetroAchievements：サインイン済み", emRaOut: "RetroAchievements：未サインイン", emRaOff: "RetroAchievements：オフ", emBiosOk: "BIOS {system}：あり", emBiosMissing: "BIOS {system}：なし", emBiosNone: "BIOS は不要", emVersion: "バージョン {version}", emRunning: "実行中：修正は終了するまで待ちます",
    hkMatch: "共通の表どおり", hkDrift: "異なる：{list}", hkNoConfig: "一度起動すると Core が適用します", hkUnsupported: "不可：{reason}", hkCant: "できないこと：{list}", hkGuard: "終了または重複する組み合わせ",
    "hr_keyboard-only": "ホットキーがキーボード専用です", "hr_no-save-states": "ステートセーブがありません", hr_unknown: "不明なエミュレーター",
    fn_save: "ステートセーブ", fn_load: "ステートロード", "fn_slot-next": "次のスロット", "fn_slot-prev": "前のスロット", "fn_fast-forward": "早送り", fn_rewind: "巻き戻し", fn_pause: "一時停止", fn_menu: "エミュレーターのメニュー", fn_fps: "FPS 表示",
    aEmuFix: "{name} の設定を修正", aEmuHotkeys: "{name} にホットキーを再適用", aEmuUpdate: "{name} を今すぐ更新", aGameExit: "{title} を終了", aPaddles: "Steam のコントローラーレイアウトを開く",
  },
  ko: {
    r_gameExit: "게임 종료", r_paddles: "후면 버튼", r_emuUpdates: "에뮬레이터 업데이트", r_hotkeys: "단축키 · {name}",
    geWatching: "지켜보는 중", geClean: "{title}이(가) 깔끔하게 닫혔어요", geCleaned: "{title}: Core가 남은 프로세스 {n}개를 닫았어요", geLeft: "{title}이(가) 종료되지 않았어요: {n}개 실행 중", geUntracked: "Steam이 {title}을(를) 놓쳤어요",
    geUntrackedDetail: "Steam이 더 이상 게임 종료를 제공하지 않아요. 아래 종료 버튼을 쓰세요.", geNames: "프로세스: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Steam 레이아웃에 설정 안 됨", bpUnknown: "Steam 레이아웃을 찾을 수 없음", bpDetail: "Steam 컨트롤러 레이아웃에서 L4를 A, R4를 B로 설정하세요(아래 버튼으로 열기, 컨트롤러로 조작).", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "데스크톱", bpSet: "설정됨", bpUnset: "설정 안 됨",
    euCurrent: "최신", euSoaking: "대기 중: {list}", euNeeds: "확인 필요: {list}", euSoakItem: "{name} {version}({n}일 남음)", euConfirm: "{name} {version}: 데스크톱에서 한 번 확인하세요(이 다운로드는 GitHub 자체 다이제스트만 보증해요)", euRolled: "{name}: 지난 업데이트를 되돌렸어요", euNotOffered: "EmuDeck이 업데이트: {list}",
    emOk: "모두 준비됨 · {version}", emOkNoVersion: "모두 준비됨", emCheck: "확인: {what}", emSettings: "설정", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "전체 화면으로 시작", "k_exit-prompt": "종료 확인 없음", k_shaders: "시작 전에 셰이더 준비", sYes: "예", sNo: "아니요", sNoConfig: "먼저 한 번 실행하세요",
    emRaIn: "RetroAchievements: 로그인됨", emRaOut: "RetroAchievements: 로그인 안 됨", emRaOff: "RetroAchievements: 꺼짐", emBiosOk: "BIOS {system}: 있음", emBiosMissing: "BIOS {system}: 없음", emBiosNone: "BIOS 필요 없음", emVersion: "버전 {version}", emRunning: "실행 중: 수정은 닫힌 뒤에 해요",
    hkMatch: "공통 표와 같음", hkDrift: "다름: {list}", hkNoConfig: "한 번 실행하면 Core가 적용해요", hkUnsupported: "불가: {reason}", hkCant: "못 하는 것: {list}", hkGuard: "종료 또는 겹치는 조합",
    "hr_keyboard-only": "단축키가 키보드 전용이에요", "hr_no-save-states": "세이브 스테이트가 없어요", hr_unknown: "알 수 없는 에뮬레이터",
    fn_save: "상태 저장", fn_load: "상태 불러오기", "fn_slot-next": "다음 슬롯", "fn_slot-prev": "이전 슬롯", "fn_fast-forward": "빨리 감기", fn_rewind: "되감기", fn_pause: "일시 정지", fn_menu: "에뮬레이터 메뉴", fn_fps: "FPS 표시",
    aEmuFix: "{name} 설정 고치기", aEmuHotkeys: "{name}에 단축키 다시 적용", aEmuUpdate: "지금 {name} 업데이트", aGameExit: "{title} 종료", aPaddles: "Steam 컨트롤러 레이아웃 열기",
  },
  hi: {
    r_gameExit: "गेम से बाहर निकलना", r_paddles: "पीछे के बटन", r_emuUpdates: "एम्युलेटर अपडेट", r_hotkeys: "हॉटकी · {name}",
    geWatching: "नज़र रखी जा रही है", geClean: "{title} ठीक से बंद हुआ", geCleaned: "{title}: Core ने बचे हुए {n} प्रोसेस बंद किए", geLeft: "{title} बंद नहीं हुआ: {n} अब भी चल रहे हैं", geUntracked: "Steam ने {title} का ट्रैक खो दिया",
    geUntrackedDetail: "Steam अब इसके लिए गेम से बाहर निकलें नहीं देता। नीचे का बाहर निकलें बटन इस्तेमाल करें।", geNames: "प्रोसेस: {list}",
    bpIn: "L4 = A, R4 = B", bpNot: "Steam लेआउट में सेट नहीं", bpUnknown: "Steam लेआउट नहीं मिले", bpDetail: "Steam के कंट्रोलर लेआउट में L4 को A और R4 को B पर सेट करें (नीचे का बटन इसे खोलता है; कंट्रोलर से चलाएँ)।", bpLayout: "{layout}: {state}", bpBig: "Big Picture", bpDesktop: "डेस्कटॉप", bpSet: "सेट", bpUnset: "सेट नहीं",
    euCurrent: "अप टू डेट", euSoaking: "इंतज़ार में: {list}", euNeeds: "आपकी ज़रूरत: {list}", euSoakItem: "{name} {version} ({n} दिन बाकी)", euConfirm: "{name} {version}: डेस्कटॉप पर एक बार पुष्टि करें (इस डाउनलोड की गारंटी सिर्फ़ GitHub का अपना डाइजेस्ट देता है)", euRolled: "{name}: पिछला अपडेट वापस लिया गया", euNotOffered: "EmuDeck अपडेट करता है: {list}",
    emOk: "सब तैयार · {version}", emOkNoVersion: "सब तैयार", emCheck: "जाँचें: {what}", emSettings: "सेटिंग्स", emRa: "RetroAchievements", emBios: "BIOS",
    k_fullscreen: "फ़ुलस्क्रीन में शुरू होता है", "k_exit-prompt": "बाहर निकलने पर पुष्टि नहीं", k_shaders: "शुरू होने से पहले शेडर तैयार", sYes: "हाँ", sNo: "नहीं", sNoConfig: "पहले एक बार चलाएँ",
    emRaIn: "RetroAchievements: साइन इन", emRaOut: "RetroAchievements: साइन इन नहीं", emRaOff: "RetroAchievements: बंद", emBiosOk: "BIOS {system}: मौजूद", emBiosMissing: "BIOS {system}: नहीं है", emBiosNone: "BIOS की ज़रूरत नहीं", emVersion: "वर्ज़न {version}", emRunning: "अभी चल रहा है: सुधार इसके बंद होने तक रुकेंगे",
    hkMatch: "साझा टेबल जैसी", hkDrift: "अलग: {list}", hkNoConfig: "एक बार चलाएँ, फिर Core इन्हें लगाएगा", hkUnsupported: "संभव नहीं: {reason}", hkCant: "नहीं कर सकता: {list}", hkGuard: "बाहर निकलने वाला या टकराता कॉम्बो",
    "hr_keyboard-only": "इसकी हॉटकी सिर्फ़ कीबोर्ड से चलती हैं", "hr_no-save-states": "इसमें सेव स्टेट नहीं हैं", hr_unknown: "अनजान एम्युलेटर",
    fn_save: "स्टेट सेव", fn_load: "स्टेट लोड", "fn_slot-next": "अगला स्लॉट", "fn_slot-prev": "पिछला स्लॉट", "fn_fast-forward": "फ़ास्ट-फ़ॉरवर्ड", fn_rewind: "रिवाइंड", fn_pause: "रोकें", fn_menu: "एम्युलेटर मेन्यू", fn_fps: "FPS दिखाएँ",
    aEmuFix: "{name} की सेटिंग्स ठीक करें", aEmuHotkeys: "{name} पर हॉटकी फिर से लगाएँ", aEmuUpdate: "{name} अभी अपडेट करें", aGameExit: "{title} से बाहर निकलें", aPaddles: "Steam का कंट्रोलर लेआउट खोलें",
  },
};
for (const [language, table] of Object.entries(emuCopy)) Object.assign(copy[language] ?? {}, table);

// 3.3.5: the Launcher pop-ups row also counts the store launchers Core closed after a game.
const launcherClosedCopy: Record<string, string> = {
  en: "Closed after games today: {n} (last: {name})",
  it: "Chiusi dopo i giochi oggi: {n} (l'ultimo: {name})",
  es: "Cerrados tras los juegos hoy: {n} (el último: {name})",
  fr: "Fermés après les jeux aujourd'hui : {n} (dernier : {name})",
  de: "Heute nach Spielen geschlossen: {n} (zuletzt: {name})",
  pt: "Fechados após jogos hoje: {n} (último: {name})",
  uk: "Закрито після ігор сьогодні: {n} (останній: {name})",
  ru: "Закрыто после игр сегодня: {n} (последний: {name})",
  zh: "今天游戏后关闭：{n} 个（最近：{name}）",
  ja: "今日ゲーム後に閉じた数：{n}（最後：{name}）",
  ko: "오늘 게임 후 닫음: {n}개(마지막: {name})",
  hi: "आज गेम के बाद बंद किए: {n} (आख़िरी: {name})",
};
for (const [language, value] of Object.entries(launcherClosedCopy)) if (copy[language]) copy[language].lfClosed = value;

// 3.3.12: stale or duplicate plugins in homebrew\plugins (agent PluginTidy.cs), and the confirmation before moving them.
const tidyCopy: Record<string, Copy> = {
  en: { r_tidy: "Plugin folders", tdNone: "No stale or duplicate plugins", tdFound: "Stale or duplicate: {n}", tdCopy: "{folder}: a copy of {kept}", tdOlder: "{folder}: an older folder of {kept}", tdReplaced: "{folder}: replaced by {kept}", aTidy: "Move stale plugins away", tdConfirmTitle: "Move stale plugins?", tdConfirm: "These folders move to homebrew\\plugins-removed. Nothing is deleted: you can move them back. Restart Gaming Mode afterwards.", tdMove: "Move", tdCancel: "Cancel", tdOrphan: "{folder}: not a plugin (no plugin.json)", tdSkipped: "Not moved while Decky runs them: {names}. Turn them off in Decky's settings, then try again." },
  it: { r_tidy: "Cartelle dei plugin", tdNone: "Nessun plugin vecchio o doppio", tdFound: "Vecchi o doppi: {n}", tdCopy: "{folder}: una copia di {kept}", tdOlder: "{folder}: una cartella vecchia di {kept}", tdReplaced: "{folder}: sostituito da {kept}", aTidy: "Sposta via i plugin vecchi", tdConfirmTitle: "Spostare i plugin vecchi?", tdConfirm: "Queste cartelle vanno in homebrew\\plugins-removed. Non si cancella niente: puoi rimetterle a posto. Dopo riavvia Gaming Mode.", tdMove: "Sposta", tdCancel: "Annulla", tdOrphan: "{folder}: non è un plugin (manca plugin.json)", tdSkipped: "Non spostati finché Decky li usa: {names}. Disattivali nelle impostazioni di Decky, poi riprova." },
  es: { r_tidy: "Carpetas de plugins", tdNone: "Ningún plugin antiguo o duplicado", tdFound: "Antiguos o duplicados: {n}", tdCopy: "{folder}: una copia de {kept}", tdOlder: "{folder}: una carpeta antigua de {kept}", tdReplaced: "{folder}: sustituido por {kept}", aTidy: "Apartar los plugins antiguos", tdConfirmTitle: "¿Apartar los plugins antiguos?", tdConfirm: "Estas carpetas se mueven a homebrew\\plugins-removed. No se borra nada: puedes devolverlas. Después reinicia Gaming Mode.", tdMove: "Mover", tdCancel: "Cancelar", tdOrphan: "{folder}: no es un plugin (sin plugin.json)", tdSkipped: "No se mueven mientras Decky los ejecuta: {names}. Desactívalos en los ajustes de Decky y vuelve a intentarlo." },
  fr: { r_tidy: "Dossiers des plugins", tdNone: "Aucun plugin ancien ou en double", tdFound: "Anciens ou en double : {n}", tdCopy: "{folder} : une copie de {kept}", tdOlder: "{folder} : un ancien dossier de {kept}", tdReplaced: "{folder} : remplacé par {kept}", aTidy: "Écarter les anciens plugins", tdConfirmTitle: "Écarter les anciens plugins ?", tdConfirm: "Ces dossiers vont dans homebrew\\plugins-removed. Rien n'est supprimé : tu peux les remettre. Redémarre ensuite le Gaming Mode.", tdMove: "Déplacer", tdCancel: "Annuler", tdOrphan: "{folder} : pas un plugin (pas de plugin.json)", tdSkipped: "Non déplacés tant que Decky les exécute : {names}. Désactive-les dans les réglages de Decky, puis réessaie." },
  de: { r_tidy: "Plugin-Ordner", tdNone: "Keine alten oder doppelten Plugins", tdFound: "Alt oder doppelt: {n}", tdCopy: "{folder}: eine Kopie von {kept}", tdOlder: "{folder}: ein älterer Ordner von {kept}", tdReplaced: "{folder}: ersetzt durch {kept}", aTidy: "Alte Plugins wegräumen", tdConfirmTitle: "Alte Plugins wegräumen?", tdConfirm: "Diese Ordner kommen nach homebrew\\plugins-removed. Nichts wird gelöscht: Du kannst sie zurückschieben. Starte danach den Gaming Mode neu.", tdMove: "Verschieben", tdCancel: "Abbrechen", tdOrphan: "{folder}: kein Plugin (keine plugin.json)", tdSkipped: "Nicht verschoben, solange Decky sie ausführt: {names}. Schalte sie in Deckys Einstellungen aus und versuche es erneut." },
  pt: { r_tidy: "Pastas de plugins", tdNone: "Nenhum plugin antigo ou duplicado", tdFound: "Antigos ou duplicados: {n}", tdCopy: "{folder}: uma cópia de {kept}", tdOlder: "{folder}: uma pasta antiga de {kept}", tdReplaced: "{folder}: substituído por {kept}", aTidy: "Afastar os plugins antigos", tdConfirmTitle: "Afastar os plugins antigos?", tdConfirm: "Estas pastas vão para homebrew\\plugins-removed. Nada é apagado: você pode trazê-las de volta. Depois reinicie o Gaming Mode.", tdMove: "Mover", tdCancel: "Cancelar", tdOrphan: "{folder}: não é um plugin (sem plugin.json)", tdSkipped: "Não movidos enquanto o Decky os executa: {names}. Desative-os nas configurações do Decky e tente de novo." },
  uk: { r_tidy: "Папки плагінів", tdNone: "Немає старих чи дубльованих плагінів", tdFound: "Старі чи дублі: {n}", tdCopy: "{folder}: копія {kept}", tdOlder: "{folder}: стара папка {kept}", tdReplaced: "{folder}: замінено на {kept}", aTidy: "Прибрати старі плагіни", tdConfirmTitle: "Прибрати старі плагіни?", tdConfirm: "Ці папки буде перенесено в homebrew\\plugins-removed. Нічого не видаляється: їх можна повернути. Потім перезапустіть Gaming Mode.", tdMove: "Перенести", tdCancel: "Скасувати", tdOrphan: "{folder}: не плагін (немає plugin.json)", tdSkipped: "Не перенесено, доки Decky їх запускає: {names}. Вимкніть їх у налаштуваннях Decky і спробуйте ще раз." },
  ru: { r_tidy: "Папки плагинов", tdNone: "Нет старых или повторяющихся плагинов", tdFound: "Старые или дубли: {n}", tdCopy: "{folder}: копия {kept}", tdOlder: "{folder}: старая папка {kept}", tdReplaced: "{folder}: заменён на {kept}", aTidy: "Убрать старые плагины", tdConfirmTitle: "Убрать старые плагины?", tdConfirm: "Эти папки будут перемещены в homebrew\\plugins-removed. Ничего не удаляется: их можно вернуть. Затем перезапустите Gaming Mode.", tdMove: "Переместить", tdCancel: "Отмена", tdOrphan: "{folder}: не плагин (нет plugin.json)", tdSkipped: "Не перемещены, пока Decky их запускает: {names}. Отключите их в настройках Decky и попробуйте снова." },
  zh: { r_tidy: "插件文件夹", tdNone: "没有过时或重复的插件", tdFound: "过时或重复：{n}", tdCopy: "{folder}：{kept} 的副本", tdOlder: "{folder}：{kept} 的旧文件夹", tdReplaced: "{folder}：已被 {kept} 取代", aTidy: "移走过时的插件", tdConfirmTitle: "移走过时的插件？", tdConfirm: "这些文件夹将移到 homebrew\\plugins-removed。不会删除任何内容：你可以把它们移回来。之后请重启 Gaming Mode。", tdMove: "移动", tdCancel: "取消", tdOrphan: "{folder}：不是插件（没有 plugin.json）", tdSkipped: "Decky 正在运行，未移动：{names}。请在 Decky 设置中关闭它们后重试。" },
  ja: { r_tidy: "プラグインフォルダー", tdNone: "古いプラグインや重複はありません", tdFound: "古い・重複: {n}", tdCopy: "{folder}: {kept} のコピー", tdOlder: "{folder}: {kept} の古いフォルダー", tdReplaced: "{folder}: {kept} に置き換え済み", aTidy: "古いプラグインを移動", tdConfirmTitle: "古いプラグインを移動しますか？", tdConfirm: "これらのフォルダーは homebrew\\plugins-removed に移動します。何も削除されないので、元に戻せます。その後 Gaming Mode を再起動してください。", tdMove: "移動", tdCancel: "キャンセル", tdOrphan: "{folder}: プラグインではありません（plugin.json なし）", tdSkipped: "Decky が実行中のため移動しませんでした: {names}。Decky の設定でオフにしてから、もう一度お試しください。" },
  ko: { r_tidy: "플러그인 폴더", tdNone: "오래되거나 중복된 플러그인 없음", tdFound: "오래됨 또는 중복: {n}", tdCopy: "{folder}: {kept}의 복사본", tdOlder: "{folder}: {kept}의 이전 폴더", tdReplaced: "{folder}: {kept}(으)로 대체됨", aTidy: "오래된 플러그인 치우기", tdConfirmTitle: "오래된 플러그인을 치울까요?", tdConfirm: "이 폴더들은 homebrew\\plugins-removed로 옮겨집니다. 아무것도 삭제되지 않으니 다시 옮길 수 있습니다. 그런 다음 Gaming Mode를 다시 시작하세요.", tdMove: "옮기기", tdCancel: "취소", tdOrphan: "{folder}: 플러그인이 아님 (plugin.json 없음)", tdSkipped: "Decky가 실행 중이라 옮기지 않음: {names}. Decky 설정에서 끈 다음 다시 시도하세요." },
  hi: { r_tidy: "प्लगइन फ़ोल्डर", tdNone: "कोई पुराना या दोहरा प्लगइन नहीं", tdFound: "पुराने या दोहरे: {n}", tdCopy: "{folder}: {kept} की कॉपी", tdOlder: "{folder}: {kept} का पुराना फ़ोल्डर", tdReplaced: "{folder}: {kept} ने बदला", aTidy: "पुराने प्लगइन हटाकर रखें", tdConfirmTitle: "पुराने प्लगइन हटाकर रखें?", tdConfirm: "ये फ़ोल्डर homebrew\\plugins-removed में चले जाएँगे। कुछ भी मिटाया नहीं जाता: आप इन्हें वापस ला सकते हैं। इसके बाद Gaming Mode रीस्टार्ट करें।", tdMove: "हटाएँ", tdCancel: "रद्द करें", tdOrphan: "{folder}: प्लगइन नहीं (plugin.json नहीं)", tdSkipped: "Decky इन्हें चला रहा है, इसलिए नहीं हटाए: {names}। Decky की सेटिंग्स में इन्हें बंद करके फिर कोशिश करें।" },
};
for (const [language, table] of Object.entries(tidyCopy)) Object.assign(copy[language] ?? {}, table);

// Mark IV (docs/eternal/STEAM-ONLY.md): the Steam shortcuts Core made for store games (agent StoreShortcutCleanup.cs) and the
// confirmation before removing them (src/storeShortcutCleanup.ts).
const storeShortcutCopy: Record<string, Copy> = {
  en: { r_storeShortcuts: "Store shortcuts", scFound: "Not working: {n}", scWhy: "Core made these Steam shortcuts for Epic, GOG, Amazon and Xbox games. Core is Steam only now, so they no longer start.", aStoreShortcuts: "Remove store shortcuts", scConfirmTitle: "Remove store shortcuts?", scConfirm: "These Steam shortcuts no longer start. Only shortcuts Core made, still as Core made them, are removed; a copy of Core's list is kept. The games stay installed.", scRemove: "Remove", scCancel: "Cancel", scDone: "Removed: {n}", scKept: "Left alone (changed since Core made them): {names}", scChanged: "The list changed. Open Health again, then try again." },
  it: { r_storeShortcuts: "Collegamenti dei negozi", scFound: "Non funzionano: {n}", scWhy: "Core ha creato questi collegamenti Steam per giochi Epic, GOG, Amazon e Xbox. Ora Core è solo Steam, quindi non si avviano più.", aStoreShortcuts: "Rimuovi i collegamenti dei negozi", scConfirmTitle: "Rimuovere i collegamenti dei negozi?", scConfirm: "Questi collegamenti Steam non si avviano più. Si rimuovono solo quelli creati da Core, ancora come Core li ha creati; una copia dell'elenco di Core viene conservata. I giochi restano installati.", scRemove: "Rimuovi", scCancel: "Annulla", scDone: "Rimossi: {n}", scKept: "Lasciati stare (modificati dopo che Core li ha creati): {names}", scChanged: "L'elenco è cambiato. Riapri Salute, poi riprova." },
  es: { r_storeShortcuts: "Accesos de tiendas", scFound: "No funcionan: {n}", scWhy: "Core creó estos accesos directos de Steam para juegos de Epic, GOG, Amazon y Xbox. Ahora Core es solo Steam, así que ya no se inician.", aStoreShortcuts: "Quitar los accesos de tiendas", scConfirmTitle: "¿Quitar los accesos de tiendas?", scConfirm: "Estos accesos directos de Steam ya no se inician. Solo se quitan los que creó Core, tal como los creó; se guarda una copia de la lista de Core. Los juegos siguen instalados.", scRemove: "Quitar", scCancel: "Cancelar", scDone: "Quitados: {n}", scKept: "Sin tocar (cambiados después de que Core los creara): {names}", scChanged: "La lista cambió. Vuelve a abrir Salud y reinténtalo." },
  fr: { r_storeShortcuts: "Raccourcis des boutiques", scFound: "Ne fonctionnent plus : {n}", scWhy: "Core a créé ces raccourcis Steam pour des jeux Epic, GOG, Amazon et Xbox. Core est désormais Steam uniquement : ils ne se lancent plus.", aStoreShortcuts: "Retirer les raccourcis des boutiques", scConfirmTitle: "Retirer les raccourcis des boutiques ?", scConfirm: "Ces raccourcis Steam ne se lancent plus. Seuls ceux créés par Core, encore tels que Core les a créés, sont retirés ; une copie de la liste de Core est conservée. Les jeux restent installés.", scRemove: "Retirer", scCancel: "Annuler", scDone: "Retirés : {n}", scKept: "Laissés tels quels (modifiés depuis leur création par Core) : {names}", scChanged: "La liste a changé. Rouvre Santé, puis réessaie." },
  de: { r_storeShortcuts: "Shop-Verknüpfungen", scFound: "Funktionieren nicht: {n}", scWhy: "Core hat diese Steam-Verknüpfungen für Epic-, GOG-, Amazon- und Xbox-Spiele angelegt. Core ist jetzt nur noch Steam, deshalb starten sie nicht mehr.", aStoreShortcuts: "Shop-Verknüpfungen entfernen", scConfirmTitle: "Shop-Verknüpfungen entfernen?", scConfirm: "Diese Steam-Verknüpfungen starten nicht mehr. Entfernt werden nur Verknüpfungen, die Core angelegt hat und die noch so sind, wie Core sie angelegt hat; eine Kopie von Cores Liste bleibt erhalten. Die Spiele bleiben installiert.", scRemove: "Entfernen", scCancel: "Abbrechen", scDone: "Entfernt: {n}", scKept: "Nicht angetastet (seit Core sie angelegt hat geändert): {names}", scChanged: "Die Liste hat sich geändert. Öffne Zustand erneut und versuche es noch einmal." },
  pt: { r_storeShortcuts: "Atalhos das lojas", scFound: "Não funcionam: {n}", scWhy: "O Core criou estes atalhos do Steam para jogos da Epic, GOG, Amazon e Xbox. Agora o Core é só Steam, por isso eles já não iniciam.", aStoreShortcuts: "Remover os atalhos das lojas", scConfirmTitle: "Remover os atalhos das lojas?", scConfirm: "Estes atalhos do Steam já não iniciam. Só são removidos os que o Core criou, ainda como o Core os criou; uma cópia da lista do Core é guardada. Os jogos continuam instalados.", scRemove: "Remover", scCancel: "Cancelar", scDone: "Removidos: {n}", scKept: "Deixados como estão (alterados depois de o Core os criar): {names}", scChanged: "A lista mudou. Abra a Saúde de novo e tente outra vez." },
  uk: { r_storeShortcuts: "Ярлики магазинів", scFound: "Не працюють: {n}", scWhy: "Core створив ці ярлики Steam для ігор Epic, GOG, Amazon і Xbox. Тепер Core лише для Steam, тож вони більше не запускаються.", aStoreShortcuts: "Видалити ярлики магазинів", scConfirmTitle: "Видалити ярлики магазинів?", scConfirm: "Ці ярлики Steam більше не запускаються. Видаляються лише ярлики, які створив Core, і лише якщо вони не змінені; копія списку Core зберігається. Ігри залишаються встановленими.", scRemove: "Видалити", scCancel: "Скасувати", scDone: "Видалено: {n}", scKept: "Не чіпали (змінені після створення Core): {names}", scChanged: "Список змінився. Відкрийте Стан ще раз і спробуйте знову." },
  ru: { r_storeShortcuts: "Ярлыки магазинов", scFound: "Не работают: {n}", scWhy: "Core создал эти ярлыки Steam для игр Epic, GOG, Amazon и Xbox. Теперь Core только для Steam, поэтому они больше не запускаются.", aStoreShortcuts: "Удалить ярлыки магазинов", scConfirmTitle: "Удалить ярлыки магазинов?", scConfirm: "Эти ярлыки Steam больше не запускаются. Удаляются только ярлыки, созданные Core, и только если они не изменены; копия списка Core сохраняется. Игры остаются установленными.", scRemove: "Удалить", scCancel: "Отмена", scDone: "Удалено: {n}", scKept: "Оставлены (изменены после создания Core): {names}", scChanged: "Список изменился. Откройте Состояние ещё раз и повторите." },
  zh: { r_storeShortcuts: "商店快捷方式", scFound: "已失效：{n}", scWhy: "这些 Steam 快捷方式是 Core 为 Epic、GOG、Amazon 和 Xbox 游戏创建的。Core 现在只支持 Steam，它们已无法启动。", aStoreShortcuts: "移除商店快捷方式", scConfirmTitle: "移除商店快捷方式？", scConfirm: "这些 Steam 快捷方式已无法启动。只移除 Core 创建且未被修改的快捷方式；Core 的列表会保留一份副本。游戏仍保持安装。", scRemove: "移除", scCancel: "取消", scDone: "已移除：{n}", scKept: "未处理（Core 创建后已被修改）：{names}", scChanged: "列表已变化。请重新打开“健康”后再试。" },
  ja: { r_storeShortcuts: "ストアのショートカット", scFound: "動作しないもの: {n}", scWhy: "これらの Steam ショートカットは Core が Epic、GOG、Amazon、Xbox のゲーム用に作成したものです。Core は Steam 専用になったため、起動できなくなりました。", aStoreShortcuts: "ストアのショートカットを削除", scConfirmTitle: "ストアのショートカットを削除しますか？", scConfirm: "これらの Steam ショートカットはもう起動できません。Core が作成し、変更されていないものだけを削除します。Core のリストのコピーは残ります。ゲームはインストールされたままです。", scRemove: "削除", scCancel: "キャンセル", scDone: "削除済み: {n}", scKept: "そのまま（Core の作成後に変更あり）: {names}", scChanged: "リストが変わりました。ヘルスを開き直してから、もう一度お試しください。" },
  ko: { r_storeShortcuts: "스토어 바로가기", scFound: "작동 안 함: {n}", scWhy: "Core가 Epic, GOG, Amazon, Xbox 게임용으로 만든 Steam 바로가기입니다. 이제 Core는 Steam 전용이라 더 이상 실행되지 않습니다.", aStoreShortcuts: "스토어 바로가기 제거", scConfirmTitle: "스토어 바로가기를 제거할까요?", scConfirm: "이 Steam 바로가기들은 더 이상 실행되지 않습니다. Core가 만들었고 바뀌지 않은 바로가기만 제거하며, Core 목록의 사본은 보관됩니다. 게임은 설치된 채로 남습니다.", scRemove: "제거", scCancel: "취소", scDone: "제거함: {n}", scKept: "그대로 둠 (Core가 만든 뒤 변경됨): {names}", scChanged: "목록이 바뀌었습니다. 상태를 다시 연 다음 다시 시도하세요." },
  hi: { r_storeShortcuts: "स्टोर शॉर्टकट", scFound: "काम नहीं करते: {n}", scWhy: "ये Steam शॉर्टकट Core ने Epic, GOG, Amazon और Xbox गेम के लिए बनाए थे। Core अब सिर्फ़ Steam के लिए है, इसलिए ये अब नहीं खुलते।", aStoreShortcuts: "स्टोर शॉर्टकट हटाएँ", scConfirmTitle: "स्टोर शॉर्टकट हटाएँ?", scConfirm: "ये Steam शॉर्टकट अब नहीं खुलते। सिर्फ़ वही हटाए जाते हैं जो Core ने बनाए और जो बदले नहीं गए; Core की सूची की एक कॉपी रखी जाती है। गेम इंस्टॉल रहते हैं।", scRemove: "हटाएँ", scCancel: "रद्द करें", scDone: "हटाए गए: {n}", scKept: "छोड़ दिए (Core के बनाने के बाद बदले गए): {names}", scChanged: "सूची बदल गई। Health फिर से खोलें, फिर दोबारा कोशिश करें।" },
};
for (const [language, table] of Object.entries(storeShortcutCopy)) Object.assign(copy[language] ?? {}, table);

// Mark IV (docs/eternal/GAUNTLET.md): the plugin failures the loader records, and the old Playhub Artworks beside Armory
// (named "Core Artworks", as coreLabels.ts shows it: no "Playhub" in what the user reads).
const foundationCopy: Record<string, Copy> = {
  en: { r_pfail: "Plugin problems", pfNone: "None recorded", pfFound: "Not working: {names}", pfMore: "+{n} more", pfUnread: "Could not be read this time; checked again next time.", st_scan: "{name}: not a plugin (no plugin.json)", st_load: "{name}: could not load", st_start: "{name}: its background part did not start", st_frontend: "{name}: its screen did not load", st_install: "{name}: install failed", st_uninstall: "{name}: uninstall failed", r_armory: "Armory", arOld: "Old Core Artworks still installed", arLeft: "Old Core Artworks files left", arPlugin: "{folder}: the old plugin (Armory replaces it)", arSettings: "{folder}: its settings", arData: "{folder}: its data (shortcut icons stay)", arLogs: "{folder}: its logs", arWait: "Its settings, data and logs stay until Armory has finished copying them.", aArmory: "Put the old Core Artworks away", arConfirmTitle: "Put the old Core Artworks away?", arConfirm: "These move to homebrew\\plugins-removed. Nothing is deleted, and the shortcut icons stay where Steam expects them. Restart Gaming Mode afterwards.", arMove: "Move", arCancel: "Cancel" },
  it: { r_pfail: "Problemi dei plugin", pfNone: "Nessuno registrato", pfFound: "Non funzionano: {names}", pfMore: "+{n} altri", pfUnread: "Non leggibile questa volta; riprovo alla prossima.", st_scan: "{name}: non è un plugin (manca plugin.json)", st_load: "{name}: non si carica", st_start: "{name}: la sua parte in background non parte", st_frontend: "{name}: la sua schermata non si carica", st_install: "{name}: installazione non riuscita", st_uninstall: "{name}: rimozione non riuscita", r_armory: "Armory", arOld: "Il vecchio Core Artworks è ancora installato", arLeft: "Restano file del vecchio Core Artworks", arPlugin: "{folder}: il vecchio plugin (lo sostituisce Armory)", arSettings: "{folder}: le sue impostazioni", arData: "{folder}: i suoi dati (le icone dei collegamenti restano)", arLogs: "{folder}: i suoi log", arWait: "Impostazioni, dati e log restano finché Armory non ha finito di copiarli.", aArmory: "Metti via il vecchio Core Artworks", arConfirmTitle: "Mettere via il vecchio Core Artworks?", arConfirm: "Vanno in homebrew\\plugins-removed. Non si cancella niente e le icone dei collegamenti restano dove Steam le cerca. Dopo riavvia Gaming Mode.", arMove: "Sposta", arCancel: "Annulla" },
  es: { r_pfail: "Problemas de plugins", pfNone: "Ninguno registrado", pfFound: "No funcionan: {names}", pfMore: "+{n} más", pfUnread: "No se pudo leer esta vez; se revisa la próxima.", st_scan: "{name}: no es un plugin (sin plugin.json)", st_load: "{name}: no se carga", st_start: "{name}: su parte en segundo plano no arrancó", st_frontend: "{name}: su pantalla no se cargó", st_install: "{name}: la instalación falló", st_uninstall: "{name}: la desinstalación falló", r_armory: "Armory", arOld: "El antiguo Core Artworks sigue instalado", arLeft: "Quedan archivos del antiguo Core Artworks", arPlugin: "{folder}: el plugin antiguo (lo sustituye Armory)", arSettings: "{folder}: sus ajustes", arData: "{folder}: sus datos (los iconos de accesos se quedan)", arLogs: "{folder}: sus registros", arWait: "Sus ajustes, datos y registros se quedan hasta que Armory termine de copiarlos.", aArmory: "Apartar el antiguo Core Artworks", arConfirmTitle: "¿Apartar el antiguo Core Artworks?", arConfirm: "Se mueven a homebrew\\plugins-removed. No se borra nada y los iconos de los accesos se quedan donde Steam los busca. Después reinicia Gaming Mode.", arMove: "Mover", arCancel: "Cancelar" },
  fr: { r_pfail: "Problèmes des plugins", pfNone: "Aucun enregistré", pfFound: "Ne fonctionnent pas : {names}", pfMore: "+{n} autres", pfUnread: "Illisible cette fois ; nouvel essai la prochaine fois.", st_scan: "{name} : pas un plugin (pas de plugin.json)", st_load: "{name} : ne se charge pas", st_start: "{name} : sa partie en arrière-plan n'a pas démarré", st_frontend: "{name} : son écran ne s'est pas chargé", st_install: "{name} : échec de l'installation", st_uninstall: "{name} : échec de la désinstallation", r_armory: "Armory", arOld: "L'ancien Core Artworks est encore installé", arLeft: "Des fichiers de l'ancien Core Artworks restent", arPlugin: "{folder} : l'ancien plugin (Armory le remplace)", arSettings: "{folder} : ses réglages", arData: "{folder} : ses données (les icônes des raccourcis restent)", arLogs: "{folder} : ses journaux", arWait: "Ses réglages, données et journaux restent jusqu'à ce qu'Armory ait fini de les copier.", aArmory: "Écarter l'ancien Core Artworks", arConfirmTitle: "Écarter l'ancien Core Artworks ?", arConfirm: "Ils vont dans homebrew\\plugins-removed. Rien n'est supprimé et les icônes des raccourcis restent là où Steam les attend. Redémarre ensuite le Gaming Mode.", arMove: "Déplacer", arCancel: "Annuler" },
  de: { r_pfail: "Plugin-Probleme", pfNone: "Keine erfasst", pfFound: "Funktionieren nicht: {names}", pfMore: "+{n} weitere", pfUnread: "Diesmal nicht lesbar; wird beim nächsten Mal geprüft.", st_scan: "{name}: kein Plugin (keine plugin.json)", st_load: "{name}: lädt nicht", st_start: "{name}: sein Hintergrundteil ist nicht gestartet", st_frontend: "{name}: seine Ansicht hat nicht geladen", st_install: "{name}: Installation fehlgeschlagen", st_uninstall: "{name}: Entfernen fehlgeschlagen", r_armory: "Armory", arOld: "Altes Core Artworks noch installiert", arLeft: "Dateien des alten Core Artworks übrig", arPlugin: "{folder}: das alte Plugin (Armory ersetzt es)", arSettings: "{folder}: seine Einstellungen", arData: "{folder}: seine Daten (Verknüpfungssymbole bleiben)", arLogs: "{folder}: seine Protokolle", arWait: "Einstellungen, Daten und Protokolle bleiben, bis Armory sie fertig kopiert hat.", aArmory: "Altes Core Artworks wegräumen", arConfirmTitle: "Altes Core Artworks wegräumen?", arConfirm: "Sie kommen nach homebrew\\plugins-removed. Nichts wird gelöscht, und die Verknüpfungssymbole bleiben, wo Steam sie erwartet. Starte danach den Gaming Mode neu.", arMove: "Verschieben", arCancel: "Abbrechen" },
  pt: { r_pfail: "Problemas dos plugins", pfNone: "Nenhum registrado", pfFound: "Não funcionam: {names}", pfMore: "+{n} outros", pfUnread: "Não foi possível ler desta vez; verifica de novo na próxima.", st_scan: "{name}: não é um plugin (sem plugin.json)", st_load: "{name}: não carrega", st_start: "{name}: a parte em segundo plano não iniciou", st_frontend: "{name}: a tela não carregou", st_install: "{name}: a instalação falhou", st_uninstall: "{name}: a remoção falhou", r_armory: "Armory", arOld: "O antigo Core Artworks ainda está instalado", arLeft: "Restam arquivos do antigo Core Artworks", arPlugin: "{folder}: o plugin antigo (o Armory o substitui)", arSettings: "{folder}: as configurações", arData: "{folder}: os dados (os ícones dos atalhos ficam)", arLogs: "{folder}: os registros", arWait: "As configurações, os dados e os registros ficam até o Armory terminar de copiá-los.", aArmory: "Afastar o antigo Core Artworks", arConfirmTitle: "Afastar o antigo Core Artworks?", arConfirm: "Vão para homebrew\\plugins-removed. Nada é apagado e os ícones dos atalhos ficam onde o Steam os procura. Depois reinicie o Gaming Mode.", arMove: "Mover", arCancel: "Cancelar" },
  uk: { r_pfail: "Проблеми плагінів", pfNone: "Не зафіксовано", pfFound: "Не працюють: {names}", pfMore: "+{n} ще", pfUnread: "Цього разу не вдалося прочитати; перевірка наступного разу.", st_scan: "{name}: не плагін (немає plugin.json)", st_load: "{name}: не завантажується", st_start: "{name}: фонова частина не запустилася", st_frontend: "{name}: його екран не завантажився", st_install: "{name}: не вдалося встановити", st_uninstall: "{name}: не вдалося видалити", r_armory: "Armory", arOld: "Старий Core Artworks досі встановлено", arLeft: "Залишилися файли старого Core Artworks", arPlugin: "{folder}: старий плагін (його замінює Armory)", arSettings: "{folder}: його налаштування", arData: "{folder}: його дані (значки ярликів лишаються)", arLogs: "{folder}: його журнали", arWait: "Налаштування, дані та журнали лишаються, доки Armory не завершить їх копіювання.", aArmory: "Прибрати старий Core Artworks", arConfirmTitle: "Прибрати старий Core Artworks?", arConfirm: "Їх буде перенесено в homebrew\\plugins-removed. Нічого не видаляється, а значки ярликів лишаються там, де їх шукає Steam. Потім перезапустіть Gaming Mode.", arMove: "Перенести", arCancel: "Скасувати" },
  ru: { r_pfail: "Проблемы плагинов", pfNone: "Не зафиксировано", pfFound: "Не работают: {names}", pfMore: "+{n} ещё", pfUnread: "В этот раз не удалось прочитать; проверка в следующий раз.", st_scan: "{name}: не плагин (нет plugin.json)", st_load: "{name}: не загружается", st_start: "{name}: фоновая часть не запустилась", st_frontend: "{name}: его экран не загрузился", st_install: "{name}: не удалось установить", st_uninstall: "{name}: не удалось удалить", r_armory: "Armory", arOld: "Старый Core Artworks всё ещё установлен", arLeft: "Остались файлы старого Core Artworks", arPlugin: "{folder}: старый плагин (его заменяет Armory)", arSettings: "{folder}: его настройки", arData: "{folder}: его данные (значки ярлыков остаются)", arLogs: "{folder}: его журналы", arWait: "Настройки, данные и журналы остаются, пока Armory не закончит их копировать.", aArmory: "Убрать старый Core Artworks", arConfirmTitle: "Убрать старый Core Artworks?", arConfirm: "Они будут перемещены в homebrew\\plugins-removed. Ничего не удаляется, а значки ярлыков остаются там, где их ищет Steam. Затем перезапустите Gaming Mode.", arMove: "Переместить", arCancel: "Отмена" },
  zh: { r_pfail: "插件问题", pfNone: "没有记录", pfFound: "无法运行：{names}", pfMore: "还有 {n} 个", pfUnread: "这次无法读取；下次再检查。", st_scan: "{name}：不是插件（没有 plugin.json）", st_load: "{name}：无法加载", st_start: "{name}：后台部分没有启动", st_frontend: "{name}：界面没有加载", st_install: "{name}：安装失败", st_uninstall: "{name}：卸载失败", r_armory: "Armory", arOld: "旧的 Core Artworks 仍已安装", arLeft: "旧的 Core Artworks 还留有文件", arPlugin: "{folder}：旧插件（已由 Armory 取代）", arSettings: "{folder}：它的设置", arData: "{folder}：它的数据（快捷方式图标保留）", arLogs: "{folder}：它的日志", arWait: "在 Armory 复制完成之前，设置、数据和日志会保留。", aArmory: "移走旧的 Core Artworks", arConfirmTitle: "移走旧的 Core Artworks？", arConfirm: "它们将移到 homebrew\\plugins-removed。不会删除任何内容，快捷方式图标仍留在 Steam 查找的位置。之后请重启 Gaming Mode。", arMove: "移动", arCancel: "取消" },
  ja: { r_pfail: "プラグインの問題", pfNone: "記録なし", pfFound: "動作しないもの: {names}", pfMore: "ほか {n} 件", pfUnread: "今回は読み取れませんでした。次回もう一度確認します。", st_scan: "{name}: プラグインではありません（plugin.json なし）", st_load: "{name}: 読み込めません", st_start: "{name}: バックグラウンド部分が起動しませんでした", st_frontend: "{name}: 画面が読み込まれませんでした", st_install: "{name}: インストールに失敗しました", st_uninstall: "{name}: アンインストールに失敗しました", r_armory: "Armory", arOld: "古い Core Artworks がまだインストールされています", arLeft: "古い Core Artworks のファイルが残っています", arPlugin: "{folder}: 古いプラグイン（Armory が置き換えます）", arSettings: "{folder}: 設定", arData: "{folder}: データ（ショートカットのアイコンは残ります）", arLogs: "{folder}: ログ", arWait: "Armory がコピーを終えるまで、設定・データ・ログは残ります。", aArmory: "古い Core Artworks を片付ける", arConfirmTitle: "古い Core Artworks を片付けますか？", arConfirm: "homebrew\\plugins-removed に移動します。何も削除されず、ショートカットのアイコンは Steam が探す場所に残ります。その後 Gaming Mode を再起動してください。", arMove: "移動", arCancel: "キャンセル" },
  ko: { r_pfail: "플러그인 문제", pfNone: "기록 없음", pfFound: "작동 안 함: {names}", pfMore: "외 {n}개", pfUnread: "이번에는 읽지 못했습니다. 다음에 다시 확인합니다.", st_scan: "{name}: 플러그인이 아님 (plugin.json 없음)", st_load: "{name}: 로드되지 않음", st_start: "{name}: 백그라운드 부분이 시작되지 않음", st_frontend: "{name}: 화면이 로드되지 않음", st_install: "{name}: 설치 실패", st_uninstall: "{name}: 제거 실패", r_armory: "Armory", arOld: "이전 Core Artworks가 아직 설치되어 있음", arLeft: "이전 Core Artworks 파일이 남아 있음", arPlugin: "{folder}: 이전 플러그인 (Armory가 대체)", arSettings: "{folder}: 설정", arData: "{folder}: 데이터 (바로가기 아이콘은 유지)", arLogs: "{folder}: 로그", arWait: "Armory가 복사를 마칠 때까지 설정, 데이터, 로그는 그대로 둡니다.", aArmory: "이전 Core Artworks 치우기", arConfirmTitle: "이전 Core Artworks를 치울까요?", arConfirm: "homebrew\\plugins-removed로 옮겨집니다. 아무것도 삭제되지 않으며 바로가기 아이콘은 Steam이 찾는 위치에 남습니다. 그런 다음 Gaming Mode를 다시 시작하세요.", arMove: "옮기기", arCancel: "취소" },
  hi: { r_pfail: "प्लगइन समस्याएँ", pfNone: "कोई दर्ज नहीं", pfFound: "काम नहीं कर रहे: {names}", pfMore: "+{n} और", pfUnread: "इस बार पढ़ा नहीं जा सका; अगली बार फिर जाँचा जाएगा।", st_scan: "{name}: प्लगइन नहीं (plugin.json नहीं)", st_load: "{name}: लोड नहीं हुआ", st_start: "{name}: इसका बैकग्राउंड हिस्सा शुरू नहीं हुआ", st_frontend: "{name}: इसकी स्क्रीन लोड नहीं हुई", st_install: "{name}: इंस्टॉल विफल", st_uninstall: "{name}: हटाना विफल", r_armory: "Armory", arOld: "पुराना Core Artworks अभी भी इंस्टॉल है", arLeft: "पुराने Core Artworks की फ़ाइलें बची हैं", arPlugin: "{folder}: पुराना प्लगइन (Armory इसकी जगह लेता है)", arSettings: "{folder}: इसकी सेटिंग्स", arData: "{folder}: इसका डेटा (शॉर्टकट आइकन बने रहते हैं)", arLogs: "{folder}: इसके लॉग", arWait: "जब तक Armory इन्हें कॉपी नहीं कर लेता, सेटिंग्स, डेटा और लॉग बने रहते हैं।", aArmory: "पुराना Core Artworks हटाकर रखें", arConfirmTitle: "पुराना Core Artworks हटाकर रखें?", arConfirm: "ये homebrew\\plugins-removed में चले जाते हैं। कुछ भी मिटाया नहीं जाता, और शॉर्टकट आइकन वहीं रहते हैं जहाँ Steam उन्हें ढूँढता है। इसके बाद Gaming Mode फिर से शुरू करें।", arMove: "ले जाएँ", arCancel: "रद्द करें" },
};
for (const [language, table] of Object.entries(foundationCopy)) Object.assign(copy[language] ?? {}, table);
// 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): plugins held back after failed starts
// (plugin-containment, the agent's GauntletContainment.cs). Core's voice: no loader, folder or plugin-system names.
export const CONTAINMENT_KEYS = ["r_contain", "cnStandDown", "cnSafe", "cnSkipped", "cnNoted", "cnNotedSafe", "cnNotedNext", "cnWatching", "cnCrashed", "cnHung", "cnLoop", "cnLeftOut", "cnNext", "cnUpdateWhy", "cnRetry", "cnReset", "cnUpdate"] as const;
export const CONTAINMENT_WORDS: Record<string, string[]> = {
  en: ["Plugin starts", "Core started without any plugins after three failed starts", "Core started without your other plugins after two failed starts", "Held back after failed starts: {names}", "All plugins loaded · {names} would have been held back", "All plugins loaded · the next start would have left your other plugins out", "{names}: held back at the next start", "Core is only watching for now: nothing was held back.", "{name}: stopped while starting, twice", "{name}: didn't finish starting, twice", "{name}: was starting when Core failed to start twice", "{name}: left out this start", "{name}: held back at the next start", "If it happens again, update plugin support.", "Try {name} again", "Load them again", "Update plugin support"],
  it: ["Avvio dei plugin", "Core si è avviato senza plugin dopo tre avvii non riusciti", "Core si è avviato senza gli altri plugin dopo due avvii non riusciti", "Tenuti fuori dopo avvii non riusciti: {names}", "Tutti i plugin caricati · {names} sarebbero stati tenuti fuori", "Tutti i plugin caricati · il prossimo avvio avrebbe lasciato fuori gli altri plugin", "{names}: tenuti fuori al prossimo avvio", "Per ora Core osserva soltanto: non è stato tenuto fuori niente.", "{name}: si è fermato durante l'avvio, due volte", "{name}: non ha finito di avviarsi, due volte", "{name}: si stava avviando quando Core non è riuscito ad avviarsi due volte", "{name}: lasciato fuori in questo avvio", "{name}: tenuto fuori al prossimo avvio", "Se succede di nuovo, aggiorna il supporto ai plugin.", "Riprova {name}", "Caricali di nuovo", "Aggiorna il supporto ai plugin"],
  es: ["Inicio de los plugins", "Core se inició sin plugins tras tres inicios fallidos", "Core se inició sin tus otros plugins tras dos inicios fallidos", "Apartados tras inicios fallidos: {names}", "Todos los plugins cargados · {names} se habrían apartado", "Todos los plugins cargados · el próximo inicio habría dejado fuera tus otros plugins", "{names}: apartados en el próximo inicio", "Por ahora Core solo observa: no se apartó nada.", "{name}: se detuvo al iniciarse, dos veces", "{name}: no terminó de iniciarse, dos veces", "{name}: se estaba iniciando cuando Core falló al iniciarse dos veces", "{name}: fuera en este inicio", "{name}: apartado en el próximo inicio", "Si vuelve a pasar, actualiza el soporte de plugins.", "Probar {name} otra vez", "Cargarlos de nuevo", "Actualizar el soporte de plugins"],
  fr: ["Démarrage des plugins", "Core a démarré sans plugins après trois démarrages ratés", "Core a démarré sans tes autres plugins après deux démarrages ratés", "Mis de côté après des démarrages ratés : {names}", "Tous les plugins chargés · {names} auraient été mis de côté", "Tous les plugins chargés · le prochain démarrage aurait laissé tes autres plugins de côté", "{names} : mis de côté au prochain démarrage", "Pour l'instant, Core ne fait qu'observer : rien n'a été mis de côté.", "{name} : s'est arrêté au démarrage, deux fois", "{name} : n'a pas fini de démarrer, deux fois", "{name} : démarrait quand Core a raté deux démarrages", "{name} : laissé de côté pour ce démarrage", "{name} : mis de côté au prochain démarrage", "Si cela se reproduit, mets à jour la prise en charge des plugins.", "Réessayer {name}", "Les recharger", "Mettre à jour la prise en charge des plugins"],
  de: ["Plugin-Start", "Core ist nach drei fehlgeschlagenen Starts ohne Plugins gestartet", "Core ist nach zwei fehlgeschlagenen Starts ohne deine anderen Plugins gestartet", "Nach fehlgeschlagenen Starts zurückgehalten: {names}", "Alle Plugins geladen · {names} wären zurückgehalten worden", "Alle Plugins geladen · der nächste Start hätte deine anderen Plugins weggelassen", "{names}: beim nächsten Start zurückgehalten", "Core beobachtet vorerst nur: Nichts wurde zurückgehalten.", "{name}: beim Starten beendet, zweimal", "{name}: Start nicht abgeschlossen, zweimal", "{name}: startete gerade, als Core zweimal nicht starten konnte", "{name}: bei diesem Start weggelassen", "{name}: beim nächsten Start zurückgehalten", "Wenn es wieder passiert, aktualisiere die Plugin-Unterstützung.", "{name} erneut versuchen", "Wieder laden", "Plugin-Unterstützung aktualisieren"],
  pt: ["Início dos plugins", "O Core iniciou sem plugins após três inícios com falha", "O Core iniciou sem seus outros plugins após dois inícios com falha", "Deixados de fora após inícios com falha: {names}", "Todos os plugins carregados · {names} teriam ficado de fora", "Todos os plugins carregados · o próximo início teria deixado seus outros plugins de fora", "{names}: de fora no próximo início", "Por enquanto o Core só observa: nada ficou de fora.", "{name}: parou ao iniciar, duas vezes", "{name}: não terminou de iniciar, duas vezes", "{name}: estava iniciando quando o Core falhou ao iniciar duas vezes", "{name}: de fora neste início", "{name}: de fora no próximo início", "Se acontecer de novo, atualize o suporte a plugins.", "Tentar {name} de novo", "Carregar de novo", "Atualizar o suporte a plugins"],
  uk: ["Запуск плагінів", "Core запустився без плагінів після трьох невдалих запусків", "Core запустився без інших ваших плагінів після двох невдалих запусків", "Відкладено після невдалих запусків: {names}", "Усі плагіни завантажено · {names} було б відкладено", "Усі плагіни завантажено · наступний запуск залишив би інші ваші плагіни осторонь", "{names}: буде відкладено під час наступного запуску", "Поки що Core лише спостерігає: нічого не відкладено.", "{name}: зупинився під час запуску, двічі", "{name}: не завершив запуск, двічі", "{name}: запускався, коли Core двічі не зміг запуститися", "{name}: пропущено під час цього запуску", "{name}: буде відкладено під час наступного запуску", "Якщо це повториться, оновіть підтримку плагінів.", "Спробувати {name} ще раз", "Завантажити знову", "Оновити підтримку плагінів"],
  ru: ["Запуск плагинов", "Core запустился без плагинов после трёх неудачных запусков", "Core запустился без ваших других плагинов после двух неудачных запусков", "Отложены после неудачных запусков: {names}", "Все плагины загружены · {names} были бы отложены", "Все плагины загружены · следующий запуск оставил бы ваши другие плагины в стороне", "{names}: будут отложены при следующем запуске", "Пока Core только наблюдает: ничего не отложено.", "{name}: остановился при запуске, дважды", "{name}: не завершил запуск, дважды", "{name}: запускался, когда Core дважды не смог запуститься", "{name}: пропущен в этом запуске", "{name}: будет отложен при следующем запуске", "Если это повторится, обновите поддержку плагинов.", "Попробовать {name} снова", "Загрузить снова", "Обновить поддержку плагинов"],
  zh: ["插件启动", "连续三次启动失败后，Core 在没有任何插件的情况下启动", "连续两次启动失败后，Core 在没有其他插件的情况下启动", "启动失败后暂停加载：{names}", "所有插件已加载 · 本会暂停加载 {names}", "所有插件已加载 · 下次启动本会跳过你的其他插件", "{names}：下次启动时暂停加载", "Core 目前只是观察：没有暂停任何插件。", "{name}：启动时停止，共两次", "{name}：未能完成启动，共两次", "{name}：Core 两次启动失败时它正在启动", "{name}：本次启动未加载", "{name}：下次启动时暂停加载", "如果再次发生，请更新插件支持。", "重试 {name}", "重新加载它们", "更新插件支持"],
  ja: ["プラグインの起動", "3 回起動に失敗したため、Core はプラグインなしで起動しました", "2 回起動に失敗したため、Core は他のプラグインなしで起動しました", "起動の失敗で保留中: {names}", "すべてのプラグインを読み込みました · {names} は保留されるところでした", "すべてのプラグインを読み込みました · 次の起動では他のプラグインが外されるところでした", "{names}: 次の起動で保留", "Core は今のところ見守るだけです。何も保留していません。", "{name}: 起動中に止まりました（2 回）", "{name}: 起動が完了しませんでした（2 回）", "{name}: Core が 2 回起動に失敗したとき起動中でした", "{name}: 今回の起動では外しました", "{name}: 次の起動で保留", "また起きた場合は、プラグインのサポートを更新してください。", "{name} をもう一度試す", "もう一度読み込む", "プラグインのサポートを更新"],
  ko: ["플러그인 시작", "세 번 시작에 실패해 Core가 플러그인 없이 시작했습니다", "두 번 시작에 실패해 Core가 다른 플러그인 없이 시작했습니다", "시작 실패로 보류됨: {names}", "모든 플러그인 로드됨 · {names}이(가) 보류될 뻔했습니다", "모든 플러그인 로드됨 · 다음 시작에서 다른 플러그인이 빠질 뻔했습니다", "{names}: 다음 시작에서 보류", "Core는 지금은 지켜보기만 합니다. 보류된 것은 없습니다.", "{name}: 시작 중 멈춤, 두 번", "{name}: 시작을 마치지 못함, 두 번", "{name}: Core가 두 번 시작에 실패할 때 시작 중이었음", "{name}: 이번 시작에서 제외됨", "{name}: 다음 시작에서 보류", "다시 발생하면 플러그인 지원을 업데이트하세요.", "{name} 다시 시도", "다시 로드", "플러그인 지원 업데이트"],
  hi: ["प्लगइन शुरू होना", "तीन बार शुरू होने में विफल रहने के बाद Core बिना प्लगइन के शुरू हुआ", "दो बार शुरू होने में विफल रहने के बाद Core आपके दूसरे प्लगइन के बिना शुरू हुआ", "विफल शुरुआत के बाद रोके गए: {names}", "सभी प्लगइन लोड हुए · {names} को रोका जाता", "सभी प्लगइन लोड हुए · अगली शुरुआत में आपके दूसरे प्लगइन छोड़ दिए जाते", "{names}: अगली शुरुआत में रोके जाएँगे", "अभी Core सिर्फ़ देख रहा है: कुछ भी रोका नहीं गया।", "{name}: शुरू होते समय रुक गया, दो बार", "{name}: शुरू होना पूरा नहीं हुआ, दो बार", "{name}: जब Core दो बार शुरू नहीं हो सका, तब यह शुरू हो रहा था", "{name}: इस शुरुआत में छोड़ा गया", "{name}: अगली शुरुआत में रोका जाएगा", "अगर फिर से हो, तो प्लगइन सपोर्ट अपडेट करें।", "{name} फिर से आज़माएँ", "उन्हें फिर से लोड करें", "प्लगइन सपोर्ट अपडेट करें"],
};
for (const [language, words] of Object.entries(CONTAINMENT_WORDS)) Object.assign(copy[language] ?? {}, Object.fromEntries(CONTAINMENT_KEYS.map((key, i) => [key, words[i]])));

// 3.4.2 (docs/eternal/CORE-HEALTH.md): a renamed fork's old folders (fork-renames) and the retired Playhub Metadata
// (metadata-retire, named "Core Metadata" as coreLabels.ts would show it).
const retireCopy: Record<string, Copy> = {
  en: { r_renames: "Renamed plugins", rnReady: "Old folders to put away: {n}", rnWaiting: "Waiting for {names} to copy their settings", rnItemReady: "{folder}: the old {name} (the new {name} replaces it)", rnItemWait: "{folder}: the old {name}, kept until the new {name} has copied its settings", aRenames: "Put the old plugin folders away", rnConfirmTitle: "Put the old plugin folders away?", rnConfirm: "They move to homebrew\\plugins-removed. Nothing is deleted, and their settings stay where they are. Restart Gaming Mode afterwards.", rnMove: "Move", rnCancel: "Cancel",
    r_metadata: "Core Metadata", mdInstalled: "Retired, still installed", mdItem: "{folder}: the retired plugin", mdWhy: "Core Metadata is retired and nothing replaces it.", aMetadata: "Put Core Metadata away", mdConfirmTitle: "Put Core Metadata away?", mdConfirm: "It moves to homebrew\\plugins-removed. Nothing is deleted, and its settings stay. Restart Gaming Mode afterwards." },
  it: { r_renames: "Plugin rinominati", rnReady: "Vecchie cartelle da mettere via: {n}", rnWaiting: "In attesa che {names} copi le impostazioni", rnItemReady: "{folder}: il vecchio {name} (lo sostituisce il nuovo {name})", rnItemWait: "{folder}: il vecchio {name}, tenuto finché il nuovo {name} non ha copiato le impostazioni", aRenames: "Metti via le vecchie cartelle dei plugin", rnConfirmTitle: "Mettere via le vecchie cartelle dei plugin?", rnConfirm: "Vanno in homebrew\\plugins-removed. Non si cancella niente e le loro impostazioni restano dove sono. Dopo riavvia Gaming Mode.", rnMove: "Sposta", rnCancel: "Annulla",
    r_metadata: "Core Metadata", mdInstalled: "Dismesso, ancora installato", mdItem: "{folder}: il plugin dismesso", mdWhy: "Core Metadata è dismesso e nulla lo sostituisce.", aMetadata: "Metti via Core Metadata", mdConfirmTitle: "Mettere via Core Metadata?", mdConfirm: "Va in homebrew\\plugins-removed. Non si cancella niente e le sue impostazioni restano. Dopo riavvia Gaming Mode." },
  es: { r_renames: "Plugins renombrados", rnReady: "Carpetas antiguas por apartar: {n}", rnWaiting: "Esperando a que {names} copie sus ajustes", rnItemReady: "{folder}: el antiguo {name} (lo sustituye el nuevo {name})", rnItemWait: "{folder}: el antiguo {name}, se queda hasta que el nuevo {name} haya copiado sus ajustes", aRenames: "Apartar las carpetas antiguas de plugins", rnConfirmTitle: "¿Apartar las carpetas antiguas de plugins?", rnConfirm: "Se mueven a homebrew\\plugins-removed. No se borra nada y sus ajustes se quedan donde están. Después reinicia Gaming Mode.", rnMove: "Mover", rnCancel: "Cancelar",
    r_metadata: "Core Metadata", mdInstalled: "Retirado, aún instalado", mdItem: "{folder}: el plugin retirado", mdWhy: "Core Metadata está retirado y nada lo sustituye.", aMetadata: "Apartar Core Metadata", mdConfirmTitle: "¿Apartar Core Metadata?", mdConfirm: "Se mueve a homebrew\\plugins-removed. No se borra nada y sus ajustes se quedan. Después reinicia Gaming Mode." },
  fr: { r_renames: "Plugins renommés", rnReady: "Anciens dossiers à écarter : {n}", rnWaiting: "En attente que {names} copie ses réglages", rnItemReady: "{folder} : l'ancien {name} (le nouveau {name} le remplace)", rnItemWait: "{folder} : l'ancien {name}, gardé jusqu'à ce que le nouveau {name} ait copié ses réglages", aRenames: "Écarter les anciens dossiers de plugins", rnConfirmTitle: "Écarter les anciens dossiers de plugins ?", rnConfirm: "Ils vont dans homebrew\\plugins-removed. Rien n'est supprimé et leurs réglages restent où ils sont. Redémarre ensuite le Gaming Mode.", rnMove: "Déplacer", rnCancel: "Annuler",
    r_metadata: "Core Metadata", mdInstalled: "Retiré, encore installé", mdItem: "{folder} : le plugin retiré", mdWhy: "Core Metadata est retiré et rien ne le remplace.", aMetadata: "Écarter Core Metadata", mdConfirmTitle: "Écarter Core Metadata ?", mdConfirm: "Il va dans homebrew\\plugins-removed. Rien n'est supprimé et ses réglages restent. Redémarre ensuite le Gaming Mode." },
  de: { r_renames: "Umbenannte Plugins", rnReady: "Alte Ordner zum Wegräumen: {n}", rnWaiting: "Wartet, bis {names} seine Einstellungen kopiert hat", rnItemReady: "{folder}: das alte {name} (das neue {name} ersetzt es)", rnItemWait: "{folder}: das alte {name}, bleibt, bis das neue {name} seine Einstellungen kopiert hat", aRenames: "Alte Plugin-Ordner wegräumen", rnConfirmTitle: "Alte Plugin-Ordner wegräumen?", rnConfirm: "Sie kommen nach homebrew\\plugins-removed. Nichts wird gelöscht, und ihre Einstellungen bleiben, wo sie sind. Starte danach den Gaming Mode neu.", rnMove: "Verschieben", rnCancel: "Abbrechen",
    r_metadata: "Core Metadata", mdInstalled: "Eingestellt, noch installiert", mdItem: "{folder}: das eingestellte Plugin", mdWhy: "Core Metadata wird nicht mehr weitergeführt, und nichts ersetzt es.", aMetadata: "Core Metadata wegräumen", mdConfirmTitle: "Core Metadata wegräumen?", mdConfirm: "Es kommt nach homebrew\\plugins-removed. Nichts wird gelöscht, und seine Einstellungen bleiben. Starte danach den Gaming Mode neu." },
  pt: { r_renames: "Plugins renomeados", rnReady: "Pastas antigas para afastar: {n}", rnWaiting: "Aguardando {names} copiar as configurações", rnItemReady: "{folder}: o antigo {name} (o novo {name} o substitui)", rnItemWait: "{folder}: o antigo {name}, mantido até o novo {name} copiar as configurações", aRenames: "Afastar as pastas antigas dos plugins", rnConfirmTitle: "Afastar as pastas antigas dos plugins?", rnConfirm: "Vão para homebrew\\plugins-removed. Nada é apagado e as configurações ficam onde estão. Depois reinicie o Gaming Mode.", rnMove: "Mover", rnCancel: "Cancelar",
    r_metadata: "Core Metadata", mdInstalled: "Descontinuado, ainda instalado", mdItem: "{folder}: o plugin descontinuado", mdWhy: "O Core Metadata foi descontinuado e nada o substitui.", aMetadata: "Afastar o Core Metadata", mdConfirmTitle: "Afastar o Core Metadata?", mdConfirm: "Vai para homebrew\\plugins-removed. Nada é apagado e as configurações ficam. Depois reinicie o Gaming Mode." },
  uk: { r_renames: "Перейменовані плагіни", rnReady: "Старі папки, які можна прибрати: {n}", rnWaiting: "Очікування, поки {names} скопіює налаштування", rnItemReady: "{folder}: старий {name} (його замінює новий {name})", rnItemWait: "{folder}: старий {name}, лишається, доки новий {name} не скопіює налаштування", aRenames: "Прибрати старі папки плагінів", rnConfirmTitle: "Прибрати старі папки плагінів?", rnConfirm: "Їх буде перенесено в homebrew\\plugins-removed. Нічого не видаляється, а їхні налаштування лишаються на місці. Потім перезапустіть Gaming Mode.", rnMove: "Перенести", rnCancel: "Скасувати",
    r_metadata: "Core Metadata", mdInstalled: "Виведено з ужитку, досі встановлено", mdItem: "{folder}: виведений з ужитку плагін", mdWhy: "Core Metadata виведено з ужитку, і ніщо його не замінює.", aMetadata: "Прибрати Core Metadata", mdConfirmTitle: "Прибрати Core Metadata?", mdConfirm: "Його буде перенесено в homebrew\\plugins-removed. Нічого не видаляється, а налаштування лишаються. Потім перезапустіть Gaming Mode." },
  ru: { r_renames: "Переименованные плагины", rnReady: "Старые папки, которые можно убрать: {n}", rnWaiting: "Ожидание, пока {names} скопирует настройки", rnItemReady: "{folder}: старый {name} (его заменяет новый {name})", rnItemWait: "{folder}: старый {name}, остаётся, пока новый {name} не скопирует настройки", aRenames: "Убрать старые папки плагинов", rnConfirmTitle: "Убрать старые папки плагинов?", rnConfirm: "Они будут перемещены в homebrew\\plugins-removed. Ничего не удаляется, а их настройки остаются на месте. Затем перезапустите Gaming Mode.", rnMove: "Переместить", rnCancel: "Отмена",
    r_metadata: "Core Metadata", mdInstalled: "Выведен из обращения, ещё установлен", mdItem: "{folder}: выведенный из обращения плагин", mdWhy: "Core Metadata выведен из обращения, и ничто его не заменяет.", aMetadata: "Убрать Core Metadata", mdConfirmTitle: "Убрать Core Metadata?", mdConfirm: "Он будет перемещён в homebrew\\plugins-removed. Ничего не удаляется, а настройки остаются. Затем перезапустите Gaming Mode." },
  zh: { r_renames: "已改名的插件", rnReady: "可移走的旧文件夹：{n}", rnWaiting: "正在等待 {names} 复制其设置", rnItemReady: "{folder}：旧的 {name}（已由新的 {name} 取代）", rnItemWait: "{folder}：旧的 {name}，在新的 {name} 复制完设置之前保留", aRenames: "移走旧的插件文件夹", rnConfirmTitle: "移走旧的插件文件夹？", rnConfirm: "它们将移到 homebrew\\plugins-removed。不会删除任何内容，它们的设置保留在原处。之后请重启 Gaming Mode。", rnMove: "移动", rnCancel: "取消",
    r_metadata: "Core Metadata", mdInstalled: "已停用，仍已安装", mdItem: "{folder}：已停用的插件", mdWhy: "Core Metadata 已停用，没有替代插件。", aMetadata: "移走 Core Metadata", mdConfirmTitle: "移走 Core Metadata？", mdConfirm: "它将移到 homebrew\\plugins-removed。不会删除任何内容，其设置会保留。之后请重启 Gaming Mode。" },
  ja: { r_renames: "名前が変わったプラグイン", rnReady: "片付けられる古いフォルダー: {n}", rnWaiting: "{names} が設定をコピーし終えるのを待っています", rnItemReady: "{folder}: 古い {name}（新しい {name} が置き換えます）", rnItemWait: "{folder}: 古い {name}。新しい {name} が設定をコピーし終えるまで残します", aRenames: "古いプラグインフォルダーを片付ける", rnConfirmTitle: "古いプラグインフォルダーを片付けますか？", rnConfirm: "homebrew\\plugins-removed に移動します。何も削除されず、設定はそのまま残ります。その後 Gaming Mode を再起動してください。", rnMove: "移動", rnCancel: "キャンセル",
    r_metadata: "Core Metadata", mdInstalled: "提供終了、まだインストールされています", mdItem: "{folder}: 提供終了したプラグイン", mdWhy: "Core Metadata は提供を終了し、代わりはありません。", aMetadata: "Core Metadata を片付ける", mdConfirmTitle: "Core Metadata を片付けますか？", mdConfirm: "homebrew\\plugins-removed に移動します。何も削除されず、設定は残ります。その後 Gaming Mode を再起動してください。" },
  ko: { r_renames: "이름이 바뀐 플러그인", rnReady: "치울 수 있는 이전 폴더: {n}개", rnWaiting: "{names}이(가) 설정을 복사하기를 기다리는 중", rnItemReady: "{folder}: 이전 {name} (새 {name}이(가) 대체)", rnItemWait: "{folder}: 이전 {name}, 새 {name}이(가) 설정을 복사할 때까지 유지", aRenames: "이전 플러그인 폴더 치우기", rnConfirmTitle: "이전 플러그인 폴더를 치울까요?", rnConfirm: "homebrew\\plugins-removed로 옮겨집니다. 아무것도 삭제되지 않으며 설정은 그대로 남습니다. 그런 다음 Gaming Mode를 다시 시작하세요.", rnMove: "옮기기", rnCancel: "취소",
    r_metadata: "Core Metadata", mdInstalled: "지원 종료, 아직 설치됨", mdItem: "{folder}: 지원이 종료된 플러그인", mdWhy: "Core Metadata는 지원이 종료되었고 대체하는 플러그인이 없습니다.", aMetadata: "Core Metadata 치우기", mdConfirmTitle: "Core Metadata를 치울까요?", mdConfirm: "homebrew\\plugins-removed로 옮겨집니다. 아무것도 삭제되지 않으며 설정은 남습니다. 그런 다음 Gaming Mode를 다시 시작하세요." },
  hi: { r_renames: "नाम बदले प्लगइन", rnReady: "हटाकर रखने लायक पुराने फ़ोल्डर: {n}", rnWaiting: "{names} के अपनी सेटिंग्स कॉपी करने का इंतज़ार", rnItemReady: "{folder}: पुराना {name} (नया {name} इसकी जगह लेता है)", rnItemWait: "{folder}: पुराना {name}, जब तक नया {name} सेटिंग्स कॉपी नहीं कर लेता, तब तक रखा गया", aRenames: "पुराने प्लगइन फ़ोल्डर हटाकर रखें", rnConfirmTitle: "पुराने प्लगइन फ़ोल्डर हटाकर रखें?", rnConfirm: "ये homebrew\\plugins-removed में चले जाते हैं। कुछ भी मिटाया नहीं जाता, और इनकी सेटिंग्स वहीं रहती हैं। इसके बाद Gaming Mode फिर से शुरू करें।", rnMove: "ले जाएँ", rnCancel: "रद्द करें",
    r_metadata: "Core Metadata", mdInstalled: "बंद किया गया, अभी भी इंस्टॉल है", mdItem: "{folder}: बंद किया गया प्लगइन", mdWhy: "Core Metadata बंद कर दिया गया है और इसकी जगह कोई नहीं लेता।", aMetadata: "Core Metadata हटाकर रखें", mdConfirmTitle: "Core Metadata हटाकर रखें?", mdConfirm: "यह homebrew\\plugins-removed में चला जाता है। कुछ भी मिटाया नहीं जाता, और इसकी सेटिंग्स बनी रहती हैं। इसके बाद Gaming Mode फिर से शुरू करें।" },
};
for (const [language, table] of Object.entries(retireCopy)) Object.assign(copy[language] ?? {}, table);

// 3.4.5: the "Decky" row is "Plugins" (no plumbing in the words); rows that sent the user to the desktop now say what is
// missing and offer a TV fix (fxServer: the server address with the on-screen keyboard; fxHa: Settings > Home
// Assistant); a renamed fork's old folder is a duplicate plugin, put away with one press while Core's plugins restart.
const copy345: Record<string, Copy> = {
  en: { r_wuPerm: "Windows updates", wpReady: "Ready for drivers and single updates", wpNeeded: "One-time permission needed", wpDetail: "To install drivers and single updates from here, Core needs a one-time permission: on the PC, open Core > Gaming Mode > Quiet Windows and press Apply.", stUnsupported: "the new Steam doesn't work with Core's plugins yet", stUnknown: "Core can't tell yet if the new Steam works with its plugins", stCantCheck: "Core can't check if the new Steam works with its plugins", tdSkipped: "Not moved while they run: {names}. Restart Core's plugins, then try again.", r_decky: "Plugins", notConfigured: "No server set", haNotConfigured: "Not set up", tdRenamed: "Duplicate plugins: {n}", rnAttempt: "The last try did not finish. Try again.",
    rnRestarting: "Putting the old folders away. Core's plugins restart in a moment.", fxServer: "Set the server address", fxHa: "Set up Home Assistant", needsYou: "Needs attention",
    srvTitle: "Home server", srvHint: "Its name or address, for example serverv3 or 192.168.1.109.", srvSave: "Save", srvCancel: "Cancel", srvBad: "That doesn't look like a server address.", srvSaved: "Saved. Checking the server…", srvClear: "Clear" },
  it: { r_wuPerm: "Aggiornamenti di Windows", wpReady: "Pronto per driver e singoli aggiornamenti", wpNeeded: "Serve un permesso una tantum", wpDetail: "Per installare da qui driver e singoli aggiornamenti, Core ha bisogno di un permesso una tantum: sul PC apri Core > Gaming Mode > Windows tranquillo e premi Applica.", stUnsupported: "il nuovo Steam non funziona ancora con i plugin di Core", stUnknown: "Core non sa ancora se il nuovo Steam funziona con i suoi plugin", stCantCheck: "Core non riesce a verificare se il nuovo Steam funziona con i suoi plugin", tdSkipped: "Non spostati mentre sono in uso: {names}. Riavvia i plugin di Core, poi riprova.", r_decky: "Plugin", notConfigured: "Nessun server impostato", haNotConfigured: "Non configurato", tdRenamed: "Plugin doppi: {n}", rnAttempt: "L'ultimo tentativo non è finito. Riprova.",
    rnRestarting: "Metto via le vecchie cartelle. I plugin di Core si riavviano tra un attimo.", fxServer: "Imposta l'indirizzo del server", fxHa: "Configura Home Assistant", needsYou: "Da sistemare",
    srvTitle: "Server di casa", srvHint: "Il nome o l'indirizzo, per esempio serverv3 o 192.168.1.109.", srvSave: "Salva", srvCancel: "Annulla", srvBad: "Non sembra l'indirizzo di un server.", srvSaved: "Salvato. Controllo il server…", srvClear: "Cancella" },
  es: { r_wuPerm: "Actualizaciones de Windows", wpReady: "Listo para controladores y actualizaciones sueltas", wpNeeded: "Hace falta un permiso una sola vez", wpDetail: "Para instalar desde aquí controladores y actualizaciones sueltas, Core necesita un permiso una sola vez: en el PC, abre Core > Gaming Mode > Windows tranquilo y pulsa Aplicar.", stUnsupported: "el nuevo Steam aún no funciona con los plugins de Core", stUnknown: "Core aún no sabe si el nuevo Steam funciona con sus plugins", stCantCheck: "Core no puede comprobar si el nuevo Steam funciona con sus plugins", tdSkipped: "No se mueven mientras se usan: {names}. Reinicia los plugins de Core y vuelve a intentarlo.", r_decky: "Plugins", notConfigured: "Ningún servidor", haNotConfigured: "Sin configurar", tdRenamed: "Plugins duplicados: {n}", rnAttempt: "El último intento no terminó. Vuelve a intentarlo.",
    rnRestarting: "Apartando las carpetas antiguas. Los plugins de Core se reinician en un momento.", fxServer: "Indicar la dirección del servidor", fxHa: "Configurar Home Assistant", needsYou: "Requiere atención",
    srvTitle: "Servidor de casa", srvHint: "Su nombre o dirección, por ejemplo serverv3 o 192.168.1.109.", srvSave: "Guardar", srvCancel: "Cancelar", srvBad: "Eso no parece la dirección de un servidor.", srvSaved: "Guardado. Comprobando el servidor…", srvClear: "Borrar" },
  fr: { r_wuPerm: "Mises à jour de Windows", wpReady: "Prêt pour les pilotes et les mises à jour à l'unité", wpNeeded: "Autorisation unique nécessaire", wpDetail: "Pour installer d'ici les pilotes et les mises à jour à l'unité, Core a besoin d'une autorisation unique : sur le PC, ouvre Core > Gaming Mode > Windows tranquille et appuie sur Appliquer.", stUnsupported: "le nouveau Steam ne fonctionne pas encore avec les plugins de Core", stUnknown: "Core ne sait pas encore si le nouveau Steam fonctionne avec ses plugins", stCantCheck: "Core ne parvient pas à vérifier si le nouveau Steam fonctionne avec ses plugins", tdSkipped: "Non déplacés tant qu'ils tournent : {names}. Redémarre les plugins de Core, puis réessaie.", r_decky: "Plugins", notConfigured: "Aucun serveur", haNotConfigured: "Pas configuré", tdRenamed: "Plugins en double : {n}", rnAttempt: "Le dernier essai n'a pas abouti. Réessaie.",
    rnRestarting: "Les anciens dossiers sont écartés. Les plugins de Core redémarrent dans un instant.", fxServer: "Indiquer l'adresse du serveur", fxHa: "Configurer Home Assistant", needsYou: "À régler",
    srvTitle: "Serveur de la maison", srvHint: "Son nom ou son adresse, par exemple serverv3 ou 192.168.1.109.", srvSave: "Enregistrer", srvCancel: "Annuler", srvBad: "Ce n'est pas une adresse de serveur.", srvSaved: "Enregistré. Vérification du serveur…", srvClear: "Effacer" },
  de: { r_wuPerm: "Windows-Updates", wpReady: "Bereit für Treiber und einzelne Updates", wpNeeded: "Einmalige Erlaubnis nötig", wpDetail: "Damit Core Treiber und einzelne Updates von hier installieren kann, braucht es einmalig eine Erlaubnis: Öffne am PC Core > Gaming Mode > Ruhiges Windows und drücke Übernehmen.", stUnsupported: "das neue Steam funktioniert noch nicht mit den Plugins von Core", stUnknown: "Core weiß noch nicht, ob das neue Steam mit seinen Plugins funktioniert", stCantCheck: "Core kann nicht prüfen, ob das neue Steam mit seinen Plugins funktioniert", tdSkipped: "Nicht verschoben, solange sie laufen: {names}. Starte die Core-Plugins neu und versuche es erneut.", r_decky: "Plugins", notConfigured: "Kein Server eingestellt", haNotConfigured: "Nicht eingerichtet", tdRenamed: "Doppelte Plugins: {n}", rnAttempt: "Der letzte Versuch wurde nicht fertig. Versuche es erneut.",
    rnRestarting: "Die alten Ordner werden weggeräumt. Core-Plugins starten gleich neu.", fxServer: "Serveradresse festlegen", fxHa: "Home Assistant einrichten", needsYou: "Braucht Aufmerksamkeit",
    srvTitle: "Heimserver", srvHint: "Name oder Adresse, zum Beispiel serverv3 oder 192.168.1.109.", srvSave: "Speichern", srvCancel: "Abbrechen", srvBad: "Das sieht nicht nach einer Serveradresse aus.", srvSaved: "Gespeichert. Server wird geprüft…", srvClear: "Löschen" },
  pt: { r_wuPerm: "Atualizações do Windows", wpReady: "Pronto para drivers e atualizações avulsas", wpNeeded: "Precisa de uma autorização única", wpDetail: "Para instalar daqui drivers e atualizações avulsas, o Core precisa de uma autorização única: no PC, abra Core > Gaming Mode > Windows tranquilo e prima Aplicar.", stUnsupported: "o novo Steam ainda não funciona com os plugins do Core", stUnknown: "o Core ainda não sabe se o novo Steam funciona com os seus plugins", stCantCheck: "o Core não consegue verificar se o novo Steam funciona com os seus plugins", tdSkipped: "Não movidos enquanto estão em uso: {names}. Reinicie os plugins do Core e tente de novo.", r_decky: "Plugins", notConfigured: "Nenhum servidor", haNotConfigured: "Não configurado", tdRenamed: "Plugins duplicados: {n}", rnAttempt: "A última tentativa não terminou. Tente de novo.",
    rnRestarting: "A afastar as pastas antigas. Os plugins do Core reiniciam daqui a pouco.", fxServer: "Definir o endereço do servidor", fxHa: "Configurar o Home Assistant", needsYou: "Requer atenção",
    srvTitle: "Servidor de casa", srvHint: "O nome ou o endereço, por exemplo serverv3 ou 192.168.1.109.", srvSave: "Guardar", srvCancel: "Cancelar", srvBad: "Isso não parece o endereço de um servidor.", srvSaved: "Guardado. A verificar o servidor…", srvClear: "Limpar" },
  uk: { r_wuPerm: "Оновлення Windows", wpReady: "Готово для драйверів і окремих оновлень", wpNeeded: "Потрібен одноразовий дозвіл", wpDetail: "Щоб установлювати звідси драйвери й окремі оновлення, Core потрібен одноразовий дозвіл: на ПК відкрийте Core > Gaming Mode > Тихий Windows і натисніть «Застосувати».", stUnsupported: "новий Steam поки не працює з плагінами Core", stUnknown: "Core ще не знає, чи працює новий Steam з його плагінами", stCantCheck: "Core не може перевірити, чи працює новий Steam з його плагінами", tdSkipped: "Не перенесено, доки вони працюють: {names}. Перезапустіть плагіни Core і спробуйте ще раз.", r_decky: "Плагіни", notConfigured: "Сервер не вказано", haNotConfigured: "Не налаштовано", tdRenamed: "Дублікати плагінів: {n}", rnAttempt: "Остання спроба не завершилася. Спробуйте ще раз.",
    rnRestarting: "Старі папки прибираються. Плагіни Core перезапустяться за мить.", fxServer: "Вказати адресу сервера", fxHa: "Налаштувати Home Assistant", needsYou: "Потребує уваги",
    srvTitle: "Домашній сервер", srvHint: "Його ім'я або адреса, наприклад serverv3 або 192.168.1.109.", srvSave: "Зберегти", srvCancel: "Скасувати", srvBad: "Це не схоже на адресу сервера.", srvSaved: "Збережено. Перевіряємо сервер…", srvClear: "Очистити" },
  ru: { r_wuPerm: "Обновления Windows", wpReady: "Готово для драйверов и отдельных обновлений", wpNeeded: "Нужно одноразовое разрешение", wpDetail: "Чтобы устанавливать отсюда драйверы и отдельные обновления, Core нужно одноразовое разрешение: на ПК откройте Core > Gaming Mode > Тихий Windows и нажмите «Применить».", stUnsupported: "новый Steam пока не работает с плагинами Core", stUnknown: "Core пока не знает, работает ли новый Steam с его плагинами", stCantCheck: "Core не может проверить, работает ли новый Steam с его плагинами", tdSkipped: "Не перемещены, пока они работают: {names}. Перезапустите плагины Core и попробуйте снова.", r_decky: "Плагины", notConfigured: "Сервер не указан", haNotConfigured: "Не настроено", tdRenamed: "Дубликаты плагинов: {n}", rnAttempt: "Последняя попытка не завершилась. Попробуйте ещё раз.",
    rnRestarting: "Старые папки убираются. Плагины Core перезапустятся через мгновение.", fxServer: "Указать адрес сервера", fxHa: "Настроить Home Assistant", needsYou: "Требует внимания",
    srvTitle: "Домашний сервер", srvHint: "Его имя или адрес, например serverv3 или 192.168.1.109.", srvSave: "Сохранить", srvCancel: "Отмена", srvBad: "Это не похоже на адрес сервера.", srvSaved: "Сохранено. Проверяем сервер…", srvClear: "Очистить" },
  zh: { r_wuPerm: "Windows 更新", wpReady: "可以安装驱动程序和单个更新", wpNeeded: "需要一次性授权", wpDetail: "要在这里安装驱动程序和单个更新，Core 需要一次性授权：在电脑上打开 Core > Gaming Mode > 安静的 Windows，然后按“应用”。", stUnsupported: "新版 Steam 暂时无法与 Core 的插件配合使用", stUnknown: "Core 还无法判断新版 Steam 是否能与它的插件配合使用", stCantCheck: "Core 无法检查新版 Steam 是否能与它的插件配合使用", tdSkipped: "正在运行，未移动：{names}。请重新启动 Core 的插件后重试。", r_decky: "插件", notConfigured: "未设置服务器", haNotConfigured: "未设置", tdRenamed: "重复的插件：{n}", rnAttempt: "上次未完成。请重试。",
    rnRestarting: "正在移走旧文件夹。Core 的插件马上重新启动。", fxServer: "设置服务器地址", fxHa: "设置 Home Assistant", needsYou: "需要处理",
    srvTitle: "家庭服务器", srvHint: "名称或地址，例如 serverv3 或 192.168.1.109。", srvSave: "保存", srvCancel: "取消", srvBad: "这看起来不像服务器地址。", srvSaved: "已保存。正在检查服务器…", srvClear: "清除" },
  ja: { r_wuPerm: "Windows の更新", wpReady: "ドライバーと個別の更新に対応済み", wpNeeded: "一度だけ許可が必要", wpDetail: "ここからドライバーと個別の更新をインストールするには、Core に一度だけ許可が必要です: PC で Core > Gaming Mode > 静かな Windows を開き、「適用」を押してください。", stUnsupported: "新しい Steam は Core のプラグインでまだ動作しません", stUnknown: "新しい Steam が Core のプラグインで動くかまだわかりません", stCantCheck: "新しい Steam が Core のプラグインで動くか確認できません", tdSkipped: "実行中のため移動しませんでした: {names}。Core のプラグインを再起動してから、もう一度お試しください。", r_decky: "プラグイン", notConfigured: "サーバー未設定", haNotConfigured: "未設定", tdRenamed: "重複したプラグイン: {n}", rnAttempt: "前回は完了しませんでした。もう一度お試しください。",
    rnRestarting: "古いフォルダーを片付けています。Core のプラグインはまもなく再起動します。", fxServer: "サーバーのアドレスを設定", fxHa: "Home Assistant を設定", needsYou: "対応が必要",
    srvTitle: "ホームサーバー", srvHint: "名前またはアドレス（例: serverv3、192.168.1.109）。", srvSave: "保存", srvCancel: "キャンセル", srvBad: "サーバーのアドレスではないようです。", srvSaved: "保存しました。サーバーを確認しています…", srvClear: "消去" },
  ko: { r_wuPerm: "Windows 업데이트", wpReady: "드라이버와 개별 업데이트 준비됨", wpNeeded: "한 번만 권한이 필요함", wpDetail: "여기서 드라이버와 개별 업데이트를 설치하려면 Core에 한 번만 권한이 필요합니다: PC에서 Core > Gaming Mode > 조용한 Windows를 열고 적용을 누르세요.", stUnsupported: "새 Steam은 아직 Core 플러그인과 작동하지 않습니다", stUnknown: "Core는 새 Steam이 플러그인과 작동하는지 아직 알 수 없습니다", stCantCheck: "Core가 새 Steam이 플러그인과 작동하는지 확인할 수 없습니다", tdSkipped: "실행 중이라 옮기지 않음: {names}. Core 플러그인을 다시 시작한 다음 다시 시도하세요.", r_decky: "플러그인", notConfigured: "서버가 설정되지 않음", haNotConfigured: "설정되지 않음", tdRenamed: "중복 플러그인: {n}개", rnAttempt: "지난번 시도가 끝나지 않았습니다. 다시 시도하세요.",
    rnRestarting: "이전 폴더를 치우는 중입니다. Core 플러그인이 곧 다시 시작됩니다.", fxServer: "서버 주소 설정", fxHa: "Home Assistant 설정", needsYou: "확인 필요",
    srvTitle: "홈 서버", srvHint: "이름 또는 주소 (예: serverv3, 192.168.1.109).", srvSave: "저장", srvCancel: "취소", srvBad: "서버 주소가 아닌 것 같습니다.", srvSaved: "저장했습니다. 서버를 확인하는 중…", srvClear: "지우기" },
  hi: { r_wuPerm: "Windows अपडेट", wpReady: "ड्राइवर और अलग-अलग अपडेट के लिए तैयार", wpNeeded: "एक बार की अनुमति चाहिए", wpDetail: "यहाँ से ड्राइवर और अलग-अलग अपडेट इंस्टॉल करने के लिए Core को एक बार की अनुमति चाहिए: PC पर Core > Gaming Mode > शांत Windows खोलें और लागू करें दबाएँ।", stUnsupported: "नया Steam अभी Core के प्लगइन के साथ काम नहीं करता", stUnknown: "Core अभी नहीं बता सकता कि नया Steam उसके प्लगइन के साथ काम करता है या नहीं", stCantCheck: "Core नहीं जाँच पा रहा कि नया Steam उसके प्लगइन के साथ काम करता है या नहीं", tdSkipped: "चल रहे हैं, इसलिए नहीं हटाए: {names}। Core के प्लगइन फिर शुरू करें, फिर कोशिश करें।", r_decky: "प्लगइन", notConfigured: "कोई सर्वर सेट नहीं", haNotConfigured: "सेट नहीं है", tdRenamed: "दोहरे प्लगइन: {n}", rnAttempt: "पिछली कोशिश पूरी नहीं हुई। फिर कोशिश करें।",
    rnRestarting: "पुराने फ़ोल्डर हटाकर रखे जा रहे हैं। Core के प्लगइन अभी फिर शुरू होंगे।", fxServer: "सर्वर का पता सेट करें", fxHa: "Home Assistant सेट करें", needsYou: "ध्यान चाहिए",
    srvTitle: "घर का सर्वर", srvHint: "इसका नाम या पता, जैसे serverv3 या 192.168.1.109।", srvSave: "सहेजें", srvCancel: "रद्द करें", srvBad: "यह सर्वर का पता नहीं लगता।", srvSaved: "सहेजा गया। सर्वर जाँचा जा रहा है…", srvClear: "साफ़ करें" },
};
// ---------- 3.4.10: wake the PC with any controller (docs/eternal/CONTROLLER-WAKE.md) ----------
// The agent's answer (GET /controller/wake, relayed by main.py's core_controller_wake) and its Health row
// ("controller-wake") read into one status line and a few detail lines. Settings > Controller (ControllerWakeSetting.tsx)
// imports these; they live here because this file stays self-contained (tests load it alone).
export type ControllerWakeState = "armed" | "checking" | "failed" | "off" | "no-sleep" | "permission" | "helper-outdated" | "no-devices"
  | "not-armed" | "bios" | "modern-standby" | "bluetooth-only";
export type WakePathData = { name: string; connection: "usb" | "receiver" | "bluetooth"; armed: boolean; programmable: boolean };
export type ControllerWakeView = {
  enabled: boolean; state: ControllerWakeState; armed: number; sleep: string; running: boolean; fix: boolean;
  paths: WakePathData[]; bluetooth: string[]; lastWake?: string; lastWakeAt?: string;
};

type WakeWords = {
  title: string; hint: string; health: string; armedOne: string; armedMany: string; checking: string; failed: string; off: string; noSleep: string;
  permission: string; outdated: string; noDevices: string; notArmed: string; bios: string; modern: string; btOnly: string;
  pathArmed: string; pathNotArmed: string; pathNoWake: string; btNote: string; biosHint: string; lastWake: string; tryAgain: string;
  usb: string; receiver: string; bluetooth: string;
};

const WAKE_WORDS: Record<string, WakeWords> = {
  en: {
    title: "Wake the PC with a controller", hint: "Press the controller's Steam or Guide button to wake the PC from sleep, through its receiver or cable.", health: "Controller wake",
    armedOne: "On · 1 device can wake the PC", armedMany: "On · {n} devices can wake the PC", checking: "Checking…", failed: "Core couldn't turn wake on. Try again.", off: "Off",
    noSleep: "This PC has no sleep to wake from", permission: "Core needs its one-time permission first (Health: Windows updates)", outdated: "Arrives with Core's next update",
    noDevices: "No controller receiver or USB controller connected", notArmed: "Wake is off for a connected controller. Try again.", bios: "Turn on USB wake in the PC's BIOS",
    modern: "This PC uses Modern Standby: Windows decides what wakes it", btOnly: "Bluetooth controllers can't wake this PC from sleep; a USB receiver can",
    pathArmed: "{name} ({how}): can wake the PC", pathNotArmed: "{name} ({how}): wake is off", pathNoWake: "{name} ({how}): Windows offers no wake for it",
    btNote: "Over Bluetooth ({names}): this PC's Bluetooth can't wake it. Use the controller's USB receiver or a cable.",
    biosHint: "If the controller still doesn't wake the PC, check the BIOS once: turn on USB wake (Resume by USB device) and turn off ErP.",
    lastWake: "Last woke from: {source}", tryAgain: "Try again", usb: "USB", receiver: "receiver", bluetooth: "Bluetooth",
  },
  it: {
    title: "Risveglia il PC con un controller", hint: "Premi il tasto Steam o Guide del controller per risvegliare il PC, tramite il suo ricevitore o il cavo.", health: "Risveglio con il controller",
    armedOne: "Attivo · 1 dispositivo può risvegliare il PC", armedMany: "Attivo · {n} dispositivi possono risvegliare il PC", checking: "Controllo…", failed: "Core non è riuscito ad attivare il risveglio. Riprova.", off: "Spento",
    noSleep: "Questo PC non ha una sospensione da cui risvegliarsi", permission: "Prima serve il permesso una tantum di Core (Salute: Aggiornamenti di Windows)", outdated: "Arriva con il prossimo aggiornamento di Core",
    noDevices: "Nessun ricevitore o controller USB collegato", notArmed: "Il risveglio è spento per un controller collegato. Riprova.", bios: "Attiva il risveglio USB nel BIOS del PC",
    modern: "Questo PC usa Modern Standby: è Windows a decidere cosa lo risveglia", btOnly: "I controller Bluetooth non possono risvegliare questo PC; un ricevitore USB sì",
    pathArmed: "{name} ({how}): può risvegliare il PC", pathNotArmed: "{name} ({how}): risveglio spento", pathNoWake: "{name} ({how}): Windows non offre il risveglio",
    btNote: "Via Bluetooth ({names}): il Bluetooth di questo PC non può risvegliarlo. Usa il ricevitore USB del controller o un cavo.",
    biosHint: "Se il controller ancora non risveglia il PC, controlla una volta il BIOS: attiva il risveglio USB (Resume by USB device) e disattiva ErP.",
    lastWake: "Ultimo risveglio da: {source}", tryAgain: "Riprova", usb: "USB", receiver: "ricevitore", bluetooth: "Bluetooth",
  },
  es: {
    title: "Activar el PC con un mando", hint: "Pulsa el botón Steam o Guía del mando para sacar el PC de la suspensión, por su receptor o por cable.", health: "Activar con el mando",
    armedOne: "Activado · 1 dispositivo puede activar el PC", armedMany: "Activado · {n} dispositivos pueden activar el PC", checking: "Comprobando…", failed: "Core no pudo activar el despertar. Vuelve a intentarlo.", off: "Desactivado",
    noSleep: "Este PC no tiene suspensión de la que despertar", permission: "Core necesita antes su permiso único (Salud: Actualizaciones de Windows)", outdated: "Llega con la próxima actualización de Core",
    noDevices: "No hay ningún receptor ni mando USB conectado", notArmed: "El despertar está desactivado para un mando conectado. Vuelve a intentarlo.", bios: "Activa el despertar por USB en la BIOS del PC",
    modern: "Este PC usa Modern Standby: Windows decide qué lo despierta", btOnly: "Los mandos Bluetooth no pueden despertar este PC; un receptor USB sí",
    pathArmed: "{name} ({how}): puede activar el PC", pathNotArmed: "{name} ({how}): despertar desactivado", pathNoWake: "{name} ({how}): Windows no ofrece despertar",
    btNote: "Por Bluetooth ({names}): el Bluetooth de este PC no puede despertarlo. Usa el receptor USB del mando o un cable.",
    biosHint: "Si el mando sigue sin despertar el PC, revisa la BIOS una vez: activa el despertar por USB (Resume by USB device) y desactiva ErP.",
    lastWake: "Se despertó por última vez por: {source}", tryAgain: "Reintentar", usb: "USB", receiver: "receptor", bluetooth: "Bluetooth",
  },
  fr: {
    title: "Réveiller le PC avec une manette", hint: "Appuie sur le bouton Steam ou Guide de la manette pour sortir le PC de veille, par son récepteur ou un câble.", health: "Réveil par la manette",
    armedOne: "Activé · 1 appareil peut réveiller le PC", armedMany: "Activé · {n} appareils peuvent réveiller le PC", checking: "Vérification…", failed: "Core n'a pas pu activer le réveil. Réessaie.", off: "Désactivé",
    noSleep: "Ce PC n'a pas de veille dont se réveiller", permission: "Core a d'abord besoin de son autorisation unique (Santé : Mises à jour de Windows)", outdated: "Arrive avec la prochaine mise à jour de Core",
    noDevices: "Aucun récepteur ni manette USB branché", notArmed: "Le réveil est désactivé pour une manette branchée. Réessaie.", bios: "Active le réveil par USB dans le BIOS du PC",
    modern: "Ce PC utilise Modern Standby : Windows décide de ce qui le réveille", btOnly: "Les manettes Bluetooth ne peuvent pas réveiller ce PC ; un récepteur USB, si",
    pathArmed: "{name} ({how}) : peut réveiller le PC", pathNotArmed: "{name} ({how}) : réveil désactivé", pathNoWake: "{name} ({how}) : Windows ne propose pas le réveil",
    btNote: "En Bluetooth ({names}) : le Bluetooth de ce PC ne peut pas le réveiller. Utilise le récepteur USB de la manette ou un câble.",
    biosHint: "Si la manette ne réveille toujours pas le PC, vérifie une fois le BIOS : active le réveil par USB (Resume by USB device) et désactive ErP.",
    lastWake: "Dernier réveil par : {source}", tryAgain: "Réessayer", usb: "USB", receiver: "récepteur", bluetooth: "Bluetooth",
  },
  de: {
    title: "PC mit einem Controller aufwecken", hint: "Drücke die Steam- oder Guide-Taste des Controllers, um den PC über seinen Empfänger oder per Kabel aus dem Standby zu holen.", health: "Wecken per Controller",
    armedOne: "An · 1 Gerät kann den PC wecken", armedMany: "An · {n} Geräte können den PC wecken", checking: "Prüfe…", failed: "Core konnte das Wecken nicht einschalten. Versuche es erneut.", off: "Aus",
    noSleep: "Dieser PC hat keinen Standby, aus dem er geweckt werden kann", permission: "Core braucht zuerst seine einmalige Erlaubnis (Zustand: Windows-Updates)", outdated: "Kommt mit dem nächsten Core-Update",
    noDevices: "Kein Empfänger und kein USB-Controller angeschlossen", notArmed: "Das Wecken ist für einen angeschlossenen Controller aus. Versuche es erneut.", bios: "USB-Wecken im BIOS des PCs einschalten",
    modern: "Dieser PC nutzt Modern Standby: Windows entscheidet, was ihn weckt", btOnly: "Bluetooth-Controller können diesen PC nicht wecken; ein USB-Empfänger schon",
    pathArmed: "{name} ({how}): kann den PC wecken", pathNotArmed: "{name} ({how}): Wecken aus", pathNoWake: "{name} ({how}): Windows bietet kein Wecken an",
    btNote: "Über Bluetooth ({names}): Das Bluetooth dieses PCs kann ihn nicht wecken. Nimm den USB-Empfänger des Controllers oder ein Kabel.",
    biosHint: "Weckt der Controller den PC immer noch nicht, prüfe einmal das BIOS: USB-Wecken (Resume by USB device) einschalten und ErP ausschalten.",
    lastWake: "Zuletzt geweckt von: {source}", tryAgain: "Erneut versuchen", usb: "USB", receiver: "Empfänger", bluetooth: "Bluetooth",
  },
  pt: {
    title: "Ativar o PC com um controle", hint: "Prima o botão Steam ou Guide do controle para tirar o PC da suspensão, pelo receptor ou pelo cabo.", health: "Ativar pelo controle",
    armedOne: "Ligado · 1 dispositivo pode ativar o PC", armedMany: "Ligado · {n} dispositivos podem ativar o PC", checking: "Verificando…", failed: "O Core não conseguiu ligar a ativação. Tente de novo.", off: "Desligado",
    noSleep: "Este PC não tem suspensão da qual acordar", permission: "O Core precisa antes da sua autorização única (Saúde: Atualizações do Windows)", outdated: "Chega com a próxima atualização do Core",
    noDevices: "Nenhum receptor ou controle USB conectado", notArmed: "A ativação está desligada para um controle conectado. Tente de novo.", bios: "Ligue a ativação por USB na BIOS do PC",
    modern: "Este PC usa Modern Standby: o Windows decide o que o acorda", btOnly: "Controles Bluetooth não podem acordar este PC; um receptor USB pode",
    pathArmed: "{name} ({how}): pode ativar o PC", pathNotArmed: "{name} ({how}): ativação desligada", pathNoWake: "{name} ({how}): o Windows não oferece ativação",
    btNote: "Por Bluetooth ({names}): o Bluetooth deste PC não consegue acordá-lo. Use o receptor USB do controle ou um cabo.",
    biosHint: "Se o controle ainda não acordar o PC, verifique a BIOS uma vez: ligue a ativação por USB (Resume by USB device) e desligue o ErP.",
    lastWake: "Acordou pela última vez por: {source}", tryAgain: "Tentar de novo", usb: "USB", receiver: "receptor", bluetooth: "Bluetooth",
  },
  uk: {
    title: "Будити ПК контролером", hint: "Натисніть кнопку Steam або Guide на контролері, щоб розбудити ПК через його приймач або кабель.", health: "Пробудження контролером",
    armedOne: "Увімкнено · 1 пристрій може будити ПК", armedMany: "Увімкнено · пристроїв, що можуть будити ПК: {n}", checking: "Перевірка…", failed: "Core не вдалося ввімкнути пробудження. Спробуйте ще раз.", off: "Вимкнено",
    noSleep: "Цей ПК не має сну, з якого його можна розбудити", permission: "Спершу Core потрібен одноразовий дозвіл (Стан: Оновлення Windows)", outdated: "З’явиться з наступним оновленням Core",
    noDevices: "Не підключено ні приймача, ні USB-контролера", notArmed: "Пробудження вимкнене для підключеного контролера. Спробуйте ще раз.", bios: "Увімкніть пробудження через USB у BIOS ПК",
    modern: "Цей ПК використовує Modern Standby: Windows сам вирішує, що його будить", btOnly: "Контролери Bluetooth не можуть будити цей ПК; USB-приймач може",
    pathArmed: "{name} ({how}): може будити ПК", pathNotArmed: "{name} ({how}): пробудження вимкнене", pathNoWake: "{name} ({how}): Windows не пропонує пробудження",
    btNote: "Через Bluetooth ({names}): Bluetooth цього ПК не може його розбудити. Використовуйте USB-приймач контролера або кабель.",
    biosHint: "Якщо контролер і далі не будить ПК, один раз перевірте BIOS: увімкніть пробудження через USB (Resume by USB device) і вимкніть ErP.",
    lastWake: "Востаннє розбудив: {source}", tryAgain: "Спробувати ще раз", usb: "USB", receiver: "приймач", bluetooth: "Bluetooth",
  },
  ru: {
    title: "Будить ПК контроллером", hint: "Нажмите кнопку Steam или Guide на контроллере, чтобы разбудить ПК через его приёмник или кабель.", health: "Пробуждение контроллером",
    armedOne: "Включено · 1 устройство может будить ПК", armedMany: "Включено · устройств, которые могут будить ПК: {n}", checking: "Проверка…", failed: "Core не удалось включить пробуждение. Попробуйте ещё раз.", off: "Выключено",
    noSleep: "У этого ПК нет сна, из которого его можно разбудить", permission: "Сначала Core нужно одноразовое разрешение (Состояние: Обновления Windows)", outdated: "Появится со следующим обновлением Core",
    noDevices: "Не подключены ни приёмник, ни USB-контроллер", notArmed: "Пробуждение выключено для подключённого контроллера. Попробуйте ещё раз.", bios: "Включите пробуждение по USB в BIOS ПК",
    modern: "Этот ПК использует Modern Standby: Windows сама решает, что его будит", btOnly: "Контроллеры Bluetooth не могут будить этот ПК; USB-приёмник может",
    pathArmed: "{name} ({how}): может будить ПК", pathNotArmed: "{name} ({how}): пробуждение выключено", pathNoWake: "{name} ({how}): Windows не предлагает пробуждение",
    btNote: "По Bluetooth ({names}): Bluetooth этого ПК не может его разбудить. Используйте USB-приёмник контроллера или кабель.",
    biosHint: "Если контроллер всё ещё не будит ПК, один раз проверьте BIOS: включите пробуждение по USB (Resume by USB device) и выключите ErP.",
    lastWake: "Последний раз разбудил: {source}", tryAgain: "Попробовать ещё раз", usb: "USB", receiver: "приёмник", bluetooth: "Bluetooth",
  },
  zh: {
    title: "用控制器唤醒电脑", hint: "按控制器的 Steam 或 Guide 键，即可通过接收器或数据线将电脑从睡眠中唤醒。", health: "控制器唤醒",
    armedOne: "已开启 · 1 个设备可以唤醒电脑", armedMany: "已开启 · {n} 个设备可以唤醒电脑", checking: "正在检查…", failed: "Core 无法开启唤醒。请重试。", off: "已关闭",
    noSleep: "这台电脑没有可以唤醒的睡眠状态", permission: "Core 需要先获得一次性授权（健康：Windows 更新）", outdated: "将随 Core 的下一次更新提供",
    noDevices: "未连接接收器或 USB 控制器", notArmed: "已连接的控制器的唤醒已关闭。请重试。", bios: "请在电脑的 BIOS 中开启 USB 唤醒",
    modern: "这台电脑使用新式待机：由 Windows 决定什么可以唤醒它", btOnly: "蓝牙控制器无法将这台电脑从睡眠中唤醒；USB 接收器可以",
    pathArmed: "{name}（{how}）：可以唤醒电脑", pathNotArmed: "{name}（{how}）：唤醒已关闭", pathNoWake: "{name}（{how}）：Windows 不提供唤醒",
    btNote: "通过蓝牙连接（{names}）：这台电脑的蓝牙无法唤醒它。请使用控制器的 USB 接收器或数据线。",
    biosHint: "如果控制器仍然无法唤醒电脑，请检查一次 BIOS：开启 USB 唤醒（Resume by USB device）并关闭 ErP。",
    lastWake: "上次唤醒来源：{source}", tryAgain: "重试", usb: "USB", receiver: "接收器", bluetooth: "蓝牙",
  },
  ja: {
    title: "コントローラーで PC を起こす", hint: "コントローラーの Steam ボタンまたはガイドボタンを押すと、レシーバーやケーブル経由で PC がスリープから復帰します。", health: "コントローラーで復帰",
    armedOne: "オン · 1 台のデバイスで PC を起こせます", armedMany: "オン · {n} 台のデバイスで PC を起こせます", checking: "確認しています…", failed: "Core は復帰をオンにできませんでした。もう一度お試しください。", off: "オフ",
    noSleep: "この PC には復帰するスリープがありません", permission: "先に Core の一度だけの許可が必要です（ヘルス: Windows の更新）", outdated: "Core の次の更新で使えるようになります",
    noDevices: "レシーバーも USB コントローラーも接続されていません", notArmed: "接続中のコントローラーの復帰がオフです。もう一度お試しください。", bios: "PC の BIOS で USB からの復帰をオンにしてください",
    modern: "この PC はモダンスタンバイを使います。何で復帰するかは Windows が決めます", btOnly: "Bluetooth コントローラーではこの PC をスリープから起こせません。USB レシーバーなら起こせます",
    pathArmed: "{name}（{how}）: PC を起こせます", pathNotArmed: "{name}（{how}）: 復帰がオフ", pathNoWake: "{name}（{how}）: Windows が復帰に対応していません",
    btNote: "Bluetooth 接続（{names}）: この PC の Bluetooth では起こせません。コントローラーの USB レシーバーかケーブルを使ってください。",
    biosHint: "それでもコントローラーで PC が起きない場合は、一度 BIOS を確認してください: USB からの復帰（Resume by USB device）をオンにし、ErP をオフにします。",
    lastWake: "前回の復帰元: {source}", tryAgain: "もう一度", usb: "USB", receiver: "レシーバー", bluetooth: "Bluetooth",
  },
  ko: {
    title: "컨트롤러로 PC 깨우기", hint: "컨트롤러의 Steam 또는 가이드 버튼을 누르면 수신기나 케이블을 통해 PC가 절전에서 깨어납니다.", health: "컨트롤러로 깨우기",
    armedOne: "켜짐 · 장치 1개로 PC를 깨울 수 있음", armedMany: "켜짐 · 장치 {n}개로 PC를 깨울 수 있음", checking: "확인하는 중…", failed: "Core가 깨우기를 켜지 못했습니다. 다시 시도하세요.", off: "꺼짐",
    noSleep: "이 PC에는 깨울 절전 상태가 없습니다", permission: "먼저 Core에 한 번만 권한이 필요합니다(상태: Windows 업데이트)", outdated: "Core의 다음 업데이트와 함께 제공됩니다",
    noDevices: "연결된 수신기나 USB 컨트롤러가 없음", notArmed: "연결된 컨트롤러의 깨우기가 꺼져 있습니다. 다시 시도하세요.", bios: "PC의 BIOS에서 USB 깨우기를 켜세요",
    modern: "이 PC는 모던 대기를 사용합니다. 무엇으로 깨울지는 Windows가 정합니다", btOnly: "블루투스 컨트롤러로는 이 PC를 절전에서 깨울 수 없습니다. USB 수신기는 가능합니다",
    pathArmed: "{name}({how}): PC를 깨울 수 있음", pathNotArmed: "{name}({how}): 깨우기 꺼짐", pathNoWake: "{name}({how}): Windows가 깨우기를 제공하지 않음",
    btNote: "블루투스 연결({names}): 이 PC의 블루투스로는 깨울 수 없습니다. 컨트롤러의 USB 수신기나 케이블을 쓰세요.",
    biosHint: "그래도 컨트롤러로 PC가 깨어나지 않으면 BIOS를 한 번 확인하세요: USB 깨우기(Resume by USB device)를 켜고 ErP를 끄세요.",
    lastWake: "마지막으로 깨운 장치: {source}", tryAgain: "다시 시도", usb: "USB", receiver: "수신기", bluetooth: "블루투스",
  },
  hi: {
    title: "कंट्रोलर से PC जगाएँ", hint: "कंट्रोलर का Steam या Guide बटन दबाएँ, उसके रिसीवर या केबल से PC स्लीप से जाग जाएगा।", health: "कंट्रोलर से जगाना",
    armedOne: "चालू · 1 डिवाइस PC जगा सकता है", armedMany: "चालू · {n} डिवाइस PC जगा सकते हैं", checking: "जाँच हो रही है…", failed: "Core जगाना चालू नहीं कर सका। फिर कोशिश करें।", off: "बंद",
    noSleep: "इस PC में जगाने लायक स्लीप नहीं है", permission: "पहले Core को एक बार की अनुमति चाहिए (हेल्थ: Windows अपडेट)", outdated: "Core के अगले अपडेट के साथ आएगा",
    noDevices: "कोई रिसीवर या USB कंट्रोलर जुड़ा नहीं है", notArmed: "जुड़े कंट्रोलर के लिए जगाना बंद है। फिर कोशिश करें।", bios: "PC के BIOS में USB से जगाना चालू करें",
    modern: "यह PC Modern Standby इस्तेमाल करता है: इसे क्या जगाएगा, Windows तय करता है", btOnly: "Bluetooth कंट्रोलर इस PC को स्लीप से नहीं जगा सकते; USB रिसीवर जगा सकता है",
    pathArmed: "{name} ({how}): PC जगा सकता है", pathNotArmed: "{name} ({how}): जगाना बंद", pathNoWake: "{name} ({how}): Windows इसके लिए जगाना नहीं देता",
    btNote: "Bluetooth से ({names}): इस PC का Bluetooth इसे नहीं जगा सकता। कंट्रोलर का USB रिसीवर या केबल इस्तेमाल करें।",
    biosHint: "अगर कंट्रोलर फिर भी PC नहीं जगाता, तो एक बार BIOS जाँचें: USB से जगाना (Resume by USB device) चालू करें और ErP बंद करें।",
    lastWake: "पिछली बार जगाया: {source}", tryAgain: "फिर कोशिश करें", usb: "USB", receiver: "रिसीवर", bluetooth: "Bluetooth",
  },
};

export const controllerWakeLanguages = Object.keys(WAKE_WORDS);

export function controllerWakeWords(locale: string): WakeWords {
  const aliases: Record<string, string> = { english: "en", italian: "it", german: "de", spanish: "es", latam: "es", french: "fr", brazilian: "pt", portuguese: "pt", russian: "ru", ukrainian: "uk", ua: "uk", schinese: "zh", tchinese: "zh", japanese: "ja", koreana: "ko", hindi: "hi" };
  const key = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WAKE_WORDS[aliases[key] ?? key] ?? WAKE_WORDS.en;
}

const WAKE_STATES: readonly ControllerWakeState[] = ["armed", "checking", "failed", "off", "no-sleep", "permission", "helper-outdated", "no-devices", "not-armed", "bios", "modern-standby", "bluetooth-only"];

export function parseControllerWake(answer: unknown): ControllerWakeView | undefined {
  if (!answer || typeof answer !== "object") return undefined;
  const data = answer as Record<string, unknown>;
  const state = WAKE_STATES.includes(data.state as ControllerWakeState) ? data.state as ControllerWakeState : undefined;
  if (!state) return undefined;
  const paths = (Array.isArray(data.paths) ? data.paths : []).slice(0, 16).flatMap((item): WakePathData[] => {
    if (!item || typeof item !== "object") return [];
    const path = item as Record<string, unknown>;
    const name = clean(path.name);
    const connection = path.connection === "usb" || path.connection === "receiver" || path.connection === "bluetooth" ? path.connection : undefined;
    return name && connection ? [{ name, connection, armed: path.armed === true, programmable: path.programmable === true }] : [];
  });
  return {
    enabled: data.enabled !== false, state, armed: Math.max(0, Math.floor(Number(data.armed) || 0)), sleep: clean(data.sleep, 20), running: data.running === true,
    fix: data.fix === "controller-wake-arm", paths, bluetooth: (Array.isArray(data.bluetooth) ? data.bluetooth : []).map(name => clean(name)).filter(Boolean).slice(0, 6),
    lastWake: clean(data.lastWake, 80) || undefined, lastWakeAt: typeof data.lastWakeAt === "string" ? data.lastWakeAt : undefined,
  };
}


// The one-line status under the setting, and the Health row's value.
export function controllerWakeLine(view: ControllerWakeView | undefined, locale: string): string {
  const w = controllerWakeWords(locale);
  if (!view) return w.checking;
  switch (view.state) {
    case "armed": return view.armed === 1 ? w.armedOne : fill(w.armedMany, { n: view.armed });
    case "checking": return w.checking;
    case "failed": return w.failed;
    case "off": return w.off;
    case "no-sleep": return w.noSleep;
    case "permission": return w.permission;
    case "helper-outdated": return w.outdated;
    case "no-devices": return w.noDevices;
    case "not-armed": return w.notArmed;
    case "bios": return w.bios;
    case "modern-standby": return w.modern;
    case "bluetooth-only": return w.btOnly;
  }
}

// Health's detail lines: each way a controller can wake the PC, the Bluetooth note, the BIOS check, the last wake.
export function controllerWakeDetails(view: ControllerWakeView | undefined, locale: string): string[] {
  if (!view || view.state === "off") return [];
  const w = controllerWakeWords(locale);
  const how = (connection: WakePathData["connection"]) => connection === "usb" ? w.usb : connection === "receiver" ? w.receiver : w.bluetooth;
  const lines = view.paths.filter(path => path.connection !== "bluetooth" || path.armed)
    .map(path => fill(path.armed ? w.pathArmed : path.programmable ? w.pathNotArmed : w.pathNoWake, { name: path.name, how: how(path.connection) }));
  const bluetooth = view.paths.filter(path => path.connection === "bluetooth" && !path.armed).map(path => path.name);
  if (bluetooth.length && view.state !== "bluetooth-only") lines.push(fill(w.btNote, { names: [...new Set(bluetooth)].join(", ") }));
  // Core can't read the BIOS: whenever Windows says a path is armed on a PC that sleeps in S3, the one check left is there.
  if ((view.state === "armed" && view.sleep === "s3") || view.state === "bios") lines.push(w.biosHint);
  if (view.lastWake) lines.push(fill(w.lastWake, { source: view.lastWake }));
  return lines;
}


// ---------- 3.4.10: the PC clock (docs/eternal/CLOCK.md) ----------
// The agent's "pc-clock" row: the offset in whole seconds (positive: the PC is behind). Amounts use the TV language's own
// unit words and plurals (Intl's unit format); "behind" and "ahead" are ours, in Core's 12 languages.
type ClockWords = { title: string; ok: string; behind: string; ahead: string; unknown: string; checking: string; syncFailed: string; permission: string; syncing: string; checked: string; server: string; internet: string; syncNow: string };
const CLOCK_WORDS: Record<string, ClockWords> = {
  en: { title: "PC clock", ok: "On time", behind: "{amount} behind", ahead: "{amount} ahead", unknown: "Couldn't reach a time server", checking: "Checking…", syncFailed: "Windows didn't take the new time. Try Sync now again.", permission: "Core needs its one-time permission to set the clock (see Windows updates).", syncing: "Syncing…", checked: "Checked against {source} {when}", server: "time.windows.com", internet: "the internet", syncNow: "Sync now" },
  it: { title: "Orologio del PC", ok: "In orario", behind: "Indietro di {amount}", ahead: "Avanti di {amount}", unknown: "Nessun server dell'ora raggiungibile", checking: "Controllo…", syncFailed: "Windows non ha accettato l'ora nuova. Riprova con Sincronizza ora.", permission: "Core ha bisogno del permesso una tantum per regolare l'orologio (vedi Aggiornamenti di Windows).", syncing: "Sincronizzazione…", checked: "Confrontato con {source} {when}", server: "time.windows.com", internet: "internet", syncNow: "Sincronizza ora" },
  es: { title: "Reloj del PC", ok: "En hora", behind: "{amount} de retraso", ahead: "{amount} de adelanto", unknown: "No se pudo contactar con un servidor de hora", checking: "Comprobando…", syncFailed: "Windows no aceptó la hora nueva. Vuelve a probar Sincronizar ahora.", permission: "Core necesita su permiso único para ajustar el reloj (ver Actualizaciones de Windows).", syncing: "Sincronizando…", checked: "Comparado con {source} {when}", server: "time.windows.com", internet: "internet", syncNow: "Sincronizar ahora" },
  fr: { title: "Horloge du PC", ok: "À l'heure", behind: "{amount} de retard", ahead: "{amount} d'avance", unknown: "Aucun serveur de temps joignable", checking: "Vérification…", syncFailed: "Windows n'a pas pris la nouvelle heure. Réessaie Synchroniser.", permission: "Core a besoin de son autorisation unique pour régler l'horloge (voir Mises à jour de Windows).", syncing: "Synchronisation…", checked: "Comparée à {source} {when}", server: "time.windows.com", internet: "internet", syncNow: "Synchroniser" },
  de: { title: "PC-Uhr", ok: "Pünktlich", behind: "{amount} nach", ahead: "{amount} vor", unknown: "Kein Zeitserver erreichbar", checking: "Prüfe…", syncFailed: "Windows hat die neue Zeit nicht übernommen. Versuche Jetzt synchronisieren erneut.", permission: "Core braucht seine einmalige Erlaubnis, um die Uhr zu stellen (siehe Windows-Updates).", syncing: "Synchronisiere…", checked: "Verglichen mit {source} {when}", server: "time.windows.com", internet: "dem Internet", syncNow: "Jetzt synchronisieren" },
  pt: { title: "Relógio do PC", ok: "Na hora certa", behind: "{amount} atrasado", ahead: "{amount} adiantado", unknown: "Nenhum servidor de hora acessível", checking: "Verificando…", syncFailed: "O Windows não aceitou a nova hora. Tente Sincronizar agora de novo.", permission: "O Core precisa da sua autorização única para acertar o relógio (veja Atualizações do Windows).", syncing: "Sincronizando…", checked: "Comparado com {source} {when}", server: "time.windows.com", internet: "a internet", syncNow: "Sincronizar agora" },
  uk: { title: "Годинник ПК", ok: "Точний час", behind: "Відстає на {amount}", ahead: "Поспішає на {amount}", unknown: "Не вдалося зв’язатися з сервером часу", checking: "Перевірка…", syncFailed: "Windows не прийняв новий час. Спробуйте «Синхронізувати» ще раз.", permission: "Core потрібен одноразовий дозвіл, щоб налаштувати годинник (див. Оновлення Windows).", syncing: "Синхронізація…", checked: "Звірено з {source} {when}", server: "time.windows.com", internet: "інтернетом", syncNow: "Синхронізувати" },
  ru: { title: "Часы ПК", ok: "Точное время", behind: "Отстают на {amount}", ahead: "Спешат на {amount}", unknown: "Не удалось связаться с сервером времени", checking: "Проверка…", syncFailed: "Windows не принял новое время. Попробуйте «Синхронизировать» ещё раз.", permission: "Core нужно одноразовое разрешение, чтобы настроить часы (см. Обновления Windows).", syncing: "Синхронизация…", checked: "Сверено с {source} {when}", server: "time.windows.com", internet: "интернетом", syncNow: "Синхронизировать" },
  zh: { title: "电脑时钟", ok: "时间准确", behind: "慢了 {amount}", ahead: "快了 {amount}", unknown: "无法连接时间服务器", checking: "正在检查…", syncFailed: "Windows 没有接受新时间。请再按一次“立即同步”。", permission: "Core 需要一次性授权才能校准时钟（见 Windows 更新）。", syncing: "正在同步…", checked: "{when}与 {source} 核对", server: "time.windows.com", internet: "互联网", syncNow: "立即同步" },
  ja: { title: "PC の時計", ok: "正確です", behind: "{amount}遅れています", ahead: "{amount}進んでいます", unknown: "時刻サーバーに接続できません", checking: "確認しています…", syncFailed: "Windows が新しい時刻を受け付けませんでした。もう一度「今すぐ同期」を押してください。", permission: "時計を合わせるには Core の一度だけの許可が必要です（Windows の更新を参照）。", syncing: "同期しています…", checked: "{when} {source} と照合", server: "time.windows.com", internet: "インターネット", syncNow: "今すぐ同期" },
  ko: { title: "PC 시계", ok: "정확함", behind: "{amount} 느림", ahead: "{amount} 빠름", unknown: "시간 서버에 연결할 수 없음", checking: "확인하는 중…", syncFailed: "Windows가 새 시간을 받아들이지 않았습니다. 지금 동기화를 다시 누르세요.", permission: "시계를 맞추려면 Core에 한 번만 권한이 필요합니다(Windows 업데이트 참조).", syncing: "동기화하는 중…", checked: "{when} {source}와 비교", server: "time.windows.com", internet: "인터넷", syncNow: "지금 동기화" },
  hi: { title: "PC की घड़ी", ok: "समय सही है", behind: "{amount} पीछे", ahead: "{amount} आगे", unknown: "किसी टाइम सर्वर तक नहीं पहुँच पाए", checking: "जाँच हो रही है…", syncFailed: "Windows ने नया समय नहीं लिया। फिर से अभी सिंक करें दबाएँ।", permission: "घड़ी सेट करने के लिए Core को एक बार की अनुमति चाहिए (Windows अपडेट देखें)।", syncing: "सिंक हो रहा है…", checked: "{source} से {when} मिलाया गया", server: "time.windows.com", internet: "इंटरनेट", syncNow: "अभी सिंक करें" },
};

export const clockLanguages = Object.keys(CLOCK_WORDS);

export function clockWords(locale: string): ClockWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return CLOCK_WORDS[language === "ua" ? "uk" : language] ?? CLOCK_WORDS.en;
}

// 45 → "45 seconds", 120 → "2 minutes", 5400 → "2 hours": seconds under 90, minutes under 90, hours under 36, then days.
export function clockAmount(seconds: number, locale: string): string {
  const s = Math.abs(Math.round(seconds));
  const [value, unit] = s < 90 ? [s, "second"] : s < 5400 ? [Math.round(s / 60), "minute"] : s < 129600 ? [Math.round(s / 3600), "hour"] : [Math.round(s / 86400), "day"];
  const language = clockLanguages.includes(String(locale || "en").toLowerCase().split(/[-_]/)[0]) ? String(locale).toLowerCase().split(/[-_]/)[0] : "en";
  try { return new Intl.NumberFormat(language, { style: "unit", unit, unitDisplay: "long" }).format(value); }
  catch { return `${value} ${unit}${value === 1 ? "" : "s"}`; }
}

// ---------- Mark IV safety net (docs/eternal/SAFETY-NET.md) ----------
// The agent's "core-safety" row: the previous Core kept, the copy of the settings, the last Core check. The step names
// are shared with the Core check's own screens (coreCheckLocale.ts).
export type SafetyStep = "agent" | "heartbeat" | "home" | "quick-access" | "core-tab" | "game-launch" | "game-return" | "restore";
export type SafetyWords = { title: string; ready: string; noRollback: string; noBackup: string; pending: string; failedOne: string; failedMany: string; damaged: string;
  kept: string; saved: string; checked: string; failedSteps: string; steps: Record<SafetyStep, string> };
const SAFETY_WORDS: Record<string, SafetyWords> = {
  en: { title: "Safety net", ready: "Ready to go back", noRollback: "No earlier Core kept yet", noBackup: "No copy of your settings yet", pending: "Core check waits for a quiet moment",
    failedOne: "Last Core check: 1 problem", failedMany: "Last Core check: {n} problems", damaged: "The copy of your settings is damaged",
    kept: "Core {version} kept for going back", saved: "Settings copied {when}", checked: "Core check passed {when}", failedSteps: "Didn't work: {steps}",
    steps: { agent: "Core's service", heartbeat: "Core in Big Picture", home: "Home", "quick-access": "Quick Access", "core-tab": "Core's Quick Access tab", "game-launch": "Starting a game", "game-return": "Coming back from a game", restore: "Putting everything back" } },
  it: { title: "Rete di sicurezza", ready: "Pronto per tornare indietro", noRollback: "Nessun Core precedente conservato", noBackup: "Ancora nessuna copia delle impostazioni", pending: "Il controllo di Core aspetta un momento tranquillo",
    failedOne: "Ultimo controllo di Core: 1 problema", failedMany: "Ultimo controllo di Core: {n} problemi", damaged: "La copia delle impostazioni è danneggiata",
    kept: "Core {version} conservato per tornare indietro", saved: "Impostazioni copiate {when}", checked: "Controllo di Core superato {when}", failedSteps: "Non ha funzionato: {steps}",
    steps: { agent: "Servizio di Core", heartbeat: "Core in Big Picture", home: "Home", "quick-access": "Accesso rapido", "core-tab": "Scheda Core dell'Accesso rapido", "game-launch": "Avvio di un gioco", "game-return": "Ritorno da un gioco", restore: "Rimettere tutto a posto" } },
  es: { title: "Red de seguridad", ready: "Listo para volver atrás", noRollback: "Aún no se guarda un Core anterior", noBackup: "Aún no hay copia de tus ajustes", pending: "La comprobación de Core espera un momento tranquilo",
    failedOne: "Última comprobación de Core: 1 problema", failedMany: "Última comprobación de Core: {n} problemas", damaged: "La copia de tus ajustes está dañada",
    kept: "Core {version} guardado para volver", saved: "Ajustes copiados {when}", checked: "Comprobación de Core superada {when}", failedSteps: "No funcionó: {steps}",
    steps: { agent: "Servicio de Core", heartbeat: "Core en Big Picture", home: "Inicio", "quick-access": "Acceso rápido", "core-tab": "Pestaña de Core en Acceso rápido", "game-launch": "Iniciar un juego", "game-return": "Volver de un juego", restore: "Dejarlo todo como estaba" } },
  fr: { title: "Filet de sécurité", ready: "Prêt à revenir en arrière", noRollback: "Aucun Core précédent conservé", noBackup: "Pas encore de copie de vos réglages", pending: "La vérification de Core attend un moment calme",
    failedOne: "Dernière vérification de Core : 1 problème", failedMany: "Dernière vérification de Core : {n} problèmes", damaged: "La copie de vos réglages est endommagée",
    kept: "Core {version} conservé pour revenir", saved: "Réglages copiés {when}", checked: "Vérification de Core réussie {when}", failedSteps: "N'a pas marché : {steps}",
    steps: { agent: "Service de Core", heartbeat: "Core dans Big Picture", home: "Accueil", "quick-access": "Accès rapide", "core-tab": "Onglet Core de l'Accès rapide", "game-launch": "Lancer un jeu", "game-return": "Revenir d'un jeu", restore: "Tout remettre en place" } },
  de: { title: "Sicherheitsnetz", ready: "Bereit zum Zurückgehen", noRollback: "Noch kein früherer Core gespeichert", noBackup: "Noch keine Kopie deiner Einstellungen", pending: "Die Core-Prüfung wartet auf einen ruhigen Moment",
    failedOne: "Letzte Core-Prüfung: 1 Problem", failedMany: "Letzte Core-Prüfung: {n} Probleme", damaged: "Die Kopie deiner Einstellungen ist beschädigt",
    kept: "Core {version} zum Zurückgehen gespeichert", saved: "Einstellungen kopiert {when}", checked: "Core-Prüfung bestanden {when}", failedSteps: "Hat nicht geklappt: {steps}",
    steps: { agent: "Core-Dienst", heartbeat: "Core in Big Picture", home: "Startseite", "quick-access": "Schnellzugriff", "core-tab": "Core-Tab im Schnellzugriff", "game-launch": "Ein Spiel starten", "game-return": "Aus einem Spiel zurückkehren", restore: "Alles zurückstellen" } },
  pt: { title: "Rede de segurança", ready: "Pronto para voltar", noRollback: "Ainda não há um Core anterior guardado", noBackup: "Ainda não há cópia das suas configurações", pending: "A verificação do Core espera um momento tranquilo",
    failedOne: "Última verificação do Core: 1 problema", failedMany: "Última verificação do Core: {n} problemas", damaged: "A cópia das suas configurações está danificada",
    kept: "Core {version} guardado para voltar", saved: "Configurações copiadas {when}", checked: "Verificação do Core aprovada {when}", failedSteps: "Não funcionou: {steps}",
    steps: { agent: "Serviço do Core", heartbeat: "Core no Big Picture", home: "Início", "quick-access": "Acesso rápido", "core-tab": "Aba do Core no Acesso rápido", "game-launch": "Abrir um jogo", "game-return": "Voltar de um jogo", restore: "Deixar tudo como estava" } },
  uk: { title: "Страховка", ready: "Можна повернутися", noRollback: "Попередній Core ще не збережено", noBackup: "Копії налаштувань ще немає", pending: "Перевірка Core чекає на тиху хвилину",
    failedOne: "Остання перевірка Core: 1 проблема", failedMany: "Остання перевірка Core: проблем — {n}", damaged: "Копія налаштувань пошкоджена",
    kept: "Core {version} збережено для повернення", saved: "Налаштування скопійовано {when}", checked: "Перевірку Core пройдено {when}", failedSteps: "Не спрацювало: {steps}",
    steps: { agent: "Служба Core", heartbeat: "Core у Big Picture", home: "Головна", "quick-access": "Швидкий доступ", "core-tab": "Вкладка Core у швидкому доступі", "game-launch": "Запуск гри", "game-return": "Повернення з гри", restore: "Повернення всього на місце" } },
  ru: { title: "Страховка", ready: "Можно вернуться", noRollback: "Предыдущий Core ещё не сохранён", noBackup: "Копии настроек ещё нет", pending: "Проверка Core ждёт спокойной минуты",
    failedOne: "Последняя проверка Core: 1 проблема", failedMany: "Последняя проверка Core: проблем — {n}", damaged: "Копия настроек повреждена",
    kept: "Core {version} сохранён для возврата", saved: "Настройки скопированы {when}", checked: "Проверка Core пройдена {when}", failedSteps: "Не сработало: {steps}",
    steps: { agent: "Служба Core", heartbeat: "Core в Big Picture", home: "Главная", "quick-access": "Быстрый доступ", "core-tab": "Вкладка Core в быстром доступе", "game-launch": "Запуск игры", "game-return": "Возврат из игры", restore: "Возврат всего на место" } },
  zh: { title: "安全网", ready: "可以随时退回", noRollback: "还没有保留旧版 Core", noBackup: "还没有设置的副本", pending: "Core 检查在等一个空闲时刻",
    failedOne: "上次 Core 检查：1 个问题", failedMany: "上次 Core 检查：{n} 个问题", damaged: "设置的副本已损坏",
    kept: "已保留 Core {version} 以便退回", saved: "设置已复制（{when}）", checked: "Core 检查已通过（{when}）", failedSteps: "未成功：{steps}",
    steps: { agent: "Core 服务", heartbeat: "Big Picture 中的 Core", home: "主页", "quick-access": "快速访问", "core-tab": "快速访问中的 Core 标签", "game-launch": "启动游戏", "game-return": "从游戏返回", restore: "一切复原" } },
  ja: { title: "セーフティネット", ready: "いつでも戻せます", noRollback: "以前の Core はまだ保存されていません", noBackup: "設定のコピーはまだありません", pending: "Core チェックは静かなときを待っています",
    failedOne: "前回の Core チェック: 問題 1 件", failedMany: "前回の Core チェック: 問題 {n} 件", damaged: "設定のコピーが破損しています",
    kept: "戻すために Core {version} を保存済み", saved: "設定をコピーしました（{when}）", checked: "Core チェックに合格（{when}）", failedSteps: "うまくいかなかった項目: {steps}",
    steps: { agent: "Core のサービス", heartbeat: "Big Picture の Core", home: "ホーム", "quick-access": "クイックアクセス", "core-tab": "クイックアクセスの Core タブ", "game-launch": "ゲームの起動", "game-return": "ゲームからの復帰", restore: "すべてを元に戻す" } },
  ko: { title: "안전망", ready: "언제든 되돌릴 수 있음", noRollback: "아직 보관된 이전 Core가 없음", noBackup: "아직 설정 사본이 없음", pending: "Core 점검이 한가한 때를 기다리는 중",
    failedOne: "마지막 Core 점검: 문제 1개", failedMany: "마지막 Core 점검: 문제 {n}개", damaged: "설정 사본이 손상됨",
    kept: "되돌리기용 Core {version} 보관됨", saved: "설정 복사됨 {when}", checked: "Core 점검 통과 {when}", failedSteps: "작동하지 않음: {steps}",
    steps: { agent: "Core 서비스", heartbeat: "Big Picture의 Core", home: "홈", "quick-access": "빠른 실행", "core-tab": "빠른 실행의 Core 탭", "game-launch": "게임 시작", "game-return": "게임에서 돌아오기", restore: "모두 원래대로" } },
  hi: { title: "सुरक्षा जाल", ready: "वापस जाने के लिए तैयार", noRollback: "अभी कोई पिछला Core नहीं रखा गया", noBackup: "अभी सेटिंग्स की कोई कॉपी नहीं", pending: "Core जाँच एक शांत पल का इंतज़ार कर रही है",
    failedOne: "पिछली Core जाँच: 1 समस्या", failedMany: "पिछली Core जाँच: {n} समस्याएँ", damaged: "सेटिंग्स की कॉपी खराब है",
    kept: "वापस जाने के लिए Core {version} रखा गया", saved: "सेटिंग्स कॉपी हुईं {when}", checked: "Core जाँच पास हुई {when}", failedSteps: "काम नहीं किया: {steps}",
    steps: { agent: "Core सेवा", heartbeat: "Big Picture में Core", home: "होम", "quick-access": "क्विक एक्सेस", "core-tab": "क्विक एक्सेस का Core टैब", "game-launch": "गेम शुरू करना", "game-return": "गेम से लौटना", restore: "सब कुछ वापस रखना" } },
};

export const safetyLanguages = Object.keys(SAFETY_WORDS);

export function safetyWords(locale: string): SafetyWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return SAFETY_WORDS[language === "ua" ? "uk" : language] ?? SAFETY_WORDS.en;
}

// The row's value and details from the agent's data (CoreSafetyGate.Health).
export function safetyLine(state: string, data: Record<string, unknown>, locale: string, when: (value: unknown) => string): { value: string; details: string[] } {
  const w = safetyWords(locale);
  const details: string[] = [];
  const failed = Array.isArray(data.checkSteps) ? (data.checkSteps as unknown[]).filter((key): key is SafetyStep => typeof key === "string" && key in w.steps) : [];
  if (typeof data.kept === "string" && /^\d+\.\d+\.\d+$/.test(data.kept)) details.push(w.kept.replace("{version}", data.kept));
  if (typeof data.backupAt === "string") details.push(w.saved.replace("{when}", when(data.backupAt)));
  if (state === "check-failed" && failed.length) details.push(w.failedSteps.replace("{steps}", failed.map(key => w.steps[key]).join(", ")));
  else if (state !== "check-failed" && typeof data.checkAt === "string" && data.checkVersion !== undefined && state !== "check-pending") details.push(w.checked.replace("{when}", when(data.checkAt)));
  const n = Math.max(1, failed.length || Number(data.checkFailed) || 1);
  const value = state === "ready" ? w.ready : state === "no-rollback" ? w.noRollback : state === "no-backup" ? w.noBackup : state === "check-pending" ? w.pending
    : state === "check-failed" ? (n === 1 ? w.failedOne : w.failedMany.replace("{n}", String(n))) : state === "backup-damaged" ? w.damaged : "";
  return { value, details };
}

export function clockLine(state: string, offsetSeconds: unknown, locale: string): string {
  const w = clockWords(locale);
  const offset = typeof offsetSeconds === "number" && Number.isFinite(offsetSeconds) ? offsetSeconds : undefined;
  if ((state === "off" || state === "sync-failed" || state === "off-permission") && offset !== undefined)
    return (offset > 0 ? w.behind : w.ahead).replace("{amount}", clockAmount(offset, locale));
  return state === "ok" ? w.ok : state === "unknown" ? w.unknown : w.checking;
}

for (const [language, table] of Object.entries(copy345)) Object.assign(copy[language] ?? {}, table);
// 3.4.11 (3.4.10 tour 66: "Pair the TV on the PC"): the TV row's fix runs from the TV (CoreTvPair.tsx, the same words as
// coreTvPairing.ts's "pair").
const tvPairHealthCopy: Record<string, Copy> = {
  en: { fxTv: "Pair the TV" }, it: { fxTv: "Abbina la TV" }, es: { fxTv: "Vincular la TV" }, fr: { fxTv: "Associer la TV" }, de: { fxTv: "Fernseher koppeln" },
  pt: { fxTv: "Emparelhar a TV" }, uk: { fxTv: "Підключити ТВ" }, ru: { fxTv: "Подключить ТВ" }, zh: { fxTv: "配对电视" }, ja: { fxTv: "テレビをペアリング" },
  ko: { fxTv: "TV 페어링" }, hi: { fxTv: "TV पेयर करें" },
};
for (const [language, table] of Object.entries(tvPairHealthCopy)) Object.assign(copy[language] ?? {}, table);
// 3.4.10: the controller-wake row's title (its words are WAKE_WORDS above).
for (const language of controllerWakeLanguages) Object.assign(copy[language] ?? {}, { r_cwake: controllerWakeWords(language).health, aCwake: controllerWakeWords(language).tryAgain });
// 3.4.10: the PC clock row's title and its Sync now button (CLOCK_WORDS above).
for (const language of clockLanguages) Object.assign(copy[language] ?? {}, { r_clock: clockWords(language).title, aClockSync: clockWords(language).syncNow });
// Mark IV safety net: the row's title (SAFETY_WORDS above).
for (const language of safetyLanguages) Object.assign(copy[language] ?? {}, { r_safety: safetyWords(language).title });

// Core 3.5.5 (docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check's row ("update-check", core-smoke.json) and
// the Steam beta check's row ("steam-lab", steam-lab.json). The words are the ones in core3505Locale.ts (a test keeps
// them equal); this file stays self-contained.
export const FOUNDATION_ROW_WORDS: Record<string, { words: Record<string, string>; steps: Record<string, string> }> = {
  en: { words: {"r_update":"After the update","r_lab":"Steam beta check","upPassed":"All good {when}","upNotes":"All good {when} · {n} to look at","upFailed":"Didn't work: {steps}","upCore":"Core {version}","upPlugin":"Core's Big Picture part {version} (small update)","upFrom":"Updated from {version}","upUndo":"Undo was offered","labOn":"Steam {version} · {branch}","labSame":"Nothing Core relies on changed","labChanged":"Steam changed {n} things Core relies on","labMaps":"Class maps gone: {list}","labKeys":"Keys gone: {list}","labTargets":"No longer matching: {list}","labChecks":"Checks failing: {list}","labRoutes":"Pages not reached: {list}"},
    steps: {"agent":"Core's service","routes":"Core's answers","plugin":"Core in Big Picture","core-ui":"Core's look","home":"Home","quick-access":"Quick Access","boot-cue":"Start-up sequence","plugins":"Plugins","frame-counter":"Frame rate access","backup":"Backups"} },
  it: { words: {"r_update":"Dopo l'aggiornamento","r_lab":"Controllo della beta di Steam","upPassed":"Tutto a posto {when}","upNotes":"Tutto a posto {when} · {n} da guardare","upFailed":"Non ha funzionato: {steps}","upCore":"Core {version}","upPlugin":"Parte di Core in Big Picture {version} (piccolo aggiornamento)","upFrom":"Aggiornato dalla {version}","upUndo":"Annullamento proposto","labOn":"Steam {version} · {branch}","labSame":"Niente di ciò che serve a Core è cambiato","labChanged":"Steam ha cambiato {n} cose che servono a Core","labMaps":"Mappe di classi sparite: {list}","labKeys":"Chiavi sparite: {list}","labTargets":"Non corrispondono più: {list}","labChecks":"Controlli non superati: {list}","labRoutes":"Pagine non raggiunte: {list}"},
    steps: {"agent":"Servizio di Core","routes":"Risposte di Core","plugin":"Core in Big Picture","core-ui":"Aspetto di Core","home":"Home","quick-access":"Accesso rapido","boot-cue":"Sequenza di avvio","plugins":"Plugin","frame-counter":"Accesso alla frequenza dei fotogrammi","backup":"Backup"} },
  es: { words: {"r_update":"Tras la actualización","r_lab":"Comprobación de la beta de Steam","upPassed":"Todo bien {when}","upNotes":"Todo bien {when} · {n} para revisar","upFailed":"No funcionó: {steps}","upCore":"Core {version}","upPlugin":"Parte de Core en Big Picture {version} (actualización pequeña)","upFrom":"Actualizado desde la {version}","upUndo":"Se ofreció deshacer","labOn":"Steam {version} · {branch}","labSame":"No cambió nada de lo que usa Core","labChanged":"Steam cambió {n} cosas que usa Core","labMaps":"Mapas de clases desaparecidos: {list}","labKeys":"Claves desaparecidas: {list}","labTargets":"Ya no coinciden: {list}","labChecks":"Comprobaciones fallidas: {list}","labRoutes":"Páginas no alcanzadas: {list}"},
    steps: {"agent":"Servicio de Core","routes":"Respuestas de Core","plugin":"Core en Big Picture","core-ui":"Aspecto de Core","home":"Inicio","quick-access":"Acceso rápido","boot-cue":"Secuencia de inicio","plugins":"Plugins","frame-counter":"Acceso a la tasa de fotogramas","backup":"Copias de seguridad"} },
  fr: { words: {"r_update":"Après la mise à jour","r_lab":"Vérification de la bêta de Steam","upPassed":"Tout va bien {when}","upNotes":"Tout va bien {when} · {n} à regarder","upFailed":"N'a pas marché : {steps}","upCore":"Core {version}","upPlugin":"Partie de Core dans Big Picture {version} (petite mise à jour)","upFrom":"Mis à jour depuis la {version}","upUndo":"Annulation proposée","labOn":"Steam {version} · {branch}","labSame":"Rien de ce dont Core a besoin n'a changé","labChanged":"Steam a changé {n} choses dont Core a besoin","labMaps":"Tables de classes disparues : {list}","labKeys":"Clés disparues : {list}","labTargets":"Ne correspondent plus : {list}","labChecks":"Vérifications en échec : {list}","labRoutes":"Pages non atteintes : {list}"},
    steps: {"agent":"Service de Core","routes":"Réponses de Core","plugin":"Core dans Big Picture","core-ui":"Apparence de Core","home":"Accueil","quick-access":"Accès rapide","boot-cue":"Séquence de démarrage","plugins":"Plugins","frame-counter":"Accès à la fréquence d'images","backup":"Sauvegardes"} },
  de: { words: {"r_update":"Nach dem Update","r_lab":"Steam-Beta-Prüfung","upPassed":"Alles gut {when}","upNotes":"Alles gut {when} · {n} zum Ansehen","upFailed":"Hat nicht geklappt: {steps}","upCore":"Core {version}","upPlugin":"Cores Big-Picture-Teil {version} (kleines Update)","upFrom":"Aktualisiert von {version}","upUndo":"Rückgängig wurde angeboten","labOn":"Steam {version} · {branch}","labSame":"Nichts, worauf Core baut, hat sich geändert","labChanged":"Steam hat {n} Dinge geändert, auf die Core baut","labMaps":"Klassenzuordnungen weg: {list}","labKeys":"Schlüssel weg: {list}","labTargets":"Passen nicht mehr: {list}","labChecks":"Fehlgeschlagene Prüfungen: {list}","labRoutes":"Nicht erreichte Seiten: {list}"},
    steps: {"agent":"Core-Dienst","routes":"Cores Antworten","plugin":"Core in Big Picture","core-ui":"Cores Aussehen","home":"Startseite","quick-access":"Schnellzugriff","boot-cue":"Startsequenz","plugins":"Plugins","frame-counter":"Zugriff auf die Bildrate","backup":"Sicherungen"} },
  pt: { words: {"r_update":"Depois da atualização","r_lab":"Verificação da beta do Steam","upPassed":"Tudo certo {when}","upNotes":"Tudo certo {when} · {n} para ver","upFailed":"Não funcionou: {steps}","upCore":"Core {version}","upPlugin":"Parte do Core no Big Picture {version} (atualização pequena)","upFrom":"Atualizado da {version}","upUndo":"Desfazer foi oferecido","labOn":"Steam {version} · {branch}","labSame":"Nada do que o Core usa mudou","labChanged":"O Steam mudou {n} coisas que o Core usa","labMaps":"Mapas de classes sumiram: {list}","labKeys":"Chaves sumiram: {list}","labTargets":"Não correspondem mais: {list}","labChecks":"Verificações com falha: {list}","labRoutes":"Páginas não alcançadas: {list}"},
    steps: {"agent":"Serviço do Core","routes":"Respostas do Core","plugin":"Core no Big Picture","core-ui":"Visual do Core","home":"Início","quick-access":"Acesso rápido","boot-cue":"Sequência de início","plugins":"Plugins","frame-counter":"Acesso à taxa de quadros","backup":"Backups"} },
  uk: { words: {"r_update":"Після оновлення","r_lab":"Перевірка бети Steam","upPassed":"Усе гаразд {when}","upNotes":"Усе гаразд {when} · варто глянути: {n}","upFailed":"Не спрацювало: {steps}","upCore":"Core {version}","upPlugin":"Частина Core у Big Picture {version} (мале оновлення)","upFrom":"Оновлено з {version}","upUndo":"Пропоновано скасувати","labOn":"Steam {version} · {branch}","labSame":"Нічого, на що спирається Core, не змінилося","labChanged":"Steam змінив речі, на які спирається Core: {n}","labMaps":"Зникли карти класів: {list}","labKeys":"Зникли ключі: {list}","labTargets":"Більше не збігаються: {list}","labChecks":"Невдалі перевірки: {list}","labRoutes":"Недосяжні сторінки: {list}"},
    steps: {"agent":"Служба Core","routes":"Відповіді Core","plugin":"Core у Big Picture","core-ui":"Вигляд Core","home":"Головна","quick-access":"Швидкий доступ","boot-cue":"Послідовність запуску","plugins":"Плагіни","frame-counter":"Доступ до частоти кадрів","backup":"Резервні копії"} },
  ru: { words: {"r_update":"После обновления","r_lab":"Проверка беты Steam","upPassed":"Всё в порядке {when}","upNotes":"Всё в порядке {when} · стоит взглянуть: {n}","upFailed":"Не сработало: {steps}","upCore":"Core {version}","upPlugin":"Часть Core в Big Picture {version} (малое обновление)","upFrom":"Обновлено с {version}","upUndo":"Предложена отмена","labOn":"Steam {version} · {branch}","labSame":"Ничего, на что опирается Core, не изменилось","labChanged":"Steam изменил то, на что опирается Core: {n}","labMaps":"Пропали карты классов: {list}","labKeys":"Пропали ключи: {list}","labTargets":"Больше не совпадают: {list}","labChecks":"Неудачные проверки: {list}","labRoutes":"Недоступные страницы: {list}"},
    steps: {"agent":"Служба Core","routes":"Ответы Core","plugin":"Core в Big Picture","core-ui":"Внешний вид Core","home":"Главная","quick-access":"Быстрый доступ","boot-cue":"Последовательность запуска","plugins":"Плагины","frame-counter":"Доступ к частоте кадров","backup":"Резервные копии"} },
  zh: { words: {"r_update":"更新之后","r_lab":"Steam 测试版检查","upPassed":"一切正常（{when}）","upNotes":"一切正常（{when}）· {n} 项值得一看","upFailed":"未成功：{steps}","upCore":"Core {version}","upPlugin":"Core 在 Big Picture 中的部分 {version}（小更新）","upFrom":"从 {version} 更新","upUndo":"已提供撤销","labOn":"Steam {version} · {branch}","labSame":"Core 依赖的内容没有变化","labChanged":"Steam 改动了 {n} 项 Core 依赖的内容","labMaps":"消失的类映射：{list}","labKeys":"消失的键：{list}","labTargets":"不再匹配：{list}","labChecks":"未通过的检查：{list}","labRoutes":"无法到达的页面：{list}"},
    steps: {"agent":"Core 服务","routes":"Core 的应答","plugin":"Big Picture 中的 Core","core-ui":"Core 的外观","home":"主页","quick-access":"快速访问","boot-cue":"启动动画","plugins":"插件","frame-counter":"帧率读取权限","backup":"备份"} },
  ja: { words: {"r_update":"アップデート後","r_lab":"Steam ベータのチェック","upPassed":"問題なし（{when}）","upNotes":"問題なし（{when}）· 確認したい点 {n} 件","upFailed":"うまくいかなかった項目: {steps}","upCore":"Core {version}","upPlugin":"Big Picture の Core の部分 {version}（小さなアップデート）","upFrom":"{version} からアップデート","upUndo":"取り消しを提案しました","labOn":"Steam {version} · {branch}","labSame":"Core が使うものは変わっていません","labChanged":"Steam が Core の使うものを {n} 件変えました","labMaps":"消えたクラスマップ: {list}","labKeys":"消えたキー: {list}","labTargets":"一致しなくなったもの: {list}","labChecks":"失敗したチェック: {list}","labRoutes":"開けなかったページ: {list}"},
    steps: {"agent":"Core のサービス","routes":"Core の応答","plugin":"Big Picture の Core","core-ui":"Core の見た目","home":"ホーム","quick-access":"クイックアクセス","boot-cue":"起動シーケンス","plugins":"プラグイン","frame-counter":"フレームレートの読み取り","backup":"バックアップ"} },
  ko: { words: {"r_update":"업데이트 후","r_lab":"Steam 베타 확인","upPassed":"모두 정상 ({when})","upNotes":"모두 정상 ({when}) · 살펴볼 것 {n}개","upFailed":"작동 안 함: {steps}","upCore":"Core {version}","upPlugin":"Big Picture의 Core 부분 {version} (작은 업데이트)","upFrom":"{version}에서 업데이트","upUndo":"되돌리기를 제안함","labOn":"Steam {version} · {branch}","labSame":"Core가 쓰는 것은 바뀌지 않았습니다","labChanged":"Steam이 Core가 쓰는 것을 {n}개 바꿨습니다","labMaps":"사라진 클래스 맵: {list}","labKeys":"사라진 키: {list}","labTargets":"더 이상 맞지 않음: {list}","labChecks":"실패한 확인: {list}","labRoutes":"열지 못한 페이지: {list}"},
    steps: {"agent":"Core 서비스","routes":"Core 응답","plugin":"Big Picture의 Core","core-ui":"Core의 모습","home":"홈","quick-access":"빠른 실행","boot-cue":"시작 시퀀스","plugins":"플러그인","frame-counter":"프레임 속도 읽기 권한","backup":"백업"} },
  hi: { words: {"r_update":"अपडेट के बाद","r_lab":"Steam बीटा जाँच","upPassed":"सब ठीक ({when})","upNotes":"सब ठीक ({when}) · देखने लायक: {n}","upFailed":"काम नहीं किया: {steps}","upCore":"Core {version}","upPlugin":"Big Picture में Core का हिस्सा {version} (छोटा अपडेट)","upFrom":"{version} से अपडेट","upUndo":"वापस लेने का विकल्प दिया गया","labOn":"Steam {version} · {branch}","labSame":"Core जिन चीज़ों पर निर्भर है, उनमें कुछ नहीं बदला","labChanged":"Steam ने Core की {n} ज़रूरी चीज़ें बदलीं","labMaps":"गायब क्लास मैप: {list}","labKeys":"गायब कुंजियाँ: {list}","labTargets":"अब मेल नहीं खाते: {list}","labChecks":"विफल जाँचें: {list}","labRoutes":"न पहुँचे पेज: {list}"},
    steps: {"agent":"Core सेवा","routes":"Core के जवाब","plugin":"Big Picture में Core","core-ui":"Core का रूप","home":"होम","quick-access":"क्विक एक्सेस","boot-cue":"शुरुआती क्रम","plugins":"प्लगइन","frame-counter":"फ़्रेम दर की पहुँच","backup":"बैकअप"} },
};
for (const [language, table] of Object.entries(FOUNDATION_ROW_WORDS)) Object.assign(copy[language] ?? {}, { r_update: table.words.r_update, r_lab: table.words.r_lab });
const rowWords = (locale: string) => {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return FOUNDATION_ROW_WORDS[language === "ua" ? "uk" : language] ?? FOUNDATION_ROW_WORDS.en;
};
const fillRow = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
const names = (value: unknown, max = 4): string => { const list = Array.isArray(value) ? value.filter(item => typeof item === "string").map(item => clean(item, 48)).filter(Boolean) : []; return list.length > max ? `${list.slice(0, max).join(", ")} +${list.length - max}` : list.join(", "); };
export function foundationLine(row: HealthRowData, locale: string, when: (value: unknown) => string): { value: string; details: string[] } {
  const data = row.data ?? {};
  const table = rowWords(locale);
  const w = table.words;
  const details: string[] = [];
  if (row.id === "update-check") {
    const step = (key: unknown) => table.steps[String(key)] ?? FOUNDATION_ROW_WORDS.en.steps[String(key)] ?? "";
    const failed = Array.isArray(data.failed) ? data.failed.map(step).filter(Boolean) : [];
    const warnings = Array.isArray(data.warnings) ? data.warnings.length : 0;
    details.push(data.kind === "component" ? fillRow(w.upPlugin, { version: clean(data.plugin, 16) || "?" }) : fillRow(w.upCore, { version: clean(data.version, 16) || "?" }));
    if (typeof data.from === "string" && data.from) details.push(fillRow(w.upFrom, { version: clean(data.from, 16) }));
    if (Array.isArray(data.warnings) && warnings) details.push(data.warnings.map(step).filter(Boolean).join(", "));
    if (data.undoOffered === true) details.push(w.upUndo);
    const value = row.state === "failed" ? fillRow(w.upFailed, { steps: failed.join(", ") || "?" })
      : row.state === "passed-notes" ? fillRow(w.upNotes, { when: when(data.at), n: warnings }) : fillRow(w.upPassed, { when: when(data.at) });
    return { value, details };
  }
  if (row.id === "steam-lab") {
    details.push(fillRow(w.labOn, { version: clean(data.steamVersion, 24) || "?", branch: clean(data.branch, 32) || "?" }));
    const lists: Array<[string, unknown]> = [[w.labMaps, data.missingMaps], [w.labKeys, data.missingKeys], [w.labTargets, data.brokenTargets], [w.labChecks, data.failedChecks], [w.labRoutes, data.missingRoutes]];
    let count = 0;
    for (const [template, list] of lists) { const text = names(list); if (text) { details.push(fillRow(template, { list: text })); count += Array.isArray(list) ? list.length : 0; } }
    return { value: row.state === "changed" ? fillRow(w.labChanged, { n: count || 1 }) : w.labSame, details };
  }
  return { value: "", details };
}

export const healthLanguages = Object.keys(copy);

export function healthCopy(locale: string): Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const table = copy[language === "ua" ? "uk" : language] ?? en;
  return new Proxy(table, { get: (target, key: string) => target[key] ?? en[key] ?? key });
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all));
}

export function formatBytes(bytes: unknown, locale = "en"): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return "?";
  const [amount, unit] = value >= 1e12 ? [value / 1e12, "TB"] : value >= 1e9 ? [value / 1e9, "GB"] : [value / 1e6, "MB"];
  const digits = amount >= 100 ? 0 : 1;
  try { return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(amount)} ${unit}`; }
  catch { return `${amount.toFixed(digits)} ${unit}`; }
}

// "3 hours ago", "yesterday", in the user's language.
export function formatWhen(value: unknown, locale = "en", now = new Date()): string {
  const when = typeof value === "string" ? new Date(value) : undefined;
  if (!when || Number.isNaN(when.getTime())) return "?";
  const seconds = (when.getTime() - now.getTime()) / 1000;
  const sign = seconds < 0 ? -1 : 1, size = Math.abs(seconds);
  const [amount, unit]: [number, Intl.RelativeTimeFormatUnit] = size < 3600 ? [sign * Math.round(size / 60), "minute"]
    : size < 48 * 3600 ? [sign * Math.round(size / 3600), "hour"] : [sign * Math.round(size / 86400), "day"];
  try { return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(amount, unit); }
  catch { return `${Math.abs(amount)} ${unit}${Math.abs(amount) === 1 ? "" : "s"}`; }
}

function formatTime(value: unknown, locale: string, hour: unknown): string {
  let when = typeof value === "string" ? new Date(value) : undefined;
  if (!when || Number.isNaN(when.getTime())) { when = new Date(); when.setHours(Number(hour) || 5, 0, 0, 0); }
  try { return when.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }); }
  catch { return `${when.getHours()}:${String(when.getMinutes()).padStart(2, "0")}`; }
}

const titles: Record<string, string> = {
  "server-backup": "r_backup", "restore-check": "r_restore", "server-drive": "r_drive", romm: "r_romm",
  "windows-restart": "r_restart", "update-night": "r_night", "save-backup": "r_saves", "steam-update": "r_steam", "decky-plugins": "r_decky", "plugin-tidy": "r_tidy", "store-shortcuts": "r_storeShortcuts", "plugin-failures": "r_pfail", "plugin-containment": "r_contain", "windows-updates-permission": "r_wuPerm", "controller-wake": "r_cwake", "pc-clock": "r_clock", "armory-tidy": "r_armory", "fork-renames": "r_renames", "metadata-retire": "r_metadata", tv: "r_tv", streaming: "r_stream", "stream-sleep": "r_streamSleep", "wake-on-lan": "r_wol", "home-assistant": "r_ha", jarvis: "r_jarvis", microphone: "r_mic", "pc-disk": "r_pc", "core-update": "r_core", "core-safety": "r_safety", "update-check": "r_update", "steam-lab": "r_lab",
  // Console guards (ConsoleGuards.cs).
  display: "r_display", "sound-output": "r_sound", controllers: "r_controllers", "steam-sign-in": "r_steamSign", "auto-sign-in": "r_autoSign", bitlocker: "r_bitlocker",
  "windows-prompts": "r_prompts", "update-policy": "r_updPolicy", "launcher-updates": "r_launchUpd", "launcher-focus": "r_launchFocus", "wake-check": "r_wake",
};

// The console guards' actions the agent accepts, and their labels.
const actionLabels: Record<string, string> = {
  "display-restore": "aDisplayRestore", "display-save": "aDisplaySave", "sound-restore": "aSoundRestore", "sound-save": "aSoundSave",
  "controllers-expect": "aControllersExpect", "prompts-off": "aPromptsOff", "bitlocker-suspend": "aBitlockerSuspend", "wake-check-now": "aWakeNow", "controller-wake-arm": "aCwake", "clock-sync-now": "aClockSync",
};

// Short, single-line text from the PC (device and monitor names): no control characters, at most 64 characters.
function clean(value: unknown, max = 64): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}

const serverStates: Record<string, string> = { "not-configured": "notConfigured", unreachable: "unreachable", missing: "missing", unreadable: "unreadable" };

function rowValue(row: HealthRowData, text: Copy, locale: string, now: Date): { value: string; details: string[] } {
  const data = row.data ?? {};
  const details: string[] = [];
  const when = (key: string) => formatWhen(data[key], locale, now);
  const sourceState = serverStates[row.state];
  if (sourceState && ["server-backup", "restore-check", "server-drive", "romm"].includes(row.id)) {
    if (row.id === "server-backup" && typeof data.server === "string" && data.server) details.push(`${data.server} · Home Assistant`);
    return { value: row.id === "server-backup" ? text[sourceState] : text.unknown, details };
  }
  if (row.state === "stale") return { value: fill(text.stale, { when: when("writtenAt") }), details };
  switch (row.id) {
    case "server-backup": {
      const failures = Number(data.consecutiveFailures) || 0;
      const skipped = Array.isArray(data.skippedPlatforms) ? data.skippedPlatforms.filter(item => typeof item === "string") : [];
      if (row.state !== "ok" && data.lastSuccessAt) details.push(fill(text.lastSuccess, { when: when("lastSuccessAt") }));
      if (failures > 0) details.push(fill(text.failures, { n: failures }));
      if (skipped.length) details.push(fill(text.skipped, { list: skipped.join(", ") }));
      if (row.state !== "ok" && typeof data.message === "string" && data.message) details.push(data.message);
      const value = row.state === "ok" ? fill(text.bOk, { when: when("lastSuccessAt") })
        : row.state === "partial" ? text.bPartial : row.state === "failed" ? text.bFailed : row.state === "never" ? text.bNever : text.unknown;
      return { value, details };
    }
    case "restore-check": {
      if (typeof data.message === "string" && data.message && row.state !== "ok") details.push(data.message);
      const value = row.state === "ok" ? fill(text.rOk, { when: when("at") }) : row.state === "failed" ? text.rFailed
        : row.state === "overdue" ? fill(text.rOverdue, { when: when("at") }) : row.state === "never" ? text.rNever : text.unknown;
      return { value, details };
    }
    case "server-drive": {
      if (typeof data.label === "string" && data.label) details.push(data.label);
      if (row.state !== "healthy" && typeof data.message === "string" && data.message) details.push(data.message);
      const value = row.state === "healthy" ? fill(text.dHealthy, { free: formatBytes(data.freeBytes, locale) })
        : row.state === "warning" ? text.dWarning : row.state === "unhealthy" ? text.dUnhealthy : text.unknown;
      return { value, details };
    }
    case "romm":
      if (row.state !== "reachable" && typeof data.message === "string" && data.message) details.push(data.message);
      return { value: row.state === "reachable" ? text.mUp : row.state === "unreachable" ? text.mDown : text.unknown, details };
    case "windows-restart":
      return { value: row.state === "pending" ? text.pending : text.notNeeded, details };
    case "update-night":
      return { value: row.state === "scheduled" ? fill(text.nScheduled, { time: formatTime(data.scheduledFor, locale, data.hour) })
        : row.state === "waiting" ? text.nWaiting : text.nNothing, details };
    case "tv":
      return { value: ({ off: text.tOff, "not-paired": text.tNotPaired, reachable: text.tOk, unreachable: text.tDown, "stream-mode": text.tHeld } as Record<string, string>)[row.state] ?? text.unknown, details };
    case "streaming": {
      // Stream mode (CORE-STREAM-MODE.md): information only; the TV is left alone while it is on.
      const sources: Record<string, string> = { steam: "Steam Remote Play", steamvr: "SteamVR", sunshine: "Sunshine", apollo: "Apollo" };
      const source = typeof data.source === "string" ? sources[data.source] ?? "" : "";
      const device = typeof data.device === "string" ? data.device.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64) : "";
      if (source) details.push(fill(text.sThrough, { source }));
      if (data.virtualDisplay === true) details.push(text.sVd);
      if (row.state === "streaming") return { value: device ? fill(text.sTo, { device }) : source ? fill(text.sVia, { source }) : text.sKept, details };
      if (row.state === "kept-out") return { value: text.sKept, details };
      return { value: row.state === "idle" ? text.sIdle : text.unknown, details };
    }
    case "microphone": {
      // The calls mic rides along as information: its name, or "not connected" (calm, never an alert;
      // calls then use Windows' default). No battery: Windows exposes none for a USB audio receiver.
      const state = ({ muted: text.micMuted, live: text.micLive, partial: text.micPartial, none: text.micNone } as Record<string, string>)[row.state] ?? text.unknown;
      const status = typeof data.callsMicStatus === "string" ? data.callsMicStatus : "none";
      const name = typeof data.callsMic === "string" && data.callsMic.trim() ? data.callsMic.trim().slice(0, 80) : "";
      if (status === "none" || !["active", "absent", "changed", "failed"].includes(status)) return { value: state, details };
      if (name) details.push(fill(text.micCalls, { name }));
      details.push(({ active: text.micActiveDetail, absent: text.micAwayDetail, changed: text.micChangedDetail, failed: text.micFailedDetail } as Record<string, string>)[status]);
      return { value: `${state} · ${status === "absent" ? text.micAway : name || text.micActiveDetail}`, details };
    }
    case "pc-disk": {
      // 3.4.21 (Y17): the drive's letter ("C:\\") is plumbing; the row's title and fix already say which drive.
      const free = formatBytes(data.freeBytes, locale);
      return { value: row.state === "ok" ? fill(text.pcOk, { free }) : row.state === "low" ? fill(text.pcLow, { free }) : text.unknown, details };
    }
    case "steam-update": {
      // Steam updates (STEAM-UPDATES.md): a row only while an automatic update is postponed.
      const reasons: Record<string, string> = { "pending-unsupported": text.stUnsupported, "pending-unknown": text.stUnknown, "rolled-back": text.stFailed };
      const reason = reasons[String(data.reason ?? "")] ?? text.stCantCheck;
      if (typeof data.pending === "string" && /^\d{1,20}$/.test(data.pending)) details.push(fill(text.stPending, { version: data.pending }));
      if (typeof data.failedCheck === "string" && /^[a-z-]{1,20}$/.test(data.failedCheck)) details.push(data.failedCheck);
      return { value: fill(text.stPostponed, { reason }), details };
    }
    case "save-backup": {
      // Batch 1: Ludusavi before update night. One reason line, never Ludusavi's output.
      const recent = data.recent === true, games = Number(data.games) || 0;
      const reason = String(data.reason ?? "");
      const exit = /^exit-(-?\d{1,6})$/.exec(reason);
      if (row.state === "ok" && games > 0) details.push(fill(text.svGames, { n: games }));
      if (row.state === "failed") {
        const why = reason === "time-limit" ? text.svLimit : reason === "some-games-failed" ? text.svSome : reason === "no-answer" ? text.svNoAnswer
          : reason === "not-started" ? text.svNotStarted : exit ? fill(text.svExit, { code: exit[1] }) : "";
        if (why) details.push(why);
      }
      if (row.state === "not-installed") details.push(text.svInstall);
      const value = row.state === "ok" ? (recent ? text.svOkNight : fill(text.svOkWhen, { when: when("at") }))
        : row.state === "failed" ? (recent ? text.svFailedNight : fill(text.svFailedWhen, { when: when("at") }))
        : row.state === "not-installed" ? text.svNone : row.state === "off" ? text.svOff : row.state === "never" ? text.svNever : text.unknown;
      return { value, details };
    }
    case "pc-clock": {
      // 3.4.10 (docs/eternal/CLOCK.md): "2 minutes behind"; what it was checked against; a failed resync or the permission.
      const w = clockWords(locale);
      if (data.syncing === true) details.push(w.syncing);
      if (row.state === "sync-failed") details.push(w.syncFailed);
      if (row.state === "off-permission") details.push(w.permission);
      if (data.source === "sntp" || data.source === "https") details.push(fill(w.checked, { source: data.source === "sntp" ? w.server : w.internet, when: formatWhen(data.measuredAt, locale, now) }).trim());
      return { value: clockLine(row.state, data.offsetSeconds, locale), details };
    }
    case "controller-wake": {
      // 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): the setting's status line; each way to wake, the BIOS check, the last wake.
      const view = parseControllerWake({ ...data, state: row.state });
      return { value: controllerWakeLine(view, locale), details: controllerWakeDetails(view, locale) };
    }
    case "windows-updates-permission":
      // 3.4.5: the one sanctioned desktop step (Vonn): shown only while the permission is missing, in the details.
      if (row.state === "needed") details.push(text.wpDetail);
      return { value: row.state === "ready" ? text.wpReady : text.wpNeeded, details };
    case "decky-plugins": {
      // Batch 1 (B11): the heartbeat's verdict and the plugins whose logs report errors. The agent masks the one line.
      const names = (Array.isArray(data.plugins) ? data.plugins : []).map(item => clean(item, 40)).filter(Boolean).slice(0, 6);
      const line = clean(data.line, 120), errors = Number(data.errors) || 0;
      if (row.state === "errors" || row.state === "not-loaded") {
        if (row.state === "not-loaded" && names.length) details.push(fill(text.dkFrom, { names: names.join(", ") }));
        if (errors > 0 && names.length) details.push(fill(text.dkCount, { n: errors }));
        if (line && names.length) details.push(fill(text.dkLast, { line }));
      }
      if (row.state === "errors" && names.length)
        return { value: names.length === 1 ? fill(text.dkErrOne, { name: names[0] }) : fill(text.dkErrMany, { names: names.join(", ") }), details };
      const states: Record<string, string> = { healthy: text.dkOk, waiting: text.dkWaiting, "not-applicable": text.dkNa, "not-loaded": text.dkNotLoaded };
      return { value: states[row.state] ?? text.unknown, details };
    }
    case "store-shortcuts": {
      details.push(text.scWhy);
      for (const line of storeShortcutItems(data)) details.push(line);
      return { value: fill(text.scFound, { n: Math.max(0, Number(data.count) || 0) }), details };
    }
    case "plugin-containment": {
      // 3.5.7: what was held back after failed starts; in record mode a quiet note of what would have been.
      const items = containmentItems(data);
      for (const item of items) details.push([fill(text[item.next ? "cnNext" : containmentReasons[item.reason] ?? "cnLeftOut"], { name: item.name }), item.error].filter(Boolean).join(" · "));
      const names = (list: typeof items) => Array.from(new Set(list.map(item => item.name))).slice(0, 4).join(", ");
      if (row.state === "stand-down") { details.push(text.cnUpdateWhy); return { value: text.cnStandDown, details }; }
      if (row.state === "safe") return { value: text.cnSafe, details };
      if (row.state === "skipped") return { value: fill(text.cnSkipped, { names: names(items.filter(item => !item.next)) }), details };
      if (data.containment === "record") details.push(text.cnWatching);
      const now = items.filter(item => !item.next), next = items.filter(item => item.next);
      if (data.wouldBe === "safe" || data.wouldBe === "stand-down") return { value: text.cnNotedSafe, details };
      if (now.length) return { value: fill(text.cnNoted, { names: names(now) }), details };
      return { value: fill(text.cnNotedNext, { names: names(next) }), details };
    }
    case "plugin-failures": {
      // Mark IV: what the loader recorded (gauntlet-failures.json): each plugin with the stage it failed at, one masked line.
      if (data.read === "unreadable") details.push(text.pfUnread);
      const items = failureItems(data, text);
      for (const item of items) details.push(item.line);
      if (row.state !== "found" || items.length === 0) return { value: text.pfNone, details };
      const names = Array.from(new Set(items.map(item => item.name))).slice(0, 4);
      const more = Math.max(0, (Number(data.count) || items.length) - items.length);
      return { value: fill(text.pfFound, { names: names.join(", ") }) + (more > 0 ? ` · ${fill(text.pfMore, { n: more })}` : ""), details };
    }
    case "armory-tidy": {
      for (const line of armoryItems(data, text)) details.push(line);
      if (Array.isArray(data.keptUntilMigrated) && data.keptUntilMigrated.length) details.push(text.arWait);
      return { value: row.state === "old-plugin" ? text.arOld : text.arLeft, details };
    }
    case "fork-renames": {
      // 3.4.2: a renamed fork's old folders; each waits for the new one's migration before it can go.
      const items = renameItems(data);
      for (const item of items) details.push(fill(item.ready ? text.rnItemReady : text.rnItemWait, { folder: item.folder, name: item.name }));
      if (typeof data.attempt === "string" && data.attempt !== "moved") details.push(text.rnAttempt);
      const ready = items.filter(item => item.ready).length;
      const waiting = Array.from(new Set(items.filter(item => !item.ready).map(item => item.name)));
      return { value: ready > 0 ? fill(text.rnReady, { n: ready }) : fill(text.rnWaiting, { names: waiting.join(", ") }), details };
    }
    case "metadata-retire": {
      details.push(text.mdWhy);
      for (const line of metadataItems(data, text)) details.push(line);
      return { value: text.mdInstalled, details };
    }
    case "plugin-tidy": {
      for (const line of tidyItems(data, text, locale)) details.push(line);
      if (row.state === "renamed") return { value: fill(text.tdRenamed, { n: Math.max(1, Number(data.renamed) || tidyItems(data, text, locale).length) }), details };
      return { value: row.state === "found" ? fill(text.tdFound, { n: tidyItems(data, text, locale).length }) : text.tdNone, details };
    }
    case "stream-sleep": {
      // Batch 2 (B13): information only. The countdown names the time; the last sleep rides along.
      if (typeof data.last === "string") details.push(fill(text.ssLast, { when: when("last") }));
      const minutes = Number(data.minutes);
      const value = row.state === "counting" ? fill(text.ssCounting, { time: formatTime(data.at, locale, 0) })
        : row.state === "ready" ? fill(text.ssReady, { n: Number.isInteger(minutes) && minutes >= 1 && minutes <= 120 ? minutes : 10 }) : text.ssOff;
      return { value, details };
    }
    case "wake-on-lan": {
      // Batch 2 (B13): what to change on the desktop so a handheld can wake the PC. Never attention.
      const problems = Array.isArray(data.problems) ? data.problems : [];
      const hints: Record<string, string> = { cable: text.wolCable, "magic-packet": text.wolMagic, "power-management": text.wolPower, "wake-armed": text.wolArmed };
      for (const problem of problems) if (typeof problem === "string" && hints[problem]) details.push(hints[problem]);
      if (row.state === "wifi-only") details.push(text.wolCableHint);
      const mac = clean(data.mac, 17);
      if (/^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/.test(mac)) details.push(fill(text.wolMac, { mac }));
      if (data.fastStartup === true) details.push(text.wolFast);
      const states: Record<string, string> = { ready: text.wolReady, check: text.wolCheck, "wifi-only": text.wolWifi, "no-adapter": text.wolNone };
      return { value: states[row.state] ?? text.wolUnknown, details };
    }
    case "home-assistant": {
      // Batch 2 (B8): the MQTT bridge. The host is the user's own setting; never a password.
      const host = clean(data.host, 64) || "serverv3";
      const states: Record<string, string> = { off: text.haOff, "not-configured": text.haNotConfigured, connecting: text.haConnecting,
        connected: fill(text.haConnected, { host }), refused: fill(text.haRefused, { host }), unreachable: fill(text.haUnreachable, { host }) };
      return { value: states[row.state] ?? text.unknown, details };
    }
    case "jarvis": {
      // Jarvis: information only. How it answers rides along; the screen helper needs the Anthropic key.
      const host = clean(data.host, 64) || "serverv3";
      if (row.state !== "off") details.push(data.backend === "claude" ? text.jvViaClaude : fill(text.jvViaHa, { host }));
      if (row.state !== "off" && data.screenHelper === false) details.push(text.jvNoHelper);
      const states: Record<string, string> = { off: text.jvOff, "not-set-up": text.jvNotSetUp, connected: text.jvConnected, ready: text.jvReady,
        "ha-unreachable": text.jvHaDown, "claude-unreachable": text.jvClaudeDown, "token-refused": text.jvToken, "key-refused": text.jvKey, "agent-missing": text.jvAgent };
      return { value: states[row.state] ?? text.unknown, details };
    }
    case "core-safety": {
      // Mark IV safety net (docs/eternal/SAFETY-NET.md): the previous Core kept, the settings' copy, the last Core check.
      const line = safetyLine(row.state, data, locale, value => formatWhen(value, locale, now));
      return { value: line.value || text.unknown, details: line.details };
    }
    case "update-check":
    case "steam-lab": {
      const line = foundationLine(row, locale, value => formatWhen(value, locale, now));
      return { value: line.value || text.unknown, details: line.details };
    }
    case "core-update":
      return { value: row.state === "available" ? fill(text.cAvail, { latest: String(data.latest ?? "?") })
        : row.state === "current" ? fill(text.cCurrent, { current: String(data.current ?? "?") }) : text.unknown, details };
    default:
      if (isEmulatorRow(row.id)) return emulatorValue(row, text, locale, now);
      return consoleValue(row, text, locale, now);
  }
  return { value: text.unknown, details };
}

// Console guards (CONSOLE-GUARDS.md): what each row says, and its one-line instruction where Windows offers no
// one-button fix at the TV.
function consoleValue(row: HealthRowData, text: Copy, locale: string, now: Date): { value: string; details: string[] } {
  const data = row.data ?? {};
  const details: string[] = [];
  const when = (key: string) => formatWhen(data[key], locale, now);
  switch (row.id) {
    case "display": {
      const saved = clean(data.saved), current = clean(data.current), monitor = clean(data.monitor);
      if (monitor) details.push(monitor);
      if (row.state === "changed") {
        const names: Record<string, string> = { resolution: text.dpResolution, refresh: text.dpRefresh, hdr: text.dpHdr, primary: text.dpPrimary, vrr: text.dpVrr };
        const what = (Array.isArray(data.differences) ? data.differences : []).map(item => names[String(item)]).filter(Boolean).join(", ");
        if (saved) details.push(fill(text.dpSaved, { mode: saved }));
        if (current) details.push(fill(text.dpNow, { mode: current }));
        if (data.vrrReadable !== true) details.push(text.dpVrrNote);
        return { value: fill(text.dpChanged, { what: what || "?" }), details };
      }
      if (data.vrrReadable !== true && row.state !== "unknown") details.push(text.dpVrrNote);
      if (row.state === "normal") return { value: fill(text.dpNormal, { mode: current || saved || "?" }), details };
      if (row.state === "not-saved") { if (current) details.push(fill(text.dpNow, { mode: current })); return { value: text.dpNotSaved, details }; }
      if (row.state === "missing") { if (saved) details.push(fill(text.dpSaved, { mode: saved })); return { value: text.dpMissing, details }; }
      return { value: text.unknown, details };
    }
    case "sound-output": {
      const saved = clean(data.saved, 80) || "?", current = clean(data.current, 80) || "?";
      if (row.state === "normal") return { value: fill(text.soNormal, { name: current }), details };
      if (row.state === "changed") { details.push(fill(text.soSaved, { name: saved })); return { value: fill(text.soChanged, { name: current }), details }; }
      if (row.state === "missing") { details.push(fill(text.soChanged, { name: current })); return { value: fill(text.soMissing, { name: saved }), details }; }
      if (row.state === "stream-mode") return { value: text.soStream, details };
      if (row.state === "not-saved") return { value: text.soNotSaved, details };
      return { value: text.unknown, details };
    }
    case "controllers": {
      const list = Array.isArray(data.controllers) ? data.controllers as Array<Record<string, unknown>> : [];
      for (const controller of list.slice(0, 12)) {
        const name = clean(controller?.name), key = clean(controller?.key, 9);
        if (name) details.push(key ? `${name} (${key})` : name);
      }
      const missing = Array.isArray(data.missing) ? data.missing.length : 0;
      if (row.state === "expected-missing") return { value: fill(text.coMissing, { n: missing }), details };
      if (row.state === "seen") return { value: fill(text.coSeen, { n: list.length }), details };
      if (row.state === "none") return { value: text.coNone, details };
      return { value: text.unknown, details };
    }
    case "steam-sign-in": {
      const name = clean(data.persona) || "Steam";
      if (row.state === "signed-in") return { value: fill(text.siSigned, { name }), details };
      if (row.state === "offline") return { value: fill(text.siOffline, { name }), details };
      if (row.state === "signed-out") { details.push(text.siOutDetail); return { value: text.siOut, details }; }
      if (row.state === "no-remember") { details.push(text.siNoRememberDetail); return { value: text.siNoRemember, details }; }
      if (row.state === "not-running") return { value: text.siNotRunning, details };
      return { value: text.unknown, details };
    }
    case "auto-sign-in": {
      const user = clean(data.user) || "?";
      if (data.plainTextPassword === true) details.push(text.asPlain);
      if (row.state === "on") return { value: fill(text.asOn, { user }), details };
      details.push(text.asGuide);
      if (row.state === "off") return { value: text.asOff, details };
      if (row.state === "expires") return { value: fill(text.asExpires, { n: Number(data.count) || 0 }), details };
      if (row.state === "passwordless") return { value: text.asHello, details };
      return { value: text.unknown, details: [] };
    }
    case "bitlocker": {
      const url = clean(data.confirmAt) || "account.microsoft.com/devices/recoverykey";
      const states: Record<string, string> = { off: text.blOff, on: text.blOn, encrypting: text.blEncrypting, unchecked: text.blUnchecked, "no-recovery-key": text.blNoKey,
        "firmware-pending": text.blFw, "firmware-no-guard": text.blFwNoGuard, suspended: text.blSuspended, "suspended-for-update": text.blSuspendedUpd, waiting: text.blWaiting };
      if (row.state === "unchecked") details.push(text.blCheckDesktop);
      if (row.state === "no-recovery-key") details.push(text.blNoKeyDetail);
      if (row.state === "firmware-no-guard") details.push(text.blGuardHint);
      if (row.state === "suspended") details.push(text.blSuspendedDetail);
      if (["on", "encrypting", "unchecked", "no-recovery-key", "firmware-pending", "firmware-no-guard", "waiting"].includes(row.state)) {
        if (data.backupSeenAt) details.push(fill(text.blBackup, { when: when("backupSeenAt") }));
        details.push(fill(text.blConfirm, { url }));
      }
      return { value: states[row.state] ?? text.unknown, details };
    }
    case "windows-prompts":
      if (row.state === "on" || row.state === "off") details.push(text.prDetail);
      return { value: row.state === "off" ? text.prOff : row.state === "on" ? text.prOn : text.unknown, details };
    case "update-policy": {
      if (row.state === "applied") return { value: fill(text.upApplied, { version: clean(data.pinnedVersion, 8) || "?" }), details };
      if (row.state === "applied-home") { details.push(text.upHomeDetail); return { value: text.upHome, details }; }
      if (row.state === "not-applied") { details.push(text.upNotDetail); if (data.home === true) details.push(text.upHomeDetail); return { value: text.upNot, details }; }
      return { value: text.unknown, details };
    }
    case "launcher-updates": {
      const list = (Array.isArray(data.pending) ? data.pending : []).map(item => clean(item, 40)).filter(Boolean);
      if (row.state === "pending") { details.push(text.luDetail); return { value: fill(text.luPending, { list: list.join(", ") || "?" }), details }; }
      return { value: row.state === "none" ? text.luNone : text.unknown, details };
    }
    case "launcher-focus": {
      const last = clean(data.last, 40);
      if (last) details.push(fill(text.lfLast, { name: last }));
      if (Number(data.closedToday) > 0) details.push(fill(text.lfClosed, { n: Number(data.closedToday) || 0, name: clean(data.lastClosed, 40) || "?" }));
      return { value: row.state === "watching" ? fill(text.lfOn, { n: Number(data.pushedToday) || 0 }) : row.state === "off" ? text.lfOff : text.unknown, details };
    }
    case "wake-check": {
      if (data.focusRetaken === true) details.push(text.wkFocus);
      if (data.inputResent === true) details.push(text.wkInput);
      if (data.bigPicture === false) details.push(text.wkNoBp);
      if (data.tvOnCore === false) details.push(text.wkTvNo);
      if (clean(data.adapter)) details.push(fill(text.wkAdapter, { name: clean(data.adapter) }));
      details.push(text.wkTemps);
      const states: Record<string, string> = { ok: text.wkOk, fixed: text.wkFixed, problem: text.wkProblem };
      if (states[row.state]) return { value: fill(states[row.state], { when: when("at") }), details };
      if (row.state === "network-down") return { value: text.wkNet, details };
      return { value: row.state === "none-yet" ? text.wkNone : row.state === "off" ? text.wkOff : text.unknown, details };
    }
  }
  return { value: text.unknown, details };
}

// 3.3.5 rows: exiting games, back paddles, emulator updates, "emulator-<id>" and "hotkeys-<id>" (titled with the emulator's name).
const emulatorRowIds = ["game-exit", "back-paddles", "emulator-updates"];
function isEmulatorRow(id: string): boolean {
  return emulatorRowIds.includes(id) || /^(emulator|hotkeys)-[a-z0-9]{2,20}$/.test(id) && id !== "emulator-updates";
}

function rowTitle(row: HealthRowData, text: Copy): string {
  if (titles[row.id]) return text[titles[row.id]];
  const name = clean(row.data?.name, 40) || "?";
  if (row.id === "game-exit") return text.r_gameExit;
  if (row.id === "back-paddles") return text.r_paddles;
  if (row.id === "emulator-updates") return text.r_emuUpdates;
  if (row.id.startsWith("hotkeys-")) return fill(text.r_hotkeys, { name });
  return name;
}

function emulatorActionLabel(id: string, data: Record<string, unknown>, text: Copy): string | undefined {
  const name = clean(data.name, 40) || "?";
  if (id === "game-exit-now") return fill(text.aGameExit, { title: clean(data.untracked, 60) || clean(data.title, 60) || "?" });
  if (id === "paddles-setup") return text.aPaddles;
  if (/^emu-fix-[a-z0-9]{2,20}$/.test(id)) return fill(text.aEmuFix, { name });
  if (/^emu-hotkeys-[a-z0-9]{2,20}$/.test(id)) return fill(text.aEmuHotkeys, { name });
  if (/^emu-update-[a-z0-9]{2,20}$/.test(id)) return fill(text.aEmuUpdate, { name });
  return undefined;
}

function emulatorValue(row: HealthRowData, text: Copy, locale: string, now: Date): { value: string; details: string[] } {
  const data = row.data ?? {};
  const details: string[] = [];
  const list = (value: unknown, max = 12) => (Array.isArray(value) ? value : []).map(item => clean(item, 40)).filter(Boolean).slice(0, max);
  const fn = (name: string) => text["fn_" + name] && !/^fn_/.test(text["fn_" + name]) ? text["fn_" + name] : name;
  if (row.id === "game-exit") {
    const title = clean(data.title, 60) || "?";
    if (row.state === "untracked") { details.push(text.geUntrackedDetail); return { value: fill(text.geUntracked, { title: clean(data.untracked, 60) || "?" }), details }; }
    if (row.state === "did-not-exit") return { value: fill(text.geLeft, { title, n: Number(data.left) || 0 }), details };
    if (row.state === "cleaned") return { value: fill(text.geCleaned, { title, n: Number(data.closed) || 0 }), details };
    if (row.state === "clean") return { value: fill(text.geClean, { title }), details };
    return { value: text.geWatching, details };
  }
  if (row.id === "back-paddles") {
    const layouts = Array.isArray(data.layouts) ? data.layouts as Array<Record<string, unknown>> : [];
    for (const layout of layouts.slice(0, 4))
      details.push(fill(text.bpLayout, { layout: layout?.layout === "desktop" ? text.bpDesktop : text.bpBig, state: layout?.verdict === "a-b" ? text.bpSet : text.bpUnset }));
    if (row.state !== "in-place") details.push(text.bpDetail);
    return { value: row.state === "in-place" ? text.bpIn : row.state === "not-set" ? text.bpNot : text.bpUnknown, details };
  }
  if (row.id === "emulator-updates") {
    const items = Array.isArray(data.emulators) ? data.emulators as Array<Record<string, unknown>> : [];
    const soaking: string[] = [], needs: string[] = [];
    for (const item of items.slice(0, 16)) {
      const name = clean(item?.name, 30) || "?", version = clean(item?.pending, 30) || "?";
      if (item?.phase === "NeedsConfirmation") { needs.push(name); details.push(fill(text.euConfirm, { name, version })); }
      else if (item?.phase === "WaitingForChange") { needs.push(name); details.push(fill(text.euRolled, { name })); }
      else if (item?.phase === "Soaking" || item?.phase === "Due") soaking.push(fill(text.euSoakItem, { name, version, n: Number(item?.daysLeft) || 0 }));
    }
    const notOffered = list(data.notOffered);
    if (notOffered.length) details.push(fill(text.euNotOffered, { list: notOffered.join(", ") }));
    if (row.state === "needs-you") return { value: fill(text.euNeeds, { list: needs.join(", ") || "?" }), details };
    if (row.state === "soaking") return { value: fill(text.euSoaking, { list: soaking.join(", ") || "?" }), details };
    return { value: text.euCurrent, details };
  }
  if (row.id.startsWith("hotkeys-")) {
    const cant = list(data.cantDo).map(fn);
    if (row.state === "unsupported") {
      const reason = clean(data.unsupported, 30);
      return { value: fill(text.hkUnsupported, { reason: text["hr_" + reason] && !/^hr_/.test(text["hr_" + reason]) ? text["hr_" + reason] : reason || "?" }), details };
    }
    if (cant.length) details.push(fill(text.hkCant, { list: cant.join(", ") }));
    if (data.running === true) details.push(text.emRunning);
    if (row.state === "matches") return { value: text.hkMatch, details };
    if (row.state === "no-config") return { value: text.hkNoConfig, details };
    const drifted = list(data.drifted).map(item => item.startsWith("guard:") ? text.hkGuard : fn(item));
    return { value: fill(text.hkDrift, { list: Array.from(new Set(drifted)).join(", ") || "?" }), details };
  }
  // emulator-<id>
  const version = clean(data.version, 40);
  const settings = Array.isArray(data.settings) ? data.settings as Array<Record<string, unknown>> : [];
  for (const setting of settings) {
    const label = text["k_" + String(setting?.kind)];
    if (!label || /^k_/.test(label)) continue;
    details.push(`${label}: ${setting?.state === "ok" ? text.sYes : setting?.state === "no-config" ? text.sNoConfig : text.sNo}`);
  }
  const ra = String(data.ra ?? "");
  if (ra === "signed-in") details.push(text.emRaIn); else if (ra === "signed-out") details.push(text.emRaOut); else if (ra === "off") details.push(text.emRaOff);
  const bios = Array.isArray(data.bios) ? data.bios as Array<Record<string, unknown>> : [];
  if (bios.length === 0 && data.biosNote === "none-needed") details.push(text.emBiosNone);
  for (const entry of bios.slice(0, 8)) {
    const system = clean(entry?.system, 20).toUpperCase() || "?";
    if (entry?.state === "ok") details.push(fill(text.emBiosOk, { system })); else if (entry?.state === "missing") details.push(fill(text.emBiosMissing, { system }));
  }
  if (version) details.push(fill(text.emVersion, { version }));
  if (data.running === true) details.push(text.emRunning);
  void locale; void now;
  if (row.state === "ok") return { value: version ? fill(text.emOk, { version }) : text.emOkNoVersion, details };
  const issues = list(data.issues).map(item => item === "settings" ? text.emSettings : item === "ra" ? text.emRa : item === "bios" ? text.emBios : item);
  return { value: fill(text.emCheck, { what: issues.join(", ") || "?" }), details };
}

// 3.3.12: "Now Playing: replaced by Awesome Mix", one line per folder the agent flagged (at most 12).
// 3.3.18: orphans ("yes: not a plugin (no plugin.json)") and each folder's size ("· 22 MB").
function tidyItems(data: Record<string, unknown>, text: Copy, locale = "en"): string[] {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  const templates: Record<string, string> = { copy: text.tdCopy, "older-fork": text.tdOlder, replaced: text.tdReplaced, orphan: text.tdOrphan };
  return items.slice(0, 12).map(item => {
    const kind = String(item?.kind), folder = clean(item?.folder, 60), kept = clean(item?.kept, 60), template = templates[kind];
    if (!folder || !template || (kind !== "orphan" && !kept)) return "";
    const bytes = Number(item?.bytes);
    return fill(template, { folder, kept }) + (Number.isFinite(bytes) && bytes >= 0 ? ` · ${formatBytes(bytes, locale)}` : "");
  }).filter(Boolean);
}

// Mark IV: "Awesome Mix: its background part did not start · ModuleNotFoundError: ... · ×2", at most 12.
const failureStages: Record<string, string> = { scan: "st_scan", load: "st_load", start: "st_start", frontend: "st_frontend", install: "st_install", uninstall: "st_uninstall" };
// 3.5.7: the containment row's plugins (agent GauntletContainment.cs): "plugin" is the name Gauntlet's routes take,
// "name" is what the TV shows.
export const CONTAINMENT_RETRY = "tv:containment-retry-";
export const CONTAINMENT_RESET = "tv:containment-reset";
export const CONTAINMENT_UPDATE = "decky-update";
const containmentReasons: Record<string, string> = { "crashed-at-start": "cnCrashed", "hung-at-start": "cnHung", "boot-loop": "cnLoop", "safe-start": "cnLeftOut", "stand-down": "cnLeftOut" };
type ContainmentItem = { plugin: string; name: string; reason: string; next: boolean; retry: boolean; core: boolean; error: string };
function containmentItems(data: Record<string, unknown>): ContainmentItem[] {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 12).map(item => ({
    plugin: clean(item?.plugin, 60), name: clean(item?.name, 60) || clean(item?.plugin, 60), reason: clean(item?.reason, 40),
    next: item?.next === true, retry: item?.retry === true, core: item?.core === true, error: clean(item?.error, 160),
  })).filter(item => item.plugin);
}
// The plugin a "Try <plugin> again" action names (its index in the row's items), from the answer Health shows.
export function containmentRetryPlugin(answer: HealthAnswer | null | undefined, id: string): string | undefined {
  if (!id.startsWith(CONTAINMENT_RETRY)) return undefined;
  const index = Number(id.slice(CONTAINMENT_RETRY.length));
  const row = (Array.isArray(answer?.rows) ? answer!.rows : []).find(item => item?.id === "plugin-containment");
  const item = row ? containmentItems(row.data ?? {})[index] : undefined;
  return Number.isInteger(index) && item?.retry ? item.plugin : undefined;
}

function failureItems(data: Record<string, unknown>, text: Copy): Array<{ name: string; line: string }> {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 12).map(item => {
    const name = clean(item?.plugin, 60), stage = failureStages[String(item?.stage)];
    if (!name || !stage) return undefined;
    const error = clean(item?.error, 160), count = Number(item?.count) || 1;
    return { name, line: [fill(text[stage], { name }), error, count > 1 ? `×${count}` : ""].filter(Boolean).join(" · ") };
  }).filter((item): item is { name: string; line: string } => !!item);
}

// Mark IV: "Playhub-Artworks: the old plugin (Armory replaces it)", one line per folder the agent will put away.
const armoryKinds: Record<string, string> = { plugin: "arPlugin", settings: "arSettings", data: "arData", logs: "arLogs" };
function armoryItems(data: Record<string, unknown>, text: Copy): string[] {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 12).map(item => {
    const folder = clean(item?.folder, 60), kind = armoryKinds[String(item?.kind)];
    return folder && kind ? fill(text[kind], { folder }) : "";
  }).filter(Boolean);
}

// 3.4.2: a renamed fork's old folders (agent PluginRetirement.cs): folder, the fork's name, ready once migrated.
function renameItems(data: Record<string, unknown>): Array<{ folder: string; name: string; ready: boolean }> {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 12).map(item => ({ folder: clean(item?.folder, 60), name: clean(item?.name, 40), ready: item?.ready === true }))
    .filter(item => item.folder && item.name);
}
function metadataItems(data: Record<string, unknown>, text: Copy): string[] {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 8).map(item => clean(item?.folder, 60)).filter(Boolean).map(folder => fill(text.mdItem, { folder }));
}

// Mark IV: "Witcher 3 · GOG", one line per store shortcut (at most 12 shown; the count says how many in all).
const storeNames: Record<string, string> = { epic: "Epic Games", gog: "GOG", amazon: "Amazon Games", xbox: "Xbox" };
function storeShortcutItems(data: Record<string, unknown>): string[] {
  const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
  return items.slice(0, 12).map(item => {
    const title = clean(item?.title, 60), store = storeNames[String(item?.store)] ?? "";
    return title ? (store ? `${title} · ${store}` : title) : "";
  }).filter(Boolean);
}

// 3.3.18: the agent's answer when it left folders where they are because Decky has their plugin loaded
// ("skipped-loaded:<a>|<b>" or "partial:<a>"): the folders, for the line that says why.
// The plugins Decky has loaded right now (their plugin.json names), sent with the move so their folders stay.
export function loadedPluginNames(state: any): string[] {
  const plugins = Array.isArray(state?.plugins) ? state.plugins : [];
  return plugins.map((plugin: any) => typeof plugin?.name === "string" ? plugin.name.trim() : "").filter(Boolean).slice(0, 100);
}

export function tidySkipped(result: unknown): string[] {
  const text = typeof result === "string" ? result : "";
  const at = text.indexOf(":");
  if (at < 0 || !/^(skipped-loaded|partial|failed|moved)$/.test(text.slice(0, at))) return [];
  return text.slice(at + 1).split("|").map(name => clean(name, 60)).filter(Boolean).slice(0, 12);
}

// A row's buttons: its fix (from data.fix) first, then the others it offers (data.actions).
function rowActions(row: HealthRowData, text: Copy, locale = "en"): HealthAction[] {
  const data = row.data ?? {};
  const actions: HealthAction[] = [];
  if (row.id === "plugin-containment") {
    // 3.5.7: "Try <plugin> again" and "Load them again" run in Quick Access (gauntletContainment.ts); Update plugin
    // support is the agent's (Core Repair's job), offered on a stand-down.
    containmentItems(data).forEach((item, index) => {
      if (item.retry) actions.push({ id: CONTAINMENT_RETRY + index, label: fill(text.cnRetry, { name: item.name }), fix: false });
    });
    if (row.state === "safe" || row.state === "stand-down") actions.push({ id: CONTAINMENT_RESET, label: text.cnReset, fix: false });
    if (row.state === "stand-down") actions.push({ id: CONTAINMENT_UPDATE, label: text.cnUpdate, fix: false });
    return actions;
  }
  if (row.id === "store-shortcuts") {
    const items = storeShortcutItems(data);
    const count = Math.max(0, Number(data.count) || 0);
    if (count > items.length) items.push(`+${count - items.length}`);
    if (typeof data.fix === "string" && /^store-shortcuts-[0-9a-f]{8}$/.test(data.fix) && count > 0)
      actions.push({ id: data.fix, label: text.aStoreShortcuts, fix: true, confirm: { title: text.scConfirmTitle, text: text.scConfirm, items, ok: text.scRemove, cancel: text.scCancel } });
    return actions;
  }
  if (row.id === "armory-tidy") {
    const items = armoryItems(data, text);
    if (typeof data.fix === "string" && /^armory-tidy-[0-9a-f]{8}$/.test(data.fix) && items.length)
      actions.push({ id: data.fix, label: text.aArmory, fix: true, confirm: { title: text.arConfirmTitle, text: text.arConfirm, items, ok: text.arMove, cancel: text.arCancel } });
    return actions;
  }
  if (row.id === "fork-renames") {
    const items = renameItems(data).filter(item => item.ready).map(item => fill(text.rnItemReady, { folder: item.folder, name: item.name }));
    // 3.4.5: one press. Nothing is deleted and the settings were already copied; Core restarts its plugins to do it.
    if (typeof data.fix === "string" && /^fork-renames-[0-9a-f]{8}$/.test(data.fix) && items.length)
      actions.push({ id: data.fix, label: text.aRenames, fix: true });
    return actions;
  }
  if (row.id === "metadata-retire") {
    const items = metadataItems(data, text);
    if (typeof data.fix === "string" && /^metadata-retire-[0-9a-f]{8}$/.test(data.fix) && items.length)
      actions.push({ id: data.fix, label: text.aMetadata, fix: true, confirm: { title: text.mdConfirmTitle, text: text.mdConfirm, items, ok: text.rnMove, cancel: text.rnCancel } });
    return actions;
  }
  if (row.id === "plugin-tidy") {
    const items = tidyItems(data, text, locale);
    // 3.4.5: only renamed forks' old folders: the Renamed plugins row's one-press fix.
    if (row.state === "renamed") {
      if (typeof data.fix === "string" && /^fork-renames-[0-9a-f]{8}$/.test(data.fix)) actions.push({ id: data.fix, label: text.aRenames, fix: true });
      return actions;
    }
    if (typeof data.fix === "string" && /^plugins-tidy-[0-9a-f]{8}$/.test(data.fix) && items.length)
      actions.push({ id: data.fix, label: text.aTidy, fix: true, confirm: { title: text.tdConfirmTitle, text: text.tdConfirm, items, ok: text.tdMove, cancel: text.tdCancel } });
    return actions;
  }
  // 3.4.5: set from the TV (HealthSection opens the on-screen keyboard or Settings > Home Assistant; nothing in the agent).
  if (row.id === "server-backup" && row.state === "not-configured") { actions.push({ id: "tv:server", label: text.fxServer, fix: true }); return actions; }
  if (row.id === "home-assistant" && ["not-configured", "refused", "unreachable"].includes(row.state)) { actions.push({ id: "tv:home-assistant", label: text.fxHa, fix: true }); return actions; }
  if (row.id === "tv" && row.state === "not-paired") { actions.push({ id: "tv:pair", label: text.fxTv, fix: true }); return actions; }
  const dynamic = typeof data.fix === "string" ? emulatorActionLabel(data.fix, data, text) : undefined;
  if (dynamic && typeof data.fix === "string") { actions.push({ id: data.fix, label: dynamic, fix: true }); }
  const fix = typeof data.fix === "string" && actionLabels[data.fix] ? data.fix : undefined;
  if (fix) actions.push({ id: fix, label: text[actionLabels[fix]], fix: true });
  for (const id of Array.isArray(data.actions) ? data.actions : [])
    if (typeof id === "string" && id !== data.fix && (actionLabels[id] || emulatorActionLabel(id, data, text)) && id !== fix) actions.push({ id, label: actionLabels[id] ? text[actionLabels[id]] : emulatorActionLabel(id, data, text)!, fix: false });
  return actions;
}

// 3.4.5: rows that need attention first, each as a card with its fix (HealthSection), then the rest in their order.
export function attentionFirst(lines: HealthLine[]): { attention: HealthLine[]; rest: HealthLine[] } {
  const attention = lines.filter(line => line.level === "attention" || line.tone === "crimson");
  return { attention, rest: lines.filter(line => !attention.includes(line)) };
}

// The answer to a Health action, as the line under the rows. "restarting": Core's plugins restart to finish the fix.
export function actionResultKind(result: unknown): "restarting" | "other" {
  return result === "restarting" ? "restarting" : "other";
}

// 3.5 (3.4.9 tour 52 vs 64: Quick Access's badge said 2 while Health said "Needs attention: 3"): one count for every
// surface, the cards Health actually shows (attentionFirst over healthLines), never the agent's own attention field,
// which can disagree with the rows the plugin draws as needing attention.
export function healthAttentionCount(answer: HealthAnswer | undefined, locale: string): number {
  if (!answer) return 0;
  try { return attentionFirst(healthLines(answer, locale)).attention.length; } catch { return Math.max(0, Number(answer.attention) || 0); }
}

export function healthSummary(answer: HealthAnswer | undefined, locale: string): { line: string; attention: number } {
  const text = healthCopy(locale);
  const attention = healthAttentionCount(answer, locale);
  return { line: attention === 0 ? text.allGood : fill(text.attention, { n: attention }), attention };
}

// 3.4.8 (queue 70): the row's suggested fix (see HealthFixData). A known action id reuses that action (its words and its
// confirmation); a new id needs its own label. Text is plain: no control characters, at most 240 characters.
const plainText = (value: unknown, max: number) => typeof value === "string"
  ? Array.from(value).filter(character => character >= " " && character !== "\u007f").join("").replace(/\s+/g, " ").trim().slice(0, max) : "";
export function rowFix(row: HealthRowData, actions: HealthAction[] = []): HealthLine["fix"] | undefined {
  const source = row?.fix ?? row?.suggestion ?? (row?.data && typeof row.data === "object" ? (row.data as Record<string, unknown>).suggestion as HealthFixData | undefined : undefined);
  if (source === undefined || source === null) return undefined;
  if (typeof source === "string") { const step = plainText(source, 240); return step ? { step } : undefined; }
  if (typeof source !== "object") return undefined;
  const step = plainText(source.step ?? source.text, 240);
  const id = typeof (source.action ?? source.actionId) === "string" ? String(source.action ?? source.actionId) : "";
  let action: HealthAction | undefined;
  if (id && /^[a-z0-9][a-z0-9:_-]{0,63}$/i.test(id)) {
    const known = actions.find(item => item.id === id);
    const label = plainText(source.label, 60);
    action = known ? { ...known, fix: true } : label ? { id, label, fix: true } : undefined;
  }
  return action || step ? { ...(action ? { action } : {}), ...(step ? { step } : {}) } : undefined;
}

// 3.4.14 (3.4.13 tour 66: a crimson "Plugins: TabMaster is reporting errors (8 in 6 h)" card above a "Plugin problems:
// None recorded" row): two agent rows speak about plugins, the log errors (decky-plugins) and the loader's failures
// (plugin-failures, gauntlet-failures.json). Health has one voice for plugins: the Plugins row. The loader's row is
// shown only when it has failures to name (then it is a different fact: a plugin that did not load); with nothing
// recorded it is not drawn beside a Plugins row, so "None recorded" can never sit under a plugin reporting errors.
export function pluginRowShown(row: HealthRowData, rows: HealthRowData[]): boolean {
  if (row?.id !== "plugin-failures") return true;
  const found = row.state === "found" && failureItems((row.data && typeof row.data === "object" ? row.data : {}) as Record<string, unknown>, healthCopy("en")).length > 0;
  return found || !rows.some(other => other?.id === "decky-plugins");
}

// 3.4.21 (Y17, tour 43: Health showed "C:\\" and "RomM"): no status line shows plumbing. A Windows path goes (a detail
// that was only a path goes with it) and the ROM server's product name reads as Core's word for it (r_romm).
export function noPlumbing(line: unknown, retroWord: string): string {
  return String(line ?? "").replace(/(^|[\s(])[A-Za-z]:\\[^\s,;)]*/g, "$1").replace(/\bRomM\b/g, retroWord).replace(/\s{2,}/g, " ").replace(/\(\s*\)/g, "").trim();
}
export function healthLines(answer: HealthAnswer | undefined, locale: string, now = new Date()): HealthLine[] {
  const text = healthCopy(locale);
  const alerts = Array.isArray(answer?.alerts) ? answer!.alerts : [];
  const rows = Array.isArray(answer?.rows) ? answer!.rows : [];
  return rows.filter(row => row && typeof row.id === "string" && (titles[row.id] || isEmulatorRow(row.id)) && pluginRowShown(row, rows)).map(row => {
    const { value, details } = rowValue(row, text, locale, now);
    const alert = alerts.find(item => item?.rowId === row.id && !item.dismissed);
    const level: HealthLevel = ["ok", "attention", "info", "unknown"].includes(row.level) ? row.level : "unknown";
    const line: HealthLine = { id: row.id, level, title: noPlumbing(rowTitle(row, text), text.r_romm), value: noPlumbing(value, text.r_romm),
      details: details.map(detail => noPlumbing(detail, text.r_romm)).filter(Boolean), alertId: answer?.alertsEnabled !== false ? alert?.id : undefined };
    if (row.id === "microphone" && (row.state === "muted" || row.state === "partial")) line.tone = "crimson";
    const actions = rowActions(row, text, locale);
    if (actions.length) line.actions = actions;
    const fix = rowFix(row, actions);
    if (fix) line.fix = fix;
    return line;
  });
}
