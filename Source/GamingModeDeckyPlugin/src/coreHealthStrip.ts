// Eternal Core 3.4.23 (QUEUE-3.4.15 AC6, Vonn and Gemini 01:21): Health > Status's four-column strip, from what Health
// already reads (the agent's health rows, healthReport.ts healthLines) and the PC's temperatures (the Usage reading).
// Pure. A column is OK when its rows are, Needs attention when any of them does, Unknown when none of its rows answered.
export type StripState = "ok" | "attention" | "unknown";
export type StripId = "core" | "display" | "storage" | "thermals";
export type StripCell = { id: StripId; state: StripState; detail: string };
export type StripLine = { id: string; level: "ok" | "attention" | "info" | "unknown"; title: string; value: string };
export const HEALTH_STRIP_GROUPS: Record<Exclude<StripId, "thermals">, string[]> = {
  core: ["core-safety", "update-check", "steam-lab", "core-update", "decky-plugins", "plugin-failures", "plugin-containment", "jarvis", "steam-update", "windows-restart", "update-night"],
  display: ["tv", "streaming", "stream-sleep"],
  storage: ["pc-disk", "save-backup", "server-drive", "server-backup", "restore-check", "romm"],
};
// Hot from here (degrees C): a CPU or GPU this warm needs attention.
export const HEALTH_HOT_C = 90;
export function healthStrip(lines: StripLine[] | undefined, temps: { cpu?: number; gpu?: number }, words: { ok: string; attention: string; unknown: string }, agentDown = false): StripCell[] {
  const cell = (id: Exclude<StripId, "thermals">): StripCell => {
    if (agentDown && id === "core") return { id, state: "attention", detail: words.attention };
    const mine = (lines ?? []).filter(line => HEALTH_STRIP_GROUPS[id].includes(line.id));
    const bad = mine.find(line => line.level === "attention");
    if (bad) return { id, state: "attention", detail: bad.title };
    if (mine.some(line => line.level === "ok" || line.level === "info")) return { id, state: "ok", detail: words.ok };
    return { id, state: "unknown", detail: words.unknown };
  };
  const reading = [temps.cpu !== undefined ? `CPU ${temps.cpu}°C` : "", temps.gpu !== undefined ? `GPU ${temps.gpu}°C` : ""].filter(Boolean).join(" · ");
  const hot = [temps.cpu, temps.gpu].some(value => value !== undefined && value >= HEALTH_HOT_C);
  const thermals: StripCell = { id: "thermals", state: reading ? (hot ? "attention" : "ok") : "unknown", detail: reading || words.unknown };
  return [cell("core"), cell("display"), cell("storage"), thermals];
}
