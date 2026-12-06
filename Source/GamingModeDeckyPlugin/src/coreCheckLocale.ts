// Eternal Core, Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check's words (its notification, its details,
// its row in Core Dashboard > System > Advanced) and going back with the settings on the Updates page, in Core's 12
// languages. The step names are the Health row's (healthReport.ts safetyWords). No sentence sends anyone to the desktop.

import { safetyWords, type SafetyStep } from "./healthReport";

export type CoreCheckCopy = {
  problemOne: string; problemMany: string; passed: string; title: string; run: string; runHint: string; running: string; stopped: string;
  lastPassed: string; lastFailed: string; never: string; details: string; close: string; ok: string; failed: string; notRun: string; screenshots: string;
  backWithData: string; backWithDataConfirm: string; backWithDataStarting: string; errorNoBackup: string; errorBackupDamaged: string;
  restoreDone: string; restoreFailed: string;
};

const en: CoreCheckCopy = {
  problemOne: "Core checked itself after the update: 1 problem", problemMany: "Core checked itself after the update: {n} problems",
  passed: "Core check passed.", title: "Core check", run: "Run Core check",
  runHint: "Core checks Home, Quick Access and starting a game on its own, then puts everything back. Press any button to stop it.",
  running: "Core check is running. Press any button to stop it.", stopped: "Core check stopped. Everything is as it was.",
  lastPassed: "Last check passed on Core {version}.", lastFailed: "Last check on Core {version}: {steps}", never: "Not checked yet on this version.",
  details: "Details", close: "Close", ok: "Worked", failed: "Didn't work", notRun: "Not checked", screenshots: "Screenshots are kept in Core's diagnostics: {folder}",
  backWithData: "Go back to Core {version} with settings from {date}",
  backWithDataConfirm: "Press again to go back to Core {version} and your settings from {date}. Your settings now are copied first; Core restarts by itself.",
  backWithDataStarting: "Putting back your settings from {date}, then going back to Core {version}. Core restarts by itself.",
  errorNoBackup: "No settings were saved with that version, so only Core itself can go back.",
  errorBackupDamaged: "The saved copy of your settings is damaged, so nothing was changed.",
  restoreDone: "Your settings from {date} are back.", restoreFailed: "Your settings couldn't be put back, so Core stayed as it was.",
};

const copy: Record<string, CoreCheckCopy> = {
  en,
  it: {
    problemOne: "Core si è controllato dopo l'aggiornamento: 1 problema", problemMany: "Core si è controllato dopo l'aggiornamento: {n} problemi",
    passed: "Controllo di Core superato.", title: "Controllo di Core", run: "Avvia il controllo di Core",
    runHint: "Core controlla da solo Home, l'Accesso rapido e l'avvio di un gioco, poi rimette tutto a posto. Premi un tasto qualsiasi per fermarlo.",
    running: "Controllo di Core in corso. Premi un tasto qualsiasi per fermarlo.", stopped: "Controllo di Core fermato. È tutto com'era.",
    lastPassed: "Ultimo controllo superato su Core {version}.", lastFailed: "Ultimo controllo su Core {version}: {steps}", never: "Non ancora controllato su questa versione.",
    details: "Dettagli", close: "Chiudi", ok: "Funziona", failed: "Non ha funzionato", notRun: "Non controllato", screenshots: "Le schermate restano nella diagnostica di Core: {folder}",
    backWithData: "Torna a Core {version} con le impostazioni del {date}",
    backWithDataConfirm: "Premi di nuovo per tornare a Core {version} e alle impostazioni del {date}. Le impostazioni di adesso vengono copiate prima; Core si riavvia da solo.",
    backWithDataStarting: "Rimetto le impostazioni del {date}, poi torno a Core {version}. Core si riavvia da solo.",
    errorNoBackup: "Con quella versione non sono state salvate impostazioni: può tornare indietro solo Core.",
    errorBackupDamaged: "La copia salvata delle impostazioni è danneggiata: non è stato cambiato nulla.",
    restoreDone: "Le impostazioni del {date} sono tornate.", restoreFailed: "Non è stato possibile rimettere le impostazioni: Core è rimasto com'era.",
  },
  es: {
    problemOne: "Core se comprobó tras la actualización: 1 problema", problemMany: "Core se comprobó tras la actualización: {n} problemas",
    passed: "Comprobación de Core superada.", title: "Comprobación de Core", run: "Comprobar Core",
    runHint: "Core comprueba solo el Inicio, el Acceso rápido y el inicio de un juego, y luego lo deja todo como estaba. Pulsa cualquier botón para pararlo.",
    running: "Comprobando Core. Pulsa cualquier botón para pararlo.", stopped: "Comprobación de Core detenida. Todo está como estaba.",
    lastPassed: "Última comprobación superada en Core {version}.", lastFailed: "Última comprobación en Core {version}: {steps}", never: "Aún no se ha comprobado esta versión.",
    details: "Detalles", close: "Cerrar", ok: "Funciona", failed: "No funcionó", notRun: "Sin comprobar", screenshots: "Las capturas quedan en el diagnóstico de Core: {folder}",
    backWithData: "Volver a Core {version} con los ajustes del {date}",
    backWithDataConfirm: "Pulsa otra vez para volver a Core {version} y a tus ajustes del {date}. Tus ajustes actuales se copian antes; Core se reinicia solo.",
    backWithDataStarting: "Recuperando tus ajustes del {date} y volviendo a Core {version}. Core se reinicia solo.",
    errorNoBackup: "Con esa versión no se guardaron ajustes, así que solo Core puede volver.",
    errorBackupDamaged: "La copia guardada de tus ajustes está dañada, así que no se ha cambiado nada.",
    restoreDone: "Tus ajustes del {date} han vuelto.", restoreFailed: "No se pudieron recuperar tus ajustes, así que Core sigue como estaba.",
  },
  fr: {
    problemOne: "Core s'est vérifié après la mise à jour : 1 problème", problemMany: "Core s'est vérifié après la mise à jour : {n} problèmes",
    passed: "Vérification de Core réussie.", title: "Vérification de Core", run: "Vérifier Core",
    runHint: "Core vérifie seul l'Accueil, l'Accès rapide et le lancement d'un jeu, puis remet tout en place. Appuyez sur n'importe quel bouton pour l'arrêter.",
    running: "Vérification de Core en cours. Appuyez sur n'importe quel bouton pour l'arrêter.", stopped: "Vérification de Core arrêtée. Tout est comme avant.",
    lastPassed: "Dernière vérification réussie sur Core {version}.", lastFailed: "Dernière vérification sur Core {version} : {steps}", never: "Pas encore vérifié sur cette version.",
    details: "Détails", close: "Fermer", ok: "Marche", failed: "N'a pas marché", notRun: "Non vérifié", screenshots: "Les captures restent dans les diagnostics de Core : {folder}",
    backWithData: "Revenir à Core {version} avec les réglages du {date}",
    backWithDataConfirm: "Appuyez de nouveau pour revenir à Core {version} et à vos réglages du {date}. Vos réglages actuels sont copiés d'abord ; Core redémarre seul.",
    backWithDataStarting: "Remise en place de vos réglages du {date}, puis retour à Core {version}. Core redémarre seul.",
    errorNoBackup: "Aucun réglage n'a été enregistré avec cette version : seul Core peut revenir en arrière.",
    errorBackupDamaged: "La copie enregistrée de vos réglages est endommagée : rien n'a été modifié.",
    restoreDone: "Vos réglages du {date} sont de retour.", restoreFailed: "Vos réglages n'ont pas pu être remis en place : Core est resté tel quel.",
  },
  de: {
    problemOne: "Core hat sich nach dem Update geprüft: 1 Problem", problemMany: "Core hat sich nach dem Update geprüft: {n} Probleme",
    passed: "Core-Prüfung bestanden.", title: "Core-Prüfung", run: "Core prüfen",
    runHint: "Core prüft selbst Startseite, Schnellzugriff und den Start eines Spiels und stellt danach alles zurück. Drücke eine beliebige Taste, um abzubrechen.",
    running: "Core-Prüfung läuft. Drücke eine beliebige Taste, um abzubrechen.", stopped: "Core-Prüfung abgebrochen. Alles ist wie vorher.",
    lastPassed: "Letzte Prüfung auf Core {version} bestanden.", lastFailed: "Letzte Prüfung auf Core {version}: {steps}", never: "Diese Version wurde noch nicht geprüft.",
    details: "Details", close: "Schließen", ok: "Klappt", failed: "Hat nicht geklappt", notRun: "Nicht geprüft", screenshots: "Die Bildschirmfotos liegen in Cores Diagnose: {folder}",
    backWithData: "Zu Core {version} mit den Einstellungen vom {date} zurückkehren",
    backWithDataConfirm: "Drücke erneut, um zu Core {version} und deinen Einstellungen vom {date} zurückzukehren. Deine jetzigen Einstellungen werden vorher kopiert; Core startet von selbst neu.",
    backWithDataStarting: "Deine Einstellungen vom {date} kommen zurück, danach geht es zu Core {version}. Core startet von selbst neu.",
    errorNoBackup: "Mit dieser Version wurden keine Einstellungen gesichert, daher kann nur Core selbst zurück.",
    errorBackupDamaged: "Die gesicherte Kopie deiner Einstellungen ist beschädigt, daher wurde nichts geändert.",
    restoreDone: "Deine Einstellungen vom {date} sind zurück.", restoreFailed: "Deine Einstellungen konnten nicht zurückgeholt werden, Core bleibt wie es war.",
  },
  pt: {
    problemOne: "O Core se verificou após a atualização: 1 problema", problemMany: "O Core se verificou após a atualização: {n} problemas",
    passed: "Verificação do Core aprovada.", title: "Verificação do Core", run: "Verificar o Core",
    runHint: "O Core verifica sozinho o Início, o Acesso rápido e a abertura de um jogo, e depois deixa tudo como estava. Pressione qualquer botão para parar.",
    running: "Verificando o Core. Pressione qualquer botão para parar.", stopped: "Verificação do Core parada. Está tudo como estava.",
    lastPassed: "Última verificação aprovada no Core {version}.", lastFailed: "Última verificação no Core {version}: {steps}", never: "Esta versão ainda não foi verificada.",
    details: "Detalhes", close: "Fechar", ok: "Funcionou", failed: "Não funcionou", notRun: "Não verificado", screenshots: "As capturas ficam no diagnóstico do Core: {folder}",
    backWithData: "Voltar ao Core {version} com as configurações de {date}",
    backWithDataConfirm: "Pressione de novo para voltar ao Core {version} e às suas configurações de {date}. As configurações atuais são copiadas antes; o Core reinicia sozinho.",
    backWithDataStarting: "Recolocando suas configurações de {date} e voltando ao Core {version}. O Core reinicia sozinho.",
    errorNoBackup: "Nenhuma configuração foi salva com essa versão, então só o Core pode voltar.",
    errorBackupDamaged: "A cópia salva das suas configurações está danificada, então nada foi alterado.",
    restoreDone: "Suas configurações de {date} voltaram.", restoreFailed: "Não foi possível recolocar suas configurações, então o Core ficou como estava.",
  },
  uk: {
    problemOne: "Core перевірив себе після оновлення: 1 проблема", problemMany: "Core перевірив себе після оновлення: проблем — {n}",
    passed: "Перевірку Core пройдено.", title: "Перевірка Core", run: "Перевірити Core",
    runHint: "Core сам перевіряє головну сторінку, швидкий доступ і запуск гри, а потім повертає все як було. Натисни будь-яку кнопку, щоб зупинити.",
    running: "Триває перевірка Core. Натисни будь-яку кнопку, щоб зупинити.", stopped: "Перевірку Core зупинено. Усе як було.",
    lastPassed: "Остання перевірка на Core {version} пройдена.", lastFailed: "Остання перевірка на Core {version}: {steps}", never: "Цю версію ще не перевірено.",
    details: "Докладно", close: "Закрити", ok: "Працює", failed: "Не спрацювало", notRun: "Не перевірено", screenshots: "Знімки екрана збережено в діагностиці Core: {folder}",
    backWithData: "Повернутися до Core {version} з налаштуваннями від {date}",
    backWithDataConfirm: "Натисни ще раз, щоб повернутися до Core {version} і налаштувань від {date}. Поточні налаштування спершу буде скопійовано; Core перезапуститься сам.",
    backWithDataStarting: "Повертаємо налаштування від {date}, потім — Core {version}. Core перезапуститься сам.",
    errorNoBackup: "З цією версією налаштування не збережено, тож повернутися може лише Core.",
    errorBackupDamaged: "Збережена копія налаштувань пошкоджена, тому нічого не змінено.",
    restoreDone: "Налаштування від {date} повернено.", restoreFailed: "Не вдалося повернути налаштування, тож Core залишився як був.",
  },
  ru: {
    problemOne: "Core проверил себя после обновления: 1 проблема", problemMany: "Core проверил себя после обновления: проблем — {n}",
    passed: "Проверка Core пройдена.", title: "Проверка Core", run: "Проверить Core",
    runHint: "Core сам проверяет главную страницу, быстрый доступ и запуск игры, а потом возвращает всё как было. Нажми любую кнопку, чтобы остановить.",
    running: "Идёт проверка Core. Нажми любую кнопку, чтобы остановить.", stopped: "Проверка Core остановлена. Всё как было.",
    lastPassed: "Последняя проверка на Core {version} пройдена.", lastFailed: "Последняя проверка на Core {version}: {steps}", never: "Эта версия ещё не проверялась.",
    details: "Подробнее", close: "Закрыть", ok: "Работает", failed: "Не сработало", notRun: "Не проверено", screenshots: "Снимки экрана сохранены в диагностике Core: {folder}",
    backWithData: "Вернуться к Core {version} с настройками от {date}",
    backWithDataConfirm: "Нажми ещё раз, чтобы вернуться к Core {version} и настройкам от {date}. Текущие настройки сначала будут скопированы; Core перезапустится сам.",
    backWithDataStarting: "Возвращаем настройки от {date}, затем Core {version}. Core перезапустится сам.",
    errorNoBackup: "С этой версией настройки не сохранялись, поэтому вернуться может только Core.",
    errorBackupDamaged: "Сохранённая копия настроек повреждена, поэтому ничего не изменено.",
    restoreDone: "Настройки от {date} возвращены.", restoreFailed: "Не удалось вернуть настройки, поэтому Core остался как был.",
  },
  zh: {
    problemOne: "Core 在更新后自检：1 个问题", problemMany: "Core 在更新后自检：{n} 个问题",
    passed: "Core 检查已通过。", title: "Core 检查", run: "运行 Core 检查",
    runHint: "Core 会自行检查主页、快速访问和启动游戏，然后把一切复原。按任意键即可停止。",
    running: "正在进行 Core 检查。按任意键即可停止。", stopped: "Core 检查已停止。一切保持原样。",
    lastPassed: "上次检查在 Core {version} 上通过。", lastFailed: "上次在 Core {version} 上的检查：{steps}", never: "此版本尚未检查。",
    details: "详情", close: "关闭", ok: "正常", failed: "未成功", notRun: "未检查", screenshots: "截图保存在 Core 的诊断文件夹中：{folder}",
    backWithData: "回到 Core {version}，并恢复 {date} 的设置",
    backWithDataConfirm: "再按一次回到 Core {version} 并恢复 {date} 的设置。当前设置会先被复制；Core 会自动重新启动。",
    backWithDataStarting: "正在恢复 {date} 的设置，然后回到 Core {version}。Core 会自动重新启动。",
    errorNoBackup: "该版本没有保存设置，因此只能退回 Core 本身。",
    errorBackupDamaged: "保存的设置副本已损坏，因此没有做任何更改。",
    restoreDone: "{date} 的设置已恢复。", restoreFailed: "无法恢复设置，因此 Core 保持原样。",
  },
  ja: {
    problemOne: "アップデート後に Core が自己チェックしました: 問題 1 件", problemMany: "アップデート後に Core が自己チェックしました: 問題 {n} 件",
    passed: "Core チェックに合格しました。", title: "Core チェック", run: "Core チェックを実行",
    runHint: "Core がホーム、クイックアクセス、ゲームの起動を自分で確認し、そのあとすべて元に戻します。いずれかのボタンで止められます。",
    running: "Core チェックを実行中です。いずれかのボタンで止められます。", stopped: "Core チェックを止めました。すべて元のままです。",
    lastPassed: "前回のチェックは Core {version} で合格しました。", lastFailed: "Core {version} での前回のチェック: {steps}", never: "このバージョンはまだチェックしていません。",
    details: "詳細", close: "閉じる", ok: "問題なし", failed: "うまくいかなかった", notRun: "未チェック", screenshots: "スクリーンショットは Core の診断フォルダーに保存されています: {folder}",
    backWithData: "Core {version} と {date} の設定に戻す",
    backWithDataConfirm: "もう一度押すと Core {version} と {date} の設定に戻ります。今の設定は先にコピーされます。Core は自動で再起動します。",
    backWithDataStarting: "{date} の設定を戻してから Core {version} に戻します。Core は自動で再起動します。",
    errorNoBackup: "そのバージョンでは設定が保存されていないため、戻せるのは Core 本体だけです。",
    errorBackupDamaged: "保存された設定のコピーが破損しているため、何も変更していません。",
    restoreDone: "{date} の設定に戻りました。", restoreFailed: "設定を戻せなかったため、Core はそのままです。",
  },
  ko: {
    problemOne: "업데이트 후 Core가 스스로 점검함: 문제 1개", problemMany: "업데이트 후 Core가 스스로 점검함: 문제 {n}개",
    passed: "Core 점검을 통과했습니다.", title: "Core 점검", run: "Core 점검 실행",
    runHint: "Core가 홈, 빠른 실행, 게임 시작을 스스로 점검한 뒤 모두 원래대로 돌려놓습니다. 아무 버튼이나 누르면 멈춥니다.",
    running: "Core 점검 중입니다. 아무 버튼이나 누르면 멈춥니다.", stopped: "Core 점검을 멈췄습니다. 모두 그대로입니다.",
    lastPassed: "Core {version}에서 마지막 점검을 통과했습니다.", lastFailed: "Core {version}의 마지막 점검: {steps}", never: "이 버전은 아직 점검하지 않았습니다.",
    details: "자세히", close: "닫기", ok: "정상", failed: "작동하지 않음", notRun: "점검 안 함", screenshots: "스크린샷은 Core 진단 폴더에 보관됩니다: {folder}",
    backWithData: "Core {version}과(와) {date}의 설정으로 되돌리기",
    backWithDataConfirm: "한 번 더 누르면 Core {version}과(와) {date}의 설정으로 돌아갑니다. 현재 설정은 먼저 복사되며 Core는 스스로 다시 시작합니다.",
    backWithDataStarting: "{date}의 설정을 되돌린 다음 Core {version}(으)로 돌아갑니다. Core는 스스로 다시 시작합니다.",
    errorNoBackup: "그 버전에서는 설정이 저장되지 않아 Core만 되돌릴 수 있습니다.",
    errorBackupDamaged: "저장된 설정 사본이 손상되어 아무것도 변경하지 않았습니다.",
    restoreDone: "{date}의 설정이 돌아왔습니다.", restoreFailed: "설정을 되돌리지 못해 Core는 그대로입니다.",
  },
  hi: {
    problemOne: "अपडेट के बाद Core ने खुद को जाँचा: 1 समस्या", problemMany: "अपडेट के बाद Core ने खुद को जाँचा: {n} समस्याएँ",
    passed: "Core जाँच पास हुई।", title: "Core जाँच", run: "Core जाँच चलाएँ",
    runHint: "Core खुद होम, क्विक एक्सेस और गेम शुरू करना जाँचता है, फिर सब कुछ वापस रख देता है। रोकने के लिए कोई भी बटन दबाएँ।",
    running: "Core जाँच चल रही है। रोकने के लिए कोई भी बटन दबाएँ।", stopped: "Core जाँच रोकी गई। सब कुछ पहले जैसा है।",
    lastPassed: "Core {version} पर पिछली जाँच पास हुई।", lastFailed: "Core {version} पर पिछली जाँच: {steps}", never: "इस संस्करण की अभी जाँच नहीं हुई।",
    details: "विवरण", close: "बंद करें", ok: "ठीक है", failed: "काम नहीं किया", notRun: "जाँचा नहीं गया", screenshots: "स्क्रीनशॉट Core के डायग्नॉस्टिक्स में रखे गए हैं: {folder}",
    backWithData: "Core {version} और {date} की सेटिंग्स पर लौटें",
    backWithDataConfirm: "Core {version} और {date} की सेटिंग्स पर लौटने के लिए फिर दबाएँ। आपकी मौजूदा सेटिंग्स पहले कॉपी होंगी; Core खुद फिर शुरू होगा।",
    backWithDataStarting: "{date} की सेटिंग्स वापस रखी जा रही हैं, फिर Core {version} पर लौट रहे हैं। Core खुद फिर शुरू होगा।",
    errorNoBackup: "उस संस्करण के साथ कोई सेटिंग्स सहेजी नहीं गईं, इसलिए सिर्फ़ Core ही लौट सकता है।",
    errorBackupDamaged: "सहेजी गई सेटिंग्स की कॉपी खराब है, इसलिए कुछ नहीं बदला गया।",
    restoreDone: "{date} की आपकी सेटिंग्स वापस आ गईं।", restoreFailed: "सेटिंग्स वापस नहीं रखी जा सकीं, इसलिए Core पहले जैसा ही रहा।",
  },
};

export const coreCheckLanguages = Object.keys(copy);

const language = (locale: string) => { const value = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return value === "ua" ? "uk" : value; };

export function coreCheckCopy(locale: string): CoreCheckCopy { return copy[language(locale)] ?? en; }

export function fillCheck(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all));
}

export function stepName(key: string, locale: string): string {
  const steps = safetyWords(locale).steps as Record<string, string>;
  return steps[key] ?? steps.restore;
}

// "Core checked itself after the update: 2 problems".
export function problemLine(count: number, locale: string): string {
  const text = coreCheckCopy(locale);
  return count === 1 ? text.problemOne : fillCheck(text.problemMany, { n: Math.max(2, Math.floor(count)) });
}

export function stepsLine(keys: readonly string[], locale: string): string {
  return keys.filter(key => typeof key === "string").map(key => stepName(key as SafetyStep, locale)).join(", ");
}

// A date for the Updates page ("5 Dec, 04:15"), in the TV's language.
export function backupDate(value: unknown, locale: string): string {
  const when = typeof value === "string" ? new Date(value) : undefined;
  if (!when || Number.isNaN(when.getTime())) return "?";
  try { return when.toLocaleString(language(locale), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); }
  catch { return when.toISOString().slice(0, 16).replace("T", " "); }
}
