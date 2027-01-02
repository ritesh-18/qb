import { useEffect, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import { Loader2 } from 'lucide-react';
import { configureMonaco, monaco } from '@/lib/monaco';
import { useTheme } from '@/hooks/useTheme';
import { LANGUAGE_MONACO_IDS, languageOfPath } from '@qbank/shared';

/** Monaco language id for a file, by extension. */
const monacoLang = (path: string) => {
  const l = languageOfPath(path);
  return l ? LANGUAGE_MONACO_IDS[l] : 'plaintext';
};

configureMonaco();

export interface EditorFile {
  /** Path inside the virtual project, e.g. "src/index.ts" or "tests/index.test.ts". */
  path: string;
  value: string;
  readOnly?: boolean;
}

export interface EditorCommands {
  run?: () => void;
  save?: () => void;
}

/**
 * Monaco with one model per file, all under a shared root URI so that
 * imports like '../src/index' resolve across files (and the TS worker sees them all).
 */
export function MultiFileEditor({
  root,
  files,
  active,
  onChange,
  commands,
}: {
  /** e.g. "file:///q/" — must end with a slash and be unique per editor instance. */
  root: string;
  files: EditorFile[];
  active: string;
  onChange: (path: string, value: string) => void;
  commands?: React.RefObject<EditorCommands>;
}) {
  const { theme } = useTheme();
  const suppress = useRef(false);
  const activeFile = files.find((f) => f.path === active);

  // Keep models in sync with the files list: create, update (external changes only) and dispose.
  useEffect(() => {
    const wanted = new Set<string>();
    for (const f of files) {
      const uri = monaco.Uri.parse(root + f.path);
      wanted.add(uri.toString());
      const model = monaco.editor.getModel(uri);
      const lang = monacoLang(f.path);
      if (!model) monaco.editor.createModel(f.value, lang, uri);
      else {
        if (model.getLanguageId() !== lang) monaco.editor.setModelLanguage(model, lang);
        if (model.getValue() === f.value) continue;
        suppress.current = true;
        model.pushEditOperations([], [{ range: model.getFullModelRange(), text: f.value }], () => null);
        suppress.current = false;
      }
    }
    for (const m of monaco.editor.getModels()) {
      if (m.uri.toString().startsWith(root) && !wanted.has(m.uri.toString())) m.dispose();
    }
  }, [files, root]);

  // Dispose every model of this editor on unmount.
  useEffect(
    () => () => {
      for (const m of monaco.editor.getModels()) if (m.uri.toString().startsWith(root)) m.dispose();
    },
    [root],
  );

  const onMount: OnMount = (editor, m) => {
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, () => commands?.current?.run?.());
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => commands?.current?.save?.());
  };

  return (
    <Editor
      path={root + active}
      language={monacoLang(active)}
      defaultValue={activeFile?.value ?? ''}
      theme={theme === 'dark' ? 'qbank-dark' : 'qbank-light'}
      onMount={onMount}
      onChange={(v) => {
        if (!suppress.current && !activeFile?.readOnly) onChange(active, v ?? '');
      }}
      loading={
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading editor…
        </div>
      }
      options={{
        readOnly: !!activeFile?.readOnly,
        readOnlyMessage: { value: 'Test files are read-only.' },
        fontSize: 13.5,
        fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        fontLigatures: true,
        bracketPairColorization: { enabled: false },
        guides: { bracketPairs: false, indentation: true },
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: /\.(py|java|cpp|h|hpp)$/.test(active) ? 4 : 2,
        padding: { top: 12, bottom: 12 },
        renderLineHighlight: 'all',
        smoothScrolling: true,
        cursorSmoothCaretAnimation: 'on',
        stickyScroll: { enabled: false },
        fixedOverflowWidgets: true,
        scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      }}
    />
  );
}
