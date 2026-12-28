import type { Keadaan } from '../shared/status.js';

type Ambil = typeof fetch;
export type Lingkungan = { url?: string | undefined; kunci?: string | undefined };

const BATAS_WAKTU_MS = 5000;

// Kunci publishable bukan JWT, jadi hanya dikirim lewat header apikey.
function panggil(ambil: Ambil, url: string, kunci: string, init: RequestInit = {}) {
  return ambil(url, {
    ...init,
    headers: { apikey: kunci, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(BATAS_WAKTU_MS),
  });
}

export async function periksaSupabase(
  env: Lingkungan,
  ambil: Ambil = fetch,
): Promise<{ supabase: Keadaan; database: Keadaan }> {
  if (!env.url || !env.kunci) return { supabase: 'belum_diatur', database: 'belum_diatur' };
  const dasar = env.url.replace(/\/+$/, '');
  const kunci = env.kunci;

  const [auth, db] = await Promise.allSettled([
    panggil(ambil, `${dasar}/auth/v1/health`, kunci),
    panggil(ambil, `${dasar}/rest/v1/rpc/cek_koneksi`, kunci, { method: 'POST', body: '{}' }),
  ]);

  const supabase: Keadaan = auth.status === 'fulfilled' && auth.value.ok ? 'terhubung' : 'gagal';
  let database: Keadaan = 'gagal';
  if (db.status === 'fulfilled') {
    if (db.value.ok) database = 'terhubung';
    // 404 dari PostgREST: fungsi cek_koneksi belum dibuat.
    else if (db.value.status === 404) database = 'perlu_migrasi';
  }
  return { supabase, database };
}
