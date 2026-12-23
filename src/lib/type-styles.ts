import type { DataType } from '@/types';

/**
 * One colour per data type, used everywhere a type is shown so people learn
 * the mapping once. The colours are the validated categorical chart slots.
 */
export const TYPE_STYLES: Record<DataType, { label: string; swatch: string; chip: string }> = {
  Numeric: { label: 'Angka', swatch: 'bg-chart-1', chip: 'bg-teal-50 text-teal-800' },
  Categorical: { label: 'Kategori', swatch: 'bg-chart-2', chip: 'bg-amber-50 text-amber-800' },
  DateTime: { label: 'Tanggal', swatch: 'bg-chart-3', chip: 'bg-sky-50 text-sky-800' },
  Boolean: { label: 'Ya/Tidak', swatch: 'bg-chart-4', chip: 'bg-rose-50 text-rose-700' },
  Text: { label: 'Teks', swatch: 'bg-chart-5', chip: 'bg-slate-100 text-slate-700' },
};

export const TYPE_ORDER: readonly DataType[] = ['Numeric', 'Categorical', 'DateTime', 'Boolean', 'Text'];
