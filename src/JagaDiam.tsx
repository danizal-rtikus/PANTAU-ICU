import { useEffect, useRef, useState } from 'react';
import { Dialog } from './Dialog';

export const BATAS_DIAM_MS = 15 * 60_000;
export const PERINGATAN_MS = 60_000;

export function JagaDiam({ habis }: { habis: () => void }) {
  const terakhir = useRef(Date.now());
  const [sisa, setSisa] = useState<number | null>(null);
  const tampil = sisa !== null;

  useEffect(() => {
    // Saat peringatan tampil, hanya tombol "Tetap masuk" yang memperpanjang sesi.
    if (tampil) return;
    const catat = () => { terakhir.current = Date.now(); };
    const daftar = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    daftar.forEach((k) => window.addEventListener(k, catat, { passive: true }));
    return () => daftar.forEach((k) => window.removeEventListener(k, catat));
  }, [tampil]);

  useEffect(() => {
    let selesai = false;
    const t = setInterval(() => {
      const s = BATAS_DIAM_MS - (Date.now() - terakhir.current);
      if (s <= 0 && !selesai) {
        selesai = true;
        habis();
      } else setSisa(s <= PERINGATAN_MS ? Math.max(0, Math.ceil(s / 1000)) : null);
    }, 1000);
    return () => clearInterval(t);
  }, [habis]);

  if (sisa === null) return null;
  const lanjut = () => { terakhir.current = Date.now(); setSisa(null); };
  return (
    <Dialog judul="Masih di sini?" tutup={lanjut}>
      <p>Anda akan keluar otomatis dalam {sisa} detik karena tidak ada aktivitas.</p>
      <div className="aksi"><button type="button" onClick={lanjut} autoFocus>Tetap masuk</button></div>
    </Dialog>
  );
}
