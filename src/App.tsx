import { useCallback, type ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { MENU, menuUntuk, PERAN, type Peran } from '../shared/peran';
import { pesanGalat } from './api';
import { JagaDiam } from './JagaDiam';
import { HalamanLog } from './pages/HalamanLog';
import { HalamanMasuk } from './pages/HalamanMasuk';
import { HalamanMenyusul } from './pages/HalamanMenyusul';
import { HalamanPengguna } from './pages/HalamanPengguna';
import { HalamanPetaUnit } from './pages/HalamanPetaUnit';
import { HalamanStatus } from './pages/HalamanStatus';
import { HalamanVerifikasi } from './pages/HalamanVerifikasi';
import { useSesi } from './sesi';

function Kerangka({ menu, akun, children }: { menu?: ReactNode; akun?: ReactNode; children: ReactNode }) {
  return (
    <>
      <a className="lompat" href="#isi">Langsung ke isi</a>
      <header className="kepala">
        <div className="merek">PANTAU ICU</div>
        {menu && <nav aria-label="Menu utama">{menu}</nav>}
        {akun}
      </header>
      <p className="pita">Prototipe Fase 2. Jangan memasukkan data pasien asli.</p>
      <main id="isi" tabIndex={-1}>{children}</main>
    </>
  );
}

const Pesan = ({ judul, children }: { judul: string; children: ReactNode }) => (
  <section className="kartu sempit"><h1>{judul}</h1>{children}</section>
);

export function App() {
  const sesi = useSesi();
  const { pathname } = useLocation();
  if (sesi.tahap !== 'masuk' && pathname === '/status')
    return <Kerangka menu={<NavLink to="/">Kembali ke halaman masuk</NavLink>}><HalamanStatus /></Kerangka>;
  if (sesi.tahap === 'keluar') return <Kerangka><HalamanMasuk /></Kerangka>;
  if (sesi.tahap === 'verifikasi') return <Kerangka><HalamanVerifikasi /></Kerangka>;
  if (sesi.saya?.aktif && sesi.saya.peran && sesi.saya.sesi_sah) return <Dalam peran={sesi.saya.peran} />;

  const keluar = <button type="button" className="sekunder" onClick={() => void sesi.keluar()}>Keluar</button>;
  return (
    <Kerangka>
      {sesi.galat ? (
        <Pesan judul="Akun belum bisa dibuka">
          <p role="alert">{pesanGalat(sesi.galat)}</p>
          <div className="aksi"><button type="button" onClick={sesi.muatUlang}>Coba lagi</button>{keluar}</div>
        </Pesan>
      ) : sesi.saya && !sesi.saya.aktif ? (
        <Pesan judul="Akun belum diaktifkan">
          <p>Minta admin memberi peran dan unit untuk {sesi.saya.email}.</p>
          <div className="aksi"><button type="button" onClick={sesi.muatUlang}>Periksa lagi</button>{keluar}</div>
        </Pesan>
      ) : (
        <section className="kartu sempit" aria-busy="true" aria-label="Memuat"><div className="kerangka"><i /><i /></div></section>
      )}
    </Kerangka>
  );
}

function Dalam({ peran }: { peran: Peran }) {
  const { saya, keluar } = useSesi();
  const menu = menuUntuk(peran);
  const awal = menu[0]!.ke;
  const habis = useCallback(() => void keluar('keluar_otomatis'), [keluar]);
  const jaga = (ke: string, isi: ReactNode) =>
    MENU.find((m) => m.ke === ke)!.peran.includes(peran) ? isi : (
      <Pesan judul="Tidak ada akses"><p>Peran {PERAN[peran]} tidak memakai halaman ini.</p></Pesan>
    );

  return (
    <Kerangka
      menu={<>{menu.map((m) => <NavLink key={m.ke} to={m.ke}>{m.label}</NavLink>)}{peran === 'admin' && <NavLink to="/status">Status sistem</NavLink>}</>}
      akun={
        <div className="akun">
          <span>{saya?.nama || saya?.email}<span className="bantuan">{PERAN[peran]}</span></span>
          <button type="button" className="sekunder" onClick={() => void keluar()}>Keluar</button>
        </div>
      }
    >
      <Routes>
        <Route index element={<Navigate to={awal} replace />} />
        <Route path="status" element={<HalamanStatus />} />
        <Route path="peta-unit/:id?" element={jaga('/peta-unit', <HalamanPetaUnit />)} />
        <Route path="observasi" element={jaga('/observasi', <HalamanMenyusul judul="Observasi" fase={4} isi="Input per jam, grafik hemodinamik, dan balans cairan" />)} />
        <Route path="foto-ventilator" element={jaga('/foto-ventilator', <HalamanMenyusul judul="Foto ventilator" fase={6} isi="Pembacaan foto oleh AI dengan konfirmasi perawat" />)} />
        <Route path="ringkasan-ronde" element={jaga('/ringkasan-ronde', <HalamanMenyusul judul="Ringkasan ronde" fase={5} isi="Ringkasan satu halaman per pasien" />)} />
        <Route path="mutu" element={jaga('/mutu', <HalamanMenyusul judul="Mutu unit" fase={10} isi="CLABSI, pemakaian antibiotik, dan lama rawat" />)} />
        <Route path="pengguna" element={jaga('/pengguna', <HalamanPengguna />)} />
        <Route path="log-audit" element={jaga('/log-audit', <HalamanLog />)} />
        <Route path="*" element={<Pesan judul="Halaman tidak ditemukan"><p>Pilih salah satu menu di atas.</p></Pesan>} />
      </Routes>
      {/* Layar dinding tidak punya pengguna yang menyentuhnya, tetapi tetap dibatasi 12 jam oleh server. */}
      {peran !== 'layar' && <JagaDiam habis={habis} />}
    </Kerangka>
  );
}
