import { DFL, SP_REACT as React, toaster } from "./decky";
import { coreUiSetting } from "./coreUiSetting";
import { coreUiCopy, coreUiPackCopy } from "./coreUiLocale";
import { loadConsolePack } from "./coreConsolePack";
import { coreScreensaverControl } from "./circlesScreensaver";
import { storeDigitalCopy } from "./StoreDigitalLocale";
import { StoreDigitalStoreIcon } from "./StoreDigitalPage";
import { STORE_DIGITAL_ROUTE } from "./StoreDigitalNavigation";
import { railGlyphHtml, railIconBox, CORE_RAIL_ICON_ATTRIBUTE } from "./coreRailIcons";
import { coreUiSnapshotControl } from "./coreUiSnapshot";

// Eternal Core (Core UI phase 1, docs/eternal/CORE-UI.md): Quick Access > Core.
// - CoreUiSection: the one "Core UI" setting, on by default; off removes everything Core UI adds.
// - DigitalStoresEntry: Digital stores now opens from here (the Steam menu entry became Awesome Mix).
const { PanelSection, PanelSectionRow, ToggleField, ButtonItem, Navigation, showModal, ConfirmModal } = DFL as any;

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
      <SnapshotRow locale={locale} />
      <IconPackRow locale={locale} />
    </PanelSection>
  );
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

export function openDigitalStores() {
  try {
    Navigation?.CloseSideMenus?.();
    window.setTimeout(() => Navigation?.Navigate?.(STORE_DIGITAL_ROUTE), 40);
  } catch (error) {
    console.warn("Core Digital stores: route not reachable", error);
  }
}

export function DigitalStoresEntry({ locale }: { locale: string }) {
  const text = storeDigitalCopy(locale);
  return (
    <PanelSectionRow>
      <ButtonItem bottomSeparator="none" layout="below" description={text.subtitle} onClick={openDigitalStores}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
          <span style={{ display: "inline-flex", width: "1em", height: "1em" }}><StoreDigitalStoreIcon /></span>
          <span>{text.title}</span>
        </span>
      </ButtonItem>
    </PanelSectionRow>
  );
}
