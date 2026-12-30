# 092 · Clone Graph: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand object identity.** A deep copy is about references, not values. You have to make sure every original node maps to exactly one new node, and that the copy never points back into the original.
- **Cycles are the whole point.** Copying a tree is easy recursion. Copying a graph with cycles needs a way to say "I have already copied this node, reuse the copy". That one map is the insight the interviewer is looking for.
- **It is everyday engineering.** `structuredClone` in browsers and Node does exactly this: it keeps a map from original objects to copies so that circular references and shared objects survive. Serialisers (JSON with references, Java serialisation, Python's `copy.deepcopy` with its `memo` argument) all use the same idea. Undo systems and "duplicate this workflow" features in tools like Figma or Zapier copy graphs of objects too.

**At SDE-2 level, they expect you to:** write the BFS-with-map version in about 10 minutes, explain why the map must be filled **before** you wire neighbours, and talk about recursion depth and identity sharing without being prompted.

## The key idea

Keep a map `original → copy`. It does two jobs at once:

1. it is the **visited set**, so you never copy a node twice and you stop going round cycles, and
2. it is the **lookup table**, so when you wire up a copy's neighbours you can find the copies they should point to.

```text
 original              map                    copy
  1 ── 2               1 → 1'                 1' ── 2'
  │    │               2 → 2'                 │     │
  4 ── 3               3 → 3'                 4' ── 3'
                       4 → 4'
```

The order of work matters: **create the copy and put it in the map before you visit its neighbours.** Otherwise a cycle (1 → 2 → 1) creates a second copy of 1.

## How to recognise this pattern

- "Return a deep copy", "duplicate", "clone", "serialise and deserialise" anything with references between objects.
- The structure can have **cycles or shared children** (graphs, a linked list with random pointers, a DAG of tasks).
- Any time you see "visit each node once in a structure that may loop back", you need a visited set; when you also need to produce something per node, make it a map.

Same pattern: Copy List with Random Pointer (LeetCode 138), Clone Binary Tree With Random Pointer, Serialize and Deserialize a Graph, deep-copying JSON with `$ref` links.

## Approaches

**1. Naive recursion with no memory.** `copy = new Node(val, neighbors.map(clone))`. On any cycle it never stops (stack overflow). On shared nodes it creates duplicates. Mention it only to explain why you need the map.

**2. Recursive DFS with a map.** O(V + E) time, O(V) space. Correct, short, and the usual first answer:

```ts
function clone(node) {
  if (map.has(node)) return map.get(node);
  const copy = new GraphNode(node.val);
  map.set(node, copy);                      // before recursing
  copy.neighbors = node.neighbors.map(clone);
  return copy;
}
```

The weakness is recursion depth: a 100,000-node path makes 100,000 nested calls.

**3. Iterative BFS with a map.** O(V + E) time, O(V) space, no recursion. When a node is first seen, create its copy, store it in the map, and enqueue the original. When you take a node off the queue, set its copy's neighbours to the copies of its neighbours (creating and enqueuing any new ones). This is the L2 answer.

**How to talk through it:** "I need a map from original to copy, which is my visited set too. I'll put a node in the map the moment I create its copy, so cycles find it. I'll use a queue rather than recursion because a long chain would blow the stack." Then mention that `queue.shift()` is O(n) in JavaScript, so you walk the array with an index instead.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Copy one connected graph | Map `original → copy`, filled before neighbours are wired. |
| L2 | 100,000-node paths, 400,000 links | BFS over an array with a read index (no recursion, no `shift()`). |
| L3 | Many entry points, shared nodes, directed graphs | One map for the whole call. Seed the queue with every entry point; return `entries.map(copyOf)`. |

### Why does L3 fall out of the same code?

The reference solution writes `cloneGraphs` first and implements `cloneGraph(node)` as `cloneGraphs([node])[0]`. The map does not care how many starting points there are. Because it is shared, two entry points that reach the same node get the same copy, and a repeated entry point returns the same copy twice. This is the behaviour `structuredClone` has when you copy an object that refers to the same child twice.

### Why keep the neighbour order?

Some code relies on it, for example the first neighbour being the "parent", or a deterministic BFS order. `original.neighbors.map(copyOf)` keeps the order and duplicates for free.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function cloneGraphs(nodes: GraphNode[]): GraphNode[] {
  const copies = new Map<GraphNode, GraphNode>();
  const queue: GraphNode[] = [];

  const copyOf = (original: GraphNode): GraphNode => {
    let copy = copies.get(original);
    if (!copy) {
      copy = new GraphNode(original.val);
      copies.set(original, copy); // register before wiring, so cycles stop here
      queue.push(original);
    }
    return copy;
  };

  const result = nodes.map(copyOf);
  for (let i = 0; i < queue.length; i++) {
    const original = queue[i]!;
    copies.get(original)!.neighbors = original.neighbors.map(copyOf);
  }
  return result;
}

export function cloneGraph(node: GraphNode | null): GraphNode | null {
  return node ? cloneGraphs([node])[0]! : null;
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `cloneGraph` | O(V + E) | O(V) for the map and queue, plus the copy itself |
| `cloneGraphs` | O(V + E + k) for k entry points | O(V) |

V is the number of reachable nodes and E the number of neighbour links.

## Common mistakes

1. **Adding the node to the map after visiting its neighbours.** A cycle then creates a second copy, or loops forever.
2. **Keying the map by `val` instead of by the node object.** It works when values are unique, and silently merges nodes when they aren't. Key by identity.
3. **Returning a copy whose neighbours are original nodes**, for example by writing `copy.neighbors = node.neighbors`. The test "shares nothing" catches it.
4. **Recursion on deep graphs.** Correct on small inputs, a crash on a 100,000-node chain.
5. **Using `queue.shift()`.** It moves every element, so BFS becomes O(V²) on large graphs.
6. **In L3, using a fresh map per entry point**, so two entry points that reach the same node produce two different copies of it.
7. **Forgetting `null` input.** Return `null`, don't throw.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| four-node cycle | The core behaviour, plus the "shares nothing" identity check. |
| null and a lone node | Edge cases. |
| cycles: each node copied once | Catches mistake 1. Checks that links point to the same copy. |
| self-loop | The smallest cycle: the copy must point to itself, not to the original. |
| changing the copy leaves the original alone | Catches mistake 3 in a different way. |
| 200 random graphs vs recursive clone | Broad correctness against a simple reference. |
| 100,000-node path | Recursion depth (mistake 4). |
| 50,000 nodes, 400,000 links | O(V + E) time, catches `shift()` (mistake 5). |
| neighbour order and duplicates | The copy is exact, not just "same set of edges". |
| only reachable nodes | Don't invent nodes the entry point can't reach. |
| L3 components, sharing, repeats, directed | Mistake 6, and that the same map covers every case. |
| L3 random vs shared-memo reference | Checks both structure and identity (`actual[i] === actual[j]` exactly when the inputs are the same node). |

## How to test

```bash
cd practice/dsa
npm test -- 092
npx vitest 092                  # watch mode
npx vitest run 092 -t "L2"      # one level
npm run test:solution -- 092
```

## Follow-up questions to expect

- **"Now the graph lives in a database, or is too big for memory."** Copy in batches: read a page of nodes, write their copies with new IDs, and keep the `old ID → new ID` map in a table. Wire edges in a second pass once every node has a new ID. That's how "duplicate project" features usually work.
- **"Serialise this graph to send it over the network."** Give each node an ID, send a list of nodes and a list of edges by ID. Rebuild with the same map idea. JSON on its own can't represent cycles.
- **"Do it without a hash map."** If you are allowed to change the original temporarily, you can store each copy on its original (like LeetCode 138's interleaving trick for linked lists), then remove it. It saves memory but is easy to get wrong and is not safe if other code reads the graph at the same time.
- **"What if nodes carry big payloads?"** Decide between deep and shallow copies of the payload. Immutable payloads can be shared safely; mutable ones need copying, or a copy-on-write approach.
- **"Is this safe if another thread changes the graph while you copy it?"** No. You'd need a lock or a snapshot (copy-on-write, or a version number checked at the end). In JavaScript, a synchronous copy can't be interrupted by other JavaScript code, but an async one that awaits between nodes can.
