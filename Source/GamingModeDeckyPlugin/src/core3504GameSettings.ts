// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md, CORE-UI.md "3.5.4 Core game settings"). The pure
// half: the words in Core's 12 languages, the backend's answers read safely, the rows of the AMD, Lossless Scaling and
// OptiScaler groups and the value each press steps to, the OptiScaler result sentences, and the UI tour's record
// (gameSettings3504). CoreGameSettings.tsx draws the pane with Eternal's kit (Option B rows, crimson, the #4B545D focus
// plate, never Steam's blue). Pure: tests/core3504-gamesettings.test.mjs loads it alone.

export const GS_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;

export type GsWords = {
  title: string; display: string; amd: string; lossless: string; optiscaler: string;
  asItIs: string; on: string; off: string; auto: string; custom: string;
  rsr: string; afmf: string; antilag: string; boost: string; sharpening: string; sharpeningValue: string; enhancedSync: string; wfvr: string; chill: string;
  wfvr0: string; wfvr1: string; wfvr2: string; wfvr3: string; amdHint: string;
  lsUse: string; lsScaling: string; lsMode: string; lsFactor: string; lsFg: string; lsMultiplier: string; lsFlow: string; lsSharpness: string; lsCapture: string; lsHint: string;
  optiNone: string; optiInstalled: string; optiRefused: string; optiNotFound: string; optiInstall: string; optiUpdate: string; optiRestore: string; optiWorking: string;
  optiUpscaler: string; optiFsr: string; optiFg: string; optiOutput: string; optiSharpness: string; optiHint: string; optiNext: string;
  warnTitle: string; warnBody: string; installOk: string; cancel: string;
  rInstalled: string; rUpdated: string; rRestored: string; rRestoredKept: string; rCloseGame: string; rAntiCheat: string; rDownload: string; rUntrusted: string; rFailed: string; rCurrent: string;
};

const WORDS: Record<string, GsWords> = {
  en: { title: "Game settings", display: "Display & HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "As it is", on: "On", off: "Off", auto: "Automatic", custom: "Custom",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Image Sharpening", sharpeningValue: "Sharpening strength",
    enhancedSync: "Enhanced Sync", wfvr: "Wait for vertical refresh", chill: "Radeon Chill frame cap",
    wfvr0: "Always off", wfvr1: "Off unless the game asks", wfvr2: "On unless the game asks", wfvr3: "Always on",
    amdHint: "Radeon applies these to every game. Core sets them when this game starts and puts back the ones you haven't changed when it ends.",
    lsUse: "Use Lossless Scaling", lsScaling: "Scaling", lsMode: "Scale", lsFactor: "Scale factor", lsFg: "Frame generation", lsMultiplier: "Multiplier", lsFlow: "Flow scale",
    lsSharpness: "Sharpness", lsCapture: "Capture", lsHint: "Starts and stops with this game, with these settings.",
    optiNone: "Not installed", optiInstalled: "Installed", optiRefused: "Not available: this game uses anti-cheat", optiNotFound: "Install the game to use OptiScaler",
    optiInstall: "Install OptiScaler", optiUpdate: "Update to", optiRestore: "Remove and restore original files", optiWorking: "Working…",
    optiUpscaler: "Upscaler", optiFsr: "FSR version", optiFg: "Frame generation", optiOutput: "Output scaling", optiSharpness: "Sharpness",
    optiHint: "Downloaded from OptiScaler's official releases and checked before it is installed. Core keeps the game's original files.",
    optiNext: "Takes effect the next time the game starts.",
    warnTitle: "Install OptiScaler?", warnBody: "OptiScaler replaces a file in this game's folder. Online games can ban accounts for modified files. Core keeps the original files and can put them back.",
    installOk: "Install", cancel: "Cancel",
    rInstalled: "OptiScaler is installed.", rUpdated: "OptiScaler is updated.", rRestored: "The original files are back.", rRestoredKept: "Removed. Files the game changed since were left as they are.",
    rCloseGame: "Close the game first.", rAntiCheat: "Not installed: this game uses anti-cheat.", rDownload: "OptiScaler couldn't be downloaded. Try again later.",
    rUntrusted: "The download couldn't be verified, so nothing was installed.", rFailed: "That didn't work. The game's files are as they were.", rCurrent: "Already up to date." },
  it: { title: "Impostazioni di gioco", display: "Schermo e HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Com'è", on: "Attivo", off: "Disattivato", auto: "Automatico", custom: "Personalizzato",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Nitidezza immagine", sharpeningValue: "Intensità nitidezza",
    enhancedSync: "Enhanced Sync", wfvr: "Attendi aggiornamento verticale", chill: "Limite FPS Radeon Chill",
    wfvr0: "Sempre disattivato", wfvr1: "Disattivato salvo richiesta del gioco", wfvr2: "Attivo salvo richiesta del gioco", wfvr3: "Sempre attivo",
    amdHint: "Radeon le applica a tutti i giochi. Core le imposta all'avvio di questo gioco e ripristina quelle che non hai cambiato quando finisce.",
    lsUse: "Usa Lossless Scaling", lsScaling: "Scalatura", lsMode: "Scala", lsFactor: "Fattore di scala", lsFg: "Generazione frame", lsMultiplier: "Moltiplicatore", lsFlow: "Scala del flusso",
    lsSharpness: "Nitidezza", lsCapture: "Cattura", lsHint: "Parte e si ferma con questo gioco, con queste impostazioni.",
    optiNone: "Non installato", optiInstalled: "Installato", optiRefused: "Non disponibile: questo gioco usa un anti-cheat", optiNotFound: "Installa il gioco per usare OptiScaler",
    optiInstall: "Installa OptiScaler", optiUpdate: "Aggiorna a", optiRestore: "Rimuovi e ripristina i file originali", optiWorking: "Attendere…",
    optiUpscaler: "Upscaler", optiFsr: "Versione FSR", optiFg: "Generazione frame", optiOutput: "Scalatura di uscita", optiSharpness: "Nitidezza",
    optiHint: "Scaricato dalle versioni ufficiali di OptiScaler e verificato prima dell'installazione. Core conserva i file originali del gioco.",
    optiNext: "Vale dal prossimo avvio del gioco.",
    warnTitle: "Installare OptiScaler?", warnBody: "OptiScaler sostituisce un file nella cartella del gioco. I giochi online possono bannare gli account per file modificati. Core conserva i file originali e può ripristinarli.",
    installOk: "Installa", cancel: "Annulla",
    rInstalled: "OptiScaler è installato.", rUpdated: "OptiScaler è aggiornato.", rRestored: "I file originali sono tornati.", rRestoredKept: "Rimosso. I file cambiati dal gioco nel frattempo sono rimasti com'erano.",
    rCloseGame: "Chiudi prima il gioco.", rAntiCheat: "Non installato: questo gioco usa un anti-cheat.", rDownload: "Impossibile scaricare OptiScaler. Riprova più tardi.",
    rUntrusted: "Il download non è stato verificato, quindi non è stato installato nulla.", rFailed: "Non ha funzionato. I file del gioco sono com'erano.", rCurrent: "Già aggiornato." },
  es: { title: "Ajustes del juego", display: "Pantalla y HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Como está", on: "Activado", off: "Desactivado", auto: "Automático", custom: "Personalizado",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Nitidez de imagen", sharpeningValue: "Intensidad de nitidez",
    enhancedSync: "Enhanced Sync", wfvr: "Esperar a la actualización vertical", chill: "Límite de FPS de Radeon Chill",
    wfvr0: "Siempre desactivado", wfvr1: "Desactivado salvo que el juego lo pida", wfvr2: "Activado salvo que el juego lo pida", wfvr3: "Siempre activado",
    amdHint: "Radeon los aplica a todos los juegos. Core los ajusta al iniciar este juego y restaura los que no hayas cambiado al cerrarlo.",
    lsUse: "Usar Lossless Scaling", lsScaling: "Escalado", lsMode: "Escala", lsFactor: "Factor de escala", lsFg: "Generación de fotogramas", lsMultiplier: "Multiplicador", lsFlow: "Escala de flujo",
    lsSharpness: "Nitidez", lsCapture: "Captura", lsHint: "Se inicia y se detiene con este juego, con estos ajustes.",
    optiNone: "No instalado", optiInstalled: "Instalado", optiRefused: "No disponible: este juego usa antitrampas", optiNotFound: "Instala el juego para usar OptiScaler",
    optiInstall: "Instalar OptiScaler", optiUpdate: "Actualizar a", optiRestore: "Quitar y restaurar los archivos originales", optiWorking: "Un momento…",
    optiUpscaler: "Reescalador", optiFsr: "Versión de FSR", optiFg: "Generación de fotogramas", optiOutput: "Escalado de salida", optiSharpness: "Nitidez",
    optiHint: "Se descarga de las versiones oficiales de OptiScaler y se comprueba antes de instalarlo. Core guarda los archivos originales del juego.",
    optiNext: "Se aplica la próxima vez que se inicie el juego.",
    warnTitle: "¿Instalar OptiScaler?", warnBody: "OptiScaler sustituye un archivo en la carpeta de este juego. Los juegos en línea pueden banear cuentas por archivos modificados. Core guarda los archivos originales y puede restaurarlos.",
    installOk: "Instalar", cancel: "Cancelar",
    rInstalled: "OptiScaler está instalado.", rUpdated: "OptiScaler está actualizado.", rRestored: "Los archivos originales han vuelto.", rRestoredKept: "Quitado. Los archivos que el juego cambió desde entonces se dejaron como están.",
    rCloseGame: "Cierra primero el juego.", rAntiCheat: "No instalado: este juego usa antitrampas.", rDownload: "No se pudo descargar OptiScaler. Inténtalo más tarde.",
    rUntrusted: "No se pudo verificar la descarga, así que no se instaló nada.", rFailed: "No funcionó. Los archivos del juego están como estaban.", rCurrent: "Ya está actualizado." },
  fr: { title: "Réglages du jeu", display: "Affichage et HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Tel quel", on: "Activé", off: "Désactivé", auto: "Automatique", custom: "Personnalisé",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Netteté de l'image", sharpeningValue: "Intensité de la netteté",
    enhancedSync: "Enhanced Sync", wfvr: "Attendre le rafraîchissement vertical", chill: "Limite d'IPS Radeon Chill",
    wfvr0: "Toujours désactivé", wfvr1: "Désactivé sauf si le jeu le demande", wfvr2: "Activé sauf si le jeu le demande", wfvr3: "Toujours activé",
    amdHint: "Radeon les applique à tous les jeux. Core les règle au lancement de ce jeu et rétablit ceux que tu n'as pas changés à sa fermeture.",
    lsUse: "Utiliser Lossless Scaling", lsScaling: "Mise à l'échelle", lsMode: "Échelle", lsFactor: "Facteur d'échelle", lsFg: "Génération d'images", lsMultiplier: "Multiplicateur", lsFlow: "Échelle du flux",
    lsSharpness: "Netteté", lsCapture: "Capture", lsHint: "Démarre et s'arrête avec ce jeu, avec ces réglages.",
    optiNone: "Non installé", optiInstalled: "Installé", optiRefused: "Indisponible : ce jeu utilise un anti-triche", optiNotFound: "Installe le jeu pour utiliser OptiScaler",
    optiInstall: "Installer OptiScaler", optiUpdate: "Mettre à jour vers", optiRestore: "Retirer et rétablir les fichiers d'origine", optiWorking: "Un instant…",
    optiUpscaler: "Upscaler", optiFsr: "Version de FSR", optiFg: "Génération d'images", optiOutput: "Mise à l'échelle de sortie", optiSharpness: "Netteté",
    optiHint: "Téléchargé depuis les versions officielles d'OptiScaler et vérifié avant l'installation. Core garde les fichiers d'origine du jeu.",
    optiNext: "Prend effet au prochain lancement du jeu.",
    warnTitle: "Installer OptiScaler ?", warnBody: "OptiScaler remplace un fichier dans le dossier de ce jeu. Les jeux en ligne peuvent bannir des comptes pour des fichiers modifiés. Core garde les fichiers d'origine et peut les remettre.",
    installOk: "Installer", cancel: "Annuler",
    rInstalled: "OptiScaler est installé.", rUpdated: "OptiScaler est à jour.", rRestored: "Les fichiers d'origine sont revenus.", rRestoredKept: "Retiré. Les fichiers modifiés depuis par le jeu sont restés tels quels.",
    rCloseGame: "Ferme d'abord le jeu.", rAntiCheat: "Non installé : ce jeu utilise un anti-triche.", rDownload: "OptiScaler n'a pas pu être téléchargé. Réessaie plus tard.",
    rUntrusted: "Le téléchargement n'a pas pu être vérifié, rien n'a été installé.", rFailed: "Ça n'a pas marché. Les fichiers du jeu sont comme avant.", rCurrent: "Déjà à jour." },
  de: { title: "Spieleinstellungen", display: "Anzeige und HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Wie es ist", on: "An", off: "Aus", auto: "Automatisch", custom: "Benutzerdefiniert",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Bildschärfe", sharpeningValue: "Schärfestärke",
    enhancedSync: "Enhanced Sync", wfvr: "Auf vertikale Aktualisierung warten", chill: "Radeon-Chill-FPS-Limit",
    wfvr0: "Immer aus", wfvr1: "Aus, außer das Spiel verlangt es", wfvr2: "An, außer das Spiel verlangt es", wfvr3: "Immer an",
    amdHint: "Radeon wendet diese auf alle Spiele an. Core setzt sie beim Start dieses Spiels und setzt beim Beenden die zurück, die du nicht geändert hast.",
    lsUse: "Lossless Scaling verwenden", lsScaling: "Skalierung", lsMode: "Maßstab", lsFactor: "Skalierungsfaktor", lsFg: "Bildgenerierung", lsMultiplier: "Multiplikator", lsFlow: "Flussskalierung",
    lsSharpness: "Schärfe", lsCapture: "Aufnahme", lsHint: "Startet und stoppt mit diesem Spiel, mit diesen Einstellungen.",
    optiNone: "Nicht installiert", optiInstalled: "Installiert", optiRefused: "Nicht verfügbar: Dieses Spiel nutzt einen Anti-Cheat", optiNotFound: "Installiere das Spiel, um OptiScaler zu nutzen",
    optiInstall: "OptiScaler installieren", optiUpdate: "Aktualisieren auf", optiRestore: "Entfernen und Originaldateien wiederherstellen", optiWorking: "Einen Moment…",
    optiUpscaler: "Upscaler", optiFsr: "FSR-Version", optiFg: "Bildgenerierung", optiOutput: "Ausgabeskalierung", optiSharpness: "Schärfe",
    optiHint: "Aus den offiziellen Versionen von OptiScaler geladen und vor der Installation geprüft. Core behält die Originaldateien des Spiels.",
    optiNext: "Gilt ab dem nächsten Spielstart.",
    warnTitle: "OptiScaler installieren?", warnBody: "OptiScaler ersetzt eine Datei im Ordner dieses Spiels. Onlinespiele können Konten wegen veränderter Dateien sperren. Core behält die Originaldateien und kann sie zurücklegen.",
    installOk: "Installieren", cancel: "Abbrechen",
    rInstalled: "OptiScaler ist installiert.", rUpdated: "OptiScaler ist aktualisiert.", rRestored: "Die Originaldateien sind zurück.", rRestoredKept: "Entfernt. Dateien, die das Spiel seitdem geändert hat, blieben, wie sie sind.",
    rCloseGame: "Beende zuerst das Spiel.", rAntiCheat: "Nicht installiert: Dieses Spiel nutzt einen Anti-Cheat.", rDownload: "OptiScaler konnte nicht geladen werden. Versuche es später.",
    rUntrusted: "Der Download konnte nicht geprüft werden, daher wurde nichts installiert.", rFailed: "Das hat nicht geklappt. Die Dateien des Spiels sind wie vorher.", rCurrent: "Bereits aktuell." },
  pt: { title: "Definições do jogo", display: "Ecrã e HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Como está", on: "Ligado", off: "Desligado", auto: "Automático", custom: "Personalizado",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Nitidez da imagem", sharpeningValue: "Intensidade da nitidez",
    enhancedSync: "Enhanced Sync", wfvr: "Esperar pela atualização vertical", chill: "Limite de FPS do Radeon Chill",
    wfvr0: "Sempre desligado", wfvr1: "Desligado salvo se o jogo pedir", wfvr2: "Ligado salvo se o jogo pedir", wfvr3: "Sempre ligado",
    amdHint: "O Radeon aplica-as a todos os jogos. O Core define-as quando este jogo inicia e repõe as que não mudaste quando termina.",
    lsUse: "Usar Lossless Scaling", lsScaling: "Escala", lsMode: "Modo de escala", lsFactor: "Fator de escala", lsFg: "Geração de fotogramas", lsMultiplier: "Multiplicador", lsFlow: "Escala de fluxo",
    lsSharpness: "Nitidez", lsCapture: "Captura", lsHint: "Inicia e para com este jogo, com estas definições.",
    optiNone: "Não instalado", optiInstalled: "Instalado", optiRefused: "Indisponível: este jogo usa antibatota", optiNotFound: "Instala o jogo para usar o OptiScaler",
    optiInstall: "Instalar OptiScaler", optiUpdate: "Atualizar para", optiRestore: "Remover e repor os ficheiros originais", optiWorking: "Um momento…",
    optiUpscaler: "Upscaler", optiFsr: "Versão do FSR", optiFg: "Geração de fotogramas", optiOutput: "Escala de saída", optiSharpness: "Nitidez",
    optiHint: "Transferido das versões oficiais do OptiScaler e verificado antes de ser instalado. O Core guarda os ficheiros originais do jogo.",
    optiNext: "Aplica-se da próxima vez que o jogo iniciar.",
    warnTitle: "Instalar o OptiScaler?", warnBody: "O OptiScaler substitui um ficheiro na pasta deste jogo. Jogos online podem banir contas por ficheiros modificados. O Core guarda os ficheiros originais e pode repô-los.",
    installOk: "Instalar", cancel: "Cancelar",
    rInstalled: "O OptiScaler está instalado.", rUpdated: "O OptiScaler está atualizado.", rRestored: "Os ficheiros originais voltaram.", rRestoredKept: "Removido. Os ficheiros que o jogo mudou entretanto ficaram como estão.",
    rCloseGame: "Fecha primeiro o jogo.", rAntiCheat: "Não instalado: este jogo usa antibatota.", rDownload: "Não foi possível transferir o OptiScaler. Tenta mais tarde.",
    rUntrusted: "Não foi possível verificar a transferência, por isso nada foi instalado.", rFailed: "Não resultou. Os ficheiros do jogo estão como estavam.", rCurrent: "Já está atualizado." },
  uk: { title: "Налаштування гри", display: "Дисплей і HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Як є", on: "Увімкнено", off: "Вимкнено", auto: "Автоматично", custom: "Власне",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Різкість зображення", sharpeningValue: "Сила різкості",
    enhancedSync: "Enhanced Sync", wfvr: "Очікувати вертикальне оновлення", chill: "Обмеження FPS Radeon Chill",
    wfvr0: "Завжди вимкнено", wfvr1: "Вимкнено, якщо гра не просить", wfvr2: "Увімкнено, якщо гра не просить", wfvr3: "Завжди увімкнено",
    amdHint: "Radeon застосовує їх до всіх ігор. Core вмикає їх під час запуску цієї гри й повертає ті, які ви не змінювали, після виходу.",
    lsUse: "Використовувати Lossless Scaling", lsScaling: "Масштабування", lsMode: "Масштаб", lsFactor: "Коефіцієнт масштабу", lsFg: "Генерація кадрів", lsMultiplier: "Множник", lsFlow: "Масштаб потоку",
    lsSharpness: "Різкість", lsCapture: "Захоплення", lsHint: "Запускається й зупиняється разом із цією грою, з цими налаштуваннями.",
    optiNone: "Не встановлено", optiInstalled: "Встановлено", optiRefused: "Недоступно: ця гра використовує античит", optiNotFound: "Встановіть гру, щоб використовувати OptiScaler",
    optiInstall: "Встановити OptiScaler", optiUpdate: "Оновити до", optiRestore: "Видалити й повернути оригінальні файли", optiWorking: "Зачекайте…",
    optiUpscaler: "Апскейлер", optiFsr: "Версія FSR", optiFg: "Генерація кадрів", optiOutput: "Масштабування виводу", optiSharpness: "Різкість",
    optiHint: "Завантажується з офіційних випусків OptiScaler і перевіряється перед встановленням. Core зберігає оригінальні файли гри.",
    optiNext: "Діятиме з наступного запуску гри.",
    warnTitle: "Встановити OptiScaler?", warnBody: "OptiScaler замінює файл у теці цієї гри. Онлайн-ігри можуть блокувати акаунти за змінені файли. Core зберігає оригінальні файли й може їх повернути.",
    installOk: "Встановити", cancel: "Скасувати",
    rInstalled: "OptiScaler встановлено.", rUpdated: "OptiScaler оновлено.", rRestored: "Оригінальні файли повернуто.", rRestoredKept: "Видалено. Файли, які гра відтоді змінила, залишено як є.",
    rCloseGame: "Спершу закрийте гру.", rAntiCheat: "Не встановлено: ця гра використовує античит.", rDownload: "Не вдалося завантажити OptiScaler. Спробуйте пізніше.",
    rUntrusted: "Завантаження не вдалося перевірити, тож нічого не встановлено.", rFailed: "Не вдалося. Файли гри такі, як були.", rCurrent: "Уже оновлено." },
  ru: { title: "Настройки игры", display: "Дисплей и HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "Как есть", on: "Вкл.", off: "Выкл.", auto: "Автоматически", custom: "Своё",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "Резкость изображения", sharpeningValue: "Сила резкости",
    enhancedSync: "Enhanced Sync", wfvr: "Ждать вертикального обновления", chill: "Ограничение FPS Radeon Chill",
    wfvr0: "Всегда выкл.", wfvr1: "Выкл., если игра не просит", wfvr2: "Вкл., если игра не просит", wfvr3: "Всегда вкл.",
    amdHint: "Radeon применяет их ко всем играм. Core включает их при запуске этой игры и возвращает те, что вы не меняли, после выхода.",
    lsUse: "Использовать Lossless Scaling", lsScaling: "Масштабирование", lsMode: "Масштаб", lsFactor: "Коэффициент масштаба", lsFg: "Генерация кадров", lsMultiplier: "Множитель", lsFlow: "Масштаб потока",
    lsSharpness: "Резкость", lsCapture: "Захват", lsHint: "Запускается и останавливается вместе с этой игрой, с этими настройками.",
    optiNone: "Не установлен", optiInstalled: "Установлен", optiRefused: "Недоступно: в этой игре античит", optiNotFound: "Установите игру, чтобы использовать OptiScaler",
    optiInstall: "Установить OptiScaler", optiUpdate: "Обновить до", optiRestore: "Удалить и вернуть исходные файлы", optiWorking: "Подождите…",
    optiUpscaler: "Апскейлер", optiFsr: "Версия FSR", optiFg: "Генерация кадров", optiOutput: "Масштабирование вывода", optiSharpness: "Резкость",
    optiHint: "Загружается из официальных выпусков OptiScaler и проверяется перед установкой. Core сохраняет исходные файлы игры.",
    optiNext: "Подействует при следующем запуске игры.",
    warnTitle: "Установить OptiScaler?", warnBody: "OptiScaler заменяет файл в папке этой игры. Онлайн-игры могут блокировать аккаунты за изменённые файлы. Core сохраняет исходные файлы и может их вернуть.",
    installOk: "Установить", cancel: "Отмена",
    rInstalled: "OptiScaler установлен.", rUpdated: "OptiScaler обновлён.", rRestored: "Исходные файлы возвращены.", rRestoredKept: "Удалено. Файлы, которые игра с тех пор изменила, оставлены как есть.",
    rCloseGame: "Сначала закройте игру.", rAntiCheat: "Не установлено: в этой игре античит.", rDownload: "Не удалось загрузить OptiScaler. Попробуйте позже.",
    rUntrusted: "Загрузку не удалось проверить, поэтому ничего не установлено.", rFailed: "Не получилось. Файлы игры остались прежними.", rCurrent: "Уже обновлено." },
  zh: { title: "游戏设置", display: "显示与 HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "保持原样", on: "开", off: "关", auto: "自动", custom: "自定义",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "图像锐化", sharpeningValue: "锐化强度",
    enhancedSync: "Enhanced Sync", wfvr: "等待垂直刷新", chill: "Radeon Chill 帧率上限",
    wfvr0: "始终关闭", wfvr1: "关闭，除非游戏要求", wfvr2: "开启，除非游戏要求", wfvr3: "始终开启",
    amdHint: "Radeon 会将这些设置用于所有游戏。Core 在此游戏启动时设置它们，并在结束时恢复你未更改的项目。",
    lsUse: "使用 Lossless Scaling", lsScaling: "缩放", lsMode: "比例", lsFactor: "缩放倍数", lsFg: "帧生成", lsMultiplier: "倍数", lsFlow: "流量比例",
    lsSharpness: "锐度", lsCapture: "捕获", lsHint: "随此游戏启动和停止，使用这些设置。",
    optiNone: "未安装", optiInstalled: "已安装", optiRefused: "不可用：此游戏使用反作弊", optiNotFound: "安装游戏后才能使用 OptiScaler",
    optiInstall: "安装 OptiScaler", optiUpdate: "更新到", optiRestore: "移除并恢复原始文件", optiWorking: "请稍候…",
    optiUpscaler: "超分辨率", optiFsr: "FSR 版本", optiFg: "帧生成", optiOutput: "输出缩放", optiSharpness: "锐度",
    optiHint: "从 OptiScaler 的官方版本下载，并在安装前进行校验。Core 会保留游戏的原始文件。",
    optiNext: "下次启动游戏时生效。",
    warnTitle: "安装 OptiScaler？", warnBody: "OptiScaler 会替换此游戏文件夹中的一个文件。在线游戏可能会因文件被修改而封禁账号。Core 会保留原始文件，并可将其恢复。",
    installOk: "安装", cancel: "取消",
    rInstalled: "OptiScaler 已安装。", rUpdated: "OptiScaler 已更新。", rRestored: "原始文件已恢复。", rRestoredKept: "已移除。游戏之后更改过的文件保持不变。",
    rCloseGame: "请先关闭游戏。", rAntiCheat: "未安装：此游戏使用反作弊。", rDownload: "无法下载 OptiScaler，请稍后再试。",
    rUntrusted: "无法校验下载内容，因此未安装任何东西。", rFailed: "未成功。游戏文件保持原样。", rCurrent: "已是最新。" },
  ja: { title: "ゲーム設定", display: "ディスプレイと HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "そのまま", on: "オン", off: "オフ", auto: "自動", custom: "カスタム",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "画像シャープニング", sharpeningValue: "シャープニングの強さ",
    enhancedSync: "Enhanced Sync", wfvr: "垂直リフレッシュを待つ", chill: "Radeon Chill のフレーム上限",
    wfvr0: "常にオフ", wfvr1: "ゲームの指定がなければオフ", wfvr2: "ゲームの指定がなければオン", wfvr3: "常にオン",
    amdHint: "Radeon はこれらをすべてのゲームに適用します。Core はこのゲームの開始時に設定し、終了時に変更していない項目を元に戻します。",
    lsUse: "Lossless Scaling を使う", lsScaling: "スケーリング", lsMode: "倍率", lsFactor: "スケール倍率", lsFg: "フレーム生成", lsMultiplier: "倍数", lsFlow: "フロースケール",
    lsSharpness: "シャープネス", lsCapture: "キャプチャ", lsHint: "このゲームと一緒に、この設定で開始・停止します。",
    optiNone: "未インストール", optiInstalled: "インストール済み", optiRefused: "利用不可: このゲームはアンチチートを使用しています", optiNotFound: "OptiScaler を使うにはゲームをインストールしてください",
    optiInstall: "OptiScaler をインストール", optiUpdate: "更新:", optiRestore: "削除して元のファイルに戻す", optiWorking: "処理中…",
    optiUpscaler: "アップスケーラー", optiFsr: "FSR のバージョン", optiFg: "フレーム生成", optiOutput: "出力スケーリング", optiSharpness: "シャープネス",
    optiHint: "OptiScaler の公式リリースからダウンロードし、インストール前に確認します。Core はゲームの元のファイルを保管します。",
    optiNext: "次にゲームを起動したときに反映されます。",
    warnTitle: "OptiScaler をインストールしますか？", warnBody: "OptiScaler はこのゲームのフォルダー内のファイルを置き換えます。オンラインゲームでは改変されたファイルでアカウントが停止されることがあります。Core は元のファイルを保管し、戻すことができます。",
    installOk: "インストール", cancel: "キャンセル",
    rInstalled: "OptiScaler をインストールしました。", rUpdated: "OptiScaler を更新しました。", rRestored: "元のファイルに戻しました。", rRestoredKept: "削除しました。その後ゲームが変更したファイルはそのままです。",
    rCloseGame: "先にゲームを終了してください。", rAntiCheat: "インストールしていません: このゲームはアンチチートを使用しています。", rDownload: "OptiScaler をダウンロードできませんでした。後でもう一度お試しください。",
    rUntrusted: "ダウンロードを確認できなかったため、何もインストールしていません。", rFailed: "うまくいきませんでした。ゲームのファイルは元のままです。", rCurrent: "最新です。" },
  ko: { title: "게임 설정", display: "디스플레이 및 HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "그대로", on: "켜기", off: "끄기", auto: "자동", custom: "사용자 지정",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "이미지 선명화", sharpeningValue: "선명화 강도",
    enhancedSync: "Enhanced Sync", wfvr: "수직 새로 고침 대기", chill: "Radeon Chill 프레임 제한",
    wfvr0: "항상 끄기", wfvr1: "게임이 요청하지 않으면 끄기", wfvr2: "게임이 요청하지 않으면 켜기", wfvr3: "항상 켜기",
    amdHint: "Radeon은 이 설정을 모든 게임에 적용합니다. Core는 이 게임이 시작될 때 설정하고, 끝나면 바꾸지 않은 항목을 되돌립니다.",
    lsUse: "Lossless Scaling 사용", lsScaling: "스케일링", lsMode: "배율", lsFactor: "스케일 배율", lsFg: "프레임 생성", lsMultiplier: "배수", lsFlow: "흐름 배율",
    lsSharpness: "선명도", lsCapture: "캡처", lsHint: "이 게임과 함께 이 설정으로 시작하고 멈춥니다.",
    optiNone: "설치되지 않음", optiInstalled: "설치됨", optiRefused: "사용할 수 없음: 이 게임은 안티 치트를 사용합니다", optiNotFound: "OptiScaler를 쓰려면 게임을 설치하세요",
    optiInstall: "OptiScaler 설치", optiUpdate: "업데이트:", optiRestore: "제거하고 원래 파일 복원", optiWorking: "잠시만요…",
    optiUpscaler: "업스케일러", optiFsr: "FSR 버전", optiFg: "프레임 생성", optiOutput: "출력 스케일링", optiSharpness: "선명도",
    optiHint: "OptiScaler 공식 릴리스에서 내려받고 설치 전에 확인합니다. Core는 게임의 원래 파일을 보관합니다.",
    optiNext: "다음에 게임을 시작할 때 적용됩니다.",
    warnTitle: "OptiScaler를 설치할까요?", warnBody: "OptiScaler는 이 게임 폴더의 파일을 바꿉니다. 온라인 게임은 수정된 파일 때문에 계정을 정지할 수 있습니다. Core는 원래 파일을 보관하며 되돌릴 수 있습니다.",
    installOk: "설치", cancel: "취소",
    rInstalled: "OptiScaler가 설치되었습니다.", rUpdated: "OptiScaler가 업데이트되었습니다.", rRestored: "원래 파일이 복원되었습니다.", rRestoredKept: "제거했습니다. 이후 게임이 바꾼 파일은 그대로 두었습니다.",
    rCloseGame: "먼저 게임을 종료하세요.", rAntiCheat: "설치하지 않음: 이 게임은 안티 치트를 사용합니다.", rDownload: "OptiScaler를 내려받지 못했습니다. 나중에 다시 시도하세요.",
    rUntrusted: "다운로드를 확인할 수 없어 아무것도 설치하지 않았습니다.", rFailed: "실패했습니다. 게임 파일은 그대로입니다.", rCurrent: "이미 최신입니다." },
  hi: { title: "गेम सेटिंग्स", display: "डिस्प्ले और HDR", amd: "AMD Radeon", lossless: "Lossless Scaling", optiscaler: "OptiScaler",
    asItIs: "जैसा है", on: "चालू", off: "बंद", auto: "स्वचालित", custom: "कस्टम",
    rsr: "Radeon Super Resolution", afmf: "Fluid Motion Frames", antilag: "Anti-Lag", boost: "Radeon Boost", sharpening: "इमेज शार्पनिंग", sharpeningValue: "शार्पनिंग की तीव्रता",
    enhancedSync: "Enhanced Sync", wfvr: "वर्टिकल रिफ़्रेश की प्रतीक्षा", chill: "Radeon Chill फ़्रेम सीमा",
    wfvr0: "हमेशा बंद", wfvr1: "बंद, जब तक गेम न माँगे", wfvr2: "चालू, जब तक गेम न माँगे", wfvr3: "हमेशा चालू",
    amdHint: "Radeon इन्हें हर गेम पर लागू करता है। Core इस गेम के शुरू होने पर इन्हें सेट करता है और खत्म होने पर वे वापस करता है जिन्हें आपने नहीं बदला।",
    lsUse: "Lossless Scaling इस्तेमाल करें", lsScaling: "स्केलिंग", lsMode: "स्केल", lsFactor: "स्केल गुणक", lsFg: "फ़्रेम जनरेशन", lsMultiplier: "गुणक", lsFlow: "फ़्लो स्केल",
    lsSharpness: "शार्पनेस", lsCapture: "कैप्चर", lsHint: "इन सेटिंग्स के साथ इस गेम के साथ शुरू और बंद होता है।",
    optiNone: "इंस्टॉल नहीं", optiInstalled: "इंस्टॉल है", optiRefused: "उपलब्ध नहीं: यह गेम एंटी-चीट इस्तेमाल करता है", optiNotFound: "OptiScaler के लिए गेम इंस्टॉल करें",
    optiInstall: "OptiScaler इंस्टॉल करें", optiUpdate: "अपडेट करें:", optiRestore: "हटाएँ और मूल फ़ाइलें वापस लाएँ", optiWorking: "रुकिए…",
    optiUpscaler: "अपस्केलर", optiFsr: "FSR संस्करण", optiFg: "फ़्रेम जनरेशन", optiOutput: "आउटपुट स्केलिंग", optiSharpness: "शार्पनेस",
    optiHint: "OptiScaler की आधिकारिक रिलीज़ से डाउनलोड और इंस्टॉल से पहले जाँचा जाता है। Core गेम की मूल फ़ाइलें रखता है।",
    optiNext: "अगली बार गेम शुरू होने पर लागू होगा।",
    warnTitle: "OptiScaler इंस्टॉल करें?", warnBody: "OptiScaler इस गेम के फ़ोल्डर में एक फ़ाइल बदलता है। ऑनलाइन गेम बदली हुई फ़ाइलों के लिए खाते बैन कर सकते हैं। Core मूल फ़ाइलें रखता है और उन्हें वापस ला सकता है।",
    installOk: "इंस्टॉल करें", cancel: "रद्द करें",
    rInstalled: "OptiScaler इंस्टॉल हो गया।", rUpdated: "OptiScaler अपडेट हो गया।", rRestored: "मूल फ़ाइलें वापस आ गईं।", rRestoredKept: "हटा दिया। जिन फ़ाइलों को गेम ने बाद में बदला, वे जैसी थीं वैसी छोड़ दी गईं।",
    rCloseGame: "पहले गेम बंद करें।", rAntiCheat: "इंस्टॉल नहीं किया: यह गेम एंटी-चीट इस्तेमाल करता है।", rDownload: "OptiScaler डाउनलोड नहीं हो सका। बाद में फिर कोशिश करें।",
    rUntrusted: "डाउनलोड जाँचा नहीं जा सका, इसलिए कुछ इंस्टॉल नहीं हुआ।", rFailed: "यह काम नहीं किया। गेम की फ़ाइलें पहले जैसी हैं।", rCurrent: "पहले से नया है।" },
};

export function gsCopy(locale: unknown): GsWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// Product and technique names are the same in every language.
export const LS_VALUE_NAMES: Record<string, string> = {
  Off: "", LS1: "LS1", FSR: "AMD FSR", NIS: "NVIDIA NIS", SGSR: "Snapdragon GSR", Integer: "Integer", NearestNeighbor: "Nearest neighbour",
  LSFG1: "LSFG 1", LSFG2: "LSFG 2", LSFG3: "LSFG 3", X2: "×2", X3: "×3", X4: "×4", DXGI: "DXGI", WGC: "WGC", GDI: "GDI", Auto: "", Custom: "",
};
export const OPTI_VALUE_NAMES: Record<string, string> = { fsr: "FSR", xess: "XeSS", fsr4: "FSR 4", fsr31: "FSR 3.1", optifg: "OptiFG" };

const int = (value: unknown, low: number, high: number) => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high ? value : null;
const plain = (value: unknown, max = 80) => typeof value === "string"
  ? Array.from(value).filter(character => character >= " " && character !== "\u007f").join("").trim().slice(0, max) : "";

// ---- AMD (main.py core_game_settings_amd) ----
export const AMD_ROW_IDS = ["rsr", "afmf", "antilag", "boost", "sharpening", "sharpening_value", "enhanced_sync", "wfvr"] as const;
export type AmdRowId = typeof AMD_ROW_IDS[number];
export type AmdRow = { id: AmdRowId; kind: "tri" | "level"; choice: boolean | number | null; now: boolean | number | null; values: number[] };
export type AmdState = { available: boolean; rows: AmdRow[]; legacy: boolean };
export function parseAmd(answer: unknown): AmdState | null {
  try {
    const amd = (answer as any)?.amd;
    if (!amd || typeof amd !== "object") return null;
    const rows: AmdRow[] = (Array.isArray(amd.rows) ? amd.rows : []).slice(0, 12)
      .filter((row: any) => (AMD_ROW_IDS as readonly string[]).includes(row?.id) && (row.kind === "tri" || row.kind === "level"))
      .map((row: any) => ({
        id: row.id as AmdRowId, kind: row.kind,
        choice: typeof row.choice === "boolean" ? row.choice : int(row.choice, 0, 100),
        now: typeof row.now === "boolean" ? row.now : int(row.now, 0, 100),
        values: (Array.isArray(row.values) ? row.values : []).filter((value: unknown) => int(value, 0, 100) !== null).slice(0, 8),
      }));
    return { available: amd.available === true, rows: amd.available === true ? rows : [], legacy: amd.legacy === true };
  } catch { return null; }
}
// A tri row steps As it is -> On -> Off -> As it is; a level row through its values, then back to As it is. The strength
// row shows only while sharpening is chosen on.
export function amdNext(row: AmdRow): boolean | number | null {
  if (row.kind === "tri") return row.choice === null ? true : row.choice === true ? false : null;
  const at = row.choice === null ? -1 : row.values.indexOf(row.choice as number);
  return at + 1 < row.values.length ? row.values[at + 1] : null;
}
export function amdVisible(state: AmdState | null): AmdRow[] {
  if (!state?.available) return [];
  const sharpenOn = state.rows.find(row => row.id === "sharpening")?.choice === true;
  return state.rows.filter(row => row.id !== "sharpening_value" || sharpenOn);
}
export function amdLabel(id: AmdRowId, words: GsWords): string {
  return ({ rsr: words.rsr, afmf: words.afmf, antilag: words.antilag, boost: words.boost, sharpening: words.sharpening, sharpening_value: words.sharpeningValue,
    enhanced_sync: words.enhancedSync, wfvr: words.wfvr } as Record<AmdRowId, string>)[id];
}
export function amdValue(row: AmdRow, words: GsWords): string {
  if (row.choice === null) return words.asItIs;
  if (row.kind === "tri") return row.choice ? words.on : words.off;
  if (row.id === "wfvr") return [words.wfvr0, words.wfvr1, words.wfvr2, words.wfvr3][row.choice as number] ?? words.asItIs;
  return `${row.choice}%`;
}

// ---- Lossless Scaling (main.py core_game_settings_ls) ----
export const LS_ROW_IDS = ["scaling_type", "scaling_mode", "scale_factor", "frame_generation", "lsfg2_mode", "lsfg3_multiplier", "lsfg_flow_scale", "sharpness", "capture_api"] as const;
export type LsRowId = typeof LS_ROW_IDS[number];
export type LsRow = { id: LsRowId; value: string | number | null; values: Array<string | number> };
export type LsState = { found: boolean; on: boolean; rows: LsRow[] };
export function parseLs(answer: unknown): LsState | null {
  try {
    const ls = (answer as any)?.lossless;
    if (!ls || typeof ls !== "object") return null;
    const rows: LsRow[] = (Array.isArray(ls.rows) ? ls.rows : []).slice(0, 12)
      .filter((row: any) => (LS_ROW_IDS as readonly string[]).includes(row?.id))
      .map((row: any) => ({ id: row.id as LsRowId, value: typeof row.value === "string" || typeof row.value === "number" ? row.value : null,
        values: (Array.isArray(row.values) ? row.values : []).filter((value: unknown) => typeof value === "string" || typeof value === "number").slice(0, 12) }));
    return { found: ls.found === true, on: ls.on === true, rows: ls.found === true ? rows : [] };
  } catch { return null; }
}
export function lsNext(row: LsRow): string | number {
  const at = row.values.findIndex(value => value === row.value || (typeof value === "number" && Number(row.value) === value));
  return row.values[(at + 1) % row.values.length];
}
export function lsLabel(id: LsRowId, words: GsWords): string {
  return ({ scaling_type: words.lsScaling, scaling_mode: words.lsMode, scale_factor: words.lsFactor, frame_generation: words.lsFg, lsfg2_mode: words.lsMultiplier,
    lsfg3_multiplier: words.lsMultiplier, lsfg_flow_scale: words.lsFlow, sharpness: words.lsSharpness, capture_api: words.lsCapture } as Record<LsRowId, string>)[id];
}
export function lsValue(row: LsRow, words: GsWords): string {
  const value = row.value;
  if (value === null) return words.asItIs;
  if (value === "Off") return words.off;
  if (value === "Auto") return words.auto;
  if (value === "Custom") return words.custom;
  if (row.id === "lsfg3_multiplier") return `×${value}`;
  if (row.id === "scale_factor") return `${Number(value).toFixed(2).replace(/0$/, "")}×`;
  if (row.id === "lsfg_flow_scale") return `${value}%`;
  if (row.id === "sharpness") return String(value);
  return LS_VALUE_NAMES[String(value)] || String(value);
}

// ---- OptiScaler (the agent's /core/game/optiscaler through main.py core_optiscaler) ----
export const OPTI_OPTION_IDS = ["dx12", "dx11", "vulkan", "fsr", "fg", "output", "sharpness"] as const;
export type OptiOptionId = typeof OPTI_OPTION_IDS[number];
export type OptiState = {
  appId: number; state: "none" | "installed" | "refused" | "not-found"; running: boolean; busy: boolean;
  antiCheat: boolean; version: string | null; latest: string | null; update: boolean;
  options: Partial<Record<OptiOptionId, string>>; choices: Partial<Record<OptiOptionId, string[]>>; last: string | null;
};
const OPTI_STATES = ["none", "installed", "refused", "not-found"] as const;
export function parseOpti(answer: unknown): OptiState | null {
  try {
    const view = (answer as any)?.view ?? answer;
    const appId = int(view?.appId, 1, 0xFFFFFFFF);
    if (!view || appId === null || !(OPTI_STATES as readonly string[]).includes(view.state)) return null;
    const options: Partial<Record<OptiOptionId, string>> = {}, choices: Partial<Record<OptiOptionId, string[]>> = {};
    for (const id of OPTI_OPTION_IDS) {
      const value = view.options?.[id];
      if (typeof value === "string" && value.length <= 16) options[id] = value;
      const list = view.choices?.[id];
      if (Array.isArray(list)) choices[id] = list.filter((item: unknown) => typeof item === "string" && item.length <= 16).slice(0, 10);
    }
    const version = plain(view.installed?.version, 24) || null;
    return {
      appId, state: view.state, running: view.running === true, busy: view.busy === true, antiCheat: view.antiCheat?.protected === true,
      version, latest: plain(view.latest, 24) || null, update: view.update === true, options, choices, last: plain(view.lastResult, 60) || null,
    };
  } catch { return null; }
}
export function optiNext(state: OptiState, id: OptiOptionId): string | null {
  const list = state.choices[id] ?? [];
  if (!list.length) return null;
  const at = list.indexOf(state.options[id] ?? "");
  return list[(at + 1) % list.length];
}
export function optiLabel(id: OptiOptionId, words: GsWords): string {
  return ({ dx12: `${words.optiUpscaler} · DirectX 12`, dx11: `${words.optiUpscaler} · DirectX 11`, vulkan: `${words.optiUpscaler} · Vulkan`, fsr: words.optiFsr,
    fg: words.optiFg, output: words.optiOutput, sharpness: words.optiSharpness } as Record<OptiOptionId, string>)[id];
}
export function optiValue(state: OptiState, id: OptiOptionId, words: GsWords): string {
  const value = state.options[id] ?? "auto";
  if (value === "auto") return words.auto;
  if (value === "off") return words.off;
  if (value === "custom") return words.custom;
  if (id === "output") return `${value}×`;
  return OPTI_VALUE_NAMES[value] ?? value;
}
export function optiStatus(state: OptiState, words: GsWords): string {
  if (state.busy) return words.optiWorking;
  if (state.state === "installed") return `${words.optiInstalled}${state.version ? ` · ${state.version}` : ""}`;
  if (state.state === "refused") return words.optiRefused;
  if (state.state === "not-found") return words.optiNotFound;
  return words.optiNone;
}
// "install:installed", "restore:restored-kept", a 409's "anti-cheat"... -> one plain sentence (never a raw code).
export function optiResult(result: string | null | undefined, words: GsWords): string {
  const code = String(result ?? "").split(":").pop() ?? "";
  switch (code) {
    case "": case "busy": case "checked": case "saved": return "";
    case "installed": return words.rInstalled;
    case "updated": return words.rUpdated;
    case "restored": return words.rRestored;
    case "restored-kept": return words.rRestoredKept;
    case "close-the-game": return words.rCloseGame;
    case "anti-cheat": return words.rAntiCheat;
    case "current": return words.rCurrent;
    case "download-failed": case "release-unavailable": case "no-archive": return words.rDownload;
    case "no-published-hash": case "hash-mismatch": case "hash-conflict": case "unpack-failed": return words.rUntrusted;
    default: return words.rFailed;
  }
}

// ---- The pane ----
export type GsGroup = "display" | "amd" | "lossless" | "optiscaler";
export function gsGroups(amd: AmdState | null, ls: LsState | null, opti: OptiState | null): GsGroup[] {
  const groups: GsGroup[] = ["display"];
  if (amd?.available && amd.rows.length) groups.push("amd");
  if (ls?.found) groups.push("lossless");
  if (opti) groups.push("optiscaler");
  return groups;
}

// ---- UI tour (coreUiChecks.ts pageChecks; the tour's Quick Access pass opens the game pane) ----
//   gameSettings3504  Quick Access > Core > the game pane (or a game page's Game Info): the Core game settings pane
//                     (data-core-game-settings) is there; `where` records the groups shown, the AMD controls the GPU
//                     supports, whether Lossless Scaling was found and OptiScaler's state for that game. Fails only when
//                     the pane is shown without its Display & HDR group.
export type CheckResult3504 = { id: string; ok: boolean; why?: string; where?: string };
export function checks3504GameSettings(doc: any): CheckResult3504[] {
  try {
    const panes = Array.from(doc.querySelectorAll("[data-core-game-settings]") as ArrayLike<any>);
    const pane = panes.find((node: any) => { try { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } });
    if (!pane) return [];
    const attr = (name: string) => String(pane.getAttribute(name) ?? "");
    const groups = attr("data-core-gs-groups").split(" ").filter(Boolean);
    const where = `app ${attr("data-core-game-settings")}; groups ${groups.join(", ") || "none"}; AMD ${attr("data-core-gs-amd") || "none"}; Lossless Scaling ${attr("data-core-gs-ls") || "?"}; OptiScaler ${attr("data-core-gs-opti") || "?"}`;
    if (!groups.includes("display")) return [{ id: "gameSettings3504", ok: false, why: "the game settings pane has no Display & HDR group", where }];
    return [{ id: "gameSettings3504", ok: true, where }];
  } catch { return []; }
}
