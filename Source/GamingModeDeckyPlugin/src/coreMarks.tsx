import { SP_REACT as React } from "./decky";
import { CORE_EMBLEM_PLAIN_SVG, FAMILY_BRANCHES, type FamilyBranch } from "./coreMarkArt";
import { CRIMSON, FAMILY_NAMES, MARK_VIEWBOX, PLATINUM, coreEmblemSvg, familyMarkBody, markOf, prefixIds } from "./coreMarkGeometry";

// Eternal Core (Mark IV form): Core's marks as components (docs/eternal/brand/README.md, "In the interface").
// - CoreEmblem: the emblem alone (housing, reactor, orbit; the plain reactor below 32 px): Core's everyday mark inside
//   Core (Quick Access, the top bar, small glyphs).
// - CoreMark: a family mark (platinum keyhole lock, orbit, the branch's heart): boot, About, update screens.
// - CoreLockup: the mark, CORE and "by Eternal" (heads the Control Center panel).
// - OrbitProgress: Core's mark with its orbit filling with crimson like a progress ring (the update screen).
// - FamilyRow: the six family marks with one highlighted (About).
// All of them are the brand masters' own paths (coreMarkArt.ts, generated); nothing here redraws a mark.

let serial = 0;
const useId = (prefix: string) => React.useMemo(() => `${prefix}${(serial = (serial + 1) % 1e9).toString(36)}-`, []);
const svgBox = (size: number | string) => typeof size === "number" ? `${size}px` : size;

export const PLAIN_BELOW_PX = 32;

export function emblemMarkup(size: number, id: string, world = CRIMSON): string {
  return size < PLAIN_BELOW_PX ? prefixIds(CORE_EMBLEM_PLAIN_SVG, id) : coreEmblemSvg(world, id);
}

export function CoreEmblem({ size = 32, world, label, style }: { size?: number; world?: string; label?: string; style?: any }) {
  const id = useId("cem");
  const html = emblemMarkup(size, id, world);
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-emblem={size < PLAIN_BELOW_PX ? "plain" : "orbit"}
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: html.replace("<svg ", '<svg width="100%" height="100%" ') }} />;
}

export function familyMarkMarkup(branch: FamilyBranch, id: string, options: { progress?: number; lock?: string } = {}): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}" width="100%" height="100%">${familyMarkBody(branch, { id, lock: options.lock, progress: options.progress })}</svg>`;
}

export function CoreMark({ branch = "core", size = 96, lock, label, style }: { branch?: FamilyBranch; size?: number | string; lock?: string; label?: string; style?: any }) {
  const id = useId("cfm");
  return <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-core-family-mark={branch}
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none", ...style }}
    dangerouslySetInnerHTML={{ __html: familyMarkMarkup(branch, id, { lock }) }} />;
}

const DISPLAY_FONT = 'var(--core-font-display, "Rajdhani", "Motiva Sans", Arial, sans-serif)';

export function CoreLockup({ size = 56, maker = "by Eternal" }: { size?: number; maker?: string }) {
  return <div data-core-lockup="" style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.22) }}>
    <CoreMark size={size} />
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
    const timer = window.setInterval(() => setSpin(value => (value + 0.02) % 1), 50);
    return () => window.clearInterval(timer);
  }, [known]);
  const html = familyMarkMarkup("core", id, { progress: known ? progress : 0.18 });
  const percent = known ? Math.round(Math.max(0, Math.min(1, progress as number)) * 100) : undefined;
  return <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} data-core-orbit-progress={percent ?? "busy"}
    style={{ display: "inline-block", width: svgBox(size), height: svgBox(size), lineHeight: 0, flex: "none",
      // Unknown progress: the arc runs round the orbit by turning its start (the dash offset), not the mark.
      ["--core-orbit-spin" as any]: String(spin) }}
    dangerouslySetInnerHTML={{ __html: known ? html : html.replace(/stroke-dasharray="([^"]+)"/, `stroke-dasharray="$1" stroke-dashoffset="${(-spin * 100).toFixed(1)}"`) }} />;
}

export function FamilyRow({ highlight = "core", size = 64, names = FAMILY_NAMES }: { highlight?: FamilyBranch; size?: number; names?: Record<FamilyBranch, string> }) {
  return <div data-core-family-row="" style={{ display: "flex", gap: Math.round(size * 0.35), alignItems: "flex-end" }}>
    {FAMILY_BRANCHES.map(branch => <div key={branch} data-core-family={branch} data-core-family-highlight={branch === highlight ? "1" : undefined}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, opacity: branch === highlight ? 1 : 0.72 }}>
      <CoreMark branch={branch} size={size} />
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
    <CoreMark size={280} />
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
      <FamilyRow size={58} />
    </div>
  </div>;
}
