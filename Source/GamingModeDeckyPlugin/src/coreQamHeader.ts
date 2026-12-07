// Eternal Core 3.4.20 (X23, Gemini's Quick Access > Core spec §1): Quick Access > Core's Settings, Power and Jarvis icon
// buttons sit on the same row as the panel's title ("Core", index.tsx CoreTitle), right-aligned, instead of a row of
// their own under it. The buttons keep their state in the panel (ControlCenter.tsx QuickPanel, which knows what waits,
// the alert count and whether Jarvis listens); the panel hands the title what to draw through this small store, and
// takes it back when it leaves its main view or unmounts, so a sub-pane ([←] Usage) shows no title buttons. Steam's
// Quick Access title is part of the tab's focus tree (Decky's own tab title holds its Store and Settings buttons the
// same way), so the buttons are reached by pressing up from the first row.
//
// Self-contained (no imports): tests/core3420-qam.test.mjs loads it alone.

type Listener = () => void;
let current: unknown = null;
const listeners = new Set<Listener>();

export const coreQamHeader = {
  get: (): unknown => current,
  set(next: unknown) {
    if (next === current) return;
    current = next;
    for (const listener of [...listeners]) { try { listener(); } catch { /* The others still hear it. */ } }
  },
  subscribe(listener: Listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
};

// The same for Jarvis's tab title (X21): its status kicker (READY / LISTENING... / SETUP NEEDED) on the title row, from
// the state the panel reads.
export type JarvisKicker = "ready" | "listening" | "setup" | "offline" | null;
let kicker: JarvisKicker = null;
const kickerListeners = new Set<Listener>();
export const jarvisKickerStore = {
  get: (): JarvisKicker => kicker,
  set(next: JarvisKicker) {
    if (next === kicker) return;
    kicker = next;
    for (const listener of [...kickerListeners]) { try { listener(); } catch { /* The others still hear it. */ } }
  },
  subscribe(listener: Listener) { kickerListeners.add(listener); return () => { kickerListeners.delete(listener); }; },
};
