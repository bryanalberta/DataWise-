'use client';

import React from 'react';
import { Loader2, Play } from 'lucide-react';
import { SAMPLE_DATASETS } from '@/lib/sample-datasets';
import { formatNumber } from '@/lib/format';
import { useSampleLoader } from './useSampleLoader';
import { useDatasetStore } from '@/store/dataset-store';

/** Three bundled datasets, each picked to show off a different part of the workflow. */
export function SampleDatasetPicker() {
  const { loadSample, loadingId } = useSampleLoader();
  const isProcessing = useDatasetStore((s) => s.isProcessing);

  return (
    <ul className="divide-y divide-border border-t border-border">
      {SAMPLE_DATASETS.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => void loadSample(s.id)}
            disabled={isProcessing || loadingId !== null}
            className="group flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-60 transition-colors sm:px-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-900">{s.title}</span>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-500 text-pretty">{s.description}</span>
              <span className="mt-1.5 block font-mono text-xs tabular-nums text-slate-500">
                {formatNumber(s.rows, 0)} baris × {s.columns} kolom
              </span>
            </span>
            <span className="mt-0.5 flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-input px-2 text-xs font-medium text-slate-700 group-hover:border-brand group-hover:text-brand">
              {loadingId === s.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              Muat
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
