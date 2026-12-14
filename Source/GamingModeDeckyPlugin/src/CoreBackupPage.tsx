import { DFL, SP_REACT as React } from "./decky";
import { call as backendCall } from "./controlBackend";
import { coreBackupCopy, fillBackup } from "./coreBackupLocale";
import { BACKUP_NAME, backupErrorText, backupLine, formatWhen, headerLine, isRunning, jobLine, nextKeep, runBlock, type BackupState } from "./coreBackupModel";
import { KitHint, KitPage, KitRow, KitSection } from "./eternalKit";
import { TextEntryModal } from "./CoreTvSettingsModal";
import { PageHeader, css3420 } from "./CoreSettings3420";
// 3.5.5 (restore proof): Test restore, into a scratch folder, never over the live files.
import { TestRestoreRow } from "./Core3505Foundations";

// Core 3.5.1 (Mark V, docs/eternal/BACKUP.md): Steam Settings > Core > Backup, drawn with Eternal's plugin kit
// (eternalKit.tsx, Option B rows on the starfield). Where backups go (a folder or a network share, typed with the
// on-screen keyboard), how many are kept, Back up now with its progress, and every backup there; pressing one asks first,
// then the agent checks it, closes Steam and restores it with nothing running (GamingMode.exe console-restore).
const { showModal, ConfirmModal } = DFL as any;
const { useEffect, useState, useCallback } = React;

export function CoreBackupPage({ locale }: { locale: string }) {
  const words = coreBackupCopy(locale);
  const [state, setState] = useState<BackupState | undefined>(undefined);
  const [notice, setNotice] = useState<string>("");
  const stateRef = React.useRef<BackupState | undefined>(undefined);
  stateRef.current = state;
  const load = useCallback(() => backendCall<[], BackupState>("core_backup_state").then(answer => { setState(answer && typeof answer === "object" ? answer : undefined); }).catch(() => setState(undefined)), []);
  useEffect(() => {
    let alive = true;
    void load();
    // Every 2 s while a job runs, every 15 s otherwise.
    let timer = 0;
    const tick = () => { if (!alive) return; void load().finally(() => { if (alive) timer = window.setTimeout(tick, isRunning(stateRef.current) ? 2000 : 15000); }); };
    timer = window.setTimeout(tick, 2000);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [load]);

  const answer = (result: any) => { setNotice(result?.ok === true ? "" : backupErrorText(result?.error, words)); void load(); };
  const changeDestination = () => {
    if (typeof showModal !== "function") return;
    showModal(<TextEntryModal title={words.where} hint={words.prompt} initial={state?.destination ?? ""} valid={value => value.trim().length > 2 && value.trim().length <= 240}
      saveLabel={words.save} cancelLabel={words.cancel}
      onSave={value => { void backendCall<[string, null], any>("core_backup_settings", value, null).then(answer).catch(() => setNotice(words.unexpected)); }} />);
  };
  const changeKeep = () => { void backendCall<[null, number], any>("core_backup_settings", null, nextKeep(state?.keep)).then(answer).catch(() => setNotice(words.unexpected)); };
  const backUp = () => {
    const blocked = runBlock(state);
    if (blocked) { setNotice(backupErrorText(blocked, words)); return; }
    setNotice("");
    void backendCall<[], any>("core_backup_run").then(answer).catch(() => setNotice(words.unexpected));
  };
  const restore = (name: string, at: string) => {
    if (!BACKUP_NAME.test(name) || typeof showModal !== "function" || !ConfirmModal) return;
    if (state?.gameRunning) { setNotice(words.gameRunning); return; }
    showModal(<ConfirmModal strTitle={words.restoreTitle} strOKButtonText={words.restore} strCancelButtonText={words.cancel}
      onOK={() => { void backendCall<[string, number], any>("core_backup_restore", name, 1).then(answer).catch(() => setNotice(words.unexpected)); }}>
      {fillBackup(words.restoreBody, { date: formatWhen(at, locale) })}
    </ConfirmModal>);
  };

  const running = isRunning(state);
  const job = jobLine(state, words, locale);
  const header = state ? headerLine(state, words, locale) : "";
  const problem = state?.destination && state.destinationProblem ? backupErrorText(state.destinationProblem, words) : "";
  return <>
    <style>{css3420}</style>
    <PageHeader title={words.title} state={header} kind={state?.backups?.length ? "ok" : "idle"} />
    <KitPage>
      <KitHint>{words.included}</KitHint>
      <KitRow testId="destination" label={words.where} value={state?.destination || words.notSet} onActivate={changeDestination} disabled={running} />
      {problem ? <KitHint tone="attention">{problem}</KitHint> : null}
      <KitRow testId="keep" label={words.keep} value={fillBackup(words.keepValue, { n: state?.keep ?? 5 })} onActivate={changeKeep} disabled={running} />
      <KitRow testId="run" label={words.backUpNow} description={job || undefined} onActivate={backUp} disabled={running || !state?.destination} />
      {notice ? <KitHint tone="attention">{notice}</KitHint> : null}
      {state?.backups?.length ? <TestRestoreRow locale={locale} disabled={running || state?.gameRunning === true} /> : null}
      <KitSection title={words.backups} />
      {state?.backups?.length ? state.backups.map(info =>
        <KitRow key={info.name} testId={"backup-" + info.name} label={formatWhen(info.at, locale)} description={backupLine(info, words, locale)} value={words.restore}
          onActivate={() => restore(info.name, info.at)} disabled={running} />)
        : <KitHint>{words.none}</KitHint>}
    </KitPage>
  </>;
}
