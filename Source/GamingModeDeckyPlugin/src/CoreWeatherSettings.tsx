// Eternal Core 3.4.6: Core's own weather (Core Dashboard > Settings > Look > Weather): on or off, °F or °C, and the place,
// found by typing a city with Steam's on-screen keyboard and picking one of the places found. The backend reads the
// forecast and draws it in the top bar and on the screensaver (quick_settings/core_weather.py); its place was carried over
// once from the Weather plugin. Failures are one plain sentence with Try again.

import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { weatherCopy, placeLabel, fill, type WeatherPlace } from "./coreWeatherLocale";

const { ToggleField, DropdownItem, ButtonItem, TextField, Focusable } = DFL as any;

type WeatherState = {
  settings: { enabled: boolean; units: "fahrenheit" | "celsius"; location: WeatherPlace | null; pending?: string };
  reading: { temp: string; unit: string } | null;
};

const okState = (value: any): WeatherState | null =>
  value && typeof value === "object" && value.settings && typeof value.settings === "object" ? value as WeatherState : null;

function Line({ text, problem }: { text: string; problem?: boolean }) {
  return <div className="ph-core-weather-line" data-core-weather-line={problem ? "problem" : ""}
    style={{ margin: "6px 2px 10px", color: problem ? "#E8A0AA" : "#A9B2BC", fontSize: 13, lineHeight: 1.4 }}>{text}</div>;
}

export function CoreWeatherSettings({ locale }: { locale: string }) {
  const text = weatherCopy(locale);
  const [state, setState] = React.useState<WeatherState | null>(null);
  const [draft, setDraft] = React.useState("");
  const [places, setPlaces] = React.useState<WeatherPlace[] | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<"" | "offline">("");
  const [note, setNote] = React.useState("");
  const language = typeof navigator !== "undefined" ? navigator.language : "en-US";

  React.useEffect(() => {
    let alive = true;
    void call<[string], unknown>("core_weather_state", language).then(value => { if (alive) setState(okState(value)); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const save = async (patch: Record<string, unknown>) => {
    try { const next = okState(await call<[Record<string, unknown>], unknown>("core_weather_save", patch)); if (next) setState(next); return next; }
    catch { return null; }
  };
  const search = async () => {
    const query = draft.trim();
    if (query.length < 2 || busy) return;
    setBusy(true); setProblem(""); setNote(""); setPlaces(null);
    try {
      const answer: any = await call<[string, string], unknown>("core_weather_search", query, language);
      if (answer?.ok === false) setProblem("offline");
      else setPlaces(Array.isArray(answer?.places) ? answer.places.slice(0, 6) : []);
    } catch { setProblem("offline"); }
    finally { setBusy(false); }
  };
  const choose = async (place: WeatherPlace) => {
    const next = await save({ location: place });
    if (next) { setPlaces(null); setDraft(""); setNote(fill(text.chosen, { place: place.name })); }
    else setProblem("offline");
  };

  const settings = state?.settings;
  const enabled = settings?.enabled !== false;
  const current = settings?.location ? (state?.reading ? fill(text.now, { place: placeLabel(settings.location), temp: `${state.reading.temp}${state.reading.unit}` }) : placeLabel(settings.location)) : text.noPlace;
  return <Focusable className="ph-core-weather" data-core-settings-weather="" flow-children="column" style={{ padding: "8px 0", display: "flex", flexDirection: "column", gap: 10 }}>
    <ToggleField bottomSeparator="none" label={text.on} description={text.onHint} checked={enabled} disabled={!state} onChange={(on: boolean) => void save({ enabled: on })} />
    <DropdownItem label={text.units} layout="below" bottomSeparator="none" selectedOption={settings?.units ?? "fahrenheit"} disabled={!state || !enabled}
      rgOptions={[{ data: "fahrenheit", label: text.fahrenheit }, { data: "celsius", label: text.celsius }]}
      onChange={(option: { data: string }) => void save({ units: option.data })} />
    <div className="ph-core-subhead">{text.place}</div>
    <Line text={current} />
    <TextField label={text.find} description={text.findHint} value={draft} disabled={!state || busy}
      onChange={(event: any) => setDraft(String(event?.target?.value ?? "").slice(0, 80))}
      onKeyDown={(event: any) => { if (event?.key === "Enter") void search(); }} />
    <ButtonItem layout="below" bottomSeparator="none" disabled={!state || busy || draft.trim().length < 2} onClick={() => void search()}>{text.search}</ButtonItem>
    {busy && <Line text={text.searching} />}
    {problem === "offline" && <>
      <Line text={text.offline} problem={true} />
      <ButtonItem layout="below" bottomSeparator="none" onClick={() => void search()}>{text.tryAgain}</ButtonItem>
    </>}
    {places && places.length === 0 && <Line text={text.none} />}
    {places && places.map(place => <ButtonItem key={`${place.latitude},${place.longitude}`} layout="below" bottomSeparator="none" onClick={() => void choose(place)}>{placeLabel(place)}</ButtonItem>)}
    {note && <Line text={note} />}
  </Focusable>;
}
