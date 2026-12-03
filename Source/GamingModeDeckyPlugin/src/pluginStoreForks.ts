import { CatalogPlugin, InstalledPlugin, findInstalledPlugin, normalizePluginIdentity } from "./pluginStoreCatalog";
import protectedForksData from "../../Shared/ProtectedPluginForks.json";

// Eternal Core: the user's own plugin forks (Source/Shared/ProtectedPluginForks.json, shared with the
// desktop app). Decky reports only an installed plugin's name and version, so a fork is recognised by
// its plugin name plus, where the rule has them, a version marker such as "-win." or "-anygame".
export interface ProtectedFork {
  id: string;
  displayName: string;
  repository: string;
  repositoryAliases: string[];
  supersedes: string[];
  folders: string[];
  pluginNames: string[];
  versionMarkers: string[];
  // 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): the fork's own release channel. `folder` is the release ZIP's single top
  // folder, `pluginName` the name in its plugin.json, `releaseAsset` the asset stem (Eternal-Mix -> Eternal-Mix-1.2.0.zip).
  // Empty strings: no release channel. `legacyFolders`: folders the fork used before its rename.
  folder: string;
  pluginName: string;
  releaseAsset: string;
  legacyFolders: string[];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
}

export function parseProtectedForks(document: unknown): ProtectedFork[] {
  const root = document as { schemaVersion?: unknown; forks?: unknown } | null;
  if (!root || root.schemaVersion !== 1 || !Array.isArray(root.forks)) throw new Error("Unsupported protected fork list.");
  return root.forks.map((item: any) => ({
    id: String(item?.id ?? ""),
    displayName: String(item?.displayName ?? ""),
    repository: String(item?.repository ?? ""),
    repositoryAliases: strings(item?.repositoryAliases),
    supersedes: strings(item?.supersedes),
    folders: strings(item?.folders),
    pluginNames: strings(item?.pluginNames),
    versionMarkers: strings(item?.versionMarkers),
    folder: typeof item?.folder === "string" ? item.folder.trim() : "",
    pluginName: typeof item?.pluginName === "string" ? item.pluginName.trim() : "",
    releaseAsset: typeof item?.releaseAsset === "string" ? item.releaseAsset.trim() : "",
    legacyFolders: strings(item?.legacyFolders),
  })).filter((fork) => fork.id && fork.repository);
}

export const PROTECTED_FORKS: readonly ProtectedFork[] = parseProtectedForks(protectedForksData);

export function protectedForkFor(
  plugin: InstalledPlugin,
  forks: readonly ProtectedFork[] = PROTECTED_FORKS,
): ProtectedFork | undefined {
  const name = normalizePluginIdentity(plugin.name);
  const version = plugin.version.toLocaleLowerCase("en-US");
  // 3.4.2: the fork's own plugin name (what its releases install) needs no version marker, unless another fork lists it.
  const own = forks.find((fork) => fork.pluginName && normalizePluginIdentity(fork.pluginName) === name &&
    !forks.some((other) => other !== fork && other.pluginNames.some((candidate) => normalizePluginIdentity(candidate) === name)));
  if (own) return own;
  return forks.find((fork) =>
    fork.pluginNames.some((candidate) => normalizePluginIdentity(candidate) === name) &&
    (!fork.versionMarkers.length || fork.versionMarkers.some((marker) => version.includes(marker.toLocaleLowerCase("en-US")))));
}

/** True when installing or updating this catalogue entry could replace one of the user's forks. */
export function isShieldedByInstalledFork(
  plugin: CatalogPlugin,
  installed: InstalledPlugin[],
  forks: readonly ProtectedFork[] = PROTECTED_FORKS,
): boolean {
  const repository = String(plugin.repository ?? "").toLocaleLowerCase("en-US");
  const current = findInstalledPlugin(plugin, installed);
  if (current && protectedForkFor(current, forks)) return true;
  return installed.some((entry) => {
    const fork = protectedForkFor(entry, forks);
    return Boolean(fork && [fork.repository, ...fork.repositoryAliases, ...fork.supersedes]
      .some((value) => value.toLocaleLowerCase("en-US") === repository));
  });
}

// 3.4.2 (Mark IV): LoZazaMastro's plugins Core no longer offers. Playhub Artworks is superseded by Armory (the user's
// fork) and Playhub Metadata is retired; Core Health offers to put an installed copy away. Same list as the desktop
// app's PluginCatalogService.RetiredCatalogRepositories.
export const RETIRED_REPOSITORIES: readonly string[] = ["LoZazaMastro/Playhub-Artworks", "LoZazaMastro/Playhub-Metadata"];

export function isRetiredPlugin(plugin: CatalogPlugin): boolean {
  const repository = String(plugin.repository ?? "").toLocaleLowerCase("en-US");
  return RETIRED_REPOSITORIES.some((value) => value.toLocaleLowerCase("en-US") === repository);
}

/** Catalogue without the entries that an installed fork replaces (the fork itself stays as installed-only), and
 *  without the retired ones. */
export function withoutShieldedPlugins(
  plugins: CatalogPlugin[],
  installed: InstalledPlugin[],
  forks: readonly ProtectedFork[] = PROTECTED_FORKS,
): CatalogPlugin[] {
  return plugins.filter((plugin) => !isRetiredPlugin(plugin) && !isShieldedByInstalledFork(plugin, installed, forks));
}
