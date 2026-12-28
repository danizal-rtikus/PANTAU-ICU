// Menggagalkan build bila ada kunci rahasia atau berkas yang berisiko memuat data pasien.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const LEWATI = new Set(['node_modules', 'dist', '.git', '.vercel']);
const POLA = [
  ['kunci rahasia Supabase', /sb_secret_[A-Za-z0-9_-]{10,}/],
  ['token JWT', /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\./],
  ['kunci privat', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['kunci API', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['kata sandi database', /postgres(?:ql)?:\/\/[^\s:/]+:[^\s@[\]]+@/],
];
const EKSTENSI_DATA = new Set(['.xlsx', '.xls', '.csv', '.pdf', '.jpg', '.jpeg', '.heic', '.docx']);

function telusuri(folder) {
  return readdirSync(folder).flatMap((nama) => {
    if (LEWATI.has(nama)) return [];
    const jalur = join(folder, nama);
    return statSync(jalur).isDirectory() ? telusuri(jalur) : [jalur];
  });
}

// Di repo Git, periksa berkas yang akan ikut ter-commit. Di luar itu, periksa semua kecuali .env lokal.
function daftarBerkas() {
  if (existsSync('.git')) {
    try {
      const keluaran = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' });
      return keluaran.split('\0').filter((f) => f && existsSync(f));
    } catch {
      // git tidak tersedia, lanjut ke pemeriksaan folder
    }
  }
  return telusuri('.').filter((f) => !/^\.env(?!\.example)/.test(f));
}

const temuan = [];
for (const berkas of daftarBerkas()) {
  if (/(^|[\\/])\.env(?!\.example$)/.test(berkas)) temuan.push(`${berkas}: berkas .env tidak boleh masuk repo`);
  if (EKSTENSI_DATA.has(extname(berkas).toLowerCase())) {
    temuan.push(`${berkas}: jenis berkas ini bisa memuat data pasien`);
    continue;
  }
  const isi = readFileSync(berkas, 'utf8');
  for (const [nama, pola] of POLA) if (pola.test(isi)) temuan.push(`${berkas}: ditemukan ${nama}`);
}

if (temuan.length) {
  console.error('Pemeriksaan gagal:\n- ' + temuan.join('\n- '));
  process.exit(1);
}
console.log('Tidak ada kunci rahasia atau berkas data pasien.');
