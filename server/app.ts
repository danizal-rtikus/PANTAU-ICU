import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { kejadianSesi, ubahPengguna } from '../shared/akun.js';
import { sahkanAmbang } from '../shared/ambang.js';
import { hariObservasi, simpanLab, simpanObservasi, tambahCairan } from '../shared/observasi.js';
import { isianPasien, keluarPasien, koreksiPasien, pindahBed, ubahBed } from '../shared/pasien.js';
import { catatRonde, selesaiTugas } from '../shared/ronde.js';
import type { StatusSistem } from '../shared/status.js';
import { periksaSupabase, type Lingkungan } from './periksa.js';
import { GalatApi, panggilFungsi } from './rpc.js';

export const VERSI = '0.5.0';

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

  // Fungsi database mengembalikan null bila akses ditolak, supaya percobaannya tetap tercatat.
  const berizin = async (req: Request, nama: string, argumen: Record<string, unknown>, pesan = 'Anda tidak punya akses ke data ini. Percobaan ini tercatat.') => {
    const isi = await panggil(req, nama, argumen);
    if (isi === null) throw new GalatApi(403, pesan);
    return isi;
  };

  app.get('/api/unit/:id', async (req, res) => {
    res.json(await berizin(req, 'peta_unit', { p_unit: idValid(req) }, 'Anda tidak bertugas di unit ini. Percobaan ini tercatat.'));
  });
  app.get('/api/unit/:id/versi', async (req, res) => {
    res.json(await berizin(req, 'versi_unit', { p_unit: idValid(req) }, 'Anda tidak bertugas di unit ini.'));
  });
  app.get('/api/unit/:id/keluar', async (req, res) => {
    res.json(await berizin(req, 'pasien_keluar', { p_unit: idValid(req) }));
  });

  app.post('/api/bed/:id/terima', async (req, res) => {
    const id = idValid(req);
    res.status(201).json(await berizin(req, 'terima_pasien', { p_bed: id, p_data: baca(isianPasien, req.body) }));
  });
  app.put('/api/bed/:id', async (req, res) => {
    const id = idValid(req);
    res.json(await berizin(req, 'atur_bed', { p_bed: id, p_status: baca(ubahBed, req.body).status }));
  });

  app.get('/api/rawat/:id', async (req, res) => {
    res.json(await berizin(req, 'detail_pasien', { p_rawat: idValid(req) }));
  });
  app.put('/api/rawat/:id', async (req, res) => {
    const id = idValid(req);
    const v = baca(koreksiPasien, req.body);
    res.json(await berizin(req, 'koreksi_pasien', { p_rawat: id, p_data: v.data, p_alasan: v.alasan }));
  });
  app.post('/api/rawat/:id/pindah', async (req, res) => {
    const id = idValid(req);
    res.json(await berizin(req, 'pindah_bed', { p_rawat: id, p_bed: baca(pindahBed, req.body).bed }));
  });
  app.post('/api/rawat/:id/keluar', async (req, res) => {
    const id = idValid(req);
    const v = baca(keluarPasien, req.body);
    res.json(await berizin(req, 'keluarkan_pasien', { p_rawat: id, p_cara: v.cara, p_waktu: v.waktu, p_catatan: v.catatan }));
  });

  app.get('/api/rawat/:id/observasi', async (req, res) => {
    const id = idValid(req);
    const hari = req.query.hari === undefined ? null : baca(hariObservasi, req.query.hari);
    res.json(await berizin(req, 'observasi_pasien', { p_rawat: id, p_hari: hari }));
  });
  app.put('/api/rawat/:id/observasi', async (req, res) => {
    const id = idValid(req);
    const v = baca(simpanObservasi, req.body);
    res.json(await berizin(req, 'simpan_observasi', { p_rawat: id, p_jam: v.jam, p_nilai: v.nilai, p_sebelum: v.sebelum, p_alasan: v.alasan, p_yakin: v.yakin }));
  });
  app.post('/api/rawat/:id/cairan', async (req, res) => {
    const id = idValid(req);
    const v = baca(tambahCairan, req.body);
    res.status(201).json(await berizin(req, 'tambah_cairan', { p_rawat: id, p_jenis: v.jenis, p_nama: v.nama }));
  });
  const idAngka = (req: Request) => baca(z.coerce.number('Alamat tidak valid.').int().positive().max(1e15), req.params.id);
  app.put('/api/cairan/:id/henti', async (req, res) => {
    const id = idAngka(req);
    res.json(await berizin(req, 'henti_cairan', { p_jalur: id }));
  });

  app.get('/api/rawat/:id/lab', async (req, res) => {
    res.json(await berizin(req, 'lab_pasien', { p_rawat: idValid(req) }));
  });
  app.put('/api/rawat/:id/lab', async (req, res) => {
    const id = idValid(req);
    const v = baca(simpanLab, req.body);
    res.json(await berizin(req, 'simpan_lab', { p_rawat: id, p_waktu: v.waktu, p_nilai: v.nilai, p_sebelum: v.sebelum, p_alasan: v.alasan, p_yakin: v.yakin }));
  });
  app.get('/api/rawat/:id/ronde', async (req, res) => {
    res.json(await berizin(req, 'ronde_pasien', { p_rawat: idValid(req) }));
  });
  app.post('/api/rawat/:id/ronde', async (req, res) => {
    const id = idValid(req);
    const v = baca(catatRonde, req.body);
    res.status(201).json(await berizin(req, 'catat_ronde', { p_rawat: id, p_jenis: v.jenis, p_isi: v.isi, p_untuk: v.untuk }));
  });
  app.put('/api/tugas/:id', async (req, res) => {
    const id = idAngka(req);
    res.json(await berizin(req, 'selesai_tugas', { p_tugas: id, p_selesai: baca(selesaiTugas, req.body).selesai }));
  });

  app.get('/api/ambang', async (req, res) => {
    res.json(await panggil(req, 'daftar_ambang'));
  });
  app.post('/api/ambang', async (req, res) => {
    const v = baca(sahkanAmbang, req.body);
    res.status(201).json(await berizin(req, 'sahkan_ambang', { p_versi: v.versi, p_butir: v.butir, p_pengesah: v.pengesah, p_dasar: v.dasar }, 'Hanya intensivis yang dapat mengesahkan ambang.'));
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
