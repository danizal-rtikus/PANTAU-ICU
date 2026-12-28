import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { petaUnit } from '../shared/pasien';
import { ambil, GalatPermintaan } from './api';
import { supabase } from './supabase';

const ditolak = (e: unknown) => e instanceof GalatPermintaan && (e.status === 401 || e.status === 403);

// Menjaga data unit tetap baru. Sinyal Supabase Realtime memicu muat ulang seketika.
// Selama sinyal tidak tersambung, nomor versi unit diperiksa tiap 3 detik.
export function usePantauUnit(id: string | undefined) {
  const klien = useQueryClient();
  const [tersambung, setTersambung] = useState(false);
  const peta = useQuery({
    queryKey: ['unit', id],
    queryFn: ({ signal }) => ambil(`/api/unit/${encodeURIComponent(id!)}`, petaUnit, signal),
    enabled: !!id,
    networkMode: 'always',
  });
  const versi = useQuery({
    queryKey: ['versi', id],
    queryFn: ({ signal }) => ambil(`/api/unit/${encodeURIComponent(id!)}/versi`, z.number(), signal),
    enabled: !!peta.data,
    refetchInterval: tersambung ? 30_000 : 3_000,
    staleTime: 0,
    retry: false,
    networkMode: 'always',
  });

  useEffect(() => {
    if (!supabase || !id) return;
    const klienSupabase = supabase;
    let batal = false;
    let kanal: ReturnType<typeof klienSupabase.channel> | undefined;
    void klienSupabase.realtime.setAuth().catch(() => undefined).then(() => {
      if (batal) return;
      kanal = klienSupabase
        .channel(`unit:${id}`, { config: { private: true } })
        .on('broadcast', { event: 'berubah' }, () => void klien.invalidateQueries({ queryKey: ['versi', id] }))
        .subscribe((s) => { if (!batal) setTersambung(s === 'SUBSCRIBED'); });
    });
    return () => {
      batal = true;
      setTersambung(false);
      if (kanal) void klienSupabase.removeChannel(kanal);
    };
  }, [id, klien]);

  const versiPeta = peta.data?.versi;
  const usang = versi.data !== undefined && versiPeta !== undefined && versi.data > versiPeta;
  useEffect(() => {
    if (!usang) return;
    for (const k of ['unit', 'rawat', 'keluar', 'observasi', 'lab', 'ronde', 'ambang']) void klien.invalidateQueries({ queryKey: [k] });
  }, [usang, versi.data, klien]);

  // Akses dicabut saat halaman terbuka: data lama tidak boleh tetap tampil.
  const tertolak = ditolak(versi.error) ? versi.error : ditolak(peta.error) ? peta.error : null;
  return {
    data: tertolak ? undefined : peta.data,
    galat: tertolak ?? (peta.data ? null : peta.error),
    memuat: peta.isPending && !!id,
    terputus: !!peta.data && !tertolak && (versi.isError || peta.isError),
    sinkron: Math.max(peta.dataUpdatedAt, versi.dataUpdatedAt),
    muatUlang: () => void peta.refetch(),
  };
}
export type PantauUnit = ReturnType<typeof usePantauUnit>;
