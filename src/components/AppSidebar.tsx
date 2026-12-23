'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  House,
  Table2,
  ScanSearch,
  Gauge,
  Sigma,
  Eraser,
  ChartColumn,
  FileDown,
  Lock,
  X,
} from 'lucide-react';

import { DataWiseLogo } from './brand/DataWiseLogo';
import { useDatasetStore } from '@/store/dataset-store';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ElementType;
  available: boolean;
  badge?: string;
  /** Workflow stage the page belongs to. */
  stage: WorkflowStageId;
  hint: string;
}

export type WorkflowStageId = 'muat' | 'pahami' | 'rapikan' | 'sajikan';

export interface WorkflowStage {
  id: WorkflowStageId;
  label: string;
}

export const WORKFLOW_STAGES: WorkflowStage[] = [
  { id: 'muat', label: 'Muat data' },
  { id: 'pahami', label: 'Pahami' },
  { id: 'rapikan', label: 'Rapikan' },
  { id: 'sajikan', label: 'Sajikan' },
];

export const NAV_ITEMS: NavItem[] = [
  { id: 'beranda', label: 'Beranda', href: '/', icon: House, available: true, stage: 'muat', hint: 'Unggah berkas atau pilih dataset contoh' },
  { id: 'dataset', label: 'Dataset', href: '/dataset', icon: Table2, available: true, stage: 'muat', hint: 'Telusuri, cari, dan filter setiap baris' },
  { id: 'insight', label: 'Insight Dataset', href: '/insight', icon: ScanSearch, available: true, stage: 'pahami', hint: 'Jenis dataset, peran kolom, dan temuan utama' },
  { id: 'profiling', label: 'Profiling', href: '/profiling', icon: Gauge, available: true, stage: 'pahami', hint: 'Skor kualitas, nilai kosong, dan duplikat' },
  { id: 'analisis', label: 'Analisis', href: '/analisis', icon: Sigma, available: true, stage: 'pahami', hint: 'Statistik deskriptif numerik dan kategorikal' },
  { id: 'pembersihan', label: 'Pembersihan', href: '/pembersihan', icon: Eraser, available: true, stage: 'rapikan', hint: 'Isi nilai kosong, rapikan spasi, hapus duplikat' },
  { id: 'visualisasi', label: 'Visualisasi', href: '/visualisasi', icon: ChartColumn, available: true, stage: 'sajikan', hint: 'Grafik batang, histogram, garis, dan sebar' },
  { id: 'ekspor', label: 'Ekspor', href: '/ekspor', icon: FileDown, available: true, stage: 'sajikan', hint: 'Unduh hasil sebagai CSV atau Excel' },
];

const compactNumber = (n: number) =>
  new Intl.NumberFormat('id-ID', { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n);

export interface AppSidebarProps {
  currentPath?: string;
  collapsed?: boolean;
  mobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
}

export function AppSidebar({
  currentPath,
  collapsed = false,
  mobileOpen: mobileOpenProp,
  onMobileOpenChange,
}: AppSidebarProps) {
  const [mobileOpenLocal, setMobileOpenLocal] = useState(false);
  const mobileOpen = mobileOpenProp ?? mobileOpenLocal;
  const setMobileOpen = onMobileOpenChange ?? setMobileOpenLocal;

  const { activeDataset, activeRecipe } = useDatasetStore();

  const hookPath = usePathname();
  const pathname = currentPath || hookPath || '/';

  const isItemActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(href + '/');
  };

  const badgeFor = (id: string): string | undefined => {
    if (!activeDataset) return undefined;
    if (id === 'dataset') return compactNumber(activeDataset.rowCount);
    if (id === 'pembersihan' && activeRecipe.length > 0) return `${activeRecipe.length}`;
    return undefined;
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden animate-in fade-in duration-200"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`
          fixed top-0 left-0 z-50 h-dvh bg-sidebar text-sidebar-foreground border-r border-sidebar-border
          flex flex-col transition-[width,transform] duration-200 ease-out-quint
          lg:sticky lg:top-0 lg:z-20
          ${collapsed ? 'lg:w-14' : 'lg:w-60'} w-72
          ${mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0'}
        `}
        aria-label="Navigasi utama"
      >
        <div className={`flex items-center h-14 shrink-0 px-4 ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}>
          <Link
            href="/"
            className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            onClick={() => setMobileOpen(false)}
          >
            <span className={collapsed ? 'hidden lg:block' : 'hidden'}>
              <DataWiseLogo size={26} collapsed />
            </span>
            <span className={collapsed ? 'lg:hidden' : ''}>
              <DataWiseLogo size={26} showSubtitle={false} />
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="ml-auto lg:hidden flex h-9 w-9 items-center justify-center rounded-lg hover:bg-sidebar-accent"
            aria-label="Tutup navigasi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 pb-4" aria-label="Main navigation">
          {WORKFLOW_STAGES.map((stage, stageIndex) => (
            <div key={stage.id} className={stageIndex > 0 ? 'mt-4' : 'mt-1'}>
              <p
                className={`px-2 h-7 flex items-center text-xs font-medium text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}
              >
                {stage.label}
              </p>
              {collapsed && stageIndex > 0 && (
                <div className="hidden lg:block mx-2 mb-3 border-t border-sidebar-border" aria-hidden="true" />
              )}
              <ul className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.stage === stage.id).map((item) => {
                  const Icon = item.icon;
                  const isActive = isItemActive(item.href);
                  const badge = item.badge ?? badgeFor(item.id);
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group flex items-center gap-2.5 rounded-md px-2 h-9 lg:h-8 text-sm transition-colors ${
                          collapsed ? 'lg:justify-center lg:px-0' : ''
                        } ${
                          isActive
                            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                            : 'hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground'
                        } focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/60`}
                      >
                        <Icon
                          className={`h-4 w-4 shrink-0 ${isActive ? 'text-brand' : 'text-slate-500 group-hover:text-slate-800'}`}
                          strokeWidth={1.8}
                        />
                        <span className={`truncate ${collapsed ? 'lg:sr-only' : ''}`}>{item.label}</span>
                        {badge && (
                          <span className={`ml-auto text-xs tabular-nums text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}>
                            {badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div
          className={`shrink-0 border-t border-sidebar-border p-4 text-xs leading-relaxed text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}
        >
          <p className="flex items-start gap-2">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Data diproses di perangkat ini dan tidak dikirim ke mana pun.
          </p>
        </div>
      </aside>
    </>
  );
}
