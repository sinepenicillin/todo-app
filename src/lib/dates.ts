/** Formats a Date as YYYY-MM-DD using the local calendar (no time, no timezone shift). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses YYYY-MM-DD into a local Date at midnight. */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Returns the Monday of the week containing the given date (weeks start on Monday). */
export function mondayOf(iso: string): string {
  const date = parseIsoDate(iso);
  const offset = (date.getDay() + 6) % 7; // Mon=0 ... Sun=6
  date.setDate(date.getDate() - offset);
  return toIsoDate(date);
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}
