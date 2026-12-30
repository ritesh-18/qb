// Reference solution for 092 · Clone Graph.

// ---------------------------------------------------------------------------
// Given: finished helpers shared by the tests and by you. Don't change them.
// ---------------------------------------------------------------------------

export class GraphNode {
  val: number;
  neighbors: GraphNode[];
  constructor(val = 0, neighbors: GraphNode[] = []) {
    this.val = val;
    this.neighbors = neighbors;
  }
}

/**
 * Given. Builds nodes 1..n from an adjacency list: adj[i] lists the values of
 * the neighbours of node i + 1, in order. Returns every node (index i holds value i + 1).
 */
export function buildNodes(adj: number[][]): GraphNode[] {
  const nodes = adj.map((_, i) => new GraphNode(i + 1));
  adj.forEach((list, i) => {
    nodes[i]!.neighbors = list.map((v) => {
      const n = nodes[v - 1];
      if (!n) throw new RangeError(`node ${v} does not exist`);
      return n;
    });
  });
  return nodes;
}

/** Given. Builds the graph and returns node 1, or null for an empty list. */
export function buildGraph(adj: number[][]): GraphNode | null {
  return buildNodes(adj)[0] ?? null;
}

/** Given. Every node reachable from `start`, in BFS order. Iterative, so safe on deep graphs. */
export function reachable(start: GraphNode | null): GraphNode[] {
  if (!start) return [];
  const seen = new Set<GraphNode>([start]);
  const order: GraphNode[] = [start];
  for (let i = 0; i < order.length; i++) {
    for (const n of order[i]!.neighbors) {
      if (!seen.has(n)) {
        seen.add(n);
        order.push(n);
      }
    }
  }
  return order;
}

/**
 * Given. The adjacency list of everything reachable from `start`: entry i lists the
 * neighbour values of the node with value i + 1 ([] if that node is not reachable).
 */
export function toAdjList(start: GraphNode | null): number[][] {
  const nodes = reachable(start);
  let max = 0;
  for (const n of nodes) max = Math.max(max, n.val);
  const adj: number[][] = Array.from({ length: max }, () => []);
  for (const n of nodes) adj[n.val - 1] = n.neighbors.map((m) => m.val);
  return adj;
}

// ---------------------------------------------------------------------------
// Solution
// ---------------------------------------------------------------------------

export function cloneGraph(node: GraphNode | null): GraphNode | null {
  if (!node) return null;
  return cloneGraphs([node])[0]!;
}

export function cloneGraphs(nodes: GraphNode[]): GraphNode[] {
  // original -> copy. This map is both the "visited" set and the lookup table.
  const copies = new Map<GraphNode, GraphNode>();
  const queue: GraphNode[] = [];

  const copyOf = (original: GraphNode): GraphNode => {
    let copy = copies.get(original);
    if (!copy) {
      copy = new GraphNode(original.val);
      copies.set(original, copy); // register BEFORE wiring neighbours, so cycles stop here
      queue.push(original);
    }
    return copy;
  };

  const result = nodes.map(copyOf);
  // BFS with an index pointer instead of queue.shift(), which is O(n) per call.
  for (let i = 0; i < queue.length; i++) {
    const original = queue[i]!;
    const copy = copies.get(original)!;
    copy.neighbors = original.neighbors.map(copyOf); // keeps neighbour order
  }
  return result;
}
