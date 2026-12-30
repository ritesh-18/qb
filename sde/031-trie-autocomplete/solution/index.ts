/**
 * A compressed trie (radix tree): each edge holds a string label, and a node
 * with one child that isn't the end of a word is merged into that child.
 */
interface Node {
  label: string; // the edge text leading into this node ('' for the root)
  children: Map<string, Node>; // keyed by the first character of the child's label
  end: boolean;
  freq: number;
}

const newNode = (label: string): Node => ({ label, children: new Map(), end: false, freq: 0 });

function commonPrefixLength(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

const byWord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export class Autocomplete {
  private readonly root = newNode('');
  private words = 0;

  get size(): number {
    return this.words;
  }

  insert(word: string, weight = 1): void {
    if (typeof word !== 'string' || word.length === 0) throw new RangeError('word must be a non-empty string');
    if (!(Number.isFinite(weight) && weight > 0)) throw new RangeError('weight must be a positive number');
    let node = this.root;
    let rest = word;
    while (true) {
      if (rest === '') {
        this.markEnd(node, weight);
        return;
      }
      const child = node.children.get(rest[0]!);
      if (!child) {
        const leaf = newNode(rest);
        node.children.set(rest[0]!, leaf);
        this.markEnd(leaf, weight);
        return;
      }
      const common = commonPrefixLength(child.label, rest);
      if (common === child.label.length) {
        node = child;
        rest = rest.slice(common);
        continue;
      }
      // The word leaves this edge part-way: split the edge at `common`.
      const mid = newNode(child.label.slice(0, common));
      child.label = child.label.slice(common);
      mid.children.set(child.label[0]!, child);
      node.children.set(mid.label[0]!, mid);
      node = mid;
      rest = rest.slice(common);
    }
  }

  has(word: string): boolean {
    return this.findExact(word)?.at(-1)?.end ?? false;
  }

  frequency(word: string): number {
    const node = this.findExact(word)?.at(-1);
    return node?.end ? node.freq : 0;
  }

  /** All words starting with `prefix`, in lexicographic order. */
  startsWith(prefix: string): string[] {
    return this.matches(prefix)
      .map(([w]) => w)
      .sort(byWord);
  }

  /** Top k words for `prefix`: highest frequency first, ties alphabetical. */
  suggest(prefix: string, k: number): string[] {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    return this.matches(prefix)
      .sort((a, b) => b[1] - a[1] || byWord(a[0], b[0]))
      .slice(0, k)
      .map(([w]) => w);
  }

  delete(word: string): boolean {
    const path = this.findExact(word);
    const target = path?.at(-1);
    if (!path || !target || !target.end) return false;
    target.end = false;
    target.freq = 0;
    this.words--;

    let node = target;
    // A leaf that is no longer a word can go.
    if (node.children.size === 0 && node !== this.root) {
      const parent = path[path.length - 2]!;
      parent.children.delete(node.label[0]!);
      node = parent;
    }
    // A non-word node with a single child is merged with it to keep the tree compressed.
    if (node !== this.root && !node.end && node.children.size === 1) {
      const [only] = node.children.values();
      node.label += only!.label;
      node.children = only!.children;
      node.end = only!.end;
      node.freq = only!.freq;
    }
    return true;
  }

  /** Nodes in the tree, not counting the root. */
  nodeCount(): number {
    const count = (n: Node): number => {
      let c = 0;
      for (const child of n.children.values()) c += 1 + count(child);
      return c;
    };
    return count(this.root);
  }

  /**
   * Words that have some prefix within edit distance 1 of `prefix`.
   * Ranked by distance, then frequency (desc), then alphabetically.
   */
  fuzzySuggest(prefix: string, k: number): string[] {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
    const m = prefix.length;
    const found = new Map<string, { dist: number; freq: number }>();

    // row[j] = edit distance between the path so far and prefix[0..j)
    const nextRow = (row: number[], ch: string): number[] => {
      const out = new Array<number>(m + 1);
      out[0] = row[0]! + 1;
      for (let j = 1; j <= m; j++) {
        out[j] = Math.min(row[j]! + 1, out[j - 1]! + 1, row[j - 1]! + (prefix[j - 1] === ch ? 0 : 1));
      }
      return out;
    };

    const collectAll = (node: Node, path: string, dist: number): void => {
      if (node.end) found.set(path, { dist, freq: node.freq });
      for (const c of node.children.values()) collectAll(c, path + c.label, dist);
    };

    // best = smallest distance between `prefix` and any prefix of the path walked so far
    const walk = (node: Node, path: string, row: number[], best: number): void => {
      if (node.end && best <= 1) found.set(path, { dist: best, freq: node.freq });
      for (const child of node.children.values()) {
        let r = row;
        let b = best;
        let hopeless = false;
        for (const ch of child.label) {
          r = nextRow(r, ch);
          b = Math.min(b, r[m]!);
          // Row minimums never decrease as the path grows, so nothing deeper can get closer.
          if (Math.min(...r) > 1) {
            hopeless = true;
            break;
          }
        }
        if (hopeless) {
          if (b <= 1) collectAll(child, path + child.label, b);
          continue;
        }
        walk(child, path + child.label, r, b);
      }
    };

    const firstRow = Array.from({ length: m + 1 }, (_, j) => j);
    walk(this.root, '', firstRow, m);

    return [...found]
      .sort((a, b) => a[1].dist - b[1].dist || b[1].freq - a[1].freq || byWord(a[0], b[0]))
      .slice(0, k)
      .map(([w]) => w);
  }

  // ---- internals ----

  private markEnd(node: Node, weight: number): void {
    if (!node.end) {
      node.end = true;
      this.words++;
    }
    node.freq += weight;
  }

  /** Nodes from the root to the node spelling exactly `word`, or null. */
  private findExact(word: string): Node[] | null {
    const path = [this.root];
    let node = this.root;
    let rest = word;
    while (rest !== '') {
      const child = node.children.get(rest[0]!);
      if (!child || !rest.startsWith(child.label)) return null;
      rest = rest.slice(child.label.length);
      node = child;
      path.push(node);
    }
    return path;
  }

  /** All [word, freq] pairs under `prefix`. The prefix may end in the middle of an edge. */
  private matches(prefix: string): Array<[string, number]> {
    let node = this.root;
    let path = '';
    let rest = prefix;
    while (rest !== '') {
      const child = node.children.get(rest[0]!);
      if (!child) return [];
      const common = commonPrefixLength(child.label, rest);
      if (common === rest.length) {
        node = child;
        path += child.label;
        rest = '';
        break;
      }
      if (common < child.label.length) return [];
      path += child.label;
      rest = rest.slice(common);
      node = child;
    }
    const out: Array<[string, number]> = [];
    const collect = (n: Node, p: string): void => {
      if (n.end) out.push([p, n.freq]);
      for (const c of n.children.values()) collect(c, p + c.label);
    };
    collect(node, path);
    return out;
  }
}
