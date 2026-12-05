import { registerQamVisibilityDocument } from './qamTabVisibility';
import { CoreLockup } from "./coreMarks";
import { call } from "./controlBackend";
import { CORE, CORE_RADII, coreEdgeBarCss } from "./corePalette";
import { DFL, SP_REACT as React, toaster } from "./decky";
import { TbPower, TbDeviceTv, TbVolume, TbDeviceGamepad2, TbSettings, TbRestore, TbGauge, TbBolt, TbEye, TbMicrophone, TbHome, TbPhoto, TbDownload, TbHeartbeat } from "react-icons/tb";
import { controlLocale, controlStatus } from "./controlCenterLocale";
import { normalizeControlPreferences, visibleControlTabs, TAB_GROUP, type ControlPreferences, type ControlTab, type CoreGroup } from "./controlCenterState";
import { topbarDateCopy, topbarDateOptions } from "./topbarDateLocale";
import { QuickSettingsContent } from "./quickSettings";
import { ControlSection } from "./ControlSection";
import { getDeckyHostSnapshot, subscribeDeckyHost, setDeckyHostEnabled, setDeckyNativeHidden } from "./deckyHost";
import { getOnboardingExtraCopy } from "./onboardingLocale";
import { registerOnboardingQamDocument, replayPlayhubOnboarding } from "./onboardingIntegration";
import { useOnboardingControlShowcase } from "./onboardingControlShowcase";
import { reportPlayhubOnboardingAction } from "./onboardingRuntime";
import { DeviceSettings } from "./DeviceSettings";
import { useControlSections } from "./useControlSections";
import { quickSettingsGroups } from "./quickSettings/groups";
import { MsiChargeLimit } from "./quickSettings/MsiChargeLimit";

import { QamSettings } from "./QamSettings";
import { coreQamCopy } from "./coreQamLocale";
import { menuInputSetting } from "./coreMenuInput";
import { fullPanelsSetting, storeThemeSetting } from "./coreUiSetting";
import { CoreUiSection } from "./CoreUiSection";
import { setUiTourLookSection } from "./CoreUiTourPanel";
import { holdTopWhileFits, pinScrollLeft } from "./coreQamScroll";
import { bootSoundSetting, bootSoundWords } from "./coreBootSoundSetting";
import { toastPositionSetting, TOAST_POSITIONS, TOAST_POSITION_READY, type ToastPosition } from "./coreToastPosition";
import { toastPlaceCopy } from "./coreToastPlaceLocale";
import { quickCopy, quickRows } from "./coreQuickPanel";
import { ClubSettings } from "./club";
import { clubCopy } from "./club/clubLocale";
import { coreUpdatesCopy, fillCopy } from "./coreUpdatesLocale";
import { itemList, parseCoreUpdate, settleForks, waitingItems, type WaitingItem } from "./coreUpdates";
import { readInstalledPlugins, subscribeInstalledPlugins, subscribePluginProgress } from "./pluginStoreDecky";
import { parseForkRows } from "./forkUpdates";
import { healthSummary, type HealthAnswer } from "./healthReport";
import { openDashboardAt } from "./dashboardSections";
import { jarvisRuntime } from "./JarvisSection";
import { CoreAppMixer } from "./CoreAppMixer";
import { NotificationsSettings, LaunchScreenSettings } from "./CoreFoldSettings";
import { launchCopy } from "./coreFoldLocale";
import { CoreWeatherSettings } from "./CoreWeatherSettings";
import { weatherCopy } from "./coreWeatherLocale";
import { core345Copy } from "./core345Locale";

const { Focusable, DialogButton, ToggleField, DropdownItem, ScrollPanel, GamepadButton } = DFL as any;
let prefs = normalizeControlPreferences({});
let loaded = false;
let loading: Promise<void> | undefined;
let write = Promise.resolve();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

function TopbarDateSettings({ state, update, locale }: { state: ControlPreferences; update: (next: ControlPreferences, locale: string) => void; locale: string }) {
  const text = topbarDateCopy(locale);
  return <Focusable flow-children="column" style={{ padding: "8px 0", display: "flex", flexDirection: "column", gap: 10 }}>
    <ToggleField label={text.dateLabel} description={text.dateDescription} bottomSeparator="none"
      checked={state.topbarDateEnabled} onChange={(enabled: boolean) => update({ ...state, topbarDateEnabled: enabled }, locale)} />
    <ToggleField bottomSeparator="none" label={text.leftLabel} description={text.leftDescription} checked={state.topbarClockLeft} onChange={(enabled: boolean) => update({ ...state, topbarClockLeft: enabled }, locale)} />
    <DropdownItem label={text.formatLabel} layout="below" bottomSeparator="none" selectedOption={state.topbarDateFormat}
      disabled={!state.topbarDateEnabled} rgOptions={topbarDateOptions(locale)}
      onChange={(option: { data: string }) => update({ ...state, topbarDateFormat: option.data }, locale)} />
  </Focusable>;
}

function OnboardingInputCapture({ active }: { active: boolean }) {
  const root = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!active || !root.current) return;
    const button = root.current.querySelector("button") as HTMLButtonElement | null;
    const focus = () => button?.focus?.({ preventScroll: true });
    focus();
    const owner = root.current.ownerDocument.defaultView;
    const frame = owner?.requestAnimationFrame(focus);
    return () => { if (frame !== undefined) owner?.cancelAnimationFrame(frame); };
  }, [active]);
  if (!active) return null;
  const consume = (event: any) => { event?.preventDefault?.(); event?.stopPropagation?.(); };
  return <div ref={root} data-playhub-onboarding-input-capture="true" style={{ position: "fixed", inset: 0,
    overflow: "hidden", opacity: 0.001, pointerEvents: "auto", zIndex: 2147483646 }}>
    <DialogButton tabIndex={0} onClick={(event: any) => { consume(event); reportPlayhubOnboardingAction("confirm"); }}
      onCancelButton={consume} style={{ width: "100%", height: "100%", minWidth: "100%", minHeight: "100%", padding: 0 }} />
  </div>;
}
// UI Tour (coreUiTour.ts): Quick Access > Core > Look opened and closed through the same section state its header
// changes, never by touching the header.
export const coreLookSection = {
  open: () => prefs.expandedSections.includes("group/look"),
  set: (open: boolean) => {
    const has = prefs.expandedSections.includes("group/look");
    if (has === open) return;
    update({ ...prefs, expandedSections: open ? [...prefs.expandedSections, "group/look"] : prefs.expandedSections.filter(id => id !== "group/look") }, "en");
  },
};
setUiTourLookSection(coreLookSection);
function update(next: ControlPreferences, locale: string) {
  prefs = normalizeControlPreferences(next);
  listeners.forEach(listener => listener());
  const snapshot = prefs;
  write = write.catch(() => {}).then(async () => { await call("save_panel_preferences", snapshot); }).catch(() => {
    toaster.toast({ title: "Core", body: controlLocale(locale).saveError });
  });
}
// 3.3.13 (the user's choice after the TV test): no Quick block. Its Display and Sound rows repeated the sections (the
// same output, resolution, refresh, HDR and sound output controls are in Display & performance and Sound), and Power is
// a section of its own after Display & performance: Sleep, Restart, Shut down and Core's Steam update card. Text wraps
// anywhere (a long snapshot path never runs under the rail).
// 3.3.12 (second pass, the QAMCore board as approved): Quick held Display, Sound and Power (Sleep, Restart, Shut down and
// Core's Steam updates); Performance moved into "Display & performance" as Performance profile. The sections, in order:
// Sound, Display & performance (Performance profile, the display, Frame timing, This game's graphics, NVIDIA or AMD,
// whichever the PC has, Lossless Scaling), Controller (with the menu back buttons and trackpads), Voice, Home Assistant,
// Downloads (only while a store download runs), Look, System. CORE-UI.md lists where every control went.
// 3.3.11 (the approved QAMCore board): Quick Access > Core is one scrolling list. No inner icon row and no gear:
// a Quick block that is always open (Display, Sound, Performance, Power; each opens its picker or actions under it), then
// sections that open and close with A and keep their state (expandedSections): Sound, Display & graphics, Controller,
// Downloads (only while a store download runs), Look, System. Square gunmetal rows, the crimson focus bar, section
// headers with a hairline under them and a chevron. The Decky sub-tab is gone (Decky keeps Steam's own rail tab), and
// so are News and Club (Club lives on Home). Everything else the old tabs held is here.
// 3.4.0: Core tab's top fade while scrolled (watchTopFade, below).
export const TOP_FADE_PX = 20;
export const SCROLLED_ATTRIBUTE = "data-ph-scrolled";
const css = `
.ph-sound-page{display:flex;flex-direction:column;gap:14px}
.ph-sound-group{background:${CORE.gunmetal};border-radius:${CORE_RADII.panel}px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.ph-sound-heading{margin:0 0 4px;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:${CORE.steel}}
.ph-controls{width:100%;max-width:100%;min-width:0;box-sizing:border-box;color:inherit;letter-spacing:0;padding:0 12px 24px}
/* Backstop: overflow-x clip (unlike hidden, it has no scroll position) keeps anything inside Core's tab from widening the tab's scroller. */
.ph-controls{overflow-x:clip}
.ph-controls *{box-sizing:border-box;letter-spacing:0;overflow-wrap:anywhere;min-width:0}
.ph-controls [class*="PanelSection"]::after,.ph-controls [class*="Field"]::after,.ph-controls [class*="Field"]::before{display:none!important}
.ph-controls [class*="PanelSection"],.ph-controls [class*="Field"]{border-top:0!important;border-bottom:0!important}
.ph-controls hr,.ph-controls [role="separator"],.ph-controls [class*="FieldSeparator"],.ph-controls [class*="PanelSectionSeparator"],.ph-controls [class*="Divider"]:empty,.ph-controls [class*="divider"]:empty{display:none!important}
.ph-controls [class*="BottomSeparator"],.ph-controls [class*="WithSeparator"]{border-top:0!important;border-bottom:0!important;box-shadow:none!important}
.ph-controls [class*="BottomSeparator"]::before,.ph-controls [class*="BottomSeparator"]::after,.ph-controls [class*="WithSeparator"]::before,.ph-controls [class*="WithSeparator"]::after{display:none!important}
.ph-quick-label{margin:6px 2px 8px;font-size:11px;font-weight:600;letter-spacing:.14em!important;text-transform:uppercase;color:${CORE.hint}}
.ph-quick{display:flex;flex-direction:column;gap:4px;margin:0 0 14px}
.ph-controls .ph-quick-row{width:100%!important;min-width:0!important;max-width:100%!important;min-height:52px!important;margin:0!important;padding:0 14px!important;display:flex!important;align-items:center;gap:12px;
  background:${CORE.gunmetal}!important;color:${CORE.steel}!important;border:0!important;border-radius:${CORE_RADII.control}px!important;box-shadow:none!important;transform:none!important;font-size:16px!important;text-align:left}
.ph-controls .ph-quick-row.gpfocus,.ph-controls .ph-quick-row:focus-visible,.ph-controls .ph-quick-row:hover{background-color:${CORE.gunmetalRaised}!important;color:${CORE.white}!important;${coreEdgeBarCss(CORE.crimson, true)}}
.ph-quick-row svg{width:20px;height:20px;flex:none}
.ph-quick-row .ph-quick-value{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:14px;color:${CORE.hint};min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ph-quick-row .ph-quick-value svg{width:14px;height:14px}
.ph-quick-panel{padding:6px 4px 10px 14px}
.ph-power-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.ph-controls .ph-power-actions .DialogButton{min-width:0!important;height:44px!important;padding:0 4px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;font-size:14px!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetal}!important;color:${CORE.steel}!important;box-shadow:none!important}
.ph-power-updates{margin-top:8px}
.ph-controls .ph-power-actions .DialogButton.gpfocus{background-color:${CORE.gunmetalRaised}!important;color:${CORE.white}!important;${coreEdgeBarCss(CORE.crimson, true)}}
.ph-control-section{width:100%;min-width:0;margin:0;border:0!important}
.ph-controls .ph-control-section-title{width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;min-height:48px!important;padding:10px 14px!important;display:flex!important;align-items:center;justify-content:space-between;gap:8px;border:0!important;
  background:transparent!important;color:${CORE.steel}!important;border-radius:${CORE_RADII.control}px!important;transform:none!important;font-size:16px!important;white-space:normal!important}
.ph-controls .ph-control-section-title.gpfocus,.ph-controls .ph-control-section-title:focus-visible,.ph-controls .ph-control-section-title:hover{background-color:${CORE.gunmetalRaised}!important;color:${CORE.white}!important;${coreEdgeBarCss(CORE.crimson, true)}}
.ph-control-section-title strong{font-weight:600;overflow-wrap:anywhere}
.ph-control-section-title>span{display:flex;gap:12px;align-items:center;text-align:left;min-width:0}
.ph-control-section-title svg{width:18px;height:18px;flex:none}
.ph-control-section-body{min-height:0;padding:4px 0 10px}
.ph-core-group>.ph-control-section>.ph-control-section-title{min-height:52px!important;box-shadow:inset 0 -1px 0 ${CORE.gunmetal}!important;font-size:17px!important}
.ph-core-group>.ph-control-section>.ph-control-section-title.gpfocus{${coreEdgeBarCss(CORE.crimson, true)}}
.ph-core-group .ph-control-section-body .ph-control-section-title{font-size:15px!important}
.ph-controls .ph-settings-action{width:100%!important;display:flex!important;align-items:center;gap:10px;white-space:normal!important;text-align:left;border-radius:${CORE_RADII.control}px!important}
.ph-settings-action svg{flex:none;width:18px;height:18px}
.ph-controls .qsRedesign{padding:0 0 4px!important}
.ph-controls .qsCardBody{gap:12px;padding:8px 0!important}
/* 3.3.15 (QAM review Q4): every nested block starts at one edge (Steam's and Decky's PanelSection, row and field paddings
   no longer step each level inward), no empty band after a hint line, one chevron that turns when a section opens. */
.ph-control-section-body [class*="PanelSection"],.ph-control-section-body [class*="PanelSectionRow"]{padding-left:0!important;padding-right:0!important;margin-left:0!important;margin-right:0!important}
/* 3.3.18 (snapshots 20261202-125405/125412/125447): Steam's dialog fields carry a negative horizontal margin on both sides
   (their focus highlight reaches past the row). Only the left one was zeroed, so every toggle and button row inside an
   open section ran past the tab's right edge; with focus on one Steam scrolled the tab's scroller sideways to show it
   (overflow-x: hidden still scrolls by script) and the column lost its first letters. Both margins are zero now. */
.ph-control-section-body [class*="Field"]{padding-left:0!important;padding-right:0!important;margin-left:0!important;margin-right:0!important}
.ph-control-section-body [class*="FieldChildren"]{padding-left:0!important;margin-left:0!important}
.ph-control-section-body [class*="PanelSectionTitle"]{padding-left:0!important;margin-top:8px!important;margin-bottom:4px!important}
.ph-controls [class*="FieldDescription"]{margin-bottom:0!important;padding-bottom:0!important}
.ph-controls [class*="Field"]{padding-bottom:6px!important;min-height:0!important}
.ph-control-section-body>.ph-control-section,.ph-control-section-body .qsCardBody{margin-left:0!important;padding-left:0!important}
.ph-chevron{transition:transform 120ms ease-out;transform:rotate(0deg)}
.ph-chevron.open{transform:rotate(90deg)}
.ph-core-subhead{margin:12px 2px 6px;font-size:11px;font-weight:600;letter-spacing:.14em!important;text-transform:uppercase;color:${CORE.hint}}
/* 3.4.0 (UI Tour 54-qam-core.png): the "+" rows of the plugins not on the rail (QamShortcutsView, AvailableRow) on Core's
   row rhythm: Steam's empty label row of a ButtonItem laid out "below" is gone, and so are the field's paddings; 4 px
   between rows, as .ph-quick (they stood 44 px apart). */
.ph-controls [data-ph-available-row]{margin-bottom:4px!important}
.ph-controls [data-ph-available-row] [class*="FieldLabelRow"]{display:none!important}
.ph-controls [data-ph-available-row] [class*="Field"]{padding-top:0!important;padding-bottom:0!important;margin-top:0!important;margin-bottom:0!important;min-height:0!important}
.ph-controls [class*="PanelSectionRow"]:has(> [data-ph-available-row]){padding-top:0!important;padding-bottom:0!important;margin:0!important}
/* 3.4.3 (coreQuickPanel.ts): the Quick panel's control blocks (sound output and volume, the performance profile) on
   the rows' gunmetal, so the panel reads as one column of Core rows. */
.ph-quick-controls{background:${CORE.gunmetal};border-radius:${CORE_RADII.panel}px;padding:4px 14px}
.ph-quick-controls:empty{display:none}
.ph-quick-controls [class*="PanelSection"],.ph-quick-controls [class*="Field"]{padding-left:0!important;padding-right:0!important;margin-left:0!important;margin-right:0!important}
.ph-quick .ph-power-actions{margin:0}
/* 3.4.6 (queue 20): no padding under the Quick panel: the column is exactly the panel, so it never outgrows Steam's
   scroller by the padding alone (coreQamScroll.ts holdTopWhileFits holds it at its top). */
.ph-controls:has([data-core-quick-panel]){padding-bottom:0}
.ph-controls [data-core-quick-panel]{margin-bottom:0}
/* The Core Dashboard's Settings page: the same controls, a wider column. */
.ph-controls.ph-controls-page{padding:0 0 24px}
.ph-controls-page .ph-settings-page{display:flex;flex-direction:column;gap:6px}
.ph-controls-page .ph-control-section-title{min-height:52px!important}
[${SCROLLED_ATTRIBUTE}]:has(.ph-controls){-webkit-mask-image:linear-gradient(180deg,transparent 0,black ${TOP_FADE_PX}px)!important;mask-image:linear-gradient(180deg,transparent 0,black ${TOP_FADE_PX}px)!important}
`;

// 3.4.0 (UI Tour 54-qam-core.png: an empty gunmetal strip under the title): with Core's tab scrolled, the row above the
// first whole one showed as a 16 px sliver at the scroller's top edge, under the title (there, the button of the "+"
// row above CSS Loader). While the tab is scrolled its scroller (Steam's tab column) fades its top TOP_FADE_PX out
// (data-ph-scrolled), so a row passing under the title fades instead of standing as a strip.
function watchTopFade(element: HTMLElement): () => void {
  let scroller: HTMLElement | null = null;
  try {
    const view = element.ownerDocument?.defaultView;
    for (let node = element.parentElement; node && !scroller; node = node.parentElement) {
      const overflow = view?.getComputedStyle?.(node).overflowY ?? "";
      if (/auto|scroll/.test(overflow) && node.scrollHeight > node.clientHeight + 1 && !node.closest?.(".ph-controls")) scroller = node;
    }
  } catch { scroller = null; }
  if (!scroller) return () => {};
  const target = scroller;
  const sync = () => { const on = target.scrollTop > 2; if (on !== target.hasAttribute(SCROLLED_ATTRIBUTE)) target.toggleAttribute(SCROLLED_ATTRIBUTE, on); };
  sync();
  target.addEventListener("scroll", sync, { passive: true });
  return () => { target.removeEventListener("scroll", sync); target.removeAttribute(SCROLLED_ATTRIBUTE); };
}

// Steam's own power calls (the same the Steam menu's Power entry makes).
const steamSystem = () => (window as any).SteamClient?.System;
const powerAction = (name: "SuspendPC" | "RestartPC" | "ShutdownPC") => () => { try { steamSystem()?.[name]?.(); } catch { /* Steam keeps running. */ } };

function PowerActions({ text }: { text: ReturnType<typeof coreQamCopy> }) {
  return <Focusable className="ph-power-actions" flow-children="row">
    <DialogButton onClick={powerAction("SuspendPC")}>{text.sleep}</DialogButton>
    <DialogButton onClick={powerAction("RestartPC")}>{text.restart}</DialogButton>
    <DialogButton onClick={powerAction("ShutdownPC")}>{text.shutDown}</DialogButton>
  </Focusable>;
}

// 3.4.3 (coreQuickPanel.ts): Quick Access > Core, one screen, no scrolling. Status lines only when something needs
// attention; the controls people change during play; "All settings" and "Health" open the Core Dashboard there.
function QuickPanel({ locale, parts, text, gameAppId }: { locale: string; parts: any; text: ReturnType<typeof coreQamCopy>; gameAppId: number }) {
  const words = quickCopy(locale);
  const updateWords = coreUpdatesCopy(locale);
  const [waiting, setWaiting] = React.useState<WaitingItem[]>([]);
  const [attention, setAttention] = React.useState<{ line: string; count: number } | undefined>(undefined);
  const jarvis = jarvisRuntime();
  const listening = React.useSyncExternalStore(jarvis?.subscribe ?? noSubscribe, () => jarvis?.snapshot().listening ?? null, () => null);
  React.useEffect(() => {
    let alive = true;
    // 3.4.5: the list is read again whenever it could have changed (an install Decky finished, every half minute while
    // the panel is up) and always replaced by what the answers say now: nothing waiting clears the row.
    const read = () => void Promise.all([call<[], unknown>("core_update_state").catch(() => undefined), call<[boolean], unknown>("core_plugin_updates", false).catch(() => undefined)])
      .then(([core, forks]) => { if (alive) setWaiting(waitingItems(parseCoreUpdate(core), settleForks(parseForkRows(forks), readInstalledPlugins()))); })
      .catch(() => { if (alive) setWaiting([]); });
    read();
    const timer = window.setInterval(read, 30_000);
    const stopInstalled = subscribeInstalledPlugins(read);
    const stopProgress = subscribePluginProgress(progress => { if (!progress.active) read(); });
    void call<[], HealthAnswer>("core_health").then(answer => {
      if (!alive) return;
      const summary = healthSummary(answer, locale);
      setAttention(summary.attention > 0 ? { line: summary.line, count: summary.attention } : undefined);
    }).catch(() => {});
    return () => { alive = false; window.clearInterval(timer); stopInstalled(); stopProgress(); };
  }, [locale]);
  const rows = quickRows({ updates: waiting.length > 0, health: !!attention, jarvis: !!jarvis, performance: true });
  const row = (key: string, icon: React.ReactNode, label: string, onClick: () => void, value?: string) =>
    <DialogButton key={key} className="ph-quick-row" data-core-quick={key} onClick={onClick}>{icon}<span>{label}</span>{value ? <span className="ph-quick-value">{value}</span> : null}</DialogButton>;
  return <div className="ph-quick" data-core-quick-panel="true" data-core-quick-rows={rows.join(" ")}>
    {rows.includes("updates") && row("updates", <TbDownload />, fillCopy(updateWords.notice, { list: itemList(waiting) }), () => openDashboardAt("updates"))}
    {rows.includes("health") && attention && row("health", <TbHeartbeat />, attention.line, () => openDashboardAt("health"))}
    <div className="ph-quick-controls" data-core-quick="sound">{parts.quick.sound}{parts.quick.volume}</div>
    <div className="ph-quick-controls" data-core-quick="performance">{parts.quick.profile}</div>
    {row("controller", <TbDeviceGamepad2 />, words.controllerLayout, () => openControllerLayout(gameAppId))}
    {rows.includes("jarvis") && jarvis && row("jarvis", <TbMicrophone />, listening ? words.jarvisListening : words.jarvisTalk,
      () => { void (listening ? jarvis.stop() : jarvis.start("talk")); })}
    <PowerActions text={text} />
    {row("all-settings", <TbSettings />, words.allSettings, () => openDashboardAt("settings"))}
    {row("health-entry", <TbHeartbeat />, words.health, () => openDashboardAt("health"), attention ? String(attention.count) : undefined)}
  </div>;
}
const noSubscribe = () => () => {};

// The controller layout: the running game's (Steam's own configurator), else Steam's controller settings.
function openControllerLayout(appId: number) {
  const apps = (window as any).SteamClient?.Apps;
  try {
    if (appId > 0 && typeof apps?.ShowControllerConfigurator === "function") { apps.ShowControllerConfigurator(appId); return; }
  } catch { /* Steam's settings below. */ }
  try { (DFL as any).Navigation?.Navigate?.("/settings/controller"); (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Stay. */ }
}

// 3.3.12: a switch for one experimental Core UI piece (coreUiSetting.ts).
function SettingToggle({ setting, label, hint }: { setting: { get(): boolean; set(on: boolean): void; subscribe(listener: () => void): () => void }; label: string; hint: string }) {
  const on = React.useSyncExternalStore(setting.subscribe, setting.get, setting.get);
  return <ToggleField bottomSeparator="none" label={label} description={hint} checked={on} onChange={(value: boolean) => setting.set(value)} />;
}

// 3.3.18 (Vonn's decision): where pop-up notifications appear (coreToastPosition.ts); bottom right is Steam's own place.
function ToastPositionRow({ locale }: { locale: string }) {
  const position = React.useSyncExternalStore(toastPositionSetting.subscribe, toastPositionSetting.get, toastPositionSetting.get);
  const text = toastPlaceCopy(locale);
  return <DropdownItem label={text.label} description={text.hint} layout="below" bottomSeparator="none" selectedOption={position}
    rgOptions={TOAST_POSITIONS.map(value => ({ data: value, label: text.options[value] }))}
    onChange={(option: { data: ToastPosition }) => toastPositionSetting.set(option.data)} />;
}

// 3.3.11: L4/R4 as A/B and the trackpads as a mouse outside games (coreMenuInput.ts).
function MenuInputToggle({ label, hint }: { label: string; hint: string }) {
  const on = React.useSyncExternalStore(menuInputSetting.subscribe, menuInputSetting.get, menuInputSetting.get);
  return <ToggleField bottomSeparator="none" label={label} description={hint} checked={on} onChange={(value: boolean) => menuInputSetting.set(value)} />;
}

// The group ids each old tab showed (the onboarding tour still names tabs; it is pointed at their groups).
const groupFor = (tab: ControlTab): CoreGroup | undefined => TAB_GROUP[tab];

export function ControlCenter({ locale, origin, session, store, controller, settings, gameAppId = 0, frameTiming, gamingMode = false, voice, homeAssistant, steamUpdates, view = "qam", category = "sound" }: {
  locale: string; origin: "qam" | "decky"; session: React.ReactNode; store: React.ReactNode; controller: React.ReactNode; settings: React.ReactNode; homeTitle?: string; gameAppId?: number; frameTiming?: React.ReactNode; gamingMode?: boolean;
  // 3.4.3: "qam" is Quick Access > Core (the Quick panel); "page" is one Settings category in the Core Dashboard.
  view?: "qam" | "page"; category?: string;
  // 3.3.12 (second pass): the parts that have their own place now (they were inside `session`).
  voice?: React.ReactNode; homeAssistant?: React.ReactNode; steamUpdates?: React.ReactNode;
}) {
  const state = React.useSyncExternalStore(subscribe, () => prefs);
  const onboardingRoot = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (origin === "qam" && onboardingRoot.current) {
      const doc=onboardingRoot.current.ownerDocument;
      const stopOnboarding=registerOnboardingQamDocument(doc);
      const stopVisibility=registerQamVisibilityDocument(doc);
      const stopPin=pinScrollLeft(onboardingRoot.current, 10);
      // 3.4.6 (queue 20): the Quick panel stays a fixed panel while it fits (coreQamScroll.ts holdTopWhileFits).
      const stopHold=holdTopWhileFits(onboardingRoot.current);
      const stopFade=watchTopFade(onboardingRoot.current);
      return ()=>{stopFade();stopHold();stopPin();stopVisibility();stopOnboarding();};
    }
  }, [origin]);
  const [ready, setReady] = React.useState(loaded);
  const copy = controlLocale(locale);
  const text = coreQamCopy(locale);
  const more = core345Copy(locale);
  const deckyHost = React.useSyncExternalStore(subscribeDeckyHost, getDeckyHostSnapshot);
  React.useEffect(() => {
    // 3.3.11: no Decky inside Core: Decky's own tab on Steam's rail stays visible and nothing is hosted here.
    if (origin === "qam" && ready) { setDeckyNativeHidden(false); setDeckyHostEnabled(false); }
  }, [origin, ready]);
  React.useEffect(() => {
    let alive = true;
    if (!loading) loading = call<[], unknown>("get_panel_preferences").then(value => {
      prefs = normalizeControlPreferences(value); loaded = true; listeners.forEach(listener => listener());
    }).catch(() => { loading = undefined; }).finally(() => { if (alive) setReady(true); });
    else void loading.finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  const visible = visibleControlTabs(state, false);
  const { active, customizing, showcasing } = useOnboardingControlShowcase(origin === "qam", ready, visible, state.active, false);
  const updateExpanded = React.useCallback((change: (current: string[]) => string[]) => {
    if (ready) update({ ...prefs, expandedSections: change(prefs.expandedSections) }, locale);
  }, [ready, locale]);
  const { expanded, toggle: toggleSection } = useControlSections(state.expandedSections, updateExpanded);
  // The tour shows a tab's content: its group is open while it does.
  const shown = showcasing ? (customizing ? "group/system" : groupFor(active)) : undefined;
  const isOpen = (group: CoreGroup) => group === shown || expanded.includes(group);
  const openGroup = (group: CoreGroup) => { if (!expanded.includes(group)) toggleSection(group); };
  const group = (id: CoreGroup, title: string, icon: React.ReactNode, children: React.ReactNode, onboarding?: string) =>
    <div className="ph-core-group" data-core-group={id} data-playhub-onboarding={origin === "qam" ? onboarding : undefined}>
      <ControlSection id={id} title={title} icon={icon} locale={locale} collapsed={!isOpen(id)} onToggle={toggleSection}>
        <div data-playhub-onboarding-content={origin === "qam" && onboarding ? onboarding : undefined}>{children}</div>
      </ControlSection>
    </div>;
  return <Focusable className="ph-control-shell" flow-children="column"
    data-playhub-onboarding-controls={origin === "qam" ? "true" : undefined}
    data-onboarding-ready={ready} data-onboarding-decky-enabled={deckyHost.available}
    data-onboarding-decky-visible={false} data-onboarding-customizing={customizing}
    data-onboarding-active-tab={customizing ? "customize" : active}
    data-onboarding-store-visible={visible.includes("store")} data-onboarding-showcasing={showcasing}
    data-onboarding-visible-tabs={JSON.stringify(visible.filter(id => id !== "decky"))}
    data-onboarding-content-ready={ready}>
    <OnboardingInputCapture active={origin === "qam" && showcasing} />
    <div className={`ph-controls${view === "page" ? " ph-controls-page" : ""}`} ref={onboardingRoot}><style>{((DFL as any).coreClassSelectors?.(css) ?? css)}</style>
    <ScrollPanel><Focusable flow-children="column">
      {/* Mark IV form: the Core lockup (mark, CORE, by Eternal) heads the panel. */}
      {origin === "qam" && <div data-core-control-lockup="" style={{ padding: "14px 16px 10px" }}><CoreLockup size={44} /></div>}
      <QuickSettingsContent page="core" locale={locale} expanded={expanded} onToggle={toggleSection} gameAppId={gameAppId} gamingMode={gamingMode}
        layout={parts => {
          // 3.4.3: every control of the old accordions, by Settings category (the Core Dashboard's Settings page), plus
          // "system", the general settings the Dashboard's System page shows. Nothing changed in behaviour or keys.
          const bodies: Record<string, React.ReactNode> = {
            // 3.4.5: volume, the output device and the per-app mixer straight on the page; then the microphone.
            sound: <div className="ph-sound-page" data-core-sound-page="true">
              <div className="ph-sound-group" data-core-sound="output"><h4 className="ph-sound-heading">{more.output}</h4>
                <div className="qsCardBody">{parts.sound.volume}{parts.sound.output}{parts.sound.spatial}</div></div>
              <CoreAppMixer title={more.apps} locale={locale} />
              <div className="ph-sound-group" data-core-sound="input"><h4 className="ph-sound-heading">{more.input}</h4>
                <div className="qsCardBody">{parts.sound.microphone}{parts.sound.input}</div></div>
            </div>,
            display: <>
              <ControlSection id="performance-profile" title={text.performanceProfile} icon={<TbBolt />} locale={locale}
                collapsed={!expanded.includes("performance-profile")} onToggle={toggleSection}><div className="qsCardBody">{parts.quick.power}</div></ControlSection>
              {parts.sections.display}
              {frameTiming && <ControlSection id="measurement" title={quickSettingsGroups(locale).measurement} icon={<TbGauge />} locale={locale}
                collapsed={!expanded.includes("measurement")} onToggle={toggleSection}>{frameTiming}</ControlSection>}
              {parts.sections.shaders && <ControlSection id="game-graphics" title={text.gameGraphics} icon={<TbPhoto />} locale={locale}
                collapsed={!expanded.includes("game-graphics")} onToggle={toggleSection}>{parts.sections.shaders}</ControlSection>}
              {/* NVIDIA's controls hide themselves without an NVIDIA GPU; AMD's show only with a Radeon (the RX 9070 XT). */}
              {parts.sections.nvidia}
              {parts.sections.radeon}
              {parts.sections.lossless}
            </>,
            // 3.3.13: Power: Steam's Sleep, Restart and Shut down, then Core's Steam update card. 3.4.3: the device's own
            // panel (and the MSI charge limit) moved here from System.
            power: <>
              <PowerActions text={text} />
              {steamUpdates && <div className="ph-power-updates" data-core-steam-updates="true">{steamUpdates}</div>}
              {!showcasing && <ControlSection id="device" title={copy.device} locale={locale} icon={<TbDeviceGamepad2/>} collapsed={!expanded.includes('device')} onToggle={toggleSection}>
                <DeviceSettings locale={locale} openVideo={() => openGroup("group/display")} openPerformance={() => { openGroup("group/display"); if (!expanded.includes("performance-profile")) toggleSection("performance-profile"); }}
                  detailsOpen={expanded.includes("device/details")} onDetailsToggle={() => toggleSection("device/details")} />
                <MsiChargeLimit locale={locale} />
              </ControlSection>}
            </>,
            controller: <>{controller}<MenuInputToggle label={text.menuInput} hint={text.menuInputHint} /></>,
            voice: voice ?? null,
            "home-assistant": homeAssistant ?? null,
            // 3.4.5: Core's own notifications (folded in from Playhub Notifications; CoreFoldSettings.tsx).
            notifications: <NotificationsSettings locale={locale} />,
            look: <>
              <CoreUiSection locale={locale} bare={true} />
              <SettingToggle setting={fullPanelsSetting} label={text.fullPanels} hint={text.fullPanelsHint} />
              {/* 3.4.6: the boot sequence's sound, on by default (coreBootSoundSetting.ts). */}
              <SettingToggle setting={bootSoundSetting} label={bootSoundWords(locale).label} hint={bootSoundWords(locale).hint} />
              {/* 3.3.15: off by default until the TV checklist passes (CORE-UI.md, "Store theme"). */}
              <SettingToggle setting={storeThemeSetting} label={text.storeTheme} hint={text.storeThemeHint} />
              {TOAST_POSITION_READY && <ToastPositionRow locale={locale} />}
              {/* 3.4.5: Core's launch screen (folded in from Launch Curtain; coreLaunchScreen.ts). */}
              <ControlSection id="launch-screen" title={launchCopy(locale).title} locale={locale} icon={<TbBolt/>} collapsed={!expanded.includes('launch-screen')} onToggle={toggleSection}>
                <LaunchScreenSettings locale={locale} /></ControlSection>
              <ControlSection id="topbar-date" title={topbarDateCopy(locale).title} locale={locale} icon={<TbSettings/>} collapsed={!expanded.includes('topbar-date')} onToggle={toggleSection}>
                <TopbarDateSettings state={state} update={update} locale={locale} /></ControlSection>
              {/* 3.4.6: Core's own weather (the top bar and the screensaver), in place of the Weather plugin. */}
              <div className="ph-core-subhead" data-core-weather-head="">{weatherCopy(locale).title}</div>
              <CoreWeatherSettings locale={locale} />
              {/* 3.4.3: the Club tab (on the Consoles page) and the club name; the name can also be typed on the Club card. */}
              <ControlSection id="club" title={clubCopy(locale).tab} locale={locale} icon={<TbHome/>} collapsed={!expanded.includes('club')} onToggle={toggleSection}>
                <ClubSettings locale={locale} /></ControlSection>
            </>,
            system: <>
              {parts.sections.agent}
              <div data-playhub-onboarding-content={origin === "qam" ? "home" : undefined}>{session}</div>
              <div className="ph-core-subhead">{text.stores}</div>
              <div data-playhub-onboarding-content={origin === "qam" ? "store" : undefined}>{store}</div>
              <div className="ph-core-subhead" data-playhub-onboarding={origin === "qam" ? "customize" : undefined}>{text.shortcuts}</div>
              <QamSettings locale={locale}>{settings}</QamSettings>
              {view !== "page" && <DialogButton className="ph-settings-action" onClick={() => replayPlayhubOnboarding()}>
                <TbRestore /> {getOnboardingExtraCopy(locale).replay}
              </DialogButton>}
            </>,
          };
          if (view === "page") return <div className="ph-settings-page" data-core-settings-category={category}>{bodies[category] ?? null}</div>;
          // The onboarding tour shows the old accordion list (its anchors live there) while it runs; otherwise Quick.
          if (!showcasing) return <QuickPanel locale={locale} parts={parts} text={text} gameAppId={gameAppId} />;
          return <>
            {parts.status}
            {group("group/sound", text.sound, <TbVolume />, bodies.sound, "performance")}
            {group("group/display", text.displayPerformance, <TbDeviceTv />, bodies.display, "audio")}
            {group("group/power", text.power, <TbPower />, bodies.power)}
            {group("group/controller", text.controller, <TbDeviceGamepad2 />, bodies.controller, "controller")}
            {voice && group("group/voice", text.voice, <TbMicrophone />, voice)}
            {homeAssistant && group("group/home-assistant", text.homeAssistant, <TbHome />, homeAssistant)}
            {group("group/look", text.look, <TbEye />, bodies.look)}
            {group("group/system", text.system, <TbSettings />, bodies.system, "home")}
          </>;
        }} />
    </Focusable></ScrollPanel>
    </div>
  </Focusable>;
}
