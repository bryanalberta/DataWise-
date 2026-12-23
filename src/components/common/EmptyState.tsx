import React from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionText?: string;
  actionHref?: string;
  action?: React.ReactNode;
  badgeText?: string;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionText = 'Unggah Dataset di Beranda',
  actionHref = '/',
  action,
  badgeText = 'Belum ada dataset',
  className = '',
}: EmptyStateProps) {
  return (
    <div className={`rounded-xl border border-dashed border-slate-300 bg-card ${className}`}>
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-slate-700 shadow-xs [&_svg]:h-5 [&_svg]:w-5 [&_svg]:stroke-[1.8]">
          {icon || <Upload />}
        </span>
        <h2 className="mt-4 text-lg font-medium tracking-[-0.01em] text-slate-900 text-balance">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-500 leading-relaxed text-pretty">{description}</p>
        {badgeText && <span className="sr-only">{badgeText}</span>}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {action ? (
            action
          ) : actionHref ? (
            <Link
              href={actionHref}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary/85 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card"
            >
              <Upload className="h-4 w-4" />
              {actionText}
            </Link>
          ) : null}
          {!action && actionHref === '/' && (
            <Link
              href="/#contoh"
              className="inline-flex h-9 items-center rounded-lg border border-input bg-card px-3.5 text-sm font-medium text-slate-700 hover:bg-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
            >
              Coba dataset contoh
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
