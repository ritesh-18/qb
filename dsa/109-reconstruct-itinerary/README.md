# 109 · Reconstruct Itinerary

**Topic:** Eulerian path, Hierholzer's algorithm · **Asked at:** Google, Meta, Uber, Booking.com, Expedia

You've found a pile of used plane tickets, each one `[from, to]`. They all belong to one trip that started at `JFK`. Put the trip back together, using every ticket exactly once. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 109                 # your code
npm run test:solution -- 109    # the reference solution
```

---

## L1 · The smallest itinerary from JFK

```ts
export type Ticket = [string, string];
export function findItinerary(tickets: Ticket[]): string[];

findItinerary([['MUC', 'LHR'], ['JFK', 'MUC'], ['SFO', 'SJC'], ['LHR', 'SFO']]);
// ['JFK', 'MUC', 'LHR', 'SFO', 'SJC']

findItinerary([['JFK', 'SFO'], ['JFK', 'ATL'], ['SFO', 'ATL'], ['ATL', 'JFK'], ['ATL', 'SFO']]);
// ['JFK', 'ATL', 'JFK', 'SFO', 'ATL', 'SFO']

findItinerary([['JFK', 'KUL'], ['JFK', 'NRT'], ['NRT', 'JFK']]);
// ['JFK', 'NRT', 'JFK', 'KUL']   (going to KUL first would leave you stuck there)
```

- The itinerary starts at `'JFK'` and uses **every ticket exactly once**. It lists airports in order, so it has `tickets.length + 1` entries.
- If several itineraries work, return the **smallest**: compare two itineraries airport by airport, and the first airport that differs decides, using normal string comparison.
- Tickets may repeat (two identical tickets are two separate flights) and may go from an airport to itself.
- No tickets returns `['JFK']`.
- **Errors:** if no itinerary from JFK uses every ticket, throw an `Error` whose message contains the word `itinerary`.

## L2 · Linear time, no recursion

- Handle **100,000 tickets** quickly.
- Backtracking ("try the smallest ticket, undo if you get stuck") can take exponential time, and its recursion is as deep as the trip. A 100,000-ticket trip overflows the JavaScript call stack.
- Use **Hierholzer's algorithm** with an explicit stack: O(E log E) time for sorting the destinations, O(E) for the walk, where E is the number of tickets.

## L3 · Start anywhere

Now you don't know where the trip started.

```ts
export function findEulerPath(tickets: Ticket[]): string[] | null;

findEulerPath([['B', 'C'], ['A', 'B']]);              // ['A', 'B', 'C']
findEulerPath([['C', 'A'], ['A', 'B'], ['B', 'C']]);  // ['A', 'B', 'C', 'A']
findEulerPath([['A', 'B'], ['A', 'C']]);              // null
```

- Return the smallest itinerary (same comparison as L1) that uses every ticket exactly once, starting from **any** airport.
- Return `null` if no such itinerary exists: the in- and out-counts don't allow one, or the tickets form separate groups that can't be joined.
- No tickets returns `[]`.
- Same speed and no-recursion requirements as L2.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
