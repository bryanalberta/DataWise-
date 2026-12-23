'use client';

import { useEffect, useRef, useState } from 'react';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import type { WorkerCalculateStatsSuccessResponse } from '@/types';

/** Quality statistics of the active dataset, computed once in the worker and kept in the store. */
export function useQualityStats(enabled = true) {
  const activeDataset = useDatasetStore((s) => s.activeDataset);
  const stats = useDatasetStore((s) => s.dataQualityStats);
  const setStats = useDatasetStore((s) => s.setDataQualityStats);
  const busy = useDatasetStore((s) => s.isProcessing);
  const [failure, setFailure] = useState<{ dataset: unknown; message: string } | null>(null);
  const inFlight = useRef<unknown>(null);

  const error = failure && failure.dataset === activeDataset ? failure.message : null;

  useEffect(() => {
    if (!enabled || !activeDataset || stats || busy || error || inFlight.current === activeDataset) return;
    inFlight.current = activeDataset;
    const { promise } = workerClient.executeTask('CALCULATE_STATS', {
      datasetId: activeDataset.id,
      columns: activeDataset.columns,
      options: { treatWhitespaceAsMissing: true },
    });
    promise
      .then((payload) => {
        const res = payload as WorkerCalculateStatsSuccessResponse['payload'];
        // The dataset may have been cleaned or replaced while this ran.
        if (useDatasetStore.getState().activeDataset === activeDataset) setStats(res.stats);
      })
      .catch((err: Error) => {
        if (err.message !== 'Task Cancelled') {
          setFailure({ dataset: activeDataset, message: err.message || 'Kualitas data gagal dihitung.' });
        }
      })
      .finally(() => {
        if (inFlight.current === activeDataset) inFlight.current = null;
      });
  }, [enabled, activeDataset, stats, busy, error, setStats]);

  return { stats, error, retry: () => setFailure(null) };
}
