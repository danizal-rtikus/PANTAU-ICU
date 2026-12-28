import { z } from 'zod';
import { ambang } from './ambang.js';

export const JENIS_CAIRAN = { infus: 'Infus', obat_kontinu: 'Obat kontinu', lain_masuk: 'Cairan masuk lain', lain_keluar: 'Cairan keluar lain' } as const;
export type JenisCairan = keyof typeof JENIS_CAIRAN;
const jenisCairan = z.enum(Object.keys(JENIS_CAIRAN) as [JenisCairan, ...JenisCairan[]], 'Pilih jenis cairan');

const kode = z.string().regex(/^([a-z][a-z0-9_]{0,30}|c:\d{1,15})$/, 'Parameter tidak dikenal');
const isi = z.union([z.number(), z.string().max(60)], 'Nilai tidak valid');
const nilai = z.record(z.string(), isi);

export const parameter = z.object({
  kode: z.string(), grup: z.enum(['vital', 'kesadaran', 'napas', 'ventilator', 'neuro', 'masuk', 'keluar', 'lab_agd', 'lab_darah', 'lab_kimia', 'lab_koagulasi', 'lab_lain']), label: z.string(), satuan: z.string(),
  tipe: z.enum(['angka', 'pilihan', 'teks']), min: z.number().nullable(), maks: z.number().nullable(),
  wajar_min: z.number().nullable(), wajar_maks: z.number().nullable(), desimal: z.number(), pilihan: z.array(z.string()).nullable(),
});
export const jalur = z.object({ id: z.number(), jenis: jenisCairan, nama: z.string(), henti: z.string().nullable() });
export const barisJam = z.object({ jam: z.string(), nilai, diubah: z.string(), pencatat: z.string() });
export const lembarObservasi = z.object({
  rawat_id: z.uuid(), unit_id: z.uuid(), nama: z.string(), no_rm: z.string(), umur: z.number(), diagnosis: z.string(), bed: z.string(),
  masuk: z.string(), keluar: z.string().nullable(), boleh_ubah: z.boolean(), hari: z.string(), awal: z.string(), sekarang: z.string(),
  parameter: z.array(parameter), ambang, jalur: z.array(jalur), jam: z.array(barisJam),
  koreksi: z.array(z.object({
    id: z.number(), jam: z.string(), waktu: z.string(), alasan: z.string(), pelaku: z.string(),
    sebelum: z.record(z.string(), isi.nullable()), sesudah: z.record(z.string(), isi.nullable()),
  })),
});
export const simpanObservasi = z.object({
  jam: z.iso.datetime({ offset: true, error: 'Jam tidak valid' }),
  nilai: z.record(kode, isi.nullable()),
  sebelum: z.record(kode, isi.nullable()),
  alasan: z.string().trim().max(300, 'Alasan terlalu panjang').nullable(),
  yakin: z.boolean(),
});
export const hasilSimpan = z.object({ tersimpan: z.boolean(), perlu_yakin: z.array(z.string()) });
export const lembarLab = z.object({
  masuk: z.string(), keluar: z.string().nullable(), boleh_ubah: z.boolean(), parameter: z.array(parameter), ambang,
  hasil: z.array(z.object({ waktu: z.string(), nilai, diubah: z.string(), pencatat: z.string(), periksa: z.string().nullable() })),
  koreksi: z.array(z.object({
    id: z.number(), sampel: z.string(), waktu: z.string(), alasan: z.string(), pelaku: z.string(),
    sebelum: z.record(z.string(), isi.nullable()), sesudah: z.record(z.string(), isi.nullable()),
  })),
});
export const simpanLab = simpanObservasi.omit({ jam: true }).extend({ waktu: z.iso.datetime({ offset: true, error: 'Waktu sampel tidak valid' }) });
export type LembarLab = z.infer<typeof lembarLab>;
export const tambahCairan = z.object({ jenis: jenisCairan, nama: z.string().trim().min(1, 'Nama cairan wajib diisi').max(60, 'Nama cairan terlalu panjang') });
export const hariObservasi = z.iso.date('Tanggal tidak valid');

export type Parameter = z.infer<typeof parameter>;
export type Jalur = z.infer<typeof jalur>;
export type LembarObservasi = z.infer<typeof lembarObservasi>;
export type BarisJam = z.infer<typeof barisJam>;
export type Nilai = z.infer<typeof nilai>;

export const JAM_MS = 3_600_000;
export const hitungMap = (sistol: unknown, diastol: unknown) =>
  typeof sistol === 'number' && typeof diastol === 'number' && sistol > diastol ? Math.round((sistol + 2 * diastol) / 3) : null;

export type Balans = { mulai: number; jam: number; masuk: number; keluar: number; balans: number; terisi: number };
// Arah setiap kode cairan: +1 masuk, -1 keluar.
export function arahCairan(p: Pick<Parameter, 'kode' | 'grup'>[], j: Pick<Jalur, 'id' | 'jenis'>[]): Map<string, 1 | -1> {
  const arah = new Map<string, 1 | -1>();
  for (const x of p) if (x.grup === 'masuk' || x.grup === 'keluar') arah.set(x.kode, x.grup === 'masuk' ? 1 : -1);
  for (const x of j) arah.set(`c:${x.id}`, x.jenis === 'lain_keluar' ? -1 : 1);
  return arah;
}
const rapi = (n: number) => Math.round(n * 10) / 10;
// Menjumlah cairan dari jam `mulai` selama `jam` jam. `terisi` = banyaknya jam yang punya catatan cairan.
export function hitungBalans(baris: Pick<BarisJam, 'jam' | 'nilai'>[], arah: Map<string, 1 | -1>, mulai: number, jam: number): Balans {
  let masuk = 0, keluar = 0, terisi = 0;
  for (const b of baris) {
    const t = Date.parse(b.jam);
    if (t < mulai || t >= mulai + jam * JAM_MS) continue;
    let ada = false;
    for (const [k, v] of Object.entries(b.nilai)) {
      const a = arah.get(k);
      if (!a || typeof v !== 'number') continue;
      ada = true;
      if (a === 1) masuk += v; else keluar += v;
    }
    if (ada) terisi++;
  }
  return { mulai, jam, masuk: rapi(masuk), keluar: rapi(keluar), balans: rapi(masuk - keluar), terisi };
}
