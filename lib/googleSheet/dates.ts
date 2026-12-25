const DATE_ONLY = /^(\d{4}-\d{2}-\d{2})$/;
/** Date columns stored as midnight UTC must stay on that calendar day. */
const MIDNIGHT_UTC = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?(?:Z|\+00:?00)?$/;

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? '';
}

function istParts(date: Date): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
}

/** Calendar date in India. Date-only and midnight-UTC values are kept as written. */
export function toIstYmd(value: unknown): string {
  if (value == null || value === '') return '';
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return '';
    const parts = istParts(value);
    return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`;
  }
  const s = String(value).trim();
  const dateOnly = DATE_ONLY.exec(s);
  if (dateOnly) return dateOnly[1];
  const midnight = MIDNIGHT_UTC.exec(s);
  if (midnight) return midnight[1];
  const parsed = new Date(s);
  if (!Number.isFinite(parsed.getTime())) return '';
  const parts = istParts(parsed);
  return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`;
}

/** `YYYY-MM-DD HH:mm:ss IST` */
export function formatIstTimestamp(date: Date): string {
  const parts = istParts(date);
  const hour = part(parts, 'hour') === '24' ? '00' : part(parts, 'hour');
  return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')} ${hour}:${part(parts, 'minute')}:${part(parts, 'second')} IST`;
}
