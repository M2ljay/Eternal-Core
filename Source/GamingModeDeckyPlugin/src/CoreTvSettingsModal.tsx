import { DFL, SP_REACT as React } from "./decky";

// Eternal Core 3.4.5: one value typed with Steam's on-screen keyboard (a TextField opens it when focused with the
// controller), checked as it is typed, saved with A on Save. Used for the home server's address (Health) and the Home
// Assistant bridge's settings. A password field never shows what is typed and never starts with the saved value.
const { ConfirmModal, TextField } = DFL as any;

export function TextEntryModal({ title, hint, initial, password = false, valid, saveLabel, cancelLabel, badLabel, onSave, closeModal }: {
  title: string; hint?: string; initial: string; password?: boolean; valid: (value: string) => boolean; saveLabel: string; cancelLabel: string; badLabel?: string;
  onSave: (value: string) => void; closeModal?: () => void;
}) {
  const [value, setValue] = React.useState(initial);
  const ok = valid(value);
  return (
    <ConfirmModal strTitle={title} strOKButtonText={saveLabel} strCancelButtonText={cancelLabel} bOKDisabled={!ok} closeModal={closeModal}
      onOK={() => { if (ok) onSave(password ? value : value.trim()); }} onCancel={closeModal}>
      {hint ? <div style={{ marginBottom: 8 }}>{hint}</div> : null}
      <TextField value={value} bIsPassword={password} onChange={(event: any) => setValue(String(event?.target?.value ?? "").slice(0, 256))} />
      {!ok && badLabel ? <div role="status" style={{ marginTop: 6 }}>{badLabel}</div> : null}
    </ConfirmModal>
  );
}
