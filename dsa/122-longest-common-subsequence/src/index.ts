// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type DiffOp = { type: 'keep' | 'delete' | 'insert'; line: string };

// L1 (and L2: must handle 5000-character strings with O(min(m, n)) extra memory)
export function lcsLength(a: string, b: string): number {
  throw new Error('TODO');
}

// L3: one actual longest common subsequence.
export function lcsString(a: string, b: string): string {
  throw new Error('TODO');
}

// L3: a minimal line diff that turns `a` into `b`.
export function diffLines(a: string[], b: string[]): DiffOp[] {
  throw new Error('TODO');
}
