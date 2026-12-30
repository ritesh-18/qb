// Reference solution for 098 · Course Schedule.

interface Graph {
  /** next[b] = courses that need b (edges b -> a). */
  next: number[][];
  /** prev[a] = prerequisites of a (edges b -> a, stored at a). */
  prev: number[][];
  indegree: Int32Array;
}

function buildGraph(numCourses: number, prerequisites: [number, number][]): Graph {
  if (!Number.isInteger(numCourses) || numCourses < 0) throw new RangeError(`bad numCourses: ${numCourses}`);
  const next: number[][] = Array.from({ length: numCourses }, () => []);
  const prev: number[][] = Array.from({ length: numCourses }, () => []);
  const indegree = new Int32Array(numCourses);
  for (const [a, b] of prerequisites) {
    for (const x of [a, b]) {
      if (!Number.isInteger(x) || x < 0 || x >= numCourses) throw new RangeError(`course ${x} is out of range`);
    }
    next[b]!.push(a);
    prev[a]!.push(b);
    indegree[a]!++;
  }
  return { next, prev, indegree };
}

/** Kahn's algorithm. Returns removed[i] = 1 for every course that can be taken. */
function peel(numCourses: number, g: Graph): { removed: Uint8Array; count: number } {
  const indegree = g.indegree.slice();
  const removed = new Uint8Array(numCourses);
  const queue = new Int32Array(numCourses);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) queue[tail++] = i;
  while (head < tail) {
    const course = queue[head++]!;
    removed[course] = 1;
    for (const after of g.next[course]!) {
      if (--indegree[after]! === 0) queue[tail++] = after;
    }
  }
  return { removed, count: tail };
}

export function canFinish(numCourses: number, prerequisites: [number, number][]): boolean {
  const g = buildGraph(numCourses, prerequisites);
  return peel(numCourses, g).count === numCourses;
}

export function findCycle(numCourses: number, prerequisites: [number, number][]): number[] | null {
  const g = buildGraph(numCourses, prerequisites);
  const { removed, count } = peel(numCourses, g);
  if (count === numCourses) return null;

  // Every course Kahn could not remove still has a prerequisite that was not removed
  // either. So walking backwards through such prerequisites never gets stuck, and in a
  // finite graph it must revisit a course: that repeated stretch is a cycle.
  let start = 0;
  while (removed[start]) start++;
  const posInWalk = new Int32Array(numCourses).fill(-1);
  const walk: number[] = [];
  let x = start;
  while (posInWalk[x] === -1) {
    posInWalk[x] = walk.length;
    walk.push(x);
    x = g.prev[x]!.find((p) => !removed[p])!;
  }
  // walk[i + 1] is a prerequisite of walk[i]; reverse to get "each one before the next".
  return walk.slice(posInWalk[x]!).reverse();
}
