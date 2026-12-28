import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  arahCairan, hitungBalans, hitungMap, JAM_MS, JENIS_CAIRAN, tambahCairan,
  type Jalur, type LembarObservasi, type Nilai, type Parameter,
} from '../../shared/observasi';
import { tandai } from '../../shared/ambang';
import { nilaiVital } from '../../shared/klinis';
import { GalatPermintaan, pesanGalat, simpan } from '../api';
import { useObservasi } from '../dataPasien';
import { Dialog } from '../Dialog';
import { geserHari, teksAngka, teksPukul, teksTanda, teksTanggal, teksWaktu } from '../format';
import { GrafikHemodinamik } from '../GrafikHemodinamik';
import { DialogYakin, InputNilai, KakiIsian, teksNilai, useIsian, type Kolom } from '../isian';
import { NilaiBertanda, PanelPeringatan, TabPasien, teksTandaBatas } from '../klinisUi';
import type { PantauUnit } from '../pantauUnit';

export function PilihPasien({ pantau, ke = '/observasi', judul = 'Observasi' }: { pantau: PantauUnit; ke?: string; judul?: string }) {
  const isi = pantau.data?.bed.filter((b) => b.pasien?.rawat_id) ?? [];
  return (
    <section className="kartu" aria-busy={pantau.memuat}>
      <h1>{judul}</h1>
      {pantau.galat ? <p role="alert">{pesanGalat(pantau.galat)}</p>
        : !pantau.data ? <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
        : !isi.length ? <p>Belum ada pasien dirawat. Terima pasien dari peta unit.</p>
        : (
          <>
            <p className="bantuan">Pilih pasien.</p>
            <ul className="riwayat">{isi.map((b) => <li key={b.id}><Link to={`${ke}/${b.pasien!.rawat_id}`}>Bed {b.kode}, {b.pasien!.nama}</Link><span className="bantuan">{b.pasien!.vital ? `Observasi terakhir ${teksWaktu(b.pasien!.vital.jam)}` : 'Belum ada observasi'}</span></li>)}</ul>
          </>
        )}
    </section>
  );
}

export function HalamanObservasi() {
  const { id } = useParams();
  return <Lembar key={id} id={id!} />;
}

function Lembar({ id }: { id: string }) {
  const [hari, setHari] = useState<string | null>(null);
  const [jamDipilih, setJam] = useState<number | null>(null);
  const q = useObservasi(id, hari);
  const ditolak = q.error instanceof GalatPermintaan && q.error.status === 403;
  const d = ditolak ? undefined : q.data;
  if (!d)
    return q.isError ? (
      <section className="kartu"><h1>Observasi tidak dapat dibuka</h1><p role="alert">{pesanGalat(q.error)}</p><button type="button" onClick={() => void q.refetch()}>Coba lagi</button></section>
    ) : (
      <section className="kartu penuh" aria-busy="true" aria-label="Memuat"><div className="kerangka"><i /><i /><i /></div></section>
    );

  const awal = Date.parse(d.awal);
  const batas = Math.min(Date.parse(d.sekarang), d.keluar ? Date.parse(d.keluar) : Infinity);
  const masuk = Math.floor(Date.parse(d.masuk) / JAM_MS) * JAM_MS;
  const semua = Array.from({ length: 24 }, (_, i) => awal + i * JAM_MS);
  const terbuka = semua.filter((t) => t >= masuk && t <= batas);
  const jam = jamDipilih !== null && terbuka.includes(jamDipilih) ? jamDipilih : (terbuka.at(-1) ?? null);
  const hariBerikut = awal + 24 * JAM_MS <= batas;
  const pilihHari = (n: number) => { setHari(geserHari(d.hari, n)); setJam(null); };
  return (
    <div className="tumpuk" aria-busy={q.isFetching}>
      <TabPasien id={d.rawat_id} />
      <div className="judul berjajar rapat-bawah">
        <div>
          <h1>Bed {d.bed}, {d.nama}</h1>
          <p className="bantuan">{d.no_rm}, {d.umur} tahun. {d.diagnosis}{d.keluar && '. Sudah keluar'}</p>
        </div>
        <div className="aksi" role="group" aria-label="Hari pencatatan">
          <button type="button" className="sekunder netral" onClick={() => pilihHari(-1)} disabled={masuk >= awal}>Hari sebelumnya</button>
          <span className="hari">{teksTanggal(d.hari)}<span className="bantuan">mulai pukul {teksPukul(awal)}</span></span>
          <button type="button" className="sekunder netral" onClick={() => pilihHari(1)} disabled={!hariBerikut}>Hari berikutnya</button>
        </div>
      </div>
      {!hari && <PanelPeringatan id={d.rawat_id} />}
      <GrafikHemodinamik baris={d.jam} akhir={terbuka.at(-1) ?? awal} ambang={d.ambang} />
      <div className="kolom">
        {jam === null ? <section className="kartu"><h2>Observasi</h2><p>Tidak ada jam yang dapat diisi pada hari ini.</p></section>
          : <FormJam key={jam} d={d} jam={jam} terbuka={terbuka} pilih={setJam} />}
        <KartuBalans d={d} awal={awal} batas={batas} />
      </div>
      <Tabel24 d={d} semua={semua} terbuka={terbuka} jam={jam} pilih={setJam} />
      <Koreksi d={d} />
    </div>
  );
}

const GRUP: [Parameter['grup'], string][] = [
  ['vital', 'Tanda vital'], ['kesadaran', 'Kesadaran'], ['napas', 'Dukungan napas'], ['ventilator', 'Ventilator'], ['neuro', 'Pupil dan motorik'],
  ['masuk', 'Cairan masuk'], ['keluar', 'Cairan keluar'],
];
// Kelompok yang selalu terbuka. Sisanya dibuka bila diperlukan supaya pengisian cepat.
const UTAMA = new Set<Parameter['grup']>(['vital', 'kesadaran', 'masuk', 'keluar']);

const kolomJalur = (j: Jalur): Kolom => ({
  kode: `c:${j.id}`, grup: j.jenis === 'lain_keluar' ? 'keluar' : 'masuk', label: j.nama, satuan: 'mL', tipe: 'angka', min: 0, maks: 5000, desimal: 1, pilihan: null, jalur: j,
});
function FormJam({ d, jam, terbuka, pilih }: { d: LembarObservasi; jam: number; terbuka: number[]; pilih: (t: number) => void }) {
  const klien = useQueryClient();
  const [cairan, setCairan] = useState<'tambah' | Jalur | null>(null);
  const baris = d.jam.find((b) => Date.parse(b.jam) === jam);
  const lama: Nilai = baris?.nilai ?? {};
  const sebelumnya = d.jam.filter((b) => Date.parse(b.jam) < jam);
  const kolom: Kolom[] = [...d.jalur.filter((j) => !j.henti || Date.parse(j.henti) >= jam || `c:${j.id}` in lama).map(kolomJalur), ...d.parameter];
  const f = useIsian({
    kunci: ['draf', d.rawat_id, jam], kolom, lama, jalur: `/api/rawat/${d.rawat_id}/observasi`, segarkan: ['observasi', 'unit'],
    bungkus: (k) => ({ ...k, jam: new Date(jam).toISOString() }),
    // Kunci jam ini, supaya form tidak berpindah sendiri ketika jam berganti saat perawat mengetik.
    saatUbah: () => pilih(jam),
    terbaru: () => klien.getQueriesData<LembarObservasi>({ queryKey: ['observasi', d.rawat_id] }).flatMap(([, x]) => x?.jam ?? []).filter((b) => Date.parse(b.jam) === jam).sort((a, b) => a.diubah.localeCompare(b.diubah)).at(-1)?.nilai,
  });

  const angkaDari = (kode: string) => { const r = f.baca(kolom.find((x) => x.kode === kode)!); return 'nilai' in r ? r.nilai : null; };
  const [s, di] = [angkaDari('sistol'), angkaDari('diastol')];
  const map = hitungMap(s, di), tandaMap = tandai(d.ambang, 'map', map);
  const teksMap = map !== null ? `${map} mmHg${tandaMap ? `, ${teksTandaBatas(tandaMap)}` : ''}` : typeof s === 'number' && typeof di === 'number' ? 'Sistol harus lebih besar dari diastol' : 'Isi sistol dan diastol';

  const input = (k: Kolom) => {
    const akhir = [...sebelumnya].reverse().find((b) => b.nilai[k.kode] !== undefined);
    return (
      <InputNilai key={k.kode} k={k} f={f} mati={!d.boleh_ubah} bantu={akhir ? `${teksPukul(akhir.jam)}: ${teksNilai(akhir.nilai[k.kode])}` : ''}>
        {k.jalur && !k.jalur.henti && d.boleh_ubah && <button type="button" className="tautan" onClick={() => setCairan(k.jalur!)} aria-label={`Hentikan ${k.label}`}>Hentikan</button>}
      </InputNilai>
    );
  };

  return (
    <section className="kartu penuh" aria-labelledby="judul-jam">
      <div className="berjajar">
        <h2 id="judul-jam">Observasi pukul {teksPukul(jam)}</h2>
        <label className="pilih-jam"><span>Jam</span><select value={jam} onChange={(e) => pilih(Number(e.target.value))}>{[...terbuka].reverse().map((t) => <option key={t} value={t}>{teksPukul(t)}</option>)}</select></label>
      </div>
      <p className="bantuan">{baris ? `Terakhir disimpan ${baris.pencatat}, ${teksWaktu(baris.diubah)}` : 'Belum ada isian pada jam ini.'}</p>
      <form onSubmit={f.kirim} noValidate className="form-jam">
        {GRUP.map(([g, judul]) => {
          const isi = kolom.filter((k) => k.grup === g);
          const badan = (
            <>
              <div className="petak">{isi.map(input)}</div>
              {g === 'vital' && <p className="hasil"><span>MAP dihitung otomatis</span><b className={tandaMap ? `t-${tandaMap.tingkat}` : ''}>{teksMap}</b></p>}
            </>
          );
          return UTAMA.has(g)
            ? <fieldset key={g}><legend>{judul}</legend>{badan}{g === 'masuk' && d.boleh_ubah && !d.keluar && <button type="button" className="sekunder netral" onClick={() => setCairan('tambah')}>Tambah infus, obat, atau cairan lain</button>}</fieldset>
            : <details key={g} open={isi.some((k) => k.kode in lama) || undefined}><summary>{judul}</summary>{badan}</details>;
        })}
        {d.boleh_ubah && <KakiIsian f={f} tombol="Simpan observasi" />}
      </form>
      <DialogYakin f={f} sumber="monitor" />
      {cairan && <DialogCairan rawat={d.rawat_id} j={cairan === 'tambah' ? null : cairan} tutup={() => setCairan(null)} />}
    </section>
  );
}

function DialogCairan({ rawat, j, tutup }: { rawat: string; j: Jalur | null; tutup: () => void }) {
  const klien = useQueryClient();
  const [galat, setGalat] = useState('');
  const m = useMutation({
    networkMode: 'always',
    mutationFn: (v: unknown) => (j ? simpan(`/api/cairan/${j.id}/henti`, 'PUT', {}) : simpan(`/api/rawat/${rawat}/cairan`, 'POST', v)),
    onSuccess: async () => { await klien.invalidateQueries({ queryKey: ['observasi'] }); tutup(); },
    onError: (e) => setGalat(pesanGalat(e)),
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (j) return m.mutate(null);
    const f = new FormData(e.currentTarget);
    const v = tambahCairan.safeParse({ jenis: f.get('jenis'), nama: f.get('nama') });
    if (!v.success) return setGalat(v.error.issues[0]?.message ?? 'Isian tidak valid.');
    m.mutate(v.data);
  }
  return (
    <Dialog judul={j ? `Hentikan ${j.nama}` : 'Tambah cairan'} tutup={tutup}>
      <form onSubmit={kirim} noValidate>
        {j ? <p>{j.nama} tidak lagi muncul untuk jam berikutnya. Volume yang sudah tercatat tetap dihitung.</p> : (
          <>
            <label>Jenis<select name="jenis" defaultValue="infus">{Object.entries(JENIS_CAIRAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Nama<input name="nama" autoComplete="off" maxLength={60} placeholder="Misalnya RL atau Norepinefrin" /></label>
          </>
        )}
        {galat && <p role="alert" className="galat">{galat}</p>}
        <div className="aksi"><button disabled={m.isPending}>{m.isPending ? 'Menyimpan' : j ? 'Hentikan' : 'Tambah'}</button><button type="button" className="sekunder" onClick={tutup} disabled={m.isPending}>Batal</button></div>
      </form>
    </Dialog>
  );
}

function KartuBalans({ d, awal, batas }: { d: LembarObservasi; awal: number; batas: number }) {
  const arah = arahCairan(d.parameter, d.jalur);
  const hitung = (i: number, jam: number) => hitungBalans(d.jam, arah, awal + i * JAM_MS, jam);
  const total = hitung(0, 24);
  const baris = [0, 1, 2].flatMap((s) => [
    ...[0, 4].map((x) => ({ ...hitung(s * 8 + x, 4), nama: '', tebal: false })),
    { ...hitung(s * 8, 8), nama: `Shift ${s + 1}`, tebal: true },
  ]).filter((b) => b.mulai <= batas);
  return (
    <section className="kartu penuh">
      <h2>Balans cairan</h2>
      <p className="besar">{teksTanda(total.balans)} mL</p>
      <p className="bantuan">Masuk {teksAngka(total.masuk)} mL, keluar {teksAngka(total.keluar)} mL sejak pukul {teksPukul(awal)}. {total.terisi} dari 24 jam terisi.</p>
      <div className="gulir">
        <table className="angka">
          <thead><tr><th scope="col">Periode</th><th scope="col">Masuk</th><th scope="col">Keluar</th><th scope="col">Balans</th><th scope="col">Jam terisi</th></tr></thead>
          <tbody>
            {baris.map((b) => (
              <tr key={`${b.mulai}-${b.jam}`} className={b.tebal ? 'jumlah' : ''}>
                <th scope="row">{b.nama && `${b.nama}, `}{teksPukul(b.mulai)}–{teksPukul(b.mulai + b.jam * JAM_MS)}</th>
                <td>{teksAngka(b.masuk)}</td><td>{teksAngka(b.keluar)}</td><td>{teksTanda(b.balans)}</td><td>{b.terisi} dari {b.jam}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="bantuan">Hanya menjumlah volume yang tercatat, termasuk IWL yang diisi perawat.</p>
    </section>
  );
}

function Tabel24({ d, semua, terbuka, jam, pilih }: { d: LembarObservasi; semua: number[]; terbuka: number[]; jam: number | null; pilih: (t: number) => void }) {
  const gulir = useRef<HTMLDivElement>(null);
  const adaIsi = d.jam.length > 0;
  useEffect(() => {
    const el = gulir.current, th = el?.querySelector<HTMLElement>('thead .aktif');
    if (el && th) el.scrollLeft = th.offsetLeft + th.offsetWidth - el.clientWidth + 60;
  }, [jam, adaIsi]);
  const perJam = new Map(d.jam.map((b) => [Date.parse(b.jam), b.nilai]));
  const kolom: Kolom[] = [...d.parameter.slice(0, 2), { ...d.parameter[0]!, kode: 'map', label: 'MAP' }, ...d.parameter.slice(2), ...d.jalur.map(kolomJalur)];
  const nilai = (k: string, t: number) => { const n = perJam.get(t); return n ? (nilaiVital(n, k) ?? undefined) : undefined; };
  const grup = GRUP.map(([g, judul]) => ({ judul, isi: kolom.filter((k) => k.grup === g && semua.some((t) => nilai(k.kode, t) !== undefined)) })).filter((g) => g.isi.length);
  return (
    <section className="kartu penuh">
      <h2>Lembar 24 jam</h2>
      {!grup.length ? <p className="bantuan">Belum ada observasi pada hari ini.</p> : (
        <>
          <p className="bantuan">Tekan jam untuk membuka isiannya.</p>
          <div className="gulir" ref={gulir} tabIndex={0} role="region" aria-label="Lembar 24 jam, dapat digeser">
            <table className="lembar">
              <thead><tr><th scope="col">Parameter</th>{semua.map((t) => <th key={t} scope="col" className={t === jam ? 'aktif' : ''}>{terbuka.includes(t) ? <button type="button" className="tautan" onClick={() => { pilih(t); document.getElementById('judul-jam')?.scrollIntoView({ block: 'center' }); }} aria-label={`Buka jam ${teksPukul(t)}`}>{teksPukul(t).slice(0, 2)}</button> : teksPukul(t).slice(0, 2)}</th>)}</tr></thead>
              {grup.map((g) => (
                <tbody key={g.judul}>
                  <tr><th scope="rowgroup" className="grup">{g.judul}</th><td colSpan={24} /></tr>
                  {g.isi.map((k) => <tr key={k.kode}><th scope="row">{k.label} <span className="satuan">{k.satuan}</span></th>{semua.map((t) => <td key={t} className={t === jam ? 'aktif' : ''}><NilaiBertanda a={d.ambang} kode={k.kode} v={nilai(k.kode, t)} /></td>)}</tr>)}
                </tbody>
              ))}
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function Koreksi({ d }: { d: LembarObservasi }) {
  if (!d.koreksi.length) return null;
  const nama = (k: string) => d.parameter.find((p) => p.kode === k)?.label ?? d.jalur.find((j) => `c:${j.id}` === k)?.nama ?? k;
  return (
    <section className="kartu penuh">
      <h2>Koreksi pada hari ini</h2>
      <ul className="riwayat">
        {d.koreksi.map((k) => (
          <li key={k.id}>
            <b>Pukul {teksPukul(k.jam)}: {k.alasan}</b><span className="bantuan">{k.pelaku}, {teksWaktu(k.waktu)}</span>
            {Object.keys(k.sesudah).map((n) => <span key={n}>{nama(n)}: {teksNilai(k.sebelum[n]) || 'kosong'} menjadi {teksNilai(k.sesudah[n]) || 'kosong'}</span>)}
          </li>
        ))}
      </ul>
    </section>
  );
}
