import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import * as D from '@radix-ui/react-dialog';
import { useAuth } from '@/lib/auth';
import { useQuestions } from '@/lib/queries';
import { ALL_TRACKS, TRACK_META } from '@/lib/tracks';
import { setTheme } from '@/hooks/useTheme';
import { toggleSidebar } from '@/hooks/useSidebar';
import { aiPanel } from '@/hooks/useAi';
import { useDebouncedValue } from '@/hooks/useDebounce';
import { cn, questionHref } from '@/lib/utils';
import { StatusIcon } from '@/components/StatusIcon';
import { Spinner } from './Spinner';
import { cleanInput, MAX_INPUT } from './Terminal';

interface Cmd {
  id: string;
  label: string; // what you'd type
  hint: string;
  keywords: string;
  run: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const CMD_KEY = isMac ? '⌘K' : 'Ctrl K';

let openBar: (() => void) | null = null;
/** Open the command bar from anywhere (e.g. the top-bar button). */
export function openCommandBar() {
  openBar?.();
}

/**
 * ⌘K: a terminal-style command bar. Type a command ("go calendar", "cd dsa", "theme dark")
 * or any words to search every question live.
 */
export function CommandBar() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const listRef = useRef<HTMLDivElement>(null);
  const debounced = useDebouncedValue(q.trim(), 150);

  useEffect(() => {
    openBar = () => setOpen(true);
    const onKey = (e: globalThis.KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      openBar = null;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) setQ('');
    setSel(0);
  }, [open]);

  const go = (to: string) => () => navigate(to);
  const commands = useMemo<Cmd[]>(() => {
    const list: Cmd[] = [
      { id: 'dash', label: 'go dashboard', hint: 'today, streak, progress', keywords: 'home', run: go('/dashboard') },
      { id: 'tracks', label: 'go tracks', hint: 'all seven tracks', keywords: 'list', run: go('/tracks') },
      { id: 'iv', label: 'start interview', hint: 'mock interview with a voice AI interviewer', keywords: 'mock voice interview practice coding system design behavioural', run: go('/interview') },
      { id: 'cal', label: 'go calendar', hint: 'plan and reminders', keywords: 'todo schedule plan', run: go('/calendar') },
      { id: 'todo', label: 'new todo', hint: 'add something to the calendar', keywords: 'task remind', run: go('/calendar?new=1') },
      { id: 'board', label: 'go leaderboard', hint: 'how everyone is doing', keywords: 'rank friends', run: go('/leaderboard') },
      { id: 'act', label: 'go activity', hint: 'your run history', keywords: 'history submissions', run: go('/activity') },
      { id: 'create', label: 'new question', hint: 'write your own question', keywords: 'author create', run: go('/create/new') },
      { id: 'mine', label: 'go my-questions', hint: 'questions you wrote', keywords: 'author', run: go('/create') },
      { id: 'set', label: 'go settings', hint: 'profile, reminders, password', keywords: 'preferences', run: go('/settings') },
      ...ALL_TRACKS.map((t) => ({ id: `cd-${t.id}`, label: `cd ${t.folder}`, hint: t.name, keywords: `${t.id} ${t.name}`, run: go(`/tracks/${t.id}`) })),
      { id: 'ai', label: 'ask ai', hint: 'study assistant (⌘J): hints, debugging, reviews', keywords: 'chat gpt gemini assistant help hint', run: () => aiPanel.open() },
      { id: 'sidebar', label: 'toggle sidebar', hint: `show or hide the sidebar (${isMac ? '⌘' : 'Ctrl'} + \\)`, keywords: 'menu nav panel hide show close', run: () => toggleSidebar() },
      { id: 'dark', label: 'theme dark', hint: 'switch to dark paper', keywords: 'night', run: () => setTheme('dark') },
      { id: 'light', label: 'theme light', hint: 'switch to light paper', keywords: 'day', run: () => setTheme('light') },
    ];
    if (user?.role === 'admin') {
      list.push(
        { id: 'invite', label: 'invite', hint: 'invite a friend (admin)', keywords: 'friend admin', run: go('/admin/invites') },
        { id: 'admin', label: 'go admin', hint: 'users, queue, content sync', keywords: 'system users', run: go('/admin') },
      );
    }
    list.push({ id: 'logout', label: 'logout', hint: 'sign out', keywords: 'exit quit', run: () => void logout() });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const term = q.trim().toLowerCase();
  const matched = term ? commands.filter((c) => `${c.label} ${c.keywords} ${c.hint}`.toLowerCase().includes(term)).slice(0, 6) : commands.slice(0, 7);
  const search = useQuestions({ q: debounced, limit: 8 }, open && debounced.length >= 2);
  const questions = debounced.length >= 2 ? (search.data ?? []).slice(0, 8) : [];
  const items: { key: string; run: () => void }[] = [
    ...matched.map((c) => ({ key: c.id, run: c.run })),
    ...questions.map((qq) => ({ key: qq.id, run: go(questionHref(qq.id)) })),
  ];

  useEffect(() => setSel(0), [term, questions.length]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const exec = (i: number) => {
    const it = items[i];
    if (!it) return;
    setOpen(false);
    it.run();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      exec(sel);
    }
  };

  let idx = -1;
  const row = (active: boolean) => cn('flex w-full items-center gap-3 px-4 py-2 text-left', active ? 'bg-foreground text-background' : 'hover:bg-accent');

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[#1a1916]/40 data-[state=open]:animate-fade-in" />
        <D.Content
          className="term fixed left-1/2 top-[12vh] z-50 w-[min(40rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-[3px] border border-foreground bg-popover shadow-[8px_8px_0_0_color-mix(in_oklab,var(--color-foreground)_14%,transparent)] data-[state=open]:animate-line-in focus:outline-none"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">Command bar</D.Title>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <span className="shrink-0 text-muted-foreground">~/practice $</span>
            <input
              autoFocus
              value={q}
              maxLength={MAX_INPUT}
              onChange={(e) => setQ(cleanInput(e.target.value))}
              onPaste={(e) => {
                e.preventDefault();
                const first = (e.clipboardData.getData('text') ?? '').split(/\r?\n/)[0] ?? '';
                setQ((cur) => cleanInput(cur + first));
              }}
              onKeyDown={onKey}
              placeholder="search questions, or type a command…"
              spellCheck={false}
              aria-label="Command"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground caret-brand outline-none placeholder:text-muted-foreground/70"
            />
            {search.isFetching && <Spinner className="text-brand" />}
            <kbd className="shrink-0 border border-border px-1.5 text-[11px] text-muted-foreground">esc</kbd>
          </div>
          <div ref={listRef} className="max-h-[60vh] overflow-y-auto py-2 scroll-thin">
            {matched.length > 0 && <p className="label px-4 pb-1 pt-1">commands</p>}
            {matched.map((c) => {
              const i = ++idx;
              return (
                <button key={c.id} type="button" data-idx={i} className={row(i === sel)} onMouseEnter={() => setSel(i)} onClick={() => exec(i)}>
                  <span className={cn('w-3', i === sel ? 'text-brand' : 'text-transparent')}>›</span>
                  <span className="flex-1">{c.label}</span>
                  <span className={cn('truncate text-[12px]', i === sel ? 'text-background/70' : 'text-muted-foreground')}>{c.hint}</span>
                </button>
              );
            })}
            {questions.length > 0 && <p className="label px-4 pb-1 pt-3">questions</p>}
            {questions.map((qq) => {
              const i = ++idx;
              return (
                <button key={qq.id} type="button" data-idx={i} className={row(i === sel)} onMouseEnter={() => setSel(i)} onClick={() => exec(i)}>
                  <StatusIcon status={qq.status} />
                  <span className={cn('w-24 shrink-0 truncate text-[12px]', i === sel ? 'text-background/70' : TRACK_META[qq.track].tone)}>
                    {TRACK_META[qq.track].folder}
                    {String(qq.number).padStart(3, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-sans text-[14px]">{qq.title}</span>
                </button>
              );
            })}
            {items.length === 0 && (
              <p className="px-4 py-6 text-center text-muted-foreground">
                {debounced.length >= 2 && search.isFetching ? 'searching…' : `no match for "${q}"`}
              </p>
            )}
          </div>
          <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ move</span>
            <span>↵ run</span>
            <span>/ or {CMD_KEY} anywhere</span>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
