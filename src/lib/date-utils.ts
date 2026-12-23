/**
 * Date parsing and calendar buckets. Everything is computed in UTC so a value
 * such as "2024-03-01" lands in the same bucket in every time zone.
 */
export type DateParser = (value: unknown) => number | null;

const YMD = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/;
const NUMERIC_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/;

function toUtc(y: number, m: number, d: number, time: (string | undefined)[]): number | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, m - 1, d, Number(time[0] ?? 0), Number(time[1] ?? 0), Number(time[2] ?? 0));
  return new Date(ms).getUTCDate() === d ? ms : null; // rejects 31/02
}

export function parseDate(value: unknown, monthFirst = false): number | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  const text = String(value).trim();
  if (text === '') return null;

  const ymd = YMD.exec(text);
  if (ymd) return toUtc(+ymd[1], +ymd[2], +ymd[3], ymd.slice(4));

  const nd = NUMERIC_DATE.exec(text);
  if (nd) {
    const [a, b] = [+nd[1], +nd[2]];
    return monthFirst ? toUtc(+nd[3], a, b, nd.slice(4)) : toUtc(+nd[3], b, a, nd.slice(4));
  }

  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * "03/04/2024" is ambiguous on its own, so the order is decided per column:
 * one value like "03/25/2024" proves the column is month-first. Without proof
 * the Indonesian day-first order is assumed.
 */
export function createDateParser(values: Iterable<unknown>): DateParser {
  let monthFirst = false;
  for (const value of values) {
    const m = NUMERIC_DATE.exec(String(value ?? '').trim());
    if (!m) continue;
    if (+m[1] > 12) break;
    if (+m[2] > 12) {
      monthFirst = true;
      break;
    }
  }
  return (value) => parseDate(value, monthFirst);
}

export type TimeBucket = 'day' | 'week' | 'month' | 'quarter' | 'year';

const DAY = 86400000;

export function toIsoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** First instant of the bucket that contains `ms`. Weeks start on Monday. */
export function bucketStart(ms: number, bucket: TimeBucket): number {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (bucket) {
    case 'day':
      return Date.UTC(y, m, d.getUTCDate());
    case 'week':
      return Date.UTC(y, m, d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    case 'month':
      return Date.UTC(y, m, 1);
    case 'quarter':
      return Date.UTC(y, m - (m % 3), 1);
    case 'year':
      return Date.UTC(y, 0, 1);
  }
}

export function nextBucket(start: number, bucket: TimeBucket): number {
  const d = new Date(start);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  switch (bucket) {
    case 'day':
      return start + DAY;
    case 'week':
      return start + 7 * DAY;
    case 'month':
      return Date.UTC(y, m + 1, 1);
    case 'quarter':
      return Date.UTC(y, m + 3, 1);
    case 'year':
      return Date.UTC(y + 1, 0, 1);
  }
}

/** Picks the finest bucket that still reads as a line rather than as noise. */
export function pickBucket(min: number, max: number, maxBuckets = 60): TimeBucket {
  const days = (max - min) / DAY;
  if (days <= Math.min(45, maxBuckets)) return 'day';
  if (days / 7 <= Math.min(30, maxBuckets)) return 'week';
  if (days / 30.4 <= maxBuckets) return 'month';
  if (days / 91.3 <= maxBuckets) return 'quarter';
  return 'year';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatBucket(start: number, bucket: TimeBucket): string {
  const d = new Date(start);
  const y = d.getUTCFullYear();
  const month = MONTHS[d.getUTCMonth()];
  switch (bucket) {
    case 'day':
    case 'week':
      return `${d.getUTCDate()} ${month} ${y}`;
    case 'month':
      return `${month} ${y}`;
    case 'quarter':
      return `K${Math.floor(d.getUTCMonth() / 3) + 1} ${y}`;
    case 'year':
      return String(y);
  }
}

export const BUCKET_LABELS: Record<TimeBucket, string> = {
  day: 'hari',
  week: 'minggu',
  month: 'bulan',
  quarter: 'kuartal',
  year: 'tahun',
};
