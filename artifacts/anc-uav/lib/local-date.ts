/**
 * Local calendar date helpers (YYYY-MM-DD) using the device's local timezone.
 *
 * Avoids `new Date().toISOString().slice(0, 10)`, which uses UTC and returns
 * yesterday's date before 11:00 AEDT / 10:00 AEST in Sydney.
 * Keep ISO timestamps (`toISOString()`) for machine timestamps (`createdAt`, `updatedAt`, etc.).
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a Date as YYYY-MM-DD in the device's local timezone (or an optional IANA timeZone). */
export function getLocalDateIso(date: Date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fall back to local Date getters if Intl timeZone is unavailable
    }
  }
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

/** Local YYYY-MM-DD shifted by `daysOffset` calendar days (e.g. -1 for yesterday). */
export function getLocalDateOffsetIso(daysOffset: number, date: Date = new Date(), timeZone?: string): string {
  const shifted = new Date(date.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return getLocalDateIso(shifted, timeZone);
}
