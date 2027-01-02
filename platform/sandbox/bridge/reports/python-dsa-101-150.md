# Python reference solutions: DSA 101–150

Each solution is at `dsa/<question>/solutions/python/solution.py`. Each was run with `node platform/sandbox/bridge/tools/run-local.mjs dsa/<question> python <solution.py>` against every level listed for python in bridge.json (L1–L3 for all 50).

Totals: 47 pass, 0 fail-solution, 3 fail-bridge (118, 140, 146).

| question | status | notes |
|---|---|---|
| 101-connected-components | pass | 15/15 |
| 102-redundant-connection | pass | 14/14 |
| 103-word-ladder | pass | 14/14 |
| 104-network-delay-time | pass | 15/15 |
| 105-cheapest-flights-k-stops | pass | 15/15 |
| 106-min-cost-connect-points | pass | 15/15 (dense Prim, 4k points ~1.7s wall) |
| 107-swim-rising-water | pass | 14/14 |
| 108-alien-dictionary | pass | 15/15 |
| 109-reconstruct-itinerary | pass | 15/15 |
| 110-accounts-merge | pass | 16/16 (100k streamed adds ~7.4s wall, mostly per-call bridge transfer) |
| 111-climbing-stairs | pass | 16/16 |
| 112-house-robber | pass | 12/12, L1–L3 |
| 113-house-robber-ii | pass | 13/13; tree DP is iterative post-order (deep chains safe) |
| 114-longest-palindromic-substring | pass | 12/12; expand-around-centre with equal-char runs as one centre (all-'a' is O(n)); L3 interval DP |
| 115-palindromic-substrings | pass | 13/13; same run-centre trick for counting. Alternating-5000 timing test passed at ~685ms counted, but hit 3836ms once when machine load avg was ~17 (still passed) |
| 116-decode-ways | pass | 14/14 |
| 117-coin-change | pass | 13/13; coin-outer DP loop, 100k×50 test ~900ms counted under load |
| 118-max-product-subarray | fail-bridge | 12/13. Failing: "L2 · linear time, constant space > a long run with one negative in the middle". Error: `AssertionError: expected 32733906078961418700131896968275991522…n to be 3.273390607896142e+150 // Object.is equality` (received 3273…589376n). Diagnosis: Python int products are exact and unbounded; bridge marshals ints beyond 2^53 as BigInt instead of a JS number, so the value is equal but Object.is fails (wrapping the result in float() would pass; not done per brief) |
| 119-word-break | pass | 14/14; tries only distinct word lengths per position; L3 built bottom-up (no recursion) over reachable∧completable positions |
| 120-longest-increasing-subsequence | pass | 14/14; bisect_left patience sorting + parent links; countLIS O(n^2) |
| 121-unique-paths | pass | all 16 tests, L1-L3 |
| 122-longest-common-subsequence | pass | all 14 tests; L1/L2 uses bit-parallel big-int LCS (plain O(mn) Python DP too slow for the 5000x5000 budget) |
| 123-stock-cooldown | pass | all 16 tests |
| 124-coin-change-ii | pass | all 15 tests; unbounded passes use itertools.accumulate per residue class |
| 125-target-sum | pass | all 15 tests |
| 126-interleaving-string | pass | all 16 tests |
| 127-longest-increasing-path | pass | all 13 tests; iterative Kahn's topological order |
| 128-distinct-subsequences | pass | all 15 tests (3 consecutive runs); batch functions reuse SubsequenceCounter; mod reduction every 32 chars, since a per-update % was timing-flaky under load on the 20k x 1000 test |
| 129-edit-distance | pass | all 13 tests; L1 uses Myers bit-parallel big-int distance (plain O(mn) too slow for 5000x5000 budget); checked vs brute DP on 5000 random pairs |
| 130-burst-balloons | pass | all 12 tests |
| 131-max-subarray | pass | 18/18 |
| 132-jump-game | pass | 17/17 |
| 133-jump-game-ii | pass | 14/14 |
| 134-gas-station | pass | 15/15 |
| 135-hand-of-straights | pass | 15/15 |
| 136-partition-labels | pass | 15/15 |
| 137-valid-parenthesis-string | pass | 15/15 |
| 138-single-number | pass | 16/16 |
| 139-counting-bits | pass | 16/16 |
| 140-reverse-integer | fail-bridge | L1, L3 pass (12/17). All 5 L2 value tests fail, e.g. 'L2 · 64-bit > reverses ordinary values': `AssertionError: expected 321 to be 321n // Object.is equality` (also 'expected +0 to be 0n'). Diagnosis: the bridge gets the bigint argument through fine (the RangeError test passes) but returns Python int as a JS number, not a bigint, even though bridge.json declares the type bigint. Large results would also lose precision as doubles. A direct Python check gives the right values: -2^63 -> -8085774586302733229, 7085774586302733229 -> 9223372036854775807, overflow -> 0. |
| 141-implement-trie | pass | 15/15 |
| 142-word-search-ii | pass | 14/14 |
| 143-design-twitter | pass | 15/15 |
| 144-kmp-pattern-search | pass | 14/14 (1M-push stream test takes ~50s wall due to per-call bridge transfer, but passes) |
| 145-repeated-dna | pass | 13/13 |
| 146-range-sum-segment-tree | fail-bridge | 10/14. Errors raised by void methods (update, addRange) are deferred by the bridge instead of thrown synchronously. Failing: "L1 › rejects out-of-range and reversed indexes with RangeError" → `AssertionError: expected function to throw an error, but it didn't` (line 57 `na.update(3, 0)`); "L1 › agrees with brute force on random operations" → `RangeError: An earlier call to update failed: invalid range [3, 3] for length 3` (leaked from previous test); "L3 › validates ranges with RangeError" → `expected function to throw an error, but it didn't` (line 161 `t.addRange(1, 0, 5)`); "L3 › agrees with brute force on random adds and sums" → `RangeError: An earlier call to addRange failed: invalid range [1, 0] for length 2`. Diagnosis: the bridge fire-and-forgets void calls, so a ValueError from a void method surfaces on the next call rather than at the call site. L3 uses a bottom-up segment tree with non-pushed lazy tags (recursive lazy tree was ~3.5-4s counted vs 1.5s budget). |
| 147-count-smaller-after-self | pass | 14/14 |
| 148-rotate-image | pass | 15/15 |
| 149-spiral-matrix | pass | 15/15 |
| 150-set-matrix-zeroes | pass | 15/15 |

## Fail-bridge diagnoses

- **118-max-product-subarray:** The harness encodes a Python int above 2^53 as a JS BigInt, even though the declared return type is a number, so `Object.is` fails against the TS float result 2^500.
- **140-reverse-integer:** L2 returns are declared bigint but are sent back as JS numbers (e.g. 321 instead of 321n). Values near 2^63 would also lose precision.
- **146-range-sum-segment-tree:** A ValueError raised by a class method that returns nothing (update, addRange) is not thrown at the call. It is deferred and thrown at the next call as "An earlier call to X failed". Plain void functions (e.g. 148 rotate) are not affected.

## Slow or load-sensitive (pass)

- 144: the 1M-push stream test takes about 50s wall time because every push is a separate bridge call.
- 110: 100k streamed adds take about 7.4s wall time.
- 115, 128, 129, 130: tight margins on counted time under heavy machine load.
