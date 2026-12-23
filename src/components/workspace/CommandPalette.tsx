'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft, FlaskConical, FileUp, XCircle } from 'lucide-react';
import { NAV_ITEMS, WORKFLOW_STAGES } from '@/components/AppSidebar';
import { SAMPLE_DATASETS } from '@/lib/sample-datasets';
import { useDatasetStore } from '@/store/dataset-store';
import { useSampleLoader } from './useSampleLoader';

interface PaletteEntry {
  id: string;
  group: 'Halaman' | 'Dataset contoh' | 'Tindakan';
  label: string;
  hint: string;
  icon: React.ElementType;
  keywords: string;
  run: () => void;
}

/** Everyday words people type for each page, so search works beyond exact labels. */
const PAGE_SYNONYMS: Record<string, string> = {
  beranda: 'home awal unggah upload mulai',
  dataset: 'tabel grid baris explorer cari filter sort urut',
  insight: 'ringkasan jenis peran kolom temuan rekomendasi intelligence',
  profiling: 'kualitas missing kosong null duplikat whitespace spasi integritas skor',
  analisis: 'statistik mean median modus deskriptif rata-rata std deviasi kuartil',
  pembersihan: 'cleaning bersihkan imputasi trim duplikat hapus rename recipe',
  visualisasi: 'grafik chart diagram bar histogram scatter plot garis line png',
  ekspor: 'export unduh download csv excel xlsx simpan',
};

export function CommandPalette() {
  const router = useRouter();
  const open = useDatasetStore((s) => s.commandPaletteOpen);
  const setOpen = useDatasetStore((s) => s.setCommandPaletteOpen);
  const activeDataset = useDatasetStore((s) => s.activeDataset);
  const clearDataset = useDatasetStore((s) => s.clearDataset);
  const { loadSample } = useSampleLoader();

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Global shortcut: Ctrl/⌘ + K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useDatasetStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const stageLabel = (id: string) => WORKFLOW_STAGES.find((s) => s.id === id)?.label ?? '';
    const pages: PaletteEntry[] = NAV_ITEMS.map((item) => ({
      id: `page-${item.id}`,
      group: 'Halaman',
      label: item.label,
      hint: item.hint,
      icon: item.icon,
      keywords: `${item.label} ${item.hint} ${stageLabel(item.stage)} ${item.href} ${PAGE_SYNONYMS[item.id] ?? ''}`.toLowerCase(),
      run: () => router.push(item.href),
    }));
    const samples: PaletteEntry[] = SAMPLE_DATASETS.map((s) => ({
      id: `sample-${s.id}`,
      group: 'Dataset contoh',
      label: `Muat ${s.title}`,
      hint: `${s.rows} baris. ${s.highlight}.`,
      icon: FlaskConical,
      keywords: `contoh sample demo ${s.title} ${s.fileName}`.toLowerCase(),
      run: () => {
        void loadSample(s.id).then((ok) => {
          if (ok && window.location.pathname !== "/") router.push("/");
        });
      },
    }));
    const actions: PaletteEntry[] = [
      {
        id: 'action-upload',
        group: 'Tindakan',
        label: 'Unggah berkas baru',
        hint: 'CSV, TSV, XLSX, atau XLS',
        icon: FileUp,
        keywords: 'unggah upload berkas file baru ganti',
        run: () => {
          if (activeDataset) clearDataset();
          router.push('/');
        },
      },
    ];
    if (activeDataset) {
      actions.push({
        id: 'action-close',
        group: 'Tindakan',
        label: 'Tutup dataset aktif',
        hint: `Hapus ${activeDataset.name} dari memori browser`,
        icon: XCircle,
        keywords: 'tutup hapus dataset clear reset',
        run: () => {
          clearDataset();
          router.push('/');
        },
      });
    }
    return [...pages, ...samples, ...actions];
  }, [activeDataset, clearDataset, loadSample, router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    const terms = q.split(/\s+/);
    return entries.filter((e) => terms.every((t) => e.keywords.includes(t)));
  }, [entries, query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;

  const close = () => {
    setOpen(false);
    setQuery('');
    setCursor(0);
  };

  const runEntry = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    close();
    entry.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runEntry(filtered[cursor]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  let lastGroup = '';

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="presentation">
      <div
        className="absolute inset-0 bg-black/50  animate-in fade-in duration-150"
        onClick={close}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Palet perintah"
        className="relative w-full max-w-[560px] overflow-hidden rounded-xl border border-slate-200 bg-card shadow-xl animate-in fade-in zoom-in-[0.98] slide-in-from-top-2 duration-200"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder="Cari halaman, dataset contoh, atau tindakan"
            className="h-12 flex-1 bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 outline-none"
            aria-label="Cari perintah"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={filtered[cursor] ? `palette-${filtered[cursor].id}` : undefined}
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-500">Esc</kbd>
        </div>

        <div ref={listRef} id="palette-list" role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {filtered.length === 0 && (
            <p className="px-3 py-8 text-center text-sm text-slate-500">
              Tidak ada hasil untuk &ldquo;{query}&rdquo;. Coba kata lain seperti &ldquo;grafik&rdquo; atau &ldquo;duplikat&rdquo;.
            </p>
          )}
          {filtered.map((entry, index) => {
            const showGroup = entry.group !== lastGroup;
            lastGroup = entry.group;
            const Icon = entry.icon;
            const active = index === cursor;
            return (
              <React.Fragment key={entry.id}>
                {showGroup && (
                  <p className="px-3 pt-3 pb-1.5 text-[12px] font-medium text-slate-400 first:pt-1">{entry.group}</p>
                )}
                <button
                  id={`palette-${entry.id}`}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-index={index}
                  onMouseMove={() => setCursor(index)}
                  onClick={() => runEntry(entry)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-teal-50' : ''
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                      active ? 'border-teal-200 bg-card text-brand' : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-slate-900 truncate">{entry.label}</span>
                    <span className="block text-[12.5px] text-slate-500 truncate">{entry.hint}</span>
                  </span>
                  {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-4 border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11.5px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-slate-200 bg-card px-1">↑</kbd>
            <kbd className="rounded border border-slate-200 bg-card px-1">↓</kbd>
            pilih
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="rounded border border-slate-200 bg-card px-1">Enter</kbd>
            buka
          </span>
          <span className="ml-auto">Ctrl K untuk membuka kapan saja</span>
        </div>
      </div>
    </div>
  );
}
