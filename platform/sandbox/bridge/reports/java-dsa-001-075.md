# Java reference solutions: DSA 001-075

Each solution is at `dsa/<q>/solutions/java/Solution.java`. Each one was checked with
`platform/sandbox/bridge/tools/check-one.sh dsa/<q> java dsa/<q>/solutions/java/Solution.java`, one run at a time
(the C++ and Java 076-150 agents were running their own checks at the same time).
"pass" means every test passes in every level listed in bridge.json `languages.java.levels`. Tests for levels
marked unsupported still run and fail with "X isn't available in Java yet"; those failures are expected and not
counted.

**Totals:** 65 pass · 0 fail-solution · 9 fail-bridge · 1 not applicable (030 has no Java in bridge.json).

| question | status | notes |
|---|---|---|
| 001-two-sum | pass | the existing solution was kept; re-checked: 17/17 |
| 002-contains-duplicate | pass | |
| 003-valid-anagram | pass | |
| 004-group-anagrams | pass | |
| 005-top-k-frequent | pass | |
| 006-product-except-self | pass | |
| 007-longest-consecutive | pass | |
| 008-encode-decode-strings | pass | |
| 009-subarray-sum-k | pass | |
| 010-majority-element | pass | |
| 011-valid-palindrome | pass | |
| 012-three-sum | pass | |
| 013-container-most-water | pass | |
| 014-trapping-rain-water | pass | |
| 015-longest-substring-no-repeat | pass | |
| 016-char-replacement | pass | |
| 017-permutation-in-string | pass | |
| 018-minimum-window-substring | pass | |
| 019-sliding-window-maximum | pass | |
| 020-max-consecutive-ones-iii | fail-bridge | `L3 · which zeros to flip, and an endless stream > OnesStream handles 2,000,000 bits quickly`: `Error: Test timed out in 60000ms.` The test makes 2,000,000 separate `push()` calls, and each one is a pipe round trip (about 35 µs), so the total (about 70 s) goes past vitest's 60 s test timeout. The solution is O(1) per push; the time is transfer, which the 80% rule doesn't cover. All other tests pass (13/14). |
| 021-valid-parentheses | pass | |
| 022-min-stack | pass | the starter types are mixed (`push(long)`, `pop()` long, `top()` int, `getMin()` long), kept as given |
| 023-eval-rpn | pass | |
| 024-daily-temperatures | pass | |
| 025-car-fleet | pass | |
| 026-largest-rectangle-histogram | pass | |
| 027-next-greater-circular | pass | |
| 028-decode-string | pass | |
| 029-asteroid-collision | pass | |
| 030-queue-with-stacks | n/a | no Java in bridge.json (generic classes); no starter; skipped |
| 031-binary-search | pass | L1, L2 pass; L3 (`searchUnknownSize`, a callback object) is unsupported |
| 032-search-2d-matrix | pass | |
| 033-koko-bananas | pass | |
| 034-min-rotated-array | pass | |
| 035-search-rotated-array | pass | |
| 036-time-based-kv | pass | |
| 037-median-two-sorted | pass | |
| 038-first-last-position | pass | |
| 039-ship-packages | pass | |
| 040-split-array-largest-sum | pass | |
| 041-reverse-linked-list | pass | |
| 042-merge-two-sorted-lists | pass | |
| 043-reorder-list | pass | |
| 044-remove-nth-from-end | pass | L1, L3 pass; L2 (`kthFromEnd`, a lazy iterator) is unsupported |
| 045-copy-random-list | pass | |
| 046-add-two-numbers | pass | |
| 047-linked-list-cycle | pass | L1, L2 pass; L3 (`findCycle`, a callback) is unsupported |
| 048-find-duplicate-number | pass | |
| 049-merge-k-sorted-lists | pass | L1, L2 pass; L3 (`mergeSortedStreams`, a generator) is unsupported |
| 050-reverse-k-group | pass | |
| 051-invert-tree | pass | |
| 052-max-depth | pass | |
| 053-tree-diameter | pass | |
| 054-balanced-tree | pass | |
| 055-same-tree | fail-bridge | `L2 · deep trees, no recursion > two perfect trees of 262,143 nodes`: `Error: OutOfMemoryError: your program used too much memory`. It also fails when `isSameTree` returns `true` straight away without walking the trees, so the memory is used while the bridge moves two 262k-node trees into the JVM (`-Xmx384m`). The solution itself uses O(height) memory. 13/14 pass. |
| 056-subtree-of-another | fail-bridge | `L2 · O(n + m), deep trees > finds a 10-level perfect subtree in an 18-level perfect tree of zeros`: `Error: bridge error: java.lang.OutOfMemoryError: Java heap space`. It also fails when `isSubtree` returns straight away, so the trees being moved in (262k nodes plus a 524k-node `perfectTree(19)`) run out of the 384 MB heap. 13/14 pass. |
| 057-lca-bst | fail-bridge | `L2 · O(h) per query > works on large values near the safe-integer limits`: `RangeError: expected a 32-bit integer, got 9007199254740991`. The glue maps `TreeNode.val` (and the `q` parameter) to `int`, but the test uses ±`Number.MAX_SAFE_INTEGER`; this needs `long`. 13/14 pass. |
| 058-level-order | fail-bridge | `L1 · level order traversal > handles duplicates, negatives and large values`: `RangeError: expected a 32-bit integer, got 9007199254740991`. `TreeNode.val` is `int` in QbTypes but the test puts `MAX_SAFE_INTEGER` in a node (`levelOrder` returns `long[][]`, yet the node type is still int). 13/14 pass. |
| 059-right-side-view | pass | |
| 060-count-good-nodes | pass | (TreeNode.val is `long` here) |
| 061-validate-bst | fail-bridge | `L1 · validate a BST > handles negative and extreme values without sentinel bugs`: `RangeError: expected a 32-bit integer, got -9007199254740991`. `TreeNode.val` is `int`, but the test uses ±`MAX_SAFE_INTEGER`. 13/14 pass. |
| 062-kth-smallest-bst | fail-bridge | `L1 · kth smallest in a BST > handles negative and large values`: `RangeError: expected a 32-bit integer, got 9007199254740991`. `TreeNode.val` is `int`, but the test uses `MAX_SAFE_INTEGER` (the return type is already `long`). L3 (`OrderStatisticTree`) is unsupported. All other L1/L2 tests pass. |
| 063-build-tree-pre-in | pass | |
| 064-max-path-sum | pass | |
| 065-serialize-tree | fail-bridge | (1) `L1 · serialize and deserialize any binary tree > keeps negative and extreme values exactly`: `RangeError: expected a 32-bit integer, got -9007199254740991`. `TreeNode.val` is `int`, but the test uses ±`MAX_SAFE_INTEGER`. (2) In a full run, `L3 · compact BST format > round-trips 100,000-deep BSTs (sorted and reverse-sorted chains)` hangs: the Java process disappears from the container with no error sent back, and vitest waits forever. Seen twice; the container had to be stopped with `docker kill` after 7 minutes. Run alone (`--level L3`) the same test passes in 1.7 s and all of L3 passes. The JVM seems to die after memory builds up over the earlier 100k-deep / 200k-node tests (node uses about 600 MB of the 1 GB container, plus JVM heap and a 1 GB stack). Separately, `check-one.sh`'s `timeout 360` does not end the run: `timeout` sends SIGTERM to `docker run`, and node as PID 1 ignores it, so the container keeps running. All L2 tests and the other L1/L3 tests pass. |
| 066-lca-binary-tree | pass | |
| 067-zigzag-level-order | pass | |
| 068-path-sum-ii | fail-bridge | `L3 · count downward paths with a given sum (any start, any end) > handles large values without losing precision`: `RangeError: expected a 32-bit integer, got 1000000000000`. `TreeNode.val` is `int`, but the test builds nodes with `1e12` (the solution adds prefix sums in `long`). 14/15 pass. |
| 069-flatten-tree | pass | |
| 070-vertical-order | pass | |
| 071-kth-largest-stream | pass | L3 uses two sorted multisets (TreeMaps), so add and remove are O(log n) |
| 072-last-stone-weight | pass | |
| 073-k-closest-points | pass | |
| 074-kth-largest-array | pass | |
| 075-task-scheduler | pass | |

## Notes for whoever fixes the bridge

- **`int` for `TreeNode.val` (057, 058, 061, 062, 065, 068):** the type mapping picks `int` for `TreeNode.val`, but these
  tests use values beyond 32 bits. 060 already gets `long`, so the inference works per question; these six need `long` too
  (and `q` in 057's `lcaBST`).
- **Large trees (055, 056):** moving a few hundred thousand tree nodes into the JVM runs out of the 384 MB heap (`-Xmx384m`).
- **Many small calls (020):** per-call pipe overhead times 2M calls is more than vitest's 60 s per-test timeout.
- **The JVM dies without an error (065):** when the Java child dies, the test waits forever instead of failing, and
  `check-one.sh`'s `timeout` can't end it (no `-k`, and node as PID 1 ignores SIGTERM).
