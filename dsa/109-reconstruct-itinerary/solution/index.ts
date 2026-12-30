export type Ticket = [string, string];

/** Destinations per airport, sorted DESCENDING so that pop() returns the smallest one. */
function buildGraph(tickets: Ticket[]): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const [from, to] of tickets) {
    let list = graph.get(from);
    if (!list) graph.set(from, (list = []));
    list.push(to);
    if (!graph.has(to)) graph.set(to, []);
  }
  for (const list of graph.values()) list.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  return graph;
}

/**
 * Hierholzer's algorithm, iterative. Always fly the smallest unused ticket. When an airport has
 * no tickets left, it is final for this branch: pop it onto the route. The route comes out reversed.
 * A dead end reached early (a "detour") gets placed later in the route, which is exactly right.
 */
function hierholzer(graph: Map<string, string[]>, start: string): string[] {
  const stack = [start];
  const route: string[] = [];
  while (stack.length) {
    const top = stack[stack.length - 1]!;
    const next = graph.get(top);
    if (next && next.length) stack.push(next.pop()!);
    else route.push(stack.pop()!);
  }
  return route.reverse();
}

export function findItinerary(tickets: Ticket[]): string[] {
  const route = hierholzer(buildGraph(tickets), 'JFK');
  if (route.length !== tickets.length + 1) throw new Error('no itinerary from JFK uses every ticket');
  return route;
}

export function findEulerPath(tickets: Ticket[]): string[] | null {
  if (tickets.length === 0) return [];
  const balance = new Map<string, number>(); // out-degree minus in-degree
  for (const [from, to] of tickets) {
    balance.set(from, (balance.get(from) ?? 0) + 1);
    balance.set(to, (balance.get(to) ?? 0) - 1);
  }
  let start: string | null = null;
  let plus = 0, minus = 0;
  for (const [airport, b] of balance) {
    if (b === 1) { plus++; start = airport; }
    else if (b === -1) minus++;
    else if (b !== 0) return null;
  }
  if (plus > 1 || minus > 1 || plus !== minus) return null;
  if (start === null) {
    // A circuit: any airport with tickets can start it; the smallest gives the smallest itinerary.
    for (const [from] of tickets) if (start === null || from < start) start = from;
  }
  const route = hierholzer(buildGraph(tickets), start!);
  return route.length === tickets.length + 1 ? route : null; // shorter means the graph is disconnected
}
