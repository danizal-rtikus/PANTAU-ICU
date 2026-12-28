import { beforeAll, describe, expect, it } from 'vitest';
import { siapkanDb } from './bantu-db';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [ADMIN, PERAWAT, LAYAR, GIZI, LUAR] = [1, 2, 3, 4, 5].map(id) as [string, string, string, string, string];
let k: Awaited<ReturnType<typeof siapkanDb>>;
type Bed = { id: string; kode: string; status: string; pasien: null | { rawat_id: string; nama: string; inisial: string; umur: number; hari_ke: number } };
type Peta = { versi: number; boleh_ubah: boolean; bed: Bed[] };

const peta = (siapa = PERAWAT) => k.sebagai<Peta>(siapa, 'select public.peta_unit($1) h', [k.icu]);
const bed = async (kode: string) => (await peta()).bed.find((b) => b.kode === kode)!;
const data = (o: object = {}) => ({
  no_rm: 'UJI-1', nama: 'Contoh Arif Budi', tanggal_lahir: '1968-01-01', jenis_kelamin: 'L', diagnosis: 'ARDS',
  dpjp: 'dr. Uji', alergi: null, bb: 60.5, tb: 165, masuk: new Date(Date.now() - 3600_000).toISOString(), ...o,
});
const terima = async (kode: string, o: object = {}, siapa = PERAWAT) =>
  k.sebagai<{ rawat_id: string } | null>(siapa, 'select public.terima_pasien($1, $2) h', [(await bed(kode)).id, data(o)]);
const pindah = async (rawat: string, ke: string, siapa = PERAWAT) =>
  k.sebagai(siapa, 'select public.pindah_bed($1, $2) h', [rawat, (await bed(ke)).id]);
const keluar = (rawat: string, cara = 'pulang', waktu = new Date().toISOString(), siapa = PERAWAT) =>
  k.sebagai(siapa, 'select public.keluarkan_pasien($1, $2, $3, null) h', [rawat, cara, waktu]);
const detail = (rawat: string, siapa = PERAWAT) =>
  k.sebagai<Record<string, unknown> & { bed: { kode: string; selesai: string | null }[]; koreksi: Record<string, unknown>[] }>(siapa, 'select public.detail_pasien($1) h', [rawat]);

beforeAll(async () => {
  k = await siapkanDb(ADMIN);
  for (const [i, peran, unit] of [[PERAWAT, 'perawat', k.icu], [LAYAR, 'layar', k.icu], [GIZI, 'profesi_lain', k.icu], [LUAR, 'perawat', k.uji]] as const) {
    await k.db.query('insert into auth.users values ($1, $2)', [i, `${peran}-${i.slice(-1)}@contoh.id`]);
    await k.sebagai(ADMIN, 'select public.atur_pengguna($1, $2, $3, true, $4::uuid[]) h', [i, `Uji ${peran}`, peran, [unit]]);
  }
});

let arif = '';
describe('penerimaan', () => {
  it('menyediakan 10 bed kosong', async () => {
    const p = await peta();
    expect(p.bed.map((b) => b.kode)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
    expect(p.bed.every((b) => b.status === 'siap' && b.pasien === null)).toBe(true);
  });
  it('menerima pasien fiktif dan menaikkan versi unit', async () => {
    const v = (await peta()).versi;
    arif = (await terima('01'))!.rawat_id;
    const p = await peta();
    expect(p.versi).toBe(v + 1);
    expect(p.bed[0]!.pasien).toMatchObject({ nama: 'Contoh Arif Budi', inisial: 'C.A.B.', hari_ke: expect.any(Number) });
  });
  it('menolak bed terisi, pasien ganda, dan RM milik orang lain', async () => {
    await expect(terima('01', { no_rm: 'UJI-2' })).rejects.toThrow('Bed 01 sudah terisi');
    await expect(terima('02')).rejects.toThrow(/masih dirawat/);
    await expect(terima('02', { nama: 'Orang Lain' })).rejects.toThrow(/nama atau tanggal lahir berbeda/);
  });
  it('dijaga juga oleh indeks database', async () => {
    const b = (await bed('01')).id;
    await expect(k.db.query('insert into privat.tempati_bed (rawat_id, bed_id, mulai) values ($1, $2, now())', [arif, b])).rejects.toThrow(/duplicate key/);
  });
  it('menolak nomor RM asli selama mode uji', async () => {
    await expect(terima('02', { no_rm: '123456' })).rejects.toThrow(/diawali UJI-/);
  });
  it('menolak isian yang mustahil', async () => {
    const besok = new Date(Date.now() + 86_400_000).toISOString();
    await expect(terima('02', { no_rm: 'UJI-3', masuk: besok })).rejects.toThrow(/masa depan/);
    await expect(terima('02', { no_rm: 'UJI-3', tanggal_lahir: '2090-01-01' })).rejects.toThrow(/Tanggal lahir/);
    await expect(terima('02', { no_rm: 'UJI-3', diagnosis: ' ' })).rejects.toThrow(/Lengkapi/);
    await expect(terima('02', { no_rm: 'UJI-3', bb: 900 })).rejects.toThrow();
    expect((await bed('02')).pasien).toBeNull();
  });
});

describe('perpindahan dan kepulangan', () => {
  it('memindahkan pasien, menyimpan riwayat, dan menandai bed lama perlu dibersihkan', async () => {
    await pindah(arif, '02');
    expect(await bed('01')).toMatchObject({ status: 'dibersihkan', pasien: null });
    expect((await bed('02')).pasien?.rawat_id).toBe(arif);
    const d = await detail(arif);
    expect(d.bed.map((b) => [b.kode, b.selesai === null])).toEqual([['02', true], ['01', false]]);
  });
  it('menolak pindah ke bed yang belum siap, terisi, atau di unit lain', async () => {
    await expect(pindah(arif, '01')).rejects.toThrow(/belum siap/);
    await expect(pindah(arif, '02')).rejects.toThrow(/sudah berada/);
    const b = await k.db.query<{ id: string }>("select id from privat.bed where kode = 'U1'");
    await expect(k.sebagai(PERAWAT, 'select public.pindah_bed($1, $2) h', [arif, b.rows[0]!.id])).rejects.toThrow(/tidak ada di unit/);
  });
  it('menandai bed siap lagi, tetapi tidak saat terisi', async () => {
    await k.sebagai(PERAWAT, "select public.atur_bed($1, 'siap') h", [(await bed('01')).id]);
    expect((await bed('01')).status).toBe('siap');
    await expect(k.sebagai(PERAWAT, "select public.atur_bed($1, 'rusak') h", [(await bed('02')).id])).rejects.toThrow(/sedang terisi/);
  });
  it('mencatat kepulangan dan menampilkannya di daftar pasien keluar', async () => {
    await expect(keluar(arif, 'pulang', '2020-01-01T00:00:00Z')).rejects.toThrow(/lebih awal/);
    await expect(keluar(arif, 'kabur')).rejects.toThrow(/Pilih cara/);
    await keluar(arif, 'pindah_ruang');
    expect(await bed('02')).toMatchObject({ status: 'dibersihkan', pasien: null });
    const daftar = await k.sebagai<object[]>(PERAWAT, 'select public.pasien_keluar($1) h', [k.icu]);
    expect(daftar).toMatchObject([{ rawat_id: arif, cara_keluar: 'pindah_ruang' }]);
    await expect(keluar(arif)).rejects.toThrow(/sudah keluar/);
    await expect(pindah(arif, '03')).rejects.toThrow(/sudah keluar/);
  });
  it('menerima pasien yang sama sebagai episode baru', async () => {
    const r = await terima('03');
    expect(r!.rawat_id).not.toBe(arif);
    expect((await k.db.query('select 1 from privat.pasien')).rows).toHaveLength(1);
  });
  it('menolak waktu masuk sebelum pasien lama keluar dari bed itu', async () => {
    await k.db.exec("update privat.bed set status = 'siap'");
    await expect(terima('02', { no_rm: 'UJI-9' })).rejects.toThrow(/kepulangan pasien sebelumnya/);
  });
});

describe('koreksi', () => {
  it('wajib beralasan dan menyimpan nilai lama', async () => {
    const r = (await bed('03')).pasien!.rawat_id;
    const d = await detail(r);
    const koreksi = (o: object, alasan: string) =>
      k.sebagai<{ berubah: boolean }>(PERAWAT, 'select public.koreksi_pasien($1, $2, $3) h', [r, data({ masuk: d.masuk, ...o }), alasan]);
    await expect(koreksi({ bb: 70 }, ' ')).rejects.toThrow(/Alasan/);
    expect(await koreksi({}, 'coba')).toEqual({ berubah: false });
    expect(await koreksi({ bb: 70 }, 'Ditimbang ulang')).toEqual({ berubah: true });
    expect((await detail(r)).koreksi).toMatchObject([{ alasan: 'Ditimbang ulang', pelaku: 'Uji perawat', sebelum: { bb: 60.5 }, sesudah: { bb: 70 } }]);
  });
  it('tidak menaruh identitas atau nilai klinis di log audit', async () => {
    const r = await k.db.query<{ t: string }>("select string_agg(rincian::text, ' ') t from privat.log_audit where objek in ('pasien', 'bed', 'unit')");
    expect(r.rows[0]!.t).toContain('"kolom": ["bb"]');
    for (const rahasia of ['Arif', 'UJI-1', 'ARDS', '60.5']) expect(r.rows[0]!.t).not.toContain(rahasia);
  });
});

describe('hak akses', () => {
  it('layar dinding hanya menerima inisial', async () => {
    const p = await peta(LAYAR);
    expect(p.boleh_ubah).toBe(false);
    expect(Object.keys(p.bed[2]!.pasien!).sort()).toEqual(['hari_ke', 'inisial', 'lab', 'vital']);
    expect(await detail((await bed('03')).pasien!.rawat_id, LAYAR)).toBeNull();
    expect(await k.sebagai(LAYAR, 'select public.pasien_keluar($1) h', [k.icu])).toBeNull();
  });
  it('profesi lain dapat melihat tetapi tidak mengubah', async () => {
    const r = (await bed('03')).pasien!.rawat_id;
    expect(await detail(r, GIZI)).toMatchObject({ boleh_ubah: false });
    const n = await k.jumlahLog("tindakan = 'ditolak'");
    expect(await terima('04', { no_rm: 'UJI-5' }, GIZI)).toBeNull();
    expect(await pindah(r, '04', GIZI)).toBeNull();
    expect(await keluar(r, 'pulang', undefined, GIZI)).toBeNull();
    expect(await k.jumlahLog("tindakan = 'ditolak'")).toBe(n + 3);
    expect((await bed('03')).pasien?.rawat_id).toBe(r);
  });
  it('perawat unit lain dan admin tidak mendapat data pasien', async () => {
    const r = (await bed('03')).pasien!.rawat_id;
    for (const siapa of [LUAR, ADMIN]) {
      expect(await peta(siapa)).toBeNull();
      expect(await detail(r, siapa)).toBeNull();
      expect(await terima('04', { no_rm: 'UJI-6' }, siapa)).toBeNull();
      expect(await k.sebagai(siapa, 'select public.versi_unit($1) h', [k.icu])).toBeNull();
    }
  });
  it('menolak pemanggil tanpa login dan id yang tidak ada', async () => {
    await expect(k.sebagai(null, 'select public.peta_unit($1) h', [k.icu])).rejects.toThrow(/permission denied/);
    expect(await detail(id(9))).toBeNull();
    expect(await k.sebagai(PERAWAT, 'select public.atur_bed($1, $2) h', [id(9), 'siap'])).toBeNull();
  });
  it('sinyal Realtime kosong dan hanya terbaca anggota unit', async () => {
    const isi = await k.db.query<{ payload: object }>('select distinct payload from realtime.messages');
    expect(isi.rows).toEqual([{ payload: {} }]);
    const baca = (siapa: string) =>
      k.sebagai<number>(siapa, `select count(*)::int h from (select set_config('realtime.topic', 'unit:${k.icu}', true)) t, realtime.messages`);
    expect(await baca(PERAWAT)).toBeGreaterThan(0);
    expect(await baca(LUAR)).toBe(0);
  });
  it('mencatat melihat peta satu kali per 10 menit', async () => {
    await peta(GIZI);
    await peta(GIZI);
    expect(await k.jumlahLog(`pelaku = '${GIZI}' and tindakan = 'lihat' and objek = 'unit'`)).toBe(1);
  });
});

it('mengisi contoh hanya di bed kosong dan aman dijalankan dua kali', async () => {
  const isi = async () => (await k.db.query<{ h: string }>('select privat.isi_contoh() h')).rows[0]!.h;
  expect(await isi()).toMatch(/^\d+ pasien/);
  const n = (await peta()).bed.filter((b) => b.pasien).length;
  expect(n).toBeGreaterThanOrEqual(6);
  expect(await isi()).toBe('0 pasien fiktif ditambahkan');
});
