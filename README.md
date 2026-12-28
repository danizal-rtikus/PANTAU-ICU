# PANTAU ICU

Dashboard pemantauan pasien ICU: observasi, tren, foto ventilator, dan ringkasan ronde.

**Status: Fase 3, peta bed dan pasien. Hanya untuk data fiktif.** Jangan memasukkan data pasien asli ke kode, issue, database, atau folder repo ini.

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
3. Jalankan berkas di `supabase/migrations` secara berurutan di SQL Editor Supabase, masing-masing satu kali.
4. `npm run dev`, lalu buka http://localhost:5173

## Pemeriksaan

`npm run verify` memeriksa kunci rahasia, tipe data, pengujian, dan build. Perintah yang sama berjalan di GitHub Actions dan Vercel. Bila gagal, versi baru tidak terbit.

## Aturan rahasia

- Kunci publishable boleh dikenal publik, tetapi tetap diatur lewat variabel lingkungan.
- Kunci `sb_secret_`, `service_role`, dan kunci AI tidak pernah masuk repo atau kode browser.
- Tabel dibuat di skema `privat` dengan Row Level Security aktif. Aplikasi hanya memanggil fungsi di skema `public`.

## Akun dan hak akses

1. Matikan pendaftaran mandiri di Supabase: Authentication, Sign In / Providers, Allow new users to sign up.
2. Buat akun di Authentication, Users, Add user. Akun baru selalu tidak aktif.
3. Jadikan akun pertama sebagai admin lewat SQL Editor: `select privat.jadikan_admin('email@contoh.id');`
4. Admin mengatur nama, peran, unit, dan status akun lain dari menu Pengguna.

Aturan sesi: keluar otomatis setelah 15 menit tanpa aktivitas, dan masuk ulang setiap 12 jam. Batas 12 jam diperiksa di database.

Verifikasi dua langkah (MFA) dimatikan selama prototipe. **Wajib dinyalakan sebelum data pasien asli masuk**, lewat SQL Editor: `select privat.atur_mfa(true);`

Setelah MFA menyala, bila ponsel autentikator hilang, admin Supabase menghapus faktor MFA pengguna itu, lalu pengguna memasang ulang saat masuk.

## Bed dan pasien

- Migrasi `0004` menyiapkan bed 01 sampai 10 di unit ICU Dewasa.
- Isi pasien fiktif lewat SQL Editor: `select privat.isi_contoh();` Aman dijalankan lebih dari sekali.
- Selama `mode_uji` di `privat.pengaturan` menyala, database hanya menerima nomor RM berawalan `UJI-`. Dimatikan di Fase 8 setelah izin rumah sakit lengkap.
- Database menjaga satu bed satu pasien, juga saat dua komputer menyimpan bersamaan.
- Perubahan dikirim ke komputer lain lewat Supabase Realtime tanpa isi klinis. Bila sinyal itu tidak tersambung, aplikasi memeriksa nomor versi unit tiap 3 detik.
- Koreksi data pasien wajib beralasan, dan nilai lamanya tersimpan. Log audit hanya memuat nama kolom, bukan isinya.

## Tema tampilan

Bawaannya terang dan tidak mengikuti sistem operasi. Tombol di bilah atas mengganti tema, dan pilihannya disimpan per browser.

## Susunan folder

| Folder | Isi |
| --- | --- |
| `src` | Tampilan |
| `server` | Logika API |
| `api` | Pintu masuk untuk Vercel |
| `shared` | Tipe dan validasi bersama |
| `supabase/migrations` | Perubahan database, berurutan |
| `tests` | Pengujian otomatis |
