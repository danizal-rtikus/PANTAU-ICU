import { beforeAll, describe, expect, it } from 'vitest';
import { daftarAmbang, tandai, type Ambang } from '../shared/ambang';
import { potret, statusBed, susunPeringatan, susunPerubahan } from '../shared/klinis';
import { JAM_MS, lembarLab, lembarObservasi } from '../shared/observasi';
import { petaUnit } from '../shared/pasien';
import { dataRonde } from '../shared/ronde';
import { siapkanDb } from './bantu-db';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ADMIN, PERAWAT, LAYAR, GIZI, LUAR, DOKTER] = [1, 2, 3, 4, 5, 6].map(id) as [string, string, string, string, string, string];
let k: Awaited<ReturnType<typeof siapkanDb>>;
let rawat = '';
const JAM_INI = Math.floor(Date.now() / JAM_MS) * JAM_MS;
const pada = (lalu: number) => new Date(JAM_INI - lalu * JAM_MS).toISOString();
type Hasil = { tersimpan: boolean; perlu_yakin: string[] } | null;
const simpan = (lalu: number, nilai: object, o: { sebelum?: object; alasan?: string; yakin?: boolean; siapa?: string } = {}) =>
  k.sebagai<Hasil>(o.siapa ?? PERAWAT, 'select public.simpan_lab($1, $2, $3, $4, $5, $6) h', [rawat, pada(lalu), nilai, o.sebelum ?? {}, o.alasan ?? null, o.yakin ?? false]);
const lab = async (siapa = PERAWAT) => k.sebagai<unknown>(siapa, 'select public.lab_pasien($1) h', [rawat]);
const ronde = (jenis: string, isi: string, untuk: string | null, siapa = PERAWAT) => k.sebagai(siapa, 'select public.catat_ronde($1, $2, $3, $4) h', [rawat, jenis, isi, untuk]);

beforeAll(async () => {
  k = await siapkanDb(ADMIN);
  for (const [i, peran, unit] of [[PERAWAT, 'perawat', k.icu], [LAYAR, 'layar', k.icu], [GIZI, 'profesi_lain', k.icu], [LUAR, 'perawat', k.uji], [DOKTER, 'intensivis', k.icu]] as const) {
    await k.db.query('insert into auth.users values ($1, $2)', [i, `${peran}-${i.slice(-1)}@contoh.id`]);
    await k.sebagai(ADMIN, 'select public.atur_pengguna($1, $2, $3, true, $4::uuid[]) h', [i, `Uji ${peran}`, peran, [unit]]);
  }
  const b = await k.db.query<{ id: string }>("select id from privat.bed where kode = '01'");
  const data = { no_rm: 'UJI-1', nama: 'Contoh Arif', tanggal_lahir: '1968-01-01', jenis_kelamin: 'L', diagnosis: 'ARDS', dpjp: 'dr. Uji', alergi: null, bb: 60, tb: 165, masuk: pada(30) };
  rawat = (await k.sebagai<{ rawat_id: string }>(PERAWAT, 'select public.terima_pasien($1, $2) h', [b.rows[0]!.id, data])).rawat_id;
});

describe('hasil lab', () => {
  it('menyimpan hasil dan menghitung rasio P/F dari sampel yang sama', async () => {
    expect(await simpan(2, { l_ph: 7.29, l_pco2: 33, l_hco3: 15.7, l_pao2: 82, l_fio2: 60, l_k: 4.2 })).toEqual({ tersimpan: true, perlu_yakin: [] });
    await simpan(1, { l_pao2: 90 });
    const l = lembarLab.parse(await lab());
    expect(l.hasil[1]).toMatchObject({ pencatat: 'Uji perawat', periksa: null, nilai: { pf: 137, l_k: 4.2 } });
    expect(l.hasil[0]!.nilai).not.toHaveProperty('pf');
  });
  it('meminta periksa bila AGD tidak konsisten atau tertukar', async () => {
    expect((await simpan(5, { l_ph: 7.4, l_pco2: 90, l_pao2: 38, l_hco3: 23.3 }))!.perlu_yakin).toContain('PCO₂ dan PaO₂ tampaknya tertukar');
    expect(await simpan(5, { l_ph: 7.4, l_pco2: 60, l_hco3: 20 })).toEqual({ tersimpan: false, perlu_yakin: ['pH, PCO₂, dan HCO₃ tidak saling cocok'] });
    await simpan(5, { l_ph: 7.4, l_pco2: 60, l_hco3: 20 }, { yakin: true });
    expect(lembarLab.parse(await lab()).hasil.at(-1)!.periksa).toMatch(/tidak saling cocok/);
  });
  it('menolak nilai mustahil, parameter observasi, dan waktu yang salah', async () => {
    await expect(simpan(3, { l_trombosit: 250000 }, { yakin: true })).rejects.toThrow(/Trombosit harus antara/);
    await expect(simpan(3, { hr: 80 })).rejects.toThrow(/tidak dikenal/);
    await expect(simpan(-1, { l_k: 4 })).rejects.toThrow(/masa depan/);
    await expect(simpan(60, { l_k: 4 })).rejects.toThrow(/sebelum masuk ICU/);
    await expect(k.sebagai(PERAWAT, "select public.simpan_observasi($1, $2, '{\"l_k\": 4}', '{}', null, false) h", [rawat, pada(1)])).rejects.toThrow(/tidak dikenal/);
  });
  it('koreksi beralasan, menyimpan nilai lama, dan tidak menimpa komputer lain', async () => {
    await expect(simpan(2, { l_k: 5 }, { sebelum: { l_k: 4.2 } })).rejects.toThrow(/Alasan/);
    await expect(simpan(2, { l_k: 5 }, { alasan: 'x' })).rejects.toThrow(/komputer lain/);
    await simpan(2, { l_k: 5.2 }, { sebelum: { l_k: 4.2 }, alasan: 'Salah baca' });
    expect(lembarLab.parse(await lab()).koreksi).toMatchObject([{ sebelum: { l_k: 4.2 }, sesudah: { l_k: 5.2 }, alasan: 'Salah baca' }]);
  });
});

describe('hak akses', () => {
  it('membatasi baca dan tulis', async () => {
    expect(await lab(GIZI)).toMatchObject({ boleh_ubah: false });
    for (const s of [LAYAR, ADMIN, LUAR]) {
      expect(await lab(s)).toBeNull();
      expect(await k.sebagai(s, 'select public.ronde_pasien($1) h', [rawat])).toBeNull();
    }
    for (const s of [GIZI, LAYAR, ADMIN, LUAR]) {
      expect(await simpan(1, { l_k: 4 }, { siapa: s })).toBeNull();
      expect(await ronde('catatan', 'x', null, s)).toBeNull();
    }
    const p = petaUnit.parse(await k.sebagai(LAYAR, 'select public.peta_unit($1) h', [k.icu]));
    expect(Object.keys(p.bed[0]!.pasien!).sort()).toEqual(['hari_ke', 'inisial', 'lab', 'vital']);
    const q = petaUnit.parse(await k.sebagai(PERAWAT, 'select public.peta_unit($1) h', [k.icu]));
    expect(p.bed[0]!.pasien!.lab).toEqual(q.bed[0]!.pasien!.lab);
  });
  it('mencatat ronde, tugas, dan tanggapan', async () => {
    await ronde('catatan', ' Lanjutkan pemantauan ', null);
    await ronde('tugas', 'Laktat ulang', 'Dokter jaga');
    await ronde('tanggapan', 'Dokter dihubungi', 'map');
    await expect(ronde('tanggapan', 'x', 'palsu')).rejects.toThrow(/tidak dikenal/);
    await expect(ronde('tugas', 'x', null)).rejects.toThrow(/siapa/);
    const r = async () => dataRonde.parse(await k.sebagai(PERAWAT, 'select public.ronde_pasien($1) h', [rawat]));
    const t = (await r()).tugas[0]!;
    await k.sebagai(DOKTER, 'select public.selesai_tugas($1, true) h', [t.id]);
    expect(await r()).toMatchObject({ catatan: [{ isi: 'Lanjutkan pemantauan', pelaku: 'Uji perawat' }], tugas: [{ untuk: 'Dokter jaga', penyelesai: 'Uji intensivis' }], tanggapan: [{ kode: 'map', catatan: 'Dokter dihubungi' }] });
    const log = await k.db.query<{ t: string }>("select string_agg(rincian::text, ' ') t from privat.log_audit where objek in ('ronde', 'lab')");
    for (const x of ['Laktat ulang', 'Dokter dihubungi', 'Salah baca', '5.2']) expect(log.rows[0]!.t).not.toContain(x);
  });
});

describe('ambang', () => {
  const baca = async (s = DOKTER) => daftarAmbang.parse(await k.sebagai(s, 'select public.daftar_ambang() h'));
  const butir = (a: Ambang, o: object = {}) => ({ ...Object.fromEntries(a.butir.map((b) => [b.kode, { tb: b.tb, pb: b.pb, pa: b.pa, ta: b.ta }])), ...o });
  const sahkan = (versi: number, b: object, nama = 'dr. Uji', s = DOKTER) => k.sebagai<{ versi: number } | null>(s, 'select public.sahkan_ambang($1, $2, $3, $4) h', [versi, b, nama, 'SK uji']);
  it('mulai sebagai usulan dan hanya intensivis dapat mengesahkan versi baru', async () => {
    const { kini } = await baca();
    expect(kini).toMatchObject({ versi: 1, disahkan: false });
    expect((await baca(PERAWAT)).boleh_ubah).toBe(false);
    expect(await sahkan(1, butir(kini), 'x', PERAWAT)).toBeNull();
    await expect(sahkan(1, butir(kini), ' ')).rejects.toThrow(/pengesah/);
    await expect(sahkan(1, { map: { tb: 65 } })).rejects.toThrow(/tidak lengkap/);
    await expect(sahkan(1, butir(kini, { hr: { tb: 60, pb: 50, pa: null, ta: 130 } }))).rejects.toThrow(/Urutan batas HR/);
    expect(await sahkan(1, butir(kini, { map: { tb: 60, pb: 65, pa: null, ta: null } }))).toEqual({ versi: 2 });
    await expect(sahkan(1, butir(kini))).rejects.toThrow(/komputer lain/);
    const baru = await baca();
    expect(baru.kini).toMatchObject({ versi: 2, disahkan: true, pengesah: 'dr. Uji' });
    expect(baru.riwayat).toHaveLength(2);
    await expect(k.sebagai(ADMIN, 'select public.daftar_ambang() h')).rejects.toThrow(/Akses ditolak/);
  });
  it('angka usulan sama dengan skor 3 dan 2 pada NEWS2', async () => {
    const a = JSON.parse((await k.db.query<{ t: string }>("select jsonb_build_object('versi', versi, 'disahkan', disahkan, 'butir', butir)::text t from privat.ambang where versi = 1")).rows[0]!.t) as Ambang;
    const t = (kode: string, v: number) => tandai(a, kode, v)?.tingkat ?? null;
    expect([8, 9, 20, 21, 24, 25].map((v) => t('rr', v))).toEqual(['tindakan', null, null, 'perhatian', 'perhatian', 'tindakan']);
    expect([91, 92, 93, 94].map((v) => t('spo2', v))).toEqual(['tindakan', 'perhatian', 'perhatian', null]);
    expect([90, 91, 100, 101, 219, 220].map((v) => t('sistol', v))).toEqual(['tindakan', 'perhatian', 'perhatian', null, null, 'tindakan']);
    expect([40, 41, 110, 111, 130, 131].map((v) => t('hr', v))).toEqual(['tindakan', null, null, 'perhatian', 'perhatian', 'tindakan']);
    expect([35, 35.1, 39, 39.1].map((v) => t('suhu', v))).toEqual(['tindakan', null, null, 'perhatian']);
    expect([64, 65].map((v) => t('map', v))).toEqual(['tindakan', null]);
    expect([100, 101, 200, 201].map((v) => t('pf', v))).toEqual(['tindakan', 'perhatian', 'perhatian', null]);
    expect([7.2, 7.21, 7.59, 7.6].map((v) => t('l_ph', v))).toEqual(['tindakan', 'perhatian', 'perhatian', 'tindakan']);
    expect([2.5, 3.4, 5.1, 6].map((v) => t('l_k', v))).toEqual(['tindakan', 'perhatian', 'perhatian', 'tindakan']);
    expect([2, 2.1, 4].map((v) => t('l_laktat', v))).toEqual([null, 'perhatian', 'tindakan']);
  });
});

describe('peringatan dan perubahan', () => {
  const sekarang = Date.parse('2026-12-29T10:30:00Z'), jam = (l: number) => new Date(Date.parse('2026-12-29T10:00:00Z') - l * JAM_MS).toISOString();
  const a = { versi: 1, disahkan: false, pengesah: null, dasar: '', waktu: '', butir: [
    { kode: 'map', label: 'MAP', satuan: 'mmHg', desimal: 0, tb: 65, pb: null, pa: null, ta: null, dasar: '' }, { kode: 'l_laktat', label: 'Laktat', satuan: '', desimal: 1, tb: null, pb: null, pa: 2, ta: 3.9, dasar: '' }] } satisfies Ambang;
  const baris = (l: number, sistol: number, diastol: number) => ({ jam: jam(l), nilai: { sistol, diastol, hr: 80, rr: 16, spo2: 97 }, diubah: '', pencatat: '' });
  const d = (j: ReturnType<typeof baris>[], masuk = jam(40)) => ({ jam: j, masuk, keluar: null });
  it('mencatat sejak kapan nilai di luar batas', () => {
    const j = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((l) => (l < 2 ? baris(l, 80, 45) : baris(l, 120, 70)));
    expect(susunPeringatan(d(j), [], a, sekarang)).toEqual([expect.objectContaining({ kode: 'map', tingkat: 'tindakan', nilai: 57, sejak: Date.parse(jam(1)) })]);
  });
  it('menandai data usang dan jam yang belum lengkap', () => {
    const p = susunPeringatan(d([3, 4, 5, 6, 8].map((l) => baris(l, 120, 70))), [], a, sekarang);
    expect(p.map((x) => x.kode)).toEqual(['usang', 'kurang']);
    expect(p[1]!.rincian).toEqual([7, 2, 1].map((l) => Date.parse(jam(l))));
    expect(susunPeringatan(d([], jam(1)), [], a, sekarang).map((x) => x.kode)).toEqual(['kurang']);
  });
  it('membandingkan dengan 24 jam lalu tanpa memakai data yang terlalu tua', () => {
    const j = [baris(0, 80, 45), baris(24, 120, 70), baris(40, 60, 40)];
    const h = [{ waktu: jam(3), nilai: { l_laktat: 4.1 }, periksa: null }, { waktu: jam(27), nilai: { l_laktat: 2.8 }, periksa: null }];
    expect(susunPerubahan(a, potret(j, h, sekarang), potret(j, h, sekarang - 24 * JAM_MS))).toMatchObject([{ label: 'MAP', dari: 87, ke: 57 }, { label: 'Laktat', dari: 2.8, ke: 4.1 }]);
    expect(potret(j, h, sekarang - 32 * JAM_MS)('map')).toBeNull();
  });
  it('nilai gawat tetap terlihat meski datanya usang', () => {
    const p = (map: number, l: number) => ({ inisial: 'A', hari_ke: 1, vital: { jam: jam(l), map, hr: 80, spo2: 97, rr: 16 } });
    expect(statusBed(p(57, 5), a, sekarang)).toMatchObject({ tingkat: 'tindakan', usang: true });
    expect(statusBed(p(80, 5), a, sekarang).tingkat).toBe('usang');
    expect(statusBed(p(80, 0), a, sekarang).tingkat).toBe('dalam');
    expect(statusBed({ inisial: 'A', hari_ke: 1, vital: null }, a, sekarang).tingkat).toBe('kosong');
  });
});

it('mengisi lab contoh yang konsisten dan lolos aturan', async () => {
  await k.db.query('select privat.isi_contoh()');
  await k.db.query('select privat.isi_contoh_observasi()');
  const f = async () => (await k.db.query<{ h: string }>('select privat.isi_contoh_lab() h')).rows[0]!.h;
  expect(await f()).toMatch(/untuk [78] pasien/);
  expect(await f()).toMatch(/untuk 0 pasien/);
  const r = await k.db.query("select x from (select privat.periksa_nilai(h.rawat_id, e.key, e.value) x from privat.hasil_lab h, jsonb_each(h.nilai) e where h.pencatat is null union all select privat.periksa_agd(nilai) from privat.hasil_lab where pencatat is null) s where x is not null");
  expect(r.rows).toEqual([]);
  lembarObservasi.parse(await k.sebagai(PERAWAT, 'select public.observasi_pasien($1) h', [rawat]));
});
