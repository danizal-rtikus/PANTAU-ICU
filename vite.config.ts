import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Hanya dua nilai ini yang masuk ke kode browser. Keduanya memang boleh dilihat publik.
  envPrefix: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 20_000, hookTimeout: 30_000 },
});
