// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): Windows updates and drivers on the Core Dashboard's Updates page.
// The agent's answer (GET /windows/updates/state) becomes what the page shows: friendly headlines in Core's 12
// languages, the three groups (Windows, the graphics driver, other drivers), what may be pressed, where a job stands, the
// restart choice and every failure as one plain sentence. Self-contained on purpose: tests/core345.test.mjs loads it alone.

export type WuItemView = {
  id: string; kind: "windows" | "graphics" | "driver"; category: string; title: string; month?: string; kb?: string; bytes: number;
  restart: boolean; provider?: string; version?: string; device?: string; installable: boolean; inAll: boolean;
  // 3.4.5: "amd" for AMD Software: Adrenalin Edition from AMD's own release (its title is the product's name).
  source: "windows-update" | "amd";
};
// 3.4.10: an item the last job installed (the agent's job.installedItems), enough to name it (headline).
export type WuInstalledItem = Pick<WuItemView, "kind" | "category" | "title" | "month" | "provider" | "version" | "source">;
export type WuState = {
  access: "agent" | "helper" | "windows"; checking: boolean; checkedAt?: string; checkError?: string; items: WuItemView[];
  // 3.4.10: `at` (when the job last moved: its end, once finished), `installed` (how many went in) and `installedItems`
  // (what went in, as the list showed it when the job started): the restart prompt (coreRestartPolicy.ts) reads them.
  job: { stage: string; progress: number; current?: string; error?: string; step?: string; kind?: string; at?: string; installed?: number; installedItems?: WuInstalledItem[] };
  restartNeeded: boolean; restartChoice?: string; tonight?: string; gameRunning: boolean; streaming: boolean;
  rollback?: { title: string; provider?: string; version?: string };
};

type Copy = Record<string, string>;

const en: Copy = {
  title: "Windows and drivers", checking: "Checking for updates…", upToDate: "Windows and drivers are up to date", checked: "Checked {when}", checkAgain: "Check again",
  installAll: "Install all", install: "Install", waiting: "{n} waiting", secWindows: "Windows updates", secGraphics: "Graphics driver", secDrivers: "Other drivers",
  h_security: "Windows security update", h_quality: "Windows update", h_definitions: "Microsoft Defender protection update", h_optional: "Optional Windows update", h_feature: "Windows feature update",
  h_graphics: "Graphics driver", h_driver: "Driver update", fromAmd: "From AMD", restartTag: "needs a restart",
  graphicsHint: "Installed only when you choose. Core makes a restore point first, and you can go back to the previous driver here.",
  driverHint: "Each driver is installed only when you approve it.", limited: "To install drivers and single updates from here, Core needs a one-time permission: on the PC, open Core > Gaming Mode > Quiet Windows and press Apply.",
  working: "Installing… {pct}%", workingOne: "Installing {title}… {pct}%", restorePoint: "Making a restore point first…", windowsService: "Windows is installing its updates…",
  paused: "Waiting for your game to end.", done: "Updates installed.", restart: "A restart finishes the updates.", restartNow: "Restart now", restartTonight: "Restart tonight at 5:00",
  restartWaits: "Core restarts as soon as your game ends.", tonightSet: "Restarts tonight at {time}.", gameBlocks: "Updates never install during a game.",
  streamBlocks: "Updates wait while you stream to another device.", rollback: "Go back to the previous graphics driver", rollbackConfirm: "Press again to go back from {name}.",
  rollingBack: "Going back to the previous graphics driver…", rolledBack: "Back on the previous graphics driver.", tryAgain: "Try again",
  e_offline: "Core couldn't reach Windows Update. Try again.", "e_disk-full": "There isn't enough free space on the Windows drive.", "e_needs-permission": "Windows didn't allow this update from Core.",
  "e_restore-point": "Core couldn't make a restore point, so the driver wasn't installed.", "e_no-previous": "There's no previous graphics driver to go back to.",
  e_timeout: "Windows took too long. Try again.", e_busy: "Windows is busy with another update. Try again in a few minutes.", e_changed: "The list changed. Check again.",
  "e_helper-not-started": "Core couldn't start the installer. Try again.", e_failed: "That didn't install. Try again.", "e_game-running": "Updates never install during a game.",
  e_streaming: "Updates wait while you stream to another device.", e_nothing: "Nothing to install.", "e_no-device": "Core couldn't find the graphics card.", e_unavailable: "Windows Update isn't available right now.", "e_restart-pending": "Restart first, then install the graphics driver.",
};

const copy: Record<string, Copy> = {
  en,
  it: { title: "Windows e driver", checking: "Controllo degli aggiornamenti…", upToDate: "Windows e i driver sono aggiornati", checked: "Controllato {when}", checkAgain: "Controlla di nuovo",
    installAll: "Installa tutto", install: "Installa", waiting: "{n} in attesa", secWindows: "Aggiornamenti di Windows", secGraphics: "Driver grafico", secDrivers: "Altri driver",
    h_security: "Aggiornamento di sicurezza di Windows", h_quality: "Aggiornamento di Windows", h_definitions: "Aggiornamento della protezione di Microsoft Defender", h_optional: "Aggiornamento facoltativo di Windows", h_feature: "Aggiornamento delle funzionalità di Windows",
    h_graphics: "Driver grafico", h_driver: "Aggiornamento driver", fromAmd: "Da AMD", restartTag: "serve un riavvio",
    graphicsHint: "Si installa solo quando lo scegli tu. Core crea prima un punto di ripristino e da qui puoi tornare al driver precedente.",
    driverHint: "Ogni driver si installa solo se lo approvi.", limited: "Per installare da qui driver e singoli aggiornamenti, Core ha bisogno di un permesso una tantum: sul PC apri Core > Gaming Mode > Windows tranquillo e premi Applica.",
    working: "Installazione… {pct}%", workingOne: "Installazione di {title}… {pct}%", restorePoint: "Prima creo un punto di ripristino…", windowsService: "Windows sta installando i suoi aggiornamenti…",
    paused: "Aspetto che finisca il gioco.", done: "Aggiornamenti installati.", restart: "Un riavvio completa gli aggiornamenti.", restartNow: "Riavvia ora", restartTonight: "Riavvia stanotte alle 5:00",
    restartWaits: "Core si riavvia appena finisce il gioco.", tonightSet: "Si riavvia stanotte alle {time}.", gameBlocks: "Gli aggiornamenti non si installano mai durante un gioco.",
    streamBlocks: "Gli aggiornamenti aspettano mentre trasmetti a un altro dispositivo.", rollback: "Torna al driver grafico precedente", rollbackConfirm: "Premi di nuovo per tornare indietro da {name}.",
    rollingBack: "Torno al driver grafico precedente…", rolledBack: "Di nuovo sul driver grafico precedente.", tryAgain: "Riprova",
    e_offline: "Core non riesce a raggiungere Windows Update. Riprova.", "e_disk-full": "Non c'è abbastanza spazio libero sul disco di Windows.", "e_needs-permission": "Windows non ha permesso questo aggiornamento da Core.",
    "e_restore-point": "Core non è riuscito a creare un punto di ripristino, quindi il driver non è stato installato.", "e_no-previous": "Non c'è un driver grafico precedente a cui tornare.",
    e_timeout: "Windows ci ha messo troppo. Riprova.", e_busy: "Windows è occupato con un altro aggiornamento. Riprova tra qualche minuto.", e_changed: "L'elenco è cambiato. Controlla di nuovo.",
    "e_helper-not-started": "Core non è riuscito ad avviare l'installazione. Riprova.", e_failed: "Non si è installato. Riprova.", "e_game-running": "Gli aggiornamenti non si installano mai durante un gioco.",
    e_streaming: "Gli aggiornamenti aspettano mentre trasmetti a un altro dispositivo.", e_nothing: "Niente da installare.", "e_no-device": "Core non trova la scheda grafica.", e_unavailable: "Windows Update non è disponibile al momento.", "e_restart-pending": "Prima riavvia, poi installa il driver grafico." },
  es: { title: "Windows y controladores", checking: "Buscando actualizaciones…", upToDate: "Windows y los controladores están al día", checked: "Comprobado {when}", checkAgain: "Volver a buscar",
    installAll: "Instalar todo", install: "Instalar", waiting: "{n} pendientes", secWindows: "Actualizaciones de Windows", secGraphics: "Controlador gráfico", secDrivers: "Otros controladores",
    h_security: "Actualización de seguridad de Windows", h_quality: "Actualización de Windows", h_definitions: "Actualización de protección de Microsoft Defender", h_optional: "Actualización opcional de Windows", h_feature: "Actualización de características de Windows",
    h_graphics: "Controlador gráfico", h_driver: "Actualización de controlador", fromAmd: "De AMD", restartTag: "requiere reiniciar",
    graphicsHint: "Solo se instala cuando tú lo eliges. Core crea antes un punto de restauración y desde aquí puedes volver al controlador anterior.",
    driverHint: "Cada controlador se instala solo si lo apruebas.", limited: "Para instalar desde aquí controladores y actualizaciones sueltas, Core necesita un permiso una sola vez: en el PC, abre Core > Gaming Mode > Windows tranquilo y pulsa Aplicar.",
    working: "Instalando… {pct}%", workingOne: "Instalando {title}… {pct}%", restorePoint: "Creando primero un punto de restauración…", windowsService: "Windows está instalando sus actualizaciones…",
    paused: "Esperando a que termine tu juego.", done: "Actualizaciones instaladas.", restart: "Un reinicio termina las actualizaciones.", restartNow: "Reiniciar ahora", restartTonight: "Reiniciar esta noche a las 5:00",
    restartWaits: "Core se reinicia en cuanto termine tu juego.", tonightSet: "Se reinicia esta noche a las {time}.", gameBlocks: "Las actualizaciones nunca se instalan durante un juego.",
    streamBlocks: "Las actualizaciones esperan mientras transmites a otro dispositivo.", rollback: "Volver al controlador gráfico anterior", rollbackConfirm: "Pulsa otra vez para dejar {name}.",
    rollingBack: "Volviendo al controlador gráfico anterior…", rolledBack: "De nuevo con el controlador gráfico anterior.", tryAgain: "Reintentar",
    e_offline: "Core no pudo conectar con Windows Update. Vuelve a intentarlo.", "e_disk-full": "No hay suficiente espacio libre en la unidad de Windows.", "e_needs-permission": "Windows no permitió esta actualización desde Core.",
    "e_restore-point": "Core no pudo crear un punto de restauración, así que el controlador no se instaló.", "e_no-previous": "No hay un controlador gráfico anterior al que volver.",
    e_timeout: "Windows tardó demasiado. Vuelve a intentarlo.", e_busy: "Windows está ocupado con otra actualización. Vuelve a intentarlo en unos minutos.", e_changed: "La lista cambió. Vuelve a buscar.",
    "e_helper-not-started": "Core no pudo iniciar la instalación. Vuelve a intentarlo.", e_failed: "No se instaló. Vuelve a intentarlo.", "e_game-running": "Las actualizaciones nunca se instalan durante un juego.",
    e_streaming: "Las actualizaciones esperan mientras transmites a otro dispositivo.", e_nothing: "Nada que instalar.", "e_no-device": "Core no encontró la tarjeta gráfica.", e_unavailable: "Windows Update no está disponible ahora.", "e_restart-pending": "Reinicia primero y luego instala el controlador gráfico." },
  fr: { title: "Windows et pilotes", checking: "Recherche de mises à jour…", upToDate: "Windows et les pilotes sont à jour", checked: "Vérifié {when}", checkAgain: "Revérifier",
    installAll: "Tout installer", install: "Installer", waiting: "{n} en attente", secWindows: "Mises à jour de Windows", secGraphics: "Pilote graphique", secDrivers: "Autres pilotes",
    h_security: "Mise à jour de sécurité de Windows", h_quality: "Mise à jour de Windows", h_definitions: "Mise à jour de protection de Microsoft Defender", h_optional: "Mise à jour facultative de Windows", h_feature: "Mise à jour des fonctionnalités de Windows",
    h_graphics: "Pilote graphique", h_driver: "Mise à jour de pilote", fromAmd: "D'AMD", restartTag: "redémarrage nécessaire",
    graphicsHint: "Installé seulement quand tu le choisis. Core crée d'abord un point de restauration, et tu peux revenir au pilote précédent ici.",
    driverHint: "Chaque pilote n'est installé que si tu l'approuves.", limited: "Pour installer d'ici les pilotes et les mises à jour à l'unité, Core a besoin d'une autorisation unique : sur le PC, ouvre Core > Gaming Mode > Windows tranquille et appuie sur Appliquer.",
    working: "Installation… {pct} %", workingOne: "Installation de {title}… {pct} %", restorePoint: "Création d'un point de restauration…", windowsService: "Windows installe ses mises à jour…",
    paused: "En attente de la fin de ton jeu.", done: "Mises à jour installées.", restart: "Un redémarrage termine les mises à jour.", restartNow: "Redémarrer maintenant", restartTonight: "Redémarrer cette nuit à 5:00",
    restartWaits: "Core redémarre dès la fin de ton jeu.", tonightSet: "Redémarre cette nuit à {time}.", gameBlocks: "Les mises à jour ne s'installent jamais pendant un jeu.",
    streamBlocks: "Les mises à jour attendent pendant que tu diffuses vers un autre appareil.", rollback: "Revenir au pilote graphique précédent", rollbackConfirm: "Appuie encore pour quitter {name}.",
    rollingBack: "Retour au pilote graphique précédent…", rolledBack: "De retour sur le pilote graphique précédent.", tryAgain: "Réessayer",
    e_offline: "Core n'a pas pu joindre Windows Update. Réessaie.", "e_disk-full": "Il n'y a pas assez d'espace libre sur le disque de Windows.", "e_needs-permission": "Windows n'a pas autorisé cette mise à jour depuis Core.",
    "e_restore-point": "Core n'a pas pu créer de point de restauration, le pilote n'a donc pas été installé.", "e_no-previous": "Il n'y a pas de pilote graphique précédent.",
    e_timeout: "Windows a mis trop de temps. Réessaie.", e_busy: "Windows est occupé par une autre mise à jour. Réessaie dans quelques minutes.", e_changed: "La liste a changé. Revérifie.",
    "e_helper-not-started": "Core n'a pas pu lancer l'installation. Réessaie.", e_failed: "Ça ne s'est pas installé. Réessaie.", "e_game-running": "Les mises à jour ne s'installent jamais pendant un jeu.",
    e_streaming: "Les mises à jour attendent pendant que tu diffuses vers un autre appareil.", e_nothing: "Rien à installer.", "e_no-device": "Core ne trouve pas la carte graphique.", e_unavailable: "Windows Update n'est pas disponible pour le moment.", "e_restart-pending": "Redémarre d'abord, puis installe le pilote graphique." },
  de: { title: "Windows und Treiber", checking: "Suche nach Updates…", upToDate: "Windows und Treiber sind aktuell", checked: "Geprüft {when}", checkAgain: "Erneut prüfen",
    installAll: "Alle installieren", install: "Installieren", waiting: "{n} wartend", secWindows: "Windows-Updates", secGraphics: "Grafiktreiber", secDrivers: "Andere Treiber",
    h_security: "Windows-Sicherheitsupdate", h_quality: "Windows-Update", h_definitions: "Schutzupdate für Microsoft Defender", h_optional: "Optionales Windows-Update", h_feature: "Windows-Funktionsupdate",
    h_graphics: "Grafiktreiber", h_driver: "Treiberupdate", fromAmd: "Von AMD", restartTag: "Neustart nötig",
    graphicsHint: "Wird nur installiert, wenn du es wählst. Core legt vorher einen Wiederherstellungspunkt an, und hier kannst du zum vorherigen Treiber zurück.",
    driverHint: "Jeder Treiber wird nur installiert, wenn du zustimmst.", limited: "Damit Core Treiber und einzelne Updates von hier installieren kann, braucht es einmalig eine Erlaubnis: Öffne am PC Core > Gaming Mode > Ruhiges Windows und drücke Übernehmen.",
    working: "Wird installiert… {pct} %", workingOne: "{title} wird installiert… {pct} %", restorePoint: "Zuerst wird ein Wiederherstellungspunkt angelegt…", windowsService: "Windows installiert seine Updates…",
    paused: "Wartet, bis dein Spiel endet.", done: "Updates installiert.", restart: "Ein Neustart schließt die Updates ab.", restartNow: "Jetzt neu starten", restartTonight: "Heute Nacht um 5:00 neu starten",
    restartWaits: "Core startet neu, sobald dein Spiel endet.", tonightSet: "Startet heute Nacht um {time} neu.", gameBlocks: "Updates werden nie während eines Spiels installiert.",
    streamBlocks: "Updates warten, während du auf ein anderes Gerät streamst.", rollback: "Zum vorherigen Grafiktreiber zurück", rollbackConfirm: "Erneut drücken, um {name} zu verlassen.",
    rollingBack: "Zurück zum vorherigen Grafiktreiber…", rolledBack: "Wieder auf dem vorherigen Grafiktreiber.", tryAgain: "Erneut versuchen",
    e_offline: "Core erreicht Windows Update nicht. Versuche es erneut.", "e_disk-full": "Auf dem Windows-Laufwerk ist nicht genug Platz frei.", "e_needs-permission": "Windows hat dieses Update von Core nicht erlaubt.",
    "e_restore-point": "Core konnte keinen Wiederherstellungspunkt anlegen, darum wurde der Treiber nicht installiert.", "e_no-previous": "Es gibt keinen vorherigen Grafiktreiber.",
    e_timeout: "Windows hat zu lange gebraucht. Versuche es erneut.", e_busy: "Windows ist mit einem anderen Update beschäftigt. Versuche es in ein paar Minuten erneut.", e_changed: "Die Liste hat sich geändert. Prüfe erneut.",
    "e_helper-not-started": "Core konnte die Installation nicht starten. Versuche es erneut.", e_failed: "Das wurde nicht installiert. Versuche es erneut.", "e_game-running": "Updates werden nie während eines Spiels installiert.",
    e_streaming: "Updates warten, während du auf ein anderes Gerät streamst.", e_nothing: "Nichts zu installieren.", "e_no-device": "Core findet die Grafikkarte nicht.", e_unavailable: "Windows Update ist gerade nicht verfügbar.", "e_restart-pending": "Starte zuerst neu und installiere dann den Grafiktreiber." },
  pt: { title: "Windows e drivers", checking: "A procurar atualizações…", upToDate: "O Windows e os drivers estão atualizados", checked: "Verificado {when}", checkAgain: "Verificar de novo",
    installAll: "Instalar tudo", install: "Instalar", waiting: "{n} pendentes", secWindows: "Atualizações do Windows", secGraphics: "Driver gráfico", secDrivers: "Outros drivers",
    h_security: "Atualização de segurança do Windows", h_quality: "Atualização do Windows", h_definitions: "Atualização de proteção do Microsoft Defender", h_optional: "Atualização opcional do Windows", h_feature: "Atualização de funcionalidades do Windows",
    h_graphics: "Driver gráfico", h_driver: "Atualização de driver", fromAmd: "Da AMD", restartTag: "precisa de reiniciar",
    graphicsHint: "Só é instalado quando escolher. O Core cria antes um ponto de restauro e aqui pode voltar ao driver anterior.",
    driverHint: "Cada driver só é instalado se o aprovar.", limited: "Para instalar daqui drivers e atualizações avulsas, o Core precisa de uma autorização única: no PC, abra Core > Gaming Mode > Windows tranquilo e prima Aplicar.",
    working: "A instalar… {pct}%", workingOne: "A instalar {title}… {pct}%", restorePoint: "A criar primeiro um ponto de restauro…", windowsService: "O Windows está a instalar as suas atualizações…",
    paused: "À espera que o jogo termine.", done: "Atualizações instaladas.", restart: "Um reinício conclui as atualizações.", restartNow: "Reiniciar agora", restartTonight: "Reiniciar esta noite às 5:00",
    restartWaits: "O Core reinicia assim que o jogo terminar.", tonightSet: "Reinicia esta noite às {time}.", gameBlocks: "As atualizações nunca são instaladas durante um jogo.",
    streamBlocks: "As atualizações esperam enquanto transmite para outro dispositivo.", rollback: "Voltar ao driver gráfico anterior", rollbackConfirm: "Prima de novo para deixar {name}.",
    rollingBack: "A voltar ao driver gráfico anterior…", rolledBack: "De novo no driver gráfico anterior.", tryAgain: "Tentar de novo",
    e_offline: "O Core não conseguiu ligar ao Windows Update. Tente de novo.", "e_disk-full": "Não há espaço livre suficiente na unidade do Windows.", "e_needs-permission": "O Windows não permitiu esta atualização a partir do Core.",
    "e_restore-point": "O Core não conseguiu criar um ponto de restauro, por isso o driver não foi instalado.", "e_no-previous": "Não há um driver gráfico anterior para onde voltar.",
    e_timeout: "O Windows demorou demasiado. Tente de novo.", e_busy: "O Windows está ocupado com outra atualização. Tente de novo dentro de alguns minutos.", e_changed: "A lista mudou. Verifique de novo.",
    "e_helper-not-started": "O Core não conseguiu iniciar a instalação. Tente de novo.", e_failed: "Não foi instalado. Tente de novo.", "e_game-running": "As atualizações nunca são instaladas durante um jogo.",
    e_streaming: "As atualizações esperam enquanto transmite para outro dispositivo.", e_nothing: "Nada para instalar.", "e_no-device": "O Core não encontrou a placa gráfica.", e_unavailable: "O Windows Update não está disponível de momento.", "e_restart-pending": "Reinicie primeiro e depois instale o driver gráfico." },
  uk: { title: "Windows і драйвери", checking: "Пошук оновлень…", upToDate: "Windows і драйвери оновлено", checked: "Перевірено {when}", checkAgain: "Перевірити ще раз",
    installAll: "Установити все", install: "Установити", waiting: "Очікує: {n}", secWindows: "Оновлення Windows", secGraphics: "Графічний драйвер", secDrivers: "Інші драйвери",
    h_security: "Оновлення безпеки Windows", h_quality: "Оновлення Windows", h_definitions: "Оновлення захисту Microsoft Defender", h_optional: "Необов'язкове оновлення Windows", h_feature: "Оновлення функцій Windows",
    h_graphics: "Графічний драйвер", h_driver: "Оновлення драйвера", fromAmd: "Від AMD", restartTag: "потрібен перезапуск",
    graphicsHint: "Установлюється лише тоді, коли ви оберете. Спершу Core створює точку відновлення, а тут можна повернутися до попереднього драйвера.",
    driverHint: "Кожен драйвер установлюється лише з вашого дозволу.", limited: "Щоб установлювати звідси драйвери й окремі оновлення, Core потрібен одноразовий дозвіл: на ПК відкрийте Core > Gaming Mode > Тихий Windows і натисніть «Застосувати».",
    working: "Установлення… {pct}%", workingOne: "Установлення {title}… {pct}%", restorePoint: "Спершу створюється точка відновлення…", windowsService: "Windows установлює свої оновлення…",
    paused: "Очікування завершення гри.", done: "Оновлення встановлено.", restart: "Перезапуск завершить оновлення.", restartNow: "Перезапустити зараз", restartTonight: "Перезапустити вночі о 5:00",
    restartWaits: "Core перезапуститься, щойно гра завершиться.", tonightSet: "Перезапуск сьогодні вночі о {time}.", gameBlocks: "Оновлення ніколи не встановлюються під час гри.",
    streamBlocks: "Оновлення чекають, поки ви транслюєте на інший пристрій.", rollback: "Повернутися до попереднього графічного драйвера", rollbackConfirm: "Натисніть ще раз, щоб відмовитися від {name}.",
    rollingBack: "Повернення до попереднього графічного драйвера…", rolledBack: "Знову попередній графічний драйвер.", tryAgain: "Спробувати ще раз",
    e_offline: "Core не вдалося зв'язатися з Windows Update. Спробуйте ще раз.", "e_disk-full": "На диску Windows замало вільного місця.", "e_needs-permission": "Windows не дозволила це оновлення з Core.",
    "e_restore-point": "Core не вдалося створити точку відновлення, тож драйвер не встановлено.", "e_no-previous": "Немає попереднього графічного драйвера.",
    e_timeout: "Windows працювала надто довго. Спробуйте ще раз.", e_busy: "Windows зайнята іншим оновленням. Спробуйте за кілька хвилин.", e_changed: "Список змінився. Перевірте ще раз.",
    "e_helper-not-started": "Core не вдалося почати встановлення. Спробуйте ще раз.", e_failed: "Не встановилося. Спробуйте ще раз.", "e_game-running": "Оновлення ніколи не встановлюються під час гри.",
    e_streaming: "Оновлення чекають, поки ви транслюєте на інший пристрій.", e_nothing: "Нічого встановлювати.", "e_no-device": "Core не знаходить відеокарту.", e_unavailable: "Windows Update зараз недоступна.", "e_restart-pending": "Спочатку виконайте перезавантаження, потім установіть графічний драйвер." },
  ru: { title: "Windows и драйверы", checking: "Поиск обновлений…", upToDate: "Windows и драйверы обновлены", checked: "Проверено {when}", checkAgain: "Проверить снова",
    installAll: "Установить всё", install: "Установить", waiting: "Ожидает: {n}", secWindows: "Обновления Windows", secGraphics: "Графический драйвер", secDrivers: "Другие драйверы",
    h_security: "Обновление безопасности Windows", h_quality: "Обновление Windows", h_definitions: "Обновление защиты Microsoft Defender", h_optional: "Необязательное обновление Windows", h_feature: "Обновление функций Windows",
    h_graphics: "Графический драйвер", h_driver: "Обновление драйвера", fromAmd: "От AMD", restartTag: "нужен перезапуск",
    graphicsHint: "Устанавливается только по вашему выбору. Сначала Core создаёт точку восстановления, а здесь можно вернуться к прежнему драйверу.",
    driverHint: "Каждый драйвер устанавливается только с вашего согласия.", limited: "Чтобы устанавливать отсюда драйверы и отдельные обновления, Core нужно одноразовое разрешение: на ПК откройте Core > Gaming Mode > Тихий Windows и нажмите «Применить».",
    working: "Установка… {pct}%", workingOne: "Установка {title}… {pct}%", restorePoint: "Сначала создаётся точка восстановления…", windowsService: "Windows устанавливает свои обновления…",
    paused: "Ожидание окончания игры.", done: "Обновления установлены.", restart: "Перезапуск завершит обновления.", restartNow: "Перезапустить сейчас", restartTonight: "Перезапустить ночью в 5:00",
    restartWaits: "Core перезапустится, как только игра закончится.", tonightSet: "Перезапуск сегодня ночью в {time}.", gameBlocks: "Обновления никогда не устанавливаются во время игры.",
    streamBlocks: "Обновления ждут, пока вы транслируете на другое устройство.", rollback: "Вернуться к прежнему графическому драйверу", rollbackConfirm: "Нажмите ещё раз, чтобы отказаться от {name}.",
    rollingBack: "Возврат к прежнему графическому драйверу…", rolledBack: "Снова прежний графический драйвер.", tryAgain: "Попробовать снова",
    e_offline: "Core не удалось связаться с Windows Update. Попробуйте снова.", "e_disk-full": "На диске Windows мало свободного места.", "e_needs-permission": "Windows не разрешила это обновление из Core.",
    "e_restore-point": "Core не удалось создать точку восстановления, поэтому драйвер не установлен.", "e_no-previous": "Нет прежнего графического драйвера.",
    e_timeout: "Windows работала слишком долго. Попробуйте снова.", e_busy: "Windows занята другим обновлением. Попробуйте через несколько минут.", e_changed: "Список изменился. Проверьте снова.",
    "e_helper-not-started": "Core не удалось начать установку. Попробуйте снова.", e_failed: "Не установилось. Попробуйте снова.", "e_game-running": "Обновления никогда не устанавливаются во время игры.",
    e_streaming: "Обновления ждут, пока вы транслируете на другое устройство.", e_nothing: "Нечего устанавливать.", "e_no-device": "Core не находит видеокарту.", e_unavailable: "Windows Update сейчас недоступна.", "e_restart-pending": "Сначала выполните перезагрузку, затем установите графический драйвер." },
  zh: { title: "Windows 和驱动程序", checking: "正在检查更新…", upToDate: "Windows 和驱动程序都是最新的", checked: "{when}检查", checkAgain: "再次检查",
    installAll: "全部安装", install: "安装", waiting: "{n} 个待安装", secWindows: "Windows 更新", secGraphics: "显卡驱动程序", secDrivers: "其他驱动程序",
    h_security: "Windows 安全更新", h_quality: "Windows 更新", h_definitions: "Microsoft Defender 防护更新", h_optional: "可选 Windows 更新", h_feature: "Windows 功能更新",
    h_graphics: "显卡驱动程序", h_driver: "驱动程序更新", fromAmd: "来自 AMD", restartTag: "需要重新启动",
    graphicsHint: "只在你选择时安装。Core 会先创建还原点，你也可以在这里回到之前的驱动程序。",
    driverHint: "每个驱动程序只在你同意后安装。", limited: "要在这里安装驱动程序和单个更新，Core 需要一次性授权：在电脑上打开 Core > Gaming Mode > 安静的 Windows，然后按“应用”。",
    working: "正在安装… {pct}%", workingOne: "正在安装 {title}… {pct}%", restorePoint: "正在先创建还原点…", windowsService: "Windows 正在安装它的更新…",
    paused: "等待游戏结束。", done: "更新已安装。", restart: "重新启动后即可完成更新。", restartNow: "立即重新启动", restartTonight: "今晚 5:00 重新启动",
    restartWaits: "游戏结束后 Core 会立即重新启动。", tonightSet: "今晚 {time} 重新启动。", gameBlocks: "游戏期间绝不安装更新。",
    streamBlocks: "向其他设备串流时，更新会等待。", rollback: "回到之前的显卡驱动程序", rollbackConfirm: "再按一次即可退回 {name}。",
    rollingBack: "正在回到之前的显卡驱动程序…", rolledBack: "已回到之前的显卡驱动程序。", tryAgain: "重试",
    e_offline: "Core 无法连接 Windows 更新。请重试。", "e_disk-full": "Windows 所在磁盘的可用空间不足。", "e_needs-permission": "Windows 不允许从 Core 安装此更新。",
    "e_restore-point": "Core 无法创建还原点，因此没有安装驱动程序。", "e_no-previous": "没有可以回到的旧显卡驱动程序。",
    e_timeout: "Windows 用时太长。请重试。", e_busy: "Windows 正在进行其他更新。请几分钟后重试。", e_changed: "列表已变化。请再次检查。",
    "e_helper-not-started": "Core 无法开始安装。请重试。", e_failed: "安装没有成功。请重试。", "e_game-running": "游戏期间绝不安装更新。",
    e_streaming: "向其他设备串流时，更新会等待。", e_nothing: "没有要安装的内容。", "e_no-device": "Core 找不到显卡。", e_unavailable: "Windows 更新暂时不可用。", "e_restart-pending": "请先重启，再安装显卡驱动程序。" },
  ja: { title: "Windows とドライバー", checking: "更新プログラムを確認しています…", upToDate: "Windows とドライバーは最新です", checked: "{when}に確認", checkAgain: "もう一度確認",
    installAll: "すべてインストール", install: "インストール", waiting: "{n} 件待機中", secWindows: "Windows の更新", secGraphics: "グラフィックスドライバー", secDrivers: "その他のドライバー",
    h_security: "Windows セキュリティ更新プログラム", h_quality: "Windows の更新プログラム", h_definitions: "Microsoft Defender の保護の更新", h_optional: "オプションの Windows 更新プログラム", h_feature: "Windows の機能更新プログラム",
    h_graphics: "グラフィックスドライバー", h_driver: "ドライバーの更新", fromAmd: "AMD 提供", restartTag: "再起動が必要",
    graphicsHint: "選んだときだけインストールされます。Core は先に復元ポイントを作成し、ここから以前のドライバーに戻せます。",
    driverHint: "各ドライバーは承認したときだけインストールされます。", limited: "ここからドライバーと個別の更新をインストールするには、Core に一度だけ許可が必要です: PC で Core > Gaming Mode > 静かな Windows を開き、「適用」を押してください。",
    working: "インストール中… {pct}%", workingOne: "{title} をインストール中… {pct}%", restorePoint: "先に復元ポイントを作成しています…", windowsService: "Windows が更新プログラムをインストールしています…",
    paused: "ゲームの終了を待っています。", done: "更新プログラムをインストールしました。", restart: "再起動すると更新が完了します。", restartNow: "今すぐ再起動", restartTonight: "今夜 5:00 に再起動",
    restartWaits: "ゲームが終わるとすぐに Core が再起動します。", tonightSet: "今夜 {time} に再起動します。", gameBlocks: "ゲーム中に更新がインストールされることはありません。",
    streamBlocks: "別のデバイスにストリーミング中は更新を待ちます。", rollback: "以前のグラフィックスドライバーに戻す", rollbackConfirm: "もう一度押すと {name} から戻します。",
    rollingBack: "以前のグラフィックスドライバーに戻しています…", rolledBack: "以前のグラフィックスドライバーに戻しました。", tryAgain: "再試行",
    e_offline: "Core が Windows Update に接続できませんでした。もう一度お試しください。", "e_disk-full": "Windows のドライブに十分な空き容量がありません。", "e_needs-permission": "Windows がこの更新を Core から許可しませんでした。",
    "e_restore-point": "復元ポイントを作成できなかったため、ドライバーはインストールされませんでした。", "e_no-previous": "戻せる以前のグラフィックスドライバーがありません。",
    e_timeout: "Windows の処理に時間がかかりすぎました。もう一度お試しください。", e_busy: "Windows は別の更新を処理中です。数分後にもう一度お試しください。", e_changed: "一覧が変わりました。もう一度確認してください。",
    "e_helper-not-started": "インストールを開始できませんでした。もう一度お試しください。", e_failed: "インストールできませんでした。もう一度お試しください。", "e_game-running": "ゲーム中に更新がインストールされることはありません。",
    e_streaming: "別のデバイスにストリーミング中は更新を待ちます。", e_nothing: "インストールするものはありません。", "e_no-device": "グラフィックスカードが見つかりません。", e_unavailable: "Windows Update は現在使えません。", "e_restart-pending": "先に再起動してから、グラフィックスドライバーをインストールしてください。" },
  ko: { title: "Windows 및 드라이버", checking: "업데이트 확인 중…", upToDate: "Windows와 드라이버가 최신 상태입니다", checked: "{when} 확인함", checkAgain: "다시 확인",
    installAll: "모두 설치", install: "설치", waiting: "{n}개 대기 중", secWindows: "Windows 업데이트", secGraphics: "그래픽 드라이버", secDrivers: "기타 드라이버",
    h_security: "Windows 보안 업데이트", h_quality: "Windows 업데이트", h_definitions: "Microsoft Defender 보호 업데이트", h_optional: "선택적 Windows 업데이트", h_feature: "Windows 기능 업데이트",
    h_graphics: "그래픽 드라이버", h_driver: "드라이버 업데이트", fromAmd: "AMD 제공", restartTag: "다시 시작 필요",
    graphicsHint: "선택할 때만 설치됩니다. Core가 먼저 복원 지점을 만들며, 여기서 이전 드라이버로 돌아갈 수 있습니다.",
    driverHint: "각 드라이버는 승인할 때만 설치됩니다.", limited: "여기서 드라이버와 개별 업데이트를 설치하려면 Core에 한 번만 권한이 필요합니다: PC에서 Core > Gaming Mode > 조용한 Windows를 열고 적용을 누르세요.",
    working: "설치 중… {pct}%", workingOne: "{title} 설치 중… {pct}%", restorePoint: "먼저 복원 지점을 만드는 중…", windowsService: "Windows가 업데이트를 설치하는 중…",
    paused: "게임이 끝나기를 기다리는 중입니다.", done: "업데이트를 설치했습니다.", restart: "다시 시작하면 업데이트가 완료됩니다.", restartNow: "지금 다시 시작", restartTonight: "오늘 밤 5:00에 다시 시작",
    restartWaits: "게임이 끝나면 바로 Core가 다시 시작됩니다.", tonightSet: "오늘 밤 {time}에 다시 시작합니다.", gameBlocks: "게임 중에는 업데이트를 설치하지 않습니다.",
    streamBlocks: "다른 기기로 스트리밍하는 동안 업데이트는 기다립니다.", rollback: "이전 그래픽 드라이버로 돌아가기", rollbackConfirm: "{name}에서 돌아가려면 다시 누르세요.",
    rollingBack: "이전 그래픽 드라이버로 돌아가는 중…", rolledBack: "이전 그래픽 드라이버로 돌아왔습니다.", tryAgain: "다시 시도",
    e_offline: "Core가 Windows 업데이트에 연결하지 못했습니다. 다시 시도하세요.", "e_disk-full": "Windows 드라이브에 여유 공간이 부족합니다.", "e_needs-permission": "Windows가 Core에서 이 업데이트를 허용하지 않았습니다.",
    "e_restore-point": "복원 지점을 만들지 못해 드라이버를 설치하지 않았습니다.", "e_no-previous": "돌아갈 이전 그래픽 드라이버가 없습니다.",
    e_timeout: "Windows가 너무 오래 걸렸습니다. 다시 시도하세요.", e_busy: "Windows가 다른 업데이트를 처리 중입니다. 몇 분 후 다시 시도하세요.", e_changed: "목록이 바뀌었습니다. 다시 확인하세요.",
    "e_helper-not-started": "설치를 시작하지 못했습니다. 다시 시도하세요.", e_failed: "설치되지 않았습니다. 다시 시도하세요.", "e_game-running": "게임 중에는 업데이트를 설치하지 않습니다.",
    e_streaming: "다른 기기로 스트리밍하는 동안 업데이트는 기다립니다.", e_nothing: "설치할 항목이 없습니다.", "e_no-device": "그래픽 카드를 찾지 못했습니다.", e_unavailable: "지금은 Windows 업데이트를 사용할 수 없습니다.", "e_restart-pending": "먼저 다시 시작한 다음 그래픽 드라이버를 설치하세요." },
  hi: { title: "Windows और ड्राइवर", checking: "अपडेट जाँचे जा रहे हैं…", upToDate: "Windows और ड्राइवर अप टू डेट हैं", checked: "{when} जाँचा गया", checkAgain: "फिर जाँचें",
    installAll: "सब इंस्टॉल करें", install: "इंस्टॉल करें", waiting: "{n} बाकी", secWindows: "Windows अपडेट", secGraphics: "ग्राफ़िक्स ड्राइवर", secDrivers: "अन्य ड्राइवर",
    h_security: "Windows सुरक्षा अपडेट", h_quality: "Windows अपडेट", h_definitions: "Microsoft Defender सुरक्षा अपडेट", h_optional: "वैकल्पिक Windows अपडेट", h_feature: "Windows फ़ीचर अपडेट",
    h_graphics: "ग्राफ़िक्स ड्राइवर", h_driver: "ड्राइवर अपडेट", fromAmd: "AMD से", restartTag: "रीस्टार्ट ज़रूरी",
    graphicsHint: "सिर्फ़ आपके चुनने पर इंस्टॉल होता है। Core पहले रिस्टोर पॉइंट बनाता है, और आप यहाँ से पिछले ड्राइवर पर लौट सकते हैं।",
    driverHint: "हर ड्राइवर आपकी मंज़ूरी पर ही इंस्टॉल होता है।", limited: "यहाँ से ड्राइवर और अलग-अलग अपडेट इंस्टॉल करने के लिए Core को एक बार की अनुमति चाहिए: PC पर Core > Gaming Mode > शांत Windows खोलें और लागू करें दबाएँ।",
    working: "इंस्टॉल हो रहा है… {pct}%", workingOne: "{title} इंस्टॉल हो रहा है… {pct}%", restorePoint: "पहले रिस्टोर पॉइंट बन रहा है…", windowsService: "Windows अपने अपडेट इंस्टॉल कर रहा है…",
    paused: "गेम खत्म होने का इंतज़ार।", done: "अपडेट इंस्टॉल हो गए।", restart: "रीस्टार्ट से अपडेट पूरे होंगे।", restartNow: "अभी रीस्टार्ट करें", restartTonight: "आज रात 5:00 बजे रीस्टार्ट करें",
    restartWaits: "गेम खत्म होते ही Core रीस्टार्ट होगा।", tonightSet: "आज रात {time} बजे रीस्टार्ट होगा।", gameBlocks: "गेम के दौरान अपडेट कभी इंस्टॉल नहीं होते।",
    streamBlocks: "किसी दूसरे डिवाइस पर स्ट्रीम करते समय अपडेट रुके रहते हैं।", rollback: "पिछले ग्राफ़िक्स ड्राइवर पर लौटें", rollbackConfirm: "{name} से लौटने के लिए फिर दबाएँ।",
    rollingBack: "पिछले ग्राफ़िक्स ड्राइवर पर लौट रहे हैं…", rolledBack: "फिर से पिछला ग्राफ़िक्स ड्राइवर।", tryAgain: "फिर कोशिश करें",
    e_offline: "Core, Windows Update तक नहीं पहुँच सका। फिर कोशिश करें।", "e_disk-full": "Windows ड्राइव पर पर्याप्त खाली जगह नहीं है।", "e_needs-permission": "Windows ने Core से यह अपडेट नहीं होने दिया।",
    "e_restore-point": "Core रिस्टोर पॉइंट नहीं बना सका, इसलिए ड्राइवर इंस्टॉल नहीं हुआ।", "e_no-previous": "लौटने के लिए कोई पिछला ग्राफ़िक्स ड्राइवर नहीं है।",
    e_timeout: "Windows ने बहुत देर लगाई। फिर कोशिश करें।", e_busy: "Windows दूसरे अपडेट में व्यस्त है। कुछ मिनट बाद फिर कोशिश करें।", e_changed: "सूची बदल गई। फिर जाँचें।",
    "e_helper-not-started": "Core इंस्टॉलेशन शुरू नहीं कर सका। फिर कोशिश करें।", e_failed: "इंस्टॉल नहीं हुआ। फिर कोशिश करें।", "e_game-running": "गेम के दौरान अपडेट कभी इंस्टॉल नहीं होते।",
    e_streaming: "किसी दूसरे डिवाइस पर स्ट्रीम करते समय अपडेट रुके रहते हैं।", e_nothing: "इंस्टॉल करने को कुछ नहीं।", "e_no-device": "Core को ग्राफ़िक्स कार्ड नहीं मिला।", e_unavailable: "Windows Update अभी उपलब्ध नहीं है।", "e_restart-pending": "पहले रीस्टार्ट करें, फिर ग्राफ़िक्स ड्राइवर इंस्टॉल करें।" },
};

export const windowsUpdatesLanguages = Object.keys(copy);

export function windowsUpdatesCopy(locale: string): Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const table = copy[language === "ua" ? "uk" : language] ?? en;
  return new Proxy(table, { get: (target, key: string) => target[key] ?? en[key] ?? key });
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all));
}

const clean = (value: unknown, max = 120) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// The agent's answer, checked field by field. Undefined when it is not one.
export function parseWindowsUpdates(value: unknown): WuState | undefined {
  const raw = value as any;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items) || !raw.job || typeof raw.job !== "object") return undefined;
  const items: WuItemView[] = raw.items.slice(0, 100).filter((item: any) => item && typeof item.id === "string" && GUID.test(item.id)).map((item: any) => ({
    id: item.id, kind: item.kind === "graphics" || item.kind === "driver" ? item.kind : "windows", category: clean(item.category, 20) || "quality",
    title: clean(item.title), month: /^\d{4}-\d{2}$/.test(item.month) ? item.month : undefined, kb: /^KB\d{6,8}$/.test(item.kb) ? item.kb : undefined,
    bytes: Number.isFinite(Number(item.bytes)) && Number(item.bytes) > 0 ? Number(item.bytes) : 0, restart: item.restart === true,
    provider: clean(item.provider, 60) || undefined, version: /^\d+(?:\.\d+){1,4}$/.test(item.version) ? item.version : undefined, device: clean(item.device, 80) || undefined,
    installable: item.installable === true, inAll: item.inAll === true, source: item.source === "amd" ? "amd" : "windows-update",
  }));
  const job = raw.job;
  return {
    access: raw.access === "agent" || raw.access === "helper" ? raw.access : "windows", checking: raw.checking === true,
    checkedAt: typeof raw.checkedAt === "string" ? raw.checkedAt : undefined, checkError: clean(raw.checkError, 40) || undefined, items,
    job: { stage: clean(job.stage, 20) || "idle", progress: Math.min(1, Math.max(0, Number(job.progress) || 0)), current: clean(job.current, 40) || undefined,
      error: clean(job.error, 40) || undefined, step: clean(job.step, 30) || undefined, kind: clean(job.kind, 20) || undefined,
      at: typeof job.at === "string" && !Number.isNaN(Date.parse(job.at)) ? job.at.slice(0, 40) : undefined,
      installed: Number.isFinite(Number(job.installed)) && Number(job.installed) > 0 ? Math.min(999, Math.floor(Number(job.installed))) : 0,
      installedItems: Array.isArray(job.installedItems) ? job.installedItems.slice(0, 8).filter((item: any) => item && typeof item === "object").map((item: any) => ({
        kind: item.kind === "graphics" || item.kind === "driver" ? item.kind : "windows", category: clean(item.category, 20) || "quality", title: clean(item.title),
        month: /^\d{4}-\d{2}$/.test(item.month) ? item.month : undefined, provider: clean(item.provider, 60) || undefined,
        version: /^\d+(?:\.\d+){1,4}$/.test(item.version) ? item.version : undefined, source: item.source === "amd" ? "amd" : "windows-update",
      })) : [] },
    restartNeeded: raw.restartNeeded === true, restartChoice: raw.restartChoice === "now" ? "now" : undefined, tonight: typeof raw.tonight === "string" ? raw.tonight : undefined,
    gameRunning: raw.gameRunning === true, streaming: raw.streaming === true,
    rollback: raw.rollback && typeof raw.rollback === "object" ? { title: clean(raw.rollback.title), provider: clean(raw.rollback.provider, 60) || undefined, version: clean(raw.rollback.version, 30) || undefined } : undefined,
  };
}

export function formatSize(bytes: number, locale = "en"): string {
  if (!(bytes > 0)) return "";
  const [amount, unit] = bytes >= 1e9 ? [bytes / 1e9, "GB"] : [Math.max(bytes / 1e6, 0.1), "MB"];
  try { return `${new Intl.NumberFormat(locale, { maximumFractionDigits: amount >= 100 ? 0 : 1 }).format(amount)} ${unit}`; } catch { return `${amount.toFixed(1)} ${unit}`; }
}

function monthName(month: string | undefined, locale: string): string {
  if (!month) return "";
  const [year, number] = month.split("-").map(Number);
  try { return new Date(year, number - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" }); } catch { return month; }
}

// "Windows security update · November 2026", "Graphics driver · NVIDIA 32.0.15.6614".
export function headline(item: WuInstalledItem, locale: string): string {
  const text = windowsUpdatesCopy(locale);
  if (item.source === "amd" && item.title) return item.title;
  if (item.kind !== "windows") {
    const what = [item.provider, item.version].filter(Boolean).join(" ");
    return what ? `${item.kind === "graphics" ? text.h_graphics : text.h_driver} · ${what}` : item.kind === "graphics" ? text.h_graphics : text.h_driver;
  }
  const key = `h_${item.category}`;
  const base = ["h_security", "h_quality", "h_definitions", "h_optional", "h_feature"].includes(key) ? text[key] : text.h_quality;
  const month = monthName(item.month, locale);
  return month ? `${base} · ${month}` : base;
}

// The line under a headline: Windows' own title (no KB number, no architecture), size, restart.
export function subline(item: WuItemView, locale: string): string {
  const text = windowsUpdatesCopy(locale);
  const what = item.source === "amd" ? text.fromAmd : item.kind === "windows" ? item.title : item.device || item.title;
  return [what, formatSize(item.bytes, locale), item.restart ? text.restartTag : ""].filter(Boolean).join(" · ");
}

export function groups(state: WuState): { windows: WuItemView[]; graphics: WuItemView[]; drivers: WuItemView[] } {
  return { windows: state.items.filter(item => item.kind === "windows"), graphics: state.items.filter(item => item.kind === "graphics"), drivers: state.items.filter(item => item.kind === "driver") };
}

export function errorLine(code: string | undefined, locale: string): string {
  const text = windowsUpdatesCopy(locale);
  // 3.4.6: a task registered by an older Core: the same one sanctioned step (Quiet Windows' Apply) registers this one.
  if (code === "helper-outdated") return text.limited;
  const key = `e_${code ?? "failed"}`;
  return key in en ? text[key] : text.e_failed;
}

// What the page says about where things stand, and whether Try again makes sense.
export function statusLine(state: WuState, locale: string): { text: string; problem: boolean; retry: boolean } | undefined {
  const text = windowsUpdatesCopy(locale);
  const job = state.job;
  const pct = Math.round(job.progress * 100);
  if (job.stage === "working") {
    if (job.step === "rollback-graphics") return { text: text.rollingBack, problem: false, retry: false };
    if (job.step === "windows") return { text: text.windowsService, problem: false, retry: false };
    if (job.kind === "graphicsdriver" && pct < 3) return { text: text.restorePoint, problem: false, retry: false };
    const current = state.items.find(item => item.id === job.current);
    return { text: current ? fill(text.workingOne, { title: headline(current, locale), pct }) : fill(text.working, { pct }), problem: false, retry: false };
  }
  if (job.stage === "paused") return { text: text.paused, problem: false, retry: false };
  if (job.stage === "failed") return { text: errorLine(job.error, locale), problem: true, retry: !["no-previous", "nothing", "game-running", "streaming", "restart-pending", "helper-outdated"].includes(job.error ?? "") };
  if (state.checkError && !state.items.length) return { text: errorLine(state.checkError, locale), problem: true, retry: true };
  if (job.stage === "done") return { text: job.step === "rollback-graphics" ? text.rolledBack : text.done, problem: false, retry: false };
  return undefined;
}

export const isBusy = (state: WuState | undefined) => !!state && (state.job.stage === "working" || state.job.stage === "paused");

// 3.4.9 (TV: AMD's Install "just flashes"; the refusal was drawn at the top of the card, out of view): a refusal or a
// failure that belongs to one row is shown in that row, beside the button that was pressed. `pressed`: the answer to an
// Install press on one row (its id and result code); else a failed AMD job (the helper refused) belongs to AMD's row.
// `restart`: the row also offers Restart now (restart-pending). Undefined when nothing belongs to a row.
export function rowRefusal(state: WuState, pressed: { id: string; code?: string } | undefined, locale: string): { id: string; text: string; restart: boolean } | undefined {
  if (pressed && pressed.id !== "all" && state.items.some(item => item.id === pressed.id))
    return { id: pressed.id, text: errorLine(pressed.code, locale), restart: pressed.code === "restart-pending" };
  if (state.job.stage === "failed" && state.job.step === "install-amd") {
    const amd = state.items.find(item => item.source === "amd");
    if (amd) return { id: amd.id, text: errorLine(state.job.error, locale), restart: state.job.error === "restart-pending" };
  }
  return undefined;
}
