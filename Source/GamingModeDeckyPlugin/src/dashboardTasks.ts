// Eternal Core 3.4.5 (docs/eternal/CORE-UI.md, "3.4.5"): the Core Dashboard's Task manager and Usage, the parts that
// can be decided without Steam. Pure: DashboardPage.tsx draws them; tests/core345.test.mjs drives them.

// ---- Task manager: what runs, by friendly name; background helpers out of the main list ----

// Processes that are never one of the user's games or apps: Windows' own, Steam's and Core's helpers, runtimes. They sit
// under "Background" (shown on request), never in the main list. Names are compared without ".exe", case ignored.
export const BACKGROUND_PROCESSES = new Set([
  "system", "system idle process", "idle", "registry", "memory compression", "secure system", "smss", "csrss", "wininit", "winlogon", "services", "lsass",
  "lsaiso", "svchost", "fontdrvhost", "dwm", "sihost", "taskhostw", "ctfmon", "explorer", "runtimebroker", "searchhost", "searchindexer", "searchapp",
  "searchprotocolhost", "searchfilterhost", "startmenuexperiencehost", "shellexperiencehost", "textinputhost", "applicationframehost", "systemsettings",
  "securityhealthservice", "securityhealthsystray", "msmpeng", "nissrv", "smartscreen", "spoolsv", "audiodg", "conhost", "dllhost", "wmiprvse", "wudfhost",
  "dashost", "lockapp", "useroobebroker", "backgroundtaskhost", "gamebar", "gamebarftserver", "gamebarpresencewriter", "gameinputsvc", "widgets",
  "widgetservice", "phoneexperiencehost", "crossdeviceresume", "msedgewebview2", "msedge", "onedrive", "nvcontainer", "nvdisplay.container", "nvsphelper64",
  "nvidia share", "nvidia web helper", "radeonsoftware", "amdrsserv", "amdrssrcext", "atieclxx", "atiesrxx", "rtkauduservice64", "igfxem",
  "steam", "steamwebhelper", "steamservice", "steamerrorreporter", "gameoverlayui", "gameoverlayui64", "steam_monitor",
  "python", "pythonw", "plugin_loader", "pluginloader", "playhub", "playhub.gamesession", "playhub.agent", "gamingmodeagent", "gamingmode.agent", "core",
  "mediabridge", "node", "tailscaled", "tailscale-ipn",
]);
export const processKey = (name: string) => String(name ?? "").trim().toLowerCase().replace(/\.exe$/, "");
export const isBackgroundProcess = (name: string) => {
  const key = processKey(name);
  return !key || BACKGROUND_PROCESSES.has(key) || /^(svchost|runtimebroker|backgroundtask|microsoft\.|windows\.|nv|amd|intel)/.test(key) && !/^nvidia geforce now/.test(key);
};

export type TaskProcess = { id: number; name: string; cpuPercent: number; memoryMb: number; diskBytesPerSecond?: number };
export type TaskWindow = { handle: string; processId: number; title: string; processName: string; iconBase64?: string; primary?: boolean };
export type TaskRow<P extends TaskProcess = TaskProcess, W extends TaskWindow = TaskWindow> = { process: P; title: string; window?: W };

// The main list: processes that own one of the open windows and are not helpers, named by their window ("Hades II",
// "Nuvio"), most CPU first. Everything else is Background, by its process name.
export function splitProcesses<P extends TaskProcess, W extends TaskWindow>(processes: P[], windows: W[]): { apps: Array<TaskRow<P, W>>; background: P[] } {
  const byPid = new Map<number, W>();
  for (const window of windows ?? []) if (window && Number.isFinite(window.processId) && !byPid.has(window.processId)) byPid.set(window.processId, window);
  const apps: Array<TaskRow<P, W>> = [], background: P[] = [];
  for (const process of processes ?? []) {
    const window = byPid.get(process.id);
    if (window && !isBackgroundProcess(process.name) && !isBackgroundProcess(window.processName)) apps.push({ process, title: friendlyTitle(window.title, process.name), window });
    else background.push(process);
  }
  apps.sort((a, b) => b.process.cpuPercent - a.process.cpuPercent || a.title.localeCompare(b.title));
  return { apps, background };
}

// 3.4.13 polish (tour 68: Core's card showed its exe icon, a small mark inside a dark box, beside the other apps' full
// icons): Core's own window (the app keeps its Playhub process name until the Phase 2 migration) draws Core's emblem.
export function isCoreProcess(processName: string): boolean {
  return /^(playhub|core)(\.exe)?$/i.test(String(processName ?? "").trim());
}

// A window title as a name: the app's own part ("Document - Notepad" stays whole; trailing build tags and paths go),
// else the process name without ".exe".
export function friendlyTitle(title: string, processName: string): string {
  const clean = String(title ?? "").replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim();
  if (clean && !/^[A-Za-z]:\\/.test(clean)) return clean.slice(0, 80);
  const base = String(processName ?? "").replace(/\.exe$/i, "").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "";
}

// Whether the task carousel runs on past its right edge (the fade shows there until the last card is reached).
export const railOverflowsRight = (scrollLeft: number, clientWidth: number, scrollWidth: number) =>
  Number(scrollWidth) > Number(clientWidth) + 1 && Number(scrollLeft) + Number(clientWidth) < Number(scrollWidth) - 2;
// 3.4.9 (N6, 3.4.8 tour 54-67: the bottom of every Settings card faded, scrolling or not): a box fades at its bottom only
// while it is the one scrolling and more of it waits below.
export const FADE_SLACK_PX = 4;
export const moreBelow = (scrollTop: number, clientHeight: number, scrollHeight: number) =>
  Number(scrollHeight) > Number(clientHeight) + FADE_SLACK_PX && Number(scrollTop) + Number(clientHeight) < Number(scrollHeight) - FADE_SLACK_PX;

// ---- Usage: history, sublabels, temperatures ----

// The last HISTORY_SAMPLES readings per tile, kept in memory for the session (leaving Usage and coming back keeps them).
export const HISTORY_SAMPLES = 60;
export function pushSamples(history: Record<string, number[]>, samples: Record<string, number>, max = HISTORY_SAMPLES): Record<string, number[]> {
  const next: Record<string, number[]> = { ...history };
  for (const [key, value] of Object.entries(samples)) {
    if (!Number.isFinite(value)) continue;
    next[key] = [...(history[key] ?? []), value].slice(-max);
  }
  return next;
}

// What Steam tells about the PC (SteamClient.System.GetSystemInfo, when it answers), for the tiles' second lines.
export type PcInfo = { cpuName?: string; cores?: number; gpuName?: string; vramMb?: number };
export function readPcInfo(answer: any): PcInfo {
  const text = (value: unknown) => typeof value === "string" ? value.replace(/\((?:R|TM)\)|\s+CPU\b|\s+Processor\b|\s+with\s+Radeon\s+Graphics/gi, "").replace(/\s+/g, " ").trim().slice(0, 48) : "";
  const count = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : undefined; };
  const out: PcInfo = {};
  const cpu = text(answer?.sCPUName), gpu = text(answer?.sVideoCardName);
  if (cpu) out.cpuName = cpu;
  if (gpu && !/^(unknown|microsoft basic)/i.test(gpu)) out.gpuName = gpu;
  const cores = count(answer?.nCPULogicalCores) ?? count(answer?.nCPUPhysicalCores);
  if (cores) out.cores = cores;
  const vram = count(answer?.nVideoRAMSizeMB);
  if (vram) out.vramMb = vram;
  return out;
}

// A temperature the usage answer carries (°C), only when it is a plausible reading; anything else is no reading.
export function temperature(value: unknown): number | undefined {
  const n = Number(value);
  return value !== null && value !== undefined && value !== "" && Number.isFinite(n) && n >= 5 && n <= 125 ? Math.round(n) : undefined;
}

export type UsageWords = { peak: string; cores: string; vram: string };
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (m, k) => values[k] === undefined ? m : String(values[k]));
// The tiles' second lines: never the tile's own title again. CPU: its name (or its core count) and temperature; GPU: its
// name and VRAM and temperature; a rate (network, a disk): the highest reading of the history; nothing when nothing is known.
// 3.4.18 (tour 3.4.17 V9: "AMD Radeon RX 9070 XT · 16 GB VRAM · 59…", the temperature cut off): the GPU's name without
// its maker's prefix and trademark marks ("RX 9070 XT", "RTX 4090", "Arc A770"); the memory without "VRAM" (USAGE words).
export function shortGpuName(name: string | undefined): string | undefined {
  if (!name) return name;
  const short = String(name).replace(/\((?:R|TM|C)\)|®|™/gi, " ")
    .replace(/^\s*(?:AMD|ATI|NVIDIA|Intel|Advanced Micro Devices,?\s*Inc\.?)\s+/i, "")
    .replace(/^\s*(?:Radeon|GeForce)\s+(?=\S)/i, "")
    .replace(/\s+Graphics\s*$/i, "")
    .replace(/\s+/g, " ").trim();
  return short || String(name).trim();
}
export function usageDetails(info: PcInfo, words: UsageWords, history: Record<string, number[]>, temps: { cpu?: number; gpu?: number }, rate: (value: number) => string): Record<string, string> {
  const join = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(" · ");
  const peak = (key: string) => { const values = history[key] ?? []; const top = values.length >= 2 ? Math.max(...values) : 0; return top > 0 ? fill(words.peak, { value: rate(top) }) : ""; };
  const out: Record<string, string> = {
    cpu: join(info.cpuName ?? (info.cores ? fill(words.cores, { n: info.cores }) : undefined), temps.cpu !== undefined ? `${temps.cpu} °C` : undefined),
    gpu: join(shortGpuName(info.gpuName), info.vramMb ? fill(words.vram, { n: Math.round(info.vramMb / 1024) || 1 }) : undefined, temps.gpu !== undefined ? `${temps.gpu} °C` : undefined),
    network: peak("network"),
  };
  for (const key of Object.keys(history)) if (key.startsWith("disk:")) out[key] = peak(key);
  return out;
}

// The sparkline's points for `values` (oldest first) in a 184 x 40 box, against `peak` (or the history's own top).
export function sparkPoints(values: number[], peak?: number, width = 182, height = 38, top = 4): string {
  const list = (values ?? []).filter(Number.isFinite);
  if (list.length < 2) return "";
  const max = Math.max(1, peak ?? Math.max(...list));
  return list.map((value, i) => `${((i / (list.length - 1)) * width).toFixed(2)},${(height - Math.min(1, Math.max(0, value) / max) * (height - top)).toFixed(2)}`).join(" ");
}
