import { z } from 'zod';

export const dataRonde = z.object({
  boleh_ubah: z.boolean(),
  catatan: z.array(z.object({ id: z.number(), isi: z.string(), waktu: z.string(), pelaku: z.string() })),
  tugas: z.array(z.object({ id: z.number(), isi: z.string(), untuk: z.string(), dibuat: z.string(), pembuat: z.string(), selesai: z.string().nullable(), penyelesai: z.string().nullable() })),
  tanggapan: z.array(z.object({ kode: z.string(), catatan: z.string(), waktu: z.string(), pelaku: z.string() })),
});
export const catatRonde = z.object({
  jenis: z.enum(['catatan', 'tugas', 'tanggapan']),
  isi: z.string().trim().min(1, 'Tulis isinya lebih dulu').max(600, 'Tulisan terlalu panjang'),
  untuk: z.string().trim().max(60, 'Nama terlalu panjang').nullable(),
});
export const selesaiTugas = z.object({ selesai: z.boolean() });
export type DataRonde = z.infer<typeof dataRonde>;
