# 098 · Course Schedule: Solution and analysis

## Why interviewers ask this

- **It's dependency resolution, which every engineer meets.** Build systems (Bazel, Gradle, Make), package managers (npm, pip), database migration tools, task schedulers (Airflow DAGs), spreadsheet recalculation and module bundlers all have to answer "can these things be done in some order?" and "where is the circular dependency?".
- **It tests whether you can model a problem as a graph.** The courses are nodes and each prerequisite is a directed edge. "Can I finish everything?" becomes "is this directed graph free of cycles?" (a DAG: directed acyclic graph). Stating that translation out loud is half the answer.
- **There are two classic algorithms, and the interviewer wants you to know both**: Kahn's algorithm (repeatedly remove nodes with no remaining prerequisites) and DFS with three colours. They behave differently with recursion and with reporting the cycle.

**At SDE-2 level, they expect you to:** build the adjacency list correctly (the direction of `[a, b]` trips many people up), implement Kahn's or three-colour DFS without bugs, explain why a plain visited set is not enough for directed cycles, and discuss how you'd report the cycle to a user.

## The key idea

Draw an edge `b → a` for each pair `[a, b]` ("b comes before a"). Then:

**Kahn's algorithm:** count each course's unmet prerequisites (its *in-degree*). Take any course with zero, mark it done, and reduce the count of every course that needed it. Repeat. If you manage to take every course, there is no cycle. If you get stuck with courses left over, those courses are stuck in (or behind) a cycle.

```text
 [1,0] [2,1] [3,2] [1,3] [4,3] [5,0]

 edges: 0→1  1→2  2→3  3→1  3→4  0→5         in-degree: 0:0  1:2  2:1  3:1  4:1  5:1

 take 0  → 1:1  5:0
 take 5
 stuck: 1, 2, 3, 4 all still have unmet prerequisites   →  false
```

## How to recognise this pattern

- Words like "prerequisite", "depends on", "must happen before", "build order", "install order".
- A question about whether an order exists, or what the order is (that's question 099).
- "Detect a deadlock", "detect circular imports", "detect a loop in a workflow".

Same pattern: Course Schedule II (099, return the order), Alien Dictionary (build the graph from word order), Parallel Courses, Find Eventual Safe States, deadlock detection in a wait-for graph.

## Approaches

**1. Repeated scanning (brute force).** Keep looping over all courses; take any course whose prerequisites are all taken. Stop when a pass takes nothing. O(V · (V + E)). Easy to reason about, and the tests use it as the reference.

**2. DFS with three colours.** White = not visited, grey = on the current DFS path, black = finished. Reaching a **grey** node means you've found a back edge, so a cycle. O(V + E).

```ts
function dfs(u) {
  color[u] = GREY;
  for (const v of next[u]) {
    if (color[v] === GREY) return true;            // cycle
    if (color[v] === WHITE && dfs(v)) return true;
  }
  color[u] = BLACK;
  return false;
}
```

Why not just "visited"? In a directed graph, reaching an already-visited node is fine if that node is finished (a diamond: 0→1→3 and 0→2→3). Only reaching a node that's still on the current path is a cycle.

The recursive version crashes on a 100,000-course chain. An iterative version needs an explicit stack of `(node, next neighbour index)` pairs.

**3. Kahn's algorithm (BFS on in-degrees).** O(V + E), naturally iterative. This is the reference solution.

**How to talk through it:** "Courses are nodes, `[a, b]` is an edge from b to a. I can finish everything if and only if the graph has no cycle. I'll use Kahn's algorithm: start with courses that have no prerequisites, and each time I take one, decrement its dependants. If I take all V courses, it's possible. It's iterative, so long chains are fine."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes/no, input validation | Kahn's algorithm; validate ids while building the adjacency list. |
| L2 | 100,000-node chains, 300,000 edges | Kahn's is iterative already. Use an `Int32Array` queue with a head index. |
| L3 | Report one cycle | Run Kahn's first. Every course it couldn't remove has an unremoved prerequisite, so walk backwards through those until a course repeats. The repeated stretch is a cycle. |

### Why does the backward walk always find a cycle?

After Kahn's gets stuck, every remaining course still has in-degree above zero, counting only remaining courses. So from any remaining course you can always step to one of its remaining prerequisites. You can't do that forever without repeating a course, because there are finitely many. The moment you repeat, the courses between the two visits form a cycle. The walk visits each course at most once, so it's O(V + E).

The walk goes against the edges (from a course to its prerequisite), so reverse the cycle at the end to list it in "take this before that" order.

### Kahn's or DFS for L3?

Three-colour DFS finds the cycle directly: when you hit a grey node, the cycle is the part of the current path from that node to here. It's equally valid. Kahn's plus the backward walk avoids recursion completely, which matters for L2's sizes.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function peel(numCourses, g) {
  const indegree = g.indegree.slice();
  const queue = new Int32Array(numCourses);
  let head = 0, tail = 0;
  for (let i = 0; i < numCourses; i++) if (indegree[i] === 0) queue[tail++] = i;
  while (head < tail) {
    const course = queue[head++];
    removed[course] = 1;
    for (const after of g.next[course]) if (--indegree[after] === 0) queue[tail++] = after;
  }
  return { removed, count: tail };
}

export function canFinish(n, prereqs) {
  return peel(n, buildGraph(n, prereqs)).count === n;
}

export function findCycle(n, prereqs) {
  // ... if peel removed everything, return null
  let x = first course not removed;
  while (posInWalk[x] === -1) {
    posInWalk[x] = walk.length; walk.push(x);
    x = g.prev[x].find((p) => !removed[p]);   // an unremoved prerequisite always exists
  }
  return walk.slice(posInWalk[x]).reverse();
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `canFinish` | O(V + E) | O(V + E) for the adjacency lists |
| `findCycle` | O(V + E) | O(V + E) |

## Common mistakes

1. **Reversing the edge direction.** `[a, b]` means b before a, so the edge is `b → a`. With the wrong direction, `canFinish` still works (a graph and its reverse have the same cycles), but the order in 099 and the cycle in L3 come out backwards.
2. **Using a single "visited" set in DFS**, which reports cycles in diamonds that have none.
3. **Recursive DFS on long chains**, which overflows the stack.
4. **Forgetting self-loops** (`[2, 2]`), or duplicate pairs that increase the in-degree twice: they're fine as long as you decrement once per edge too.
5. **Not validating course ids**, so an out-of-range id quietly creates `undefined` entries.
6. **Returning true when the queue empties**, without checking that all V courses were taken.
7. **For L3, returning every unremoved course as "the cycle".** Courses that merely depend on a cycle (course 4 in the example) are stuck, but they're not part of it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| two small examples | The standard cases. |
| zero courses, no prerequisites | Edge cases. |
| self-loop | Mistake 4. |
| diamond vs longer cycle | Catches the single-visited-set bug (mistake 2). |
| duplicate pairs | In-degree bookkeeping. |
| out-of-range ids | `RangeError` (mistake 5). |
| 300 random inputs vs brute force | Broad correctness, half of them DAGs. |
| 100,000-course chain and cycle | Recursion depth (mistake 3). |
| 100,000 courses, 300,000 edges | Linear time. |
| L3 null for DAGs | No false cycles. |
| L3 two-course cycle, self-loop | The smallest cycles. |
| L3 cycle with dependants and unrelated courses | Only the real cycle is returned (mistake 7). |
| L3 100,000-course cycle | The walk is iterative and linear. |
| L3 random vs brute force | A valid cycle exactly when it's impossible. |

## How to test

```bash
cd practice/dsa
npm test -- 098
npx vitest 098                  # watch mode
npx vitest run 098 -t "L2"      # one level
npm run test:solution -- 098
```

## Follow-up questions to expect

- **"Return a valid order."** That's question 099: the order in which Kahn's algorithm removes courses is a topological order.
- **"Prerequisites are added one at a time. Tell me as soon as one creates a cycle."** Before adding `b → a`, check whether `a` can already reach `b` (a DFS or BFS from a). That's O(V + E) per insert. Incremental topological ordering algorithms (for example Pearce–Kelly) do better in practice.
- **"How does npm or a build tool handle this?"** It builds the dependency graph, runs a topological sort, and reports a cycle with the path, like L3. Some tools (Node's CommonJS loader) allow cycles and hand back a partly initialised module, which is a well-known source of bugs.
- **"Detect deadlocks in a database."** Build a wait-for graph (transaction A waits for a lock held by B). A cycle is a deadlock. Databases like PostgreSQL and MySQL InnoDB run this check and abort one transaction in the cycle.
- **"The graph is too big for one machine."** Distributed cycle detection is hard. In practice you partition by service or package, check each part, and check the much smaller graph of edges between parts.
