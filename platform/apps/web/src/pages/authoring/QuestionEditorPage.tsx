import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, Code2, Download, ExternalLink, FileText, Loader2, Save, ShieldCheck, KeyRound, Trash2, Upload, Undo2 } from 'lucide-react';
import { TRACKS, TRACK_INFO, type FileMap, type Track } from '@qbank/shared';
import { emptyForm, formFromQuestion, formToBody, isCodeTrack, useAuthored, useAuthoringMutations, type AuthoringForm, type FileGroup } from '@/lib/authoring';
import { errorMessage, HttpError } from '@/lib/api';
import { isTrack } from '@/lib/tracks';
import { Badge, Button, buttonVariants, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Select, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from '@/components/ui';
import { PageContainer } from '@/components/PageHeader';
import { MarkdownEditor } from '@/components/authoring/MarkdownEditor';
import { VerifyPanel } from '@/components/authoring/VerifyPanel';
import { ExportDialog } from '@/components/authoring/ExportDialog';
import type { EditorCommands } from '@/components/question/MultiFileEditor';

const FileGroupsEditor = lazy(() => import('@/components/authoring/FileGroupsEditor'));

function validate(f: AuthoringForm): string[] {
  const errs: string[] = [];
  if (f.title.trim().length < 3) errs.push('The title needs at least 3 characters.');
  if (f.readme.trim().length < 20) errs.push('The README needs at least 20 characters.');
  if (isCodeTrack(f.track)) {
    if (!Object.keys(f.starterFiles).length) errs.push('Add at least one starter file (src/).');
    if (!Object.keys(f.testFiles).length) errs.push('Add at least one test file (tests/).');
    if (!Object.keys(f.solutionFiles).length) errs.push('Add at least one solution file (solution/).');
  }
  return errs;
}

export default function QuestionEditorPage() {
  const params = useParams();
  const isNew = !params.track;
  const navigate = useNavigate();
  const existing = useAuthored(params.track, params.slug);
  const m = useAuthoringMutations(params.track, params.slug);

  const [form, setForm] = useState<AuthoringForm>(() => emptyForm('sde'));
  const [snapshot, setSnapshot] = useState(() => JSON.stringify(formToBody(emptyForm('sde'))));
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [tab, setTab] = useState('details');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Load an existing question into the form once.
  useEffect(() => {
    if (existing.data && loadedId !== existing.data.id) {
      const f = formFromQuestion(existing.data);
      setForm(f);
      setSnapshot(JSON.stringify(formToBody(f)));
      setLoadedId(existing.data.id);
    }
  }, [existing.data, loadedId]);

  const body = useMemo(() => formToBody(form), [form]);
  const dirty = JSON.stringify(body) !== snapshot || (isNew && form.title.trim() !== '');
  const code = isCodeTrack(form.track);
  const q = existing.data;

  // Unsaved-changes guard: in-app navigation and tab close.
  const allowNav = useRef(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && !allowNav.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const set = <K extends keyof AuthoringForm>(k: K, v: AuthoringForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setFiles = useCallback((group: FileGroup, files: FileMap) => setForm((f) => ({ ...f, [group]: files })), []);

  const changeTrack = (t: Track) => {
    setForm((f) => {
      const fresh = emptyForm(t);
      const switchingKind = isCodeTrack(t) !== isCodeTrack(f.track);
      // Only swap in the template when the README is still untouched.
      const untouched = f.readme === emptyForm(f.track).readme;
      return {
        ...f,
        track: t,
        readme: switchingKind && untouched ? fresh.readme : f.readme,
        starterFiles: isCodeTrack(t) && !Object.keys(f.starterFiles).length ? fresh.starterFiles : f.starterFiles,
        testFiles: isCodeTrack(t) && !Object.keys(f.testFiles).length ? fresh.testFiles : f.testFiles,
        solutionFiles: isCodeTrack(t) && !Object.keys(f.solutionFiles).length ? fresh.solutionFiles : f.solutionFiles,
      };
    });
  };

  const save = async (): Promise<boolean> => {
    const errs = validate(form);
    if (errs.length) {
      toast.error("Can't save yet", { description: errs.join('\n') });
      return false;
    }
    try {
      if (isNew) {
        const created = await m.create.mutateAsync({ track: form.track, ...body });
        setSnapshot(JSON.stringify(body));
        allowNav.current = true;
        toast.success('Question created as a draft');
        navigate(`/create/${created.track}/${created.slug}`, { replace: true });
        return true;
      }
      await m.save.mutateAsync(body);
      setSnapshot(JSON.stringify(body));
      toast.success('Saved');
      return true;
    } catch (e) {
      toast.error("Couldn't save", { description: errorMessage(e) });
      return false;
    }
  };

  const saving = m.create.isPending || m.save.isPending;
  const saveRef = useRef(save);
  saveRef.current = save;
  const commands = useRef<EditorCommands>({});
  commands.current = { save: () => void saveRef.current() };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const verify = async () => {
    if (dirty && !(await save())) return;
    setTab('verify');
    m.verify.mutate(undefined, {
      onSuccess: (r) => (r.ok ? toast.success('Verified: ready to publish') : toast.error('Verification failed', { description: r.message })),
      onError: (e) => toast.error("Couldn't verify", { description: errorMessage(e) }),
    });
  };

  if (!isNew && existing.isPending)
    return (
      <PageContainer>
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="mb-6 h-9 w-96" />
        <Skeleton className="h-[28rem]" />
      </PageContainer>
    );
  if (!isNew && existing.isError) {
    const notFound = existing.error instanceof HttpError && (existing.error.statusCode === 404 || existing.error.statusCode === 403);
    return (
      <PageContainer>
        {notFound ? (
          <EmptyState title="Question not found" description="It may have been deleted, or you don't have access to it." action={<Link to="/create" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Back to my questions</Link>} />
        ) : (
          <ErrorState error={existing.error} onRetry={() => existing.refetch()} />
        )}
      </PageContainer>
    );
  }
  if (!isNew && !isTrack(params.track)) return null;

  const published = q?.status === 'published';
  const report = m.verify.data ?? q?.lastVerify ?? null;
  const verified = !!q?.verified && !dirty;
  const publishBlocker = isNew ? 'Save the question first.' : dirty ? 'Save your changes first.' : code && !q?.verified ? 'Verify the question first: the reference solution must pass and the starter must fail.' : null;

  return (
    <PageContainer className="max-w-7xl">
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <Link to="/create" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> My questions
          </Link>
          <h1 className="display truncate text-[2rem]">{form.title.trim() || (isNew ? 'New question' : 'Untitled')}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge variant="outline">{TRACK_INFO[form.track].name}</Badge>
            {isNew ? <Badge variant="secondary">Not saved</Badge> : published ? <Badge>Published</Badge> : <Badge variant="secondary">Draft</Badge>}
            {code && !isNew && (verified ? <Badge variant="success">Verified ✓</Badge> : <Badge variant="outline">Not verified</Badge>)}
            {dirty && <span className="text-xs text-warning">Unsaved changes</span>}
            {q && <span className="text-xs text-muted-foreground">by {q.authorName}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {published && q && (
            <Link to={`/q/${q.track}/${q.slug}`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <ExternalLink /> Preview as solver
            </Link>
          )}
          {!isNew && (
            <>
              <Tooltip content="Delete">
                <Button variant="ghost" size="icon-sm" onClick={() => setConfirmDelete(true)} aria-label="Delete question" className="hover:text-destructive">
                  <Trash2 />
                </Button>
              </Tooltip>
              <Button variant="outline" size="sm" onClick={() => { setExportOpen(true); m.exportFiles.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) }); }}>
                <Download /> Export
              </Button>
            </>
          )}
          {code && (
            <Button variant="outline" size="sm" onClick={() => void verify()} loading={m.verify.isPending} disabled={saving}>
              {!m.verify.isPending && <ShieldCheck />} Verify
            </Button>
          )}
          {!isNew &&
            (published ? (
              <Button variant="outline" size="sm" loading={m.publish.isPending} onClick={() => m.publish.mutate(false, { onSuccess: () => toast.success('Unpublished'), onError: (e) => toast.error(errorMessage(e)) })}>
                <Undo2 /> Unpublish
              </Button>
            ) : (
              <Tooltip content={publishBlocker}>
                <span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!!publishBlocker}
                    loading={m.publish.isPending}
                    onClick={() => m.publish.mutate(true, { onSuccess: () => toast.success('Published! It now shows up in the track.'), onError: (e) => toast.error(errorMessage(e)) })}
                  >
                    <Upload /> Publish
                  </Button>
                </span>
              </Tooltip>
            ))}
          <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty && !isNew}>
            {!saving && <Save />} {isNew ? 'Create draft' : 'Save'}
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-5">
          <TabsTrigger value="details">
            <FileText /> Details & README
          </TabsTrigger>
          {code && (
            <TabsTrigger value="code">
              <Code2 /> Code
            </TabsTrigger>
          )}
          <TabsTrigger value="solution">
            <KeyRound /> Solution
          </TabsTrigger>
          {code && (
            <TabsTrigger value="verify">
              <ShieldCheck /> Verify
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="details" className="space-y-5">
          <Card className="grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-4">
            <Field label="Track" htmlFor="track" hint={isNew ? undefined : "Can't be changed after creation."}>
              <Select id="track" value={form.track} disabled={!isNew} onChange={(e) => changeTrack(e.target.value as Track)}>
                {TRACKS.map((t) => (
                  <option key={t} value={t}>
                    {TRACK_INFO[t].name} {TRACK_INFO[t].kind === 'reading' ? '(reading)' : '(code)'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Title" htmlFor="title" className="lg:col-span-1">
              <Input id="title" value={form.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder="Rate limiter with tiers" />
            </Field>
            <Field label="Topic" htmlFor="topic">
              <Input id="topic" value={form.topic} maxLength={120} onChange={(e) => set('topic', e.target.value)} placeholder="caching, queues" />
            </Field>
            <Field label="Section" htmlFor="section" hint='Defaults to "Community".'>
              <Input id="section" value={form.section} maxLength={80} onChange={(e) => set('section', e.target.value)} placeholder="Community" />
            </Field>
          </Card>
          <MarkdownEditor label="README.md" value={form.readme} onChange={(v) => set('readme', v)} track={form.track} />
          {code && (
            <p className="text-xs text-muted-foreground">
              Tip: name your test <code className="rounded-[2px] bg-muted px-1">describe</code> blocks <code className="rounded-[2px] bg-muted px-1">L1 · …</code>, <code className="rounded-[2px] bg-muted px-1">L2 · …</code> and{' '}
              <code className="rounded-[2px] bg-muted px-1">L3 · …</code> so results group by level.
            </p>
          )}
        </TabsContent>

        {code && (
          <TabsContent value="code">
            <Suspense
              fallback={
                <div className="flex h-[70vh] items-center justify-center gap-2 rounded-[3px] border border-border text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Loading editor…
                </div>
              }
            >
              <FileGroupsEditor form={form} onFilesChange={setFiles} commands={commands} />
            </Suspense>
          </TabsContent>
        )}

        <TabsContent value="solution">
          <MarkdownEditor label="SOLUTION.md" value={form.solutionMd} onChange={(v) => set('solutionMd', v)} track={form.track} />
        </TabsContent>

        {code && (
          <TabsContent value="verify">
            {isNew ? (
              <EmptyState icon={ShieldCheck} title="Save first" description="Create the draft, then verify it in the sandbox." />
            ) : (
              <VerifyPanel report={report} running={m.verify.isPending} stale={dirty || (!!report?.ok && !q?.verified)} />
            )}
          </TabsContent>
        )}
      </Tabs>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => !o && blocker.state === 'blocked' && blocker.reset()}
        title="Leave without saving?"
        description="You have unsaved changes to this question. They will be lost."
        cancelLabel="Stay"
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => blocker.state === 'blocked' && blocker.proceed()}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this question?"
        description={published ? 'It is published: solvers will lose access, and their progress on it is removed.' : 'This draft will be deleted permanently.'}
        confirmLabel="Delete question"
        destructive
        loading={m.remove.isPending}
        onConfirm={() =>
          m.remove.mutate(undefined, {
            onSuccess: () => {
              allowNav.current = true;
              setConfirmDelete(false);
              toast.success('Question deleted');
              navigate('/create', { replace: true });
            },
            onError: (e) => toast.error(errorMessage(e)),
          })
        }
      />
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} data={m.exportFiles.data} loading={m.exportFiles.isPending} />
    </PageContainer>
  );
}
