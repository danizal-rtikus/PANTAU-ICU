# PANTAU ICU

Dashboard pemantauan pasien ICU: observasi, tren, foto ventilator, dan ringkasan ronde.

**Status: Fase 1, fondasi. Hanya untuk data fiktif.** Jangan memasukkan data pasien asli ke kode, issue, database, atau folder repo ini.

## Teknologi

| Bagian | Pilihan |
| --- | --- |
| Tampilan | Vite, React, TypeScript |
| API | Node.js, Express, berjalan sebagai Vercel Function |
| Database | Supabase PostgreSQL |

## Menjalankan di komputer

Perlu Node.js 22.

1. `npm install`
2. Salin `.env.example` menjadi `.env.local`, lalu isi alamat dan kunci publishable Supabase.
3. Jalankan isi `supabase/migrations/0001_cek_koneksi.sql` di SQL Editor Supabase.
4. `npm run dev`, lalu buka http://localhost:5173

## Pemeriksaan

`npm run verify` memeriksa kunci rahasia, tipe data, pengujian, dan build. Perintah yang sama berjalan di GitHub Actions dan Vercel. Bila gagal, versi baru tidak terbit.

## Aturan rahasia

- Kunci publishable boleh dikenal publik, tetapi tetap diatur lewat variabel lingkungan.
- Kunci `sb_secret_`, `service_role`, dan kunci AI tidak pernah masuk repo atau kode browser.
- Setiap tabel baru wajib mengaktifkan Row Level Security.

## Susunan folder

| Folder | Isi |
| --- | --- |
| `src` | Tampilan |
| `server` | Logika API |
| `api` | Pintu masuk untuk Vercel |
| `shared` | Tipe dan validasi bersama |
| `supabase/migrations` | Perubahan database, berurutan |
| `tests` | Pengujian otomatis |
