# 111 · Climbing Stairs: Solution and analysis

## Why interviewers ask this

- **It is the smallest possible dynamic programming problem.** DP means: write the answer for a big input in terms of answers for smaller inputs, and remember those smaller answers so you never compute them twice. Climbing Stairs has exactly one state (the step you're on) and a two-term recurrence. If you can't explain it cleanly, harder DP will be a struggle.
- **It shows whether you can move from "it works" to "it's fast".** Most people first write the plain recursion. The interviewer then asks for `n = 50`, which takes minutes. The fix (memoise, then turn it into a loop, then keep only two variables) is the standard DP progression you'll use on every later problem.
- **The follow-ups are real.** Counting sequences of moves is the same shape as counting ways to make change in order, ways to tile a strip, or ways to decode a message (question 116). The matrix-power trick from L2 is how you compute any linear recurrence for huge `n`.

**At SDE-2 level, they expect you to:** write the O(n) time, O(1) space loop in a few minutes, explain *why* the recurrence is right, and talk through at least one follow-up (different step sizes, or huge `n`) without being led.

## The key idea

To stand on step `i`, your last move came either from step `i - 1` (a 1-step) or from step `i - 2` (a 2-step). Those two groups of climbs don't overlap, and together they cover every climb. So:

```
ways(i) = ways(i - 1) + ways(i - 2)
ways(0) = 1   (empty climb)
ways(1) = 1

 i      : 0  1  2  3  4  5  6
 ways(i): 1  1  2  3  5  8  13      ← the Fibonacci numbers, shifted by one
```

Each value needs only the previous two, so you keep two variables and slide them forward.

## How to recognise this pattern

- The question asks "how many ways" or "minimum/maximum cost" to reach a position.
- The way you reach position `i` depends only on a few earlier positions (`i - 1`, `i - 2`, `i - k`).
- The brute-force recursion branches, and the same sub-question (`ways(7)`) is asked many times.

Other problems with the same shape: **Min Cost Climbing Stairs**, **Fibonacci Number**, **Decode Ways** (116), **House Robber** (112), and **Coin Change II** (counting, see 117).

## Approaches

**1. Plain recursion: O(2^n) time, O(n) stack.**

```ts
const ways = (n) => (n <= 1 ? 1 : ways(n - 1) + ways(n - 2));
```

Correct, but `ways(n - 2)` is computed once inside `ways(n - 1)` and again directly. The call tree doubles at each level.

**2. Memoisation (top-down DP): O(n) time, O(n) space.** Cache each `ways(i)` the first time you compute it. Every value is computed once.

**3. Bottom-up loop with two variables: O(n) time, O(1) space.** Fill from small to large, keeping only the last two values. This is the answer to L1.

**4. Matrix power: O(log n) time.** The step `(a, b) → (b, a + b)` is a multiplication by the matrix `[[1,1],[1,0]]`. Raising it to the power `n` with repeated squaring takes about `log2(n)` multiplications. This is L2.

How to talk through it in an interview: "The plain recursion is exponential because it re-solves the same steps. If I cache, it's linear. Since each answer only needs the previous two, I can drop the cache and keep two variables. If `n` were huge, I'd use fast matrix exponentiation." Say each step out loud, then code the third one unless they ask for more.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count ways with 1 or 2 steps | Two-variable loop. No recursion, so no stack overflow and no repeated work. |
| L2 | `n` up to 10^15, answer mod a prime | Matrix exponentiation by squaring, with `BigInt` products so nothing loses precision. |
| L3 | Any step set; list all climbs | A DP array of size `n + 1` that sums over every allowed step; backtracking (try each move, recurse, undo) to list the climbs. |

### Why `BigInt` in L2?

Two numbers just under 10^9 multiply to almost 10^18. JavaScript numbers are exact only up to 2^53 ≈ 9 × 10^15, so `(a * b) % mod` with plain numbers silently returns a wrong answer. This bug is common and doesn't show up on small tests. `BigInt` is exact. The matrix is 2 × 2 and there are about 50 squarings, so the cost is tiny.

### Why sort the steps in L3?

Sorting lets the DP loop `break` once a step is bigger than `i`. It also makes the backtracking produce climbs in lexicographic order for free: trying smaller moves first means smaller sequences come out first. Removing duplicates matters too: with `[1, 1, 2]`, counting the 1-step twice would double-count.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function climbStairs(n: number): number {
  assertCount(n);
  let prev = 1, curr = 1;            // ways(i - 1), ways(i)
  for (let i = 2; i <= n; i++) [prev, curr] = [curr, prev + curr];
  return curr;
}

export function climbStairsMod(n: number, mod = 1_000_000_007): number {
  const m = BigInt(mod);
  let result: Mat = [1n, 0n, 0n, 1n];  // identity
  let base: Mat = [1n, 1n, 1n, 0n];
  for (let e = BigInt(n); e > 0n; e >>= 1n) {
    if (e & 1n) result = mul(result, base, m);
    base = mul(base, base, m);
  }
  return Number(result[0] % m);        // M^n[0][0] = F(n + 1) = ways(n)
}

export function climbStairsWithSteps(n: number, steps: number[]): number {
  const sizes = [...new Set(steps)].sort((a, b) => a - b);
  const ways = new Array<number>(n + 1).fill(0);
  ways[0] = 1;
  for (let i = 1; i <= n; i++)
    for (const s of sizes) { if (s > i) break; ways[i] += ways[i - s]; }
  return ways[n];
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `climbStairs` | O(n) | O(1) |
| `climbStairsMod` | O(log n) (about 2 · log2 n matrix products) | O(1) |
| `climbStairsWithSteps` | O(n · k), k = number of distinct steps | O(n) (O(max step) with a rolling buffer) |
| `listClimbs` | O(number of climbs × n) | O(n) recursion depth, plus the output |

## Common mistakes

1. **Returning 0 for `n = 0`.** There is exactly one way to climb zero steps: do nothing. The recurrence depends on `ways(0) = 1`; with 0, `ways(2)` comes out as 1.
2. **Plain recursion without a cache.** Fine for `n = 10`, hangs at `n = 50`.
3. **Overflow in modular multiplication.** `(a * b) % p` with numbers loses precision once `a * b > 2^53`. Use `BigInt`, or split the multiplication.
4. **Counting duplicate step sizes twice** in L3 (`[1, 1, 2]`).
5. **Confusing ordered and unordered counts.** Climbing Stairs counts *ordered* sequences (`1+2` ≠ `2+1`): loop over the target on the outside and steps on the inside. Swapping the loops counts unordered combinations, which is Coin Change II. This difference comes up a lot in interviews.
6. **Recursion depth.** A memoised top-down solution recurses `n` deep. For `n = 100,000` that can overflow the call stack in Node. The loop has no such limit.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| smallest staircases | Base cases `0` and `1` (mistake 1). |
| known values, `n = 70` | The loop is right and fast; a naive recursion would time out. |
| rejects negative or fractional `n` | Input validation with a specific error class. |
| matches the O(n) loop on random `n` | A seeded brute-force comparison: catches off-by-one in the matrix power. |
| uses the given modulus | `mod` is respected, including `mod = 1`. |
| `n = 1,000,000` and recurrence at `10^15` | Catches precision loss (mistake 3) on large values. |
| 3,000 calls near `10^15` | Only an O(log n) method passes. |
| step sets vs brute force | The general recurrence, on random step sets. |
| empty / unreachable / duplicates | Edge cases and mistake 4. |
| lexicographic listing | Order rule and the `[[]]` result for `n = 0`. |

## How to test

```bash
cd practice/dsa
npm test -- 111
npx vitest 111                  # watch mode
npx vitest run 111 -t "L2"      # one level
npm run test:solution -- 111
```

## Follow-up questions to expect

- **"Some steps are broken and you can't land on them."** Set `ways[i] = 0` for each broken step and keep the same loop. This is a common twist (it appears in AtCoder-style problems and in variants at Google).
- **"Each step has a cost; find the cheapest way up."** Replace the sum with a minimum: `cost(i) = c[i] + min(cost(i - 1), cost(i - 2))`. Same loop, same O(1) space. That's Min Cost Climbing Stairs.
- **"You can't take two 2-steps in a row."** Add state: track `ways ending in a 1-step` and `ways ending in a 2-step` separately. When a rule depends on the previous move, you add a dimension to the state.
- **"Is there a closed form?"** Yes, Binet's formula using the golden ratio. It uses floating point, so it is only exact up to about `n = 70`. Matrix power is exact with integers, which is why it's preferred.
- **"How does the L3 count grow, and when do you need `BigInt`?"** It grows exponentially in `n`. For `[1, 2]` it passes 2^53 around `n = 78`. Either return a `bigint`, or return the answer modulo a prime as in L2.
- **"Can the general step-set version also be done in O(log n)?"** Yes. With max step `k`, the recurrence is linear with `k` terms, so a `k × k` matrix power works in O(k³ log n).
