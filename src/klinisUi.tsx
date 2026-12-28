import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { NavLink } from 'react-router';
import { tandai, type Ambang, type Tanda } from '../shared/ambang';
import { susunPeringatan, type Peringatan } from '../shared/klinis';
import { MENU } from '../shared/peran';
import { pesanGalat, simpan } from './api';
import { useLab, useObservasi, useRonde } from './dataPasien';
import { Dialog } from './Dialog';
import { teksPukul, teksWaktuPendek } from './format';
import { teksNilai } from './isian';
import { useSesi } from './sesi';

export const teksTandaBatas = (t: Tanda) =>
  `batas ${t.arah === 'bawah' ? (t.tingkat === 'tindakan' ? '≤' : '<') : t.tingkat === 'tindakan' ? '≥' : '>'}${t.batas.toLocaleString('id-ID', { maximumFractionDigits: 3 })}`;

// Warna selalu disertai panah dan teks untuk pembaca layar.
export function NilaiBertanda({ a, kode, v }: { a: Ambang; kode: string; v: unknown }) {
  const t = tandai(a, kode, v);
  if (!t) return <>{teksNilai(v)}</>;
  return <span className={`nilai t-${t.tingkat}`} title={teksTandaBatas(t)}>{teksNilai(v)}<span aria-hidden="true">{t.arah === 'atas' ? '↑' : '↓'}</span><span className="sembunyi"> {teksTandaBatas(t)}</span></span>;
}

export const StatusAmbang = ({ a }: { a: Ambang }) => <span>{a.disahkan ? `Ambang versi ${a.versi}, disahkan ${a.pengesah}` : 'Ambang masih usulan, belum disahkan'}</span>;

export function TabPasien({ id }: { id: string }) {
  const peran = useSesi().saya?.peran;
  const boleh = (ke: string) => MENU.some((m) => m.ke === ke && !!peran && m.peran.includes(peran));
  return (
    <nav className="tab" aria-label="Halaman pasien">
      <NavLink to={`/pasien/${id}`}>Data pasien</NavLink>
      {boleh('/observasi') && <NavLink to={`/observasi/${id}`}>Observasi</NavLink>}
      {boleh('/ringkasan-ronde') && <NavLink to={`/lab/${id}`}>Laboratorium</NavLink>}
      {boleh('/ringkasan-ronde') && <NavLink to={`/ringkasan-ronde/${id}`}>Ringkasan ronde</NavLink>}
    </nav>
  );
}

const TEKS = { tindakan: 'Perlu tindakan', perhatian: 'Perhatian', data: 'Periksa data' };
export function teksPeringatan(p: Peringatan): string {
  if (p.kode === 'usang') return p.waktu ? `Data usang. Tanda vital terakhir ${teksWaktuPendek(p.waktu)}` : 'Belum ada tanda vital';
  if (p.kode === 'kurang') return `${p.label}: pukul ${p.rincian!.map((t) => teksPukul(t)).join(', ')}`;
  if (p.kode === 'agd') return `${p.label} pada sampel ${teksWaktuPendek(p.waktu!)}`;
  return `${p.label} ${teksNilai(p.nilai)}, ${teksTandaBatas(p.tanda!)}, sejak ${teksWaktuPendek(p.sejak!)}`;
}

export function PanelPeringatan({ id, cetak = false }: { id: string; cetak?: boolean }) {
  const o = useObservasi(id), l = useLab(id), r = useRonde(id);
  const [tanggapi, setTanggapi] = useState<Peringatan | null>(null);
  if (o.isError || l.isError) return <section className="kartu penuh"><h2>Peringatan</h2><p role="alert" className="galat">Peringatan belum dapat disusun. {pesanGalat(o.error ?? l.error)}</p></section>;
  if (!o.data || !l.data) return <section className="kartu penuh" aria-busy="true"><h2>Peringatan</h2><div className="kerangka"><i /></div></section>;
  const daftar = susunPeringatan(o.data, l.data.hasil, o.data.ambang, Date.now());
  return (
    <section className={`kartu penuh peringatan ${cetak ? 'cetak-ringkas' : ''}`} aria-labelledby="peringatan">
      <div className="berjajar"><h2 id="peringatan">Peringatan</h2><span className="bantuan"><StatusAmbang a={o.data.ambang} /></span></div>
      {!daftar.length ? <p>Tidak ada nilai di luar batas, dan tanda vital 8 jam terakhir lengkap.</p> : (
        <ul>
          {daftar.map((p, i) => {
            const t = r.data?.tanggapan.find((x) => x.kode === p.kode && p.sejak !== undefined && Date.parse(x.waktu) >= p.sejak);
            return (
              <li key={p.kode} className={cetak && i >= 12 ? 'tanpa-cetak' : ''}>
                <span className={`pil s-${p.tingkat}`}>{TEKS[p.tingkat]}</span>
                <span className="isi">{teksPeringatan(p)}{t && <span className="bantuan">Ditanggapi {t.pelaku}, {teksWaktuPendek(t.waktu)}: {t.catatan}</span>}</span>
                {p.tingkat !== 'data' && r.data?.boleh_ubah && !o.data!.keluar && <button type="button" className="sekunder netral" onClick={() => setTanggapi(p)} aria-label={`Tanggapi ${p.label}`}>Tanggapi</button>}
              </li>
            );
          })}
        </ul>
      )}
      {cetak && daftar.length > 12 && <p className="hanya-cetak">{daftar.length - 12} peringatan lain ada di aplikasi.</p>}
      <p className="bantuan tanpa-cetak">Alat bantu tampilan. Alarm utama tetap dari monitor dan ventilator.</p>
      {tanggapi && <DialogTulis id={id} jenis="tanggapan" untuk={tanggapi.kode} judul={`Tanggapi ${tanggapi.label} ${teksNilai(tanggapi.nilai)}`} label="Apa yang sudah dilakukan" maks={200} tutup={() => setTanggapi(null)} />}
    </section>
  );
}

export function DialogTulis({ id, jenis, untuk, judul, label, maks, tutup }: { id: string; jenis: 'catatan' | 'tugas' | 'tanggapan'; untuk?: string; judul: string; label: string; maks: number; tutup: () => void }) {
  const klien = useQueryClient();
  const [galat, setGalat] = useState('');
  const m = useMutation({
    networkMode: 'always',
    mutationFn: (v: unknown) => simpan(`/api/rawat/${id}/ronde`, 'POST', v),
    onSuccess: async () => { await klien.invalidateQueries({ queryKey: ['ronde'] }); tutup(); },
    onError: (e) => setGalat(pesanGalat(e)),
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (m.isPending) return;
    const f = new FormData(e.currentTarget), isi = String(f.get('isi') ?? '').trim(), siapa = untuk ?? (jenis === 'tugas' ? String(f.get('untuk') ?? '').trim() : null);
    if (!isi) return setGalat('Tulis isinya lebih dulu.');
    if (jenis === 'tugas' && !siapa) return setGalat('Isi siapa yang mengerjakan.');
    m.mutate({ jenis, isi, untuk: siapa });
  }
  return (
    <Dialog judul={judul} tutup={() => { if (!m.isPending) tutup(); }}>
      <form onSubmit={kirim} noValidate>
        <label>{label}{jenis === 'catatan' ? <textarea name="isi" rows={6} maxLength={maks} /> : <input name="isi" maxLength={maks} autoComplete="off" />}</label>
        {jenis === 'tugas' && <label>Dikerjakan oleh<input name="untuk" maxLength={60} autoComplete="off" placeholder="Misalnya perawat atau dokter jaga" /></label>}
        {galat && <p role="alert" className="galat">{galat}</p>}
        <div className="aksi"><button disabled={m.isPending}>{m.isPending ? 'Menyimpan' : 'Simpan'}</button><button type="button" className="sekunder" onClick={tutup} disabled={m.isPending}>Batal</button></div>
      </form>
    </Dialog>
  );
}
