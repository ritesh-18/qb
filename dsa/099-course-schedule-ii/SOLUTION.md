# 099 · Course Schedule II: Solution and analysis

## Why interviewers ask this

- **Topological sort is the algorithm behind every "run things in dependency order" system.** Build tools decide what to compile first, package managers decide install order, Airflow and other workflow engines decide which tasks can run, spreadsheets decide which cells to recalculate, and database migration tools apply migrations in order. If you can write a topological sort, you understand how all of these work inside.
- **It builds directly on Course Schedule (098).** The interviewer wants to see you reuse the cycle check and produce the order at the same time.
- **The follow-ups are rich**: minimum number of rounds (parallel execution), a deterministic or lexicographically smallest order, and what to do with cycles. Those lead into real system design: how many workers do I need, and how long will a pipeline take?

**At SDE-2 level, they expect you to:** write Kahn's algorithm from memory, know the DFS post-order alternative and why it needs reversing, return `[]` correctly on cycles, and handle the "semesters" or "parallel courses" follow-up by processing one level at a time.

## The key idea

**Kahn's algorithm:** a course with no unmet prerequisites can go next. Take it, then "unlock" the courses that needed it by reducing their in-degree (count of unmet prerequisites). The order in which courses are taken is a valid order.

```text
 [1,0] [2,0] [3,1] [3,2]          in-degree      queue        order
                                  0:0 1:1 2:1 3:2
   0 ──► 1 ──┐                    take 0 → 1:0 2:0   [1, 2]   [0]
   │         ▼                    take 1 → 3:1       [2]      [0, 1]
   └──► 2 ──► 3                   take 2 → 3:0       [3]      [0, 1, 2]
                                  take 3             []       [0, 1, 2, 3]
```

If the queue empties before every course is taken, the remaining courses are blocked by a cycle, so return `[]`.

**For semesters**, take everything in the queue at once as one semester, then build the next semester from the courses that became available. Each course lands in semester `1 + (the latest semester of its prerequisites)`, which is the earliest it can go.

## How to recognise this pattern

- "Order", "sequence" or "schedule" with "must come before", "depends on", "requires".
- "Return any valid order" is almost always topological sort.
- "Minimum number of rounds, semesters or stages when things can run in parallel" is topological sort by levels, which is the longest path in the DAG.

Same pattern: Alien Dictionary (derive the edges from a sorted word list), Parallel Courses (this L3), Sequence Reconstruction, Minimum Height Trees (peel leaves level by level), Build Order (Cracking the Coding Interview).

## Approaches

**1. Brute force: repeatedly scan for a course whose prerequisites are all taken.** O(V · (V + E)). Simple, and the tests use it as a reference.

**2. DFS post-order, reversed.** Run DFS. When a course finishes (all courses that depend on it are done), add it to a list. Reverse the list at the end. Use three colours to detect cycles. O(V + E), but recursive by nature; on a 100,000-course chain it overflows the stack unless you write it with an explicit stack.

```ts
function dfs(u) {
  color[u] = GREY;
  for (const v of next[u]) {
    if (color[v] === GREY) throw cycle;
    if (color[v] === WHITE) dfs(v);
  }
  color[u] = BLACK;
  post.push(u);           // u finishes after everything that depends on it
}
// order = post.reverse()
```

**3. Kahn's algorithm (BFS on in-degrees).** O(V + E), iterative, and detects cycles for free (taken count < V). This is the reference solution.

**How to talk through it:** "It's a topological sort. I'll use Kahn's: count prerequisites per course, start with courses that have none, and each time I take a course, decrement the courses that depend on it, queuing any that reach zero. If I take all V courses, the order I took them in is valid; otherwise there's a cycle and I return an empty list."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | A valid order, or `[]` | Kahn's algorithm. The queue itself is the output array (an `Int32Array` of size V). |
| L2 | 100,000 courses, 300,000 edges | Kahn's is already iterative and linear. Avoid `shift()`. |
| L3 | Earliest semester per course | Kahn's by **levels**: the current level is one semester; courses that reach in-degree 0 while processing it form the next level. Sort each level. |

### The queue is the answer

In `findOrder`, the queue array is never cleared: `head` moves forward and `tail` grows. When the loop ends, `order[0..tail)` holds every course in the order it was taken. If `tail === numCourses`, return it; otherwise return `[]`. One array does both jobs.

### Why does level-by-level give the earliest semester?

A course reaches in-degree 0 exactly when its last prerequisite is taken. If that happens while processing semester k, the course can't go in semester k or earlier, and nothing stops it from going in k + 1. So every course gets the earliest possible semester, and the number of semesters is the length of the longest chain of prerequisites.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findOrder(numCourses: number, prerequisites: [number, number][]): number[] {
  const { next, indegree } = buildGraph(numCourses, prerequisites); // validates ids
  const order = new Int32Array(numCourses);
  let head = 0, tail = 0;
  for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) order[tail++] = i;
  while (head < tail) {
    const course = order[head++];
    for (const after of next[course]) if (--indegree[after] === 0) order[tail++] = after;
  }
  return tail === numCourses ? Array.from(order) : [];
}

export function scheduleBySemester(numCourses, prerequisites) {
  let current = courses with in-degree 0;
  while (current.length > 0) {
    current.sort((x, y) => x - y);
    semesters.push(current);
    const upcoming = [];
    for (const course of current)
      for (const after of next[course]) if (--indegree[after] === 0) upcoming.push(after);
    current = upcoming;
  }
  return (all courses taken) ? semesters : [];
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `findOrder` | O(V + E) | O(V + E) |
| `scheduleBySemester` | O(V log V + E) because each semester is sorted | O(V + E) |

## Common mistakes

1. **Getting the edge direction backwards.** `[a, b]` is `b → a`. Backwards edges produce the reverse order, which fails the tests.
2. **Forgetting to reverse the DFS post-order.** Post-order lists a course after the courses that depend on it.
3. **Returning a partial order on a cycle** instead of `[]`. Always compare the count with V.
4. **Recursive DFS on a long chain**, which overflows the stack.
5. **Using a plain visited set in the DFS version**, which reports cycles in diamonds.
6. **In L3, putting a course one semester after its *first* prerequisite** instead of after its *last*. The in-degree reaching 0 handles this automatically.
7. **In L3, not sorting each semester**, or sorting the whole result instead of each semester.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| small examples | The basic behaviour, checked with a rule validator, not a fixed answer. |
| cycles return `[]` | Including a self-loop (mistake 3). |
| no prerequisites, zero and one course | Edge cases. |
| duplicate pairs | In-degree bookkeeping. |
| out-of-range and non-integer ids | `RangeError`. |
| 300 random inputs vs brute force | Valid order exactly when one exists. |
| 100,000-course chain given in reverse | Direction (mistake 1) and recursion depth (mistake 4). |
| 100,000 courses, 300,000 edges | Linear time. |
| 100,000-course cycle, cycle in one part | `[]` at scale, and any cycle blocks the whole answer. |
| L3 diamond | Levels. |
| L3 latest prerequisite wins | Mistake 6. |
| L3 sorted semesters | Mistake 7. |
| L3 cycle, random vs brute force, 100,000 courses | Correctness and speed. |

## How to test

```bash
cd practice/dsa
npm test -- 099
npx vitest 099                  # watch mode
npx vitest run 099 -t "L2"      # one level
npm run test:solution -- 099
```

## Follow-up questions to expect

- **"Return the lexicographically smallest order."** Replace the queue with a min-heap. O((V + E) log V). Useful when the order must be deterministic, for example to make builds reproducible.
- **"You can take at most k courses per semester."** That version (Parallel Courses II) is NP-hard in general; interview answers use bitmask DP for small V (up to about 15). Say that the greedy "take the k available courses with the longest remaining chains" is a good heuristic but not always optimal.
- **"Each course has a duration. What's the minimum total time?"** It's the longest weighted path in the DAG (the critical path in project management). Process in topological order and keep `finish[v] = duration[v] + max(finish[prerequisites])`.
- **"How does a build system use this?"** It topologically sorts the targets, runs everything with in-degree 0 in parallel on the available workers, and as each task finishes it decrements the in-degree of its dependants, exactly like L3 but event-driven. Bazel and Gradle work this way.
- **"There's a cycle. Tell the user which courses are stuck."** Courses never taken are blocked. To show the actual cycle, walk back through untaken prerequisites (question 098, L3).
