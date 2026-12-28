// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BarisLog } from '../shared/akun';
import { menuUntuk } from '../shared/peran';
import { BATAS_DIAM_MS, JagaDiam } from '../src/JagaDiam';
import { ringkas } from '../src/pages/HalamanLog';
import { pesanVerifikasi } from '../src/pages/HalamanVerifikasi';
import { TombolTema } from '../src/TombolTema';
import { bacaAal } from '../src/sesi';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('menampilkan menu sesuai peran', () => {
  const label = (p: Parameters<typeof menuUntuk>[0]) => menuUntuk(p).map((m) => m.label);
  expect(label('admin')).toEqual(['Pengguna', 'Log audit']);
  expect(label('layar')).toEqual(['Peta unit']);
  expect(label('perawat')).toEqual(['Peta unit', 'Observasi', 'Foto ventilator', 'Ringkasan ronde']);
});
it('membaca tingkat verifikasi dari token', () => {
  const t = (o: object) => `a.${btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}.c`;
  expect(bacaAal(t({ aal: 'aal2' }))).toBe('aal2');
  expect(bacaAal('rusak')).toBeUndefined();
});
it('meringkas perubahan pada log', () => {
  const rincian = { sebelum: { peran: null, aktif: false, unit: [] }, sesudah: { peran: 'perawat', aktif: true, unit: [] } };
  expect(ringkas({ rincian } as unknown as BarisLog)).toEqual(['Peran: kosong menjadi Perawat ICU', 'Aktif: tidak menjadi ya']);
});
describe('keluar otomatis', () => {
  it('memperingatkan lalu mengeluarkan satu kali', () => {
    vi.useFakeTimers();
    const habis = vi.fn();
    render(<JagaDiam habis={habis} />);
    act(() => { vi.advanceTimersByTime(BATAS_DIAM_MS - 120_000); });
    expect(screen.queryByText('Masih di sini?')).toBeNull();
    act(() => { vi.advanceTimersByTime(70_000); });
    expect(screen.getByText('Masih di sini?')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(habis).toHaveBeenCalledTimes(1);
  });
  it('diperpanjang oleh aktivitas', () => {
    vi.useFakeTimers();
    const habis = vi.fn();
    render(<JagaDiam habis={habis} />);
    act(() => { vi.advanceTimersByTime(BATAS_DIAM_MS / 2); });
    act(() => { window.dispatchEvent(new Event('keydown')); });
    act(() => { vi.advanceTimersByTime(BATAS_DIAM_MS / 2 + 60_000); });
    expect(habis).not.toHaveBeenCalled();
  });
});

it('membedakan penyebab verifikasi gagal', () => {
  expect(pesanVerifikasi({ status: 422, code: 'mfa_verification_failed' }, true)).toMatch(/baru dipindai/);
  expect(pesanVerifikasi({ status: 422, code: 'mfa_verification_failed' }, false)).toMatch(/kode terbaru/);
  expect(pesanVerifikasi({ status: 404, code: 'mfa_factor_not_found' }, true)).toMatch(/Muat ulang/);
  expect(pesanVerifikasi({ status: 429 }, true)).toMatch(/Terlalu banyak/);
});

it('mengganti tema dan menyimpan pilihannya', () => {
  render(<TombolTema />);
  fireEvent.click(screen.getByRole('button', { name: 'Mode gelap' }));
  expect([document.documentElement.dataset.tema, localStorage.getItem('pantau-icu-tema')]).toEqual(['gelap', 'gelap']);
  fireEvent.click(screen.getByRole('button', { name: 'Mode terang' }));
  expect([document.documentElement.dataset.tema, localStorage.getItem('pantau-icu-tema')]).toEqual(['terang', 'terang']);
});
