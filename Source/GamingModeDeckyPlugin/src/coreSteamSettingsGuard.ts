// Eternal Core 3.3.12: Steam's own updater controls are hidden from Settings > System while Core UI is on (CORE-UI.md,
// "3.3.12"). Steam's "Check For Updates" button and its client beta / channel picker start Steam's updater directly,
// which bypasses Core's SteamUpdateHold gate (Core holds Steam's update until it is safe and offers it in its own Steam
// update card, in Quick Access, which this never touches).
//
// The controls are told by what they do, not by their text (Steam runs in many languages): each interactive element in
// the Settings page is read through React's fiber, and a row is Steam's updater when a handler on the control (or on
// the few components just above it) calls Steam's update check or sets the client beta. Their row (Steam's dialog field)
// gets data-core-steam-updater and the stylesheet hides it (coreUiStyles.ts, steam-updater-hidden). Text is never read.
//
// Pure apart from the DOM it is handed: tests run it on fake elements.

import { CORE_STEAM_UPDATER_ATTRIBUTE } from "./coreUiStyles";

// A handler's source that starts Steam's update check, or selects / opts into a client beta.
export const STEAM_UPDATE_CHECK = /CheckForUpdates|\.Updates\.Check|CheckForClientUpdate|StartClientUpdate/;
export const STEAM_CLIENT_BETA = /ClientBeta|SelectBeta|SetBeta\b|SetClientBranch|ClientBranch|BetaParticipation|SetSteamBeta|ClientUpdateChannel/;
const HANDLERS = ["onClick", "onActivate", "onOKButton", "onSelected", "onChange", "onValueChanged", "onMenuButton"];
// 3.3.13 (TV: the client beta picker still showed): a dropdown is also Steam's beta picker when its options are Steam's
// client branches (their data, never their text: "publicbeta", "steamdeck_publicbeta", "beta"...).
export const STEAM_BETA_OPTION = /^(steamdeck_)?(public|client)?_?beta$|publicbeta|clientbeta|beta_?candidate|^(steam)?(families|family)_?beta$/i;
const OPTION_LISTS = ["rgOptions", "options", "rgBetas", "betas"];
const CONTROLS = ".DialogButton, button, [role='button'], [role='combobox'], [role='listbox'], select";
const FIBER_STEPS = 6;

type Kind = "check" | "beta";

function fiberOf(node: any): any {
  if (!node || typeof node !== "object") return undefined;
  try {
    const key = Object.keys(node).find(name => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
    return key ? node[key] : undefined;
  } catch { return undefined; }
}

function sourceOf(value: unknown): string {
  if (typeof value !== "function") return "";
  try { return Function.prototype.toString.call(value); } catch { return ""; }
}

// What a function prop starts: Steam's update check, a client beta change, or nothing.
export function updaterKindOfHandler(value: unknown): Kind | undefined {
  const source = sourceOf(value);
  if (!source) return undefined;
  if (STEAM_UPDATE_CHECK.test(source)) return "check";
  if (STEAM_CLIENT_BETA.test(source)) return "beta";
  return undefined;
}

// Whether a component's option list holds Steam's client branches (at least one beta-named value).
export function betaOptions(props: any): boolean {
  for (const name of OPTION_LISTS) {
    let list: unknown;
    try { list = props?.[name]; } catch { list = undefined; }
    if (!Array.isArray(list) || list.length < 2 || list.length > 40) continue;
    if (list.some((option: any) => { const data = option?.data ?? option?.value ?? option?.strName ?? option; return typeof data === "string" && STEAM_BETA_OPTION.test(data); })) return true;
  }
  return false;
}

// A control's props (and those of the few components that wrap it) checked for an updater handler.
export function updaterKindOfElement(element: any): Kind | undefined {
  let fiber = fiberOf(element);
  for (let step = 0; fiber && step < FIBER_STEPS; step++, fiber = fiber.return) {
    const props = fiber.memoizedProps;
    if (props && typeof props === "object") {
      for (const name of HANDLERS) {
        const kind = updaterKindOfHandler(props[name]);
        if (kind) return kind;
      }
      if (betaOptions(props)) return "beta";
    }
  }
  return undefined;
}

// Marks Steam's updater rows inside the Settings page(s) `pages` selects; `row` selects Steam's dialog field row (the
// whole row goes, label included). Answers how many rows are marked. Rows marked earlier that no longer match lose the
// mark.
// 3.3.13 (TV: Settings was not recognised on Steam 1794536281, so nothing was looked at): `fallback` names the page
// to search when `pages` finds nothing (coreUi.ts passes the document's root while Steam's route is Settings).
export type UpdaterScan = { roots: number; controls: number; marked: number };
let lastScan: UpdaterScan = { roots: 0, controls: 0, marked: 0 };
export const lastUpdaterScan = () => ({ ...lastScan });
export function hideSteamUpdaterRows(doc: Document, pages: string | undefined, row: string | undefined, fallback?: string): number {
  let roots: Element[] = [];
  if (pages) { try { roots = Array.from(doc.querySelectorAll(pages)).slice(0, 4); } catch { roots = []; } }
  if (!roots.length && fallback) { try { roots = Array.from(doc.querySelectorAll(fallback)).slice(0, 1); } catch { roots = []; } }
  if (!roots.length && !doc.querySelector?.(`[${CORE_STEAM_UPDATER_ATTRIBUTE}]`)) return 0;
  let seen = 0;
  const marked = new Set<Element>();
  for (const root of roots) {
    let controls: Element[] = [];
    try { controls = Array.from(root.querySelectorAll(CONTROLS)).slice(0, 400); } catch { controls = []; }
    seen += controls.length;
    for (const control of controls) {
      const kind = updaterKindOfElement(control);
      if (!kind) continue;
      let target: Element | null = null;
      try { target = row ? control.closest(row) : null; } catch { target = null; }
      // Never more than the control's own row: a row selector that reached the page itself is not used.
      if (!target || target === root || target.contains(root)) target = control;
      marked.add(target);
      if (target.getAttribute(CORE_STEAM_UPDATER_ATTRIBUTE) !== kind) target.setAttribute(CORE_STEAM_UPDATER_ATTRIBUTE, kind);
    }
  }
  let stale: Element[] = [];
  try { stale = Array.from(doc.querySelectorAll(`[${CORE_STEAM_UPDATER_ATTRIBUTE}]`)); } catch { stale = []; }
  for (const element of stale) if (!marked.has(element)) { try { element.removeAttribute(CORE_STEAM_UPDATER_ATTRIBUTE); } catch {} }
  if (roots.length) lastScan = { roots: roots.length, controls: seen, marked: marked.size };
  return marked.size;
}
