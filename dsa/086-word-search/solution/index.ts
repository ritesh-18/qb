// Reference solution for 086 · Word Search.

export type Cell = [number, number];

// Neighbour order: up, left, right, down. This is sorted by (row, col), which is
// what makes the first path a DFS finds the lexicographically smallest one (L3).
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
];

function letterCounts(chars: Iterable<string>): Map<string, number> {
  const m = new Map<string, number>();
  for (const ch of chars) m.set(ch, (m.get(ch) ?? 0) + 1);
  return m;
}

/** Cheap rejection: the board must hold at least as many of each letter as the word needs. */
function boardCanSpell(board: string[][], word: string, boardCounts: Map<string, number>): boolean {
  const cells = board.length * (board[0]?.length ?? 0);
  if (word.length > cells) return false;
  for (const [ch, need] of letterCounts(word)) {
    if ((boardCounts.get(ch) ?? 0) < need) return false;
  }
  return true;
}

function search(board: string[][], word: string, path: Cell[] | null): boolean {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const visited = new Uint8Array(rows * cols);

  const dfs = (r: number, c: number, i: number): boolean => {
    if (board[r]![c] !== word[i]) return false;
    path?.push([r, c]);
    if (i === word.length - 1) return true;
    visited[r * cols + c] = 1;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
      if (dfs(nr, nc, i + 1)) return true;
    }
    visited[r * cols + c] = 0; // backtrack
    path?.pop();
    return false;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (dfs(r, c, 0)) return true;
    }
  }
  return false;
}

export function exist(board: string[][], word: string): boolean {
  if (word.length === 0) return true;
  const counts = letterCounts(board.flat());
  if (!boardCanSpell(board, word, counts)) return false;

  // Start from the rarer end: fewer starting cells means far fewer doomed searches.
  const first = counts.get(word[0]!) ?? 0;
  const last = counts.get(word[word.length - 1]!) ?? 0;
  const w = last < first ? [...word].reverse().join('') : word;
  return search(board, w, null);
}

export function findPath(board: string[][], word: string): Cell[] | null {
  if (word.length === 0) return [];
  const counts = letterCounts(board.flat());
  if (!boardCanSpell(board, word, counts)) return null;
  // No reversal here: reversing would change which path is lexicographically smallest.
  const path: Cell[] = [];
  return search(board, word, path) ? path : null;
}
