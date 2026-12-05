import { DFL, SP_REACT as React } from "./decky";
import { listMixer, setMixerMute, setMixerVolume, type AgentMixerApp } from "./api";
import { TbVolume, TbVolumeOff } from "react-icons/tb";

// Eternal Core 3.4.5 (Settings > Sound): a volume per app, straight on the Sound page. The source is Windows' own
// per-app mixer through Core's agent (GET /dash/mixer, POST /dash/mixer/volume and /dash/mixer/mute; AppAudioMixer.cs):
// every app playing sound, with its icon, plus Windows' system sounds (pid 0). Where the agent does not answer, Steam's
// own audio service (SteamClient.System.Audio: GetApps / SetAppVolume) is the fallback where this client offers it; with
// no source nothing is drawn (never an empty heading). Slider writes are throttled (one per app every WRITE_MS, the last
// value always sent). Pure parts exported for tests/core345.test.mjs and tests/core345fold.test.mjs.
const { SliderField, Focusable, DialogButton } = DFL as any;

export type MixerApp = { id: string | number; name: string; volume: number; muted: boolean; system?: boolean; icon?: string; source?: "agent" | "steam" };

// Steam's answer, field by field: { apps | vecApps: [{ id | nAppID | unID, strName | name, flVolume | volume, bMuted }] }.
export function parseMixerApps(answer: any): MixerApp[] {
  const list = Array.isArray(answer) ? answer : Array.isArray(answer?.apps) ? answer.apps : Array.isArray(answer?.vecApps) ? answer.vecApps : [];
  const out: MixerApp[] = [];
  for (const item of list.slice(0, 24)) {
    const id = item?.id ?? item?.nAppID ?? item?.unID ?? item?.appid;
    const name = String(item?.strName ?? item?.name ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
    let volume = Number(item?.flVolume ?? item?.volume);
    if (!Number.isFinite(volume) || (typeof id !== "number" && typeof id !== "string") || !name) continue;
    if (volume > 1) volume /= 100;
    out.push({ id, name, volume: Math.min(1, Math.max(0, volume)), muted: item?.bMuted === true || item?.muted === true });
  }
  return out;
}

// The agent's answer: { apps: [{ pid, name, volume 0-100, muted, system, iconBase64 }] }. System sounds (pid 0) last,
// with Core's own words for its name; an icon only as a PNG/JPEG/ICO-sized base64 string.
export function parseAgentMixer(answer: any, systemName: string): MixerApp[] {
  const list: AgentMixerApp[] = Array.isArray(answer?.apps) ? answer.apps : [];
  const out: MixerApp[] = [];
  for (const item of list.slice(0, 24)) {
    const pid = Number(item?.pid);
    const volume = Number(item?.volume);
    if (!Number.isInteger(pid) || pid < 0 || !Number.isFinite(volume)) continue;
    const system = pid === 0 || item?.system === true;
    const name = system ? systemName : String(item?.name ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
    if (!name) continue;
    const icon = typeof item?.iconBase64 === "string" && /^[A-Za-z0-9+/=]{16,200000}$/.test(item.iconBase64) ? `data:image/png;base64,${item.iconBase64}` : undefined;
    out.push({ id: pid, name, volume: Math.min(1, Math.max(0, volume / 100)), muted: item?.muted === true, system, icon, source: "agent" });
  }
  return out.sort((a, b) => Number(!!a.system) - Number(!!b.system));
}

// One write per key every `ms`; the last value always goes out.
export const WRITE_MS = 120;
export function createThrottle(send: (key: string, value: number) => void, ms = WRITE_MS, timers = { set: (fn: () => void, t: number) => setTimeout(fn, t), clear: (h: any) => clearTimeout(h) }, now = () => Date.now()) {
  const last = new Map<string, number>(), pending = new Map<string, { value: number; handle: any }>();
  return (key: string, value: number) => {
    const waiting = pending.get(key);
    if (waiting) { waiting.value = value; return; }
    const since = now() - (last.get(key) ?? -Infinity);
    if (since >= ms) { last.set(key, now()); send(key, value); return; }
    const entry = { value, handle: undefined as any };
    entry.handle = timers.set(() => { pending.delete(key); last.set(key, now()); send(key, entry.value); }, ms - since);
    pending.set(key, entry);
  };
}

const SYSTEM: Record<string, string> = {
  en: "System sounds", it: "Suoni di sistema", es: "Sonidos del sistema", fr: "Sons système", de: "Systemklänge", pt: "Sons do sistema",
  uk: "Системні звуки", ru: "Системные звуки", zh: "系统声音", ja: "システム音", ko: "시스템 소리", hi: "सिस्टम ध्वनियाँ",
};
export const systemSoundsName = (locale: string) => { const l = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return SYSTEM[l === "ua" ? "uk" : l] ?? SYSTEM.en; };

const audio = () => { try { return (window as any).SteamClient?.System?.Audio; } catch { return undefined; } };

export function CoreAppMixer({ title, locale = "en" }: { title: string; locale?: string }) {
  const [apps, setApps] = React.useState<MixerApp[]>([]);
  const held = React.useRef(new Map<string, number>());
  const send = React.useMemo(() => createThrottle((key, value) => {
    const [source, id] = key.split(":");
    if (source === "agent") void setMixerVolume(Number(id), Math.round(value * 100)).catch(() => undefined);
    else { try { void Promise.resolve(audio()?.SetAppVolume?.(isNaN(Number(id)) ? id : Number(id), value)).catch(() => {}); } catch { /* Kept as it was. */ } }
  }), []);
  React.useEffect(() => {
    let alive = true;
    const read = async () => {
      let next: MixerApp[] = [];
      try { next = parseAgentMixer(await listMixer(), systemSoundsName(locale)); } catch { next = []; }
      if (!next.length) {
        const service = audio();
        if (typeof service?.GetApps === "function" && typeof service?.SetAppVolume === "function") {
          try { next = parseMixerApps(await service.GetApps()).map(app => ({ ...app, source: "steam" as const })); } catch { next = []; }
        }
      }
      // A slider being moved keeps its own value until the read catches up.
      const now = Date.now();
      if (alive) setApps(current => next.map(app => {
        const at = held.current.get(`${app.source}:${app.id}`);
        const mine = current.find(old => old.id === app.id && old.source === app.source);
        return at && mine && now - at < 1500 ? { ...app, volume: mine.volume, muted: mine.muted } : app;
      }));
    };
    void read();
    const timer = window.setInterval(() => void read(), 3000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [locale]);
  if (!apps.length) return null;
  const set = (app: MixerApp, percent: number) => {
    const volume = Math.min(1, Math.max(0, percent / 100));
    held.current.set(`${app.source}:${app.id}`, Date.now());
    setApps(current => current.map(item => item.id === app.id ? { ...item, volume } : item));
    send(`${app.source}:${app.id}`, volume);
  };
  const mute = (app: MixerApp) => {
    const muted = !app.muted;
    held.current.set(`${app.source}:${app.id}`, Date.now());
    setApps(current => current.map(item => item.id === app.id ? { ...item, muted } : item));
    void setMixerMute(Number(app.id), muted).catch(() => undefined);
  };
  return <div className="ph-sound-group" data-core-sound="apps">
    <h4 className="ph-sound-heading">{title}</h4>
    {apps.map(app => <Focusable key={`${app.source}:${app.id}`} className="ph-mixer-row" data-core-mixer-app={String(app.id)} flow-children="horizontal"
      style={{ display: "flex", alignItems: "center", gap: 10 }}>
      {app.icon ? <img src={app.icon} alt="" style={{ width: 28, height: 28, flex: "0 0 28px", objectFit: "contain" }} />
        : <span style={{ width: 28, height: 28, flex: "0 0 28px", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#C9D1D9" }}><TbVolume size={20} /></span>}
      <div style={{ flex: "1 1 auto", minWidth: 0, opacity: app.muted ? 0.55 : 1 }}>
        <SliderField bottomSeparator="none" label={app.name} value={Math.round(app.volume * 100)} min={0} max={100} step={1}
          showValue={true} valueSuffix="%" onChange={(value: number) => set(app, value)} />
      </div>
      {app.source === "agent" && <DialogButton className="ph-mixer-mute" aria-pressed={app.muted} onClick={() => mute(app)}
        style={{ width: 44, minWidth: 44, height: 40, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", color: app.muted ? "#E0314A" : "#D6DCE4" }}>
        {app.muted ? <TbVolumeOff size={20} /> : <TbVolume size={20} />}</DialogButton>}
    </Focusable>)}
  </div>;
}
