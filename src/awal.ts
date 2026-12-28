import { z } from 'zod';

// Zod mencoba membuat fungsi dinamis untuk mempercepat validasi. Kebijakan keamanan (CSP) kita
// melarangnya, sehingga muncul galat di Console. Harus diimpor sebelum berkas lain.
z.config({ jitless: true });
