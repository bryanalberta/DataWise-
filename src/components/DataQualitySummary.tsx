'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { StatCell, StatStrip } from '@/components/DatasetOverview';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Skeleton } from '@/components/ui/skeleton';
import { useQualityStats } from '@/components/workspace/useQualityStats';
import { formatNumber, formatPercent } from '@/lib/format';
import { getQualityFigures } from '@/lib/quality-score';
import type { Dataset } from '@/types';

export interface DataQualitySummaryProps {
  _testDataset?: Dataset | null;
  dataset?: Dataset | null;
}

const LEVELS = {
  good: { label: 'Baik', variant: 'success' },
  fair: { label: 'Cukup', variant: 'warning' },
  poor: { label: 'Perlu dirapikan', variant: 'destructive' },
} as const;

/** Four headline quality figures. The per-column detail lives in the table below it. */
export function DataQualitySummary({ _testDataset, dataset }: DataQualitySummaryProps) {
  const active = _testDataset ?? dataset;
  const { stats, error, retry } = useQualityStats(_testDataset === undefined);

  if (!active) return null;

  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-card p-5">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h2 className="text-base font-medium text-slate-900">Kualitas data gagal dihitung</h2>
            <p className="mt-0.5 text-sm text-slate-600">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={retry}
          className="h-9 rounded-lg border border-input px-3.5 text-sm font-medium text-slate-800 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!stats) {
    return (
      <StatStrip>
        {['Skor kualitas', 'Sel kosong', 'Hanya berisi spasi', 'Baris duplikat'].map((label) => (
          <StatCell key={label} label={label} value={<Skeleton className="h-8 w-20 rounded" />} />
        ))}
      </StatStrip>
    );
  }

  const figures = getQualityFigures(stats, active.columnCount);
  const level = LEVELS[figures.level];
  const needsCleaning = stats.totalEffectiveMissing > 0 || stats.duplicateOccurrences > 0;

  return (
    <div>
      <StatStrip>
        <StatCell
          label="Skor kualitas"
          value={
            <>
              {figures.score}
              <span className="text-base text-slate-400"> / 100</span>
            </>
          }
        >
          <StatusBadge variant={level.variant} dot>
            {level.label}
          </StatusBadge>
        </StatCell>
        <StatCell label="Sel kosong" value={formatNumber(stats.totalNativeMissing, 0)}>
          dari {formatNumber(figures.totalCells, 0)} sel
        </StatCell>
        <StatCell label="Hanya berisi spasi" value={formatNumber(stats.totalWhitespace, 0)}>
          {stats.totalWhitespace > 0 ? 'Tampak kosong, tetapi terhitung isi' : 'Tidak ada'}
        </StatCell>
        <StatCell label="Baris duplikat" value={formatNumber(stats.duplicateOccurrences, 0)}>
          {stats.duplicateOccurrences > 0 ? `${formatPercent(figures.duplicatePct)} dari semua baris` : 'Semua baris unik'}
        </StatCell>
      </StatStrip>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-500">
        <p>Skor = 100 − 0,7 × persen sel kosong − 0,3 × persen baris duplikat.</p>
        {needsCleaning && (
          <Link href="/pembersihan" className="inline-flex items-center gap-1 rounded font-medium text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50">
            Rapikan sekarang <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
}
