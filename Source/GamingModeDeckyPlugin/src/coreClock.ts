// Eternal Core 3.4.8 (queue 17, design spec §5): one clock and date format everywhere. Steam's top bar shows the time;
// Core adds the date after a middle dot, and the Core Dashboard's header writes the same line:
//
//   en-US: "1:20 AM · Sat, Dec 5"        de-DE: "01:20 · Sa., 5. Dez."        ja-JP: "1:20 · 12月5日(土)"
//
// The date is the locale's own short weekday, short month and day (Intl), so every language gets its natural order and
// punctuation; weekday and month start with a capital as the top bar always wrote them. main.py's top-bar date script
// carries the same options (`{weekday:'short', month:'short', day:'numeric'}`). Self-contained: tests load it alone.

export const CORE_DATE_OPTIONS: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
export const CORE_CLOCK_SEPARATOR = " · ";

function capitalise(value: string, tag: string): string {
  return value ? value.charAt(0).toLocaleUpperCase(tag) + value.slice(1) : value;
}

// "Sat, Dec 5" in en-US.
export function coreDateText(tag: string, date: Date): string {
  try {
    return new Intl.DateTimeFormat(tag, CORE_DATE_OPTIONS).formatToParts(date)
      .map(part => part.type === "weekday" || part.type === "month" ? capitalise(part.value, tag) : part.value).join("");
  } catch { return date.toDateString(); }
}

// "1:20 AM" in en-US (no leading zero, as Steam's top bar); 24-hour locales keep their own form.
export function coreTimeText(tag: string, date: Date, hour12?: boolean): string {
  try {
    return new Intl.DateTimeFormat(tag, { hour: "numeric", minute: "2-digit", ...(hour12 === undefined ? {} : { hour12 }) }).format(date);
  } catch { return date.toTimeString().slice(0, 5); }
}

// "1:20 AM · Sat, Dec 5".
export function coreClockLine(tag: string, date: Date, hour12?: boolean): string {
  return coreTimeText(tag, date, hour12) + CORE_CLOCK_SEPARATOR + coreDateText(tag, date);
}
