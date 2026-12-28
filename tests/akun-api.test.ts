import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buatApp } from '../server/app';

const env = { url: 'https://contoh.supabase.co', kunci: 'sb_publishable_uji' };
const TOKEN = 'aaa.bbb.ccc';
const ID = '00000000-0000-4000-8000-000000000001';
const tiruan = (status: number, isi: unknown = null) =>
  vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(isi), { status }));
const app = (f: ReturnType<typeof tiruan>) => buatApp(env, f as unknown as typeof fetch);

describe('API akun', () => {
  it('menolak permintaan tanpa token sebelum menyentuh database', async () => {
    const f = tiruan(200);
    for (const a of ['/api/saya', `/api/unit/${ID}`, '/api/pengguna', '/api/log']) await request(app(f)).get(a).expect(401);
    await request(app(f)).get('/api/saya').set('authorization', 'Bearer rusak').expect(401);
    expect(f).not.toHaveBeenCalled();
  });
  it('meneruskan token pengguna ke fungsi database', async () => {
    const f = tiruan(200, { kode: 'ICU' });
    await request(app(f)).get(`/api/unit/${ID}`).set('authorization', `Bearer ${TOKEN}`).expect(200, { kode: 'ICU' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://contoh.supabase.co/rest/v1/rpc/buka_unit');
    expect(init.headers).toMatchObject({ apikey: env.kunci, authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(String(init.body))).toEqual({ p_unit: ID });
  });
  it('menjawab 403 untuk unit lain', async () => {
    const r = await request(app(tiruan(200, null))).get(`/api/unit/${ID}`).set('authorization', `Bearer ${TOKEN}`).expect(403);
    expect(r.body.pesan).toMatch(/tidak bertugas/);
  });
  it.each([
    [401, { code: 'PGRST301' }, 401, /Sesi berakhir/],
    [403, { code: '42501', message: 'Akses ditolak' }, 403, /tidak punya akses/],
    [400, { code: 'P0001', message: 'Nama wajib diisi' }, 400, /Nama wajib/],
    [404, { code: 'PGRST202' }, 503, /Migrasi/],
    [500, { code: 'XX000', message: 'rahasia internal' }, 500, /^Terjadi kesalahan di server\.$/],
  ])('menerjemahkan jawaban database %i', async (status, isi, kode, pesan) => {
    const r = await request(app(tiruan(status, isi))).get('/api/pengguna').set('authorization', `Bearer ${TOKEN}`).expect(kode);
    expect(r.body.pesan).toMatch(pesan);
  });
  it('memeriksa isian sebelum mengubah pengguna', async () => {
    const f = tiruan(204);
    const kirim = (b: object) => request(app(f)).put(`/api/pengguna/${ID}`).set('authorization', `Bearer ${TOKEN}`).send(b);
    await kirim({ nama: ' ', peran: null, aktif: false, unit: [] }).expect(400);
    await kirim({ nama: 'A', peran: null, aktif: true, unit: [] }).expect(400);
    await kirim({ nama: 'A', peran: 'raja', aktif: true, unit: [] }).expect(400);
    expect(f).not.toHaveBeenCalled();
    await kirim({ nama: ' A ', peran: 'perawat', aktif: true, unit: [ID] }).expect(204);
  });
});
