import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.SUPABASE_URL;
const kunci = import.meta.env.SUPABASE_PUBLISHABLE_KEY;

// Dipakai hanya untuk login. Data selalu lewat API.
// Sesi disimpan per tab, sehingga menutup tab di komputer bersama mengakhiri sesi.
export const supabase =
  url && kunci
    ? createClient(url, kunci, {
        auth: { storage: window.sessionStorage, storageKey: 'pantau-icu-sesi', detectSessionInUrl: false },
      })
    : null;
