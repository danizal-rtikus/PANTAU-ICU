# PANTAU ICU

Dashboard pemantauan pasien ICU: observasi, tren, foto ventilator, dan ringkasan ronde.

**Status: Fase 5, lab, peringatan, dan ringkasan ronde. Hanya untuk data fiktif.** Jangan memasukkan data pasien asli ke kode, issue, database, atau folder repo ini.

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

## Observasi dan cairan

- Hari pencatatan mulai pukul 06.00. Balans 4 jam, shift 8 jam (06, 14, 22), dan 24 jam dihitung dari situ. Mengubahnya: `update privat.pengaturan set jam_mulai_hari = 7;`
- Batas tiap parameter ada di tabel `privat.parameter`. `min` dan `maks` menolak nilai mustahil. `wajar_min` dan `wajar_maks` hanya meminta konfirmasi salah ketik, bukan ambang peringatan klinis.
- MAP dihitung dari (sistol + 2 x diastol) / 3.
- Mengubah nilai yang sudah tersimpan wajib beralasan, dan nilai lamanya disimpan di `privat.riwayat_observasi`.
- Observasi fiktif untuk pasien contoh: `select privat.isi_contoh_observasi();`

## Lab, ambang, dan ronde

- Rasio P/F = PaO2 x 100 / FiO2, hanya bila keduanya dari sampel yang sama.
- pH, PCO2, dan HCO3 diperiksa silang dengan persamaan Henderson-Hasselbalch, toleransi 0,05. Bila tidak cocok, aplikasi meminta konfirmasi.
- Ambang disimpan berversi di `privat.ambang`. Versi 1 adalah usulan dan **belum disahkan**. Intensivis mengesahkannya dari menu Ambang, dengan nama pengesah dan dasarnya.
- Data usang: tanda vital terakhir lebih dari 2 jam. Data belum lengkap: jam dalam 8 jam terakhir tanpa sistol, HR, RR, atau SpO2.
- Hasil lab fiktif: `select privat.isi_contoh_lab();`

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
