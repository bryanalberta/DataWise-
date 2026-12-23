'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChartColumn, ChartColumnBig, ChartLine, ChartScatter, Download, Loader2 } from 'lucide-react';
import { AGGREGATION_LABELS, ChartView, measureLabel } from '@/components/charts/ChartView';
import { useChartData } from '@/components/charts/useChartData';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { pickCategory, pickDate, pickMetric } from '@/lib/column-picks';
import { BUCKET_LABELS, TimeBucket } from '@/lib/date-utils';
import { exportSvgToPng } from '@/lib/export-png';
import { formatNumber } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';
import { useDatasetStore } from '@/store/dataset-store';
import type { ChartConfig, ChartDataResult, ChartType, ColumnSchema } from '@/types';

export interface VisualizationStudioProps {
  _testDataset?: import('@/types').Dataset | null;
}

type Aggregation = 'COUNT' | 'SUM' | 'MEAN';

const CHART_TYPES: { type: ChartType; label: string; name: string; icon: React.ElementType; purpose: string }[] = [
  { type: 'BAR', label: 'Batang', name: 'Bar Chart', icon: ChartColumnBig, purpose: 'Bandingkan kategori' },
  { type: 'LINE', label: 'Garis', name: 'Line Chart', icon: ChartLine, purpose: 'Lihat perubahan dari waktu ke waktu' },
  { type: 'HISTOGRAM', label: 'Histogram', name: 'Histogram', icon: ChartColumn, purpose: 'Lihat sebaran satu kolom angka' },
  { type: 'SCATTER', label: 'Sebar', name: 'Scatter Plot', icon: ChartScatter, purpose: 'Lihat hubungan dua kolom angka' },
];

const PREVIEW_ROWS = 100;

export function VisualizationStudio({ _testDataset }: VisualizationStudioProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;
  const columns = useMemo<readonly ColumnSchema[]>(() => activeDataset?.columns ?? [], [activeDataset?.columns]);
  const numeric = useMemo(() => columns.filter((c) => c.type === 'Numeric'), [columns]);
  const baseId = useId();

  // A chart picked on the Insight page. Read once on mount, then cleared.
  const [request] = useState(() => (_testDataset === undefined ? store.chartRequest : null));
  const requestChart = store.requestChart;
  useEffect(() => {
    requestChart(null);
  }, [requestChart]);
  const wanted = (chart: ChartType, axis: 'xColumn' | 'yColumn') => {
    const name = request?.chartType === chart ? request[axis] : undefined;
    return columns.find((c) => c.id === name || c.name === name)?.id ?? '';
  };

  const [type, setType] = useState<ChartType>(request?.chartType ?? 'BAR');
  // Column choices; an id that no longer exists (after cleaning) falls back to the default.
  const [barX, setBarX] = useState(() => wanted('BAR', 'xColumn'));
  const [barY, setBarY] = useState(() => wanted('BAR', 'yColumn'));
  const [barAgg, setBarAgg] = useState<Aggregation>(request?.aggregation ?? 'SUM');
  const [histCol, setHistCol] = useState(() => wanted('HISTOGRAM', 'xColumn'));
  const [bins, setBins] = useState(20);
  const [lineX, setLineX] = useState<string | null>(() => wanted('LINE', 'xColumn') || null);
  const [lineY, setLineY] = useState(() => wanted('LINE', 'yColumn'));
  const [lineAgg, setLineAgg] = useState<Aggregation>('SUM');
  const [bucket, setBucket] = useState<'auto' | TimeBucket>('auto');
  const [scatterX, setScatterX] = useState(() => wanted('SCATTER', 'xColumn'));
  const [scatterY, setScatterY] = useState(() => wanted('SCATTER', 'yColumn'));

  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const has = (list: readonly ColumnSchema[], id: string | null | undefined) => Boolean(id) && list.some((c) => c.id === id);
  const metric = useMemo(() => pickMetric(columns)?.id ?? '', [columns]);
  const category = useMemo(() => pickCategory(columns, store.datasetPreview)?.id ?? columns[0]?.id ?? '', [columns, store.datasetPreview]);
  const date = useMemo(() => pickDate(columns)?.id ?? '', [columns]);

  const xBar = has(columns, barX) ? barX : category;
  const yBar = has(numeric, barY) ? barY : '';
  const xHist = has(numeric, histCol) ? histCol : metric;
  const xLine = lineX === '' ? '' : has(columns, lineX) ? (lineX as string) : date;
  const yLine = has(numeric, lineY) ? lineY : metric;
  const xScatter = has(numeric, scatterX) ? scatterX : (numeric.find((c) => c.id !== metric && !c.profile?.isIdentifier)?.id ?? metric);
  const yScatter = has(numeric, scatterY) ? scatterY : metric;
  const lineByTime = columns.find((c) => c.id === xLine)?.type === 'DateTime';

  const config = useMemo<ChartConfig | null>(() => {
    switch (type) {
      case 'BAR':
        return xBar
          ? { type, xColumn: xBar, yColumn: yBar || undefined, aggregation: yBar ? barAgg : 'COUNT', maxCategories: 15 }
          : null;
      case 'HISTOGRAM':
        return xHist ? { type, column: xHist, bins } : null;
      case 'LINE':
        if (!yLine) return null;
        return lineByTime
          ? { type, yColumn: yLine, xColumn: xLine, timeBucket: bucket, aggregation: lineAgg }
          : { type, yColumn: yLine, xColumn: xLine || undefined, maxPoints: 2000 };
      case 'SCATTER':
        return xScatter && yScatter ? { type, xColumn: xScatter, yColumn: yScatter, maxPoints: 2500 } : null;
    }
  }, [type, xBar, yBar, barAgg, xHist, bins, yLine, xLine, lineByTime, bucket, lineAgg, xScatter, yScatter]);

  const { result, error, loading } = useChartData(activeDataset, config, _testDataset === undefined);

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader title="Visualisasi Data" description="Ubah kolom menjadi grafik batang, garis, histogram, atau sebar." />
        <EmptyState
          title="Belum ada dataset yang dimuat"
          description="Unggah berkas CSV atau Excel di Beranda untuk mulai membuat grafik."
          icon={<ChartColumn />}
        />
      </div>
    );
  }

  const handleExport = async () => {
    const svg = chartRef.current?.querySelector('svg');
    if (!svg) return;
    setExporting(true);
    setExportError(null);
    try {
      await exportSvgToPng(svg, `datawise-${type.toLowerCase()}-${Date.now()}.png`);
      setExported(true);
      setTimeout(() => setExported(false), 2500);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Grafik gagal disimpan sebagai PNG.');
    } finally {
      setExporting(false);
    }
  };

  const nameOf = (id: string) => columns.find((c) => c.id === id)?.name ?? id;
  const title =
    type === 'BAR'
      ? `${measureLabel(yBar ? barAgg : 'COUNT', nameOf(yBar))} per ${nameOf(xBar)}`
      : type === 'HISTOGRAM'
        ? `Sebaran ${nameOf(xHist)}`
        : type === 'LINE'
          ? lineByTime
            ? `${measureLabel(lineAgg, nameOf(yLine))} per ${
                result?.type === 'LINE' && result.timeBucket ? BUCKET_LABELS[result.timeBucket] : 'periode'
              }`
            : `${nameOf(yLine)} menurut ${xLine ? nameOf(xLine) : 'urutan baris'}`
          : `${nameOf(yScatter)} terhadap ${nameOf(xScatter)}`;

  const needsNumber = type !== 'BAR' && numeric.length === 0;
  const message = exportError ?? error;

  return (
    <div className="space-y-5">
      <PageHeader title="Visualisasi Data" description="Pilih jenis grafik, lalu atur kolomnya." />

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:grid lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          {/* Chart type */}
          <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border p-1.5" role="tablist" aria-label="Jenis grafik">
            {CHART_TYPES.map(({ type: t, label, name, icon: Icon, purpose }) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={type === t}
                title={`${name}. ${purpose}`}
                aria-label={name}
                onClick={() => setType(t)}
                className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  type === t ? 'bg-accent font-medium text-slate-900' : 'text-slate-600 hover:bg-accent/60 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${type === t ? 'text-brand' : ''}`} strokeWidth={1.8} />
                {label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-medium text-slate-900">{title}</h2>
                <p className="mt-0.5 min-h-5 text-[13px] text-slate-500">{result ? describeResult(result) : ''}</p>
              </div>
              <button
                type="button"
                onClick={handleExport}
                disabled={loading || !result || exporting}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-input px-3 text-sm font-medium text-slate-800 hover:bg-accent disabled:pointer-events-none disabled:opacity-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              >
                {exported ? <Check className="h-4 w-4 text-emerald-700" /> : exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {exported ? 'Tersimpan' : 'Unduh Gambar (PNG)'}
              </button>
            </div>

            {message && (
              <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {message}
              </p>
            )}

            <div className="mt-5 min-h-[300px] sm:min-h-[400px]">
              {needsNumber ? (
                <div className="flex h-[300px] flex-col items-center justify-center text-center sm:h-[400px]">
                  <h3 className="text-base font-medium text-slate-900">Tidak ada kolom angka</h3>
                  <p className="mt-1 max-w-sm text-sm text-slate-500">
                    Jenis grafik ini butuh minimal satu kolom angka. Tipe kolom bisa diubah di halaman Dataset.
                  </p>
                </div>
              ) : result ? (
                <div ref={chartRef} className={`transition-opacity duration-150 ${loading ? 'opacity-50' : ''}`}>
                  <ChartView result={result} height={400} />
                </div>
              ) : (
                !message && (
                  <div className="flex h-[300px] items-center justify-center gap-2 text-sm text-slate-500 sm:h-[400px]">
                    <Loader2 className="h-4 w-4 animate-spin text-brand" />
                    Menghitung grafik…
                  </div>
                )
              )}
            </div>

            {result && !needsNumber && <ChartTable result={result} />}
          </div>
        </div>

        {/* Settings */}
        <aside className="space-y-4 border-t border-border p-4 sm:p-6 lg:border-l lg:border-t-0 lg:p-5" aria-label="Pengaturan grafik">
          {type === 'BAR' && (
            <>
              <ColumnSelect id={`${baseId}-bx`} label="Kategori" value={xBar} columns={columns} onChange={setBarX} />
              <ColumnSelect
                id={`${baseId}-by`}
                label="Nilai"
                value={yBar}
                columns={numeric}
                none="Jumlah baris"
                onChange={setBarY}
              />
              {yBar && <AggregationSelect id={`${baseId}-ba`} value={barAgg} onChange={setBarAgg} />}
              <Hint>Lebih dari 15 kategori? Sisanya digabung menjadi &ldquo;Lainnya&rdquo;.</Hint>
            </>
          )}

          {type === 'HISTOGRAM' && (
            <>
              <ColumnSelect id={`${baseId}-h`} label="Kolom angka" value={xHist} columns={numeric} onChange={setHistCol} />
              <div>
                <label htmlFor={`${baseId}-bins`} className="flex justify-between text-[13px] font-medium text-slate-700">
                  Jumlah batang <span className="font-mono tabular-nums text-slate-900">{bins}</span>
                </label>
                <input
                  id={`${baseId}-bins`}
                  type="range"
                  min={5}
                  max={50}
                  value={bins}
                  onChange={(e) => setBins(Number(e.target.value))}
                  className="mt-2 w-full cursor-pointer"
                />
              </div>
              <Hint>Makin banyak batang, makin rinci sebarannya.</Hint>
            </>
          )}

          {type === 'LINE' && (
            <>
              <ColumnSelect id={`${baseId}-ly`} label="Nilai" value={yLine} columns={numeric} onChange={setLineY} />
              <ColumnSelect
                id={`${baseId}-lx`}
                label="Sumbu waktu atau urutan"
                value={xLine}
                columns={columns}
                none="Urutan baris"
                onChange={setLineX}
              />
              {lineByTime ? (
                <>
                  <div>
                    <label htmlFor={`${baseId}-lb`} className="text-[13px] font-medium text-slate-700">
                      Kelompokkan per
                    </label>
                    <select
                      id={`${baseId}-lb`}
                      value={bucket}
                      onChange={(e) => setBucket(e.target.value as 'auto' | TimeBucket)}
                      className={selectClass}
                    >
                      <option value="auto">Otomatis</option>
                      {(Object.keys(BUCKET_LABELS) as TimeBucket[]).map((b) => (
                        <option key={b} value={b}>
                          {BUCKET_LABELS[b][0].toUpperCase() + BUCKET_LABELS[b].slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <AggregationSelect id={`${baseId}-la`} value={lineAgg} onChange={setLineAgg} />
                </>
              ) : (
                <Hint>Tanpa kolom tanggal, baris digambar sesuai urutan aslinya.</Hint>
              )}
            </>
          )}

          {type === 'SCATTER' && (
            <>
              <ColumnSelect id={`${baseId}-sx`} label="Sumbu mendatar" value={xScatter} columns={numeric} onChange={setScatterX} />
              <ColumnSelect id={`${baseId}-sy`} label="Sumbu tegak" value={yScatter} columns={numeric} onChange={setScatterY} />
              <Hint>Setiap titik adalah satu baris data.</Hint>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

const selectClass =
  'mt-1.5 h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-slate-500">{children}</p>;
}

function ColumnSelect({
  id,
  label,
  value,
  columns,
  none,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  columns: readonly ColumnSchema[];
  none?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-medium text-slate-700">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        {none !== undefined && <option value="">{none}</option>}
        {none === undefined && columns.length === 0 && <option value="">Tidak ada kolom angka</option>}
        {columns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({TYPE_STYLES[c.type].label.toLowerCase()})
          </option>
        ))}
      </select>
    </div>
  );
}

function AggregationSelect({ id, value, onChange }: { id: string; value: Aggregation; onChange: (v: Aggregation) => void }) {
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-medium text-slate-700">
        Cara menghitung
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as Aggregation)} className={selectClass}>
        <option value="SUM">Total</option>
        <option value="MEAN">Rata-rata</option>
        <option value="COUNT">Jumlah baris</option>
      </select>
    </div>
  );
}

/** One plain sentence on what the chart covers, including anything that was left out. */
function describeResult(result: ChartDataResult): string {
  const skipped = result.missingCount > 0 ? ` ${formatNumber(result.missingCount, 0)} baris kosong dilewati.` : '';
  switch (result.type) {
    case 'BAR':
      return result.otherCategoriesCount > 0
        ? `${formatNumber(result.displayedCategories, 0)} kategori teratas, ${formatNumber(result.otherCategoriesCount, 0)} lainnya digabung.${skipped}`
        : `${formatNumber(result.totalCategories, 0)} kategori.${skipped}`;
    case 'HISTOGRAM':
      return `${formatNumber(result.validCount, 0)} baris${result.isConstant ? ', semuanya bernilai sama' : ''}.${skipped}`;
    case 'LINE':
      return result.isSampled
        ? `${formatNumber(result.displayedPoints, 0)} titik contoh dari ${formatNumber(result.totalPoints, 0)} baris.${skipped}`
        : `${formatNumber(result.validCount, 0)} baris${result.timeBucket ? ` dalam ${formatNumber(result.displayedPoints, 0)} ${BUCKET_LABELS[result.timeBucket]}` : ''}.${skipped}`;
    case 'SCATTER':
      return result.isSampled
        ? `${formatNumber(result.displayedPoints, 0)} titik contoh dari ${formatNumber(result.validCount, 0)} baris.${skipped}`
        : `${formatNumber(result.validCount, 0)} baris.${skipped}`;
  }
}

function ChartTable({ result }: { result: ChartDataResult }) {
  let head: [string, string];
  let rows: [string, string][];
  switch (result.type) {
    case 'BAR':
      head = [result.xColumn, AGGREGATION_LABELS[result.aggregation]];
      rows = result.data.map((d) => [d.category, formatNumber(d.value)]);
      break;
    case 'HISTOGRAM':
      head = [`Rentang ${result.column}`, 'Jumlah baris'];
      rows = result.bins.map((b) => [`${formatNumber(b.binStart)} – ${formatNumber(b.binEnd)}`, formatNumber(b.count, 0)]);
      break;
    case 'LINE':
      head = [result.xColumn ?? 'Baris', result.aggregation === 'COUNT' ? 'Jumlah baris' : result.yColumn];
      rows = result.data.slice(0, PREVIEW_ROWS).map((p) => [String(p.x), p.y === null ? '—' : formatNumber(p.y)]);
      break;
    case 'SCATTER':
      head = [result.xColumn, result.yColumn];
      rows = result.data.slice(0, PREVIEW_ROWS).map((p) => [formatNumber(p.x), formatNumber(p.y)]);
  }

  return (
    <details className="group mt-4 border-t border-border pt-3">
      <summary className="w-fit cursor-pointer rounded text-[13px] font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40">
        Lihat angkanya
      </summary>
      <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-border">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">{head[0]}</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">{head[1]}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map(([a, b], i) => (
              <tr key={i}>
                <td className="px-3 py-1.5 text-slate-800">{a}</td>
                <td className="px-3 py-1.5 text-right font-mono text-xs tabular-nums text-slate-800">{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
