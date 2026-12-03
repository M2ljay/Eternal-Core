// Eternal Core 3.4.2: Quick Access > Core > System > Your plugins (forkUpdates.ts) in Core's 12 languages. Plugin names
// (The Collector, Awesome Mix, Forge, Assemble, Armory) are names and stay as they are. Self-contained: the tests load
// it alone.

export type ForkUpdatesCopy = {
  title: string; hint: string; checkNow: string; checking: string; none: string;
  installed: string; available: string; upToDate: string; noRelease: string; notChecked: string;
  update: string; updating: string; handedOver: string;
  failed: string; failedBusy: string; failedOffline: string; failedCheck: string;
};

const en: ForkUpdatesCopy = {
  title: "Your plugins", hint: "Core keeps your own plugins up to date from their releases.", checkNow: "Check for updates", checking: "Checking…",
  none: "None of your plugins is installed.",
  installed: "Version {version}", available: "{version} available", upToDate: "Up to date", noRelease: "No release yet", notChecked: "Not checked yet",
  update: "Update {name} to {version}", updating: "Getting {name} ready…", handedOver: "{name} {version} is ready: confirm to install it.",
  failed: "{name} could not be updated. Try again later.", failedBusy: "{name} is busy. Try again in a moment.",
  failedOffline: "{name} could not be downloaded. Check the connection and try again.", failedCheck: "{name}'s download did not pass Core's checks, so nothing was installed.",
};

const copy: Record<string, ForkUpdatesCopy> = {
  en,
  it: { title: "I tuoi plugin", hint: "Core tiene aggiornati i tuoi plugin con le loro release.", checkNow: "Cerca aggiornamenti", checking: "Controllo…",
    none: "Nessuno dei tuoi plugin è installato.",
    installed: "Versione {version}", available: "Disponibile la {version}", upToDate: "Aggiornato", noRelease: "Ancora nessuna release", notChecked: "Non ancora controllato",
    update: "Aggiorna {name} alla {version}", updating: "Preparo {name}…", handedOver: "{name} {version} è pronto: conferma per installarlo.",
    failed: "Impossibile aggiornare {name}. Riprova più tardi.", failedBusy: "{name} è occupato. Riprova tra poco.",
    failedOffline: "Impossibile scaricare {name}. Controlla la connessione e riprova.", failedCheck: "Il download di {name} non ha superato i controlli di Core: non è stato installato nulla." },
  es: { title: "Tus plugins", hint: "Core mantiene tus propios plugins al día con sus versiones publicadas.", checkNow: "Buscar actualizaciones", checking: "Comprobando…",
    none: "No hay ninguno de tus plugins instalado.",
    installed: "Versión {version}", available: "{version} disponible", upToDate: "Al día", noRelease: "Aún sin versión publicada", notChecked: "Aún sin comprobar",
    update: "Actualizar {name} a {version}", updating: "Preparando {name}…", handedOver: "{name} {version} está listo: confirma para instalarlo.",
    failed: "No se pudo actualizar {name}. Inténtalo más tarde.", failedBusy: "{name} está ocupado. Inténtalo en un momento.",
    failedOffline: "No se pudo descargar {name}. Comprueba la conexión e inténtalo de nuevo.", failedCheck: "La descarga de {name} no superó las comprobaciones de Core, así que no se instaló nada." },
  fr: { title: "Tes plugins", hint: "Core maintient tes propres plugins à jour à partir de leurs versions publiées.", checkNow: "Rechercher des mises à jour", checking: "Vérification…",
    none: "Aucun de tes plugins n'est installé.",
    installed: "Version {version}", available: "{version} disponible", upToDate: "À jour", noRelease: "Pas encore de version publiée", notChecked: "Pas encore vérifié",
    update: "Mettre à jour {name} vers {version}", updating: "Préparation de {name}…", handedOver: "{name} {version} est prêt : confirme pour l'installer.",
    failed: "{name} n'a pas pu être mis à jour. Réessaie plus tard.", failedBusy: "{name} est occupé. Réessaie dans un instant.",
    failedOffline: "{name} n'a pas pu être téléchargé. Vérifie la connexion et réessaie.", failedCheck: "Le téléchargement de {name} n'a pas passé les vérifications de Core : rien n'a été installé." },
  de: { title: "Deine Plugins", hint: "Core hält deine eigenen Plugins über ihre Releases aktuell.", checkNow: "Nach Updates suchen", checking: "Wird geprüft…",
    none: "Keines deiner Plugins ist installiert.",
    installed: "Version {version}", available: "{version} verfügbar", upToDate: "Aktuell", noRelease: "Noch kein Release", notChecked: "Noch nicht geprüft",
    update: "{name} auf {version} aktualisieren", updating: "{name} wird vorbereitet…", handedOver: "{name} {version} ist bereit: Bestätige die Installation.",
    failed: "{name} konnte nicht aktualisiert werden. Versuch es später noch einmal.", failedBusy: "{name} ist beschäftigt. Versuch es gleich noch einmal.",
    failedOffline: "{name} konnte nicht heruntergeladen werden. Prüfe die Verbindung und versuch es erneut.", failedCheck: "Der Download von {name} hat Cores Prüfungen nicht bestanden, daher wurde nichts installiert." },
  pt: { title: "Seus plugins", hint: "O Core mantém seus próprios plugins atualizados com as versões publicadas deles.", checkNow: "Procurar atualizações", checking: "Verificando…",
    none: "Nenhum dos seus plugins está instalado.",
    installed: "Versão {version}", available: "{version} disponível", upToDate: "Atualizado", noRelease: "Ainda sem versão publicada", notChecked: "Ainda não verificado",
    update: "Atualizar {name} para {version}", updating: "Preparando {name}…", handedOver: "{name} {version} está pronto: confirme para instalar.",
    failed: "Não foi possível atualizar {name}. Tente mais tarde.", failedBusy: "{name} está ocupado. Tente de novo em instantes.",
    failedOffline: "Não foi possível baixar {name}. Verifique a conexão e tente de novo.", failedCheck: "O download de {name} não passou nas verificações do Core, então nada foi instalado." },
  uk: { title: "Ваші плагіни", hint: "Core оновлює ваші власні плагіни з їхніх релізів.", checkNow: "Перевірити оновлення", checking: "Перевірка…",
    none: "Жоден із ваших плагінів не встановлено.",
    installed: "Версія {version}", available: "Доступна {version}", upToDate: "Актуальна версія", noRelease: "Релізу ще немає", notChecked: "Ще не перевірено",
    update: "Оновити {name} до {version}", updating: "Підготовка {name}…", handedOver: "{name} {version} готовий: підтвердьте встановлення.",
    failed: "Не вдалося оновити {name}. Спробуйте пізніше.", failedBusy: "{name} зайнятий. Спробуйте за мить.",
    failedOffline: "Не вдалося завантажити {name}. Перевірте з'єднання і спробуйте ще раз.", failedCheck: "Завантаження {name} не пройшло перевірки Core, тож нічого не встановлено." },
  ru: { title: "Ваши плагины", hint: "Core обновляет ваши собственные плагины из их релизов.", checkNow: "Проверить обновления", checking: "Проверка…",
    none: "Ни один из ваших плагинов не установлен.",
    installed: "Версия {version}", available: "Доступна {version}", upToDate: "Актуальная версия", noRelease: "Релиза пока нет", notChecked: "Ещё не проверено",
    update: "Обновить {name} до {version}", updating: "Подготовка {name}…", handedOver: "{name} {version} готов: подтвердите установку.",
    failed: "Не удалось обновить {name}. Попробуйте позже.", failedBusy: "{name} занят. Попробуйте через минуту.",
    failedOffline: "Не удалось загрузить {name}. Проверьте подключение и попробуйте снова.", failedCheck: "Загрузка {name} не прошла проверки Core, поэтому ничего не установлено." },
  zh: { title: "你的插件", hint: "Core 会根据发布版本让你自己的插件保持最新。", checkNow: "检查更新", checking: "正在检查…",
    none: "你的插件都没有安装。",
    installed: "版本 {version}", available: "{version} 可用", upToDate: "已是最新", noRelease: "尚无发布版本", notChecked: "尚未检查",
    update: "将 {name} 更新到 {version}", updating: "正在准备 {name}…", handedOver: "{name} {version} 已就绪：请确认安装。",
    failed: "无法更新 {name}。请稍后再试。", failedBusy: "{name} 正忙。请稍后再试。",
    failedOffline: "无法下载 {name}。请检查网络连接后重试。", failedCheck: "{name} 的下载未通过 Core 的检查，因此没有安装任何内容。" },
  ja: { title: "あなたのプラグイン", hint: "Core はあなた自身のプラグインをリリースから最新の状態に保ちます。", checkNow: "アップデートを確認", checking: "確認中…",
    none: "あなたのプラグインはインストールされていません。",
    installed: "バージョン {version}", available: "{version} があります", upToDate: "最新です", noRelease: "まだリリースがありません", notChecked: "まだ確認していません",
    update: "{name} を {version} に更新", updating: "{name} を準備しています…", handedOver: "{name} {version} の準備ができました。インストールを確認してください。",
    failed: "{name} を更新できませんでした。あとでもう一度お試しください。", failedBusy: "{name} は使用中です。少ししてからもう一度お試しください。",
    failedOffline: "{name} をダウンロードできませんでした。接続を確認してもう一度お試しください。", failedCheck: "{name} のダウンロードが Core のチェックに通らなかったため、何もインストールしていません。" },
  ko: { title: "내 플러그인", hint: "Core가 내 플러그인을 릴리스에서 최신 상태로 유지합니다.", checkNow: "업데이트 확인", checking: "확인 중…",
    none: "설치된 내 플러그인이 없습니다.",
    installed: "버전 {version}", available: "{version} 사용 가능", upToDate: "최신 상태", noRelease: "아직 릴리스 없음", notChecked: "아직 확인하지 않음",
    update: "{name}을(를) {version}(으)로 업데이트", updating: "{name} 준비 중…", handedOver: "{name} {version} 준비 완료: 설치를 확인하세요.",
    failed: "{name}을(를) 업데이트할 수 없습니다. 나중에 다시 시도하세요.", failedBusy: "{name}이(가) 사용 중입니다. 잠시 후 다시 시도하세요.",
    failedOffline: "{name}을(를) 다운로드할 수 없습니다. 연결을 확인하고 다시 시도하세요.", failedCheck: "{name} 다운로드가 Core의 검사를 통과하지 못해 아무것도 설치하지 않았습니다." },
  hi: { title: "आपके प्लगइन", hint: "Core आपके अपने प्लगइन को उनकी रिलीज़ से अप टू डेट रखता है।", checkNow: "अपडेट जाँचें", checking: "जाँच हो रही है…",
    none: "आपका कोई प्लगइन इंस्टॉल नहीं है।",
    installed: "संस्करण {version}", available: "{version} उपलब्ध", upToDate: "अप टू डेट", noRelease: "अभी कोई रिलीज़ नहीं", notChecked: "अभी जाँचा नहीं गया",
    update: "{name} को {version} पर अपडेट करें", updating: "{name} तैयार हो रहा है…", handedOver: "{name} {version} तैयार है: इंस्टॉल करने की पुष्टि करें।",
    failed: "{name} अपडेट नहीं हो सका। बाद में फिर कोशिश करें।", failedBusy: "{name} व्यस्त है। थोड़ी देर में फिर कोशिश करें।",
    failedOffline: "{name} डाउनलोड नहीं हो सका। कनेक्शन जाँचें और फिर कोशिश करें।", failedCheck: "{name} का डाउनलोड Core की जाँच में पास नहीं हुआ, इसलिए कुछ भी इंस्टॉल नहीं हुआ।" },
};

export const forkUpdatesLanguages = Object.keys(copy);

export function forkUpdatesCopy(locale: string): ForkUpdatesCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? en;
}
