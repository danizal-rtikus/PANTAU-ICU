import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { kejadianSesi, ubahPengguna } from '../shared/akun.js';
import type { StatusSistem } from '../shared/status.js';
import { periksaSupabase, type Lingkungan } from './periksa.js';
import { GalatApi, panggilFungsi } from './rpc.js';

export const VERSI = '0.2.1';

function baca<T>(skema: z.ZodType<T>, nilai: unknown): T {
  const hasil = skema.safeParse(nilai);
  if (!hasil.success) throw new GalatApi(400, hasil.error.issues[0]?.message ?? 'Isian tidak valid.');
  return hasil.data;
}

export function buatApp(env: Lingkungan, ambil: typeof fetch = fetch) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '3mb' }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', async (_req, res) => {
    const hasil = await periksaSupabase(env, ambil);
    const isi: StatusSistem = { versi: VERSI, waktu: new Date().toISOString(), api: 'terhubung', ...hasil };
    res.json(isi);
  });

  const panggil = (req: Request, nama: string, argumen?: Record<string, unknown>) => {
    const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw new GalatApi(401, 'Silakan masuk dulu.');
    return panggilFungsi(env, ambil, token, nama, argumen);
  };
  const idValid = (req: Request) => baca(z.uuid('Alamat tidak valid.'), req.params.id);

  app.get('/api/saya', async (req, res) => {
    const isi = await panggil(req, 'saya');
    if (!isi) throw new GalatApi(403, 'Akun ini belum terdaftar.');
    res.json(isi);
  });

  app.post('/api/sesi', async (req, res) => {
    await panggil(req, 'catat_sesi', { p_kejadian: baca(kejadianSesi, req.body).kejadian });
    res.status(204).end();
  });

  app.get('/api/unit/:id', async (req, res) => {
    const isi = await panggil(req, 'buka_unit', { p_unit: idValid(req) });
    if (!isi) throw new GalatApi(403, 'Anda tidak bertugas di unit ini. Percobaan ini tercatat.');
    res.json(isi);
  });

  app.get('/api/pengguna', async (req, res) => {
    res.json(await panggil(req, 'daftar_pengguna'));
  });

  app.put('/api/pengguna/:id', async (req, res) => {
    const id = idValid(req);
    const v = baca(ubahPengguna, req.body);
    await panggil(req, 'atur_pengguna', { p_id: id, p_nama: v.nama, p_peran: v.peran, p_aktif: v.aktif, p_unit: v.unit });
    res.status(204).end();
  });

  app.get('/api/log', async (req, res) => {
    const sebelum = req.query.sebelum === undefined ? null : baca(z.coerce.number().int().positive(), req.query.sebelum);
    res.json(await panggil(req, 'daftar_log', { p_sebelum: sebelum, p_batas: 50 }));
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ pesan: 'Alamat API tidak ditemukan.' });
  });

  // Rincian kesalahan tidak dikirim ke browser dan isi permintaan tidak dicatat.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GalatApi) {
      res.status(err.status).json({ pesan: err.message });
      return;
    }
    const status = (err as { status?: number } | null)?.status;
    const kode = status && status >= 400 && status < 500 ? status : 500;
    if (kode === 500) console.error('Kesalahan server:', err instanceof Error ? err.name : 'tidak dikenal');
    res.status(kode).json({ pesan: kode === 500 ? 'Terjadi kesalahan di server.' : 'Permintaan tidak valid.' });
  });
  return app;
}
