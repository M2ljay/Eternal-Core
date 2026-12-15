import { registerQamVisibilityDocument } from './qamTabVisibility';
import { StartupModeControl } from "./CoreSettings3420";
import { StreamSection } from "./StreamSection";
import { call } from "./controlBackend";
import { LsfgInGameRows } from "./Core3507Lsfg"; // 3.5.7: Lossless Scaling in game
import { CORE, CORE_QAM, CORE_RADII, coreAlpha, coreEdgeBarCss, coreFocus, coreFocusLine } from "./corePalette";
import { DFL, SP_REACT as React, toaster } from "./decky";
import { TbPower, TbDeviceTv, TbVolume, TbDeviceGamepad2, TbSettings, TbRestore, TbGauge, TbBolt, TbEye, TbMicrophone, TbHome, TbPhoto, TbDownload, TbAdjustments, TbAlertTriangle, TbArrowLeft, TbDeviceDesktop, TbChartLine, TbMicrophoneOff, TbHdr, TbCast, TbMoon, TbChevronRight, TbCheck, TbLayoutNavbar } from "react-icons/tb";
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
import { ControllerWakeSetting } from "./ControllerWakeSetting";

import { QamSettings } from "./QamSettings";
import { coreQamCopy } from "./coreQamLocale";
import { menuInputSetting } from "./coreMenuInput";
import { coreUiSetting, fullPanelsSetting, storeThemeSetting } from "./coreUiSetting";
import { bigPictureDoc, triggerCoreSleep } from "./coreSleepPlayer";
import { CoreGameSettings } from "./CoreGameSettings"; // 3.5.4 (Core game settings; the Living room rows are its first group)
import { gsCopy } from "./core3504GameSettings";
import { livingCopy, sleepRoute } from "./core3503Living";
import { CoreDiagnosticsSection, CoreUiSection } from "./CoreUiSection";
import { setUiTourLookSection } from "./CoreUiTourPanel";
import { holdTopWhileFits, pinScrollLeft } from "./coreQamScroll";
import { bootSoundSetting, bootSoundWords } from "./coreBootSoundSetting";
import { powerWords, sleepSequenceSetting, updateNightTime } from "./corePowerSettings";
import { TvPowerSettings } from "./CoreTvPair";
import { toastPositionSetting, TOAST_POSITIONS, TOAST_POSITION_READY, type ToastPosition } from "./coreToastPosition";
import { toastPlaceCopy } from "./coreToastPlaceLocale";
import { cleanOutputName, controllerRowValue, displayRowValue, quickTileLabel, quickTileLabels, usageRowValue, type QuickTileId } from "./coreQuickPanel";
import { quickCopy, quickTileWords, QUICK_TILE_PX, quickRows, quickFeatures, frameLimitValue, FRAME_LIMIT, QUICK_TOGGLE_CELL_PX, subscribeQuickPane, takeQuickPane, type CoreQuickGame, type CoreQuickState, type OverlayLevel, type QuickPane } from "./coreQuickPanel";
import { PICTURE_MODES, TV_AUDIO_POLL_MS, TV_SLIDER_GLIDE, createTvVolumeWriter, displayValue, isPairedTvOutput, parseQuickDisplay, parseTvAudio, parseTvPicture, quickTvCopy, windowsHoldLevel,
  type DisplayModeId, type PictureModeId, type QuickDisplay, type TvAudio, type TvPicture } from "./coreQuickTv";
import { doNotDisturb } from "./coreDoNotDisturb";
import { readCoreQuick, setCoreQuick, setCoreQuickGame } from "./api";
import { overlayLookWords } from "./core3506";
import { HdrPaletteSetting } from "./Core3507HdrUi";
// 3.4.8 (item 66): the gear opens Core's group in Steam Settings (the Dashboard's Settings until the merge has drawn).
import { qam348Copy, fill348 } from "./core348DashLocale";
import { coreOverlayDriver, perfWords, type OverlayCorner, type OverlaySource } from "./core3503Perf";
import { frameAccessLine, parseFrameAccess } from "./core3504";
import { micView, type VoiceAnswer } from "./voiceReport";
import { type StreamAnswer } from "./streamReport";
import { ClubSettings } from "./club";
import { clubCopy } from "./club/clubLocale";
import { coreUpdatesCopy, fillCopy } from "./coreUpdatesLocale";
import { itemList, parseCoreUpdate, settleForks, waitingItems, type WaitingItem } from "./coreUpdates";
import { readInstalledPlugins, subscribeInstalledPlugins, subscribePluginProgress } from "./pluginStoreDecky";
import { parseForkRows } from "./forkUpdates";
import { healthSummary, type HealthAnswer } from "./healthReport";
import { hubCopy, openDashboardAt, openSettingsLink } from "./dashboardSections";
import { controllerLayoutRoute } from "./controllerNative";
import { UsagePane } from "./CoreUsage";
import { jarvisRuntime } from "./JarvisSection";
import { coreQamHeader, findQamTitleSlot } from "./coreQamHeader";
import { qamAc12Copy, quickHeaderIcons, tvBrightnessLevel, tvBrightnessPath } from "./coreQamAc12";
import { displayAndPictureValue, followQuickFocus, quickBrightness, quickSliderWords } from "./coreQam3427"; // 3.4.27 (AV11)
import { createPortal } from "react-dom";
import { CORE_FOCUS, focusLineLayers } from "./coreFocus";
import { readSteamControllers } from "./controllerNative";
import { temperature } from "./dashboardTasks";
import { readUsage } from "./api";
import { t as quickSettingsText } from "./quickSettings/translations";
import { CoreAppMixer } from "./CoreAppMixer";
import { NotificationsSettings, LaunchScreenSettings } from "./CoreFoldSettings";
import { UiSoundsSettings } from "./Core3505SoundsUi"; // 3.5.5 (UI sounds)
import { launchCopy } from "./coreFoldLocale";
import { CoreWeatherSettings } from "./CoreWeatherSettings";
import { weatherCopy } from "./coreWeatherLocale";
import { core345Copy } from "./core345Locale";
// 3.4.22 (Z13): the alert icon's label in the plural form per count.
import { attentionText } from "./coreAttentionPlural";
// 3.5.3: Quick switch (the last three games) and the Players pane.
import { PlayersHeaderButton, PlayersPane, QuickSwitchSection } from "./CoreQuickSwitch3503";
// 3.5.5: Search everything (its pane and the magnifier) and the error card with Ask Jarvis.
import { SearchHeaderButton, SearchPane } from "./CoreSearch3505";
import { ErrorCard3505 } from "./CoreErrors3505";

// 3.4.18 (V19): an on tile's faint crimson tint.
const CORE_QUICK_TILE_TINT = coreAlpha(CORE.crimson, 0.14);
const { Focusable, DialogButton, ToggleField, DropdownItem, ScrollPanel, GamepadButton, SliderField } = DFL as any;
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
// 3.4.12: the heading over the diagnostics on System > Advanced, in Core's 12 languages.
const DIAGNOSTICS_WORD: Record<string, string> = { en: "Diagnostics", it: "Diagnostica", es: "Diagnóstico", fr: "Diagnostic", de: "Diagnose", pt: "Diagnóstico",
  uk: "Діагностика", ru: "Диагностика", zh: "诊断", ja: "診断", ko: "진단", hi: "निदान" };
export function lookDiagnosticsWord(locale: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return DIAGNOSTICS_WORD[language === "ua" ? "uk" : language] ?? DIAGNOSTICS_WORD.en;
}
// 3.4.12: the selected mark of the Startup tiles: a crimson tick (an image, so it never reads as the focus line).
// 3.4.16 (G3): the one row height on Quick Access > Core's main panel, so the whole tab fits one 1080p screen.
export const QUICK_ROW_PX = 44;
// 3.4.20 (X23, Gemini's Quick Access > Core spec): the short focus line at the spec's sizes, as Core's background layers
// (round caps, never bent by a corner): 18 x 2.5 on the title-row icon buttons, 26 x 3 on the tiles, 22 x 2.5 on a
// segment, 24 x 2.5 on Back.
const X23_LINE = (lengthPx: number, heightPx: number, bottomPx: number, color: string = CORE.crimson) =>
  Object.entries(focusLineLayers(color, { lengthPx, heightPx, bottomPx })).map(([key, value]) => `${key}:${value}!important`).join(";");
const CORE_FOCUS_FILL = CORE_FOCUS.fill;
const CORE_GUTTER_PX = CORE_FOCUS.gutterPx;
export const X23 = {
  steel: CORE_QAM.steel, kicker: CORE_QAM.kicker, ink: CORE_QAM.ink, hairline: coreAlpha(CORE.white, 0.06), jarvis: CORE_QAM.jarvis,
  iconPx: 34, iconRadius: 8, iconRest: coreAlpha(CORE_QAM.slate, 0.56),
  tileGap: 7, tileRadius: 9, tileOff: coreAlpha(CORE_QAM.slate, 0.54), tileOn: coreAlpha(CORE.crimson, 0.18), tileOnBorder: coreAlpha(CORE.crimson, 0.48),
  segmentOn: coreAlpha(CORE.crimson, 0.22), strip: coreAlpha(CORE.white, 0.05),
} as const;
const MODE_TICK = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="${CORE.crimson}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`)}")`;
const css = `
.ph-sound-page{display:flex;flex-direction:column;gap:14px}
.ph-sound-group{background:transparent;border-radius:${CORE_RADII.panel}px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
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
.ph-controls .ph-quick-row.gpfocus,.ph-controls .ph-quick-row:focus-visible,.ph-controls .ph-quick-row:hover{${coreFocus("row", { important: true })}}
.ph-quick-row svg{width:20px;height:20px;flex:none}
.ph-quick-row .ph-quick-value{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:14px;color:${CORE.hint};min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ph-quick-row .ph-quick-value svg{width:14px;height:14px}
.ph-quick-panel{padding:6px 4px 10px 14px}
.ph-power-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.ph-controls .ph-power-actions .DialogButton{min-width:0!important;height:44px!important;padding:0 4px!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;font-size:14px!important;border-radius:${CORE_RADII.control}px!important;background:${CORE.gunmetal}!important;color:${CORE.steel}!important;box-shadow:none!important}
.ph-power-updates{margin-top:8px}
.ph-controls .ph-power-actions .DialogButton.gpfocus{${coreFocus("under", { important: true })}}
.ph-control-section{width:100%;min-width:0;margin:0;border:0!important}
.ph-controls .ph-control-section-title{width:100%!important;max-width:100%!important;min-width:0!important;margin:0!important;min-height:48px!important;padding:10px 14px!important;display:flex!important;align-items:center;justify-content:space-between;gap:8px;border:0!important;
  background:transparent!important;color:${CORE.steel}!important;border-radius:${CORE_RADII.control}px!important;transform:none!important;font-size:16px!important;white-space:normal!important}
.ph-controls .ph-control-section-title.gpfocus,.ph-controls .ph-control-section-title:focus-visible,.ph-controls .ph-control-section-title:hover{${coreFocus("row", { important: true })}}
.ph-control-section-title strong{font-weight:600;overflow-wrap:anywhere}
.ph-control-section-title>span{display:flex;gap:12px;align-items:center;text-align:left;min-width:0}
.ph-control-section-title svg{width:18px;height:18px;flex:none}
.ph-control-section-body{min-height:0;padding:4px 0 10px}
.ph-core-group>.ph-control-section>.ph-control-section-title{min-height:52px!important;box-shadow:inset 0 -1px 0 ${CORE.gunmetal}!important;font-size:17px!important}
.ph-core-group>.ph-control-section>.ph-control-section-title.gpfocus{${coreFocus("row", { important: true })}}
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
/* 3.4.24 (AD1): the row's host is marked by the row itself as it mounts (QamShortcutsView.tsx), never found by :has. */
.ph-controls [data-ph-available-host]{padding-top:0!important;padding-bottom:0!important;margin:0!important}
/* 3.4.3 (coreQuickPanel.ts): the Quick panel's control blocks (sound output and volume, the performance profile) on
   the rows' gunmetal, so the panel reads as one column of Core rows. */
.ph-quick-controls{background:transparent;border-radius:${CORE_RADII.panel}px;padding:4px 14px}
.ph-quick-controls:empty{display:none}
.ph-quick-controls [class*="PanelSection"],.ph-quick-controls [class*="Field"]{padding-left:0!important;padding-right:0!important;margin-left:0!important;margin-right:0!important}
.ph-quick .ph-power-actions{margin:0}
/* 3.4.8 (queue 11, 61; spec §2): the desktop-first panel. Steam's Quick Access type size (15 px rows, 13 px hints), no
   logo; a header of icon buttons; cards that hold their controls strictly inside (Steam's slider fields carry negative
   margins and a min-width that pushed the volume slider past the right edge and shifted the panel sideways). */
.ph-quick{gap:6px;font-size:15px}
.ph-controls .ph-quick-row{min-height:48px!important;font-size:15px!important;padding:0 14px 0 16px!important}
.ph-quick-row .ph-quick-value{font-size:13px}
.ph-quick-header{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 2px}
.ph-quick-title{font-size:15px;font-weight:600;letter-spacing:.02em;color:${CORE.white};margin-left:6px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ph-controls .ph-quick-icon,.ph-controls .ph-quick-alerts{flex:none;width:40px!important;min-width:40px!important;height:40px!important;padding:0!important;display:inline-flex!important;align-items:center;justify-content:center;
  background:${CORE.gunmetal}!important;color:${CORE.steel}!important;border-radius:${CORE_RADII.control}px!important;box-shadow:none!important;transform:none!important}
.ph-controls .ph-quick-alerts{width:auto!important;min-width:52px!important;margin-left:auto;gap:6px;padding:0 12px!important;color:${CORE.crimsonText}!important;font-size:14px!important;font-weight:700}
.ph-quick-icon svg,.ph-quick-alerts svg{width:20px;height:20px}
.ph-controls .ph-quick-icon.gpfocus,.ph-controls .ph-quick-icon:focus-visible,.ph-controls .ph-quick-alerts.gpfocus,.ph-controls .ph-quick-alerts:focus-visible{${coreFocus("under", { important: true })}}
/* 3.4.15 (item 18, option B): no gunmetal boxes in Quick Access; the cards' rows sit on the Starfield. */
.ph-quick-card{background:transparent;border-radius:${CORE_RADII.panel}px;padding:4px 12px;min-width:0;max-width:100%;overflow-x:clip}
.ph-quick-card [class*="Field"],.ph-quick-card [class*="FieldChildren"],.ph-quick-card [class*="SliderControl"]{min-width:0!important;max-width:100%!important;margin-left:0!important;margin-right:0!important;box-sizing:border-box!important}
.ph-quick-card [class*="FieldChildren"]{flex:1 1 auto!important;width:100%!important}
.ph-quick-card [class*="FieldLabel"]{font-size:15px!important}
/* 3.4.9 (N8/QAM Core, tour 52: "Digital Audio (HDMI)" in Steam's large dropdown type, the card twice as tall as the
   others): the output picker at the panel's 15 px, on a 40 px button. */
.ph-quick-card [class*="DropDownControlButton"],.ph-quick-card .DialogDropDown{font-size:15px!important;min-height:40px!important;height:auto!important;padding-top:6px!important;padding-bottom:6px!important}
.ph-quick-toggles{display:flex;flex-direction:column;gap:4px;padding:6px 6px}
/* 3.5 (3.4.9 tour 52: an empty band under "Digital Audio (HDMI)" inside the audio card): the card's picker and volume
   at Steam's own Quick Access spacing. Nothing in the picker's field may grow (the cards' FieldChildren flex above, a
   min-height, an empty description), and the picker's wrapper adds no padding of its own. */
.ph-quick-card[data-core-quick="audio"]{display:flex;flex-direction:column;gap:0;padding:2px 12px 6px}
.ph-quick-card[data-core-quick="audio"] .qsCardBody{padding:0!important;gap:0!important;min-height:0!important}
/* 3.4.11 (3.4.10 tour 54: still ~100 px of empty card between "Audio output", the picker and "Device volume"):
   [class*="Field"] matches the field row AND every part inside it (its label row, label, children box), so 3.5's
   8 px + 6 px went onto each of them and stacked, on top of .ph-controls' 6 px under every one. Only the field row itself
   (the first box in the picker's wrapper and in the volume slider's row) keeps a padding, at Steam's Quick Access rhythm
   (8 px over the label, 6 px between label and control, 4 px under); every part inside it has none. */
.ph-quick-card[data-core-quick="audio"] [class*="Field"]{padding-top:0!important;padding-bottom:0!important;margin-top:0!important;margin-bottom:0!important;min-height:0!important;height:auto!important}
.ph-quick-card[data-core-quick="audio"] .qsDropdownField>[class*="Field"],.ph-quick-card[data-core-quick="audio"]>[class*="Field"]{padding-top:8px!important;padding-bottom:4px!important}
.ph-quick-card[data-core-quick="audio"] [class*="Field"] [class*="FieldChildren"]{flex:0 0 auto!important;margin-top:6px!important}
.ph-quick-card[data-core-quick="audio"] [class*="FieldDescription"]{display:none!important}
.ph-quick-card[data-core-quick="audio"] [class*="Field"]::after,.ph-quick-card[data-core-quick="audio"] [class*="Field"]::before{display:none!important}
/* 3.4.16: the 3.4.8 Core pill toggle (.ph-quick-toggle) is gone; every Quick toggle is Steam's ToggleField (QuickToggle). */
/* 3.4.12 (3.4.11 tour 54: the audio output picker drew no box, only "3 - LG TV" and its arrow floating in the card): the
   picker inside the Quick panel's audio card is Core's raised control (Core's Quick Access row rule painted it the
   card's own gunmetal). Focus stays the standard's line underneath. */
html .ph-controls.ph-controls [data-core-quick-panel] [data-core-quick="audio"] .DialogButton.DialogButton:not(#ph-audio-picker):not([class~="gpfocus"]){background:${CORE.gunmetalRaised}!important;background-color:${CORE.gunmetalRaised}!important;background-image:none!important;border-radius:${CORE_RADII.control}px!important}
/* 3.4.15 (item 27): Quick toggles are Steam's ToggleField; the row keeps the card's rhythm. */
.ph-quick-toggle-row{min-width:0}
.ph-sr-only{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important}
[data-core-quick-panel]:not([data-core-quick-panel="true"]) .ph-sr-only{display:none}
.ph-quick-toggle-row [class*="FieldDescription"]{font-size:12px;color:${CORE.hint}}
/* 3.4.16 (G3, tour 3.4.15 54: Performance overlay below the fold after 3.4.15's new rows): the whole Core tab fits one
   1080p screen. Every row of the main panel is ${QUICK_ROW_PX} px: Steam's toggle fields lose their tall padding and their
   second line (the hint stays as the row's accessible description), the audio picker is a ${QUICK_ROW_PX} px control,
   the slider field drops its spare padding, Display / TV picture are plain rows (no box), and the gaps are 2 px. */
html .ph-controls [data-core-quick-panel="true"]{gap:2px!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-card,html .ph-controls [data-core-quick-panel="true"] .ph-quick-controls{padding:0 8px!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-toggle-row [class*="Field"]{min-height:${QUICK_ROW_PX}px!important;padding-top:4px!important;padding-bottom:4px!important;margin:0!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-toggle-row [class*="FieldDescription"]{display:none!important}
/* 3.4.18 (V19, Vonn: symbols, like a console's quick settings; replaces 3.4.17's 2 x 2 grid of switches): one row of four
   square icon tiles. Off: the icon grey, no plate. On: the icon crimson on a faint crimson tint. Focused: the grey plate
   and the short crimson line underneath, inside the tile. The caption under the row names the focused tile and its state. */
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tiles{display:flex!important;flex-direction:row!important;justify-content:space-between;gap:8px!important;padding:0 8px!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton.ph-quick-tile{flex:1 1 0;min-width:0!important;width:auto!important;height:${QUICK_TILE_PX}px!important;min-height:${QUICK_TILE_PX}px!important;padding:0!important;margin:0!important;
  display:flex!important;align-items:center;justify-content:center;border-radius:${CORE_RADII.control}px!important;background:transparent!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;color:${CORE.hint}!important;outline:none!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton.ph-quick-tile svg{width:24px;height:24px;flex:none;color:inherit}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton.ph-quick-tile.on{color:${CORE.crimson}!important;background-color:${CORE_QUICK_TILE_TINT}!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton.ph-quick-tile:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton.ph-quick-tile.on:is(.gpfocus,:focus-visible){color:${CORE.crimson}!important}
/* 3.4.20 (X23): the caption line under the tiles is gone; each tile carries its own caption (.ph-quick-tile-label). */
html .ph-controls .ph-quick-icon.on{color:${CORE.crimsonText}!important}
html .ph-controls [data-core-quick-panel="true"] [data-core-quick="audio"] [class*="Field"]{padding-top:2px!important;padding-bottom:2px!important;margin:0!important}
html .ph-controls [data-core-quick-panel="true"] [data-core-quick="audio"] .DialogButton,html .ph-controls [data-core-quick-panel="true"] [data-core-quick="audio"] [class*="DropDown"]{min-height:${QUICK_ROW_PX}px!important;height:${QUICK_ROW_PX}px!important;padding-top:0!important;padding-bottom:0!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-slider [class*="Field"]{padding-top:0!important;padding-bottom:2px!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-row{min-height:${QUICK_ROW_PX}px!important;height:${QUICK_ROW_PX}px!important;background:transparent!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-row:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-overlay{gap:4px;padding:0}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-header{min-height:${QUICK_ROW_PX}px}
.ph-quick-overlay{display:flex;flex-direction:column;gap:6px;padding:2px 0}
.ph-quick-caption{font-size:13px;color:${CORE.hint};padding:0 4px}
.ph-quick-hint{font-size:13px;line-height:1.4;color:${CORE.hint};padding:2px 4px 6px;white-space:normal}
/* 3.4.9 (N8, 3.4.8 tour 52: "Compa..." cut and no segment drawn crimson): Core's Quick Access row rule
   (coreUiStyles.ts qamRowCss: html[..] <Menu> .DialogButton:not([style*=background]), four classes and an element)
   outranked these (two classes), so every segment kept the row's gunmetal and the active one never turned crimson.
   The segments now outrank it (html + five classes), and size to their words: each takes its label's width and the
   free space is shared, so "Compact" never truncates; no ellipsis. */
.ph-segmented{display:flex;flex-wrap:nowrap;gap:2px;padding:3px;border-radius:${CORE_RADII.control + 3}px;background:${CORE.gunmetal}}
html .ph-controls .ph-segmented .ph-segment.DialogButton{flex:1 1 auto!important;width:auto!important;min-width:0!important;height:36px!important;padding:0 8px!important;border-radius:${CORE_RADII.control}px!important;background:transparent!important;background-color:transparent!important;color:${CORE.steel}!important;box-shadow:none!important;font-size:14px!important;white-space:nowrap;overflow:visible;text-overflow:clip;letter-spacing:0}
/* 3.4.15 (item 28: the segmented control against the standard): a segmented control is a small tab row: the chosen one is
   white on the raised fill with the one short crimson line inside it; focused, the standard's grey with that line. */
html .ph-controls .ph-segmented .ph-segment.DialogButton.on{background-color:${CORE.gunmetalRaised}!important;${coreFocusLine()};color:${CORE.white}!important}
html .ph-controls .ph-segmented .ph-segment.DialogButton:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
.ph-quick-slider{padding:0 6px}
/* 3.4.19 (W18): the TV volume slider's fill and thumb glide to each value (90 ms), so coalesced ticks read as one motion. */
.ph-quick-slider[data-core-quick-toggle="tv-volume"] :is([class*="SliderTrack"],[class*="SliderHandle"],[class*="SliderFill"],[class*="SliderNotch"]){transition:left ${TV_SLIDER_GLIDE},right ${TV_SLIDER_GLIDE},width ${TV_SLIDER_GLIDE},transform ${TV_SLIDER_GLIDE},background-size ${TV_SLIDER_GLIDE}!important}
@media (prefers-reduced-motion: reduce){.ph-quick-slider[data-core-quick-toggle="tv-volume"] *{transition:none!important}}
.ph-quick-off .ph-quick-slider{opacity:.45}
/* 3.4.27 (AV11): Quick Settings' column clips sideways without becoming a scroller (overflow-x hidden made it one, a
   scroller nearer the focus than Steam's tab). */
.ph-controls .qsRedesign.qsRedesign{overflow-x:clip!important;overflow-y:visible!important}
/* 3.4.6 (queue 20): no padding under the Quick panel: the column is exactly the panel, so it never outgrows Steam's
   scroller by the padding alone (coreQamScroll.ts holdTopWhileFits holds it at its top). */
/* 3.4.24 (AD1): ph-controls-quick is set by ControlCenter (a layout effect, before paint), never found by :has. */
.ph-controls.ph-controls-quick{padding-bottom:0}
.ph-controls [data-core-quick-panel]{margin-bottom:0}
/* 3.4.8 (queue 33, spec §5): each Settings subpage in a rounded card over the starfield (~90% gunmetal). */
.ph-controls-page .ph-settings-card{background:transparent;border-radius:${CORE_RADII.panel}px;padding:10px 0 14px}
.ph-controls-page .ph-sound-group{background:transparent}
/* 3.5 (3.4.9 tour 31, Voice: a card inside a card): a group inside a settings card is a heading and its rows on the
   card's own surface, not a second card. */
.ph-controls-page .ph-settings-card .ph-sound-group{background:transparent;padding:4px 0 0;border-radius:0}
.ph-controls-page .core-voice-button,.ph-controls-page .core-voice-row,.ph-controls-page .core-stream-row,.ph-controls-page .core-typing-row{border-radius:${CORE_RADII.control}px!important}
/* 3.4.11 (3.4.10 tour 33, Steam Settings > Voice, and the Dashboard's settings pages 56-63, 70: the INPUT rows, Calls mic
   and Use for everything each in a lighter box inside the page's card, the Mute button and the Discord line in boxes of
   their own, the Voice section indented twice): a settings page is one surface, like Steam's own pages. Every row sits
   straight on the page's card: no field draws a fill of its own except while focused (the focus standard's row), Core's
   own information rows are clear, and the sections are not inset again. Steam's controls inside the rows (dropdowns,
   sliders, switches) keep their own look. */
.ph-controls-page [class*="Field"]:not(.gpfocus):not(.gpfocuswithin):not(:focus-visible){background:transparent!important;background-image:none!important;box-shadow:none!important}
.ph-controls-page [class*="PanelSection"]{background:transparent!important;margin-left:0!important;margin-right:0!important;padding-left:0!important;padding-right:0!important}
.ph-controls-page .core-voice-settings,.ph-controls-page .core-stream-settings{padding:0!important;gap:0!important}
.ph-controls-page .core-voice,.ph-controls-page .core-stream{padding:0!important;gap:2px!important}
.ph-controls-page .core-voice .core-voice-button:not(.muted):not(.gpfocus):not(:focus-visible),.ph-controls-page .core-voice-row,.ph-controls-page .core-stream-row:not(.gpfocus):not(:focus-visible){background:transparent!important}
.ph-controls-page .core-voice-row,.ph-controls-page .core-stream-row{padding:12px!important;align-items:center!important}
.ph-controls-page .core-voice-row-title,.ph-controls-page .core-stream-title{font-size:16px!important;font-weight:400!important}
.ph-controls-page .core-voice-row-value,.ph-controls-page .core-stream-value{font-size:14px!important}
.ph-controls-page .core-voice .core-voice-button{padding:12px!important}
.ph-controls-page .core-voice-label{font-size:16px!important;font-weight:500!important}
.ph-controls-page .core-voice-state{font-size:13px}
.ph-controls-page .core-voice-hint,.ph-controls-page .core-stream-hint{padding:0 12px 6px;font-size:13px;color:${CORE.hint}}
.ph-controls-page .ph-sound-heading,.ph-controls-page [class*="PanelSectionTitle"]{padding-left:12px!important;padding-right:12px!important}
/* 3.4.12 (3.4.11 tour 58, 61: "10 min" with Shorter / Longer, and Home Assistant's Server row, each still a box inside
   the card, in a 13 px bold title): the automations' rows are rows of the page like the others. (56, 58, 62: Update
   night, TV power, How long they stay and Sound's licence line started 12 px left of every row): Core's own headings,
   lines and hints on a page start and end where the rows' text does. */
.ph-controls-page .core-autos{padding:0!important;gap:2px!important;max-width:none!important}
.ph-controls-page .core-autos-row:not(.gpfocus):not(:focus-visible){background:transparent!important}
.ph-controls-page .core-autos-row{padding:12px!important}
.ph-controls-page .core-autos-title{font-size:16px!important;font-weight:400!important;color:${CORE.white}}
.ph-controls-page .core-autos-value{font-size:14px!important}
.ph-controls-page .core-autos-hint,.ph-controls-page .core-autos-result{padding:0 12px 6px!important;font-size:13px}
.ph-controls-page :is(.ph-power-info,.core-tv-power-head,.ph-core-subhead,.ph-core-fold-hint),.ph-controls-page .qsDropdownField>.qsMeta{padding-left:12px!important;padding-right:12px!important}
/* 3.4.11 (QUEUE-3.4.10 item 33, 3.4.10 tour 70: the System page): the two Startup tiles (96 px each, an icon over two lines)
   read as a second copy of the Default startup row under them. On a settings page they are what they do, two buttons in
   a row ("switch now"), each one line with its icon at the left; Default startup is the setting row under them. */
.ph-controls-page .ph-mode-actions{padding:2px 0 8px!important;gap:8px!important}
.ph-controls-page .ph-mode-actions .ph-mode-action{height:52px!important;flex-direction:row!important;justify-content:flex-start!important;gap:12px!important;padding:0 16px!important}
.ph-controls-page .ph-mode-action-icons{height:24px!important;font-size:22px!important}
.ph-controls-page .ph-mode-action-icons span{font-size:18px!important}
.ph-controls-page .ph-mode-action-label{display:flex!important;gap:.3em;width:auto!important;font-size:15px!important;text-align:left!important;white-space:nowrap}
/* 3.4.12 (3.4.11 tour 70: the Gaming Mode tile read as focused): at rest both tiles are Core's raised button, not Steam's
   light grey (next to the focus grey on the TV); the mode Core is in now is marked selected by a crimson tick at
   the right, never by the focus grey or a line; focus is the standard's line underneath (buttons in a row). */
html .ph-controls-page .ph-mode-actions .ph-mode-action.DialogButton{position:relative;background:${CORE.gunmetalRaised}!important;background-color:${CORE.gunmetalRaised}!important;color:${CORE.steel}!important;box-shadow:none!important}
html .ph-controls-page .ph-mode-actions .ph-mode-action.DialogButton.on{color:${CORE.white}!important}
html .ph-controls-page .ph-mode-actions .ph-mode-action.DialogButton.on::after{content:"";position:absolute;right:16px;top:50%;width:18px;height:18px;translate:0 -50%;background:${MODE_TICK} center/18px 18px no-repeat;pointer-events:none}
html .ph-controls-page .ph-mode-actions .ph-mode-action.DialogButton:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })}}
/* The Core Dashboard's Settings page: the same controls, a wider column. */
.ph-controls.ph-controls-page{padding:0 0 24px}
.ph-controls-page .ph-settings-page{display:flex;flex-direction:column;gap:6px}
.ph-power-page{display:flex;flex-direction:column;gap:10px}
.ph-power-info{display:flex;flex-direction:column;gap:3px;padding:6px 0 2px;font-size:14px;line-height:1.45;color:${CORE.hint}}
.ph-power-info b{font-size:15px;font-weight:600;color:${CORE.steel}}
.ph-controls-page .ph-control-section-title{min-height:52px!important}
/* 3.4.24 (AD1): only the scroller above .ph-controls is ever marked (watchTopFade), so no :has is needed. */
[${SCROLLED_ATTRIBUTE}]{-webkit-mask-image:linear-gradient(180deg,transparent 0,black ${TOP_FADE_PX}px)!important;mask-image:linear-gradient(180deg,transparent 0,black ${TOP_FADE_PX}px)!important}
/* ---- 3.4.20 (X23, Gemini's Quick Access > Core spec): Option B polish, the whole main view on one screen ---- */
/* §1: Settings, Power and Jarvis on the title row (index.tsx CoreTitle): 34 px, 8 px radius, a faint gunmetal at rest,
   steel icons (Jarvis's mic cyan); focus is the grey plate and an 18 x 2.5 line 3 px up (crimson; cyan for Jarvis). */
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23):is(.ph-quick-icon,.ph-quick-alerts){flex:none;width:${X23.iconPx}px!important;min-width:${X23.iconPx}px!important;height:${X23.iconPx}px!important;padding:0!important;margin:0!important;
  display:inline-flex!important;align-items:center;justify-content:center;gap:4px;border:0!important;border-radius:${X23.iconRadius}px!important;background:${X23.iconRest}!important;background-color:${X23.iconRest}!important;background-image:none!important;
  color:${X23.steel}!important;box-shadow:none!important;transform:none!important;outline:none!important;font-size:12.5px!important;font-weight:700;line-height:1}
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23).ph-quick-alerts{width:auto!important;padding:0 9px!important;color:${CORE.crimsonText}!important}
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23):is(.ph-quick-icon,.ph-quick-alerts) svg{width:18px;height:18px;flex:none}
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23).ph-quick-icon[data-core-quick-icon="jarvis"]{color:${X23.jarvis}!important}
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23):is(.ph-quick-icon,.ph-quick-alerts):is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};color:${CORE.white}!important;${X23_LINE(18, 2.5, 3)}}
html .core-qam-title-buttons.core-qam-title-buttons[data-core-qam-title-buttons] .DialogButton:not(#core-x23).ph-quick-icon[data-core-quick-icon="jarvis"]:is(.gpfocus,:focus-visible){color:${X23.jarvis}!important;${X23_LINE(18, 2.5, 3, X23.jarvis)}}
/* 3.4.22 (Z17): the icons are the panel's own Focusable row, portalled onto the title line (or the panel's first row,
   right-aligned, while the title has no slot); same 34 px buttons as above. */
html .core-qam-title-buttons.ph-quick-header-row[data-core-qam-header-at]{display:flex;align-items:center;gap:6px;margin-left:auto;flex:none}
html .core-qam-title-buttons.ph-quick-header-row[data-core-qam-header-at="panel"]{justify-content:flex-end;min-height:38px;padding:0 0 4px;margin:0}
/* §2, §5: rows straight on the starfield, 1 px hairlines between them; focus is the standard row (grey plate, crimson bar
   in its gutter) with the hairline hidden; the live value at 12.5 px steel in tabular figures, then a chevron. */
html .ph-controls.ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .DialogButton:not(#core-x23).ph-quick-row{border:0!important;border-bottom:1px solid ${X23.hairline}!important;border-radius:5px!important;padding:0 10px 0 ${CORE_GUTTER_PX}px!important;gap:10px}
html .ph-controls.ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .DialogButton:not(#core-x23).ph-quick-row:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })};border-bottom-color:transparent!important}
html .ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .ph-quick-row .ph-quick-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html .ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .ph-quick-row .ph-quick-value{flex:1 1 auto;justify-content:flex-end;gap:4px;font-size:12.5px!important;color:${X23.steel};font-variant-numeric:tabular-nums}
html .ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .ph-quick-row .ph-quick-value-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
html .ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .ph-quick-row .ph-quick-chevron{width:15px!important;height:15px!important;flex:none;color:${X23.steel}}
html .ph-controls :is([data-core-quick-panel="true"],[data-core-quick-panel="audio"]) .ph-quick-row:is(.gpfocus,:focus-visible) :is(.ph-quick-value,.ph-quick-chevron){color:${CORE.white}}
html .ph-controls [data-core-quick-panel="audio"] .ph-quick-row.on{color:${CORE.white}!important}
html .ph-controls [data-core-quick-panel="audio"] .ph-quick-row.on .ph-quick-value svg{color:${CORE.crimson};width:16px;height:16px}
/* §2: the audio block is the Audio output row and the volume row, no box; the volume row takes the row focus. */
html .ph-controls [data-core-quick-layout="x23"] .ph-quick-card[data-core-quick="audio"]{padding:0!important;background:transparent!important}
html .ph-controls [data-core-quick-layout="x23"] .ph-quick-volume-row{border-radius:5px;padding:0 10px 0 ${CORE_GUTTER_PX}px;border-bottom:1px solid ${X23.hairline}}
html .ph-controls [data-core-quick-layout="x23"] .ph-quick-volume-row:focus-within{${coreFocus("row", { important: true })};border-bottom-color:transparent}
html .ph-controls [data-core-quick-layout="x23"] .ph-quick-volume-row [class*="Field"]{background:transparent!important;background-image:none!important;padding-left:0!important;padding-right:0!important}
html .ph-controls [data-core-quick-layout="x23"] .ph-quick-volume-row [class*="FieldChildren"] [class*="Value"],html .ph-controls [data-core-quick-layout="x23"] .ph-quick-volume-row [class*="LabelValue"]{font-variant-numeric:tabular-nums}
/* §3: four tiles in a 4-column grid, 58 px tall, 9 px radius, 7 px apart, a caption under every icon. Off: a faint
   gunmetal with a hairline border, steel. On: the crimson tint and border, the icon crimson, a 5 px crimson dot at the top
   right, the caption white. Focused: the grey plate, no border, white, the 26 x 3 line 4 px up; no ring. */
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles.ph-quick-tiles{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:${X23.tileGap}px!important;padding:2px 0!important;margin:6px 0 4px}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles[data-core-quick-tiles="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles[data-core-quick-tiles="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-x23).ph-quick-tile.ph-quick-tile{position:relative;flex-direction:column!important;gap:4px;width:auto!important;height:${QUICK_TILE_PX}px!important;min-height:${QUICK_TILE_PX}px!important;
  border:1px solid ${X23.hairline}!important;border-radius:${X23.tileRadius}px!important;background:${X23.tileOff}!important;background-color:${X23.tileOff}!important;background-image:none!important;color:${X23.steel}!important}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-x23).ph-quick-tile.ph-quick-tile svg{width:22px;height:22px}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tile .ph-quick-tile-label{display:block;max-width:100%;padding:0 4px;font-size:10.5px;font-weight:600;line-height:1.15;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${X23.steel}}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-x23).ph-quick-tile.ph-quick-tile.on{background:${X23.tileOn}!important;background-color:${X23.tileOn}!important;border-color:${X23.tileOnBorder}!important;color:${CORE.crimson}!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tile.on .ph-quick-tile-label{color:${X23.ink}}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tile.on::before{content:"";position:absolute;top:6px;right:6px;width:5px;height:5px;border-radius:50%;background:${CORE.crimson};pointer-events:none}
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-x23).ph-quick-tile.ph-quick-tile:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};border-color:transparent!important;color:${CORE.white}!important;${X23_LINE(26, 3, 4)}}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tile:is(.gpfocus,:focus-visible) .ph-quick-tile-label{color:${CORE.white}}
/* §4: the performance overlay: a 10.5 px uppercase heading, then a 3 px-padded strip; the mode in use always marked (the
   crimson tint, white text, a 4 px dot at the top right), focus the grey plate with the 22 x 2.5 line 3 px up. */
html .ph-controls [data-core-quick-panel="true"] .ph-quick-overlay-heading{height:16px;line-height:16px;padding:0 4px;font-size:10.5px!important;font-weight:600;letter-spacing:.1em!important;text-transform:uppercase;color:${X23.kicker}}
html .ph-controls .ph-segmented.ph-segmented{gap:2px;padding:3px;border-radius:9px;background:${X23.strip};border:1px solid ${X23.hairline};box-sizing:border-box}
html .ph-controls .ph-segmented.ph-segmented .ph-segment.DialogButton:not(#core-x23){position:relative;height:34px!important;border-radius:6px!important;color:${X23.steel}!important;background-image:none!important}
html .ph-controls .ph-segmented.ph-segmented .ph-segment.DialogButton:not(#core-x23).on{background-color:${X23.segmentOn}!important;background-image:none!important;color:${X23.ink}!important}
html .ph-controls .ph-segmented .ph-segment.on::before{content:"";position:absolute;top:5px;right:5px;width:4px;height:4px;border-radius:50%;background:${CORE.crimson};pointer-events:none}
html .ph-controls .ph-segmented.ph-segmented .ph-segment.DialogButton:not(#core-x23):is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};color:${CORE.white}!important;${X23_LINE(22, 2.5, 3)}}
/* §6, §7: Back on every sub-page: the grey plate and a 24 x 2.5 crimson line on focus. */
html .ph-controls.ph-controls .ph-quick:not([data-core-quick-panel="true"]) .ph-quick-header .DialogButton:not(#core-x23).ph-quick-icon[data-core-quick-icon="back"]{width:34px!important;min-width:34px!important;height:34px!important;border-radius:8px!important;background:${X23.iconRest}!important;background-image:none!important}
html .ph-controls.ph-controls .ph-quick:not([data-core-quick-panel="true"]) .ph-quick-header .DialogButton:not(#core-x23).ph-quick-icon[data-core-quick-icon="back"]:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};color:${CORE.white}!important;${X23_LINE(24, 2.5, 3)}}
/* §7: Display and TV picture: their toggle and slider rows as Option B rows (no card), hairlines between them. */
html .ph-controls :is([data-core-quick-panel="display"],[data-core-quick-panel="tv"],[data-core-quick-panel="game"]) .ph-quick-card{background:transparent!important;padding:0!important}
html .ph-controls :is([data-core-quick-panel="display"],[data-core-quick-panel="tv"],[data-core-quick-panel="game"]) :is(.ph-quick-toggle-row,.ph-quick-slider){border-bottom:1px solid ${X23.hairline};border-radius:5px;padding-left:${CORE_GUTTER_PX - 12}px}
html .ph-controls :is([data-core-quick-panel="display"],[data-core-quick-panel="tv"],[data-core-quick-panel="game"]) :is(.ph-quick-toggle-row,.ph-quick-slider):focus-within{${coreFocus("row", { important: true })};border-bottom-color:transparent}
/* ---- 3.4.21 (Y11, Y16: tour 68, Audio output, Display, TV picture, Usage and Controller layout still in dark boxes) ----
   X23 gave the rows their hairline and padding but no fill of their own, so Core UI's Quick Access button rule
   (coreUiStyles.ts qam-controls: <Menu> .DialogButton:not([style*=background]), one class-map boost) kept them gunmetal
   at rest, and its compact-button focus (the line underneath) outranked the row focus. Two ids here: no box at rest,
   the standard row focus (grey plate, crimson bar in the gutter) when focused. */
html .ph-controls.ph-controls .ph-quick .DialogButton:not(#core-y11):not(#core-y11-row).ph-quick-row{background:transparent!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;outline:none!important}
html .ph-controls.ph-controls .ph-quick .DialogButton:not(#core-y11):not(#core-y11-row).ph-quick-row:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })};border-bottom-color:transparent!important}
/* ---- 3.4.23 (AC12, Vonn's photo 7094646c: the focused Mic tile, muted, read as a white plate) ----
   A focused tile is always the focus standard's grey plate with the 26 x 3 crimson line, whatever its state: on (muted mic, HDR on)
   or off, and whatever paints Steam's own focused button (its white DialogButton focus, a filter or a lighter layer).
   Three ids so nothing of Core UI's Quick Access button rules or the palette reader outranks it. The on-state dot stays. */
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-ac12):not(#core-ac12-tile):not(#core-ac12-focus).ph-quick-tile:is(.gpfocus,:focus-visible),
html .ph-controls.ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .DialogButton:not(#core-ac12):not(#core-ac12-tile):not(#core-ac12-focus).ph-quick-tile.on:is(.gpfocus,:focus-visible){${coreFocus("under", { important: true })};${X23_LINE(26, 3, 4)};border-color:transparent!important;color:${CORE.white}!important;filter:none!important;opacity:1!important;box-shadow:none!important;outline:none!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .ph-quick-tile:is(.gpfocus,:focus-visible) :is(svg,.ph-quick-tile-label){color:${CORE.white}!important;filter:none!important}
html .ph-controls [data-core-quick-panel="true"] .ph-quick-tiles .ph-quick-tile:is(.gpfocus,:focus-visible)::after{background:transparent!important;box-shadow:none!important}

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
// 3.4.8: Sleep plays Core's sleep sequence over Big Picture (coreSleepPlayer.ts) and then calls Steam's SuspendPC; with
// Core UI off it is Steam's plain sleep. Quick Access is closed first (a window above Big Picture), and input in the
// window the button was pressed in is swallowed with Big Picture's while the sequence plays.
const sleepAction = (event?: any) => {
  const suspend = powerAction("SuspendPC");
  // 3.5.3 (Living room): with a game running, the agent sleeps Windows with the game left open (as the power menu's Sleep).
  const running = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0);
  if (sleepRoute(running) === "game") {
    try { (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Windows closes them by sleeping. */ }
    void call<[number], any>("core_sleep_with_game", running).then(answer => { if (answer?.ok !== true) suspend(); }).catch(() => suspend());
    return;
  }
  if (!coreUiSetting.get()) { suspend(); return; }
  let here: Document | undefined;
  try { here = event?.currentTarget?.ownerDocument ?? event?.target?.ownerDocument ?? undefined; } catch { here = undefined; }
  triggerCoreSleep(bigPictureDoc(), suspend, line => console.info(line), {
    inputDocs: here ? [here] : [],
    closeMenus: () => { (DFL as any).Navigation?.CloseSideMenus?.(); },
  });
};

function PowerActions({ text }: { text: ReturnType<typeof coreQamCopy> }) {
  return <Focusable className="ph-power-actions" flow-children="row">
    <DialogButton onClick={sleepAction}>{text.sleep}</DialogButton>
    <DialogButton onClick={powerAction("RestartPC")}>{text.restart}</DialogButton>
    <DialogButton onClick={powerAction("ShutdownPC")}>{text.shutDown}</DialogButton>
  </Focusable>;
}

// 3.4.8 (queue 11, 19, 61; design spec §2): Quick Access > Core, desktop first, one screen with no scrolling
// (coreQuickPanel.ts). A header (Settings and Power as icon buttons beside "Core", the alert count on the right), the
// update line while something waits, the audio card, the quick toggles, the performance overlay, the per-game settings
// (an inline subpane) and, at the bottom, the controller layout and Talk to Jarvis. Each control the agent cannot serve
// (a feature it reports unsupported, or an agent without /core/quick) hides itself.
type VoiceState = { state: string; muted: boolean } | null;
type StreamState = { active: boolean; forced: boolean } | null;
// 3.4.15 (item 27, Vonn: "the toggles must match Steam's own toggles"): a Quick toggle in a pane (Display, the per-game
// profile) is Steam's own ToggleField, in a wrapper that carries the toggle's id for the tour and the tests.
function QuickToggle({ id, label, hint, on, disabled, onChange }: { id: string; label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <div className="ph-quick-toggle-row" data-core-quick-toggle={id} data-core-native-toggle="true">
    <ToggleField bottomSeparator="none" label={label} description={hint} checked={on} disabled={disabled} onChange={(value: boolean) => { if (!disabled) onChange(value); }} />
    {/* 3.4.16 (G3): on the main panel the hint is not drawn (one line per row); it stays readable to a screen reader. */}
    {hint ? <span className="ph-sr-only">{hint}</span> : null}
  </div>;
}
// 3.4.15 (item 27) made the Quick toggles Steam's ToggleField; 3.4.18 (V19) made them icon tiles. A tile is a switch:
// A toggles it, its accessible name is the full name, and its state is aria-checked.
// 3.4.20 (X23): every tile carries its one-word caption under the icon (Mic / Muted, HDR On / Off, Stream, DND), so no
// tile is icon-only and the separate caption line under the row is gone.
type QuickTileSpec = { id: QuickTileId; name: string; on: boolean; icon: any; onChange: (on: boolean) => void; disabled?: boolean };
function QuickTiles({ tiles, words, labels }: { tiles: QuickTileSpec[]; words: { on: string; off: string }; labels: ReturnType<typeof quickTileLabels> }) {
  return <Focusable className="ph-quick-card ph-quick-tiles" flow-children="row" data-core-quick="toggles" data-core-quick-tiles={tiles.length}>
    {tiles.map(tile => <DialogButton key={tile.id} className={`ph-quick-tile${tile.on ? " on" : ""}`} data-core-quick-toggle={tile.id} data-core-quick-tile="true"
      role="switch" aria-checked={tile.on} aria-label={tile.name} disabled={tile.disabled}
      onClick={() => { if (!tile.disabled) tile.onChange(!tile.on); }}>{tile.icon}<span className="ph-quick-tile-label" data-core-quick-tile-label={tile.id} aria-hidden="true">{quickTileLabel(tile.id, tile.on, labels, words)}</span></DialogButton>)}
  </Focusable>;
}

// 3.4.20 (X23): the audio outputs as Option B rows (the device's own name, without Windows' "3 - " number); A picks one
// and goes back.
function AudioPane({ locale, outputs, current, onPick, onBack }: { locale: string; outputs: Array<{ id: string; name: string }>; current: string; onPick: (id: string) => void; onBack: () => void }) {
  const more = qam348Copy(locale);
  const title = quickSettingsText(locale).audioOutput;
  return <Focusable className="ph-quick ph-quick-audio" flow-children="column" data-core-quick-panel="audio">
    <Focusable className="ph-quick-header" flow-children="row">
      <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={more.back} onOKActionDescription={more.back} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="ph-quick-title">{title}</span>
    </Focusable>
    {outputs.map(output => <DialogButton key={output.id} className={`ph-quick-row ph-quick-pane-row${output.id === current ? " on" : ""}`} data-core-audio-output={output.id}
      role="radio" aria-checked={output.id === current} onClick={() => { onPick(output.id); onBack(); }}>
      <TbVolume /><span>{cleanOutputName(output.name) || title}</span>{output.id === current ? <span className="ph-quick-value"><TbCheck /></span> : null}</DialogButton>)}
  </Focusable>;
}

function QuickPanel({ locale, parts, text, gameAppId }: { locale: string; parts: any; text: ReturnType<typeof coreQamCopy>; gameAppId: number }) {
  const words = quickCopy(locale);
  const more = qam348Copy(locale);
  const updateWords = coreUpdatesCopy(locale);
  const [waiting, setWaiting] = React.useState<WaitingItem[]>([]);
  const [attention, setAttention] = React.useState<{ line: string; count: number } | undefined>(undefined);
  const [quick, setQuick] = React.useState<CoreQuickState | null>(null);
  const [voice, setVoice] = React.useState<VoiceState>(null);
  const [stream, setStream] = React.useState<StreamState>(null);
  const [pane, setPane] = React.useState<QuickPane>(() => takeQuickPane() ?? "main");
  // 3.4.17: a pane asked for from elsewhere (the UI Tour opens Usage) while the panel is up.
  React.useEffect(() => subscribeQuickPane(() => { const next = takeQuickPane(); if (next) setPane(next); }), []);
  // 3.4.15 (items 27, 28; coreQuickTv.ts): Do not disturb, the display mode, the paired TV's picture and its own volume.
  const tvWords = quickTvCopy(locale);
  const tileWords = quickTileWords(locale);
  const dnd = React.useSyncExternalStore(doNotDisturb.subscribe, doNotDisturb.get, doNotDisturb.get);
  const [display, setDisplay] = React.useState<QuickDisplay | null>(null);
  const [tvPaired, setTvPaired] = React.useState(false);
  const [tvAudio, setTvAudio] = React.useState<TvAudio | null>(null);
  // 3.4.19 (W18): the TV's volume written coalesced, its echoes held off while the slider moves (coreQuickTv.ts).
  const tvVolumeWriter = React.useRef(createTvVolumeWriter({
    send: level => call<[number], unknown>("core_tv_volume", level).then(value => { const next = parseTvAudio(value); if (next && !next.ok) setTvAudio(next); }).catch(() => {}),
    now: () => Date.now(), schedule: (run, ms) => window.setTimeout(run, ms), cancel: timer => window.clearTimeout(timer as number),
  }));
  React.useEffect(() => () => tvVolumeWriter.current.dispose(), []);
  const tvOutput = isPairedTvOutput(parts.quick.soundLabel, { paired: tvPaired });
  React.useEffect(() => {
    let alive = true;
    void call<[], unknown>("core_quick_display").then(value => { if (alive) setDisplay(parseQuickDisplay(value)); }).catch(() => {});
    void call<[], any>("core_tv_settings").then(value => { if (alive) setTvPaired(value?.tv?.paired === true); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  // The slider is the TV's own volume while the output is the paired TV: read every few seconds (the remote's changes
  // show here), and Windows held at 100% so the TV is the one volume.
  React.useEffect(() => {
    if (!tvOutput) { setTvAudio(null); return; }
    const hold = windowsHoldLevel(parts.quick.windowsVolume?.level);
    if (hold !== undefined && parts.quick.windowsVolume?.available) { try { parts.quick.windowsVolume.set(hold); } catch { /* Windows keeps its level. */ } }
    let alive = true;
    // 3.4.19 (W18): a report older than the slider (the user moving it, a write in flight) is not taken.
    const read = () => void call<[], unknown>("core_tv_audio").then(value => { if (alive && tvVolumeWriter.current.accepts()) setTvAudio(parseTvAudio(value)); }).catch(() => {});
    read();
    const timer = window.setInterval(read, TV_AUDIO_POLL_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, [tvOutput]);
  const setTvVolume = (level: number) => {
    setTvAudio(current => current ? { ...current, volume: level } : current);
    tvVolumeWriter.current.input(level);
  };
  // 3.4.23 (AC12): the paired TV's brightness on the main view (OLED light or backlight, whichever the TV reports), written
  // coalesced like the volume (coreQuickTv.ts createTvVolumeWriter: one write in flight, the TV's echoes held off while
  // the slider moves).
  const ac12 = qamAc12Copy(locale);
  const [tvLevel, setTvLevel] = React.useState<number | null>(null);
  // 3.4.27 (AV11): the path the agent answered ("tv" or "windows-sdr") and whether the TV never gave a level (then the
  // Brightness slider is the software brightness: coreQam3427.ts quickBrightness).
  const [tvPath, setTvPath] = React.useState<"tv" | "windows-sdr" | null>(null);
  const [tvFailed, setTvFailed] = React.useState(false);
  const sliderWords = quickSliderWords(locale);
  const tvBrightnessWriter = React.useRef(createTvVolumeWriter({
    send: level => call<[string, number], unknown>("core_tv_picture_set", "oledLight", level).catch(() => {}),
    now: () => Date.now(), schedule: (run, ms) => window.setTimeout(run, ms), cancel: timer => window.clearTimeout(timer as number),
  }));
  React.useEffect(() => () => tvBrightnessWriter.current.dispose(), []);
  const setTvBrightness = (level: number) => { setTvLevel(level); tvBrightnessWriter.current.input(level); };
  // 3.4.20 (X23): the live values on the rows: TV picture's mode, Usage's CPU load and temperature, the controller in use.
  const [pictureMode, setPictureMode] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!tvPaired) { setPictureMode(null); return; }
    let alive = true;
    // 3.4.21 (Y11, tour 68: TV picture showed no value): the read races the TV volume read the panel makes as it opens
    // (the TV answers one request at a time), so a busy answer is asked again (twice, 1.5 s apart) and the last mode read
    // (or set in TV picture) stands meanwhile.
    let tries = 0, timer: number | undefined;
    const read = () => void call<[], unknown>("core_tv_picture").then(value => {
      if (!alive) return;
      const next = parseTvPicture(value);
      const level = tvBrightnessLevel(next);
      if (level !== null && tvBrightnessWriter.current.accepts()) { setTvLevel(level); setTvPath(tvBrightnessPath(next)); setTvFailed(false); }
      // 3.4.24 (AD4): a read that gave the mode but no brightness (the TV busy with the volume read) is asked again too,
      // so the TV brightness slider is not left out for the panel's whole visit.
      if (next?.ok && next.mode) { setPictureMode(next.mode); rememberPictureMode(next.mode); if (level !== null) return; }
      if (++tries <= 2) timer = window.setTimeout(read, 1500);
      else if (level === null) setTvFailed(true);
    }).catch(() => { if (alive) setTvFailed(true); });
    setPictureMode(current => current ?? lastPictureMode());
    read();
    return () => { alive = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [tvPaired, pane]);
  const [usageValue, setUsageValue] = React.useState("");
  React.useEffect(() => {
    if (pane !== "main") return;
    let alive = true;
    const read = () => void readUsage().then(next => { if (alive && next) setUsageValue(usageRowValue(next.cpuPercent, temperature((next as any).cpuTemperatureC))); }).catch(() => {});
    read();
    const timer = window.setInterval(read, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [pane]);
  const controllerName = controllerRowValue(readSteamControllers((window as any).ControllerStore));
  const jarvis = jarvisRuntime();
  const listening = React.useSyncExternalStore(jarvis?.subscribe ?? noSubscribe, () => jarvis?.snapshot().listening ?? null, () => null);
  React.useEffect(() => {
    let alive = true;
    // 3.4.5: the list is read again whenever it could have changed (an install Decky finished, every half minute while
    // the panel is up) and always replaced by what the answers say now: nothing waiting clears the row.
    const read = () => void Promise.all([call<[], unknown>("core_update_state").catch(() => undefined), call<[boolean], unknown>("core_plugin_updates", false).catch(() => undefined)])
      .then(([core, forks]) => { if (alive) setWaiting(waitingItems(parseCoreUpdate(core), settleForks(parseForkRows(forks), readInstalledPlugins()))); })
      .catch(() => { if (alive) setWaiting([]); });
    // 3.5 (tour 52 vs 64): the alert count is healthSummary's, the same count Health shows, and it is read again with
    // the rest every half minute, so the badge never keeps an old number while Health shows a new one.
    const readHealth = () => void call<[], HealthAnswer>("core_health").then(answer => {
      if (!alive) return;
      const summary = healthSummary(answer, locale);
      setAttention(summary.attention > 0 ? { line: summary.line, count: summary.attention } : undefined);
    }).catch(() => {});
    read();
    readHealth();
    const timer = window.setInterval(() => { read(); readHealth(); }, 30_000);
    const stopInstalled = subscribeInstalledPlugins(read);
    const stopProgress = subscribePluginProgress(progress => { if (!progress.active) read(); });
    return () => { alive = false; window.clearInterval(timer); stopInstalled(); stopProgress(); };
  }, [locale]);
  // The quick features, the microphone and Stream mode: read while the panel is up (the same answers the Voice and
  // Stream sections read).
  React.useEffect(() => {
    let alive = true;
    const load = () => {
      void readCoreQuick().then(value => { if (alive) setQuick(value); }).catch(() => { if (alive) setQuick(null); });
      void call<[], VoiceAnswer>("core_voice_state").then(value => { if (!alive) return; const view = value && value.mic ? micView(value, locale) : null;
        setVoice(view && view.state !== "none" && view.state !== "unknown" ? { state: view.state, muted: view.muted } : null); }).catch(() => { if (alive) setVoice(null); });
      void call<[], StreamAnswer>("core_stream_state").then(value => { if (alive) setStream(value && typeof value.active === "boolean" ? { active: value.active, forced: value.forced === true } : null); })
        .catch(() => { if (alive) setStream(null); });
    };
    load();
    const timer = window.setInterval(load, 5000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [locale]);
  const features = quickFeatures(quick);
  // HDR: the agent's answer when it has one, else Windows' switch as the Display section has it.
  const hdr = features.hdr ? { on: quick!.hdr!.on, set: (on: boolean) => { setQuick(current => current?.hdr ? { ...current, hdr: { ...current.hdr, on } } : current); void setCoreQuick({ hdr: on }).then(value => { if (value) setQuick(value); }); } }
    : !quick?.hdr && parts.quick.hdr?.supported ? { on: parts.quick.hdr.on as boolean, set: parts.quick.hdr.set as (on: boolean) => void } : null;
  const toggleMic = (mute: boolean) => {
    setVoice(current => current ? { ...current, muted: mute } : current);
    void call<[string], VoiceAnswer>("core_voice_mic", mute ? "mute" : "unmute").then(value => { const view = value && value.mic ? micView(value, locale) : null; if (view) setVoice({ state: view.state, muted: view.muted }); }).catch(() => {});
  };
  const keepTvOut = (on: boolean) => {
    setStream(current => current ? { ...current, forced: on } : current);
    void call<[boolean], StreamAnswer>("core_stream_keep_tv_out", on).then(value => { if (value && typeof value.active === "boolean") setStream({ active: value.active, forced: value.forced === true }); }).catch(() => {});
  };
  const setOverlay = (level: OverlayLevel) => {
    setQuick(current => current?.overlay ? { ...current, overlay: { ...current.overlay, level } } : current);
    void setCoreQuick({ overlay: level }).then(value => { if (value) setQuick(value); });
  };
  const toggles = (voice ? 1 : 0) + (hdr ? 1 : 0) + (stream ? 1 : 0) + 1;
  // 3.4.27 (AV11): one Brightness slider: the paired TV's, else the software brightness.
  const brightness = quickBrightness({ tvPaired, tvLevel, tvPath, tvFailed, software: parts.quick.brightness });
  const setBrightness = (level: number) => {
    if (!brightness) return;
    if (brightness.source === "software") { try { parts.quick.brightness?.set?.(level); } catch { /* The dimmer keeps its level. */ } return; }
    setTvBrightness(level);
  };
  // 3.5.6: the overlay's position and surface, a row that opens its pane, while Core draws the overlay and it is on.
  const overlayLook = features.overlay && !!quick?.overlay && quick.overlay.source === "core" && quick.overlay.level !== "off" && quick.overlay.aligns.length > 1;
  const rows = quickRows({ updates: waiting.length > 0, jarvis: !!jarvis, toggles: toggles > 0, overlay: features.overlay, perGame: features.perGame,
    display: !!display && (display.modes.length > 0 || display.vrr !== null), tv: tvPaired, brightness: !!brightness, overlayLook });
  // 3.4.20 (X23): Option B rows on the starfield, each with its live value and a chevron.
  const row = (key: string, icon: React.ReactNode, label: string, onClick: () => void, value?: string) =>
    <DialogButton key={key} className="ph-quick-row" data-core-quick={key} onClick={onClick}>{icon}<span className="ph-quick-name">{label}</span>
      <span className="ph-quick-value" data-core-quick-value={key}>{value ? <span className="ph-quick-value-text">{value}</span> : null}<TbChevronRight className="ph-quick-chevron" aria-hidden="true" /></span></DialogButton>;
  const game = quick?.game;
  const outputs: Array<{ id: string; name: string }> = Array.isArray(parts.quick.outputs) ? parts.quick.outputs : [];
  // 3.4.20 (X23, spec §1): Settings, Power and Jarvis on the title row (coreQamHeader.ts, index.tsx CoreTitle), and the
  // update count and the Health alert count beside them while there is one, so nothing the header held goes missing.
  // 3.4.23 (AC12, Vonn's decision): the title line keeps only the alert and Jarvis (and the update count while updates
  // wait); Settings and Power live in the Steam menu.
  // 3.5.3: the Players button is always on the title line (its pane lists P1 to P4).
  const headerIcons = [...quickHeaderIcons({ jarvis: !!jarvis, updates: waiting.length, alerts: attention ? attention.count : 0 }), "players"];
  const headerButtons = pane === "main" ? (headerIcons.length ? <>
    {jarvis ? <DialogButton className={`ph-quick-icon${listening ? " on" : ""}`} data-core-quick-icon="jarvis" aria-label={listening ? words.jarvisListening : words.jarvisTalk}
      onOKActionDescription={listening ? words.jarvisListening : words.jarvisTalk} onClick={() => { void (listening ? jarvis.stop() : jarvis.start("talk")); }}><TbMicrophone /></DialogButton> : null}
    {waiting.length ? <DialogButton className="ph-quick-alerts ph-quick-updates" data-core-quick-icon="updates" aria-label={fillCopy(updateWords.notice, { list: itemList(waiting) })}
      onOKActionDescription={fillCopy(updateWords.notice, { list: itemList(waiting) })} onClick={() => openDashboardAt("updates")}><TbDownload /><span>{waiting.length}</span></DialogButton> : null}
    {attention ? <DialogButton className="ph-quick-alerts" data-core-quick-icon="alerts" aria-label={attentionText(locale, attention.count)} onClick={() => openDashboardAt("health")}>
      <TbAlertTriangle /><span>{attention.count}</span></DialogButton> : null}
    <PlayersHeaderButton locale={locale} onOpen={() => setPane("players")} />
    <SearchHeaderButton locale={locale} onOpen={() => setPane("search")} />
  </> : null) : null;
  // 3.4.22 (Z17, Vonn: the title-row icons cannot be reached with the controller): the buttons are no longer handed to
  // the tab title (Steam draws it outside the panel's focus tree). The panel renders them itself (QuickHeaderRow), so they
  // are in its own focus tree, one Up from Audio output; the title store stays empty.
  React.useLayoutEffect(() => { coreQamHeader.set(null); });
  if (pane === "game" && features.perGame && game) return <PerGamePane locale={locale} game={game} onBack={() => setPane("main")} onChange={setQuick} />;
  // 3.4.27 (AV11): Display and TV picture are one pane (a request for "tv" opens it too).
  if ((pane === "display" || pane === "tv") && (display || tvPaired)) return <DisplayPane locale={locale} display={display} tv={tvPaired} onBack={() => setPane("main")} onChange={setDisplay}
    onPicture={mode => { setPictureMode(mode); rememberPictureMode(mode); }} />;
  if (pane === "players") return <PlayersPane locale={locale} onBack={() => setPane("main")} />;
  if (pane === "search") return <SearchPane locale={locale} onBack={() => setPane("main")} />;
  if (pane === "overlay-look" && quick?.overlay) return <OverlayLookPane locale={locale} overlay={quick.overlay} onBack={() => setPane("main")} onChange={setQuick} />;
  if (pane === "usage") return <UsagePane locale={locale} title={hubCopy(locale).usage} backLabel={more.back} onBack={() => setPane("main")} />;
  if (pane === "audio" && outputs.length) return <AudioPane locale={locale} outputs={outputs} current={String(parts.quick.outputId ?? "")} onPick={id => { try { parts.quick.setOutput?.(id); } catch { /* Windows keeps its output. */ } }} onBack={() => setPane("main")} />;
  const pictureValue = pictureMode ? ((PICTURE_MODES as readonly string[]).includes(pictureMode) ? tvWords.pictures[pictureMode as PictureModeId] : pictureMode) : "";
  return <div className="ph-quick" data-core-quick-panel="true" data-core-quick-rows={rows.join(" ")} data-core-quick-layout="x23">
    {headerButtons ? <QuickHeaderRow>{headerButtons}</QuickHeaderRow> : null}
    {/* 3.5.5: a problem from the last ten minutes, in plain words, with Ask Jarvis. */}
    <ErrorCard3505 locale={locale} />
    {/* 3.5.3 (Mark V Wave 1): Quick switch, the last three games played, at the top. */}
    <QuickSwitchSection locale={locale} />
    {/* 3.4.20 (X23, spec §2): Audio output as a row (no dark slab): the device's own name and a chevron; A opens the
        outputs. The volume row under it keeps the TV's echo lockout and coalesced writes (coreQuickTv.ts). */}
    <div className="ph-quick-controls ph-quick-card" data-core-quick="audio" data-core-volume-source={tvOutput ? "tv" : "windows"}>
      {outputs.length ? row("audio-output", <TbVolume />, quickSettingsText(locale).audioOutput, () => setPane("audio"), cleanOutputName(parts.quick.soundLabel)) : parts.quick.sound}
      <div className="ph-quick-volume-row" data-core-quick-volume={tvOutput ? "tv" : "windows"}>
        {tvOutput ? <div className="ph-quick-slider" data-core-quick-toggle="tv-volume">
          <SliderField bottomSeparator="none" label={sliderWords.volume} min={0} max={100} step={1} showValue valueSuffix="%" disabled={!tvAudio?.ok}
            value={tvAudio?.volume ?? 0} description={tvAudio && !tvAudio.ok ? tvWords.tvBusy : undefined} onChange={(value: number) => setTvVolume(value)} />
        </div> : parts.quick.windowsVolume ? <div className="ph-quick-slider" data-core-quick-toggle="windows-volume">
          {/* 3.4.27 (AV11): "Volume", Windows' volume through Quick Settings' own debounced write. */}
          <SliderField bottomSeparator="none" label={sliderWords.volume} min={0} max={100} step={1} showValue valueSuffix="%" disabled={!parts.quick.windowsVolume.available}
            value={parts.quick.windowsVolume.level ?? 0} onChange={(value: number) => parts.quick.windowsVolume.set(value)} />
        </div> : parts.quick.volume}
      </div>
      {/* 3.4.23 (AC12): TV brightness, the same Core slider and row focus as TV volume (quick-slider-3422).
          3.4.27 (AV11): the one "Brightness" slider: the paired TV's (or Windows' SDR brightness when the agent says the
          TV refuses), else the software brightness (coreQam3427.ts quickBrightness). */}
      {rows.includes("brightness") && brightness ? <div className="ph-quick-volume-row ph-quick-brightness-row" data-core-quick-volume="brightness" data-core-brightness-source={brightness.source}>
        <div className="ph-quick-slider" data-core-quick-toggle="brightness">
          <SliderField bottomSeparator="none" label={sliderWords.brightness} min={0} max={100} step={1} showValue valueSuffix="%" value={brightness.level} onChange={(value: number) => setBrightness(value)} />
        </div>
      </div> : null}
    </div>
    {rows.includes("toggles") && <QuickTiles words={tileWords} labels={quickTileLabels(locale)} tiles={([
      ...(voice ? [{ id: "mic", name: more.muteMic, on: voice.muted, icon: <TbMicrophoneOff />, onChange: toggleMic }] : []),
      ...(hdr ? [{ id: "hdr", name: more.hdr, on: hdr.on, icon: <TbHdr />, onChange: hdr.set }] : []),
      ...(stream ? [{ id: "stream", name: more.streamMode, on: stream.forced, icon: <TbCast />, onChange: keepTvOut }] : []),
      { id: "dnd", name: tvWords.dnd, on: dnd, icon: <TbMoon />, onChange: (on: boolean) => doNotDisturb.set(on) },
    ] as QuickTileSpec[])} />}
    {/* 3.4.27 (AV11): Display and TV picture are one row: the display mode, then the TV's picture mode. */}
    {rows.includes("display") && (display || tvPaired) && row("display", <TbDeviceDesktop />, tvWords.display, () => setPane("display"),
      displayAndPictureValue(display ? displayRowValue(display) || displayValue(display, tvWords) : "", tvPaired ? pictureValue : ""))}
    {/* 3.4.20 (X23, spec §4): the performance overlay as a segmented strip under a small heading; the mode in use is
        always marked (crimson tint and dot), focus is the grey plate with the short line. */}
    {rows.includes("overlay") && quick?.overlay && <div className="ph-quick-overlay" data-core-quick="overlay">
      <div className="ph-quick-caption ph-quick-overlay-heading">{more.overlay}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={more.overlay}>
        {quick.overlay.levels.map(level => <DialogButton key={level} className={`ph-segment${quick.overlay!.level === level ? " on" : ""}`} role="radio" aria-checked={quick.overlay!.level === level}
          data-core-overlay={level} onClick={() => setOverlay(level)}>{more[level]}</DialogButton>)}
      </Focusable>
    </div>}
    {rows.includes("overlay-look") && quick?.overlay && row("overlay-look", <TbLayoutNavbar />, overlayLookWords(locale).look, () => setPane("overlay-look"),
      `${overlayLookWords(locale).aligns[quick.overlay.align]} · ${overlayLookWords(locale).surfaces[quick.overlay.surface]}`)}
    {rows.includes("per-game") && game && row("per-game", <TbAdjustments />, ac12.gameProfile, () => setPane("game"), game.name ?? "")}
    {/* 3.5.7 (Core3507Lsfg.tsx): Lossless Scaling for the running game, on/off and its multiplier (only when installed). */}
    {rows.includes("per-game") && game && game.appId !== null ? <LsfgInGameRows appId={game.appId} locale={locale} /> : null}
    {/* 3.4.17 (G8): Usage, moved from the retired Dashboard: a row that opens its pane. */}
    {row("usage", <TbChartLine />, hubCopy(locale).usage, () => setPane("usage"), usageValue)}
    {row("controller", <TbDeviceGamepad2 />, words.controllerLayout, () => openControllerLayout(gameAppId), controllerName)}
  </div>;
}

// 3.4.22 (Z17): Settings, Power, Jarvis and the alert counts as a real Focusable row (flow horizontal) of the panel's
// own focus tree. It is drawn on the Core title line (a React portal into the title's empty slot, coreQamHeader.ts
// QAM_TITLE_SLOT_ATTRIBUTE: a portal keeps the panel's focus context, so the row stays one Up from Audio output), and
// as the panel's first row while that slot is missing (Core UI off, or the title not drawn yet). The same approach as
// Notifications' Clear all had (coreNotificationsClear.tsx, removed in 3.5.3).
function QuickHeaderRow({ children }: { children: React.ReactNode }) {
  const sentinel = React.useRef<HTMLSpanElement | null>(null);
  const [slot, setSlot] = React.useState<Element | null>(null);
  React.useEffect(() => {
    if (slot && slot.isConnected) return;
    let stopped = false, tries = 0;
    const doc = sentinel.current?.ownerDocument;
    const find = () => {
      if (stopped) return;
      const found = findQamTitleSlot(doc);
      if (found) { setSlot(found); return; }
      if (slot) setSlot(null);
      if (++tries < 20) (doc?.defaultView ?? window).setTimeout(find, 150);
    };
    find();
    return () => { stopped = true; };
  });
  const at = slot && slot.isConnected ? slot : null;
  const row = <Focusable className="core-qam-title-buttons ph-quick-header-row" data-core-qam-title-buttons="core" data-core-qam-header-at={at ? "title" : "panel"} flow-children="horizontal">{children}</Focusable>;
  return <><span ref={sentinel} style={{ display: "none" }} />{at ? createPortal(row, at) : row}</>;
}

// 3.4.15 (item 27): the display mode (the TV modes the display offers) and Windows' variable refresh rate, inline.
// 3.4.27 (AV11): with the TV paired, its picture mode is here too (TvPictureModes, once "TV picture"'s own pane); the
// brightness is the main view's one Brightness slider, so the pane has none.
// 3.5.6 (Gemini's consolidated bundle, section 3): the performance overlay's position and surface, the same store as its
// mode (/core/quick overlayAlign, overlaySurface). Settings > Core > Display shows the same two controls (OverlayLookRows).
function OverlayLookRows({ locale, overlay, onChange }: { locale: string; overlay: NonNullable<CoreQuickState["overlay"]>; onChange: (state: CoreQuickState | null) => void }) {
  const words = overlayLookWords(locale);
  const [shown, setShown] = React.useState({ align: overlay.align, surface: overlay.surface });
  React.useEffect(() => { setShown({ align: overlay.align, surface: overlay.surface }); }, [overlay.align, overlay.surface]);
  const set = (change: { overlayAlign?: typeof overlay.align; overlaySurface?: typeof overlay.surface }) => {
    setShown(current => ({ align: change.overlayAlign ?? current.align, surface: change.overlaySurface ?? current.surface }));
    void setCoreQuick(change).then(value => { if (value) onChange(value); });
  };
  return <>
    {overlay.aligns.length > 1 ? <div className="ph-quick-overlay" data-core-quick="overlay-align">
      <div className="ph-quick-caption">{words.align}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={words.align}>
        {overlay.aligns.map(align => <DialogButton key={align} className={`ph-segment${shown.align === align ? " on" : ""}`} role="radio" aria-checked={shown.align === align}
          data-core-overlay-align={align} onClick={() => set({ overlayAlign: align })}>{words.aligns[align]}</DialogButton>)}
      </Focusable>
    </div> : null}
    {overlay.surfaces.length > 1 ? <div className="ph-quick-overlay" data-core-quick="overlay-surface">
      <div className="ph-quick-caption">{words.surface}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={words.surface}>
        {overlay.surfaces.map(surface => <DialogButton key={surface} className={`ph-segment${shown.surface === surface ? " on" : ""}`} role="radio" aria-checked={shown.surface === surface}
          data-core-overlay-surface={surface} onClick={() => set({ overlaySurface: surface })}>{words.surfaces[surface]}</DialogButton>)}
      </Focusable>
    </div> : null}
  </>;
}
function OverlayLookPane({ locale, overlay, onBack, onChange }: { locale: string; overlay: NonNullable<CoreQuickState["overlay"]>; onBack: () => void; onChange: (state: CoreQuickState | null) => void }) {
  const more = qam348Copy(locale);
  return <Focusable className="ph-quick ph-quick-display" flow-children="column" data-core-quick-panel="overlay-look">
    <Focusable className="ph-quick-header" flow-children="row">
      <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={more.back} onOKActionDescription={more.back} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="ph-quick-title">{overlayLookWords(locale).look}</span>
    </Focusable>
    <OverlayLookRows locale={locale} overlay={overlay} onChange={onChange} />
  </Focusable>;
}
function DisplayPane({ locale, display, tv, onBack, onChange, onPicture }: { locale: string; display: QuickDisplay | null; tv: boolean; onBack: () => void; onChange: (display: QuickDisplay | null) => void;
  onPicture: (mode: string) => void }) {
  const words = quickTvCopy(locale);
  const more = qam348Copy(locale);
  const set = (body: { mode?: DisplayModeId; vrr?: boolean }) => {
    void call<[DisplayModeId | null, boolean | null], unknown>("core_quick_display_set", body.mode ?? null, body.vrr ?? null)
      .then(value => { const next = parseQuickDisplay(value); if (next) onChange(next); }).catch(() => {});
  };
  return <Focusable className="ph-quick ph-quick-display" flow-children="column" data-core-quick-panel="display">
    <Focusable className="ph-quick-header" flow-children="row">
      <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={more.back} onOKActionDescription={more.back} onClick={onBack}><TbArrowLeft /></DialogButton>
      <span className="ph-quick-title">{words.display}</span>
    </Focusable>
    {display && display.modes.length ? <div className="ph-quick-overlay" data-core-quick="display-mode">
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={words.display}>
        {display.modes.map(mode => <DialogButton key={mode.id} className={`ph-segment${display.mode === mode.id ? " on" : ""}`} role="radio" aria-checked={display.mode === mode.id}
          data-core-display-mode={mode.id} onClick={() => set({ mode: mode.id })}>{words.modes[mode.id]}</DialogButton>)}
      </Focusable>
    </div> : null}
    {display && display.vrr !== null ? <Focusable className="ph-quick-card ph-quick-toggles" flow-children="column">
      <QuickToggle id="vrr" label={words.vrr} hint={words.vrrHint} on={display.vrr === true} onChange={on => set({ vrr: on })} />
    </Focusable> : null}
    {tv ? <TvPictureModes locale={locale} onPicture={onPicture} /> : null}
  </Focusable>;
}

// 3.4.15 (item 27): the paired LG TV's picture mode and OLED brightness, over the pairing (agent /core/tv/picture).
// 3.4.21 (Y11): the TV picture mode last read or set, so the row shows it while the TV is busy.
const PICTURE_MODE_KEY = "core.quick.tvPictureMode";
function lastPictureMode(): string | null {
  try { const value = window.localStorage?.getItem(PICTURE_MODE_KEY); return value && value.length <= 40 ? value : null; } catch { return null; }
}
function rememberPictureMode(mode: string) {
  try { if (mode && mode.length <= 40) window.localStorage?.setItem(PICTURE_MODE_KEY, mode); } catch { /* Read again next time. */ }
}
// 3.4.27 (AV11): TV picture's pane became this section of Display: the picture mode under a small heading. Its OLED
// brightness slider is gone (the main view's Brightness slider drives the TV).
function TvPictureModes({ locale, onPicture }: { locale: string; onPicture: (mode: string) => void }) {
  const words = quickTvCopy(locale);
  const [picture, setPicture] = React.useState<TvPicture | null>(null);
  React.useEffect(() => {
    let alive = true;
    void call<[], unknown>("core_tv_picture").then(value => { if (alive) setPicture(parseTvPicture(value)); }).catch(() => { if (alive) setPicture(null); });
    return () => { alive = false; };
  }, []);
  const set = (name: "mode" | "oledLight", value: string | number) => {
    if (name === "mode") setPicture(current => current ? { ...current, mode: String(value) } : current);
    else setPicture(current => current ? { ...current, oledLight: Number(value) } : current);
    if (name === "mode") rememberPictureMode(String(value));
    if (name === "mode") onPicture(String(value));
    void call<[string, string | number], unknown>("core_tv_picture_set", name, value).then(answer => { const next = parseTvPicture(answer); if (next?.ok) setPicture(current => ({ ...(current ?? next), ...next, mode: next.mode ?? current?.mode ?? null, oledLight: next.oledLight ?? current?.oledLight ?? null })); }).catch(() => {});
  };
  return <div className="ph-quick-tv" data-core-quick-section="tv">
    {picture && !picture.ok ? <div className="ph-quick-caption" role="status">{words.tvBusy}</div> : null}
    <div className="ph-quick-overlay" data-core-quick="tv-picture">
      <div className="ph-quick-caption ph-quick-overlay-heading">{words.tvPicture}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={words.tvPicture}>
        {PICTURE_MODES.map((mode: PictureModeId) => <DialogButton key={mode} className={`ph-segment${picture?.mode === mode ? " on" : ""}`} role="radio" aria-checked={picture?.mode === mode}
          data-core-picture-mode={mode} disabled={!picture?.ok} onClick={() => set("mode", mode)}>{words.pictures[mode]}</DialogButton>)}
      </Focusable>
    </div>
  </div>;
}

// 3.4.8 (spec §2): the running game's own settings, inline. 3.5.3 (Living room): the pane is "This game": Back, then
// Core's "This game" rows (CoreThisGame.tsx: Use these settings, display mode, HDR, frame cap, sound output, volume,
// controller layout; Eternal's kit rows, applied at once for the running game and put back when it ends), then AMD
// Anti-Lag and Lossless Scaling when supported. The profile switch, the frame limit and HDR live in "This game".
// 3.5.4 (Core game settings, docs/eternal/GAME-SETTINGS.md): the pane is "Game settings": Back, then one structured pane
// (CoreGameSettings.tsx): Display & HDR (the Living room rows), AMD Radeon (the frame cap and the driver features the GPU
// supports), Lossless Scaling, OptiScaler. The old Anti-Lag and Lossless switches moved into their groups.
function PerGamePane({ locale, game, onBack }: { locale: string; game: CoreQuickGame; onBack?: () => void; onChange: (state: CoreQuickState | null) => void }) {
  const more = qam348Copy(locale);
  const words = gsCopy(locale);
  return <Focusable className="ph-quick ph-quick-game" flow-children="column" data-core-quick-panel="game" data-core-quick-game={game.appId ?? ""}>
    <Focusable className="ph-quick-header" flow-children="row">
      {onBack ? <DialogButton className="ph-quick-icon" data-core-quick-icon="back" aria-label={more.back} onOKActionDescription={more.back} onClick={onBack}><TbArrowLeft /></DialogButton> : null}
      <span className="ph-quick-title">{`${words.title}${game.name ? ` · ${game.name}` : ""}`}</span>
    </Focusable>
    {game.appId !== null ? <CoreGameSettings appId={game.appId} locale={locale} title={false} /> : null}
  </Focusable>;
}

// 3.4.8 (Display & performance, one control per subject): the performance overlay and the running game's settings, from
// the agent's /core/quick. Nothing shows when the agent does not support them.
function PerformanceExtras({ locale }: { locale: string }) {
  const more = qam348Copy(locale);
  const [quick, setQuick] = React.useState<CoreQuickState | null>(null);
  React.useEffect(() => {
    let alive = true;
    const load = () => void readCoreQuick().then(value => { if (alive) setQuick(value); }).catch(() => { if (alive) setQuick(null); });
    load();
    const timer = window.setInterval(load, 8000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  const features = quickFeatures(quick);
  const setOverlay = (level: OverlayLevel) => {
    setQuick(current => current?.overlay ? { ...current, overlay: { ...current.overlay, level } } : current);
    void setCoreQuick({ overlay: level }).then(value => { if (value) setQuick(value); });
  };
  // 3.5.3 (core3503Perf.ts): Core's overlay corner, and who draws it (Core's overlay, or Steam's monitor instead).
  const perf = perfWords(locale);
  const setCorner = (corner: OverlayCorner) => {
    setQuick(current => current?.overlay ? { ...current, overlay: { ...current.overlay, corner } } : current);
    void setCoreQuick({ overlayCorner: corner }).then(value => { if (value) setQuick(value); });
  };
  const setSource = (source: OverlaySource) => {
    setQuick(current => current?.overlay ? { ...current, overlay: { ...current.overlay, source } } : current);
    void setCoreQuick({ overlaySource: source }).then(value => { if (value) setQuick(value); });
  };
  if (!features.overlay && !features.perGame) return null;
  // 3.5.4 (item 3, core3504.ts frameAccessLine): why Core's overlay shows no frame rate, in Core's words.
  const frames = (() => { try { const state = coreOverlayDriver()?.read(); return frameAccessLine(state?.status, parseFrameAccess(state?.frameAccess), locale); } catch { return ""; } })();
  return <div className="ph-quick ph-performance-extras" data-core-performance-extras="true">
    {features.overlay && quick?.overlay ? <div className="ph-quick-overlay" data-core-quick="overlay">
      <div className="ph-quick-caption">{more.overlay}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={more.overlay}>
        {quick.overlay.levels.map(level => <DialogButton key={level} className={`ph-segment${quick.overlay!.level === level ? " on" : ""}`} role="radio" aria-checked={quick.overlay!.level === level}
          data-core-overlay={level} onClick={() => setOverlay(level)}>{more[level]}</DialogButton>)}
      </Focusable>
    </div> : null}
    {features.overlay && quick?.overlay?.source === "core" && quick.overlay.level !== "off" && frames ? <div className="ph-quick-hint" data-core-frame-access="true" role="status">{frames}</div> : null}
    {/* 3.5.6: the top-edge strip's position and surface replace the corner where the agent knows the strip. */}
    {features.overlay && quick?.overlay && quick.overlay.source === "core" && quick.overlay.aligns.length > 1 ? <OverlayLookRows locale={locale} overlay={quick.overlay} onChange={setQuick} /> : null}
    {features.overlay && quick?.overlay && quick.overlay.corners.length > 1 && quick.overlay.source === "core" && quick.overlay.aligns.length <= 1 ? <div className="ph-quick-overlay" data-core-quick="overlay-corner">
      <div className="ph-quick-caption">{perf.corner}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={perf.corner}>
        {quick.overlay.corners.map(corner => <DialogButton key={corner} className={`ph-segment${quick.overlay!.corner === corner ? " on" : ""}`} role="radio" aria-checked={quick.overlay!.corner === corner}
          data-core-overlay-corner={corner} onClick={() => setCorner(corner)}>{perf.corners[corner]}</DialogButton>)}
      </Focusable>
    </div> : null}
    {features.overlay && quick?.overlay && quick.overlay.sources.length > 1 ? <div className="ph-quick-overlay" data-core-quick="overlay-source">
      <div className="ph-quick-caption">{perf.source}</div>
      <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={perf.source}>
        {quick.overlay.sources.map(source => <DialogButton key={source} className={`ph-segment${quick.overlay!.source === source ? " on" : ""}`} role="radio" aria-checked={quick.overlay!.source === source}
          data-core-overlay-source={source} onClick={() => setSource(source)}>{source === "core" ? perf.core : perf.steam}</DialogButton>)}
      </Focusable>
    </div> : null}
    {features.perGame && quick?.game ? <PerGamePane locale={locale} game={quick.game} onChange={setQuick} /> : null}
  </div>;
}

// Power: Steam's own power menu (Sleep, Restart, Shut down...), the one the Steam menu's Power entry opens.
// False when Steam has no such call: the panel then shows Sleep, Restart and Shut down under its header.
function openPowerMenu(): boolean {
  const navigation = (DFL as any).Navigation;
  try { if (typeof navigation?.OpenPowerMenu === "function") { navigation.OpenPowerMenu(); return true; } } catch { /* Core's own row. */ }
  return false;
}
const noSubscribe = () => () => {};

// The controller layout: the running game's (Steam's own configurator route, as Steam's Quick Access opens it), else
// Steam Settings > Controller. 3.4.19 (W15): "/settings/controller" alone matches no page (Steam showed its first
// Settings page); the concrete route is the connected controller's (controllerNative.ts controllerLayoutRoute), and with
// no controller connected Core's settings opener picks Steam's Controller row.
function openControllerLayout(appId: number) {
  const navigation = (DFL as any).Navigation;
  const route = controllerLayoutRoute(appId, (window as any).ControllerStore);
  try { navigation?.CloseSideMenus?.(); } catch { /* Already closed. */ }
  if (route) { try { navigation?.Navigate?.(route); return; } catch { /* The settings opener below. */ } }
  if (appId > 0) {
    try { const apps = (window as any).SteamClient?.Apps; if (typeof apps?.ShowControllerConfigurator === "function") { apps.ShowControllerConfigurator(appId); return; } } catch { /* Settings below. */ }
  }
  openSettingsLink("controller");
}

// 3.3.12: a switch for one experimental Core UI piece (coreUiSetting.ts).
function SettingToggle({ setting, label, hint }: { setting: { get(): boolean; set(on: boolean): void; subscribe(listener: () => void): () => void }; label: string; hint: string }) {
  const on = React.useSyncExternalStore(setting.subscribe, setting.get, setting.get);
  return <ToggleField bottomSeparator="none" label={label} description={hint} checked={on} onChange={(value: boolean) => setting.set(value)} />;
}

// 3.5 (3.4.9 tour 56): Settings > Power is how the PC sleeps and wakes, not a second Sleep / Restart / Shut down bar (the
// Steam menu's Power and Quick Access have those): the sleep animation, sleep after streaming, update night and where TV
// power is set (corePowerSettings.ts).
function PowerPage({ locale, streamSleep, updateNight }: { locale: string; streamSleep?: React.ReactNode; updateNight?: React.ReactNode }) {
  const words = powerWords(locale);
  return <div className="ph-power-page" data-core-power-page="">
    <SettingToggle setting={sleepSequenceSetting} label={words.sleepAnim} hint={words.sleepAnimHint} />
    {streamSleep ?? null}
    <div className="ph-power-info" data-core-power-info="update-night"><b>{words.nightTitle}</b><span>{words.nightLine.replace("{time}", updateNightTime(locale))}</span></div>
    {updateNight ?? null}
    {/* 3.4.11 (3.4.10 tour 66): TV pairing and the TV's power settings from the TV, not "set on the PC". */}
    <TvPowerSettings locale={locale} title={words.tvTitle} />
  </div>;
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

// 3.4.8 (queue 33): the Settings categories drawn inside one rounded card on the Dashboard (Sound has its own cards).
export const SETTINGS_IN_CARD: readonly string[] = ["display", "power", "controller", "voice", "home-assistant", "notifications", "look"];

// The group ids each old tab showed (the onboarding tour still names tabs; it is pointed at their groups).
const groupFor = (tab: ControlTab): CoreGroup | undefined => TAB_GROUP[tab];

export function ControlCenter({ locale, origin, session, store, controller, settings, gameAppId = 0, frameTiming, gamingMode = false, voice, homeAssistant, steamUpdates, advanced, updateNight, powerExtras, view = "qam", category = "sound" }: {
  locale: string; origin: "qam" | "decky"; session: React.ReactNode; store: React.ReactNode; controller: React.ReactNode; settings: React.ReactNode; homeTitle?: string; gameAppId?: number; frameTiming?: React.ReactNode; gamingMode?: boolean;
  // 3.4.3: "qam" is Quick Access > Core (the Quick panel); "page" is one Settings category in the Core Dashboard.
  view?: "qam" | "page"; category?: string;
  // 3.3.12 (second pass): the parts that have their own place now (they were inside `session`).
  voice?: React.ReactNode; homeAssistant?: React.ReactNode; steamUpdates?: React.ReactNode;
  // 3.4.8 (queue 71): the System page's rarely used settings (typing, the controller reference), under Advanced.
  advanced?: React.ReactNode;
  // 3.4.8: update night (UpdateNightCard), on the Power page.
  updateNight?: React.ReactNode;
  // 3.5: the Power page's sleep after streaming (AutomationsSection part "power").
  powerExtras?: React.ReactNode;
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
      // 3.4.27 (AV11): a focus that lands below (or above) what Steam's tab shows scrolls it (coreQam3427.ts).
      const stopFollow=followQuickFocus(onboardingRoot.current);
      return ()=>{stopFollow();stopFade();stopHold();stopPin();stopVisibility();stopOnboarding();};
    }
  }, [origin]);
  // 3.4.24 (AD1): the column says it holds a Quick panel by a class, written before the frame paints (no :has).
  React.useLayoutEffect(() => {
    const root = onboardingRoot.current;
    if (!root) return;
    let quick = false;
    try { quick = !!root.querySelector("[data-core-quick-panel]"); } catch { quick = false; }
    if (quick !== root.classList.contains("ph-controls-quick")) root.classList.toggle("ph-controls-quick", quick);
  });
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
    {/* 3.4.27 (AV11): in Quick Access the panel has no scroll panel of its own, so Steam's tab (the scroll panel around
        it) is the one the controller's focus scrolls (coreQam3427.ts, "The panel scrolls with the controller"). */}
    <PanelScroller quick={origin === "qam" && view === "qam"}><Focusable flow-children="column">
      {/* 3.4.8 (queue 61): no logo in the panel; the CORE by Eternal lockup lives on the Steam menu. */}
      <QuickSettingsContent page="core" locale={locale} expanded={expanded} onToggle={toggleSection} gameAppId={gameAppId} gamingMode={gamingMode}
        layout={parts => {
          // 3.4.3: every control of the old accordions, by Settings category (the Core Dashboard's Settings page), plus
          // "system", the general settings the Dashboard's System page shows. Nothing changed in behaviour or keys.
          const micGroup = <div className="ph-sound-group" data-core-sound="input"><h4 className="ph-sound-heading">{more.input}</h4>
            <div className="qsCardBody">{parts.sound.microphone}{parts.sound.input}</div></div>;
          const bodies: Record<string, React.ReactNode> = {
            // 3.4.5: volume, the output device and the per-app mixer straight on the page; then the microphone.
            // 3.4.8 (one control per subject): Sound keeps the output and the mixer; the microphone lives in Voice.
            sound: <div className="ph-sound-page" data-core-sound-page="true">
              <div className="ph-sound-group" data-core-sound="output"><h4 className="ph-sound-heading">{more.output}</h4>
                <div className="qsCardBody">{parts.sound.volume}{parts.sound.output}{parts.sound.spatial}</div></div>
              <CoreAppMixer title={more.apps} locale={locale} />
              {/* 3.5.5: Core's UI sounds and the haptic tick (Core3505SoundsUi.tsx), on the Settings page only. */}
              {view === "page" && <UiSoundsSettings locale={locale} />}
              {view !== "page" && micGroup}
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
              {/* 3.4.8 (one control per subject): the performance overlay and this game's settings sit with the rest of
                  graphics and performance (each hides when the agent does not support it). */}
              {view === "page" && <PerformanceExtras locale={locale} />}
              {/* 3.5.7: the HDR palette, Auto / Off (Core3507HdrUi.tsx). */}
              {view === "page" && <HdrPaletteSetting locale={locale} />}
            </>,
            // 3.3.13: Power: Steam's Sleep, Restart and Shut down, then Core's Steam update card. 3.4.3: the device's own
            // panel (and the MSI charge limit) moved here from System.
            // 3.4.8 (one control per subject): on the Dashboard and in Steam Settings, Power is power, sleep and update
            // night; the device's own panel moved to System's Advanced row.
            // 3.4.20 (X1): Power opens with Startup mode; sleep after streaming moved to Streaming.
            power: view === "page" ? <><StartupModeControl locale={locale} /><PowerPage locale={locale} updateNight={updateNight} /></> : <>
              <PowerActions text={text} />
              {/* 3.4.8 (queue 67): Quick Access's tour only; on the Dashboard, Steam updates live on the Updates page. */}
              {steamUpdates && <div className="ph-power-updates" data-core-steam-updates="true">{steamUpdates}</div>}
              {!showcasing && <ControlSection id="device" title={copy.device} locale={locale} icon={<TbDeviceGamepad2/>} collapsed={!expanded.includes('device')} onToggle={toggleSection}>
                <DeviceSettings locale={locale} openVideo={() => openGroup("group/display")} openPerformance={() => { openGroup("group/display"); if (!expanded.includes("performance-profile")) toggleSection("performance-profile"); }}
                  detailsOpen={expanded.includes("device/details")} onDetailsToggle={() => toggleSection("device/details")} />
                <MsiChargeLimit locale={locale} />
              </ControlSection>}
            </>,
            // 3.4.10: wake the PC with a controller (ControllerWakeSetting.tsx, docs/eternal/CONTROLLER-WAKE.md).
            controller: <>{controller}<MenuInputToggle label={text.menuInput} hint={text.menuInputHint} /><ControllerWakeSetting locale={locale} /></>,
            voice: view === "page" ? <>{micGroup}{voice ?? null}</> : voice ?? null,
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
            // 3.4.8 (queue 71): the Dashboard's System page shows the everyday settings (Stream mode, update night, the
            // default mode); the rarely used ones are "system-advanced", under System's Advanced row. Quick Access's tour
            // still shows everything in one list.
            system: view === "page" ? <div data-playhub-onboarding-content={origin === "qam" ? "home" : undefined}>{session}</div> : <>
              {parts.sections.agent}
              <div data-playhub-onboarding-content={origin === "qam" ? "home" : undefined}>{session}</div>
              <div className="ph-core-subhead">{text.stores}</div>
              <div data-playhub-onboarding-content={origin === "qam" ? "store" : undefined}>{store}</div>
              <div className="ph-core-subhead" data-playhub-onboarding={origin === "qam" ? "customize" : undefined}>{text.shortcuts}</div>
              <QamSettings locale={locale}>{settings}</QamSettings>
              <DialogButton className="ph-settings-action" onClick={() => replayPlayhubOnboarding()}>
                <TbRestore /> {getOnboardingExtraCopy(locale).replay}
              </DialogButton>
            </>,
            "system-advanced": <>
              {advanced}
              <ControlSection id="device" title={copy.device} locale={locale} icon={<TbDeviceGamepad2/>} collapsed={!expanded.includes('device')} onToggle={toggleSection}>
                <DeviceSettings locale={locale} openVideo={() => openGroup("group/display")} openPerformance={() => { openGroup("group/display"); if (!expanded.includes("performance-profile")) toggleSection("performance-profile"); }}
                  detailsOpen={expanded.includes("device/details")} onDetailsToggle={() => toggleSection("device/details")} />
                <MsiChargeLimit locale={locale} />
              </ControlSection>
              <div className="ph-core-subhead">{text.stores}</div>
              {store}
              <div className="ph-core-subhead">{text.shortcuts}</div>
              <QamSettings locale={locale}>{settings}</QamSettings>
              {parts.sections.agent}
              {/* 3.4.12: the snapshot and the icon pack, moved here from Look. */}
              <div className="ph-core-subhead" data-core-diagnostics-head="">{lookDiagnosticsWord(locale)}</div>
              <CoreDiagnosticsSection locale={locale} />
            </>,
            // 3.4.8 (queue 67): Steam's update card and channel, shown on the Dashboard's Updates page.
            "steam-updates": steamUpdates ?? null,
            // 3.4.20 (X1): Streaming, a page of its own: Stream mode and Apollo, then sleep after streaming.
            streaming: <><StreamSection locale={locale} />{powerExtras ?? null}</>,
          };
          // 3.4.8 (queue 33): every Settings subpage sits in a rounded card (Sound already has its own cards).
          if (view === "page") return <div className="ph-settings-page" data-core-settings-category={category}>
            {SETTINGS_IN_CARD.includes(category) ? <div className="ph-settings-card" data-core-settings-card={category}>{bodies[category] ?? null}</div> : bodies[category] ?? null}</div>;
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
    </Focusable></PanelScroller>
    </div>
  </Focusable>;
}

// 3.4.27 (AV11): Steam's ScrollPanel around the Dashboard's pages; none around Quick Access > Core.
function PanelScroller({ quick, children }: { quick: boolean; children: React.ReactNode }) {
  return quick ? <>{children}</> : <ScrollPanel>{children}</ScrollPanel>;
}
