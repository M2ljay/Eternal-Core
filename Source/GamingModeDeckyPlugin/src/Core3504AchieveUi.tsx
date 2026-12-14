// Eternal Core 3.5.4 (Mark V, docs/eternal/CORE-UI.md "3.5.4 Achievement sources"): the Steam-bound half of the console
// achievement sources (rules and data shapes: core3504Achieve.ts). Here:
// - installLocalAchievements: the toast poller (only while a non-Steam shortcut runs), the ROM page card (The Collector's
//   game page registry, window.__eternalGamePage, like Core's How long to beat card) and the tour's state.
// - AchievementSourcesSettings: Settings > Notifications' "Console achievements" section (on/off, what was found, each
//   emulator's own pop-ups, the Achievement Companion note with one press to the plugin list, linked accounts: off).
// - localHomeRows: Home > Achievements' rows from these sources (CoreAchievementsTab.tsx).
// Nothing here writes an emulator file itself: the pop-up switch goes through the backend's backup leg.

import { SP_REACT as React, DFL } from "./decky";
import { call } from "./controlBackend";
import { toastWords } from "./core3501Locale";
import { RARITY_ATTRIBUTE, rarityCss, rarityStyle } from "./coreRarity";
import {
  companionLoaded, noteState3504, noteToasts3504, companionNoteWanted, gameForPage, gradeTier, homeProgress, homeUnlocks, installLocalToasts, lastLocalSummary,
  readLocalSummary, shortcutFor, PLUGIN_LIST_PATH, SOURCE_CHIPS, type LocalGame, type LocalSummary, type LocalToaster, type ToastWords3504, type HomeUnlock, type HomeProgress,
} from "./core3504Achieve";
import { achieveWords3504, fill3504 } from "./core3504AchieveLocale";

const { Focusable, ToggleField, ButtonItem, Navigation } = DFL as any;
const SHORTCUT_BASE = 0x80000000;
const backend = (method: string, ...args: unknown[]) => call(method, ...args) as Promise<any>;

// ---- shared state (the tour reads it) ----
let toaster: LocalToaster | undefined;
let lastState: any;
const listeners = new Set<() => void>();
const notify = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } } };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function shortcuts(): Array<{ appid: number; name: string }> {
  try {
    const all = (window as any).appStore?.allApps;
    const list: any[] = Array.isArray(all) ? all : all && typeof all.values === "function" ? Array.from(all.values()) : [];
    return list.filter(app => Number(app?.appid) >= SHORTCUT_BASE).slice(0, 5000).map(app => ({ appid: Number(app.appid), name: String(app.display_name ?? "") }));
  } catch { return []; }
}
const shortcutRunning = () => {
  try {
    const appid = Number((window as any).SteamUIStore?.MainRunningAppID ?? 0);
    if (!(appid > 0)) return false;
    if (appid >= SHORTCUT_BASE) return true;
    return (window as any).appStore?.GetAppOverviewByAppID?.(appid)?.BIsShortcut?.() === true;
  } catch { return false; }
};

export async function refreshLocalSummary(force = false): Promise<LocalSummary> {
  const summary = await readLocalSummary(method => backend(method), Date.now(), force);
  notify();
  return summary;
}

// Home > Achievements: these sources' unlocks and games in progress, each matched to its shortcut (cover and page).
export async function localHomeRows(): Promise<{ recent: HomeUnlock[]; closest: HomeProgress[] }> {
  try {
    const summary = await refreshLocalSummary();
    if (!summary.enabled) return { recent: [], closest: [] };
    const list = shortcuts();
    const appIdOf = (title: string) => shortcutFor(title, list);
    return { recent: homeUnlocks(summary, appIdOf), closest: homeProgress(summary, appIdOf) };
  } catch { return { recent: [], closest: [] }; }
}

// ---- the ROM page card ----

const CARD_CSS = `
.core-trophies3504{display:flex;flex-direction:column;gap:6px;padding:4px 0}
.core-trophies3504-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;color:#D6DCE4;font-size:13.6px}
.core-trophies3504-chip{display:inline-block;margin-right:8px;padding:0 6px;border-radius:4px;background:#2A2F36;color:#D6DCE4;font-size:11px;font-weight:600;letter-spacing:.08em;line-height:18px}
.core-trophies3504-track{height:3px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden}
.core-trophies3504-track i{display:block;height:3px;background:#E0314A}
.core-trophies3504-row{display:flex;align-items:center;gap:10px;min-height:40px;padding:6px 10px 6px 20px;border-radius:6px;background:transparent;outline:none;color:#FFFFFF;font-size:13.6px}
.core-trophies3504-row.gpfocus,.core-trophies3504-row:focus-visible{background:#4B545D}
.core-trophies3504-row small{display:block;color:#9AA4AE;font-size:12px;margin-top:2px}
${rarityCss(".core-trophies3504-row")}
`;

function pillLabel(tier: string, locale: string): string {
  const words = toastWords(locale);
  return tier === "rare" ? words.rare : tier === "ultra" ? `✦ ${words.ultra}` : tier === "mastered" ? `✦ ${words.mastered}` : "";
}

export function CoreLocalTrophiesCard({ name, platform, locale }: { name: string; platform?: string; locale: string }) {
  const words = achieveWords3504(locale);
  const [summary, setSummary] = React.useState<LocalSummary | undefined>(() => lastLocalSummary());
  React.useEffect(() => { let alive = true; void refreshLocalSummary().then(next => { if (alive) setSummary(next); }); return () => { alive = false; }; }, [name]);
  const game: LocalGame | undefined = summary ? gameForPage(summary, { name, platform }) : undefined;
  if (!game) return null;
  const pct = game.total ? Math.floor(game.unlocked / game.total * 100) : 0;
  // Unlocked first (newest first), then the rest; at most 24 rows on the card.
  const rows = [...game.items].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.at - a.at).slice(0, 24);
  const lastAt = game.lastAt;
  return <div className="core-trophies3504" data-core-trophies3504={game.source}>
    <style>{CARD_CSS}</style>
    <div className="core-trophies3504-head"><span><span className="core-trophies3504-chip">{SOURCE_CHIPS[game.source]}</span>{words.cardTitle}</span>
      <span>{fill3504(words.cardLine, { earned: game.unlocked, total: game.total, pct })}</span></div>
    <div className="core-trophies3504-track"><i style={{ width: `${pct}%` }} /></div>
    <Focusable flow-children="column">
      {rows.map(item => {
        const tier = item.unlocked ? gradeTier(item, game.mastered && !game.platinum && item.at === lastAt) : "progress";
        const pill = rarityStyle(tier).pill ? pillLabel(tier, locale) : "";
        return <Focusable key={`${game.setId}-${item.id}`} className="core-trophies3504-row" focusable={true} {...{ [RARITY_ATTRIBUTE]: tier }}>
          <span className="core-rarity-bar" aria-hidden="true" />
          <div>{item.title || words.hiddenRow}{pill ? <span className="core-rarity-pill">{pill}</span> : null}
            {item.description ? <small>{item.description}</small> : null}</div>
        </Focusable>;
      })}
    </Focusable>
  </div>;
}

const CARD_ID = "core.trophies3504";
function registerRomCard(): () => void {
  let unregister: (() => void) | undefined;
  const register = () => {
    try {
      const registry = (window as any).__eternalGamePage;
      if (!registry || typeof registry.register !== "function") return;
      unregister?.();
      unregister = registry.register({
        id: CARD_ID, kind: "overviewCard", order: 60,
        label: (locale: string) => achieveWords3504(locale).cardTitle,
        isAvailable: (ctx: any) => { const summary = lastLocalSummary(); return !!summary?.enabled && !!gameForPage(summary, { name: String(ctx?.name ?? ""), platform: String(ctx?.platformSlug ?? "") }); },
        subscribe,
        render: (ctx: any) => <CoreLocalTrophiesCard key={`core-trophies3504-${ctx?.romId}`} name={String(ctx?.name ?? "")} platform={String(ctx?.platformSlug ?? "")} locale={String(ctx?.locale ?? "en")} />,
      });
    } catch (error) { console.info(`[Core] console achievements: the ROM page did not take Core's card (${String(error)})`); }
  };
  register();
  const onReady = () => register();
  try { window.addEventListener("eternal_game_page_ready", onReady); } catch { /* No events. */ }
  return () => {
    try { window.removeEventListener("eternal_game_page_ready", onReady); } catch { /* Gone. */ }
    try { unregister?.(); } catch { /* Gone. */ }
  };
}

// ---- install ----

export function installLocalAchievements(locale: () => string, show: (payload: Record<string, any>) => unknown): () => void {
  const words = (): ToastWords3504 => {
    const t = toastWords(locale()), a = achieveWords3504(locale());
    return { trophyUnlocked: a.trophyUnlocked, achievementUnlocked: a.achievementUnlocked, rare: t.rare, ultra: t.ultra, mastered: t.mastered, gamerscore: a.gamerscore };
  };
  toaster = installLocalToasts({
    poll: () => backend("core_achsrc_poll"), shortcutRunning, show, words,
    every: { start: (callback, ms) => window.setInterval(callback, ms), stop: handle => window.clearInterval(handle) },
    log: line => console.info(line),
  });
  const live = toaster;
  noteToasts3504(() => live.stats());
  const stopCard = registerRomCard();
  // The summary and the state once at start (the card's availability, the tour), then when Home reads it.
  const first = window.setTimeout(() => {
    void refreshLocalSummary().catch(() => undefined);
    void backend("core_achsrc_state").then(state => { lastState = state; noteState3504(state); notify(); }).catch(() => undefined);
  }, 8000);
  return () => { window.clearTimeout(first); toaster?.stop(); toaster = undefined; noteToasts3504(undefined); stopCard(); };
}


// ---- Settings > Notifications: Console achievements ----

const deckyState = () => { try { return (window as any).DeckyPluginLoader?.deckyState?.publicState?.(); } catch { return undefined; } };

function Note({ text, children }: { text: string; children?: any }) {
  return <div data-core-achsrc-note="" style={{ margin: "8px 2px 12px", padding: "10px 12px", background: "#1A1D21", borderLeft: "3px solid #E0314A", color: "#C9D1D9", fontSize: 13, lineHeight: 1.4 }}>{text}{children}</div>;
}

export function AchievementSourcesSettings({ locale }: { locale: string }) {
  const words = achieveWords3504(locale);
  const [state, setState] = React.useState<any>(lastState);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState("");
  const read = () => void backend("core_achsrc_state").then(next => { lastState = next; noteState3504(next); setState(next); notify(); }).catch(() => undefined);
  React.useEffect(() => { read(); }, []);
  const localOn = state?.settings?.local !== false;
  const loaded = companionLoaded(deckyState()) || (state?.companion?.installed === true && !deckyState());
  const saveLocal = (on: boolean) => void backend("core_achsrc_save", { local: on }).then(() => { read(); void refreshLocalSummary(true); }).catch(() => undefined);
  const popups = (id: string, name: string, mute: boolean) => {
    setBusy(id);
    void backend("core_achsrc_popups", id, mute, 1).then(answer => {
      const reason = String(answer?.reason ?? "");
      setMessage(answer?.ok ? fill3504(mute ? words.muteDone : words.showDone, { name })
        : reason === "not-while-running" ? words.notWhileRunning : reason === "no-switch" ? fill3504(words.noSwitch, { name }) : words.failed);
      read();
    }).catch(() => setMessage(words.failed)).finally(() => setBusy(""));
  };
  const emulators: any[] = Array.isArray(state?.emulators) ? state.emulators : [];
  return <div className="ph-core-fold" data-core-settings-achsrc3504="">
    <div className="ph-core-subhead">{words.section}</div>
    <div className="ph-core-fold-hint" style={{ margin: "0 2px 6px", color: "#A9B2BC", fontSize: 13 }}>{words.sectionHint}</div>
    <ToggleField bottomSeparator="none" label={words.local} description={words.localHint} checked={localOn} onChange={saveLocal} />
    {companionNoteWanted(localOn, loaded) && <Note text={words.companion}>
      <div style={{ marginTop: 8 }}><ButtonItem layout="below" bottomSeparator="none" onClick={() => { try { Navigation?.Navigate?.(PLUGIN_LIST_PATH); Navigation?.CloseSideMenus?.(); } catch { /* Stay. */ } }}>{words.companionButton}</ButtonItem></div>
    </Note>}
    {emulators.map(row => {
      const name = String(row?.name ?? row?.id ?? "");
      const status = row?.found ? (row?.running ? words.running : words.found) : words.notFound;
      const canSwitch = row?.found && (row?.popups === "shown" || row?.popups === "muted");
      return <ToggleField key={`achsrc-${row?.id}`} bottomSeparator="none" label={`${fill3504(words.mute, { name })}`} description={`${status}. ${words.muteHint}`}
        checked={row?.popups === "muted"} disabled={!localOn || !canSwitch || busy === row?.id || row?.running === true}
        onChange={(on: boolean) => popups(String(row?.id), name, on)} />;
    })}
    {message && <Note text={message} />}
    <ToggleField bottomSeparator="none" label={words.online} description={words.onlineHint} checked={false} disabled={true} onChange={() => undefined} />
  </div>;
}
