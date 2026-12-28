import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';

export type Opsi = { aal?: string; metode?: string; umurJam?: number; sesi?: string };

// Database Postgres sungguhan di memori, dengan tiruan bagian Supabase yang dipakai migrasi.
export async function siapkanDb(admin: string) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth; create schema realtime;
    grant usage on schema auth, realtime to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    create table realtime.messages (id bigint generated always as identity, topic text, extension text, payload jsonb, event text, private boolean);
    alter table realtime.messages enable row level security;
    grant select on realtime.messages to authenticated;
    create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
      $$ insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4) $$;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    insert into auth.users values ('${admin}', 'admin@contoh.id');`);
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  await db.query("select privat.jadikan_admin('admin@contoh.id')");

  async function sebagai<T = unknown>(id: string | null, sql: string, param: unknown[] = [], o: Opsi = {}): Promise<T> {
    const { aal = 'aal1', metode = 'password', umurJam = 0, sesi = `sesi-${id}` } = o;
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
  const u = await db.query<{ id: string; kode: string }>('select id, kode from privat.unit');
  const idUnit = (kode: string) => u.rows.find((x) => x.kode === kode)!.id;
  return { db, sebagai, jumlahLog, icu: idUnit('ICU'), uji: idUnit('UJI') };
}
