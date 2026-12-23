'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  SlidersHorizontal,
  Table2,
  X,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { DistributionStrip } from '@/components/grid/DistributionStrip';
import { FilterRail } from '@/components/grid/FilterRail';
import { Skeleton } from '@/components/ui/skeleton';
import { pickDate, pickMetric } from '@/lib/column-picks';
import { parseNumericValue } from '@/lib/descriptive-stats';
import { formatNumber, isYearLikeName } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import {
  ColumnFacet,
  ColumnFilter,
  ColumnSchema,
  Dataset,
  DataType,
  GridDistribution,
  GridSortConfig,
  WorkerQueryDataSuccessResponse,
} from '@/types';

type StoreState = ReturnType<typeof useDatasetStore.getState>;
type Row = Record<string, unknown>;

const DATA_TYPES: DataType[] = ['Numeric', 'Categorical', 'DateTime', 'Boolean', 'Text'];

const ROW_HEIGHT = 34;
const CHUNK_SIZE = 90;
const CHUNK_STEP = 30;

interface DataGridProps {
  id?: string;
  _testState?: Partial<StoreState> & {
    _testRows?: Row[];
    _testMatchedRows?: number;
    _testTotalRows?: number;
  };
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function describeFilter(filter: ColumnFilter): string {
  switch (filter.operator) {
    case 'in': {
      const values = (filter.values ?? []).map((v) => (v === '' ? '(kosong)' : v));
      return values.length <= 2 ? values.join(', ') : `${values[0]} +${values.length - 1}`;
    }
    case 'between': {
      const [lo, hi] = (filter.values ?? ['', '']).map((v) => (v !== '' && !Number.isNaN(Number(v)) ? formatNumber(Number(v)) : v));
      if (lo === '') return `sampai ${hi}`;
      if (hi === '') return `mulai ${lo}`;
      return `${lo} – ${hi}`;
    }
    case 'isEmpty':
      return 'kosong';
    default:
      return `“${filter.value}”`;
  }
}

export function DataGrid({ id = 'data-explorer-grid', _testState }: DataGridProps) {
  const store = useDatasetStore();
  const stateToUse = _testState || store;

  const activeDataset = stateToUse.activeDataset as Dataset | null;
  const isProcessing = stateToUse.isProcessing as boolean;
  const storeError = (stateToUse.error || (stateToUse as Record<string, unknown>).storeError) as string | null;
  const overrideColumnType = store.overrideColumnType;

  // What the user asked for
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<GridSortConfig | undefined>(undefined);
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({});
  const [stripColumn, setStripColumn] = useState('');
  const [railOpen, setRailOpen] = useState(true);
  const [railSheetOpen, setRailSheetOpen] = useState(false);
  useEffect(() => {
    if (!railSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRailSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [railSheetOpen]);

  // What the worker answered. `offset` travels with the rows so the spacers always match them.
  const [page, setPage] = useState<{ rows: Row[]; offset: number; matched: number; total: number }>({
    rows: [],
    offset: 0,
    matched: 0,
    total: 0,
  });
  const [facets, setFacets] = useState<ReadonlyMap<string, ColumnFacet>>(new Map());
  const [distribution, setDistribution] = useState<GridDistribution | undefined>(undefined);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  const [scrollTop, setScrollTop] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const datasetId = activeDataset?.id;
  const columns = useMemo<readonly ColumnSchema[]>(() => activeDataset?.columns ?? [], [activeDataset?.columns]);
  const columnTypes = useMemo(() => Object.fromEntries(columns.map((c) => [c.id, c.type])) as Record<string, DataType>, [columns]);
  const facetColumns = useMemo(() => columns.map((c) => c.id), [columns]);

  const debouncedSearch = useDebounced(searchQuery, 200);
  const debouncedColumnFilters = useDebounced(columnFilters, 120);
  const filters = useMemo(() => Object.values(debouncedColumnFilters), [debouncedColumnFilters]);

  const stripCandidates = useMemo(() => columns.filter((c) => c.type === 'DateTime' || c.type === 'Numeric'), [columns]);
  const effectiveStrip = stripCandidates.some((c) => c.id === stripColumn)
    ? stripColumn
    : ((pickDate(columns) ?? pickMetric(columns))?.id ?? '');

  // Load one chunk of slack above the viewport so a quick scroll up is already filled.
  const firstVisible = Math.floor(scrollTop / ROW_HEIGHT);
  const targetOffset = Math.max(0, Math.floor(firstVisible / CHUNK_STEP) * CHUNK_STEP - CHUNK_STEP);

  useEffect(() => {
    if (_testState || !datasetId) return;
    let cancelled = false;
    const { promise, taskId } = workerClient.executeTask('QUERY_DATA', {
      datasetId,
      offset: targetOffset,
      limit: CHUNK_SIZE,
      sort: sortConfig,
      searchQuery: debouncedSearch,
      filters,
      columnTypes,
    });
    promise
      .then((payload) => {
        const res = payload as WorkerQueryDataSuccessResponse['payload'];
        if (cancelled || res.datasetId !== datasetId) return;
        setPage({ rows: res.rows as Row[], offset: res.offset, matched: res.matchedRows, total: res.totalRows });
        setQueryError(null);
        setHasLoaded(true);
      })
      .catch((err: Error) => {
        if (cancelled || err.message === 'Task Cancelled') return;
        setQueryError(err.message || 'Gagal memuat baris dataset.');
      });
    return () => {
      cancelled = true;
      workerClient.cancelTask(taskId);
    };
  }, [_testState, datasetId, targetOffset, sortConfig, debouncedSearch, filters, columnTypes]);

  // Counts for the rail and the bars above the table. Separate from the row query: scrolling must not recount.
  useEffect(() => {
    if (_testState || !datasetId) return;
    let cancelled = false;
    const { promise, taskId } = workerClient.executeTask('QUERY_DATA', {
      datasetId,
      offset: 0,
      limit: 0,
      searchQuery: debouncedSearch,
      filters,
      columnTypes,
      facetColumns,
      distributionColumn: effectiveStrip || undefined,
    });
    promise
      .then((payload) => {
        const res = payload as WorkerQueryDataSuccessResponse['payload'];
        if (cancelled || res.datasetId !== datasetId) return;
        setFacets(new Map((res.facets ?? []).map((f) => [f.columnId, f])));
        setDistribution(res.distribution);
      })
      .catch(() => {
        /* the row query reports errors; a missing count is not worth a second alert */
      });
    return () => {
      cancelled = true;
      workerClient.cancelTask(taskId);
    };
  }, [_testState, datasetId, debouncedSearch, filters, columnTypes, facetColumns, effectiveStrip]);

  // A new result set starts at its first row.
  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: 0 });
  }, [debouncedSearch, filters, sortConfig]);

  const setColumnFilter = (columnId: string, filter: ColumnFilter | null) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (filter) next[columnId] = filter;
      else delete next[columnId];
      return next;
    });
  };

  const handleToggleSort = (columnId: string) => {
    setSortConfig((prev) => {
      if (!prev || prev.columnId !== columnId) return { columnId, direction: 'asc' };
      return prev.direction === 'asc' ? { columnId, direction: 'desc' } : undefined;
    });
  };

  const handleResetAll = () => {
    setSearchQuery('');
    setSortConfig(undefined);
    setColumnFilters({});
  };

  if (storeError || queryError) {
    return (
      <div id={id} role="alert" className="rounded-xl border border-rose-200 bg-card p-6">
        <div className="flex items-center gap-2.5 text-rose-700">
          <AlertCircle className="h-5 w-5" />
          <h2 className="text-base font-medium">Terjadi Kesalahan pada Data Explorer</h2>
        </div>
        <p className="mt-2 text-sm text-slate-600">{queryError || storeError}</p>
        <button
          type="button"
          onClick={() => {
            setQueryError(null);
            handleResetAll();
          }}
          className="mt-4 h-9 rounded-lg border border-input px-3.5 text-sm font-medium text-slate-800 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          Muat ulang tabel
        </button>
      </div>
    );
  }

  if (isProcessing && !activeDataset) {
    return (
      <div id={id} className="rounded-xl border border-border bg-card p-6">
        <div className="mb-4 flex items-center gap-2.5 text-sm font-medium text-slate-800">
          <Loader2 className="h-4 w-4 animate-spin text-brand" />
          Menyiapkan Tabel Interaktif...
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-8 w-full rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader title="Data Explorer" description="Telusuri setiap baris dengan pencarian, pengurutan, dan filter per kolom." />
        <EmptyState
          title="Belum Ada Data untuk Ditampilkan"
          description="Unggah dataset di Beranda untuk menelusuri, mengurutkan, dan menyaring barisnya di sini."
          icon={<Table2 />}
        />
      </div>
    );
  }

  const rows = _testState ? (_testState._testRows ?? []) : page.rows;
  const matched = _testState ? (_testState._testMatchedRows ?? rows.length) : page.matched;
  const total = _testState ? (_testState._testTotalRows ?? rows.length) : page.total || activeDataset.rowCount;
  const spacerTop = _testState ? 0 : page.offset * ROW_HEIGHT;
  const spacerBottom = _testState ? 0 : Math.max(0, page.matched - page.offset - page.rows.length) * ROW_HEIGHT;

  const activeFilters = Object.values(columnFilters);
  const isFiltered = searchQuery.trim() !== '' || activeFilters.length > 0;
  const nothingFound = matched === 0 && (hasLoaded || Boolean(_testState));

  const rail = <FilterRail columns={columns} facets={facets} filters={columnFilters} onChange={setColumnFilter} />;
  const toolButton =
    'inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-accent hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Explorer"
        description={`${activeDataset.name}, ${formatNumber(activeDataset.rowCount, 0)} baris dan ${columns.length} kolom.`}
      />

      <div id={id} className="flex overflow-hidden rounded-xl border border-border bg-card shadow-xs scroll-mt-20">
        {/* Filter rail, desktop */}
        {railOpen && (
          <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-border" aria-label="Filter kolom">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
              <h2 className="text-sm font-medium text-slate-900">Filter</h2>
              {activeFilters.length > 0 && (
                <button type="button" onClick={() => setColumnFilters({})} className="text-xs font-medium text-brand hover:underline">
                  Hapus semua
                </button>
              )}
            </div>
            <div className="flex-[1_1_0px] overflow-y-auto px-4">{rail}</div>
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Search and controls */}
          <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-1.5">
            <button
              type="button"
              onClick={() => setRailOpen(!railOpen)}
              className={`max-lg:hidden ${toolButton}`}
              aria-label={railOpen ? 'Sembunyikan filter' : 'Tampilkan filter'}
              title={railOpen ? 'Sembunyikan filter' : 'Tampilkan filter'}
            >
              {railOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </button>
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kata kunci di seluruh kolom..."
                aria-label="Cari kata kunci di seluruh kolom"
                className="h-9 w-full rounded-lg bg-transparent pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-accent"
                  aria-label="Hapus kata kunci pencarian"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button type="button" onClick={() => setRailSheetOpen(true)} className={`lg:hidden ${toolButton}`}>
              <SlidersHorizontal className="h-4 w-4" />
              Filter
              {activeFilters.length > 0 && <span className="tabular-nums text-brand">{activeFilters.length}</span>}
            </button>
          </div>

          {effectiveStrip && !_testState && (
            <DistributionStrip
              distribution={distribution}
              columns={stripCandidates}
              columnId={effectiveStrip}
              filter={columnFilters[effectiveStrip]}
              onColumnChange={setStripColumn}
              onRangeChange={(range) =>
                setColumnFilter(
                  effectiveStrip,
                  range && { columnId: effectiveStrip, operator: 'between', value: '', values: range }
                )
              }
            />
          )}

          {/* Result line: how much is left, and why */}
          <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-border px-3 sm:px-4 py-1.5 text-[13px] text-slate-500">
            <span className="tabular-nums">
              <span className="font-medium text-slate-900">{formatNumber(matched, 0)}</span> dari {formatNumber(total, 0)} baris
            </span>
            {activeFilters.map((f) => (
              <span
                key={f.columnId}
                className="inline-flex h-6 max-w-full items-center gap-1 rounded-md bg-teal-50 pl-2 pr-0.5 text-xs text-teal-900"
              >
                <span className="truncate max-w-[220px]">
                  {columns.find((c) => c.id === f.columnId)?.name ?? f.columnId}:{' '}
                  <span className="font-medium">{describeFilter(f)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setColumnFilter(f.columnId, null)}
                  className="flex h-5 w-5 items-center justify-center rounded hover:bg-teal-100"
                  aria-label={`Hapus filter ${columns.find((c) => c.id === f.columnId)?.name ?? f.columnId}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {(isFiltered || sortConfig) && (
              <button type="button" onClick={handleResetAll} className="text-xs font-medium text-brand hover:underline">
                Atur ulang
              </button>
            )}
          </div>

          {nothingFound ? (
            <div className="flex h-[min(62vh,640px)] min-h-[320px] flex-col items-center justify-center px-4 text-center">
              <h3 className="text-base font-medium text-slate-900">Tidak Ada Baris yang Cocok</h3>
              <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500">
                Pencarian kata kunci atau filter kolom saat ini tidak menghasilkan baris observasi.
              </p>
              <button
                type="button"
                onClick={handleResetAll}
                className="mt-4 h-9 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/85 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
              >
                Hapus filter dan pencarian
              </button>
            </div>
          ) : (
            <div
              ref={scrollerRef}
              onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
              className="h-[min(62vh,640px)] min-h-[320px] w-full overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40"
              tabIndex={0}
              role="region"
              aria-label="Tabel data"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-[13px]">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 top-0 z-30 w-14 min-w-14 border-b border-r border-border bg-slate-50 px-2 text-right font-mono text-xs font-normal text-slate-500"
                    >
                      #
                    </th>
                    {columns.map((col) => (
                      <HeaderCell
                        key={col.id}
                        column={col}
                        sort={sortConfig?.columnId === col.id ? sortConfig.direction : undefined}
                        onSort={() => handleToggleSort(col.id)}
                        onTypeChange={(type) => overrideColumnType(col.id, type)}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {spacerTop > 0 && (
                    <tr style={{ height: spacerTop }} aria-hidden="true">
                      <td colSpan={columns.length + 1} />
                    </tr>
                  )}
                  {rows.map((row, i) => {
                    const rowIndex = (row._index as number) || i + 1;
                    return (
                      <tr key={rowIndex} style={{ height: ROW_HEIGHT }} className="group">
                        <td className="sticky left-0 z-10 border-b border-r border-border bg-card px-2 text-right font-mono text-xs tabular-nums text-slate-400 group-hover:bg-slate-50">
                          {formatNumber(rowIndex, 0)}
                        </td>
                        {columns.map((col) => (
                          <ValueCell key={col.id} column={col} value={row[col.id]} facet={facets.get(col.id)} />
                        ))}
                      </tr>
                    );
                  })}
                  {spacerBottom > 0 && (
                    <tr style={{ height: spacerBottom }} aria-hidden="true">
                      <td colSpan={columns.length + 1} />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Filter rail, small screens */}
      {railSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filter kolom">
          <div className="absolute inset-0 bg-black/50 animate-in fade-in duration-150" onClick={() => setRailSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-card shadow-xl animate-in slide-in-from-bottom duration-200">
            <div className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4">
              <h2 className="text-base font-medium text-slate-900">Filter</h2>
              {activeFilters.length > 0 && (
                <button type="button" onClick={() => setColumnFilters({})} className="text-sm font-medium text-brand">
                  Hapus semua
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-4">{rail}</div>
            <div className="shrink-0 border-t border-border p-3">
              <button
                type="button"
                onClick={() => setRailSheetOpen(false)}
                className="h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground"
              >
                Lihat {formatNumber(matched, 0)} baris
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HeaderCell({
  column,
  sort,
  onSort,
  onTypeChange,
}: {
  column: ColumnSchema;
  sort: 'asc' | 'desc' | undefined;
  onSort: () => void;
  onTypeChange: (type: DataType) => void;
}) {
  const isNumeric = column.type === 'Numeric';
  const isOverridden = Boolean(column.originalType) && column.originalType !== column.type;
  const SortIcon = sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ArrowUpDown;

  return (
    <th
      scope="col"
      aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none'}
      className="sticky top-0 z-20 min-w-[120px] whitespace-nowrap border-b border-r border-border bg-slate-50 px-3 py-1.5 font-normal last:border-r-0"
    >
      <button
        type="button"
        onClick={onSort}
        className={`group/sort flex w-full items-center gap-1.5 rounded text-[13px] font-medium text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
          isNumeric ? 'justify-end' : ''
        }`}
        title={`Urutkan menurut ${column.name}`}
      >
        <span className="truncate max-w-[180px]">{column.name}</span>
        <SortIcon className={`h-3 w-3 shrink-0 ${sort ? 'text-brand' : 'text-slate-400 opacity-60 group-hover/sort:opacity-100'}`} />
      </button>
      <div className={`flex items-center gap-1 ${isNumeric ? 'justify-end' : ''}`}>
        <span className={`h-1.5 w-1.5 rounded-[2px] ${TYPE_STYLES[column.type].swatch}`} aria-hidden="true" />
        <select
          value={column.type}
          onChange={(e) => onTypeChange(e.target.value as DataType)}
          className={`cursor-pointer appearance-none rounded bg-transparent text-xs hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 [&>option]:bg-popover ${
            isOverridden ? 'font-medium text-amber-700' : 'text-slate-500'
          }`}
          title={isOverridden ? `Tipe diubah. Awalnya ${TYPE_STYLES[column.originalType as DataType].label}.` : 'Ubah tipe data kolom'}
          aria-label={`Ubah tipe kolom ${column.name}`}
        >
          {DATA_TYPES.map((type) => (
            <option key={type} value={type}>
              {TYPE_STYLES[type].label}
            </option>
          ))}
        </select>
      </div>
    </th>
  );
}

function ValueCell({ column, value, facet }: { column: ColumnSchema; value: unknown; facet: ColumnFacet | undefined }) {
  const base = 'border-b border-r border-border px-3 whitespace-nowrap last:border-r-0 group-hover:bg-slate-50';

  if (value === null || value === undefined || value === '') {
    return (
      <td className={`${base} ${column.type === 'Numeric' ? 'text-right' : ''}`}>
        <span className="select-none font-mono text-xs text-slate-400">null</span>
      </td>
    );
  }

  const raw = String(value);

  if (column.type === 'Numeric') {
    const num = parseNumericValue(value);
    const plain = column.profile?.isIdentifier || isYearLikeName(column.name) || num === null;
    // A quiet bar behind the figure shows where it sits between the column's lowest and highest value.
    const span = !plain && facet?.min !== undefined && facet.max !== undefined ? facet.max - facet.min : 0;
    const share = span > 0 && num !== null ? ((num - facet!.min!) / span) * 100 : 0;
    return (
      <td className={`relative ${base} text-right font-mono text-xs tabular-nums text-slate-800`} title={raw}>
        {share > 0 && (
          <span className="absolute inset-y-1 left-1 rounded-[3px] bg-teal-50" style={{ width: `calc((100% - 8px) * ${share / 100})` }} aria-hidden="true" />
        )}
        <span className="relative">{plain ? raw : formatNumber(num as number, 4)}</span>
      </td>
    );
  }

  if (column.type === 'DateTime') {
    return <td className={`${base} font-mono text-xs tabular-nums text-slate-800`}>{raw}</td>;
  }

  // Padding is invisible in a table, yet it is exactly what breaks a group-by. Make it visible.
  const padded = raw !== raw.trim();
  return (
    <td className={`${base} max-w-[280px] truncate text-slate-800`} title={padded ? `Ada spasi berlebih: "${raw}"` : raw}>
      {padded ? <span className="underline decoration-amber-500 decoration-wavy underline-offset-2">{raw.trim() || '(spasi)'}</span> : raw}
    </td>
  );
}
