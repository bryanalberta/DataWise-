'use client';

import React from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import { DataCleaningStudio } from '@/components/DataCleaningStudio';
import { Eraser } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';

export interface PembersihanPageProps {
  _testDataset?: import('@/types').Dataset | null;
}

export default function PembersihanPage({ _testDataset }: PembersihanPageProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Pembersihan Data"
          description="Isi sel kosong, buang duplikat, dan rapikan teks. Data asli tetap utuh."
        />
        <EmptyState
          title="Belum Ada Dataset yang Dimuat"
          description="Unggah berkas CSV atau Excel di Beranda untuk mulai merapikannya."
          icon={<Eraser />}
        />
      </div>
    );
  }

  return <DataCleaningStudio _testDataset={_testDataset} />;
}
