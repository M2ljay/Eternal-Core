// Ponte verso le librerie che Decky mette a disposizione a tempo di
// esecuzione. Stessa forma usata da Launch Curtain: si importa da qui, non
// direttamente dai pacchetti, cosi' il punto di aggancio e' uno solo.
import { routerHook, definePlugin, toaster, fetchNoCors } from "@decky/api";
import * as DeckyUI from "@decky/ui";
import * as SP_REACT from "react";
import * as SP_JSX from "react/jsx-runtime";
import { withModuleFallbacks } from "./steamModules";
import { emblemSvg } from "./coreMarkGeometry";

// Eternal Core: the same library, with module lookups that also reach the ES-module Steam
// client when the running loader is Decky 4 (steamModules.ts). On Decky 3 it behaves as before.
// Not named DFL here: the bundle maps @decky/ui to the global DFL, and a local of that name
// would shadow it.
const CompatUI = withModuleFallbacks(DeckyUI);

// 3.4.22 (Z26, Vonn: Core's notification icon must be Core's real mark): a toast Core sends with Core's title and no logo
// of its own shows Core's small emblem (the brand masters' art, the same mark as Quick Access > Core's title) in Steam's
// toast and in Steam's Notifications list, never a generic icon. Everything else is Decky's toaster as it is.
const CORE_TOAST_LOGO = emblemSvg("core", "alone", "core-toast-", 32).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 width="100%" height="100%"');
export function withCoreToastLogo(options: any): any {
  try {
    if (!options || typeof options !== "object" || options.logo || !/^Core(\s|$|\u00B7)/.test(String(options.title ?? ""))) return options;
    const logo = SP_REACT.createElement("span", { "data-core-toast-logo": "core", "aria-hidden": true, style: { display: "block", width: "100%", height: "100%" }, dangerouslySetInnerHTML: { __html: CORE_TOAST_LOGO } });
    return { ...options, logo };
  } catch { return options; }
}
const coreToaster: typeof toaster = toaster ? new Proxy(toaster as any, {
  get(target, key) {
    if (key === "toast") return (options: any) => target.toast(withCoreToastLogo(options));
    const value = target[key];
    return typeof value === "function" ? value.bind(target) : value;
  },
}) : toaster;

export { SP_REACT, SP_JSX, CompatUI as DFL, routerHook, definePlugin, coreToaster as toaster, fetchNoCors };
