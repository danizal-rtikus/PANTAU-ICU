export function HalamanMenyusul({ judul, fase, isi }: { judul: string; fase: number; isi: string }) {
  return (
    <section className="kartu">
      <h1>{judul}</h1>
      <p>{isi} dibuat pada Fase {fase}.</p>
    </section>
  );
}
