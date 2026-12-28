import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buatApp } from '../server/app';
import { statusSistem } from '../shared/status';

const env = { url: 'https://contoh.supabase.co/', kunci: 'sb_publishable_uji' };
const jawab = (auth: number, db: number) =>
  vi.fn(async (url: string | URL | Request) =>
    new Response('true', { status: String(url).includes('/auth/') ? auth : db }),
  );

describe('GET /api/health', () => {
  it('melaporkan semua terhubung dan mengirim kunci lewat header apikey saja', async () => {
    const ambil = jawab(200, 200);
    const res = await request(buatApp(env, ambil as typeof fetch)).get('/api/health').expect(200);
    expect(statusSistem.parse(res.body)).toMatchObject({ api: 'terhubung', supabase: 'terhubung', database: 'terhubung' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(res.body)).not.toContain(env.kunci);
    const [url, init] = ambil.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://contoh.supabase.co/auth/v1/health');
    expect(init.headers).toMatchObject({ apikey: env.kunci });
    expect(init.headers).not.toHaveProperty('authorization');
  });

  it('meminta migrasi bila fungsi database belum ada', async () => {
    const res = await request(buatApp(env, jawab(200, 404) as typeof fetch)).get('/api/health');
    expect(res.body).toMatchObject({ supabase: 'terhubung', database: 'perlu_migrasi' });
  });

  it('melaporkan gagal bila kunci ditolak', async () => {
    const res = await request(buatApp(env, jawab(401, 401) as typeof fetch)).get('/api/health');
    expect(res.body).toMatchObject({ supabase: 'gagal', database: 'gagal' });
  });

  it('tetap menjawab saat Supabase tidak terjangkau', async () => {
    const putus = vi.fn(async () => { throw new Error('putus'); });
    const res = await request(buatApp(env, putus as unknown as typeof fetch)).get('/api/health').expect(200);
    expect(res.body).toMatchObject({ api: 'terhubung', supabase: 'gagal', database: 'gagal' });
  });

  it('menandai pengaturan yang belum diisi', async () => {
    const res = await request(buatApp({})).get('/api/health');
    expect(res.body).toMatchObject({ supabase: 'belum_diatur', database: 'belum_diatur' });
  });
});

describe('penanganan kesalahan', () => {
  it('menjawab 404 untuk alamat API yang tidak ada', async () => {
    await request(buatApp({})).get('/api/tidak-ada').expect(404);
  });
  it('menolak JSON rusak tanpa membocorkan rincian', async () => {
    const res = await request(buatApp({})).post('/api/health').set('content-type', 'application/json').send('{rusak').expect(400);
    expect(res.body).toEqual({ pesan: 'Permintaan tidak valid.' });
  });
});
