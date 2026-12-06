// Eternal Core: where the Plugin Store catalog and the "On this day" feed and photos are served from.
// One source for app and plugin: Source/Shared/CoreContentSources.json (the app embeds it, the backend reads a
// byte-identical copy in quick_settings/content_sources.json). See docs/eternal/ARCHITECTURE-NOTES.md, section 2.
import sourcesData from "../../Shared/CoreContentSources.json";

export interface ContentSide {
  repository: string;
  ref: string;
}

export interface ContentSources {
  schemaVersion: number;
  host: string;
  fork: ContentSide;
  upstream: ContentSide;
  pluginCatalog: string;
  onThisDay: string;
  onThisDayImages: { path: string; commit: string };
}

export interface ContentUrls {
  /** The fork's copy: always asked first. */
  pluginCatalog: string;
  /** Upstream's copy: asked only when the fork's is missing (HTTP 404). */
  upstreamPluginCatalog: string;
  onThisDay: string;
  upstreamOnThisDay: string;
  /** Photos at an immutable fork commit; each URL is bound to its bytes by sha256 in historyImages.ts / the feed. */
  onThisDayImageBase: string;
}

const RAW_HOST = "https://raw.githubusercontent.com/";
const SLUG = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const REF = /^[A-Za-z0-9_.-]{1,100}$/;
const FILE_PATH = /^[a-z0-9_-]+(?:\/[a-z0-9_-][a-z0-9_.-]*)*\.json$/;
const FOLDER_PATH = /^[a-z0-9_-]+(?:\/[a-z0-9_-][a-z0-9_.-]*)*\/$/;

function side(value: unknown): value is ContentSide {
  const candidate = value as ContentSide | null;
  return !!candidate && typeof candidate === "object" && typeof candidate.repository === "string" &&
    SLUG.test(candidate.repository) && typeof candidate.ref === "string" && REF.test(candidate.ref);
}

/** Validates the shared file and derives every URL from it. A malformed file is a build error, never a silent guess. */
export function contentUrls(value: unknown): ContentUrls {
  const sources = value as ContentSources | null;
  if (!sources || typeof sources !== "object" || sources.schemaVersion !== 1 || sources.host !== RAW_HOST ||
      !side(sources.fork) || !side(sources.upstream) ||
      typeof sources.pluginCatalog !== "string" || !FILE_PATH.test(sources.pluginCatalog) ||
      typeof sources.onThisDay !== "string" || !FILE_PATH.test(sources.onThisDay) ||
      !sources.onThisDayImages || typeof sources.onThisDayImages.path !== "string" ||
      !FOLDER_PATH.test(sources.onThisDayImages.path) || typeof sources.onThisDayImages.commit !== "string" ||
      !/^[0-9a-f]{40}$/.test(sources.onThisDayImages.commit)) {
    throw new Error("Invalid Core content sources.");
  }
  const raw = ({ repository, ref }: ContentSide, path: string) => `${RAW_HOST}${repository}/${ref}/${path}`;
  return {
    pluginCatalog: raw(sources.fork, sources.pluginCatalog),
    upstreamPluginCatalog: raw(sources.upstream, sources.pluginCatalog),
    onThisDay: raw(sources.fork, sources.onThisDay),
    upstreamOnThisDay: raw(sources.upstream, sources.onThisDay),
    onThisDayImageBase: raw({ repository: sources.fork.repository, ref: sources.onThisDayImages.commit },
      sources.onThisDayImages.path),
  };
}

export const CONTENT_URLS: ContentUrls = contentUrls(sourcesData);
