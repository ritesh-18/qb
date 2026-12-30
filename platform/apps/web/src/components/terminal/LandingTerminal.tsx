import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router';
import { ALL_TRACKS } from '@/lib/tracks';
import { useTheme } from '@/hooks/useTheme';
import { Terminal, type CommandFn, type TermApi, type TerminalHandle } from './Terminal';

const SAMPLE: Record<string, { title: string; levels: [string, string, number, number][]; fail?: [string, string] }> = {
  'sde/001-lru-cache': {
    title: 'LRU Cache',
    levels: [
      ['L1', 'the basic cache', 6, 6],
      ['L2', 'expiry (TTL)', 6, 6],
      ['L3', 'production touches', 4, 5],
    ],
    fail: ['purgeExpired() returns early when no key has a TTL', 'expected 41.2 ms to be less than 5 ms'],
  },
  'dsa/001-two-sum': {
    title: 'Two Sum',
    levels: [
      ['L1', 'one pair', 5, 5],
      ['L2', 'all pairs, no duplicates', 4, 4],
      ['L3', 'sorted input, O(1) space', 4, 4],
    ],
  },
  'ai/001-bpe-token-counter': {
    title: 'BPE token counter',
    levels: [
      ['L1', 'encode with merges', 6, 6],
      ['L2', 'train from a corpus', 3, 5],
      ['L3', 'fit messages to a budget', 0, 4],
    ],
    fail: ['train() merges the most frequent pair first', "expected ['th','e'] to equal ['t','he']"],
  },
};

async function fakeRun(id: string, t: TermApi) {
  const s = SAMPLE[id];
  if (!s) {
    t.print(['fail', `no demo for "${id}"`], ['dim', `try: ${Object.keys(SAMPLE).join('  ')}`]);
    return;
  }
  t.print(['dim', `→ ${s.title} · src/index.ts · sandbox: no network, 512 MB, 20 s`]);
  await t.spin('queued…', () => t.sleep(450));
  await t.spin('running vitest in a fresh container…', () => t.sleep(900));
  let passed = 0;
  let total = 0;
  for (const [l, title, p, n] of s.levels) {
    passed += p;
    total += n;
    await t.sleep(160);
    const ok = p === n;
    t.print([ok ? 'ok' : 'fail', `${ok ? '✓' : '✗'} ${l}  ${title.padEnd(28, ' ')} ${p}/${n}`]);
  }
  if (s.fail) {
    await t.sleep(120);
    t.print(['fail', `  ✗ ${s.fail[0]}`], ['dim', `    ${s.fail[1]}`]);
  }
  await t.sleep(150);
  t.print(['em', `${passed}/${total} passed · ${600 + Math.round(Math.random() * 500)} ms`]);
  if (passed === total) t.print(['ok', '✓ solved. the streak goes on.']);
}

/** The landing page terminal: plays a demo once it scrolls into view, then it's yours to type in. */
export function LandingTerminal() {
  const term = useRef<TerminalHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { setTheme } = useTheme();

  const commands = useMemo<Record<string, CommandFn>>(
    () => ({
      help: (_a, t) =>
        t.print(
          ['em', 'commands'],
          ['out', '  ls                  list the tracks'],
          ['out', '  cat <track>         what a track covers, e.g. cat dsa'],
          ['out', '  run <question>      run a demo, e.g. run dsa/001-two-sum'],
          ['out', '  theme dark|light    switch the paper'],
          ['out', '  login               open the login page'],
          ['out', '  clear               clear the screen'],
          ['dim', '↑/↓ history · Tab completes'],
        ),
      ls: (_a, t) => t.print(...ALL_TRACKS.map((tr) => ['out', `${tr.folder.padEnd(14, ' ')}${String(tr.count).padStart(4, ' ')} ${tr.unit}`] as ['out', string])),
      cat: (a, t) => {
        const name = (a[0] ?? '').replace(/\/$/, '');
        const tr = ALL_TRACKS.find((x) => x.id === name);
        if (!tr) return t.print(['fail', `cat: ${a[0] ?? ''}: no such track`], ['dim', 'try: ls']);
        t.print(['em', `${tr.name} · ${tr.count} ${tr.unit}`], ['out', tr.description], ['dim', tr.kind === 'reading' ? 'you read, think and rehearse; hints are folded away' : 'you write TypeScript; hidden tests check three levels']);
      },
      run: (a, t) => fakeRun(a[0] ?? 'sde/001-lru-cache', t),
      theme: (a, t) => {
        const v = a[0] === 'dark' || a[0] === 'light' ? a[0] : null;
        if (!v) return t.print(['dim', 'usage: theme dark|light']);
        setTheme(v);
        t.print(['ok', `✓ theme set to ${v}`]);
      },
      login: async (_a, t) => {
        t.print(['dim', 'opening /login …']);
        await t.sleep(300);
        navigate('/login');
      },
      clear: (_a, t) => t.clear(),
      whoami: (_a, t) => t.print(['out', 'guest'], ['dim', 'invite-only: ask a friend for a link']),
      sudo: (_a, t) => t.print(['fail', 'nice try. the sandbox has no root, no network and a 20 s timer.']),
      date: (_a, t) => t.print(['out', new Date().toString()]),
    }),
    [navigate, setTheme],
  );

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let played = false;
    const io = new IntersectionObserver(
      async ([e]) => {
        if (!e?.isIntersecting || played) return;
        played = true;
        await new Promise((r) => setTimeout(r, 500));
        await term.current?.type('run sde/001-lru-cache', { cps: 20 });
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={box} className="relative">
      <div className="absolute -top-3 right-24 z-10 hidden -rotate-2 border border-foreground bg-mark px-2 py-1 font-mono text-[11px] font-medium text-[#1a1916] sm:block">
        try typing
      </div>
      <Terminal
        ref={term}
        commands={commands}
        title="guest@qbank: ~/practice"
        meta="type help"
        welcome={[
          ['em', 'qbank 1.0 · a practice notebook for interviews'],
          ['dim', '478 questions · tests run in a sandbox with no network'],
          ['dim', 'type help, ls, or run sde/001-lru-cache'],
          '',
        ]}
        className="h-[22rem] shadow-[8px_8px_0_0_color-mix(in_oklab,var(--color-foreground)_10%,transparent)]"
      />
      <figcaption className="label mt-3">Fig. 1, a real terminal. Try ls, cat dsa or run dsa/001-two-sum.</figcaption>
    </figure>
  );
}
