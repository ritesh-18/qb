import { cn } from '@/lib/utils';

export type OrbState = 'off' | 'listening' | 'hearing' | 'thinking' | 'speaking';

const LABEL: Record<OrbState, (name: string) => string> = {
  off: () => 'Mic off',
  listening: () => 'Listening',
  hearing: () => "You're speaking",
  thinking: (n) => `${n} is thinking`,
  speaking: (n) => `${n} is speaking`,
};

/**
 * The interviewer's presence: a square ink frame, like a stamp. It fills with your mic level while you talk,
 * turns into a dashed, turning frame while the interviewer thinks, and shows bars while it speaks.
 */
export function VoiceOrb({ state, level, name, size = 'lg', textMode }: { state: OrbState; level: number; name: string; size?: 'sm' | 'lg'; textMode?: boolean }) {
  const big = size === 'lg';
  const fill = state === 'hearing' ? 0.35 + level * 0.65 : state === 'listening' ? level * 0.5 : 0;
  return (
    <div className="flex flex-col items-center gap-3" aria-live="polite">
      <div
        className={cn(
          'relative grid place-items-center rounded-[6px] border-2 transition-colors duration-300',
          big ? 'size-36' : 'size-20',
          state === 'off' && 'border-border text-muted-foreground',
          (state === 'listening' || state === 'hearing') && 'border-brand text-brand',
          state === 'thinking' && 'border-dashed border-foreground/60 text-foreground [animation:iv-turn_6s_linear_infinite]',
          state === 'speaking' && 'border-foreground text-foreground',
        )}
      >
        {/* mic level fill */}
        <span
          className="absolute inset-2 origin-bottom rounded-[3px] bg-brand/25 transition-transform duration-100"
          style={{ transform: `scaleY(${fill})` }}
        />
        {state === 'speaking' ? (
          <span className={cn('relative flex items-end', big ? 'h-12 gap-1.5' : 'h-7 gap-1')}>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={cn('origin-bottom rounded-[1px] bg-foreground', big ? 'w-2' : 'w-1')} style={{ height: '100%', animation: `iv-bar 900ms ${i * 110}ms ease-in-out infinite` }} />
            ))}
          </span>
        ) : (
          <span className={cn('relative font-display', big ? 'text-5xl' : 'text-2xl')} style={{ fontFamily: 'var(--font-display)' }}>
            {name.slice(0, 1)}
          </span>
        )}
      </div>
      <span className={cn('label', state === 'hearing' && '!text-brand')}>
        {state === 'off' && textMode ? 'Text interview' : LABEL[state](name)}
        {state === 'thinking' && <span className="[animation:blink_1s_steps(2)_infinite]">…</span>}
      </span>
    </div>
  );
}
