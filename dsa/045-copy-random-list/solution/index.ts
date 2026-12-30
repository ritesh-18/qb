// Reference solution for 045 · Copy List With Random Pointer.

// ---- Given: helpers (finished code, shared with the tests) ----

export class RandomNode {
  val: number;
  next: RandomNode | null;
  random: RandomNode | null;
  constructor(val = 0, next: RandomNode | null = null, random: RandomNode | null = null) {
    this.val = val;
    this.next = next;
    this.random = random;
  }
}

/**
 * Builds a list from [value, randomIndex] pairs. randomIndex is the 0-based position
 * of the node that `random` points to, or null.
 */
export function fromPairs(pairs: [number, number | null][]): RandomNode | null {
  const nodes = pairs.map(([v]) => new RandomNode(v));
  nodes.forEach((n, i) => {
    n.next = nodes[i + 1] ?? null;
    const r = pairs[i]![1];
    if (r !== null) {
      const target = nodes[r];
      if (!target) throw new RangeError(`random index ${r} is out of range`);
      n.random = target;
    }
  });
  return nodes[0] ?? null;
}

/** Converts a list back to [value, randomIndex] pairs. Throws if a random pointer leaves the list. */
export function toPairs(head: RandomNode | null): [number, number | null][] {
  const index = new Map<RandomNode, number>();
  const nodes: RandomNode[] = [];
  for (let n = head; n; n = n.next) {
    if (nodes.length >= 10_000_000) throw new Error('toPairs: list too long or has a cycle');
    index.set(n, nodes.length);
    nodes.push(n);
  }
  return nodes.map((n) => {
    if (n.random === null) return [n.val, null];
    const i = index.get(n.random);
    if (i === undefined) throw new Error('toPairs: a random pointer points outside the list');
    return [n.val, i];
  });
}

export class RandomTreeNode {
  val: number;
  left: RandomTreeNode | null;
  right: RandomTreeNode | null;
  random: RandomTreeNode | null;
  constructor(val = 0, left: RandomTreeNode | null = null, right: RandomTreeNode | null = null, random: RandomTreeNode | null = null) {
    this.val = val;
    this.left = left;
    this.right = right;
    this.random = random;
  }
}

/**
 * Describes a tree as a pre-order list of [val, leftIndex, rightIndex, randomIndex],
 * where each index is a node's position in that same pre-order list (or null).
 * Two trees with equal descriptions have the same shape, values and random links.
 * Iterative, so it works on very deep trees. Throws if a random pointer leaves the tree.
 */
export function describeTree(root: RandomTreeNode | null): [number, number | null, number | null, number | null][] {
  const order: RandomTreeNode[] = [];
  const stack: RandomTreeNode[] = root ? [root] : [];
  while (stack.length) {
    const n = stack.pop()!;
    order.push(n);
    if (n.right) stack.push(n.right);
    if (n.left) stack.push(n.left);
  }
  const index = new Map(order.map((n, i) => [n, i] as const));
  const idx = (n: RandomTreeNode | null): number | null => {
    if (n === null) return null;
    const i = index.get(n);
    if (i === undefined) throw new Error('describeTree: a random pointer points outside the tree');
    return i;
  };
  return order.map((n) => [n.val, idx(n.left), idx(n.right), idx(n.random)]);
}

// ---- Solution ----

/** Interleaving trick: A → A' → B → B' → ..., so a copy is always original.next. */
export function copyRandomList(head: RandomNode | null): RandomNode | null {
  if (!head) return null;
  // 1. Insert each copy right after its original.
  for (let n: RandomNode | null = head; n; n = n.next!.next) {
    n.next = new RandomNode(n.val, n.next);
  }
  // 2. Set the copies' random pointers: the copy of X is X.next.
  for (let n: RandomNode | null = head; n; n = n.next!.next) {
    n.next!.random = n.random ? n.random.next : null;
  }
  // 3. Separate the two lists, restoring the original's next pointers.
  const copyHead = head.next!;
  for (let n: RandomNode | null = head; n; ) {
    const copy: RandomNode = n.next!;
    const nextOriginal: RandomNode | null = copy.next;
    n.next = nextOriginal;
    copy.next = nextOriginal ? nextOriginal.next : null;
    n = nextOriginal;
  }
  return copyHead;
}

export function copyRandomTree(root: RandomTreeNode | null): RandomTreeNode | null {
  if (!root) return null;
  const copyOf = new Map<RandomTreeNode, RandomTreeNode>();
  // Pass 1: create a copy of every node (iterative DFS, so deep trees don't overflow the stack).
  const stack: RandomTreeNode[] = [root];
  while (stack.length) {
    const n = stack.pop()!;
    copyOf.set(n, new RandomTreeNode(n.val));
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  // Pass 2: wire up left, right and random using the map.
  for (const [orig, copy] of copyOf) {
    copy.left = orig.left ? copyOf.get(orig.left)! : null;
    copy.right = orig.right ? copyOf.get(orig.right)! : null;
    copy.random = orig.random ? (copyOf.get(orig.random) ?? null) : null;
  }
  return copyOf.get(root)!;
}
