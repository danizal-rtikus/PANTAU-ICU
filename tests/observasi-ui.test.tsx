// @vitest-environment jsdom
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buatApp } from '../server/app';
import { JAM_MS } from '../shared/observasi';
import { geserHari, teksTanda } from '../src/format';
import { potong, titikGrafik } from '../src/GrafikHemodinamik';
import { bacaIsian } from '../src/pages/HalamanObservasi';

const ID = '00000000-0000-4000-8000-000000000001';

it('membaca isian angka dengan koma dan menolak yang mustahil', () => {
  const suhu = { tipe: 'angka' as const, min: 25, maks: 45, desimal: 1 };
  expect(bacaIsian(suhu, ' 38,6 ')).toEqual({ nilai: 38.6 });
  expect(bacaIsian(suhu, '')).toEqual({ nilai: null });
  expect(bacaIsian(suhu, '386')).toEqual({ galat: 'Isi antara 25 dan 45' });
  expect(bacaIsian(suhu, '38,65')).toEqual({ galat: 'Paling banyak 1 angka di belakang koma' });
  expect(bacaIsian(suhu, '1e2')).toEqual({ galat: 'Isi dengan angka' });
  expect(bacaIsian({ tipe: 'angka', min: -10, maks: 50, desimal: 0 }, '−3')).toEqual({ nilai: -3 });
});
it('grafik memakai angka yang diinput dan terputus pada jam kosong', () => {
  const akhir = Date.parse('2026-12-29T10:00:00Z');
  const b = (lalu: number, nilai: Record<string, number>) => ({ jam: new Date(akhir - lalu * JAM_MS).toISOString(), nilai, diubah: '', pencatat: '' });
  const t = titikGrafik([b(5, { sistol: 120, diastol: 60, hr: 80 }), b(4, { sistol: 118, diastol: 58 }), b(1, { sistol: 100, diastol: 50 }), b(30, { hr: 1 })], akhir, 8);
  expect(t).toHaveLength(9);
  expect(t[3]).toMatchObject({ s: 120, d: 60, m: 80, h: 80 });
  expect(potong(t, 'm').map((g) => g.map((p) => p.m))).toEqual([[80, 78], [67]]);
  expect(potong(t, 'h')).toHaveLength(1);
});
it('menggeser hari melewati akhir tahun dan menulis tanda balans', () => {
  expect([geserHari('2026-12-31', 1), geserHari('2026-03-01', -1)]).toEqual(['2027-01-01', '2026-02-28']);
  expect([teksTanda(520), teksTanda(-30.5), teksTanda(0)]).toEqual(['+520', '−30,5', '0']);
});
describe('API observasi', () => {
  it('memeriksa bentuk isian sebelum database', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ tersimpan: true, perlu_yakin: [] }), { status: 200 }));
    const app = buatApp({ url: 'https://contoh.supabase.co', kunci: 'x' }, f as unknown as typeof fetch);
    const put = (b: object) => request(app).put(`/api/rawat/${ID}/observasi`).set('authorization', 'Bearer a.b.c').send(b);
    const baik = { jam: '2026-12-29T07:00:00.000Z', nilai: { hr: 80, 'c:12': null }, sebelum: { 'c:12': 5 }, alasan: 'x', yakin: false };
    await put({ ...baik, jam: 'tujuh' }).expect(400);
    await put({ ...baik, nilai: { 'HR; drop': 1 } }).expect(400);
    await put({ ...baik, nilai: { hr: { a: 1 } } }).expect(400);
    await request(app).get(`/api/rawat/${ID}/observasi?hari=kemarin`).set('authorization', 'Bearer a.b.c').expect(400);
    await request(app).put('/api/cairan/abc/henti').set('authorization', 'Bearer a.b.c').send({}).expect(400);
    expect(f).not.toHaveBeenCalled();
    await put(baik).expect(200, { tersimpan: true, perlu_yakin: [] });
  });
});
