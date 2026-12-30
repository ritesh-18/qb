import { Copy, Download, FileCode2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Skeleton } from '@/components/ui';

export function buildShellScript(folder: string, files: Record<string, string>) {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const dirs = new Set<string>([folder]);
  for (const p of Object.keys(files)) {
    const i = p.lastIndexOf('/');
    if (i > 0) dirs.add(`${folder}/${p.slice(0, i)}`);
  }
  const lines = ['#!/bin/sh', `# Writes the question "${folder}" in the practice/ Git layout.`, 'set -e', `mkdir -p ${[...dirs].map(q).join(' ')}`];
  for (const [path, content] of Object.entries(files)) {
    let marker = 'QBANK_EOF';
    while (content.includes(marker)) marker += '_';
    lines.push('', `cat > ${q(`${folder}/${path}`)} <<'${marker}'`, content.endsWith('\n') ? content.slice(0, -1) : content, marker);
  }
  lines.push('', `echo "Wrote ${Object.keys(files).length} files to ${folder}/"`);
  return lines.join('\n') + '\n';
}

export function ExportDialog({
  open,
  onOpenChange,
  data,
  loading,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  data: { folder: string; files: Record<string, string> } | undefined;
  loading: boolean;
}) {
  const script = data ? buildShellScript(data.folder, data.files) : '';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Export to Git</DialogTitle>
          <DialogDescription>Add this question to the practice/ repository permanently. Run the script from the track folder.</DialogDescription>
        </DialogHeader>
        {loading || !data ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-5" />
            ))}
          </div>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-[3px] border border-border bg-muted/30 p-3 scroll-thin">
            <p className="mb-2 font-mono text-xs font-semibold">{data.folder}/</p>
            <ul className="space-y-1">
              {Object.entries(data.files).map(([p, c]) => (
                <li key={p} className="flex items-center gap-2 pl-3 font-mono text-xs">
                  {p.endsWith('.md') ? <FileText className="size-3.5 text-muted-foreground" /> : <FileCode2 className="size-3.5 text-muted-foreground" />}
                  <span className="flex-1 truncate">{p}</span>
                  <span className="text-muted-foreground">{c.split('\n').length} lines</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={!data}
            onClick={() => {
              const url = URL.createObjectURL(new Blob([script], { type: 'text/x-sh' }));
              const a = document.createElement('a');
              a.href = url;
              a.download = `${data!.folder}.sh`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download /> Download .sh
          </Button>
          <Button
            disabled={!data}
            onClick={() =>
              void navigator.clipboard?.writeText(script).then(
                () => toast.success('Shell script copied', { description: 'Paste it into a terminal inside the track folder.' }),
                () => toast.error("Couldn't copy to the clipboard"),
              )
            }
          >
            <Copy /> Copy all as a shell script
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
