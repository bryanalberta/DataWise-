'use client';

import { useEffect, useState } from 'react';
import { workerClient } from '@/lib/worker-client';
import type { ChartConfig, ChartDataResult, Dataset } from '@/types';

export interface ChartDataState {
  result: ChartDataResult | null;
  error: string | null;
  loading: boolean;
}

/**
 * Asks the worker for chart data whenever the dataset or config changes.
 * The previous result stays available while the next one is computed, so charts
 * dim instead of flashing. Pass a memoised config.
 */
export function useChartData(dataset: Dataset | null, config: ChartConfig | null, enabled = true): ChartDataState {
  const [answer, setAnswer] = useState<{ config: ChartConfig; dataset: Dataset; result: ChartDataResult | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!enabled || !dataset || !config) return;
    let live = true;
    const { promise, taskId } = workerClient.executeTask('GENERATE_CHART_DATA', { datasetId: dataset.id, config });
    promise
      .then((res) => {
        if (live) setAnswer({ config, dataset, result: (res as { chartResult: ChartDataResult }).chartResult, error: null });
      })
      .catch((err: Error) => {
        if (live && err.message !== 'Task Cancelled') {
          setAnswer({ config, dataset, result: null, error: err.message || 'Grafik gagal dihitung.' });
        }
      });
    return () => {
      live = false;
      workerClient.cancelTask(taskId);
    };
  }, [dataset, config, enabled]);

  const current = answer !== null && answer.config === config && answer.dataset === dataset;
  return {
    result: answer?.dataset.id === dataset?.id ? (answer?.result ?? null) : null,
    error: current ? answer.error : null,
    loading: enabled && Boolean(dataset && config) && !current,
  };
}
