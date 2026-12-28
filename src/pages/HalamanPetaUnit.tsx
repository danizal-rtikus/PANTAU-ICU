import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import { CARA_KELUAR, daftarKeluar, STATUS_BED, type Bed } from '../../shared/pasien';
import { ambil, pesanGalat } from '../api';
import { DialogStatusBed, DialogTerima } from '../DialogPasien';
import { teksPukul, teksWaktu } from '../format';
import type { PantauUnit } from '../pantauUnit';
import { useSesi } from '../sesi';

export function HalamanPetaUnit({ pantau }: { pantau: PantauUnit }) {
  const { id } = useParams();
  const { saya } = useSesi();
  const [terima, setTerima] = useState<Bed | null>(null);
  const [status, setStatus] = useState<Bed | null>(null);
  const daftar = saya?.unit ?? [];
  const { data, galat } = pantau;

  if (!id && daftar[0]) return <Navigate to={`/peta-unit/${daftar[0].id}`} replace />;
  const isi = data?.bed.filter((b) => b.pasien).length ?? 0;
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
            <h1>{data.nama}</h1>
            <p className="bantuan">{isi} dari {data.bed.length} bed terisi, {siap} siap dipakai</p>
          </div>
          <ul className="peta">
            {data.bed.map((b) => <KartuBed key={b.id} b={b} bolehUbah={data.boleh_ubah} terima={() => setTerima(b)} status={() => setStatus(b)} />)}
          </ul>
          {saya?.peran !== 'layar' && <PasienKeluar key={id} unit={id} />}
        </>
      )}
      {terima && <DialogTerima bed={terima} tutup={() => setTerima(null)} />}
      {status && <DialogStatusBed bed={status} tutup={() => setStatus(null)} />}
    </>
  );
}

export function KartuBed({ b, bolehUbah, terima, status }: { b: Bed; bolehUbah: boolean; terima: () => void; status: () => void }) {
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
  const sapaan = p.jenis_kelamin === 'L' ? 'Tn. ' : p.jenis_kelamin === 'P' ? 'Ny. ' : '';
  return (
    <li className="bed">
      <div className="bed-atas"><h2>Bed {b.kode}</h2><span className="pil">Hari ke-{p.hari_ke}</span></div>
      {p.rawat_id ? <Link className="bed-nama" to={`/pasien/${p.rawat_id}`}>{sapaan}{p.inisial}, {p.umur} th</Link> : <span className="bed-nama">{p.inisial}</span>}
      {p.diagnosis && <p className="bantuan">{p.diagnosis}</p>}
      <VitalBed v={p.vital ?? null} />
      {p.rawat_id && (
        <div className="bed-kaki">
          <span>{p.no_rm}</span>
          <span className={p.alergi ? 'tegas' : 'bantuan'}>{p.alergi ? `Alergi: ${p.alergi}` : 'Alergi belum diisi'}</span>
        </div>
      )}
    </li>
  );
}

// Observasi dijadwalkan per jam. Lebih dari 2 jam tanpa data baru ditandai supaya angka lama tidak dikira angka sekarang.
export const BATAS_USANG_MS = 2 * 3_600_000;
function VitalBed({ v }: { v: NonNullable<Bed['pasien']>['vital'] | null }) {
  if (!v) return <p className="bantuan">Belum ada observasi</p>;
  const usang = Date.now() - Date.parse(v.jam) > BATAS_USANG_MS;
  return (
    <>
      <dl className={`vital ${usang ? 'usang' : ''}`}>
        {([['MAP', v.map], ['HR', v.hr], ['SpO₂', v.spo2], ['RR', v.rr]] as const).map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n ?? '–'}</dd></div>)}
      </dl>
      <p className={usang ? 'tanda-usang' : 'bantuan'}>{usang ? 'Data usang, terakhir' : 'Pukul'} {usang ? teksWaktu(v.jam) : teksPukul(v.jam)}</p>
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
