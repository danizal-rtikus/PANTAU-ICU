-- Fase 5: hasil lab, ambang peringatan, tanggapan, dan ringkasan ronde.

alter table privat.parameter drop constraint parameter_grup_check;
alter table privat.parameter add check (grup in ('vital', 'kesadaran', 'napas', 'ventilator', 'neuro', 'masuk', 'keluar',
  'lab_agd', 'lab_darah', 'lab_kimia', 'lab_koagulasi', 'lab_lain'));
insert into privat.parameter (urut, kode, grup, label, satuan, tipe, min, maks, wajar_min, wajar_maks, desimal)
select urut, kode, grup, label, satuan, 'angka', min, maks, w1, w2, d from (values
  (100, 'l_ph', 'lab_agd', 'pH', '', 6.5, 8, 7, 7.7, 3),
  (101, 'l_pco2', 'lab_agd', 'PCO₂', 'mmHg', 5, 200, 15, 100, 1),
  (102, 'l_pao2', 'lab_agd', 'PaO₂', 'mmHg', 10, 700, 40, 550, 1),
  (103, 'l_hco3', 'lab_agd', 'HCO₃', 'mmol/L', 1, 60, 8, 45, 1),
  (104, 'l_be', 'lab_agd', 'BE', 'mmol/L', -40, 40, -20, 20, 1),
  (105, 'l_sao2', 'lab_agd', 'SaO₂', '%', 10, 100, 70, 100, 1),
  (106, 'l_fio2', 'lab_agd', 'FiO₂ saat sampel', '%', 21, 100, 21, 100, 0),
  (107, 'l_laktat', 'lab_agd', 'Laktat', 'mmol/L', 0, 40, 0, 15, 1),
  (110, 'l_hb', 'lab_darah', 'Hb', 'g/dL', 1, 25, 5, 20, 1),
  (111, 'l_ht', 'lab_darah', 'Hematokrit', '%', 3, 80, 15, 60, 1),
  (112, 'l_leukosit', 'lab_darah', 'Leukosit', '10³/µL', 0, 500, 1, 60, 2),
  (113, 'l_trombosit', 'lab_darah', 'Trombosit', '10³/µL', 0, 3000, 10, 1000, 0),
  (120, 'l_na', 'lab_kimia', 'Natrium', 'mmol/L', 90, 200, 115, 165, 1),
  (121, 'l_k', 'lab_kimia', 'Kalium', 'mmol/L', 1, 12, 2, 7.5, 2),
  (122, 'l_cl', 'lab_kimia', 'Klorida', 'mmol/L', 60, 160, 80, 125, 1),
  (123, 'l_ca', 'lab_kimia', 'Kalsium', 'mg/dL', 2, 20, 6, 14, 2),
  (124, 'l_mg', 'lab_kimia', 'Magnesium', 'mg/dL', 0.3, 12, 1, 5, 2),
  (125, 'l_ureum', 'lab_kimia', 'Ureum', 'mg/dL', 1, 600, 5, 300, 1),
  (126, 'l_kreatinin', 'lab_kimia', 'Kreatinin', 'mg/dL', 0.1, 35, 0.2, 15, 2),
  (127, 'l_gds', 'lab_kimia', 'GDS', 'mg/dL', 10, 2000, 50, 600, 0),
  (128, 'l_sgot', 'lab_kimia', 'SGOT', 'U/L', 1, 30000, 5, 3000, 0),
  (129, 'l_sgpt', 'lab_kimia', 'SGPT', 'U/L', 1, 30000, 5, 3000, 0),
  (130, 'l_bilirubin', 'lab_kimia', 'Bilirubin total', 'mg/dL', 0, 80, 0.1, 30, 2),
  (131, 'l_albumin', 'lab_kimia', 'Albumin', 'g/dL', 0.3, 8, 1, 6, 2),
  (140, 'l_pt', 'lab_koagulasi', 'PT', 'detik', 5, 200, 8, 60, 1),
  (141, 'l_pt_c', 'lab_koagulasi', 'PT kontrol', 'detik', 5, 60, 8, 20, 1),
  (142, 'l_aptt', 'lab_koagulasi', 'APTT', 'detik', 10, 300, 20, 150, 1),
  (143, 'l_aptt_c', 'lab_koagulasi', 'APTT kontrol', 'detik', 10, 100, 20, 45, 1),
  (144, 'l_inr', 'lab_koagulasi', 'INR', '', 0.5, 20, 0.8, 8, 2),
  (150, 'l_crp', 'lab_lain', 'CRP', 'mg/L', 0, 800, 0, 500, 1),
  (151, 'l_pct', 'lab_lain', 'Prokalsitonin', 'ng/mL', 0, 1000, 0, 200, 2),
  (152, 'l_tsh', 'lab_lain', 'TSH', 'µIU/mL', 0, 500, 0, 100, 3),
  (153, 'l_ft4', 'lab_lain', 'FT4', 'ng/dL', 0, 20, 0.1, 8, 2)
) x(urut, kode, grup, label, satuan, min, maks, w1, w2, d);

-- Satu baris per waktu pengambilan sampel.
create table privat.hasil_lab (
  rawat_id uuid not null references privat.rawat (id),
  waktu timestamptz not null check (waktu = date_trunc('minute', waktu)),
  nilai jsonb not null,
  pencatat uuid,
  diubah timestamptz not null default now(),
  primary key (rawat_id, waktu)
);
create table privat.riwayat_lab (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  sampel timestamptz not null,
  waktu timestamptz not null default now(),
  pelaku uuid not null,
  alasan text not null,
  sebelum jsonb not null,
  sesudah jsonb not null
);
create index riwayat_lab_rawat on privat.riwayat_lab (rawat_id, id desc);

-- Ambang berversi. Versi lama tidak pernah diubah. Yang berlaku adalah versi terbesar.
-- Nilai <= tb atau >= ta: perlu tindakan. Nilai < pb atau > pa: perhatian.
create table privat.ambang (
  versi int primary key,
  butir jsonb not null,
  disahkan boolean not null,
  pengesah text,
  dasar text not null,
  waktu timestamptz not null default now(),
  pembuat uuid,
  check (not disahkan or trim(coalesce(pengesah, '')) <> '')
);
-- Angka awal hanya USULAN dari pedoman umum dan belum disahkan tim klinis.
insert into privat.ambang (versi, disahkan, dasar, butir) values (1, false, 'Usulan awal dari pedoman umum', $j$[{"kode": "map", "label": "MAP", "satuan": "mmHg", "desimal": 0, "tb": 64, "pb": null, "pa": null, "ta": null, "dasar": "Target MAP 65, Surviving Sepsis Campaign 2026. Untuk usia 65 tahun ke atas disarankan 60–65"},
  {"kode": "sistol", "label": "Sistol", "satuan": "mmHg", "desimal": 0, "tb": 90, "pb": 101, "pa": null, "ta": 220, "dasar": "NEWS2, Royal College of Physicians 2017"},
  {"kode": "hr", "label": "HR", "satuan": "x/menit", "desimal": 0, "tb": 40, "pb": null, "pa": 110, "ta": 131, "dasar": "NEWS2, Royal College of Physicians 2017"},
  {"kode": "rr", "label": "RR", "satuan": "x/menit", "desimal": 0, "tb": 8, "pb": null, "pa": 20, "ta": 25, "dasar": "NEWS2, Royal College of Physicians 2017"},
  {"kode": "spo2", "label": "SpO₂", "satuan": "%", "desimal": 0, "tb": 91, "pb": 94, "pa": null, "ta": null, "dasar": "NEWS2, Royal College of Physicians 2017, skala 1. Pasien hiperkapnia memakai skala 2"},
  {"kode": "suhu", "label": "Suhu", "satuan": "°C", "desimal": 1, "tb": 35, "pb": null, "pa": 39.0, "ta": null, "dasar": "NEWS2, Royal College of Physicians 2017"},
  {"kode": "pf", "label": "Rasio P/F", "satuan": "", "desimal": 0, "tb": 100, "pb": 201, "pa": null, "ta": null, "dasar": "Definisi Berlin ARDS: 100 berat, 200 sedang"},
  {"kode": "l_ph", "label": "pH", "satuan": "", "desimal": 3, "tb": 7.2, "pb": 7.35, "pa": 7.45, "ta": 7.6, "dasar": "Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_pco2", "label": "PCO₂", "satuan": "mmHg", "desimal": 1, "tb": 20, "pb": 35, "pa": 45, "ta": 70, "dasar": "Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_laktat", "label": "Laktat", "satuan": "mmol/L", "desimal": 1, "tb": null, "pb": null, "pa": 2, "ta": 4, "dasar": "Batas 2 dan 4 yang lazim dipakai pada sepsis"},
  {"kode": "l_hb", "label": "Hb", "satuan": "g/dL", "desimal": 1, "tb": 6.9, "pb": null, "pa": null, "ta": null, "dasar": "Batas transfusi Surviving Sepsis Campaign"},
  {"kode": "l_leukosit", "label": "Leukosit", "satuan": "10³/µL", "desimal": 2, "tb": 2, "pb": 4, "pa": 12, "ta": 50, "dasar": "Batas perhatian dari kriteria SIRS. Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_trombosit", "label": "Trombosit", "satuan": "10³/µL", "desimal": 0, "tb": 30, "pb": 100, "pa": null, "ta": null, "dasar": "Batas perhatian dari skor SOFA. Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_na", "label": "Natrium", "satuan": "mmol/L", "desimal": 1, "tb": 120, "pb": 135, "pa": 145, "ta": 160, "dasar": "Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_k", "label": "Kalium", "satuan": "mmol/L", "desimal": 2, "tb": 2.5, "pb": 3.5, "pa": 5, "ta": 6, "dasar": "Daftar nilai kritis laboratorium rumah sakit rujukan"},
  {"kode": "l_kreatinin", "label": "Kreatinin", "satuan": "mg/dL", "desimal": 2, "tb": null, "pb": null, "pa": 1.2, "ta": null, "dasar": "Batas pertama skor SOFA"},
  {"kode": "l_gds", "label": "GDS", "satuan": "mg/dL", "desimal": 0, "tb": 50, "pb": 70, "pa": 180, "ta": 450, "dasar": "Batas tindakan: Daftar nilai kritis laboratorium rumah sakit rujukan. Batas 180: target insulin ICU"},
  {"kode": "l_inr", "label": "INR", "satuan": "", "desimal": 2, "tb": null, "pb": null, "pa": 1.5, "ta": 5, "dasar": "Daftar nilai kritis laboratorium rumah sakit rujukan"}]$j$);

create table privat.tanggapan (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  kode text not null,
  catatan text not null,
  pelaku uuid not null,
  waktu timestamptz not null default now()
);
create table privat.catatan_ronde (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  isi text not null,
  pelaku uuid not null,
  waktu timestamptz not null default now()
);
create table privat.tugas (
  id bigint generated always as identity primary key,
  rawat_id uuid not null references privat.rawat (id),
  isi text not null,
  untuk text not null,
  pembuat uuid not null,
  dibuat timestamptz not null default now(),
  selesai timestamptz,
  penyelesai uuid
);
create index tanggapan_rawat on privat.tanggapan (rawat_id, id desc);
create index catatan_ronde_rawat on privat.catatan_ronde (rawat_id, id desc);
create index tugas_rawat on privat.tugas (rawat_id, id desc);

do $$ declare t text; begin
  foreach t in array array['hasil_lab', 'riwayat_lab', 'ambang', 'tanggapan', 'catatan_ronde', 'tugas'] loop
    execute format('alter table privat.%I enable row level security', t);
    execute format('revoke all on privat.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ===== Fungsi bantu =====

create function privat.ambang_kini() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('versi', versi, 'disahkan', disahkan, 'pengesah', pengesah, 'dasar', dasar, 'waktu', waktu, 'butir', butir)
  from privat.ambang order by versi desc limit 1
$$;

create function privat.nama_orang(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(nullif(nama, ''), email) from privat.profil where id = p_id), 'Data contoh')
$$;

-- Rasio P/F hanya dihitung bila PaO₂ dan FiO₂ berasal dari sampel yang sama.
create function privat.dengan_pf(n jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when n ? 'l_pao2' and n ? 'l_fio2' then n || jsonb_build_object('pf', round((n ->> 'l_pao2')::numeric * 100 / (n ->> 'l_fio2')::numeric)) else n end
$$;

-- Memeriksa apakah pH, PCO₂, dan HCO₃ saling cocok (persamaan Henderson-Hasselbalch, toleransi 0,05).
create function privat.periksa_agd(n jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare v_ph numeric := (n ->> 'l_ph')::numeric; v_co2 numeric := (n ->> 'l_pco2')::numeric; v_o2 numeric := (n ->> 'l_pao2')::numeric; v_hco3 numeric := (n ->> 'l_hco3')::numeric;
begin
  if v_ph is null or v_co2 is null or v_hco3 is null or abs(v_ph - (6.1 + log(v_hco3 / (0.0307 * v_co2)))) <= 0.05 then return null; end if;
  if v_o2 is not null and abs(v_ph - (6.1 + log(v_hco3 / (0.0307 * v_o2)))) <= 0.05 then return 'PCO₂ dan PaO₂ tampaknya tertukar'; end if;
  return 'pH, PCO₂, dan HCO₃ tidak saling cocok';
end $$;

-- Nilai lab terbaru per pemeriksaan dalam 24 jam terakhir.
create function privat.lab_terakhir(p_rawat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select distinct on (e.key) e.key k, e.value v from privat.hasil_lab h, jsonb_each(privat.dengan_pf(h.nilai)) e
    where h.rawat_id = p_rawat and h.waktu > now() - interval '24 hours' order by e.key, h.waktu desc) x
$$;

create or replace function privat.vital_terakhir(p_rawat uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('jam', jam, 'map', privat.map_dari(nilai), 'hr', nilai -> 'hr', 'spo2', nilai -> 'spo2', 'rr', nilai -> 'rr',
    'sistol', nilai -> 'sistol', 'suhu', nilai -> 'suhu')
  from privat.observasi where rawat_id = p_rawat and nilai ?| array['sistol', 'hr', 'spo2', 'rr'] order by jam desc limit 1
$$;

-- Akses baca data pasien untuk semua peran klinis kecuali layar dinding.
create function privat.buka_rawat(p_rawat uuid, p_objek text) returns privat.rawat
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat;
begin
  select * into v_rawat from privat.rawat where id = p_rawat;
  if not privat.boleh_baca(v_rawat.unit_id, p_objek, p_rawat) then return null; end if;
  if privat.peran_saya() = 'layar' then
    perform privat.catat('ditolak', p_objek, p_rawat::text);
    return null;
  end if;
  perform privat.catat_lihat(p_objek, p_rawat);
  return v_rawat;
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
    'id', u.id, 'kode', u.kode, 'nama', u.nama, 'versi', v_versi, 'ambang', privat.ambang_kini(), 'waktu', now(),
    'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'bed', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'kode', b.kode, 'status', b.status, 'pasien',
        case when r.id is null then null
        -- Layar dinding hanya menerima inisial, tanpa diagnosis dan nomor RM. Lab disertakan supaya statusnya sama dengan layar perawat.
        when v_layar then jsonb_build_object('inisial', privat.inisial(p.nama), 'hari_ke', privat.hari_ke(r.masuk, null), 'vital', privat.vital_terakhir(r.id), 'lab', privat.lab_terakhir(r.id))
        else jsonb_build_object('rawat_id', r.id, 'nama', p.nama, 'inisial', privat.inisial(p.nama), 'no_rm', p.no_rm, 'jenis_kelamin', p.jenis_kelamin,
          'umur', extract(year from age(current_date, p.tanggal_lahir))::int, 'diagnosis', r.diagnosis, 'dpjp', r.dpjp, 'lab', privat.lab_terakhir(r.id), 'alergi', r.alergi,
          'masuk', r.masuk, 'hari_ke', privat.hari_ke(r.masuk, null), 'vital', privat.vital_terakhir(r.id)) end) order by b.kode)
      from privat.bed b
      left join privat.tempati_bed t on t.bed_id = b.id and t.selesai is null
      left join privat.rawat r on r.id = t.rawat_id
      left join privat.pasien p on p.id = r.pasien_id
      where b.unit_id = u.id), '[]'::jsonb))
    from privat.unit u where u.id = p_unit);
end $$;

create or replace function public.observasi_pasien(p_rawat uuid, p_hari date default null) returns jsonb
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
    'parameter', (select jsonb_agg(to_jsonb(p) - 'urut' order by p.urut) from privat.parameter p where p.grup not like 'lab%'), 'ambang', privat.ambang_kini(),
    'jalur', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'jenis', j.jenis, 'nama', j.nama, 'henti', j.henti) order by j.id)
      from privat.jalur_cairan j where j.rawat_id = p_rawat), '[]'::jsonb),
    -- Hari yang dipilih ditambah 30 jam sebelumnya untuk grafik dan pembanding kemarin.
    'jam', coalesce((select jsonb_agg(jsonb_build_object('jam', o.jam, 'nilai', o.nilai, 'diubah', o.diubah,
        'pencatat', coalesce(nullif(f.nama, ''), f.email, 'Data contoh')) order by o.jam)
      from privat.observasi o left join privat.profil f on f.id = o.pencatat
      where o.rawat_id = p_rawat and o.jam >= v_awal - interval '30 hours' and o.jam < v_awal + interval '24 hours'), '[]'::jsonb),
    'koreksi', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'jam', k.jam, 'waktu', k.waktu, 'alasan', k.alasan, 'sebelum', k.sebelum, 'sesudah', k.sesudah,
        'pelaku', coalesce(nullif(f.nama, ''), f.email, 'Akun terhapus')) order by k.id desc)
      from privat.riwayat_observasi k left join privat.profil f on f.id = k.pelaku
      where k.rawat_id = p_rawat and k.jam >= v_awal and k.jam < v_awal + interval '24 hours'), '[]'::jsonb));
end $$;

create or replace function public.simpan_observasi(p_rawat uuid, p_jam timestamptz, p_nilai jsonb, p_sebelum jsonb, p_alasan text, p_yakin boolean) returns jsonb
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
    if k like 'l\_%' then raise exception 'Parameter tidak dikenal'; end if;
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

create function public.lab_pasien(p_rawat uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat;
begin
  v_rawat := privat.buka_rawat(p_rawat, 'lab');
  if v_rawat.id is null then return null; end if;
  return jsonb_build_object(
    'masuk', v_rawat.masuk, 'keluar', v_rawat.keluar, 'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'parameter', (select jsonb_agg(to_jsonb(p) - 'urut' order by p.urut) from privat.parameter p where p.grup like 'lab%'),
    'ambang', privat.ambang_kini(),
    'hasil', coalesce((select jsonb_agg(to_jsonb(x) order by x.waktu desc) from (
      select h.waktu, privat.dengan_pf(h.nilai) nilai, h.diubah, privat.nama_orang(h.pencatat) pencatat, privat.periksa_agd(h.nilai) periksa
      from privat.hasil_lab h where h.rawat_id = p_rawat and h.nilai <> '{}'::jsonb order by h.waktu desc limit 30) x), '[]'::jsonb),
    'koreksi', coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from (
      select k.id, k.sampel, k.waktu, k.alasan, k.sebelum, k.sesudah, privat.nama_orang(k.pelaku) pelaku
      from privat.riwayat_lab k where k.rawat_id = p_rawat order by k.id desc limit 20) x), '[]'::jsonb));
end $$;

create function public.simpan_lab(p_rawat uuid, p_waktu timestamptz, p_nilai jsonb, p_sebelum jsonb, p_alasan text, p_yakin boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_lama jsonb; v_baru jsonb; k text; v jsonb; v_teks text; v_jarang text[] := '{}'; v_koreksi text[] := '{}'; v_berubah text[] := '{}';
begin
  select * into v_rawat from privat.rawat where id = p_rawat for update;
  if not privat.boleh_tulis(v_rawat.unit_id, 'lab', p_rawat) then return null; end if;
  if p_waktu is null or p_waktu <> date_trunc('minute', p_waktu) then raise exception 'Waktu sampel tidak valid'; end if;
  if p_waktu > now() then raise exception 'Waktu sampel tidak boleh di masa depan'; end if;
  -- Hasil dari IGD atau ruang sebelumnya boleh dicatat.
  if p_waktu < v_rawat.masuk - interval '24 hours' then raise exception 'Waktu sampel lebih dari 24 jam sebelum masuk ICU'; end if;
  if p_waktu > v_rawat.keluar then raise exception 'Waktu sampel setelah pasien keluar'; end if;
  if jsonb_typeof(p_nilai) is distinct from 'object' or p_nilai = '{}'::jsonb then raise exception 'Belum ada nilai yang diisi'; end if;

  select nilai into v_lama from privat.hasil_lab where rawat_id = p_rawat and waktu = p_waktu;
  v_lama := coalesce(v_lama, '{}'::jsonb);
  v_baru := v_lama;
  for k, v in select * from jsonb_each(p_nilai) loop
    if k not like 'l\_%' then raise exception 'Parameter tidak dikenal'; end if;
    v_teks := privat.periksa_nilai(p_rawat, k, v);
    if coalesce(v_lama -> k, 'null'::jsonb) = v then continue; end if;
    if coalesce(v_lama -> k, 'null'::jsonb) <> coalesce(p_sebelum -> k, 'null'::jsonb) then
      raise exception 'Hasil sampel ini baru saja diubah dari komputer lain. Periksa nilai terbaru, lalu isi lagi.';
    end if;
    if v_teks is not null then v_jarang := v_jarang || trim(v_teks); end if;
    v_berubah := v_berubah || k;
    if v_lama ? k then v_koreksi := v_koreksi || k; end if;
    v_baru := case when v = 'null'::jsonb then v_baru - k else v_baru || jsonb_build_object(k, v) end;
  end loop;
  if v_berubah = '{}' then return jsonb_build_object('tersimpan', true, 'perlu_yakin', '[]'::jsonb); end if;
  if v_koreksi <> '{}' and trim(coalesce(p_alasan, '')) = '' then raise exception 'Alasan koreksi wajib diisi karena ada nilai yang sudah tersimpan'; end if;
  if privat.periksa_agd(v_baru) is not null then v_jarang := v_jarang || privat.periksa_agd(v_baru); end if;
  if v_jarang <> '{}' and not coalesce(p_yakin, false) then return jsonb_build_object('tersimpan', false, 'perlu_yakin', to_jsonb(v_jarang)); end if;

  insert into privat.hasil_lab (rawat_id, waktu, nilai, pencatat) values (p_rawat, p_waktu, v_baru, auth.uid())
    on conflict (rawat_id, waktu) do update set nilai = excluded.nilai, pencatat = excluded.pencatat, diubah = now();
  if v_koreksi <> '{}' then
    insert into privat.riwayat_lab (rawat_id, sampel, pelaku, alasan, sebelum, sesudah)
    select p_rawat, p_waktu, auth.uid(), trim(p_alasan), jsonb_object_agg(x, v_lama -> x), jsonb_object_agg(x, v_baru -> x) from unnest(v_koreksi) x;
  end if;
  perform privat.catat('ubah', 'lab', p_rawat::text, jsonb_build_object('keterangan',
    format('%s sampel %s, %s kolom', case when v_koreksi = '{}' then 'Hasil lab' else 'Koreksi hasil lab' end, to_char(p_waktu at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24.MI'), cardinality(v_berubah))));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('tersimpan', true, 'perlu_yakin', '[]'::jsonb);
end $$;

create function public.ronde_pasien(p_rawat uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat;
begin
  v_rawat := privat.buka_rawat(p_rawat, 'ronde');
  if v_rawat.id is null then return null; end if;
  return jsonb_build_object(
    'boleh_ubah', privat.peran_saya() in ('intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang'),
    'catatan', coalesce((select jsonb_agg(to_jsonb(x) order by x.id desc) from (
      select c.id, c.isi, c.waktu, privat.nama_orang(c.pelaku) pelaku from privat.catatan_ronde c where c.rawat_id = p_rawat order by c.id desc limit 10) x), '[]'::jsonb),
    'tugas', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
      select t.id, t.isi, t.untuk, t.dibuat, t.selesai, privat.nama_orang(t.pembuat) pembuat, case when t.selesai is not null then privat.nama_orang(t.penyelesai) end penyelesai
      from privat.tugas t where t.rawat_id = p_rawat and (t.selesai is null or t.selesai > now() - interval '24 hours')) x), '[]'::jsonb),
    'tanggapan', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select distinct on (g.kode) g.kode, g.catatan, g.waktu, privat.nama_orang(g.pelaku) pelaku from privat.tanggapan g where g.rawat_id = p_rawat order by g.kode, g.id desc) x), '[]'::jsonb));
end $$;

create function public.catat_ronde(p_rawat uuid, p_jenis text, p_isi text, p_untuk text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rawat privat.rawat; v_isi text := trim(coalesce(p_isi, '')); v_untuk text := trim(coalesce(p_untuk, ''));
begin
  select * into v_rawat from privat.rawat where id = p_rawat;
  if not privat.boleh_tulis(v_rawat.unit_id, 'ronde', p_rawat) then return null; end if;
  if p_jenis = 'catatan' then
    if length(v_isi) not between 1 and 600 then raise exception 'Catatan wajib diisi, paling banyak 600 huruf'; end if;
    insert into privat.catatan_ronde (rawat_id, isi, pelaku) values (p_rawat, v_isi, auth.uid());
  elsif p_jenis = 'tugas' then
    if length(v_isi) not between 1 and 160 then raise exception 'Tugas wajib diisi, paling banyak 160 huruf'; end if;
    if length(v_untuk) not between 1 and 60 then raise exception 'Isi siapa yang mengerjakan'; end if;
    insert into privat.tugas (rawat_id, isi, untuk, pembuat) values (p_rawat, v_isi, v_untuk, auth.uid());
  elsif p_jenis = 'tanggapan' then
    if length(v_isi) not between 1 and 200 then raise exception 'Tulis tanggapan, paling banyak 200 huruf'; end if;
    if not exists (select 1 from jsonb_array_elements(privat.ambang_kini() -> 'butir') b where b ->> 'kode' = v_untuk) then raise exception 'Peringatan tidak dikenal'; end if;
    insert into privat.tanggapan (rawat_id, kode, catatan, pelaku) values (p_rawat, v_untuk, v_isi, auth.uid());
  else raise exception 'Jenis catatan tidak dikenal';
  end if;
  perform privat.catat('ubah', 'ronde', p_rawat::text, jsonb_build_object('keterangan', initcap(p_jenis) || ' ditambahkan'));
  perform privat.tandai_berubah(v_rawat.unit_id);
  return jsonb_build_object('tersimpan', true);
end $$;

create function public.selesai_tugas(p_tugas bigint, p_selesai boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_tugas privat.tugas; v_unit uuid;
begin
  select * into v_tugas from privat.tugas where id = p_tugas for update;
  select unit_id into v_unit from privat.rawat where id = v_tugas.rawat_id;
  if not privat.boleh_tulis(v_unit, 'ronde', v_tugas.rawat_id) then return null; end if;
  update privat.tugas set selesai = case when p_selesai then now() end, penyelesai = case when p_selesai then auth.uid() end where id = p_tugas;
  perform privat.catat('ubah', 'ronde', v_tugas.rawat_id::text, jsonb_build_object('keterangan', case when p_selesai then 'Tugas selesai' else 'Tugas dibuka lagi' end));
  perform privat.tandai_berubah(v_unit);
  return jsonb_build_object('tersimpan', true);
end $$;

create function public.daftar_ambang() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(privat.peran_saya(), 'admin') in ('admin', 'mutu', 'layar') then raise exception 'Akses ditolak' using errcode = '42501'; end if;
  return jsonb_build_object('boleh_ubah', privat.peran_saya() = 'intensivis', 'kini', privat.ambang_kini(),
    'riwayat', (select jsonb_agg(jsonb_build_object('versi', a.versi, 'disahkan', a.disahkan, 'pengesah', a.pengesah, 'dasar', a.dasar, 'waktu', a.waktu,
      'pembuat', case when a.pembuat is null then 'Sistem' else privat.nama_orang(a.pembuat) end) order by a.versi desc) from privat.ambang a));
end $$;

-- Hanya intensivis. Setiap penyimpanan membuat versi baru beserta nama pengesah dan dasarnya.
create function public.sahkan_ambang(p_versi int, p_butir jsonb, p_pengesah text, p_dasar text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_kini privat.ambang; v_baru jsonb; b jsonb; x jsonb; n numeric[]; v_isi numeric[]; i int;
begin
  if privat.peran_saya() is distinct from 'intensivis' then
    if privat.peran_saya() is null then raise exception 'Akses ditolak' using errcode = '42501'; end if;
    perform privat.catat('ditolak', 'ambang', null);
    return null;
  end if;
  lock table privat.ambang in share row exclusive mode;
  select * into v_kini from privat.ambang order by versi desc limit 1;
  if p_versi is distinct from v_kini.versi then raise exception 'Ambang baru saja diubah dari komputer lain. Muat ulang halaman.'; end if;
  if trim(coalesce(p_pengesah, '')) = '' or trim(coalesce(p_dasar, '')) = '' then raise exception 'Nama pengesah dan dasar pengesahan wajib diisi'; end if;
  v_baru := '[]'::jsonb;
  for b in select * from jsonb_array_elements(v_kini.butir) loop
    x := p_butir -> (b ->> 'kode');
    if x is null then raise exception 'Ambang % tidak lengkap', b ->> 'label'; end if;
    n := array[(x ->> 'tb')::numeric, (x ->> 'pb')::numeric, (x ->> 'pa')::numeric, (x ->> 'ta')::numeric];
    v_isi := array_remove(n, null);
    if v_isi = '{}' then raise exception 'Isi paling sedikit satu batas untuk %', b ->> 'label'; end if;
    for i in 2 .. cardinality(v_isi) loop
      if v_isi[i] <= v_isi[i - 1] then raise exception 'Urutan batas % salah. Dari kiri ke kanan angkanya harus makin besar.', b ->> 'label'; end if;
    end loop;
    v_baru := v_baru || jsonb_build_array(b || jsonb_build_object('tb', n[1], 'pb', n[2], 'pa', n[3], 'ta', n[4]));
  end loop;
  insert into privat.ambang (versi, butir, disahkan, pengesah, dasar, pembuat) values (v_kini.versi + 1, v_baru, true, trim(p_pengesah), trim(p_dasar), auth.uid());
  perform privat.catat('ubah', 'ambang', null, jsonb_build_object('keterangan', format('Ambang versi %s disahkan', v_kini.versi + 1)));
  perform privat.tandai_berubah(id) from privat.unit;
  return jsonb_build_object('versi', v_kini.versi + 1);
end $$;

-- Hasil lab fiktif. Jalankan dari SQL Editor: select privat.isi_contoh_lab();
create function privat.isi_contoh_lab() returns text
language plpgsql set search_path = '' as $$
declare r record; t int; n int := 0; v_ph numeric; v_co2 numeric; f numeric;
begin
  if not (select mode_uji from privat.pengaturan) then raise exception 'Contoh hanya boleh diisi selama mode uji'; end if;
  for r in select w.id, w.unit_id, w.masuk, substr(p.no_rm, 8)::int u from privat.rawat w join privat.pasien p on p.id = w.pasien_id
    where w.keluar is null and p.no_rm ~ '^UJI-000[1-8]$' and not exists (select 1 from privat.hasil_lab h where h.rawat_id = w.id)
  loop
    foreach t in array array[28, 4] loop
      continue when now() - make_interval(hours => t) < r.masuk - interval '23 hours';
      f := case when t = 4 then 1 else 0 end; -- 1 = hasil terbaru
      v_ph := case r.u when 1 then 7.34 - 0.05 * f when 3 then 7.31 + 0.02 * f when 4 then 7.18 + 0.12 * f else 7.40 + 0.01 * f end;
      v_co2 := case r.u when 1 then 33 when 3 then 48 when 4 then 24 + 6 * f else 39 end;
      insert into privat.hasil_lab (rawat_id, waktu, nilai) values (r.id, date_trunc('minute', now() - make_interval(hours => t)), jsonb_build_object(
        'l_ph', v_ph, 'l_pco2', v_co2, 'l_hco3', round(0.0307 * v_co2 * power(10::numeric, v_ph - 6.1), 1),
        'l_pao2', case r.u when 1 then 88 - 6 * f when 3 then 72 + 4 * f else 98 end, 'l_fio2', case r.u when 1 then 50 + 10 * f when 3 then 80 else 32 end,
        'l_laktat', case r.u when 1 then 2.8 + 1.3 * f when 4 then 3.1 - 0.9 * f else 1.2 end,
        'l_hb', 10.5 + r.u * 0.3 - 0.4 * f, 'l_leukosit', case when r.u in (1, 3) then 18.4 + 1.2 * f else 9.6 end, 'l_trombosit', case r.u when 1 then 142 - 48 * f else 230 + r.u * 5 end,
        'l_na', 136 + r.u % 4, 'l_k', case r.u when 4 then 4.4 - 1.3 * f when 6 then 5.4 + 0.3 * f else 4.2 end,
        'l_kreatinin', case r.u when 1 then 1.1 + 0.5 * f when 6 then 3.2 + 0.4 * f else 0.9 end, 'l_ureum', case r.u when 6 then 124 else 38 end,
        'l_gds', case r.u when 4 then 412 - 220 * f else 132 + r.u * 3 end));
    end loop;
    n := n + 1;
    perform privat.tandai_berubah(r.unit_id);
  end loop;
  return 'Hasil lab fiktif diisi untuk ' || n || ' pasien';
end $$;

revoke all on all functions in schema privat from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['lab_pasien(uuid)', 'simpan_lab(uuid, timestamptz, jsonb, jsonb, text, boolean)', 'ronde_pasien(uuid)',
    'catat_ronde(uuid, text, text, text)', 'selesai_tugas(bigint, boolean)', 'daftar_ambang()', 'sahkan_ambang(int, jsonb, text, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

notify pgrst, 'reload schema';
