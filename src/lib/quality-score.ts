import type { DataQualitySummary } from '@/types';

export interface QualityFigures {
  totalCells: number;
  /** Share of cells that are empty or contain only spaces, 0-100. */
  missingPct: number;
  /** Rows that would disappear if duplicates were removed, as a share of all rows, 0-100. */
  duplicatePct: number;
  score: number;
  level: 'good' | 'fair' | 'poor';
}

/** One definition of the quality figures, so every page shows the same numbers. */
export function getQualityFigures(stats: DataQualitySummary, columnCount: number): QualityFigures {
  const totalCells = stats.totalRecords * columnCount;
  const missingPct = totalCells > 0 ? (stats.totalEffectiveMissing / totalCells) * 100 : 0;
  const duplicatePct = stats.totalRecords > 0 ? (stats.duplicateOccurrences / stats.totalRecords) * 100 : 0;
  const score = Math.max(0, Math.min(100, Math.round(100 - missingPct * 0.7 - duplicatePct * 0.3)));
  return { totalCells, missingPct, duplicatePct, score, level: score >= 90 ? 'good' : score >= 70 ? 'fair' : 'poor' };
}
