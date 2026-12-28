import { useInfiniteQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { barisLog, type BarisLog } from '../../shared/akun';
import { PERAN, type Peran } from '../../shared/peran';
import { ambil, pesanGalat } from '../api';
import { KOLOM_PASIEN } from '../format';

const TINDAKAN: Record<BarisLog['tindakan'], string> = { masuk: 'Masuk', keluar: 'Keluar', lihat: 'Melihat', ubah: 'Mengubah', ditolak: 'Ditolak' };
const OBJEK: Record<string, string> = { sesi: 'Sesi', unit: 'Unit', pengguna: 'Pengguna', daftar_pengguna: 'Daftar pengguna', log_audit: 'Log audit', pengaturan: 'Pengaturan', pasien: 'Pasien', bed: 'Bed', observasi: 'Observasi', lab: 'Hasil lab', ronde: 'Ronde', ambang: 'Ambang', pasien_keluar: 'Pasien keluar' };
const KOLOM: Record<string, string> = { ...KOLOM_PASIEN, peran: 'Peran', aktif: 'Aktif', unit: 'Unit' };

const teks = (v: unknown): string =>
  v === null || v === '' || (Array.isArray(v) && !v.length) ? 'kosong'
  : typeof v === 'boolean' ? (v ? 'ya' : 'tidak')
  : Array.isArray(v) ? v.join(', ')
  : PERAN[v as Peran] ?? String(v);

export function ringkas(b: BarisLog): string[] {
  const { sebelum, sesudah, sebab, keterangan, kolom } = b.rincian as { kolom?: string[]; sebelum?: Record<string, unknown>; sesudah?: Record<string, unknown>; sebab?: string; keterangan?: string };
  if (sebelum && sesudah)
    return Object.keys(sesudah)
      .filter((k) => JSON.stringify(sebelum[k]) !== JSON.stringify(sesudah[k]))
      .map((k) => `${KOLOM[k] ?? k}: ${teks(sebelum[k])} menjadi ${teks(sesudah[k])}`);
  return [sebab, keterangan, kolom?.map((k) => KOLOM[k] ?? k).join(', ')].filter((x): x is string => !!x);
}

const waktu = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Jakarta' });

export function HalamanLog() {
  const q = useInfiniteQuery({
    queryKey: ['log'],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) => ambil(`/api/log${pageParam ? `?sebelum=${pageParam}` : ''}`, z.array(barisLog), signal),
    getNextPageParam: (h) => (h.length === 50 ? h[h.length - 1]!.id : undefined),
    staleTime: 0,
  });
  return (
    <section className="kartu lebar" aria-busy={q.isFetching}>
      <h1>Log audit</h1>
      <p className="catatan polos">Setiap masuk, akses, dan perubahan tercatat. Log tidak dapat diubah dari aplikasi. Waktu dalam WIB.</p>
      {q.isPending ? (
        <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
      ) : q.isError ? (
        <><p role="alert" className="galat">{pesanGalat(q.error)}</p><button type="button" onClick={() => void q.refetch()}>Coba lagi</button></>
      ) : (
        <>
          <div className="gulir">
            <table>
              <thead><tr><th scope="col">Waktu</th><th scope="col">Pelaku</th><th scope="col">Tindakan</th><th scope="col">Objek</th><th scope="col">Rincian</th></tr></thead>
              <tbody>
                {q.data.pages.flat().map((b) => (
                  <tr key={b.id}>
                    <td className="rapat">{waktu.format(new Date(b.waktu))}</td>
                    <td>{b.pelaku_nama}</td>
                    <td><span className={b.tindakan === 'ditolak' ? 'lencana masalah' : ''}>{TINDAKAN[b.tindakan]}</span></td>
                    <td>{OBJEK[b.objek] ?? b.objek}{b.objek_nama && `, ${b.objek_nama}`}</td>
                    <td>{ringkas(b).map((r) => <div key={r}>{r}</div>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="aksi">
            {q.hasNextPage && <button type="button" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage}>Muat yang lebih lama</button>}
            <button type="button" className="sekunder" onClick={() => void q.refetch()} disabled={q.isFetching}>Perbarui</button>
          </div>
        </>
      )}
    </section>
  );
}
