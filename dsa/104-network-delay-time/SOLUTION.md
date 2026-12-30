# 104 · Network Delay Time: Solution and analysis

## Why interviewers ask this

- **It's the standard Dijkstra question.** The story is thin on purpose: "time for a signal to reach everyone" is "the largest shortest-path distance from one source". The interviewer wants to see if you can translate a story into a known algorithm and then write it correctly.
- **JavaScript makes it harder.** There's no built-in priority queue, so you have to write a heap, or explain clearly what you'd use instead. Many candidates get stuck here. Knowing a 30-line heap by heart is worth it.
- **The details show depth:** why Dijkstra fails with negative weights, how "lazy deletion" replaces decrease-key, and how to rebuild the path from predecessor pointers.
- **Real-world link:** routing protocols such as OSPF and IS-IS run Dijkstra on every router to compute shortest routes. Map apps, ride-hailing ETAs and game pathfinding (as A*, which is Dijkstra plus a distance estimate) use the same core.

**At SDE-2 level, they expect you to:** write correct Dijkstra with a heap in 20 to 25 minutes, including the "skip stale entries" check, explain the complexity, and know when to switch to Bellman-Ford (negative weights) or BFS (all weights equal).

## The key idea

Dijkstra grows a set of **settled** nodes whose shortest distance is final. It always settles the unsettled node with the smallest tentative distance next, then relaxes that node's outgoing edges:

```
relax(u → v, w):  if dist[u] + w < dist[v], set dist[v] = dist[u] + w
```

Why is the smallest tentative distance final? Every other route to that node would have to pass through some node that's at least as far away already, and weights can't be negative, so no other route can be shorter.

```
 edges: 1→2 (10), 1→3 (1), 3→4 (1), 4→2 (1)

 pop 1 (0)   relax: dist[2]=10, dist[3]=1
 pop 3 (1)   relax: dist[4]=2
 pop 4 (2)   relax: dist[2]=3        ◄── improves on 10
 pop 2 (3)   done.  answer = max(0, 3, 1, 2) = 3
             (the old heap entry "2 at 10" is popped later and skipped as stale)
```

**Lazy deletion:** a binary heap can't cheaply lower a key that's already inside it. Instead, push a new entry each time a distance improves, and when you pop an entry whose distance is larger than the current `dist`, skip it. The heap holds at most m entries, so the cost stays O(m log m) = O(m log n).

## How to recognise this pattern

- "Minimum time / cost / distance" over a graph whose edges have **different, non-negative** weights.
- "How long until everything is reached", "cheapest route", "fastest path".
- If all weights are equal, it's plain BFS (question 103). If weights can be 0 or 1 only, use a deque ("0-1 BFS"). If weights can be negative, use Bellman-Ford.

Related problems: Path With Minimum Effort, Swim in Rising Water (107), Cheapest Flights Within K Stops (105, a constrained variant), Path with Maximum Probability.

## Approaches

**1. Brute force: Bellman-Ford.** Relax every edge, n − 1 times. O(n · m). Simple and handles negative weights, but at n = 100,000 and m = 300,000 that's 3 × 10¹⁰ steps.

**2. Better: Dijkstra with a linear scan.** Each round, scan all nodes for the closest unsettled one. O(n² + m). This is actually the best choice for a **dense** graph (m close to n²), and it's what question 106 uses for Prim's algorithm. For a sparse graph like this one it's 10¹⁰ steps.

**3. Optimal for sparse graphs: Dijkstra with a binary heap.** O((n + m) log n).

```
dist = [∞...]; dist[k] = 0; heap = [(0, k)]
while heap not empty:
  (d, u) = pop min
  if d > dist[u]: continue          # stale
  for (v, w) in adj[u]:
    if d + w < dist[v]: dist[v] = d + w; prev[v] = u; push (dist[v], v)
```

**How to talk through it in an interview:** "Each node gets the signal at its shortest distance from k, so I need single-source shortest paths and the maximum of them. Weights are non-negative, so Dijkstra. Without a heap it's O(n²), fine for dense graphs. With a binary heap and lazy deletion it's O((n + m) log n). JavaScript has no heap, so I'll write a small one." Then write the heap first, as its own class, so the main loop stays clean.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Max shortest distance, or -1 | Dijkstra from `k`; validate input with `RangeError`. |
| L2 | 100k nodes, 300k edges | Binary heap with lazy deletion; compressed adjacency arrays. |
| L3 | Return the route | Store `prev[v]` whenever `dist[v]` improves; walk back from `target` in a loop and reverse. |

### Why compressed adjacency arrays?

An array of arrays (`adj[u] = [[v, w], ...]`) works and is what you'd write in an interview. For 300,000 edges it creates 300,000 small arrays, which costs memory and garbage-collection time. The solution uses the CSR layout ("compressed sparse row"): count each node's out-degree, turn the counts into start offsets, then fill flat `to` and `wt` arrays. It's the layout graph libraries use. Mention it as an optimisation; don't lead with it.

### Why does the heap store two parallel arrays?

Same reason: pushing a `[d, v]` tuple for each relaxation allocates an object each time. Two number arrays avoid that. It's a small speed-up and not required to pass.

### Why `prev` and not storing whole paths?

Storing a full path per node is O(n²) memory in the worst case. One predecessor per node is O(n), and the path to any target is rebuilt by following `prev` back to `k`. Every shortest path tree can be stored this way.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
const dist = new Float64Array(n + 1).fill(Infinity);
const prev = new Int32Array(n + 1).fill(-1);
dist[k] = 0;
const heap = new MinHeap();
heap.push(0, k);
while (heap.size) {
  const [d, u] = heap.pop();
  if (d > dist[u]!) continue;                   // stale: u was settled with a shorter distance
  for (let e = head[u]!; e < head[u + 1]!; e++) {
    const v = to[e]!;
    const nd = d + wt[e]!;
    if (nd < dist[v]!) { dist[v] = nd; prev[v] = u; heap.push(nd, v); }
  }
}
```

The answer is the maximum of `dist[1..n]`, or `-1` if any is `Infinity`. For L3:

```ts
if (dist[target] === Infinity) return null;
const path: number[] = [];
for (let v = target; v !== -1; v = prev[v]!) path.push(v);
return { time: dist[target]!, path: path.reverse() };
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `networkDelayTime` | O((n + m) log n) | O(n + m) |
| `shortestPath` | O((n + m) log n), plus O(path length) to rebuild | O(n + m) |

## Common mistakes

1. **Using Dijkstra with negative weights.** A settled node can later be improved, and the algorithm gives wrong answers. The code rejects negative weights with a `RangeError`.
2. **Missing the stale-entry check.** Without `if (d > dist[u]) continue`, a node is expanded many times and the run can become very slow.
3. **Marking a node visited when it's pushed** instead of when it's popped. The first push isn't necessarily the shortest distance.
4. **Treating edges as undirected.** The links are one-way. `[[1, 2, 1]]` from node 2 reaches nothing.
5. **Returning the sum of all distances**, or the distance to node `n`, instead of the maximum over all nodes.
6. **Forgetting `n = 1`** (answer 0) or nodes that no edge mentions (unreachable, answer -1).
7. **Using `Array.prototype.sort` as a priority queue** (sort after each push). That's O(m² log m).
8. **Rebuilding the path recursively**, which overflows on a 50,000-hop route.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour. |
| unreachable nodes | Directed edges (mistake 4) and nodes with no edges (mistake 6). |
| single node, zero weights, parallel edges | Edge cases; the cheapest parallel edge wins. |
| longer route with smaller time | Shortest means least time, not fewest hops. |
| `RangeError` cases | Negative weight (mistake 1), bad node, bad `k`, bad `n`. |
| 300 random graphs vs Bellman-Ford | Correctness across many shapes. |
| 100k nodes, 300k edges | Speed: needs a heap (mistakes 2 and 7). |
| 100,000-node chain | Long paths, no recursion. |
| star with improving distances | Many stale heap entries; lazy deletion must work. |
| fractional weights vs Bellman-Ford | Weights need not be integers. |
| L3 route, self-route, unreachable, bad target | The route API and its edge cases. |
| 300 random routes checked for validity and cost | Any optimal route is accepted, but it must be real. |
| 50,000-hop route | Path rebuild without recursion (mistake 8). |

## How to test

```bash
cd practice/dsa
npm test -- 104
npx vitest 104                  # watch mode
npx vitest run 104 -t "L2"      # one level
npm run test:solution -- 104
```

## Follow-up questions to expect

- **"What if some links have negative times?"** Use Bellman-Ford, O(n · m). It can also detect a negative cycle: if any edge still relaxes after n − 1 rounds, there is one, and "shortest" is undefined.
- **"All links take the same time."** BFS gives the same answer in O(n + m). With weights of only 0 or 1, use 0-1 BFS with a deque.
- **"The graph is a road network with millions of nodes and you answer many queries."** Plain Dijkstra per query is too slow. Use A* with a distance heuristic, bidirectional Dijkstra, or preprocessing such as contraction hierarchies, which is how production routing engines answer continent-scale queries in milliseconds.
- **"Links fail and recover while the system runs."** Routers handle this with link-state protocols: each router floods updates and re-runs Dijkstra on its own copy of the map. Incremental shortest-path algorithms avoid recomputing from scratch when only a few edges change.
- **"Why a binary heap and not a Fibonacci heap?"** A Fibonacci heap gives O(m + n log n) in theory, but its constant factors are large and it's complex to write. A binary heap with lazy deletion is faster in practice for almost all real graphs.
