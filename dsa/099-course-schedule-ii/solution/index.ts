// Reference solution for 099 · Course Schedule II.

function buildGraph(numCourses: number, prerequisites: [number, number][]): { next: number[][]; indegree: Int32Array } {
  if (!Number.isInteger(numCourses) || numCourses < 0) throw new RangeError(`bad numCourses: ${numCourses}`);
  const next: number[][] = Array.from({ length: numCourses }, () => []);
  const indegree = new Int32Array(numCourses);
  for (const [a, b] of prerequisites) {
    for (const x of [a, b]) {
      if (!Number.isInteger(x) || x < 0 || x >= numCourses) throw new RangeError(`course ${x} is out of range`);
    }
    next[b]!.push(a); // b must come before a
    indegree[a]!++;
  }
  return { next, indegree };
}

export function findOrder(numCourses: number, prerequisites: [number, number][]): number[] {
  const { next, indegree } = buildGraph(numCourses, prerequisites);
  // Kahn's algorithm: the order courses leave the queue is a valid order.
  const order = new Int32Array(numCourses);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) order[tail++] = i;
  while (head < tail) {
    const course = order[head++]!;
    for (const after of next[course]!) {
      if (--indegree[after]! === 0) order[tail++] = after;
    }
  }
  return tail === numCourses ? Array.from(order) : [];
}

export function scheduleBySemester(numCourses: number, prerequisites: [number, number][]): number[][] {
  const { next, indegree } = buildGraph(numCourses, prerequisites);
  // Kahn's algorithm, one whole level at a time: everything available now is one semester.
  let current: number[] = [];
  for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) current.push(i);
  const semesters: number[][] = [];
  let taken = 0;
  while (current.length > 0) {
    current.sort((x, y) => x - y);
    semesters.push(current);
    taken += current.length;
    const upcoming: number[] = [];
    for (const course of current) {
      for (const after of next[course]!) {
        if (--indegree[after]! === 0) upcoming.push(after);
      }
    }
    current = upcoming;
  }
  return taken === numCourses ? semesters : [];
}
