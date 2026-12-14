// Eternal Core 3.4.5: the settings of Core's notifications (Core Dashboard > Settings > Notifications) and of its launch
// screen (Settings > Look > Launch screen). Steam's own controls in Core's look (crimson pill toggles, crimson slider
// fills: coreUiStyles.ts), controller-first, nothing that leaves Big Picture. State: coreFoldState.ts.

import { DFL, SP_REACT as React } from "./decky";
import { foldState } from "./coreFoldState";
import { NOTIFY_KINDS, NOTIFY_POSITIONS, MIN_DURATION_MS, MAX_DURATION_MS, DURATION_STEP_MS, previewPayload, type NotifyKind, type NotifyPosition } from "./coreNotify";
import { notifyCopy, launchCopy, secondsText } from "./coreFoldLocale";
import { toastPlaceCopy } from "./coreToastPlaceLocale";
import { call } from "./controlBackend";
import { toastWords } from "./core3501Locale";
import { decorateToast, previewSamples } from "./coreToastStyle";
import { CORE } from "./corePalette";
import { cleanIconKey, iconKeyWords } from "./core3502Warp"; // 3.5.2 (Warp)
import { AchievementSourcesSettings } from "./Core3504AchieveUi"; // 3.5.4 (console achievements)

const { ToggleField, DropdownItem, SliderField, ButtonItem, TextField, DialogButton } = DFL as any;

const useFold = () => React.useSyncExternalStore(foldState.subscribe, foldState.get, foldState.get);

function Note({ text }: { text: string }) {
  return <div className="ph-core-note" data-core-fold-note="" style={{ margin: "8px 2px 12px", padding: "10px 12px", background: "#1A1D21", borderLeft: "3px solid #E0314A", color: "#C9D1D9", fontSize: 13, lineHeight: 1.4 }}>{text}</div>;
}
function Subhead({ text }: { text: string }) {
  return <div className="ph-core-subhead">{text}</div>;
}
// 3.5.1 (Mark V, Settings > Notifications): a slider's value inline, right-aligned beside its label (as Voice's
// Microphone volume shows it), instead of a description line under it: each row is one line shorter.
export function InlineValue({ label, value }: { label: string; value: string }) {
  return <span className="core-fold-inline" data-core-fold-inline="" style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, width: "100%" }}>
    <span>{label}</span><span data-core-fold-value="" style={{ marginLeft: "auto", color: CORE.hint, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</span>
  </span>;
}

export function NotificationsSettings({ locale }: { locale: string }) {
  const state = useFold();
  const text = notifyCopy(locale), place = toastPlaceCopy(locale), words = toastWords(locale);
  const settings = state.notify;
  const [next, setNext] = React.useState(0);
  React.useEffect(() => { if (!state.loaded) void foldState.load(); }, [state.loaded]);
  // 3.5.1: each kind once, then each new tone and rarity tier (coreToastStyle.ts previewSamples), decorated as real toasts.
  const preview = () => {
    const samples = [...NOTIFY_KINDS.map(kind => previewPayload(kind, { title: text.kinds[kind], body: text.sample })), ...previewSamples({ title: text.kinds.achievement, body: text.sample })];
    const sample = samples[next % samples.length];
    setNext(next + 1);
    void call("core_notify_emit", decorateToast(sample, { locale })).catch(() => undefined);
  };
  return <div className="ph-core-fold" data-core-settings-notifications="">
    {state.notifyStandDown && <Note text={text.standDown} />}
    <ToggleField bottomSeparator="none" label={text.on} description={text.onHint} checked={settings.enabled} onChange={(on: boolean) => void foldState.saveNotify({ enabled: on })} />
    <DropdownItem label={text.place} layout="below" bottomSeparator="none" selectedOption={settings.position} disabled={!settings.enabled}
      rgOptions={NOTIFY_POSITIONS.map(value => ({ data: value, label: place.options[value] }))}
      onChange={(option: { data: NotifyPosition }) => void foldState.saveNotify({ position: option.data })} />
    <ToggleField bottomSeparator="none" label={text.sounds} description={words.soundsHint} checked={settings.sounds} disabled={!settings.enabled} onChange={(on: boolean) => void foldState.saveNotify({ sounds: on })} />
    <ToggleField bottomSeparator="none" label={words.autoShot} description={words.autoShotHint} checked={settings.auto_screenshot} disabled={!settings.enabled} onChange={(on: boolean) => void foldState.saveNotify({ auto_screenshot: on })} />
    <ToggleField bottomSeparator="none" label={text.volume} description={text.volumeHint} checked={settings.volume_overlay} disabled={!settings.enabled} onChange={(on: boolean) => void foldState.saveNotify({ volume_overlay: on })} />
    <ButtonItem layout="below" bottomSeparator="none" description={text.previewHint} disabled={state.notifyStandDown} onClick={preview}>{text.preview}</ButtonItem>
    <Subhead text={text.durations} />
    <div className="ph-core-fold-hint" style={{ margin: "0 2px 6px", color: "#A9B2BC", fontSize: 13 }}>{text.durationsHint}</div>
    {NOTIFY_KINDS.map((kind: NotifyKind) => <SliderField key={`d-${kind}`} bottomSeparator="none" label={<InlineValue label={text.kinds[kind]} value={secondsText(text.seconds, settings.duration_by_kind[kind] / 1000)} />}
      value={settings.duration_by_kind[kind]} min={MIN_DURATION_MS} max={MAX_DURATION_MS} step={DURATION_STEP_MS} showValue={false} disabled={!settings.enabled}
      onChange={(value: number) => void foldState.saveNotify({ duration_by_kind: { [kind]: value } as any })} />)}
    <Subhead text={text.show} />
    <div className="ph-core-fold-hint" style={{ margin: "0 2px 6px", color: "#A9B2BC", fontSize: 13 }}>{text.showHint}</div>
    {NOTIFY_KINDS.map((kind: NotifyKind) => <ToggleField key={`v-${kind}`} bottomSeparator="none" label={text.kinds[kind]} checked={settings.visible_kinds[kind]} disabled={!settings.enabled}
      onChange={(on: boolean) => void foldState.saveNotify({ visible_kinds: { [kind]: on } as any })} />)}
    <AchievementSourcesSettings locale={locale} />
  </div>;
}

export function LaunchScreenSettings({ locale }: { locale: string }) {
  const state = useFold();
  const text = launchCopy(locale);
  const settings = state.launch;
  React.useEffect(() => { if (!state.loaded) void foldState.load(); }, [state.loaded]);
  return <div className="ph-core-fold" data-core-settings-launch="">
    {state.launchStandDown && <Note text={text.standDown} />}
    <ToggleField bottomSeparator="none" label={text.on} description={text.onHint} checked={settings.enabled} onChange={(on: boolean) => void foldState.saveLaunch({ enabled: on })} />
    <ToggleField bottomSeparator="none" label={text.info} description={text.infoHint} checked={settings.launch_info} disabled={!settings.enabled} onChange={(on: boolean) => void foldState.saveLaunch({ launch_info: on })} />
    <SliderField bottomSeparator="none" label={text.exitDelay} description={`${text.exitDelayHint} ${secondsText(text.seconds, settings.exit_delay_seconds)}`}
      value={settings.exit_delay_seconds} min={0} max={10} step={0.5} showValue={false} disabled={!settings.enabled}
      onChange={(value: number) => void foldState.saveLaunch({ exit_delay_seconds: value })} />
    <ToggleField bottomSeparator="none" label={text.timeout} description={text.timeoutHint} checked={settings.timeout_enabled} disabled={!settings.enabled} onChange={(on: boolean) => void foldState.saveLaunch({ timeout_enabled: on })} />
    {settings.timeout_enabled && <SliderField bottomSeparator="none" label={text.timeoutAfter} description={secondsText(text.seconds, settings.timeout_seconds)}
      value={settings.timeout_seconds} min={5} max={60} step={1} showValue={false} disabled={!settings.enabled}
      onChange={(value: number) => void foldState.saveLaunch({ timeout_seconds: value })} />}
    <LaunchIconKey locale={locale} />
  </div>;
}

// 3.5.2 (Warp): the SteamGridDB key for Warp's high-resolution game icons, typed with Steam's on-screen keyboard (the
// desktop app is being retired). Masked; saved by Core's agent where the desktop app keeps it (main.py
// core_steamgriddb_key, agent MarkIIIHost.LaunchIcons.cs); never shown again: the label says "saved", as Jarvis's setup.
export function LaunchIconKey({ locale }: { locale: string }) {
  const words = iconKeyWords(locale);
  const [saved, setSaved] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState("");
  const load = React.useCallback(() => { void (call("core_launch_icons_state") as Promise<any>).then(state => setSaved(state?.keySaved === true)).catch(() => undefined); }, []);
  React.useEffect(() => { load(); }, [load]);
  const save = async () => {
    const key = cleanIconKey(value);
    if (!key || busy) return;
    setBusy(true); setNote("");
    const answer: any = await (call("core_steamgriddb_key", key) as Promise<any>).catch(() => undefined);
    setBusy(false);
    if (answer?.ok) { setValue(""); setSaved(true); setNote(words.done); load(); }
    else setNote(answer?.error === "invalid-key" || answer?.error === "bad-key" ? words.invalid : words.failed);
  };
  return <div className="ph-core-fold-key" data-core-icon-key="">
    <TextField label={`${words.label}${saved ? ` · ${words.saved}` : ""}`} description={words.hint} data-core-icon-key-saved={saved ? "true" : "false"}
      bIsPassword={true} value={value} disabled={busy}
      onChange={(event: any) => setValue(String(event?.target?.value ?? "").slice(0, 256))}
      onKeyDown={(event: any) => { if (event?.key === "Enter") void save(); }} />
    <DialogButton disabled={busy || !cleanIconKey(value)} onClick={() => void save()}>{words.save}</DialogButton>
    {note ? <div className="ph-core-fold-hint" role="status" style={{ margin: "6px 2px", color: "#A9B2BC", fontSize: 13 }}>{note}</div> : null}
  </div>;
}
