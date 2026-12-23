'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { DataQualitySummary } from '@/components/DataQualitySummary';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/workspace/HomeDashboard';
import { formatNumber, formatPercent } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';
import { useDatasetStore } from '@/store/dataset-store';

export interface ProfilingPageProps {
  _testDataset?: import('@/types').Dataset | null;
}

export default function ProfilingPage({ _testDataset }: ProfilingPageProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;
  const stats = store.dataQualityStats;

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader title="Profiling & Kualitas Data" description="Temukan sel kosong, spasi tersembunyi, dan baris duplikat." />
        <EmptyState
          title="Belum Ada Dataset untuk Profiling"
          description="Unggah dataset di Beranda untuk memeriksa kelengkapan dan duplikasinya."
          icon={<ShieldCheck />}
        />
      </div>
    );
  }

  const sampleOf = (id: string, name: string): string => {
    for (const row of store.datasetPreview) {
      const v = row[id] ?? row[name];
      if (v !== null && v !== undefined && String(v).trim() !== '') return String(v);
    }
    return '—';
  };

  const th = 'border-b border-border bg-slate-50 px-4 py-2.5 font-medium text-slate-600 whitespace-nowrap';
  const td = 'border-b border-border px-4 py-2.5 whitespace-nowrap group-hover:bg-slate-50';

  return (
    <div className="space-y-5">
      <PageHeader title="Profiling & Kualitas Data" description={`Seberapa lengkap dan bersih ${activeDataset.name}, kolom demi kolom.`} />

      <DataQualitySummary dataset={activeDataset} _testDataset={_testDataset} />

      <Panel title="Skema & Profil Tipe Kolom" description="Tipe dikenali dari isinya dan bisa diubah di halaman Dataset." flush>
        <div className="overflow-x-auto border-t border-border">
          <table className="-mb-px w-full border-separate border-spacing-0 text-left text-[13px]">
            <thead>
              <tr>
                <th scope="col" className={th}>Kolom</th>
                <th scope="col" className={th}>Tipe</th>
                <th scope="col" className={`${th} text-right`}>Terisi</th>
                <th scope="col" className={`${th} text-right`}>Kosong</th>
                <th scope="col" className={`${th} text-right`}>Hanya spasi</th>
                <th scope="col" className={`${th} text-right`} title="Seberapa banyak nilai yang cocok dengan tipe ini">Kecocokan tipe</th>
                <th scope="col" className={th}>Contoh isi</th>
              </tr>
            </thead>
            <tbody>
              {activeDataset.columns.map((col) => {
                const s = stats?.columnStats.find((c) => c.columnId === col.id || c.columnId === col.name);
                const filled = s ? 100 - s.effectiveMissingPercentage : 100;
                const sample = sampleOf(col.id, col.name);
                return (
                  <tr key={col.id} className="group">
                    <td className={`${td} font-medium text-slate-900`}>
                      <span className="flex items-center gap-2">
                        <span className="max-w-[220px] truncate" title={col.name}>{col.name}</span>
                        {col.profile?.isIdentifier && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-normal text-slate-600" title="Setiap baris punya nilai berbeda, seperti nomor transaksi">
                            Kode unik
                          </span>
                        )}
                      </span>
                    </td>
                    <td className={`${td} text-slate-700`}>
                      <span className="flex items-center gap-2" title={col.profile?.regionalFormat ?? undefined}>
                        <span className={`h-2 w-2 rounded-[3px] ${TYPE_STYLES[col.type].swatch}`} aria-hidden="true" />
                        {TYPE_STYLES[col.type].label}
                      </span>
                    </td>
                    <td className={`${td} text-right`}>
                      <span className="inline-flex items-center gap-2.5">
                        <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden="true">
                          <span className={`block h-full rounded-full ${filled === 100 ? 'bg-chart-1' : 'bg-chart-2'}`} style={{ width: `${filled}%` }} />
                        </span>
                        <span className="w-12 font-mono text-xs tabular-nums text-slate-800">{s ? formatPercent(filled) : '–'}</span>
                      </span>
                    </td>
                    <Figure value={s?.nativeMissingCount} className={td} />
                    <Figure value={s?.whitespaceCount} className={td} />
                    <td className={`${td} text-right font-mono text-xs tabular-nums text-slate-600`}>
                      {col.profile ? formatPercent(col.profile.confidenceScore, 0) : '–'}
                    </td>
                    <td className={`${td} max-w-[200px] truncate font-mono text-xs text-slate-600`} title={sample}>{sample}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Figure({ value, className }: { value: number | undefined; className: string }) {
  return (
    <td className={`${className} text-right font-mono text-xs tabular-nums ${value ? 'font-medium text-amber-700' : 'text-slate-400'}`}>
      {value === undefined ? '–' : formatNumber(value, 0)}
    </td>
  );
}
