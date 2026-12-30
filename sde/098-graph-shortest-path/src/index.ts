// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface PathResult {
  path: string[];
  cost: number;
  /** How many nodes were settled (popped from the heap for the first time). */
  expanded: number;
}

export interface RankedPath {
  path: string[];
  cost: number;
}

export type Heuristic = (node: string, goal: string) => number;

// L2: binary min-heap. Equal priorities come out in insertion order.
export class MinHeap<T> {
  get size(): number {
    throw new Error('TODO');
  }

  push(value: T, priority: number): void {
    throw new Error('TODO');
  }

  peek(): T | undefined {
    throw new Error('TODO');
  }

  pop(): T | undefined {
    throw new Error('TODO');
  }
}

export class RoutePlanner {
  constructor(options: { directed?: boolean } = {}) {
    throw new Error('TODO: implement RoutePlanner');
  }

  addNode(node: string): void {
    throw new Error('TODO');
  }

  addEdge(from: string, to: string, weight = 1): void {
    throw new Error('TODO');
  }

  neighbors(node: string): string[] {
    throw new Error('TODO');
  }

  // L1
  bfsPath(from: string, to: string): string[] | null {
    throw new Error('TODO');
  }

  // L2
  shortestPath(from: string, to: string): PathResult | null {
    throw new Error('TODO');
  }

  // L3
  setCoordinates(node: string, x: number, y: number): void {
    throw new Error('TODO');
  }

  aStar(from: string, to: string, heuristic?: Heuristic): PathResult | null {
    throw new Error('TODO');
  }

  kShortestPaths(from: string, to: string, k: number): RankedPath[] {
    throw new Error('TODO');
  }
}
