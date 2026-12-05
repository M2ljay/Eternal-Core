import { DFL, SP_REACT as React } from "./decky";

// Eternal Core 3.4.5 (Settings > Sound): a volume per app, straight on the Sound page. The source is Steam's own audio
// service (SteamClient.System.Audio: GetApps / SetAppVolume), where this Steam client offers it; with no per-app source
// nothing is drawn (never an empty heading). Pure parts exported for tests/core345.test.mjs.
const { SliderField } = DFL as any;

export type MixerApp = { id: string | number; name: string; volume: number; muted: boolean };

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

const audio = () => { try { return (window as any).SteamClient?.System?.Audio; } catch { return undefined; } };

export function CoreAppMixer({ title }: { title: string }) {
  const [apps, setApps] = React.useState<MixerApp[]>([]);
  React.useEffect(() => {
    let alive = true;
    const read = () => {
      const service = audio();
      if (typeof service?.GetApps !== "function") return;
      Promise.resolve().then(() => service.GetApps()).then((answer: any) => { if (alive) setApps(parseMixerApps(answer)); }).catch(() => { if (alive) setApps([]); });
    };
    read();
    const timer = window.setInterval(read, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  if (!apps.length || typeof audio()?.SetAppVolume !== "function") return null;
  const set = (app: MixerApp, percent: number) => {
    const volume = Math.min(1, Math.max(0, percent / 100));
    setApps(current => current.map(item => item.id === app.id ? { ...item, volume } : item));
    try { void Promise.resolve(audio()?.SetAppVolume?.(app.id, volume)).catch(() => {}); } catch { /* Kept as it was. */ }
  };
  return <div className="ph-sound-group" data-core-sound="apps">
    <h4 className="ph-sound-heading">{title}</h4>
    {apps.map(app => <SliderField key={String(app.id)} bottomSeparator="none" label={app.name} value={Math.round(app.volume * 100)} min={0} max={100} step={1}
      showValue={true} valueSuffix="%" onChange={(value: number) => set(app, value)} />)}
  </div>;
}
