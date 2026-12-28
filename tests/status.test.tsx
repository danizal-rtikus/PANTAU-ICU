// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HalamanStatus } from '../src/pages/HalamanStatus';

function tampilkan() {
  const klien = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={klien}><HalamanStatus /></QueryClientProvider>);
}
const isi = { versi: '0.2.0', waktu: '2026-12-28T16:00:00.000Z', api: 'terhubung', supabase: 'terhubung' };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('menampilkan semua layanan terhubung', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ ...isi, database: 'terhubung' }));
  tampilkan();
  expect(await screen.findByText('Semua layanan terhubung')).toBeTruthy();
});
it('memberi petunjuk saat migrasi belum dijalankan', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ ...isi, database: 'perlu_migrasi' }));
  tampilkan();
  expect(await screen.findByText(/0001_cek_koneksi\.sql/)).toBeTruthy();
});
it('menampilkan API gagal saat server mati', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
  tampilkan();
  expect(await screen.findByText('Tidak terhubung')).toBeTruthy();
});
