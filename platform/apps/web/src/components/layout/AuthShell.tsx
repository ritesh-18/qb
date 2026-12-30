import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';

/** Two columns: a notebook page with a note on the left, the form on the right. */
export function AuthShell({ title, description, children, footer }: { title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(440px,40%)]">
      <aside className="ruled relative hidden flex-col justify-between border-r border-border p-10 lg:flex">
        <Logo />
        <figure className="max-w-md">
          <blockquote className="display text-[2.4rem] leading-[1.1]">
            “The interview is a <span className="marked">conversation</span> about code you’ve already written a hundred times.”
          </blockquote>
          <figcaption className="label mt-6">— notes to self, week 1</figcaption>
        </figure>
        <dl className="grid max-w-md grid-cols-3 gap-6 border-t border-foreground/80 pt-4">
          {[
            ['478', 'questions'],
            ['7', 'tracks'],
            ['L1–L3', 'per question'],
          ].map(([n, l]) => (
            <div key={l}>
              <dt className="num text-xl font-medium">{n}</dt>
              <dd className="label mt-1">{l}</dd>
            </div>
          ))}
        </dl>
      </aside>
      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 items-center justify-between px-6 sm:px-10">
          <span className="lg:invisible">
            <Logo />
          </span>
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-start justify-center px-6 pb-16 pt-4 sm:items-center sm:px-10 sm:pt-0">
          <div className="w-full max-w-sm">
            <div className="mb-7">
              <h1 className="display text-[2rem]">{title}</h1>
              {description && <p className="mt-2 text-[15px] text-ink-2">{description}</p>}
            </div>
            {children}
            {footer && <div className="mt-8 border-t border-dashed border-border pt-5 text-sm text-ink-2">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="whitespace-pre-line border-l-[3px] border-fail bg-fail/6 px-3 py-2 text-sm text-fail">
      {message}
    </div>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="currentColor" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
