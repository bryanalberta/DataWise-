import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { queryDataGrid } from '../lib/data-grid-engine';
import { generateLineChartData } from '../lib/chart-engine';
import { bucketStart, createDateParser, formatBucket, parseDate, pickBucket, toIsoDay } from '../lib/date-utils';
import { getQualityFigures } from '../lib/quality-score';
import { resolveThemeVariables } from '../lib/export-png';
import { pickCategory, pickMetric } from '../lib/column-picks';
import { analyzeDatasetIntelligence } from '../lib/dataset-intelligence';
import Papa from 'papaparse';
import { createSampleFile } from '../lib/sample-datasets';
import type { ColumnSchema, Dataset, DataQualitySummary, DataType } from '../types';

const rows = [
  { city: 'Bandung', qty: 1, day: '2024-01-05' },
  { city: 'Bandung', qty: 5, day: '2024-01-20' },
  { city: ' Bandung', qty: 10, day: '2024-03-02' },
  { city: 'Medan', qty: 5, day: '2024-03-15' },
  { city: null, qty: 7, day: '2024-04-01' },
];
const columnTypes: Record<string, DataType> = { city: 'Categorical', qty: 'Numeric', day: 'DateTime' };
const base = { datasetId: 'd', offset: 0, limit: 10, columnTypes };

describe('Filter samping dan sebaran di halaman Dataset', () => {
  it("'in' mencocokkan nilai tanpa spasi tepi, dan '' berarti kosong", () => {
    const run = (values: string[]) =>
      queryDataGrid(rows, { ...base, filters: [{ columnId: 'city', operator: 'in', value: '', values }] }).matchedRows;
    assert.equal(run(['Bandung']), 3);
    assert.equal(run(['']), 1);
    assert.equal(run(['Medan', '']), 2);
  });

  it("'between' inklusif untuk angka dan tanggal, dengan sisi yang boleh terbuka", () => {
    const run = (columnId: string, values: string[]) =>
      queryDataGrid(rows, { ...base, filters: [{ columnId, operator: 'between', value: '', values }] }).matchedRows;
    assert.equal(run('qty', ['5', '7']), 3);
    assert.equal(run('qty', ['', '5']), 3);
    assert.equal(run('day', ['2024-01-20', '2024-03-15']), 3);
    assert.equal(run('day', ['2024-03-15', '']), 2);
  });

  it('jumlah per nilai mengabaikan filter kolom itu sendiri tetapi mengikuti filter kolom lain', () => {
    const res = queryDataGrid(rows, {
      ...base,
      limit: 0,
      facetColumns: ['city', 'qty'],
      filters: [
        { columnId: 'city', operator: 'in', value: '', values: ['Medan'] },
        { columnId: 'qty', operator: 'between', value: '', values: ['5', ''] },
      ],
    });
    const city = res.facets!.find((f) => f.columnId === 'city')!;
    assert.deepEqual(city.values, [{ value: 'Bandung', count: 2 }, { value: 'Medan', count: 1 }]);
    assert.equal(city.missing, 1);
    const qty = res.facets!.find((f) => f.columnId === 'qty')!;
    assert.equal(qty.min, 1);
    assert.equal(qty.max, 10);
    assert.equal(res.matchedRows, 1);
  });

  it('nilai yang tersisih oleh filter lain tetap terdaftar dengan jumlah 0', () => {
    const res = queryDataGrid(rows, {
      ...base,
      facetColumns: ['city'],
      filters: [{ columnId: 'qty', operator: 'between', value: '', values: ['10', ''] }],
    });
    assert.deepEqual(res.facets![0].values, [{ value: 'Bandung', count: 1 }, { value: 'Medan', count: 0 }]);
  });

  it('batang sebaran, bila dipakai sebagai filter, menghasilkan jumlah baris yang sama', () => {
    for (const columnId of ['day', 'qty']) {
      const { distribution } = queryDataGrid(rows, { ...base, distributionColumn: columnId });
      assert.equal(distribution!.bins.reduce((n, b) => n + b.count, 0), 5);
      for (const bin of distribution!.bins) {
        const { matchedRows } = queryDataGrid(rows, {
          ...base,
          filters: [{ columnId, operator: 'between', value: '', values: [bin.from, bin.to] }],
        });
        assert.equal(matchedRows, bin.count, `${columnId} ${bin.label}`);
      }
    }
  });
});

describe('Tanggal dan grafik garis per periode', () => {
  const columns: ColumnSchema[] = [
    { id: 'day', name: 'day', type: 'DateTime' },
    { id: 'qty', name: 'qty', type: 'Numeric' },
  ];

  it('membaca format Indonesia dan mengenali kolom berurutan bulan-dulu', () => {
    assert.equal(toIsoDay(parseDate('03/04/2024')!), '2024-04-03');
    assert.equal(parseDate('31/02/2024'), null);
    const us = createDateParser(['03/04/2024', '03/25/2024']);
    assert.equal(toIsoDay(us('03/04/2024')!), '2024-03-04');
  });

  it('minggu dimulai hari Senin dan label memakai nama bulan Indonesia', () => {
    assert.equal(toIsoDay(bucketStart(Date.UTC(2024, 4, 5), 'week')), '2024-04-29');
    assert.equal(formatBucket(Date.UTC(2024, 4, 1), 'month'), 'Mei 2024');
    assert.equal(pickBucket(0, 365 * 86400000), 'month');
  });

  it('mengurutkan waktu, menjumlahkan, dan mengisi bulan tanpa baris', () => {
    const line = (aggregation: 'SUM' | 'MEAN' | 'COUNT') =>
      generateLineChartData([...rows].reverse(), columns, { type: 'LINE', xColumn: 'day', yColumn: 'qty', timeBucket: 'month', aggregation });
    assert.deepEqual(line('SUM').data.map((p) => [p.x, p.y]), [['Jan 2024', 6], ['Feb 2024', 0], ['Mar 2024', 15], ['Apr 2024', 7]]);
    assert.deepEqual(line('MEAN').data.map((p) => p.y), [3, null, 7.5, 7]);
    assert.deepEqual(line('COUNT').data.map((p) => p.y), [2, 0, 2, 1]);
  });
});

describe('Skor kualitas, kolom bawaan, dan warna PNG', () => {
  it('persentase duplikat menghitung baris yang akan dibuang, bukan semua baris yang terlibat', () => {
    const stats = {
      totalRecords: 612,
      totalEffectiveMissing: 0,
      duplicateOccurrences: 12,
      rowsParticipatingInDuplicates: 24,
    } as DataQualitySummary;
    assert.equal(getQualityFigures(stats, 9).duplicatePct.toFixed(2), '1.96');
  });

  it('grafik bawaan tidak pernah memilih kolom kode', () => {
    const columns: ColumnSchema[] = [
      { id: 'customer_id', name: 'customer_id', type: 'Numeric' },
      { id: 'total', name: 'total', type: 'Numeric' },
      { id: 'kode', name: 'kode', type: 'Text' },
      { id: 'kota', name: 'kota', type: 'Text' },
    ];
    const preview = ['A', 'B', 'C', 'A'].map((kota, i) => ({ kode: `K${i % 3}`, kota }));
    assert.equal(pickMetric(columns)?.id, 'total');
    assert.equal(pickCategory(columns, preview)?.id, 'kota');
  });

  it('SVG yang diunduh tidak menyisakan variabel CSS', () => {
    const out = resolveThemeVariables('<path stroke="var(--chart-1)" fill="var(--unknown)"/>');
    assert.equal(out, '<path stroke="#2b50d8" fill="#171717"/>');
  });

  it('total penjualan dikenali sebagai uang, bukan kode, dan didahulukan di rekomendasi', () => {
    const data = Array.from({ length: 40 }, (_, i) => ({ kota: ['A', 'B', 'C', 'D'][i % 4], jumlah: (i % 5) + 1, total: 12000 + i * 500 }));
    const columns: ColumnSchema[] = [
      { id: 'kota', name: 'Kota', type: 'Text' },
      { id: 'jumlah', name: 'Jumlah', type: 'Numeric' },
      { id: 'total', name: 'Total (IDR)', type: 'Numeric' },
    ];
    const dataset: Dataset = { id: 'd', name: 'x.csv', rowCount: 40, columnCount: 3, columns };
    const result = analyzeDatasetIntelligence(dataset, data);
    assert.equal(result.columnProfiles.find((p) => p.columnId === 'total')?.role, 'CURRENCY');
    assert.ok(result.recommendations[0].title.includes('Total (IDR)'));
  });

  it('dataset contoh Titanic dikenali sebagai data orang, dan Iris bukan katalog', async () => {
    const load = async (id: 'titanic' | 'iris') => {
      const text = await (await createSampleFile(id)).text();
      const parsed = Papa.parse<Record<string, string>>(text.trim(), { header: true });
      const columns: ColumnSchema[] = parsed.meta.fields!.map((name) => ({
        id: name,
        name,
        type: parsed.data.every((r) => r[name] === '' || Number.isFinite(Number(r[name]))) ? 'Numeric' : 'Text',
      }));
      const dataset: Dataset = { id, name: `${id}.csv`, rowCount: parsed.data.length, columnCount: columns.length, columns };
      return analyzeDatasetIntelligence(dataset, parsed.data).typeInference.family;
    };
    assert.equal(await load('titanic'), 'CUSTOMER_RECORDS');
    assert.equal(await load('iris'), 'GENERAL_TABULAR');
  });
});
