-- Fase 2: akun, peran, unit, dan log audit.
--
-- Semua tabel berada di skema "privat", yang tidak dibuka oleh Supabase Data API.
-- Aplikasi hanya dapat memanggil fungsi di skema "public". Setiap fungsi memeriksa
-- peran dan mencatat akses, sehingga log tidak bisa dilewati lewat panggilan langsung.

create schema if not exists privat;
revoke all on schema privat from public, anon, authenticated;

create table privat.unit (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  aktif boolean not null default true
);

create table privat.profil (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nama text not null default '',
  peran text check (peran in ('admin', 'intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang', 'profesi_lain', 'mutu', 'layar')),
  aktif boolean not null default false,
  dibuat timestamptz not null default now(),
  check (not aktif or peran is not null)
);

create table privat.anggota_unit (
  pengguna_id uuid not null references privat.profil (id) on delete cascade,
  unit_id uuid not null references privat.unit (id),
  primary key (pengguna_id, unit_id)
);

-- Pelaku disimpan tanpa foreign key agar jejak tetap ada setelah akun dihapus.
create table privat.log_audit (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  pelaku uuid,
  pelaku_email text,
  tindakan text not null check (tindakan in ('masuk', 'keluar', 'lihat', 'ubah', 'ditolak')),
  objek text not null,
  objek_id text,
  rincian jsonb not null default '{}'
);
create index log_audit_pelaku on privat.log_audit (pelaku, id desc);

alter table privat.unit enable row level security;
alter table privat.profil enable row level security;
alter table privat.anggota_unit enable row level security;
alter table privat.log_audit enable row level security;
revoke all on all tables in schema privat from public, anon, authenticated;

-- Log audit hanya boleh ditambah.
create function privat.tolak_ubah_log() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Log audit tidak dapat diubah atau dihapus';
end $$;
create trigger log_audit_tetap before update or delete or truncate on privat.log_audit
  for each statement execute function privat.tolak_ubah_log();

-- Akun baru selalu tidak aktif sampai admin memberi peran.
create function privat.buat_profil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into privat.profil (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger pengguna_baru after insert on auth.users
  for each row execute function privat.buat_profil();
insert into privat.profil (id, email)
  select id, coalesce(email, '') from auth.users on conflict (id) do nothing;

-- Sesi sah: lolos verifikasi dua langkah dan masuk kurang dari 12 jam lalu.
create function privat.sesi_sah() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (
      select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
      where a ->> 'method' = 'totp'
        and to_timestamp((a ->> 'timestamp')::double precision) > now() - interval '12 hours'
    )
$$;

create function privat.peran_saya() returns text
language sql stable security definer set search_path = '' as $$
  select p.peran from privat.profil p
  where p.id = auth.uid() and p.aktif and privat.sesi_sah()
$$;

create function privat.wajib_peran(variadic p_peran text[]) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(privat.peran_saya() = any (p_peran), false) then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
end $$;

create function privat.catat(p_tindakan text, p_objek text, p_objek_id text default null, p_rincian jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into privat.log_audit (pelaku, pelaku_email, tindakan, objek, objek_id, rincian)
  select auth.uid(), (select email from privat.profil where id = auth.uid()), p_tindakan, p_objek, p_objek_id, p_rincian
$$;

-- Dijalankan sekali dari SQL Editor: select privat.jadikan_admin('email@contoh.id');
create function privat.jadikan_admin(p_email text) returns text
language plpgsql set search_path = '' as $$
begin
  update privat.profil set peran = 'admin', aktif = true where lower(email) = lower(trim(p_email));
  if not found then
    raise exception 'Akun % belum ada. Buat dulu di Authentication > Users.', p_email;
  end if;
  perform privat.catat('ubah', 'pengguna', lower(trim(p_email)), '{"keterangan": "dijadikan admin lewat SQL Editor"}');
  return 'Admin aktif: ' || lower(trim(p_email));
end $$;

-- ===== Fungsi yang boleh dipanggil aplikasi =====

create function public.saya() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'nama', p.nama, 'peran', p.peran,
    'aktif', p.aktif, 'sesi_sah', privat.sesi_sah(),
    'unit', case when privat.peran_saya() is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'kode', u.kode, 'nama', u.nama) order by u.kode)
      from privat.anggota_unit a join privat.unit u on u.id = a.unit_id
      where a.pengguna_id = p.id and u.aktif), '[]'::jsonb) end
  )
  from privat.profil p where p.id = auth.uid()
$$;

create function public.catat_sesi(p_kejadian text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_sesi text := auth.jwt() ->> 'session_id';
begin
  if privat.peran_saya() is null then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if p_kejadian not in ('masuk', 'keluar', 'keluar_otomatis') then
    raise exception 'Kejadian tidak dikenal';
  end if;
  -- Memuat ulang halaman tidak dihitung sebagai masuk baru.
  if p_kejadian = 'masuk' and exists (
    select 1 from privat.log_audit
    where pelaku = auth.uid() and tindakan = 'masuk' and objek_id = v_sesi) then
    return;
  end if;
  perform privat.catat(case p_kejadian when 'masuk' then 'masuk' else 'keluar' end, 'sesi', v_sesi,
    case p_kejadian when 'keluar_otomatis' then '{"sebab": "tidak ada aktivitas"}'::jsonb else '{}'::jsonb end);
end $$;

-- Mengembalikan null bila ditolak. Bila memakai exception, catatan "ditolak" ikut batal.
create function public.buka_unit(p_unit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if privat.peran_saya() is null then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  select jsonb_build_object('id', u.id, 'kode', u.kode, 'nama', u.nama) into v
  from privat.unit u join privat.anggota_unit a on a.unit_id = u.id
  where u.id = p_unit and u.aktif and a.pengguna_id = auth.uid();
  perform privat.catat(case when v is null then 'ditolak' else 'lihat' end, 'unit', p_unit::text);
  return v;
end $$;

create function public.daftar_pengguna() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privat.wajib_peran('admin');
  perform privat.catat('lihat', 'daftar_pengguna');
  return jsonb_build_object(
    'pengguna', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'email', p.email, 'nama', p.nama, 'peran', p.peran, 'aktif', p.aktif,
        'unit', coalesce((select jsonb_agg(a.unit_id) from privat.anggota_unit a where a.pengguna_id = p.id), '[]'::jsonb)
      ) order by p.aktif, p.nama, p.email) from privat.profil p), '[]'::jsonb),
    'unit', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'kode', u.kode, 'nama', u.nama) order by u.kode)
      from privat.unit u where u.aktif), '[]'::jsonb));
end $$;

create function public.atur_pengguna(p_id uuid, p_nama text, p_peran text, p_aktif boolean, p_unit uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_lama jsonb; v_baru jsonb; v_unit uuid[] := coalesce(p_unit, '{}');
begin
  perform privat.wajib_peran('admin');
  select jsonb_build_object('nama', p.nama, 'peran', p.peran, 'aktif', p.aktif, 'unit',
    (select coalesce(jsonb_agg(u.kode order by u.kode), '[]'::jsonb) from privat.anggota_unit a join privat.unit u on u.id = a.unit_id where a.pengguna_id = p.id))
    into v_lama from privat.profil p where p.id = p_id for update;
  if v_lama is null then raise exception 'Pengguna tidak ditemukan'; end if;
  if trim(coalesce(p_nama, '')) = '' then raise exception 'Nama wajib diisi'; end if;
  if p_aktif and p_peran is null then raise exception 'Pilih peran sebelum mengaktifkan akun'; end if;
  if p_id = auth.uid() and (p_peran is distinct from 'admin' or not p_aktif) then
    raise exception 'Anda tidak dapat mencabut akses admin milik sendiri';
  end if;

  update privat.profil set nama = trim(p_nama), peran = p_peran, aktif = p_aktif where id = p_id;
  delete from privat.anggota_unit where pengguna_id = p_id and unit_id <> all (v_unit);
  insert into privat.anggota_unit (pengguna_id, unit_id) select distinct p_id, x from unnest(v_unit) x on conflict do nothing;

  select jsonb_build_object('nama', p.nama, 'peran', p.peran, 'aktif', p.aktif, 'unit',
    (select coalesce(jsonb_agg(u.kode order by u.kode), '[]'::jsonb) from privat.anggota_unit a join privat.unit u on u.id = a.unit_id where a.pengguna_id = p.id))
    into v_baru from privat.profil p where p.id = p_id;
  if v_lama is distinct from v_baru then
    perform privat.catat('ubah', 'pengguna', p_id::text, jsonb_build_object('sebelum', v_lama, 'sesudah', v_baru));
  end if;
end $$;

create function public.daftar_log(p_sebelum bigint default null, p_batas int default 50) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform privat.wajib_peran('admin');
  if p_sebelum is null then perform privat.catat('lihat', 'log_audit'); end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from (
    select l.id, l.waktu, l.tindakan, l.objek, l.rincian, l.pelaku_email,
      coalesce(nullif(p.nama, ''), l.pelaku_email, 'Sistem') as pelaku_nama,
      case l.objek
        when 'unit' then (select u.nama from privat.unit u where u.id::text = l.objek_id)
        when 'pengguna' then coalesce((select coalesce(nullif(t.nama, ''), t.email) from privat.profil t where t.id::text = l.objek_id), l.objek_id)
      end as objek_nama
    from privat.log_audit l left join privat.profil p on p.id = l.pelaku
    where p_sebelum is null or l.id < p_sebelum
    order by l.id desc limit least(greatest(p_batas, 1), 200)) x), '[]'::jsonb);
end $$;

revoke all on all functions in schema privat from public, anon, authenticated;
revoke all on function public.saya(), public.catat_sesi(text), public.buka_unit(uuid), public.daftar_pengguna(),
  public.atur_pengguna(uuid, text, text, boolean, uuid[]), public.daftar_log(bigint, int) from public, anon;
grant execute on function public.saya(), public.catat_sesi(text), public.buka_unit(uuid), public.daftar_pengguna(),
  public.atur_pengguna(uuid, text, text, boolean, uuid[]), public.daftar_log(bigint, int) to authenticated;

-- Unit kedua hanya untuk menguji bahwa akses antarunit ditolak.
insert into privat.unit (kode, nama) values ('ICU', 'ICU Dewasa'), ('UJI', 'Unit Uji');

notify pgrst, 'reload schema';
