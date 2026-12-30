// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// A prerequisite [a, b] means: you must take course b before course a.

// L1 and L2: can every course be finished? L2 adds 100,000 courses in one long chain,
// so avoid deep recursion. Throws RangeError for course ids outside 0..numCourses-1.
export function canFinish(numCourses: number, prerequisites: [number, number][]): boolean {
  throw new Error('TODO');
}

// L3: return one cycle [c0, c1, ..., ck] where each course is a prerequisite of the
// next one and ck is a prerequisite of c0, or null if there is no cycle.
export function findCycle(numCourses: number, prerequisites: [number, number][]): number[] | null {
  throw new Error('TODO');
}
