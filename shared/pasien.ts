import { z } from 'zod';
import { ambang } from './ambang.js';

export const STATUS_BED = { siap: 'Siap dipakai', dibersihkan: 'Sedang dibersihkan', rusak: 'Tidak dapat dipakai' } as const;
export const CARA_KELUAR = {
  pindah_ruang: 'Pindah ruang rawat',
  pulang: 'Pulang',
  rujuk: 'Dirujuk ke RS lain',
  meninggal: 'Meninggal',
  salah_input: 'Salah input, batalkan penerimaan',
} as const;
export type StatusBed = keyof typeof STATUS_BED;
export type CaraKeluar = keyof typeof CARA_KELUAR;

const statusBed = z.enum(Object.keys(STATUS_BED) as [StatusBed, ...StatusBed[]]);
const caraKeluar = z.enum(Object.keys(CARA_KELUAR) as [CaraKeluar, ...CaraKeluar[]]);
const kelamin = z.enum(['L', 'P'], 'Pilih jenis kelamin');
const waktu = z.iso.datetime({ offset: true, error: 'Waktu tidak valid' });
const wajib = (nama: string, maks: number) => z.string().trim().min(1, `${nama} wajib diisi`).max(maks, `${nama} terlalu panjang`);

// Layar dinding hanya menerima inisial dan hari rawat, jadi kolom lain boleh tidak ada.
export const pasienDiBed = z.object({
  inisial: z.string(),
  hari_ke: z.number(),
  rawat_id: z.uuid().optional(),
  nama: z.string().optional(),
  no_rm: z.string().optional(),
  jenis_kelamin: kelamin.optional(),
  umur: z.number().optional(),
  diagnosis: z.string().optional(),
  dpjp: z.string().optional(),
  alergi: z.string().nullish(),
  masuk: z.string().optional(),
  vital: z.object({ jam: z.string(), map: z.number().nullable(), hr: z.number().nullable(), spo2: z.number().nullable(), rr: z.number().nullable(),
    sistol: z.number().nullish(), suhu: z.number().nullish() }).nullish(),
  lab: z.record(z.string(), z.number()).optional(),
});
export const bed = z.object({ id: z.uuid(), kode: z.string(), status: statusBed, pasien: pasienDiBed.nullable() });
export const petaUnit = z.object({
  id: z.uuid(), kode: z.string(), nama: z.string(), versi: z.number(), ambang, waktu: z.string(), boleh_ubah: z.boolean(), bed: z.array(bed),
});

export const isianPasien = z.object({
  no_rm: wajib('Nomor RM', 30),
  nama: wajib('Nama', 120),
  tanggal_lahir: z.iso.date('Tanggal lahir wajib diisi'),
  jenis_kelamin: kelamin,
  diagnosis: wajib('Diagnosis', 300),
  dpjp: wajib('DPJP', 120),
  alergi: z.string().trim().max(300, 'Alergi terlalu panjang').nullable(),
  bb: z.number('Berat badan harus angka').min(20, 'Berat badan paling sedikit 20 kg').max(400, 'Berat badan paling banyak 400 kg').nullable(),
  tb: z.number('Tinggi badan harus angka').min(50, 'Tinggi badan paling sedikit 50 cm').max(250, 'Tinggi badan paling banyak 250 cm').nullable(),
  masuk: waktu,
});
export const koreksiPasien = z.object({ data: isianPasien, alasan: wajib('Alasan koreksi', 300) });
export const pindahBed = z.object({ bed: z.uuid('Pilih bed tujuan') });
export const keluarPasien = z.object({
  cara: z.enum(caraKeluar.options, 'Pilih cara keluar'), waktu, catatan: z.string().trim().max(500, 'Catatan terlalu panjang').nullable(),
});
export const ubahBed = z.object({ status: statusBed });

export const detailPasien = z.object({
  rawat_id: z.uuid(), unit_id: z.uuid(), no_rm: z.string(), nama: z.string(), tanggal_lahir: z.string(), jenis_kelamin: kelamin,
  umur: z.number(), hari_ke: z.number(), diagnosis: z.string(), dpjp: z.string(), alergi: z.string().nullable(),
  bb: z.number().nullable(), tb: z.number().nullable(), masuk: z.string(), keluar: z.string().nullable(),
  cara_keluar: caraKeluar.nullable(), catatan_keluar: z.string().nullable(), boleh_ubah: z.boolean(),
  bed: z.array(z.object({ kode: z.string(), mulai: z.string(), selesai: z.string().nullable() })),
  koreksi: z.array(z.object({
    waktu: z.string(), pelaku: z.string(), alasan: z.string(),
    sebelum: z.record(z.string(), z.unknown()), sesudah: z.record(z.string(), z.unknown()),
  })),
});
export const daftarKeluar = z.array(z.object({
  rawat_id: z.uuid(), nama: z.string(), no_rm: z.string(), diagnosis: z.string(), masuk: z.string(), keluar: z.string(), cara_keluar: caraKeluar,
}));

export type Bed = z.infer<typeof bed>;
export type PetaUnit = z.infer<typeof petaUnit>;
export type IsianPasien = z.infer<typeof isianPasien>;
export type DetailPasien = z.infer<typeof detailPasien>;
