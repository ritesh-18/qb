// Reference solution for 119 · Word Break.

function prepare(words: string[]): { dict: Set<string>; maxLen: number } {
  const dict = new Set<string>();
  let maxLen = 0;
  for (const w of words) {
    if (w.length === 0) continue; // the empty word never helps
    dict.add(w);
    if (w.length > maxLen) maxLen = w.length;
  }
  return { dict, maxLen };
}

// suffixOk[i] = true if s[i..] can be split into dictionary words. suffixOk[n] = true.
function suffixTable(s: string, dict: Set<string>, maxLen: number): Uint8Array {
  const n = s.length;
  const ok = new Uint8Array(n + 1);
  ok[n] = 1;
  for (let i = n - 1; i >= 0; i--) {
    // Only words up to maxLen can start here, so this is O(maxLen) slices per position.
    const limit = Math.min(n, i + maxLen);
    for (let j = i + 1; j <= limit; j++) {
      if (ok[j] && dict.has(s.slice(i, j))) {
        ok[i] = 1;
        break;
      }
    }
  }
  return ok;
}

// L1 + L2
export function wordBreak(s: string, words: string[]): boolean {
  const { dict, maxLen } = prepare(words);
  return suffixTable(s, dict, maxLen)[0] === 1;
}

// L3: every sentence, sorted. The suffix table prunes dead ends before we explore them.
export function wordBreakAll(s: string, words: string[]): string[] {
  const { dict, maxLen } = prepare(words);
  const ok = suffixTable(s, dict, maxLen);
  if (!ok[0]) return [];
  if (s.length === 0) return [''];
  const memo = new Map<number, string[]>();
  const build = (i: number): string[] => {
    if (i === s.length) return [''];
    const cached = memo.get(i);
    if (cached) return cached;
    const out: string[] = [];
    const limit = Math.min(s.length, i + maxLen);
    for (let j = i + 1; j <= limit; j++) {
      if (!ok[j]) continue;
      const word = s.slice(i, j);
      if (!dict.has(word)) continue;
      for (const rest of build(j)) out.push(rest === '' ? word : `${word} ${rest}`);
    }
    memo.set(i, out);
    return out;
  };
  return build(0).sort();
}
