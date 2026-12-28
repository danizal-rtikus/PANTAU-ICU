import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useSesi } from '../sesi';
import { supabase } from '../supabase';

type Faktor = { id: string; baru: { qr: string; rahasia: string } | null };

async function siapkan(): Promise<Faktor> {
  const { data, error } = await supabase!.auth.mfa.listFactors();
  if (error) throw error;
  const siap = data.totp[0];
  if (siap) return { id: siap.id, baru: null };
  // Pendaftaran yang belum selesai dibuang supaya kode QR lama tidak menumpuk.
  for (const f of data.all) if (f.factor_type === 'totp' && f.status === 'unverified') await supabase!.auth.mfa.unenroll({ factorId: f.id });
  const d = await supabase!.auth.mfa.enroll({ factorType: 'totp', issuer: 'PANTAU ICU' });
  if (d.error) throw d.error;
  return { id: d.data.id, baru: { qr: d.data.totp.qr_code, rahasia: d.data.totp.secret } };
}

export function HalamanVerifikasi() {
  const { keluar } = useSesi();
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const faktor = useQuery({ queryKey: ['faktor'], queryFn: siapkan, staleTime: Infinity, gcTime: 0, retry: false, refetchOnWindowFocus: false });

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const kode = String(new FormData(form).get('kode')).replace(/\s/g, '');
    if (!faktor.data) return;
    setSibuk(true);
    setGalat('');
    const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId: faktor.data.id, code: kode });
    if (error) {
      setGalat(error.status === 429 ? 'Terlalu banyak percobaan. Tunggu beberapa menit.' : 'Kode salah atau sudah berganti. Masukkan kode terbaru.');
      form.reset();
      setSibuk(false);
    }
  }

  const baru = faktor.data?.baru;
  return (
    <section className="kartu sempit" aria-busy={faktor.isPending}>
      <h1>{baru ? 'Pasang verifikasi dua langkah' : 'Verifikasi dua langkah'}</h1>
      {faktor.isPending && <div className="kerangka" aria-hidden="true"><i /><i /></div>}
      {faktor.isError && (
        <>
          <p role="alert" className="galat">Verifikasi belum bisa disiapkan. Periksa koneksi, lalu coba lagi.</p>
          <button type="button" onClick={() => void faktor.refetch()}>Coba lagi</button>
        </>
      )}
      {baru && (
        <>
          <p>Pindai kode ini dengan aplikasi autentikator, misalnya Google Authenticator atau Microsoft Authenticator.</p>
          <img className="qr" src={baru.qr} alt="Kode QR untuk aplikasi autentikator" width="200" height="200" />
          <p className="catatan">Tidak bisa memindai? Ketik kode ini: <code>{baru.rahasia}</code></p>
        </>
      )}
      {faktor.data && (
        <form onSubmit={(e) => void kirim(e)}>
          <label>Kode 6 angka dari aplikasi
            <input name="kode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" title="6 angka" required autoFocus={!baru} />
          </label>
          {galat && <p role="alert" className="galat">{galat}</p>}
          <button disabled={sibuk}>{sibuk ? 'Memeriksa' : 'Verifikasi'}</button>
        </form>
      )}
      <button type="button" className="sekunder" onClick={() => void keluar()}>Pakai akun lain</button>
    </section>
  );
}
