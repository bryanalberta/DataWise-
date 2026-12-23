import type { ColumnSchema } from '@/types';

/**
 * Sensible default columns for charts. A bar per transaction ID or the average
 * of a phone number tells nobody anything, so identifiers are never picked.
 */
type Row = Record<string, unknown>;

const METRIC_NAME = /total|jumlah|amount|revenue|sales|penjualan|pendapatan|omzet|omset|harga|price|nilai|profit|laba|fare|biaya|cost/i;
const ID_NAME = /(^|[^a-z])(id|no|nomor|kode|code|index)([^a-z]|$)/i;

const isId = (c: ColumnSchema) => Boolean(c.profile?.isIdentifier) || ID_NAME.test(c.name);

export function pickDate(columns: readonly ColumnSchema[]): ColumnSchema | undefined {
  return columns.find((c) => c.type === 'DateTime');
}

export function pickMetric(columns: readonly ColumnSchema[]): ColumnSchema | undefined {
  const numeric = columns.filter((c) => c.type === 'Numeric' && !isId(c));
  return (
    numeric.find((c) => /total|revenue|pendapatan|omzet|omset|penjualan/i.test(c.name)) ??
    numeric.find((c) => METRIC_NAME.test(c.name)) ??
    numeric[0] ??
    columns.find((c) => c.type === 'Numeric')
  );
}

/** The categorical column with the fewest distinct values (more than one) in the preview rows. */
export function pickCategory(columns: readonly ColumnSchema[], preview: readonly Row[]): ColumnSchema | undefined {
  const candidates = columns.filter((c) => c.type === 'Text' || c.type === 'Categorical' || c.type === 'Boolean');
  let best: { col: ColumnSchema; score: number } | undefined;
  for (const col of candidates) {
    if (isId(col)) continue;
    const values = new Set<string>();
    for (const row of preview) {
      const v = row[col.id] ?? row[col.name];
      if (v !== null && v !== undefined && String(v).trim() !== '') values.add(String(v).trim());
    }
    const unique = values.size;
    if (unique < 2) continue;
    if (preview.length > 10 && unique / preview.length > 0.9) continue;
    // Three to twelve bars read best; a two-way split is the runner-up.
    const score = unique >= 3 && unique <= 12 ? unique : 100 + unique;
    if (!best || score < best.score) best = { col, score };
  }
  return best?.col ?? candidates.find((c) => !isId(c)) ?? candidates[0];
}
