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
export const MENU: { ke: string; ikon: 'peta' | 'observasi' | 'foto' | 'ronde' | 'mutu' | 'pengguna' | 'log' | 'ambang'; label: string; peran: Peran[] }[] = [
  { ke: '/peta-unit', ikon: 'peta', label: 'Peta unit', peran: ['intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang', 'profesi_lain', 'layar'] },
  { ke: '/observasi', ikon: 'observasi', label: 'Observasi', peran: ['intensivis', 'dokter_jaga', 'perawat'] },
  { ke: '/foto-ventilator', ikon: 'foto', label: 'Foto ventilator', peran: ['intensivis', 'dokter_jaga', 'perawat'] },
  { ke: '/ringkasan-ronde', ikon: 'ronde', label: 'Ringkasan ronde', peran: ['intensivis', 'dokter_jaga', 'perawat', 'kepala_ruang', 'profesi_lain'] },
  { ke: '/ambang', ikon: 'ambang', label: 'Ambang', peran: ['intensivis', 'dokter_jaga', 'kepala_ruang'] },
  { ke: '/mutu', ikon: 'mutu', label: 'Mutu unit', peran: ['mutu', 'intensivis', 'kepala_ruang'] },
  { ke: '/pengguna', ikon: 'pengguna', label: 'Pengguna', peran: ['admin'] },
  { ke: '/log-audit', ikon: 'log', label: 'Log audit', peran: ['admin'] },
];

export const menuUntuk = (peran: Peran) => MENU.filter((m) => m.peran.includes(peran));
