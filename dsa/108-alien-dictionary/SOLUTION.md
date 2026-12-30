# 108 · Alien Dictionary: Solution and analysis

## Why interviewers ask this

- **It's a topological sort in disguise.** Nobody says "graph". You have to see that each pair of neighbouring words gives a rule "letter x comes before letter y", that the rules form a directed graph, and that an order consistent with all of them is a topological order.
- **The edge cases are the real test.** Only the first difference between two words gives a rule. A word followed by its own prefix makes the input invalid. Letters that never appear in any rule must still be in the output. Each of these trips a lot of candidates.
- **Real-world link:** topological sort is how build systems (Make, Bazel, Gradle) decide what to compile first, how package managers order installs, how spreadsheets decide which cells to recalculate, and how database migration tools and task schedulers (like Airflow) order dependent jobs. Cycle detection in the same algorithm is how those tools report "circular dependency".

**At SDE-2 level, they expect you to:** build the graph from adjacent pairs, run Kahn's algorithm or a DFS with cycle detection, handle the prefix case and lone letters, and explain why comparing only neighbours is enough. About 25 to 30 minutes.

## The key idea

**Step 1: get the rules.** For each pair of neighbouring words, find the first position where they differ. That gives exactly one rule. Nothing after that position tells you anything.

```
 wrt  vs  wrf    first difference at index 2:  t < f
 wrf  vs  er                     index 0:      w < e
 er   vs  ett                    index 1:      r < t
 ett  vs  rftt                   index 0:      e < r
```

If there's no difference and the first word is longer (`abc` then `ab`), the input can't be sorted under any order. Return `''`.

**Step 2: order the letters.** The rules form a directed graph: `w → e → r → t → f`. Kahn's algorithm repeatedly takes a letter with no incoming rules (nothing has to come before it), outputs it, and removes its outgoing rules.

```
 in-degree:  w0 e1 r1 t1 f1
 take w   →  e0            output "w"
 take e   →  r0            output "we"
 take r   →  t0            output "wer"
 take t   →  f0            output "wert"
 take f                    output "wertf"
```

If letters are left over that never reach in-degree 0, they're on a cycle, so no valid order exists.

## How to recognise this pattern

- "Order these things given that some must come before others": courses with prerequisites, build targets, tasks with dependencies.
- "Is there a valid order?" means cycle detection in a directed graph.
- A sorted list in an unknown order: the rules come from neighbouring items.

Related problems: Course Schedule I and II, Sequence Reconstruction (is the order unique?), Parallel Courses, Build Order, Sort Items by Groups Respecting Dependencies.

## Approaches

**1. Brute force: try every permutation of the letters.** Check each one against the words. Up to 26! orders, which is hopeless. Good as a test reference for tiny inputs, which is exactly how the tests use it.

**2. Better: compare all pairs of words.** Collect rules from every pair, not just neighbours, then topologically sort. Correct but O(N² · L), and the extra rules are all implied by the neighbouring ones.

**3. Optimal: neighbouring pairs plus a topological sort.** Building the rules is O(C), the total number of characters. The graph has at most 26 nodes and at most N rules, so sorting it is O(26 + N). Total O(C).

Kahn's algorithm (in-degrees and a queue) and DFS (post-order with three colours: unvisited, in progress, done) both work. Kahn's is easier to explain and detects cycles by counting output letters. DFS detects a cycle when it meets an "in progress" letter.

**How to talk through it in an interview:** "Neighbouring words give me 'x before y' rules from their first differing letter, plus an invalid case when a longer word comes before its own prefix. That's a directed graph on at most 26 letters, and the answer is a topological order. I'll use Kahn's algorithm. If I output fewer letters than appear, there's a cycle. It's linear in the total input length."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Any valid order, or `''` | Rules from neighbours; Kahn's algorithm; count output letters for cycle detection. |
| L2 | 100,000 words, 100,000-character words | Neighbours only; a `Set` per letter to avoid double-counting a repeated rule; char codes instead of string maps. |
| L3 | Smallest valid order, uniqueness | Kahn's with "pick the smallest ready letter" instead of a FIFO queue. Unique if exactly one letter is ready at every step. |

### Why must repeated rules be de-duplicated?

The same rule (say `t < f`) can come from many word pairs. A common way to write the graph is a `Set` of edges per letter plus an in-degree counter. If you increment `f`'s in-degree every time you see the rule, but the `Set` stores the edge only once, then outputting `t` decrements `f`'s in-degree only once. `f` never reaches 0, and you wrongly report a cycle. The fix is to increment the in-degree only when the `Set` didn't already contain the edge. (Storing duplicate edges in an array and decrementing for each copy also works, but wastes memory.)

### Why is "exactly one ready letter at each step" the uniqueness test?

If at some step two letters x and y are both ready, neither has to come before the other, so you can output either first and get two different valid orders. If there's always exactly one choice, the order is forced. This is the same check as the Sequence Reconstruction problem.

### Why a scan instead of a heap for the smallest ready letter?

There are at most 26 letters. `Math.min` over a 26-element set is effectively constant. With a large alphabet (say all Unicode code points used in some language), use a min-heap.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
for (let i = 0; i + 1 < words.length; i++) {
  const a = words[i]!, b = words[i + 1]!;
  const len = Math.min(a.length, b.length);
  let j = 0;
  while (j < len && a[j] === b[j]) j++;
  if (j === len) {
    if (a.length > b.length) return null;      // "abc" before "ab": impossible
    continue;
  }
  const x = a.charCodeAt(j) - A, y = b.charCodeAt(j) - A;
  if (!adj[x]!.has(y)) { adj[x]!.add(y); indegree[y]!++; }
}
```

Kahn's algorithm:

```ts
const queue: number[] = [];
for (let c = 0; c < 26; c++) if (g.present[c] && g.indegree[c] === 0) queue.push(c);
let out = '';
for (let qi = 0; qi < queue.length; qi++) {
  const c = queue[qi]!;
  out += String.fromCharCode(A + c);
  for (const d of g.adj[c]!) if (--g.indegree[d]! === 0) queue.push(d);
}
return out.length === total ? out : '';        // leftover letters are on a cycle
```

L3 swaps the queue for a set of ready letters and always takes the smallest, setting `unique = false` whenever more than one is ready.

## Complexity

C = total characters, N = number of words, U = number of distinct letters (at most 26).

| Function | Time | Space |
| --- | --- | --- |
| `alienOrder` | O(C + U + N) | O(U + N) for the rules |
| `alienOrderDetails` | O(C + U² + N) (the U² is the min scan, at most 676) | O(U + N) |

## Common mistakes

1. **Using every differing position**, not just the first. Only the first difference tells you anything.
2. **Missing the prefix case.** `['abc', 'ab']` is invalid, but it gives no rule, so a solution that only looks at rules returns some order.
3. **Leaving out letters that appear in no rule.** They still belong in the output. Collect all letters first.
4. **Counting a repeated rule twice in the in-degree**, which leaves a letter stuck and falsely reports a cycle.
5. **Comparing all pairs of words.** Slow, and unnecessary.
6. **In DFS, using one "visited" flag.** You need a third state, "on the current path", to tell a cycle from a letter already finished.
7. **Testing against one fixed answer** when many orders are valid. The tests use a validity checker for L1 for this reason.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | The core behaviour; this input has one valid answer. |
| several valid orders | Any valid order is accepted, but the rules must hold. |
| cycle; word before its prefix | The two invalid cases (mistake 2). |
| empty list, one word, equal words, prefix then extension | Lone letters (mistake 3) and no-rule pairs. |
| `RangeError` for non a-z | Validation. |
| 300 random cases vs permutation brute force | Valid and broken inputs, many shapes (mistakes 1 and 4). |
| 100,000 words | Speed (mistake 5). |
| forced 26-letter alphabet | A single valid order must be found exactly. |
| cycle among 100,000 words | Cycle detection on a large input. |
| 100,000-character words | Comparisons stop at the first difference. |
| L3 forced order, free letters, invalid, empty and single | Smallest order and the uniqueness rule. |
| L3 300 random cases vs brute force | Exactly the smallest of all valid orders, and the right uniqueness flag. |

## How to test

```bash
cd practice/dsa
npm test -- 108
npx vitest 108                  # watch mode
npx vitest run 108 -t "L2"      # one level
npm run test:solution -- 108
```

## Follow-up questions to expect

- **"Return all valid orders."** Backtracking over Kahn's algorithm: at each step, try each ready letter in turn, recurse, then undo. The count can be up to 26!, so say this is only feasible when the rules are nearly complete.
- **"Which extra word comparisons would make the order unique?"** Wherever two letters are ready at the same time, you need a rule between them. The pairs of consecutive letters in the final order that have no direct rule are exactly the missing comparisons.
- **"The word list is streamed and huge."** You only need the previous word to compare with the next one, so memory is O(longest word + 26²). Rules can be accumulated as words arrive.
- **"Report the cycle, not just ''."** Run DFS with colours. When you meet a letter that's "in progress", walk back along the current path to print the cycle, like a build tool reporting "a → b → c → a".
- **"Kahn's or DFS?"** Kahn's gives the order directly, detects cycles by counting, and adapts easily to "smallest order" or "unique?". DFS is shorter to write and makes it easy to print the cycle. Both are linear.
