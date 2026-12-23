/**
 * Sample datasets for one-click demos.
 *
 * Everything is generated or bundled locally: no request leaves the browser.
 * The retail dataset is synthetic and deterministic (seeded PRNG) and contains
 * deliberate quality problems — missing values, padded whitespace and exact
 * duplicate rows — so every module (profiling, cleaning, statistics) has
 * something meaningful to show.
 */

export type SampleDatasetId = 'retail' | 'titanic' | 'iris';

export interface SampleDatasetInfo {
  id: SampleDatasetId;
  title: string;
  fileName: string;
  description: string;
  rows: number;
  columns: number;
  highlight: string;
}

export const SAMPLE_DATASETS: readonly SampleDatasetInfo[] = [
  {
    id: 'retail',
    title: 'Penjualan Toko Nusantara',
    fileName: 'penjualan-toko-nusantara.csv',
    description: 'Transaksi ritel sintetis dari 8 kota, lengkap dengan nilai kosong, spasi kotor, dan baris duplikat.',
    rows: 612,
    columns: 11,
    highlight: 'Cocok untuk mencoba pembersihan',
  },
  {
    id: 'titanic',
    title: 'Penumpang Titanic',
    fileName: 'titanic.csv',
    description: 'Data klasik 891 penumpang: kelas, usia, tarif, dan status selamat.',
    rows: 891,
    columns: 12,
    highlight: 'Cocok untuk statistik & insight',
  },
  {
    id: 'iris',
    title: 'Bunga Iris',
    fileName: 'iris.csv',
    description: 'Pengukuran kelopak dan mahkota 150 bunga dari 3 spesies.',
    rows: 150,
    columns: 5,
    highlight: 'Cocok untuk scatter plot',
  },
];

/** Mulberry32: small, fast, deterministic PRNG. */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CITIES = ['Jakarta', 'Bandung', 'Surabaya', 'Yogyakarta', 'Medan', 'Makassar', 'Denpasar', 'Semarang'];
const CITY_WEIGHTS = [0.26, 0.15, 0.15, 0.1, 0.1, 0.08, 0.08, 0.08];

const CATALOG: ReadonlyArray<{ category: string; product: string; price: number }> = [
  { category: 'Minuman', product: 'Kopi Gayo 250g', price: 78000 },
  { category: 'Minuman', product: 'Teh Melati 100g', price: 24000 },
  { category: 'Minuman', product: 'Cokelat Bubuk 200g', price: 46000 },
  { category: 'Makanan', product: 'Keripik Singkong', price: 15000 },
  { category: 'Makanan', product: 'Sambal Roa', price: 38000 },
  { category: 'Makanan', product: 'Rendang Kemasan', price: 65000 },
  { category: 'Fesyen', product: 'Kain Tenun Ikat', price: 325000 },
  { category: 'Fesyen', product: 'Kemeja Batik', price: 189000 },
  { category: 'Kerajinan', product: 'Tas Anyaman Rotan', price: 145000 },
  { category: 'Kerajinan', product: 'Gerabah Kasongan', price: 92000 },
  { category: 'Perawatan', product: 'Minyak Kayu Putih', price: 27000 },
  { category: 'Perawatan', product: 'Sabun Sereh', price: 18000 },
];

const PAYMENTS = ['QRIS', 'Transfer Bank', 'Kartu Debit', 'Tunai', 'E-Wallet'];
const PAYMENT_WEIGHTS = [0.34, 0.22, 0.16, 0.12, 0.16];

function pickWeighted<T>(items: readonly T[], weights: readonly number[], r: number): T {
  let acc = 0;
  for (let i = 0; i < items.length; i++) {
    acc += weights[i];
    if (r <= acc) return items[i];
  }
  return items[items.length - 1];
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function generateRetailCsv(): string {
  const rng = createRng(20241125);
  const header = [
    'ID Transaksi',
    'Tanggal',
    'Kota',
    'Kategori',
    'Produk',
    'Jumlah',
    'Harga Satuan (IDR)',
    'Diskon (%)',
    'Total (IDR)',
    'Metode Bayar',
    'Rating',
  ];

  const rows: string[][] = [];
  const start = Date.UTC(2024, 0, 1);
  const BASE_ROWS = 600;

  for (let i = 0; i < BASE_ROWS; i++) {
    const dayOffset = Math.floor(rng() * 366);
    const date = new Date(start + dayOffset * 86400000).toISOString().slice(0, 10);
    let city = pickWeighted(CITIES, CITY_WEIGHTS, rng());
    const item = CATALOG[Math.floor(rng() * CATALOG.length)];
    const qty = 1 + Math.floor(Math.pow(rng(), 2.2) * 9);
    const discount = rng() < 0.3 ? [5, 10, 15, 20][Math.floor(rng() * 4)] : 0;
    const total = Math.round(qty * item.price * (1 - discount / 100));
    let payment = pickWeighted(PAYMENTS, PAYMENT_WEIGHTS, rng());
    const ratingRoll = rng();
    let rating = String(Math.min(5, Math.max(1, Math.round(3.4 + (ratingRoll - 0.35) * 3.2))));

    // Deliberate quality problems
    if (rng() < 0.07) rating = '';
    if (rng() < 0.05) city = ` ${city} `;
    const priceCell = rng() < 0.02 ? '' : String(item.price);
    if (rng() < 0.03) payment = '  '; // whitespace-only cell

    rows.push([
      `TRX-${String(10001 + i)}`,
      date,
      city,
      item.category,
      item.product,
      String(qty),
      priceCell,
      String(discount),
      String(total),
      payment,
      rating,
    ]);
  }

  // Exact duplicates (as if an export ran twice)
  for (let d = 0; d < 12; d++) {
    const source = rows[Math.floor(rng() * BASE_ROWS)];
    rows.splice(Math.floor(rng() * rows.length), 0, [...source]);
  }

  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}

/** Builds a browser File for the given sample so it flows through the normal import pipeline. */
export async function createSampleFile(id: SampleDatasetId): Promise<File> {
  const info = SAMPLE_DATASETS.find((s) => s.id === id);
  if (!info) throw new Error(`Dataset contoh tidak dikenal: ${id}`);

  let csv: string;
  if (id === 'retail') {
    csv = generateRetailCsv();
  } else if (id === 'titanic') {
    csv = (await import('./samples/titanic')).TITANIC_CSV;
  } else {
    csv = (await import('./samples/iris')).IRIS_CSV;
  }

  return new File([csv], info.fileName, { type: 'text/csv' });
}
