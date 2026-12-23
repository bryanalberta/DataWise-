'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowRight, Check, Columns3, CopyMinus, Loader2, PaintBucket, PencilLine, RotateCcw, Rows3, Space, Undo2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/workspace/HomeDashboard';
import { useQualityStats } from '@/components/workspace/useQualityStats';
import { formatNumber, isYearLikeName } from '@/lib/format';
import { createRecipeStepId } from '@/lib/recipe-engine';
import { TYPE_STYLES } from '@/lib/type-styles';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import type { ColumnSchema, Dataset, ImputationMethod, RecipePreviewResult, RecipeStep } from '@/types';

export type CleaningTab =
  | 'DROP_MISSING'
  | 'IMPUTE_MISSING'
  | 'DROP_DUPLICATES'
  | 'TRIM_WHITESPACE'
  | 'RENAME_COLUMN'
  | 'DROP_COLUMN';

export interface DataCleaningStudioProps {
  _testDataset?: Dataset | null;
}

const OPERATIONS: { tab: CleaningTab; label: string; description: string; icon: React.ElementType }[] = [
  { tab: 'IMPUTE_MISSING', label: 'Isi Sel Kosong', description: 'Ganti sel kosong di satu kolom dengan rata-rata, median, modus, atau nilai pilihan Anda.', icon: PaintBucket },
  { tab: 'DROP_MISSING', label: 'Hapus Baris Kosong', description: 'Buang baris yang punya sel kosong.', icon: Rows3 },
  { tab: 'DROP_DUPLICATES', label: 'Hapus Duplikat', description: 'Buang baris yang isinya sama persis di semua kolom. Baris pertama tetap disimpan.', icon: CopyMinus },
  { tab: 'TRIM_WHITESPACE', label: 'Rapikan Spasi', description: 'Buang spasi di awal dan akhir teks, supaya " Bandung" dan "Bandung" dihitung sama.', icon: Space },
  { tab: 'RENAME_COLUMN', label: 'Ganti Nama Kolom', description: 'Ubah nama kolom tanpa mengubah isinya.', icon: PencilLine },
  { tab: 'DROP_COLUMN', label: 'Hapus Kolom', description: 'Buang satu kolom beserta isinya.', icon: Columns3 },
];

const METHOD_LABELS: Record<ImputationMethod, string> = {
  Mean: 'Rata-rata',
  Median: 'Median',
  Mode: 'Nilai terbanyak',
  FixedValue: 'Nilai pilihan sendiri',
};

const controlClass =
  'mt-1.5 h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';
const labelClass = 'text-[13px] font-medium text-slate-700';

export function DataCleaningStudio({ _testDataset }: DataCleaningStudioProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;
  const {
    datasetPreview,
    activeRecipe,
    updateActiveDatasetAfterCleaning,
  } = store;

  const [activeTab, setActiveTab] = useState<CleaningTab>('IMPUTE_MISSING');

  // --- Form States ---
  // Drop Missing
  const [dropMissingMode, setDropMissingMode] = useState<'all' | 'custom'>('all');
  const [dropMissingColumns, setDropMissingColumns] = useState<string[]>([]);

  // Impute Missing
  const [imputeColumn, setImputeColumn] = useState<string>('');
  const [imputeMethod, setImputeMethod] = useState<ImputationMethod>('Median');
  const [fixedValueInput, setFixedValueInput] = useState<string>('');

  // Trim Whitespace
  const [trimMode, setTrimMode] = useState<'all' | 'custom'>('all');
  const [trimColumns, setTrimColumns] = useState<string[]>([]);

  // Rename Column
  const [renameTarget, setRenameTarget] = useState<string>('');
  const [renameNewName, setRenameNewName] = useState<string>('');

  // Drop Column
  const [dropTarget, setDropTarget] = useState<string>('');

  // --- Live Preview & Action States ---
  // The answer is stored with the form it belongs to, so an outdated preview can never enable the button.
  const [preview, setPreview] = useState<{ form: () => RecipeStep | null; result: RecipePreviewResult } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(null);

  // --- Reset Modal State ---
  const [showResetModal, setShowResetModal] = useState<boolean>(false);
  const [isResetting, setIsResetting] = useState<boolean>(false);

  const [deletingStepId, setDeletingStepId] = useState<string | null>(null);

  const [, startTransition] = useTransition();

  // Unique IDs for accessibility
  const imputeColId = useId();
  const imputeMethodId = useId();
  const fixedValId = useId();
  const renameTargetId = useId();
  const renameNewNameId = useId();
  const dropTargetId = useId();

  const columns = useMemo(() => activeDataset?.columns || [], [activeDataset?.columns]);
  const { stats } = useQualityStats(_testDataset === undefined);

  // Derived effective target columns with automatic fallback
  const missingOf = useCallback(
    (columnId: string) => stats?.columnStats.find((s) => s.columnId === columnId)?.nativeMissingCount ?? 0,
    [stats]
  );
  // Start at a column that actually has something to fill.
  const effectiveImputeColumn = useMemo(() => {
    if (imputeColumn && columns.some((c) => c.id === imputeColumn)) return imputeColumn;
    const incomplete = columns.filter((c) => missingOf(c.id) > 0);
    const pool = incomplete.length > 0 ? incomplete : columns;
    return (pool.find((c) => c.type === 'Numeric') ?? pool[0])?.id ?? '';
  }, [columns, imputeColumn, missingOf]);
  // Mean and median only exist for numbers.
  const effectiveImputeMethod: ImputationMethod =
    columns.find((c) => c.id === effectiveImputeColumn)?.type !== 'Numeric' && (imputeMethod === 'Mean' || imputeMethod === 'Median')
      ? 'Mode'
      : imputeMethod;

  const effectiveRenameTarget = useMemo(() => {
    if (renameTarget && columns.some((c) => c.id === renameTarget)) return renameTarget;
    return columns[0]?.id || '';
  }, [columns, renameTarget]);

  const effectiveRenameNewName = useMemo(() => {
    if (renameNewName !== '') return renameNewName;
    const col = columns.find((c) => c.id === effectiveRenameTarget);
    return col?.name || '';
  }, [columns, effectiveRenameTarget, renameNewName]);

  const effectiveDropTarget = useMemo(() => {
    if (dropTarget && columns.some((c) => c.id === dropTarget)) return dropTarget;
    return columns[0]?.id || '';
  }, [columns, dropTarget]);

  // Bangun objek RecipeStep saat ini untuk dievaluasi preview
  const buildCurrentStep = useCallback((): RecipeStep | null => {
    if (!activeDataset) return null;
    const names = (ids: string[]) => ids.map((id) => columns.find((c) => c.id === id)?.name ?? id).join(', ');
    // "Only these columns" with nothing ticked must not quietly mean "all columns".
    if (activeTab === 'DROP_MISSING' && dropMissingMode === 'custom' && dropMissingColumns.length === 0) return null;
    if (activeTab === 'TRIM_WHITESPACE' && trimMode === 'custom' && trimColumns.length === 0) return null;

    switch (activeTab) {
      case 'DROP_MISSING':
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'DROP_MISSING',
          targetColumns:
            dropMissingMode === 'custom' && dropMissingColumns.length > 0
              ? dropMissingColumns
              : undefined,
          description:
            dropMissingMode === 'custom' && dropMissingColumns.length > 0
              ? `Hapus baris yang kosong di ${names(dropMissingColumns)}`
              : 'Hapus baris yang punya sel kosong',
        };

      case 'IMPUTE_MISSING': {
        const col = columns.find((c) => c.id === effectiveImputeColumn);
        const colName = col ? col.name : effectiveImputeColumn;
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'IMPUTE_MISSING',
          targetColumn: effectiveImputeColumn,
          method: effectiveImputeMethod,
          fixedValue: effectiveImputeMethod === 'FixedValue' ? fixedValueInput : undefined,
          description: `Isi sel kosong di ${colName} dengan ${
            effectiveImputeMethod === 'FixedValue' ? `"${fixedValueInput}"` : METHOD_LABELS[effectiveImputeMethod].toLowerCase()
          }`,
        };
      }

      case 'DROP_DUPLICATES':
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'DROP_DUPLICATES',
          description: 'Hapus baris duplikat',
        };

      case 'TRIM_WHITESPACE':
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'TRIM_WHITESPACE',
          targetColumns:
            trimMode === 'custom' && trimColumns.length > 0 ? trimColumns : undefined,
          description:
            trimMode === 'custom' && trimColumns.length > 0
              ? `Rapikan spasi di ${names(trimColumns)}`
              : 'Rapikan spasi di semua kolom teks',
        };

      case 'RENAME_COLUMN': {
        const col = columns.find((c) => c.id === effectiveRenameTarget);
        const oldName = col ? col.name : effectiveRenameTarget;
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'RENAME_COLUMN',
          targetColumn: effectiveRenameTarget,
          newName: effectiveRenameNewName.trim(),
          description: `Ganti nama ${oldName} menjadi ${effectiveRenameNewName.trim()}`,
        };
      }

      case 'DROP_COLUMN': {
        const col = columns.find((c) => c.id === effectiveDropTarget);
        const colName = col ? col.name : effectiveDropTarget;
        return {
          id: createRecipeStepId(),
          timestamp: Date.now(),
          type: 'DROP_COLUMN',
          targetColumn: effectiveDropTarget,
          description: `Hapus kolom ${colName}`,
        };
      }

      default:
        return null;
    }
  }, [
    activeDataset,
    activeTab,
    dropMissingMode,
    dropMissingColumns,
    columns,
    effectiveImputeColumn,
    effectiveImputeMethod,
    fixedValueInput,
    trimMode,
    trimColumns,
    effectiveRenameTarget,
    effectiveRenameNewName,
    effectiveDropTarget,
  ]);

  // Live impact calculation via Web Worker whenever form or activeTab changes
  useEffect(() => {
    if (!activeDataset) return;

    const step = buildCurrentStep();
    if (!step) return;

    let isMounted = true;

    const { promise, taskId } = workerClient.executeTask('PREVIEW_RECIPE_STEP', {
      datasetId: activeDataset.id,
      step,
    });

    promise
      .then((res: unknown) => {
        if (!isMounted) return;
        setPreview({ form: buildCurrentStep, result: (res as { preview: RecipePreviewResult }).preview });
      })
      .catch((err: Error) => {
        if (!isMounted) return;
        setPreview({
          form: buildCurrentStep,
          result: { canApply: false, impactedRows: 0, impactedCells: 0, summaryMessage: err.message, error: err.message },
        });
      });

    return () => {
      isMounted = false;
      workerClient.cancelTask(taskId);
    };
  }, [activeDataset, buildCurrentStep]);

  const previewResult = preview?.form === buildCurrentStep ? preview.result : null;

  // Terapkan langkah pembersihan
  const handleApplyStep = async () => {
    if (!activeDataset || !previewResult || !previewResult.canApply) return;

    const step = buildCurrentStep();
    if (!step) return;

    setIsApplying(true);
    setActionError(null);
    setActionSuccessMessage(null);

    try {
      const { promise } = workerClient.executeTask('APPLY_RECIPE', {
        datasetId: activeDataset.id,
        step,
      });

      const res = (await promise) as {
        updatedDataset: Dataset;
        previewData: readonly Record<string, unknown>[];
        recipe: readonly RecipeStep[];
        impactEstimate: number;
      };

      startTransition(() => {
        updateActiveDatasetAfterCleaning(res.updatedDataset, res.previewData, res.recipe);
        setActionSuccessMessage(`${step.description}: selesai.`);
      });

      setTimeout(() => {
        setActionSuccessMessage(null);
      }, 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menerapkan langkah pembersihan.';
      setActionError(msg);
    } finally {
      setIsApplying(false);
    }
  };

  // Hapus satu langkah dari Recipe Log (Worker menghitung ulang dari snapshot asli)
  const handleRemoveStep = async (stepId: string) => {
    if (!activeDataset) return;

    setDeletingStepId(stepId);
    setActionError(null);
    setActionSuccessMessage(null);

    try {
      const { promise } = workerClient.executeTask('REMOVE_RECIPE_STEP', {
        datasetId: activeDataset.id,
        stepId,
      });

      const res = (await promise) as {
        updatedDataset: Dataset;
        previewData: readonly Record<string, unknown>[];
        recipe: readonly RecipeStep[];
      };

      startTransition(() => {
        updateActiveDatasetAfterCleaning(res.updatedDataset, res.previewData, res.recipe);
        setActionSuccessMessage('Langkah dibatalkan. Data dihitung ulang dari berkas asli.');
      });

      setTimeout(() => {
        setActionSuccessMessage(null);
      }, 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membatalkan langkah recipe.';
      setActionError(msg);
    } finally {
      setDeletingStepId(null);
    }
  };

  // Reset ke data asli 100%
  const handleResetRecipe = async () => {
    if (!activeDataset) return;

    setIsResetting(true);
    setActionError(null);

    try {
      const { promise } = workerClient.executeTask('RESET_RECIPE', {
        datasetId: activeDataset.id,
      });

      const res = (await promise) as {
        updatedDataset: Dataset;
        previewData: readonly Record<string, unknown>[];
        recipe: readonly RecipeStep[];
      };

      startTransition(() => {
        updateActiveDatasetAfterCleaning(res.updatedDataset, res.previewData, res.recipe);
        setShowResetModal(false);
        setActionSuccessMessage('Data kembali seperti berkas asli.');
      });

      setTimeout(() => {
        setActionSuccessMessage(null);
      }, 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mereset ke data asli.';
      setActionError(msg);
    } finally {
      setIsResetting(false);
    }
  };

  const selectedColSchema = columns.find((c) => c.id === effectiveImputeColumn);
  const operation = OPERATIONS.find((o) => o.tab === activeTab)!;
  const pending: Partial<Record<CleaningTab, number>> = {
    IMPUTE_MISSING: stats?.totalNativeMissing,
    DROP_DUPLICATES: stats?.duplicateOccurrences,
  };
  const nothingPicked =
    (activeTab === 'DROP_MISSING' && dropMissingMode === 'custom' && dropMissingColumns.length === 0) ||
    (activeTab === 'TRIM_WHITESPACE' && trimMode === 'custom' && trimColumns.length === 0);

  const resetDialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (showResetModal) resetDialogRef.current?.showModal();
    else resetDialogRef.current?.close();
  }, [showResetModal]);

  if (!activeDataset) return null;

  // Renaming or dropping a column always changes something; the other steps may find nothing to fix.
  const nothingToChange =
    activeTab !== 'RENAME_COLUMN' &&
    activeTab !== 'DROP_COLUMN' &&
    previewResult !== null &&
    previewResult.impactedRows === 0 &&
    previewResult.impactedCells === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pembersihan Data"
        description={`${activeDataset.name}, ${formatNumber(activeDataset.rowCount, 0)} baris dan ${activeDataset.columnCount} kolom. Data asli tetap utuh, jadi setiap langkah bisa dibatalkan.`}
      />

      {actionError && (
        <p role="alert" className="flex items-start gap-2.5 rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {actionError}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs md:grid md:grid-cols-[208px_minmax(0,1fr)]">
          <div
            className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border p-1.5 md:flex-col md:border-b-0 md:border-r"
            role="tablist"
            aria-label="Jenis pembersihan"
          >
            {OPERATIONS.map(({ tab, label, icon: Icon }) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                  activeTab === tab ? 'bg-accent font-medium text-slate-900' : 'text-slate-600 hover:bg-accent/60 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${activeTab === tab ? 'text-brand' : ''}`} strokeWidth={1.8} />
                {label}
                {Boolean(pending[tab]) && (
                  <span className="ml-auto pl-1 font-mono text-xs font-normal tabular-nums text-amber-700">{formatNumber(pending[tab]!, 0)}</span>
                )}
              </button>
            ))}
          </div>

          <div className="flex min-h-[340px] flex-col p-4 sm:p-6">
            <h2 className="text-base font-medium text-slate-900">{operation.label}</h2>
            <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-slate-500">{operation.description}</p>

            <div className="mt-5 max-w-lg flex-1 space-y-4">
              {activeTab === 'DROP_MISSING' && (
                <ColumnScope
                  allLabel="Kosong di kolom mana pun"
                  custom={dropMissingMode === 'custom'}
                  onCustomChange={(custom) => setDropMissingMode(custom ? 'custom' : 'all')}
                  columns={columns}
                  selected={dropMissingColumns}
                  onSelect={setDropMissingColumns}
                  countOf={missingOf}
                />
              )}

              {activeTab === 'IMPUTE_MISSING' && (
                <>
                  <div>
                    <label htmlFor={imputeColId} className={labelClass}>Kolom</label>
                    <select id={imputeColId} value={effectiveImputeColumn} onChange={(e) => setImputeColumn(e.target.value)} className={controlClass}>
                      {columns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({missingOf(c.id) > 0 ? `${formatNumber(missingOf(c.id), 0)} kosong` : 'lengkap'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={imputeMethodId} className={labelClass}>Isi dengan</label>
                    <select
                      id={imputeMethodId}
                      value={effectiveImputeMethod}
                      onChange={(e) => setImputeMethod(e.target.value as ImputationMethod)}
                      className={controlClass}
                    >
                      {(Object.keys(METHOD_LABELS) as ImputationMethod[])
                        .filter((m) => selectedColSchema?.type === 'Numeric' || (m !== 'Mean' && m !== 'Median'))
                        .map((m) => (
                          <option key={m} value={m}>{METHOD_LABELS[m]}</option>
                        ))}
                    </select>
                  </div>
                  {effectiveImputeMethod === 'FixedValue' && (
                    <div>
                      <label htmlFor={fixedValId} className={labelClass}>Nilai pengganti</label>
                      {selectedColSchema?.type === 'Boolean' ? (
                        <select id={fixedValId} value={fixedValueInput} onChange={(e) => setFixedValueInput(e.target.value)} className={controlClass}>
                          <option value="">Pilih nilai</option>
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : (
                        <input
                          id={fixedValId}
                          type={selectedColSchema?.type === 'Numeric' ? 'number' : 'text'}
                          step="any"
                          value={fixedValueInput}
                          onChange={(e) => setFixedValueInput(e.target.value)}
                          placeholder={selectedColSchema?.type === 'Numeric' ? '0' : 'Tidak diketahui'}
                          className={controlClass}
                        />
                      )}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'TRIM_WHITESPACE' && (
                <ColumnScope
                  allLabel="Semua kolom teks"
                  custom={trimMode === 'custom'}
                  onCustomChange={(custom) => setTrimMode(custom ? 'custom' : 'all')}
                  columns={columns.filter((c) => c.type === 'Text' || c.type === 'Categorical' || c.type === 'DateTime')}
                  selected={trimColumns}
                  onSelect={setTrimColumns}
                />
              )}

              {activeTab === 'RENAME_COLUMN' && (
                <>
                  <div>
                    <label htmlFor={renameTargetId} className={labelClass}>Kolom</label>
                    <select
                      id={renameTargetId}
                      value={effectiveRenameTarget}
                      onChange={(e) => {
                        setRenameTarget(e.target.value);
                        setRenameNewName(columns.find((c) => c.id === e.target.value)?.name ?? '');
                      }}
                      className={controlClass}
                    >
                      {columns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={renameNewNameId} className={labelClass}>Nama baru</label>
                    <input id={renameNewNameId} type="text" value={effectiveRenameNewName} onChange={(e) => setRenameNewName(e.target.value)} className={controlClass} />
                  </div>
                </>
              )}

              {activeTab === 'DROP_COLUMN' && (
                <div>
                  <label htmlFor={dropTargetId} className={labelClass}>Kolom</label>
                  <select id={dropTargetId} value={effectiveDropTarget} onChange={(e) => setDropTarget(e.target.value)} className={controlClass}>
                    {columns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({TYPE_STYLES[c.type].label.toLowerCase()})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* What will happen, next to the button that makes it happen */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
              <p className="min-h-10 min-w-0 flex-1 basis-60 text-sm leading-relaxed text-slate-700" aria-live="polite">
                {actionSuccessMessage ? (
                  <span className="flex items-start gap-2 text-emerald-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" />
                    {actionSuccessMessage}
                  </span>
                ) : nothingPicked ? (
                  'Pilih minimal satu kolom.'
                ) : previewResult ? (
                  previewResult.error || previewResult.summaryMessage
                ) : (
                  <span className="text-slate-500">Menghitung dampaknya…</span>
                )}
              </p>
              <button
                type="button"
                disabled={isApplying || !previewResult?.canApply || nothingToChange}
                onClick={handleApplyStep}
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {isApplying && <Loader2 className="h-4 w-4 animate-spin" />}
                {isApplying ? 'Menerapkan…' : 'Terapkan'}
              </button>
            </div>
          </div>
        </section>

        <Panel
          title="Riwayat langkah"
          flush
          action={
            activeRecipe.length > 0 && (
              <button
                type="button"
                onClick={() => setShowResetModal(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded text-[13px] font-medium text-slate-600 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Kembali ke asli
              </button>
            )
          }
        >
          {activeRecipe.length === 0 ? (
            <p className="px-4 pb-5 text-[13px] leading-relaxed text-slate-500 sm:px-5">
              Belum ada perubahan. Langkah yang Anda terapkan tercatat di sini dan bisa dibatalkan satu per satu.
            </p>
          ) : (
            <ol className="max-h-[420px] divide-y divide-border overflow-y-auto border-t border-border">
              {activeRecipe.map((step, i) => (
                <li key={step.id} className="flex items-start gap-3 py-3 pl-4 pr-2 sm:pl-5">
                  <span className="w-4 shrink-0 font-mono text-xs leading-5 tabular-nums text-slate-400">{i + 1}</span>
                  <span className="min-w-0 flex-1 break-words text-[13px] leading-5 text-slate-800">{step.description}</span>
                  <button
                    type="button"
                    disabled={deletingStepId !== null}
                    onClick={() => handleRemoveStep(step.id)}
                    title="Batalkan langkah ini"
                    aria-label={`Batalkan langkah ${i + 1}: ${step.description}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-accent hover:text-slate-900 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                  >
                    {deletingStepId === step.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      {datasetPreview.length > 0 && (
        <Panel
          title="Hasil sejauh ini"
          description="Lima baris pertama."
          flush
          action={
            <Link href="/dataset" className="inline-flex shrink-0 items-center gap-1 rounded text-[13px] font-medium text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50">
              Buka tabel <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        >
          <div className="overflow-x-auto overflow-y-hidden border-t border-border">
            <table className="-mb-px w-full border-separate border-spacing-0 text-left text-[13px]">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className={`whitespace-nowrap border-b border-border bg-slate-50 px-4 py-2 font-medium text-slate-600 ${c.type === 'Numeric' ? 'text-right' : ''}`}>
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datasetPreview.slice(0, 5).map((row, i) => (
                  <tr key={i}>
                    {columns.map((c) => {
                      const val = row[c.id];
                      const empty = val === null || val === undefined || val === '';
                      return (
                        <td key={c.id} className={`max-w-[260px] truncate whitespace-nowrap border-b border-border px-4 py-2 ${c.type === 'Numeric' ? 'text-right font-mono text-xs tabular-nums' : ''} ${empty ? 'text-xs text-slate-400' : 'text-slate-800'}`}>
                          {empty ? 'kosong' : c.type === 'Numeric' && Number.isFinite(Number(val)) && !isYearLikeName(c.name) ? formatNumber(Number(val), 4) : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <dialog
        ref={resetDialogRef}
        onClose={() => setShowResetModal(false)}
        aria-labelledby="reset-title"
        className="m-auto w-[min(420px,calc(100vw-32px))] rounded-xl border border-border bg-card p-6 text-slate-900 shadow-xl backdrop:bg-black/50"
      >
        <h2 id="reset-title" className="text-lg font-medium">Kembali ke data asli?</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {formatNumber(activeRecipe.length, 0)} langkah pembersihan akan dibuang dan tidak bisa dikembalikan.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowResetModal(false)}
            className="h-9 rounded-lg px-3.5 text-sm font-medium text-slate-700 hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isResetting}
            onClick={handleResetRecipe}
            className="h-9 rounded-lg bg-destructive px-3.5 text-sm font-medium text-white hover:bg-destructive/85 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-destructive/50"
          >
            {isResetting ? 'Mengembalikan…' : 'Buang semua langkah'}
          </button>
        </div>
      </dialog>
    </div>
  );
}

interface ColumnScopeProps {
  allLabel: string;
  custom: boolean;
  onCustomChange: (custom: boolean) => void;
  columns: readonly ColumnSchema[];
  selected: string[];
  onSelect: (ids: string[]) => void;
  countOf?: (columnId: string) => number;
}

/** "Every column" or a hand-picked list. */
function ColumnScope({ allLabel, custom, onCustomChange, columns, selected, onSelect, countOf }: ColumnScopeProps) {
  const name = useId();
  return (
    <fieldset>
      <legend className={labelClass}>Berlaku untuk</legend>
      <div className="mt-2 space-y-2">
        {[
          { value: false, label: allLabel },
          { value: true, label: 'Kolom tertentu saja' },
        ].map((o) => (
          <label key={o.label} className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-800">
            <input type="radio" name={name} checked={custom === o.value} onChange={() => onCustomChange(o.value)} className="h-4 w-4" />
            {o.label}
          </label>
        ))}
      </div>
      {custom && (
        <div className="mt-3 grid max-h-52 gap-x-4 overflow-y-auto rounded-lg border border-border px-3 py-2 sm:grid-cols-2">
          {columns.map((c) => (
            <label key={c.id} className="flex h-8 cursor-pointer items-center gap-2.5 text-[13px] text-slate-800">
              <input
                type="checkbox"
                checked={selected.includes(c.id)}
                onChange={(e) => onSelect(e.target.checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))}
                className="h-3.5 w-3.5 shrink-0"
              />
              <span className="truncate" title={c.name}>{c.name}</span>
              {countOf && countOf(c.id) > 0 && (
                <span className="ml-auto font-mono text-xs tabular-nums text-amber-700">{formatNumber(countOf(c.id), 0)}</span>
              )}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
