import { DFL, SP_REACT as React, routerHook } from "./decky";
import { openWalkthrough } from "./coreGamePage";
import { walkthroughUrl } from "./coreGameView";
import { isOverlayView, runningGame, walkthroughGameName, watchWalkthroughHistory } from "./coreWalkthroughMenu";

// Eternal Core 3.3.15 (in-game review I4; 3.3.13 item 24, owed): a "Walkthrough on YouTube" button on a game's Guides
// page. Steam's Guides page is patched through its route (Decky's routerHook.addPatch); the page itself is left as it
// is and the button floats at its top right, in Core's look, as a gamepad-focusable Focusable. The route path differs
// between Steam builds and was never captured in a snapshot, so each known form is patched (a path Steam does not use
// is never rendered). The game is the route's own app id, else the game running (Guides from the in-game menu); its
// title comes from Steam's app store; only the title goes into the URL (walkthroughUrl, coreGameView.ts).
const { Focusable, DialogButton } = DFL as any;

export const GUIDES_ROUTES = ["/library/app/:appid/guides", "/app/:appid/guides", "/guides/:appid", "/library/app/:appid/guides/:tab"];
export const GUIDES_BUTTON_CLASS = "core-guides-walkthrough";

// 3.4.18 (V25, Vonn): one word, "Walkthrough", in every language (the menu row and the Guides page's button).
const WORDS: Record<string, string> = {
  en: "Walkthrough", it: "Soluzione", es: "Solución", fr: "Soluce", de: "Komplettlösung",
  pt: "Detonado", ru: "Прохождение", uk: "Проходження", zh: "攻略", ja: "攻略",
  ko: "공략", hi: "वॉकथ्रू",
};
export function walkthroughLabel(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// The game a Guides page is for: the route's app id, else the running game.
export function guidesAppId(params: any, running: unknown): number | undefined {
  const fromRoute = Number(params?.appid);
  if (Number.isInteger(fromRoute) && fromRoute > 0) return fromRoute;
  const live = Number(running);
  return Number.isInteger(live) && live > 0 ? live : undefined;
}

function appTitle(appId: number | undefined): string {
  if (!appId) return "";
  try { return String((globalThis as any).appStore?.GetAppOverviewByAppID?.(appId)?.display_name ?? "").trim(); } catch { return ""; }
}

function WalkthroughButton({ locale }: { locale: () => string }) {
  let params: any;
  try { params = (DFL as any).useParams?.(); } catch { params = undefined; }
  const running = (globalThis as any).SteamUIStore?.MainRunningAppID;
  const title = appTitle(guidesAppId(params, running));
  if (!title) return null;
  return (
    <Focusable className={GUIDES_BUTTON_CLASS} style={{ position: "absolute", top: 12, right: 38, zIndex: 20 }}>
      <DialogButton onClick={() => openWalkthrough(title)} style={{ minWidth: 0, width: "auto", padding: "0 16px" }}>{walkthroughLabel(locale())}</DialogButton>
    </Focusable>
  );
}

export function installGuidesWalkthrough(locale: () => string): () => void {
  const patches: Array<[string, any]> = [];
  for (const path of GUIDES_ROUTES) {
    try {
      const patch = routerHook?.addPatch?.(path, (props: any) => ({
        ...props,
        children: <>{props.children}<WalkthroughButton locale={locale} /></>,
      }));
      if (patch) patches.push([path, patch]);
    } catch { /* That route form is not patched. */ }
  }
  return () => { for (const [path, patch] of patches.splice(0)) { try { routerHook?.removePatch?.(path, patch); } catch { /* Gone. */ } } };
}

// 3.3.17: "Walkthrough on YouTube" in Steam's in-game menu (coreMenuEntries.ts walkthroughMenuEntry draws the row,
// coreWalkthroughMenu.ts reads its navigation). Every second, each Steam window (Big Picture's, the game overlay's) gets
// its history watched once; a navigation to the row's route opens the search for the running game, and only while one
// runs. A non-Steam shortcut's name loses its platform suffix ("Persona 4 (PS2)" searches for "Persona 4").
export const WALKTHROUGH_WATCH_MS = 1000;
export function walkthroughSearchName(game: { appId: number; name: string } | undefined): string {
  if (!game) return "";
  return game.appId >= 0x80000000 ? walkthroughGameName(game.name) : game.name;
}
export function installWalkthroughMenu(documents: () => any[], host: any = globalThis): () => void {
  const undo: Array<() => void> = [];
  // 3.5.1 (BF2): from a game overlay's window the page is never opened over the game: Core's web hand-off (published by
  // coreInGameRuntime.ts) steps the overlay back to the game, brings Big Picture forward and opens the page there.
  const open = (view?: any): boolean => {
    const name = walkthroughSearchName(runningGame(host));
    if (!name) return false;
    const handoff = (() => { try { return host[Symbol.for("core.inGame.webHandoff.v1")]; } catch { return undefined; } })();
    if (typeof handoff === "function" && isOverlayView(view)) { try { handoff(walkthroughUrl(name), "Walkthrough (menu row)"); return true; } catch { return false; } }
    openWalkthrough(name);
    return false;
  };
  const watch = () => {
    let docs: any[] = [];
    try { docs = documents() ?? []; } catch { docs = []; }
    for (const doc of docs) {
      try { const stop = watchWalkthroughHistory(doc?.defaultView, open); if (stop) undo.push(stop); } catch { /* Next window. */ }
    }
  };
  watch();
  const timer = setInterval(watch, WALKTHROUGH_WATCH_MS);
  return () => { clearInterval(timer); for (const stop of undo.splice(0)) { try { stop(); } catch { /* Gone. */ } } };
}

// 3.4.19: the ROM game column's Achievements row (Steam's own word for it in each of Core's languages).
const ACHIEVEMENTS: Record<string, string> = { en: "Achievements", it: "Obiettivi", es: "Logros", fr: "Succès", de: "Errungenschaften", pt: "Conquistas",
  uk: "Досягнення", ru: "Достижения", zh: "成就", ja: "実績", ko: "도전 과제", hi: "उपलब्धियाँ" };
export function romAchievementsLabel(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return ACHIEVEMENTS[language === "ua" ? "uk" : language] ?? ACHIEVEMENTS.en;
}
// 3.4.22 (Z34): the ROM game column's Guides row (Steam's own word for its Guides page in each of Core's languages).
const GUIDES: Record<string, string> = { en: "Guides", it: "Guide", es: "Guías", fr: "Guides", de: "Anleitungen", pt: "Guias",
  uk: "Посібники", ru: "Руководства", zh: "指南", ja: "ガイド", ko: "가이드", hi: "गाइड" };
export function romGuidesLabel(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return GUIDES[language === "ua" ? "uk" : language] ?? GUIDES.en;
}
