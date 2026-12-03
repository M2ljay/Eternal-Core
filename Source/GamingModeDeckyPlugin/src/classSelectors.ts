// Eternal Core: Steam class-map selectors for modules that must stay pure (no loader import).
//
// On stable Steam (webpack UI, Decky 3) a class string keeps its readable name, so [class*="Startup"] matches. The
// ES-module client (Decky 4) hashes nearly every class, so the same selector matches nothing. decky.ts's DFL carries
// coreClassSelectors (steamModules.ts withClassMapSelectors), which rewrites [class*="X"] to
// :is([class*="X"], .mapped...) from Steam's class map. Pure modules (onboardingAnchors.ts, coreSteamSettingsGuard.ts)
// import nothing from the loader: index.tsx builds one checked rewriter here and hands it to each module's setter.
//
// Fails soft: with no rewriter, a rewriter that throws or answers nonsense, or a rewritten selector the browser cannot
// parse, the selector is returned exactly as written.

export type SelectorRewrite = (selector: string) => string;

function parses(selector: string, probe: any): boolean {
  const doc = probe ?? (typeof document === "undefined" ? undefined : document);
  if (!doc || typeof doc.createDocumentFragment !== "function") return true;
  try { doc.createDocumentFragment().querySelector(selector); return true; } catch { return false; }
}

// `probe` is the document that checks a rewritten selector parses (tests pass their own; default: the page's).
export function checkedClassSelectors(rewrite: SelectorRewrite | undefined | null, probe?: any): SelectorRewrite {
  const cache = new Map<string, string>();
  return (selector: string): string => {
    if (typeof selector !== "string" || typeof rewrite !== "function") return selector;
    const known = cache.get(selector);
    if (known !== undefined) return known;
    let out = selector;
    try {
      const mapped = rewrite(selector);
      if (typeof mapped === "string" && mapped && mapped !== selector && parses(mapped, probe)) out = mapped;
    } catch { out = selector; }
    if (cache.size < 128) cache.set(selector, out);
    return out;
  };
}
