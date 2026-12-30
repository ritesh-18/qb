// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type EditOp =
  | { type: 'keep'; char: string }
  | { type: 'replace'; from: string; to: string }
  | { type: 'delete'; char: string }
  | { type: 'insert'; char: string };

// L1 (and L2: 5000-character strings, O(min(m, n)) extra memory)
export function minDistance(a: string, b: string): number {
  throw new Error('TODO');
}

// L2: is the edit distance at most k? Must be O((m + n) * k), for 100,000-character strings.
export function withinDistance(a: string, b: string, k: number): boolean {
  throw new Error('TODO');
}

// L3: a minimum-cost list of operations that turns a into b.
export function editScript(a: string, b: string): EditOp[] {
  throw new Error('TODO');
}
