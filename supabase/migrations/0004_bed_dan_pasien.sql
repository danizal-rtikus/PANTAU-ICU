-- Fase 3: bed, penerimaan, perpindahan, dan kepulangan pasien.
-- Tabel tetap di skema "privat". Aplikasi hanya memanggil fungsi di skema "public".

-- Selama true, hanya nomor RM berawalan UJI- yang diterima. Dimatikan di Fase 8 setelah izin RS lengkap.
alter table privat.pengaturan add column mode_uji boolean not null default true;

create table privat.bed (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references privat.unit (id),
  kode text not null,
  status text not null default 'siap' check (status in ('siap', 'dibersihkan', 'rusak')),
  unique (unit_id, kode)
);

create table privat.pasien (
  id uuid primary key default gen_random_uuid(),
  no_rm text not null unique,
  nama text not null,
  tanggal_lahir date not null,
  jenis_kelamin text not null check (jenis_kelamin in ('L', 'P'))
);

-- Satu baris untuk satu episode perawatan di ICU.
create table privat.rawat (
  id uuid primary key default gen_random_uuid(),
  pasien_id uuid not null references privat.pasien (id),
  unit_id uuid not null references privat.unit (id),
  diagnosis text not null,
  dpjp text not null,
  alergi text,
  bb numeric(5, 1) check (bb between 20 and 400),
  tb numeric(5, 1) check (tb between 50 and 250),
  masuk timestamptz not null,
  keluar timestamptz,
  cara_keluar text check (cara_keluar in ('pindah_ruang', 'pulang', 'rujuk', 'meninggal', 'salah_input')),
  catatan_keluar text,
  check (keluar is null or keluar >= masuk),
  check ((keluar is null) = (cara_keluar is null))
);
create unique index rawat_aktif on privat.rawat (pasien_id) where keluar is null;
create index rawat_unit on privat.rawat (unit_id, keluar desc);

create table privat.tempati_bed (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  bed_id uuid not null references privat.bed (id),
  mulai timestamptz not null,
  selesai timestamptz,
  check (selesai is null or selesai >= mulai)
);
-- Dijaga database: satu bed satu pasien, dan satu pasien satu bed.
create unique index bed_terisi on privat.tempati_bed (bed_id) where selesai is null;
create unique index pasien_di_bed on privat.tempati_bed (rawat_id) where selesai is null;
create index tempati_bed_rawat on privat.tempati_bed (rawat_id, mulai);

-- Nilai lama setiap kali data pasien dikoreksi.
create table privat.riwayat_koreksi (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  waktu timestamptz not null default now(),
  pelaku uuid not null,
  alasan text not null,
  sebelum jsonb not null,
  sesudah jsonb not null
);
create index riwayat_koreksi_rawat on privat.riwayat_koreksi (rawat_id, id desc);

-- Angka yang naik setiap ada perubahan di unit. Tidak memuat isi klinis.
create table privat.versi_unit (
  unit_id uuid primary key references privat.unit (id),
  versi bigint not null default 1
);

do $$ declare t text; begin
  foreach t in array array['bed', 'pasien', 'rawat', 'tempati_bed', 'riwayat_koreksi', 'versi_unit'] loop
    execute format('alter table privat.%I enable row level security', t);
    execute format('revoke all on privat.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into privat.versi_unit (unit_id) select id from privat.unit;
insert into privat.bed (unit_id, kode)
  select u.id, lpad(n::text, 2, '0') from privat.unit u cross join generate_series(1, 10) n where u.kode = 'ICU';
insert into privat.bed (unit_id, kode) select id, 'U1' from privat.unit where kode = 'UJI';

-- ===== Fungsi bantu =====

create function privat.anggota(p_unit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(privat.peran_saya() not in ('admin', 'mutu'), false) and exists (
    select 1 from privat.anggota_unit a join privat.unit u on u.id = a.unit_id
    where a.pengguna_id = auth.uid() and a.unit_id = p_unit and u.aktif)
$$;

-- False berarti ditolak dan sudah tercatat. Pemanggil mengembalikan null, bukan exception,
-- karena exception akan membatalkan catatannya.
create function privat.boleh_baca(p_unit uuid, p_objek text, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if privat.peran_saya() is null then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  if privat.anggota(p_unit) then return true; end if;
  perform privat.catat('ditolak', p_objek, p_id::text);
  return false;
end $$;

create function privat.boleh_tulis(p_unit uuid, p_objek text, p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if privat.peran_saya() is null then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  if privat.anggota(p_unit) and privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang') then
    return true;
  end if;
  perform privat.catat('ditolak', p_objek, p_id::text);
  return false;
end $$;

-- Peta dimuat ulang otomatis, jadi "melihat" dicatat paling sering sekali per 10 menit per objek.
create function privat.catat_lihat(p_objek text, p_id uuid, p_rincian jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  select privat.catat('lihat', p_objek, p_id::text, p_rincian)
  where not exists (
    select 1 from privat.log_audit where pelaku = auth.uid() and tindakan = 'lihat' and objek = p_objek
      and objek_id = p_id::text and waktu > now() - interval '10 minutes')
$$;

create function privat.tandai_berubah(p_unit uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update privat.versi_unit set versi = versi + 1 where unit_id = p_unit;
  -- Sinyal kosong lewat Supabase Realtime. Bila gagal, layar tetap memeriksa versi secara berkala.
  begin
    perform realtime.send('{}'::jsonb, 'berubah', 'unit:' || p_unit::text, true);
  exception when others then null;
  end;
end $$;

create function privat.inisial(p_nama text) returns text
language sql immutable set search_path = '' as $$
  select string_agg(upper(left(k, 1)) || '.', '' order by n)
  from regexp_split_to_table(trim(p_nama), '\s+') with ordinality x(k, n) where k <> '' and n <= 3
$$;

create function privat.hari_ke(p_masuk timestamptz, p_sampai timestamptz) returns int
language sql stable set search_path = '' as $$
  select (coalesce(p_sampai, now()) at time zone 'Asia/Jakarta')::date - (p_masuk at time zone 'Asia/Jakarta')::date + 1
$$;

create function privat.potret_rawat(p_rawat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('no_rm', p.no_rm, 'nama', p.nama, 'tanggal_lahir', p.tanggal_lahir, 'jenis_kelamin', p.jenis_kelamin,
    'diagnosis', r.diagnosis, 'dpjp', r.dpjp, 'alergi', r.alergi, 'bb', r.bb, 'tb', r.tb, 'masuk', r.masuk)
  from privat.rawat r join privat.pasien p on p.id = r.pasien_id where r.id = p_rawat
$$;

create function privat.periksa_isian(d jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if trim(coalesce(d ->> 'no_rm', '')) = '' or trim(coalesce(d ->> 'nama', '')) = '' or trim(coalesce(d ->> 'diagnosis', '')) = ''
    or trim(coalesce(d ->> 'dpjp', '')) = '' or d ->> 'tanggal_lahir' is null or d ->> 'jenis_kelamin' is null or d ->> 'masuk' is null then
    raise exception 'Lengkapi nomor RM, nama, tanggal lahir, jenis kelamin, diagnosis, DPJP, dan waktu masuk';
  end if;
  if (select mode_uji from privat.pengaturan) and upper(trim(d ->> 'no_rm')) !~ '^UJI-' then
    raise exception 'Selama prototipe, nomor RM harus diawali UJI-. Jangan memasukkan pasien asli.';
  end if;
  if (d ->> 'tanggal_lahir')::date > current_date or (d ->> 'tanggal_lahir')::date < date '1900-01-01' then
    raise exception 'Tanggal lahir tidak masuk akal';
  end if;
  if (d ->> 'masuk')::timestamptz > now() + interval '5 minutes' then raise exception 'Waktu masuk tidak boleh di masa depan'; end if;
end $$;

revoke all on all functions in schema privat from public, anon, authenticated;

-- ===== Fungsi yang boleh dipanggil aplikasi =====

create function public.peta_unit(p_unit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_layar boolean; v_versi bigint;
begin
  if not privat.boleh_baca(p_unit, 'unit', p_unit) then return null; end if;
  perform privat.catat_lihat('unit', p_unit);
  v_layar := privat.peran_saya() = 'layar';
  -- Versi dibaca lebih dulu, sehingga perubahan di tengah jalan tetap memicu muat ulang.
  select versi into v_versi from privat.versi_unit where unit_id = p_unit;
  return (select jsonb_build_object(
    'id', u.id, 'kode', u.kode, 'nama', u.nama, 'versi', v_versi, 'waktu', now(),
    'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'bed', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'kode', b.kode, 'status', b.status, 'pasien',
        case when r.id is null then null
        -- Layar dinding hanya menerima inisial, tanpa diagnosis dan nomor RM.
        when v_layar then jsonb_build_object('inisial', privat.inisial(p.nama), 'hari_ke', privat.hari_ke(r.masuk, null))
        else jsonb_build_object('rawat_id', r.id, 'nama', p.nama, 'inisial', privat.inisial(p.nama), 'no_rm', p.no_rm, 'jenis_kelamin', p.jenis_kelamin,
          'umur', extract(year from age(current_date, p.tanggal_lahir))::int, 'diagnosis', r.diagnosis, 'dpjp', r.dpjp, 'alergi', r.alergi,
          'masuk', r.masuk, 'hari_ke', privat.hari_ke(r.masuk, null)) end) order by b.kode)
      from privat.bed b
      left join privat.tempati_bed t on t.bed_id = b.id and t.selesai is null
      left join privat.rawat r on r.id = t.rawat_id
      left join privat.pasien p on p.id = r.pasien_id
      where b.unit_id = u.id), '[]'::jsonb))
    from privat.unit u where u.id = p_unit);
end $$;

-- Dipanggil berkala, jadi sengaja tidak dicatat. Hanya mengembalikan angka.
create function public.versi_unit(p_unit uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select versi from privat.versi_unit where unit_id = p_unit and privat.anggota(p_unit)
$$;

create function public.terima_pasien(p_bed uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_bed privat.bed; v_pasien privat.pasien; v_rawat uuid; v_masuk timestamptz; v_rm text; v_akhir timestamptz;
begin
  select * into v_bed from privat.bed where id = p_bed for update;
  if not privat.boleh_tulis(v_bed.unit_id, 'bed', p_bed) then return null; end if;
  perform privat.periksa_isian(p_data);
  v_rm := upper(trim(p_data ->> 'no_rm'));
  v_masuk := (p_data ->> 'masuk')::timestamptz;
  if exists (select 1 from privat.tempati_bed where bed_id = p_bed and selesai is null) then raise exception 'Bed % sudah terisi', v_bed.kode; end if;
  if v_bed.status <> 'siap' then raise exception 'Bed % belum siap dipakai', v_bed.kode; end if;
  select max(selesai) into v_akhir from privat.tempati_bed where bed_id = p_bed;
  if v_masuk < v_akhir then
    raise exception 'Waktu masuk lebih awal dari kepulangan pasien sebelumnya, pukul %', to_char(v_akhir at time zone 'Asia/Jakarta', 'HH24.MI DD-MM-YYYY');
  end if;

  select * into v_pasien from privat.pasien where no_rm = v_rm;
  if v_pasien.id is null then
    insert into privat.pasien (no_rm, nama, tanggal_lahir, jenis_kelamin)
    values (v_rm, trim(p_data ->> 'nama'), (p_data ->> 'tanggal_lahir')::date, p_data ->> 'jenis_kelamin') returning * into v_pasien;
  elsif v_pasien.tanggal_lahir <> (p_data ->> 'tanggal_lahir')::date or lower(v_pasien.nama) <> lower(trim(p_data ->> 'nama')) then
    raise exception 'Nomor RM % sudah dipakai pasien dengan nama atau tanggal lahir berbeda. Periksa lagi.', v_rm;
  elsif exists (select 1 from privat.rawat where pasien_id = v_pasien.id and keluar is null) then
    raise exception 'Pasien dengan nomor RM % masih dirawat di bed lain', v_rm;
  end if;

  insert into privat.rawat (pasien_id, unit_id, diagnosis, dpjp, alergi, bb, tb, masuk)
  values (v_pasien.id, v_bed.unit_id, trim(p_data ->> 'diagnosis'), trim(p_data ->> 'dpjp'), nullif(trim(p_data ->> 'alergi'), ''),
    (p_data ->> 'bb')::numeric, (p_data ->> 'tb')::numeric, v_masuk) returning id into v_rawat;
  insert into privat.tempati_bed (rawat_id, bed_id, mulai) values (v_rawat, p_bed, v_masuk);
  perform privat.catat('ubah', 'pasien', v_rawat::text, jsonb_build_object('keterangan', 'Pasien diterima di bed ' || v_bed.kode));
  perform privat.tandai_berubah(v_bed.unit_id);
  return jsonb_build_object('rawat_id', v_rawat);
exception when unique_violation then
  raise exception 'Bed atau pasien ini baru saja diisi dari komputer lain. Periksa peta terbaru.';
end $$;

create function public.pindah_bed(p_rawat uuid, p_bed uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_asal privat.bed; v_tujuan privat.bed; v_mulai timestamptz;
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'pasien', p_rawat) then return null; end if;
  if v_rawat.keluar is not null then raise exception 'Pasien ini sudah keluar'; end if;
  select b.* into v_asal from privat.tempati_bed t join privat.bed b on b.id = t.bed_id where t.rawat_id = p_rawat and t.selesai is null;
  select mulai into v_mulai from privat.tempati_bed where rawat_id = p_rawat and selesai is null;
  -- Urutan penguncian tetap, supaya dua perpindahan bersamaan tidak saling menunggu.
  perform 1 from privat.bed where id in (p_bed, v_asal.id) order by id for update;
  select * into v_tujuan from privat.bed where id = p_bed and unit_id = v_rawat.unit_id;
  if v_tujuan.id is null then raise exception 'Bed tujuan tidak ada di unit ini'; end if;
  if v_tujuan.id = v_asal.id then raise exception 'Pasien sudah berada di bed %', v_asal.kode; end if;
  if exists (select 1 from privat.tempati_bed where bed_id = p_bed and selesai is null) then raise exception 'Bed % sudah terisi', v_tujuan.kode; end if;
  if v_tujuan.status <> 'siap' then raise exception 'Bed % belum siap dipakai', v_tujuan.kode; end if;

  update privat.tempati_bed set selesai = greatest(now(), v_mulai) where rawat_id = p_rawat and selesai is null;
  insert into privat.tempati_bed (rawat_id, bed_id, mulai) values (p_rawat, p_bed, greatest(now(), v_mulai));
  update privat.bed set status = 'dibersihkan' where id = v_asal.id;
  perform privat.catat('ubah', 'pasien', p_rawat::text, jsonb_build_object('keterangan', format('Pindah dari bed %s ke bed %s', v_asal.kode, v_tujuan.kode)));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('bed', v_tujuan.kode);
exception when unique_violation then
  raise exception 'Bed tujuan baru saja diisi dari komputer lain. Periksa peta terbaru.';
end $$;

create function public.keluarkan_pasien(p_rawat uuid, p_cara text, p_waktu timestamptz, p_catatan text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_bed privat.bed; v_mulai timestamptz;
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'pasien', p_rawat) then return null; end if;
  if v_rawat.keluar is not null then raise exception 'Pasien ini sudah keluar'; end if;
  if p_cara is null or p_cara not in ('pindah_ruang', 'pulang', 'rujuk', 'meninggal', 'salah_input') then raise exception 'Pilih cara keluar'; end if;
  if p_waktu is null or p_waktu > now() + interval '5 minutes' then raise exception 'Waktu keluar tidak boleh kosong atau di masa depan'; end if;
  select mulai into v_mulai from privat.tempati_bed where rawat_id = p_rawat and selesai is null;
  if p_waktu < v_mulai then raise exception 'Waktu keluar lebih awal dari waktu pasien menempati bed ini'; end if;
  select b.* into v_bed from privat.tempati_bed t join privat.bed b on b.id = t.bed_id where t.rawat_id = p_rawat and t.selesai is null for update of b;

  update privat.tempati_bed set selesai = p_waktu where rawat_id = p_rawat and selesai is null;
  update privat.rawat set keluar = p_waktu, cara_keluar = p_cara, catatan_keluar = nullif(trim(p_catatan), '') where id = p_rawat;
  update privat.bed set status = case p_cara when 'salah_input' then 'siap' else 'dibersihkan' end where id = v_bed.id;
  perform privat.catat('ubah', 'pasien', p_rawat::text, jsonb_build_object('keterangan', 'Pasien keluar dari bed ' || v_bed.kode));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('bed', v_bed.kode);
end $$;

create function public.koreksi_pasien(p_rawat uuid, p_data jsonb, p_alasan text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_lama jsonb; v_baru jsonb; v_mulai timestamptz; v_kolom jsonb;
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'pasien', p_rawat) then return null; end if;
  if trim(coalesce(p_alasan, '')) = '' then raise exception 'Alasan koreksi wajib diisi'; end if;
  perform privat.periksa_isian(p_data);
  v_lama := privat.potret_rawat(p_rawat);
  select mulai into v_mulai from privat.tempati_bed where rawat_id = p_rawat order by mulai, id limit 1;
  if (p_data ->> 'masuk')::timestamptz <> v_rawat.masuk then
    if (select count(*) from privat.tempati_bed where rawat_id = p_rawat) > 1 or v_rawat.keluar is not null then
      raise exception 'Waktu masuk tidak dapat dikoreksi setelah pasien pindah bed atau keluar';
    end if;
    if exists (select 1 from privat.tempati_bed t join privat.tempati_bed s on s.bed_id = t.bed_id and s.id <> t.id
      where t.rawat_id = p_rawat and s.selesai > (p_data ->> 'masuk')::timestamptz) then
      raise exception 'Waktu masuk lebih awal dari kepulangan pasien sebelumnya di bed ini';
    end if;
    update privat.tempati_bed set mulai = (p_data ->> 'masuk')::timestamptz where rawat_id = p_rawat;
  end if;
  update privat.pasien set no_rm = upper(trim(p_data ->> 'no_rm')), nama = trim(p_data ->> 'nama'),
    tanggal_lahir = (p_data ->> 'tanggal_lahir')::date, jenis_kelamin = p_data ->> 'jenis_kelamin' where id = v_rawat.pasien_id;
  update privat.rawat set diagnosis = trim(p_data ->> 'diagnosis'), dpjp = trim(p_data ->> 'dpjp'), alergi = nullif(trim(p_data ->> 'alergi'), ''),
    bb = (p_data ->> 'bb')::numeric, tb = (p_data ->> 'tb')::numeric, masuk = (p_data ->> 'masuk')::timestamptz where id = p_rawat;
  v_baru := privat.potret_rawat(p_rawat);
  if v_lama = v_baru then return jsonb_build_object('berubah', false); end if;

  select jsonb_agg(k order by k) into v_kolom from jsonb_object_keys(v_baru) k where v_lama -> k is distinct from v_baru -> k;
  insert into privat.riwayat_koreksi (rawat_id, pelaku, alasan, sebelum, sesudah)
  select p_rawat, auth.uid(), trim(p_alasan), jsonb_object_agg(k, v_lama -> k), jsonb_object_agg(k, v_baru -> k) from jsonb_array_elements_text(v_kolom) k;
  -- Log audit dibaca admin sistem, jadi hanya memuat nama kolom, bukan isinya.
  perform privat.catat('ubah', 'pasien', p_rawat::text, jsonb_build_object('keterangan', 'Koreksi data', 'kolom', v_kolom));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('berubah', true);
exception when unique_violation then
  raise exception 'Nomor RM ini sudah dipakai pasien lain';
end $$;

create function public.atur_bed(p_bed uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_bed privat.bed;
begin
  select * into v_bed from privat.bed where id = p_bed for update;
  if not privat.boleh_tulis(v_bed.unit_id, 'bed', p_bed) then return null; end if;
  if p_status is null or p_status not in ('siap', 'dibersihkan', 'rusak') then raise exception 'Status bed tidak dikenal'; end if;
  if exists (select 1 from privat.tempati_bed where bed_id = p_bed and selesai is null) then raise exception 'Bed % sedang terisi', v_bed.kode; end if;
  if v_bed.status <> p_status then
    update privat.bed set status = p_status where id = p_bed;
    perform privat.catat('ubah', 'bed', p_bed::text, jsonb_build_object('keterangan', format('Bed %s menjadi %s', v_bed.kode, p_status)));
    perform privat.tandai_berubah(v_bed.unit_id);
  end if;
  return jsonb_build_object('status', p_status);
end $$;

create function public.detail_pasien(p_rawat uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat;
begin
  select * into v_rawat from privat.rawat where id = p_rawat;
  if not privat.boleh_baca(v_rawat.unit_id, 'pasien', p_rawat) then return null; end if;
  if privat.peran_saya() = 'layar' then
    perform privat.catat('ditolak', 'pasien', p_rawat::text);
    return null;
  end if;
  perform privat.catat_lihat('pasien', p_rawat);
  return privat.potret_rawat(p_rawat) || jsonb_build_object(
    'rawat_id', v_rawat.id, 'unit_id', v_rawat.unit_id,
    'umur', (select extract(year from age(current_date, tanggal_lahir))::int from privat.pasien where id = v_rawat.pasien_id),
    'hari_ke', privat.hari_ke(v_rawat.masuk, v_rawat.keluar), 'keluar', v_rawat.keluar, 'cara_keluar', v_rawat.cara_keluar, 'catatan_keluar', v_rawat.catatan_keluar,
    'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'bed', (select jsonb_agg(jsonb_build_object('kode', b.kode, 'mulai', t.mulai, 'selesai', t.selesai) order by t.mulai desc, t.id desc)
      from privat.tempati_bed t join privat.bed b on b.id = t.bed_id where t.rawat_id = p_rawat),
    'koreksi', coalesce((select jsonb_agg(jsonb_build_object('waktu', k.waktu, 'pelaku', coalesce(nullif(p.nama, ''), p.email, 'Akun terhapus'),
        'alasan', k.alasan, 'sebelum', k.sebelum, 'sesudah', k.sesudah) order by k.id desc)
      from privat.riwayat_koreksi k left join privat.profil p on p.id = k.pelaku where k.rawat_id = p_rawat), '[]'::jsonb));
end $$;

create function public.pasien_keluar(p_unit uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not privat.boleh_baca(p_unit, 'unit', p_unit) then return null; end if;
  if privat.peran_saya() = 'layar' then
    perform privat.catat('ditolak', 'pasien_keluar', p_unit::text);
    return null;
  end if;
  perform privat.catat_lihat('pasien_keluar', p_unit);
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.keluar desc) from (
    select r.id as rawat_id, p.nama, p.no_rm, r.diagnosis, r.masuk, r.keluar, r.cara_keluar
    from privat.rawat r join privat.pasien p on p.id = r.pasien_id
    where r.unit_id = p_unit and r.keluar is not null order by r.keluar desc limit 50) x), '[]'::jsonb);
end $$;

-- Dipakai aturan Realtime di bawah: hanya anggota unit yang boleh mendengar sinyal unitnya.
create function public.boleh_dengar(p_topik text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privat.anggota_unit a where a.pengguna_id = auth.uid() and p_topik = 'unit:' || a.unit_id::text and privat.anggota(a.unit_id))
$$;

do $$ declare f text; begin
  foreach f in array array['peta_unit(uuid)', 'versi_unit(uuid)', 'terima_pasien(uuid, jsonb)', 'pindah_bed(uuid, uuid)',
    'keluarkan_pasien(uuid, text, timestamptz, text)', 'koreksi_pasien(uuid, jsonb, text)', 'atur_bed(uuid, text)',
    'detail_pasien(uuid)', 'pasien_keluar(uuid)', 'boleh_dengar(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

do $$ begin
  execute $p$create policy "anggota unit menerima sinyal" on realtime.messages for select to authenticated
    using (extension = 'broadcast' and public.boleh_dengar((select realtime.topic())))$p$;
exception when others then
  raise notice 'Sinyal Realtime tidak dipasang (%). Layar akan memeriksa perubahan tiap 3 detik.', sqlerrm;
end $$;

-- Mengisi bed ICU yang kosong dengan pasien fiktif. Jalankan dari SQL Editor: select privat.isi_contoh();
create function privat.isi_contoh() returns text
language plpgsql set search_path = '' as $$
declare d record; v_pasien uuid; v_rawat uuid; v_unit uuid; v_bed uuid; n int := 0;
begin
  if not (select mode_uji from privat.pengaturan) then raise exception 'Contoh hanya boleh diisi selama mode uji'; end if;
  select id into v_unit from privat.unit where kode = 'ICU';
  for d in select * from (values
    ('01', 'UJI-0001', 'Contoh Arif Wibowo', 58, 'L', 'Syok sepsis, pneumonia', 2), ('02', 'UJI-0002', 'Contoh Sari Rahma', 64, 'P', 'Pascalaparotomi', 1),
    ('03', 'UJI-0003', 'Contoh Bima Hartono', 47, 'L', 'ARDS', 4), ('05', 'UJI-0004', 'Contoh Dewi Lestari', 39, 'P', 'Ketoasidosis diabetik', 0),
    ('06', 'UJI-0005', 'Contoh Made Kusuma', 71, 'L', 'Stroke hemoragik', 6), ('07', 'UJI-0006', 'Contoh Tuti Ningsih', 55, 'P', 'Gagal ginjal akut', 3),
    ('08', 'UJI-0007', 'Contoh Rudi Pratama', 33, 'L', 'Trauma toraks', 1), ('10', 'UJI-0008', 'Contoh Fitri Amalia', 62, 'P', 'Edema paru akut', 0)
  ) x(bed, rm, nama, umur, jk, dx, hari) loop
    select b.id into v_bed from privat.bed b where b.unit_id = v_unit and b.kode = d.bed and b.status = 'siap'
      and not exists (select 1 from privat.tempati_bed t where t.bed_id = b.id and (t.selesai is null or t.selesai > now() - make_interval(days => d.hari, mins => 10)));
    continue when v_bed is null or exists (select 1 from privat.pasien where no_rm = d.rm);
    insert into privat.pasien (no_rm, nama, tanggal_lahir, jenis_kelamin)
      values (d.rm, d.nama, (current_date - make_interval(years => d.umur, days => 40))::date, d.jk) returning id into v_pasien;
    insert into privat.rawat (pasien_id, unit_id, diagnosis, dpjp, alergi, bb, tb, masuk)
      values (v_pasien, v_unit, d.dx, 'dr. Contoh, Sp.An-TI', case when n % 3 = 0 then 'Tidak ada' end, 60, 165, now() - make_interval(days => d.hari, mins => 10)) returning id into v_rawat;
    insert into privat.tempati_bed (rawat_id, bed_id, mulai) select v_rawat, v_bed, masuk from privat.rawat where id = v_rawat;
    n := n + 1;
  end loop;
  if n > 0 then
    perform privat.catat('ubah', 'pasien', null, jsonb_build_object('keterangan', n || ' pasien fiktif diisi lewat SQL Editor'));
    perform privat.tandai_berubah(v_unit);
  end if;
  return n || ' pasien fiktif ditambahkan';
end $$;
revoke all on function privat.isi_contoh() from public, anon, authenticated;

notify pgrst, 'reload schema';
