import { NavLink, Route, Routes } from 'react-router';
import { HalamanMenyusul } from './pages/HalamanMenyusul';
import { HalamanStatus } from './pages/HalamanStatus';

const MENU = [
  { ke: '/', label: 'Status sistem' },
  { ke: '/peta-unit', label: 'Peta unit' },
  { ke: '/observasi', label: 'Observasi' },
  { ke: '/foto-ventilator', label: 'Foto ventilator' },
  { ke: '/ringkasan-ronde', label: 'Ringkasan ronde' },
];

export function App() {
  return (
    <>
      <a className="lompat" href="#isi">Langsung ke isi</a>
      <header className="kepala">
        <div className="merek">PANTAU ICU</div>
        <nav aria-label="Menu utama">
          {MENU.map((m) => (
            <NavLink key={m.ke} to={m.ke} end={m.ke === '/'}>{m.label}</NavLink>
          ))}
        </nav>
      </header>
      <p className="pita">Prototipe Fase 1. Jangan memasukkan data pasien asli.</p>
      <main id="isi" tabIndex={-1}>
        <Routes>
          <Route index element={<HalamanStatus />} />
          <Route path="peta-unit" element={<HalamanMenyusul judul="Peta unit" fase={3} isi="Peta 10 bed, penerimaan, dan perpindahan pasien" />} />
          <Route path="observasi" element={<HalamanMenyusul judul="Observasi" fase={4} isi="Input per jam, grafik hemodinamik, dan balans cairan" />} />
          <Route path="foto-ventilator" element={<HalamanMenyusul judul="Foto ventilator" fase={6} isi="Pembacaan foto oleh AI dengan konfirmasi perawat" />} />
          <Route path="ringkasan-ronde" element={<HalamanMenyusul judul="Ringkasan ronde" fase={5} isi="Ringkasan satu halaman per pasien" />} />
          <Route path="*" element={<section className="kartu"><h1>Halaman tidak ditemukan</h1><p>Pilih salah satu menu di atas.</p></section>} />
        </Routes>
      </main>
    </>
  );
}
