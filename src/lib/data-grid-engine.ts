import {
  DataType,
  ColumnFacet,
  ColumnFilter,
  GridDistribution,
  GridDistributionBin,
  GridSortConfig,
  QueryDataResult,
} from '../types';
import { isNativeMissing, isDirtyWhitespace } from './data-quality';
import { parseNumericValue } from './descriptive-stats';
import { DateParser, bucketStart, createDateParser, formatBucket, nextBucket, parseDate, pickBucket, toIsoDay } from './date-utils';
import { formatCompact } from './format';

export interface QueryDataGridOptions {
  datasetId: string;
  offset?: number;
  limit?: number;
  sort?: GridSortConfig;
  searchQuery?: string;
  filters?: readonly ColumnFilter[];
  columnTypes?: Record<string, DataType>;
  treatWhitespaceAsMissing?: boolean;
  facetColumns?: readonly string[];
  distributionColumn?: string;
}

export interface IndexedRow extends Record<string, unknown> {
  _index?: number; // 1-based original row index
}

/**
 * Memeriksa apakah suatu nilai merupakan missing value
 */
export function isMissingValue(val: unknown, treatWhitespaceAsMissing = true): boolean {
  if (isNativeMissing(val)) return true;
  if (treatWhitespaceAsMissing && isDirtyWhitespace(val)) return true;
  return false;
}

/**
 * Memeriksa apakah suatu baris cocok dengan pencarian kata kunci global (case-insensitive)
 */
export function matchesGlobalSearch(
  row: Record<string, unknown>,
  query: string,
  treatWhitespaceAsMissing = true
): boolean {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return true;

  for (const [key, val] of Object.entries(row)) {
    if (key === '_index') continue;
    if (isMissingValue(val, treatWhitespaceAsMissing)) continue;

    const strVal = String(val).toLowerCase();
    if (strVal.includes(q)) {
      return true;
    }
  }

  return false;
}

/**
 * Memeriksa apakah nilai kolom memenuhi kriteria ColumnFilter
 */
export function matchesColumnFilter(
  val: unknown,
  filter: ColumnFilter,
  columnType: DataType = 'Text',
  treatWhitespaceAsMissing = true,
  parseDateCell: DateParser = parseDate
): boolean {
  const missing = isMissingValue(val, treatWhitespaceAsMissing);

  // Operator pemeriksaan kekosongan
  if (filter.operator === 'isEmpty') {
    return missing;
  }
  if (filter.operator === 'isNotEmpty') {
    return !missing;
  }

  if (filter.operator === 'in') {
    return (filter.values ?? []).includes(missing ? '' : String(val).trim());
  }

  // Jika nilai missing dan operator bukan isEmpty/isNotEmpty, baris tidak lolos filter
  if (missing) {
    return false;
  }

  const filterValTrimmed = filter.value.trim();

  switch (filter.operator) {
    case 'contains': {
      const target = filterValTrimmed.toLowerCase();
      return String(val).toLowerCase().includes(target);
    }

    case 'startsWith': {
      const target = filterValTrimmed.toLowerCase();
      return String(val).toLowerCase().startsWith(target);
    }

    case 'endsWith': {
      const target = filterValTrimmed.toLowerCase();
      return String(val).toLowerCase().endsWith(target);
    }

    case 'equals': {
      if (columnType === 'Numeric') {
        const numVal = parseNumericValue(val);
        const targetNum = parseNumericValue(filterValTrimmed);
        if (numVal !== null && targetNum !== null) {
          return Math.abs(numVal - targetNum) < 1e-9;
        }
      }
      if (columnType === 'Boolean') {
        const strA = String(val).toLowerCase();
        const strB = filterValTrimmed.toLowerCase();
        return strA === strB;
      }
      return String(val).toLowerCase() === filterValTrimmed.toLowerCase();
    }

    case 'gt': {
      const numVal = parseNumericValue(val);
      const targetNum = parseNumericValue(filterValTrimmed);
      if (numVal !== null && targetNum !== null) {
        return numVal > targetNum;
      }
      if (columnType === 'DateTime') {
        const tVal = Date.parse(String(val));
        const tTarget = Date.parse(filterValTrimmed);
        return !Number.isNaN(tVal) && !Number.isNaN(tTarget) && tVal > tTarget;
      }
      return String(val).localeCompare(filterValTrimmed) > 0;
    }

    case 'gte': {
      const numVal = parseNumericValue(val);
      const targetNum = parseNumericValue(filterValTrimmed);
      if (numVal !== null && targetNum !== null) {
        return numVal >= targetNum;
      }
      if (columnType === 'DateTime') {
        const tVal = Date.parse(String(val));
        const tTarget = Date.parse(filterValTrimmed);
        return !Number.isNaN(tVal) && !Number.isNaN(tTarget) && tVal >= tTarget;
      }
      return String(val).localeCompare(filterValTrimmed) >= 0;
    }

    case 'lt': {
      const numVal = parseNumericValue(val);
      const targetNum = parseNumericValue(filterValTrimmed);
      if (numVal !== null && targetNum !== null) {
        return numVal < targetNum;
      }
      if (columnType === 'DateTime') {
        const tVal = Date.parse(String(val));
        const tTarget = Date.parse(filterValTrimmed);
        return !Number.isNaN(tVal) && !Number.isNaN(tTarget) && tVal < tTarget;
      }
      return String(val).localeCompare(filterValTrimmed) < 0;
    }

    case 'lte': {
      const numVal = parseNumericValue(val);
      const targetNum = parseNumericValue(filterValTrimmed);
      if (numVal !== null && targetNum !== null) {
        return numVal <= targetNum;
      }
      if (columnType === 'DateTime') {
        const tVal = Date.parse(String(val));
        const tTarget = Date.parse(filterValTrimmed);
        return !Number.isNaN(tVal) && !Number.isNaN(tTarget) && tVal <= tTarget;
      }
      return String(val).localeCompare(filterValTrimmed) <= 0;
    }

    case 'between': {
      const [min = '', max = ''] = filter.values ?? [];
      if (columnType === 'DateTime') {
        const time = parseDateCell(val);
        if (time === null) return false;
        const day = toIsoDay(time); // ISO days compare correctly as text
        return (min === '' || day >= min) && (max === '' || day <= max);
      }
      const num = parseNumericValue(val);
      if (num === null) return false;
      const lo = min === '' ? null : parseNumericValue(min);
      const hi = max === '' ? null : parseNumericValue(max);
      return (lo === null || num >= lo) && (hi === null || num <= hi);
    }

    default:
      return true;
  }
}

const MAX_FACET_VALUES = 50;
const DISTRIBUTION_BINS = 40;

/**
 * Ringkasan untuk panel filter. Setiap kolom dihitung dengan semua filter KECUALI
 * filter miliknya sendiri, sehingga pilihan lain di kolom itu tetap terlihat.
 */
function summarizeFacet(
  rows: readonly Record<string, unknown>[],
  allRows: readonly Record<string, unknown>[],
  columnId: string,
  type: DataType,
  treatWhitespaceAsMissing: boolean
): ColumnFacet {
  const counts = new Map<string, number>();
  // Every value of the column is listed, so an option that drops to 0 does not vanish.
  for (const row of allRows) {
    const val = row[columnId];
    if (!isMissingValue(val, treatWhitespaceAsMissing)) counts.set(String(val).trim(), 0);
  }
  let missing = 0;
  for (const row of rows) {
    const val = row[columnId];
    if (isMissingValue(val, treatWhitespaceAsMissing)) {
      missing++;
      continue;
    }
    const key = String(val).trim();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let min: number | undefined;
  let max: number | undefined;
  if (type === 'Numeric') {
    for (const key of counts.keys()) {
      const n = parseNumericValue(key);
      if (n === null) continue;
      if (min === undefined || n < min) min = n;
      if (max === undefined || n > max) max = n;
    }
  }

  const values =
    type === 'Numeric' || type === 'DateTime'
      ? []
      : Array.from(counts, ([value, count]) => ({ value, count }))
          .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
          .slice(0, MAX_FACET_VALUES);

  return { columnId, values, uniqueCount: counts.size, missing, min, max };
}

function buildDistribution(
  rows: readonly Record<string, unknown>[],
  allRows: readonly Record<string, unknown>[],
  columnId: string,
  type: DataType,
  parseDateCell: DateParser
): GridDistribution | undefined {
  const isTime = type === 'DateTime';
  const read = (row: Record<string, unknown>) =>
    isTime ? parseDateCell(row[columnId]) : isMissingValue(row[columnId]) ? null : parseNumericValue(row[columnId]);

  // The axis spans the whole dataset, so bars stay put while filters change.
  let min = Infinity;
  let max = -Infinity;
  for (const row of allRows) {
    const v = read(row);
    if (v === null) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === Infinity || min === max) return undefined;

  if (isTime) {
    const bucket = pickBucket(min, max);
    const counts = new Map<number, number>();
    for (const row of rows) {
      const v = read(row);
      if (v === null) continue;
      const key = bucketStart(v, bucket);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const bins: GridDistributionBin[] = [];
    const last = bucketStart(max, bucket);
    for (let s = bucketStart(min, bucket); s <= last; s = nextBucket(s, bucket)) {
      bins.push({
        from: toIsoDay(s),
        to: toIsoDay(nextBucket(s, bucket) - 1),
        label: formatBucket(s, bucket),
        count: counts.get(s) ?? 0,
      });
    }
    return { columnId, kind: 'time', bins };
  }

  // Whole numbers get whole-number bins, otherwise a 1..10 column would draw as a comb.
  const integers = allRows.every((row) => {
    const v = read(row);
    return v === null || Number.isInteger(v);
  });
  const width = integers ? Math.max(1, Math.ceil((max - min + 1) / DISTRIBUTION_BINS)) : (max - min) / DISTRIBUTION_BINS;
  const binCount = integers ? Math.ceil((max - min + 1) / width) : DISTRIBUTION_BINS;
  const counts = new Array<number>(binCount).fill(0);
  for (const row of rows) {
    const v = read(row);
    if (v !== null) counts[Math.min(binCount - 1, Math.floor((v - min) / width))]++;
  }
  return {
    columnId,
    kind: 'number',
    bins: counts.map((count, i) => {
      const from = min + i * width;
      const to = integers ? from + width - 1 : i === binCount - 1 ? max : from + width;
      const label = from === to ? formatCompact(from) : `${formatCompact(from)} – ${formatCompact(to)}`;
      return { from: String(from), to: String(to), label, count };
    }),
  };
}

/**
 * Membandingkan dua baris untuk pengurutan multi-tipe (Numeric, Text, Boolean, DateTime)
 * dengan perlakuan missing value konsisten (nulls last) dan tie-breaker stabil.
 */
export function compareRows(
  rowA: IndexedRow,
  rowB: IndexedRow,
  sortConfig: GridSortConfig,
  columnTypes: Record<string, DataType> = {},
  treatWhitespaceAsMissing = true
): number {
  const colId = sortConfig.columnId;
  const dir = sortConfig.direction === 'asc' ? 1 : -1;
  const colType = columnTypes[colId] || 'Text';

  const valA = rowA[colId];
  const valB = rowB[colId];

  const isMissingA = isMissingValue(valA, treatWhitespaceAsMissing);
  const isMissingB = isMissingValue(valB, treatWhitespaceAsMissing);

  // Penanganan Missing Values: selalu di paling bawah (nulls last)
  if (isMissingA && isMissingB) {
    return (rowA._index ?? 0) - (rowB._index ?? 0);
  }
  if (isMissingA) return 1;
  if (isMissingB) return -1;

  let diff = 0;

  if (colType === 'Numeric') {
    const numA = parseNumericValue(valA);
    const numB = parseNumericValue(valB);

    if (numA !== null && numB !== null) {
      diff = numA - numB;
    } else if (numA !== null) {
      diff = -1;
    } else if (numB !== null) {
      diff = 1;
    } else {
      diff = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
    }
  } else if (colType === 'Boolean') {
    const bA = typeof valA === 'boolean' ? valA : String(valA).toLowerCase() === 'true' || valA === 1 || valA === '1';
    const bB = typeof valB === 'boolean' ? valB : String(valB).toLowerCase() === 'true' || valB === 1 || valB === '1';
    // false (0) sebelum true (1) dalam urutan ascending
    diff = bA === bB ? 0 : bA ? 1 : -1;
  } else if (colType === 'DateTime') {
    const tA = Date.parse(String(valA));
    const tB = Date.parse(String(valB));
    if (!Number.isNaN(tA) && !Number.isNaN(tB)) {
      diff = tA - tB;
    } else {
      diff = String(valA).localeCompare(String(valB));
    }
  } else {
    // Text / Categorical (Leksikografis standar)
    diff = String(valA).localeCompare(String(valB), undefined, { sensitivity: 'base' });
  }

  if (diff !== 0) {
    return diff * dir;
  }

  // Stable sort tie-breaker menggunakan indeks asli
  return (rowA._index ?? 0) - (rowB._index ?? 0);
}

/**
 * Menjalankan pipeline query data: Filter -> Search -> Sort -> Slicing Window
 */
export function queryDataGrid(
  rawData: readonly Record<string, unknown>[],
  options: QueryDataGridOptions
): QueryDataResult {
  const {
    datasetId,
    offset = 0,
    limit = 50,
    sort,
    searchQuery = '',
    filters = [],
    columnTypes = {},
    treatWhitespaceAsMissing = true,
    facetColumns,
    distributionColumn,
  } = options;

  // Date order (d/m/y or m/d/y) is a property of the column, so it is detected once per query.
  const dateParsers = new Map<string, DateParser>();
  const dateParserFor = (columnId: string): DateParser => {
    let parser = dateParsers.get(columnId);
    if (!parser) {
      parser = createDateParser(rawData.map((row) => row[columnId]));
      dateParsers.set(columnId, parser);
    }
    return parser;
  };
  const passes = (row: Record<string, unknown>, filter: ColumnFilter): boolean => {
    const type = columnTypes[filter.columnId] || 'Text';
    return matchesColumnFilter(
      row[filter.columnId],
      filter,
      type,
      treatWhitespaceAsMissing,
      type === 'DateTime' && filter.operator === 'between' ? dateParserFor(filter.columnId) : undefined
    );
  };

  let summary: Pick<QueryDataResult, 'facets' | 'distribution'> = {};
  if (facetColumns || distributionColumn) {
    const searched =
      searchQuery.trim() === ''
        ? rawData
        : rawData.filter((row) => matchesGlobalSearch(row, searchQuery, treatWhitespaceAsMissing));
    const rowsWithout = (columnId: string) => {
      const others = filters.filter((f) => f.columnId !== columnId);
      return others.length === 0 ? searched : searched.filter((row) => others.every((f) => passes(row, f)));
    };
    summary = {
      facets: facetColumns?.map((id) =>
        summarizeFacet(rowsWithout(id), rawData, id, columnTypes[id] || 'Text', treatWhitespaceAsMissing)
      ),
      distribution: distributionColumn
        ? buildDistribution(
            rowsWithout(distributionColumn),
            rawData,
            distributionColumn,
            columnTypes[distributionColumn] || 'Text',
            dateParserFor(distributionColumn)
          )
        : undefined,
    };
  }

  const totalRows = rawData.length;
  const hasSearch = searchQuery.trim().length > 0;
  const hasFilters = filters.length > 0;
  const hasSort = Boolean(sort && sort.columnId && (sort.direction === 'asc' || sort.direction === 'desc'));

  // Jika tidak ada filter, search, maupun sort, gunakan jalur cepat
  if (!hasSearch && !hasFilters && !hasSort) {
    const boundedOffset = Math.max(0, Math.min(offset, totalRows));
    const sliceEnd = Math.min(boundedOffset + limit, totalRows);

    const rows: IndexedRow[] = [];
    for (let i = boundedOffset; i < sliceEnd; i++) {
      rows.push({
        ...rawData[i],
        _index: i + 1,
      });
    }

    return {
      datasetId,
      rows,
      totalRows,
      matchedRows: totalRows,
      offset: boundedOffset,
      limit,
      ...summary,
    };
  }

  // 1. Filter & Search
  const filtered: IndexedRow[] = [];

  for (let i = 0; i < totalRows; i++) {
    const row = rawData[i];

    // Global Search
    if (hasSearch && !matchesGlobalSearch(row, searchQuery, treatWhitespaceAsMissing)) {
      continue;
    }

    // Column Filters (AND logic)
    if (hasFilters) {
      if (!filters.every((filter) => passes(row, filter))) continue;
    }

    filtered.push({
      ...row,
      _index: i + 1,
    });
  }

  const matchedRows = filtered.length;

  // 2. Sort jika aktif
  if (hasSort && sort) {
    filtered.sort((a, b) => compareRows(a, b, sort, columnTypes, treatWhitespaceAsMissing));
  }

  // 3. Slice Window
  const boundedOffset = Math.max(0, Math.min(offset, matchedRows));
  const sliceEnd = Math.min(boundedOffset + limit, matchedRows);
  const rows = filtered.slice(boundedOffset, sliceEnd);

  return {
    datasetId,
    rows,
    totalRows,
    matchedRows,
    offset: boundedOffset,
    limit,
    ...summary,
  };
}
