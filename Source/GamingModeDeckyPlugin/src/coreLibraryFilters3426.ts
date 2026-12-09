// Eternal Core 3.4.26 (AN2, AO 4; Vonn's TV photo 06c2bf8c-image.jpg): Steam's Library Filters dialog (the Library
// footer's Filter button) in Core's look. No tour capture holds the dialog (the 3.4.26 tour adds the step
// "library-filters") and no class map Core reads names it, so it is found by what it holds when it mounts: a dialog
// opened on the Library with a list of checkboxes or radio rows (Steam Deck Compatibility's four radio rows, Players /
// Play state / Store features checkboxes). The mark (LIBRARY_FILTERS_ATTRIBUTE and LIBRARY_FILTERS_CLASS on the dialog's
// root) is written in the MutationObserver's callback, a microtask that runs before the frame is painted, and the
// root's own hashed classes are learned (coreLearnedClasses.ts learnLibraryFilters) so the stylesheet styles it from the
// first frame afterwards. coreUiStyles.ts (library-filters-3426) holds the look. Self-contained except the learner.
import { learnLibraryFilters } from "./coreLearnedClasses";

export const LIBRARY_FILTERS_ATTRIBUTE = "data-core-library-filters";
export const LIBRARY_FILTERS_CLASS = "core-library-filters";
export const LIBRARY_FILTERS_MIN_CONTROLS = 3;
// What a dialog's root is (Steam's unhashed globals) and what a control is.
export const FILTERS_DIALOG_ROOTS = '.ModalPosition_Content, .DialogContent, .GamepadDialogContent, [role="dialog"], [role="alertdialog"]';
export const FILTERS_CONTROLS = '.DialogCheckbox, [role="checkbox"], input[type="checkbox"], [role="radio"], input[type="radio"], .DialogRadioButton';

// Whether `root` (a dialog) is the Library Filters dialog: opened on the Library (not a game page, not Home) and holding
// at least LIBRARY_FILTERS_MIN_CONTROLS checkboxes or radio rows. Pure on the element and route given.
export function isLibraryFiltersDialog(root: any, route: string): boolean {
  if (!/^\/library(?!\/home|\/app)/.test(String(route ?? ""))) return false;
  try { return (root?.querySelectorAll?.(FILTERS_CONTROLS)?.length ?? 0) >= LIBRARY_FILTERS_MIN_CONTROLS; } catch { return false; }
}

// The dialog root of an added node: the node itself when it is one, else its first root inside.
export function dialogRootOf(node: any): any {
  try {
    if (!node || node.nodeType !== 1) return undefined;
    if (node.matches?.(FILTERS_DIALOG_ROOTS)) return node;
    return node.querySelector?.(FILTERS_DIALOG_ROOTS) ?? undefined;
  } catch { return undefined; }
}

export function markLibraryFilters(root: any): boolean {
  try {
    if (!root || root.hasAttribute?.(LIBRARY_FILTERS_ATTRIBUTE)) return false;
    root.setAttribute(LIBRARY_FILTERS_ATTRIBUTE, "");
    root.classList?.add?.(LIBRARY_FILTERS_CLASS);
    learnLibraryFilters(root);
    return true;
  } catch { return false; }
}

// Watches one document; answers a stop function. `route` reads Big Picture's route at the time of the mutation.
export function watchLibraryFilters(doc: any, route: () => string): () => void {
  const view = doc?.defaultView;
  if (!view?.MutationObserver || !doc?.body) return () => {};
  const check = (node: any) => {
    const root = dialogRootOf(node);
    if (root && isLibraryFiltersDialog(root, route())) markLibraryFilters(root);
  };
  const observer = new view.MutationObserver((records: any[]) => {
    for (const record of records) {
      for (const node of Array.from(record.addedNodes ?? []) as any[]) {
        // Only additions that are, or hold, a dialog root are looked at (the Library's grid adds tiles all the time).
        if (node?.nodeType !== 1) continue;
        try { if (!node.matches?.(FILTERS_DIALOG_ROOTS) && !node.querySelector?.(FILTERS_DIALOG_ROOTS)) continue; } catch { continue; }
        check(node);
      }
    }
  });
  try { observer.observe(doc.body, { childList: true, subtree: true }); } catch { return () => {}; }
  return () => { try { observer.disconnect(); } catch { /* Gone. */ } };
}
