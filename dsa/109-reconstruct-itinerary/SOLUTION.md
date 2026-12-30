# 109 · Reconstruct Itinerary: Solution and analysis

## Why interviewers ask this

- **It looks like backtracking, but it's an Eulerian path.** "Use every edge exactly once" is the definition of an Eulerian path. Candidates who recognise this write a short linear-time algorithm. Candidates who don't write backtracking that's correct but exponential in the worst case.
- **Greedy almost works, and the interviewer wants to see you notice where it fails.** "Always take the smallest destination" breaks when the smallest one is a dead end (`JFK → KUL` in the example). Hierholzer's algorithm fixes that in a very neat way: dead ends are added to the route *last*.
- **It tests iterative thinking.** The recursive Hierholzer is four lines, but it recurses once per ticket. Turning it into an explicit stack is a useful skill.
- **Real-world link:** Eulerian paths appear in DNA sequencing (assembling a genome from overlapping fragments uses de Bruijn graphs and Eulerian paths), in route planning for snow ploughs and street sweepers that must cover every street (the Chinese postman problem), and in drawing a figure without lifting the pen.

**At SDE-2 level, they expect you to:** start with backtracking if that's what comes to mind, recognise it as an Eulerian path, write Hierholzer's algorithm with sorted adjacency lists in 20 to 25 minutes, and explain why the route comes out reversed.

## The key idea

Hierholzer's algorithm: walk from the start, always taking the smallest unused ticket. When you reach an airport with no tickets left, you're stuck, so that airport must be the **last** stop of whatever remains. Add it to the route and step back. Keep going from the airport before it. The route is built from the end backwards, so reverse it at the end.

```
 tickets: JFK→KUL, JFK→NRT, NRT→JFK

 stack [JFK]                take smallest: JFK→KUL
 stack [JFK, KUL]           KUL has nothing left  ──►  route = [KUL]
 stack [JFK]                take JFK→NRT
 stack [JFK, NRT]           take NRT→JFK
 stack [JFK, NRT, JFK]      JFK has nothing left  ──►  route = [KUL, JFK]
 stack [JFK, NRT]           nothing left          ──►  route = [KUL, JFK, NRT]
 stack [JFK]                nothing left          ──►  route = [KUL, JFK, NRT, JFK]

 reversed: JFK → NRT → JFK → KUL
```

Why does this give the smallest itinerary? At each airport we try the smallest ticket first. If it leads to a dead end, that dead end ends up at the very end of the route, after everything else from this airport. Taking a smaller ticket first therefore never makes the route larger than necessary, and when the smallest choice doesn't dead-end, it really does come first in the route.

To pop the smallest destination in O(1), sort each airport's destinations **in descending order** and use `pop()`.

## How to recognise this pattern

- "Use every edge (ticket, domino, road, connection) exactly once."
- "Draw this without lifting the pen", "visit every street once", "arrange these pieces end to end".
- Contrast: "visit every **node** once" is a Hamiltonian path, which is NP-hard. "Every **edge** once" is Eulerian and linear time. Make this distinction out loud; interviewers like it.

Related problems: Valid Arrangement of Pairs, Cracking the Safe (de Bruijn sequence), Domino chains, the Chinese postman problem.

## Approaches

**1. Brute force: backtracking.** From JFK, try destinations in sorted order. When stuck before using all tickets, undo the last ticket and try the next one. The first complete route found is the smallest. Exponential in the worst case, and recursion depth equals the number of tickets.

**2. Optimal: Hierholzer's algorithm.** O(E log E) to sort the destinations, then O(E) for the walk. No backtracking at all.

```
sort each airport's destinations descending
stack = [start]; route = []
while stack not empty:
  top = stack.top
  if top has tickets left: push top.pop_smallest()
  else: route.push(stack.pop())
return reverse(route)
```

**How to talk through it in an interview:** "Backtracking works but can be exponential. 'Use every ticket exactly once' is an Eulerian path, which Hierholzer's algorithm finds in linear time after sorting. Greedy 'smallest first' fails only when the smallest choice is a dead end, and Hierholzer handles that by putting dead ends at the end of the route. I'll write it with an explicit stack so it doesn't recurse 100,000 levels."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Smallest itinerary from JFK | Hierholzer with descending-sorted destination lists. Throw if the route is too short. |
| L2 | 100,000 tickets | Iterative stack. Sorting dominates: O(E log E). |
| L3 | Unknown start, may be impossible | Check in/out balances to choose the start (or reject). Run Hierholzer; a short route means the tickets are disconnected. |

### When does an Eulerian path exist? (L3)

For a directed graph, compute `out − in` for every airport:

- **All zero:** an Eulerian **circuit** (start and end at the same place) exists if all tickets are connected. Any airport with tickets can be the start. The smallest airport gives the smallest itinerary.
- **Exactly one airport with +1 and one with −1, the rest zero:** an Eulerian **path** exists if connected. It must start at the +1 airport and end at the −1 airport.
- **Anything else:** impossible.

Connectivity is checked for free: if Hierholzer's route has fewer than E + 1 airports, some tickets were never reached.

### Why does L1 throw instead of returning null?

The original problem promises a valid itinerary exists. The L1 code still checks, because silently returning a partial route would hide a bug in the caller's data. L3 is the version where "impossible" is a normal answer, so it returns `null`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function hierholzer(graph: Map<string, string[]>, start: string): string[] {
  const stack = [start];
  const route: string[] = [];
  while (stack.length) {
    const top = stack[stack.length - 1]!;
    const next = graph.get(top);
    if (next && next.length) stack.push(next.pop()!);   // smallest unused ticket
    else route.push(stack.pop()!);                      // stuck: this airport is final
  }
  return route.reverse();
}
```

L3 chooses the start from the balances:

```ts
for (const [airport, b] of balance) {
  if (b === 1) { plus++; start = airport; }
  else if (b === -1) minus++;
  else if (b !== 0) return null;
}
if (plus > 1 || minus > 1 || plus !== minus) return null;
if (start === null) start = smallest airport with an outgoing ticket;
const route = hierholzer(buildGraph(tickets), start);
return route.length === tickets.length + 1 ? route : null;
```

## Complexity

E tickets, V airports, airport names of bounded length.

| Function | Time | Space |
| --- | --- | --- |
| `findItinerary` | O(E log E) (sorting), O(E) walk | O(E + V) |
| `findEulerPath` | O(E log E) | O(E + V) |

## Common mistakes

1. **Plain greedy without backtracking or Hierholzer.** It takes `JFK → KUL` and gets stuck.
2. **Appending airports to the route when you arrive** instead of when you get stuck. The order comes out wrong whenever there's a detour.
3. **Forgetting to reverse** the route at the end.
4. **Sorting ascending and using `shift()`.** Correct, but `shift()` is O(n) on arrays, which makes the walk quadratic on a hub airport with many tickets.
5. **Treating duplicate tickets as one.** Two identical tickets are two flights. Use a list, not a set.
6. **Recursive Hierholzer on 100,000 tickets.** Stack overflow.
7. **In L3, picking any start**, or forgetting the connectivity check. Balanced degrees alone don't guarantee one connected trip.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| simple chain | The core behaviour. |
| choice between routes | The smallest itinerary is returned. |
| dead end that's smallest | Greedy fails here (mistakes 1 and 2). |
| no tickets, duplicates, self-loop | Edge cases (mistake 5). |
| no valid itinerary | The error message. |
| 300 random sets vs backtracking | Correctness on many shapes, including detours. |
| 100,000 tickets over 301 airports | Speed; the route uses every ticket. |
| 100,000-ticket round trip | Depth: recursion would overflow (mistake 6). |
| smallest first choice is a dead end, with 1,000 loops | Detour handling at scale; the dead end goes last. |
| 40 sets of 16 tickets vs backtracking | Medium-size cross-check. |
| L3 path start, circuit start, impossible degrees, disconnected, empty | The existence rules (mistake 7). |
| L3 300 random sets vs brute force over every start | Correctness, including `null` cases. |

## How to test

```bash
cd practice/dsa
npm test -- 109
npx vitest 109                  # watch mode
npx vitest run 109 -t "L2"      # one level
npm run test:solution -- 109
```

## Follow-up questions to expect

- **"What if the graph is undirected?"** An Eulerian path exists if the graph is connected and 0 or 2 vertices have odd degree. Start at an odd vertex if there is one. When you use an edge, mark it used from both ends (store edge ids, not just neighbour names).
- **"Some tickets can't be used (cancelled flights) and you want the longest trip."** That's no longer Eulerian, and finding the longest trail is NP-hard in general. Mention it and ask about constraints.
- **"How is this used in genome assembly?"** Break reads into overlapping k-mers. Each k-mer is an edge from its first k − 1 letters to its last k − 1 letters in a de Bruijn graph. An Eulerian path through that graph spells out the genome. Real assemblers add a lot of error handling on top.
- **"Why is 'every node once' so much harder?"** Hamiltonian path has no local rule like "balanced degrees". Deciding whether one exists is NP-complete, so the best known exact algorithms are exponential (dynamic programming over subsets, O(2ⁿ · n²)).
- **"Can you avoid the sort?"** Only if you don't need the smallest itinerary. Any Eulerian path is found in O(E) without sorting.
