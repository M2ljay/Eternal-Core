import { SP_REACT as React } from "./decky";
import { ALONE_BELOW_PX, FAMILY_BRANCHES, FAMILY_GLYPHS, GLYPH_BELOW_PX, type FamilyBranch } from "./coreMarkArt";
import { CRIMSON, FAMILY_NAMES, PLATINUM, coreEmblemSvg, emblemSvg, familyMarkSvg, markOf, type EmblemStyle } from "./coreMarkGeometry";
import { buildFamilyWordmarkSvg, type WordmarkFinish } from "./coreWordmarks";

// Eternal Core (Mark IV form, 3.4.6): Core's marks as components (docs/eternal/brand/README.md, "Two levels of mark").
// - CoreEmblem: the emblem alone (platinum bezel, heart, hero orbit; the heart alone below 48 px): Core's everyday mark
//   inside Core (Quick Access, the top bar, small glyphs).
// - CoreMark: a family mark (2.5D platinum keyhole lock, the branch's heart, its orbit and world): boot, About, update.
// - CoreLockup: the mark, CORE and "by Eternal" (no caller since 3.4.8; the Steam menu's lockup is CSS, coreUiStyles.ts).
// - OrbitProgress: Core's family mark with its orbit filling with crimson like a progress ring (the update screen).
// - FamilyRow: the six family marks with one highlighted (no longer drawn in About since 3.5).
// - FamilyWordmark: a branch's wordmark with its heart in one letter (coreWordmarks.ts). Used sparingly (brand README,
//   "Wordmarks"): CORE in the Dashboard header and About's title, ETERNAL only in About's maker line.
// All of them are the brand masters' own SVG (coreMarkArt.ts, generated from the family sheets); nothing here redraws.

let serial = 0;
const useId = (prefix: string) => React.useMemo(() => `${prefix}${(serial = (serial + 1) % 1e9).toString(36)}-`, []);
const svgBox = (size: number | string) => typeof size === "number" ? `${size}px` : size;
// The marks are standalone SVGs (their own width and height); inside a component they fill its box.
const fill = (svg: string) => svg.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 width="100%" height="100%"');

// Below this the emblem is the heart alone (no orbit), as the sheets' 32 and 16 px renders are.
export const PLAIN_BELOW_PX = ALONE_BELOW_PX;

export function emblemMarkup(size: number, id: string, world = CRIMSON, branch: FamilyBranch = "core", style: EmblemStyle = "hero"): string {
  if (branch === "core" && style === "hero" && size >= PLAIN_BELOW_PX) return coreEmblemSvg(world, id);
  return emblemSvg(branch, style, id, size);
}

export function CoreEmblem({ size = 32, world, branch = "core", variant = "hero", label, style }: { size?: number; world?: string; branch?: FamilyBranch; variant?: EmblemStyle; label?: string; style?: any }) {
  const id = useId("cem");
  const alone = variant === "alone" || (variant === "hero" && size < PLAIN_BELOW_PX);
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-emblem={alone ? "alone" : variant === "hero" ? "orbit" : variant}
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: fill(emblemMarkup(size, id, world, branch, variant)) }} />;
}

// 3.4.14 (brand README, "Jarvis at small sizes"): below GLYPH_BELOW_PX a branch with a glyph (Jarvis) draws its heart's
// bars large with no bezel (FAMILY_GLYPHS, generated from the same heart); at or above it, or without a glyph, the emblem
// alone. The glyph has no ids, so it needs no per-instance prefix.
export function SmallFamilyMark({ branch, size, label, style }: { branch: FamilyBranch; size: number; label?: string; style?: any }) {
  const glyph = size < GLYPH_BELOW_PX ? FAMILY_GLYPHS[branch] : undefined;
  if (!glyph) return <CoreEmblem branch={branch} variant="alone" size={size} label={label} style={style} />;
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-emblem="glyph"
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: fill(glyph) }} />;
}

export function familyMarkMarkup(branch: FamilyBranch, id: string, options: { progress?: number; progressOffset?: number } = {}): string {
  return fill(familyMarkSvg(branch, { id, progress: options.progress, progressOffset: options.progressOffset }));
}

// A family mark is 320 x 230; `size` is its width (its height follows).
export function CoreMark({ branch = "core", size = 96, label, style }: { branch?: FamilyBranch; size?: number | string; label?: string; style?: any }) {
  const id = useId("cfm");
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-family-mark={branch}
    style={{ display: "inline-block", width: svgBox(size), aspectRatio: "320 / 230", lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: familyMarkMarkup(branch, id) }} />;
}

// A wordmark is `height` px tall (its box; the cap height is 100/112 of it); its width follows from the word.
export function FamilyWordmark({ branch = "core", height = 24, finish = "metal", tracking, label, style }: { branch?: FamilyBranch; height?: number; finish?: WordmarkFinish; tracking?: number; label?: string; style?: any }) {
  const id = useId("cwm");
  const svg = buildFamilyWordmarkSvg(branch, { height, finish, tracking, idPrefix: id });
  const width = /width="([^"]+)"/.exec(svg)?.[1];
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-wordmark={branch}
    style={{ display: "inline-block", width: `${width}px`, height: `${height}px`, lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: svg }} />;
}

const DISPLAY_FONT = 'var(--core-font-display, "Rajdhani", "Motiva Sans", Arial, sans-serif)';

export function CoreLockup({ size = 56, maker = "by Eternal" }: { size?: number; maker?: string }) {
  return <div data-core-lockup="" style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.22) }}>
    <CoreMark size={Math.round(size * 1.39)} />
    <div style={{ display: "flex", flexDirection: "column", lineHeight: 1 }}>
      <span style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: Math.round(size * 0.5), letterSpacing: "0.04em", color: PLATINUM }}>CORE</span>
      <span style={{ fontSize: Math.max(11, Math.round(size * 0.2)), color: "#9AA4AE", marginTop: Math.round(size * 0.06) }}>{maker}</span>
    </div>
  </div>;
}

// The update screen's mark: the orbit fills with crimson from Core's world, clockwise. `progress` is 0..1; undefined
// (unknown) shows a short crimson arc travelling round the orbit instead. Reduced motion: the arc holds still.
export function OrbitProgress({ progress, size = 280, label }: { progress?: number; size?: number | string; label?: string }) {
  const id = useId("cop");
  const known = typeof progress === "number" && Number.isFinite(progress);
  const [spin, setSpin] = React.useState(0);
  React.useEffect(() => {
    if (known) return;
    const reduced = (() => { try { return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; } })();
    if (reduced) return;
    const timer = window.setInterval(() => setSpin(value => (value + 0.01) % 1), 33);
    return () => window.clearInterval(timer);
  }, [known]);
  const percent = known ? Math.round(Math.max(0, Math.min(1, progress as number)) * 100) : undefined;
  return <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} data-core-orbit-progress={percent ?? "busy"}
    style={{ display: "inline-block", width: svgBox(size), aspectRatio: "320 / 230", lineHeight: 0, flex: "none" }}
    dangerouslySetInnerHTML={{ __html: familyMarkMarkup("core", id, known ? { progress } : { progress: 0.18, progressOffset: spin }) }} />;
}

export function FamilyRow({ highlight = "core", size = 64, names = FAMILY_NAMES }: { highlight?: FamilyBranch; size?: number; names?: Record<FamilyBranch, string> }) {
  return <div data-core-family-row="" style={{ display: "flex", gap: Math.round(size * 0.3), alignItems: "flex-end" }}>
    {FAMILY_BRANCHES.map(branch => <div key={branch} data-core-family={branch} data-core-family-highlight={branch === highlight ? "1" : undefined}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, opacity: branch === highlight ? 1 : 0.72 }}>
      <CoreMark branch={branch} size={Math.round(size * 1.39)} />
      <span style={{ fontSize: 13, color: branch === highlight ? CRIMSON : "#9AA4AE" }}>{names[branch]}</span>
    </div>)}
  </div>;
}

export type AboutCopy = { title: string; maker: string; tagline: string; credit: string; family: string; update: string };

// The maker line ("by Eternal", localized prefixes kept: "di", "par", "de"...): the prefix as plain text, then the ETERNAL
// wordmark, flat (below 16 px the metal diamond's dark facets vanish; brand README, "Wordmarks"). Anything that does not
// end in "Eternal" stays plain text.
export function splitMaker(maker: string): { prefix: string } | undefined {
  const match = /^(.*?)\s*eternal\s*$/i.exec(maker ?? "");
  return match ? { prefix: match[1] } : undefined;
}

export function MakerLine({ maker, height = 16, fontSize = 18 }: { maker: string; height?: number; fontSize?: number }) {
  const split = splitMaker(maker);
  if (!split) return <div style={{ fontSize, color: "#9AA4AE" }}>{maker}</div>;
  return <div data-core-maker="" aria-label={maker} style={{ display: "flex", alignItems: "center", gap: 7, fontSize, color: "#9AA4AE", lineHeight: 1 }}>
    {split.prefix && <span aria-hidden="true">{split.prefix}</span>}
    <FamilyWordmark branch="eternal" height={height} finish="flat" tracking={28} />
  </div>;
}

// About: CORE (the wordmark; its O is the reactor, so no family mark beside it: one brand mark per screen), the maker
// line with the ETERNAL wordmark, the Mark in crimson with its Update number and the Playhub credit (it must stay).
// 3.5 (Vonn): no family row either; `copy.family` is kept in AboutCopy for callers but not drawn.
export function CoreAbout({ version, copy }: { version?: string; copy: AboutCopy }) {
  const mark = markOf(version);
  const wordTitle = copy.title.trim().toUpperCase() === "CORE";
  return <div data-core-about="" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "40px 56px", color: PLATINUM, minWidth: 0 }}>
    {wordTitle
      ? <FamilyWordmark branch="core" height={44} label={copy.title} />
      : <div style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 56, letterSpacing: "0.04em", lineHeight: 1 }}>{copy.title}</div>}
    <MakerLine maker={copy.maker} />
    {mark && <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 14 }}>
      <span data-core-about-mark="" style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 30, color: CRIMSON }}>{mark.mark}</span>
      <span style={{ fontSize: 16, color: "#9AA4AE" }}>{copy.update.replace("{n}", String(mark.update))}</span>
    </div>}
    <div style={{ fontSize: 17, marginTop: 8 }}>{copy.tagline}</div>
    <div data-core-about-credit="" style={{ fontSize: 13, color: "#9AA4AE" }}>{copy.credit}</div>
  </div>;
}
