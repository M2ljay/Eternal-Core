// Match MainWindow.PluginImagePath's preferred desktop artwork, not
// Assets/PluginCovers, which still contains generated text placeholders.
import launchCurtain from "../../Playhub/Assets/PluginImages/Launch Curtain.jpg";
import news from "../../Playhub/Assets/PluginImages/News.jpg";
import nowPlaying from "../../Playhub/Assets/PluginImages/Now Playing.jpg";
import playhubArtworks from "../../Playhub/Assets/PluginImages/Playhub Artworks.jpg";
import playhubMetadata from "../../Playhub/Assets/PluginImages/Playhub Metadata.jpg";
import playhubNotifications from "../../Playhub/Assets/PluginImages/Playhub Notifications.jpg";
import playhubSurround from "../../Playhub/Assets/PluginImages/Playhub Surround.jpg";
import protonVpn from "../../Playhub/Assets/PluginImages/Proton VPN.jpg";
import quickSettings from "../../Playhub/Assets/PluginImages/Quick Settings.jpg";
import shortcuts from "../assets/plugin-covers/shortcuts.jpg";
import themeDeck from "../../Playhub/Assets/PluginImages/ThemeDeck.jpg";
import trailerHero from "../../Playhub/Assets/PluginImages/TrailerHero.jpg";
import weather from "../../Playhub/Assets/PluginImages/Weather.jpg";
import discord from "../../Playhub/Assets/PluginImages/Discord.png";
import { isSafeHttpsUrl, isSafeRepository } from "./pluginStoreCatalog";
import { corePluginTile } from "./corePluginLogos";
import { svgDataUrl } from "./coreArtwork";
import deckyStoreBadge from "../assets/source-badges/decky-store.png";
import { emblemSvg } from "./coreMarkGeometry";
// 3.5.2 (4K icons): Core's source badge (20 px) is Core's micro-alone orb as SVG, the mark every small Core surface uses
// (docs/eternal/brand/README.md); it was a 450 px PNG of the Mark IV ring. The community store keeps its own logo.
const playhubBadge = svgDataUrl(emblemSvg("core", "micro", "core-badge-", 20));

const PLAYHUB_COVERS: Record<string, string> = {
  "lozazamastro/playhub-discord": discord,
  "lozazamastro/launch-curtain": launchCurtain,
  "lozazamastro/news": news,
  "lozazamastro/now-playing": nowPlaying,
  "lozazamastro/playhub-artworks": playhubArtworks,
  "lozazamastro/playhub-metadata": playhubMetadata,
  "lozazamastro/playhub-notifications": playhubNotifications,
  "lozazamastro/playhub-surround": playhubSurround,
  "lozazamastro/proton-vpn": protonVpn,
  "lozazamastro/quick-settings": quickSettings,
  "lozazamastro/shortcuts": shortcuts,
  "lozazamastro/themedeck-windows": themeDeck,
  "lozazamastro/trailerhero": trailerHero,
  "lozazamastro/weather": weather,
};

export function bundledPluginCover(repository: string): string {
  const key = String(repository ?? "").trim().toLocaleLowerCase("en-US");
  if (Object.prototype.hasOwnProperty.call(PLAYHUB_COVERS, key)) return PLAYHUB_COVERS[key];
  // Eternal Core: the user's own plugin forks show Core's plugin tiles (corePluginLogos.ts, REBRAND.md).
  return corePluginTile(key) ?? "";
}

/** Try in order on image error. Bundled artwork works offline; README images
 * precede the generated GitHub preview. Never use this for installed-only rows. */
export function pluginCoverSources(repository: string, coverUrl = "", readmeImages: readonly string[] = []): string[] {
  const slug = String(repository ?? "").trim();
  if (!isSafeRepository(slug) || slug.split("/").some((part) => part === "." || part === "..")) return [];
  return Array.from(new Set([
    bundledPluginCover(slug),
    ...[coverUrl, ...readmeImages].filter((url) => isSafeHttpsUrl(url)),
    `https://opengraph.githubassets.com/playhub-store/${slug}`,
  ].filter(Boolean)));
}

export const SOURCE_BADGES = {
  playhub: playhubBadge,
  deckyStore: deckyStoreBadge,
} as const;
