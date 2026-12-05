/**
 * Calendar day to store on `expenses.date` (`timestamptz`).
 *
 * Date-only expense paths (event costs, the expenses workbook) persist
 * `YYYY-MM-DD`. Postgres casts that string to midnight in the database
 * session timezone, which is UTC on Supabase, so 1 Dec stays 1 Dec.
 *
 * `new Date(`${ymd}T00:00:00`).toISOString()` is local midnight. In IST
 * (UTC+5:30) that instant is the previous UTC date, and both
 * `(expenses.date::date)` and a `slice(0, 10)` of the stored timestamp
 * then show the day before.
 *
 * The regular expenses form sends a full ISO timestamp instead, because
 * its input is `datetime-local` and includes a time of day.
 */
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function expenseCalendarDate(input: string): string | null {
  const raw = input.trim();
  const match = CALENDAR_DATE.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}
