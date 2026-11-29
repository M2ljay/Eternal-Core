// Eternal Core: the Club tab's time maths. Pure (no imports) so tests/club.test.mjs loads it alone.
// The club's picks end at midnight UTC; the feed gives epoch seconds.

export type TimeLeft = { state: "unknown" } | { state: "ended" } | { state: "last"; hours: number } | { state: "days"; days: number };

const DAY = 86_400_000;

// Whole days left, as the club site leads with them ("1 day 16 hours left" is 1 day). Under a day is the last day.
export function timeLeft(endsAtSeconds: number | null | undefined, nowMs: number): TimeLeft {
  if (typeof endsAtSeconds !== "number" || !Number.isFinite(endsAtSeconds) || endsAtSeconds <= 0) return { state: "unknown" };
  const remaining = endsAtSeconds * 1000 - nowMs;
  if (remaining <= 0) return { state: "ended" };
  if (remaining < DAY) return { state: "last", hours: Math.max(1, Math.ceil(remaining / 3_600_000)) };
  return { state: "days", days: Math.floor(remaining / DAY) };
}

export type Ago = { value: number; unit: "minute" | "hour" | "day" };

// "Updated X ago": a negative count for Intl.RelativeTimeFormat. Null when there is no timestamp.
export function updatedAgo(updatedSeconds: number | null | undefined, nowMs: number): Ago | null {
  if (typeof updatedSeconds !== "number" || !Number.isFinite(updatedSeconds) || updatedSeconds <= 0) return null;
  const minutes = Math.max(0, Math.round((nowMs - updatedSeconds * 1000) / 60_000));
  if (minutes < 60) return { value: -minutes, unit: "minute" };
  const hours = Math.round(minutes / 60);
  if (hours < 48) return { value: -hours, unit: "hour" };
  return { value: -Math.round(hours / 24), unit: "day" };
}

export function formatAgo(locale: string, ago: Ago): string {
  try { return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(ago.value, ago.unit); }
  catch { return `${-ago.value} ${ago.unit}${ago.value === -1 ? "" : "s"} ago`; }
}

// 3.3.15 (Home review P6, board HomeClubV2): the top bar's form, "11/30 · 7:00 PM" (numeric month and day, then the
// time without a leading zero), in the user's language; was "Nov 30, 07:00 PM".
export function formatClubDate(locale: string, seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "";
  const when = new Date(seconds * 1000);
  try {
    const day = new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric" }).format(when);
    const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(when);
    return `${day} \u00B7 ${time}`;
  } catch { return when.toUTCString(); }
}

// 3.3.15 (P6): a nomination group's name without its period said twice. The feed's label is "<event> · <period>" and
// its period the same "<month> <year>" ("Game of the Month · December 2026", "December 2026"), which the tab drew as
// "December 2026 Game of the Month · December 2026". Now "December Game of the Month": the period's month (its year
// dropped when it is a month and a year) before the event; a label without the period is kept as it is.
export function nominationTitle(group: { label?: string; period?: string }): string {
  const label = String(group.label ?? "").trim(), period = String(group.period ?? "").trim();
  if (!period) return label;
  const escaped = period.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const event = label.replace(new RegExp(`\\s*[\u00B7\\-|,:]?\\s*${escaped}\\s*[\u00B7\\-|,:]?\\s*`, "g"), " ").replace(/\s+/g, " ").trim();
  const month = /^(\S+)\s+\d{4}$/.exec(period)?.[1] ?? period;
  if (!event) return period;
  return event.toLowerCase().includes(month.toLowerCase()) ? event : `${month} ${event}`;
}
