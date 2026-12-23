'use client';

import React, { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getServerTheme, getTheme, subscribeTheme, toggleTheme } from '@/lib/theme';

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  const label = theme === 'dark' ? 'Pakai mode terang' : 'Pakai mode gelap';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-accent hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
