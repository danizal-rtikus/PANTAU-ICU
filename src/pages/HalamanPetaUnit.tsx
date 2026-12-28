import { useQuery } from '@tanstack/react-query';
import { Navigate, NavLink, useParams } from 'react-router';
import { unit as skemaUnit } from '../../shared/akun';
import { ambil, pesanGalat } from '../api';
import { useSesi } from '../sesi';

export function HalamanPetaUnit() {
  const { id } = useParams();
  const { saya } = useSesi();
  const daftar = saya?.unit ?? [];
  const q = useQuery({
    queryKey: ['unit', id],
    queryFn: ({ signal }) => ambil(`/api/unit/${encodeURIComponent(id!)}`, skemaUnit, signal),
    enabled: !!id,
    retry: false,
  });

  if (!id && daftar[0]) return <Navigate to={`/peta-unit/${daftar[0].id}`} replace />;
  return (
    <section className="kartu" aria-busy={q.isFetching}>
      {daftar.length > 1 && (
        <nav className="pilihan" aria-label="Pilih unit">
          {daftar.map((u) => <NavLink key={u.id} to={`/peta-unit/${u.id}`}>{u.nama}</NavLink>)}
        </nav>
      )}
      {!id ? (
        <><h1>Belum ada unit</h1><p>Minta admin menambahkan unit tugas Anda.</p></>
      ) : q.isPending ? (
        <div className="kerangka" aria-hidden="true"><i /><i /></div>
      ) : q.isError ? (
        <><h1>Unit tidak dapat dibuka</h1><p role="alert">{pesanGalat(q.error)}</p></>
      ) : (
        <><h1>{q.data.nama}</h1><p>Peta 10 bed dibuat pada Fase 3.</p></>
      )}
    </section>
  );
}
