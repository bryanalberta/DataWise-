'use client';

import { useCallback, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import { createSampleFile, SampleDatasetId } from '@/lib/sample-datasets';

/**
 * Loads a bundled sample dataset through the regular import pipeline.
 * The file is queued in the store; the dropzone on the home page picks it up,
 * so samples get exactly the same parsing, inference and validation as uploads.
 * Callers outside the home page navigate to "/" themselves after queueing.
 */
export function useSampleLoader() {
  const requestImport = useDatasetStore((s) => s.requestImport);
  const setError = useDatasetStore((s) => s.setError);
  const [loadingId, setLoadingId] = useState<SampleDatasetId | null>(null);

  const loadSample = useCallback(
    async (id: SampleDatasetId) => {
      setLoadingId(id);
      try {
        const file = await createSampleFile(id);
        requestImport(file);
        return true;
      } catch (error) {
        setError((error as Error).message || 'Gagal menyiapkan dataset contoh.');
        return false;
      } finally {
        setLoadingId(null);
      }
    },
    [requestImport, setError]
  );

  return { loadSample, loadingId };
}
