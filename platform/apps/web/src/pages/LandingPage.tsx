import { Link, Navigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { ALL_TRACKS } from '@/lib/tracks';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { LandingTerminal } from '@/components/terminal/LandingTerminal';
import { HowItWorks } from '@/components/landing/HowItWorks';

const TOTAL = ALL_TRACKS.reduce((n, t) => n + t.count, 0);

export default function LandingPage() {
  const { user } = useAuth();
  if (user) return <Navigate to="/dashboard" replace />;

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-4">
          <a href="#index" className="hidden px-2 text-sm text-ink-2 hover:text-foreground sm:inline">
            Index
          </a>
          <a href="#how" className="hidden px-2 text-sm text-ink-2 hover:text-foreground sm:inline">
            How it works
          </a>
          <ThemeToggle />
          <Link to="/login" className={buttonVariants({ size: 'sm' })}>
            Log in
          </Link>
        </nav>
      </header>

      <section className="ruled border-y border-border">
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-6 py-16 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <p className="label mb-6">A private practice notebook · invite only</p>
            <h1 className="display text-[clamp(2.6rem,6vw,4.6rem)]">
              Practise the interview <span className="marked">before</span> the interview.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-2">
              {TOTAL}+ questions on backend, LLD, AI engineering, DSA, debugging, system design, behavioural rounds and puzzles. You write real code, and real tests tell you what you missed.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link to="/login" className={cn(buttonVariants({ size: 'lg' }), 'group')}>
                Log in <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <span className="text-sm text-ink-2">
                Got an invite link? <span className="font-medium text-foreground">Open it to sign up.</span>
              </span>
            </div>
          </div>
          <LandingTerminal />
        </div>
      </section>

      <section id="index" className="mx-auto max-w-6xl px-6 py-20">
        <div className="mb-10 flex items-end justify-between gap-6 border-b border-foreground pb-3">
          <h2 className="display text-4xl">Index</h2>
          <p className="label">Seven tracks · four you code, three you read</p>
        </div>
        <ol>
          {ALL_TRACKS.map((t, i) => (
            <li key={t.id} className="group grid grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 border-b border-dashed border-border py-4 sm:grid-cols-[2.5rem_11rem_1fr_auto]">
              <span className="num text-sm text-muted-foreground">{String(i + 1).padStart(2, '0')}</span>
              <span className={cn('font-mono text-[15px] font-medium', t.tone)}>{t.folder}</span>
              <span className="col-span-3 col-start-2 row-start-2 mt-1 text-[15px] text-ink-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:mt-0">
                <span className="font-medium text-foreground">{t.name}.</span> {t.description}
              </span>
              <span className="num col-start-3 row-start-1 whitespace-nowrap text-sm sm:col-start-4">
                {t.count} <span className="text-muted-foreground">{t.unit}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <HowItWorks />

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-6 font-mono text-[12px] text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="inline-block h-[11px] w-[6px] bg-brand" /> qbank · a practice notebook for friends
          </span>
          <span className="flex gap-5">
            <a href="#index" className="hover:text-foreground">index</a>
            <a href="#how" className="hover:text-foreground">how it works</a>
            <a href="/login" className="hover:text-foreground">log in</a>
          </span>
        </div>
      </footer>
    </div>
  );
}
