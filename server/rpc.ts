import type { Lingkungan } from './periksa.js';

export class GalatApi extends Error {
  constructor(readonly status: number, pesan: string) {
    super(pesan);
  }
}

// Memanggil fungsi database dengan token milik pengguna. Supabase memeriksa keaslian token,
// lalu fungsi database memeriksa peran. API ini tidak memegang kunci rahasia.
export async function panggilFungsi(
  env: Lingkungan,
  ambil: typeof fetch,
  token: string,
  nama: string,
  argumen: Record<string, unknown> = {},
): Promise<unknown> {
  if (!env.url || !env.kunci) throw new GalatApi(503, 'Database belum diatur.');
  let res: Response;
  try {
    res = await ambil(`${env.url.replace(/\/+$/, '')}/rest/v1/rpc/${nama}`, {
      method: 'POST',
      headers: { apikey: env.kunci, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(argumen),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new GalatApi(503, 'Database tidak dapat dihubungi. Coba lagi.');
  }
  if (res.status === 204) return null;
  const isi = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
  if (res.ok) return isi;
  if (res.status === 401) throw new GalatApi(401, 'Sesi berakhir. Silakan masuk lagi.');
  if (res.status === 403) throw new GalatApi(403, 'Anda tidak punya akses ke bagian ini.');
  if (isi?.code === 'PGRST202') throw new GalatApi(503, 'Migrasi database belum lengkap. Jalankan berkas terbaru di supabase/migrations.');
  // P0001 adalah pesan yang sengaja ditulis di fungsi database, aman ditampilkan.
  if (isi?.code === 'P0001' && isi.message) throw new GalatApi(400, isi.message);
  throw new GalatApi(500, 'Terjadi kesalahan di server.');
}
