import { useState } from 'react';
import { Ikon } from './Ikon';

export function TombolTema() {
  const [gelap, setGelap] = useState(() => document.documentElement.dataset.tema === 'gelap');
  function ganti() {
    const baru = gelap ? 'terang' : 'gelap';
    document.documentElement.dataset.tema = baru;
    setGelap(!gelap);
    try {
      localStorage.setItem('pantau-icu-tema', baru);
    } catch {
      // Tanpa penyimpanan, pilihan berlaku sampai halaman dimuat ulang.
    }
  }
  return (
    <button type="button" className="sekunder netral tema" onClick={ganti}>
      <Ikon nama={gelap ? 'terang' : 'gelap'} />{gelap ? 'Mode terang' : 'Mode gelap'}
    </button>
  );
}
