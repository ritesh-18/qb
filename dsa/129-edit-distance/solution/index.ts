export type EditOp =
  | { type: 'keep'; char: string }
  | { type: 'replace'; from: string; to: string }
  | { type: 'delete'; char: string }
  | { type: 'insert'; char: string };

// L1 + L2: two rows sized by the shorter string.
export function minDistance(a: string, b: string): number {
  if (b.length > a.length) [a, b] = [b, a]; // distance is symmetric
  const n = b.length;
  let prev = new Int32Array(n + 1);
  let cur = new Int32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      if (ca === b.charCodeAt(j - 1)) cur[j] = prev[j - 1]!;
      else cur[j] = 1 + Math.min(prev[j - 1]!, prev[j]!, cur[j - 1]!); // replace, delete, insert
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n]!;
}

// L2: is the distance at most k? Only cells with |i - j| <= k can matter, so O((m + n) * k).
export function withinDistance(a: string, b: string, k: number): boolean {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > k) return false;
  const width = 2 * k + 1;
  const CAP = k + 1; // any value above k is as good as "too far"
  // Row i stores D(i, j) at offset d = j - i + k.
  let prev = new Int32Array(width).fill(CAP);
  let cur = new Int32Array(width).fill(CAP);
  for (let d = k; d < width && d - k <= n; d++) prev[d] = d - k; // D(0, j) = j
  for (let i = 1; i <= m; i++) {
    cur.fill(CAP);
    let rowMin = CAP;
    const ca = a.charCodeAt(i - 1);
    for (let d = 0; d < width; d++) {
      const j = i + d - k;
      if (j < 0) continue;
      if (j > n) break;
      let v: number;
      if (j === 0) v = i;
      else {
        const diag = prev[d]!; // D(i-1, j-1)
        v = ca === b.charCodeAt(j - 1) ? diag : 1 + diag;
        if (d + 1 < width) v = Math.min(v, 1 + prev[d + 1]!); // D(i-1, j): delete
        if (d > 0) v = Math.min(v, 1 + cur[d - 1]!); // D(i, j-1): insert
      }
      if (v > CAP) v = CAP;
      cur[d] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > k) return false; // every path already costs more than k
    [prev, cur] = [cur, prev];
  }
  return prev[n - m + k]! <= k;
}

// L3: an edit script of minimum cost.
export function editScript(a: string, b: string): EditOp[] {
  const m = a.length;
  const n = b.length;
  const w = n + 1;
  // D[i*w+j] = distance from a[i..] to b[j..]; filled backwards so we can walk forwards.
  const D = new Int32Array((m + 1) * w);
  for (let i = m; i >= 0; i--) {
    for (let j = n; j >= 0; j--) {
      const idx = i * w + j;
      if (i === m) D[idx] = n - j;
      else if (j === n) D[idx] = m - i;
      else if (a[i] === b[j]) D[idx] = D[idx + w + 1]!;
      else D[idx] = 1 + Math.min(D[idx + w + 1]!, D[idx + w]!, D[idx + 1]!);
    }
  }
  const ops: EditOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    const here = D[i * w + j]!;
    if (i < m && j < n && a[i] === b[j] && here === D[(i + 1) * w + j + 1]) {
      ops.push({ type: 'keep', char: a[i]! });
      i++;
      j++;
    } else if (i < m && j < n && here === 1 + D[(i + 1) * w + j + 1]!) {
      ops.push({ type: 'replace', from: a[i]!, to: b[j]! });
      i++;
      j++;
    } else if (i < m && here === 1 + D[(i + 1) * w + j]!) {
      ops.push({ type: 'delete', char: a[i]! });
      i++;
    } else {
      ops.push({ type: 'insert', char: b[j]! });
      j++;
    }
  }
  return ops;
}
