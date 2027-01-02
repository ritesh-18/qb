# Python reference solutions: DSA 051–100

Solutions are at `dsa/<question>/solutions/python/solution.py`. Each was run with
`node platform/sandbox/bridge/tools/run-local.mjs dsa/<question> python <solution>` against every level listed in
`languages.python.levels`, which is L1, L2 and L3 for every question in this range.

**Summary:** 46 pass, 0 fail-solution, 4 fail-bridge (057, 062, 066, 078).

| question | status | notes |
|---|---|---|
| 051-invert-tree | pass | 15/15. Iterative stack; mirrored copy built side by side; symmetric check pairs outer and inner nodes. |
| 052-max-depth | pass | 14/14 |
| 053-tree-diameter | pass | 14/14 |
| 054-balanced-tree | pass | 13/13. The balance_bst build recurses only log2(n) deep. |
| 055-same-tree | pass | 14/14 |
| 056-subtree-of-another | pass | 14/14. Pre-order serialisation plus KMP; shape ids for L3. |
| 057-lca-bst | fail-bridge | L1 5/5, L3 5/5, L2 3/4. Failing test: `L2 · O(h) per query > answers 200,000 queries on a 200,001-node balanced BST quickly`. No error text: the test never finishes and was killed after more than 9 minutes. Diagnosis: on every call the bridge re-encodes and checks the whole 200k-node tree argument for changes (`encoder()` in runtime/client.mjs), so 200k calls cost about 4e10 node visits. In plain Python the same solution answers the 200k queries in 0.24 s. |
| 058-level-order | pass | 14/14 |
| 059-right-side-view | pass | 15/15 |
| 060-count-good-nodes | pass | 16/16. Fenwick tree over value ranks for L3. |
| 061-validate-bst | pass | 14/14 |
| 062-kth-smallest-bst | fail-bridge | L1 5/5, L3 5/5, L2 3/4. Failing test: `L2 · O(h + k), no recursion > answers 20,000 small-k queries on a 200,000-node tree quickly (stops early)`. No error text: it hangs. Diagnosis: same as 057, each of the 20k calls re-walks the whole 200k-node tree in the encoder. In plain Python the 20k queries take 0.10 s. Also, the L3 test `handles 50,000 random inserts and 50,000 queries quickly` passes but takes 15.4 s, which looks like per-call round-trip cost. |
| 063-build-tree-pre-in | pass | 16/16 |
| 064-max-path-sum | pass | 17/17. Iterative post-order DP. |
| 065-serialize-tree | pass | 15/15. Level order with `#` for gaps; BST preorder rebuilt in O(n) with a monotonic stack. |
| 066-lca-binary-tree | fail-bridge | L1 5/5, L3 6/6, L2 4/5. Failing test: `answers 50,000 queries on a 100,000-node tree quickly` (budget 1500 ms). No error text: still running after more than 6 minutes, then killed. Diagnosis: on every call the bridge walks the whole subtree under each node passed in or returned (`flush` in harness.py, `encoder` in client.mjs). Many answers are the root or near it, so each of those calls walks up to 100k nodes. In plain Python the index builds in 0.12 s and 50k queries take 0.24 s. |
| 067-zigzag-level-order | pass | 14/14 |
| 068-path-sum-ii | pass | 15/15. Explicit stack with leave markers; prefix-sum Counter for L3. |
| 069-flatten-tree | pass | 14/14 |
| 070-vertical-order | pass | 15/15 |
| 071-kth-largest-stream | pass | 15/15. `heapreplace` is not pre-imported in the harness namespace (NameError), so the solution imports it explicitly. |
| 072-last-stone-weight | pass | 16/16 |
| 073-k-closest-points | pass | 15/15. Imports `heapreplace` explicitly, same reason as 071. |
| 074-kth-largest-array | pass | 14/14 |
| 075-task-scheduler | pass | 16/16 |
| 076-median-data-stream | pass | 15/15 |
| 077-merge-intervals | pass | 15/15 |
| 078-insert-interval | fail-bridge | L1 and L2 pass; L3 has 2 failures (14/16 overall). (1) `L3 · a range module (half-open ranges) > rejects empty or reversed ranges`: `AssertionError: expected function to throw an error, but it didn't` at tests/index.test.ts:166 (`expect(() => rm.addRange(5, 5)).toThrow(RangeError)`). (2) `L3 · a range module (half-open ranges) > matches a cell-by-cell reference on random operations`: `RangeError: An earlier call to addRange failed: need left < right, got [5, 5)`. Diagnosis: the proxy sends void method calls without waiting, so the ValueError the solution raises is not thrown at the call site. It surfaces on a later call, even in the next test. |
| 079-non-overlapping-intervals | pass | 15/15 |
| 080-meeting-rooms-ii | pass | 15/15 |
| 081-subsets | pass | 16/16 |
| 082-combination-sum | pass | 16/16. Defines MOD itself, as the starter says. |
| 083-permutations | pass | 14/14 |
| 084-subsets-ii | pass | 14/14 |
| 085-combination-sum-ii | pass | 15/15 |
| 086-word-search | pass | 14/14. Iterative DFS. |
| 087-palindrome-partitioning | pass | 13/13 |
| 088-letter-combinations | pass | 14/14. The 25-digit L2 test takes about 1.8 s but passes. |
| 089-n-queens | pass | 14/14 |
| 090-sudoku-solver | pass | 16/16. Bitmask search with MRV; fills the board in place. |
| 091-number-of-islands | pass | 17/17 |
| 092-clone-graph | pass | 15/15. Uses the predefined `GraphNode`. |
| 093-max-area-island | pass | 16/16 |
| 094-pacific-atlantic | pass | 15/15 |
| 095-surrounded-regions | pass | 16/16 |
| 096-rotting-oranges | pass | 15/15 |
| 097-walls-and-gates | pass | 15/15. On a tie in distance it keeps the smaller (row, col) gate explicitly; the TS reference relies on queue order for that. |
| 098-course-schedule | pass | 17/17 |
| 099-course-schedule-ii | pass | 16/16 |
| 100-graph-valid-tree | pass | 17/17 |
