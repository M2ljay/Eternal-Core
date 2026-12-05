// Eternal Core 3.3.18: the "Notifications appear" setting's text in Core's 12 languages (Quick Access > Core > Look;
// coreToastPosition.ts). Self-contained: tests/coreToastPosition.test.mjs loads it alone.

import type { ToastPosition } from "./coreToastPosition";

export type ToastPlaceCopy = { label: string; hint: string; options: Record<ToastPosition, string> };

const copy: Record<string, ToastPlaceCopy> = {
  en: { label: "Notifications appear", hint: "Where pop-up notifications show: Steam's, Core's and your plugins'. Always clear of the top bar and the button hints.", options: { "bottom-right": "Bottom right", "bottom-center": "Bottom centre", "bottom-left": "Bottom left", "top-right": "Top right", "top-left": "Top left", "top-center": "Top centre" } },
  it: { label: "Posizione delle notifiche", hint: "Dove compaiono le notifiche a comparsa di Steam, di Core e dei plugin. Sempre lontano dalla barra in alto e dai suggerimenti dei tasti.", options: { "bottom-right": "In basso a destra", "bottom-center": "In basso al centro", "bottom-left": "In basso a sinistra", "top-right": "In alto a destra", "top-left": "In alto a sinistra", "top-center": "In alto al centro" } },
  es: { label: "Posición de las notificaciones", hint: "Dónde aparecen las notificaciones emergentes de Steam, de Core y de los plugins. Siempre lejos de la barra superior y de las indicaciones de botones.", options: { "bottom-right": "Abajo a la derecha", "bottom-center": "Abajo en el centro", "bottom-left": "Abajo a la izquierda", "top-right": "Arriba a la derecha", "top-left": "Arriba a la izquierda", "top-center": "Arriba en el centro" } },
  fr: { label: "Position des notifications", hint: "Où s'affichent les notifications de Steam, de Core et des plugins. Toujours à l'écart de la barre du haut et des indications de boutons.", options: { "bottom-right": "En bas à droite", "bottom-center": "En bas au centre", "bottom-left": "En bas à gauche", "top-right": "En haut à droite", "top-left": "En haut à gauche", "top-center": "En haut au centre" } },
  de: { label: "Position der Benachrichtigungen", hint: "Wo Pop-up-Benachrichtigungen von Steam, Core und Plugins erscheinen. Immer frei von der oberen Leiste und den Tastenhinweisen.", options: { "bottom-right": "Unten rechts", "bottom-center": "Unten mittig", "bottom-left": "Unten links", "top-right": "Oben rechts", "top-left": "Oben links", "top-center": "Oben mittig" } },
  pt: { label: "Posição das notificações", hint: "Onde aparecem as notificações do Steam, do Core e dos plugins. Sempre longe da barra superior e das dicas de botões.", options: { "bottom-right": "Embaixo à direita", "bottom-center": "Embaixo ao centro", "bottom-left": "Embaixo à esquerda", "top-right": "Em cima à direita", "top-left": "Em cima à esquerda", "top-center": "Em cima ao centro" } },
  uk: { label: "Розташування сповіщень", hint: "Де з'являються спливні сповіщення Steam, Core та плагінів. Завжди осторонь верхньої панелі та підказок кнопок.", options: { "bottom-right": "Унизу праворуч", "bottom-center": "Унизу посередині", "bottom-left": "Унизу ліворуч", "top-right": "Угорі праворуч", "top-left": "Угорі ліворуч", "top-center": "Угорі посередині" } },
  ru: { label: "Положение уведомлений", hint: "Где появляются всплывающие уведомления Steam, Core и плагинов. Всегда в стороне от верхней панели и подсказок кнопок.", options: { "bottom-right": "Внизу справа", "bottom-center": "Внизу по центру", "bottom-left": "Внизу слева", "top-right": "Вверху справа", "top-left": "Вверху слева", "top-center": "Вверху по центру" } },
  zh: { label: "通知位置", hint: "Steam、Core 和插件 的弹出通知显示的位置。始终避开顶部栏和按键提示。", options: { "bottom-right": "右下", "bottom-center": "底部居中", "bottom-left": "左下", "top-right": "右上", "top-left": "左上", "top-center": "顶部居中" } },
  ja: { label: "通知の表示位置", hint: "Steam・Core・プラグイン のポップアップ通知を表示する場所。上部バーとボタンのヒントには重なりません。", options: { "bottom-right": "右下", "bottom-center": "下部中央", "bottom-left": "左下", "top-right": "右上", "top-left": "左上", "top-center": "上部中央" } },
  ko: { label: "알림 위치", hint: "Steam, Core, 플러그인의 팝업 알림이 표시되는 위치입니다. 항상 상단 막대와 버튼 안내를 피합니다.", options: { "bottom-right": "오른쪽 아래", "bottom-center": "아래쪽 가운데", "bottom-left": "왼쪽 아래", "top-right": "오른쪽 위", "top-left": "왼쪽 위", "top-center": "위쪽 가운데" } },
  hi: { label: "सूचनाओं की जगह", hint: "Steam, Core और प्लगइन की पॉप-अप सूचनाएँ कहाँ दिखें। हमेशा ऊपर की पट्टी और बटन संकेतों से दूर।", options: { "bottom-right": "नीचे दाएँ", "bottom-center": "नीचे बीच में", "bottom-left": "नीचे बाएँ", "top-right": "ऊपर दाएँ", "top-left": "ऊपर बाएँ", "top-center": "ऊपर बीच में" } },
};

export const toastPlaceLanguages = Object.keys(copy);

export function toastPlaceCopy(locale: string): ToastPlaceCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? copy.en;
}
