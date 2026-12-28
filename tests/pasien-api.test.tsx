// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buatApp } from '../server/app';
import { angka, dariIsian, keIsian } from '../src/format';
import { KartuBed } from '../src/pages/HalamanPetaUnit';

const ID = '00000000-0000-4000-8000-000000000001';
const isian = { no_rm: 'UJI-1', nama: 'Contoh', tanggal_lahir: '1970-01-01', jenis_kelamin: 'L', diagnosis: 'ARDS', dpjp: 'dr. Uji', alergi: null, bb: 60.5, tb: null, masuk: '2026-12-29T00:00:00.000Z' };
const siapkan = (isi: unknown) => {
  const f = vi.fn(async () => new Response(JSON.stringify(isi), { status: 200 }));
  const app = buatApp({ url: 'https://contoh.supabase.co', kunci: 'x' }, f as unknown as typeof fetch);
  const kirim = (m: 'get' | 'post' | 'put', a: string, b?: object) => request(app)[m](a).set('authorization', 'Bearer a.b.c').send(b);
  return { f, kirim };
};
afterEach(cleanup);

describe('API pasien', () => {
  it('meneruskan isian yang benar dan menolak yang salah sebelum database', async () => {
    const { f, kirim } = siapkan({ rawat_id: ID });
    for (const salah of [{ nama: ' ' }, { bb: 900 }, { bb: 'berat' }, { jenis_kelamin: '' }, { tanggal_lahir: '' }, { masuk: 'kemarin' }])
      await kirim('post', `/api/bed/${ID}/terima`, { ...isian, ...salah }).expect(400);
    await kirim('post', `/api/rawat/${ID}/keluar`, { cara: 'kabur', waktu: isian.masuk, catatan: null }).expect(400);
    await kirim('put', `/api/rawat/${ID}`, { data: isian, alasan: '' }).expect(400);
    await kirim('put', '/api/bed/abc', { status: 'siap' }).expect(400);
    expect(f).not.toHaveBeenCalled();
    await kirim('post', `/api/bed/${ID}/terima`, isian).expect(201);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/rpc\/terima_pasien$/);
    expect(JSON.parse(String(init.body))).toEqual({ p_bed: ID, p_data: isian });
  });
  it('mengubah null dari database menjadi 403 di semua alamat', async () => {
    const { kirim } = siapkan(null);
    for (const a of [`/api/unit/${ID}`, `/api/unit/${ID}/versi`, `/api/unit/${ID}/keluar`, `/api/rawat/${ID}`]) await kirim('get', a).expect(403);
    await kirim('post', `/api/rawat/${ID}/pindah`, { bed: ID }).expect(403);
  });
});

it('memperlakukan isian waktu sebagai WIB dan menjaga detik bila tidak diubah', () => {
  const asli = '2026-12-29T00:43:21.123+00:00';
  expect(keIsian(asli)).toBe('2026-12-29T07:43');
  expect(dariIsian('2026-12-29T07:43', asli)).toBe(asli);
  expect(dariIsian('2026-12-29T08:00', asli)).toBe('2026-12-29T01:00:00.000Z');
  expect(dariIsian('', asli)).toBe('');
  expect([angka('60,5'), angka(''), angka('x')]).toEqual([60.5, null, NaN]);
});

describe('kartu bed', () => {
  const kartu = (b: object, bolehUbah = true) =>
    render(<MemoryRouter><KartuBed b={{ id: ID, kode: '04', status: 'siap', pasien: null, ...b }} ambang={{ versi: 1, disahkan: false, pengesah: null, dasar: '', waktu: '', butir: [] }} bolehUbah={bolehUbah} terima={() => undefined} status={() => undefined} /></MemoryRouter>);
  it('menawarkan penerimaan hanya di bed siap dan untuk yang berwenang', () => {
    kartu({});
    expect(screen.getByRole('button', { name: 'Terima pasien di bed 04' })).toBeTruthy();
    cleanup();
    kartu({ status: 'dibersihkan' });
    expect(screen.queryByRole('button', { name: /Terima/ })).toBeNull();
    cleanup();
    kartu({}, false);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('untuk layar dinding hanya menampilkan inisial tanpa tautan', () => {
    kartu({ pasien: { inisial: 'C.A.', hari_ke: 2 } }, false);
    expect(screen.getByText('C.A.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/Alergi/)).toBeNull();
  });
});
