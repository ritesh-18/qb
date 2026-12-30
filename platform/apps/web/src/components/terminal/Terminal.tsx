import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './Spinner';

export type Tone = 'out' | 'dim' | 'ok' | 'fail' | 'warn' | 'em' | 'in';
export interface Line {
  id: number;
  tone: Tone;
  text: ReactNode;
}

export interface TermApi {
  /** Print one or more lines (strings or [tone, text] pairs). */
  print: (...items: (string | [Tone, ReactNode])[]) => void;
  sleep: (ms: number) => Promise<void>;
  clear: () => void;
  /** Show a spinner line with a label while `work` runs; returns its result. */
  spin: <T>(label: string, work: () => Promise<T>) => Promise<T>;
}

export type CommandFn = (args: string[], t: TermApi) => void | Promise<void>;

export interface TerminalHandle {
  /** Type a command visibly (character by character), then run it. */
  type: (cmd: string, opts?: { cps?: number }) => Promise<void>;
  run: (cmd: string) => Promise<void>;
  focus: () => void;
  busy: () => boolean;
}

const TONE: Record<Tone, string> = {
  out: 'text-foreground',
  dim: 'text-muted-foreground',
  ok: 'text-pass',
  fail: 'text-fail',
  warn: 'text-warning',
  em: 'font-medium text-foreground',
  in: 'text-foreground',
};

let uid = 0;

/** Longest command a person can type or paste. Keeps a 1,000-line paste from freezing the page. */
export const MAX_INPUT = 50;
/** Newlines and control characters out, capped at MAX_INPUT. */
export function cleanInput(v: string): string {
  return v.replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_INPUT);
}

/**
 * A small interactive terminal: prompt, history (↑/↓), Tab completion, typed-out scripts,
 * streamed output and spinners. Commands are plain async functions.
 */
export const Terminal = forwardRef<
  TerminalHandle,
  {
    commands: Record<string, CommandFn>;
    prompt?: string;
    title?: ReactNode;
    meta?: ReactNode;
    className?: string;
    bodyClassName?: string;
    autoFocus?: boolean;
    onUnknown?: (cmd: string, t: TermApi) => void;
    /** Lines shown before anything is typed, so the terminal is never empty. */
    welcome?: (string | [Tone, ReactNode])[];
  }
>(function Terminal({ commands, prompt = '~/practice $', title, meta, className, bodyClassName, autoFocus, onUnknown, welcome }, ref) {
  const [lines, setLines] = useState<Line[]>(() =>
    (welcome ?? []).map((it) => (typeof it === 'string' ? { id: ++uid, tone: 'out' as Tone, text: it } : { id: ++uid, tone: it[0], text: it[1] })),
  );
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [spin, setSpin] = useState<string | null>(null);
  const history = useRef<string[]>([]);
  const hIndex = useRef(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const alive = useRef(true);
  // Set on every mount: React StrictMode mounts, unmounts and mounts again in development.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const push = useCallback((items: (string | [Tone, ReactNode])[]) => {
    setLines((ls) => [...ls.slice(-300), ...items.map((it) => (typeof it === 'string' ? { id: ++uid, tone: 'out' as Tone, text: it } : { id: ++uid, tone: it[0], text: it[1] }))]);
  }, []);

  const api: TermApi = {
    print: (...items) => push(items),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    clear: () => setLines([]),
    spin: async (label, work) => {
      setSpin(label);
      try {
        return await work();
      } finally {
        if (alive.current) setSpin(null);
      }
    },
  };

  // Keep the newest line in view.
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, spin, input]);

  const run = useCallback(
    async (raw: string) => {
      const cmd = cleanInput(raw).trim();
      push([['in', <><span className="text-muted-foreground">{prompt}</span> {cmd}</>]]);
      if (!cmd) return;
      history.current = [cmd, ...history.current.filter((h) => h !== cmd)].slice(0, 50);
      hIndex.current = -1;
      const [name, ...args] = cmd.split(/\s+/);
      const fn = commands[name!.toLowerCase()];
      busyRef.current = true;
      setBusy(true);
      try {
        if (fn) await fn(args, api);
        else if (onUnknown) onUnknown(cmd, api);
        else push([['fail', `command not found: ${name}`], ['dim', 'type "help" to see what works']]);
      } catch (e) {
        push([['fail', `error: ${(e as Error).message}`]]);
      } finally {
        busyRef.current = false;
        if (alive.current) setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commands, prompt, push],
  );

  useImperativeHandle(ref, () => ({
    run,
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    busy: () => busyRef.current,
    type: async (cmd, opts) => {
      if (busyRef.current) return;
      const delay = 1000 / (opts?.cps ?? 22);
      busyRef.current = true;
      setTyping(true);
      try {
        for (let i = 1; i <= cmd.length; i++) {
          if (!alive.current) return;
          setInput(cmd.slice(0, i));
          await new Promise((r) => setTimeout(r, delay * (0.6 + Math.random() * 0.8)));
        }
        await new Promise((r) => setTimeout(r, 220));
      } finally {
        busyRef.current = false;
        if (alive.current) {
          setTyping(false);
          setInput('');
        }
      }
      if (alive.current) await run(cmd);
    },
  }));

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (busyRef.current) return;
      const v = input;
      setInput('');
      void run(v);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const h = history.current;
      if (!h.length) return;
      hIndex.current = Math.min(hIndex.current + 1, h.length - 1);
      setInput(h[hIndex.current]!);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      hIndex.current = Math.max(hIndex.current - 1, -1);
      setInput(hIndex.current === -1 ? '' : history.current[hIndex.current]!);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const matches = Object.keys(commands).filter((c) => c.startsWith(input.trim().toLowerCase()));
      if (matches.length === 1) setInput(matches[0] + ' ');
      else if (matches.length > 1) push([['in', <><span className="text-muted-foreground">{prompt}</span> {input}</>], ['dim', matches.join('   ')]]);
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  return (
    <div
      className={cn('term flex flex-col overflow-hidden rounded-[3px] border border-foreground/80 bg-card', className)}
      onMouseUp={() => {
        // Click anywhere to type (but keep text selection working).
        if (!window.getSelection()?.toString()) inputRef.current?.focus({ preventScroll: true });
      }}
    >
      {(title || meta) && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2 text-[11px] text-muted-foreground">
          <span className="truncate">{title}</span>
          <span className="hidden shrink-0 sm:inline">{meta}</span>
        </div>
      )}
      <div ref={bodyRef} className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-3 scroll-thin', bodyClassName)} role="log" aria-live="polite">
        {lines.map((l) => (
          <div key={l.id} className={cn('animate-line-in whitespace-pre-wrap break-words', TONE[l.tone])}>
            {l.text}
          </div>
        ))}
        {spin && (
          <div className="text-ink-2">
            <Spinner className="mr-2 text-brand" />
            {spin}
          </div>
        )}
        <label className={cn('flex items-baseline gap-2', busy && !typing && 'invisible')}>
          <span className="shrink-0 text-muted-foreground">{prompt}</span>
          <span className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={input}
              maxLength={MAX_INPUT}
              onChange={(e) => !busyRef.current && !typing && setInput(cleanInput(e.target.value))}
              onPaste={(e) => {
                // Take the first line only, and never more than MAX_INPUT characters in total.
                e.preventDefault();
                if (busyRef.current) return;
                const raw = e.clipboardData.getData('text') ?? '';
                const firstLine = raw.split(/\r?\n/)[0] ?? '';
                const el = e.currentTarget;
                const start = el.selectionStart ?? input.length;
                const end = el.selectionEnd ?? input.length;
                const next = cleanInput(input.slice(0, start) + firstLine + input.slice(end));
                setInput(next);
                if (raw.length > firstLine.length || (input.slice(0, start) + firstLine + input.slice(end)).length > MAX_INPUT) {
                  push([['dim', `paste trimmed: commands are one line, at most ${MAX_INPUT} characters`]]);
                }
              }}
              onKeyDown={onKey}
              autoFocus={autoFocus}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              aria-label="Terminal input"
              className="peer w-full bg-transparent text-foreground caret-transparent outline-none"
            />
            {/* Block cursor drawn after the text (the native caret is hidden). */}
            <span aria-hidden className="pointer-events-none absolute left-0 top-0 whitespace-pre text-transparent">
              {input}
              <span className="inline-block h-[1.1em] w-[0.6em] translate-y-[0.18em] animate-blink bg-brand peer-focus:animate-blink" />
            </span>
          </span>
        </label>
      </div>
    </div>
  );
});
