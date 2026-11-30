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
