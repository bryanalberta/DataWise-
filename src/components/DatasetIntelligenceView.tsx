'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, ChartColumnBig, ChartLine, ChartScatter, ChartColumn, Check, Eraser, Info, ScanSearch, Sigma, TriangleAlert } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge, StatusBadgeVariant } from '@/components/common/StatusBadge';
import { Panel } from '@/components/workspace/HomeDashboard';
import { Skeleton } from '@/components/ui/skeleton';
import { getRoleLabel } from '@/lib/dataset-intelligence';
import { formatNumber, formatPercent } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import type { AnalysisRecommendation, Dataset, DatasetIntelligenceResult, IntelligenceConfidence } from '@/types';

export interface DatasetIntelligenceViewProps {
  readonly _testDataset?: Dataset | null;
  readonly _testIntelligence?: DatasetIntelligenceResult | null;
}

const CONFIDENCE: Record<IntelligenceConfidence, { label: string; variant: StatusBadgeVariant }> = {
  HIGH: { label: 'Tinggi', variant: 'success' },
  MEDIUM: { label: 'Sedang', variant: 'warning' },
  LOW: { label: 'Rendah', variant: 'neutral' },
};

function RecommendationIcon({ rec }: { rec: AnalysisRecommendation }) {
  const props = { className: 'mt-0.5 h-4 w-4 shrink-0 text-slate-500', strokeWidth: 1.8 };
  if (rec.type === 'CLEANING') return <Eraser {...props} />;
  if (rec.type === 'ANALYSIS') return <Sigma {...props} />;
  if (rec.chartType === 'LINE') return <ChartLine {...props} />;
  if (rec.chartType === 'SCATTER') return <ChartScatter {...props} />;
  if (rec.chartType === 'HISTOGRAM') return <ChartColumn {...props} />;
  return <ChartColumnBig {...props} />;
}

export function DatasetIntelligenceView({ _testDataset, _testIntelligence }: DatasetIntelligenceViewProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;
  const { datasetIntelligence, setDatasetIntelligence, requestChart } = store;
  const [failure, setFailure] = useState<{ dataset: Dataset; message: string } | null>(null);

  // The store drops its copy whenever the dataset changes or is cleaned, so what is there is current.
  const intelligence =
    _testIntelligence ?? (datasetIntelligence?.datasetId === activeDataset?.id ? datasetIntelligence : null);
  const error = failure?.dataset === activeDataset ? failure?.message : null;

  const compute = useCallback(
    (dataset: Dataset) => {
      const { promise, taskId } = workerClient.executeTask('ANALYZE_DATASET_INTELLIGENCE', { datasetId: dataset.id });
      promise
        .then((res) => {
          if (useDatasetStore.getState().activeDataset !== dataset) return;
          setDatasetIntelligence((res as { intelligence: DatasetIntelligenceResult }).intelligence);
        })
        .catch((err: Error) => {
          if (err.message !== 'Task Cancelled') setFailure({ dataset, message: err.message || 'Analisis gagal dijalankan.' });
        });
      return () => workerClient.cancelTask(taskId);
    },
    [setDatasetIntelligence]
  );

  useEffect(() => {
    if (!activeDataset || intelligence || error) return;
    return compute(activeDataset);
  }, [activeDataset, intelligence, error, compute]);

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader title="Insight Dataset" description="Jenis dataset, temuan penting, dan grafik yang layak dibuat." />
        <EmptyState
          title="Belum Ada Dataset yang Dimuat"
          description="Unggah CSV atau Excel di Beranda. DataWise akan mengenali jenis datanya dan menyarankan langkah berikutnya."
          icon={<ScanSearch />}
          actionText="Muat Dataset di Beranda"
        />
      </div>
    );
  }

  const header = (
    <PageHeader title="Insight Dataset" description="Dugaan otomatis berdasarkan nama kolom dan isinya. Periksa kembali sebelum dipakai." />
  );

  if (error) {
    return (
      <div className="space-y-5">
        {header}
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-card p-5">
          <p className="flex items-start gap-3 text-sm text-slate-700">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            {error}
          </p>
          <button
            type="button"
            onClick={() => setFailure(null)}
            className="h-9 rounded-lg border border-input px-3.5 text-sm font-medium text-slate-800 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  if (!intelligence) {
    return (
      <div className="space-y-5" role="status" aria-label="Menganalisis dataset">
        {header}
        <Skeleton className="h-44 w-full rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const { typeInference, columnProfiles, keyFindings, recommendations } = intelligence;
  const confidence = CONFIDENCE[typeInference.confidence];
  const th = 'border-b border-border bg-slate-50 px-4 py-2.5 font-medium text-slate-600 whitespace-nowrap';
  const td = 'border-b border-border px-4 py-2.5 align-top group-hover:bg-slate-50';

  return (
    <div className="space-y-4">
      <div className="mb-5">{header}</div>

      <section className="grid gap-6 rounded-xl border border-border bg-card p-5 shadow-xs lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
        <div>
          <p className="text-sm text-slate-500">Dataset ini tampaknya berisi</p>
          <h2 className="mt-1 text-2xl leading-tight tracking-[-0.02em] text-slate-900 text-balance">{typeInference.label}</h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-slate-600">{typeInference.description}</p>
          <div className="mt-3">
            <StatusBadge variant={confidence.variant} dot>
              Keyakinan {confidence.label.toLowerCase()}
            </StatusBadge>
          </div>
        </div>
        <div className="space-y-2 text-sm lg:pt-6">
          {typeInference.supportingFactors.map((factor) => (
            <p key={factor} className="flex items-start gap-2.5 text-slate-700">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {factor}
            </p>
          ))}
          {typeInference.caveats?.map((caveat) => (
            <p key={caveat} className="flex items-start gap-2.5 text-slate-700">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              {caveat}
            </p>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Yang bisa dicoba" flush>
          <ul className="divide-y divide-border border-t border-border">
            {recommendations.map((rec) => (
              <li key={rec.id}>
                <Link
                  href={rec.targetRoute}
                  onClick={() => rec.chartConfigSuggestion && requestChart(rec.chartConfigSuggestion)}
                  className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 sm:px-5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
                >
                  <RecommendationIcon rec={rec} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-900">{rec.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-500">{rec.questionAnswered}</span>
                  </span>
                  <ArrowRight className="ml-auto mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Temuan penting" flush>
          {keyFindings.length === 0 ? (
            <p className="border-t border-border px-4 py-4 text-sm text-slate-500 sm:px-5">Tidak ada hal mencolok di dataset ini.</p>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {keyFindings.map((f) => (
                <li key={f.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  {f.severity === 'INFO' ? (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.8} />
                  ) : (
                    <TriangleAlert
                      className={`mt-0.5 h-4 w-4 shrink-0 ${f.severity === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600'}`}
                      strokeWidth={1.8}
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-medium text-slate-900">{f.title}</h3>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{f.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Arti setiap kolom" flush>
        <div className="overflow-x-auto overflow-y-hidden border-t border-border">
          <table className="-mb-px w-full border-separate border-spacing-0 text-left text-[13px]">
            <thead>
              <tr>
                <th scope="col" className={th}>Kolom</th>
                <th scope="col" className={th}>Kemungkinan berisi</th>
                <th scope="col" className={th}>Keyakinan</th>
                <th scope="col" className={`${th} text-right`}>Nilai unik</th>
                <th scope="col" className={`${th} text-right`}>Kosong</th>
                <th scope="col" className={th}>Alasan</th>
              </tr>
            </thead>
            <tbody>
              {columnProfiles.map((col) => (
                <tr key={col.columnId} className="group">
                  <td className={`${td} whitespace-nowrap font-medium text-slate-900`}>
                    <span className="flex items-center gap-2" title={TYPE_STYLES[col.inferredType].label}>
                      <span className={`h-2 w-2 rounded-[3px] ${TYPE_STYLES[col.inferredType].swatch}`} aria-hidden="true" />
                      <span className="max-w-[220px] truncate">{col.columnName}</span>
                    </span>
                  </td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{col.roleLabel || getRoleLabel(col.role)}</td>
                  <td className={`${td} whitespace-nowrap text-slate-700`}>{CONFIDENCE[col.confidence].label}</td>
                  <td className={`${td} text-right font-mono text-xs leading-5 tabular-nums text-slate-700`}>
                    {formatNumber(col.evidence?.uniqueCount ?? 0, 0)}
                  </td>
                  <td className={`${td} text-right font-mono text-xs leading-5 tabular-nums ${col.evidence?.nullCount ? 'text-amber-700' : 'text-slate-400'}`}>
                    {formatPercent((col.evidence?.nullRatio ?? 0) * 100)}
                  </td>
                  <td className={`${td} min-w-[280px] text-slate-500`}>{col.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
