interface TrieNode {
  children: Map<string, TrieNode>;
  pass: number; // how many stored words go through this node (including ones ending here)
  end: number; // how many stored words end exactly here
}

function newNode(): TrieNode {
  return { children: new Map(), pass: 0, end: 0 };
}

export class Trie {
  private readonly root = newNode();

  insert(word: string): void {
    let node = this.root;
    node.pass++;
    for (const ch of word) {
      let next = node.children.get(ch);
      if (!next) {
        next = newNode();
        node.children.set(ch, next);
      }
      next.pass++;
      node = next;
    }
    node.end++;
  }

  search(word: string): boolean {
    return this.countWordsEqualTo(word) > 0;
  }

  startsWith(prefix: string): boolean {
    return this.countWordsStartingWith(prefix) > 0;
  }

  // L2
  get size(): number {
    return this.root.pass;
  }

  countWordsEqualTo(word: string): number {
    return this.walk(word)?.end ?? 0;
  }

  countWordsStartingWith(prefix: string): number {
    return this.walk(prefix)?.pass ?? 0;
  }

  erase(word: string): boolean {
    if (this.countWordsEqualTo(word) === 0) return false;
    let node = this.root;
    node.pass--;
    for (const ch of word) {
      const next = node.children.get(ch)!;
      next.pass--;
      if (next.pass === 0) {
        // Nothing else lives below here: drop the whole branch.
        node.children.delete(ch);
        return true;
      }
      node = next;
    }
    node.end--;
    return true;
  }

  // L3
  suggest(prefix: string, k: number): string[] {
    const out: string[] = [];
    const start = this.walk(prefix);
    if (!start || k <= 0) return out;
    const dfs = (node: TrieNode, path: string): void => {
      if (out.length >= k) return;
      if (node.end > 0) out.push(path);
      const keys = [...node.children.keys()].sort();
      for (const ch of keys) {
        if (out.length >= k) return;
        dfs(node.children.get(ch)!, path + ch);
      }
    };
    dfs(start, prefix);
    return out;
  }

  matchPattern(pattern: string): boolean {
    const chars = [...pattern];
    const dfs = (node: TrieNode, i: number): boolean => {
      if (i === chars.length) return node.end > 0;
      const ch = chars[i]!;
      if (ch === '.') {
        for (const child of node.children.values()) if (dfs(child, i + 1)) return true;
        return false;
      }
      const next = node.children.get(ch);
      return next ? dfs(next, i + 1) : false;
    };
    return dfs(this.root, 0);
  }

  private walk(s: string): TrieNode | undefined {
    let node: TrieNode | undefined = this.root;
    for (const ch of s) {
      node = node.children.get(ch);
      if (!node) return undefined;
    }
    return node;
  }
}
