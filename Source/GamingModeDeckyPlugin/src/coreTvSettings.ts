// Eternal Core 3.4.5 (docs/eternal/CORE-HEALTH.md, "Set it from the TV"): the settings Health and Home Assistant used to
// send to the desktop, set from the Core Dashboard with the controller and Steam's on-screen keyboard. The agent checks
// every value again (GamingMode.Services/CoreTvSettings.cs); these checks only keep Save greyed out for text that would
// be refused. Self-contained on purpose: tests/core345.test.mjs loads this file alone.

export type TvSettingsAnswer = {
  server?: unknown;
  automations?: unknown;
  bridge?: { enabled?: unknown; host?: unknown; port?: unknown; user?: unknown; passwordSaved?: unknown };
};

export type TvSettingName = "server" | "streamSleep" | "streamSleepMinutes" | "bridge" | "brokerHost" | "brokerPort" | "brokerUser" | "brokerPassword" | `rule:${string}`;

const HOST = /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const IPV4 = /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

function hostOk(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "");
  return HOST.test(bare) || IPV4.test(bare) || /^[0-9a-fA-F:]+$/.test(bare) && bare.includes(":");
}

// The home server: "serverv3", "192.168.1.109", "serverv3:8123" or an http(s) URL. Empty clears it.
export function serverInputOk(text: string): boolean {
  const value = String(text ?? "").trim();
  if (!value) return true;
  if (value.length > 200 || /[\s\u0000-\u001f\u007f]/.test(value)) return false;
  const url = /^https?:\/\//i.test(value) ? value : null;
  if (url) {
    try { const parsed = new URL(url); return !parsed.username && !parsed.password && hostOk(parsed.hostname); } catch { return false; }
  }
  const [host, port, ...rest] = value.replace(/^[\\/]+/, "").split(/[\\/]/)[0].split(":");
  if (rest.length || !host) return false;
  if (port !== undefined && !(/^\d{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) return false;
  return hostOk(host);
}

// The Home Assistant broker: a host name or an address only (no scheme, no port: that is its own field).
export function brokerHostOk(text: string): boolean {
  const value = String(text ?? "").trim();
  return value.length > 0 && value.length <= 200 && hostOk(value);
}

export function portOk(text: string): boolean {
  return /^\d{1,5}$/.test(String(text ?? "").trim()) && Number(text) >= 1 && Number(text) <= 65535;
}

export function userOk(text: string): boolean {
  const value = String(text ?? "").trim();
  return value.length <= 64 && !/[\u0000-\u001f\u007f]/.test(value);
}

export function passwordOk(text: string): boolean {
  const value = String(text ?? "");
  return value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);
}

// The sleep-after-streaming choices the TV offers (the agent accepts 1 to 120).
export const SLEEP_MINUTES = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

export function nextSleepMinutes(current: unknown, step: 1 | -1): number {
  const value = Number(current);
  const at = SLEEP_MINUTES.findIndex(minutes => minutes >= (Number.isFinite(value) ? value : 10));
  const index = at < 0 ? SLEEP_MINUTES.length - 1 : at;
  return SLEEP_MINUTES[Math.max(0, Math.min(SLEEP_MINUTES.length - 1, index + step))];
}
