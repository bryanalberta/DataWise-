'use client';

import React from 'react';
import { FileDropzone } from '@/components/FileDropzone';
import { DatasetOverview } from '@/components/DatasetOverview';
import { PageHeader } from '@/components/common/PageHeader';
import { HomeDashboard, Panel } from '@/components/workspace/HomeDashboard';
import { SampleDatasetPicker } from '@/components/workspace/SampleDatasetPicker';
import { WORKFLOW_STAGES } from '@/components/AppSidebar';
import { useDatasetStore } from '@/store/dataset-store';

export interface HomePageProps {
  _testDataset?: import('@/types').Dataset | null;
}

const STAGE_COPY: Record<string, string> = {
  muat: 'Pemisah kolom dan tipe data dikenali otomatis.',
  pahami: 'Lihat kualitas data dan statistik tiap kolom.',
  rapikan: 'Setiap perubahan bisa dibatalkan, data asli tetap utuh.',
  sajikan: 'Simpan grafik sebagai PNG atau data sebagai CSV dan Excel.',
};

export default function Home({ _testDataset }: HomePageProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Selamat datang di DataWise"
          description="Buka CSV atau Excel, periksa kualitasnya, rapikan, lalu buat grafiknya. Semua berjalan di browser Anda."
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <FileDropzone />
          <div id="contoh" className="scroll-mt-20">
            <Panel title="Belum punya berkas?" description="Coba dengan salah satu dataset contoh." flush>
              <SampleDatasetPicker />
            </Panel>
          </div>
        </div>

        <ol className="grid gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STAGES.map((stage, i) => (
            <li key={stage.id}>
              <p className="text-sm font-medium text-slate-900">
                <span className="mr-2 font-mono text-xs text-slate-400">{i + 1}</span>
                {stage.label}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{STAGE_COPY[stage.id]}</p>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title={activeDataset.name} className="mb-5" />
      <DatasetOverview _testState={_testDataset !== undefined ? { activeDataset } : undefined} />
      <HomeDashboard dataset={activeDataset} live={_testDataset === undefined}>
        <FileDropzone />
      </HomeDashboard>
    </div>
  );
}
