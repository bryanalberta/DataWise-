import React from 'react';

export type StatusBadgeVariant = 'brand' | 'success' | 'warning' | 'destructive' | 'neutral' | 'info';

export interface StatusBadgeProps {
  children: React.ReactNode;
  variant?: StatusBadgeVariant;
  dot?: boolean;
  className?: string;
}

const VARIANT_STYLES: Record<StatusBadgeVariant, { chip: string; dot: string }> = {
  brand: { chip: 'bg-teal-50 text-teal-800', dot: 'bg-brand' },
  success: { chip: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  warning: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  destructive: { chip: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
  info: { chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  neutral: { chip: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
};

export function StatusBadge({ children, variant = 'neutral', dot = false, className = '' }: StatusBadgeProps) {
  const style = VARIANT_STYLES[variant];
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-xs font-medium whitespace-nowrap ${style.chip} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />}
      {children}
    </span>
  );
}
