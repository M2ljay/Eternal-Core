import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { forkUpdatesCopy } from "./forkUpdatesLocale";
import { forkStatusLine, installForkUpdate, installResultLine, parseForkRows, fill, type ForkRow } from "./forkUpdates";
import { readInstalledPlugins, subscribeInstalledPlugins, subscribePluginProgress } from "./pluginStoreDecky";

// Eternal Core 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): Quick Access > Core > System > Your plugins. One row per installed
// fork of the user's (The Collector, Awesome Mix, Forge, Assemble, Armory): its version and what its releases offer;
// "Update <name> to <version>" when a newer release is out. Core downloads and checks the ZIP (agent), then Decky's own
// install route installs it (forkUpdates.ts). A fork with no release is "No release yet", never an error.
const { PanelSectionRow, ButtonItem, Field } = DFL as any;

export function ForkUpdatesSection({ locale }: { locale: string }) {
  const text = forkUpdatesCopy(locale);
  const [rows, setRows] = React.useState<ForkRow[] | undefined>(undefined);
  const [busy, setBusy] = React.useState<string | undefined>(undefined);
  const [line, setLine] = React.useState<{ text: string; problem: boolean } | undefined>(undefined);
  const load = React.useCallback(async (refresh = false) => {
    try { setRows(parseForkRows(await call<[boolean], unknown>("core_plugin_updates", refresh))); }
    catch { setRows(current => current ?? []); }
  }, []);
  React.useEffect(() => {
    let alive = true;
    void load(false);
    // The agent checks due forks in the background after the first look: read its answer again shortly after.
    const timer = window.setTimeout(() => { if (alive) void load(false); }, 6000);
    // An install Decky finished (or a plugin added or removed) changes what is installed.
    const stopInstalled = subscribeInstalledPlugins(() => { if (alive) void load(false); });
    const stopProgress = subscribePluginProgress(progress => { if (alive && !progress.active) void load(false); });
    return () => { alive = false; window.clearTimeout(timer); stopInstalled(); stopProgress(); };
  }, [load]);
  const update = async (row: ForkRow) => {
    setBusy(row.id);
    setLine({ text: fill(text.updating, { name: row.name }), problem: false });
    try {
      const outcome = await installForkUpdate(row, {
        prepare: id => call<[string], unknown>("core_plugin_update_prepare", id),
        decky: (route, ...args) => {
          const router = (window as any).DeckyBackend;
          if (typeof router?.call !== "function") return Promise.reject(new Error("Decky is not available."));
          return router.call(route, ...args);
        },
        loaded: () => readInstalledPlugins().map(plugin => plugin.name),
        log: entry => console.info(entry),
      });
      setLine({ text: installResultLine(row, outcome, text), problem: !outcome.ok });
    } finally { setBusy(undefined); }
  };
  const check = async () => {
    setBusy("check");
    setLine({ text: text.checking, problem: false });
    try { await load(true); setLine(undefined); } finally { setBusy(undefined); }
  };
  if (rows === undefined) return null;
  return (
    <div data-core-plugin-updates="true">
      {rows.length === 0 ? <PanelSectionRow><Field bottomSeparator="none" label={text.none} /></PanelSectionRow> : null}
      {rows.map(row => (
        <PanelSectionRow key={row.id}>
          {row.state === "update" && row.latestVersion
            ? <ButtonItem bottomSeparator="none" layout="below" disabled={busy !== undefined} description={`${row.name} · ${forkStatusLine(row, text)}`}
                onClick={() => void update(row)}>{fill(text.update, { name: row.name, version: row.latestVersion })}</ButtonItem>
            : <Field bottomSeparator="none" focusable={true} label={row.name} description={forkStatusLine(row, text)} />}
        </PanelSectionRow>
      ))}
      {line ? <PanelSectionRow><div className={`core-plugin-updates-line${line.problem ? " problem" : ""}`} role="status" style={{ fontSize: 13, padding: "4px 0", overflowWrap: "anywhere" }}>{line.text}</div></PanelSectionRow> : null}
      {rows.length > 0 ? <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" disabled={busy !== undefined} description={text.hint} onClick={() => void check()}>{text.checkNow}</ButtonItem>
      </PanelSectionRow> : null}
    </div>
  );
}
