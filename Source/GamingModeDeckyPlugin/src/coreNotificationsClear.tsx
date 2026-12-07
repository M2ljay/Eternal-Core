// Eternal Core 3.4.21 (Y14, Gemini on tour 3.4.20 55: "Clear all" still wanted in Quick Access > Notifications' header,
// reachable with the D-pad).
//
// Why 3.4.20 had none (coreQamNotifications.ts): a button added to Steam's DOM is not in Steam's focus graph. Two facts
// change that:
// - Steam's Quick Access tabs reach Decky's tabs hook as plain objects ({ key, title, tab, panel }; decky-loader
//   frontend/src/tabs-hook.tsx renders into the same array), and Core already wraps that hook (qam.ts). So Core can wrap
//   the Notifications tab's own `panel` (key NOTIFICATIONS_TAB) in a Focusable that holds a "Clear all" button before
//   Steam's list: the button is in the tab's own focus tree, one D-pad press up from the first entry.
// - Steam has a clear of its own: NotificationStore.RemoveGroupFromTray(group) (steamui ui.js, CNotificationStore; Steam
//   calls it itself when an entry is two days old, and Decky's toaster calls it for its own toasts), which splices the
//   group out of m_rgNotificationTray and dispatches the tray's callback, so the tab redraws without the entry. Clear all
//   calls it for every group in the tray (GetNotificationsInTray()[0]). Steam's summary rows (inventory, support replies)
//   are not tray entries and stay, as on Steam's own UI.
//
// The button is drawn in the header, right of the title (a React portal into Steam's title element, found from the tab's
// own scroller `.tab_Notifications`, whose previous sibling is the title: tour 3.4.20 snapshot); until that element is
// found, and if it never is, it stands at the top of the list. Either way it is the same Focusable in the same tree.

import { DFL, SP_REACT as React } from "./decky";
import { createPortal } from "react-dom";
import { NOTIFICATIONS_TAB } from "./coreQamNotifications";

const { Focusable } = DFL as any;

export const NOTIF_CLEAR_CLASS = "core-notif-clear";
export const NOTIF_CLEAR_ATTRIBUTE = "data-core-notif-clear";
const WRAPPED = Symbol.for("core.notifications.clearAll.v1");

const CLEAR_ALL: Record<string, string> = {
  en: "Clear all", it: "Cancella tutto", es: "Borrar todo", fr: "Tout effacer", de: "Alle löschen", pt: "Limpar tudo",
  uk: "Очистити все", ru: "Очистить всё", zh: "全部清除", ja: "すべて消去", ko: "모두 지우기", hi: "सब साफ़ करें",
};
export const notifClearLanguages = Object.keys(CLEAR_ALL);
export function notifClearLabel(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return CLEAR_ALL[language === "ua" ? "uk" : language] ?? CLEAR_ALL.en;
}

// Every group in Steam's notification tray, removed through Steam's own call. Answers how many it removed (0 when the
// store or the call is missing: nothing is touched then).
export function clearNotificationTray(store: any): number {
  if (!store || typeof store.RemoveGroupFromTray !== "function") return 0;
  let groups: any[] = [];
  try {
    const tray = typeof store.GetNotificationsInTray === "function" ? store.GetNotificationsInTray()?.[0] : store.m_rgNotificationTray;
    groups = Array.isArray(tray) ? [...tray] : [];
  } catch { groups = []; }
  let removed = 0;
  for (const group of groups) {
    try { store.RemoveGroupFromTray(group); removed++; } catch { /* The next one. */ }
  }
  return removed;
}

// Whether a Quick Access tab is Steam's Notifications tab (never Decky's or a plugin's).
export function isNotificationsTab(tab: any): boolean {
  return !!tab && tab.decky !== true && String(tab.key) === String(NOTIFICATIONS_TAB);
}

function ClearAll(props: { store: () => any }) {
  const sentinel = React.useRef<HTMLSpanElement | null>(null);
  const [header, setHeader] = React.useState<Element | null>(null);
  const [locale, setLocale] = React.useState("en");
  React.useEffect(() => {
    let stopped = false, tries = 0;
    const find = () => {
      if (stopped) return;
      const at = sentinel.current;
      const doc = at?.ownerDocument;
      try { if (doc?.documentElement?.lang) setLocale(doc.documentElement.lang); } catch { /* English. */ }
      const title = (at?.closest?.(".tab_Notifications")?.previousElementSibling as Element | null) ?? null;
      if (title && title.textContent) { setHeader(title); return; }
      if (++tries < 20) (doc?.defaultView ?? window).setTimeout(find, 150);
    };
    find();
    return () => { stopped = true; };
  }, []);
  const label = notifClearLabel(locale);
  const button = (
    <Focusable className={NOTIF_CLEAR_CLASS} {...{ [NOTIF_CLEAR_ATTRIBUTE]: header ? "header" : "list" }} role="button" aria-label={label}
      onActivate={() => { clearNotificationTray(props.store()); }} onClick={() => { clearNotificationTray(props.store()); }}>
      {label}
    </Focusable>
  );
  return (
    <>
      <span ref={sentinel} style={{ display: "none" }} />
      {header ? createPortal(button, header) : button}
    </>
  );
}

function NotificationsPanel(props: { panel: any; store: () => any }) {
  return (
    <Focusable flow-children="column" data-core-notif-panel="">
      <ClearAll store={props.store} />
      {props.panel}
    </Focusable>
  );
}

// Registered for qam.ts (QAM_TABS_DECORATOR), which calls it after every render. Answers the uninstaller.
export function installNotificationsClear(): () => void {
  const key = Symbol.for("core.qam.tabs-decorator.v1");
  const decorate = (tabs: any[]) => { wrapNotificationsTab(tabs); };
  try { (window as any)[key] = decorate; } catch { /* No Clear all. */ }
  return () => { try { if ((window as any)[key] === decorate) delete (window as any)[key]; } catch { /* Gone. */ } };
}
// Called from qam.ts after every render of Quick Access's tabs: Steam's Notifications tab gets the panel above (once per
// panel object; a tab Steam builds anew is wrapped anew). Never throws.
export function wrapNotificationsTab(tabs: any[], store: () => any = () => (window as any).NotificationStore): boolean {
  try {
    const tab = tabs.find(isNotificationsTab);
    if (!tab || tab.panel == null || tab[WRAPPED] === tab.panel) return false;
    const original = tab.panel;
    const panel = <NotificationsPanel panel={original} store={store} />;
    tab.panel = panel;
    tab[WRAPPED] = panel;
    return true;
  } catch { return false; }
}
