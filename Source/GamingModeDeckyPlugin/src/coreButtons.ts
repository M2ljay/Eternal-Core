// Eternal Core 3.4.6: small helpers for Core's buttons on its own pages. Pure: tests/core346ui.test.mjs.

// 3.4.6 (queue 19: during an install focus could not move back up to the Core card, Install all or Check again): a
// button that cannot act now stays focusable (Steam's focus skips a disabled one, so a page whose buttons were all
// disabled had nowhere to go): it is dimmed, says so to assistive tech, and a press does nothing.
export function inertButtonProps(inert: boolean, onClick: () => void, className = ""): { className?: string; "aria-disabled"?: boolean; onClick: () => void } {
  const classes = [className, inert ? "core-inert" : ""].filter(Boolean).join(" ");
  return { ...(classes ? { className: classes } : {}), ...(inert ? { "aria-disabled": true } : {}), onClick: inert ? () => {} : onClick };
}
