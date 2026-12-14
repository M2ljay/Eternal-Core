// Eternal Core 3.5.5 (docs/eternal/CORE-UI.md "3.5.5 UI sounds"): Settings > Sound > UI sounds, the group under Sound's
// output and mixer (on Steam's own Audio page with Core's card, coreSettingsMergeModel.ts). Steam's controls in Core's look
// (crimson pill toggles, crimson slider fill: coreUiStyles.ts), the same rows as Settings > Notifications. State:
// core3505Sounds.ts uiSoundSetting; playing: core3505SoundsRuntime.ts.

import { DFL, SP_REACT as React } from "./decky";
import { uiSoundSetting, uiSoundWords } from "./core3505Sounds";
import { playUiSamples } from "./core3505SoundsRuntime";
import { InlineValue } from "./CoreFoldSettings";

const { ToggleField, SliderField, ButtonItem } = DFL as any;

export function UiSoundsSettings({ locale }: { locale: string }) {
  const settings = React.useSyncExternalStore(uiSoundSetting.subscribe, uiSoundSetting.get, uiSoundSetting.get);
  const words = uiSoundWords(locale);
  return <div className="ph-sound-group" data-core-sound="ui" data-core-ui-sounds={settings.on ? "on" : "off"}>
    <h4 className="ph-sound-heading">{words.title}</h4>
    <div className="qsCardBody">
      <ToggleField bottomSeparator="none" label={words.on} description={words.onHint} checked={settings.on} onChange={(on: boolean) => uiSoundSetting.set({ on })} />
      <SliderField bottomSeparator="none" label={<InlineValue label={words.volume} value={`${settings.volume} %`} />} value={settings.volume} min={0} max={100} step={5}
        showValue={false} disabled={!settings.on} onChange={(volume: number) => uiSoundSetting.set({ volume })} />
      <ToggleField bottomSeparator="none" label={words.navigation} description={words.navigationHint} checked={settings.navigation} disabled={!settings.on} onChange={(navigation: boolean) => uiSoundSetting.set({ navigation })} />
      <ToggleField bottomSeparator="none" label={words.haptic} description={words.hapticHint} checked={settings.haptic} disabled={!settings.on} onChange={(haptic: boolean) => uiSoundSetting.set({ haptic })} />
      <ToggleField bottomSeparator="none" label={words.overlay} description={words.overlayHint} checked={settings.overlay} disabled={!settings.on} onChange={(overlay: boolean) => uiSoundSetting.set({ overlay })} />
      <ButtonItem layout="below" bottomSeparator="none" description={words.samplesHint} onClick={() => playUiSamples()}>{words.samples}</ButtonItem>
    </div>
  </div>;
}
