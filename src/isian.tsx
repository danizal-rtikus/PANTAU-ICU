import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import { hasilSimpan, type Jalur, type Nilai, type Parameter } from '../shared/observasi';
import { pesanGalat, simpan } from './api';
import { Dialog } from './Dialog';
import { teksAngka, teksPukul } from './format';

export type Kolom = Omit<Parameter, 'wajar_min' | 'wajar_maks'> & { jalur?: Jalur };
type Isi = number | string | null;
type Draf = Record<string, { teks: string; sebelum: Isi }>;
export type Kiriman = { nilai: Record<string, Isi>; sebelum: Record<string, Isi>; alasan: string | null; yakin: boolean };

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

// Aturan isian yang sama untuk observasi dan lab: draf, koreksi beralasan, konfirmasi nilai jarang, dan bentrok antar komputer.
export function useIsian(o: {
  kunci: unknown[]; kolom: Kolom[]; lama: Nilai; jalur: string; bungkus: (k: Kiriman) => unknown;
  segarkan: string[]; terbaru: () => Nilai | undefined; saatUbah?: () => void; setelah?: () => void; periksaDulu?: () => string;
}) {
  const klien = useQueryClient();
  // Isian yang belum disimpan bertahan saat pindah halaman, dan terhapus saat keluar akun.
  const draf = useQuery<Draf>({ queryKey: o.kunci, queryFn: skipToken, initialData: {}, staleTime: Infinity, gcTime: Infinity }).data ?? {};
  const [galat, setGalat] = useState('');
  const [alasan, setAlasan] = useState('');
  const [yakin, setYakin] = useState<string[] | null>(null);
  const [tersimpan, setTersimpan] = useState('');

  const baca = (k: Kolom) => { const x = draf[k.kode]; return x ? bacaIsian(k, x.teks) : { nilai: o.lama[k.kode] ?? null }; };
  const berubah = o.kolom.filter((k) => { const r = baca(k); return !!draf[k.kode] && ('galat' in r || r.nilai !== draf[k.kode]!.sebelum); });
  const koreksi = berubah.some((k) => draf[k.kode]!.sebelum !== null);
  const kosongkan = () => { klien.setQueryData<Draf>(o.kunci, {}); setAlasan(''); };

  function ubah(k: Kolom, teks: string) {
    setTersimpan('');
    setGalat('');
    o.saatUbah?.();
    klien.setQueryData<Draf>(o.kunci, (x = {}) => ({ ...x, [k.kode]: { teks, sebelum: x[k.kode] ? x[k.kode]!.sebelum : (o.lama[k.kode] ?? null) } }));
  }
  const m = useMutation({
    networkMode: 'always',
    mutationFn: async (pasti: boolean) => {
      const nilai: Record<string, Isi> = {}, sebelum: Record<string, Isi> = {};
      for (const k of berubah) {
        const r = baca(k);
        if ('nilai' in r) { nilai[k.kode] = r.nilai; sebelum[k.kode] = draf[k.kode]!.sebelum; }
      }
      return hasilSimpan.parse(await simpan(o.jalur, 'PUT', o.bungkus({ nilai, sebelum, alasan: alasan.trim() || null, yakin: pasti })));
    },
    onSuccess: async (h) => {
      if (!h.tersimpan) return setYakin(h.perlu_yakin);
      setYakin(null);
      await Promise.all(o.segarkan.map((k) => klien.invalidateQueries({ queryKey: [k] })));
      kosongkan();
      setTersimpan(`Tersimpan pukul ${teksPukul(Date.now())}`);
      o.setelah?.();
    },
    onError: async (e) => {
      setYakin(null);
      setGalat(pesanGalat(e));
      await klien.invalidateQueries({ queryKey: [o.segarkan[0]] });
      // Bila komputer lain lebih dulu menyimpan, nilai barunya kini tampil di bawah kolom. Simpan berikutnya dihitung sebagai koreksi.
      const terbaru = o.terbaru();
      if (terbaru) klien.setQueryData<Draf>(o.kunci, (x = {}) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, { ...v, sebelum: terbaru[k] ?? null }])));
    },
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (m.isPending) return;
    const awal = o.periksaDulu?.();
    if (awal) return setGalat(awal);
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
  return {
    draf, lama: o.lama, baca, ubah, kirim, berubah, koreksi, galat, setGalat, alasan, setAlasan, yakin, setYakin, tersimpan, kosongkan,
    sibuk: m.isPending, pastikan: () => m.mutate(true),
  };
}
export type Isian = ReturnType<typeof useIsian>;

export function InputNilai({ k, f, mati, bantu, children }: { k: Kolom; f: Isian; mati: boolean; bantu: string; children?: ReactNode }) {
  const x = f.draf[k.kode], teks = x ? x.teks : teksNilai(f.lama[k.kode]), r = f.baca(k), salah = 'galat' in r ? r.galat : '';
  const keterangan = salah || (x && f.lama[k.kode] !== undefined ? `Tersimpan: ${teksNilai(f.lama[k.kode])}` : bantu) || ' ';
  const sifat = { name: k.kode, disabled: mati || f.sibuk, 'aria-invalid': !!salah, 'aria-describedby': `b-${k.kode}`, className: k.kode in f.lama ? 'terisi' : '' };
  return (
    <div className="isian">
      <label>
        <span>{k.label} <span className="satuan">{k.satuan}</span></span>
        {k.tipe === 'pilihan'
          ? <select {...sifat} value={x ? x.teks : String(f.lama[k.kode] ?? '')} onChange={(e) => f.ubah(k, e.target.value)}><option value="">Kosong</option>{k.pilihan!.map((p) => <option key={p} value={p}>{teksNilai(p)}</option>)}</select>
          : <input {...sifat} value={teks} onChange={(e) => f.ubah(k, e.target.value)} inputMode={k.tipe === 'angka' ? (k.min! < 0 ? 'text' : 'decimal') : 'text'} maxLength={k.tipe === 'angka' ? 8 : 40} autoComplete="off" />}
      </label>
      <span id={`b-${k.kode}`} className={salah ? 'galat kecil' : 'bantuan'}>{keterangan}</span>
      {children}
    </div>
  );
}

export function KakiIsian({ f, tombol }: { f: Isian; tombol: string }) {
  return (
    <>
      {f.koreksi && <label>Alasan koreksi<input value={f.alasan} onChange={(e) => f.setAlasan(e.target.value)} autoComplete="off" maxLength={300} disabled={f.sibuk} /></label>}
      {f.galat && <p role="alert" className="galat">{f.galat}</p>}
      <div className="aksi">
        <button disabled={f.sibuk}>{f.sibuk ? 'Menyimpan' : tombol}</button>
        {!!f.berubah.length && <button type="button" className="sekunder netral" disabled={f.sibuk} onClick={() => { f.kosongkan(); f.setGalat(''); }}>Buang isian</button>}
        <span role="status" className="status-form">{f.berubah.length ? `${f.berubah.length} kolom belum disimpan` : f.tersimpan}</span>
      </div>
    </>
  );
}

export function DialogYakin({ f, sumber }: { f: Isian; sumber: string }) {
  if (!f.yakin) return null;
  return (
    <Dialog judul="Pastikan nilai ini benar" tutup={() => f.setYakin(null)}>
      <p>Cocokkan lagi hal berikut dengan {sumber} sebelum menyimpan.</p>
      <ul>{f.yakin.map((x) => <li key={x}><b>{x}</b></li>)}</ul>
      <div className="aksi">
        <button type="button" onClick={f.pastikan} disabled={f.sibuk}>Nilai benar, simpan</button>
        <button type="button" className="sekunder" onClick={() => f.setYakin(null)} disabled={f.sibuk} data-fokus>Perbaiki</button>
      </div>
    </Dialog>
  );
}
