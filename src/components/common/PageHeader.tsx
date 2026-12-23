import React from 'react';

export interface PageHeaderProps {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  /** Kept for API compatibility; the header is typographic and does not draw an icon tile. */
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: Array<{ label: string; href?: string }>;
  /** Small facts shown under the description. The dataset name already lives in the top bar. */
  meta?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, badge, actions, meta, className = '' }: PageHeaderProps) {
  return (
    <header className={`flex flex-col gap-4 md:flex-row md:items-end md:justify-between animate-rise ${className}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-[26px] sm:text-[30px] leading-tight font-normal tracking-[-0.03em] text-slate-900 text-balance">
            {title}
          </h1>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {description && <p className="mt-1 text-sm leading-relaxed text-slate-500 max-w-[72ch] text-pretty">{description}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}
