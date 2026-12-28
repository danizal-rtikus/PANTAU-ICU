import { tandai, type Ambang, type Tanda, type Tingkat } from './ambang.js';
import { hitungMap, JAM_MS, type BarisJam, type LembarLab, type LembarObservasi, type Nilai } from './observasi.js';
import type { Bed } from './pasien.js';

// Observasi dijadwalkan per jam. Lebih dari 2 jam tanpa data baru dianggap usang.
export const BATAS_USANG_MS = 2 * JAM_MS;
const VITAL = ['map', 'sistol', 'hr', 'rr', 'spo2', 'suhu'] as const;
const WAJIB = ['sistol', 'hr', 'rr', 'spo2'];
type Hasil = Pick<LembarLab['hasil'][number], 'waktu' | 'nilai' | 'periksa'>;

export const nilaiVital = (n: Nilai, kode: string): unknown => (kode === 'map' ? hitungMap(n.sistol, n.diastol) : n[kode]);

export type Peringatan = { kode: string; tingkat: Tingkat | 'data'; label: string; nilai?: number; tanda?: Tanda; waktu?: number; sejak?: number; rincian?: number[] };
const URUT = { tindakan: 0, perhatian: 1, data: 2 };

// Deret terbaru lebih dulu. "Sejak" mundur selama nilainya masih di luar batas pada arah yang sama.
function dariDeret(a: Ambang, kode: string, deret: { t: number; v: unknown }[]): Peringatan | null {
  const isi = deret.filter((x): x is { t: number; v: number } => typeof x.v === 'number');
  const kini = isi[0], tanda = kini && tandai(a, kode, kini.v);
  if (!kini || !tanda) return null;
  let sejak = kini.t;
  for (const x of isi) {
    if (tandai(a, kode, x.v)?.arah !== tanda.arah) break;
    sejak = x.t;
  }
  return { kode, tingkat: tanda.tingkat, label: a.butir.find((b) => b.kode === kode)!.label, nilai: kini.v, tanda, waktu: kini.t, sejak };
}

export function susunPeringatan(d: Pick<LembarObservasi, 'jam' | 'masuk' | 'keluar'>, hasil: Hasil[], a: Ambang, sekarang: number): Peringatan[] {
  const akhir = d.keluar ? Math.min(Date.parse(d.keluar), sekarang) : sekarang;
  const baris = d.jam.map((b) => ({ t: Date.parse(b.jam), n: b.nilai })).filter((b) => b.t <= akhir).sort((x, y) => y.t - x.t);
  const hasilUrut = hasil.map((h) => ({ t: Date.parse(h.waktu), n: h.nilai, periksa: h.periksa })).sort((x, y) => y.t - x.t);
  const p: Peringatan[] = [];
  for (const k of VITAL) {
    const x = dariDeret(a, k, baris.map((b) => ({ t: b.t, v: nilaiVital(b.n, k) })));
    if (x) p.push(x);
  }
  for (const b of a.butir) {
    if (b.kode !== 'pf' && !b.kode.startsWith('l_')) continue;
    const x = dariDeret(a, b.kode, hasilUrut.map((h) => ({ t: h.t, v: h.n[b.kode] })));
    if (x) p.push(x);
  }
  const agd = hasilUrut.find((h) => h.n.l_ph !== undefined);
  if (agd?.periksa) p.push({ kode: 'agd', tingkat: 'data', label: agd.periksa, waktu: agd.t });
  if (!d.keluar) {
    const ada = baris.find((b) => WAJIB.some((k) => b.n[k] !== undefined));
    const mulai = Math.floor(Date.parse(d.masuk) / JAM_MS) * JAM_MS;
    if (ada ? sekarang - ada.t > BATAS_USANG_MS : sekarang - mulai > BATAS_USANG_MS) p.push({ kode: 'usang', tingkat: 'data', label: 'Data usang', ...(ada ? { waktu: ada.t } : {}) });
    // Jam yang sudah lewat penuh dalam 8 jam terakhir.
    const jamIni = Math.floor(sekarang / JAM_MS) * JAM_MS;
    const kurang: number[] = [];
    for (let t = Math.max(mulai, jamIni - 8 * JAM_MS); t < jamIni; t += JAM_MS) {
      const n = baris.find((b) => b.t === t)?.n;
      if (!n || WAJIB.some((k) => n[k] === undefined)) kurang.push(t);
    }
    if (kurang.length) p.push({ kode: 'kurang', tingkat: 'data', label: 'Tanda vital belum lengkap', rincian: kurang });
  }
  return p.sort((x, y) => URUT[x.tingkat] - URUT[y.tingkat]);
}

export type StatusBed = { tingkat: Tingkat | 'usang' | 'dalam' | 'kosong'; usang: boolean; tanda: { label: string; nilai: number; tanda: Tanda }[] };
export function statusBed(p: NonNullable<Bed['pasien']>, a: Ambang, sekarang: number): StatusBed {
  const semua: [string, unknown][] = [...(p.vital ? VITAL.map((k) => [k, p.vital![k]] as [string, unknown]) : []), ...Object.entries(p.lab ?? {})];
  const tanda = semua.flatMap(([k, v]) => { const t = tandai(a, k, v); return t ? [{ label: a.butir.find((b) => b.kode === k)!.label, nilai: v as number, tanda: t }] : []; })
    .sort((x, y) => URUT[x.tanda.tingkat] - URUT[y.tanda.tingkat]);
  const usang = !!p.vital && sekarang - Date.parse(p.vital.jam) > BATAS_USANG_MS;
  return { tingkat: tanda[0]?.tanda.tingkat === 'tindakan' ? 'tindakan' : usang ? 'usang' : tanda[0] ? 'perhatian' : p.vital ? 'dalam' : 'kosong', usang, tanda };
}

// Potret data yang berakhir pada waktu t: observasi 6 jam terakhir dan lab 24 jam terakhir.
export type Butir = { nilai: number | string; waktu: number };
export function potret(jam: BarisJam[], hasil: Hasil[], t: number) {
  const o = jam.map((b) => ({ t: Date.parse(b.jam), n: b.nilai })).filter((b) => b.t <= t && b.t > t - 6 * JAM_MS).sort((x, y) => y.t - x.t);
  const l = hasil.map((h) => ({ t: Date.parse(h.waktu), n: h.nilai })).filter((h) => h.t <= t && h.t > t - 24 * JAM_MS).sort((x, y) => y.t - x.t);
  return (kode: string): Butir | null => {
    for (const b of kode === 'pf' || kode.startsWith('l_') ? l : o) {
      const v = nilaiVital(b.n, kode);
      if (typeof v === 'number' || typeof v === 'string') return { nilai: v, waktu: b.t };
    }
    return null;
  };
}
export type Potret = ReturnType<typeof potret>;

export type Perubahan = { label: string; satuan: string; dari: number; ke: number; tingkat: Tingkat | null };
// Hanya yang sekarang atau kemarin berada di luar batas, supaya daftarnya pendek.
export function susunPerubahan(a: Ambang, kini: Potret, kemarin: Potret): Perubahan[] {
  return a.butir.flatMap((b) => {
    const x = kemarin(b.kode)?.nilai, y = kini(b.kode)?.nilai;
    if (typeof x !== 'number' || typeof y !== 'number' || x === y) return [];
    const t = tandai(a, b.kode, y), dulu = tandai(a, b.kode, x);
    return t || dulu ? [{ label: b.label, satuan: b.satuan, dari: x, ke: y, tingkat: t?.tingkat ?? null }] : [];
  }).sort((x, y) => (x.tingkat ? URUT[x.tingkat] : 3) - (y.tingkat ? URUT[y.tingkat] : 3)).slice(0, 6);
}
