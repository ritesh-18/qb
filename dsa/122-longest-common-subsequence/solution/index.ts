export type DiffOp = { type: 'keep' | 'delete' | 'insert'; line: string };

// L1 + L2: length only, two rolling rows over the shorter string.
export function lcsLength(a: string, b: string): number {
  if (b.length > a.length) [a, b] = [b, a];
  const n = b.length;
  if (n === 0) return 0;
  let prev = new Int32Array(n + 1);
  let cur = new Int32Array(n + 1);
  for (let i = 1; i <= a.length; i++) {
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      if (ca === b.charCodeAt(j - 1)) cur[j] = prev[j - 1]! + 1;
      else cur[j] = Math.max(prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n]!;
}

// Suffix table: t[i*(n+1)+j] = LCS length of a[i..] and b[j..].
// Filling from the end lets the reconstruction walk forwards.
function suffixTable<T>(a: ArrayLike<T>, b: ArrayLike<T>): Int32Array {
  const m = a.length;
  const n = b.length;
  const w = n + 1;
  const t = new Int32Array((m + 1) * w);
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
    }
  }
  return t;
}

// L3
export function lcsString(a: string, b: string): string {
  const t = suffixTable(a, b);
  const w = b.length + 1;
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push(a[i]!);
      i++;
      j++;
    } else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) i++;
    else j++;
  }
  return out.join('');
}

// L3
export function diffLines(a: string[], b: string[]): DiffOp[] {
  const t = suffixTable(a, b);
  const w = b.length + 1;
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      ops.push({ type: 'keep', line: a[i]! });
      i++;
      j++;
    } else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) {
      ops.push({ type: 'delete', line: a[i]! });
      i++;
    } else {
      ops.push({ type: 'insert', line: b[j]! });
      j++;
    }
  }
  while (i < a.length) ops.push({ type: 'delete', line: a[i++]! });
  while (j < b.length) ops.push({ type: 'insert', line: b[j++]! });
  return ops;
}
