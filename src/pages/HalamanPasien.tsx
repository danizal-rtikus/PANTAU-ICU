import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CARA_KELUAR, detailPasien } from '../../shared/pasien';
import { ambil, GalatPermintaan, pesanGalat } from '../api';
import { DialogKeluar, DialogKoreksi, DialogPindah } from '../DialogPasien';
import { KOLOM_PASIEN, nilaiKolom, teksTanggal, teksWaktu } from '../format';
import { MENU } from '../../shared/peran';
import { useSesi } from '../sesi';
import type { PantauUnit } from '../pantauUnit';

export function HalamanPasien({ pantau }: { pantau: PantauUnit }) {
  const { id } = useParams();
  const peran = useSesi().saya?.peran;
  const bolehObservasi = MENU.some((m) => m.ke === '/observasi' && peran && m.peran.includes(peran));
  const [dialog, setDialog] = useState<'pindah' | 'keluar' | 'koreksi' | null>(null);
  const q = useQuery({
    queryKey: ['rawat', id],
    queryFn: ({ signal }) => ambil(`/api/rawat/${encodeURIComponent(id!)}`, detailPasien, signal),
    networkMode: 'always',
  });
  const ditolak = q.error instanceof GalatPermintaan && q.error.status === 403;
  const d = ditolak ? undefined : q.data;
  if (!d)
    return q.isError ? (
      <section className="kartu"><h1>Data pasien tidak dapat dibuka</h1><p role="alert">{pesanGalat(q.error)}</p><p className="catatan"><Link to="/peta-unit">Kembali ke peta unit</Link></p></section>
    ) : (
      <section className="kartu penuh" aria-busy="true" aria-label="Memuat"><div className="kerangka"><i /><i /><i /></div></section>
    );

  const kode = d.bed[0]?.kode ?? '';
  const p = { rawat_id: d.rawat_id, nama: d.nama, no_rm: d.no_rm, kode };
  const tutup = () => setDialog(null);
  const baris: [string, string][] = [
    ['Nomor RM', d.no_rm],
    ['Tanggal lahir', `${teksTanggal(d.tanggal_lahir)}, ${d.umur} tahun`],
    ['Jenis kelamin', nilaiKolom('jenis_kelamin', d.jenis_kelamin)],
    ['Diagnosis', d.diagnosis],
    ['DPJP', d.dpjp],
    ['Alergi', d.alergi ?? 'Belum diisi'],
    ['Berat badan', d.bb === null ? 'Belum diisi' : `${nilaiKolom('bb', d.bb)} kg`],
    ['Tinggi badan', d.tb === null ? 'Belum diisi' : `${nilaiKolom('tb', d.tb)} cm`],
    ['Masuk ICU', teksWaktu(d.masuk)],
    ...(d.keluar ? [['Keluar', `${teksWaktu(d.keluar)}, ${CARA_KELUAR[d.cara_keluar!]}`] as [string, string]] : []),
    ...(d.catatan_keluar ? [['Catatan keluar', d.catatan_keluar] as [string, string]] : []),
  ];
  return (
    <>
      <div className="judul berjajar">
        <div>
          <Link to={`/peta-unit/${d.unit_id}`}>Kembali ke peta unit</Link>
          <h1>{d.keluar ? '' : `Bed ${kode}, `}{d.nama}</h1>
          <p className="bantuan">{d.keluar ? `Sudah keluar, dirawat ${d.hari_ke} hari` : `Hari rawat ke-${d.hari_ke}`}</p>
        </div>
        {(d.boleh_ubah || bolehObservasi) && (
          <div className="aksi">
            {bolehObservasi && <Link className="tombol" to={`/observasi/${d.rawat_id}`}>Observasi</Link>}
            {d.boleh_ubah && <>
            {!d.keluar && <button type="button" className="sekunder netral" onClick={() => setDialog('pindah')} disabled={pantau.data?.id !== d.unit_id}>Pindah bed</button>}
            <button type="button" className="sekunder netral" onClick={() => setDialog('koreksi')}>Koreksi data</button>
            {!d.keluar && <button type="button" className="sekunder netral" onClick={() => setDialog('keluar')}>Keluarkan pasien</button>}
            </>}
          </div>
        )}
      </div>
      <div className="kolom">
        <section className="kartu"><h2>Data pasien</h2><dl>{baris.map(([k, v]) => <div key={k} className="baris"><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
        <div className="tumpuk">
          <section className="kartu">
            <h2>Riwayat bed</h2>
            <ul className="riwayat">{d.bed.map((b) => <li key={b.mulai + b.kode}><b>Bed {b.kode}</b><span className="bantuan">{teksWaktu(b.mulai)} sampai {b.selesai ? teksWaktu(b.selesai) : 'sekarang'}</span></li>)}</ul>
          </section>
          <section className="kartu">
            <h2>Riwayat koreksi</h2>
            {!d.koreksi.length ? <p className="bantuan">Belum ada koreksi.</p> : (
              <ul className="riwayat">
                {d.koreksi.map((k) => (
                  <li key={k.waktu}>
                    <b>{k.alasan}</b><span className="bantuan">{k.pelaku}, {teksWaktu(k.waktu)}</span>
                    {Object.keys(k.sesudah).map((n) => <span key={n}>{KOLOM_PASIEN[n] ?? n}: {nilaiKolom(n, k.sebelum[n])} menjadi {nilaiKolom(n, k.sesudah[n])}</span>)}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
      {dialog === 'pindah' && pantau.data && <DialogPindah p={p} bed={pantau.data.bed} tutup={tutup} />}
      {dialog === 'keluar' && <DialogKeluar p={p} tutup={tutup} />}
      {dialog === 'koreksi' && <DialogKoreksi d={d} tutup={tutup} />}
    </>
  );
}
