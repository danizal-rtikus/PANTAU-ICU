import { beforeAll, describe, expect, it } from 'vitest';
import { arahCairan, hitungBalans, hitungMap, JAM_MS, lembarObservasi } from '../shared/observasi';
import { petaUnit } from '../shared/pasien';
import { siapkanDb } from './bantu-db';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ADMIN, PERAWAT, LAYAR, GIZI, LUAR] = [1, 2, 3, 4, 5].map(id) as [string, string, string, string, string];
let k: Awaited<ReturnType<typeof siapkanDb>>;
let rawat = '';
const jam = (lalu: number) => new Date(Math.floor(Date.now() / JAM_MS) * JAM_MS - lalu * JAM_MS).toISOString();

const lembar = (siapa = PERAWAT, r = rawat) => k.sebagai<unknown>(siapa, 'select public.observasi_pasien($1) h', [r]);
const simpan = (lalu: number, nilai: object, o: { sebelum?: object; alasan?: string; yakin?: boolean; siapa?: string } = {}) =>
  k.sebagai<{ tersimpan: boolean; perlu_yakin: string[] } | null>(o.siapa ?? PERAWAT, 'select public.simpan_observasi($1, $2, $3, $4, $5, $6) h', [rawat, jam(lalu), nilai, o.sebelum ?? {}, o.alasan ?? null, o.yakin ?? false]);
const isi = async (lalu: number) =>
  (await k.db.query<{ nilai: object }>('select nilai from privat.observasi where rawat_id = $1 and jam = $2', [rawat, jam(lalu)])).rows[0]?.nilai;

beforeAll(async () => {
  k = await siapkanDb(ADMIN);
  for (const [i, peran, unit] of [[PERAWAT, 'perawat', k.icu], [LAYAR, 'layar', k.icu], [GIZI, 'profesi_lain', k.icu], [LUAR, 'perawat', k.uji]] as const) {
    await k.db.query('insert into auth.users values ($1, $2)', [i, `${peran}-${i.slice(-1)}@contoh.id`]);
    await k.sebagai(ADMIN, 'select public.atur_pengguna($1, $2, $3, true, $4::uuid[]) h', [i, `Uji ${peran}`, peran, [unit]]);
  }
  const b = await k.db.query<{ id: string }>("select id from privat.bed where kode = '01'");
  const data = { no_rm: 'UJI-1', nama: 'Contoh Arif', tanggal_lahir: '1968-01-01', jenis_kelamin: 'L', diagnosis: 'ARDS', dpjp: 'dr. Uji', alergi: null, bb: 60, tb: 165, masuk: jam(30) };
  rawat = (await k.sebagai<{ rawat_id: string }>(PERAWAT, 'select public.terima_pasien($1, $2) h', [b.rows[0]!.id, data])).rawat_id;
});

describe('menyimpan observasi', () => {
  it('menyimpan satu set tanda vital dan menampilkannya di lembar dan peta', async () => {
    expect(await simpan(0, { sistol: 120, diastol: 60, hr: 88, rr: 18, spo2: 97, suhu: 36.8, gcs_v: 'T' })).toEqual({ tersimpan: true, perlu_yakin: [] });
    const l = lembarObservasi.parse(await lembar());
    expect(l.jam.at(-1)).toMatchObject({ pencatat: 'Uji perawat', nilai: { sistol: 120, suhu: 36.8, gcs_v: 'T' } });
    const p = petaUnit.parse(await k.sebagai(PERAWAT, 'select public.peta_unit($1) h', [k.icu]));
    expect(p.bed[0]!.pasien!.vital).toMatchObject({ map: 80, hr: 88, spo2: 97, rr: 18 });
  });
  it.each([
    [{ hr: 400 }, /HR harus antara 0 dan 300/], [{ suhu: 36.85 }, /di belakang koma/], [{ hr: '88' }, /harus berupa angka/], [{ gcs_v: '9' }, /tidak dikenal/],
    [{ palsu: 1 }, /Parameter tidak dikenal/], [{ 'c:999': 10 }, /tidak terdaftar/], [{ sistol: 100 }, /bersama/], [{ sistol: 60, diastol: 80 }, /lebih besar/], [{}, /Belum ada nilai/],
  ])('menolak nilai mustahil %j', async (nilai, pesan) => {
    await expect(simpan(1, nilai, { yakin: true })).rejects.toThrow(pesan);
    expect(await isi(1)).toBeUndefined();
  });
  it('meminta konfirmasi untuk nilai yang jarang, dan tidak menyimpan sebelum dikonfirmasi', async () => {
    expect(await simpan(2, { hr: 190, spo2: 96 })).toEqual({ tersimpan: false, perlu_yakin: ['HR 190 x/menit'] });
    expect(await isi(2)).toBeUndefined();
    expect(await simpan(2, { hr: 190, spo2: 96 }, { yakin: true })).toMatchObject({ tersimpan: true });
    expect(await isi(2)).toEqual({ hr: 190, spo2: 96 });
  });
  it('menolak jam di masa depan dan sebelum masuk', async () => {
    await expect(simpan(-1, { hr: 80 })).rejects.toThrow(/belum tiba/);
    await expect(simpan(31, { hr: 80 })).rejects.toThrow(/sebelum pasien masuk/);
  });
  it('koreksi wajib beralasan, menyimpan nilai lama, dan menambah kolom kosong tidak', async () => {
    await expect(simpan(0, { hr: 90 }, { sebelum: { hr: 88 } })).rejects.toThrow(/Alasan koreksi/);
    await simpan(0, { cvp: 8 });
    await simpan(0, { hr: 90, cvp: null }, { sebelum: { hr: 88, cvp: 8 }, alasan: 'Salah baca' });
    expect(lembarObservasi.parse(await lembar()).koreksi).toMatchObject([{ alasan: 'Salah baca', pelaku: 'Uji perawat', sebelum: { hr: 88, cvp: 8 }, sesudah: { hr: 90, cvp: null } }]);
    expect(await isi(0)).toMatchObject({ hr: 90, sistol: 120 });
    expect(await isi(0)).not.toHaveProperty('cvp');
  });
  it('tidak menimpa isian dari komputer lain', async () => {
    await expect(simpan(0, { hr: 70 }, { sebelum: {}, alasan: 'x' })).rejects.toThrow(/komputer lain/);
    await expect(simpan(0, { hr: 70 }, { sebelum: { hr: 88 }, alasan: 'x' })).rejects.toThrow(/komputer lain/);
  });
  it('menjaga masa rawat tetap memuat semua observasi', async () => {
    await expect(k.db.query('update privat.rawat set masuk = $2 where id = $1', [rawat, jam(1)])).rejects.toThrow(/sebelum waktu masuk/);
    await expect(k.sebagai(PERAWAT, "select public.keluarkan_pasien($1, 'pulang', $2, null) h", [rawat, jam(3)])).rejects.toThrow(/setelah waktu keluar/);
  });
});

describe('cairan', () => {
  it('menambah infus bernama, menolak nama ganda, lalu menghentikannya', async () => {
    const tambah = () => k.sebagai<{ id: number }>(PERAWAT, "select public.tambah_cairan($1, 'infus', ' RL ') h", [rawat]);
    const j = await tambah();
    await expect(tambah()).rejects.toThrow(/masih berjalan/);
    await simpan(3, { [`c:${j.id}`]: 80.5, urin: 30 });
    await k.sebagai(PERAWAT, 'select public.henti_cairan($1) h', [j.id]);
    const l = lembarObservasi.parse(await lembar());
    expect(l.jalur).toMatchObject([{ nama: 'RL', henti: expect.any(String) }]);
    expect(hitungBalans(l.jam, arahCairan(l.parameter, l.jalur), Date.parse(jam(3)), 1)).toMatchObject({ masuk: 80.5, keluar: 30, balans: 50.5, terisi: 1 });
  });
  it('menjumlah balans 4 jam, shift, dan 24 jam sama dengan hitungan manual', () => {
    const awal = Date.parse('2026-12-28T23:00:00Z');
    const arah = arahCairan([{ kode: 'enteral', grup: 'masuk' }, { kode: 'urin', grup: 'keluar' }, { kode: 'hr', grup: 'vital' }], [{ id: 1, jenis: 'infus' }, { id: 2, jenis: 'lain_keluar' }]);
    const baris = Array.from({ length: 26 }, (_, i) => ({ jam: new Date(awal + (i - 1) * JAM_MS).toISOString(), nilai: { hr: 99, 'c:1': 80.1, enteral: 50, urin: 40, 'c:2': 10 } }));
    baris[3]!.nilai = { hr: 99 } as never;
    expect(hitungBalans(baris, arah, awal, 4)).toMatchObject({ masuk: 390.3, keluar: 150, balans: 240.3, terisi: 3 });
    expect(hitungBalans(baris, arah, awal, 8)).toMatchObject({ masuk: 910.7, keluar: 350, balans: 560.7, terisi: 7 });
    expect(hitungBalans(baris, arah, awal, 24)).toMatchObject({ masuk: 2992.3, keluar: 1150, balans: 1842.3, terisi: 23 });
  });
  it('menghitung MAP hanya dari tekanan yang sah', () => {
    expect([hitungMap(120, 60), hitungMap(84, 45), hitungMap(60, 80), hitungMap(120, undefined)]).toEqual([80, 58, null, null]);
  });
});

describe('hak akses dan log', () => {
  it('menolak menulis dari profesi lain, layar, admin, dan unit lain', async () => {
    const n = await k.jumlahLog("tindakan = 'ditolak'");
    for (const siapa of [GIZI, LAYAR, ADMIN, LUAR]) expect(await simpan(4, { hr: 80 }, { siapa })).toBeNull();
    expect(await k.jumlahLog("tindakan = 'ditolak'")).toBe(n + 4);
    expect(await lembar(GIZI)).toMatchObject({ boleh_ubah: false });
    for (const siapa of [LAYAR, ADMIN, LUAR]) expect(await lembar(siapa)).toBeNull();
    await expect(k.sebagai(null, 'select public.observasi_pasien($1) h', [rawat])).rejects.toThrow(/permission denied/);
  });
  it('layar dinding menerima tanda vital tanpa identitas', async () => {
    const p = await k.sebagai<{ bed: { pasien: object }[] }>(LAYAR, 'select public.peta_unit($1) h', [k.icu]);
    expect(Object.keys(p.bed[0]!.pasien).sort()).toEqual(['hari_ke', 'inisial', 'lab', 'vital']);
  });
  it('log audit tidak memuat nilai klinis atau nama cairan', async () => {
    const r = await k.db.query<{ t: string }>("select string_agg(rincian::text, ' ') t from privat.log_audit where objek = 'observasi'");
    expect(r.rows[0]!.t).toContain('Koreksi observasi pukul');
    for (const x of ['190', 'RL', 'Salah baca']) expect(r.rows[0]!.t).not.toContain(x);
  });
});

it('mengisi observasi contoh yang lolos aturan, aman dijalankan dua kali', async () => {
  await k.db.query('select privat.isi_contoh()');
  const f = async () => (await k.db.query<{ h: string }>('select privat.isi_contoh_observasi() h')).rows[0]!.h;
  expect(await f()).toMatch(/untuk [5-8] pasien/);
  expect(await f()).toMatch(/untuk 0 pasien/);
  const jarang = await k.db.query("select x from (select privat.periksa_nilai(o.rawat_id, e.key, e.value) x from privat.observasi o, jsonb_each(o.nilai) e where o.pencatat is null) s where x is not null");
  expect(jarang.rows).toEqual([]);
});
