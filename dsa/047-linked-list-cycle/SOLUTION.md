# 047 · Linked List Cycle (and cycle start): Solution and analysis

## Why interviewers ask this

- **It's the entry point to the fast and slow pointer pattern.** Almost everyone knows "use a Set". The question is whether you can do it in O(1) space, and, for L2, whether you can *explain* why the second phase of Floyd's algorithm finds the start. Reciting the code without the reasoning is a weak signal.
- **It's real.** Cycle detection shows up wherever you follow pointers you didn't create: corrupted linked structures in C, redirect chains in a web crawler, "who reports to whom" data that someone edited badly, symlink loops in a filesystem, and deadlock detection (a cycle in a wait-for graph). Floyd's algorithm itself is the core of Pollard's rho, a factorisation algorithm, and of checks on random number generators (how long before the sequence repeats?).
- **L3 tests whether you understand the idea or memorised the list version.** A sequence produced by a function is just a linked list you can't see.

**At SDE-2 level, they expect you to:** write L1 and L2 quickly, prove the L2 meeting-point step on the whiteboard, and recognise that the same algorithm applies to Find the Duplicate Number (question 048) and Happy Number.

## The key idea

Two pointers start at the head. `slow` moves one step, `fast` moves two.

- **No cycle:** `fast` reaches `null`. Done.
- **Cycle:** once both are inside the loop, `fast` gains one step on `slow` every round. The gap shrinks by one each round, so it hits zero: they meet. This happens within one lap of `slow`.

**Finding the start (L2).** Name the distances:

```
 head ──a──► start ──b──► meet
               ▲            │
               └─── c ──────┘        cycle length L = b + c
```

When they meet, `slow` has walked `a + b` and `fast` has walked `2(a + b)`. The extra `a + b` is a whole number of laps: `a + b = kL`. So `a = kL - b`, which means: **walking `a` steps from the meeting point lands exactly on `start`** (you finish the current lap, `c` steps, and possibly some full laps).

So reset one pointer to `head`, keep the other at the meeting point, move both one step at a time. Where they meet is the start.

**Measuring the cycle (L3).** From the start, walk until you return to it. That count is `lambda`. The phase-2 step count is `mu`.

## How to recognise this pattern

- "Detect a cycle" / "does this process ever repeat?" in something you walk with a `next` function.
- "O(1) extra space" on a list or on a sequence of values.
- "Find the middle", "find the k-th from the end": the same two-speed pointer idea.
- A function from a finite set to itself, applied repeatedly (`n → sum of squares of digits`, `i → nums[i]`).

Other problems using it: **Happy Number** (202), **Find the Duplicate Number** (287, question 048), **Middle of the Linked List** (876), **Circular Array Loop** (457).

## Approaches

**Brute force: a Set of visited nodes.**
```
seen = Set()
for node from head: if node in seen return node; seen.add(node)
return null
```
O(n) time, **O(n) space**. It answers L1 and L2 immediately. Say it first: it's correct and it shows you understand the problem.

**Mark the nodes.** Point each visited node's `next` at a sentinel, or add a `visited` flag. O(1) extra space, but it **destroys the list**. The L2 tests freeze the nodes to rule this out. Mention it to show you considered it, then reject it.

**Optimal: Floyd's tortoise and hare.**
```
slow = fast = head
while fast and fast.next:
    slow = slow.next; fast = fast.next.next
    if slow == fast:
        p = head
        while p != slow: p = p.next; slow = slow.next
        return p
return null
```
O(n) time, O(1) space, read-only.

**Alternative: Brent's algorithm.** Move one pointer, and "teleport" the other to it whenever the step count reaches a power of two. It finds `lambda` directly and usually calls `f` fewer times than Floyd. Worth naming for L3.

**How to talk through it:** "A Set works in O(n) space. To get O(1) I can't remember nodes, so I'll use two pointers at different speeds: if there's a loop, the faster one catches up. For the start of the loop, the distances work out so that a pointer from the head and a pointer from the meeting point meet at the start. Let me show why."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes / no | Floyd phase 1. Loop while `fast && fast.next`. |
| L2 | Return the start node, read-only | Floyd phase 2: reset one pointer to `head`. Compare nodes by identity. |
| L3 | Any function, return `mu` and `lambda` | Same three phases with `f` instead of `.next`. No null check needed: `f` never ends. |

**Why `fast && fast.next`?** `fast` jumps two nodes. If either is `null` the list has an end, so there's no cycle. Checking only `fast` crashes on `fast.next.next`.

**Why compare nodes, not values?** The values repeat (`[7, 7, 7]` has no cycle). Only object identity tells you you've been somewhere before.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function detectCycle(head: ListNode | null): ListNode | null {
  let slow = head;
  let fast = head;
  while (fast && fast.next) {
    slow = slow!.next;
    fast = fast.next.next;
    if (slow === fast) {
      let a = head;
      let b = slow;
      while (a !== b) { a = a!.next; b = b!.next; }
      return a;
    }
  }
  return null;
}

export function findCycle(f: (x: number) => number, x0: number) {
  let tortoise = f(x0), hare = f(f(x0));
  while (tortoise !== hare) { tortoise = f(tortoise); hare = f(f(hare)); }
  let mu = 0;
  tortoise = x0;
  while (tortoise !== hare) { tortoise = f(tortoise); hare = f(hare); mu++; }
  let lambda = 1;
  hare = f(tortoise);
  while (tortoise !== hare) { hare = f(hare); lambda++; }
  return { mu, lambda };
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `hasCycle` | O(n) | O(1) |
| `detectCycle` | O(n) | O(1) |
| `findCycle` | O(mu + lambda) calls to `f` | O(1) |

Phase 1 ends within one lap of `slow` after it enters the cycle, so `slow` takes at most `mu + lambda` steps and `fast` twice that.

## Common mistakes

1. **Checking `fast` but not `fast.next`.** `fast.next.next` crashes on a list of even length.
2. **Comparing values instead of nodes.** Repeated values give false positives.
3. **Starting `fast` one step ahead (`fast = head.next`) and then using the L2 reset.** The detection still works, but the distances in the proof change, and the second phase is off by one. Start both at `head`.
4. **Returning the meeting point as the cycle start.** They're usually different nodes.
5. **Modifying the list** (marking nodes, breaking links) to detect visits. Fails the read-only requirement and corrupts the caller's data.
6. **For L3, initialising the `while` with `tortoise = hare = x0`.** The loop condition `tortoise !== hare` is false immediately. Take the first steps before the loop, or use `do...while`.
7. **Measuring `lambda` from the meeting point but miscounting by one.** Start the counter at 1 after the first step.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| empty / single node | Null handling. |
| self-loop | The smallest cycle: `node.next === node`. |
| cycles at head, middle, tail | Different `a` and `L` values in the proof. |
| repeated values, no cycle | Catches comparing values (mistake 2). |
| 300 random lists vs a Set | Brute-force reference, with duplicate values and 30% acyclic lists. |
| exact start node | Catches returning the meeting point (mistake 4). |
| frozen nodes | Catches marking or relinking (mistake 5). |
| 200,000 nodes | Linear time on a long tail and a long loop. |
| `(x + 1) % 5`, fixed points | `mu = 0` and `lambda = 1` edge cases (mistake 6). |
| lookup table | A worked example with a tail. |
| random functions vs a Map | Brute-force reference for `mu` and `lambda`. |
| `x² + 7 mod m` with a call budget | The Pollard rho setting, and proof that you don't call `f` excessively. |

## How to test

```bash
cd practice/dsa
npm test -- 047
npx vitest 047                  # watch mode
npx vitest run 047 -t "L2"      # one level
npm run test:solution -- 047
```

## Follow-up questions to expect

- **"Why does the hare move 2 steps and not 3?"** Any speed difference works for detection. Speed 2 keeps the phase-2 proof simple (`a + b = kL`) and guarantees a meeting within one lap. With speed 3 the gap closes by 2 per round and can jump over 0 on odd gaps, so it may take more laps.
- **"How long is the cycle?"** After meeting, keep one pointer still and walk the other until it returns, counting steps. Or use Brent's algorithm, which gives `lambda` directly.
- **"Detect a cycle in a graph, not a list."** A list node has one `next`. A graph node has many, so use DFS with three colours (unvisited, in progress, done): a back edge to an "in progress" node is a cycle. That's how course-schedule (question 098) and deadlock detection work.
- **"Where is this used for real?"** Pollard's rho factorisation (iterating `x² + c mod n`), testing pseudo-random generators for their period, and detecting loops in redirect chains or in an org chart import. In memory debugging, a cycle where you expected a list usually means a use-after-free or double insert.
- **"Can the list be so long that O(1) space matters?"** Yes: in embedded code, kernel code, or when walking a structure in shared memory, you can't allocate a Set the size of the input. Floyd is also cache-friendly, because it touches only the nodes themselves.
