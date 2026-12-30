import { useMemo, useRef, useState } from 'react';
import { FilePlus2, FileCode2, Folder, Pencil, Trash2 } from 'lucide-react';
import type { FileMap } from '@qbank/shared';
import { FILE_GROUPS, type AuthoringForm, type FileGroup } from '@/lib/authoring';
import { cn } from '@/lib/utils';
import { Button, ConfirmDialog, Input, Tooltip } from '@/components/ui';
import { MultiFileEditor, type EditorCommands, type EditorFile } from '@/components/question/MultiFileEditor';

const NAME_RE = /^[A-Za-z0-9_\-./]+\.ts$/;

function validName(name: string, existing: FileMap, current?: string) {
  if (!NAME_RE.test(name)) return 'Use letters, numbers, - _ . / and end with .ts';
  if (name.includes('..') || name.startsWith('/')) return 'Invalid path';
  if (name !== current && name in existing) return 'A file with this name already exists';
  return null;
}

function splitPath(path: string): [FileGroup, string] {
  const dir = path.slice(0, path.indexOf('/'));
  const g = FILE_GROUPS.find((x) => x.dir === dir)!;
  return [g.key, path.slice(dir.length + 1)];
}

/** Monaco editor with a file tree of the four groups: src/, tests/, checks/, solution/. */
export default function FileGroupsEditor({
  form,
  onFilesChange,
  commands,
}: {
  form: AuthoringForm;
  onFilesChange: (group: FileGroup, files: FileMap) => void;
  commands?: React.RefObject<EditorCommands>;
}) {
  const files: EditorFile[] = useMemo(
    () => FILE_GROUPS.flatMap((g) => Object.entries(form[g.key]).map(([name, value]) => ({ path: `${g.dir}/${name}`, value }))),
    [form],
  );
  const [active, setActive] = useState(() => files[0]?.path ?? 'src/index.ts');
  const [editing, setEditing] = useState<{ group: FileGroup; original: string | null; name: string; error: string | null } | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeExists = files.some((f) => f.path === active);

  const commitEdit = () => {
    if (!editing) return;
    const group = form[editing.group];
    const name = editing.name.trim();
    const error = validName(name, group, editing.original ?? undefined);
    if (error) return setEditing({ ...editing, error });
    const dir = FILE_GROUPS.find((g) => g.key === editing.group)!.dir;
    if (editing.original === null) {
      onFilesChange(editing.group, { ...group, [name]: editing.group === 'testFiles' ? "import { describe, it, expect } from 'vitest';\n\n" : '' });
    } else if (name !== editing.original) {
      const next: FileMap = {};
      for (const [k, v] of Object.entries(group)) next[k === editing.original ? name : k] = v;
      onFilesChange(editing.group, next);
    }
    setActive(`${dir}/${name}`);
    setEditing(null);
  };

  return (
    <div className="flex h-[70vh] min-h-[28rem] overflow-hidden rounded-[3px] border border-border">
      <aside className="w-64 shrink-0 overflow-y-auto border-r border-border bg-muted/30 py-3 scroll-thin">
        {FILE_GROUPS.map((g) => (
          <div key={g.key} className="mb-3">
            <div className="flex items-start gap-1.5 px-3 py-1">
              <Folder className="mt-px size-3.5 shrink-0 text-muted-foreground" />
              <Tooltip content={g.hint} side="right">
                <span className="min-w-0 flex-1 text-xs font-semibold leading-snug">
                  {g.label} <span className="font-normal text-muted-foreground">{g.dir}/</span>
                  {g.optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
                </span>
              </Tooltip>
              <Tooltip content={`Add a file to ${g.dir}/`}>
                <button
                  type="button"
                  aria-label={`Add file to ${g.dir}`}
                  onClick={() => {
                    setEditing({ group: g.key, original: null, name: g.key === 'testFiles' || g.key === 'checkFiles' ? 'new.test.ts' : 'new.ts', error: null });
                    setTimeout(() => inputRef.current?.select(), 0);
                  }}
                  className="rounded-[2px] p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <FilePlus2 className="size-3.5" />
                </button>
              </Tooltip>
            </div>
            <ul>
              {Object.keys(form[g.key]).map((name) => {
                const path = `${g.dir}/${name}`;
                if (editing && editing.group === g.key && editing.original === name) return <li key={name} />;
                return (
                  <li key={name} className="group/file flex items-center">
                    <button
                      type="button"
                      onClick={() => setActive(path)}
                      className={cn('flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pl-8 pr-2 text-left font-mono text-xs', active === path ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground')}
                    >
                      <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{name}</span>
                    </button>
                    <span className="flex pr-1 opacity-0 group-hover/file:opacity-100">
                      <button type="button" aria-label={`Rename ${name}`} onClick={() => setEditing({ group: g.key, original: name, name, error: null })} className="rounded-[2px] p-0.5 text-muted-foreground hover:text-foreground">
                        <Pencil className="size-3" />
                      </button>
                      <button type="button" aria-label={`Delete ${name}`} onClick={() => setToDelete(path)} className="rounded-[2px] p-0.5 text-muted-foreground hover:text-destructive">
                        <Trash2 className="size-3" />
                      </button>
                    </span>
                  </li>
                );
              })}
              {editing?.group === g.key && (
                <li className="px-2 py-1 pl-6">
                  <Input
                    ref={inputRef}
                    autoFocus
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value, error: null })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitEdit();
                      } else if (e.key === 'Escape') setEditing(null);
                    }}
                    onBlur={commitEdit}
                    className="h-7 font-mono text-xs"
                    aria-invalid={!!editing.error}
                  />
                  {editing.error && <p className="mt-1 text-[11px] leading-tight text-destructive">{editing.error}</p>}
                </li>
              )}
              {Object.keys(form[g.key]).length === 0 && editing?.group !== g.key && <li className="py-1 pl-7 text-[11px] italic text-muted-foreground">No files</li>}
            </ul>
          </div>
        ))}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-9 shrink-0 items-center border-b border-border px-3 font-mono text-xs text-muted-foreground">{activeExists ? active : 'No file selected'}</div>
        <div className="min-h-0 flex-1">
          {activeExists ? (
            <MultiFileEditor
              root="file:///author/"
              files={files}
              active={active}
              commands={commands}
              onChange={(path, value) => {
                const [group, name] = splitPath(path);
                onFilesChange(group, { ...form[group], [name]: value });
              }}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              Pick a file on the left, or add one.
              <Button size="sm" variant="outline" onClick={() => setEditing({ group: 'starterFiles', original: null, name: 'index.ts', error: null })}>
                <FilePlus2 /> Add src/index.ts
              </Button>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete}?`}
        description="The file is removed when you save."
        confirmLabel="Delete file"
        destructive
        onConfirm={() => {
          if (!toDelete) return;
          const [group, name] = splitPath(toDelete);
          const next = { ...form[group] };
          delete next[name];
          onFilesChange(group, next);
          if (active === toDelete) setActive(files.find((f) => f.path !== toDelete)?.path ?? '');
          setToDelete(null);
        }}
      />
    </div>
  );
}
