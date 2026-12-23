# DataWise: Sistem Desain (v3)

Dokumen ini menggantikan v2 ("Spruce & Marigold"). Token hidup di `src/app/globals.css`; dokumen ini menjelaskan cara memakainya.

## 1. Rujukan

| Bagian | Rujukan | Yang diambil |
| :--- | :--- | :--- |
| Seluruh aplikasi | [Studio Admin](https://github.com/arhamkhnz/next-shadcn-admin-dashboard) (MIT) | Sidebar terang, header tipis, panel putih bergaris halus, abu-abu netral |
| Halaman Dataset | [data-table-filters](https://github.com/openstatusHQ/data-table-filters) dari OpenStatus (MIT) | Filter di kiri dengan jumlah per nilai, tabel rapat, grafik sebaran di atas tabel |

Komponennya ditulis ulang untuk DataWise. Yang dirujuk adalah susunan dan gayanya.

## 2. Prinsip

1. **Data di depan.** Satu warna aksen. Warna lain hanya muncul bila punya arti: tipe kolom, status, atau peringatan.
2. **Angka bisa ditindaklanjuti.** Jumlah baris duplikat mengarah ke Pembersihan, rekomendasi membuka grafik yang sudah diatur, batang sebaran bisa diklik untuk memfilter.
3. **Bahasa sehari-hari.** "Sel kosong", bukan "missing value". Angka memakai format Indonesia (`1.234,5`).
4. **Gerak seperlunya.** Gerak hanya menjawab tindakan pengguna, dan mati bila sistem meminta `prefers-reduced-motion`.

## 3. Warna

| Token | Terang | Pemakaian |
| :--- | :--- | :--- |
| `background`, `card` | `#ffffff` | Kanvas dan panel |
| `sidebar` | `#fafafa` | Sidebar |
| `foreground`, `primary` | `#171717` | Teks utama, tombol utama |
| `muted-foreground` | `#636363` | Teks pendukung |
| `border` | `#e5e5e5` | Garis panel dan tabel |
| `brand` | `#2b50d8` | Tautan, fokus, ikon aktif, seri grafik |

**Mode gelap.** Skala `slate` dan `teal` dibalik lewat variabel CSS, jadi `text-slate-900` selalu berarti teks terkuat. Jangan menulis hex langsung di komponen. Pilihan tema disimpan di `localStorage` dan diterapkan sebelum halaman digambar (`src/lib/theme.ts`).

**Warna grafik.** `chart-1` sampai `chart-5` sudah diuji untuk buta warna di kedua mode. Grafik satu seri selalu memakai `chart-1`.

**Tipe kolom** (`src/lib/type-styles.ts`): satu pemetaan warna untuk semua halaman, dan selalu ditemani label teks.

## 4. Tipografi

Geist untuk antarmuka, Geist Mono untuk angka yang dibandingkan antarbaris. Keduanya disimpan lokal. Judul halaman satu ukuran di semua modul (`PageHeader`). Label ditulis seperti kalimat biasa, bukan huruf kapital semua.

## 5. Tata letak

- Sidebar dikelompokkan menurut alur kerja: Muat data, Pahami, Rapikan, Sajikan. Bisa diciutkan, dan menjadi laci di layar kecil.
- Radius dasar 10px. Panel memakai garis tepi dan bayangan yang sangat tipis.
- Tabel lebar menggulir di dalam panelnya sendiri. Halaman tidak pernah menggulir ke samping.
- Di bawah 1024px, filter Dataset berpindah ke lembar bawah.

## 6. Grafik

- Semua grafik lewat `src/components/charts/ChartView.tsx`.
- Grafik garis dikelompokkan per hari, minggu, bulan, kuartal, atau tahun. Bulan tanpa baris bernilai 0 untuk total dan jumlah, dan terputus untuk rata-rata.
- Kolom kode (ID, nomor) tidak pernah dipilih sebagai nilai awal (`src/lib/column-picks.ts`).
- Setiap grafik di Visualisasi punya "Lihat angkanya" berupa tabel.
- PNG selalu diekspor dengan warna terang.

## 7. Aksesibilitas

- Fokus keyboard terlihat di semua kontrol.
- Tombol ikon punya `aria-label`. Status ditulis dengan teks, tidak hanya warna.
- Teks terlemah (`slate-400`) dijaga minimal 4,5:1 di atas putih.
- Dialog konfirmasi dan dialog frekuensi memakai elemen `<dialog>` bawaan, jadi Escape dan jebakan fokus berjalan tanpa kode tambahan.

## 8. Tangkapan layar

Ada di `docs/design/screenshots/`, diambil dari hasil `npm run build` dengan dataset contoh "Penjualan Toko Nusantara".
