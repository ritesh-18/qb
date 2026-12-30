export function anagramKey(word: string): string {
  const counts = new Array<number>(26).fill(0);
  for (let i = 0; i < word.length; i++) counts[word.charCodeAt(i) - 97]!++;
  return counts.join(',');
}

export function groupAnagrams(words: string[]): string[][] {
  // A Map remembers insertion order, so groups come out in order of first appearance.
  const groups = new Map<string, string[]>();
  for (const w of words) {
    const key = anagramKey(w);
    const g = groups.get(key);
    if (g) g.push(w);
    else groups.set(key, [w]);
  }
  return [...groups.values()];
}

export class AnagramIndex {
  private groups = new Map<string, string[]>();

  add(word: string): void {
    const key = anagramKey(word);
    const g = this.groups.get(key);
    if (g) g.push(word);
    else this.groups.set(key, [word]);
  }

  remove(word: string): boolean {
    const key = anagramKey(word);
    const g = this.groups.get(key);
    if (!g) return false;
    const i = g.indexOf(word); // O(group size); see SOLUTION.md for an O(1) alternative
    if (i === -1) return false;
    g.splice(i, 1);
    if (g.length === 0) this.groups.delete(key); // don't leave empty groups behind
    return true;
  }

  anagramsOf(word: string): string[] {
    return [...(this.groups.get(anagramKey(word)) ?? [])];
  }

  get groupCount(): number {
    return this.groups.size;
  }
}
