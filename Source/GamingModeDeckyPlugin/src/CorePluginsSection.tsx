import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, coreEdgeBarCss, coreFocus, corePrimaryCss } from "./corePalette";
import { forkUpdatesCopy } from "./forkUpdatesLocale";
import { forkStatusLine, installForkUpdate, installResultLine, parseForkRows, fill, type ForkRow } from "./forkUpdates";
import { readInstalledPlugins, requestDeckyInstall, requestDeckyUninstall, subscribeInstalledPlugins, subscribePluginProgress } from "./pluginStoreDecky";
import { preloadPluginStoreCatalog, fetchLatestRelease } from "./pluginStoreData";
import { resolveInstallArtifact, type CatalogPlugin } from "./pluginStoreCatalog";
import { pluginListRows, type PluginListRow } from "./corePluginsList";
import { dash348Copy, fill348 } from "./core348DashLocale";

// Eternal Core 3.4.8 (queue 35, 69; docs/eternal/QUEUE-3.4.8.md): the Core Dashboard's Plugins page. Every installed
// plugin (corePluginsList.ts), each with its version and state; Update where Core can (the owner's forks from their
// releases, store plugins from the store), Remove through the plugin loader's own uninstall and its confirmation. The
// page's one sentence is said once. Never during a game: installs wait, as on the Updates page.
const { Focusable, DialogButton, Navigation, showModal, ModalRoot } = DFL as any;

// 3.4.15 (QUEUE-3.4.15 item 26, Vonn's decision: no Plugins tab in Quick Access): this page is every plugin's way in. A
// plugin's own panel (what its Quick Access entry held) opens here in a Core dialog ("Open"); the plugin store and the
// plugin loader's settings (its gear in the old tab) are buttons at the top.
export const PLUGIN_STORE_PATH = "/playhub/plugin-store";
export const PLUGIN_LOADER_SETTINGS_PATH = "/decky/settings";
type HubWords = { open: string; store: string; loader: string };
const HUB_WORDS: Record<string, HubWords> = {
  en: { open: "Open", store: "Plugin store", loader: "Plugin settings" }, it: { open: "Apri", store: "Store dei plugin", loader: "Impostazioni plugin" },
  es: { open: "Abrir", store: "Tienda de plugins", loader: "Ajustes de plugins" }, fr: { open: "Ouvrir", store: "Boutique de plugins", loader: "Réglages des plugins" },
  de: { open: "Öffnen", store: "Plugin-Store", loader: "Plugin-Einstellungen" }, pt: { open: "Abrir", store: "Loja de plugins", loader: "Definições de plugins" },
  uk: { open: "Відкрити", store: "Магазин плагінів", loader: "Налаштування плагінів" }, ru: { open: "Открыть", store: "Магазин плагинов", loader: "Настройки плагинов" },
  zh: { open: "打开", store: "插件商店", loader: "插件设置" }, ja: { open: "開く", store: "プラグインストア", loader: "プラグインの設定" },
  ko: { open: "열기", store: "플러그인 스토어", loader: "플러그인 설정" }, hi: { open: "खोलें", store: "प्लगइन स्टोर", loader: "प्लगइन सेटिंग्स" },
};
export function pluginHubWords(locale: string): HubWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return HUB_WORDS[language === "ua" ? "uk" : language] ?? HUB_WORDS.en;
}
// The panel a plugin registered with the loader (its Quick Access content), or undefined.
export function pluginPanel(name: string, state: any = (window as any).DeckyPluginLoader?.deckyState?.publicState?.()): any {
  try { return (state?.plugins ?? []).find((plugin: any) => String(plugin?.name ?? "") === name && plugin?.content)?.content; } catch { return undefined; }
}
function openPluginPanel(name: string) {
  const content = pluginPanel(name);
  if (!content || typeof showModal !== "function") return;
  try {
    showModal(ModalRoot ? <ModalRoot closeModal={() => {}}><div className="ph-plugin-panel" data-core-plugin-panel={name}>{content}</div></ModalRoot> : content);
  } catch { /* The plugin stays where it was. */ }
}
const go = (path: string) => { try { Navigation?.Navigate?.(path); Navigation?.CloseSideMenus?.(); } catch { /* Stays. */ } };

const css = `
.ph-plugins{display:flex;flex-direction:column;gap:14px;max-width:1100px}
.ph-plugins-card{background:transparent;border:0;box-shadow:none;border-radius:0;padding:4px 0 6px;display:flex;flex-direction:column;gap:6px}
.ph-plugins-card h3{margin:0;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.ph-plugins-line{margin:0 0 6px;font-size:15px;line-height:1.45;color:${CORE.steel}}
.ph-plugins-line.problem{color:${CORE.crimsonText}}
.ph-plugins-row{min-height:52px;padding:6px 8px 6px 18px;border-radius:${CORE_RADII.control}px;display:flex;align-items:center;gap:12px;color:${CORE.steel}}
.ph-plugins-row.gpfocus{${coreFocus("row", { important: true })}}
.ph-plugins-name{flex:1 1 auto;min-width:0;font-size:16px;font-weight:600;color:${CORE.white};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ph-plugins-tag{margin-left:8px;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${CORE.hint}}
.ph-plugins-state{flex:0 1 auto;min-width:0;font-size:14px;color:${CORE.hint};text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-plugins-state.update{color:${CORE.crimsonText}}
.ph-plugins-actions{display:flex;gap:6px;flex:none}
.ph-plugins .DialogButton{width:auto!important;min-width:112px!important;height:40px!important;padding:0 14px!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:14px!important}
.ph-plugins .DialogButton.gpfocus,.ph-plugins .DialogButton:focus-visible{${coreFocus("under", { important: true })}}
${corePrimaryCss(".ph-plugins .DialogButton.core-primary", [".ph-plugins .DialogButton.core-primary.gpfocus", ".ph-plugins .DialogButton.core-primary:focus-visible"])}
.ph-plugins .DialogButton[disabled]{opacity:.45}
`;

const gameRunningNow = () => {
  try { return Number((window as any).SteamUIStore?.MainRunningAppID ?? 0) > 0; } catch { return false; }
};

type Row = PluginListRow<ForkRow, CatalogPlugin>;

export function CorePluginsSection({ locale }: { locale: string }) {
  const words = dash348Copy(locale);
  const forkText = forkUpdatesCopy(locale);
  const [installed, setInstalled] = React.useState(() => readInstalledPlugins());
  const [forks, setForks] = React.useState<ForkRow[]>([]);
  const [catalog, setCatalog] = React.useState<CatalogPlugin[]>([]);
  const [busy, setBusy] = React.useState<string | undefined>(undefined);
  const [line, setLine] = React.useState<{ text: string; problem: boolean } | undefined>(undefined);
  const loadForks = React.useCallback(async (refresh = false) => {
    try { setForks(parseForkRows(await call<[boolean], unknown>("core_plugin_updates", refresh))); } catch { /* Keep the rows. */ }
  }, []);
  React.useEffect(() => {
    let alive = true;
    void loadForks(false);
    void preloadPluginStoreCatalog().then(document => { if (alive) setCatalog(Array.isArray(document?.plugins) ? document.plugins : []); }).catch(() => {});
    const reread = () => { if (!alive) return; setInstalled(readInstalledPlugins()); void loadForks(false); };
    const stopInstalled = subscribeInstalledPlugins(reread);
    const stopProgress = subscribePluginProgress(progress => { if (!progress.active) reread(); });
    // The agent checks due forks in the background after the first look: read its answer again shortly after.
    const timer = window.setTimeout(() => { if (alive) void loadForks(false); }, 6000);
    return () => { alive = false; window.clearTimeout(timer); stopInstalled(); stopProgress(); };
  }, [loadForks]);

  const rows = pluginListRows<ForkRow, CatalogPlugin>(installed, forks, catalog);
  const update = async (row: Row) => {
    if (gameRunningNow()) return;
    setBusy(row.key);
    setLine({ text: fill(forkText.updating, { name: row.name }), problem: false });
    try {
      if (row.fork) {
        const outcome = await installForkUpdate(row.fork, {
          prepare: id => call<[string], unknown>("core_plugin_update_prepare", id),
          decky: (route, ...args) => {
            const router = (window as any).DeckyBackend;
            if (typeof router?.call !== "function") return Promise.reject(new Error("unavailable"));
            return router.call(route, ...args);
          },
          loaded: () => readInstalledPlugins().map(plugin => plugin.name),
          log: entry => console.info(entry),
        });
        setLine({ text: installResultLine(row.fork, outcome, forkText), problem: !outcome.ok });
      } else if (row.catalog) {
        const plugin = row.catalog;
        const release = plugin.catalogSource === "decky-store" ? null : await fetchLatestRelease(plugin.repository).catch(() => null);
        const artifact = resolveInstallArtifact(plugin, release);
        if (!artifact) { setLine({ text: fill(forkText.failed, { name: row.name }), problem: true }); return; }
        await requestDeckyInstall(plugin, artifact, readInstalledPlugins());
        setLine(undefined);
      }
    } catch { setLine({ text: fill(forkText.failed, { name: row.name }), problem: true }); }
    finally { setBusy(undefined); }
  };
  // The plugin loader asks before it removes anything (its own confirmation dialog).
  const remove = (row: Row) => {
    try { requestDeckyUninstall(row.installedName, row.name, words.remove, fill348(words.removeBody, { name: row.name })); }
    catch { setLine({ text: fill348(words.removeFailed, { name: row.name }), problem: true }); }
  };
  const check = async () => {
    setBusy("check");
    setLine({ text: forkText.checking, problem: false });
    try { await loadForks(true); setLine(undefined); } finally { setBusy(undefined); }
  };
  const inGame = gameRunningNow();
  const stateLine = (row: Row) => row.fork ? forkStatusLine(row.fork, forkText)
    : [row.version ? fill(forkText.installed, { version: row.version }) : "", row.update ? fill(forkText.available, { version: row.update.version }) : "", row.disabled ? words.off : ""].filter(Boolean).join(" · ");
  const hub = pluginHubWords(locale);
  return <Focusable className="ph-plugins" flow-children="column" data-core-plugins="all">
    <style>{css}</style>
    <Focusable className="ph-plugins-actions" flow-children="row" data-core-plugins-hub="true">
      <DialogButton data-core-plugins-store="true" onClick={() => go(PLUGIN_STORE_PATH)}>{hub.store}</DialogButton>
      <DialogButton data-core-plugins-loader="true" onClick={() => go(PLUGIN_LOADER_SETTINGS_PATH)}>{hub.loader}</DialogButton>
    </Focusable>
    <section className="ph-plugins-card" data-core-plugins-list="true">
      <h3>{words.installed}</h3>
      <p className="ph-plugins-line">{forkText.hint}</p>
      {rows.length === 0 ? <p className="ph-plugins-line">{words.none}</p> : null}
      <Focusable flow-children="column">
        {rows.map(row => <Focusable key={row.key} className="ph-plugins-row" flow-children="row" data-core-plugin={row.key} data-core-plugin-kind={row.kind}>
          <span className="ph-plugins-name">{row.name}{row.kind === "fork" ? <span className="ph-plugins-tag">{words.yours}</span> : null}</span>
          <span className={`ph-plugins-state${row.update ? " update" : ""}`}>{stateLine(row)}</span>
          <Focusable className="ph-plugins-actions" flow-children="row">
            {pluginPanel(row.installedName) ? <DialogButton data-core-plugin-open={row.key} onClick={() => openPluginPanel(row.installedName)}>{hub.open}</DialogButton> : null}
            {row.update ? <DialogButton className="core-primary" disabled={busy !== undefined || inGame} onClick={() => void update(row)}>{words.update}</DialogButton> : null}
            {row.removable ? <DialogButton disabled={busy !== undefined} onClick={() => remove(row)}>{words.remove}</DialogButton> : null}
          </Focusable>
        </Focusable>)}
      </Focusable>
      {line ? <p className={`ph-plugins-line${line.problem ? " problem" : ""}`} role="status">{line.text}</p> : null}
      <Focusable className="ph-plugins-actions" flow-children="row">
        <DialogButton disabled={busy !== undefined} onClick={() => void check()}>{forkText.checkNow}</DialogButton>
      </Focusable>
    </section>
  </Focusable>;
}
