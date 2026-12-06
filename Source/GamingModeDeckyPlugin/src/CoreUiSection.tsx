import { DFL, SP_REACT as React, toaster } from "./decky";
import { coreUiSetting } from "./coreUiSetting";
import { coreUiCopy, coreUiPackCopy } from "./coreUiLocale";
import { loadConsolePack } from "./coreConsolePack";
import { coreScreensaverControl } from "./circlesScreensaver";
import { railGlyphHtml, railIconBox, CORE_RAIL_ICON_ATTRIBUTE } from "./coreRailIcons";
import { coreUiSnapshotControl } from "./coreUiSnapshot";
import { coreLookCopy } from "./coreLookLocale";
import { saverModeSetting, type SaverMode } from "./coreSaverCards";
import { previewBoot } from "./coreBoot";
import { CoreAbout } from "./coreMarks";
import { CoreStars } from "./CoreStars";
import { call } from "./controlBackend";

// Eternal Core (Core UI phase 1, docs/eternal/CORE-UI.md): Quick Access > Core.
// - CoreUiSection: the one "Core UI" setting, on by default; off removes everything Core UI adds.
const { PanelSection, PanelSectionRow, ToggleField, ButtonItem, DropdownItem, Navigation, showModal, ConfirmModal, ModalRoot } = DFL as any;

// 3.3.15 (QAM review Q4): `bare` inside Quick Access > Core > Look: no "LOOK" heading repeating the section just opened.
export function CoreUiSection({ locale, bare }: { locale: string; bare?: boolean }) {
  const on = React.useSyncExternalStore(coreUiSetting.subscribe, coreUiSetting.get, coreUiSetting.get);
  const text = coreUiCopy(locale);
  return (
    <PanelSection title={bare ? undefined : text.section}>
      <PanelSectionRow>
        <ToggleField bottomSeparator="none" label={text.label} description={text.hint} checked={on} onChange={(value: boolean) => coreUiSetting.set(value)} />
      </PanelSectionRow>
      <ScreensaverRow locale={locale} />
      <SaverStyleRow locale={locale} />
      <BootPreviewRow locale={locale} />
      {/* 3.4.12 (3.4.11 tour 63, Vonn): the diagnostics are not Look: on the settings page (bare) they live under
          System > Advanced (CoreDiagnosticsSection). */}
      {bare ? null : <><SnapshotRow locale={locale} /><IconPackRow locale={locale} /></>}
    </PanelSection>
  );
}

// 3.4.12: Save Core UI snapshot and Re-import icon pack, on System's Advanced (rarely needed, for diagnosis).
export function CoreDiagnosticsSection({ locale }: { locale: string }) {
  return <PanelSection><SnapshotRow locale={locale} /><IconPackRow locale={locale} /></PanelSection>;
}

// 3.3.4: a rail icon at Steam's own size while Core UI is on (coreRailIcons.ts), 1em off.
export function CoreRailIcon({ children, glyph }: { children?: any; glyph?: string }) {
  const on = React.useSyncExternalStore(coreUiSetting.subscribe, coreUiSetting.get, coreUiSetting.get);
  const props: any = { [CORE_RAIL_ICON_ATTRIBUTE]: "1", "aria-hidden": "true", style: railIconBox(on) };
  if (glyph) return <span {...props} dangerouslySetInnerHTML={{ __html: railGlyphHtml(glyph) }} />;
  return <span {...props}>{children}</span>;
}

// 3.3.9: "Re-import icon pack": the Consoles tab's art, read again from the user's Downloads zip.
function IconPackRow({ locale }: { locale: string }) {
  const text = coreUiPackCopy(locale);
  const [state, setState] = React.useState<{ busy: boolean; line?: string }>({ busy: false });
  const press = async () => {
    setState({ busy: true });
    const answer = await loadConsolePack(true);
    const result = answer?.import;
    const line = result?.imported ? text.packDone.replace("{count}", String(result.slugs ?? answer?.slugs?.length ?? 0))
      : result?.reason === "zip_missing" ? text.packMissing : text.packFailed;
    setState({ busy: false, line });
  };
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={state.line ?? text.packHint} disabled={state.busy} onClick={() => void press()}>{text.pack}</ButtonItem>
    </PanelSectionRow>
  );
}

// "Save Core UI snapshot": writes the diagnostic snapshot (coreUiSnapshot.ts). 3.3.15 (every review snapshot so far was
// taken with Quick Access open, so the footer's hints were always hidden and Quick Access covered the screen): the
// button closes Quick Access, waits SNAPSHOT_AFTER_CLOSE_MS for the screen underneath to settle, captures, and says where
// it went in a toast (Quick Access, and this row with it, is gone by then).
export const SNAPSHOT_AFTER_CLOSE_MS = 1500;
// 3.3.15 (N1, K4, TV screenshots 000015 to 000029: the previous snapshot's toast, with its full path, was in the next
// screenshot): a snapshot taken within SNAPSHOT_TOAST_CLEAR_MS of the last one waits for that toast to be gone first;
// the toast comes only after the capture (the PNG included) and says "Snapshot saved", the path behind Details.
export const SNAPSHOT_TOAST_CLEAR_MS = 6000;
let lastSnapshotToast = 0;
export async function snapshotAfterClose(deps: { close: () => void; wait: (ms: number) => Promise<void>; save: () => Promise<{ ok?: boolean; path?: string } | undefined>;
  toast: (body: string, details?: string) => void; words: { saved: string; failed: string }; now?: () => number }): Promise<boolean> {
  const now = () => { try { return deps.now ? deps.now() : Date.now(); } catch { return Date.now(); } };
  try { deps.close(); } catch { /* Captured as it is. */ }
  const sinceToast = now() - lastSnapshotToast;
  await deps.wait(Math.max(SNAPSHOT_AFTER_CLOSE_MS, lastSnapshotToast ? SNAPSHOT_TOAST_CLEAR_MS - sinceToast : 0));
  let answer: { ok?: boolean; path?: string } | undefined;
  try { answer = await deps.save(); } catch { answer = undefined; }
  const ok = answer?.ok === true;
  try { deps.toast(ok ? deps.words.saved : deps.words.failed, ok && answer?.path ? answer.path : undefined); lastSnapshotToast = now(); } catch { /* No toast. */ }
  return ok;
}
export function resetSnapshotToastClock() { lastSnapshotToast = 0; }
function SnapshotRow({ locale }: { locale: string }) {
  const text = coreUiCopy(locale);
  if (!coreUiSnapshotControl.available()) return null;
  const press = () => void snapshotAfterClose({
    close: () => Navigation?.CloseSideMenus?.(),
    wait: ms => new Promise(resolve => window.setTimeout(resolve, ms)),
    save: () => coreUiSnapshotControl.saveNow(),
    toast: (body, details) => toaster?.toast?.({ title: "Core", body,
      onClick: details && typeof showModal === "function" && ConfirmModal ? () => { try { showModal(<ConfirmModal strTitle={body} strDescription={details} bAlertDialog={true} />); } catch { /* The toast said it. */ } } : undefined }),
    words: { saved: text.snapshotSaved, failed: text.snapshotFailed },
  });
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={text.snapshotHint} onClick={press}>{text.snapshot}</ButtonItem>
    </PanelSectionRow>
  );
}

// "Use Core Starfield as screensaver": selects Core Starfield in Steam's screensaver list, or goes back to Steam's
// slideshow. Shown only once Steam's settings store is found.
function ScreensaverRow({ locale }: { locale: string }) {
  const [, redraw] = React.useState(0);
  React.useEffect(() => coreScreensaverControl.subscribe(() => redraw(n => n + 1)), []);
  React.useEffect(() => { const timer = window.setInterval(() => redraw(n => n + 1), 3000); return () => window.clearInterval(timer); }, []);
  if (!coreScreensaverControl.available()) return null;
  const text = coreUiCopy(locale);
  return (
    <PanelSectionRow>
      <ToggleField bottomSeparator="none" label={text.screensaver} description={text.screensaverHint} checked={coreScreensaverControl.get()}
        onChange={(value: boolean) => { coreScreensaverControl.set(value); }} />
    </PanelSectionRow>
  );
}

// Mark IV form: the screensaver's style. Bounce (the DVD theme, default) or Orbit (coreSaverCards.ts).
function SaverStyleRow({ locale }: { locale: string }) {
  const mode = React.useSyncExternalStore(saverModeSetting.subscribe, saverModeSetting.get, saverModeSetting.get);
  const text = coreLookCopy(locale);
  if (!DropdownItem) return null;
  return (
    <PanelSectionRow>
      <DropdownItem bottomSeparator="none" layout="below" label={text.saverStyle} description={text.saverStyleHint} selectedOption={mode}
        rgOptions={[{ data: "bounce", label: text.bounce }, { data: "orbit", label: text.orbit }]}
        onChange={(option: { data: SaverMode }) => saverModeSetting.set(option.data)} />
    </PanelSectionRow>
  );
}

// Mark IV form: plays the whole boot sequence over Big Picture (Quick Access closes first).
const bigPictureDocument = (): Document | undefined => {
  try { return (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; }
};
function BootPreviewRow({ locale }: { locale: string }) {
  const text = coreLookCopy(locale);
  const press = () => {
    try { Navigation?.CloseSideMenus?.(); } catch { /* Played over it. */ }
    window.setTimeout(() => previewBoot(bigPictureDocument(), "full"), 400);
  };
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={text.bootPreviewHint} onClick={press}>{text.bootPreview}</ButtonItem>
    </PanelSectionRow>
  );
}

// Mark IV form: About: the hero mark, CORE by Eternal, the Mark and its Update, the Playhub credit, the family.
function AboutRow({ locale }: { locale: string }) {
  const text = coreLookCopy(locale);
  const open = async () => {
    let version: string | undefined;
    try { version = (await call<[], { version?: string | null }>("core_about"))?.version ?? undefined; } catch { version = undefined; }
    if (typeof showModal !== "function" || !ModalRoot) return;
    const About = ({ closeModal }: { closeModal?: () => void }) => {
      // 3.4.10: a dialog Core owns is black with the Starfield (Vonn: "Black starfield background"), a gunmetal edge.
      return <ModalRoot closeModal={closeModal} onCancel={closeModal} style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", padding: 0, background: "#000000", border: "1px solid #1A1D21", borderRadius: 8 }}>
        <div style={{ position: "relative", isolation: "isolate", overflow: "hidden", borderRadius: 8 }}>
          <CoreStars />
          <CoreAbout version={version} copy={{ title: "CORE", maker: text.maker, tagline: text.tagline, credit: text.credit, family: text.family, update: text.update }} />
        </div>
      </ModalRoot>;
    };
    try { showModal(<About />); } catch { /* No modal on this client. */ }
  };
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={text.aboutHint} onClick={() => void open()}>{text.about}</ButtonItem>
    </PanelSectionRow>
  );
}
