import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Dialog({ judul, tutup, children }: { judul: string; tutup: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); tutup(); }}>
      <h2 id={id}>{judul}</h2>
      {children}
    </dialog>
  );
}
