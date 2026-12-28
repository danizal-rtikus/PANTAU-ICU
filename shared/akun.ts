import { z } from 'zod';
import { DAFTAR_PERAN } from './peran.js';

export const peran = z.enum(DAFTAR_PERAN);
export const unit = z.object({ id: z.uuid(), kode: z.string(), nama: z.string() });

export const saya = z.object({
  id: z.uuid(),
  email: z.string(),
  nama: z.string(),
  peran: peran.nullable(),
  aktif: z.boolean(),
  sesi_sah: z.boolean(),
  // Bila migrasi 0003 belum dijalankan, anggap wajib.
  wajib_mfa: z.boolean().default(true),
  unit: z.array(unit),
});

export const ubahPengguna = z
  .object({
    nama: z.string().trim().min(1, 'Nama wajib diisi').max(120, 'Nama terlalu panjang'),
    peran: peran.nullable(),
    aktif: z.boolean(),
    unit: z.array(z.uuid()).max(50),
  })
  .refine((v) => !v.aktif || v.peran !== null, { message: 'Pilih peran sebelum mengaktifkan akun', path: ['peran'] });

export const pengguna = z.object({
  id: z.uuid(),
  email: z.string(),
  nama: z.string(),
  peran: peran.nullable(),
  aktif: z.boolean(),
  unit: z.array(z.uuid()),
});
export const daftarPengguna = z.object({ pengguna: z.array(pengguna), unit: z.array(unit) });

export const barisLog = z.object({
  id: z.number(),
  waktu: z.string(),
  tindakan: z.enum(['masuk', 'keluar', 'lihat', 'ubah', 'ditolak']),
  objek: z.string(),
  objek_nama: z.string().nullable(),
  pelaku_nama: z.string(),
  pelaku_email: z.string().nullable(),
  rincian: z.record(z.string(), z.unknown()),
});

export const kejadianSesi = z.object({ kejadian: z.enum(['masuk', 'keluar', 'keluar_otomatis']) });

export type Saya = z.infer<typeof saya>;
export type Unit = z.infer<typeof unit>;
export type Pengguna = z.infer<typeof pengguna>;
export type DaftarPengguna = z.infer<typeof daftarPengguna>;
export type UbahPengguna = z.infer<typeof ubahPengguna>;
export type BarisLog = z.infer<typeof barisLog>;
export type KejadianSesi = z.infer<typeof kejadianSesi>['kejadian'];
