// Eternal Core 3.5.4: the fixes from Vonn's 3.5.3 tours and TV video (docs/eternal/CORE-UI.md, "3.5.4 fixes").
// Pure: tests/core3504.test.mjs loads it alone (no imports).
//
// Evidence: the 3.5.3 UI tour (work/tour353/a: 0 failures), the in-game tour (work/tour353/g: 3 failures), the in-game
// snapshots core-ui-snapshot-ingame-20261213-200929/-200936/-200947.json, agent.log of 13 Dec (in-game tour 20:09-20:10
// -05:00) and Vonn's Library video (vid3504/9233.mp4).

const safe = <T,>(run: () => T, fallback: T): T => { try { const value = run(); return value === undefined ? fallback : value; } catch { return fallback; } };

// ---- Items 1 and 2: which MainMenu document is the in-game Steam menu ----
// The snapshot of 20:09:29 holds two MainMenu documents while the overlay's menu is open over the game: MainMenu_uid2
// (Big Picture's own menu window, 240 px wide, its rail at x -240, not focused, with its own stale .gpfocus on its game
// row) and MainMenu_uid61 (the overlay's, 1347 px wide, focused, Steam's .gpfocus on the game row). Every popup Steam
// opens for a window is named <Name>_uid<N>, N being that window's id: Big Picture's (main window, notificationtoasts,
// its menu and Quick Access) all carry the lowest id; a game's overlay window gets a later one. 3.5.3 measured, hooked,
// force-rendered and logged both documents as "the in-game menu" (agent.log 20:09:20-30: the 222/240 px lines are
// uid2's, the 56 px ones uid61's), and the tour's measureOverlay took the first open one, which was Big Picture's menu
// whenever it slid in: "Walkthrough missing (anchor guides)" and "the focus left the menu after row 1" were read in a
// document the user does not see.
export type MenuDocRole = "overlay" | "bigpicture";
export const POPUP_UID = /_uid(\d+)\s*$/;
export function popupUid(title: unknown): number | undefined {
  const match = POPUP_UID.exec(String(title ?? ""));
  if (!match) return undefined;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : undefined;
}
// Big Picture's window id: the lowest popup id among Steam's documents, when at least two ids are present (with one id
// only there is no overlay window to tell apart, and every menu document is Big Picture's).
export function bigPictureUid(titles: unknown[]): number | undefined {
  const ids = new Set<number>();
  for (const title of titles) { const id = popupUid(title); if (id !== undefined) ids.add(id); }
  if (!ids.size) return undefined;
  return Math.min(...ids);
}
// Each MainMenu document's role. A title without an id (an older client) counts as the overlay's only when no document
// carries an id (3.4.x behaviour, every menu document measured).
export function menuDocRoles(menuTitles: unknown[], allTitles: unknown[] = menuTitles): MenuDocRole[] {
  const ids = new Set<number>();
  for (const title of allTitles) { const id = popupUid(title); if (id !== undefined) ids.add(id); }
  const big = ids.size ? Math.min(...ids) : undefined;
  return menuTitles.map(title => {
    const id = popupUid(title);
    if (id === undefined) return big === undefined ? "overlay" : "bigpicture";
    if (ids.size < 2) return "bigpicture";
    return id === big ? "bigpicture" : "overlay";
  });
}
// The in-game menu among the overlay's menu documents: open and focused first, then open, then focused, then the newest
// window (highest id). Undefined when no overlay menu document exists (Big Picture's menu is never the in-game menu).
export type MenuDocSeen = { role: MenuDocRole; open: boolean; focused: boolean; uid?: number };
export function pickInGameMenu(docs: MenuDocSeen[]): number | undefined {
  let best: number | undefined, bestScore = -1;
  docs.forEach((doc, index) => {
    if (doc.role !== "overlay") return;
    const score = (doc.open ? 4 : 0) + (doc.focused ? 2 : 0);
    const better = score > bestScore || (score === bestScore && (doc.uid ?? -1) > (docs[best as number]?.uid ?? -1));
    if (better) { best = index; bestScore = score; }
  });
  return best;
}
// Whether Big Picture's own menu document is looked at this round (measured, hooked, logged): only while no overlay menu
// document has its list open, i.e. when the user is in Big Picture itself with a game running.
export function bigPictureMenuLooked(overlayOpen: boolean): boolean { return !overlayOpen; }
// The log line's document word, so the two menus are never read as one.
export function menuDocWord(role: MenuDocRole): string { return role === "overlay" ? "game overlay" : "Big Picture"; }

// ---- Item 1: the wrap-around only acts where Steam's focus is ----
// 3.5.3's post-press wrap checked "Steam moved nothing" and then read the row from Steam's .gpfocus mark, the pressed
// element or the document's DOM focus. In a document that does not hold Steam's focus (Big Picture's menu behind the
// overlay keeps a stale .gpfocus and a stale DOM focus), that last reading could name the list's last row and the wrap
// then took Steam's focus into that hidden menu. The wrap now acts only when the row still carries Steam's mark, or the
// document holds the OS focus and its DOM focus is in the row.
export function rowStillHolds(row: any, doc: any): boolean {
  if (!row) return false;
  if (safe(() => !!row.classList?.contains?.("gpfocus"), false)) return true;
  const focused = safe(() => doc?.hasFocus?.() === true, false);
  if (!focused) return false;
  const active = safe(() => doc.activeElement, null as any);
  return !!active && active !== safe(() => doc.body, null) && safe(() => row === active || !!row.contains?.(active), false);
}

// ---- Item 1: where the focus went when a walk lost it ----
export function lostFocusWords(where: string | undefined): string {
  if (!where) return "";
  return where === "bigpicture" ? " (Steam's focus went to Big Picture's menu)" : where === "list" ? " (into the game's list)" : where === "none" ? " (no element holds Steam's focus)" : ` (${where.slice(0, 40)})`;
}

// ---- Item 5: the Media and Downloads readers judge only in the window that shows the page ----
// The tour's "Media arrived without a capture or Core's empty state (reader: hold)" (3.5.2 and again 3.5.3): Core UI's
// pass runs markMediaPage for every document, and every Big Picture document carries the page attribute (the route is
// one), so the one shared hold was fed by the main window (no tiles yet: the empty clock starts) and then by each popup
// (MainMenu_uid2, QuickAccess_uid2, notificationtoasts_uid2): a closed popup's window is hidden, which the hold reads as
// "covered" and restarts its wait on every pass. The hold never reached "empty". Only the main, non-overlay window
// judges now.
export const POPUP_TITLE = /^(?:MainMenu_|QuickAccess_|notificationtoasts_|SP Overlay)/;
export function holdReaderDoc(seen: { main: boolean; overlay: boolean; title: unknown }): boolean {
  return seen.main && !seen.overlay && !POPUP_TITLE.test(String(seen.title ?? ""));
}

// ---- Item 5: the Control Map is plain black by design (Gemini's spec) ----
// in-game tour, ingame-controller: "stars: a black background with no stars at 50%,30% (div._3sa1...)": the point lies
// under the Control Map (Core's card, pointer-events: none, so elementsFromPoint names Steam's black panel under it).
export function insideBox(x: number, y: number, box: { left: number; top: number; right: number; bottom: number } | undefined | null): boolean {
  return !!box && box.right > box.left && box.bottom > box.top && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

// ---- Item 4: Core's top costs during the Library scroll (a tour line) ----
// The tour's per-window counters (perf.core: { name: { perS, msPerS } }) sum nested work: "ui-pass" holds the pass's
// parts ("pass-*", "has-marks"). The line names leaf costs: each counter at its worst Library window, and the part of
// "ui-pass" no part accounts for as "ui-pass (rest)".
export type CoreCounters = Record<string, { perS: number; msPerS: number }>;
export type LibraryWindow = { key: string; core?: CoreCounters };
export function leafCosts(core: CoreCounters | undefined): Array<{ name: string; msPerS: number }> {
  if (!core) return [];
  const out: Array<{ name: string; msPerS: number }> = [];
  let parts = 0;
  for (const [name, value] of Object.entries(core)) {
    const ms = Number(value?.msPerS) || 0;
    if (name === "ui-pass" || name.startsWith("ui-pass:")) continue;
    if (name.startsWith("pass-") && name !== "pass-library-idle") parts += ms;
    if (name === "has-marks") parts += ms;
    out.push({ name, msPerS: ms });
  }
  const pass = Number(core["ui-pass"]?.msPerS) || 0;
  const rest = Math.round((pass - parts) * 10) / 10;
  if (rest > 0) out.push({ name: "ui-pass (rest)", msPerS: rest });
  return out;
}
export function libraryTopCosts(windows: LibraryWindow[], top = 3): { line: string; items: Array<{ name: string; msPerS: number; where: string }> } {
  const best = new Map<string, { msPerS: number; where: string }>();
  for (const window of windows) {
    if (!/^library/.test(String(window?.key ?? ""))) continue;
    for (const cost of leafCosts(window.core)) {
      const prior = best.get(cost.name);
      if (!prior || cost.msPerS > prior.msPerS) best.set(cost.name, { msPerS: cost.msPerS, where: String(window.key) });
    }
  }
  const items = [...best.entries()].map(([name, value]) => ({ name, ...value })).filter(item => item.msPerS > 0)
    .sort((a, b) => b.msPerS - a.msPerS).slice(0, top);
  const line = items.length
    ? `Core's top costs during the Library scroll: ${items.map(item => `${item.name} ${item.msPerS} ms/s (${item.where.replace(/-\d+$/, "")})`).join(", ")}`
    : "Core's top costs during the Library scroll: none measured";
  return { line, items };
}

// ---- Item 3: Core's performance overlay without frame data ----
// "perfOverlay3503: Core's overlay not up (status PermissionDenied, stage OnRender)". The stage is only the HUD's last
// diagnostics stage; the status is the frame counter's: PresentMon's ETW session needs administrator rights or the
// local "Performance Log Users" group (S-1-5-32-559), and the agent runs as the user. The agent now keeps the overlay up
// with the sensors and FPS "—" (status PermissionDenied or ProviderUnavailable) and says where frame access stands
// (`frameAccess`): "granted", "signout" (Core Setup added the user to the group; Windows applies it at the next sign-in),
// "missing" (not in the group), "declined" (the permission was refused in Core Setup), "unknown".
export type FrameAccess = "granted" | "signout" | "missing" | "declined" | "unknown";
export const FRAME_ACCESS: readonly FrameAccess[] = ["granted", "signout", "missing", "declined", "unknown"];
export function parseFrameAccess(value: unknown): FrameAccess {
  return typeof value === "string" && (FRAME_ACCESS as readonly string[]).includes(value) ? value as FrameAccess : "unknown";
}
export const FRAMES_DENIED = new Set(["PermissionDenied", "ProviderUnavailable"]);
type FrameWords = { denied: string; signout: string; missing: string; declined: string; toastTitle: string; toastBody: string };
const FRAME_WORDS: Record<string, FrameWords> = {
  en: { denied: "Frame rate unavailable: Windows has not given Core access to frame timing yet.", signout: "Sign out of Windows and back in to turn on the frame rate.",
    missing: "Run Core Setup again and allow the frame counter to see the frame rate.", declined: "The frame counter was not allowed in Core Setup. Run it again to turn it on.",
    toastTitle: "Frame rate", toastBody: "Sign out of Windows and back in once to turn on the frame rate in Core's performance overlay." },
  it: { denied: "Frequenza fotogrammi non disponibile: Windows non ha ancora dato a Core l'accesso ai tempi dei fotogrammi.", signout: "Esci da Windows e rientra per attivare la frequenza fotogrammi.",
    missing: "Avvia di nuovo Core Setup e consenti il contatore fotogrammi.", declined: "Il contatore fotogrammi non è stato consentito in Core Setup. Avvialo di nuovo per attivarlo.",
    toastTitle: "Frequenza fotogrammi", toastBody: "Esci da Windows e rientra una volta per attivare la frequenza fotogrammi nell'overlay di Core." },
  es: { denied: "FPS no disponibles: Windows aún no ha dado a Core acceso a los tiempos de fotograma.", signout: "Cierra sesión en Windows y vuelve a entrar para activar los FPS.",
    missing: "Vuelve a ejecutar Core Setup y permite el contador de fotogramas.", declined: "El contador de fotogramas no se permitió en Core Setup. Ejecútalo de nuevo para activarlo.",
    toastTitle: "FPS", toastBody: "Cierra sesión en Windows y vuelve a entrar una vez para activar los FPS en el overlay de Core." },
  fr: { denied: "Images par seconde indisponibles : Windows n'a pas encore donné à Core l'accès au minutage des images.", signout: "Déconnectez-vous de Windows puis reconnectez-vous pour activer les images par seconde.",
    missing: "Relancez Core Setup et autorisez le compteur d'images.", declined: "Le compteur d'images n'a pas été autorisé dans Core Setup. Relancez-le pour l'activer.",
    toastTitle: "Images par seconde", toastBody: "Déconnectez-vous de Windows puis reconnectez-vous une fois pour activer les images par seconde dans l'overlay de Core." },
  de: { denied: "Bildrate nicht verfügbar: Windows hat Core noch keinen Zugriff auf die Bildzeiten gegeben.", signout: "Melde dich von Windows ab und wieder an, um die Bildrate einzuschalten.",
    missing: "Starte Core Setup erneut und erlaube den Bildzähler.", declined: "Der Bildzähler wurde in Core Setup nicht erlaubt. Starte es erneut, um ihn einzuschalten.",
    toastTitle: "Bildrate", toastBody: "Melde dich einmal von Windows ab und wieder an, um die Bildrate in Cores Overlay einzuschalten." },
};
export function frameWords(locale: string): FrameWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return FRAME_WORDS[language] ?? FRAME_WORDS.en;
}
// The line Quick Access > Performance shows under the overlay's level, or "" when frames are measured.
export function frameAccessLine(status: string | undefined, access: FrameAccess, locale: string): string {
  if (!FRAMES_DENIED.has(String(status ?? "")) && access !== "signout") return "";
  const words = frameWords(locale);
  if (access === "signout") return words.signout;
  if (access === "declined") return words.declined;
  if (access === "missing") return `${words.denied} ${words.missing}`;
  return words.denied;
}
// The toast is shown once per sign-out pending (the agent's marker stamp), never again for the same one.
export function frameToastDue(access: FrameAccess, stamp: string | undefined, shown: string | null | undefined): boolean {
  return access === "signout" && !!stamp && stamp !== shown;
}
// The in-game pass: an overlay up with sensors while frames are denied passes, with the reason in Core's words.
export function perfOverlay3504Note(status: string | undefined, access: FrameAccess, visible: boolean): string | null {
  if (!FRAMES_DENIED.has(String(status ?? ""))) return null;
  const why = access === "signout" ? "Windows applies the frame counter's group at the next sign-in" : access === "declined" ? "the frame counter was declined in Core Setup"
    : access === "missing" ? "the user is not in Performance Log Users" : "frame timing is not allowed for this user";
  return visible ? `frame rate unavailable (${why}); sensors shown` : `frame rate unavailable (${why}) and the overlay is not up`;
}

// ---- Item 6: the Library strip's title (Vonn's video, 13 Dec) ----
// (a) A stale title on a tab switch and lag behind the focus: the title was set from whatever element held the focus at
// the button's release (the old tab's cover, still connected for a frame or two) and then only on the next focus move.
// It is now cleared the moment the open tab changes, and set only from a focused cover that is on screen and inside
// the open tab's grid; it is read again on the next frames after the tab mounts.
// (b) The title's start cut off at the screen's left edge ("...acy Edition", "Juice" for "100% Orange Juice"): the
// strip is position: fixed and placed at the grid's left in window coordinates; inside a page layer that is a fixed
// element's containing block (a transform), that left is counted from the layer's edge instead, so the strip ran off to
// one side. It is now kept inside the window and corrected by what it measures after placing.
export function stripTabKey(selectedTabText: unknown, count: number | undefined): string {
  return `${String(selectedTabText ?? "").replace(/\s+/g, " ").trim().slice(0, 40)}|${count ?? ""}`;
}
export type Rect4 = { left: number; top: number; right: number; bottom: number; width?: number; height?: number };
// Whether a tile counts for the title: connected, on screen (inside the window) and inside the open tab's grid.
export function titleTileOk(tile: { connected: boolean; rect?: Rect4 | null; inGrid: boolean }, view: { width: number; height: number }): boolean {
  if (!tile.connected || !tile.inGrid || !tile.rect) return false;
  const r = tile.rect;
  if (!(r.right > r.left) || !(r.bottom > r.top)) return false;
  if (view.width > 0 && (r.right <= 0 || r.left >= view.width)) return false;
  if (view.height > 0 && (r.bottom <= 0 || r.top >= view.height)) return false;
  return true;
}
// The strip's box kept inside the window: left at least 0, right at most the window's width.
export function clampStrip(left: number, width: number, viewWidth: number): { left: number; width: number } {
  let l = Number.isFinite(left) ? left : 0, w = Number.isFinite(width) ? width : 0;
  if (l < 0) { w += l; l = 0; }
  if (viewWidth > 0 && l + w > viewWidth) w = Math.max(0, viewWidth - l);
  return { left: Math.round(l), width: Math.round(Math.max(0, w)) };
}
// The correction after placing: where the strip landed versus where it was asked to go (a containing block's offset).
export function stripCorrection(asked: number, landed: number, prior = 0): number {
  if (!Number.isFinite(asked) || !Number.isFinite(landed)) return prior;
  const off = landed - asked;
  return Math.abs(off) <= 1 ? prior : Math.round(prior - off);
}
// The tour's check: the title names the focused cover of the open tab, and its start is not cut at the window's edge.
export function stripTitleVerdict(seen: { title: string; expected: string | null; titleLeft: number | null; stripLeft: number | null }): { ok: boolean; why?: string } {
  if (seen.titleLeft !== null && seen.titleLeft < -1) return { ok: false, why: `the title starts ${Math.round(-seen.titleLeft)} px left of the screen` };
  if (seen.stripLeft !== null && seen.stripLeft < -1) return { ok: false, why: `the strip starts ${Math.round(-seen.stripLeft)} px left of the screen` };
  if (seen.expected !== null && seen.title !== seen.expected) return { ok: false, why: `title "${seen.title.slice(0, 40)}" but the focused cover is "${seen.expected.slice(0, 40)}"` };
  return { ok: true };
}
