'use client';

import React, { useState } from 'react';
import type { ColumnFilter, ColumnSchema, GridDistribution } from '@/types';
import { formatNumber } from '@/lib/format';

export interface DistributionStripProps {
  distribution: GridDistribution | undefined;
  columns: readonly ColumnSchema[];
  columnId: string;
  filter: ColumnFilter | undefined;
  onColumnChange: (columnId: string) => void;
  onRangeChange: (range: [string, string] | null) => void;
}

/** Bars above the table. Click one, or drag across several, to filter the rows to that range. */
export function DistributionStrip({
  distribution,
  columns,
  columnId,
  filter,
  onColumnChange,
  onRangeChange,
}: DistributionStripProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);

  const bins = distribution?.columnId === columnId ? distribution.bins : [];
  const peak = Math.max(1, ...bins.map((b) => b.count));
  const isTime = distribution?.kind === 'time';

  const [min, max] = filter?.operator === 'between' ? (filter.values ?? ['', '']) : ['', ''];
  const inFilter = (from: string, to: string) => {
    if (min === '' && max === '') return true;
    if (isTime) return (min === '' || to >= min) && (max === '' || from <= max);
    return (min === '' || Number(to) >= Number(min)) && (max === '' || Number(from) <= Number(max));
  };
  const inDrag = (i: number) =>
    anchor !== null && hover !== null && i >= Math.min(anchor, hover) && i <= Math.max(anchor, hover);

  const commit = (i: number) => {
    if (anchor === null) return;
    const from = bins[Math.min(anchor, i)].from;
    const to = bins[Math.max(anchor, i)].to;
    setAnchor(null);
    onRangeChange(from === min && to === max ? null : [from, to]);
  };

  const hovered = hover !== null ? bins[hover] : undefined;

  return (
    <div className="border-b border-border px-3 sm:px-4 pt-3 pb-2">
      <div className="flex items-center justify-between gap-3 text-xs">
        <label className="flex min-w-0 items-center gap-1 text-slate-500">
          Sebaran baris menurut
          <select
            value={columnId}
            onChange={(e) => onColumnChange(e.target.value)}
            className="min-w-0 max-w-[180px] cursor-pointer truncate rounded bg-transparent py-0.5 font-medium text-slate-900 hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 [&>option]:bg-popover"
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <span className="truncate tabular-nums text-slate-500" aria-live="off">
          {hovered ? (
            <>
              {hovered.label} <span className="font-medium text-slate-900">{formatNumber(hovered.count, 0)} baris</span>
            </>
          ) : (
            <span className="hidden sm:inline">Klik atau seret batang untuk memfilter</span>
          )}
        </span>
      </div>

      <div
        className="mt-2 flex h-14 items-stretch gap-px"
        onPointerLeave={() => {
          setHover(null);
          setAnchor(null);
        }}
      >
        {bins.map((b, i) => (
          <button
            key={b.from}
            type="button"
            tabIndex={-1}
            aria-label={`${b.label}: ${b.count} baris`}
            onPointerDown={(e) => {
              // Touch captures the pointer on press, which would hide the bars it is dragged over.
              if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              setAnchor(i);
              setHover(i);
            }}
            onPointerEnter={() => setHover(i)}
            onPointerUp={() => commit(i)}
            className={`relative min-w-0 flex-1 cursor-pointer rounded-[2px] ${inDrag(i) ? 'bg-teal-100' : 'hover:bg-slate-100'}`}
          >
            <span
              className={`absolute inset-x-0 bottom-0 rounded-t-[2px] transition-[height,background-color] duration-200 ${
                inFilter(b.from, b.to) ? 'bg-chart-1' : 'bg-slate-300'
              }`}
              style={{ height: b.count === 0 ? 0 : `${Math.max(4, (b.count / peak) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      {bins.length > 0 && (
        <div className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-500">
          <span>{bins[0].label}</span>
          <span>{bins[bins.length - 1].label}</span>
        </div>
      )}
    </div>
  );
}
