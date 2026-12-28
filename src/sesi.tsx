import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { saya as skemaSaya, type KejadianSesi, type Saya } from '../shared/akun';
import { ambil, GalatPermintaan, simpan } from './api';
import { supabase } from './supabase';

type Tahap = 'memuat' | 'keluar' | 'verifikasi' | 'masuk';
type IsiSesi = {
  tahap: Tahap;
  saya: Saya | undefined;
  galat: unknown;
  muatUlang: () => void;
  keluar: (sebab?: KejadianSesi) => Promise<void>;
  pesan: string;
};

const Konteks = createContext<IsiSesi | null>(null);

export function useSesi(): IsiSesi {
  const v = useContext(Konteks);
  if (!v) throw new Error('useSesi dipakai di luar PenyediaSesi');
  return v;
}

export function bacaAal(token: string): string | undefined {
  try {
    const isi = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(isi)) as { aal?: string }).aal;
  } catch {
    return undefined;
  }
}

export function PenyediaSesi({ children }: { children: ReactNode }) {
  const [sesi, setSesi] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [pesan, setPesan] = useState('');
  const klien = useQueryClient();

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_kejadian, s) => setSesi(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const aal = sesi ? bacaAal(sesi.access_token) : undefined;
  const profil = useQuery({
    queryKey: ['saya', sesi?.user.id, aal],
    queryFn: ({ signal }) => ambil('/api/saya', skemaSaya, signal),
    enabled: !!sesi,
  });

  const keluar = useCallback(
    async (sebab: KejadianSesi = 'keluar') => {
      await simpan('/api/sesi', 'POST', { kejadian: sebab }).catch(() => undefined);
      setPesan(sebab === 'keluar_otomatis' ? 'Anda dikeluarkan otomatis karena tidak ada aktivitas.' : '');
      // Lingkup "local" tidak memutus sesi pengguna yang sama di perangkat lain.
      await supabase?.auth.signOut({ scope: 'local' });
      klien.clear();
    },
    [klien],
  );

  // Verifikasi dua langkah hanya diminta bila sakelarnya menyala di database.
  const perluMfa = !!profil.data?.wajib_mfa && !profil.data.sesi_sah && aal !== 'aal2';
  const bolehMasuk = !!profil.data?.aktif && profil.data.sesi_sah;
  const idSesi = bolehMasuk ? sesi?.user.id : undefined;
  useEffect(() => {
    if (idSesi) void simpan('/api/sesi', 'POST', { kejadian: 'masuk' }).catch(() => undefined);
  }, [idSesi]);

  // Sesi ditolak server atau melewati 12 jam: minta masuk lagi.
  const kedaluwarsa =
    (profil.error instanceof GalatPermintaan && profil.error.status === 401) || (profil.data && !profil.data.sesi_sah && !perluMfa);
  useEffect(() => {
    if (!kedaluwarsa) return;
    setPesan('Sesi berakhir. Silakan masuk lagi.');
    void supabase?.auth.signOut({ scope: 'local' }).then(() => klien.clear());
  }, [kedaluwarsa, klien]);

  const tahap: Tahap = sesi === undefined ? 'memuat' : !sesi ? 'keluar' : perluMfa ? 'verifikasi' : 'masuk';
  return (
    <Konteks.Provider value={{ tahap, saya: profil.data, galat: profil.error, muatUlang: () => void profil.refetch(), keluar, pesan }}>
      {children}
    </Konteks.Provider>
  );
}
