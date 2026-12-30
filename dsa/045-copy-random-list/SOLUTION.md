# 045 · Copy List With Random Pointer: Solution and analysis

## Why interviewers ask this

- **It's about copying a graph, disguised as a list.** Once nodes have a second pointer that can go anywhere, the structure is a general graph. Copying a graph means you need a way to answer "have I already made a copy of this node, and where is it?". That's the core idea behind deep-cloning objects, serialising data with references, and copying object graphs in garbage collectors.
- **It has a clear progression.** The hash-map solution is natural and O(n) space. The interleaving trick gets O(1) extra space, and it's the answer interviewers hope for. Explaining *why* interleaving works shows real understanding of pointers.
- **It tests care about side effects.** The O(1) version temporarily changes the original list. A strong candidate restores it and says so without being asked.
- **In real systems:** `structuredClone` in JavaScript, Python's `copy.deepcopy` (which keeps a `memo` dictionary from original to copy, exactly the L1 map), Java's serialisation, and copying a document tree with cross-references (an editor's undo snapshot, a DOM `cloneNode` with links between elements) all solve this problem.

**At SDE-2 level, they expect you to:** give the hash-map solution quickly, then the interleaving solution with its three passes, explain how it restores the original, and say how you'd generalise to any graph (L3, and Clone Graph, question 092).

## The key idea

**With a map (L1, L3):** two passes. First create a copy of every node and remember `copyOf.set(original, copy)`. Then, for each original, set `copy.next = copyOf.get(orig.next)` and `copy.random = copyOf.get(orig.random)`. Because every copy exists before any pointer is wired, forward `random` pointers are no problem.

**Without a map (L2):** put each copy *right after* its original. Then the list itself is the map: the copy of `X` is `X.next`.

```
 original:    A → B → C          A.random = C, B.random = A
 1. interleave:  A → A' → B → B' → C → C'
 2. randoms:     A'.random = A.random.next = C'
                 B'.random = B.random.next = A'
 3. separate:    A → B → C       and   A' → B' → C'
```

Pass 3 restores every original `next` pointer. The original `random` pointers were never changed. So when the function returns, the original list is exactly as it was.

## How to recognise this pattern

- "Deep copy", "clone", "duplicate a structure" where nodes point to other nodes **besides** a simple parent-child relation.
- You need a mapping from old objects to new objects. Usually that's a hash map. If the structure lets you store the mapping inside itself (a spare pointer), you can avoid the map.
- Pointers that may point **forwards** to things you haven't created yet: create everything first, then wire.

Other problems that use it: **Clone Graph** (133, question 092), **Clone Binary Tree With Random Pointer** (1485, L3 here), **Clone N-ary Tree** (1490), deep-cloning a JSON-like object with cycles.

## Approaches

**1. Map, two passes.** O(n) time, O(n) extra space. Clear and hard to get wrong.

```ts
const copyOf = new Map();
for (let n = head; n; n = n.next) copyOf.set(n, new RandomNode(n.val));
for (let n = head; n; n = n.next) {
  copyOf.get(n).next = copyOf.get(n.next) ?? null;
  copyOf.get(n).random = copyOf.get(n.random) ?? null;
}
return copyOf.get(head) ?? null;
```

**2. Map with recursion (DFS)**: `copy(node)` returns the memoised copy or creates it and recurses into `next` and `random`. Elegant and the same as how `deepcopy` works, but recursion depth can reach n, which overflows the stack at 200,000 nodes.

**3. Interleaving (optimal space).** O(n) time, O(1) extra space besides the copy. Three passes: interleave, set randoms, separate.

**How to talk through it:** "The difficulty is that `random` can point to a node I haven't copied yet. The simplest fix is to create all copies first and keep a map from original to copy, then wire pointers in a second pass. That's O(n) extra space. To avoid the map, I can store the mapping in the list itself: put each copy right after its original, so the copy of X is always X.next. Then I separate the two lists and restore the original."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct deep copy | Map from original to copy, two passes. |
| L2 | No map, no recursion, original restored | Interleave copies, set randoms via `random.next`, then unzip. |
| L3 | Binary tree with random pointers | Back to a map (a tree has no spare pointer to interleave on), with an iterative DFS for deep trees. |

**Why does L3 go back to a map?** Interleaving works on a list because there's exactly one `next` to hijack and a single order to walk. In a tree you'd have to hang the copy off `left` (and shift the real left child down a level), which is possible but fiddly and easy to break. The map version is O(n) space, which is the same order as the copy itself, so in practice it's the right call. Saying "I could, but it's not worth the risk here" is a good senior answer.

**Why two passes in L3?** With one pass, a `random` pointer may point to a node you haven't visited yet. Creating every copy first, then wiring, makes the order of traversal irrelevant.

**Why iterative?** A tree can be a 100,000-deep path. Recursion would need 100,000 stack frames, and Node's default stack can't hold that. An explicit stack (an array) lives on the heap and has no such limit.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function copyRandomList(head: RandomNode | null): RandomNode | null {
  if (!head) return null;
  for (let n: RandomNode | null = head; n; n = n.next!.next)        // 1. interleave
    n.next = new RandomNode(n.val, n.next);
  for (let n: RandomNode | null = head; n; n = n.next!.next)        // 2. randoms
    n.next!.random = n.random ? n.random.next : null;
  const copyHead = head.next!;
  for (let n: RandomNode | null = head; n; ) {                       // 3. separate + restore
    const copy = n.next!;
    const nextOriginal = copy.next;
    n.next = nextOriginal;
    copy.next = nextOriginal ? nextOriginal.next : null;
    n = nextOriginal;
  }
  return copyHead;
}

export function copyRandomTree(root: RandomTreeNode | null): RandomTreeNode | null {
  if (!root) return null;
  const copyOf = new Map<RandomTreeNode, RandomTreeNode>();
  const stack = [root];
  while (stack.length) {                                             // create every copy
    const n = stack.pop()!;
    copyOf.set(n, new RandomTreeNode(n.val));
    if (n.left) stack.push(n.left);
    if (n.right) stack.push(n.right);
  }
  for (const [orig, copy] of copyOf) {                               // then wire pointers
    copy.left = orig.left ? copyOf.get(orig.left)! : null;
    copy.right = orig.right ? copyOf.get(orig.right)! : null;
    copy.random = orig.random ? (copyOf.get(orig.random) ?? null) : null;
  }
  return copyOf.get(root)!;
}
```

## Complexity

| Function | Time | Extra space (besides the copy) |
| --- | --- | --- |
| `copyRandomList` with a map | O(n) | O(n) |
| `copyRandomList` recursive DFS | O(n) | O(n) map + O(n) stack |
| `copyRandomList` interleaving | O(n): three passes | O(1) |
| `copyRandomTree` | O(n) | O(n) map + O(height) explicit stack |

## Common mistakes

1. **Matching nodes by value.** Values can repeat, so `Map<number, RandomNode>` silently points to the wrong copy. The all-equal-values test catches it.
2. **Copying `random` before all copies exist.** Wiring in the same pass as creation fails for forward `random` pointers.
3. **Pointing a copy's `random` at the original node** (`copy.random = n.random`). `toPairs` throws on the copy because a pointer leaves the list, and the "shares no nodes" test checks identity directly.
4. **Interleaving: forgetting `null` randoms.** `n.random.next` throws on `null`.
5. **Interleaving: not restoring the original.** If pass 3 only extracts the copies, the original list still contains them, so its length has doubled. The snapshot test catches it.
6. **Interleaving: advancing by one instead of two** in passes 1 and 2. You then treat copies as originals and create copies of copies forever (or until memory runs out).
7. **Recursion on long lists or deep trees.** Stack overflow at 100,000 levels.
8. **L3: walking the tree twice with recursion**, or wiring `random` to `copyOf.get(orig.random)` before that node has been copied.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| copies values, next and random | The standard example, with forward and backward randoms (mistake 2). |
| copy shares no nodes | Identity: no copied node or copied `random` points into the original (mistake 3). |
| empty list, self-pointing random | Null handling and the self-loop case. |
| 300 random lists vs brute-force reference | Index-based reference built in the test file, with `null` randoms (mistake 4). |
| original left exactly as it was | Snapshot of every original node's `val`, `next`, `random` (mistake 5). |
| all values the same | Rules out matching by value (mistake 1). |
| all-null randoms, all randoms to head | Extreme pointer patterns. |
| 200,000 nodes | Linear time, no recursion (mistakes 6, 7), original intact afterwards. |
| small tree | Exact description, and no shared nodes. |
| empty tree, single self-pointing node | Boundaries for L3. |
| 200 random trees | Random shapes and randoms; the original is untouched. |
| 100,000-deep tree | Iterative traversal (mistakes 7, 8). |

## How to test

```bash
cd practice/dsa
npm test -- 045
npx vitest 045                  # watch mode
npx vitest run 045 -t "L2"      # one level
npm run test:solution -- 045
```

## Follow-up questions to expect

- **"Is the O(1)-space version safe with concurrent readers?"** No. During the copy, the original list contains the copies. Another thread walking it would see double the nodes. Use the map version, or hold a lock for the whole copy. This is a good example of a space optimisation that costs you safety.
- **"Clone a general graph (any number of neighbours, cycles)."** Map from original to copy, plus BFS or DFS: when you meet a node with no copy yet, create it and enqueue it. That's question 092 (Clone Graph). It's L3 with a list of neighbours instead of `left`, `right` and `random`.
- **"How does `structuredClone` or `deepcopy` handle cycles?"** Exactly like L1: a memo map from each original object to its copy. Before copying an object it checks the map, so a cycle returns the copy that's already being built instead of recursing forever.
- **"Serialise this list to send over the network."** Pointers can't cross machines, so replace them with indexes: exactly what `toPairs` does. The receiver rebuilds with `fromPairs`. That's how formats with shared references (for example, some JSON-with-references schemes and object serialisers) work.
- **"Copy only part of the list, from node X onwards."** Then some `random` pointers point outside the copied part. You must decide: point them at the original nodes, set them to `null`, or include those nodes too. Ask the interviewer. Clarifying an ambiguous requirement is the point of this follow-up.
