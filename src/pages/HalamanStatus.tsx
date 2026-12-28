import { useQuery } from '@tanstack/react-query';
import { statusSistem, type Keadaan, type StatusSistem } from '../../shared/status';

async function ambilStatus({ signal }: { signal: AbortSignal }): Promise<StatusSistem> {
  const res = await fetch('/api/health', { signal });
  if (!res.ok) throw new Error(`API menjawab ${res.status}`);
  return statusSistem.parse(await res.json());
}

const TEKS: Record<Keadaan, string> = {
  terhubung: 'Terhubung',
  perlu_migrasi: 'Perlu migrasi',
  belum_diatur: 'Belum diatur',
  gagal: 'Tidak terhubung',
};

const BANTUAN: Partial<Record<Keadaan, string>> = {
  perlu_migrasi: 'Jalankan supabase/migrations/0001_cek_koneksi.sql di SQL Editor Supabase.',
  belum_diatur: 'Isi SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY di pengaturan lingkungan.',
  gagal: 'Periksa koneksi internet, status proyek Supabase, dan kunci yang dipakai.',
};

function Baris({ nama, nilai }: { nama: string; nilai: Keadaan }) {
  return (
    <div className="baris">
      <dt>{nama}</dt>
      <dd>
        <span className={`lencana ${nilai === 'terhubung' ? 'baik' : 'masalah'}`}>{TEKS[nilai]}</span>
        {BANTUAN[nilai] && <span className="bantuan">{BANTUAN[nilai]}</span>}
      </dd>
    </div>
  );
}

export function HalamanStatus() {
  const { data, isPending, isError, isFetching, refetch } = useQuery({ queryKey: ['status'], queryFn: ambilStatus });
  const semuaBaik = !isError && data && [data.api, data.supabase, data.database].every((k) => k === 'terhubung');
  const judul = isPending ? 'Memeriksa sistem' : semuaBaik ? 'Semua layanan terhubung' : 'Ada layanan yang belum siap';

  return (
    <section className="kartu" aria-busy={isFetching}>
      <h1 role="status">{judul}</h1>
      {isPending ? (
        <div className="kerangka" aria-hidden="true"><i /><i /><i /></div>
      ) : isError ? (
        <dl><Baris nama="API" nilai="gagal" /></dl>
      ) : (
        <>
          <dl>
            <Baris nama="API" nilai={data.api} />
            <Baris nama="Supabase" nilai={data.supabase} />
            <Baris nama="Database" nilai={data.database} />
          </dl>
          <p className="catatan">
            Versi {data.versi}. Diperiksa pukul{' '}
            {new Date(data.waktu).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.
          </p>
        </>
      )}
      <button type="button" onClick={() => void refetch()} disabled={isFetching}>
        {isFetching ? 'Memeriksa' : 'Periksa lagi'}
      </button>
    </section>
  );
}
