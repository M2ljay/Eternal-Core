import { SP_REACT as React } from "./decky";
import { ALONE_BELOW_PX, FAMILY_BRANCHES, type FamilyBranch } from "./coreMarkArt";
import { CRIMSON, FAMILY_NAMES, PLATINUM, coreEmblemSvg, emblemSvg, familyMarkSvg, markOf, type EmblemStyle } from "./coreMarkGeometry";
import { buildFamilyWordmarkSvg, type WordmarkFinish } from "./coreWordmarks";

// Eternal Core (Mark IV form, 3.4.6): Core's marks as components (docs/eternal/brand/README.md, "Two levels of mark").
// - CoreEmblem: the emblem alone (platinum bezel, heart, hero orbit; the heart alone below 48 px): Core's everyday mark
//   inside Core (Quick Access, the top bar, small glyphs).
// - CoreMark: a family mark (2.5D platinum keyhole lock, the branch's heart, its orbit and world): boot, About, update.
// - CoreLockup: the mark, CORE and "by Eternal" (heads the Control Center panel).
// - OrbitProgress: Core's family mark with its orbit filling with crimson like a progress ring (the update screen).
// - FamilyRow: the six family marks with one highlighted (About).
// - FamilyWordmark: a branch's wordmark with its heart in one letter (coreWordmarks.ts). Preview only: not drawn by
//   any surface yet (Phase 2 wires CORE and ETERNAL into the lockup, About and the Dashboard header).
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

// About: the hero mark, CORE by Eternal, the Mark in crimson with its Update number, the Playhub credit (it must stay)
// and the family with Core highlighted.
export function CoreAbout({ version, copy }: { version?: string; copy: AboutCopy }) {
  const mark = markOf(version);
  return <div data-core-about="" style={{ display: "flex", gap: 48, alignItems: "center", padding: "32px 40px", color: PLATINUM }}>
    <CoreMark size={340} />
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 56, letterSpacing: "0.04em", lineHeight: 1 }}>{copy.title}</div>
      <div style={{ fontSize: 20, color: "#9AA4AE" }}>{copy.maker}</div>
      {mark && <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 10 }}>
        <span data-core-about-mark="" style={{ fontFamily: DISPLAY_FONT, fontWeight: 600, fontSize: 30, color: CRIMSON }}>{mark.mark}</span>
        <span style={{ fontSize: 16, color: "#9AA4AE" }}>{copy.update.replace("{n}", String(mark.update))}</span>
      </div>}
      <div style={{ fontSize: 17, marginTop: 8 }}>{copy.tagline}</div>
      <div data-core-about-credit="" style={{ fontSize: 13, color: "#9AA4AE" }}>{copy.credit}</div>
      <div style={{ fontSize: 12, letterSpacing: "0.12em", color: "#9AA4AE", marginTop: 18 }}>{copy.family}</div>
      <FamilyRow size={52} />
    </div>
  </div>;
}
