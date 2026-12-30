/**
 * Pattern buckets: "hot" belongs to "*ot", "h*t" and "ho*". Two words are neighbours exactly
 * when they share a bucket, so we never compare word pairs directly.
 */
function buildBuckets(words: Iterable<string>, len: number): Map<string, string[]> {
  const buckets = new Map<string, string[]>();
  for (const w of words) {
    for (let i = 0; i < len; i++) {
      const p = w.slice(0, i) + '*' + w.slice(i + 1);
      const list = buckets.get(p);
      if (list) list.push(w);
      else buckets.set(p, [w]);
    }
  }
  return buckets;
}

function usableWords(beginWord: string, endWord: string, wordList: string[]): Set<string> | null {
  const len = beginWord.length;
  if (endWord.length !== len) return null;
  const dict = new Set(wordList.filter((w) => w.length === len));
  if (!dict.has(endWord)) return null;
  dict.add(beginWord);
  return dict;
}

export function ladderLength(beginWord: string, endWord: string, wordList: string[]): number {
  if (beginWord === endWord) return 1;
  const dict = usableWords(beginWord, endWord, wordList);
  if (!dict) return 0;
  const len = beginWord.length;
  const buckets = buildBuckets(dict, len);
  const seen = new Set<string>([beginWord]);
  let frontier = [beginWord];
  for (let steps = 1; frontier.length; steps++) {
    const next: string[] = [];
    for (const w of frontier) {
      for (let i = 0; i < len; i++) {
        const p = w.slice(0, i) + '*' + w.slice(i + 1);
        const list = buckets.get(p);
        if (!list) continue;
        for (const v of list) {
          if (v === endWord) return steps + 1;
          if (!seen.has(v)) { seen.add(v); next.push(v); }
        }
        buckets.delete(p); // every word in this bucket is now seen; never scan it again
      }
    }
    frontier = next;
  }
  return 0;
}

export function findLadders(beginWord: string, endWord: string, wordList: string[]): string[][] {
  if (beginWord === endWord) return [[beginWord]];
  const dict = usableWords(beginWord, endWord, wordList);
  if (!dict) return [];
  const len = beginWord.length;
  const buckets = buildBuckets(dict, len);

  // BFS layer by layer, recording every parent that reaches a word at its shortest distance.
  const parents = new Map<string, string[]>();
  const depth = new Map<string, number>([[beginWord, 0]]);
  let frontier = [beginWord];
  let found = false;
  for (let d = 0; frontier.length && !found; d++) {
    const next: string[] = [];
    for (const w of frontier) {
      for (let i = 0; i < len; i++) {
        const list = buckets.get(w.slice(0, i) + '*' + w.slice(i + 1));
        if (!list) continue;
        for (const v of list) {
          const dv = depth.get(v);
          if (dv === undefined) {
            depth.set(v, d + 1);
            parents.set(v, [w]);
            next.push(v);
            if (v === endWord) found = true;
          } else if (dv === d + 1) {
            parents.get(v)!.push(w); // another shortest way into v
          }
        }
      }
    }
    frontier = next;
  }
  if (!found) return [];

  // Walk back from endWord to beginWord through the parent lists.
  const out: string[][] = [];
  const path = [endWord];
  const walk = (w: string): void => {
    if (w === beginWord) { out.push([...path].reverse()); return; }
    for (const p of parents.get(w)!) { path.push(p); walk(p); path.pop(); }
  };
  walk(endWord);
  return out.sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : a.join(' ') > b.join(' ') ? 1 : 0));
}
