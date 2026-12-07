/**
 * Sales entered with only a date are stored as midnight UTC (the `date` value
 * cast to timestamptz in a UTC session). In IST that instant is 5:30 am.
 * Show the calendar date alone in that case. A timestamp with a real time of
 * day still includes the time.
 */
export function isMidnightUtc(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  );
}

export function formatSaleWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  if (isMidnightUtc(iso)) {
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(d);
  }
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}
