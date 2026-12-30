# 105 · Cheapest Flights Within K Stops: Solution and analysis

## Why interviewers ask this

- **It breaks the algorithm everybody reaches for.** Plain Dijkstra settles each city once with its cheapest price, but the cheapest way into a city may use too many stops, while a pricier way with fewer stops is the one that leads to a valid answer. Candidates who apply Dijkstra blindly get wrong answers. The interviewer wants to see if you notice.
- **It's a lesson in "state".** Once a constraint is added (stops, fuel, coupons, time windows), the node in your search is no longer just the city. It's `(city, stops used)` or `(city, stops, coupons)`. This idea carries over to many problems.
- **The Bellman-Ford trap is subtle.** Updating prices in place lets one round chain several flights. It's a one-line bug that's hard to see, which is why it makes a good interview question.
- **Real-world link:** flight search engines (Google Flights, Skyscanner, the ITA software behind many airline sites) search with constraints like maximum connections, layover times and fare rules. Delivery routing and network packet routing with a hop limit (the IP "time to live" field) have the same shape.

**At SDE-2 level, they expect you to:** explain why plain Dijkstra fails, code the k-limited Bellman-Ford (or layered BFS) correctly in about 20 minutes with the copy-the-array detail, and extend it to an extra state dimension for the coupon follow-up.

## The key idea

Let `price_r[c]` be the cheapest price to reach city `c` using **at most r flights**. Then:

```
price_0 = [0 at src, ∞ everywhere else]
price_r[v] = min( price_{r-1}[v],  min over flights u→v of price_{r-1}[u] + cost )
```

That's Bellman-Ford, stopped after `k + 1` rounds. The answer is `price_{k+1}[dst]`.

```
 flights 0→1 (100), 1→2 (100), 1→3 (600), 2→3 (200)     src 0, dst 3

 round   city 0   city 1   city 2   city 3
   0       0        ∞        ∞        ∞
   1       0       100       ∞        ∞
   2       0       100      200      700      ◄── k = 1 answer: 700
   3       0       100      200      400      ◄── k = 2 answer: 400
```

Every round must read from the **previous** round's array. If round 1 wrote `price[1] = 100` and then, later in the same loop, used that new value to set `price[2] = 200`, two flights would have been used in one round. Copy the array at the start of each round.

## How to recognise this pattern

- A shortest-path question **with a limit**: at most k edges, k stops, k changes, a fuel budget, a number of free passes.
- The limit makes "cheapest so far" not enough to decide which partial routes to keep.
- The fix is always one of: layered relaxation (Bellman-Ford with k rounds), BFS level by level, or Dijkstra over an expanded state `(node, resource used)`.

Related problems: Network Delay Time (104, no limit), Shortest Path in a Grid with Obstacles Elimination (state includes obstacles removed), Minimum Cost to Reach Destination in Time, Cheapest flight with a discount coupon (L3 here).

## Approaches

**1. Brute force: DFS over every route of up to k + 1 flights.** Exponential, roughly (average out-degree)^(k+1). On a 120-city complete graph with k = 10 that's 120¹¹ routes.

**2. Wrong: plain Dijkstra on cities.** It may settle a city using its cheapest, many-stop route and discard a pricier, fewer-stop route that you needed.

**3. Optimal and simple: Bellman-Ford limited to k + 1 rounds.** O((k + 1) · m) time, O(n) space (two arrays).

```
prev = [∞...]; prev[src] = 0
repeat min(k + 1, n - 1) times:
  cur = copy of prev
  for each flight (u, v, p): cur[v] = min(cur[v], prev[u] + p)
  if nothing changed: stop
  prev = cur
return prev[dst] (or -1)
```

**4. Alternative: Dijkstra on (city, flights used).** Pop the cheapest state; skip it if it has used more than k + 1 flights. You can prune a state if you've already reached that city with fewer or equal flights at lower or equal cost. This is often faster on sparse graphs with large k, but it's harder to get right.

**How to talk through it in an interview:** "Without the stop limit this is Dijkstra. With it, the cheapest route into a city might use too many stops, so I can't keep just one price per city. Bellman-Ford's round r naturally means 'using at most r edges', so I'll run k + 1 rounds, each reading only the previous round. That's O(k · m)." Then mention the Dijkstra-on-states alternative.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Cheapest route with ≤ k stops | k-limited Bellman-Ford with a fresh copy each round. |
| L2 | Large inputs, huge k | Cap rounds at `min(k + 1, n − 1)` and stop early when a round changes nothing. Typed arrays. |
| L3 | Half-price coupons | Add a coupon dimension: `best[c][city]`. Each flight either keeps `c` or moves to `c + 1` at half price. |

### Why cap at n − 1 rounds and stop early?

Prices are non-negative, so a cheapest route never needs to revisit a city, and a route without repeats has at most n − 1 flights. Also, if a whole round changes nothing, the next round would read the same array and change nothing either. Both checks make `k = 1,000,000` as cheap as `k = n`.

### Why does L3 add a dimension instead of a greedy rule?

"Use the coupon on the most expensive flight" sounds right, but it only works within one fixed route. A coupon can make a different route the best one (the 300 direct flight becomes 150 and beats 100 + 100). So the search has to carry "coupons used so far" in its state. With C coupons, the state space is `(C + 1) · n`, and each round relaxes every flight once per coupon level, two ways. Cost: O((k + 1) · (C + 1) · m). Since you can't use more coupons than flights, cap C at k + 1.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
let prev = new Float64Array(n).fill(Infinity);
prev[src] = 0;
const rounds = Math.min(k + 1, n - 1);
for (let r = 0; r < rounds; r++) {
  const cur = prev.slice();                     // read prev, write cur
  let changed = false;
  for (const [u, v, p] of flights) {
    const cand = prev[u]! + p;
    if (cand < cur[v]!) { cur[v] = cand; changed = true; }
  }
  prev = cur;
  if (!changed) break;
}
return prev[dst] === Infinity ? -1 : prev[dst]!;
```

The coupon version relaxes each flight twice per coupon level:

```ts
if (base + p < cur[c]![v]!) cur[c]![v] = base + p;                                      // pay full price
if (c < C && base + Math.floor(p / 2) < cur[c + 1]![v]!) cur[c + 1]![v] = base + Math.floor(p / 2); // use a coupon
```

and the answer is the minimum over all coupon levels at `dst`.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `findCheapestPrice` | O(min(k + 1, n) · (n + m)) | O(n) |
| `findCheapestPriceWithCoupons` | O((k + 1) · (C + 1) · (n + m)), with C ≤ k + 1 | O(C · n) |

The `n` term is the array copy each round.

## Common mistakes

1. **Plain Dijkstra on cities**, ignoring the stop count. Wrong answers on graphs where the cheapest route has too many stops.
2. **Updating the price array in place** during a round. One round can then chain several flights. The test with edges listed `0→1, 1→2, 2→3` and `k = 0` catches it.
3. **Off-by-one on stops.** k stops means k + 1 flights. `k = 0` still allows a direct flight.
4. **Running exactly k + 1 rounds when k is huge**, with no early exit.
5. **In Dijkstra-on-states, using a visited set on cities only.** You must allow revisiting a city with fewer stops used.
6. **Greedy coupon use** (always on the priciest flight of the cheapest full-price route). A coupon can change which route is best.
7. **Forgetting `src === dst`**, which costs 0 even when `k = 0` and there are no flights.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example, k = 1 and k = 2 | The stop limit changes the answer. |
| k = 0 | Only direct flights (mistake 3). |
| src = dst, unreachable | Edge cases (mistake 7). |
| in-place Bellman-Ford trap | Each round adds at most one flight (mistake 2). |
| `RangeError` cases | Validation of cities, `k` and prices. |
| 300 random networks vs brute force | Correctness on many shapes, including cycles and parallel flights. |
| 2,000 cities, 40,000 flights, k = 60 | Speed: exponential search can't do this. |
| complete graph of 120 cities | Path enumeration explodes; the answer switches between k = 10 and k = n − 2. |
| 1,500-city chain | Exactly n − 1 flights needed; one fewer stop makes it impossible. |
| huge k | Early exit (mistake 4). |
| L3 classic, coupon changes the best route, rounding, zero coupons | The extra state dimension (mistake 6). |
| L3 vs brute force on 300 random networks | Correctness of the coupon logic. |

## How to test

```bash
cd practice/dsa
npm test -- 105
npx vitest 105                  # watch mode
npx vitest run 105 -t "L2"      # one level
npm run test:solution -- 105
```

## Follow-up questions to expect

- **"Return the actual itinerary."** Keep a predecessor per (round, city), or per (city, flights used) state in the Dijkstra version, and walk back from `dst`. With the two-array Bellman-Ford you need a predecessor table per round, O(k · n) memory.
- **"Flights also have departure and arrival times, with a minimum layover."** Now the state is `(city, time)` and an edge is usable only if it departs after you arrive plus the layover. This is a time-dependent shortest path, usually solved with a Dijkstra variant over events sorted by time (the Connection Scan Algorithm is the standard for timetables).
- **"Millions of flights and many queries per second."** Precompute and cache popular city pairs, prune with heuristics (no route via a city farther from the destination than some bound), and shard the search. Real fare search is also dominated by pricing rules, not graph size.
- **"Why not BFS?"** BFS by layers is actually equivalent here: layer r is "reachable with r flights", and you keep the best price per city per layer. It's the same as k-limited Bellman-Ford with a queue instead of a full edge scan, which is faster when few cities change per layer.
- **"What if prices could be negative (refunds)?"** k-limited Bellman-Ford still works, because the round limit bounds the number of edges even if there's a negative cycle. Remove the `n − 1` cap in that case, since repeating a city could then be cheaper. Dijkstra would not work.
