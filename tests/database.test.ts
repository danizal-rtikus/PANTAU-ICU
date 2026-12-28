import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const ADMIN = '00000000-0000-4000-8000-000000000001';
const PERAWAT = '00000000-0000-4000-8000-000000000002';
const BARU = '00000000-0000-4000-8000-000000000003';
const db = new PGlite();
let icu = '';
let uji = '';

type Opsi = { aal?: string; metode?: string; umurJam?: number; sesi?: string };
async function sebagai<T = unknown>(id: string | null, sql: string, param: unknown[] = [], o: Opsi = {}) {
  const { aal = 'aal2', metode = 'totp', umurJam = 0, sesi = `sesi-${id}` } = o;
  const klaim = id ? { sub: id, aal, session_id: sesi, amr: [{ method: metode, timestamp: Math.floor(Date.now() / 1000) - umurJam * 3600 }] } : {};
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(klaim)]);
    await tx.exec(`set local role ${id ? 'authenticated' : 'anon'}`);
    const r = await tx.query<{ h: T }>(sql, param);
    return r.rows[0]?.h as T;
  });
}
const jumlahLog = async (syarat: string) =>
  (await db.query<{ n: number }>(`select count(*)::int n from privat.log_audit where ${syarat}`)).rows[0]!.n;

beforeAll(async () => {
  // Tiruan bagian Supabase yang dipakai migrasi.
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    insert into auth.users values ('${ADMIN}', 'admin@contoh.id');`);
  for (const f of ['0001_cek_koneksi', '0002_akun_dan_audit', '0003_sakelar_mfa']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
  await db.exec(`insert into auth.users values ('${PERAWAT}', 'perawat@contoh.id'), ('${BARU}', 'baru@contoh.id')`);
  await db.query("select privat.jadikan_admin('Admin@contoh.id')");
  const u = await db.query<{ id: string; kode: string }>('select id, kode from privat.unit');
  icu = u.rows.find((x) => x.kode === 'ICU')!.id;
  uji = u.rows.find((x) => x.kode === 'UJI')!.id;
  await sebagai(ADMIN, 'select public.atur_pengguna($1, $2, $3, true, $4::uuid[]) h', [PERAWAT, 'Ns. Uji', 'perawat', [icu]]);
});

describe('hak akses', () => {
  it('menutup tabel dari pengguna yang sudah masuk', async () => {
    for (const t of ['profil', 'unit', 'anggota_unit', 'log_audit'])
      await expect(sebagai(ADMIN, `select 1 h from privat.${t}`)).rejects.toThrow(/permission denied/);
    await expect(sebagai(PERAWAT, "select privat.jadikan_admin('perawat@contoh.id') h")).rejects.toThrow(/permission denied/);
  });
  it('menolak pemanggil tanpa login', async () => {
    for (const f of ['saya()', 'daftar_pengguna()', 'daftar_log()', `buka_unit('${icu}')`, "catat_sesi('masuk')"])
      await expect(sebagai(null, `select public.${f} h`)).rejects.toThrow(/permission denied/);
  });
  it('membuka unit sendiri dan menolak unit lain, keduanya tercatat', async () => {
    expect(await sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu])).toMatchObject({ kode: 'ICU' });
    expect(await sebagai(PERAWAT, 'select public.buka_unit($1) h', [uji])).toBeNull();
    expect(await jumlahLog(`tindakan = 'lihat' and objek_id = '${icu}'`)).toBe(1);
    expect(await jumlahLog(`tindakan = 'ditolak' and objek_id = '${uji}'`)).toBe(1);
  });
  it('menolak perawat membuka fitur admin', async () => {
    await expect(sebagai(PERAWAT, 'select public.daftar_pengguna() h')).rejects.toThrow('Akses ditolak');
    await expect(sebagai(PERAWAT, 'select public.daftar_log() h')).rejects.toThrow('Akses ditolak');
    await expect(sebagai(PERAWAT, "select public.atur_pengguna($1, 'X', 'admin', true, '{}') h", [PERAWAT])).rejects.toThrow('Akses ditolak');
  });
  it('menerima kata sandi saja selama MFA mati, dan menolaknya saat MFA menyala', async () => {
    const o = { aal: 'aal1', metode: 'password' };
    expect(await sebagai(PERAWAT, 'select public.saya() h', [], o)).toMatchObject({ sesi_sah: true, wajib_mfa: false });
    expect(await sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu], o)).toMatchObject({ kode: 'ICU' });
    await db.query('select privat.atur_mfa(true)');
    expect(await sebagai(PERAWAT, 'select public.saya() h', [], o)).toMatchObject({ sesi_sah: false, wajib_mfa: true, unit: [] });
    await expect(sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu], o)).rejects.toThrow('Akses ditolak');
    expect(await sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu])).toMatchObject({ kode: 'ICU' });
    await db.query('select privat.atur_mfa(false)');
    await expect(sebagai(ADMIN, 'select privat.atur_mfa(false) h')).rejects.toThrow(/permission denied/);
  });
  it('menolak sesi lebih dari 12 jam', async () => {
    await expect(sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu], { aal: 'aal1', metode: 'password', umurJam: 13 })).rejects.toThrow('Akses ditolak');
    await expect(sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu], { metode: 'token_refresh' })).rejects.toThrow('Akses ditolak');
    await expect(sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu], { umurJam: 13 })).rejects.toThrow('Akses ditolak');
    expect(await sebagai(PERAWAT, 'select public.saya() h', [], { umurJam: 13 })).toMatchObject({ sesi_sah: false, unit: [] });
  });
  it('membuat akun baru dalam keadaan tidak aktif', async () => {
    expect(await sebagai(BARU, 'select public.saya() h')).toMatchObject({ aktif: false, peran: null, unit: [] });
    await expect(sebagai(BARU, 'select public.buka_unit($1) h', [icu])).rejects.toThrow('Akses ditolak');
  });
  it('langsung menutup akses saat akun dinonaktifkan', async () => {
    const atur = (aktif: boolean) => sebagai(ADMIN, 'select public.atur_pengguna($1, $2, $3, $4, $5::uuid[]) h', [PERAWAT, 'Ns. Uji', 'perawat', aktif, [icu]]);
    await atur(false);
    await expect(sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu])).rejects.toThrow('Akses ditolak');
    await atur(true);
    expect(await sebagai(PERAWAT, 'select public.buka_unit($1) h', [icu])).toMatchObject({ kode: 'ICU' });
  });
});

describe('pengelolaan pengguna', () => {
  it('mencegah admin mencabut aksesnya sendiri', async () => {
    await expect(sebagai(ADMIN, "select public.atur_pengguna($1, 'Admin', 'perawat', true, '{}') h", [ADMIN])).rejects.toThrow(/milik sendiri/);
    await expect(sebagai(ADMIN, "select public.atur_pengguna($1, 'Admin', 'admin', false, '{}') h", [ADMIN])).rejects.toThrow(/milik sendiri/);
  });
  it('menolak akun aktif tanpa peran', async () => {
    await expect(sebagai(ADMIN, "select public.atur_pengguna($1, 'Baru', null, true, '{}') h", [BARU])).rejects.toThrow(/Pilih peran/);
  });
  it('mencatat nilai sebelum dan sesudah, dan tidak mencatat bila tidak berubah', async () => {
    const simpan = () => sebagai(ADMIN, "select public.atur_pengguna($1, 'dr. Uji', 'intensivis', true, $2::uuid[]) h", [BARU, [icu, icu]]);
    await simpan();
    await simpan();
    const r = await db.query<{ rincian: unknown }>(`select rincian from privat.log_audit where objek_id = '${BARU}'`);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]!.rincian).toMatchObject({ sebelum: { peran: null, unit: [] }, sesudah: { peran: 'intensivis', unit: ['ICU'] } });
  });
});

describe('log audit', () => {
  it('mencatat masuk sekali per sesi', async () => {
    for (const sesi of ['a', 'a', 'b']) await sebagai(PERAWAT, "select public.catat_sesi('masuk') h", [], { sesi });
    expect(await jumlahLog("tindakan = 'masuk'")).toBe(2);
  });
  it('tidak dapat diubah atau dihapus, bahkan oleh pemilik database', async () => {
    await expect(db.exec("update privat.log_audit set tindakan = 'lihat'")).rejects.toThrow(/tidak dapat diubah/);
    await expect(db.exec('delete from privat.log_audit')).rejects.toThrow(/tidak dapat diubah/);
    await expect(db.exec('truncate privat.log_audit')).rejects.toThrow(/tidak dapat diubah/);
  });
  it('tetap ada setelah akun dihapus', async () => {
    const n = await jumlahLog(`pelaku = '${PERAWAT}'`);
    await db.exec(`delete from auth.users where id = '${PERAWAT}'`);
    expect(n).toBeGreaterThan(0);
    expect(await jumlahLog(`pelaku = '${PERAWAT}'`)).toBe(n);
  });
  it('dibaca admin per halaman, terbaru lebih dulu', async () => {
    const a = await sebagai<{ id: number; pelaku_nama: string }[]>(ADMIN, 'select public.daftar_log(null, 3) h');
    const b = await sebagai<{ id: number }[]>(ADMIN, 'select public.daftar_log($1, 3) h', [a[2]!.id]);
    expect(a).toHaveLength(3);
    expect(a[0]!.id).toBeGreaterThan(a[1]!.id);
    expect(b[0]!.id).toBeLessThan(a[2]!.id);
  });
});
