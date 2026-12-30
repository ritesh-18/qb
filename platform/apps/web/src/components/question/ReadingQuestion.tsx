import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Bot, CheckCircle2, ListTree, RotateCcw } from 'lucide-react';
import { aiPanel, useAiPageContext } from '@/hooks/useAi';
import { useAiStatus } from '@/lib/ai';
import { nextHintStep } from '@/components/ai/AiPanel';
import type { QuestionDetail } from '@qbank/shared';
import { TRACK_INFO } from '@qbank/shared';
import { useUpdateProgress } from '@/lib/queries';
import { errorMessage } from '@/lib/api';
import { trackEvent } from '@/lib/activity';
import { cn } from '@/lib/utils';
import { Button, Card } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { CommunityBadge } from '@/components/CommunityBadge';
import { BookmarkButton, Breadcrumbs, PrevNext, StatusBadge } from './QuestionHeader';
import { NotesPanel } from './NotesPanel';

interface TocItem {
  id: string;
  text: string;
  level: number;
}

function useToc(container: React.RefObject<HTMLElement | null>, deps: unknown) {
  const [items, setItems] = useState<TocItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const hs = [...el.querySelectorAll<HTMLElement>('h2[id], h3[id]')].filter((h) => !h.closest('details'));
    setItems(hs.map((h) => ({ id: h.id, text: h.textContent ?? '', level: Number(h.tagName[1]) })));
    const scroller = document.getElementById('reading-scroll');
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { root: scroller, rootMargin: '0px 0px -70% 0px' },
    );
    hs.forEach((h) => obs.observe(h));
    return () => obs.disconnect();
  }, [container, deps]);

  return { items, activeId };
}

export default function ReadingQuestion({ q }: { q: QuestionDetail }) {
  const ref = useRef<HTMLDivElement>(null);
  const { items, activeId } = useToc(ref, q.readme);
  const m = useUpdateProgress(q.track, q.slug);
  const solved = q.status === 'solved';
  const aiOn = !!useAiStatus().data?.enabled;
  useAiPageContext({ questionId: q.id, title: q.title, track: q.track, kind: q.kind });
  const aiButton =
    q.track === 'hld'
      ? { label: 'practise with ai interviewer', run: () => aiPanel.ask({ mode: 'interview' }) }
      : q.track === 'behavioral'
        ? { label: 'get ai feedback on my answer', run: () => aiPanel.open() }
        : q.track === 'puzzles'
          ? { label: `ai hint ${nextHintStep(q.id)}/3`, run: () => aiPanel.ask({ mode: 'hint', hintStep: nextHintStep(q.id) }) }
          : null;

  const toggleDone = () =>
    m.mutate(
      { status: solved ? null : 'solved' },
      {
        onSuccess: (p) => toast.success(p.status === 'solved' ? 'Marked as done' : 'Marked as not done'),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs q={q} />
        <PrevNext q={q} />
      </div>
      <div className="flex gap-10">
        <article className="min-w-0 flex-1">
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <StatusBadge status={q.status} />
            <CommunityBadge q={q} />
            {q.topic && <span className="text-sm text-muted-foreground">{q.topic}</span>}
            <div className="ml-auto flex items-center gap-2">
              {aiOn && aiButton && (
                <Button variant="outline" size="sm" className="font-mono text-[12px]" onClick={aiButton.run}>
                  <Bot className="text-brand" /> {aiButton.label}
                </Button>
              )}
              <BookmarkButton q={q} size="sm" />
              <Button variant={solved ? 'outline' : 'success'} size="sm" loading={m.isPending} onClick={toggleDone}>
                {solved ? <RotateCcw /> : <CheckCircle2 />}
                {solved ? 'Mark as not done' : 'Mark as done'}
              </Button>
            </div>
          </div>
          <div ref={ref}>
            <Markdown
              track={q.track}
              className="text-[15.5px]"
              onDetailsToggle={(summary, open) => open && trackEvent({ type: 'hint_open', questionId: q.id, payload: { summary } })}
            >
              {q.readme}
            </Markdown>
          </div>

          <Card className="mt-10 p-5">
            <NotesPanel q={q} rows={6} />
          </Card>

          <div className="mt-6 flex flex-col items-center gap-4 rounded-[3px] border border-dashed border-foreground/30 p-6 text-center sm:flex-row sm:text-left">
            <div className="flex-1">
              <p className="font-medium">{solved ? 'You have finished this one.' : 'Done with this one?'}</p>
              <p className="text-sm text-muted-foreground">
                {solved ? 'On to the next.' : `Mark it as done to count it in your ${TRACK_INFO[q.track]?.name ?? ''} progress.`}
              </p>
            </div>
            <Button variant={solved ? 'outline' : 'success'} loading={m.isPending} onClick={toggleDone}>
              {solved ? <RotateCcw /> : <CheckCircle2 />}
              {solved ? 'Mark as not done' : 'Mark as done'}
            </Button>
          </div>
          <div className="mt-6 flex justify-center">
            <PrevNext q={q} />
          </div>
        </article>

        {items.length > 1 && (
          <aside className="hidden w-56 shrink-0 xl:block">
            <div className="sticky top-6">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <ListTree className="size-3.5" /> On this page
              </p>
              <nav className="space-y-0.5 border-l border-border">
                {items.map((it) => (
                  <a
                    key={it.id}
                    href={`#${it.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(it.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      history.replaceState(null, '', `#${it.id}`);
                    }}
                    className={cn(
                      '-ml-px block border-l-2 py-1 text-[13px] leading-snug transition-colors',
                      it.level === 3 ? 'pl-6' : 'pl-3',
                      activeId === it.id ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {it.text}
                  </a>
                ))}
              </nav>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
