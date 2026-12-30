import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/** A typewriter wordmark with a blinking green cursor: "qbank▍". */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={cn('size-7', className)} aria-hidden>
      <rect x="0.5" y="0.5" width="27" height="27" rx="3" className="fill-foreground" />
      <text x="5" y="19.5" className="fill-background" style={{ font: '600 15px "IBM Plex Mono", monospace' }}>
        q
      </text>
      <rect x="16" y="8" width="5" height="12" className="fill-brand" />
    </svg>
  );
}

export function Logo({ to = '/', className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn('group flex items-center gap-2', className)} aria-label="qbank home">
      <span className="font-mono text-[17px] font-medium tracking-tight">
        qbank
        <span className="ml-px inline-block h-[15px] w-[7px] translate-y-[2px] bg-brand motion-safe:animate-[pulse_1.2s_steps(2)_infinite]" />
      </span>
    </Link>
  );
}
