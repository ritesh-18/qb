# 064 · Binary Tree Maximum Path Sum: Solution and analysis

## Why interviewers ask this

- **It tests the most useful tree technique there is:** a recursive function that **returns** one thing to its parent and **records** a different thing in a global answer. Here it returns "the best path going down from me" and records "the best path that bends at me". Candidates who mix these two up get wrong answers that look plausible.
- **It tests careful handling of negatives.** Should you include a child's path if it's negative? (No: take `max(0, gain)`.) What if every value is negative? (The answer is the largest single node, not 0.)
- **The same shape appears everywhere:** tree diameter, longest same-value path, the best route through a hierarchy (for example, cost roll-ups in an org chart or a category tree). Recognising "return vs record" makes all of them quick.

**At SDE-2 level, they expect you to:** explain the two quantities clearly, write the O(n) post-order solution in about 15 to 20 minutes, handle the all-negative case, and discuss how to return the actual path.

## The key idea

For every node `n`, compute:

```
gain(n)    = n.val + max(0, gain(left), gain(right))       ← what n offers to its parent: a path going DOWN, one side only
through(n) = n.val + max(0, gain(left)) + max(0, gain(right))  ← the best path whose highest node is n: it can use BOTH sides
answer     = max over all n of through(n)
```

Example:

```
        -10
        /  \
       9    20
           /  \
          15   7

gain(15)=15, gain(7)=7
gain(20)=20+15=35        through(20)=20+15+7=42  ← best
gain(9)=9                through(9)=9
through(-10) = -10 + 9 + 35 = 34
answer = 42
```

The parent can only use **one** side of a child, because a path can't fork. That's why `gain` takes the max of the two sides and `through` adds both.

## How to recognise this pattern

- "Path between any two nodes" in a tree → every path has a unique **highest node**; compute something at each node that combines its two children.
- A value at a node depends on its children → **post-order** (children first).
- Related problems: **Diameter of Binary Tree** (same shape, counting edges), **Longest Univalue Path**, **Binary Tree Cameras**, **House Robber III** (return two values per node), **Count Good Nodes** (060, which passes state down instead of up).

## Approaches

**1. Brute force: try every pair of endpoints.** For every node, walk to every other node and sum the path. O(n²) time. Useful as a test reference (the test file has one), not as an answer.

**2. Better but still slow: recompute gains.** For each node as the top, compute `bestDown(left)` and `bestDown(right)` with a fresh recursion. Each call is O(subtree size), so O(n·h), which is O(n²) on a chain.

**3. Optimal: one post-order pass.** Compute `gain` once per node, bottom-up, and update the global maximum with `through` at each node. O(n) time.

```ts
let best = -Infinity;
const gain = (n: TreeNode | null): number => {
  if (!n) return 0;
  const l = Math.max(0, gain(n.left));
  const r = Math.max(0, gain(n.right));
  best = Math.max(best, n.val + l + r);
  return n.val + Math.max(l, r);
};
gain(root);
return best;
```

That recursive version is what you'd write on a whiteboard. The reference solution does the same work iteratively (L2) so a 100,000-deep chain doesn't overflow the stack.

**How to talk through it:** "Every path has a highest node. If I knew, for each node, the best downward path into its left and right subtrees, the best path topped at that node is the node plus the positive parts of both. So I compute downward gains bottom-up and track the best 'through' value." Then mention that negative gains are dropped and that `best` starts at `-Infinity`, not 0.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Max path sum | Post-order: return `gain`, record `through`. `best` starts at `-Infinity` so all-negative trees work. |
| L2 | O(n), 100k-deep trees | Build a post-order list with an explicit stack (reverse of a node-first walk), then process it in order, storing gains in a `Map`. |
| L3 | Return the path | Also store which child each node's `gain` continues into, and the node where `through` was best. Then walk down from that top node on each side. |

### Why does the iterative post-order work?

Pushing `node`, then `left`, then `right` onto a stack and popping produces the order node, right, left. Reversed, that is left, right, node: every child appears before its parent. That's all the bottom-up calculation needs.

### Rebuilding the path (L3)

At each node, remember `next(n)`: the child its `gain` continues into, or `null` if it stops at `n`. At the best top node, the path is:

```
reverse(walk down from top.left) + [top] + walk down from top.right
```

Only include a side if its gain is positive, which matches the `max(0, …)` in the formula. Walking down follows `next` until it is `null`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function analyse(root: TreeNode | null): Analysis {
  if (root === null) throw new RangeError('the tree is empty');
  const gain = new Map<TreeNode, number>();
  const next = new Map<TreeNode, TreeNode | null>();
  let bestSum = -Infinity;
  let top: TreeNode = root;
  for (const n of postOrderNodes(root)) {
    const gl = n.left ? Math.max(0, gain.get(n.left)!) : 0;
    const gr = n.right ? Math.max(0, gain.get(n.right)!) : 0;
    const through = n.val + gl + gr;
    if (through > bestSum) { bestSum = through; top = n; }
    if (gl >= gr && gl > 0) { gain.set(n, n.val + gl); next.set(n, n.left); }
    else if (gr > 0)        { gain.set(n, n.val + gr); next.set(n, n.right); }
    else                    { gain.set(n, n.val);      next.set(n, null); }
  }
  return { bestSum, top, gain, next };
}

export function maxPathNodes(root: TreeNode | null): TreeNode[] {
  const { top, gain, next } = analyse(root);
  const down = (start: TreeNode | null): TreeNode[] => {
    const out: TreeNode[] = [];
    if (start === null || gain.get(start)! <= 0) return out;
    for (let n: TreeNode | null = start; n !== null; n = next.get(n) ?? null) out.push(n);
    return out;
  };
  return [...down(top.left).reverse(), top, ...down(top.right)];
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `maxPathSum` | O(n) | O(n) for the post-order list and the gain map (O(h) for the recursive version) |
| `maxPathNodes` | O(n) | O(n) |

## Common mistakes

1. **Returning `through` to the parent.** The parent would then extend a path that already uses both sides, creating a fork. Return `gain` (one side), record `through`.
2. **Starting `best` at 0.** An all-negative tree must return its largest value, for example `-1`, not `0`.
3. **Not clamping negative gains to 0.** Adding a negative subtree only makes the path worse; you can always stop at the current node.
4. **Clamping the node's own value.** The path must contain the top node, even if it's negative. Only the children's gains are clamped.
5. **Assuming the path goes through the root.** It can be entirely inside one subtree, as in the 42 example.
6. **Recomputing gains** for every node (approach 2): O(n²) on a chain.
7. **L3: including a side whose gain is 0 or negative.** The path sum is still right, but you add useless nodes; with a negative gain the sum is wrong.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| single node, negative single node | Base case; `best` must not start at 0 (mistake 2). |
| standard examples | Core behaviour, including a best path that skips the root (mistake 5). |
| all negative values | Mistakes 2 and 4. |
| a path can't fork | Catches mistake 1: summing both sides at every level gives a bigger, wrong number. |
| large values | No overflow assumptions. |
| RangeError for empty | Input validation. |
| 300 random trees vs brute force | O(n²) reference in the test file, values from -20 to 20. |
| 100,000-deep chains | No recursion; mixed signs and a best stretch in the middle of a long chain. |
| random 200,000 nodes under 1.5 s | O(n). |
| L3 path checks | The returned nodes form a real path (adjacent, no repeats) with the maximum sum, on fixed and 300 random trees. |
| L3 100,000-node chain | The path reconstruction is iterative too. |

## How to test

```bash
cd practice/dsa
npm test -- 064
npx vitest 064                  # watch mode
npx vitest run 064 -t "L2"      # one level
npm run test:solution -- 064
```

## Follow-up questions to expect

- **"Paths must go from a leaf to a leaf."** Only nodes with **both** children can be the top, and gains can't be clamped to 0 (a leaf-to-leaf path can't stop early). Handle single-child nodes by passing up the one child's gain.
- **"Paths must go from the root down."** Then it's just `gain(root)` with no `through` at all.
- **"Count edges instead of summing values (diameter)."** Same code: each node counts 1 instead of `val`, and you measure edges, so `through = depth(left) + depth(right)`.
- **"The tree is a general graph."** Max path sum in a general graph is NP-hard (it contains the longest path problem). Trees are easy because each path has a unique highest node; for a DAG you can use DP in topological order.
- **"What about an N-ary tree?"** At each node, keep the **two** largest positive child gains: `through = val + top1 + top2`, `gain = val + top1`. O(n) still.
