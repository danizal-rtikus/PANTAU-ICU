import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import { CARA_KELUAR, daftarKeluar, STATUS_BED, type Bed } from '../../shared/pasien';
import type { Ambang } from '../../shared/ambang';
import { statusBed, type StatusBed } from '../../shared/klinis';
import { ambil, pesanGalat } from '../api';
import { DialogStatusBed, DialogTerima } from '../DialogPasien';
import { teksPukul, teksWaktu } from '../format';
import { teksNilai } from '../isian';
import { NilaiBertanda, StatusAmbang, teksTandaBatas } from '../klinisUi';
import type { PantauUnit } from '../pantauUnit';
import { useSesi } from '../sesi';

export function HalamanPetaUnit({ pantau }: { pantau: PantauUnit }) {
  const { id } = useParams();
  const { saya } = useSesi();
  const [terima, setTerima] = useState<Bed | null>(null);
  const [saring, setSaring] = useState<'semua' | 'tindakan' | 'perhatian' | 'usang'>('semua');
  const [status, setStatus] = useState<Bed | null>(null);
  const daftar = saya?.unit ?? [];
  const { data, galat } = pantau;

  if (!id && daftar[0]) return <Navigate to={`/peta-unit/${daftar[0].id}`} replace />;
  const isi = data?.bed.filter((b) => b.pasien).length ?? 0;
  const tingkat = data?.bed.map((b) => (b.pasien ? statusBed(b.pasien, data.ambang, Date.now()).tingkat : null)) ?? [];
  const gawat = tingkat.filter((x) => x === 'tindakan').length;
  const siap = data?.bed.filter((b) => !b.pasien && b.status === 'siap').length ?? 0;
  return (
    <>
      {daftar.length > 1 && (
        <nav className="pilihan" aria-label="Pilih unit">
          {daftar.map((u) => <NavLink key={u.id} to={`/peta-unit/${u.id}`}>{u.nama}</NavLink>)}
        </nav>
      )}
      {!id ? (
        <section className="kartu"><h1>Belum ada unit</h1><p>Minta admin menambahkan unit tugas Anda.</p></section>
      ) : galat ? (
        <section className="kartu"><h1>Unit tidak dapat dibuka</h1><p role="alert">{pesanGalat(galat)}</p><button type="button" onClick={pantau.muatUlang}>Coba lagi</button></section>
      ) : !data ? (
        <div className="peta" aria-busy="true" aria-label="Memuat peta">{Array.from({ length: 10 }, (_, i) => <div key={i} className="bed"><div className="kerangka"><i /><i /><i /></div></div>)}</div>
      ) : (
        <>
          <div className="judul">
            <h1>{gawat ? `${gawat} pasien perlu tindakan` : data.nama}</h1>
            <p className="bantuan">{isi} dari {data.bed.length} bed terisi, {siap} siap dipakai. <StatusAmbang a={data.ambang} /></p>
          </div>
          {saya?.peran !== 'layar' && (
            <div className="saring" role="group" aria-label="Saring bed">
              {(['semua', 'tindakan', 'perhatian', 'usang'] as const).map((k) => (
                <button key={k} type="button" className={saring === k ? '' : 'sekunder netral'} aria-pressed={saring === k} onClick={() => setSaring(k)}>{k === 'semua' ? 'Semua bed' : `${TEKS_STATUS[k]} (${tingkat.filter((x) => x === k).length})`}</button>
              ))}
            </div>
          )}
          <ul className="peta">
            {data.bed.filter((_, i) => saring === 'semua' || tingkat[i] === saring).map((b) => <KartuBed key={b.id} b={b} ambang={data.ambang} bolehUbah={data.boleh_ubah} terima={() => setTerima(b)} status={() => setStatus(b)} />)}
          </ul>
          {saya?.peran !== 'layar' && <PasienKeluar key={id} unit={id} />}
        </>
      )}
      {terima && <DialogTerima bed={terima} tutup={() => setTerima(null)} />}
      {status && <DialogStatusBed bed={status} tutup={() => setStatus(null)} />}
    </>
  );
}

export function KartuBed({ b, ambang, bolehUbah, terima, status }: { b: Bed; ambang: Ambang; bolehUbah: boolean; terima: () => void; status: () => void }) {
  const p = b.pasien;
  if (!p)
    return (
      <li className="bed kosong">
        <h2>Bed {b.kode}</h2>
        <p className="bantuan">{b.status === 'siap' ? 'Kosong, siap dipakai' : STATUS_BED[b.status]}</p>
        {bolehUbah && (
          <div className="aksi">
            {b.status === 'siap' && <button type="button" className="sekunder" onClick={terima} aria-label={`Terima pasien di bed ${b.kode}`}>Terima pasien</button>}
            <button type="button" className="sekunder netral" onClick={status} aria-label={`Ubah status bed ${b.kode}`}>Ubah status</button>
          </div>
        )}
      </li>
    );
  const s = statusBed(p, ambang, Date.now());
  const sapaan = p.jenis_kelamin === 'L' ? 'Tn. ' : p.jenis_kelamin === 'P' ? 'Ny. ' : '';
  return (
    <li className={`bed ${s.tingkat === 'tindakan' ? 'gawat' : ''}`}>
      <div className="bed-atas"><h2>Bed {b.kode}</h2><span className={`pil s-${s.tingkat}`}>{TEKS_STATUS[s.tingkat]}</span></div>
      {p.rawat_id ? <Link className="bed-nama" to={`/pasien/${p.rawat_id}`}>{sapaan}{p.inisial}, {p.umur} th</Link> : <span className="bed-nama">{p.inisial}</span>}
      <p className="bantuan">Hari ke-{p.hari_ke}{p.diagnosis && `. ${p.diagnosis}`}</p>
      <VitalBed v={p.vital ?? null} a={ambang} s={s} />
      {p.rawat_id && (
        <div className="bed-kaki">
          <span>{p.no_rm}</span>
          <span className={p.alergi ? 'tegas' : 'bantuan'}>{p.alergi ? `Alergi: ${p.alergi}` : 'Alergi belum diisi'}</span>
        </div>
      )}
    </li>
  );
}

const TEKS_STATUS: Record<StatusBed['tingkat'], string> = { tindakan: 'Perlu tindakan', perhatian: 'Perhatian', usang: 'Data usang', dalam: 'Dalam batas', kosong: 'Belum ada data' };
function VitalBed({ v, a, s }: { v: NonNullable<Bed['pasien']>['vital'] | null; a: Ambang; s: StatusBed }) {
  const utama = s.tanda[0];
  return (
    <>
      {v && (
        <dl className={`vital ${s.usang ? 'usang' : ''}`}>
          {([['MAP', 'map', v.map], ['HR', 'hr', v.hr], ['SpO₂', 'spo2', v.spo2], ['RR', 'rr', v.rr]] as const).map(([l, k, n]) => <div key={k}><dt>{l}</dt><dd>{n === null ? '–' : <NilaiBertanda a={a} kode={k} v={n} />}</dd></div>)}
        </dl>
      )}
      <p className={s.usang ? 'tanda-usang' : 'bantuan'}>{!v ? 'Belum ada observasi' : s.usang ? `Data usang, terakhir ${teksWaktu(v.jam)}` : `Pukul ${teksPukul(v.jam)}`}</p>
      {utama && <p className="alasan">{utama.label} {teksNilai(utama.nilai)}, {teksTandaBatas(utama.tanda)}{s.tanda.length > 1 && `, dan ${s.tanda.length - 1} nilai lain`}</p>}
    </>
  );
}

function PasienKeluar({ unit }: { unit: string }) {
  const [buka, setBuka] = useState(false);
  const q = useQuery({
    queryKey: ['keluar', unit],
    queryFn: ({ signal }) => ambil(`/api/unit/${encodeURIComponent(unit)}/keluar`, daftarKeluar, signal),
    enabled: buka,
  });
  return (
    <section className="kartu penuh" aria-busy={q.isFetching}>
      <div className="bed-atas">
        <h2>Pasien keluar</h2>
        <button type="button" className="sekunder netral" aria-expanded={buka} onClick={() => setBuka(!buka)}>{buka ? 'Tutup' : 'Tampilkan'}</button>
      </div>
      {buka && (q.isPending ? (
        <div className="kerangka" aria-hidden="true"><i /><i /></div>
      ) : q.isError ? (
        <p role="alert" className="galat">{pesanGalat(q.error)}</p>
      ) : !q.data.length ? (
        <p className="bantuan">Belum ada pasien keluar dari unit ini.</p>
      ) : (
        <div className="gulir">
          <table>
            <thead><tr><th scope="col">Pasien</th><th scope="col">Diagnosis</th><th scope="col">Masuk</th><th scope="col">Keluar</th><th scope="col">Cara keluar</th></tr></thead>
            <tbody>
              {q.data.map((r) => (
                <tr key={r.rawat_id}>
                  <th scope="row"><Link to={`/pasien/${r.rawat_id}`}>{r.nama}</Link><span className="bantuan">{r.no_rm}</span></th>
                  <td>{r.diagnosis}</td><td className="rapat">{teksWaktu(r.masuk)}</td><td className="rapat">{teksWaktu(r.keluar)}</td><td>{CARA_KELUAR[r.cara_keluar]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {q.data.length === 50 && <p className="bantuan">Menampilkan 50 pasien terakhir.</p>}
        </div>
      ))}
    </section>
  );
}
