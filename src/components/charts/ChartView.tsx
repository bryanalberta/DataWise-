'use client';

import React from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BarChartResult,
  ChartDataResult,
  HistogramResult,
  LineChartResult,
  ScatterPlotResult,
} from '@/types';
import { formatCompact, formatNumber, formatPercent } from '@/lib/format';

/**
 * The one place charts are drawn. Colours are CSS variables so both themes work;
 * export-png.ts swaps them for fixed values because a standalone SVG has no stylesheet.
 * Every chart here has a single series, so marks share one colour.
 */
const SERIES = 'var(--chart-1)';
const MUTED = 'var(--chart-muted)';
const GRID = 'var(--chart-grid)';
const TICK = { fill: 'var(--chart-tick)', fontSize: 12 };
const AXIS = { tickLine: false, axisLine: false, tick: TICK } as const;

export const AGGREGATION_LABELS = { COUNT: 'Jumlah baris', SUM: 'Total', MEAN: 'Rata-rata' } as const;

/** "Total Harga", but never "Total Total (IDR)". */
export function measureLabel(aggregation: keyof typeof AGGREGATION_LABELS, column: string): string {
  if (aggregation === 'COUNT') return AGGREGATION_LABELS.COUNT;
  if (aggregation === 'SUM' && /^total\b/i.test(column)) return column;
  return `${AGGREGATION_LABELS[aggregation]} ${column}`;
}

const ROW = 34;

export interface ChartViewProps {
  result: ChartDataResult;
  /** Height in px. Bar charts grow past it when there are many categories. */
  height?: number;
}

function TooltipBox({ title, value, note }: { title: React.ReactNode; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-[13px] shadow-md">
      <p className="text-slate-500">{title}</p>
      <p className="mt-0.5 font-medium tabular-nums text-slate-900">{value}</p>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  );
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function chartHeight(result: ChartDataResult, height: number): number {
  return result.type === 'BAR' ? Math.max(Math.min(height, 240), result.data.length * ROW + 12) : height;
}

export function ChartView({ result, height = 380 }: ChartViewProps) {
  return (
    <div style={{ height: chartHeight(result, height) }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        {result.type === 'BAR'
          ? barChart(result)
          : result.type === 'HISTOGRAM'
            ? histogram(result)
            : result.type === 'LINE'
              ? lineChart(result)
              : scatterPlot(result)}
      </ResponsiveContainer>
    </div>
  );
}

function barChart(result: BarChartResult) {
  const longest = Math.max(...result.data.map((d) => clip(d.category, 18).length), 4);
  return (
    <BarChart layout="vertical" data={[...result.data]} margin={{ top: 4, right: 72, left: 0, bottom: 4 }} barCategoryGap={6}>
      <XAxis type="number" hide domain={[(min: number) => Math.min(0, min), 'dataMax']} />
      <YAxis
        {...AXIS}
        type="category"
        dataKey="category"
        width={Math.min(150, longest * 7.4 + 12)}
        interval={0}
        tickFormatter={(v: string) => clip(String(v), 18)}
      />
      <Tooltip
        cursor={{ fill: 'var(--chart-grid)', fillOpacity: 0.6 }}
        content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          const d = payload[0].payload as BarChartResult['data'][number];
          return (
            <TooltipBox
              title={d.category}
              value={`${AGGREGATION_LABELS[result.aggregation]}: ${formatNumber(d.value)}`}
              note={result.aggregation === 'COUNT' ? undefined : `dari ${formatNumber(d.count, 0)} baris`}
            />
          );
        }}
      />
      <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={24} animationDuration={350}>
        {result.data.map((d) => (
          <Cell key={d.category} fill={d.category.startsWith('(Lainnya') ? MUTED : SERIES} />
        ))}
        <LabelList
          dataKey="value"
          position="right"
          formatter={(v: unknown) => formatCompact(Number(v))}
          style={{ fill: 'var(--chart-tick)', fontSize: 12 }}
        />
      </Bar>
    </BarChart>
  );
}

function histogram(result: HistogramResult) {
  return (
    <BarChart data={[...result.bins]} margin={{ top: 12, right: 8, left: 0, bottom: 4 }} barCategoryGap={1}>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis {...AXIS} dataKey="binStart" tickFormatter={(v: number) => formatCompact(v)} minTickGap={28} tickMargin={8} />
      <YAxis {...AXIS} width={48} tickFormatter={(v: number) => formatCompact(v)} allowDecimals={false} />
      <Tooltip
        cursor={{ fill: 'var(--chart-grid)', fillOpacity: 0.6 }}
        content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          const b = payload[0].payload as HistogramResult['bins'][number];
          return (
            <TooltipBox
              title={`${formatNumber(b.binStart)} – ${formatNumber(b.binEnd)}`}
              value={`${formatNumber(b.count, 0)} baris`}
              note={formatPercent(b.percentage)}
            />
          );
        }}
      />
      <Bar dataKey="count" fill={SERIES} radius={[3, 3, 0, 0]} animationDuration={350} />
    </BarChart>
  );
}

function lineChart(result: LineChartResult) {
  const few = result.displayedPoints <= 31;
  const label = result.aggregation ? AGGREGATION_LABELS[result.aggregation] : result.yColumn;
  return (
    <ComposedChart data={[...result.data]} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis {...AXIS} dataKey="x" minTickGap={36} tickMargin={8} tickFormatter={(v) => clip(String(v), 14)} />
      <YAxis {...AXIS} width={56} tickFormatter={(v: number) => formatCompact(v)} />
      <Tooltip
        cursor={{ stroke: MUTED, strokeWidth: 1 }}
        content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          const p = payload[0].payload as LineChartResult['data'][number];
          return (
            <TooltipBox
              title={result.xColumn ? String(p.x) : `Baris ${formatNumber(p.index, 0)}`}
              value={p.y === null ? 'Tidak ada nilai' : `${label}: ${formatNumber(p.y)}`}
            />
          );
        }}
      />
      {result.timeBucket && result.aggregation !== 'MEAN' && (
        <Area type="linear" dataKey="y" stroke="none" fill={SERIES} fillOpacity={0.08} activeDot={false} isAnimationActive={false} />
      )}
      <Line
        type="linear"
        dataKey="y"
        stroke={SERIES}
        strokeWidth={2}
        dot={few ? { r: 3, strokeWidth: 0, fill: SERIES } : false}
        activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--card)', fill: SERIES }}
        connectNulls={false}
        animationDuration={450}
      />
    </ComposedChart>
  );
}

function scatterPlot(result: ScatterPlotResult) {
  return (
    <ScatterChart margin={{ top: 12, right: 12, left: 0, bottom: 20 }}>
      <CartesianGrid stroke={GRID} />
      <XAxis
        {...AXIS}
        type="number"
        dataKey="x"
        domain={['auto', 'auto']}
        tickFormatter={(v: number) => formatCompact(v)}
        tickMargin={8}
        label={{ value: result.xColumn, position: 'insideBottom', offset: -14, style: { fill: 'var(--chart-tick)', fontSize: 12 } }}
      />
      <YAxis {...AXIS} type="number" dataKey="y" domain={['auto', 'auto']} width={56} tickFormatter={(v: number) => formatCompact(v)} />
      <Tooltip
        cursor={{ stroke: MUTED, strokeWidth: 1 }}
        content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          const p = payload[0].payload as ScatterPlotResult['data'][number];
          return (
            <TooltipBox
              title={`Baris ${formatNumber(p.rowIndex, 0)}`}
              value={`${result.xColumn}: ${formatNumber(p.x)}`}
              note={`${result.yColumn}: ${formatNumber(p.y)}`}
            />
          );
        }}
      />
      <Scatter data={[...result.data]} fill={SERIES} fillOpacity={0.55} stroke="var(--card)" strokeWidth={1} isAnimationActive={false} />
    </ScatterChart>
  );
}
