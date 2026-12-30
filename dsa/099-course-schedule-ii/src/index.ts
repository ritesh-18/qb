// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// A prerequisite [a, b] means: you must take course b before course a.

// L1 and L2: any order that takes every course after its prerequisites,
// or [] if no such order exists. Throws RangeError for ids outside 0..numCourses-1.
// L2 adds 100,000 courses, so avoid deep recursion.
export function findOrder(numCourses: number, prerequisites: [number, number][]): number[] {
  throw new Error('TODO');
}

// L3: group courses into semesters. Each course goes in the earliest semester after all its
// prerequisites; each semester is sorted ascending. Returns [] if there is a cycle.
export function scheduleBySemester(numCourses: number, prerequisites: [number, number][]): number[][] {
  throw new Error('TODO');
}
