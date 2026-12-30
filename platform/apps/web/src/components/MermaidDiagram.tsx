import { useEffect, useId, useState } from 'react';
import * as D from '@radix-ui/react-dialog';
import { Code2, Maximize2, Workflow, X } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/terminal/Spinner';

type Mermaid = typeof import('mermaid').default;
let loader: Promise<Mermaid> | null = null;
/** Mermaid is large, so it is only fetched when a page actually contains a diagram. */
function loadMermaid(): Promise<Mermaid> {
  loader ??= import('mermaid').then((m) => m.default);
  return loader;
}

// Notebook palette for diagrams: paper nodes, ink lines, mono labels.
const THEMES = {
  light: {
    background: '#faf8f3',
    primaryColor: '#faf8f3',
    primaryBorderColor: '#1a1916',
    primaryTextColor: '#1a1916',
    secondaryColor: '#e9e4d8',
    tertiaryColor: '#f3efe6',
    lineColor: '#4a4740',
    textColor: '#1a1916',
    mainBkg: '#faf8f3',
    nodeBorder: '#1a1916',
    clusterBkg: '#f3efe6',
    clusterBorder: '#b9b09e',
    edgeLabelBackground: '#f3efe6',
    actorBkg: '#faf8f3',
    actorBorder: '#1a1916',
    signalColor: '#1a1916',
    noteBkgColor: '#f6dc6c',
    noteBorderColor: '#a8620a',
  },
  dark: {
    background: '#1a1916',
    primaryColor: '#1d1c18',
    primaryBorderColor: '#ebe6da',
    primaryTextColor: '#ebe6da',
    secondaryColor: '#26241f',
    tertiaryColor: '#131210',
    lineColor: '#bdb6a6',
    textColor: '#ebe6da',
    mainBkg: '#1d1c18',
    nodeBorder: '#ebe6da',
    clusterBkg: '#161512',
    clusterBorder: '#4d493f',
    edgeLabelBackground: '#1a1916',
    actorBkg: '#1d1c18',
    actorBorder: '#ebe6da',
    signalColor: '#ebe6da',
    noteBkgColor: '#8a7420',
    noteBorderColor: '#e0a145',
  },
} as const;

let seq = 0;
// Mermaid keeps global config, so renders must not interleave with different themes.
let queue: Promise<unknown> = Promise.resolve();

async function renderSvg(code: string, theme: 'light' | 'dark', id: string): Promise<string> {
  const mermaid = await loadMermaid();
  const job = queue.then(async () => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict', // no script, no click handlers, sanitized labels
      theme: 'base',
      fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
      themeVariables: { ...THEMES[theme], fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: '13px' },
      flowchart: { curve: 'basis', padding: 12, htmlLabels: true },
      sequence: { mirrorActors: false },
    });
    const { svg } = await mermaid.render(id, code);
    return svg;
  });
  queue = job.catch(() => undefined);
  return job;
}

export function MermaidDiagram({ code }: { code: string }) {
  const { theme } = useTheme();
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    renderSvg(code, theme, `mmd-${reactId}-${++seq}`)
      .then((s) => !cancelled && setSvg(s))
      .catch((e: Error) => !cancelled && setError(e.message?.split('\n')[0] ?? 'Could not draw this diagram'));
    return () => {
      cancelled = true;
    };
  }, [code, theme, reactId]);

  const source = (
    <pre className="!mt-0 max-h-96 overflow-auto">
      <code>{code}</code>
    </pre>
  );

  return (
    <figure className="not-prose my-5">
      <div className="group relative rounded-[3px] border border-foreground/70 bg-card">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Workflow className="size-3.5" /> diagram
          </span>
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => setShowSource((s) => !s)} className="flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 hover:bg-accent hover:text-foreground">
              <Code2 className="size-3.5" /> {showSource ? 'diagram' : 'source'}
            </button>
            {svg && !error && (
              <D.Root>
                <D.Trigger className="flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 hover:bg-accent hover:text-foreground">
                  <Maximize2 className="size-3.5" /> enlarge
                </D.Trigger>
                <D.Portal>
                  <D.Overlay className="fixed inset-0 z-50 bg-[#1a1916]/50 data-[state=open]:animate-fade-in" />
                  <D.Content className="fixed inset-4 z-50 flex flex-col rounded-[4px] border border-foreground bg-card data-[state=open]:animate-fade-in focus:outline-none">
                    <D.Title className="sr-only">Diagram</D.Title>
                    <D.Description className="sr-only">Enlarged diagram</D.Description>
                    <div className="flex items-center justify-between border-b border-border px-4 py-2 font-mono text-[12px] text-muted-foreground">
                      <span>diagram</span>
                      <D.Close className="rounded-[2px] p-1 hover:bg-accent" aria-label="Close">
                        <X className="size-4" />
                      </D.Close>
                    </div>
                    <div className="mermaid-svg flex min-h-0 flex-1 items-center justify-center overflow-auto p-6 [&_svg]:h-full [&_svg]:max-h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
                  </D.Content>
                </D.Portal>
              </D.Root>
            )}
          </span>
        </div>
        {showSource || error ? (
          <div>
            {error && <p className="px-4 pt-3 font-mono text-[12px] text-fail">✗ couldn’t draw this diagram: {error}</p>}
            {source}
          </div>
        ) : svg ? (
          // Mermaid output with securityLevel "strict" is sanitized by mermaid itself.
          <div className={cn('mermaid-svg overflow-x-auto px-4 py-5', '[&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full')} dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <p className="px-4 py-10 text-center font-mono text-[12px] text-muted-foreground">
            <Spinner className="mr-2 text-brand" />
            drawing diagram…
          </p>
        )}
      </div>
    </figure>
  );
}
