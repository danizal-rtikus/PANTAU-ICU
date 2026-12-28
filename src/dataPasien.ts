import { useQuery } from '@tanstack/react-query';
import { lembarLab, lembarObservasi } from '../shared/observasi';
import { dataRonde } from '../shared/ronde';
import { ambil } from './api';

const alamat = (id: string, x: string) => `/api/rawat/${encodeURIComponent(id)}/${x}`;

export const useObservasi = (id: string, hari: string | null = null) =>
  useQuery({
    queryKey: ['observasi', id, hari],
    queryFn: ({ signal }) => ambil(`${alamat(id, 'observasi')}${hari ? `?hari=${hari}` : ''}`, lembarObservasi, signal),
    networkMode: 'always',
    // Selama hari lain dimuat, lembar lama pasien yang sama tetap terlihat.
    placeholderData: (lama) => (lama?.rawat_id === id ? lama : undefined),
    // Jam baru muncul sendiri tanpa memuat ulang halaman.
    refetchInterval: 60_000,
  });
export const useLab = (id: string) =>
  useQuery({ queryKey: ['lab', id], queryFn: ({ signal }) => ambil(alamat(id, 'lab'), lembarLab, signal), networkMode: 'always' });
export const useRonde = (id: string) =>
  useQuery({ queryKey: ['ronde', id], queryFn: ({ signal }) => ambil(alamat(id, 'ronde'), dataRonde, signal), networkMode: 'always' });
