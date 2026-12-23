/** Indonesian number formatting shared by tables, charts and cards. */
const cache = new Map<string, Intl.NumberFormat>();

function formatter(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('id-ID', options);
    cache.set(key, f);
  }
  return f;
}

/** 178963750 -> 178.963.750 ; 5.84333 -> 5,84 (at most `maxDecimals`). */
export function formatNumber(value: number, maxDecimals = 2): string {
  return formatter(`n${maxDecimals}`, { maximumFractionDigits: maxDecimals }).format(value);
}

/** Whole numbers stay whole, everything else gets exactly four decimals so a column lines up. */
export function formatStatistic(value: number): string {
  return Number.isInteger(value)
    ? formatNumber(value, 0)
    : formatter('s4', { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(value);
}

/** Short form for axis ticks: 340000 -> 340 rb ; 178963750 -> 179 jt. */
export function formatCompact(value: number): string {
  if (Math.abs(value) < 10000) return formatNumber(value, 2);
  return formatter('c', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatPercent(value: number, maxDecimals = 1): string {
  return `${formatNumber(value, maxDecimals)}%`;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${formatNumber(bytes / Math.pow(1024, i), decimals)} ${sizes[i]}`;
}

/** Years must never be printed as "2.024". */
export function isYearLikeName(name: string): boolean {
  return /(^|[^a-z])(tahun|year|yr|thn)([^a-z]|$)/i.test(name.replace(/([a-z])([A-Z])/g, '$1 $2'));
}
