import { z } from 'zod';

const batas = z.number().nullable();
export const butirAmbang = z.object({
  kode: z.string(), label: z.string(), satuan: z.string(), desimal: z.number(), tb: batas, pb: batas, pa: batas, ta: batas, dasar: z.string(),
});
export const ambang = z.object({
  versi: z.number(), disahkan: z.boolean(), pengesah: z.string().nullable(), dasar: z.string(), waktu: z.string(), butir: z.array(butirAmbang),
});
export const daftarAmbang = z.object({
  boleh_ubah: z.boolean(), kini: ambang,
  riwayat: z.array(z.object({ versi: z.number(), disahkan: z.boolean(), pengesah: z.string().nullable(), dasar: z.string(), waktu: z.string(), pembuat: z.string() })),
});
export const sahkanAmbang = z.object({
  versi: z.number().int(),
  butir: z.record(z.string().max(30), z.object({ tb: batas, pb: batas, pa: batas, ta: batas })),
  pengesah: z.string().trim().min(1, 'Nama pengesah wajib diisi').max(120, 'Nama pengesah terlalu panjang'),
  dasar: z.string().trim().min(1, 'Dasar pengesahan wajib diisi').max(300, 'Dasar pengesahan terlalu panjang'),
});
export type ButirAmbang = z.infer<typeof butirAmbang>;
export type Ambang = z.infer<typeof ambang>;

export type Tingkat = 'tindakan' | 'perhatian';
export type Tanda = { tingkat: Tingkat; arah: 'bawah' | 'atas'; batas: number };

// Batas tindakan termasuk angkanya (<= dan >=). Batas perhatian tidak termasuk (< dan >).
export function tandai(a: Ambang, kode: string, v: unknown): Tanda | null {
  const b = typeof v === 'number' ? a.butir.find((x) => x.kode === kode) : undefined;
  if (!b || typeof v !== 'number') return null;
  if (b.tb !== null && v <= b.tb) return { tingkat: 'tindakan', arah: 'bawah', batas: b.tb };
  if (b.ta !== null && v >= b.ta) return { tingkat: 'tindakan', arah: 'atas', batas: b.ta };
  if (b.pb !== null && v < b.pb) return { tingkat: 'perhatian', arah: 'bawah', batas: b.pb };
  if (b.pa !== null && v > b.pa) return { tingkat: 'perhatian', arah: 'atas', batas: b.pa };
  return null;
}
