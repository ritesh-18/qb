const A = 'a'.charCodeAt(0);

interface Graph {
  present: boolean[]; // which of the 26 letters appear at all
  adj: Set<number>[]; // adj[x] contains y  =>  x comes before y
  indegree: number[];
}

/**
 * Build the "comes before" graph from ADJACENT word pairs only. Each pair gives at most one rule:
 * the first position where they differ. Returns null if a word is followed by its own strict prefix.
 */
function buildGraph(words: string[]): Graph | null {
  const present = new Array<boolean>(26).fill(false);
  for (const w of words) {
    for (let i = 0; i < w.length; i++) {
      const c = w.charCodeAt(i) - A;
      if (c < 0 || c >= 26) throw new RangeError(`words may contain only a-z, got ${JSON.stringify(w)}`);
      present[c] = true;
    }
  }
  const adj = Array.from({ length: 26 }, () => new Set<number>());
  const indegree = new Array<number>(26).fill(0);
  for (let i = 0; i + 1 < words.length; i++) {
    const a = words[i]!, b = words[i + 1]!;
    const len = Math.min(a.length, b.length);
    let j = 0;
    while (j < len && a[j] === b[j]) j++;
    if (j === len) {
      if (a.length > b.length) return null; // "abc" before "ab" can't happen in any order
      continue;
    }
    const x = a.charCodeAt(j) - A, y = b.charCodeAt(j) - A;
    if (!adj[x]!.has(y)) {
      adj[x]!.add(y);
      indegree[y]!++;
    }
  }
  return { present, adj, indegree };
}

export function alienOrder(words: string[]): string {
  const g = buildGraph(words);
  if (!g) return '';
  // Kahn's algorithm: repeatedly output a letter with no remaining "must come after" constraints.
  const queue: number[] = [];
  for (let c = 0; c < 26; c++) if (g.present[c] && g.indegree[c] === 0) queue.push(c);
  let out = '';
  for (let qi = 0; qi < queue.length; qi++) {
    const c = queue[qi]!;
    out += String.fromCharCode(A + c);
    for (const d of g.adj[c]!) if (--g.indegree[d]! === 0) queue.push(d);
  }
  const total = g.present.filter(Boolean).length;
  return out.length === total ? out : ''; // fewer letters output means a cycle
}

export function alienOrderDetails(words: string[]): { order: string; unique: boolean } {
  const g = buildGraph(words);
  if (!g) return { order: '', unique: false };
  const ready = new Set<number>();
  for (let c = 0; c < 26; c++) if (g.present[c] && g.indegree[c] === 0) ready.add(c);
  const total = g.present.filter(Boolean).length;
  let out = '';
  let unique = true;
  while (ready.size) {
    if (ready.size > 1) unique = false; // two letters could go next, so two different orders exist
    const c = Math.min(...ready); // smallest available letter (at most 26, so a scan is fine)
    ready.delete(c);
    out += String.fromCharCode(A + c);
    for (const d of g.adj[c]!) if (--g.indegree[d]! === 0) ready.add(d);
  }
  if (out.length !== total) return { order: '', unique: false };
  return { order: out, unique };
}
