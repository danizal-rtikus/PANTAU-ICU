import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { Ambang } from '../../shared/ambang';
import { potret, susunPerubahan, type Potret } from '../../shared/klinis';
import { arahCairan, hitungBalans, JAM_MS, type LembarObservasi } from '../../shared/observasi';
import { detailPasien } from '../../shared/pasien';
import type { DataRonde } from '../../shared/ronde';
import { ambil, GalatPermintaan, pesanGalat, simpan } from '../api';
import { useLab, useObservasi, useRonde } from '../dataPasien';
import { teksAngka, teksPukul, teksTanda, teksWaktu } from '../format';
import { teksNilai } from '../isian';
import { DialogTulis, NilaiBertanda, PanelPeringatan, TabPasien } from '../klinisUi';
import type { PantauUnit } from '../pantauUnit';
import { useSesi } from '../sesi';

export function HalamanRonde({ pantau }: { pantau: PantauUnit }) {
  const { id } = useParams();
  return <Isi key={id} id={id!} pantau={pantau} />;
}

// [kode, label, satuan]. Kode "l_" dan "pf" berasal dari lab.
const SISTEM: [string, [string, string, string][]][] = [
  ['Sirkulasi', [['map', 'MAP', ''], ['sistol', 'Sistol', ''], ['hr', 'HR', ''], ['irama', 'Irama', ''], ['cvp', 'CVP', '']]],
  ['Respirasi', [['alat_o2', '', ''], ['v_mode', 'Mode', ''], ['fio2', 'FiO₂', '%'], ['v_peep', 'PEEP', ''], ['rr', 'RR', ''], ['spo2', 'SpO₂', '%'], ['pf', 'P/F', ''], ['l_ph', 'pH', ''], ['l_pco2', 'PCO₂', '']]],
  ['Kesadaran', [['gcs_e', 'E', ''], ['gcs_m', 'M', ''], ['gcs_v', 'V', ''], ['rass', 'RASS', ''], ['nyeri', 'Nyeri', '']]],
  ['Ginjal dan cairan', [['l_kreatinin', 'Kreatinin', ''], ['l_ureum', 'Ureum', ''], ['l_na', 'Na', ''], ['l_k', 'K', '']]],
  ['Infeksi', [['suhu', 'Suhu', '°C'], ['l_leukosit', 'Leukosit', ''], ['l_laktat', 'Laktat', ''], ['l_pct', 'PCT', '']]],
  ['Darah dan metabolik', [['l_hb', 'Hb', ''], ['l_trombosit', 'Trombosit', ''], ['l_inr', 'INR', ''], ['l_gds', 'GDS', '']]],
];

function Isi({ id, pantau }: { id: string; pantau: PantauUnit }) {
  const { saya } = useSesi();
  const o = useObservasi(id), l = useLab(id), r = useRonde(id);
  const p = useQuery({ queryKey: ['rawat', id], queryFn: ({ signal }) => ambil(`/api/rawat/${encodeURIComponent(id)}`, detailPasien, signal), networkMode: 'always' });
  const galat = [o, l, r, p].find((x) => x.isError)?.error;
  const ditolak = galat instanceof GalatPermintaan && galat.status === 403;
  if (ditolak || !o.data || !l.data || !r.data || !p.data)
    return galat ? (
      <section className="kartu"><h1>Ringkasan tidak dapat dibuka</h1><p role="alert">{pesanGalat(galat)}</p><button type="button" onClick={() => [o, l, r, p].forEach((x) => void x.refetch())}>Coba lagi</button></section>
    ) : (
      <section className="kartu penuh" aria-busy="true" aria-label="Memuat"><div className="kerangka"><i /><i /><i /></div></section>
    );
  const d = o.data, x = p.data, a = d.ambang;
  const t = Math.min(Date.now(), d.keluar ? Date.parse(d.keluar) : Infinity);
  const kini = potret(d.jam, l.data.hasil, t), kemarin = potret(d.jam, l.data.hasil, t - 24 * JAM_MS);
  const ubah = susunPerubahan(a, kini, kemarin);
  const dirawat = pantau.data?.bed.flatMap((b) => (b.pasien?.rawat_id ? [{ kode: b.kode, id: b.pasien.rawat_id }] : [])) ?? [];
  const i = dirawat.findIndex((b) => b.id === id), lanjut = i >= 0 ? dirawat[i + 1] : undefined, balik = i > 0 ? dirawat[i - 1] : undefined;
  return (
    <div className="tumpuk ronde">
      <TabPasien id={id} />
      <div className="judul berjajar rapat-bawah">
        <div>
          <h1>{x.keluar ? '' : `Bed ${d.bed}, `}{x.nama}</h1>
          <p>{x.no_rm}, {x.umur} tahun, {x.jenis_kelamin === 'L' ? 'laki-laki' : 'perempuan'}. {x.diagnosis}. Hari rawat ke-{x.hari_ke}. DPJP {x.dpjp}.</p>
          <p>BB {x.bb === null ? 'belum diisi' : `${teksAngka(x.bb)} kg`}, TB {x.tb === null ? 'belum diisi' : `${teksAngka(x.tb)} cm`}. <b>Alergi: {x.alergi ?? 'belum diisi'}.</b> Data per {teksWaktu(new Date(t).toISOString())}.</p>
        </div>
        <div className="aksi tanpa-cetak">
          <button type="button" className="sekunder netral" onClick={() => window.print()}>Cetak satu halaman</button>
          {balik && <Link className="tombol netral" to={`/ringkasan-ronde/${balik.id}`}>Sebelumnya, bed {balik.kode}</Link>}
          {lanjut && <Link className="tombol" to={`/ringkasan-ronde/${lanjut.id}`}>Berikutnya, bed {lanjut.kode}</Link>}
        </div>
      </div>
      <PanelPeringatan id={id} cetak />
      <section className="kartu penuh">
        <h2>Yang berubah sejak 24 jam lalu</h2>
        {!ubah.length ? <p>Tidak ada nilai di luar batas yang berubah, atau data pembandingnya belum ada.</p> : (
          <ul className="ubah">{ubah.map((u) => <li key={u.label} className={u.tingkat ? `t-${u.tingkat}` : ''}>{u.label} {u.ke > u.dari ? 'naik' : 'turun'} dari {teksAngka(u.dari)} ke {teksAngka(u.ke)} {u.satuan}{!u.tingkat && ', kini dalam batas'}</li>)}</ul>
        )}
      </section>
      <div className="kolom kolom-ronde">
        <section className="kartu penuh"><TabelSistem d={d} a={a} kini={kini} kemarin={kemarin} t={t} /></section>
        <Tim id={id} r={r.data} />
      </div>
      <p className="hanya-cetak">Dicetak {teksWaktu(new Date().toISOString())} oleh {saya?.nama || saya?.email}. Prototipe, data fiktif. Alarm utama tetap dari monitor dan ventilator.</p>
    </div>
  );
}

function TabelSistem({ d, a, kini, kemarin, t }: { d: LembarObservasi; a: Ambang; kini: Potret; kemarin: Potret; t: number }) {
  const arah = arahCairan(d.parameter, d.jalur), awal = Date.parse(d.awal);
  const hariIni = hitungBalans(d.jam, arah, awal, 24), hariLalu = hitungBalans(d.jam, arah, awal - 24 * JAM_MS, 24);
  const obat = (q: Potret) => d.jalur.filter((j) => j.jenis === 'obat_kontinu').flatMap((j) => { const v = q(`c:${j.id}`); return v ? [`${j.nama} ${teksNilai(v.nilai)} mL/jam`] : []; });
  const sel = (q: Potret, isi: [string, string, string][], acuan: number) => {
    const ada = isi.flatMap(([k, label, satuan]) => { const v = q(k); return v ? [{ k, label, satuan, v }] : []; });
    return ada.map(({ k, label, satuan, v }, i) => (
      <span key={k} className="butir">{label} <NilaiBertanda a={a} kode={k} v={v.nilai} />{satuan}
        {/* Waktu ditulis bila nilainya lebih lama dari jam terakhir. */}
        {!k.startsWith('l_') && k !== 'pf' && acuan - v.waktu >= 2 * JAM_MS && <span className="satuan"> ({teksPukul(v.waktu)})</span>}{i < ada.length - 1 && ', '}
      </span>
    ));
  };
  const cairan = (b: typeof hariIni, akhir: string) => (b.terisi ? `Balans ${teksTanda(b.balans)} mL ${akhir}, ${b.terisi} jam terisi` : 'Balans belum ada');
  const waktuLab = (q: Potret) => { const w = ['l_ph', 'l_hb', 'l_kreatinin', 'l_laktat'].flatMap((k) => q(k)?.waktu ?? []); return w.length ? `Lab terbaru ${teksWaktu(new Date(Math.max(...w)).toISOString())}` : 'Belum ada lab dalam 24 jam'; };
  const kosong = <span className="bantuan">Belum ada data</span>;
  return (
    <table className="sistem">
      <thead><tr><th scope="col">Sistem</th><th scope="col">Sekarang<span className="bantuan">{waktuLab(kini)}</span></th><th scope="col">24 jam lalu<span className="bantuan">{waktuLab(kemarin)}</span></th></tr></thead>
      <tbody>
        {SISTEM.map(([nama, isi]) => {
          const tambahan = (q: Potret, b: typeof hariIni, akhir: string) => (nama === 'Sirkulasi' ? obat(q).join(', ') : nama === 'Ginjal dan cairan' ? cairan(b, akhir) : '');
          return (
            <tr key={nama}><th scope="row">{nama}</th>{([[kini, hariIni, `sejak ${teksPukul(awal)}`, t], [kemarin, hariLalu, 'hari sebelumnya', t - 24 * JAM_MS]] as const).map(([q, b, akhir, w]) => {
              const s = sel(q, isi, w), x = tambahan(q, b, akhir);
              return <td key={akhir}>{s.length ? <div>{s}</div> : !x && kosong}{x && <div>{x}</div>}</td>;
            })}</tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Tim({ id, r }: { id: string; r: DataRonde }) {
  const klien = useQueryClient();
  const [tulis, setTulis] = useState<'catatan' | 'tugas' | null>(null);
  const m = useMutation({
    networkMode: 'always',
    mutationFn: (v: { id: number; selesai: boolean }) => simpan(`/api/tugas/${v.id}`, 'PUT', { selesai: v.selesai }),
    onSettled: () => klien.invalidateQueries({ queryKey: ['ronde'] }),
  });
  return (
    <div className="tumpuk">
      <section className="kartu penuh">
        <h2>Rencana dan tugas</h2>
        {!r.tugas.length && <p className="bantuan">Belum ada tugas.</p>}
        <div className="daftar-tugas">{r.tugas.map((t, i) => (
          <label key={t.id} className={`centang tugas ${i >= 8 ? 'tanpa-cetak' : ''}`}>
            <input type="checkbox" checked={!!t.selesai} disabled={!r.boleh_ubah || m.isPending} onChange={(e) => m.mutate({ id: t.id, selesai: e.target.checked })} />
            <span>{t.isi}<span className="bantuan">{t.untuk}{t.selesai && `. Selesai ${teksWaktu(t.selesai)}, ${t.penyelesai}`}</span></span>
          </label>
        ))}</div>
        {r.tugas.length > 8 && <p className="hanya-cetak">{r.tugas.length - 8} tugas lain ada di aplikasi.</p>}
        {m.isError && <p role="alert" className="galat">{pesanGalat(m.error)}</p>}
        {r.boleh_ubah && <button type="button" className="sekunder netral tanpa-cetak" onClick={() => setTulis('tugas')}>Tambah tugas</button>}
      </section>
      <section className="kartu penuh">
        <h2>Catatan ronde</h2>
        {!r.catatan.length ? <p className="bantuan">Belum ada catatan.</p> : <ul className="riwayat">{r.catatan.map((c, i) => <li key={c.id} className={i > 0 ? 'tanpa-cetak' : ''}><span className="paragraf">{c.isi}</span><span className="bantuan">{c.pelaku}, {teksWaktu(c.waktu)}</span></li>)}</ul>}
        {r.boleh_ubah && <button type="button" className="sekunder netral tanpa-cetak" onClick={() => setTulis('catatan')}>Tulis catatan</button>}
      </section>
      {tulis === 'tugas' && <DialogTulis id={id} jenis="tugas" judul="Tambah tugas" label="Tugas" maks={160} tutup={() => setTulis(null)} />}
      {tulis === 'catatan' && <DialogTulis id={id} jenis="catatan" judul="Catatan ronde" label="Keputusan ronde" maks={600} tutup={() => setTulis(null)} />}
    </div>
  );
}
