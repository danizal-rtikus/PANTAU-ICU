import express, { type NextFunction, type Request, type Response } from 'express';
import type { StatusSistem } from '../shared/status.js';
import { periksaSupabase, type Lingkungan } from './periksa.js';

export const VERSI = '0.1.0';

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
    const isi: StatusSistem = {
      versi: VERSI,
      waktu: new Date().toISOString(),
      api: 'terhubung',
      ...hasil,
    };
    res.json(isi);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ pesan: 'Alamat API tidak ditemukan.' });
  });

  // Rincian kesalahan tidak dikirim ke browser dan isi permintaan tidak dicatat.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number } | null)?.status;
    const kode = status && status >= 400 && status < 500 ? status : 500;
    if (kode === 500) console.error('Kesalahan server:', err instanceof Error ? err.name : 'tidak dikenal');
    res.status(kode).json({ pesan: kode === 500 ? 'Terjadi kesalahan di server.' : 'Permintaan tidak valid.' });
  });
  return app;
}
