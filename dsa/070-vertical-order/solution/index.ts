// Reference solution. Same exports as src/index.ts.

// ── Given: tree helpers (finished code, shared by the tests and your solution) ──

/** Given. A binary tree node. */
export class TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
  constructor(val = 0, left: TreeNode | null = null, right: TreeNode | null = null) {
    this.val = val;
    this.left = left;
    this.right = right;
  }
}

/** Given. Builds a tree from level-order values; `null` means "no node here" (LeetCode style). */
export function fromArray(values: readonly (number | null)[]): TreeNode | null {
  const first = values[0];
  if (first === undefined || first === null) return null;
  const root = new TreeNode(first);
  const queue: TreeNode[] = [root];
  let head = 0;
  let i = 1;
  while (i < values.length && head < queue.length) {
    const node = queue[head++]!;
    const l = values[i++];
    if (l !== undefined && l !== null) {
      node.left = new TreeNode(l);
      queue.push(node.left);
    }
    const r = values[i++];
    if (r !== undefined && r !== null) {
      node.right = new TreeNode(r);
      queue.push(node.right);
    }
  }
  return root;
}

/** Given. Level-order values with `null` for gaps, trailing nulls removed. Inverse of `fromArray`. */
export function toArray(root: TreeNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const queue: (TreeNode | null)[] = [root];
  for (let h = 0; h < queue.length; h++) {
    const node = queue[h] ?? null;
    if (node === null) {
      out.push(null);
      continue;
    }
    out.push(node.val);
    queue.push(node.left, node.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

interface Entry {
  col: number;
  row: number;
  val: number;
}

/** BFS that reports nodes level by level, left to right, with their column and row. */
function bfs(root: TreeNode | null, visit: (e: Entry) => void): { minCol: number; maxCol: number } {
  let minCol = 0;
  let maxCol = 0;
  if (root === null) return { minCol, maxCol: -1 };
  const nodes: TreeNode[] = [root];
  const cols: number[] = [0];
  const rows: number[] = [0];
  // A read pointer instead of shift(): O(1) per dequeue.
  for (let h = 0; h < nodes.length; h++) {
    const n = nodes[h]!;
    const c = cols[h]!;
    const r = rows[h]!;
    if (c < minCol) minCol = c;
    if (c > maxCol) maxCol = c;
    visit({ col: c, row: r, val: n.val });
    if (n.left) { nodes.push(n.left); cols.push(c - 1); rows.push(r + 1); }
    if (n.right) { nodes.push(n.right); cols.push(c + 1); rows.push(r + 1); }
  }
  return { minCol, maxCol };
}

// L1 + L2: BFS already visits each column top to bottom, and same-row nodes left to right,
// so appending in BFS order gives the right order with no sorting. Columns are a contiguous
// range [minCol, maxCol], so we can index them directly.
export function verticalOrder(root: TreeNode | null): number[][] {
  const byCol = new Map<number, number[]>();
  const { minCol, maxCol } = bfs(root, ({ col, val }) => {
    const list = byCol.get(col);
    if (list) list.push(val);
    else byCol.set(col, [val]);
  });
  const result: number[][] = [];
  for (let c = minCol; c <= maxCol; c++) result.push(byCol.get(c)!);
  return result;
}

// L3: same BFS, then sort each column by (row, value). BFS gives rows in order already,
// but nodes that share a row and column must be ordered by value.
export function verticalTraversal(root: TreeNode | null): number[][] {
  const byCol = new Map<number, Entry[]>();
  const { minCol, maxCol } = bfs(root, (e) => {
    const list = byCol.get(e.col);
    if (list) list.push(e);
    else byCol.set(e.col, [e]);
  });
  const result: number[][] = [];
  for (let c = minCol; c <= maxCol; c++) {
    const list = byCol.get(c)!;
    list.sort((a, b) => a.row - b.row || a.val - b.val);
    result.push(list.map((e) => e.val));
  }
  return result;
}
