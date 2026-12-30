import { useEffect, useState } from 'react';

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

/** A braille spinner, like a CLI. */
export function Spinner({ className }: { className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % FRAMES.length), 80);
    return () => clearInterval(t);
  }, []);
  return (
    <span className={className} aria-hidden>
      {FRAMES[i]}
    </span>
  );
}

/** Seconds since mount, for "running… 3.2s". */
export function useElapsed(running: boolean): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    const start = performance.now();
    const t = setInterval(() => setMs(performance.now() - start), 100);
    return () => clearInterval(t);
  }, [running]);
  return ms;
}
