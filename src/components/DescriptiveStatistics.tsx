'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowUpDown, Loader2, Sigma, X } from 'lucide-react';
import { useChartData } from '@/components/charts/useChartData';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { formatNumber, formatPercent, formatStatistic, isYearLikeName } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import type {
  CategoricalColumnStats,
  ChartConfig,
  ColumnDescriptiveStats,
  Dataset,
  NumericColumnStats,
  WorkerCalculateDescriptiveStatsSuccessResponse,
} from '@/types';

type StoreState = ReturnType<typeof useDatasetStore.getState>;

interface DescriptiveStatisticsProps {
  _testState?: Partial<StoreState>;
}

const NUM = 'font-mono text-xs tabular-nums text-slate-800';

function NotAvailable({ reason = 'Nilai tidak tersedia' }: { reason?: string }) {
  return (
    <span className="font-mono text-xs text-slate-400" title={reason}>
      N/A
    </span>
  );
}

function Count({ value, warn }: { value: number; warn?: boolean }) {
  return <span className={warn ? 'font-mono text-xs font-medium tabular-nums text-amber-700' : NUM}>{formatNumber(value, 0)}</span>;
}

/** Up to four decimals on screen, full precision on hover. Years keep their plain form. */
function Stat({ value, plain, reason }: { value: number | null; plain?: boolean; reason?: string }) {
  if (value === null || value === undefined) return <NotAvailable reason={reason} />;
  return (
    <span className={NUM} title={`Presisi penuh: ${value}`}>
      {plain && Number.isInteger(value) ? value : formatStatistic(value)}
    </span>
  );
}

interface Metric<S> {
  id: string;
  label: string;
  hint: string;
  render: (stats: S, column: ColumnDescriptiveStats) => React.ReactNode;
}

const spread = (key: 'standardDeviation' | 'variance') => {
  const Spread = (s: NumericColumnStats) => (
    <Stat value={s[key]} reason={s.count === 1 ? 'Memerlukan minimal 2 observasi non-null' : undefined} />
  );
  return Spread;
};
const level = (key: 'median' | 'min' | 'max' | 'q1' | 'q3') => {
  const Level = (s: NumericColumnStats, c: ColumnDescriptiveStats) => <Stat value={s[key]} plain={isYearLikeName(c.columnName)} />;
  return Level;
};

const NUMERIC_METRICS: Metric<NumericColumnStats>[] = [
  { id: 'count', label: 'Jumlah data', hint: 'Jumlah baris yang berisi angka', render: (s) => <Count value={s.count} /> },
  { id: 'missing', label: 'Kosong', hint: 'Jumlah baris yang kosong atau bukan angka', render: (s) => <Count value={s.missing} warn={s.missing > 0} /> },
  { id: 'mean', label: 'Rata-rata (Mean)', hint: 'Jumlah semua nilai dibagi banyaknya nilai', render: (s) => <Stat value={s.mean} /> },
  { id: 'median', label: 'Median', hint: 'Nilai tengah setelah diurutkan', render: level('median') },
  { id: 'mode', label: 'Modus', hint: 'Nilai yang paling sering muncul', render: (s, c) => <Mode stats={s} plain={isYearLikeName(c.columnName)} /> },
  { id: 'standardDeviation', label: 'Standar deviasi', hint: 'Seberapa jauh nilai menyebar dari rata-rata (sampel, pembagi N-1)', render: spread('standardDeviation') },
  { id: 'variance', label: 'Varians', hint: 'Kuadrat standar deviasi (sampel, pembagi N-1)', render: spread('variance') },
  { id: 'min', label: 'Minimum', hint: 'Nilai terkecil', render: level('min') },
  { id: 'q1', label: 'Kuartil 1 (25%)', hint: 'Seperempat data berada di bawah nilai ini (interpolasi linear Type-7)', render: level('q1') },
  { id: 'q3', label: 'Kuartil 3 (75%)', hint: 'Tiga perempat data berada di bawah nilai ini (interpolasi linear Type-7)', render: level('q3') },
  { id: 'max', label: 'Maksimum', hint: 'Nilai terbesar', render: level('max') },
  { id: 'iqr', label: 'Rentang antarkuartil (IQR)', hint: 'Kuartil 3 dikurangi kuartil 1', render: (s) => <Stat value={s.iqr} /> },
  { id: 'sum', label: 'Total', hint: 'Penjumlahan semua nilai', render: (s) => <Stat value={s.sum} /> },
];

function Mode({ stats, plain }: { stats: NumericColumnStats; plain: boolean }) {
  if (!stats.mode || stats.mode.length === 0) {
    return stats.count > 1 ? (
      <span className="text-xs text-slate-500" title="Semua nilai hanya muncul satu kali">
        Tidak Ada Modus
      </span>
    ) : (
      <NotAvailable />
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Stat value={stats.mode[0]} plain={plain} />
      {stats.mode.length > 1 && (
        <span
          className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
          title={`Sama seringnya: ${stats.mode.slice(0, 12).map(formatStatistic).join(' | ')}${stats.mode.length > 12 ? ' | …' : ''}`}
        >
          Multimodal ({stats.mode.length} nilai)
        </span>
      )}
    </span>
  );
}

export function DescriptiveStatistics({ _testState }: DescriptiveStatisticsProps) {
  const store = useDatasetStore();
  const state = _testState || store;

  const activeDataset = state.activeDataset as Dataset | null;
  const descriptiveStats = state.descriptiveStats;
  const isProcessing = state.isProcessing as boolean;
  const storeError = state.error as string | null;

  const [tab, setTab] = useState<'numeric' | 'categorical'>('numeric');
  const [transposed, setTransposed] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [opened, setOpened] = useState<ColumnDescriptiveStats | null>(null);

  const taskIdRef = useRef<string | null>(null);
  const isCalculating = Boolean(activeDataset && !descriptiveStats && !storeError && !calcError);

  useEffect(() => {
    if (_testState || !activeDataset || descriptiveStats || storeError || calcError || taskIdRef.current) return;
    const { promise, taskId } = workerClient.executeTask('CALCULATE_DESCRIPTIVE_STATS', {
      datasetId: activeDataset.id,
      columns: activeDataset.columns,
      options: { treatWhitespaceAsMissing: true },
    });
    taskIdRef.current = taskId;
    promise
      .then((payload) => {
        const res = payload as WorkerCalculateDescriptiveStatsSuccessResponse['payload'];
        if (useDatasetStore.getState().activeDataset === activeDataset) store.setDescriptiveStats(res.stats);
      })
      .catch((err: Error) => {
        if (err.message !== 'Task Cancelled') setCalcError(err.message || 'Gagal menghitung statistik deskriptif.');
      })
      .finally(() => {
        if (taskIdRef.current === taskId) taskIdRef.current = null;
      });
  }, [activeDataset, descriptiveStats, storeError, calcError, store, _testState]);

  useEffect(
    () => () => {
      if (taskIdRef.current) {
        workerClient.cancelTask(taskIdRef.current);
        taskIdRef.current = null;
      }
    },
    [activeDataset?.id]
  );

  const handleCancel = () => {
    if (!taskIdRef.current) return;
    workerClient.cancelTask(taskIdRef.current);
    taskIdRef.current = null;
    setCalcError('Perhitungan dibatalkan.');
  };

  const handleRetry = () => {
    setCalcError(null);
    store.clearError();
    store.setDescriptiveStats(null);
  };

  const smallButton =
    'h-9 shrink-0 rounded-lg border border-input px-3.5 text-sm font-medium text-slate-800 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';

  if (storeError || calcError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-card p-5">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h2 className="text-base font-medium text-slate-900">Kesalahan Statistik Deskriptif</h2>
            <p className="mt-0.5 text-sm text-slate-600">{calcError || storeError}</p>
          </div>
        </div>
        <button type="button" onClick={handleRetry} className={smallButton}>
          Coba Lagi
        </button>
      </div>
    );
  }

  if (isCalculating || (isProcessing && !descriptiveStats)) {
    return (
      <div className="rounded-xl border border-border bg-card p-5" role="status">
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
            Menghitung Statistik Deskriptif...
          </p>
          <button type="button" onClick={handleCancel} className={smallButton}>
            Batal
          </button>
        </div>
        <div className="mt-5 space-y-2.5">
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
        <PageHeader title="Statistik Deskriptif" description="Rata-rata, median, sebaran, dan frekuensi untuk setiap kolom." />
        <EmptyState
          title="Belum Ada Statistik untuk Ditampilkan"
          description="Unggah dataset CSV atau Excel di Beranda untuk melihat ringkasan setiap kolomnya."
          icon={<Sigma />}
        />
      </div>
    );
  }

  if (!descriptiveStats || descriptiveStats.datasetId !== activeDataset.id) return null;

  const numeric = descriptiveStats.columnStats.filter((c) => c.numericStats !== undefined);
  const categorical = descriptiveStats.columnStats.filter((c) => c.categoricalStats !== undefined);

  const categoricalMetrics: Metric<CategoricalColumnStats>[] = [
    { id: 'count', label: 'Jumlah data', hint: 'Jumlah baris yang terisi', render: (s) => <Count value={s.count} /> },
    { id: 'missing', label: 'Kosong', hint: 'Jumlah baris kosong atau hanya berisi spasi', render: (s) => <Count value={s.missing} warn={s.missing > 0} /> },
    { id: 'unique', label: 'Nilai unik', hint: 'Banyaknya nilai yang berbeda', render: (s) => <Count value={s.uniqueCount} /> },
    {
      id: 'top',
      label: 'Paling sering muncul',
      hint: 'Nilai dengan jumlah baris terbanyak',
      render: (s) =>
        s.topValue === null ? (
          <NotAvailable />
        ) : (
          <span className="inline-block max-w-[200px] truncate align-middle text-slate-800" title={s.topValue}>
            {s.topValue}
          </span>
        ),
    },
    {
      id: 'topShare',
      label: 'Porsi nilai teratas',
      hint: 'Jumlah baris nilai teratas dan persentasenya',
      render: (s) =>
        s.topValueFrequency === null || s.count === 0 ? (
          <NotAvailable />
        ) : (
          <span className={NUM}>
            {formatNumber(s.topValueFrequency, 0)}{' '}
            <span className="text-slate-500">({formatPercent((s.topValueFrequency / s.count) * 100)})</span>
          </span>
        ),
    },
    {
      id: 'all',
      label: 'Semua nilai',
      hint: 'Daftar lengkap nilai dan jumlahnya',
      render: (s, c) =>
        s.frequencies.length === 0 ? (
          <NotAvailable />
        ) : (
          <button
            type="button"
            onClick={() => setOpened(c)}
            className="rounded text-[13px] font-medium text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          >
            Lihat {formatNumber(s.frequencies.length, 0)} nilai
          </button>
        ),
    },
  ];

  const tabs = [
    { id: 'numeric' as const, label: 'Metrik Numerik', count: numeric.length },
    { id: 'categorical' as const, label: 'Metrik Kategorikal', count: categorical.length },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Statistik Deskriptif"
        description={`${formatNumber(descriptiveStats.totalRecords, 0)} baris. Arahkan kursor ke angka untuk presisi penuh, atau ke nama metrik untuk artinya.`}
      />

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="no-scrollbar flex items-center justify-between gap-2 overflow-x-auto border-b border-border p-1.5">
          <div className="flex gap-1" role="tablist" aria-label="Pilih tipe statistik">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  tab === t.id ? 'bg-accent font-medium text-slate-900' : 'text-slate-600 hover:bg-accent/60 hover:text-slate-900'
                }`}
              >
                {t.label}
                <span className="font-mono text-xs tabular-nums text-slate-500">{t.count}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setTransposed(!transposed)}
            aria-pressed={transposed}
            aria-label="Tukar baris dan kolom tabel"
            className="flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm text-slate-600 hover:bg-accent hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <ArrowUpDown className={`h-4 w-4 transition-transform ${transposed ? 'rotate-90' : ''}`} strokeWidth={1.8} />
            <span className="hidden sm:inline">Tukar baris dan kolom</span>
          </button>
        </div>

        {tab === 'numeric' ? (
          numeric.length === 0 ? (
            <NoColumns title="Dataset tidak memiliki kolom bertipe Numerik" />
          ) : (
            <Matrix
              metrics={NUMERIC_METRICS}
              columns={numeric}
              pick={(c) => c.numericStats}
              transposed={transposed}
              extra={_testState ? undefined : (c) => <MiniHistogram dataset={activeDataset} columnId={c.columnId} />}
            />
          )
        ) : categorical.length === 0 ? (
          <NoColumns title="Dataset tidak memiliki kolom bertipe Kategori atau Teks" />
        ) : (
          <Matrix metrics={categoricalMetrics} columns={categorical} pick={(c) => c.categoricalStats} transposed={transposed} />
        )}
      </div>

      {opened?.categoricalStats && (
        <FrequencyDialog name={opened.columnName} stats={opened.categoricalStats} onClose={() => setOpened(null)} />
      )}
    </div>
  );
}

function NoColumns({ title }: { title: string }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="text-base font-medium text-slate-900">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Tipe kolom bisa diubah dari kepala tabel di halaman Dataset.</p>
    </div>
  );
}

interface MatrixProps<S> {
  metrics: Metric<S>[];
  columns: ColumnDescriptiveStats[];
  pick: (c: ColumnDescriptiveStats) => S | undefined;
  transposed: boolean;
  extra?: (c: ColumnDescriptiveStats) => React.ReactNode;
}

/** One table for both orientations: metrics as rows, or dataset columns as rows. */
function Matrix<S>({ metrics, columns, pick, transposed, extra }: MatrixProps<S>) {
  const cell = (m: Metric<S>, c: ColumnDescriptiveStats) => {
    const stats = pick(c);
    return stats === undefined ? <NotAvailable /> : m.render(stats, c);
  };
  const columnName = (c: ColumnDescriptiveStats) => (
    <span className="flex items-center gap-2" title={`${c.columnName} (${TYPE_STYLES[c.type].label})`}>
      <span className={`h-2 w-2 shrink-0 rounded-[3px] ${TYPE_STYLES[c.type].swatch}`} aria-hidden="true" />
      <span className="max-w-[180px] truncate">{c.columnName}</span>
    </span>
  );

  const corner = 'sticky left-0 z-10 border-b border-r border-border bg-slate-50 px-4 py-2.5 text-left font-medium text-slate-600';
  const head = 'border-b border-border bg-slate-50 px-4 py-2.5 text-right align-bottom font-medium text-slate-900 whitespace-nowrap';
  const rowHead =
    'sticky left-0 z-10 border-b border-r border-border bg-card px-4 py-2 text-left font-normal text-slate-700 group-hover:bg-slate-50 max-w-[44vw] sm:max-w-none sm:whitespace-nowrap';
  const td = 'border-b border-border px-4 py-2 text-right whitespace-nowrap group-hover:bg-slate-50';

  return (
    <div className="overflow-x-auto overflow-y-hidden">
      <table className="-mb-px w-full border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            <th scope="col" className={corner}>
              {transposed ? 'Kolom' : 'Metrik'}
            </th>
            {transposed
              ? metrics.map((m) => (
                  <th key={m.id} scope="col" className={head} title={m.hint}>
                    {m.label}
                  </th>
                ))
              : columns.map((c) => (
                  <th key={c.columnId} scope="col" className={`${head} min-w-[150px]`}>
                    {extra && <div className="mb-2 flex justify-end">{extra(c)}</div>}
                    <div className="flex justify-end">{columnName(c)}</div>
                  </th>
                ))}
          </tr>
        </thead>
        <tbody>
          {transposed
            ? columns.map((c) => (
                <tr key={c.columnId} className="group">
                  <th scope="row" className={rowHead}>
                    {columnName(c)}
                  </th>
                  {metrics.map((m) => (
                    <td key={m.id} className={td}>
                      {cell(m, c)}
                    </td>
                  ))}
                </tr>
              ))
            : metrics.map((m) => (
                <tr key={m.id} className="group">
                  <th scope="row" className={rowHead} title={m.hint}>
                    {m.label}
                  </th>
                  {columns.map((c) => (
                    <td key={c.columnId} className={td}>
                      {cell(m, c)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shape of one column at a glance, above its figures. */
function MiniHistogram({ dataset, columnId }: { dataset: Dataset; columnId: string }) {
  const config = useMemo<ChartConfig>(() => ({ type: 'HISTOGRAM', column: columnId, bins: 18 }), [columnId]);
  const { result } = useChartData(dataset, config);
  if (result?.type !== 'HISTOGRAM') return <span className="block h-9 w-[118px]" />;
  const peak = Math.max(1, ...result.bins.map((b) => b.count));
  return (
    <span className="flex h-9 w-[118px] items-end gap-px" role="img" aria-label={`Sebaran nilai ${result.column}`}>
      {result.bins.map((b) => (
        <span
          key={b.binStart}
          className="min-w-0 flex-1 rounded-t-[1.5px] bg-chart-1"
          style={{ height: b.count === 0 ? 0 : `${Math.max(5, (b.count / peak) * 100)}%` }}
          title={`${formatNumber(b.binStart)} – ${formatNumber(b.binEnd)}: ${formatNumber(b.count, 0)} baris`}
        />
      ))}
    </span>
  );
}

const MAX_LISTED = 200;

function FrequencyDialog({ name, stats, onClose }: { name: string; stats: CategoricalColumnStats; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const peak = Math.max(1, ...stats.frequencies.map((f) => f.count));
  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && dialogRef.current?.close()}
      aria-label={`Semua nilai ${name}`}
      className="m-auto w-[min(560px,calc(100vw-32px))] overflow-hidden rounded-xl border border-border bg-card p-0 text-slate-900 shadow-xl backdrop:bg-black/50"
    >
      <div className="flex max-h-[80dvh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-medium">{name}</h2>
            <p className="mt-0.5 text-[13px] text-slate-500">
              {formatNumber(stats.uniqueCount, 0)} nilai unik dari {formatNumber(stats.count, 0)} baris terisi
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="overflow-y-auto px-5 py-3">
          {stats.frequencies.slice(0, MAX_LISTED).map((f) => (
            <li key={f.value} className="relative flex h-8 items-center justify-between gap-4 text-[13px]">
              <span
                className="absolute inset-y-1 left-0 rounded-[3px] bg-teal-50"
                style={{ width: `${(f.count / peak) * 100}%` }}
                aria-hidden="true"
              />
              <span className="relative truncate pl-2 text-slate-800" title={f.value}>
                {f.value}
              </span>
              <span className="relative shrink-0 font-mono text-xs tabular-nums text-slate-800">
                {formatNumber(f.count, 0)} <span className="inline-block w-12 text-right text-slate-500">{formatPercent(f.percentage)}</span>
              </span>
            </li>
          ))}
          {stats.frequencies.length > MAX_LISTED && (
            <li className="py-2 text-[13px] text-slate-500">
              {formatNumber(stats.frequencies.length - MAX_LISTED, 0)} nilai lain tidak ditampilkan.
            </li>
          )}
        </ul>
      </div>
    </dialog>
  );
}
