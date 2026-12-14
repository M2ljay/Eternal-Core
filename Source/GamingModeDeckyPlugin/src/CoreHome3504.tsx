import { DFL, SP_REACT as React } from "./decky";
import { call } from "./controlBackend";
import { coreFocus } from "./corePalette";
import { kitCss, KitHint, KitRow, KitToggle } from "./eternalKit";
import { openSettingsLink } from "./dashboardSections";
import { createHomeRefresh, entityValue, homeCopy, homeCss, homeGroups, homeStatusLines, missingLine, parseHomeEntity, parseHomeState, pickerGroups,
  rowPress, serviceNote, toggleFavorite, HOME_MAX_FAVORITES, type HomeAction, type HomeCopy, type HomeEntity, type HomeKind, type HomeView } from "./core3504Home";
import { TbBulb, TbHome, TbLock, TbPalette, TbRobot, TbScript, TbShieldLock, TbTemperature, TbToggleRight } from "react-icons/tb";

// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"): Quick Access > Home, Core's own tab after
// Jarvis's. The house through the agent only (core_home_* in main.py, MarkIIIHost.HomePane.cs): lights with brightness and
// colour temperature, switches, input booleans, fans, automations (enable, Run now), scripts, scenes and sensors, plus the
// household's security entities shown with their state and never driven (locks, alarm panels, garage doors and covers:
// they need the phone). Option B rows from Eternal's kit, crimson #E0314A, the #4B545D plate, Core's Tabler icons. The
// state is read every 30 s while the pane is on screen and not at all once it closes. The pure half is core3504Home.ts.
// Ideas from HA Deck (BSD-3-Clause, (c) 2026 Marker284); no HA Deck code.
const { Focusable, DialogButton, SliderField, TextField } = DFL as any;
const { useCallback, useEffect, useRef, useState } = React;

let sheet: string | undefined;
const homeSheet = () => (sheet ??= kitCss + "\n" + homeCss(coreFocus("row", { important: true }), coreFocus("under", { important: true })));

const ICONS: Record<HomeKind, any> = { light: TbBulb, toggle: TbToggleRight, automation: TbRobot, script: TbScript, scene: TbPalette, sensor: TbTemperature, security: TbShieldLock };

function useHomeState(picker: boolean, rootRef: { current: any }): [HomeView | null | undefined, (next: HomeView | null) => void, () => void] {
  const [view, setView] = useState<HomeView | null | undefined>(undefined);
  const load = useCallback(() => {
    call<[boolean], unknown>("core_home_state", picker).then(answer => setView(parseHomeState(answer))).catch(() => setView(null));
  }, [picker]);
  useEffect(() => {
    const doc = () => { try { return rootRef.current?.ownerDocument ?? document; } catch { return undefined; } };
    const refresh = createHomeRefresh({
      load,
      visible: () => doc()?.hidden !== true,
      schedule: (callback, ms) => window.setTimeout(callback, ms),
      cancel: timer => window.clearTimeout(timer as number),
      onVisibility: listener => {
        const target = doc();
        try { target?.addEventListener?.("visibilitychange", listener); } catch { /* The timer still stops when the pane unmounts. */ }
        return () => { try { target?.removeEventListener?.("visibilitychange", listener); } catch { /* Gone. */ } };
      },
    });
    return () => refresh.stop();
  }, [load]);
  return [view, next => setView(next), load];
}

function Section({ kind, title }: { kind?: HomeKind; title: string }) {
  const Icon = kind ? ICONS[kind] : null;
  return <div className="eternal-kit-section" role="heading" aria-level={3} data-eternal-kit="section">{Icon ? <Icon aria-hidden="true" /> : null}{title}</div>;
}

function StatusBlock({ view, words }: { view: HomeView | null; words: HomeCopy }) {
  const lines = homeStatusLines(view, words);
  if (!lines) return null;
  const open = () => {
    try { (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Settings still opens. */ }
    openSettingsLink("home-assistant");
  };
  return <>
    <KitHint tone="attention">{lines.title}</KitHint>
    <KitHint>{lines.hint}</KitHint>
    {lines.settings ? <KitRow testId="home-open-settings" label={words.openSettings} onActivate={open} /> : null}
  </>;
}

// One entity: the row (a switch for lights and toggles, a value otherwise), Run now beside an automation, and for a light
// that is on its brightness and colour temperature sliders.
function EntityRow({ entity, words, onPress }: { entity: HomeEntity; words: HomeCopy; onPress: (entity: HomeEntity, action: HomeAction, value?: number) => void }) {
  const press = rowPress(entity);
  const isSwitch = press === "toggle";
  const Icon = ICONS[entity.kind];
  const value = entityValue(entity, words);
  const description = entity.kind === "light" && entity.on && entity.brightness !== null ? value : entity.kind === "security" ? words.phoneOnly : "";
  return <>
    <Focusable className="core-home-entity" flow-children="row" data-core-home-entity={entity.id} data-core-home-kind={entity.kind} data-core-home-control={press ? "true" : "false"}>
      <DialogButton className="eternal-kit-row" role={isSwitch ? "switch" : undefined} aria-checked={isSwitch ? entity.on === true : undefined}
        aria-disabled={press ? undefined : true} onClick={() => { if (press) onPress(entity, press); }}>
        <Icon className="core-home-icon" data-on={entity.on === true ? "true" : "false"} aria-hidden="true" />
        <span className="eternal-kit-row-text"><span className="eternal-kit-row-label">{entity.name}</span>{description ? <span className="eternal-kit-row-desc">{description}</span> : null}</span>
        {isSwitch ? <span className="eternal-kit-switch" data-kit-on={entity.on === true ? "true" : "false"} aria-hidden="true" />
          : <span className="eternal-kit-row-value">{entity.kind === "security" ? <TbLock className="core-home-lock" aria-hidden="true" /> : null}{value}</span>}
      </DialogButton>
      {entity.kind === "automation" && press ? <DialogButton className="core-home-action" onClick={() => onPress(entity, "trigger")}>{words.runNow}</DialogButton> : null}
    </Focusable>
    {entity.kind === "light" && entity.on && entity.controllable && entity.available ? <LightSliders entity={entity} words={words} onPress={onPress} /> : null}
  </>;
}

// Sliders send when they stop moving (350 ms), so a sweep is one call, not twenty.
function LightSliders({ entity, words, onPress }: { entity: HomeEntity; words: HomeCopy; onPress: (entity: HomeEntity, action: HomeAction, value?: number) => void }) {
  const [brightness, setBrightness] = useState(entity.brightness ?? 100);
  const [kelvin, setKelvin] = useState(entity.kelvin ?? Math.round((entity.minKelvin + entity.maxKelvin) / 200) * 100);
  const timers = useRef<Record<string, number>>({});
  useEffect(() => { if (entity.brightness !== null) setBrightness(entity.brightness); }, [entity.brightness]);
  useEffect(() => { if (entity.kelvin !== null) setKelvin(entity.kelvin); }, [entity.kelvin]);
  useEffect(() => () => { for (const timer of Object.values(timers.current)) window.clearTimeout(timer); }, []);
  const later = (action: "brightness" | "colorTemp", value: number) => {
    window.clearTimeout(timers.current[action]);
    timers.current[action] = window.setTimeout(() => onPress(entity, action, value), 350);
  };
  return <>
    {entity.supportsBrightness ? <div className="core-home-slider" data-core-home-slider="brightness">
      <SliderField bottomSeparator="none" label={words.brightness} min={1} max={100} step={5} value={brightness} showValue valueSuffix="%"
        onChange={(value: number) => { setBrightness(value); later("brightness", value); }} />
    </div> : null}
    {entity.supportsColorTemp ? <div className="core-home-slider" data-core-home-slider="kelvin">
      <SliderField bottomSeparator="none" label={words.warmth} min={entity.minKelvin} max={entity.maxKelvin} step={100} value={kelvin} showValue valueSuffix=" K"
        onChange={(value: number) => { setKelvin(value); later("colorTemp", value); }} />
    </div> : null}
  </>;
}

// The picker: every entity Home could show, by room when Home Assistant gives rooms (else by kind); each is a switch that
// adds it to Home or takes it away, saved at once (config.json, so the console backup keeps it).
export function HomePicker({ locale, onDone }: { locale: string; onDone?: () => void }) {
  const words = homeCopy(locale);
  const root = useRef<any>(null);
  const [view] = useHomeState(true, root);
  const [favorites, setFavorites] = useState<string[] | null>(null);
  const [note, setNote] = useState("");
  const chosen = favorites ?? view?.favorites ?? [];
  const flip = (id: string) => {
    const next = toggleFavorite(chosen, id);
    if (next.length === chosen.length && !chosen.includes(id)) { setNote(words.full); return; }
    setNote(""); setFavorites(next);
    void call<[string[]], any>("core_home_favorites", next)
      .then(answer => { if (answer?.ok === true && Array.isArray(answer.favorites)) setFavorites(answer.favorites); else setNote(words.failed); })
      .catch(() => setNote(words.failed));
  };
  const groups = view && view.status === "ok" ? pickerGroups(view.entities, view.areas, words) : [];
  return <div ref={root} className="core-home core-home-picker" data-core-home-picker={view?.status ?? "loading"} data-core-home-chosen={chosen.length}>
    <Focusable className="eternal-kit" flow-children="column">
      {onDone ? <KitRow testId="home-picker-done" label={words.done} value={words.chosen.replace("{n}", String(chosen.length)).replace("{max}", String(HOME_MAX_FAVORITES))} onActivate={onDone} /> : null}
      {view === undefined ? <KitHint>{words.loading}</KitHint> : <StatusBlock view={view} words={words} />}
      {note ? <KitHint tone="attention">{note}</KitHint> : null}
      {groups.map(group => <React.Fragment key={group.title}>
        <Section title={group.title} />
        {group.items.map(entity => <KitToggle key={entity.id} testId={"home-pick:" + entity.id} label={entity.name}
          description={entity.security ? `${entityValue(entity, words)} · ${words.phoneOnly}` : entityValue(entity, words)}
          checked={chosen.includes(entity.id)} onChange={() => flip(entity.id)} />)}
      </React.Fragment>)}
    </Focusable>
  </div>;
}

// Quick Access > Home.
export function HomePane({ locale }: { locale: () => string }) {
  const words = homeCopy(locale());
  const root = useRef<any>(null);
  const [picking, setPicking] = useState(false);
  const [view, setView, load] = useHomeState(false, root);
  const [note, setNote] = useState("");
  const reload = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(reload.current), []);
  const press = (entity: HomeEntity, action: HomeAction, value?: number) => {
    setNote("");
    void call<[string, string, number | null], any>("core_home_service", entity.id, action, value ?? null).then(answer => {
      setNote(serviceNote(answer, words));
      const changed = parseHomeEntity(answer?.entity);
      if (changed && view) setView({ ...view, entities: view.entities.map(item => item.id === changed.id ? { ...changed, area: item.area } : item) });
      // Home Assistant can take a moment to report the new state: read again once, shortly after.
      window.clearTimeout(reload.current);
      reload.current = window.setTimeout(load, 1200);
    }).catch(() => setNote(words.failed));
  };
  if (picking) {
    return <div className="core-home-tab" data-core-home-pane="picker" data-core-home-state="picker" data-core-home-count="0" data-core-home-domains=""
      style={{ padding: "4px 0 16px", boxSizing: "border-box" }}>
      <style>{homeSheet()}</style>
      <HomePicker locale={locale()} onDone={() => { setPicking(false); load(); }} />
    </div>;
  }
  const state = view === undefined ? "loading" : view === null ? "unreachable" : view.status;
  const entities = view?.status === "ok" ? view.entities : [];
  return <div ref={root} className="core-home-tab" data-core-home-pane="main" data-core-home-state={state} data-core-home-count={entities.length}
    data-core-home-domains={view?.domains.join(" ") ?? ""} style={{ padding: "4px 0 16px", boxSizing: "border-box" }}>
    <style>{homeSheet()}</style>
    <div className="core-home">
      <Focusable className="eternal-kit" flow-children="column">
        {view === undefined ? <KitHint>{words.loading}</KitHint> : <StatusBlock view={view} words={words} />}
        {note ? <KitHint tone="attention">{note}</KitHint> : null}
        {homeGroups(entities).map(group => <React.Fragment key={group.kind}>
          <Section kind={group.kind} title={words[group.kind]} />
          {group.items.map(entity => <EntityRow key={entity.id} entity={entity} words={words} onPress={press} />)}
          {group.kind === "security" ? <KitHint>{words.securityHint}</KitHint> : null}
        </React.Fragment>)}
        {view?.status === "ok" && !view.chosen ? <KitHint>{words.chooseHint}</KitHint> : null}
        {view?.status === "ok" && missingLine(view, words) ? <KitHint>{missingLine(view, words)}</KitHint> : null}
        {view?.status === "ok" ? <KitRow testId="home-choose" label={words.choose} onActivate={() => setPicking(true)} /> : null}
      </Focusable>
    </div>
  </div>;
}

// The tab's title, in the language Steam has when Quick Access draws it.
export function HomeTitle({ locale }: { locale: () => string }) {
  return <>{homeCopy(locale()).title}</>;
}

export function HomeRailIcon() {
  return <TbHome style={{ width: "1em", height: "1em" }} />;
}

// Settings > Core > Home Assistant: Home's connection (Jarvis's address and token: one connection for both) and the
// picker. The token is typed with Steam's keyboard and sealed by the agent (core_jarvis_secret); it is never shown again.
export function HomeSettings3504({ locale }: { locale: string }) {
  const words = homeCopy(locale);
  const root = useRef<any>(null);
  const [view, , load] = useHomeState(false, root);
  const [picking, setPicking] = useState(false);
  const [address, setAddress] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => { if (view?.address) setAddress(current => current || view.address); }, [view?.address]);
  const saveAddress = async () => {
    const clean = address.trim();
    if (!clean || busy) return;
    setBusy(true); setNote("");
    const answer = await call<[string, string], any>("core_jarvis_connection", "", /^[a-z][a-z0-9+.-]*:\/\//i.test(clean) ? clean : `http://${clean}`).catch(() => undefined);
    setBusy(false);
    if (answer?.ok) load(); else setNote(words.failed);
  };
  const saveToken = async () => {
    const value = token.trim();
    if (!value || busy) return;
    setBusy(true); setNote("");
    const answer = await call<[string, string], any>("core_jarvis_secret", "haToken", value).catch(() => undefined);
    setBusy(false); setToken("");
    if (answer?.ok) load(); else setNote(words.failed);
  };
  return <div ref={root} className="core-home core-home-settings" data-core-home-settings={view?.status ?? "loading"}>
    <style>{homeSheet()}</style>
    <Focusable className="eternal-kit" flow-children="column">
      <Section title={words.settingsTitle} />
      <KitHint>{words.settingsHint}</KitHint>
      {view && view.status !== "ok" ? <KitHint tone="attention">{homeStatusLines(view, words)?.title ?? ""}</KitHint> : null}
      <Focusable className="eternal-kit-plate" flow-children="column" data-core-home-setup="address">
        <TextField label={words.address} value={address} disabled={busy} onChange={(event: any) => setAddress(String(event?.target?.value ?? "").slice(0, 512))}
          onKeyDown={(event: any) => { if (event?.key === "Enter") void saveAddress(); }} />
        <DialogButton className="core-home-action" disabled={busy || !address.trim() || address.trim() === view?.address} onClick={() => void saveAddress()}>{words.save}</DialogButton>
      </Focusable>
      <Focusable className="eternal-kit-plate" flow-children="column" data-core-home-setup="token">
        <TextField label={words.token} bIsPassword={true} value={token} disabled={busy}
          onChange={(event: any) => setToken(String(event?.target?.value ?? "").slice(0, 4096))}
          onKeyDown={(event: any) => { if (event?.key === "Enter") void saveToken(); }} />
        <DialogButton className="core-home-action" disabled={busy || !token.trim()} onClick={() => void saveToken()}>{words.save}</DialogButton>
      </Focusable>
      {note ? <KitHint tone="attention">{note}</KitHint> : null}
      {picking ? <HomePicker locale={locale} onDone={() => setPicking(false)} />
        : <KitRow testId="home-settings-choose" label={words.choose} description={words.chooseHint} disabled={view?.status !== "ok"} onActivate={() => setPicking(true)} />}
    </Focusable>
  </div>;
}
