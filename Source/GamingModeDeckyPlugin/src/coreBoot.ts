// Eternal Core (Mark IV form, 3.4.6): where the boot sequence runs (docs/eternal/CORE-UI.md, "Boot sequence").
//
// Power-on: the Gaming Mode agent draws the sequence's first moments (the stars and the spark scaling in) while Steam
// starts, holds that frame until Big Picture is ready and leaves a cue (quick_settings/core_boot_cue.py). This plugin
// loads behind it, reads the cue, puts up the very same frame over Big Picture (the same stars, placed by the cue's
// clock) and, once the agent says it handed off, plays the rest of the 6.6 s sequence and Home (variant "handoff").
// Wake: the agent's cue "wake" plays Core's part alone. A skip in the agent's prelude is a skip here too. Preview:
// Quick Access > Core > Look > "Play the boot sequence" plays it all ("full").
import { playBoot, type BootPlayer } from "./coreBootPlayer";
import type { BootVariant } from "./coreBootTimeline";
// 3.5.2 (milestone 1): the boot cue's clock kept for the UI Tour's baseline (boot frame to Home).
import { noteBootCue } from "./core3502M1";

export type BootCue = { kind: "boot" | "wake"; id: string; state: "prelude" | "handedOff" | "skipped"; ageMs: number; reducedMotion?: boolean; handedOffAgeMs?: number };
export type CoreBootDeps = {
  cue: () => Promise<BootCue | null | undefined>;
  doc: () => Document | undefined;
  every?: (fn: () => void, ms: number) => () => void;
  log?: (line: string) => void;
  // Ids already played, kept on Steam's shared window so a plugin reload never replays a boot.
  seen?: Set<string>;
};

// What to do with a cue: play which variant, or nothing.
export function cueAction(cue: BootCue | null | undefined, seen: Set<string>): BootVariant | null {
  if (!cue || seen.has(cue.id) || cue.state === "skipped") return null;
  return cue.kind === "wake" ? "wake" : "handoff";
}

const sharedSeen = (): Set<string> => {
  const host = globalThis as any;
  if (!(host.__coreBootSeen instanceof Set)) host.__coreBootSeen = new Set<string>();
  return host.__coreBootSeen;
};

let current: BootPlayer | undefined;

export function previewBoot(doc: Document | undefined, variant: BootVariant = "full") {
  if (!doc) return;
  current?.stop();
  current = playBoot(variant, { doc });
  void current.done.finally(() => { current = undefined; });
}

export function installCoreBoot(deps: CoreBootDeps): () => void {
  const seen = deps.seen ?? sharedSeen();
  let stopped = false, busy = false;
  let latest: BootCue | null | undefined;
  const every = deps.every ?? ((fn, ms) => { const timer = setInterval(fn, ms); return () => clearInterval(timer); });
  const check = async () => {
    if (stopped || busy || current) return;
    busy = true;
    try {
      latest = await deps.cue();
      try { noteBootCue(globalThis, latest); } catch { /* Not measured. */ }
      const variant = cueAction(latest, seen);
      const doc = deps.doc();
      if (!variant || !latest || !doc || stopped) return;
      seen.add(latest.id);
      const id = latest.id;
      deps.log?.(`[Core] Boot sequence: ${latest.kind} cue (${latest.state}), playing ${variant}`);
      // The hand-off waits on crimson for the agent's prelude to step aside, polling the cue (a skip there ends it).
      let handed = latest.state === "handedOff", skipped = false, polling = false;
      const stopPoll = variant === "handoff" && !handed ? every(() => {
        if (polling) return;
        polling = true;
        void deps.cue().then(next => {
          if (next?.id !== id) return;
          try { noteBootCue(globalThis, next); } catch { /* Not measured. */ }
          if (next.state === "handedOff") handed = true;
          if (next.state === "skipped") { skipped = true; current?.skip(); }
        }).catch(() => {}).finally(() => { polling = false; });
      }, 150) : () => {};
      // The agent's stars started when its cue did: the plugin's sky stands exactly where the agent's stands.
      const skyStart = Date.now() - Math.max(0, Number(latest.ageMs) || 0);
      current = playBoot(variant, { doc, reduced: latest.reducedMotion || undefined, ready: () => handed && !skipped, skyStart, log: deps.log });
      const how = await current.done;
      stopPoll();
      current = undefined;
      deps.log?.(`[Core] Boot sequence ${how}`);
    } catch (error) {
      deps.log?.(`[Core] Boot sequence unavailable: ${String(error)}`);
    } finally { busy = false; }
  };
  void check();
  const stopEvery = every(() => void check(), 2000);
  return () => { stopped = true; stopEvery(); current?.stop(); };
}
