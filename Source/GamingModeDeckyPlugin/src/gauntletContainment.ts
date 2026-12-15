// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): Health's "Try <plugin> again" and
// "Load them again" for plugins held back after failed starts. Both are the loader's own routes (Eternal-Gauntlet:
// eternal/retry_plugin(name) answers false when the plugin is not installed; eternal/containment_reset() answers the
// names it loaded), called through Decky's router in Big Picture. A loader without them (upstream Decky, a Gauntlet line
// without containment) rejects the call: that is "didn't work", never a thrown error. Pure apart from the router.
export const RETRY_ROUTE = "eternal/retry_plugin";
export const RESET_ROUTE = "eternal/containment_reset";

export type Router = (route: string, ...args: unknown[]) => Promise<unknown>;

export function deckyRouter(host: any = typeof window !== "undefined" ? window : undefined): Router | undefined {
  const bridge = host?.DeckyBackend;
  return typeof bridge?.call === "function" ? (route: string, ...args: unknown[]) => bridge.call(route, ...args) : undefined;
}

// True when the plugin was found and loaded again.
export async function retryPlugin(name: string, router: Router | undefined = deckyRouter()): Promise<boolean> {
  if (!router || !name) return false;
  try { return (await router(RETRY_ROUTE, name)) === true; }
  catch { return false; }
}

// The plugins loaded again (none is still a success: nothing was held back any more), or undefined when it failed.
export async function loadThemAgain(router: Router | undefined = deckyRouter()): Promise<string[] | undefined> {
  if (!router) return undefined;
  try {
    const answer = await router(RESET_ROUTE);
    return Array.isArray(answer) ? answer.filter((item): item is string => typeof item === "string").slice(0, 50) : undefined;
  }
  catch { return undefined; }
}
