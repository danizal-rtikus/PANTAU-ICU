const zona = 'Asia/Jakarta';
const penuh = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: zona });
const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const jam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: zona });

export const teksWaktu = (v: string) => penuh.format(new Date(v));
const pendek = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: zona });
export const teksWaktuPendek = (v: string | number) => pendek.format(new Date(v)).replace(',', '');
export const teksTanggal = (v: string) => tanggal.format(new Date(`${v}T00:00:00Z`));
export const teksJam = (v: number) => jam.format(new Date(v));

const jamSaja = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: zona });
export const teksPukul = (v: number | string) => jamSaja.format(new Date(v));
export const teksAngka = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 3 });
export const teksTanda = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + teksAngka(Math.abs(v));
export function geserHari(hari: string, n: number): string {
  const d = new Date(`${hari}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Kolom waktu selalu WIB, apa pun zona waktu komputernya.
export const keIsian = (v: string | Date) => new Date(v).toLocaleString('sv-SE', { timeZone: zona }).slice(0, 16).replace(' ', 'T');
// Bila isian tidak diubah, kirim nilai aslinya supaya detiknya tidak hilang.
export const dariIsian = (v: string, awal: string) =>
  v === keIsian(awal) ? awal : /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? new Date(`${v.slice(0, 16)}:00+07:00`).toISOString() : '';

export const angka = (v: string) => (v.trim() === '' ? null : Number(v.trim().replace(',', '.')));

export const KOLOM_PASIEN: Record<string, string> = {
  no_rm: 'Nomor RM', nama: 'Nama', tanggal_lahir: 'Tanggal lahir', jenis_kelamin: 'Jenis kelamin', diagnosis: 'Diagnosis',
  dpjp: 'DPJP', alergi: 'Alergi', bb: 'Berat badan', tb: 'Tinggi badan', masuk: 'Waktu masuk',
};
export function nilaiKolom(kolom: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'kosong';
  if (kolom === 'masuk') return teksWaktu(String(v));
  if (kolom === 'tanggal_lahir') return teksTanggal(String(v));
  if (kolom === 'jenis_kelamin') return v === 'L' ? 'Laki-laki' : 'Perempuan';
  return typeof v === 'number' ? v.toLocaleString('id-ID') : String(v);
}
