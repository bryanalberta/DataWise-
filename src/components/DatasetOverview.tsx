'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge, StatusBadgeVariant } from '@/components/common/StatusBadge';
import { useQualityStats } from '@/components/workspace/useQualityStats';
import { formatBytes, formatNumber, formatPercent } from '@/lib/format';
import { getQualityFigures } from '@/lib/quality-score';
import { TYPE_ORDER, TYPE_STYLES } from '@/lib/type-styles';
import { useDatasetStore } from '@/store/dataset-store';
import type { Dataset, DataType } from '@/types';

type StoreState = ReturnType<typeof useDatasetStore.getState>;

const INTEGRITY: Record<NonNullable<Dataset['integrityStatus']>, { label: string; variant: StatusBadgeVariant }> = {
  VALID: { label: 'Struktur Valid', variant: 'success' },
  WARNING: { label: 'Peringatan Struktural', variant: 'warning' },
  INVALID: { label: 'Struktur Tidak Valid', variant: 'destructive' },
  UNKNOWN: { label: 'Struktur Belum Diketahui', variant: 'neutral' },
};

export function StatCell({
  label,
  value,
  children,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 bg-card p-4 sm:p-5">
      <p className="truncate text-sm text-slate-500">{label}</p>
      <p className="mt-1.5 truncate text-2xl leading-tight tracking-[-0.02em] tabular-nums text-slate-900 sm:text-[28px]">{value}</p>
      {children && <div className="mt-2 text-[13px] text-slate-500">{children}</div>}
    </div>
  );
}

/** Cells of one card, separated by hairlines. */
export function StatStrip({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs lg:grid-cols-4 ${className}`}>
      {children}
    </div>
  );
}

export function DatasetOverview({ _testState }: { _testState?: Partial<StoreState> }) {
  const storeState = useDatasetStore();
  const state = _testState || storeState;
  const { stats } = useQualityStats(!_testState);

  const error = state.error as string | null;
  const activeDataset = state.activeDataset as Dataset | null;

  // With a dataset on screen, a failed import is reported beside the file picker instead.
  if (error && !activeDataset) {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        <div>
          <p className="text-sm font-medium text-rose-800">Kesalahan Analisis</p>
          <p className="mt-0.5 text-sm leading-relaxed text-rose-700">{error}</p>
        </div>
      </div>
    );
  }

  if (state.isProcessing) {
    return (
      <div role="status">
        <StatStrip>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-3 bg-card p-5">
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-7 w-24 rounded" />
            </div>
          ))}
        </StatStrip>
        <p className="mt-2 text-[13px] text-slate-500">{state.processingMessage || 'Menghitung ringkasan…'}</p>
      </div>
    );
  }

  if (!activeDataset) {
    return (
      <p className="text-sm text-slate-500">
        Belum Ada Metrik Dataset. Ringkasan muncul setelah berkas dimuat.
      </p>
    );
  }

  const integrity = INTEGRITY[activeDataset.integrityStatus ?? 'UNKNOWN'] ?? INTEGRITY.UNKNOWN;
  const typeCounts = new Map<DataType, number>();
  for (const c of activeDataset.columns) typeCounts.set(c.type, (typeCounts.get(c.type) ?? 0) + 1);
  const types = TYPE_ORDER.filter((t) => typeCounts.has(t));
  const quality = stats ? getQualityFigures(stats, activeDataset.columnCount) : null;
  const pending = <span className="text-slate-300">–</span>;

  return (
    <section aria-label={`Ringkasan ${activeDataset.name}`}>
      <StatStrip>
        <StatCell label="Baris" value={formatNumber(activeDataset.rowCount, 0)}>
          {activeDataset.estimatedMemoryBytes !== undefined ? `${formatBytes(activeDataset.estimatedMemoryBytes)} di memori` : null}
        </StatCell>
        <StatCell label="Kolom" value={formatNumber(activeDataset.columnCount, 0)}>
          {types.length > 0 && (
            <>
              <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                {types.map((t) => (
                  <span key={t} className={TYPE_STYLES[t].swatch} style={{ flexGrow: typeCounts.get(t) }} />
                ))}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                {types.map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-[3px] ${TYPE_STYLES[t].swatch}`} aria-hidden="true" />
                    {typeCounts.get(t)} {TYPE_STYLES[t].label.toLowerCase()}
                  </li>
                ))}
              </ul>
            </>
          )}
        </StatCell>
        <StatCell label="Sel terisi" value={quality ? formatPercent(100 - quality.missingPct) : pending}>
          {stats &&
            (stats.totalEffectiveMissing > 0
              ? `${formatNumber(stats.totalEffectiveMissing, 0)} dari ${formatNumber(quality!.totalCells, 0)} sel kosong`
              : 'Tidak ada sel kosong')}
        </StatCell>
        <StatCell label="Baris duplikat" value={stats ? formatNumber(stats.duplicateOccurrences, 0) : pending}>
          {quality && (stats!.duplicateOccurrences > 0 ? `${formatPercent(quality.duplicatePct)} dari semua baris` : 'Semua baris unik')}
        </StatCell>
      </StatStrip>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-slate-500">
        <StatusBadge variant={integrity.variant} dot>
          {integrity.label}
        </StatusBadge>
        {activeDataset.hasHeader === false ? 'Berkas dibaca tanpa baris header.' : 'Baris pertama dipakai sebagai nama kolom.'}
      </div>
    </section>
  );
}
