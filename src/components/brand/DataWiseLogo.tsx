import React from 'react';

export interface LogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  showSubtitle?: boolean;
  collapsed?: boolean;
  /** `dark` renders the wordmark for the dark sidebar, `light` for white surfaces. */
  tone?: 'light' | 'dark';
}

/**
 * DataWise Brand Mark
 * A "W" drawn as a line chart on a cobalt tile. The final point is marked in
 * light tint: the moment raw data turns into a finding.
 */
export function BrandMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      role="img"
      aria-label="DataWise Logo Mark"
    >
      <rect width="32" height="32" rx="8" fill="#2B50D8" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke="white" strokeOpacity="0.14" />
      <path
        d="M7 10.5 L11.4 21.5 L16 13.6 L20.6 21.5 L24.4 12"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24.6" cy="10.4" r="2.6" fill="#C5D2FF" />
    </svg>
  );
}

/**
 * Compact Icon: mark only, for tight spaces.
 */
export function CompactIcon({ size = 20, className = '' }: { size?: number; className?: string }) {
  return <BrandMark size={size} className={className} />;
}

/**
 * Wordmark: "DataWise" set in Geist.
 */
export function BrandWordmark({
  className = '',
  subtitle,
  tone = 'light',
}: {
  className?: string;
  subtitle?: string;
  tone?: 'light' | 'dark';
}) {
  return (
    <div className={`flex flex-col leading-none ${className}`}>
      <span
        className={`text-[17px] font-semibold tracking-[-0.02em] ${
          tone === 'dark' ? 'text-white' : 'text-slate-900'
        }`}
      >
        DataWise
      </span>
      {subtitle && (
        <span
          className={`text-xs font-medium mt-1 ${
            tone === 'dark' ? 'text-white/50' : 'text-slate-500'
          }`}
        >
          {subtitle}
        </span>
      )}
    </div>
  );
}

/**
 * Full Horizontal Lockup (Mark + Wordmark)
 */
export function DataWiseLogo({
  size = 30,
  className = '',
  showText = true,
  showSubtitle = true,
  collapsed = false,
  tone = 'light',
}: LogoProps) {
  if (collapsed || !showText) {
    return (
      <div className={`flex items-center justify-center ${className}`} title="DataWise">
        <BrandMark size={size} />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      <BrandMark size={size} />
      <BrandWordmark tone={tone} subtitle={showSubtitle ? 'Studio data lokal' : undefined} />
    </div>
  );
}

export default DataWiseLogo;
