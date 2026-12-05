// Eternal Core 3.4.8 (queue 69): the Core Dashboard's Plugins page lists every installed plugin, not only the owner's
// forks. One row per plugin as the plugin loader reports it (its own list in the frontend), with what Core can do:
//
//   - the owner's forks (Source/Shared/ProtectedPluginForks.json, answered by core_plugin_updates) update from their own
//     releases, as the Updates page does (forkUpdates.ts);
//   - a plugin from Core's store catalog updates through the store's install path when the catalog has a newer version
//     (never a fork: the store never replaces one, pluginStoreForks.ts);
//   - anything else is listed with its version only.
//
// Every row but Core's own plugin can be removed, always through the plugin loader's own uninstall and its confirmation
// (pluginStoreDecky.ts requestDeckyUninstall). Core itself is updated on the Updates page and never listed here.
// Pure: tests/core348dash.test.mjs.

export type InstalledEntry = { name: string; version: string; disabled?: boolean };
export type ForkEntry = { id: string; name: string; state: string; pluginName: string; installedName: string; latestVersion?: string };
export type CatalogEntry = { name: string; installFolder?: string; aliases?: string[]; version: string };

export type PluginListRow<F extends ForkEntry = ForkEntry, C extends CatalogEntry = CatalogEntry> = {
  key: string; name: string; installedName: string; version: string; disabled: boolean;
  kind: "fork" | "store" | "other";
  update?: { version: string };
  fork?: F; catalog?: C;
  removable: boolean;
};

// Core's own plugin (its plugin.json name stays "Playhub" until its Phase 2 layer: docs/eternal/REBRAND.md).
export const CORE_PLUGIN_NAMES: readonly string[] = ["Playhub", "Core"];

const identity = (value: unknown) => String(value ?? "").trim().toLocaleLowerCase("en-US").replace(/[\s_-]+/g, "");

function newer(candidate: string, current: string): boolean {
  const parse = (value: string) => String(value || "").replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map(part => Number.parseInt(part, 10));
  const a = parse(candidate), b = parse(current);
  if (a.some(Number.isNaN) || b.some(Number.isNaN)) return false;
  for (let index = 0; index < 3; index += 1) {
    const left = a[index] ?? 0, right = b[index] ?? 0;
    if (left !== right) return left > right;
  }
  return false;
}

export function pluginListRows<F extends ForkEntry, C extends CatalogEntry>(installed: readonly InstalledEntry[], forks: readonly F[], catalog: readonly C[]): PluginListRow<F, C>[] {
  const rows: PluginListRow<F, C>[] = [];
  const seen = new Set<string>();
  for (const plugin of installed ?? []) {
    const name = String(plugin?.name ?? "").trim();
    const key = identity(name);
    if (!name || seen.has(key) || CORE_PLUGIN_NAMES.some(core => identity(core) === key)) continue;
    seen.add(key);
    const version = String(plugin.version ?? "").trim();
    const fork = (forks ?? []).find(row => [row.pluginName, row.installedName, row.name].some(candidate => identity(candidate) === key));
    if (fork) {
      rows.push({ key, name: fork.name || name, installedName: name, version, disabled: plugin.disabled === true, kind: "fork", fork, removable: true,
        ...(fork.state === "update" && fork.latestVersion ? { update: { version: fork.latestVersion } } : {}) });
      continue;
    }
    const store = (catalog ?? []).find(entry => [entry.name, entry.installFolder, ...(entry.aliases ?? [])].some(candidate => candidate && identity(candidate) === key));
    rows.push({ key, name, installedName: name, version, disabled: plugin.disabled === true, kind: store ? "store" : "other", removable: true,
      ...(store ? { catalog: store } : {}),
      ...(store && version && store.version && newer(store.version, version) ? { update: { version: store.version.replace(/^v/i, "") } } : {}) });
  }
  // Waiting updates first, then by name.
  return rows.sort((left, right) => Number(!!right.update) - Number(!!left.update) || left.name.localeCompare(right.name, "en-US", { sensitivity: "base" }));
}
