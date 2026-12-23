'use client';

import React, { useId, useState } from 'react';
import { AlertCircle, Check, Download, Loader2 } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/common/PageHeader';
import { downloadFileBlob, sanitizeFileName, sanitizeSheetName } from '@/lib/export-engine';
import { formatNumber } from '@/lib/format';
import { workerClient } from '@/lib/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import type { Dataset, ExportFormat } from '@/types';

const FORMATS: { value: ExportFormat; title: string; text: string }[] = [
  { value: 'CSV', title: 'CSV (Comma-Separated)', text: 'Teks biasa. Bisa dibuka hampir semua aplikasi, termasuk Python, R, dan SPSS.' },
  { value: 'XLSX', title: 'Microsoft Excel (.xlsx)', text: 'Angka tetap angka, dan nol di depan nomor telepon tidak hilang.' },
];

const controlClass =
  'mt-1.5 h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';
const labelClass = 'text-[13px] font-medium text-slate-700';

export interface ExportStudioProps {
  readonly _testDataset?: Dataset | null;
}

export function ExportStudio({ _testDataset }: ExportStudioProps = {}) {
  const store = useDatasetStore();
  const activeDataset = _testDataset !== undefined ? _testDataset : store.activeDataset;
  const activeRecipe = store.activeRecipe;

  const [format, setFormat] = useState<ExportFormat>('CSV');
  const [customFileName, setCustomFileName] = useState<string>('');
  const [csvDelimiter, setCsvDelimiter] = useState<',' | ';' | '\t'>(',');
  const [includeBom, setIncludeBom] = useState<boolean>(true);
  const [sheetName, setSheetName] = useState<string>('Data Aktif');

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const baseId = useId();

  if (!activeDataset) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Ekspor Dataset"
          description="Unduh data yang sudah dirapikan sebagai CSV atau Excel."
        />
        <EmptyState
          title="Belum ada dataset yang dimuat"
          description="Unggah berkas CSV atau Excel di Beranda, lalu unduh hasilnya di sini."
          icon={<Download />}
        />
      </div>
    );
  }

  // Hitung nama file default dari dataset aktif
  const baseRawName = activeDataset.name.replace(/\.[^/.]+$/, '');
  const recipeSuffix = activeRecipe.length > 0 ? '_bersih' : '';
  const defaultBaseName = `${sanitizeFileName(baseRawName)}${recipeSuffix}`;
  const effectiveBaseName = customFileName.trim() ? sanitizeFileName(customFileName.trim()) : defaultBaseName;
  const finalFileName = `${effectiveBaseName}.${format.toLowerCase()}`;

  const handleExport = async () => {
    try {
      setIsExporting(true);
      setExportError(null);
      setExportSuccess(null);

      // Jalankan ekspor di Web Worker tanpa memindahkan seluruh memori ke UI thread
      const { promise } = workerClient.executeTask('EXPORT_DATASET', {
        datasetId: activeDataset.id,
        options: {
          format,
          fileName: effectiveBaseName,
          delimiter: csvDelimiter,
          includeBom,
          sheetName: sanitizeSheetName(sheetName.trim() || 'Data Aktif'),
        },
      });

      const result = (await promise) as {
        format: ExportFormat;
        fileName: string;
        mimeType: string;
        buffer: ArrayBuffer;
        rowCount: number;
        columnCount: number;
      };

      // Unduh file langsung di browser
      downloadFileBlob(result.buffer, result.fileName, result.mimeType);

      setExportSuccess(`${result.fileName} tersimpan, ${formatNumber(result.rowCount, 0)} baris.`);
    } catch (err: unknown) {
      const error = err as Error;
      setExportError(error.message || 'Terjadi kesalahan saat memproses ekspor berkas.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Ekspor Dataset" description="Unduh data dalam keadaan sekarang, termasuk hasil pembersihan." />

      <div className="grid max-w-4xl overflow-hidden rounded-xl border border-border bg-card shadow-xs md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-6 p-4 sm:p-6">
          <fieldset>
            <legend className={labelClass}>Format</legend>
            <div className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border">
              {FORMATS.map((f) => (
                <label key={f.value} className={`flex cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors ${format === f.value ? 'bg-teal-50' : 'hover:bg-slate-50'}`}>
                  <input type="radio" name={`${baseId}-format`} checked={format === f.value} onChange={() => setFormat(f.value)} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{f.title}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-500">{f.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor={`${baseId}-filename`} className={labelClass}>Nama berkas</label>
            <input
              type="text"
              id={`${baseId}-filename`}
              value={customFileName}
              onChange={(e) => setCustomFileName(e.target.value)}
              placeholder={defaultBaseName}
              className={controlClass}
            />
          </div>

          {format === 'CSV' ? (
            <>
              <div>
                <label htmlFor={`${baseId}-delimiter`} className={labelClass}>Pemisah kolom</label>
                <select
                  id={`${baseId}-delimiter`}
                  value={csvDelimiter}
                  onChange={(e) => setCsvDelimiter(e.target.value as ',' | ';' | '\t')}
                  className={controlClass}
                >
                  <option value=",">Koma (paling umum)</option>
                  <option value=";">Titik koma (Excel berbahasa Indonesia)</option>
                  <option value={'\t'}>Tab</option>
                </select>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
                <input type="checkbox" checked={includeBom} onChange={(e) => setIncludeBom(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Siapkan untuk Excel
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-500">
                    Menambahkan penanda UTF-8 agar huruf beraksen dan simbol tidak rusak.
                  </span>
                </span>
              </label>
            </>
          ) : (
            <div>
              <label htmlFor={`${baseId}-sheetname`} className={labelClass}>Nama sheet</label>
              <input
                type="text"
                id={`${baseId}-sheetname`}
                value={sheetName}
                maxLength={31}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="Data Aktif"
                className={controlClass}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col border-t border-border bg-slate-50 p-4 sm:p-6 md:border-l md:border-t-0">
          <p className="break-all font-mono text-[13px] text-slate-900">{finalFileName}</p>
          <dl className="mt-4 space-y-2 text-sm">
            {[
              ['Baris', formatNumber(activeDataset.rowCount, 0)],
              ['Kolom', formatNumber(activeDataset.columnCount, 0)],
              ['Pembersihan', activeRecipe.length > 0 ? `${activeRecipe.length} langkah` : 'Belum ada'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-slate-500">{k}</dt>
                <dd className="tabular-nums text-slate-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 md:mt-auto md:pt-6">
            {exportSuccess && (
              <p role="status" className="mb-3 flex items-start gap-2 text-[13px] text-emerald-700">
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 break-words">{exportSuccess}</span>
              </p>
            )}
            {exportError && (
              <p role="alert" className="mb-3 flex items-start gap-2 text-[13px] text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {exportError}
              </p>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {isExporting ? 'Menyiapkan berkas…' : `Unduh Dataset (${format})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
