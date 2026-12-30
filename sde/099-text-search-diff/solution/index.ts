export type DiffOpType = 'equal' | 'insert' | 'delete';

export interface DiffOp {
  type: DiffOpType;
  line: string;
}

export interface UnifiedDiffOptions {
  context?: number;
  fromFile?: string;
  toFile?: string;
}

export class PatchConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatchConflictError';
  }
}

/** '' is zero lines. Anything else is split on '\n' (a trailing '\n' gives a final '' line). */
export function splitLines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

// ---- L1 ----

export function lcsLength(a: string[], b: string[]): number {
  // Two rolling rows: O(n·m) time, O(m) space.
  let prev = new Int32Array(b.length + 1);
  let cur = new Int32Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length]!;
}

export function diffLines(a: string, b: string): DiffOp[] {
  const A = splitLines(a);
  const B = splitLines(b);
  const n = A.length;
  const m = B.length;
  const w = m + 1;
  // dp[i*w + j] = LCS length of the suffixes A[i..] and B[j..]
  const dp = new Int32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * w + j] =
        A[i] === B[j] ? dp[(i + 1) * w + j + 1]! + 1 : Math.max(dp[(i + 1) * w + j]!, dp[i * w + j + 1]!);
    }
  }
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      ops.push({ type: 'equal', line: A[i]! });
      i++;
      j++;
    } else if (dp[(i + 1) * w + j]! >= dp[i * w + j + 1]!) {
      ops.push({ type: 'delete', line: A[i++]! }); // ties: delete first
    } else {
      ops.push({ type: 'insert', line: B[j++]! });
    }
  }
  while (i < n) ops.push({ type: 'delete', line: A[i++]! });
  while (j < m) ops.push({ type: 'insert', line: B[j++]! });
  return ops;
}

// ---- L2 ----

const PREFIX: Record<DiffOpType, string> = { equal: ' ', delete: '-', insert: '+' };

export function formatUnified(ops: DiffOp[], options: UnifiedDiffOptions = {}): string {
  const context = options.context ?? 3;
  if (!Number.isInteger(context) || context < 0) throw new RangeError('context must be an integer >= 0');
  const changes: number[] = [];
  ops.forEach((op, idx) => {
    if (op.type !== 'equal') changes.push(idx);
  });
  if (changes.length === 0) return '';

  // oldBefore[idx] / newBefore[idx] = how many old/new lines come before ops[idx]
  const oldBefore = new Array<number>(ops.length + 1);
  const newBefore = new Array<number>(ops.length + 1);
  oldBefore[0] = 0;
  newBefore[0] = 0;
  ops.forEach((op, idx) => {
    oldBefore[idx + 1] = oldBefore[idx]! + (op.type === 'insert' ? 0 : 1);
    newBefore[idx + 1] = newBefore[idx]! + (op.type === 'delete' ? 0 : 1);
  });

  let out = `--- ${options.fromFile ?? 'a'}\n+++ ${options.toFile ?? 'b'}\n`;
  let c = 0;
  while (c < changes.length) {
    const first = changes[c]!;
    let last = first;
    // Merge the next change into this hunk if the equal lines between them fit in 2·context.
    while (c + 1 < changes.length && changes[c + 1]! - last - 1 <= 2 * context) last = changes[++c]!;
    c++;
    const start = Math.max(0, first - context);
    const end = Math.min(ops.length, last + context + 1);
    const oldCount = oldBefore[end]! - oldBefore[start]!;
    const newCount = newBefore[end]! - newBefore[start]!;
    // A range with 0 lines names the line *before* it (GNU convention).
    const oldStart = oldCount === 0 ? oldBefore[start]! : oldBefore[start]! + 1;
    const newStart = newCount === 0 ? newBefore[start]! : newBefore[start]! + 1;
    out += `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n`;
    for (let k = start; k < end; k++) out += PREFIX[ops[k]!.type] + ops[k]!.line + '\n';
  }
  return out;
}

export function unifiedDiff(a: string, b: string, options: UnifiedDiffOptions = {}): string {
  return formatUnified(diffLines(a, b), options);
}

// ---- L3 ----

/** Myers' O((N+M)·D) greedy diff. D is the number of inserted plus deleted lines. */
export function myersDiff(a: string, b: string): DiffOp[] {
  const A = splitLines(a);
  const B = splitLines(b);
  const n = A.length;
  const m = B.length;
  const max = n + m;
  const off = max + 1;
  // v[off + k] = furthest x reached on diagonal k (k = x - y)
  const v = new Int32Array(2 * max + 3);
  // trace[d] = v[-d..d] as it was *before* step d (i.e. after step d-1)
  const trace: Int32Array[] = [];
  let finalD = -1;

  outer: for (let d = 0; d <= max; d++) {
    trace.push(v.slice(off - d, off + d + 1));
    for (let k = -d; k <= d; k += 2) {
      const down = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!);
      let x = down ? v[off + k + 1]! : v[off + k - 1]! + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) {
        x++;
        y++;
      }
      v[off + k] = x;
      if (x >= n && y >= m) {
        finalD = d;
        break outer;
      }
    }
  }

  const ops: DiffOp[] = [];
  let x = n;
  let y = m;
  for (let d = finalD; d > 0; d--) {
    const snap = trace[d]!;
    const at = (k: number) => snap[k + d]!;
    const k = x - y;
    const prevK = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const prevX = at(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      y--;
      ops.push({ type: 'equal', line: A[--x]! });
    }
    if (x === prevX) ops.push({ type: 'insert', line: B[--y]! });
    else ops.push({ type: 'delete', line: A[--x]! });
  }
  while (x > 0 && y > 0) {
    y--;
    ops.push({ type: 'equal', line: A[--x]! });
  }
  return ops.reverse();
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

export function applyPatch(original: string, patch: string): string {
  const src = splitLines(original);
  const out: string[] = [];
  let pos = 0; // next unread line of src
  const lines = patch.split('\n');
  let i = 0;
  while (i < lines.length && !lines[i]!.startsWith('@@')) i++; // skip '---' / '+++' headers

  while (i < lines.length) {
    const header = lines[i]!;
    if (header === '') {
      i++;
      continue;
    }
    const mt = HUNK.exec(header);
    if (!mt) throw new Error(`malformed patch line: ${header}`);
    const oldStart = Number(mt[1]);
    const oldCount = mt[2] === undefined ? 1 : Number(mt[2]);
    const at = oldCount === 0 ? oldStart : oldStart - 1;
    if (at < pos || at > src.length) throw new PatchConflictError(`hunk at line ${oldStart} is out of order or out of range`);
    while (pos < at) out.push(src[pos++]!);
    i++;
    let seenOld = 0;
    for (; i < lines.length && !lines[i]!.startsWith('@@'); i++) {
      const l = lines[i]!;
      if (l === '' || l.startsWith('\\')) continue; // trailing blank / "\ No newline"
      const tag = l[0];
      const text = l.slice(1);
      if (tag === '+') {
        out.push(text);
      } else if (tag === ' ' || tag === '-') {
        if (src[pos] !== text) {
          throw new PatchConflictError(`line ${pos + 1}: expected ${JSON.stringify(text)}, found ${JSON.stringify(src[pos])}`);
        }
        if (tag === ' ') out.push(text);
        pos++;
        seenOld++;
      } else {
        throw new Error(`malformed patch line: ${l}`);
      }
    }
    if (seenOld !== oldCount) throw new Error(`malformed patch: hunk expected ${oldCount} old lines, got ${seenOld}`);
  }
  while (pos < src.length) out.push(src[pos++]!);
  return out.join('\n');
}
