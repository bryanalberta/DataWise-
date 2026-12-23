'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppSidebar, NAV_ITEMS } from './AppSidebar';
import { CommandPalette } from './workspace/CommandPalette';
import { ThemeToggle } from './workspace/ThemeToggle';
import { useDatasetStore } from '@/store/dataset-store';
import { FileSpreadsheet, Menu, PanelLeft, Search } from 'lucide-react';

const COLLAPSE_KEY = 'datawise.sidebar.collapsed';

export interface WorkspaceLayoutProps {
  children: React.ReactNode;
}

export function WorkspaceLayout({ children }: WorkspaceLayoutProps) {
  const { activeDataset, setCommandPaletteOpen } = useDatasetStore();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname() || '/';

  useEffect(() => {
    try {
      // Read after mount so the static HTML and first client render match.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem(COLLAPSE_KEY) === '1') setCollapsed(true);
    } catch {
      /* storage unavailable: keep default */
    }
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  // Pages share one scroll position; without this a new page can open halfway down.
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup function.
    window.scrollTo(0, 0);
  }, [pathname]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  // The dataset lives only in memory, so leaving the tab loses it. Let the browser ask first.
  const hasDataset = Boolean(activeDataset);
  useEffect(() => {
    if (!hasDataset) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDataset]);

  const current =
    NAV_ITEMS.find((item) => (item.href === '/' ? pathname === '/' : pathname.startsWith(item.href))) ?? NAV_ITEMS[0];

  const iconButton =
    'flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-accent hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40';

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <AppSidebar collapsed={collapsed} mobileOpen={mobileNavOpen} onMobileOpenChange={setMobileNavOpen} />

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 shrink-0 flex items-center gap-2 border-b border-border bg-background/90 backdrop-blur-md px-3 sm:px-4 lg:px-6">
          <button type="button" onClick={() => setMobileNavOpen(true)} className={`lg:hidden ${iconButton}`} aria-label="Buka navigasi">
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={toggleCollapsed}
            className={`max-lg:hidden -ml-2 ${iconButton}`}
            aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          <span className="hidden lg:block h-4 border-l border-border mr-1" aria-hidden="true" />
          <span className="text-sm font-medium truncate lg:hidden">{current.label}</span>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-slate-500 hover:bg-accent hover:text-slate-800 transition-colors max-lg:ml-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            aria-label="Buka palet perintah (Ctrl K)"
          >
            <Search className="h-4 w-4" />
            <span className="hidden lg:inline">Cari halaman atau tindakan</span>
            <kbd className="hidden lg:inline rounded border border-border bg-muted px-1.5 text-xs font-sans text-slate-500">Ctrl K</kbd>
          </button>

          <div className="lg:ml-auto flex items-center gap-1 min-w-0">
            {activeDataset && (
              <Link
                href="/dataset"
                className="hidden sm:flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm hover:bg-accent transition-colors min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                title="Buka tabel dataset ini"
              >
                <FileSpreadsheet className="h-4 w-4 text-brand shrink-0" strokeWidth={1.8} />
                <span className="max-w-[220px] truncate font-medium">{activeDataset.name}</span>
              </Link>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="max-w-[1440px] mx-auto w-full">{children}</div>
        </main>
      </div>

      <CommandPalette />
    </div>
  );
}
