import type { z } from 'zod';
import { supabase } from './supabase';

export class GalatPermintaan extends Error {
  constructor(readonly status: number, pesan: string) {
    super(pesan);
  }
}

async function kirim(jalur: string, init: RequestInit = {}): Promise<Response> {
  const sesi = (await supabase?.auth.getSession())?.data.session;
  let res: Response;
  try {
    res = await fetch(jalur, {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(sesi ? { authorization: `Bearer ${sesi.access_token}` } : {}),
      },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new GalatPermintaan(0, 'Tidak ada koneksi ke server.');
  }
  if (!res.ok) {
    const isi = (await res.json().catch(() => null)) as { pesan?: string } | null;
    throw new GalatPermintaan(res.status, isi?.pesan ?? 'Server tidak menjawab dengan benar.');
  }
  return res;
}

export async function ambil<T>(jalur: string, skema: z.ZodType<T, unknown>, signal?: AbortSignal): Promise<T> {
  return skema.parse(await (await kirim(jalur, signal ? { signal } : {})).json());
}

export async function simpan(jalur: string, metode: 'POST' | 'PUT', isi: unknown): Promise<unknown> {
  const res = await kirim(jalur, { method: metode, body: JSON.stringify(isi) });
  return res.status === 204 ? null : res.json();
}

export const pesanGalat = (e: unknown) => (e instanceof GalatPermintaan ? e.message : 'Terjadi kesalahan. Coba lagi.');
