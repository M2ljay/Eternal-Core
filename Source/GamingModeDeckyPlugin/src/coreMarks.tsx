import { SP_REACT as React } from "./decky";
import { ALONE_BELOW_PX, FAMILY_BRANCHES, WORDMARK_CORE_BY_ETERNAL, WORDMARK_ETERNAL, type FamilyBranch } from "./coreMarkArt";
import { CRIMSON, FAMILY_NAMES, PLATINUM, coreEmblemSvg, emblemStyleAt, emblemSvg, familyMarkSvg, markOf, type EmblemStyle } from "./coreMarkGeometry";

// Eternal Core (Mark V, 3.5): Core's marks as components (docs/eternal/brand/README.md, "Two levels of mark").
// - CoreEmblem: the standalone orb (platinum bezel, heart, ring; the micro-alone orb below 64 px): Core's everyday mark
//   inside Core (Quick Access, the top bar, small glyphs).
// - CoreMark: a family mark (the open platinum keyhole, the branch's heart, its orbit and world): About, the update ring.
// - CoreLockup: the mark, CORE and "by Eternal" (no caller since 3.4.8; the Steam menu's lockup is CSS, coreUiStyles.ts).
// - OrbitProgress: Core's update ring (v6): the chrome track whole, crimson sweeping its front half then its back.
// - FamilyRow: the six family marks with one highlighted (no longer drawn in About since 3.5).
// - BrandWordmark: the master's outlined wordmarks (Mark V): the CORE BY ETERNAL lockup (About) and ETERNAL (the maker line).
// All of them are the brand masters' own SVG (coreMarkArt.ts, generated from the brand master); nothing here redraws.

let serial = 0;
const useId = (prefix: string) => React.useMemo(() => `${prefix}${(serial = (serial + 1) % 1e9).toString(36)}-`, []);
const svgBox = (size: number | string) => typeof size === "number" ? `${size}px` : size;
// The marks are standalone SVGs (their own width and height); inside a component they fill its box.
const fill = (svg: string) => svg.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 width="100%" height="100%"');

// Below this the orb is the micro-alone orb (no ring, heavier heart and bezel): Vonn, 13 Dec 2026.
export const PLAIN_BELOW_PX = ALONE_BELOW_PX;

export function emblemMarkup(size: number, id: string, world = CRIMSON, branch: FamilyBranch = "core", style: EmblemStyle = "hero"): string {
  if (branch === "core" && style === "hero" && size >= PLAIN_BELOW_PX) return coreEmblemSvg(world, id);
  return emblemSvg(branch, style, id, size);
}

export function CoreEmblem({ size = 32, world, branch = "core", variant = "hero", label, style }: { size?: number; world?: string; branch?: FamilyBranch; variant?: EmblemStyle; label?: string; style?: any }) {
  const id = useId("cem");
  const chosen = emblemStyleAt(variant, size);
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-emblem={chosen === "hero" ? "orbit" : chosen}
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: fill(emblemMarkup(size, id, world, branch, variant)) }} />;
}

// A branch's small mark (the Quick Access title, Jarvis's rows): the micro-alone orb below 64 px, the alone orb above.
export function SmallFamilyMark({ branch, size, label, style }: { branch: FamilyBranch; size: number; label?: string; style?: any }) {
  return <CoreEmblem branch={branch} variant="alone" size={size} label={label} style={style} />;
}

export function familyMarkMarkup(branch: FamilyBranch, id: string, options: { progress?: number; progressOffset?: number } = {}): string {
  return fill(familyMarkSvg(branch, { id, progress: options.progress, progressOffset: options.progressOffset }));
}

// A family mark is square (256 x 256); `size` is its width.
export function CoreMark({ branch = "core", size = 96, label, style }: { branch?: FamilyBranch; size?: number | string; label?: string; style?: any }) {
  const id = useId("cfm");
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-family-mark={branch}
    style={{ display: "inline-block", width: svgBox(size), aspectRatio: "1 / 1", lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: familyMarkMarkup(branch, id) }} />;
}

// The master's outlined wordmarks as pictures, `height` px tall (their box; the width follows from the art).
const BRAND_WORDMARKS = { coreByEternal: { svg: WORDMARK_CORE_BY_ETERNAL, ratio: 360 / 80 }, eternal: { svg: WORDMARK_ETERNAL, ratio: 320 / 64 } } as const;
export function BrandWordmark({ name, height, label, style }: { name: keyof typeof BRAND_WORDMARKS; height: number; label?: string; style?: any }) {
  const art = BRAND_WORDMARKS[name];
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-brand-wordmark={name}
    style={{ display: "inline-block", width: `${Math.round(height * art.ratio)}px`, height: `${height}px`, lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: fill(art.svg) }} />;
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
    style={{ display: "inline-block", width: svgBox(size), aspectRatio: "1 / 1", lineHeight: 0, flex: "none" }}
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

// The maker line ("by Eternal", localized prefixes kept: "di", "par", "de"...): the prefix as plain text, then the
// master's outlined ETERNAL wordmark (its box is 64/36 of its letters). Anything that does not end in "Eternal" stays
// plain text.
export function splitMaker(maker: string): { prefix: string } | undefined {
  const match = /^(.*?)\s*eternal\s*$/i.exec(maker ?? "");
  return match ? { prefix: match[1] } : undefined;
}

export function MakerLine({ maker, height = 16, fontSize = 18 }: { maker: string; height?: number; fontSize?: number }) {
  const split = splitMaker(maker);
  if (!split) return <div style={{ fontSize, color: "#9AA4AE" }}>{maker}</div>;
  return <div data-core-maker="" aria-label={maker} style={{ display: "flex", alignItems: "center", gap: 7, fontSize, color: "#9AA4AE", lineHeight: 1 }}>
    {split.prefix && <span aria-hidden="true">{split.prefix}</span>}
    <BrandWordmark name="eternal" height={Math.round(height * 1.6)} />
  </div>;
}

// About: the CORE BY ETERNAL lockup (Mark V: the master's outlined wordmark; it carries the maker, so no maker line and
// no family mark beside it: one brand mark per screen), the Mark in crimson with its Update number and the Playhub
// credit (it must stay). A title other than CORE keeps the plain title and the maker line. No family row (3.5, Vonn).
export function CoreAbout({ version, copy }: { version?: string; copy: AboutCopy }) {
  const mark = markOf(version);
  const wordTitle = copy.title.trim().toUpperCase() === "CORE";
  return <div data-core-about="" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "40px 56px", color: PLATINUM, minWidth: 0 }}>
    {wordTitle
      ? <BrandWordmark name="coreByEternal" height={72} label={`${copy.title} ${copy.maker}`} style={{ marginLeft: -6 }} />
      : <div style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 56, letterSpacing: "0.04em", lineHeight: 1 }}>{copy.title}</div>}
    {!wordTitle && <MakerLine maker={copy.maker} />}
    {mark && <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 14 }}>
      <span data-core-about-mark="" style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 30, color: CRIMSON }}>{mark.mark}</span>
      <span style={{ fontSize: 16, color: "#9AA4AE" }}>{copy.update.replace("{n}", String(mark.update))}</span>
    </div>}
    <div style={{ fontSize: 17, marginTop: 8 }}>{copy.tagline}</div>
    <div data-core-about-credit="" style={{ fontSize: 13, color: "#9AA4AE" }}>{copy.credit}</div>
  </div>;
}
