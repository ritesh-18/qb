// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Edge = [number, number];

/** L1 + L2: undirected graph = tree on nodes 1..n plus one extra edge (n = edges.length). */
export function findRedundantConnection(edges: Edge[]): Edge {
  throw new Error('TODO');
}

// L3: directed graph = rooted tree on nodes 1..n plus one extra directed edge [parent, child].
export function findRedundantDirectedConnection(edges: Edge[]): Edge {
  throw new Error('TODO');
}
