const JALUR = {
  peta: 'M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM10 10h5v5h-5z',
  observasi: 'M2 9h3l2-5 3 10 2-5h4',
  foto: 'M2 5h3l1-2h6l1 2h3v9H2zM9 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  ronde: 'M4 2h10v14H4zM7 6h4M7 9h4M7 12h2',
  mutu: 'M3 15V3M3 15h12M6 12V9M9 12V6M12 12V8',
  pengguna: 'M9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 15.5c.6-3 3-4.500 6-4.500s5.400 1.500 6 4.500',
  log: 'M9 16A7 7 0 1 0 9 2a7 7 0 0 0 0 14zM9 5v4l3 2',
  status: 'M3 4h12v4H3zM3 10h12v4H3zM6 6h.01M6 12h.01',
  terang: 'M9 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 1.500v1.500M9 15v1.500M1.500 9H3M15 9h1.500M3.700 3.700l1 1M13.300 13.300l1 1M3.700 14.300l1-1M13.300 4.700l1-1',
  gelap: 'M15 11A6.500 6.500 0 0 1 7 3a6.500 6.500 0 1 0 8 8z',
  ambang: 'M3 5h12M3 13h12M6 3v4M12 11v4',
  cari: 'M8 13A5 5 0 1 0 8 3a5 5 0 0 0 0 10zM12 12l4 4',
} as const;
export type NamaIkon = keyof typeof JALUR;

export const Ikon = ({ nama }: { nama: NamaIkon }) => (
  <svg className="ikon" aria-hidden="true" viewBox="0 0 18 18" width="18" height="18"><path d={JALUR[nama]} /></svg>
);
