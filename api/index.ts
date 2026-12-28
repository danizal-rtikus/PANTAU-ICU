import { buatApp } from '../server/app.js';

export default buatApp({
  url: process.env.SUPABASE_URL,
  kunci: process.env.SUPABASE_PUBLISHABLE_KEY,
});
