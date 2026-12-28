import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { daftarAmbang, sahkanAmbang, type ButirAmbang } from '../../shared/ambang';
import { ambil, pesanGalat, simpan } from '../api';
import { teksAngka, teksWaktu } from '../format';

const BATAS = [['tb', 'Tindakan bila ≤'], ['pb', 'Perhatian bila <'], ['pa', 'Perhatian bila >'], ['ta', 'Tindakan bila ≥']] as const;

export function HalamanAmbang() {
  const q = useQuery({ queryKey: ['ambang'], queryFn: ({ signal }) => ambil('/api/ambang', daftarAmbang, signal) });
  const [ubah, setUbah] = useState(false);
  const d = q.data;
  return (
    <section className="kartu penuh" aria-busy={q.isFetching}>
      <h1>Ambang peringatan</h1>
      {q.isPending ? <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
        : !d ? <><p role="alert" className="galat">{pesanGalat(q.error)}</p><button type="button" onClick={() => void q.refetch()}>Coba lagi</button></>
        : (
          <>
            <p>{d.kini.disahkan ? `Versi ${d.kini.versi}, disahkan ${d.kini.pengesah} pada ${teksWaktu(d.kini.waktu)}.` : 'Angka ini masih usulan dan belum disahkan. Intensivis perlu memeriksa dan mengesahkannya sebelum dipakai untuk pasien asli.'}</p>
            {ubah ? <Form key={d.kini.versi} versi={d.kini.versi} butir={d.kini.butir} tutup={() => setUbah(false)} /> : (
              <>
                <div className="gulir">
                  <table className="angka ambang">
                    <thead><tr><th scope="col">Parameter</th>{BATAS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}<th scope="col" className="kiri">Dasar usulan</th></tr></thead>
                    <tbody>{d.kini.butir.map((b) => <tr key={b.kode}><th scope="row">{b.label} <span className="satuan">{b.satuan}</span></th>{BATAS.map(([k]) => <td key={k}>{b[k] === null ? '–' : teksAngka(b[k])}</td>)}<td className="kiri bantuan">{b.dasar}</td></tr>)}</tbody>
                  </table>
                </div>
                {d.boleh_ubah ? <button type="button" onClick={() => setUbah(true)}>Periksa dan sahkan</button> : <p className="catatan">Hanya intensivis yang dapat mengesahkan ambang.</p>}
                <h2 className="jarak">Riwayat versi</h2>
                <ul className="riwayat">{d.riwayat.map((r) => <li key={r.versi}><b>Versi {r.versi}{r.disahkan ? `, disahkan ${r.pengesah}` : ', usulan'}</b><span>{r.dasar}</span><span className="bantuan">{r.pembuat}, {teksWaktu(r.waktu)}</span></li>)}</ul>
              </>
            )}
          </>
        )}
    </section>
  );
}

function Form({ versi, butir, tutup }: { versi: number; butir: ButirAmbang[]; tutup: () => void }) {
  const klien = useQueryClient();
  const [galat, setGalat] = useState('');
  const m = useMutation({
    networkMode: 'always',
    mutationFn: (v: unknown) => simpan('/api/ambang', 'POST', v),
    onSuccess: async () => { await klien.invalidateQueries(); tutup(); },
    onError: (e) => setGalat(pesanGalat(e)),
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (m.isPending) return;
    const f = new FormData(e.currentTarget), isi: Record<string, Record<string, number | null>> = {};
    for (const b of butir) {
      const baris: Record<string, number | null> = {};
      for (const [k] of BATAS) {
        const t = String(f.get(`${b.kode}.${k}`) ?? '').trim();
        if (t && !/^\d+([.,]\d+)?$/.test(t)) return setGalat(`Batas ${b.label} harus berupa angka.`);
        baris[k] = t ? Number(t.replace(',', '.')) : null;
      }
      const urut = Object.values(baris).filter((x): x is number => x !== null);
      if (urut.some((x, i) => i > 0 && x <= urut[i - 1]!)) return setGalat(`Urutan batas ${b.label} salah. Dari kiri ke kanan angkanya harus makin besar.`);
      isi[b.kode] = baris;
    }
    const v = sahkanAmbang.safeParse({ versi, butir: isi, pengesah: f.get('pengesah'), dasar: f.get('dasar') });
    if (!v.success) return setGalat(v.error.issues[0]?.message ?? 'Isian tidak valid.');
    setGalat('');
    m.mutate(v.data);
  }
  return (
    <form onSubmit={kirim} noValidate>
      <div className="gulir">
        <table className="angka ambang">
          <thead><tr><th scope="col">Parameter</th>{BATAS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
          <tbody>{butir.map((b) => <tr key={b.kode}><th scope="row">{b.label} <span className="satuan">{b.satuan}</span></th>{BATAS.map(([k, l]) => <td key={k}><input name={`${b.kode}.${k}`} defaultValue={b[k] === null ? '' : String(b[k]).replace('.', ',')} inputMode="decimal" autoComplete="off" maxLength={8} aria-label={`${b.label}, ${l.toLowerCase()}`} /></td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="dua">
        <label>Disahkan oleh<input name="pengesah" autoComplete="off" maxLength={120} placeholder="Nama dan gelar" /></label>
        <label>Dasar pengesahan<input name="dasar" autoComplete="off" maxLength={300} placeholder="Misalnya nomor SK atau pedoman" /></label>
      </div>
      <p className="bantuan">Menyimpan membuat versi baru dan langsung berlaku di semua layar. Versi lama tetap tersimpan.</p>
      {galat && <p role="alert" className="galat">{galat}</p>}
      <div className="aksi"><button disabled={m.isPending}>{m.isPending ? 'Menyimpan' : `Sahkan versi ${versi + 1}`}</button><button type="button" className="sekunder netral" onClick={tutup} disabled={m.isPending}>Batal</button></div>
    </form>
  );
}
