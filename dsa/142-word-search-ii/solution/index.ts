export type Cell = [row: number, col: number];

interface Node {
  children: Map<string, Node>;
  word: string | null; // set on the node where a word ends
}

function buildTrie(words: string[]): Node {
  const root: Node = { children: new Map(), word: null };
  for (const w of words) {
    if (w.length === 0) continue;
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
  return root;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * One DFS per starting cell, guided by a trie of all words.
 * `onFound` receives each word once, with the path that spelled it.
 */
function search(board: string[][], words: string[], onFound: (word: string, path: Cell[]) => void): void {
  const rows = board.length;
  const cols = rows === 0 ? 0 : board[0]!.length;
  const root = buildTrie(words);
  const path: Cell[] = [];

  const dfs = (r: number, c: number, parent: Node): void => {
    const ch = board[r]![c]!;
    const node = parent.children.get(ch);
    if (!node) return;
    path.push([r, c]);
    if (node.word !== null) {
      onFound(node.word, path.map(([a, b]) => [a, b] as Cell));
      node.word = null; // report each word once
    }
    board[r]![c] = '#'; // mark visited in place
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr]![nc] !== '#') dfs(nr, nc, node);
    }
    board[r]![c] = ch; // restore
    path.pop();
    // Prune: a leaf with no word left can never produce another match.
    if (node.children.size === 0 && node.word === null) parent.children.delete(ch);
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (root.children.size === 0) return;
      dfs(r, c, root);
    }
  }
}

export function findWords(board: string[][], words: string[]): string[] {
  const found: string[] = [];
  search(board, words, (w) => found.push(w));
  return found.sort();
}

// L3
export function findWordsWithPaths(board: string[][], words: string[]): Map<string, Cell[]> {
  const found = new Map<string, Cell[]>();
  search(board, words, (w, path) => found.set(w, path));
  return found;
}
