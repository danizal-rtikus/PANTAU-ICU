import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { z } from 'zod';
import { CARA_KELUAR, isianPasien, keluarPasien, koreksiPasien, pindahBed, STATUS_BED, ubahBed, type Bed, type DetailPasien } from '../shared/pasien';
import { pesanGalat, simpan } from './api';
import { Dialog } from './Dialog';
import { angka, dariIsian, keIsian } from './format';

type Kirim = { jalur: string; metode: 'POST' | 'PUT'; isi: unknown };
type PasienDitunjuk = Pick<DetailPasien, 'rawat_id' | 'nama' | 'no_rm'> & { kode: string };
const teks = (f: FormData, k: string) => String(f.get(k) ?? '');

// Kerangka semua dialog pasien: periksa isian, simpan, segarkan data, tutup.
function DialogIsian({ judul, tombol, baca, tutup, setelah, bahaya, children }: {
  judul: string; tombol: string; bahaya?: boolean; children: ReactNode; tutup: () => void; setelah?: (() => void) | undefined;
  baca: (f: FormData) => z.ZodSafeParseResult<unknown> & { kirim?: Omit<Kirim, 'isi'> };
}) {
  const klien = useQueryClient();
  const [galat, setGalat] = useState('');
  const m = useMutation({
    mutationFn: (k: Kirim) => simpan(k.jalur, k.metode, k.isi),
    networkMode: 'always',
    onSuccess: async () => {
      await Promise.all(['unit', 'rawat', 'keluar'].map((k) => klien.invalidateQueries({ queryKey: [k] })));
      tutup();
      setelah?.();
    },
    onError: (e) => {
      setGalat(pesanGalat(e));
      // Penolakan biasanya berarti komputer lain lebih dulu mengubah, jadi ambil keadaan terbaru.
      void klien.invalidateQueries({ queryKey: ['unit'] });
    },
  });
  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (m.isPending) return;
    const v = baca(new FormData(e.currentTarget));
    if (!v.success) return setGalat(v.error.issues[0]?.message ?? 'Isian tidak valid.');
    setGalat('');
    m.mutate({ ...v.kirim!, isi: v.data });
  }
  return (
    <Dialog judul={judul} tutup={() => { if (!m.isPending) tutup(); }}>
      <form onSubmit={kirim} noValidate>
        {children}
        {galat && <p role="alert" className="galat">{galat}</p>}
        <div className="aksi">
          <button className={bahaya ? 'bahaya' : ''} disabled={m.isPending}>{m.isPending ? 'Menyimpan' : tombol}</button>
          <button type="button" className="sekunder" onClick={tutup} disabled={m.isPending}>Batal</button>
        </div>
      </form>
    </Dialog>
  );
}

function KolomPasien({ d, awal }: { d?: DetailPasien; awal: string }) {
  return (
    <>
      <div className="dua">
        <label>Nomor RM<input name="no_rm" defaultValue={d?.no_rm ?? 'UJI-'} autoComplete="off" /></label>
        <label>Nama pasien<input name="nama" defaultValue={d?.nama} autoComplete="off" /></label>
        <label>Tanggal lahir<input name="tanggal_lahir" type="date" defaultValue={d?.tanggal_lahir} /></label>
        <label>Jenis kelamin
          <select name="jenis_kelamin" defaultValue={d?.jenis_kelamin ?? ''}><option value="">Pilih</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
        </label>
      </div>
      <label>Diagnosis<input name="diagnosis" defaultValue={d?.diagnosis} autoComplete="off" /></label>
      <div className="dua">
        <label>DPJP<input name="dpjp" defaultValue={d?.dpjp} autoComplete="off" /></label>
        <label>Waktu masuk (WIB)<input name="masuk" type="datetime-local" defaultValue={keIsian(awal)} /></label>
        <label>Berat badan (kg)<input name="bb" inputMode="decimal" defaultValue={d?.bb?.toLocaleString('id-ID')} autoComplete="off" /></label>
        <label>Tinggi badan (cm)<input name="tb" inputMode="decimal" defaultValue={d?.tb?.toLocaleString('id-ID')} autoComplete="off" /></label>
      </div>
      <label>Alergi<input name="alergi" defaultValue={d?.alergi ?? ''} autoComplete="off" placeholder="Kosongkan bila belum ditanyakan" /></label>
    </>
  );
}
const bacaPasien = (f: FormData, awal: string) => ({
  no_rm: teks(f, 'no_rm'), nama: teks(f, 'nama'), tanggal_lahir: teks(f, 'tanggal_lahir'), jenis_kelamin: teks(f, 'jenis_kelamin'),
  diagnosis: teks(f, 'diagnosis'), dpjp: teks(f, 'dpjp'), alergi: teks(f, 'alergi').trim() || null,
  bb: angka(teks(f, 'bb')), tb: angka(teks(f, 'tb')), masuk: dariIsian(teks(f, 'masuk'), awal),
});

export function DialogTerima({ bed, tutup }: { bed: Bed; tutup: () => void }) {
  const [awal] = useState(() => new Date().toISOString());
  return (
    <DialogIsian judul={`Terima pasien di bed ${bed.kode}`} tombol={`Terima di bed ${bed.kode}`} tutup={tutup}
      baca={(f) => ({ ...isianPasien.safeParse(bacaPasien(f, awal)), kirim: { jalur: `/api/bed/${bed.id}/terima`, metode: 'POST' } })}>
      <p className="catatan polos">Selama prototipe, pakai pasien fiktif dengan nomor RM berawalan UJI-.</p>
      <KolomPasien awal={awal} />
    </DialogIsian>
  );
}

export function DialogKoreksi({ d, tutup }: { d: DetailPasien; tutup: () => void }) {
  return (
    <DialogIsian judul={`Koreksi data ${d.nama}`} tombol="Simpan koreksi" tutup={tutup}
      baca={(f) => ({ ...koreksiPasien.safeParse({ data: bacaPasien(f, d.masuk), alasan: teks(f, 'alasan') }), kirim: { jalur: `/api/rawat/${d.rawat_id}`, metode: 'PUT' } })}>
      <KolomPasien d={d} awal={d.masuk} />
      <label>Alasan koreksi<input name="alasan" autoComplete="off" /></label>
    </DialogIsian>
  );
}

export function DialogPindah({ p, bed, tutup }: { p: PasienDitunjuk; bed: Bed[]; tutup: () => void }) {
  const kosong = bed.filter((b) => !b.pasien && b.status === 'siap');
  if (!kosong.length)
    return (
      <Dialog judul="Belum ada bed tujuan" tutup={tutup}>
        <p>Tidak ada bed kosong yang siap dipakai di unit ini. Tandai bed yang sudah dibersihkan sebagai siap lebih dulu.</p>
        <div className="aksi"><button type="button" onClick={tutup}>Tutup</button></div>
      </Dialog>
    );
  return (
    <DialogIsian judul={`Pindahkan ${p.nama}`} tombol="Pindahkan" tutup={tutup}
      baca={(f) => ({ ...pindahBed.safeParse({ bed: teks(f, 'bed') }), kirim: { jalur: `/api/rawat/${p.rawat_id}/pindah`, metode: 'POST' } })}>
      <p>{p.no_rm}, sekarang di bed {p.kode}. Bed {p.kode} akan ditandai sedang dibersihkan.</p>
      <fieldset>
        <legend>Bed tujuan</legend>
        <div className="pilih-bed">{kosong.map((b) => <label key={b.id} className="centang"><input type="radio" name="bed" value={b.id} />Bed {b.kode}</label>)}</div>
      </fieldset>
    </DialogIsian>
  );
}

export function DialogKeluar({ p, tutup, setelah }: { p: PasienDitunjuk; tutup: () => void; setelah?: () => void }) {
  const [awal] = useState(() => new Date().toISOString());
  return (
    <DialogIsian judul={`Keluarkan ${p.nama} dari bed ${p.kode}`} tombol={`Keluarkan dari bed ${p.kode}`} bahaya tutup={tutup} setelah={setelah}
      baca={(f) => ({
        ...keluarPasien.safeParse({ cara: teks(f, 'cara'), waktu: dariIsian(teks(f, 'waktu'), awal), catatan: teks(f, 'catatan').trim() || null }),
        kirim: { jalur: `/api/rawat/${p.rawat_id}/keluar`, metode: 'POST' },
      })}>
      <p>{p.no_rm}. Pastikan nama dan nomor RM sudah benar, karena tindakan ini tidak dapat dibatalkan dari aplikasi.</p>
      <label>Cara keluar
        <select name="cara" defaultValue=""><option value="">Pilih</option>{Object.entries(CARA_KELUAR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </label>
      <label>Waktu keluar (WIB)<input name="waktu" type="datetime-local" defaultValue={keIsian(awal)} /></label>
      <label>Catatan<input name="catatan" autoComplete="off" placeholder="Boleh kosong" /></label>
    </DialogIsian>
  );
}

export function DialogStatusBed({ bed, tutup }: { bed: Bed; tutup: () => void }) {
  return (
    <DialogIsian judul={`Status bed ${bed.kode}`} tombol="Simpan status" tutup={tutup}
      baca={(f) => ({ ...ubahBed.safeParse({ status: teks(f, 'status') }), kirim: { jalur: `/api/bed/${bed.id}`, metode: 'PUT' } })}>
      <fieldset>
        <legend className="sembunyi">Status</legend>
        {Object.entries(STATUS_BED).map(([k, v]) => <label key={k} className="centang"><input type="radio" name="status" value={k} defaultChecked={k === bed.status} />{v}</label>)}
      </fieldset>
    </DialogIsian>
  );
}
