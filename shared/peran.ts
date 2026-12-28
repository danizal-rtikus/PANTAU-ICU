export const PERAN = {
  admin: 'Admin sistem',
  intensivis: 'Intensivis / DPJP',
  dokter_jaga: 'Dokter jaga',
  perawat: 'Perawat ICU',
  kepala_ruang: 'Kepala ruang',
  profesi_lain: 'Farmasi, gizi, fisioterapi',
  mutu: 'Mutu / PPI',
  layar: 'Layar dinding',
} as const;

export type Peran = keyof typeof PERAN;
export const DAFTAR_PERAN = Object.keys(PERAN) as [Peran, ...Peran[]];

// Hanya mengatur menu yang tampil. Penjagaan sebenarnya ada di fungsi database.
export const MENU: { ke: string; label: string; peran: Peran[] }[] = [
  { ke: '/peta-unit', label: 'Peta unit', peran: ['intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang', 'profesi_lain', 'layar'] },
  { ke: '/observasi', label: 'Observasi', peran: ['intensivis', 'dokter_jaga', 'perawat'] },
  { ke: '/foto-ventilator', label: 'Foto ventilator', peran: ['intensivis', 'dokter_jaga', 'perawat'] },
  { ke: '/ringkasan-ronde', label: 'Ringkasan ronde', peran: ['intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang', 'profesi_lain'] },
  { ke: '/mutu', label: 'Mutu unit', peran: ['mutu', 'intensivis', 'kepala_ruang'] },
  { ke: '/pengguna', label: 'Pengguna', peran: ['admin'] },
  { ke: '/log-audit', label: 'Log audit', peran: ['admin'] },
];

export const menuUntuk = (peran: Peran) => MENU.filter((m) => m.peran.includes(peran));
