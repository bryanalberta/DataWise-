'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import { workerClient } from '@/lib/worker-client';
import { WorkerParseSuccessResponse, WorkerInspectSuccessResponse } from '@/types';
import { Upload, FileSpreadsheet, AlertTriangle, FileQuestion, RefreshCw, FolderOpen } from 'lucide-react';
import { formatBytes } from '@/lib/format';

const CSV_LIMIT = 30 * 1024 * 1024;
const EXCEL_LIMIT = 15 * 1024 * 1024;

type ImportState = 
  | 'IDLE' 
  | 'WARNING_SIZE'
  | 'SELECT_SHEET'
  | 'PROCESSING';

let fileIdCounter = 0;
const generateFileId = () => {
  fileIdCounter += 1;
  return `file-${new Date().getTime()}-${fileIdCounter}`;
};

export function FileDropzone() {
  const { setDataset, startProcessing, stopProcessing, setError, clearError, error, isProcessing, activeDataset } = useDatasetStore();
  
  const [dragActive, setDragActive] = useState(false);
  const [importState, setImportState] = useState<ImportState>('IDLE');
  
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const { importSource, setImportSource } = useDatasetStore();
  const loadedFile = importSource?.file ?? null;
  const [sheetNames, setSheetNames] = useState<readonly string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>(importSource?.sheet ?? '');
  const [delimiter, setDelimiter] = useState<string>(importSource?.delimiter ?? ''); // empty means auto
  const [hasHeader, setHasHeader] = useState<boolean>(true); // TASK-FIX-02: Baris pertama adalah header vs data
  const [isSampleMode, setIsSampleMode] = useState(importSource?.sample ?? false);
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setImportState('IDLE');
    setPendingFile(null);
    setSheetNames([]);
    setSelectedSheet('');
    setDelimiter('');
    setHasHeader(true);
    setIsSampleMode(false);
    
    if (currentTaskId) {
      workerClient.cancelTask(currentTaskId);
      setCurrentTaskId(null);
    }
    stopProcessing();
    
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const cancelImport = () => {
    resetState();
    clearError();
  };

  const getExtension = (filename: string) => {
    const parts = filename.split('.');
    return parts.length > 1 ? `.${parts.pop()?.toLowerCase()}` : '';
  };

  const processFile = (file: File) => {
    clearError();
    const ext = getExtension(file.name);
    
    if (!['.csv', '.tsv', '.xlsx', '.xls'].includes(ext)) {
      setError(`Format file tidak didukung: ${ext}. Gunakan .csv, .tsv, .xlsx, atau .xls.`);
      return;
    }
    
    if (file.size === 0) {
      setError('File kosong (0 byte). Silakan periksa kembali berkas Anda.');
      return;
    }

    setPendingFile(file);

    const isExcel = ext === '.xlsx' || ext === '.xls';
    const limit = isExcel ? EXCEL_LIMIT : CSV_LIMIT;

    if (file.size > limit) {
      setImportState('WARNING_SIZE');
    } else if (isExcel) {
      inspectExcel(file);
    } else {
      executeParse(file, '', false, delimiter, hasHeader);
    }
  };

  const inspectExcel = async (file: File) => {
    setImportState('PROCESSING');
    startProcessing('inspect', 'Menginspeksi workbook Excel...');
    
    try {
      const { promise, taskId } = workerClient.executeTask('INSPECT_FILE', {
        fileId: generateFileId(),
        file
      });
      setCurrentTaskId(taskId);
      
      const result = await promise as WorkerInspectSuccessResponse['payload'];
      
      if (result.sheetNames.length > 1) {
        setSheetNames(result.sheetNames);
        setSelectedSheet(result.sheetNames[0]);
        setImportState('SELECT_SHEET');
        stopProcessing();
      } else {
        executeParse(file, result.sheetNames[0], isSampleMode, delimiter, hasHeader);
      }
    } catch (error: unknown) {
      const err = error as Error;
      if (err.message !== 'Task Cancelled') {
        setError(err.message || 'Gagal menginspeksi file.');
      }
      setImportState('IDLE');
      stopProcessing();
    }
  };

  const executeParse = async (
    file: File, 
    targetSheet: string, 
    sample: boolean, 
    delimiterOverride?: string,
    hasHeaderOverride?: boolean
  ) => {
    const parseDelimiter = delimiterOverride !== undefined ? delimiterOverride : delimiter;
    if (delimiterOverride !== undefined) setDelimiter(parseDelimiter);

    const parseHasHeader = hasHeaderOverride !== undefined ? hasHeaderOverride : hasHeader;
    if (hasHeaderOverride !== undefined) setHasHeader(parseHasHeader);

    setImportState('PROCESSING');
    startProcessing('parse', 'Membaca dan memparsing dataset...');
    
    try {
      const { promise, taskId } = workerClient.executeTask('PARSE_FILE', {
        fileId: generateFileId(),
        file,
        options: {
          sheetName: targetSheet || undefined,
          delimiter: parseDelimiter || undefined,
          sampleLimit: sample ? 10000 : undefined,
          hasHeader: parseHasHeader
        }
      });
      setCurrentTaskId(taskId);

      const result = await promise as WorkerParseSuccessResponse['payload'];
      
      setDataset(result.dataset, result.previewData);
      setImportState('IDLE');
      stopProcessing();
      setCurrentTaskId(null);
      setPendingFile(null);
      setImportSource({ file, sheet: targetSheet, delimiter: parseDelimiter, sample });
    } catch (error: unknown) {
      const err = error as Error;
      if (err.message !== 'Task Cancelled') {
        setError(err.message || 'Gagal memparsing dataset.');
      }
      setImportState('IDLE');
      stopProcessing();
      setCurrentTaskId(null);
    }
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleWarningAction = (action: 'continue' | 'sample' | 'cancel') => {
    if (action === 'cancel') {
      cancelImport();
      return;
    }
    
    const sampleMode = action === 'sample';
    setIsSampleMode(sampleMode);
    
    if (pendingFile) {
      const ext = getExtension(pendingFile.name);
      if (ext === '.xlsx' || ext === '.xls') {
        inspectExcel(pendingFile);
      } else {
        executeParse(pendingFile, '', sampleMode, delimiter, hasHeader);
      }
    }
  };

  // Files queued from outside the dropzone (sample datasets, command palette)
  const pendingImport = useDatasetStore((s) => s.pendingImport);
  useEffect(() => {
    if (!pendingImport) return;
    const file = useDatasetStore.getState().consumePendingImport();
    if (!file) return;
    clearError();
    // Syncing with an external queue (store), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPendingFile(file);
    setSelectedSheet('');
    setIsSampleMode(false);
    executeParse(file, '', false, '', true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingImport]);

  // An import error belongs to this box. Leaving the page must not carry it into the other modules.
  useEffect(() => () => clearError(), [clearError]);

  const errorNote = error && (
    <p role="alert" className="mb-3 flex items-start gap-2.5 rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      {error}
    </p>
  );

  const selectClass =
    'h-8 bg-card border border-slate-200 text-[13px] rounded-md pl-2.5 pr-7 text-slate-700 focus:ring-2 focus:ring-brand/25 focus:border-brand outline-none transition-colors';

  // Compact dataset bar when dataset is loaded
  if (activeDataset && importState === 'IDLE' && !isProcessing) {
    const isCsv = loadedFile && (loadedFile.name.toLowerCase().endsWith('.csv') || loadedFile.name.toLowerCase().endsWith('.tsv'));

    return (
      <div>
      {errorNote}
      <div className="bg-card rounded-xl border border-slate-200 p-4 sm:px-5 shadow-xs flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <FileSpreadsheet className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-[15px] font-medium text-slate-900 truncate">{activeDataset.name}</p>
              <span className="inline-flex items-center gap-1.5 h-5 px-2 rounded-full text-[11.5px] font-medium bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200/80">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                Aktif
              </span>
            </div>
            <p className="text-[12.5px] text-slate-500 mt-0.5 tabular-nums">
              {formatBytes(activeDataset.fileSize || 0)},{' '}
              {activeDataset.availableSheets && activeDataset.availableSheets.length > 1
                ? `sheet ${activeDataset.availableSheets[0]}`
                : activeDataset.hasHeader === false
                  ? 'CSV/TSV tanpa header'
                  : 'CSV/TSV'}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2.5">
          {isCsv && (
            <>
              <label className="flex items-center gap-2 text-[13px] text-slate-500">
                Baris pertama
                <select
                  className={selectClass}
                  value={activeDataset.hasHeader !== false ? 'header' : 'data'}
                  onChange={(e) => {
                    const newHeader = e.target.value === 'header';
                    setHasHeader(newHeader);
                    if (loadedFile) {
                      executeParse(loadedFile, selectedSheet, isSampleMode, delimiter, newHeader);
                    }
                  }}
                  aria-label="Ubah mode struktur baris pertama"
                >
                  <option value="header">Berisi nama kolom</option>
                  <option value="data">Langsung data</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-[13px] text-slate-500">
                Pemisah kolom
                <select
                  className={selectClass}
                  value={importSource?.delimiter ?? ''}
                  onChange={(e) => {
                    if (loadedFile) {
                      executeParse(loadedFile, '', isSampleMode, e.target.value, activeDataset.hasHeader !== false);
                    }
                  }}
                  aria-label="Ubah pemisah kolom delimiter"
                >
                  <option value="">Otomatis</option>
                  <option value=",">Koma (,)</option>
                  <option value=";">Titik Koma (;)</option>
                  <option value={'\t'}>Tab</option>
                </select>
              </label>
            </>
          )}
          <label className="cursor-pointer h-8 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[13px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-colors focus-within:ring-2 focus-within:ring-brand/40">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Ganti berkas</span>
            <input type="file" className="sr-only" accept=".csv,.tsv,.xlsx,.xls" onChange={handleChange} ref={inputRef} />
          </label>
        </div>
      </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col">
      {errorNote}
      {importState === 'WARNING_SIZE' && pendingFile && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex items-start gap-3.5">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h3 className="text-[15px] font-medium text-amber-900">Ukuran File Besar ({formatBytes(pendingFile.size)})</h3>
              <p className="text-[13.5px] text-amber-800 leading-relaxed">
                File ini melebihi rekomendasi ukuran pemrosesan lokal (
                {pendingFile.name.endsWith('.csv') || pendingFile.name.endsWith('.tsv') ? '30 MB' : '15 MB'}). Memproses
                seluruh data dapat memperlambat browser, tergantung spesifikasi perangkat Anda.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  onClick={() => handleWarningAction('continue')}
                  className="h-8 rounded-md bg-amber-600 px-3.5 text-[13px] font-medium text-white dark:text-black hover:bg-amber-700 transition-colors"
                >
                  Lanjutkan (Penuh)
                </button>
                <button
                  onClick={() => handleWarningAction('sample')}
                  className="h-8 rounded-md border border-amber-300 bg-card px-3.5 text-[13px] font-medium text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  Muat Sampel (10k Baris)
                </button>
                <button onClick={() => handleWarningAction('cancel')} className="h-8 px-2.5 text-[13px] font-medium text-amber-800 hover:text-amber-950">
                  Batalkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {importState === 'SELECT_SHEET' && pendingFile && (
        <div className="mb-4 rounded-xl border border-border bg-card p-6 shadow-xs">
          <div className="flex items-start gap-3.5">
            <FileQuestion className="h-5 w-5 text-brand shrink-0 mt-0.5" />
            <div className="w-full">
              <h3 className="text-[15px] font-medium text-slate-900">Pilih Lembar Kerja Excel (Worksheet)</h3>
              <p className="text-[13.5px] text-slate-500 mt-1 leading-relaxed">
                Workbook &quot;{pendingFile.name}&quot; memuat beberapa sheet. Tentukan sheet yang ingin diproses:
              </p>
              <div className="mt-3.5 max-w-sm">
                <select
                  className="w-full h-9 rounded-md border border-border bg-card px-3 text-[13.5px] text-slate-800 focus:ring-2 focus:ring-brand/25 focus:border-brand outline-none"
                  value={selectedSheet}
                  onChange={(e) => setSelectedSheet(e.target.value)}
                  aria-label="Pilih worksheet Excel"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2.5 mt-4">
                <button
                  onClick={() => executeParse(pendingFile, selectedSheet, isSampleMode, delimiter, hasHeader)}
                  className="h-9 rounded-md bg-primary px-4 text-[13.5px] font-medium text-primary-foreground hover:bg-primary/85 transition-colors"
                >
                  Proses Sheet Terpilih
                </button>
                <button onClick={cancelImport} className="h-9 px-3 text-[13.5px] font-medium text-slate-500 hover:text-slate-800">
                  Batalkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {importState === 'IDLE' && !activeDataset && !isProcessing && (
        <div
          className={`flex flex-1 flex-col justify-center rounded-xl border border-dashed bg-card px-6 py-12 transition-colors duration-150 sm:py-16 ${
            dragActive ? 'border-brand bg-teal-50' : 'border-slate-300'
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            <Upload className={`h-6 w-6 transition-transform duration-200 ${dragActive ? '-translate-y-1 text-brand' : 'text-slate-500'}`} strokeWidth={1.6} />
            <h2 className="mt-4 text-lg font-medium tracking-[-0.01em] text-slate-900">Unggah Dataset Anda</h2>
            <p className="mt-1 text-sm text-slate-500">
              {dragActive ? 'Lepaskan berkas untuk mulai membaca.' : 'Tarik berkas ke sini, atau pilih dari komputer.'}
            </p>

            <label className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 focus-within:ring-2 focus-within:ring-brand/50 focus-within:ring-offset-2 focus-within:ring-offset-card">
              <FolderOpen className="h-4 w-4" />
              Pilih berkas
              <input type="file" className="sr-only" accept=".csv,.tsv,.xlsx,.xls" onChange={handleChange} ref={inputRef} />
            </label>
            <p className="mt-3 text-[13px] text-slate-500">CSV dan TSV sampai 30 MB, Excel sampai 15 MB</p>

            <label className="mt-7 flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
              <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="h-4 w-4" />
              Baris pertama berisi nama kolom
            </label>
          </div>
        </div>
      )}

      {isProcessing && (
        <div className="rounded-xl border border-slate-200 px-6 py-14 text-center" role="status" aria-live="polite">
          <h3 className="text-[17px] font-medium text-slate-900">Membaca berkas</h3>
          <p className="mt-1.5 text-[14px] text-slate-600 max-w-md mx-auto leading-relaxed">
            {useDatasetStore.getState().processingMessage || 'Berkas sedang dibaca di perangkat ini.'}
          </p>
          <div className="relative mx-auto mt-6 h-1 w-56 overflow-hidden rounded-full bg-slate-200">
            <span className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-brand animate-[indeterminate_1.2s_ease-in-out_infinite]" />
          </div>
          <button
            onClick={cancelImport}
            className="mt-7 inline-flex h-8 items-center rounded-md border border-border bg-card px-3.5 text-[13px] font-medium text-slate-700 hover:border-rose-200 hover:text-rose-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            Batalkan Proses
          </button>
        </div>
      )}
    </div>
  );
}
