# 049 · Merge K Sorted Lists: Solution and analysis

## Why interviewers ask this

- **It checks whether you reach for a heap.** The core question is: "which of the k candidates is smallest right now?" asked N times. A heap answers it in O(log k). Candidates who loop over all k heads each time get O(N × k).
- **It tests complexity reasoning.** The "merge one list at a time" approach looks reasonable and is a common trap. You should be able to explain why it's O(N × k) and why divide and conquer fixes it.
- **It's everywhere in real systems.** This is the merge step of external sorting (sorting data bigger than memory), the compaction step in LSM-tree databases like RocksDB, Cassandra and LevelDB (merging sorted files), combining sorted log files from many servers by timestamp, and merging posting lists in search engines. Those are all *streams*, which is why L3 matters.
- **JavaScript has no built-in heap,** so you're expected to write a small one, or explain clearly which alternative you'd use.

**At SDE-2 level, they expect you to:** name both O(N log k) approaches (heap, divide and conquer), implement one cleanly with a hand-written heap, and discuss the streaming version.

## The key idea

At any moment, the next node of the output is the smallest of the **current heads** of the k lists. Keep those k heads in a min-heap.

```
 lists:   [1 → 4 → 5]   [1 → 3 → 4]   [2 → 6]

 heap: {1a, 1b, 2}      pop 1a, push 4      output: 1
 heap: {1b, 2, 4a}      pop 1b, push 3      output: 1 1
 heap: {2, 3, 4a}       pop 2,  push 6      output: 1 1 2
 ...
```

The heap never holds more than k entries, so each push and pop is O(log k), and each of the N nodes is pushed and popped once.

## How to recognise this pattern

- "k sorted lists / arrays / files / streams", "combine them in order".
- "The k-th smallest across several sorted sources".
- "Repeatedly take the smallest (or largest) of a changing set". That means a heap (priority queue).

Other problems: **Kth Smallest Element in a Sorted Matrix** (378), **Find K Pairs with Smallest Sums** (373), **Smallest Range Covering Elements from K Lists** (632), **Ugly Number II** (264, a merge of three infinite streams).

## Approaches

**1. Collect and sort.** Put every value in an array, sort, rebuild a list. O(N log N) time, O(N) space. Ignores the fact that the lists are already sorted, and creates new nodes.

**2. Scan all k heads each step.** O(N × k) time, O(1) space.

**3. Merge one by one.** `result = merge(result, lists[i])` for each list. The result grows, so list `i` costs about `i × n` work: total O(N × k). This is the trap. With k = 10,000 it's roughly 10^9 steps.

**4. Divide and conquer.** Merge pairs (0+1, 2+3, ...), then pairs of the results, like merge sort. Each round touches all N nodes, and there are log k rounds: O(N log k) time, O(1) extra space if done iteratively. No heap needed.
```
step = 1
while step < k:
    for i in 0, 2*step, 4*step, ...: lists[i] = merge2(lists[i], lists[i + step])
    step *= 2
```

**5. Min-heap of heads (reference solution).** O(N log k) time, O(k) space. It also works when the inputs are streams, which divide and conquer does less naturally.
```
heap = heads of all non-empty lists
while heap: node = pop(); append node; if node.next: push(node.next)
```

**How to talk through it:** "Collect and sort is N log N and wastes the sortedness. Merging one at a time is N × k because the result keeps growing. I want each step to find the smallest head fast, so I'll keep the heads in a min-heap: N log k. Divide and conquer gets the same bound without a heap, but the heap version extends to streams, so I'll write that."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct merge, reuse nodes | Dummy head plus `tail` pointer, relink nodes. Any correct approach. |
| L2 | O(N log k), huge k | Heap of at most k heads, or pairwise merging. Skip `null` lists when building the heap. |
| L3 | Possibly infinite iterables, lazy | Generator function. Heap entries are `{ value, index, iterator }`. Pull the next value of a stream only after its current value is yielded. Tie-break on `index`. |

**Why is the generator automatically lazy before the first `next()`?** A `function*` doesn't run any of its body until someone calls `next()`. So creating the merged stream costs nothing, and opening the input iterators happens on the first request.

**Why does the tie-break matter?** For plain numbers you can't see it. For records (log lines with the same timestamp from different servers), a stable, predictable order makes output reproducible. It also makes the merge *stable*, which is what external sort needs.

## Solution

See [`solution/index.ts`](./solution/index.ts). It includes a 40-line `MinHeap<T>` with a `less(a, b)` comparator.

```ts
export function mergeKLists(lists: (ListNode | null)[]): ListNode | null {
  const heap = new MinHeap<ListNode>((a, b) => a.val < b.val);
  for (const head of lists) if (head) heap.push(head);
  const dummy = new ListNode();
  let tail = dummy;
  while (heap.size > 0) {
    const node = heap.pop()!;
    tail.next = node;
    tail = node;
    if (node.next) heap.push(node.next);
  }
  tail.next = null;
  return dummy.next;
}

export function* mergeSortedStreams(streams: Iterable<number>[]): Generator<number> {
  const heap = new MinHeap<Entry>((a, b) => a.value < b.value || (a.value === b.value && a.index < b.index));
  streams.forEach((s, index) => {
    const it = s[Symbol.iterator]();
    const r = it.next();
    if (!r.done) heap.push({ value: r.value, index, it });
  });
  while (heap.size > 0) {
    const e = heap.pop()!;
    yield e.value;
    const r = e.it.next();               // pull from this stream only now
    if (!r.done) heap.push({ value: r.value, index: e.index, it: e.it });
  }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `mergeKLists` (heap) | O(N log k), plus O(k) to skip nulls | O(k) |
| `mergeKLists` (divide and conquer) | O(N log k) | O(1) iterative |
| `mergeSortedStreams` | O(log k) per value yielded, O(k log k) to start | O(k) |

## Common mistakes

1. **Merging lists one by one.** Correct, but O(N × k). The 10,000-list test times out.
2. **Pushing `null` lists into the heap**, then crashing on `null.val`.
3. **Forgetting `tail.next = null`** at the end. Here it's harmless because the last node popped is a list tail, but in variants (merging arrays into new nodes, or partial merges) a stale `next` creates a cycle.
4. **Using `Array.sort` on the heap every step** ("a sorted array as a priority queue"). Each step becomes O(k log k).
5. **Pushing every node at the start** (heap of size N). Still O(N log N), loses the benefit of sortedness, and doesn't work for infinite streams.
6. **L3: reading streams eagerly** (`[...stream]`) or reading ahead more than one value. Infinite generators hang, and the laziness test fails.
7. **Heap bugs**: wrong child index (`2i + 1`, `2i + 2`), or forgetting to move the last element to the root on `pop`. Test the heap on its own if you're unsure.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| three lists | The standard example. |
| no lists, all `null` | Empty inputs (mistake 2). |
| single list returns the same head | No unnecessary copying. |
| reuses the input nodes | Relinking, not rebuilding. |
| 300 random cases vs concat-and-sort | Brute-force reference with negatives and duplicates. |
| 10,000 lists × 20 nodes | Rules out O(N × k) (mistake 1). |
| 2 lists × 100,000 nodes | Long lists, small k. |
| 50,000 mostly empty lists | Skipping nulls efficiently. |
| all values equal | Ties don't break the heap. |
| finite iterables, arrays, empties | Accepts any `Iterable`. |
| infinite generators | Must not read eagerly (mistake 6). |
| pull counting | Laziness: nothing before the first `next()`, at most `m + k` pulls. |
| random finite streams vs sort | Reference check for L3. |

## How to test

```bash
cd practice/dsa
npm test -- 049
npx vitest 049                  # watch mode
npx vitest run 049 -t "L2"      # one level
npm run test:solution -- 049
```

## Follow-up questions to expect

- **"The lists are files on disk, too big for memory."** That's external merge sort. Keep a buffer (say a few MB) per file, refill it when it runs out, and keep one heap entry per file. Memory is O(k × buffer size), regardless of total data size. If k is very large (thousands of files), merge in several passes so each pass has a manageable k.
- **"The k lists are on k different servers."** Each server streams its sorted data. The coordinator runs exactly L3 over network streams. Watch for back-pressure (a slow server stalls the whole merge, because you can't output past its current value) and timeouts.
- **"Heap or divide and conquer?"** Same big-O. Divide and conquer has no heap overhead and is cache-friendly for in-memory lists. The heap version handles streams, early stopping ("give me the first 100"), and inputs that arrive over time.
- **"Find the k-th smallest overall without merging everything."** Run the heap merge and stop after k pops: O(k log(number of lists)). For sorted arrays (random access), you can binary search on the value instead.
- **"What if k is tiny, like 2?"** Then a heap is overkill: the two-pointer merge from question 042 is simpler and faster. Saying this shows you pick tools by the actual input.
