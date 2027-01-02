# Java reference solutions: DSA 076-150

Each solution is at `dsa/<q>/solutions/java/Solution.java`. I checked each one with `platform/sandbox/bridge/tools/check-one.sh dsa/<q> java ...`, one question at a time, in the Docker sandbox (Java 21).

Summary: pass 73, fail-solution 0, fail-bridge 2 (75 questions).

When bridge.json marks a level as unsupported for Java (`languages.java.levels`), that level has no starter methods, so I skipped it. Its tests fail with the bridge's own "isn't available in Java yet" message. That is expected and does not count as a failure.

| question | status | notes |
|---|---|---|
| 076-median-data-stream | pass |  |
| 077-merge-intervals | pass |  |
| 078-insert-interval | pass |  |
| 079-non-overlapping-intervals | pass |  |
| 080-meeting-rooms-ii | pass |  |
| 081-subsets | pass | L1, L3 pass; L2 (subsetsLazy, generator) unsupported for Java per bridge.json — its tests fail with the expected "isn't available in Java" message |
| 082-combination-sum | fail-bridge | L1 "[2, 3, 6, 7] with target 7" (+6 more tests that omit `limit`): `RangeError: expected an integer, got Infinity` — `limit` defaults to Infinity in TS, but the bridge maps it to Java `int` and cannot encode Infinity; every call that omits limit fails before reaching Java. Tests passing an explicit limit, and all of L3, pass. |
| 083-permutations | pass |  |
| 084-subsets-ii | pass |  |
| 085-combination-sum-ii | pass |  |
| 086-word-search | pass |  |
| 087-palindrome-partitioning | pass |  |
| 088-letter-combinations | pass |  |
| 089-n-queens | pass |  |
| 090-sudoku-solver | pass |  |
| 091-number-of-islands | pass |  |
| 092-clone-graph | pass |  |
| 093-max-area-island | pass |  |
| 094-pacific-atlantic | pass |  |
| 095-surrounded-regions | pass |  |
| 096-rotting-oranges | pass |  |
| 097-walls-and-gates | pass |  |
| 098-course-schedule | pass |  |
| 099-course-schedule-ii | pass |  |
| 100-graph-valid-tree | pass |  |
| 101-connected-components | pass |  |
| 102-redundant-connection | pass |  |
| 103-word-ladder | pass |  |
| 104-network-delay-time | pass |  |
| 105-cheapest-flights-k-stops | pass |  |
| 106-min-cost-connect-points | pass |  |
| 107-swim-rising-water | pass |  |
| 108-alien-dictionary | pass |  |
| 109-reconstruct-itinerary | pass |  |
| 110-accounts-merge | pass |  |
| 111-climbing-stairs | pass |  |
| 112-house-robber | pass |  |
| 113-house-robber-ii | pass |  |
| 114-longest-palindromic-substring | pass |  |
| 115-palindromic-substrings | pass |  |
| 116-decode-ways | fail-bridge | L1 "rejects characters that are not digits" and L3 "rejects other characters": `AssertionError: expected error to be instance of TypeError` (received `RangeError { "message": "s may contain only digits" }`) — the tests expect TypeError, but the Java runtime offers no TypeError class and its starter says to throw IllegalArgumentException/RangeError; Qb.kindOf maps only ClassCastException to TypeError, which is not a sensible thing to throw for bad input. Fix: add a provided `TypeError` exception class (like RangeError/SyntaxError) and mention it in the starter. All other tests pass. |
| 117-coin-change | pass |  |
| 118-max-product-subarray | pass |  |
| 119-word-break | pass |  |
| 120-longest-increasing-subsequence | pass |  |
| 121-unique-paths | pass |  |
| 122-longest-common-subsequence | pass |  |
| 123-stock-cooldown | pass |  |
| 124-coin-change-ii | pass |  |
| 125-target-sum | pass |  |
| 126-interleaving-string | pass |  |
| 127-longest-increasing-path | pass |  |
| 128-distinct-subsequences | pass |  |
| 129-edit-distance | pass | L1, L2 pass; L3 (editScript, union return type) unsupported for Java per bridge.json — its tests fail with the expected "isn't available in Java" message |
| 130-burst-balloons | pass |  |
| 131-max-subarray | pass |  |
| 132-jump-game | pass |  |
| 133-jump-game-ii | pass |  |
| 134-gas-station | pass |  |
| 135-hand-of-straights | pass |  |
| 136-partition-labels | pass | L1, L2 pass; L3 (partitionLabelsStream, lazy iterator) unsupported for Java per bridge.json — its 6 tests fail with the expected "isn't available in Java" message |
| 137-valid-parenthesis-string | pass |  |
| 138-single-number | pass |  |
| 139-counting-bits | pass |  |
| 140-reverse-integer | pass | L1, L3 pass; L2 (reverseInteger64, bigint) unsupported for Java per bridge.json — its 6 tests fail with the expected "isn't available in Java" message |
| 141-implement-trie | pass |  |
| 142-word-search-ii | pass |  |
| 143-design-twitter | pass |  |
| 144-kmp-pattern-search | pass |  |
| 145-repeated-dna | pass |  |
| 146-range-sum-segment-tree | pass |  |
| 147-count-smaller-after-self | pass |  |
| 148-rotate-image | pass | Only L3 is supported for Java per bridge.json (rotate: runtime-typed generic); L3 passes (--level L3: 5 passed). rotateTimes (in the starter) is implemented too; the L1/L2 tests fail with the expected "rotate isn't available in Java" message because they call rotate |
| 149-spiral-matrix | pass |  |
| 150-set-matrix-zeroes | pass |  |

## fail-bridge details

- **082-combination-sum**: failing tests include `L1 · all combinations, reuse allowed > [2, 3, 6, 7] with target 7`, `[2, 3, 5] with target 8`, `no answer, and target 0 gives one empty combination`, `matches brute force on random inputs`, and the L2 tests `each combination is non-decreasing and the list is lexicographic`, `random inputs come out sorted, with no duplicates` and `an unreachable target returns [] immediately`. Error: `RangeError: expected an integer, got Infinity`. Diagnosis: the TS parameter `limit = Infinity` is mapped to Java `int` with default `"Infinity"`. The client cannot encode that default, so every call that leaves out `limit` is rejected before it reaches Java. A possible fix: map an Infinity default to `Integer.MAX_VALUE`, or make the parameter a nullable `Integer`. Calls that pass an explicit limit, and all of L3, pass.
- **116-decode-ways**: failing tests are `L1 · count the decodings > rejects characters that are not digits` and `L3 · "*" means any digit from 1 to 9 > rejects other characters`. Error: `AssertionError: expected error to be instance of TypeError`, received `RangeError { "message": "s may contain only digits" }`. Diagnosis: the tests expect a TypeError, but the Java runtime provides only RangeError and SyntaxError classes, and the starter says to throw IllegalArgumentException. `Qb.kindOf` maps only `ClassCastException` to TypeError, and that is not a sensible exception to throw for bad input. A possible fix: add a provided `TypeError` exception class (like RangeError/SyntaxError), mention it in the starter, and map it in `kindOf`. All other tests pass.
