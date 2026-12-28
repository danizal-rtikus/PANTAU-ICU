-- Verifikasi dua langkah menjadi pilihan. Selama prototipe dengan data fiktif: mati.
-- WAJIB dinyalakan sebelum data pasien asli masuk (Fase 8):
--   select privat.atur_mfa(true);

create table privat.pengaturan (
  satu boolean primary key default true check (satu),
  wajib_mfa boolean not null default false
);
alter table privat.pengaturan enable row level security;
revoke all on privat.pengaturan from public, anon, authenticated;
insert into privat.pengaturan default values;

create function privat.wajib_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select wajib_mfa from privat.pengaturan), true)
$$;

create function privat.atur_mfa(p_wajib boolean) returns text
language plpgsql set search_path = '' as $$
begin
  if p_wajib is null then raise exception 'Isi true atau false'; end if;
  update privat.pengaturan set wajib_mfa = p_wajib;
  perform privat.catat('ubah', 'pengaturan', 'wajib_mfa', jsonb_build_object('keterangan',
    case when p_wajib then 'Verifikasi dua langkah diwajibkan' else 'Verifikasi dua langkah dimatikan' end));
  return case when p_wajib then 'MFA wajib untuk semua akun' else 'MFA mati' end;
end $$;

-- Batas masuk ulang 12 jam tetap berlaku, dengan atau tanpa MFA.
create or replace function privat.sesi_sah() returns boolean
language sql stable security definer set search_path = '' as $$
  select (not privat.wajib_mfa() or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
    and exists (
      select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
      where (case when privat.wajib_mfa() then a ->> 'method' = 'totp' else a ->> 'method' <> 'token_refresh' end)
        and to_timestamp((a ->> 'timestamp')::double precision) > now() - interval '12 hours'
    )
$$;

create or replace function public.saya() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'nama', p.nama, 'peran', p.peran,
    'aktif', p.aktif, 'sesi_sah', privat.sesi_sah(), 'wajib_mfa', privat.wajib_mfa(),
    'unit', case when privat.peran_saya() is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', u.id, 'kode', u.kode, 'nama', u.nama) order by u.kode)
      from privat.anggota_unit a join privat.unit u on u.id = a.unit_id
      where a.pengguna_id = p.id and u.aktif), '[]'::jsonb) end
  )
  from privat.profil p where p.id = auth.uid()
$$;

revoke all on function privat.wajib_mfa(), privat.atur_mfa(boolean) from public, anon, authenticated;

select privat.catat('ubah', 'pengaturan', 'wajib_mfa', '{"keterangan": "Verifikasi dua langkah dimatikan selama prototipe"}');

notify pgrst, 'reload schema';
