-- Fase 4: observasi per jam, ventilator manual, dan cairan.

-- Awal hari pencatatan. Shift 8 jam dan balans 4 jam dihitung dari jam ini.
-- Mengubahnya: update privat.pengaturan set jam_mulai_hari = 7;
alter table privat.pengaturan add column jam_mulai_hari int not null default 6 check (jam_mulai_hari between 0 and 23);

-- Batas mustahil (min, maks) ditolak. Batas wajar hanya meminta konfirmasi untuk mencegah salah ketik,
-- dan BUKAN ambang peringatan klinis. Ambang klinis disahkan tim dan dibuat pada Fase 5.
create table privat.parameter (
  kode text primary key,
  urut int not null unique,
  grup text not null check (grup in ('vital', 'kesadaran', 'napas', 'ventilator', 'neuro', 'masuk', 'keluar')),
  label text not null,
  satuan text not null default '',
  tipe text not null check (tipe in ('angka', 'pilihan', 'teks')),
  min numeric, maks numeric, wajar_min numeric, wajar_maks numeric,
  desimal int not null default 0,
  pilihan text[],
  check ((tipe = 'angka') = (min is not null and maks is not null)),
  check ((tipe = 'pilihan') = (pilihan is not null))
);
insert into privat.parameter (urut, kode, grup, label, satuan, tipe, min, maks, wajar_min, wajar_maks, desimal, pilihan) values
  (10, 'sistol', 'vital', 'Sistol', 'mmHg', 'angka', 30, 300, 70, 220, 0, null),
  (11, 'diastol', 'vital', 'Diastol', 'mmHg', 'angka', 10, 200, 35, 130, 0, null),
  (12, 'hr', 'vital', 'HR', 'x/menit', 'angka', 0, 300, 40, 160, 0, null),
  (13, 'rr', 'vital', 'RR', 'x/menit', 'angka', 0, 80, 8, 40, 0, null),
  (14, 'spo2', 'vital', 'SpO₂', '%', 'angka', 30, 100, 85, 100, 0, null),
  (15, 'suhu', 'vital', 'Suhu', '°C', 'angka', 25, 45, 35, 40, 1, null),
  (16, 'cvp', 'vital', 'CVP', 'mmHg', 'angka', -10, 50, 0, 25, 0, null),
  (17, 'etco2', 'vital', 'EtCO₂', 'mmHg', 'angka', 0, 150, 20, 70, 0, null),
  (18, 'irama', 'vital', 'Irama EKG', '', 'teks', null, null, null, null, 0, null),
  (19, 'crt_tangan', 'vital', 'CRT tangan', 'detik', 'angka', 0, 20, 0, 6, 1, null),
  (20, 'crt_kaki', 'vital', 'CRT kaki', 'detik', 'angka', 0, 20, 0, 6, 1, null),
  (30, 'gcs_e', 'kesadaran', 'GCS mata', '', 'pilihan', null, null, null, null, 0, '{4,3,2,1,Tersedasi}'),
  (31, 'gcs_m', 'kesadaran', 'GCS motorik', '', 'pilihan', null, null, null, null, 0, '{6,5,4,3,2,1,Tersedasi}'),
  (32, 'gcs_v', 'kesadaran', 'GCS verbal', '', 'pilihan', null, null, null, null, 0, '{5,4,3,2,1,T,Tersedasi}'),
  (33, 'rass', 'kesadaran', 'RASS', '', 'pilihan', null, null, null, null, 0, '{+4,+3,+2,+1,0,-1,-2,-3,-4,-5}'),
  (34, 'nyeri', 'kesadaran', 'Skor nyeri', '', 'angka', 0, 10, 0, 10, 0, null),
  (40, 'alat_o2', 'napas', 'Alat oksigen', '', 'pilihan', null, null, null, null, 0, '{Udara ruang,Nasal kanul,Masker sederhana,Masker NRM,HFNC,NIV,Ventilator}'),
  (41, 'aliran_o2', 'napas', 'Aliran O₂', 'lpm', 'angka', 0, 80, 0, 60, 1, null),
  (42, 'fio2', 'napas', 'FiO₂', '%', 'angka', 21, 100, 21, 100, 0, null),
  (50, 'v_mode', 'ventilator', 'Mode', '', 'teks', null, null, null, null, 0, null),
  (51, 'v_pc', 'ventilator', 'PC', 'cmH₂O', 'angka', 0, 80, 0, 35, 0, null),
  (52, 'v_ps', 'ventilator', 'PS', 'cmH₂O', 'angka', 0, 80, 0, 30, 0, null),
  (53, 'v_rr', 'ventilator', 'RR setelan', 'x/menit', 'angka', 0, 80, 5, 40, 0, null),
  (54, 'v_peep', 'ventilator', 'PEEP', 'cmH₂O', 'angka', 0, 50, 0, 20, 1, null),
  (55, 'v_pip', 'ventilator', 'PIP', 'cmH₂O', 'angka', 0, 120, 5, 45, 0, null),
  (56, 'v_pplat', 'ventilator', 'Pplat', 'cmH₂O', 'angka', 0, 100, 5, 35, 0, null),
  (57, 'v_vte', 'ventilator', 'VTE', 'mL', 'angka', 0, 2500, 150, 900, 0, null),
  (58, 'v_mve', 'ventilator', 'MVE', 'L/menit', 'angka', 0, 60, 2, 25, 1, null),
  (60, 'pupil_ka', 'neuro', 'Pupil kanan', 'mm', 'angka', 1, 9, 1, 9, 1, null),
  (61, 'pupil_ki', 'neuro', 'Pupil kiri', 'mm', 'angka', 1, 9, 1, 9, 1, null),
  (62, 'cahaya_ka', 'neuro', 'Reaksi cahaya kanan', '', 'pilihan', null, null, null, null, 0, '{+,-}'),
  (63, 'cahaya_ki', 'neuro', 'Reaksi cahaya kiri', '', 'pilihan', null, null, null, null, 0, '{+,-}'),
  (64, 'tangan_ka', 'neuro', 'Kekuatan tangan kanan', '', 'pilihan', null, null, null, null, 0, '{5,4,3,2,1,0}'),
  (65, 'tangan_ki', 'neuro', 'Kekuatan tangan kiri', '', 'pilihan', null, null, null, null, 0, '{5,4,3,2,1,0}'),
  (66, 'kaki_ka', 'neuro', 'Kekuatan kaki kanan', '', 'pilihan', null, null, null, null, 0, '{5,4,3,2,1,0}'),
  (67, 'kaki_ki', 'neuro', 'Kekuatan kaki kiri', '', 'pilihan', null, null, null, null, 0, '{5,4,3,2,1,0}'),
  (70, 'obat_bolus', 'masuk', 'Obat bolus', 'mL', 'angka', 0, 5000, 0, 500, 1, null),
  (71, 'enteral', 'masuk', 'Enteral', 'mL', 'angka', 0, 5000, 0, 500, 1, null),
  (80, 'urin', 'keluar', 'Urin', 'mL', 'angka', 0, 5000, 0, 800, 1, null),
  (81, 'ngt', 'keluar', 'NGT', 'mL', 'angka', 0, 5000, 0, 500, 1, null),
  (82, 'bab', 'keluar', 'BAB', 'mL', 'angka', 0, 5000, 0, 800, 1, null),
  (83, 'drain', 'keluar', 'Drain', 'mL', 'angka', 0, 5000, 0, 500, 1, null),
  (84, 'iwl', 'keluar', 'IWL', 'mL', 'angka', 0, 500, 0, 100, 1, null);

-- Infus, obat kontinu, dan cairan lain yang namanya berbeda tiap pasien. Kodenya di observasi: "c:" + id.
create table privat.jalur_cairan (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  jenis text not null check (jenis in ('infus', 'obat_kontinu', 'lain_masuk', 'lain_keluar')),
  nama text not null,
  dibuat timestamptz not null default now(),
  henti timestamptz
);
create unique index jalur_cairan_aktif on privat.jalur_cairan (rawat_id, jenis, lower(nama)) where henti is null;

-- Satu baris per pasien per jam. Nilai: {"sistol": 120, "gcs_v": "T", "c:12": 80}
create table privat.observasi (
  rawat_id uuid not null references privat.rawat (id),
  jam timestamptz not null check (jam = date_trunc('hour', jam, 'UTC')),
  nilai jsonb not null,
  pencatat uuid,
  diubah timestamptz not null default now(),
  primary key (rawat_id, jam)
);

create table privat.riwayat_observasi (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  jam timestamptz not null,
  waktu timestamptz not null default now(),
  pelaku uuid not null,
  alasan text not null,
  sebelum jsonb not null,
  sesudah jsonb not null
);
create index riwayat_observasi_rawat on privat.riwayat_observasi (rawat_id, jam);

do $$ declare t text; begin
  foreach t in array array['parameter', 'jalur_cairan', 'observasi', 'riwayat_observasi'] loop
    execute format('alter table privat.%I enable row level security', t);
    execute format('revoke all on privat.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ===== Fungsi bantu =====

create function privat.map_dari(n jsonb) returns int
language sql immutable set search_path = '' as $$
  select round(((n ->> 'sistol')::numeric + 2 * (n ->> 'diastol')::numeric) / 3)::int
$$;

create function privat.vital_terakhir(p_rawat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('jam', jam, 'map', privat.map_dari(nilai), 'hr', nilai -> 'hr', 'spo2', nilai -> 'spo2', 'rr', nilai -> 'rr')
  from privat.observasi where rawat_id = p_rawat and nilai ?| array['sistol', 'hr', 'spo2', 'rr'] order by jam desc limit 1
$$;

-- Waktu masuk atau keluar tidak boleh menyisakan observasi di luar masa rawat.
create function privat.jaga_masa_rawat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from privat.observasi where rawat_id = new.id and jam < date_trunc('hour', new.masuk, 'UTC')) then
    raise exception 'Sudah ada observasi sebelum waktu masuk itu';
  end if;
  if new.keluar is not null and new.cara_keluar <> 'salah_input' and exists (select 1 from privat.observasi where rawat_id = new.id and jam > new.keluar) then
    raise exception 'Sudah ada observasi setelah waktu keluar itu';
  end if;
  return new;
end $$;
create trigger jaga_masa_rawat before update of masuk, keluar on privat.rawat for each row execute function privat.jaga_masa_rawat();

-- Memeriksa satu nilai. Mengembalikan null bila wajar, atau teks yang perlu dikonfirmasi bila jarang.
create function privat.periksa_nilai(p_rawat uuid, p_kode text, v jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
declare p privat.parameter; x numeric; v_jalur privat.jalur_cairan; v_teks text;
begin
  if p_kode ~ '^c:[0-9]{1,15}$' then
    select * into v_jalur from privat.jalur_cairan where id = substr(p_kode, 3)::bigint and rawat_id = p_rawat;
    if v_jalur.id is null then raise exception 'Cairan ini tidak terdaftar untuk pasien ini'; end if;
    select * into p from privat.parameter where kode = 'obat_bolus';
    p.label := v_jalur.nama;
  else
    select * into p from privat.parameter where kode = p_kode;
    if p.kode is null then raise exception 'Parameter tidak dikenal'; end if;
  end if;
  if jsonb_typeof(v) = 'null' then return null; end if;

  if p.tipe = 'angka' then
    if jsonb_typeof(v) <> 'number' then raise exception '% harus berupa angka', p.label; end if;
    x := (v #>> '{}')::numeric;
    if x < p.min or x > p.maks then
      raise exception '% harus antara % dan % %', p.label, replace(p.min::text, '.', ','), replace(p.maks::text, '.', ','), p.satuan;
    end if;
    if x <> round(x, p.desimal) then
      raise exception '% paling banyak % angka di belakang koma', p.label, p.desimal;
    end if;
    if x < p.wajar_min or x > p.wajar_maks then return format('%s %s %s', p.label, replace((v #>> '{}'), '.', ','), p.satuan); end if;
  else
    if jsonb_typeof(v) <> 'string' then raise exception '% tidak valid', p.label; end if;
    v_teks := v #>> '{}';
    if p.tipe = 'pilihan' and not (v_teks = any (p.pilihan)) then raise exception 'Pilihan % tidak dikenal', p.label; end if;
    if p.tipe = 'teks' and (v_teks <> trim(v_teks) or length(v_teks) not between 1 and 40) then raise exception '% paling banyak 40 huruf', p.label; end if;
  end if;
  return null;
end $$;

-- ===== Fungsi yang boleh dipanggil aplikasi =====

create or replace function public.peta_unit(p_unit uuid) returns jsonb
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
        when v_layar then jsonb_build_object('inisial', privat.inisial(p.nama), 'hari_ke', privat.hari_ke(r.masuk, null), 'vital', privat.vital_terakhir(r.id))
        else jsonb_build_object('rawat_id', r.id, 'nama', p.nama, 'inisial', privat.inisial(p.nama), 'no_rm', p.no_rm, 'jenis_kelamin', p.jenis_kelamin,
          'umur', extract(year from age(current_date, p.tanggal_lahir))::int, 'diagnosis', r.diagnosis, 'dpjp', r.dpjp, 'alergi', r.alergi,
          'masuk', r.masuk, 'hari_ke', privat.hari_ke(r.masuk, null), 'vital', privat.vital_terakhir(r.id)) end) order by b.kode)
      from privat.bed b
      left join privat.tempati_bed t on t.bed_id = b.id and t.selesai is null
      left join privat.rawat r on r.id = t.rawat_id
      left join privat.pasien p on p.id = r.pasien_id
      where b.unit_id = u.id), '[]'::jsonb))
    from privat.unit u where u.id = p_unit);
end $$;

create function public.observasi_pasien(p_rawat uuid, p_hari date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_mulai int; v_hari date; v_awal timestamptz; v_pasien privat.pasien;
begin
  select * into v_rawat from privat.rawat where id = p_rawat;
  if not privat.boleh_baca(v_rawat.unit_id, 'observasi', p_rawat) then return null; end if;
  if privat.peran_saya() = 'layar' then
    perform privat.catat('ditolak', 'observasi', p_rawat::text);
    return null;
  end if;
  perform privat.catat_lihat('observasi', p_rawat);
  select * into v_pasien from privat.pasien where id = v_rawat.pasien_id;
  select jam_mulai_hari into v_mulai from privat.pengaturan;
  v_hari := coalesce(p_hari, ((least(now(), coalesce(v_rawat.keluar, now())) at time zone 'Asia/Jakarta') - make_interval(hours => v_mulai))::date);
  v_awal := (v_hari + make_interval(hours => v_mulai)) at time zone 'Asia/Jakarta';
  return jsonb_build_object(
    'rawat_id', p_rawat, 'unit_id', v_rawat.unit_id, 'nama', v_pasien.nama, 'no_rm', v_pasien.no_rm,
    'umur', extract(year from age(current_date, v_pasien.tanggal_lahir))::int, 'diagnosis', v_rawat.diagnosis,
    'masuk', v_rawat.masuk, 'keluar', v_rawat.keluar,
    'bed', (select b.kode from privat.tempati_bed t join privat.bed b on b.id = t.bed_id where t.rawat_id = p_rawat order by t.mulai desc, t.id desc limit 1),
    'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'hari', v_hari, 'awal', v_awal, 'sekarang', now(),
    'parameter', (select jsonb_agg(to_jsonb(p) - 'urut' order by p.urut) from privat.parameter p),
    'jalur', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'jenis', j.jenis, 'nama', j.nama, 'henti', j.henti) order by j.id)
      from privat.jalur_cairan j where j.rawat_id = p_rawat), '[]'::jsonb),
    -- Hari yang dipilih ditambah 24 jam sebelumnya untuk grafik.
    'jam', coalesce((select jsonb_agg(jsonb_build_object('jam', o.jam, 'nilai', o.nilai, 'diubah', o.diubah,
        'pencatat', coalesce(nullif(f.nama, ''), f.email, 'Data contoh')) order by o.jam)
      from privat.observasi o left join privat.profil f on f.id = o.pencatat
      where o.rawat_id = p_rawat and o.jam >= v_awal - interval '24 hours' and o.jam < v_awal + interval '24 hours'), '[]'::jsonb),
    'koreksi', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'jam', k.jam, 'waktu', k.waktu, 'alasan', k.alasan, 'sebelum', k.sebelum, 'sesudah', k.sesudah,
        'pelaku', coalesce(nullif(f.nama, ''), f.email, 'Akun terhapus')) order by k.id desc)
      from privat.riwayat_observasi k left join privat.profil f on f.id = k.pelaku
      where k.rawat_id = p_rawat and k.jam >= v_awal and k.jam < v_awal + interval '24 hours'), '[]'::jsonb));
end $$;

-- p_nilai hanya memuat kolom yang diubah; null berarti dikosongkan.
-- p_sebelum memuat nilai yang dilihat pengguna, supaya isian dari komputer lain tidak tertimpa diam-diam.
create function public.simpan_observasi(p_rawat uuid, p_jam timestamptz, p_nilai jsonb, p_sebelum jsonb, p_alasan text, p_yakin boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_lama jsonb; v_baru jsonb; k text; v jsonb; v_jarang text[] := '{}'; v_teks text; v_koreksi text[] := '{}'; v_berubah text[] := '{}';
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'observasi', p_rawat) then return null; end if;
  if p_jam is null or p_jam <> date_trunc('hour', p_jam, 'UTC') then raise exception 'Jam observasi tidak valid'; end if;
  if p_jam > now() then raise exception 'Jam observasi belum tiba'; end if;
  if p_jam < date_trunc('hour', v_rawat.masuk, 'UTC') then raise exception 'Jam itu sebelum pasien masuk ICU'; end if;
  if p_jam > v_rawat.keluar then raise exception 'Jam itu setelah pasien keluar'; end if;
  if jsonb_typeof(p_nilai) is distinct from 'object' or p_nilai = '{}'::jsonb then raise exception 'Belum ada nilai yang diisi'; end if;

  select nilai into v_lama from privat.observasi where rawat_id = p_rawat and jam = p_jam;
  v_lama := coalesce(v_lama, '{}'::jsonb);
  v_baru := v_lama;
  for k, v in select * from jsonb_each(p_nilai) loop
    v_teks := privat.periksa_nilai(p_rawat, k, v);
    if coalesce(v_lama -> k, 'null'::jsonb) = v then continue; end if;
    if coalesce(v_lama -> k, 'null'::jsonb) <> coalesce(p_sebelum -> k, 'null'::jsonb) then
      raise exception 'Nilai jam ini baru saja diubah dari komputer lain. Periksa nilai terbaru, lalu isi lagi.';
    end if;
    if v_teks is not null then v_jarang := v_jarang || trim(v_teks); end if;
    v_berubah := v_berubah || k;
    if v_lama ? k then v_koreksi := v_koreksi || k; end if;
    v_baru := case when v = 'null'::jsonb then v_baru - k else v_baru || jsonb_build_object(k, v) end;
  end loop;
  if v_berubah = '{}' then return jsonb_build_object('tersimpan', true, 'perlu_yakin', '[]'::jsonb); end if;
  if (v_baru ? 'sistol') <> (v_baru ? 'diastol') then raise exception 'Isi sistol dan diastol bersama'; end if;
  if (v_baru ->> 'sistol')::numeric <= (v_baru ->> 'diastol')::numeric then raise exception 'Sistol harus lebih besar dari diastol'; end if;
  if v_koreksi <> '{}' and trim(coalesce(p_alasan, '')) = '' then raise exception 'Alasan koreksi wajib diisi karena ada nilai yang sudah tersimpan'; end if;
  if v_jarang <> '{}' and not coalesce(p_yakin, false) then
    return jsonb_build_object('tersimpan', false, 'perlu_yakin', to_jsonb(v_jarang));
  end if;

  insert into privat.observasi (rawat_id, jam, nilai, pencatat) values (p_rawat, p_jam, v_baru, auth.uid())
    on conflict (rawat_id, jam) do update set nilai = excluded.nilai, pencatat = excluded.pencatat, diubah = now();
  if v_koreksi <> '{}' then
    insert into privat.riwayat_observasi (rawat_id, jam, pelaku, alasan, sebelum, sesudah)
    select p_rawat, p_jam, auth.uid(), trim(p_alasan), jsonb_object_agg(x, v_lama -> x), jsonb_object_agg(x, v_baru -> x) from unnest(v_koreksi) x;
  end if;
  perform privat.catat('ubah', 'observasi', p_rawat::text, jsonb_build_object('keterangan',
    format('%s pukul %s, %s kolom', case when v_koreksi = '{}' then 'Observasi' else 'Koreksi observasi' end, to_char(p_jam at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24.MI'), cardinality(v_berubah))));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('tersimpan', true, 'perlu_yakin', '[]'::jsonb);
end $$;

create function public.tambah_cairan(p_rawat uuid, p_jenis text, p_nama text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_id bigint;
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'observasi', p_rawat) then return null; end if;
  if p_jenis is null or p_jenis not in ('infus', 'obat_kontinu', 'lain_masuk', 'lain_keluar') then raise exception 'Pilih jenis cairan'; end if;
  if length(trim(coalesce(p_nama, ''))) not between 1 and 60 then raise exception 'Nama cairan wajib diisi, paling banyak 60 huruf'; end if;
  insert into privat.jalur_cairan (rawat_id, jenis, nama) values (p_rawat, p_jenis, trim(p_nama)) returning id into v_id;
  perform privat.catat('ubah', 'observasi', p_rawat::text, '{"keterangan": "Cairan ditambahkan ke lembar"}');
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('id', v_id);
exception when unique_violation then
  raise exception 'Cairan dengan nama itu masih berjalan';
end $$;

create function public.henti_cairan(p_jalur bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_jalur privat.jalur_cairan; v_unit uuid;
begin
  select * into v_jalur from privat.jalur_cairan where id = p_jalur for update;
  select unit_id into v_unit from privat.rawat where id = v_jalur.rawat_id;
  if not privat.boleh_tulis(v_unit, 'observasi', v_jalur.rawat_id) then return null; end if;
  update privat.jalur_cairan set henti = now() where id = p_jalur and henti is null;
  perform privat.catat('ubah', 'observasi', v_jalur.rawat_id::text, '{"keterangan": "Cairan dihentikan"}');
  perform privat.tandai_berubah(v_unit);
  return jsonb_build_object('id', p_jalur);
end $$;

-- Observasi fiktif sampai satu jam lalu untuk pasien contoh yang belum punya observasi.
-- Jalankan dari SQL Editor: select privat.isi_contoh_observasi();
create function privat.isi_contoh_observasi() returns text
language plpgsql set search_path = '' as $$
declare r record; t timestamptz; i int; n int := 0; s int; d int; v jsonb; v_rl bigint; v_ne bigint;
begin
  if not (select mode_uji from privat.pengaturan) then raise exception 'Contoh hanya boleh diisi selama mode uji'; end if;
  for r in select w.id, w.unit_id, w.masuk, row_number() over (order by p.no_rm)::int as u from privat.rawat w join privat.pasien p on p.id = w.pasien_id
    where w.keluar is null and w.masuk < date_trunc('hour', now(), 'UTC') and p.no_rm ~ '^UJI-000[1-8]$' and not exists (select 1 from privat.observasi o where o.rawat_id = w.id)
  loop
    insert into privat.jalur_cairan (rawat_id, jenis, nama) values (r.id, 'infus', 'RL') on conflict do nothing returning id into v_rl;
    v_ne := null;
    if r.u = 1 then insert into privat.jalur_cairan (rawat_id, jenis, nama) values (r.id, 'obat_kontinu', 'Norepinefrin') on conflict do nothing returning id into v_ne; end if;
    for t in select generate_series(greatest(date_trunc('hour', r.masuk, 'UTC'), date_trunc('hour', now(), 'UTC') - interval '47 hours'), date_trunc('hour', now(), 'UTC') - interval '1 hour', interval '1 hour') loop
      i := (extract(epoch from date_trunc('hour', now(), 'UTC') - t) / 3600)::int;
      s := 122 - r.u * 2 + round(5 * sin(i + r.u))::int - case when r.u = 1 then greatest(0, 24 - i) else 0 end;
      d := 72 - r.u + round(3 * cos(i))::int - case when r.u = 1 then greatest(0, 20 - i) else 0 end;
      v := jsonb_build_object('sistol', s, 'diastol', d, 'hr', 84 + r.u * 2 + round(4 * cos(i * 0.7))::int + case when r.u = 1 then greatest(0, 24 - i) else 0 end,
        'rr', 16 + r.u % 5 + i % 3, 'spo2', 95 + (i + r.u) % 4, 'enteral', 40, 'urin', 35 + (i * 7 + r.u * 5) % 30, 'iwl', 25);
      if i % 4 = 0 then v := v || jsonb_build_object('suhu', 36.8 + (r.u % 3) * 0.3, 'gcs_e', '4', 'gcs_m', '6', 'gcs_v', case when r.u in (1, 3) then 'T' else '5' end, 'rass', '0'); end if;
      if v_rl is not null then v := v || jsonb_build_object('c:' || v_rl, 80); end if;
      if v_ne is not null then v := v || jsonb_build_object('c:' || v_ne, 8.4); end if;
      insert into privat.observasi (rawat_id, jam, nilai) values (r.id, t, v);
    end loop;
    n := n + 1;
    perform privat.tandai_berubah(r.unit_id);
  end loop;
  return 'Observasi fiktif diisi untuk ' || n || ' pasien';
end $$;

revoke all on all functions in schema privat from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['observasi_pasien(uuid, date)', 'simpan_observasi(uuid, timestamptz, jsonb, jsonb, text, boolean)',
    'tambah_cairan(uuid, text, text)', 'henti_cairan(bigint)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

notify pgrst, 'reload schema';
