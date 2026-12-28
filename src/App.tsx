import { useCallback, useState, type ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useMatch } from 'react-router';
import type { Bed } from '../shared/pasien';
import { MENU, menuUntuk, PERAN, type Peran } from '../shared/peran';
import { pesanGalat } from './api';
import { teksJam } from './format';
import { Ikon } from './Ikon';
import { JagaDiam } from './JagaDiam';
import { HalamanAmbang } from './pages/HalamanAmbang';
import { HalamanLab } from './pages/HalamanLab';
import { HalamanLog } from './pages/HalamanLog';
import { HalamanMasuk } from './pages/HalamanMasuk';
import { HalamanMenyusul } from './pages/HalamanMenyusul';
import { HalamanObservasi, PilihPasien } from './pages/HalamanObservasi';
import { HalamanPasien } from './pages/HalamanPasien';
import { HalamanPengguna } from './pages/HalamanPengguna';
import { HalamanPetaUnit } from './pages/HalamanPetaUnit';
import { HalamanRonde } from './pages/HalamanRonde';
import { HalamanStatus } from './pages/HalamanStatus';
import { HalamanVerifikasi } from './pages/HalamanVerifikasi';
import { usePantauUnit } from './pantauUnit';
import { useSesi } from './sesi';
import { TombolTema } from './TombolTema';

const PITA = 'Prototipe Fase 5. Jangan memasukkan data pasien asli.';
const Logo = () => (
  <div className="merek"><img src="/favicon.svg" alt="" width="26" height="26" />PANTAU ICU</div>
);

// Kerangka sebelum masuk: tanpa menu samping.
function Kerangka({ menu, children }: { menu?: ReactNode; children: ReactNode }) {
  return (
    <>
      <a className="lompat" href="#isi">Langsung ke isi</a>
      <header className="atas"><Logo />{menu && <nav aria-label="Menu utama">{menu}</nav>}<p className="pil">{PITA}</p><TombolTema /></header>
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
  const { pathname } = useLocation();
  const menu = menuUntuk(peran);
  const awal = menu[0]!.ke;
  const habis = useCallback(() => void keluar('keluar_otomatis'), [keluar]);
  const jaga = (ke: string, isi: ReactNode) =>
    MENU.find((m) => m.ke === ke)!.peran.includes(peran) ? isi : (
      <Pesan judul="Tidak ada akses"><p>Peran {PERAN[peran]} tidak memakai halaman ini.</p></Pesan>
    );

  const klinis = MENU[0]!.peran.includes(peran);
  const dariAlamat = useMatch('/peta-unit/:id')?.params.id;
  const [terakhir, setTerakhir] = useState(dariAlamat);
  if (dariAlamat && dariAlamat !== terakhir) setTerakhir(dariAlamat);
  const pantau = usePantauUnit(klinis ? (dariAlamat ?? terakhir ?? saya?.unit[0]?.id) : undefined);

  const rute = (
    <>
      {pantau.terputus && (
        <p role="alert" className="putus">Koneksi terputus. Data yang tampil adalah data pukul {teksJam(pantau.sinkron)} dan mungkin sudah berubah.</p>
      )}
      <Routes>
        <Route index element={<Navigate to={awal} replace />} />
        <Route path="status" element={<HalamanStatus />} />
        <Route path="peta-unit/:id?" element={jaga('/peta-unit', <HalamanPetaUnit pantau={pantau} />)} />
        <Route path="pasien/:id" element={jaga('/peta-unit', <HalamanPasien pantau={pantau} />)} />
        <Route path="observasi" element={jaga('/observasi', <PilihPasien pantau={pantau} />)} />
        <Route path="observasi/:id" element={jaga('/observasi', <HalamanObservasi />)} />
        <Route path="foto-ventilator" element={jaga('/foto-ventilator', <HalamanMenyusul judul="Foto ventilator" fase={6} isi="Pembacaan foto oleh AI dengan konfirmasi perawat" />)} />
        <Route path="lab/:id" element={jaga('/ringkasan-ronde', <HalamanLab />)} />
        <Route path="ringkasan-ronde" element={jaga('/ringkasan-ronde', <PilihPasien pantau={pantau} ke="/ringkasan-ronde" judul="Ringkasan ronde" />)} />
        <Route path="ringkasan-ronde/:id" element={jaga('/ringkasan-ronde', <HalamanRonde pantau={pantau} />)} />
        <Route path="ambang" element={jaga('/ambang', <HalamanAmbang />)} />
        <Route path="mutu" element={jaga('/mutu', <HalamanMenyusul judul="Mutu unit" fase={10} isi="CLABSI, pemakaian antibiotik, dan lama rawat" />)} />
        <Route path="pengguna" element={jaga('/pengguna', <HalamanPengguna />)} />
        <Route path="log-audit" element={jaga('/log-audit', <HalamanLog />)} />
        <Route path="*" element={<Pesan judul="Halaman tidak ditemukan"><p>Pilih salah satu menu.</p></Pesan>} />
      </Routes>
    </>
  );
  const tombolKeluar = <button type="button" className="sekunder netral" onClick={() => void keluar()}>Keluar</button>;
  const sinkron = !!pantau.data && !pantau.terputus && <span className="bantuan">Tersinkron {teksJam(pantau.sinkron)}</span>;

  // Layar dinding memakai seluruh lebar untuk peta dan tidak keluar otomatis, tetapi tetap dibatasi 12 jam oleh server.
  if (peran === 'layar')
    return (
      <div className="layar">
        <header className="atas"><Logo />{sinkron}<p className="pil">{PITA}</p><TombolTema />{tombolKeluar}</header>
        <main id="isi" tabIndex={-1}>{rute}</main>
      </div>
    );
  const halaman = pathname.startsWith('/pasien/') ? 'Data pasien' : pathname.startsWith('/lab/') ? 'Laboratorium' : pathname === '/status' ? 'Status sistem' : MENU.find((m) => pathname.startsWith(m.ke))?.label;
  return (
    <div className="rangka">
      <a className="lompat" href="#isi">Langsung ke isi</a>
      <aside>
        <Logo />
        <nav aria-label="Menu utama" className="menu">
          {menu.map((m) => <NavLink key={m.ke} to={m.ke}><Ikon nama={m.ikon} />{m.label}</NavLink>)}
          {peran === 'admin' && <NavLink to="/status"><Ikon nama="status" />Status sistem</NavLink>}
        </nav>
        {pantau.data && <DaftarPasien bed={pantau.data.bed} ke={['/observasi', '/lab', '/ringkasan-ronde'].find((x) => pathname.startsWith(x)) ?? '/pasien'} />}
        <div className="akun"><span>{saya?.nama || saya?.email}<span className="bantuan">{PERAN[peran]}</span></span>{tombolKeluar}</div>
      </aside>
      <div className="bidang">
        <header className="atas"><span className="jejak">{pantau.data?.nama ?? 'PANTAU ICU'} / <b>{halaman ?? 'Tidak ditemukan'}</b></span>{sinkron}<p className="pil">{PITA}</p><TombolTema /></header>
        <main id="isi" tabIndex={-1}>{rute}</main>
      </div>
      <JagaDiam habis={habis} />
    </div>
  );
}

function DaftarPasien({ bed, ke }: { bed: Bed[]; ke: string }) {
  const [cari, setCari] = useState('');
  const kata = cari.trim().toLowerCase();
  const isi = bed.filter((b) => b.pasien?.rawat_id);
  const cocok = isi.filter((b) => [b.kode, b.pasien?.nama, b.pasien?.no_rm, b.pasien?.inisial].some((t) => t?.toLowerCase().includes(kata)));
  return (
    <div className="daftar-pasien">
      <label className="cari"><Ikon nama="cari" /><input type="search" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari pasien atau bed" aria-label="Cari pasien atau bed" autoComplete="off" /></label>
      <nav aria-label="Pasien dirawat" className="menu">
        <p className="bantuan">Pasien dirawat, {isi.length} dari {bed.length} bed</p>
        {cocok.map((b) => <NavLink key={b.id} to={`${ke}/${b.pasien!.rawat_id}`}><b>{b.kode}</b>{b.pasien!.inisial}</NavLink>)}
        {!!kata && !cocok.length && <p role="status" className="bantuan">Tidak ada yang cocok</p>}
      </nav>
    </div>
  );
}
