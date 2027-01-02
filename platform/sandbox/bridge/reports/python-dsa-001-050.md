# Python reference solutions: DSA 001–050

Solutions are in `dsa/<question>/solutions/python/solution.py`. Each one was run with
`node platform/sandbox/bridge/tools/run-local.mjs dsa/<q> python <solution>`, across all levels or one level at a time, on local Python 3.9.
Nothing under tests/, src/, solution/, starters/, bridge.json, README.md or platform/ was changed.

"Hang" means the level gave no result before my wrapper `timeout` (90–300 s) killed it. vitest itself never reports an error in that case.
For every hanging level, I re-ran the same level with the timing tests left out, using `--level 'Lx(?!.*(quickly|fast|too|…))'`. All of those non-timing tests passed.

| question | status | notes |
|---|---|---|
| 001-two-sum | pass | 17/17 |
| 002-contains-duplicate | pass | 14/14 |
| 003-valid-anagram | pass | 12/12 |
| 004-group-anagrams | pass | 13/13 |
| 005-top-k-frequent | pass | 14/14 |
| 006-product-except-self | pass | 14/14 |
| 007-longest-consecutive | pass | 14/14 |
| 008-encode-decode-strings | fail-bridge | 12/14. Lengths are counted in UTF-16 code units, as the format requires (`encode(['😀']) === '2#😀'`). **L3 › "throws SyntaxError on bad data and on an unfinished stream"**: `AssertionError: expected function to throw an error, but it didn't` at `expect(() => d1.end()).toThrow(SyntaxError)` (tests/index.test.ts:129). **L3 › "handles a 200k-character string pushed one character at a time"**: `SyntaxError: An earlier call to end failed: stream ended in the middle of an item`. Diagnosis: `end()` returns void and bridge.json `throws` is `[]`, so client.mjs defers the call (`mayThrow` does not include it). Its SyntaxError shows up on the next call, not synchronously. |
| 009-subarray-sum-k | pass | 14/14 |
| 010-majority-element | pass | 13/13 |
| 011-valid-palindrome | pass | 14/14 |
| 012-three-sum | pass | 15/15 |
| 013-container-most-water | pass | 14/14 |
| 014-trapping-rain-water | pass | 13/13 |
| 015-longest-substring-no-repeat | pass | 14/14 |
| 016-char-replacement | pass | 14/14 |
| 017-permutation-in-string | pass | 14/14 |
| 018-minimum-window-substring | pass | 14/14 |
| 019-sliding-window-maximum | pass | 15/15 |
| 020-max-consecutive-ones-iii | fail-bridge | 13/14. **L3 › "OnesStream handles 2,000,000 bits quickly"**: `AssertionError: expected 1825.3046781269854 to be less than 1500` (wall clock 104 s). Diagnosis: the cost is per call on the bridge side, not the solution. A stub whose `push` only does `return 99` also fails, with `expected 2574.3814092923594 to be less than 1500`. The real `push` takes 0.98 s for 2M calls in plain Python. |
| 021-valid-parentheses | pass | 12/12 |
| 022-min-stack | pass | 13/13 |
| 023-eval-rpn | pass | 12/12 |
| 024-daily-temperatures | pass | 13/13 |
| 025-car-fleet | pass | 14/14 |
| 026-largest-rectangle-histogram | pass | 13/13 |
| 027-next-greater-circular | pass | 13/13 |
| 028-decode-string | pass | 12/12 |
| 029-asteroid-collision | pass | 13/13 |
| 030-queue-with-stacks | pass | 12/12 |
| 031-binary-search | fail-bridge | L1 passes. **L2 › "runs 200,000 searches on 200,000 elements quickly"** and **"searchInsert is O(log n) too"**: hang, no vitest error. The other 3 L2 tests pass. Diagnosis: each of the 200k calls sends the whole 200k-element array again, so the time goes to transfer. A stub that returns -1/0 straight away also hangs past 100 s. **L3 › all 4 searchUnknownSize tests** fail with `TypeError: '<' not supported between instances of 'NoneType' and 'int'`. Diagnosis: the `ArrayReader` interface object reaches Python as a plain `dict` (`{'calls': 0, 'get': <JsFunction>}`), so `reader.get(i)` calls `dict.get` and returns None. Fixing that needs attribute access, i.e. a proxy object for interfaces. |
| 032-search-2d-matrix | fail-bridge | L1 passes. **L2 › "runs 100,000 searches on a 1000 x 1000 matrix quickly"**: hang (100k calls × 1M cells sent each time). **L3 › "is fast on a 1000 x 1000 grid"**: hang (5,000 searchMatrixII calls plus 50 kthSmallest calls, each sending 1M cells). All other L2/L3 tests pass. Diagnosis: time goes to sending the same big matrix on every call. |
| 033-koko-bananas | pass | all levels |
| 034-min-rotated-array | fail-bridge | L1 passes. **L2 › "runs 100,000 queries on 200,000 elements quickly"** and **L3 › "is still fast when duplicates are rare"** (50k calls on a big array): hang. The non-timing L2 (3) and L3 (4) tests pass. Diagnosis: the array is sent again on every call. |
| 035-search-rotated-array | fail-bridge | L1 passes. **L2 › "runs 200,000 searches on 200,000 elements quickly"**, **"is fast with the pivot at either extreme"** and **L3 › "is still fast when duplicates are rare"**: hang. The non-timing L2 (2) and L3 (4) tests pass. Diagnosis: the array is sent again on every call. |
| 036-time-based-kv | pass | All levels pass. Starter issue, not bridge: `starters/solution.py` declares `def history(self, key: str, from: int, to: int)`. `from` is a Python keyword, so the starter as shipped is a SyntaxError. The solution uses `from_`; the bridge passes arguments by position. |
| 037-median-two-sorted | fail-bridge | L1 passes. **L2 › "answers 10,000 queries on two arrays of 500,000 elements quickly"** and **L3 › "answers 100,000 queries on two arrays of 200,000 elements quickly"**: hang. The non-timing L2 (3) and L3 (4) tests pass. Diagnosis: both arrays are sent again on every call. |
| 038-first-last-position | fail-bridge | L1 passes. **L2 › "runs 100,000 searches for the long run quickly"**, **"runs 100,000 mixed searches quickly"** and **L3 › "runs 100,000 range counts on 200,000 elements quickly"**: hang. The non-timing L2 (1) and L3 (4) tests pass. Diagnosis: the array is sent again on every call. |
| 039-ship-packages | pass | all levels |
| 040-split-array-largest-sum | pass | all levels |
| 041-reverse-linked-list | pass | all levels |
| 042-merge-two-sorted-lists | pass | all levels |
| 043-reorder-list | pass | all levels |
| 044-remove-nth-from-end | pass | all levels |
| 045-copy-random-list | pass | all levels |
| 046-add-two-numbers | pass | all levels |
| 047-linked-list-cycle | pass | all levels |
| 048-find-duplicate-number | pass | all levels |
| 049-merge-k-sorted-lists | fail-bridge | L1/L2 pass; 2/4 L3 pass. **L3 › "works with infinite generators"** and **"pulls lazily: at most one value ahead from each stream"**: `Error: bridge: iterable too long` (thrown by the generated proxy: `if (arr.length > 5_000_000) throw new Error('bridge: iterable too long')`). Diagnosis: the bridge turns every JS iterable argument into an array before the call. Infinite generators cannot be passed, and laziness cannot be observed. The Python solution is a lazy heap merge over `iter(stream)`. |
| 050-reverse-k-group | pass | all levels |

## Summary

- pass: 41
- fail-solution: 0
- fail-bridge: 9 (008, 020, 031, 032, 034, 035, 037, 038, 049)

Bridge problems by cause:
1. **The same large array or matrix is sent again on every call** (031 L2, 032, 034, 035, 037, 038). Timing tests make 5k–200k calls on arrays of 200k–1M elements, so they hang. Caching unchanged arguments by identity would fix this.
2. **Per-call overhead is counted in timing** (020): 2M calls run over budget even when `push` does nothing.
3. **Deferred void calls** (008): an exception from `StreamDecoder.end()` is reported one call late, because `end` is missing from bridge.json `throws`.
4. **Interface objects arrive as dicts** (031 L3): `reader.get(i)` becomes `dict.get`.
5. **Iterables are turned into arrays before the call** (049 L3): infinite and lazy generators are not supported.
