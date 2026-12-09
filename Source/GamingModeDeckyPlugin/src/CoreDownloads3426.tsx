// Eternal Core 3.4.26 (AN5, AO 7; Vonn + Gemini's Downloads redesign, 9 Dec 00:09): Core's part of Steam's Downloads
// page. Steam's page stays Steam's (its lists, reordering, Clear All); Core adds, through the route's patch:
//   - the active download's hero card in Steam's top area (downloads.TopSection), whose own children Core hides while the
//     card shows (coreUiStyles.ts downloads-3426): three columns that never overlap (art with a black fade | kicker,
//     title, bytes and time left, the network / peak / disk strip, the speed graph drawn on black, a thin crimson bar
//     with the percentage | behind a hairline: Pause or Resume, Patch notes and Auto-launch);
//   - The Collector's ROM downloads (coreDownloadsHub3426.ts) as rows at the top of Steam's lists, grouped Active /
//     Up next / Completed with a "<CONSOLE> · ROM" badge; Steam's own rows get a STEAM badge while ROM rows are listed.
// Both are React portals into hosts Core inserts (a portal keeps the page's focus tree, so the D-pad reaches them).
import { DFL, SP_REACT as React, routerHook } from "./decky";
import { createPortal } from "react-dom";
import { FiPause, FiPlay, FiFileText, FiX } from "react-icons/fi";
import { primaryCss } from "./coreFocus";
import { coreFocus } from "./corePalette";
import { bridgeAction, downloadsHub, formatBytes, formatEta, formatRate, heroItem, romGroups, steamLaunchOnComplete, steamPause,
  type DownloadsSnapshot, type HeroItem, type RomDownload } from "./coreDownloadsHub3426";
import { KEEP_LAST_MS, keepLast, pageCovered } from "./coreCapture3427";

const { Focusable, DialogButton, ToggleField, Navigation } = DFL as any;
const { useEffect, useLayoutEffect, useRef, useState } = React;

export const DOWNLOADS_ROUTES_3426 = ["/library/downloads", "/downloads"];
export const DL_HERO_ATTRIBUTE = "data-core-dl-hero";
export const DL_HERO_HOST_CLASS = "core-dl-hero-host";
export const DL_ROMS_HOST_CLASS = "core-dl-roms-host";
export const DL_MIXED_ATTRIBUTE = "data-core-dl-mixed";
export const DL_REPORTED_ATTRIBUTE = "data-core-dl-reported";
export const DL_HERO = { borderEdge: "rgba(255,255,255,.08)", hairline: "rgba(255,255,255,.08)", rowHairline: "rgba(255,255,255,.06)", network: "#39D0FF",
  romInk: "#D46BFF", romFill: "rgba(180,76,255,.18)", steamInk: "#39D0FF", steamFill: "rgba(57,208,255,.14)", crimson: "#E0314A", track: "rgba(255,255,255,.08)",
  artShare: 34, actionsPx: 200, graphPx: 44 } as const;

type Words = { downloading: string; updating: string; paused: string; rom: string; steam: string; pause: string; resume: string; patchNotes: string; autoLaunch: string;
  network: string; peak: string; disk: string; left: string; active: string; upNext: string; completed: string; failed: string; cancel: string; clear: string };
const WORDS: Record<string, Words> = {
  en: { downloading: "Downloading", updating: "Updating files", paused: "Paused", rom: "ROM", steam: "Steam", pause: "Pause", resume: "Resume", patchNotes: "Patch notes", autoLaunch: "Auto-launch",
    network: "Network", peak: "Peak", disk: "Disk usage", left: "left", active: "Downloading", upNext: "Up next", completed: "Completed", failed: "Failed", cancel: "Cancel", clear: "Clear" },
  it: { downloading: "Download in corso", updating: "Aggiornamento file", paused: "In pausa", rom: "ROM", steam: "Steam", pause: "Pausa", resume: "Riprendi", patchNotes: "Note sulla patch", autoLaunch: "Avvio automatico",
    network: "Rete", peak: "Picco", disk: "Uso disco", left: "rimanenti", active: "In download", upNext: "In coda", completed: "Completati", failed: "Non riuscito", cancel: "Annulla", clear: "Cancella" },
  es: { downloading: "Descargando", updating: "Actualizando archivos", paused: "En pausa", rom: "ROM", steam: "Steam", pause: "Pausar", resume: "Reanudar", patchNotes: "Notas del parche", autoLaunch: "Inicio automático",
    network: "Red", peak: "Pico", disk: "Uso de disco", left: "restantes", active: "Descargando", upNext: "A continuación", completed: "Completadas", failed: "Error", cancel: "Cancelar", clear: "Borrar" },
  fr: { downloading: "Téléchargement", updating: "Mise à jour des fichiers", paused: "En pause", rom: "ROM", steam: "Steam", pause: "Pause", resume: "Reprendre", patchNotes: "Notes de mise à jour", autoLaunch: "Lancement auto",
    network: "Réseau", peak: "Pic", disk: "Disque", left: "restantes", active: "En cours", upNext: "À suivre", completed: "Terminés", failed: "Échec", cancel: "Annuler", clear: "Effacer" },
  de: { downloading: "Wird geladen", updating: "Dateien werden aktualisiert", paused: "Pausiert", rom: "ROM", steam: "Steam", pause: "Pause", resume: "Fortsetzen", patchNotes: "Patchnotes", autoLaunch: "Autostart",
    network: "Netzwerk", peak: "Spitze", disk: "Datenträger", left: "übrig", active: "Wird geladen", upNext: "Als Nächstes", completed: "Abgeschlossen", failed: "Fehlgeschlagen", cancel: "Abbrechen", clear: "Leeren" },
};
export function downloadsWords3426(locale: string): Words { return WORDS[String(locale || "en").slice(0, 2).toLowerCase()] ?? WORDS.en; }

// The hero card's kicker: "DOWNLOADING · UPDATING FILES" (Steam, past its bytes), "DOWNLOADING · <CONSOLE> · ROM". Pure.
export function heroKicker(item: HeroItem, words: Words): string {
  if (item.kind === "steam") return [item.steam.paused ? words.paused : words.downloading, item.steam.state === "updating" ? words.updating : ""].filter(Boolean).join(" · ").toUpperCase();
  return [item.rom.state === "paused" ? words.paused : words.downloading, item.rom.console, words.rom].filter(Boolean).join(" · ").toUpperCase();
}
export function romBadge(rom: RomDownload, words: Words): string { return [rom.console, words.rom].filter(Boolean).join(" · ").toUpperCase(); }
// The speed graph's line, in a 100 x 40 box (the highest sample at the top). Pure.
export function graphPoints(samples: number[], width = 100, height = 40): string {
  if (samples.length < 2) return "";
  const top = Math.max(...samples, 1);
  return samples.map((value, i) => `${Math.round((i / (samples.length - 1)) * width * 10) / 10},${Math.round((height - (value / top) * (height - 2)) * 10) / 10}`).join(" ");
}

function steamName(appid: number): string { try { return String((window as any).appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { return ""; } }
function steamArt(appid: number): string[] {
  const out: string[] = [];
  try {
    const store = (window as any).appStore, overview = store?.GetAppOverviewByAppID?.(appid);
    for (const name of ["GetCustomHeroImageURLs", "GetCachedHeroImageURLs"]) { const urls = store?.[name]?.(overview); if (Array.isArray(urls)) out.push(...urls.filter((url: unknown) => typeof url === "string" && !!url)); }
  } catch { /* The cache below. */ }
  out.push(`https://steamloopback.host/assets/${appid}/library_hero.jpg`);
  return out;
}

const css = `
.core-dlh{position:relative;display:grid;grid-template-columns:minmax(0,${DL_HERO.artShare}%) minmax(0,1fr) ${DL_HERO.actionsPx}px;align-items:stretch;min-height:168px;
  margin:52px 36px 10px;background:transparent;border:1px solid ${DL_HERO.borderEdge};border-radius:10px;overflow:hidden;box-sizing:border-box;color:#D6DCE4}
.core-dlh-art{position:relative;min-width:0;background:#000 center/cover no-repeat}
.core-dlh-art::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,0) 35%,#000 100%)}
.core-dlh-main{min-width:0;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:16px 22px;overflow:hidden}
.core-dlh-kicker{font-size:11px;font-weight:700;letter-spacing:.14em;color:#9AA4AE;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-dlh-title{font-size:22px;font-weight:700;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2}
.core-dlh-bytes{display:flex;justify-content:space-between;gap:12px;font-size:13px;color:#D6DCE4;font-variant-numeric:tabular-nums;white-space:nowrap}
.core-dlh-bytes span:last-child{color:#9AA4AE;overflow:hidden;text-overflow:ellipsis}
.core-dlh-stats{display:flex;gap:22px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#9AA4AE;white-space:nowrap;overflow:hidden}
.core-dlh-stats b{display:block;font-size:13px;letter-spacing:0;text-transform:none;color:#D6DCE4;font-weight:600}
.core-dlh-stats [data-stat="network"] b{color:${DL_HERO.network}}
.core-dlh-stats [data-stat="disk"]::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:${DL_HERO.crimson};margin-right:6px;vertical-align:1px}
.core-dlh-graph{display:block;width:100%;height:${DL_HERO.graphPx}px;background:transparent}
.core-dlh-graph polyline{fill:none;stroke:${DL_HERO.crimson};stroke-width:1.5;vector-effect:non-scaling-stroke}
.core-dlh-bar{display:flex;align-items:center;gap:10px;font-size:12px;font-variant-numeric:tabular-nums;color:#D6DCE4}
.core-dlh-track{position:relative;flex:1 1 auto;height:3px;border-radius:2px;background:${DL_HERO.track};overflow:hidden}
.core-dlh-fill{position:absolute;left:0;top:0;bottom:0;background:${DL_HERO.crimson};border-radius:2px}
.core-dlh-actions{display:flex;flex-direction:column;justify-content:center;gap:10px;padding:14px 16px;border-left:1px solid ${DL_HERO.hairline};min-width:0}
.core-dlh-actions .DialogButton{min-width:0;width:100%;height:38px;padding:0 12px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:9px;font-size:14px}
${primaryCss(".core-dlh-actions .DialogButton", ".core-dlh-actions .DialogButton:is(.gpfocus,:focus-visible)")}
.core-dlh-actions .core-dlh-btn:not(.gpfocus):not(:focus-visible){background-color:#23282E!important}
.core-dlh-actions svg{width:16px;height:16px}
.core-dlh-toggle{min-width:0}
.core-dlh-toggle > *{padding-left:0!important;padding-right:0!important}
.core-dl-roms{padding:0 12px 6px}
.core-dl-roms-head{display:flex;align-items:center;gap:12px;margin:14px 12px 4px;font-size:20px;letter-spacing:2px;text-transform:uppercase;color:#FFFFFF}
.core-dl-roms-head::after{content:"";flex:1 1 auto;height:1px;background:${DL_HERO.rowHairline}}
.core-dl-rom{position:relative;display:grid;grid-template-columns:120px minmax(0,1fr) auto;align-items:center;gap:18px;min-height:72px;padding:8px 14px 8px 18px;
  border-bottom:1px solid ${DL_HERO.rowHairline};background:transparent;border-radius:0;box-sizing:border-box}
.core-dl-rom:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
.core-dl-rom-art{width:120px;height:56px;border-radius:4px;background:#0E1116 center/cover no-repeat}
.core-dl-rom-name{font-size:18px;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-dl-rom-line{display:flex;align-items:center;gap:10px;margin-top:4px;font-size:12px;color:#9AA4AE;font-variant-numeric:tabular-nums;white-space:nowrap}
.core-dl-badge{display:inline-flex;align-items:center;height:18px;padding:0 7px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.08em;white-space:nowrap}
.core-dl-badge[data-kind="rom"]{color:${DL_HERO.romInk};background:${DL_HERO.romFill}}
.core-dl-badge[data-kind="steam"]{color:${DL_HERO.steamInk};background:${DL_HERO.steamFill}}
.core-dl-rom-actions{display:flex;gap:8px}
.core-dl-rom-actions .DialogButton{min-width:0;width:auto;height:34px;padding:0 12px;border-radius:9px;font-size:13px}
${primaryCss(".core-dl-rom-actions .DialogButton", ".core-dl-rom-actions .DialogButton:is(.gpfocus,:focus-visible)")}
.core-dl-rom-actions .DialogButton:not(.gpfocus):not(:focus-visible){background-color:#23282E!important}
@media (prefers-reduced-motion: reduce){.core-dlh *,.core-dl-roms *{transition:none!important;animation:none!important}}
`;

function Hero({ item, snapshot, words }: { item: HeroItem; snapshot: DownloadsSnapshot; words: Words }) {
  const steam = item.kind === "steam" ? item.steam : undefined, rom = item.kind === "rom" ? item.rom : undefined;
  const name = steam ? steamName(steam.appid) : rom!.name;
  const art = steam ? steamArt(steam.appid)[0] : rom!.coverUrl ?? "";
  const bytes = steam ? steam.bytes : rom!.bytes, total = steam ? steam.total : rom!.total;
  const percent = steam ? steam.percent : total > 0 ? (bytes / total) * 100 : 0;
  const paused = steam ? steam.paused : rom!.state === "paused";
  const eta = steam ? formatEta(steam.secondsLeft) : "";
  const points = graphPoints(snapshot.samples);
  const hub = downloadsHub();
  const toggle = () => {
    if (steam) steamPause(window, steam.appid, !paused);
    else void bridgeAction(hub?.bridge(), paused ? "resume" : "pause", rom!.romId);
  };
  const notes = () => { try { if (steam) Navigation?.Navigate?.(`/library/app/${steam.appid}/tab/activity`); } catch { /* Stays. */ } };
  return <div className="core-dlh" data-core-dl-hero-card={item.kind}>
    <div className="core-dlh-art" data-core-dlh-col="art" style={art ? { backgroundImage: `url("${art.replace(/"/g, "%22")}")` } : undefined} />
    <div className="core-dlh-main" data-core-dlh-col="main">
      <div className="core-dlh-kicker">{heroKicker(item, words)}</div>
      <div className="core-dlh-title">{name}</div>
      <div className="core-dlh-bytes"><span>{total > 0 ? `${formatBytes(bytes)} / ${formatBytes(total)}` : ""}</span><span>{eta ? `${eta} ${words.left}` : ""}</span></div>
      <div className="core-dlh-stats">
        <span data-stat="network">{words.network}<b>{formatRate(steam ? steam.networkBps : rom!.speedBps)}</b></span>
        {steam ? <span data-stat="peak">{words.peak}<b>{formatRate(steam.peakBps)}</b></span> : null}
        {steam ? <span data-stat="disk">{words.disk}<b>{steam.diskBps === null ? "—" : `${formatBytes(steam.diskBps)}/s`}</b></span> : null}
      </div>
      {points ? <svg className="core-dlh-graph" data-core-dlh-graph="" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} /></svg> : null}
      <div className="core-dlh-bar"><div className="core-dlh-track"><div className="core-dlh-fill" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></div><span>{Math.floor(percent)}%</span></div>
    </div>
    <Focusable className="core-dlh-actions" data-core-dlh-col="actions" flow-children="column">
      <DialogButton className="core-dlh-btn" onClick={toggle}>{paused ? <FiPlay /> : <FiPause />}<span>{paused ? words.resume : words.pause}</span></DialogButton>
      {steam ? <DialogButton className="core-dlh-btn" onClick={notes}><FiFileText /><span>{words.patchNotes}</span></DialogButton> : null}
      {steam ? <div className="core-dlh-toggle"><ToggleField label={words.autoLaunch} checked={snapshot.launchOnComplete === true} bottomSeparator="none"
        onChange={(on: boolean) => steamLaunchOnComplete(window, steam.appid, on)} /></div> : null}
    </Focusable>
  </div>;
}

function RomRow({ rom, words }: { rom: RomDownload; words: Words }) {
  const hub = downloadsHub();
  const done = rom.state === "done" || rom.state === "failed";
  const percent = rom.total > 0 ? Math.floor((rom.bytes / rom.total) * 100) : 0;
  return <Focusable className="core-dl-rom" data-core-dl-rom={rom.state} flow-children="row">
    <div className="core-dl-rom-art" style={rom.coverUrl ? { backgroundImage: `url("${rom.coverUrl.replace(/"/g, "%22")}")` } : undefined} />
    <div style={{ minWidth: 0 }}>
      <div className="core-dl-rom-name">{rom.name}</div>
      <div className="core-dl-rom-line"><span className="core-dl-badge" data-kind="rom">{romBadge(rom, words)}</span>
        <span>{rom.state === "failed" ? words.failed : rom.total > 0 ? `${formatBytes(rom.bytes)} / ${formatBytes(rom.total)}${done ? "" : ` · ${percent}%`}` : ""}</span></div>
    </div>
    <div className="core-dl-rom-actions">
      {rom.state === "active" ? <DialogButton onClick={() => void bridgeAction(hub?.bridge(), "pause", rom.romId)}><FiPause /></DialogButton> : null}
      {rom.state === "paused" ? <DialogButton onClick={() => void bridgeAction(hub?.bridge(), "resume", rom.romId)}><FiPlay /></DialogButton> : null}
      {!done ? <DialogButton onClick={() => void bridgeAction(hub?.bridge(), "cancel", rom.romId)}><FiX /></DialogButton> : null}
    </div>
  </Focusable>;
}

function RomLists({ roms, words }: { roms: RomDownload[]; words: Words }) {
  const groups = romGroups(roms);
  const hub = downloadsHub();
  const group = (key: string, title: string, list: RomDownload[], extra?: any) => list.length ? <div key={key} data-core-dl-rom-group={key}>
    <div className="core-dl-roms-head"><span>{title} <span style={{ color: "#9AA4AE", fontSize: 16 }}>({list.length})</span></span>{extra}</div>
    {list.map(rom => <RomRow key={rom.romId} rom={rom} words={words} />)}
  </div> : null;
  return <Focusable className="core-dl-roms" data-core-dl-roms={String(roms.length)} flow-children="column">
    {group("active", words.active, groups.active)}
    {group("queued", words.upNext, groups.queued)}
    {group("done", words.completed, groups.done, <Focusable className="core-dl-rom-actions"><DialogButton onClick={() => { try { void hub?.clearCompleted(); } catch { /* Stays. */ } }}>{words.clear}</DialogButton></Focusable>)}
  </Focusable>;
}

// The Steam page's parts Core needs, by the downloads class map (CORE_UI_CLASS_MAPS_KEY, set by coreUi.ts).
function classOf(key: string): string | undefined {
  try {
    const maps = (window as any)[Symbol.for("core.ui.classMaps")]?.() ?? {};
    const value = String(maps?.downloads?.[key] ?? "").trim().split(/\s+/)[0];
    return value ? `.${value}` : undefined;
  } catch { return undefined; }
}
function hostIn(parent: Element | null | undefined, className: string, before?: Element | null): HTMLElement | undefined {
  if (!parent) return undefined;
  let host = Array.from(parent.children).find(child => child.classList?.contains(className)) as HTMLElement | undefined;
  if (!host) {
    host = parent.ownerDocument.createElement("div");
    host.className = className;
    try { parent.insertBefore(host, before ?? parent.firstChild); } catch { return undefined; }
  }
  return host;
}

function DownloadsLayer({ locale }: { locale: () => string }) {
  const sentinel = useRef<HTMLSpanElement | null>(null);
  const [snapshot, setSnapshot] = useState<DownloadsSnapshot | undefined>(() => downloadsHub()?.snapshot());
  const [hosts, setHosts] = useState<{ hero?: HTMLElement; roms?: HTMLElement }>({});
  useEffect(() => downloadsHub()?.subscribe(setSnapshot) ?? undefined, []);
  // 3.4.27 (AV9): the hero card and the ROM rows keep their last drawn value for KEEP_LAST_MS after it went away, and
  // while a side menu covers the page (coreCapture3427.ts keepLast): pressing Steam never empties the page behind the menu.
  const heroMemory = useRef<{ value?: HeroItem; at?: number }>({}), romsMemory = useRef<{ value?: RomDownload[]; at?: number }>({});
  const [, setTick] = useState(0);
  const covered = (() => { const doc = sentinel.current?.ownerDocument; const c = pageCovered(doc); return c.sideOpen || c.hidden; })();
  const now = Date.now();
  const liveItem = snapshot ? heroItem(snapshot.steam, snapshot.roms) : undefined;
  const liveRoms = snapshot?.roms?.length ? snapshot.roms : undefined;
  const item = keepLast(heroMemory.current, liveItem, now, covered);
  const roms = keepLast(romsMemory.current, liveRoms, now, covered) ?? [];
  const holding = (!liveItem && !!item) || (!liveRoms && roms.length > 0);
  useEffect(() => {
    if (!holding) return undefined;
    const timer = setTimeout(() => setTick(n => n + 1), covered ? 500 : KEEP_LAST_MS + 50);
    return () => clearTimeout(timer);
  });
  useLayoutEffect(() => {
    const doc = sentinel.current?.ownerDocument;
    if (!doc) return;
    const top = classOf("TopSection"), section = classOf("Section");
    const topSection = top ? doc.querySelector(top) : null;
    const firstSection = section ? doc.querySelector(section) : null;
    const next = { hero: item && topSection ? hostIn(topSection, DL_HERO_HOST_CLASS) : undefined,
      roms: roms.length && firstSection?.parentElement ? hostIn(firstSection.parentElement, DL_ROMS_HOST_CLASS, firstSection) : undefined };
    try { if (topSection) { if (next.hero) topSection.setAttribute(DL_HERO_ATTRIBUTE, ""); else topSection.removeAttribute(DL_HERO_ATTRIBUTE); } } catch { /* Steam's. */ }
    try { if (roms.length) doc.documentElement.setAttribute(DL_MIXED_ATTRIBUTE, ""); else doc.documentElement.removeAttribute(DL_MIXED_ATTRIBUTE); } catch { /* Steam's. */ }
    // The tour's dlRoms check: how many ROM downloads the bridge reports (coreUiChecks.ts checks3426Pages).
    try { doc.documentElement.setAttribute(DL_REPORTED_ATTRIBUTE, String(roms.length)); } catch { /* Steam's. */ }
    if (next.hero !== hosts.hero || next.roms !== hosts.roms) setHosts(next);
  });
  useEffect(() => () => {
    const doc = sentinel.current?.ownerDocument;
    try { doc?.documentElement?.removeAttribute(DL_MIXED_ATTRIBUTE); doc?.documentElement?.removeAttribute(DL_REPORTED_ATTRIBUTE); doc?.querySelectorAll?.(`[${DL_HERO_ATTRIBUTE}]`).forEach((node: any) => node.removeAttribute(DL_HERO_ATTRIBUTE)); } catch { /* Gone. */ }
    for (const host of [hosts.hero, hosts.roms]) { try { host?.remove(); } catch { /* Gone. */ } }
  }, []);
  const words = downloadsWords3426(locale());
  return <><span ref={sentinel} style={{ display: "none" }} /><style>{css}</style>
    {item && snapshot && hosts.hero ? createPortal(<Hero item={item} snapshot={snapshot} words={words} />, hosts.hero) : null}
    {roms.length && hosts.roms ? createPortal(<RomLists roms={roms} words={words} />, hosts.roms) : null}
  </>;
}

export function installDownloadsLayer(locale: () => string): () => void {
  const patches: Array<[string, any]> = [];
  for (const path of DOWNLOADS_ROUTES_3426) {
    try {
      const patch = routerHook?.addPatch?.(path, (props: any) => ({ ...props, children: <>{props.children}<DownloadsLayer locale={locale} /></> }));
      if (patch) patches.push([path, patch]);
    } catch { /* That route form is not patched. */ }
  }
  return () => { for (const [path, patch] of patches.splice(0)) { try { routerHook?.removePatch?.(path, patch); } catch { /* Gone. */ } } };
}
