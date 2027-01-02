// Bundles Monaco locally (no CDN): TypeScript/JavaScript with the language service, plus syntax
// highlighting only (no workers) for Python, Java and C++.
// This module is imported only by the lazily loaded question page.
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import 'monaco-editor/esm/vs/editor/edcore.main';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution';
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution';
import 'monaco-editor/esm/vs/language/typescript/monaco.contribution';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { loader } from '@monaco-editor/react';

window.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  },
};

const VITEST_STUB = `
declare module 'vitest' {
  type Fn = (...args: any[]) => any;
  interface TestFn {
    (name: string, fn?: () => unknown | Promise<unknown>, timeout?: number): void;
    skip: TestFn; only: TestFn; todo: (name: string) => void; concurrent: TestFn;
    each: (cases: readonly any[]) => (name: string, fn: (...args: any[]) => unknown) => void;
  }
  interface Matchers {
    not: Matchers; resolves: Matchers; rejects: Matchers;
    [matcher: string]: any;
  }
  interface Expect {
    (actual: unknown, message?: string): Matchers;
    [helper: string]: any;
  }
  interface Mock extends Fn {
    mock: { calls: any[][]; results: { type: string; value: any }[]; instances: any[] };
    [method: string]: any;
  }
  export const describe: TestFn;
  export const it: TestFn;
  export const test: TestFn;
  export const expect: Expect;
  export function beforeEach(fn: () => unknown): void;
  export function afterEach(fn: () => unknown): void;
  export function beforeAll(fn: () => unknown): void;
  export function afterAll(fn: () => unknown): void;
  export const vi: {
    fn<T extends Fn = Fn>(impl?: T): Mock & T;
    spyOn(obj: any, method: string, accessType?: 'get' | 'set'): Mock;
    useFakeTimers(opts?: any): any; useRealTimers(): any;
    advanceTimersByTime(ms: number): any; advanceTimersByTimeAsync(ms: number): Promise<any>;
    runAllTimers(): any; runAllTimersAsync(): Promise<any>; runOnlyPendingTimers(): any;
    setSystemTime(time: number | Date | string): any; getRealSystemTime(): number;
    restoreAllMocks(): any; clearAllMocks(): any; resetAllMocks(): any;
    [helper: string]: any;
  };
  export type Mocked<T> = T & { [K in keyof T]: T[K] & Mock };
}
declare module 'node:*' { const anyExport: any; export = anyExport; }
declare var process: { env: Record<string, string | undefined>; [k: string]: any };
declare var Buffer: any;
declare function require(id: string): any;
`;

let configured = false;

export function configureMonaco() {
  if (configured) return;
  configured = true;
  const ts = monaco.languages.typescript;
  const opts: monaco.languages.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ES2020 + 2 /* ES2022 */,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    strict: true,
    noImplicitAny: true,
    esModuleInterop: true,
    allowNonTsExtensions: true,
    lib: ['es2022', 'dom'],
    noEmit: true,
    skipLibCheck: true,
  };
  ts.typescriptDefaults.setCompilerOptions(opts);
  ts.typescriptDefaults.setEagerModelSync(true);
  ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });
  ts.typescriptDefaults.addExtraLib(VITEST_STUB, 'file:///node_modules/@types/qbank-vitest/index.d.ts');

  // Notebook themes: the editor sits on the same paper as the page, with ink-first syntax colours.
  monaco.editor.defineTheme('qbank-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '7d7767', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'ebe6da', fontStyle: 'bold' },
      { token: 'string', foreground: '7cc9a0' },
      { token: 'number', foreground: 'f08a6a' },
      { token: 'type', foreground: 'e0b27a' },
      { token: 'identifier', foreground: 'd8d2c4' },
      { token: 'delimiter', foreground: '948d7d' },
    ],
    colors: {
      'editor.background': '#161512',
      'editorGutter.background': '#161512',
      'editor.foreground': '#ebe6da',
      'editor.lineHighlightBackground': '#1f1d19',
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#4d493f',
      'editorLineNumber.activeForeground': '#bdb6a6',
      'editorCursor.foreground': '#52b886',
      'editor.selectionBackground': '#8a742066',
      'editorIndentGuide.background1': '#26241f',
      'editorWidget.background': '#1d1c18',
      'editorWidget.border': '#2e2b25',
      'scrollbarSlider.background': '#ebe6da18',
    },
  });
  monaco.editor.defineTheme('qbank-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '8b8473', fontStyle: 'italic' },
      { token: 'keyword', foreground: '1a1916', fontStyle: 'bold' },
      { token: 'string', foreground: '176a45' },
      { token: 'number', foreground: 'b0461f' },
      { token: 'type', foreground: '7a4a12' },
      { token: 'identifier', foreground: '2b2925' },
      { token: 'delimiter', foreground: '6f6a5f' },
    ],
    colors: {
      'editor.background': '#faf8f3',
      'editorGutter.background': '#faf8f3',
      'editor.foreground': '#1a1916',
      'editor.lineHighlightBackground': '#f1ede3',
      'editor.lineHighlightBorder': '#00000000',
      'editorLineNumber.foreground': '#bcb4a3',
      'editorLineNumber.activeForeground': '#4a4740',
      'editorCursor.foreground': '#176a45',
      'editor.selectionBackground': '#f6dc6c99',
      'editorIndentGuide.background1': '#e9e4d8',
      'editorWidget.background': '#fbfaf6',
      'editorWidget.border': '#d9d2c3',
    },
  });

  loader.config({ monaco });
}

export { monaco };
