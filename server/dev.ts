import { buatApp } from './app.js';

const port = 8787;
buatApp({ url: process.env.SUPABASE_URL, kunci: process.env.SUPABASE_PUBLISHABLE_KEY }).listen(port, () => {
  console.log(`API berjalan di http://localhost:${port}/api/health`);
});
