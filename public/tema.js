// Dijalankan sebelum halaman tampil supaya tema gelap tidak berkedip putih.
// Bawaan selalu terang, tidak mengikuti pengaturan Windows.
try {
  if (localStorage.getItem('pantau-icu-tema') === 'gelap') document.documentElement.dataset.tema = 'gelap';
} catch {
  // Penyimpanan browser diblokir: tetap terang.
}
