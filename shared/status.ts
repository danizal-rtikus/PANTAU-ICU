import { z } from 'zod';

export const keadaan = z.enum(['terhubung', 'perlu_migrasi', 'belum_diatur', 'gagal']);

export const statusSistem = z.object({
  versi: z.string(),
  waktu: z.iso.datetime(),
  api: keadaan,
  supabase: keadaan,
  database: keadaan,
});

export type Keadaan = z.infer<typeof keadaan>;
export type StatusSistem = z.infer<typeof statusSistem>;
