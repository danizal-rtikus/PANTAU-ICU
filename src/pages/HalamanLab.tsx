import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import type { LembarLab, LembarObservasi, Nilai, Parameter } from '../../shared/observasi';
import { JAM_MS } from '../../shared/observasi';
import { GalatPermintaan, pesanGalat } from '../api';
import { useLab, useObservasi } from '../dataPasien';
import { keIsian, teksPukul, teksWaktu } from '../format';
import { DialogYakin, InputNilai, KakiIsian, teksNilai, useIsian, type Kolom } from '../isian';
import { NilaiBertanda, StatusAmbang, TabPasien } from '../klinisUi';

const GRUP: [Parameter['grup'], string][] = [
  ['lab_agd', 'Analisis gas darah'], ['lab_darah', 'Darah lengkap'], ['lab_kimia', 'Kimia darah'], ['lab_koagulasi', 'Koagulasi'], ['lab_lain', 'Penanda lain'],
];

export function HalamanLab() {
  const { id } = useParams();
  return <Isi key={id} id={id!} />;
}

function Isi({ id }: { id: string }) {
  const q = useLab(id), o = useObservasi(id);
  const [sampel, setSampel] = useState('baru');
  const ditolak = q.error instanceof GalatPermintaan && q.error.status === 403;
  const d = ditolak ? undefined : q.data, p = ditolak ? undefined : o.data;
  if (!d || !p)
    return q.isError || o.isError ? (
      <section className="kartu"><h1>Hasil lab tidak dapat dibuka</h1><p role="alert">{pesanGalat(q.error ?? o.error)}</p><button type="button" onClick={() => { void q.refetch(); void o.refetch(); }}>Coba lagi</button></section>
    ) : (
      <section className="kartu penuh" aria-busy="true" aria-label="Memuat"><div className="kerangka"><i /><i /><i /></div></section>
    );
  const pilih = d.hasil.some((h) => h.waktu === sampel) ? sampel : 'baru';
  return (
    <div className="tumpuk" aria-busy={q.isFetching}>
      <TabPasien id={id} />
      <div className="judul rapat-bawah"><h1>Bed {p.bed}, {p.nama}</h1><p className="bantuan">{p.no_rm}, {p.umur} tahun. {p.diagnosis}{p.keluar && '. Sudah keluar'}</p></div>
      <TabelLab d={d} />
      {d.boleh_ubah && <FormLab key={pilih} id={id} d={d} o={p} sampel={pilih} pilih={setSampel} />}
      {!!d.koreksi.length && (
        <section className="kartu penuh">
          <h2>Koreksi hasil lab</h2>
          <ul className="riwayat">
            {d.koreksi.map((k) => (
              <li key={k.id}>
                <b>Sampel {teksWaktu(k.sampel)}: {k.alasan}</b><span className="bantuan">{k.pelaku}, {teksWaktu(k.waktu)}</span>
                {Object.keys(k.sesudah).map((n) => <span key={n}>{d.parameter.find((x) => x.kode === n)?.label ?? n}: {teksNilai(k.sebelum[n]) || 'kosong'} menjadi {teksNilai(k.sesudah[n]) || 'kosong'}</span>)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TabelLab({ d }: { d: LembarLab }) {
  const kolom = d.hasil.slice(0, 8);
  const pf = { kode: 'pf', grup: 'lab_agd' as const, label: 'Rasio P/F', satuan: '' };
  const semua = d.parameter.flatMap((p) => (p.kode === 'l_fio2' ? [p, pf] : [p]));
  return (
    <section className="kartu penuh">
      <div className="berjajar"><h2>Hasil lab</h2><span className="bantuan"><StatusAmbang a={d.ambang} /></span></div>
      {!kolom.length ? <p>Belum ada hasil lab untuk pasien ini.</p> : (
        <div className="gulir" tabIndex={0} role="region" aria-label="Hasil lab, dapat digeser">
          <table className="lembar lab">
            <thead><tr><th scope="col">Terbaru di kiri</th>{kolom.map((h) => <th key={h.waktu} scope="col">{teksWaktu(h.waktu)}{h.periksa && <span className="periksa">Perlu diperiksa: {h.periksa}</span>}</th>)}</tr></thead>
            {GRUP.map(([g, judul]) => {
              const isi = semua.filter((p) => p.grup === g && kolom.some((h) => h.nilai[p.kode] !== undefined));
              return !!isi.length && (
                <tbody key={g}>
                  <tr><th scope="rowgroup" className="grup">{judul}</th><td colSpan={kolom.length} /></tr>
                  {isi.map((p) => <tr key={p.kode}><th scope="row">{p.label} <span className="satuan">{p.satuan}</span></th>{kolom.map((h) => <td key={h.waktu}><NilaiBertanda a={d.ambang} kode={p.kode} v={h.nilai[p.kode]} /></td>)}</tr>)}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      <p className="bantuan">Rasio P/F dihitung dari PaO₂ dan FiO₂ pada sampel yang sama.{d.hasil.length > 8 && ' Menampilkan 8 sampel terakhir.'}</p>
    </section>
  );
}

function FormLab({ id, d, o, sampel, pilih }: { id: string; d: LembarLab; o: LembarObservasi; sampel: string; pilih: (s: string) => void }) {
  const klien = useQueryClient();
  const [isianWaktu, setWaktu] = useState('');
  const ms = sampel !== 'baru' ? Date.parse(sampel) : /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(isianWaktu) ? Date.parse(`${isianWaktu.slice(0, 16)}:00+07:00`) : null;
  const hasil = ms === null ? undefined : d.hasil.find((h) => Date.parse(h.waktu) === ms);
  const lama: Nilai = hasil?.nilai ?? {};
  const kolom: Kolom[] = d.parameter;
  const f = useIsian({
    kunci: ['draf', id, 'lab', sampel], kolom, lama, jalur: `/api/rawat/${id}/lab`, segarkan: ['lab', 'unit'],
    bungkus: (k) => ({ ...k, waktu: new Date(ms!).toISOString() }),
    periksaDulu: () => (ms === null ? 'Isi waktu pengambilan sampel.' : ms > Date.now() ? 'Waktu sampel tidak boleh di masa depan.' : ''),
    terbaru: () => klien.getQueryData<LembarLab>(['lab', id])?.hasil.find((h) => Date.parse(h.waktu) === ms)?.nilai,
    setelah: () => { if (sampel === 'baru') setWaktu(''); },
  });
  // FiO₂ dari observasi jam yang sama hanya ditampilkan sebagai petunjuk, tidak diisikan otomatis.
  const fio2 = ms === null ? undefined : o.jam.find((b) => Date.parse(b.jam) === Math.floor(ms / JAM_MS) * JAM_MS)?.nilai.fio2;
  const lebihLama = d.hasil.filter((h) => ms === null || Date.parse(h.waktu) < ms);
  const bantu = (k: Kolom) => {
    if (k.kode === 'l_fio2' && fio2 !== undefined) return `Observasi ${teksPukul(Math.floor(ms! / JAM_MS) * JAM_MS)}: ${teksNilai(fio2)}`;
    const x = lebihLama.find((h) => h.nilai[k.kode] !== undefined);
    return x ? `Sebelumnya ${teksNilai(x.nilai[k.kode])}` : '';
  };
  return (
    <section className="kartu penuh">
      <div className="berjajar">
        <h2>{sampel === 'baru' ? 'Isi hasil baru' : `Koreksi sampel ${teksWaktu(sampel)}`}</h2>
        <label className="pilih-jam"><span>Sampel</span><select value={sampel} onChange={(e) => pilih(e.target.value)}><option value="baru">Sampel baru</option>{d.hasil.map((h) => <option key={h.waktu} value={h.waktu}>{teksWaktu(h.waktu)}</option>)}</select></label>
      </div>
      {hasil && <p className="bantuan">Terakhir disimpan {hasil.pencatat}, {teksWaktu(hasil.diubah)}</p>}
      <form onSubmit={f.kirim} noValidate className="form-jam">
        {sampel === 'baru' && (
          <div className="waktu-sampel">
            <label>Waktu pengambilan sampel (WIB)<input type="datetime-local" value={isianWaktu} max={keIsian(new Date())} onChange={(e) => { setWaktu(e.target.value); f.setGalat(''); }} disabled={f.sibuk} /></label>
            <button type="button" className="sekunder netral" onClick={() => setWaktu(keIsian(new Date()))} disabled={f.sibuk}>Sekarang</button>
          </div>
        )}
        {GRUP.map(([g, judul]) => {
          const petak = <div className="petak">{kolom.filter((k) => k.grup === g).map((k) => <InputNilai key={k.kode} k={k} f={f} mati={false} bantu={bantu(k)} />)}</div>;
          return g === 'lab_koagulasi' || g === 'lab_lain'
            ? <details key={g} open={kolom.some((k) => k.grup === g && k.kode in lama) || undefined}><summary>{judul}</summary>{petak}</details>
            : <fieldset key={g}><legend>{judul}</legend>{petak}</fieldset>;
        })}
        <KakiIsian f={f} tombol="Simpan hasil lab" />
      </form>
      <DialogYakin f={f} sumber="lembar hasil lab" />
    </section>
  );
}
