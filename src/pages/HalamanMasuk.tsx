import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useSesi } from '../sesi';
import { supabase } from '../supabase';

export function HalamanMasuk() {
  const { pesan } = useSesi();
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  async function kirim(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase) return;
    const f = new FormData(e.currentTarget);
    setSibuk(true);
    setGalat('');
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('sandi')) });
    if (error) {
      setGalat(
        error.status === 429 ? 'Terlalu banyak percobaan. Tunggu beberapa menit.'
        : error.code === 'invalid_credentials' ? 'Email atau kata sandi salah.'
        : error.code === 'email_not_confirmed' ? 'Email akun ini belum dikonfirmasi. Hubungi admin.'
        : 'Belum bisa masuk. Periksa koneksi, lalu coba lagi.',
      );
      setSibuk(false);
    }
  }

  return (
    <section className="kartu sempit">
      <h1>Masuk</h1>
      {pesan && <p role="status" className="info">{pesan}</p>}
      {!supabase && <p role="alert" className="galat">SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY belum tersedia saat build.</p>}
      <form onSubmit={(e) => void kirim(e)}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Kata sandi<input name="sandi" type="password" autoComplete="current-password" required /></label>
        {galat && <p role="alert" className="galat">{galat}</p>}
        <button disabled={sibuk || !supabase}>{sibuk ? 'Memeriksa' : 'Masuk'}</button>
      </form>
      <p className="catatan">Akun dibuat oleh admin. Setiap orang memakai akun sendiri. <Link to="/status">Status sistem</Link></p>
    </section>
  );
}
