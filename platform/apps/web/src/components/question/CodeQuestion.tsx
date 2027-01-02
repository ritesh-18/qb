import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, CircleAlert, Code2, FileCode2, FileText, History, KeyRound, Lightbulb, Loader2, Lock, NotebookPen, RotateCcw, SearchCode, Sparkles } from 'lucide-react';
import { LANGUAGE_LABELS, questionLevelIds, type FileMap, type Language, type LevelId, type QuestionDetail, type Submission } from '@qbank/shared';
import { api, errorMessage } from '@/lib/api';
import { FINAL_STATUSES, keys, useSubmission } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { levelFiles, useDraft, type SaveState } from '@/hooks/useDraft';
import { levelState, splitReadme } from '@/lib/levels';
import { LevelBar } from './LevelBar';
import { LanguagePicker } from './LanguagePicker';
import { levelBlocked, mainFile, pickLanguage, rememberLanguage, starterFor } from '@/lib/languages';
import { aiPanel, useAiPageContext } from '@/hooks/useAi';
import { useAiStatus } from '@/lib/ai';
import { nextHintStep } from '@/components/ai/AiPanel';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { Button, ConfirmDialog, Tabs, TabsContent, TabsLine, TabsLineTrigger, Tooltip } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { SplitPane } from './SplitPane';
import { MultiFileEditor, type EditorCommands, type EditorFile } from './MultiFileEditor';
import { QuestionHeader } from './QuestionHeader';
import { SolutionTab } from './SolutionTab';
import { SubmissionsTab } from './SubmissionsTab';
import { NotesPanel } from './NotesPanel';
import { MOD, RunPanel } from './RunPanel';

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === 'idle') return null;
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      {state === 'saving' && (
        <>
          <Loader2 className="size-3 animate-spin" /> Saving
        </>
      )}
      {state === 'saved' && (
        <>
          <Check className="size-3 text-success" /> Saved
        </>
      )}
      {state === 'dirty' && <span className="size-1.5 rounded-[1px] bg-warning" aria-label="Unsaved changes" />}
      {state === 'error' && (
        <span className="flex items-center gap-1 text-destructive">
          <CircleAlert className="size-3" /> Not saved
        </span>
      )}
    </span>
  );
}

const sameFiles = (a: FileMap, b: FileMap) => Object.keys(b).every((k) => (a[k] ?? '').trim() === (b[k] ?? '').trim());

export default function CodeQuestion({ q }: { q: QuestionDetail }) {
  const qc = useQueryClient();
  // Level mode (DSA): L1, L2 and L3 are separate workspaces with their own code and runs.
  const levelIds = useMemo(() => questionLevelIds(q), [q]);
  const levelMode = levelIds.length > 0;
  const levelKey = `qb-level:${q.id}`;
  const [level, setLevelState] = useState<LevelId>(() => {
    const saved = localStorage.getItem(levelKey) as LevelId | null;
    if (saved && levelIds.includes(saved)) return saved;
    return levelIds.find((id) => levelState(q.progress.levels, id).state !== 'passed') ?? levelIds[0] ?? 'L1';
  });
  const setLevel = (l: LevelId) => {
    setLevelState(l);
    localStorage.setItem(levelKey, l);
  };
  const [showAllLevels, setShowAllLevels] = useState(false);
  // Language: each one keeps its own draft; the choice is remembered per question and as the default elsewhere.
  const [language, setLanguageState] = useState<Language>(() => pickLanguage(q));
  const multiLang = q.languages.length > 1;
  const blockedLevels = useMemo(() => {
    const out: Partial<Record<LevelId, string>> = {};
    for (const id of levelIds) {
      const why = levelBlocked(q, language, id);
      if (why) out[id] = why;
    }
    return out;
  }, [q, language, levelIds]);
  const setLanguage = (l: Language) => {
    setLanguageState(l);
    rememberLanguage(q.id, l);
    if (levelMode && levelBlocked(q, l, level)) {
      const ok = levelIds.find((id) => !levelBlocked(q, l, id));
      if (ok) setLevel(ok);
    }
  };
  // A level the language can't run (e.g. restored from storage): move to one it can.
  useEffect(() => {
    if (!levelMode || !blockedLevels[level]) return;
    const ok = levelIds.find((id) => !blockedLevels[id]);
    if (ok) setLevelState(ok);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blockedLevels]);
  const draft = useDraft(q, levelIds, language);
  const starter = useMemo(() => starterFor(q, language), [q, language]);
  const currentFiles = useMemo(() => (levelMode ? levelFiles(draft.files, level) : draft.files), [levelMode, draft.files, level]);
  const readme = useMemo(() => splitReadme(q.readme), [q.readme]);
  const aiStatus = useAiStatus();
  const aiOn = !!aiStatus.data?.enabled;
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [mobilePane, setMobilePane] = useState<'problem' | 'code'>('problem');
  const [leftTab, setLeftTab] = useState('description');
  const [bottomTab, setBottomTab] = useState('result');
  const [collapsed, setCollapsed] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  // One "last run" per level, so switching levels shows that level's result.
  const [submissionIds, setSubmissionIds] = useState<Record<string, string>>({});
  const runKey = `${language}:${levelMode ? level : 'all'}`;
  const submissionId = submissionIds[runKey] ?? null;
  const sub = useSubmission(submissionId);

  const starterNames = useMemo(() => Object.keys(starter), [starter]);
  const testNames = useMemo(() => Object.keys(q.testFiles), [q.testFiles]);
  const main = mainFile(language, starterNames);
  const [activeChoice, setActive] = useState(() => `src/${main}`);

  const editorFiles: EditorFile[] = useMemo(
    () => [
      ...Object.entries(currentFiles)
        .sort(([a], [b]) => (a === main ? -1 : b === main ? 1 : a.localeCompare(b)))
        .map(([name, value]) => ({ path: `src/${name}`, value })),
      ...Object.entries(q.testFiles).map(([name, value]) => ({ path: `tests/${name}`, value, readOnly: true })),
    ],
    [currentFiles, q.testFiles, main],
  );
  // After a language switch the chosen file may not exist: fall back to the language's main file.
  const active = editorFiles.some((f) => f.path === activeChoice) ? activeChoice : `src/${main}`;

  const run = useMutation({
    mutationFn: (mode: 'run' | 'check') =>
      api.post<Submission>('/submissions', {
        questionId: q.id,
        mode,
        files: levelMode ? levelFiles(draft.current(), level) : draft.current(),
        level: levelMode ? level : null,
        language,
      }),
    onSuccess: (s) => {
      qc.setQueryData(keys.submission(s.id), s);
      setSubmissionIds((m) => ({ ...m, [`${s.language ?? 'ts'}:${s.level ?? 'all'}`]: s.id }));
    },
    onError: (e) => toast.error("Couldn't start the run", { description: errorMessage(e) }),
  });

  const startRun = useCallback(
    (mode: 'run' | 'check') => {
      if (run.isPending || sub.data?.status === 'queued' || sub.data?.status === 'running') return;
      if (levelMode && blockedLevels[level]) {
        toast.error(`${level} can't run in ${LANGUAGE_LABELS[language]}`, { description: blockedLevels[level] });
        return;
      }
      setCollapsed(false);
      setBottomTab('result');
      if (!isWide) setMobilePane('code');
      if (draft.state === 'dirty') void draft.saveNow();
      run.mutate(mode);
    },
    [run, sub.data?.status, draft, isWide, levelMode, blockedLevels, level, language],
  );

  // Shortcuts, both inside Monaco (commands) and on the rest of the page.
  const commands = useRef<EditorCommands>({});
  commands.current = {
    run: () => startRun('run'),
    save: () => {
      void draft.saveNow().then(() => toast.success('Draft saved', { duration: 1200 }));
    },
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commands.current.run?.();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        commands.current.save?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Tell the assistant what's on screen: question, level, current code, last run.
  useAiPageContext({
    questionId: q.id,
    title: q.title,
    track: q.track,
    kind: q.kind,
    level: levelMode ? level : null,
    language,
    getFiles: () => (levelMode ? levelFiles(draft.current(), level) : draft.current()),
    lastRun: sub.data && FINAL_STATUSES.has(sub.data.status) ? { id: sub.data.id, status: sub.data.status } : null,
  });

  // When a run finishes, refresh progress and history.
  const finalStatus = sub.data && FINAL_STATUSES.has(sub.data.status) ? sub.data.status : null;
  useEffect(() => {
    if (!finalStatus) return;
    void qc.invalidateQueries({ queryKey: keys.question(q.track, q.slug) });
    void qc.invalidateQueries({ queryKey: ['submissions'] });
    void qc.invalidateQueries({ queryKey: keys.tracks });
    if (finalStatus === 'passed') {
      const lv = sub.data?.level;
      toast.success(lv ? `${lv} passed` : 'All tests passed', lv ? { description: 'Every level passed means the question is solved.' } : undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finalStatus, submissionId, qc, q.track, q.slug]);

  const left = (
    <Tabs value={leftTab} onValueChange={setLeftTab} className="flex h-full min-h-0 flex-col">
      <TabsLine className="shrink-0 overflow-x-auto">
        <TabsLineTrigger value="description">
          <FileText /> Description
        </TabsLineTrigger>
        <TabsLineTrigger value="solution">
          <KeyRound /> Solution
        </TabsLineTrigger>
        <TabsLineTrigger value="submissions">
          <History /> Submissions
        </TabsLineTrigger>
        <TabsLineTrigger value="notes">
          <NotebookPen /> Notes
        </TabsLineTrigger>
      </TabsLine>
      <TabsContent value="description" className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <div className="px-5 py-5">
          {levelMode ? (
            <>
              <Markdown track={q.track} onSolutionLink={() => setLeftTab('solution')}>
                {readme.intro}
              </Markdown>
              {showAllLevels ? (
                <Markdown track={q.track} onSolutionLink={() => setLeftTab('solution')}>
                  {levelIds.map((id) => readme.sections[id] ?? '').join('\n\n')}
                </Markdown>
              ) : (
                <div className="mt-6 border-l-[3px] border-foreground pl-4">
                  <Markdown track={q.track} onSolutionLink={() => setLeftTab('solution')}>
                    {readme.sections[level] ?? ''}
                  </Markdown>
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-dashed border-border pt-4 font-mono text-[12px]">
                {levelIds.indexOf(level) < levelIds.length - 1 && !showAllLevels && (
                  <button type="button" className="text-foreground underline underline-offset-4" onClick={() => setLevel(levelIds[levelIds.indexOf(level) + 1]!)}>
                    next: {levelIds[levelIds.indexOf(level) + 1]} →
                  </button>
                )}
                <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setShowAllLevels((s) => !s)}>
                  {showAllLevels ? `show only ${level}` : 'read all levels'}
                </button>
              </div>
              {readme.outro && (
                <div className="mt-6">
                  <Markdown track={q.track} onSolutionLink={() => setLeftTab('solution')}>
                    {readme.outro}
                  </Markdown>
                </div>
              )}
            </>
          ) : (
          <>
          {q.levels.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              {q.levels.map((l, i) => {
                const result = q.progress.levels[i];
                const done = result && result.total > 0 && result.passed === result.total;
                return (
                  <span key={l} className={cn('inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-xs', done ? 'border-success/30 bg-success/10 text-success' : 'border-border text-muted-foreground')}>
                    {done && <Check className="size-3" />}
                    {l}
                  </span>
                );
              })}
            </div>
          )}
          <Markdown track={q.track} onSolutionLink={() => setLeftTab('solution')}>
            {q.readme}
          </Markdown>
          </>
          )}
        </div>
      </TabsContent>
      <TabsContent value="solution" className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <SolutionTab q={q} language={language} />
      </TabsContent>
      <TabsContent value="submissions" className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <SubmissionsTab questionId={q.id} />
      </TabsContent>
      <TabsContent value="notes" className="min-h-0 flex-1 overflow-y-auto p-5 scroll-thin">
        <NotesPanel q={q} rows={18} />
      </TabsContent>
    </Tabs>
  );

  const fileTabs = (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-muted/30 pr-2">
      <div className="flex min-w-0 flex-1 items-stretch self-stretch overflow-x-auto scroll-thin">
        {editorFiles.map((f) => {
          const isActive = f.path === active;
          return (
            <button
              key={f.path}
              type="button"
              onClick={() => setActive(f.path)}
              title={f.path}
              className={cn(
                'flex shrink-0 items-center gap-1.5 border-r border-border px-3 font-mono text-xs transition-colors',
                isActive ? 'bg-background text-foreground shadow-[inset_0_-2px_0_var(--color-primary)]' : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
              )}
            >
              {f.readOnly ? <Lock className="size-3 text-muted-foreground" /> : <FileCode2 className="size-3.5 text-muted-foreground" />}
              {f.readOnly ? f.path : f.path.replace(/^src\//, '')}
            </button>
          );
        })}
      </div>
      {levelMode && levelIds.indexOf(level) > 0 && (() => {
        const prev = levelIds[levelIds.indexOf(level) - 1]!;
        const prevFiles = levelFiles(draft.files, prev);
        if (blockedLevels[prev] || !sameFiles(currentFiles, starter) || sameFiles(prevFiles, starter)) return null;
        return (
          <Tooltip content={`Copy your ${prev} code into ${level} and keep going from there`}>
            <Button
              variant="outline"
              size="sm"
              className="h-7 shrink-0 font-mono text-[12px]"
              onClick={() => {
                const patch: FileMap = {};
                for (const [name, code] of Object.entries(prevFiles)) patch[`${level}/${name}`] = code;
                draft.replace(patch);
                toast.success(`Started ${level} from your ${prev} code`);
              }}
            >
              start from my {prev} code
            </Button>
          </Tooltip>
        );
      })()}
      <SaveIndicator state={draft.state} />
      <LanguagePicker languages={q.languages} value={language} onChange={setLanguage} />
      <Tooltip content={`${levelMode ? `Reset ${level}` : 'Reset'}${multiLang ? ` (${LANGUAGE_LABELS[language]})` : ''} to the starter code`}>
        <Button variant="ghost" size="icon-sm" onClick={() => setConfirmReset(true)} aria-label="Reset to starter">
          <RotateCcw />
        </Button>
      </Tooltip>
    </div>
  );

  const right = (
    <SplitPane
      direction="vertical"
      initial={62}
      min={25}
      max={85}
      storageKey="qb-split-v"
      secondCollapsed={collapsed}
      first={
        <div className="flex h-full min-h-0 flex-col">
          {fileTabs}
          <div className="min-h-0 flex-1">
            <MultiFileEditor
              key={`${language}:${levelMode ? level : 'all'}`}
              root={`file:///q/${language}/${levelMode ? `${level}/` : ''}`}
              files={editorFiles}
              active={active}
              onChange={(p, v) => {
                const name = p.replace(/^src\//, '');
                draft.update(levelMode ? `${level}/${name}` : name, v);
              }}
              commands={commands}
            />
          </div>
        </div>
      }
      second={
        <RunPanel
          submission={sub.data}
          sending={run.isPending}
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
          onRun={startRun}
          hasChecks={q.hasChecks || q.kind === 'bugsquash'}
          runLabel={levelMode ? `Run ${level}` : 'Run'}
          aiAction={
            aiOn && sub.data && FINAL_STATUSES.has(sub.data.status) ? (
              sub.data.status === 'passed' ? (
                <Button variant="outline" size="sm" className="font-mono text-[12px]" onClick={() => aiPanel.ask({ mode: 'review', submissionId: sub.data!.id })}>
                  <Sparkles className="text-brand" /> ai review
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="font-mono text-[12px]" onClick={() => aiPanel.ask({ mode: 'debug', submissionId: sub.data!.id })}>
                  <SearchCode className="text-brand" /> why failing?
                </Button>
              )
            ) : null
          }
          tab={bottomTab}
          onTab={setBottomTab}
        />
      }
      className="h-full"
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <QuestionHeader q={q}>
        {aiOn && (
          <Tooltip content="A nudge from the assistant, three steps, never the full answer">
            <Button variant="ghost" size="sm" className="font-mono text-[12px]" onClick={() => aiPanel.ask({ mode: 'hint', hintStep: nextHintStep(q.id, levelMode ? level : null) })}>
              <Lightbulb className="text-brand" /> hint {nextHintStep(q.id, levelMode ? level : null)}/3
            </Button>
          </Tooltip>
        )}
        {q.progress.hintsUsed > 0 && (
          <span className="hidden whitespace-nowrap font-mono text-[11px] text-muted-foreground 2xl:inline" title="AI hints used on this question">
            {q.progress.hintsUsed} hint{q.progress.hintsUsed === 1 ? '' : 's'} used ·
          </span>
        )}
        <span className="hidden whitespace-nowrap text-xs text-muted-foreground 2xl:inline">
          {levelMode ? `${MOD}+Enter runs ${level}` : `${testNames.length} test file${testNames.length === 1 ? '' : 's'} · ${MOD}+Enter to run`}
        </span>
      </QuestionHeader>
      {levelMode && <LevelBar ids={levelIds} titles={q.levels} results={q.progress.levels} active={level} onChange={setLevel} disabled={blockedLevels} />}
      {!isWide && (
        <div className="flex shrink-0 gap-1 border-b border-border p-1.5">
          {(['problem', 'code'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setMobilePane(p)}
              className={cn('flex flex-1 items-center justify-center gap-1.5 rounded-[3px] py-1.5 text-sm font-medium', mobilePane === p ? 'bg-accent text-foreground' : 'text-muted-foreground')}
            >
              {p === 'problem' ? <FileText className="size-4" /> : <Code2 className="size-4" />}
              {p === 'problem' ? 'Problem' : 'Code'}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1">
        {isWide ? (
          <SplitPane direction="horizontal" initial={42} min={25} max={70} storageKey="qb-split-h" first={left} second={right} className="h-full" />
        ) : (
          <>
            <div className={cn('h-full', mobilePane !== 'problem' && 'hidden')}>{left}</div>
            <div className={cn('h-full', mobilePane !== 'code' && 'hidden')}>{right}</div>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={`${levelMode ? `Reset ${level}` : 'Reset'}${multiLang ? ` (${LANGUAGE_LABELS[language]})` : ''} to the starter code?`}
        description={
          (levelMode ? `This throws away your ${level} code. Your other levels are kept.` : 'This throws away your current code in every file and clears the saved draft.') +
          (multiLang ? ` Your code in other languages is kept.` : '') +
          " It can't be undone."
        }
        confirmLabel="Reset code"
        destructive
        onConfirm={() => {
          setConfirmReset(false);
          void draft.reset(levelMode ? level : undefined).then(() => toast.success(levelMode ? `${level} reset to starter` : 'Code reset to starter'));
        }}
      />
    </div>
  );
}
