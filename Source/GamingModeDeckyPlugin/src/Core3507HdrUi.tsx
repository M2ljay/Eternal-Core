// Eternal Core 3.5.7 (docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): Settings > Core > Display > HDR palette, Auto (the
// default: Core's colours darkened on Steam's pages and over games while Windows HDR is on) or Off (the SDR palette
// always). The same segmented control as the performance overlay's rows; the line under it says what Windows reports.

import { DFL, SP_REACT as React } from "./decky";
import { HDR_PALETTE_CHOICES, hdrStatusLine, hdrWords, type HdrPaletteChoice } from "./core3507Hdr";
import { hdrPalette } from "./core3507HdrRuntime";

const { Focusable, DialogButton } = DFL as any;

export function HdrPaletteSetting({ locale }: { locale: string }) {
  const choice = React.useSyncExternalStore(hdrPalette.subscribe, hdrPalette.choice, hdrPalette.choice);
  const state = React.useSyncExternalStore(hdrPalette.subscribe, hdrPalette.state, hdrPalette.state);
  const words = hdrWords(locale);
  const status = hdrStatusLine(locale, state);
  return <div className="ph-quick-overlay" data-core-quick="hdr-palette" data-core-hdr-palette={choice}>
    <div className="ph-quick-caption">{words.title}</div>
    <Focusable className="ph-segmented" flow-children="row" role="radiogroup" aria-label={words.title}>
      {HDR_PALETTE_CHOICES.map((value: HdrPaletteChoice) => <DialogButton key={value} className={`ph-segment${choice === value ? " on" : ""}`} role="radio" aria-checked={choice === value}
        data-core-hdr-choice={value} onClick={() => hdrPalette.setChoice(value)}>{value === "auto" ? words.auto : words.off}</DialogButton>)}
    </Focusable>
    <div className="ph-quick-caption" data-core-hdr-status="">{status ? `${words.hint} ${status}.` : words.hint}</div>
  </div>;
}
