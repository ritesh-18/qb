// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** [source, target, travel time] — a directed edge. Nodes are 1..n. */
export type Edge = [number, number, number];

/** L1 + L2: time for a signal from k to reach every node, or -1. */
export function networkDelayTime(times: Edge[], n: number, k: number): number {
  throw new Error('TODO');
}

// L3: the fastest route itself.
export function shortestPath(
  times: Edge[],
  n: number,
  k: number,
  target: number,
): { time: number; path: number[] } | null {
  throw new Error('TODO');
}
