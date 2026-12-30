import { memo, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import { MermaidDiagram } from './MermaidDiagram';
import { Link } from 'react-router';
import { Check, Copy } from 'lucide-react';
import { TRACKS } from '@qbank/shared';
import { cn } from '@/lib/utils';

// ─── Sanitising ────────────────────────────────────────────────────────────

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'details', 'summary'],
  attributes: {
    ...defaultSchema.attributes,
    details: ['open'],
    code: [...(defaultSchema.attributes?.code ?? []), ['className', /^language-./]],
    span: [...(defaultSchema.attributes?.span ?? []), ['className', /^hljs-/]],
  },
};

// ─── Heading ids (a tiny rehype plugin, runs after sanitize) ──────────────

interface HNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HNode[];
}

function textOf(node: HNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'section'
  );
}

function rehypeHeadingIds() {
  return (tree: HNode) => {
    const seen = new Map<string, number>();
    const walk = (node: HNode) => {
      if (node.type === 'element' && node.tagName && /^h[1-4]$/.test(node.tagName)) {
        const base = slugify(textOf(node));
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        node.properties = { ...(node.properties ?? {}), id: n ? `${base}-${n}` : base };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

// ─── Link rewriting ────────────────────────────────────────────────────────

export type LinkTarget = { kind: 'external'; href: string } | { kind: 'anchor'; href: string } | { kind: 'question'; to: string } | { kind: 'solution' } | { kind: 'text' };

export function resolveLink(href: string | undefined, track?: string): LinkTarget {
  if (!href) return { kind: 'text' };
  if (/^(https?:|mailto:)/i.test(href)) return { kind: 'external', href };
  if (href.startsWith('#')) return { kind: 'anchor', href };
  if (href.startsWith('/q/')) return { kind: 'question', to: href };

  const clean = href.split('#')[0]!.split('?')[0]!;
  const segs = clean.split('/').filter((s) => s && s !== '.' && s !== '..');
  if (!segs.length) return { kind: 'text' };
  const last = segs[segs.length - 1]!;
  if (/^SOLUTION\.md$/i.test(last) && segs.length === 1) return { kind: 'solution' };

  let t = track;
  if (segs.length > 1 && (TRACKS as readonly string[]).includes(segs[0]!)) t = segs[0];
  let slug: string | null = null;
  if (/^README\.md$/i.test(last) && segs.length >= 2) slug = segs[segs.length - 2]!;
  else if (/\.md$/i.test(last) && !/^(README|SOLUTION)\.md$/i.test(last)) slug = last.replace(/\.md$/i, '');
  if (slug && /^\d+-[\w-]+$/.test(slug) && t) return { kind: 'question', to: `/q/${t}/${slug}` };
  return { kind: 'text' };
}

// ─── Code block with copy button ───────────────────────────────────────────

function textFromChildren(children: ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(textFromChildren).join('');
  if (children && typeof children === 'object' && 'props' in children) {
    return textFromChildren((children as { props: { children?: ReactNode } }).props.children);
  }
  return '';
}

function codeLanguage(children: ReactNode): string | null {
  const child = Array.isArray(children) ? children[0] : children;
  const cls = child && typeof child === 'object' && 'props' in child ? String((child as { props: { className?: string } }).props.className ?? '') : '';
  return /language-([\w-]+)/.exec(cls)?.[1] ?? null;
}

function Pre({ children, ...props }: ComponentPropsWithoutRef<'pre'>) {
  const [copied, setCopied] = useState(false);
  // ```mermaid blocks are drawn as diagrams.
  if (codeLanguage(children) === 'mermaid') return <MermaidDiagram code={textFromChildren(children).replace(/\n$/, '')} />;
  return (
    <div className="group relative">
      <pre {...props}>{children}</pre>
      <button
        type="button"
        aria-label="Copy code"
        onClick={() => {
          void navigator.clipboard?.writeText(textFromChildren(children).replace(/\n$/, ''));
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 rounded-[3px] border border-border bg-background/80 p-1.5 text-muted-foreground opacity-0 backdrop-blur transition group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
      >
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}

// ─── Component ─────────────────────────────────────────────────────────────

export interface MarkdownProps {
  children: string;
  track?: string;
  className?: string;
  onSolutionLink?: () => void;
  onDetailsToggle?: (summary: string, open: boolean) => void;
}

export const Markdown = memo(function Markdown({ children, track, className, onSolutionLink, onDetailsToggle }: MarkdownProps) {
  const components: Components = {
    pre: Pre,
    a: ({ href, children: c, node: _node, ...rest }) => {
      const target = resolveLink(href, track);
      switch (target.kind) {
        case 'external':
          return (
            <a href={target.href} target="_blank" rel="noreferrer noopener" {...rest}>
              {c}
            </a>
          );
        case 'anchor':
          return (
            <a href={target.href} {...rest}>
              {c}
            </a>
          );
        case 'question':
          return <Link to={target.to}>{c}</Link>;
        case 'solution':
          return onSolutionLink ? (
            <a
              href="#solution"
              onClick={(e) => {
                e.preventDefault();
                onSolutionLink();
              }}
            >
              {c}
            </a>
          ) : (
            <span className="font-medium">{c}</span>
          );
        default:
          return <span className="font-medium">{c}</span>;
      }
    },
    details: ({ node: _node, children: c, ...rest }) => (
      <details
        {...rest}
        onToggle={(e) => {
          if (!onDetailsToggle) return;
          const el = e.currentTarget;
          onDetailsToggle(el.querySelector('summary')?.textContent ?? '', el.open);
        }}
      >
        {c}
      </details>
    ),
  };

  return (
    <div className={cn('markdown', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, schema], [rehypeHighlight, { plainText: ['mermaid'] }], rehypeHeadingIds]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
});
