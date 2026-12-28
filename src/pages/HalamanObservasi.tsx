import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  arahCairan, hasilSimpan, hitungBalans, hitungMap, JAM_MS, JENIS_CAIRAN, lembarObservasi, tambahCairan,
  type Jalur, type LembarObservasi, type Nilai, type Parameter,
} from '../../shared/observasi';
import { ambil, GalatPermintaan, pesanGalat, simpan } from '../api';
import { Dialog } from '../Dialog';
import { geserHari, teksAngka, teksPukul, teksTanda, teksTanggal, teksWaktu } from '../format';
import { GrafikHemodinamik } from '../GrafikHemodinamik';
import type { PantauUnit } from '../pantauUnit';

export function PilihPasien({ pantau }: { pantau: PantauUnit }) {
  const isi = pantau.data?.bed.filter((b) => b.pasien?.rawat_id) ?? [];
  return (
    <section className="kartu" aria-busy={pantau.memuat}>
      <h1>Observasi</h1>
      {pantau.galat ? <p role="alert">{pesanGalat(pantau.galat)}</p>
        : !pantau.data ? <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
        : !isi.length ? <p>Belum ada pasien dirawat. Terima pasien dari peta unit.</p>
        : (
          <>
            <p className="bantuan">Pilih pasien yang akan diisi.</p>
            <ul className="riwayat">{isi.map((b) => <li key={b.id}><Link to={`/observasi/${b.pasien!.rawat_id}`}>Bed {b.kode}, {b.pasien!.nama}</Link><span className="bantuan">{b.pasien!.vital ? `Observasi terakhir ${teksWaktu(b.pasien!.vital.jam)}` : 'Belum ada observasi'}</span></li>)}</ul>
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
  const q = useQuery({
    queryKey: ['observasi', id, hari],
    queryFn: ({ signal }) => ambil(`/api/rawat/${encodeURIComponent(id)}/observasi${hari ? `?hari=${hari}` : ''}`, lembarObservasi, signal),
    networkMode: 'always',
    // Selama hari lain dimuat, lembar lama tetap terlihat.
    placeholderData: (lama) => lama,
    // Jam baru muncul sendiri tanpa memuat ulang halaman.
    refetchInterval: 60_000,
  });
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
      <div className="judul berjajar rapat-bawah">
        <div>
          <Link to={`/pasien/${d.rawat_id}`}>Data pasien</Link>
          <h1>Bed {d.bed}, {d.nama}</h1>
          <p className="bantuan">{d.no_rm}, {d.umur} tahun. {d.diagnosis}{d.keluar && '. Sudah keluar'}</p>
        </div>
        <div className="aksi" role="group" aria-label="Hari pencatatan">
          <button type="button" className="sekunder netral" onClick={() => pilihHari(-1)} disabled={masuk >= awal}>Hari sebelumnya</button>
          <span className="hari">{teksTanggal(d.hari)}<span className="bantuan">mulai pukul {teksPukul(awal)}</span></span>
          <button type="button" className="sekunder netral" onClick={() => pilihHari(1)} disabled={!hariBerikut}>Hari berikutnya</button>
        </div>
      </div>
      <GrafikHemodinamik baris={d.jam} akhir={terbuka.at(-1) ?? awal} />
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

type Kolom = Omit<Parameter, 'wajar_min' | 'wajar_maks'> & { jalur?: Jalur };
const kolomJalur = (j: Jalur): Kolom => ({
  kode: `c:${j.id}`, grup: j.jenis === 'lain_keluar' ? 'keluar' : 'masuk', label: j.nama, satuan: 'mL', tipe: 'angka', min: 0, maks: 5000, desimal: 1, pilihan: null, jalur: j,
});
export const teksNilai = (v: unknown) => (typeof v === 'number' ? teksAngka(v) : v === null || v === undefined ? '' : String(v).replace(/^-/, '−'));

export function bacaIsian(k: Pick<Kolom, 'tipe' | 'min' | 'maks' | 'desimal'>, teks: string): { nilai: number | string | null } | { galat: string } {
  const t = teks.trim();
  if (t === '') return { nilai: null };
  if (k.tipe !== 'angka') return { nilai: t };
  if (!/^[-−]?\d+([.,]\d+)?$/.test(t)) return { galat: 'Isi dengan angka' };
  const n = Number(t.replace(',', '.').replace('−', '-'));
  if (n < k.min! || n > k.maks!) return { galat: `Isi antara ${teksAngka(k.min!)} dan ${teksAngka(k.maks!)}` };
  if ((t.split(/[.,]/)[1]?.length ?? 0) > k.desimal) return { galat: k.desimal ? `Paling banyak ${k.desimal} angka di belakang koma` : 'Isi tanpa koma' };
  return { nilai: n };
}

type Draf = Record<string, { teks: string; sebelum: number | string | null }>;

function FormJam({ d, jam, terbuka, pilih }: { d: LembarObservasi; jam: number; terbuka: number[]; pilih: (t: number) => void }) {
  const klien = useQueryClient();
  // Isian yang belum disimpan bertahan saat pindah jam atau halaman, dan terhapus saat keluar akun.
  const kunci = ['draf', d.rawat_id, jam];
  const draf = useQuery<Draf>({ queryKey: kunci, queryFn: skipToken, initialData: {}, staleTime: Infinity, gcTime: Infinity }).data ?? {};
  const [galat, setGalat] = useState('');
  const [alasan, setAlasan] = useState('');
  const [yakin, setYakin] = useState<string[] | null>(null);
  const [tersimpan, setTersimpan] = useState('');
  const [cairan, setCairan] = useState<'tambah' | Jalur | null>(null);

  const baris = d.jam.find((b) => Date.parse(b.jam) === jam);
  const lama: Nilai = baris?.nilai ?? {};
  const sebelumnya = d.jam.filter((b) => Date.parse(b.jam) < jam);
  const kolom: Kolom[] = [...d.jalur.filter((j) => !j.henti || Date.parse(j.henti) >= jam || `c:${j.id}` in lama).map(kolomJalur), ...d.parameter];
  const baca = (k: Kolom) => { const x = draf[k.kode]; return x ? bacaIsian(k, x.teks) : { nilai: lama[k.kode] ?? null }; };
  const berubah = kolom.filter((k) => { const r = baca(k); return !!draf[k.kode] && ('galat' in r || r.nilai !== draf[k.kode]!.sebelum); });
  const koreksi = berubah.some((k) => draf[k.kode]!.sebelum !== null);

  function ubah(k: Kolom, teks: string) {
    setTersimpan('');
    setGalat('');
    // Kunci jam ini, supaya form tidak berpindah sendiri ketika jam berganti saat perawat mengetik.
    pilih(jam);
    klien.setQueryData<Draf>(kunci, (x = {}) => ({ ...x, [k.kode]: { teks, sebelum: x[k.kode] ? x[k.kode]!.sebelum : (lama[k.kode] ?? null) } }));
  }
  const m = useMutation({
    networkMode: 'always',
    mutationFn: async (pasti: boolean) => {
      const nilai: Record<string, number | string | null> = {}, sebelum: Record<string, number | string | null> = {};
      for (const k of berubah) {
        const r = baca(k);
        if ('nilai' in r) { nilai[k.kode] = r.nilai; sebelum[k.kode] = draf[k.kode]!.sebelum; }
      }
      return hasilSimpan.parse(await simpan(`/api/rawat/${d.rawat_id}/observasi`, 'PUT', { jam: new Date(jam).toISOString(), nilai, sebelum, alasan: alasan.trim() || null, yakin: pasti }));
    },
    onSuccess: async (h) => {
      if (!h.tersimpan) return setYakin(h.perlu_yakin);
      setYakin(null);
      await Promise.all([klien.invalidateQueries({ queryKey: ['observasi'] }), klien.invalidateQueries({ queryKey: ['unit'] })]);
      klien.setQueryData<Draf>(kunci, {});
      setAlasan('');
      setTersimpan(`Tersimpan pukul ${teksPukul(Date.now())}`);
    },
    onError: async (e) => {
      setYakin(null);
      setGalat(pesanGalat(e));
      await klien.invalidateQueries({ queryKey: ['observasi'] });
      // Bila komputer lain lebih dulu menyimpan, nilai barunya kini tampil di bawah kolom. Simpan berikutnya dihitung sebagai koreksi.
      const terbaru = klien.getQueriesData<LembarObservasi>({ queryKey: ['observasi', d.rawat_id] }).flatMap(([, x]) => x?.jam ?? []).filter((b) => Date.parse(b.jam) === jam).sort((a, b) => a.diubah.localeCompare(b.diubah)).at(-1)?.nilai;
      if (terbaru) klien.setQueryData<Draf>(kunci, (x = {}) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { ...v, sebelum: terbaru[k] ?? null }])));
    },
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (m.isPending) return;
    const salah = berubah.find((k) => 'galat' in baca(k));
    if (salah) {
      setGalat(`Periksa ${salah.label}.`);
      const el = e.currentTarget.elements.namedItem(salah.kode);
      if (el instanceof HTMLElement) { el.closest('details')?.setAttribute('open', ''); el.focus(); }
      return;
    }
    if (!berubah.length) return setGalat('Belum ada nilai yang diisi.');
    if (koreksi && !alasan.trim()) return setGalat('Tulis alasan koreksi, karena ada nilai yang sudah tersimpan.');
    setGalat('');
    m.mutate(false);
  }

  const angkaDari = (kode: string) => { const k = kolom.find((x) => x.kode === kode)!, r = baca(k); return 'nilai' in r ? r.nilai : null; };
  const [s, di] = [angkaDari('sistol'), angkaDari('diastol')];
  const map = hitungMap(s, di);
  const teksMap = map !== null ? `${map} mmHg` : typeof s === 'number' && typeof di === 'number' ? 'Sistol harus lebih besar dari diastol' : 'Isi sistol dan diastol';
  const kunciForm = !d.boleh_ubah || m.isPending;

  const input = (k: Kolom) => {
    const x = draf[k.kode], teks = x ? x.teks : teksNilai(lama[k.kode]), r = baca(k), salah = 'galat' in r ? r.galat : '';
    const akhir = [...sebelumnya].reverse().find((b) => b.nilai[k.kode] !== undefined);
    const bantu = salah || (x && lama[k.kode] !== undefined ? `Tersimpan: ${teksNilai(lama[k.kode])}` : akhir ? `${teksPukul(akhir.jam)}: ${teksNilai(akhir.nilai[k.kode])}` : ' ');
    const sifat = { name: k.kode, disabled: kunciForm, 'aria-invalid': !!salah, 'aria-describedby': `b-${k.kode}`, className: k.kode in lama ? 'terisi' : '' };
    return (
      <div key={k.kode} className="isian">
        <label>
          <span>{k.label} <span className="satuan">{k.satuan}</span></span>
          {k.tipe === 'pilihan'
            ? <select {...sifat} value={x ? x.teks : String(lama[k.kode] ?? '')} onChange={(e) => ubah(k, e.target.value)}><option value="">Kosong</option>{k.pilihan!.map((p) => <option key={p} value={p}>{teksNilai(p)}</option>)}</select>
            : <input {...sifat} value={teks} onChange={(e) => ubah(k, e.target.value)} inputMode={k.tipe === 'angka' ? (k.min! < 0 ? 'text' : 'decimal') : 'text'} maxLength={k.tipe === 'angka' ? 8 : 40} autoComplete="off" />}
        </label>
        <span id={`b-${k.kode}`} className={salah ? 'galat kecil' : 'bantuan'}>{bantu}</span>
        {k.jalur && !k.jalur.henti && d.boleh_ubah && <button type="button" className="tautan" onClick={() => setCairan(k.jalur!)} aria-label={`Hentikan ${k.label}`}>Hentikan</button>}
      </div>
    );
  };

  return (
    <section className="kartu penuh" aria-labelledby="judul-jam">
      <div className="berjajar">
        <h2 id="judul-jam">Observasi pukul {teksPukul(jam)}</h2>
        <label className="pilih-jam"><span>Jam</span><select value={jam} onChange={(e) => pilih(Number(e.target.value))}>{[...terbuka].reverse().map((t) => <option key={t} value={t}>{teksPukul(t)}</option>)}</select></label>
      </div>
      <p className="bantuan">{baris ? `Terakhir disimpan ${baris.pencatat}, ${teksWaktu(baris.diubah)}` : 'Belum ada isian pada jam ini.'}</p>
      <form onSubmit={kirim} noValidate className="form-jam">
        {GRUP.map(([g, judul]) => {
          const isi = kolom.filter((k) => k.grup === g);
          const badan = (
            <>
              <div className="petak">{isi.map(input)}</div>
              {g === 'vital' && <p className="hasil"><span>MAP dihitung otomatis</span><b>{teksMap}</b></p>}
            </>
          );
          return UTAMA.has(g)
            ? <fieldset key={g}><legend>{judul}</legend>{badan}{g === 'masuk' && d.boleh_ubah && !d.keluar && <button type="button" className="sekunder netral" onClick={() => setCairan('tambah')}>Tambah infus, obat, atau cairan lain</button>}</fieldset>
            : <details key={g} open={isi.some((k) => k.kode in lama) || undefined}><summary>{judul}</summary>{badan}</details>;
        })}
        {koreksi && <label>Alasan koreksi<input value={alasan} onChange={(e) => setAlasan(e.target.value)} autoComplete="off" maxLength={300} disabled={m.isPending} /></label>}
        {galat && <p role="alert" className="galat">{galat}</p>}
        {d.boleh_ubah && (
          <div className="aksi">
            <button disabled={m.isPending}>{m.isPending ? 'Menyimpan' : 'Simpan observasi'}</button>
            {!!berubah.length && <button type="button" className="sekunder netral" disabled={m.isPending} onClick={() => { klien.setQueryData<Draf>(kunci, {}); setGalat(''); setAlasan(''); }}>Buang isian</button>}
            <span role="status" className="status-form">{berubah.length ? `${berubah.length} kolom belum disimpan` : tersimpan}</span>
          </div>
        )}
      </form>
      {yakin && (
        <Dialog judul="Pastikan nilai ini benar" tutup={() => setYakin(null)}>
          <p>Nilai berikut jarang ditemui. Cocokkan lagi dengan monitor sebelum menyimpan.</p>
          <ul>{yakin.map((x) => <li key={x}><b>{x}</b></li>)}</ul>
          <div className="aksi">
            <button type="button" onClick={() => m.mutate(true)} disabled={m.isPending}>Nilai benar, simpan</button>
            <button type="button" className="sekunder" onClick={() => setYakin(null)} disabled={m.isPending} data-fokus>Perbaiki</button>
          </div>
        </Dialog>
      )}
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
  const nilai = (k: string, t: number) => { const n = perJam.get(t); return !n ? undefined : k === 'map' ? (hitungMap(n.sistol, n.diastol) ?? undefined) : n[k]; };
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
                  {g.isi.map((k) => <tr key={k.kode}><th scope="row">{k.label} <span className="satuan">{k.satuan}</span></th>{semua.map((t) => <td key={t} className={t === jam ? 'aktif' : ''}>{teksNilai(nilai(k.kode, t))}</td>)}</tr>)}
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
