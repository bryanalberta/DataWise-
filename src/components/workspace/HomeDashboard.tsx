'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ChartView, chartHeight, measureLabel } from '@/components/charts/ChartView';
import { useChartData } from '@/components/charts/useChartData';
import { NAV_ITEMS } from '@/components/AppSidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { pickCategory, pickDate, pickMetric } from '@/lib/column-picks';
import { BUCKET_LABELS } from '@/lib/date-utils';
import { formatNumber, formatPercent } from '@/lib/format';
import { useDatasetStore } from '@/store/dataset-store';
import type { ChartConfig, Dataset } from '@/types';

/** First look at a freshly loaded dataset: two charts picked from the columns, then what to do next. */
export function HomeDashboard({ dataset, live, children }: { dataset: Dataset; live: boolean; children?: React.ReactNode }) {
  const preview = useDatasetStore((s) => s.datasetPreview);
  const stats = useDatasetStore((s) => s.dataQualityStats);
  const recipe = useDatasetStore((s) => s.activeRecipe);

  const { date, metric, category } = useMemo(
    () => ({
      date: pickDate(dataset.columns),
      metric: pickMetric(dataset.columns),
      category: pickCategory(dataset.columns, preview),
    }),
    [dataset.columns, preview]
  );

  const mainConfig = useMemo<ChartConfig | null>(() => {
    if (!metric) return null;
    return date
      ? { type: 'LINE', yColumn: metric.id, xColumn: date.id, timeBucket: 'auto', aggregation: 'SUM' }
      : { type: 'HISTOGRAM', column: metric.id, bins: 24 };
  }, [date, metric]);
  const sideConfig = useMemo<ChartConfig | null>(
    () => (category ? { type: 'BAR', xColumn: category.id, aggregation: 'COUNT', maxCategories: 8 } : null),
    [category]
  );

  const main = useChartData(dataset, mainConfig, live);
  const side = useChartData(dataset, sideConfig, live);

  const mainTitle =
    main.result?.type === 'LINE' && main.result.timeBucket
      ? `${measureLabel('SUM', metric?.name ?? '')} per ${BUCKET_LABELS[main.result.timeBucket]}`
      : `Sebaran ${metric?.name}`;

  const dirty = stats ? stats.duplicateOccurrences + stats.totalEffectiveMissing : 0;
  const incomplete = (stats?.columnStats ?? [])
    .filter((c) => c.effectiveMissingCount > 0)
    .sort((a, b) => b.effectiveMissingCount - a.effectiveMissingCount);
  const columnName = (id: string) => dataset.columns.find((c) => c.id === id)?.name ?? id;

  return (
    <>
      {(metric || category) && (
        <div className={`grid gap-4 ${metric && category ? 'lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]' : ''}`}>
          {metric && (
            <Panel title={mainTitle}>
              {main.result ? <ChartView result={main.result} height={280} /> : <ChartWait failed={main.error} />}
            </Panel>
          )}
          {category && (
            <Panel title={`Jumlah baris per ${category.name}`}>
              {side.result ? <ChartView result={side.result} height={chartHeight(side.result, 280)} /> : <ChartWait failed={side.error} />}
            </Panel>
          )}
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
        <Panel title="Kolom yang belum lengkap">
          {!stats ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-5 w-full rounded" />
              ))}
            </div>
          ) : incomplete.length === 0 ? (
            <p className="text-sm text-slate-500">Semua kolom terisi penuh.</p>
          ) : (
            <ul className="space-y-3">
              {incomplete.slice(0, 5).map((c) => (
                <li key={c.columnId} className="text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-slate-800">{columnName(c.columnId)}</span>
                    <span className="shrink-0 tabular-nums text-slate-500">
                      {formatNumber(c.effectiveMissingCount, 0)} kosong ({formatPercent(c.effectiveMissingPercentage)})
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <div className="h-full rounded-full bg-chart-2" style={{ width: `${Math.max(1, c.effectiveMissingPercentage)}%` }} />
                  </div>
                </li>
              ))}
              {incomplete.length > 5 && (
                <li className="text-[13px] text-slate-500">dan {incomplete.length - 5} kolom lain</li>
              )}
            </ul>
          )}
        </Panel>
        {children}
        </div>

        <Panel title="Langkah berikutnya" flush>
          <ul className="divide-y divide-border border-t border-border">
            {dirty > 0 && (
              <NextStep
                id="pembersihan"
                text={`Rapikan ${[
                  stats!.duplicateOccurrences > 0 && `${formatNumber(stats!.duplicateOccurrences, 0)} baris duplikat`,
                  stats!.totalEffectiveMissing > 0 && `${formatNumber(stats!.totalEffectiveMissing, 0)} sel kosong`,
                ]
                  .filter(Boolean)
                  .join(' dan ')}`}
              />
            )}
            <NextStep id="insight" />
            <NextStep id="dataset" />
            <NextStep id="profiling" />
            <NextStep id="analisis" />
            {recipe.length > 0 && <NextStep id="ekspor" text="Unduh data yang sudah dirapikan" />}
          </ul>
        </Panel>
      </div>
    </>
  );
}

export function Panel({
  title,
  description,
  action,
  flush,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** Let the content touch the card edges (lists, tables). */
  flush?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-slate-900 text-pretty">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{description}</p>}
        </div>
        {action}
      </div>
      <div className={flush ? '' : 'px-4 pb-5 sm:px-5'}>{children}</div>
    </section>
  );
}

function ChartWait({ failed }: { failed: string | null }) {
  return failed ? (
    <p className="flex h-[240px] items-center justify-center text-sm text-slate-500">{failed}</p>
  ) : (
    <Skeleton className="h-[260px] w-full rounded-lg" />
  );
}

function NextStep({ id, text }: { id: string; text?: string }) {
  const item = NAV_ITEMS.find((n) => n.id === id)!;
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        className="group flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors sm:px-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
      >
        <Icon className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.8} />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-slate-900">{item.label}</span>
          <span className="block truncate text-[13px] text-slate-500">{text ?? item.hint}</span>
        </span>
        <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}
