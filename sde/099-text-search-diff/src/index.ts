// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type DiffOpType = 'equal' | 'insert' | 'delete';

export interface DiffOp {
  type: DiffOpType;
  line: string;
}

export interface UnifiedDiffOptions {
  context?: number; // default 3
  fromFile?: string; // default 'a'
  toFile?: string; // default 'b'
}

// L3
export class PatchConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatchConflictError';
  }
}

/** '' is zero lines. Anything else is split on '\n'. */
export function splitLines(text: string): string[] {
  throw new Error('TODO');
}

// L1
export function lcsLength(a: string[], b: string[]): number {
  throw new Error('TODO');
}

export function diffLines(a: string, b: string): DiffOp[] {
  throw new Error('TODO');
}

// L2
export function formatUnified(ops: DiffOp[], options: UnifiedDiffOptions = {}): string {
  throw new Error('TODO');
}

export function unifiedDiff(a: string, b: string, options: UnifiedDiffOptions = {}): string {
  throw new Error('TODO');
}

// L3
export function myersDiff(a: string, b: string): DiffOp[] {
  throw new Error('TODO');
}

export function applyPatch(original: string, patch: string): string {
  throw new Error('TODO');
}
