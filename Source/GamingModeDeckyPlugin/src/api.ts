// PONTE VERSO L'AGENTE.
//
// L'interfaccia di Steam non puo' leggere il disco, enumerare finestre o
// interrogare i contatori di sistema. L'agente si', ed espone tutto su
// 127.0.0.1. Qui c'e' un solo posto dove passano le chiamate, tipizzate, con i
// tempi di attesa e la gestione degli errori.
//
// Nota: il plugin Gaming Mode gia' parlava con l'agente in questo modo. Non si
// introduce niente di nuovo, si allarga quello che c'era.

import { agentAvailability } from "./agentAvailability";
import type { SteamReturnConfirmation } from "./steamNavigationReturn";
import { steamModeCommand, type SteamModeCommand } from "./steamModeCommands";
import { parseCoreQuick, type CoreQuickState, type OverlayLevel } from "./coreQuickPanel";
import { applyOverlayLevel, syncOverlay } from "./coreQuickOverlay";
import { overlayPollMaySync } from "./core3505";
import type { OverlayCorner, OverlaySource } from "./core3503Perf";
export const API_BASE = "http://127.0.0.1:47991";

// L'helper che salva il primo piano quando l'overlay di Steam si apre sopra un
// gioco. Vive fuori da Steam perche' togliere e rimettere il "sempre in primo
// piano" a una finestra non e' cosa che si possa fare da qui dentro.
export const FOCUS_HELPER_BASE = "http://127.0.0.1:47992";

async function focusHelper(path: "capture" | "steam" | "game" | "release"): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 900);
  try {
    const response = await fetch(`${FOCUS_HELPER_BASE}/focus/${path}`, {
      method: "POST",
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function requestDashboardSteamFocus() { return focusHelper("steam"); }
export function releaseDashboardFocus() { return focusHelper("release"); }

// UNA RIGA NEL LOG DELL'AGENTE.
//
// Meta' di questa storia vive dentro Steam, dove la console non la legge
// nessuno. Scrivendo di qua, tutto finisce nello stesso file in ordine di
// tempo, e un guasto si legge invece di supporlo.
export function logToAgent(message: string) {
  if (!agentAvailability.canRequest()) return;
  try {
    fetch(`${API_BASE}/dash/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }).catch(() => {});
  } catch {
    // Il log non deve mai essere il motivo per cui qualcosa non funziona.
  }
}

export interface WindowEntry {
  handle: string;
  processId: number;
  title: string;
  processName: string;
  minimized: boolean;
  foreground: boolean;
  primary: boolean;
  bannerPath: string;
  heroPath: string;
  iconBase64: string;
}

export interface DashboardEnvironment {
  language: string;
  logoPath: string;
  quickSettingsInstalled: boolean;
  enabled: boolean;
  mode: string;
}

export interface QuickSettingsSnapshot {
  available: boolean;
  volume: number;
  muted: boolean;
  brightnessAvailable: boolean;
  brightness: number;
  bluetoothAvailable: boolean;
  bluetoothEnabled: boolean;
  wifiAvailable: boolean;
  wifiEnabled: boolean;
}

export interface BluetoothDevice {
  id: string;
  name: string;
  paired: boolean;
  connected: boolean;
  canPair: boolean;
  signalStrength?: number | null;
}

export interface ShortcutEntry {
  id: string;
  name: string;
  kind: string;
  target: string;
  iconBase64: string;
  sdl3NativeControllerEnabled?: boolean | null;
}

export interface DiskEntry {
  name: string;
  bytesPerSecond: number;
  // "ssd", "hdd" oppure "" quando il dispositivo non risponde.
  kind: string;
}

export interface UsageReport {
  cpuPercent: number;
  gpuPercent: number;
  gpuAvailable: boolean;
  memoryPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  networkBytesPerSecond: number;
  disks: DiskEntry[];
}

export interface DashboardSettings {
  keyboardShortcutEnabled: boolean;
  hotkey: string;
  defaultMode: string;
  navigationHapticsEnabled: boolean;
  navigationHapticsIntensity: number;
  sdl3NativeControllerEnabled: boolean;
  steamControllerTranslationEnabled?: boolean;
}

export interface ProcessEntry {
  id: number;
  name: string;
  cpuPercent: number;
  memoryMb: number;
  diskBytesPerSecond: number;
}

export interface ProgramEntry {
  name: string;
  target: string;
  kind: string;
  iconBase64: string;
}

export interface LearnState {
  // idle | waiting | done | cancelled | timeout | failed
  state: string;
  combo: string;
}

// Ogni chiamata ha un tetto di attesa: se l'agente non c'e' o e' occupato, la
// pagina non deve restare appesa. Meglio un elenco vuoto che una schermata
// bloccata - e' esattamente l'errore che ha bloccato la vecchia Dashboard per
// quattordici secondi.
async function request<T>(path: string, init?: RequestInit, timeoutMs = 4000): Promise<T | null> {
  // An explicit click must be able to recover immediately after a transient
  // outage. Only passive polling shares the cooldown.
  if (init?.signal?.aborted || ((!init?.method || init.method === "GET") && !agentAvailability.canRequest())) return null;
  const controller = new AbortController();
  const abort = () => controller.abort();
  init?.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...init, signal: controller.signal });
    if (!response.ok) return null;
    const result = (await response.json()) as T;
    agentAvailability.available();
    return result;
  } catch (error) {
    // A slow image, process list or picker is not evidence the whole agent
    // vanished. In particular it must not suppress Close for thirty seconds.
    if (!controller.signal.aborted && error instanceof TypeError) agentAvailability.unavailable();
    return null;
  } finally {
    clearTimeout(timer);
    init?.signal?.removeEventListener("abort", abort);
  }
}

function post<T>(path: string, body?: Record<string, unknown>): Promise<T | null> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

// ---------- DWM mirror lifecycle ----------

export function prepareOverlay(why: string) {
  return post<{ ok: boolean }>("/dash/overlay/prepare", { why });
}

export function showOverlay() {
  return post<{ ok: boolean }>("/dash/overlay/show");
}

export function hideOverlay() {
  return post<{ ok: boolean }>("/dash/overlay/hide");
}

export function heartbeatOverlay() {
  return post<{ open: boolean }>("/dash/overlay/heartbeat");
}

export async function switchOverlayWindow(handle: string) {
  await releaseDashboardFocus();
  let result: { ok: boolean; open: boolean } | null = null;
  // NavigateBack briefly gives Steam the foreground again. Retry after that
  // transition instead of leaving the user on a motionless Steam frame.
  for (const delay of [90, 220, 420]) {
    await new Promise((resolve) => window.setTimeout(resolve, delay));
    result = await post<{ ok: boolean; open: boolean }>("/dash/overlay/switch", { handle });
    if (result?.ok) break;
  }
  return result;
}

export async function launchOverlayShortcut(id: string) {
  await releaseDashboardFocus();
  return post<{ ok: boolean; open: boolean }>("/dash/overlay/launch", { id });
}

// ---------- finestre ----------

export async function listWindows(): Promise<WindowEntry[]> {
  return (await request<WindowEntry[]>("/dash/windows")) ?? [];
}

export function activateWindow(handle: string) {
  return post("/dash/windows/activate", { handle });
}

export function closeWindow(handle: string, processId?: number) {
  return post<{ ok: boolean; closed: boolean; pending: boolean; reason: string }>("/dash/windows/close", { handle, processId });
}

// ---------- preferite ----------

export async function listShortcuts(): Promise<ShortcutEntry[]> {
  return (await request<ShortcutEntry[]>("/dash/shortcuts")) ?? [];
}

export function launchShortcut(id: string) {
  return post("/dash/shortcuts/launch", { id });
}

export function renameShortcut(id: string, name: string) {
  return post("/dash/shortcuts/rename", { id, name });
}

export function setShortcutSdl3(id: string, enabled: boolean | null) {
  return post("/dash/shortcuts/sdl3", { id, enabled });
}

export function removeShortcut(id: string) {
  return post("/dash/shortcuts/remove", { id });
}

export function addShortcut(target: string, name: string, kind: string) {
  return post("/dash/shortcuts/add", { target, name, kind });
}

// ---------- imparare la combinazione ----------

// La cattura la fa l'agente: dentro l'interfaccia di Steam i tasti vengono
// consumati prima e non arrivano mai a un ascoltatore nostro.
export function beginLearnHotkey() {
  return post("/dash/hotkey/learn");
}

export async function readLearnHotkey(): Promise<LearnState> {
  return (await request<LearnState>("/dash/hotkey/learn", undefined, 2000)) ?? { state: "idle", combo: "" };
}

// L'elenco dei programmi si legge dal menu Start: puo' metterci qualche
// secondo la prima volta, quindi ha un tetto d'attesa piu' alto degli altri.
export interface ProgramList {
  items: ProgramEntry[];
  // Vuoto quando e' andato tutto bene. Altrimenti spiega cosa non ha
  // funzionato: molto piu' utile che indovinare una causa a caso.
  note: string;
  pending: boolean;
}

export async function listPrograms(): Promise<ProgramList> {
  // L'agente si ferma a 15 secondi: qui si aspetta un po' di piu', altrimenti
  // rinunceremmo proprio mentre sta per rispondere.
  const result = await request<ProgramList>("/dash/programs", undefined, 20000);
  if (!result) {
    return { items: [], note: "L'agente di Core non ha risposto. Controlla che Core sia in esecuzione.", pending: false };
  }
  return { items: result.items ?? [], note: result.note ?? "", pending: result.pending === true };
}

// La finestra "Apri" di Windows, quella vera. Resta aperta finche' l'utente non
// sceglie, quindi non ha un tetto d'attesa breve.
export async function pickProgramFile(): Promise<string> {
  const result = await request<{ path: string }>("/dash/programs/pick", { method: "POST" }, 600000);
  return result?.path ?? "";
}

// ---------- attivita' in corso ----------

// Il consumo di processore si misura fra due chiamate: la prima torna con gli
// zeri ed e' normale. Dalla seconda in poi i numeri sono veri.
export async function listProcesses(signal?: AbortSignal): Promise<ProcessEntry[] | null> {
  const result = await request<ProcessEntry[]>("/dash/processes", { signal }, 8000);
  return Array.isArray(result) ? result : null;
}

export function closeProcess(id: number) {
  return post("/dash/processes/close", { id });
}

export function killProcess(id: number) {
  return post("/dash/processes/kill", { id });
}

// ---------- sistema ----------

export function readUsage(signal?: AbortSignal): Promise<UsageReport | null> {
  return request<UsageReport>("/dash/usage", { signal });
}

export function readEnvironment(): Promise<DashboardEnvironment | null> {
  return request<DashboardEnvironment>("/dash/environment", undefined, 2200);
}

export function readQuickSettings(): Promise<QuickSettingsSnapshot | null> {
  return request<QuickSettingsSnapshot>("/dash/quick", undefined, 2200);
}

export function setQuickVolume(level: number) {
  return post<{ ok: boolean }>("/dash/quick/volume", { level: Math.max(0, Math.min(100, Math.round(level))) });
}

export function setQuickMute(muted: boolean) {
  return post<{ ok: boolean }>("/dash/quick/mute", { muted });
}

export function setQuickBrightness(level: number) {
  return post<{ ok: boolean }>("/dash/quick/brightness", { level: Math.max(0, Math.min(100, Math.round(level))) });
}

export function setQuickBluetooth(enabled: boolean) {
  return post<{ ok: boolean }>("/dash/quick/bluetooth", { enabled });
}

export function setQuickWifi(enabled: boolean) {
  return post<{ ok: boolean }>("/dash/quick/wifi", { enabled });
}

export async function listBluetoothDevices(): Promise<BluetoothDevice[]> {
  return (await request<BluetoothDevice[]>("/dash/bluetooth", undefined, 6200)) ?? [];
}

export function setBluetoothRadio(enabled: boolean) {
  return post<{ ok: boolean }>("/dash/bluetooth/radio", { enabled });
}

export function pairBluetoothDevice(id: string) {
  return post<{ ok: boolean }>("/dash/bluetooth/pair", { id });
}

export function unpairBluetoothDevice(id: string) {
  return post<{ ok: boolean }>("/dash/bluetooth/unpair", { id });
}

export function readSettings(): Promise<DashboardSettings | null> {
  return request<DashboardSettings>("/dash/settings");
}

export function writeSettings(changes: Partial<DashboardSettings>): Promise<DashboardSettings | null> {
  return post<DashboardSettings>("/dash/settings", changes as Record<string, unknown>);
}

export function setDefaultMode(mode: "gaming" | "desktop") {
  return post(`/default/${mode}`);
}

export function restartSteam() {
  return post("/restart/steam");
}

export function restartDecky() {
  return post("/restart/decky");
}

export function switchMode(mode: "gaming" | "desktop") {
  return post(`/mode/${mode}/switch`);
}

// ---------- immagini ----------

// Un'immagine dal disco, gia' pronta per un tag <img>. Le richieste vengono
// ricordate: gli stessi banner tornano a ogni apertura e non ha senso
// rileggerli dal disco ogni volta.
const imageCache = new Map<string, string>();

export async function loadImage(path: string): Promise<string> {
  if (!path) return "";
  const cached = imageCache.get(path);
  if (cached !== undefined) return cached;
  const result = await request<{ data: string }>(`/dash/image?path=${encodeURIComponent(path)}`, undefined, 6000);
  const data = result?.data ? `data:image/png;base64,${result.data}` : "";
  imageCache.set(path, data);
  return data;
}

export function iconSource(base64: string): string {
  return base64 ? `data:image/png;base64,${base64}` : "";
}

// ---------- apertura richiesta dall'esterno ----------

// L'agente non apre niente: alza una bandierina quando viene premuta una
// scorciatoia. Qui la si raccoglie. La risposta si consuma alla lettura, quindi
// due schede in ascolto non aprono la pagina due volte.
export interface DashboardSignal {
  open: boolean;
  // 3.4.17 (G8): what the shortcut opens: "task-manager" (Steam Settings > Core > Task manager); older agents send none.
  openTarget?: string | null;
  // 3.3.12: a tap of the Windows key in Gaming Mode (agent WindowsKeyMenu.cs): open or close Core's menu.
  openMenu: boolean;
  exitBigPicture: boolean;
  steamModeCommand?: SteamModeCommand;
  focusRecovery: number;
  steamForeground: boolean;
}

export async function consumeOpenRequest(): Promise<DashboardSignal> {
  const result = await request<DashboardSignal>("/dash/open-requested", undefined, 1500);
  return {
    open: result?.open === true,
    openMenu: result?.openMenu === true,
    exitBigPicture: result?.exitBigPicture === true,
    steamModeCommand: steamModeCommand(result?.steamModeCommand),
    focusRecovery: Number(result?.focusRecovery) || 0,
    steamForeground: result?.steamForeground === true,
  };
}

export async function acknowledgeSteamModeCommand(command: SteamModeCommand, completed: boolean): Promise<boolean> {
  const result = await post<{ ok: boolean }>("/steam/mode/ack", { ...command, completed });
  return result?.ok === true;
}

export async function confirmBigPictureForeground(version: number): Promise<SteamReturnConfirmation> {
  if (!Number.isSafeInteger(version) || version <= 0) return { ok: false, appId: 0 };
  const result = await request<SteamReturnConfirmation>(`/session/steam/return-focus?version=${version}`, undefined, 500);
  const appId = result?.appId;
  return {
    ok: result?.ok === true,
    appId: typeof appId === "number" && Number.isInteger(appId) && appId > 0 && appId <= 0xffffffff ? appId : 0,
    usedCompanion: result?.usedCompanion === true,
    gamePid: typeof result?.gamePid === "number" && Number.isInteger(result.gamePid) && result.gamePid > 0
      && result.gamePid <= 0xffffffff ? result.gamePid : undefined,
    gameBirth: typeof result?.gameBirth === "string" && /^[1-9]\d{0,19}$/.test(result.gameBirth)
      && BigInt(result.gameBirth) <= 0xffffffffffffffffn ? result.gameBirth : undefined,
  };
}

// ---------- 3.4.5: the per-app mixer (AppAudioMixer.cs; CoreAppMixer.tsx). pid 0 is Windows' system sounds. ----------

export type AgentMixerApp = { pid: number; name: string; volume: number; muted: boolean; system: boolean; iconBase64: string };
export async function listMixer(): Promise<{ apps: AgentMixerApp[] } | null> {
  return request<{ apps: AgentMixerApp[] }>("/dash/mixer");
}
export function setMixerVolume(pid: number, volume: number) {
  return post<{ ok: boolean }>("/dash/mixer/volume", { pid, volume: Math.round(Math.min(100, Math.max(0, volume))) });
}
export function setMixerMute(pid: number, muted: boolean) {
  return post<{ ok: boolean }>("/dash/mixer/mute", { pid, muted });
}

// ---------- 3.4.8: Quick Access > Core's quick features (agent GET/POST /core/quick, POST /core/quick/game) ----------
// HDR output, the performance overlay and the running game's settings (coreQuickPanel.ts parses the answer). An agent
// without the endpoint answers 404 (null here): the panel then hides those controls.

// 3.5.5 (item 3, the in-game tour's "Core's overlay not up (status Off, stage NotStarted)"): Quick Access's Core panel
// reads /core/quick every 5 s (and Performance every 8 s), and each read brought the drawer to the agent's level. A read
// that left before a choice and came back after it put the old level back (a level set to Full went straight back to
// Off), and the UI Tour's in-game pass set Core's overlay without telling /core/quick, so the next read turned it off.
// A read now syncs only when no overlay choice was made or is in flight since it left (overlayPollMaySync), and every
// choice goes through /core/quick (chooseOverlayLevel).
let overlayChoice = 0, overlayChoiceBusy = 0;
export async function readCoreQuick(signal?: AbortSignal): Promise<CoreQuickState | null> {
  const seen = overlayChoice;
  const answer = parseCoreQuick(await request<unknown>("/core/quick", signal ? { signal } : undefined, 2500));
  // 3.5.3: the drawer (Core's overlay or Steam's monitor) is brought to the agent's level, corner and source.
  if (answer?.overlay && overlayPollMaySync(seen, overlayChoice, overlayChoiceBusy)) void syncOverlay(answer.overlay).catch(() => false);
  return answer;
}
// 3.5.6: overlayAlign and overlaySurface, the top-edge strip's position and surface (core3506.ts), kept with the level.
export async function setCoreQuick(change: { hdr?: boolean; overlay?: OverlayLevel; overlayCorner?: OverlayCorner; overlaySource?: OverlaySource;
  overlayAlign?: "top-left" | "top-center" | "full-width"; overlaySurface?: "glass" | "amoled" | "minimal" }): Promise<CoreQuickState | null> {
  const choice = !!(change.overlay || change.overlayCorner || change.overlaySource || change.overlayAlign || change.overlaySurface);
  if (choice) { overlayChoice++; overlayChoiceBusy++; }
  let answer: CoreQuickState | null;
  try { answer = parseCoreQuick(await post<unknown>("/core/quick", change)); } finally { if (choice) overlayChoiceBusy--; }
  // The agent keeps the level, corner and source; the plugin drives the drawer: Core's overlay (the agent's HUD lease)
  // or Steam's performance monitor (only Big Picture can switch it). 3.5.3: coreQuickOverlay.ts syncOverlay.
  if (choice && answer?.overlay) void syncOverlay(answer.overlay).catch(() => false);
  return answer;
}
// 3.5.5 (item 3): a level chosen through the agent (so Quick Access's reads agree), then the drawer brought to it and
// confirmed. An agent without /core/quick: the drawer alone. Never throws.
export async function chooseOverlayLevel(level: OverlayLevel): Promise<boolean> {
  overlayChoice++; overlayChoiceBusy++;
  let answer: CoreQuickState | null = null;
  try { answer = parseCoreQuick(await post<unknown>("/core/quick", { overlay: level })); } catch { answer = null; } finally { overlayChoiceBusy--; }
  try { return answer?.overlay ? await syncOverlay(answer.overlay) : await applyOverlayLevel(level); } catch { return false; }
}
// 3.5.7 (HDR palette, core3507HdrRuntime.ts): the display's HDR state and SDR white level (agent GET /core/display/hdr, a
// long poll: it answers at once when the state's revision differs from `since`, else at the next change or after `waitMs`).
export function readHdrDisplay(since: number, waitMs: number, signal?: AbortSignal): Promise<unknown | null> {
  return request<unknown>(`/core/display/hdr?since=${Math.floor(since)}&wait=${Math.floor(waitMs)}`, signal ? { signal } : undefined, waitMs + 5000);
}
export async function setCoreQuickGame(change: { appId: number; enabled?: boolean; frameLimit?: number | null; antiLag?: boolean; lossless?: boolean; hdr?: boolean }): Promise<CoreQuickState | null> {
  return parseCoreQuick(await post<unknown>("/core/quick/game", change));
}
