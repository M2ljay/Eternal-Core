import { DFL, SP_REACT as React, toaster } from "./decky";
import { CORE, coreFocus } from "./corePalette";

// Core 3.5.1 (Mark V, docs/eternal/PLUGIN-KIT.md): Eternal's plugin kit, first part. One set of Option B pieces that
// Core's own pages and the companion plugins draw with, so a row, a focus plate, a toggle or a toast looks the same
// everywhere: rows straight on the starfield (no gunmetal boxes), the #4B545D plate with a 3 px crimson #E0314A bar in
// its own gutter on focus, a crimson switch (never Steam's blue), Core's toaster for toasts. The stylesheet uses no
// relational or attribute-substring selector. eternalKitBridge.ts hands a frozen, versioned copy to other plugins
// (window.__eternalKit); Core's Backup page (CoreBackupPage.tsx) is drawn with it.
const { Focusable, DialogButton } = DFL as any;

export const KIT_VERSION = 1;
export const KIT_FOCUS_PLATE = "#4B545D";

export const kitCss = `
.eternal-kit{display:flex;flex-direction:column;gap:2px;min-width:0}
.eternal-kit-section{margin:16px 0 6px;padding:0 16px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${CORE.hint}}
.eternal-kit-hint{margin:2px 16px 8px;font-size:13px;line-height:1.45;color:${CORE.hint};white-space:normal}
.eternal-kit-status{margin:6px 16px;font-size:14px;line-height:1.4;color:${CORE.platinum}}
.eternal-kit-status[data-kit-tone="attention"]{color:${CORE.crimsonText}}
.eternal-kit .DialogButton.eternal-kit-row,.DialogButton.eternal-kit-row{width:100%!important;min-width:0!important;min-height:56px!important;padding:8px 16px!important;display:flex!important;align-items:center;gap:14px;
  text-align:left;background:transparent!important;background-image:none!important;color:${CORE.platinum}!important;box-shadow:none!important;border-radius:4px!important;font-size:16px!important;font-weight:500}
.DialogButton.eternal-kit-row:is(.gpfocus,:focus-visible),.eternal-kit-plate:is(.gpfocus,:focus-visible){${coreFocus("row", { important: true })}}
.DialogButton.eternal-kit-row[disabled],.DialogButton.eternal-kit-row[aria-disabled="true"]{opacity:.5}
.eternal-kit-row-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.eternal-kit-row-label{color:${CORE.white};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eternal-kit-row-desc{font-size:13px;line-height:1.4;color:${CORE.hint};white-space:normal}
.eternal-kit-row-value{flex:none;max-width:45%;font-size:14px;color:${CORE.platinum};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eternal-kit-switch{flex:none;position:relative;width:44px;height:24px;border-radius:12px;background:${KIT_FOCUS_PLATE};transition:background-color 160ms ease}
.eternal-kit-switch::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:${CORE.white};transition:transform 160ms ease}
.eternal-kit-switch[data-kit-on="true"]{background:${CORE.crimson}}
.eternal-kit-switch[data-kit-on="true"]::after{transform:translateX(20px)}
.eternal-kit-plate{display:block;padding:8px 16px;border-radius:4px;background:transparent}
@media (prefers-reduced-motion: reduce){.eternal-kit-switch,.eternal-kit-switch::after{transition:none}}
`;

// Plain text only: a value that is not a string or a finite number shows nothing (never "[object Object]").
export function kitText(value: unknown, max = 240): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return "";
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return text.length > max ? text.slice(0, max - 1) + "…" : text;
}

// A handler a companion passed in, called so that whatever it throws stays with it.
export function kitCall(handler: unknown, ...args: unknown[]): void {
  if (typeof handler !== "function") return;
  try {
    const result = handler(...args);
    if (result && typeof (result as any).catch === "function") (result as Promise<unknown>).catch(() => {});
  } catch { /* A companion's handler failing never breaks the page it is drawn on. */ }
}

export type KitRowProps = { label: unknown; description?: unknown; value?: unknown; disabled?: boolean; onActivate?: () => void; testId?: string };

// A wide row: label (and an optional line under it), an optional value on the right; pressing it runs onActivate.
export function KitRow({ label, description, value, disabled, onActivate, testId }: KitRowProps) {
  const desc = kitText(description, 400), right = kitText(value, 120);
  return <DialogButton className="eternal-kit-row" disabled={disabled === true} aria-disabled={disabled === true} data-eternal-kit="row" data-kit-id={testId}
    onClick={() => { if (disabled !== true) kitCall(onActivate); }}>
    <span className="eternal-kit-row-text"><span className="eternal-kit-row-label">{kitText(label, 120)}</span>{desc ? <span className="eternal-kit-row-desc">{desc}</span> : null}</span>
    {right ? <span className="eternal-kit-row-value">{right}</span> : null}
  </DialogButton>;
}

export type KitToggleProps = { label: unknown; description?: unknown; checked: boolean; disabled?: boolean; onChange?: (checked: boolean) => void; testId?: string };

// A row with Core's switch: crimson when on, the focus-plate grey when off.
export function KitToggle({ label, description, checked, disabled, onChange, testId }: KitToggleProps) {
  const on = checked === true, desc = kitText(description, 400);
  return <DialogButton className="eternal-kit-row" role="switch" aria-checked={on} disabled={disabled === true} aria-disabled={disabled === true} data-eternal-kit="toggle" data-kit-id={testId}
    onClick={() => { if (disabled !== true) kitCall(onChange, !on); }}>
    <span className="eternal-kit-row-text"><span className="eternal-kit-row-label">{kitText(label, 120)}</span>{desc ? <span className="eternal-kit-row-desc">{desc}</span> : null}</span>
    <span className="eternal-kit-switch" data-kit-on={on ? "true" : "false"} aria-hidden="true" />
  </DialogButton>;
}

// A focusable plate around custom content: transparent at rest, the focus plate and crimson bar when focused.
export function KitPlate({ children, onActivate, testId }: { children?: any; onActivate?: () => void; testId?: string }) {
  return <Focusable className="eternal-kit-plate" data-eternal-kit="plate" data-kit-id={testId} onActivate={() => kitCall(onActivate)}>{children}</Focusable>;
}

export function KitSection({ title }: { title: unknown }) {
  const text = kitText(title, 80);
  return text ? <div className="eternal-kit-section" role="heading" aria-level={3} data-eternal-kit="section">{text}</div> : null;
}

export function KitHint({ children, tone }: { children?: unknown; tone?: "attention" }) {
  const text = kitText(children, 600);
  return text ? <div className={tone ? "eternal-kit-status" : "eternal-kit-hint"} data-kit-tone={tone} role={tone ? "status" : undefined}>{text}</div> : null;
}

// The kit's stylesheet and its children in one column.
export function KitPage({ children }: { children?: any }) {
  return <Focusable className="eternal-kit" flow-children="column" data-eternal-kit="page"><style>{kitCss}</style>{children}</Focusable>;
}

export type KitToast = { title?: unknown; body: unknown; kind?: "core" | "info" | "attention"; durationMs?: number };
export const TOAST_MIN_MS = 2000, TOAST_MAX_MS = 12000;

// A toast through Core's toaster (Core's mark, Core's position and filter). Plain text, a bounded duration; the title
// always starts with Core's name so it carries Core's mark. Returns whether it was handed over.
export function kitToast(options: KitToast, sender?: string): boolean {
  try {
    const body = kitText(options?.body, 200);
    if (!body) return false;
    const own = kitText(options?.title, 60);
    const from = kitText(sender, 40);
    const title = ["Core", from && from !== "Core" ? from : "", own && own !== from ? own : ""].filter(Boolean).join(" · ");
    const duration = Math.round(Math.min(TOAST_MAX_MS, Math.max(TOAST_MIN_MS, Number(options?.durationMs) || 5000)));
    (toaster as any)?.toast?.({ title, body, duration, critical: options?.kind === "attention" });
    return true;
  } catch { return false; }
}
