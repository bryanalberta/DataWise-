'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { ColumnFacet, ColumnFilter, ColumnSchema } from '@/types';
import { formatNumber } from '@/lib/format';
import { TYPE_STYLES } from '@/lib/type-styles';

/**
 * Faceted filter rail. The idea (checkbox lists with live counts beside a dense
 * table) follows OpenStatus data-table-filters (MIT, openstatusHQ).
 */
export interface FilterRailProps {
  columns: readonly ColumnSchema[];
  facets: ReadonlyMap<string, ColumnFacet>;
  filters: Readonly<Record<string, ColumnFilter>>;
  onChange: (columnId: string, filter: ColumnFilter | null) => void;
}

const VISIBLE_OPTIONS = 7;
const inputClass =
  'h-8 w-full min-w-0 rounded-md border border-input bg-card px-2 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

function isListable(col: ColumnSchema, facet: ColumnFacet | undefined): boolean {
  if (col.type === 'Categorical' || col.type === 'Boolean') return true;
  return col.type === 'Text' && facet !== undefined && facet.uniqueCount <= 50;
}

export function FilterRail({ columns, facets, filters, onChange }: FilterRailProps) {
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  // The first few lists start open; everything else is one click away.
  const defaultOpen = useMemo(() => {
    const listable = columns.filter((c) => {
      const f = facets.get(c.id);
      return f && isListable(c, f) && f.uniqueCount > 1 && f.uniqueCount <= 12 && !c.profile?.isIdentifier;
    });
    return new Set(listable.slice(0, 3).map((c) => c.id));
  }, [columns, facets]);

  return (
    <div className="divide-y divide-border">
      {columns.map((col) => {
        const open = toggled[col.id] ?? (defaultOpen.has(col.id) || Boolean(filters[col.id]));
        const active = filters[col.id];
        return (
          <section key={col.id}>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setToggled((prev) => ({ ...prev, [col.id]: !open }))}
                aria-expanded={open}
                className="group flex h-10 min-w-0 flex-1 items-center gap-2 text-left text-[13px] font-medium text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/50"
              >
                <span className={`h-2 w-2 shrink-0 rounded-[3px] ${TYPE_STYLES[col.type].swatch}`} title={TYPE_STYLES[col.type].label} />
                <span className="truncate">{col.name}</span>
                <ChevronDown
                  className={`ml-auto h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${open ? '' : '-rotate-90'}`}
                />
              </button>
              {active && (
                <button
                  type="button"
                  onClick={() => onChange(col.id, null)}
                  className="ml-2 h-6 rounded px-1.5 text-xs font-medium text-brand hover:bg-teal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                  aria-label={`Hapus filter ${col.name}`}
                >
                  Hapus
                </button>
              )}
            </div>
            {open && (
              <div className="pb-3.5">
                <FacetBody column={col} facet={facets.get(col.id)} filter={active} onChange={(f) => onChange(col.id, f)} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

interface FacetBodyProps {
  column: ColumnSchema;
  facet: ColumnFacet | undefined;
  filter: ColumnFilter | undefined;
  onChange: (filter: ColumnFilter | null) => void;
}

function FacetBody({ column, facet, filter, onChange }: FacetBodyProps) {
  if (!facet) return <p className="text-xs text-slate-500">Menghitung nilai…</p>;
  if (isListable(column, facet)) return <OptionList column={column} facet={facet} filter={filter} onChange={onChange} />;

  const emptyOnly = filter?.operator === 'isEmpty';
  const [min, max] = filter?.operator === 'between' ? (filter.values ?? ['', '']) : ['', ''];
  const setRange = (lo: string, hi: string) =>
    onChange(lo === '' && hi === '' ? null : { columnId: column.id, operator: 'between', value: '', values: [lo, hi] });

  return (
    <div className="space-y-2">
      {column.type === 'Text' ? (
        <input
          type="text"
          value={filter?.operator === 'contains' ? filter.value : ''}
          onChange={(e) =>
            onChange(e.target.value === '' ? null : { columnId: column.id, operator: 'contains', value: e.target.value })
          }
          placeholder="Mengandung teks…"
          aria-label={`${column.name} mengandung teks`}
          className={inputClass}
        />
      ) : (
        <div className={column.type === 'DateTime' ? 'space-y-1.5' : 'flex items-center gap-1.5'}>
          <input
            type={column.type === 'DateTime' ? 'date' : 'number'}
            step="any"
            value={min}
            onChange={(e) => setRange(e.target.value, max)}
            placeholder={facet.min !== undefined ? formatNumber(facet.min) : 'Min'}
            aria-label={`${column.name} paling sedikit`}
            className={`${inputClass} tabular-nums`}
          />
          {column.type !== 'DateTime' && <span className="text-xs text-slate-400">–</span>}
          <input
            type={column.type === 'DateTime' ? 'date' : 'number'}
            step="any"
            value={max}
            onChange={(e) => setRange(min, e.target.value)}
            placeholder={facet.max !== undefined ? formatNumber(facet.max) : 'Maks'}
            aria-label={`${column.name} paling banyak`}
            className={`${inputClass} tabular-nums`}
          />
        </div>
      )}
      {(facet.missing > 0 || emptyOnly) && (
        <Option
          label="Hanya yang kosong"
          count={facet.missing}
          checked={emptyOnly}
          onToggle={() => onChange(emptyOnly ? null : { columnId: column.id, operator: 'isEmpty', value: '' })}
        />
      )}
    </div>
  );
}

function OptionList({ column, facet, filter, onChange }: Omit<FacetBodyProps, 'facet'> & { facet: ColumnFacet }) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);

  const selected = filter?.operator === 'in' ? (filter.values ?? []) : [];
  const toggle = (value: string) => {
    const next = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];
    onChange(next.length === 0 ? null : { columnId: column.id, operator: 'in', value: '', values: next });
  };

  const matches = facet.values.filter((v) => v.value.toLowerCase().includes(query.trim().toLowerCase()));
  const shown = expanded || query ? matches : matches.slice(0, VISIBLE_OPTIONS);
  const hidden = matches.length - shown.length;

  return (
    <div>
      {facet.values.length > VISIBLE_OPTIONS && (
        <div className="relative mb-1.5">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-3 w-3 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nilai"
            aria-label={`Cari nilai ${column.name}`}
            className={`${inputClass} pl-7`}
          />
        </div>
      )}
      <div className="max-h-64 overflow-y-auto">
        {shown.map((v) => (
          <Option key={v.value} label={v.value} count={v.count} checked={selected.includes(v.value)} onToggle={() => toggle(v.value)} />
        ))}
        {(facet.missing > 0 || selected.includes('')) && !query && (
          <Option label="(kosong)" muted count={facet.missing} checked={selected.includes('')} onToggle={() => toggle('')} />
        )}
        {shown.length === 0 && <p className="py-1 text-xs text-slate-500">Tidak ada nilai yang cocok.</p>}
      </div>
      {(hidden > 0 || (expanded && matches.length > VISIBLE_OPTIONS && !query)) && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="mt-1 text-xs font-medium text-brand hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 rounded"
        >
          {expanded ? 'Tampilkan lebih sedikit' : `Tampilkan ${hidden} lagi`}
        </button>
      )}
    </div>
  );
}

function Option({
  label,
  count,
  checked,
  muted,
  onToggle,
}: {
  label: string;
  count: number;
  checked: boolean;
  muted?: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex h-7 cursor-pointer items-center gap-2 rounded px-0.5 text-[13px] text-slate-700 hover:text-slate-950">
      <input type="checkbox" checked={checked} onChange={onToggle} className="h-3.5 w-3.5 shrink-0" />
      <span className={`truncate ${muted ? 'text-slate-500' : ''}`} title={label}>
        {label}
      </span>
      <span className="ml-auto pr-1 font-mono text-xs tabular-nums text-slate-500">{formatNumber(count, 0)}</span>
    </label>
  );
}
