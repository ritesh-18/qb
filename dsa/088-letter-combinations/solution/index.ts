// Reference solution for 088 · Letter Combinations of a Phone Number.

export const KEYPAD: Readonly<Record<string, string>> = {
  '2': 'abc',
  '3': 'def',
  '4': 'ghi',
  '5': 'jkl',
  '6': 'mno',
  '7': 'pqrs',
  '8': 'tuv',
  '9': 'wxyz',
};

function lettersFor(digits: string): string[] {
  const out: string[] = [];
  for (const d of digits) {
    const letters = KEYPAD[d];
    if (letters === undefined) throw new RangeError(`invalid digit: ${JSON.stringify(d)}`);
    out.push(letters);
  }
  return out;
}

export function letterCombinations(digits: string): string[] {
  const groups = lettersFor(digits);
  if (groups.length === 0) return [];
  const out: string[] = [];
  const buf: string[] = [];
  const go = (i: number): void => {
    if (i === groups.length) {
      out.push(buf.join(''));
      return;
    }
    for (const ch of groups[i]!) {
      buf.push(ch);
      go(i + 1);
      buf.pop();
    }
  };
  go(0);
  return out;
}

export function countLetterCombinations(digits: string): number {
  const groups = lettersFor(digits);
  if (groups.length === 0) return 0;
  return groups.reduce((prod, g) => prod * g.length, 1);
}

export function letterCombinationAt(digits: string, k: number): string {
  const groups = lettersFor(digits);
  const total = countLetterCombinations(digits);
  if (!Number.isInteger(k) || k < 0 || k >= total) {
    throw new RangeError(`k must be an integer in [0, ${total})`);
  }
  // Mixed-radix number: the last digit changes fastest, like an odometer.
  const out = new Array<string>(groups.length);
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i]!;
    out[i] = g[k % g.length]!;
    k = Math.floor(k / g.length);
  }
  return out.join('');
}

interface TrieNode {
  children: Map<string, TrieNode>;
  word: string | null;
}

export function validWords(digits: string, dictionary: string[]): string[] {
  const groups = lettersFor(digits);
  if (groups.length === 0) return [];

  // Only words of the right length can match, so only those go into the trie.
  const root: TrieNode = { children: new Map(), word: null };
  for (const w of dictionary) {
    if (w.length !== groups.length) continue;
    let node = root;
    for (const ch of w) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), word: null };
        node.children.set(ch, next);
      }
      node = next;
    }
    node.word = w;
  }

  // Walk keypad letters and the trie together; a missing child prunes the whole subtree.
  const found: string[] = [];
  const go = (node: TrieNode, i: number): void => {
    if (i === groups.length) {
      if (node.word !== null) found.push(node.word);
      return;
    }
    for (const ch of groups[i]!) {
      const next = node.children.get(ch);
      if (next) go(next, i + 1);
    }
  };
  go(root, 0);
  return found; // already sorted and unique: letters are tried in order, one word per leaf
}
