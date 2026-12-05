// Eternal Core 3.3.11: visible names of the upstream plugin suite say Core (REBRAND.md, "Visible plugin names").
// The plugins keep their IDs and plugin.json names (matched by name for updates and fork protection); only the text a
// user reads changes: the store's titles and the entries those plugins add to Steam's context menu.

export const CORE_PLUGIN_LABELS: Readonly<Record<string, string>> = {
  "Playhub Metadata": "Core Metadata",
  "Playhub Artworks": "Core Artworks",
};

// The visible label for a plugin name: exact matches only, anything else unchanged.
export function corePluginLabel(name: string): string {
  const key = String(name ?? "");
  return Object.prototype.hasOwnProperty.call(CORE_PLUGIN_LABELS, key.trim()) ? CORE_PLUGIN_LABELS[key.trim()] : key;
}

// Rewrites text nodes under `root` whose whole (trimmed) text is a mapped name. At most `limit` text nodes are read.
// Returns how many were changed.
export function relabelTree(root: any, limit = 400, labels: Readonly<Record<string, string>> = CORE_PLUGIN_LABELS): number {
  const doc = root?.ownerDocument ?? root;
  const walkerOf = doc?.createTreeWalker;
  if (typeof walkerOf !== "function") return 0;
  let changed = 0, seen = 0;
  try {
    const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
    for (let node = walker.nextNode(); node && seen < limit; node = walker.nextNode(), seen++) {
      const text = String(node.nodeValue ?? "");
      const key = text.trim();
      const label = Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] : key;
      if (label !== text.trim()) { node.nodeValue = text.replace(text.trim(), label); changed++; }
    }
  } catch { /* Left as the plugin wrote it. */ }
  return changed;
}

// Every open context menu in `doc` (found by `selector`, Steam's contextMenuContents class).
export function relabelContextMenus(doc: any, selector: string | undefined): number {
  if (!doc || !selector) return 0;
  let menus: any[] = [];
  try { menus = Array.from(doc.querySelectorAll(selector)).slice(0, 4); } catch { menus = []; }
  return menus.reduce((sum, menu) => sum + relabelTree(menu), 0);
}

// 3.3.15 (QAM review Q5, approved by Vonn): Decky's plugin list in Quick Access names the suite's plugins as Core does.
// Labels only: folders, plugin IDs and plugin.json names stay (updates and fork protection match those). Applies to
// Quick Access only (the store keeps CORE_PLUGIN_LABELS: its RomM-Dock entry is upstream's, not The Collector).
export const QAM_PLUGIN_LABELS: Readonly<Record<string, string>> = {
  ...CORE_PLUGIN_LABELS,
  "Playhub": "Core",
  "Playhub Notifications": "Core Notifications",
  "RomM-Dock": "The Collector",
};
export function relabelQuickAccess(doc: any, selector: string | undefined): number {
  if (!doc || !selector) return 0;
  let roots: any[] = [];
  try { roots = Array.from(doc.querySelectorAll(selector)).slice(0, 2); } catch { roots = []; }
  return roots.reduce((sum, root) => sum + relabelTree(root, 600, QAM_PLUGIN_LABELS), 0);
}

// 3.4.8 (queue 65, Vonn: most entries in Quick Access's plugin list aren't needed): the plugins Core manages itself are
// not listed in Quick Access. They stay installed and manageable in Core Dashboard > Plugins; Decky's own settings and
// its saved hidden list are never changed. Matched on the plugin's name in Decky's list (plugin.json), whole name only.
export const CORE_MANAGED_PLUGIN_ATTRIBUTE = "data-core-managed-plugin";
export const CORE_MANAGED_QAM_PLUGINS: ReadonlyArray<{ id: string; match: RegExp }> = [
  { id: "css-loader", match: /^css\s*loader$/i },
  { id: "tabmaster", match: /^tab\s*master$/i },
  { id: "weather", match: /^(?:minimal\s+)?weather(?:[\s-]*project)?$/i },
];
export function managedPluginId(name: unknown): string | undefined {
  const key = String(name ?? "").trim();
  return key ? CORE_MANAGED_QAM_PLUGINS.find(entry => entry.match.test(key))?.id : undefined;
}

// Decky's plugin list rows (PluginView: a ButtonItem whose DialogButton holds one flex row of the icon, a div with the
// name and the update badge) whose name is a managed plugin get CORE_MANAGED_PLUGIN_ATTRIBUTE on their DialogButton;
// coreUiStyles.ts hides the row. A text inside a plugin's own page never qualifies: it must be the name div of such a
// row. Returns how many rows are marked.
export function markManagedPluginRows(doc: any, selector: string | undefined, limit = 600): number {
  if (!doc || !selector) return 0;
  let roots: any[] = [];
  try { roots = Array.from(doc.querySelectorAll(selector)).slice(0, 2); } catch { roots = []; }
  let marked = 0;
  for (const root of roots) {
    const wanted = new Set<any>();
    try {
      const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
      let seen = 0;
      for (let node = walker.nextNode(); node && seen < limit; node = walker.nextNode(), seen++) {
        const id = managedPluginId(node.nodeValue);
        if (!id) continue;
        const nameBox = node.parentElement, rowBox = nameBox?.parentElement, button = rowBox?.parentElement;
        if (!nameBox || nameBox.children?.length || !rowBox || !button) continue;
        if (!button.classList?.contains("DialogButton") || button.children?.length !== 1) continue;
        button.setAttribute(CORE_MANAGED_PLUGIN_ATTRIBUTE, id);
        wanted.add(button);
      }
      for (const stale of Array.from(root.querySelectorAll(`[${CORE_MANAGED_PLUGIN_ATTRIBUTE}]`)) as any[]) {
        if (!wanted.has(stale)) stale.removeAttribute(CORE_MANAGED_PLUGIN_ATTRIBUTE);
      }
    } catch { /* The list stays as Decky draws it. */ }
    marked += wanted.size;
  }
  return marked;
}
