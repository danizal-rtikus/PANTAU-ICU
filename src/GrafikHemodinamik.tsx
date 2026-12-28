import { useState } from 'react';
import { tandai, type Ambang } from '../shared/ambang';
import { hitungMap, JAM_MS, type BarisJam } from '../shared/observasi';
import { teksPukul } from './format';

const LEBAR = 1340, KIRI = 56, KANAN = 1188;
type Titik = { i: number; t: number; s: number | null; d: number | null; m: number | null; h: number | null };
type Kunci = 's' | 'd' | 'm' | 'h';

function sumbu(nilai: number[], bawah: number, atas: number, y0: number, y1: number) {
  const L = Math.min(bawah, Math.floor(Math.min(...nilai, bawah) / 20) * 20), H = Math.max(atas, Math.ceil(Math.max(...nilai, atas) / 20) * 20);
  const langkah = Math.ceil((H - L) / 80) * 20;
  const y = (v: number) => y1 - ((v - L) / (H - L)) * (y1 - y0);
  const garis: { v: number; y: number }[] = [];
  for (let v = L; v <= H; v += langkah) garis.push({ v, y: y(v) });
  return { y, garis };
}

// Jam yang kosong memutus garis, supaya data yang hilang tidak terlihat seperti tren.
export function potong(titik: Titik[], k: Kunci): Titik[][] {
  const hasil: Titik[][] = [];
  for (const p of titik) {
    if (p[k] === null) continue;
    const akhir = hasil.at(-1);
    if (akhir && akhir.at(-1)!.i === p.i - 1) akhir.push(p); else hasil.push([p]);
  }
  return hasil;
}

export function titikGrafik(baris: BarisJam[], akhir: number, rentang: number): Titik[] {
  const perJam = new Map(baris.map((b) => [Date.parse(b.jam), b.nilai]));
  return Array.from({ length: rentang + 1 }, (_, i) => {
    const t = akhir - (rentang - i) * JAM_MS, n = perJam.get(t) ?? {};
    const m = hitungMap(n.sistol, n.diastol);
    return { i, t, s: m === null ? null : (n.sistol as number), d: m === null ? null : (n.diastol as number), m, h: typeof n.hr === 'number' ? n.hr : null };
  });
}

export function GrafikHemodinamik({ baris, akhir, ambang }: { baris: BarisJam[]; akhir: number; ambang: Ambang }) {
  const acuan = ambang.butir.find((b) => b.kode === 'map')?.tb ?? null;
  const [rentang, setRentang] = useState(24);
  const [tunjuk, setTunjuk] = useState<number | null>(null);
  const titik = titikGrafik(baris, akhir, rentang);
  const td = titik.filter((p) => p.m !== null), hr = titik.filter((p) => p.h !== null);
  const A = sumbu(td.flatMap((p) => [p.s!, p.d!]), 40, 120, 30, 218), B = sumbu(hr.map((p) => p.h!), 80, 120, 262, 328);
  const X = (i: number) => KIRI + (i / rentang) * (KANAN - KIRI);
  const garis = (g: Titik[], k: Kunci, y: (v: number) => number) => g.map((p) => `${X(p.i).toFixed(1)},${y(p[k]!).toFixed(1)}`).join(' ');
  const ltd = td.at(-1), lhr = hr.at(-1);
  const baca = (tunjuk !== null ? titik[tunjuk] : undefined) ?? [...titik].reverse().find((p) => p.m !== null || p.h !== null);
  const teks = (p: Titik) => `${p.m === null ? 'TD kosong' : `TD ${p.s}/${p.d}, MAP ${p.m}`}, ${p.h === null ? 'HR kosong' : `HR ${p.h}`}`;
  const w = (KANAN - KIRI) / rentang;
  return (
    <section className="kartu penuh grafik" aria-labelledby="hemo">
      <div className="berjajar">
        <div>
          <h2 id="hemo">Grafik hemodinamik</h2>
          <p>{baca ? <><b>Pukul {teksPukul(baca.t)}.</b> {teks(baca)}</> : 'Belum ada tekanan darah atau HR pada rentang ini.'}</p>
        </div>
        <div role="group" aria-label="Rentang grafik" className="segmen">
          {[24, 8].map((r) => <button key={r} type="button" className={rentang === r ? '' : 'sekunder netral'} aria-pressed={rentang === r} onClick={() => { setRentang(r); setTunjuk(null); }}>{r} jam</button>)}
        </div>
      </div>
      {baca && (
        <>
          <div className="gulir-grafik">
            <svg viewBox={`0 0 ${LEBAR} 356`} role="img" aria-label={`Tekanan darah, MAP, dan HR ${rentang} jam. Terakhir pukul ${teksPukul(baca.t)}: ${teks(baca)}. Angka lengkap ada di lembar 24 jam.`} onPointerLeave={() => setTunjuk(null)}>
              <text x="0" y="14" className="g-judul">Tekanan darah (mmHg)</text>
              <text x="0" y="248" className="g-judul">HR (x/menit)</text>
              {[...A.garis, ...B.garis].map((g) => <g key={g.y}><line x1="44" x2="1200" y1={g.y} y2={g.y} className="g-garis" /><text x="36" y={g.y + 4} textAnchor="end">{g.v}</text></g>)}
              {potong(titik, 'm').map((g) => (
                <g key={g[0]!.i}>
                  <polygon points={`${garis(g, 's', A.y)} ${garis([...g].reverse(), 'd', A.y)}`} className="g-pita" />
                  <polyline points={garis(g, 's', A.y)} className="g-tepi" /><polyline points={garis(g, 'd', A.y)} className="g-tepi" />
                  <polyline points={garis(g, 'm', A.y)} className="g-map" />
                  {g.length === 1 && <><circle cx={X(g[0]!.i)} cy={A.y(g[0]!.m!)} r="4" className="g-titik-map" /><line x1={X(g[0]!.i)} x2={X(g[0]!.i)} y1={A.y(g[0]!.s!)} y2={A.y(g[0]!.d!)} className="g-tepi" /></>}
                </g>
              ))}
              {acuan !== null && <line x1="44" x2="1200" y1={A.y(acuan)} y2={A.y(acuan)} className="g-acuan" />}
              {td.filter((p) => tandai(ambang, 'map', p.m)?.tingkat === 'tindakan').map((p) => <circle key={p.i} cx={X(p.i)} cy={A.y(p.m!)} r="6" className="g-titik-luar" />)}
              {potong(titik, 'h').map((g) => <g key={g[0]!.i}><polyline points={garis(g, 'h', B.y)} className="g-hr" />{g.length === 1 && <circle cx={X(g[0]!.i)} cy={B.y(g[0]!.h!)} r="4" className="g-titik-hr" />}</g>)}
              {tunjuk !== null && <line x1={X(tunjuk)} x2={X(tunjuk)} y1="22" y2="332" className="g-tunjuk" />}
              {ltd && (
                <>
                  {!tandai(ambang, 'map', ltd.m) && <circle cx={X(ltd.i)} cy={A.y(ltd.m!)} r="6" className="g-titik-map" />}
                  <text x="1214" y={Math.min(A.y(ltd.s!), A.y(ltd.m!) - 17) + 5}>Sistol {ltd.s}</text>
                  <text x="1214" y={A.y(ltd.m!) + 5} className="g-label-map">MAP {ltd.m}</text>
                  <text x="1214" y={Math.max(A.y(ltd.d!), A.y(ltd.m!) + 17) + 5}>Diastol {ltd.d}</text>
                </>
              )}
              {lhr && <><circle cx={X(lhr.i)} cy={B.y(lhr.h!)} r="5.5" className="g-titik-hr" /><text x="1214" y={B.y(lhr.h!) + 5} className="g-label-hr">HR {lhr.h}</text></>}
              {titik.filter((p) => p.i % (rentang === 24 ? 2 : 1) === 0).map((p) => <text key={p.i} x={X(p.i)} y="352" textAnchor="middle">{teksPukul(p.t)}</text>)}
              {titik.map((p) => <rect key={p.i} x={X(p.i) - w / 2} y="20" width={w} height="314" fill="transparent" onPointerEnter={() => setTunjuk(p.i)} onPointerDown={() => setTunjuk(p.i)} />)}
            </svg>
          </div>
          <p className="bantuan">Area biru: rentang sistol sampai diastol. {acuan !== null && <>Garis putus dan titik merah: MAP ≤{acuan}{!ambang.disahkan && ', belum disahkan'}. </>}Garis terputus berarti jam itu belum diisi.</p>
        </>
      )}
    </section>
  );
}
