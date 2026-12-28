import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { daftarPengguna, ubahPengguna, type Pengguna, type Unit, type UbahPengguna } from '../../shared/akun';
import { DAFTAR_PERAN, PERAN } from '../../shared/peran';
import { ambil, pesanGalat, simpan } from '../api';
import { Dialog } from '../Dialog';
import { useSesi } from '../sesi';

export function HalamanPengguna() {
  const [dipilih, setDipilih] = useState<Pengguna | null>(null);
  const q = useQuery({ queryKey: ['pengguna'], queryFn: ({ signal }) => ambil('/api/pengguna', daftarPengguna, signal) });
  const kode = (id: string) => q.data?.unit.find((u) => u.id === id)?.kode;

  return (
    <section className="kartu lebar" aria-busy={q.isFetching}>
      <h1>Pengguna</h1>
      <p className="catatan polos">Akun baru dibuat di Supabase, lalu diberi peran dan diaktifkan di sini.</p>
      {q.isPending ? (
        <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
      ) : q.isError ? (
        <><p role="alert" className="galat">{pesanGalat(q.error)}</p><button type="button" onClick={() => void q.refetch()}>Coba lagi</button></>
      ) : (
        <div className="gulir">
          <table>
            <thead><tr><th scope="col">Nama</th><th scope="col">Peran</th><th scope="col">Unit</th><th scope="col">Status</th><th scope="col"><span className="sembunyi">Tindakan</span></th></tr></thead>
            <tbody>
              {q.data.pengguna.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.nama || 'Belum bernama'}<span className="bantuan">{p.email}</span></th>
                  <td>{p.peran ? PERAN[p.peran] : 'Belum ada'}</td>
                  <td>{p.unit.map(kode).filter(Boolean).join(', ') || 'Belum ada'}</td>
                  <td><span className={`lencana ${p.aktif ? 'baik' : 'masalah'}`}>{p.aktif ? 'Aktif' : 'Tidak aktif'}</span></td>
                  <td><button type="button" className="sekunder" onClick={() => setDipilih(p)} aria-label={`Atur ${p.nama || p.email}`}>Atur</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dipilih && q.data && <FormPengguna key={dipilih.id} p={dipilih} unit={q.data.unit} tutup={() => setDipilih(null)} />}
    </section>
  );
}

function FormPengguna({ p, unit, tutup }: { p: Pengguna; unit: Unit[]; tutup: () => void }) {
  const { saya } = useSesi();
  const klien = useQueryClient();
  const [galat, setGalat] = useState('');
  const diri = saya?.id === p.id;
  const m = useMutation({
    mutationFn: (v: UbahPengguna) => simpan(`/api/pengguna/${p.id}`, 'PUT', v),
    onSuccess: async () => {
      await klien.invalidateQueries({ queryKey: ['pengguna'] });
      if (diri) await klien.invalidateQueries({ queryKey: ['saya'] });
      tutup();
    },
    onError: (e) => setGalat(pesanGalat(e)),
  });

  function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = ubahPengguna.safeParse({
      nama: f.get('nama'),
      peran: diri ? p.peran : f.get('peran') || null,
      aktif: diri ? p.aktif : f.get('aktif') === 'on',
      unit: f.getAll('unit'),
    });
    if (!v.success) return setGalat(v.error.issues[0]?.message ?? 'Isian tidak valid.');
    setGalat('');
    m.mutate(v.data);
  }

  return (
    <Dialog judul={`Atur ${p.nama || p.email}`} tutup={tutup}>
      <form onSubmit={kirim} noValidate>
        <label>Nama lengkap<input name="nama" defaultValue={p.nama} autoComplete="off" /></label>
        <label>Peran
          <select name="peran" defaultValue={p.peran ?? ''} disabled={diri}>
            <option value="">Belum ada</option>
            {DAFTAR_PERAN.map((x) => <option key={x} value={x}>{PERAN[x]}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Unit tugas</legend>
          {unit.map((u) => <label key={u.id} className="centang"><input type="checkbox" name="unit" value={u.id} defaultChecked={p.unit.includes(u.id)} />{u.nama}</label>)}
        </fieldset>
        <label className="centang"><input type="checkbox" name="aktif" defaultChecked={p.aktif} disabled={diri} />Akun aktif</label>
        {diri && <p className="catatan polos">Peran dan status akun sendiri hanya dapat diubah admin lain.</p>}
        {galat && <p role="alert" className="galat">{galat}</p>}
        <div className="aksi">
          <button disabled={m.isPending}>{m.isPending ? 'Menyimpan' : 'Simpan'}</button>
          <button type="button" className="sekunder" onClick={tutup}>Batal</button>
        </div>
      </form>
    </Dialog>
  );
}
