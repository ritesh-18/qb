# 134 · Gas Station: Solution and analysis

## Why interviewers ask this

- **The O(n) answer needs a short proof, and that's the real test.** The code is eight lines. What interviewers listen for is *why* you can skip every station between the old start and the failure point.
- **It checks two separate facts at once:** "is there any answer at all?" (total fuel versus total cost) and "where is it?" (the reset rule). People often mix them up.
- **It's a disguised prefix-sum problem.** Once you rewrite it as `diff[i] = gas[i] - cost[i]`, it's about running sums on a circle, which is the same machinery as balance tracking in ledgers or buffer levels in streaming systems.
- **Real versions:** route planning for delivery vehicles with charging stops, cash-flow planning ("from which month can this account run a whole year without going negative?"), and buffer underrun checks in media players.

**At SDE-2 level, they expect you to:** give the O(n²) simulation, then the O(n) greedy with a clear argument for the skip and for `total >= 0`, and handle the "return all valid starts" follow-up with prefix sums.

## The key idea

Rewrite each station as one number, `diff[i] = gas[i] - cost[i]`. A trip from `s` is valid if every running sum of `diff` along the circle stays at 0 or above.

Two facts make it O(n):

1. **If `sum(diff) < 0`, no start works.** You'd need more fuel than exists.
2. **If you start at `a` and run dry trying to leave station `b`, then no station between `a` and `b` can be a valid start either.** Every station you passed you arrived at with a tank of 0 or more. Starting at any of them means arriving at `b` with *less* fuel than you had, and you already failed with more. So the next candidate is `b + 1`.

```text
 diff:   -2  -2  -2   3   3        total = 0, so an answer exists
 tank:   -2                        fail at 0  → start = 1
             -2                    fail at 1  → start = 2
                 -2                fail at 2  → start = 3
                      3   6        never fails → answer 3
```

And when `total >= 0`, the last start the greedy picks really does make it all the way around. The part after the wrap is covered because everything before `start` adds up to a negative amount, so the rest of the circle has a surplus at least as large.

## How to recognise this pattern

- A **circular** route or schedule with gains and losses at each step.
- "Never go below zero" (or "never exceed capacity") along the way.
- A brute force that simulates from every starting point.

Other problems that use the same "reset on failure plus a total check" idea:

- **Maximum Subarray** (question 131): Kadane resets the running sum when it goes negative, for the same reason.
- **Minimum Starting Value to get a Positive Step-by-Step Sum**: the answer is based on the lowest prefix sum.
- **Circular array problems** in general (next greater element in a circle, circular subarray sum), where you either double the array or reason with prefix sums and the total.

## Approaches

**1. Simulate from every start, O(n²).** For each `s`, drive around and check the tank. Simple and correct. It's the reference in the tests.

```text
for s in 0..n-1:
  tank = 0
  for k in 0..n-1: tank += diff[(s+k) % n]; if tank < 0: fail
```

**2. Prefix sums and the minimum, O(n).** Let `P[j]` be the sum of the first `j` diffs. If `total >= 0`, the station right after the lowest point of `P` is a valid start (the lowest point is where you'd be most in debt, so start just after it). This is a clean alternative and leads straight to L3.

**3. One-pass greedy, O(n) time, O(1) space.** The reset rule above, plus a total check at the end.

**How to talk through it:** "Brute force simulates from every start. But if I fail on the way out of station b after starting at a, every start between a and b fails too, because I reached each of them with a non-negative tank. So I can jump straight to b + 1. Each station is visited once. Separately, an answer exists only if total gas is at least total cost."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | A valid start, smallest index, or `-1` | Correct simulation is fine here, but the greedy already returns the smallest valid start. |
| L2 | O(n) time, O(1) space, an adversarial 200,000-station input | The greedy reset and the total check. |
| L3 | Every valid start, O(n) | Prefix sums, plus a suffix minimum and a prefix minimum, so each start is checked in O(1). |

### Why the greedy returns the smallest valid start

The problem on LeetCode promises a unique answer. This version doesn't, so it asks for the smallest. The greedy gives it for free: any start `s'` before the returned `start` was inside some segment that failed, and by fact 2 above, every station in a failed segment is invalid.

### Checking every start in O(n) (L3)

Let `P[0] = 0` and `P[j+1] = P[j] + diff[j]`, and `total = P[n]`. Starting at `s`, the tank after reaching position `j` is:

- `P[j] - P[s]` for `j` from `s+1` to `n` (before wrapping), and
- `total + P[j] - P[s]` for `j` from `1` to `s` (after wrapping).

So `s` is valid exactly when `min(P[s+1..n]) >= P[s]` and `total + min(P[1..s]) >= P[s]`. A suffix-minimum array gives the first check, and a running prefix minimum gives the second. Both are O(1) per start.

```text
 gas  = [1, 2, 3], cost = [2, 2, 2]
 diff = [-1, 0, 1]
 P    = [0, -1, -1, 0]     total = 0
 s=0: min(P[1..3]) = -1 < P[0] = 0   ✗
 s=1: min(P[2..3]) = -1 ≥ -1  and  0 + min(P[1]) = -1 ≥ -1   ✓
 s=2: min(P[3])    =  0 ≥ -1  and  0 + min(P[1..2]) = -1 ≥ -1 ✓
```

The other common approach is to double the array and use a sliding-window minimum with a deque over windows of length `n`. It's also O(n), but the prefix and suffix version is easier to get right.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function canCompleteCircuit(gas: number[], cost: number[]): number {
  validate(gas, cost);
  let total = 0, tank = 0, start = 0;
  for (let i = 0; i < gas.length; i++) {
    const diff = gas[i]! - cost[i]!;
    total += diff;
    tank += diff;
    if (tank < 0) { start = i + 1; tank = 0; }   // nothing in [start, i] can work
  }
  return total >= 0 ? start : -1;
}

// L3
for (let s = 0; s < n; s++) {
  if (s >= 1) preMin = Math.min(preMin, P[s]!);
  const beforeWrap = sufMin[s + 1]! - P[s]! >= 0;
  const afterWrap = total + preMin - P[s]! >= 0;
  if (beforeWrap && afterWrap) result.push(s);
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `canCompleteCircuit` | O(n) | O(1) |
| `allValidStarts` | O(n) | O(n) for the prefix and suffix arrays |
| Simulation from every start | O(n²) | O(1) |

## Common mistakes

1. **Forgetting the total check.** The greedy always ends with some `start`. Without `total >= 0`, `[2, 3, 4] / [3, 4, 3]` would return a wrong index instead of `-1`.
2. **Resetting `start = i` instead of `i + 1`.** Station `i` is where you ran dry on the way *out*, so it's also a bad start.
3. **Resetting `tank` to `diff[i]` instead of 0.** After the reset, the tank should be empty for the new start.
4. **Treating "tank reaches exactly 0" as a failure.** The rule is "never below 0". `[3, 1, 1] / [1, 2, 2]` checks this.
5. **Simulating with `(s + k) % n` inside the O(n) solution,** which quietly turns it back into O(n²).
6. **In L3, forgetting the after-wrap check** and only testing the part of the trip before the wrap.
7. **Not validating input:** different lengths or empty arrays should raise an error, not return a confusing index.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour, including `-1`. |
| several valid starts | The smallest one must win. `[0, 2, 1] / [1, 1, 1]` needs a reset first. |
| single station | Smallest input, both outcomes. |
| tank touches 0 | Catches mistake 4. |
| empty or mismatched arrays | The `RangeError` contract. |
| 500 random inputs vs simulation | An independent reference. Small values make ties and `-1` common. |
| large fuel values | Big swings in the tank, including a total that misses by 1. |
| 200,000-station worst case | Built so every start drives almost all the way round. Simulation needs about 2 × 10¹⁰ steps. |
| 200,000 stations, total short by 1 | The `-1` path must be linear too. |
| L3 all, subset, none | Each outcome of the two checks. |
| L3 random vs simulation | Compares the full list of starts. |
| L3 on 200,000 stations | Every station valid: the output itself is n long, and the check must still be linear. |

## How to test

```bash
cd practice/dsa
npm test -- 134
npx vitest 134                  # watch mode
npx vitest run 134 -t "L2"      # one level
npm run test:solution -- 134
```

## Follow-up questions to expect

- **"The tank has a maximum capacity."** Now fuel above the cap is lost, so the simple sums no longer work. You need a simulation with clamping. The skip argument breaks, because arriving with more fuel isn't always better once you'd overflow. A common answer is O(n) per start, or a sparse-table / doubling technique if many queries are asked.
- **"Minimum fuel to start with so that station s works."** It's `max(0, -(lowest running sum on the trip from s))`. With prefix sums that's one range-minimum query per start.
- **"You can choose which stations to stop at, and want the fewest stops to reach a target."** That's Minimum Number of Refuelling Stops: drive as far as you can, and when you run out, take the biggest fuel amount you passed, using a max-heap.
- **"The circle is huge and the data comes in as a stream."** The greedy is already single-pass with O(1) state. It only needs the total at the end to decide between `start` and `-1`.
- **"Is the answer always unique?"** No. `[1, 1] / [1, 1]` and `[2, 1] / [1, 1]` both have two valid starts. The LeetCode version simply promises inputs with one answer. Pointing this out, and saying which answer your code returns when there are several, shows you read the guarantee instead of relying on it.
