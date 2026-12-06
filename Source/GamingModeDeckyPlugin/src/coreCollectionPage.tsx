// Eternal Core 3.3.13: Core's own page for one Steam collection (a console's games), opened from Home's Consoles row
// while TabMaster replaces Steam's Library tabs (coreConsoles.ts, collectionDestination). Black with the Starfield, the
// collection's name, its games as portrait tiles (the same art and Options menu as Home's row); A opens the game page,
// B goes back (Steam's own Back). Square tiles' edges follow their 6 px radius; focus is a lift, no ring.

import { SP_REACT as React, DFL } from "./decky";
import { coreFocus } from "./corePalette";
import { coverFocusCss } from "./coreFocus";
import { favoriteArt, favoriteLayers } from "./coreFavoriteArt";
import { gameMenuProps } from "./coreGameMenu";
import { collectionGames } from "./coreConsoles";
import { CoreStars } from "./CoreStars";

const { Focusable, Navigation } = DFL as any;
const host = (): any => window as any;

// 3.3.15 (N2, TV 000455 / 000505): no game count under the name (Vonn's choice, as the Library's tabs); the bottom row
// fades into a black band behind the footer's hints, the Library's band (coreUiStyles.ts CORE_BACKING: 41 px footer, a
// 48 px fade above it), instead of running under the hints.
export const COLLECTION_FADE = { footerPx: 41, fadePx: 48 } as const;
const css = `
.core-collection{position:relative;height:100vh;box-sizing:border-box;background:#000;color:#D6DCE4;overflow:hidden}
.core-collection>canvas{position:absolute;inset:0;z-index:0}
.core-collection-scroll{position:absolute;inset:0;z-index:1;overflow-x:hidden;overflow-y:auto;box-sizing:border-box;padding:72px 3.33vw 96px;scroll-padding:72px 0 96px}
.core-collection-head{position:relative;z-index:1;margin:0 0 20px;font-size:28px;font-weight:700;color:#FFFFFF}
.core-collection-fade{position:absolute;left:0;right:0;bottom:0;height:${COLLECTION_FADE.footerPx + COLLECTION_FADE.fadePx}px;z-index:2;pointer-events:none;background:#000;-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 ${Math.round(COLLECTION_FADE.fadePx / (COLLECTION_FADE.footerPx + COLLECTION_FADE.fadePx) * 100)}%);mask-image:linear-gradient(180deg,transparent 0%,#000 ${Math.round(COLLECTION_FADE.fadePx / (COLLECTION_FADE.footerPx + COLLECTION_FADE.fadePx) * 100)}%)}
.core-collection-grid{position:relative;z-index:1;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px}
.core-collection .core-ctile{position:relative;aspect-ratio:2/3;border-radius:10px;overflow:hidden;background:linear-gradient(160deg,#2A2F36 0%,#15181C 100%);outline:none;box-shadow:none;transition:translate .15s ease-out}
.core-collection .core-ctile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.core-collection .core-ctile .core-ctile-logo{inset:auto 10% 12% 10%;width:80%;height:auto;object-fit:contain}
.core-collection .core-ctile .core-ctile-name{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 10px;text-align:center;font-size:14px;font-weight:700;color:#FFFFFF}
.core-collection .core-ctile.gpfocus,.core-collection .core-ctile:focus-visible{${coreFocus("tile", { important: true })}}
/* 3.4.19 (W12): the shared cover-focus rule (Kinetic Dock: lift, sheen, the bar scaling in, neighbour dim, edge guard). */
${coverFocusCss(".core-collection .core-ctile", [".core-collection .core-ctile.gpfocus", ".core-collection .core-ctile:focus-visible"])}
.core-collection-empty{position:relative;z-index:1;font-size:16px;color:#9AA4AE}
@media (prefers-reduced-motion: reduce){.core-collection .core-ctile{transition:none}}
`;

const openGame = (appid: number) => { try { Navigation?.Navigate?.(`/library/app/${appid}`); } catch { /* Stay here. */ } };

function Tile({ appid, name, autoFocus }: { appid: number; name: string; autoFocus?: boolean }) {
  const art = React.useMemo(() => favoriteArt(appid, host().appStore), [appid]);
  const [failed, setFailed] = React.useState({ portrait: 0, hero: 0, logo: 0 });
  const layers = favoriteLayers(art, failed);
  const fail = (kind: "portrait" | "hero" | "logo") => () => setFailed(prior => ({ ...prior, [kind]: prior[kind] + 1 }));
  return <Focusable className="core-ctile" focusable={true} noFocusRing={true} aria-label={name} autoFocus={autoFocus}
    onActivate={() => openGame(appid)} onClick={() => openGame(appid)} {...gameMenuProps(appid)}>
    {layers.kind === "portrait"
      ? <img key={layers.src} alt="" loading="lazy" src={layers.src} onError={fail("portrait")} />
      : layers.hero || layers.logo
        ? <>{layers.hero && <img key={layers.hero} alt="" src={layers.hero} onError={fail("hero")} />}
          {layers.logo && <img key={layers.logo} className="core-ctile-logo" alt="" src={layers.logo} onError={fail("logo")} />}</>
        : <span className="core-ctile-name">{name}</span>}
  </Focusable>;
}

function collectionId(props: any): string {
  const fromMatch = props?.match?.params?.id;
  if (fromMatch) return decodeURIComponent(String(fromMatch));
  try {
    const path = String(host().location?.pathname ?? "");
    const at = path.indexOf("/core/collection/");
    return at >= 0 ? decodeURIComponent(path.slice(at + "/core/collection/".length).split("/")[0]) : "";
  } catch { return ""; }
}

export function CoreCollectionPage(props: any) {
  const id = collectionId(props);
  const data = React.useMemo(() => collectionGames(host().collectionStore, id), [id]);
  const games = data?.games ?? [];
  // 3.3.14 (TV: after scrolling down a console's page, it could not be scrolled all the way back up): the page is its own
  // scroll container (one screen tall, the stars fixed behind it), so Steam scrolls it and Core's first / last row
  // reveal its top and bottom (coreUi.ts, CORE_SCROLL_AREAS). It used to grow past the screen inside Steam's clipped
  // page, where only a focused tile's scroll-into-view moved it and the header above the first row never came back.
  return <div className="core-collection" data-core-collection={id}>
    <style>{css}</style>
    <CoreStars />
    <div className="core-collection-scroll">
    <div className="core-collection-head">{data?.name || id}</div>
    {games.length
      ? <Focusable className="core-collection-grid" flow-children="grid">
        {games.map((game, index) => <Tile key={game.appid} appid={game.appid} name={game.name} autoFocus={index === 0} />)}
      </Focusable>
      : <div className="core-collection-empty">—</div>}
    </div>
    <div className="core-collection-fade" aria-hidden="true" />
  </div>;
}
