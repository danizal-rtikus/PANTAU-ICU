-- Fase 1: fungsi kecil untuk memastikan API dapat menjangkau database.
-- Tidak membaca tabel apa pun dan tidak menyimpan data.
create or replace function public.cek_koneksi()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select true $$;

revoke all on function public.cek_koneksi() from public;
grant execute on function public.cek_koneksi() to anon, authenticated;

notify pgrst, 'reload schema';
