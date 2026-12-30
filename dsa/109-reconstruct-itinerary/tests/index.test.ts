import { describe, it, expect } from 'vitest';
import { findItinerary, findEulerPath, type Ticket } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(rand: () => number, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

// Tickets from a random walk, so a valid itinerary from `start` always exists.
function walkTickets(rand: () => number, airports: string[], steps: number, start: string): Ticket[] {
  const tickets: Ticket[] = [];
  let at = start;
  for (let i = 0; i < steps; i++) {
    const to = airports[Math.floor(rand() * airports.length)]!;
    tickets.push([at, to]);
    at = to;
  }
  return shuffle(rand, tickets);
}

/** Does `route` use every ticket exactly once? */
function usesAllTickets(tickets: Ticket[], route: string[]): boolean {
  if (route.length !== tickets.length + 1) return false;
  const left = new Map<string, number>();
  for (const [a, b] of tickets) left.set(`${a}>${b}`, (left.get(`${a}>${b}`) ?? 0) + 1);
  for (let i = 0; i + 1 < route.length; i++) {
    const key = `${route[i]}>${route[i + 1]}`;
    const n = left.get(key) ?? 0;
    if (n === 0) return false;
    left.set(key, n - 1);
  }
  return true;
}

function lessThan(a: string[], b: string[]): boolean {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return a.length < b.length;
}

// Brute force: backtracking, trying destinations in sorted order. The first full route is the smallest.
function bruteFrom(tickets: Ticket[], start: string): string[] | null {
  const order = tickets.map((t, i) => [t, i] as const).sort((x, y) => (x[0][1] < y[0][1] ? -1 : x[0][1] > y[0][1] ? 1 : 0));
  const used = new Array<boolean>(tickets.length).fill(false);
  const route = [start];
  const go = (): boolean => {
    if (route.length === tickets.length + 1) return true;
    const at = route[route.length - 1];
    for (const [[from, to], i] of order) {
      if (used[i] || from !== at) continue;
      used[i] = true; route.push(to);
      if (go()) return true;
      used[i] = false; route.pop();
    }
    return false;
  };
  return go() ? route : null;
}
function bruteAnyStart(tickets: Ticket[]): string[] | null {
  if (tickets.length === 0) return [];
  let best: string[] | null = null;
  for (const s of new Set(tickets.flat())) {
    const r = bruteFrom(tickets, s);
    if (r && (!best || lessThan(r, best))) best = r;
  }
  return best;
}

describe('L1 · reconstruct the itinerary from JFK', () => {
  it('solves the simple chain example', () => {
    expect(findItinerary([['MUC', 'LHR'], ['JFK', 'MUC'], ['SFO', 'SJC'], ['LHR', 'SFO']])).toEqual(['JFK', 'MUC', 'LHR', 'SFO', 'SJC']);
  });

  it('picks the smallest itinerary when there is a choice', () => {
    expect(findItinerary([['JFK', 'SFO'], ['JFK', 'ATL'], ['SFO', 'ATL'], ['ATL', 'JFK'], ['ATL', 'SFO']]))
      .toEqual(['JFK', 'ATL', 'JFK', 'SFO', 'ATL', 'SFO']);
  });

  it('does not take the smallest flight if it leads to a dead end too early', () => {
    // KUL is smaller than NRT, but flying to KUL first strands you there.
    expect(findItinerary([['JFK', 'KUL'], ['JFK', 'NRT'], ['NRT', 'JFK']])).toEqual(['JFK', 'NRT', 'JFK', 'KUL']);
  });

  it('handles no tickets, duplicate tickets and self-loops', () => {
    expect(findItinerary([])).toEqual(['JFK']);
    expect(findItinerary([['JFK', 'A'], ['A', 'JFK'], ['JFK', 'A'], ['A', 'JFK']])).toEqual(['JFK', 'A', 'JFK', 'A', 'JFK']);
    expect(findItinerary([['JFK', 'JFK'], ['JFK', 'B']])).toEqual(['JFK', 'JFK', 'B']);
  });

  it('throws an Error mentioning "itinerary" when no route uses every ticket', () => {
    expect(() => findItinerary([['JFK', 'A'], ['B', 'C']])).toThrow(/itinerary/);
  });

  it('matches backtracking brute force on 300 random ticket sets', () => {
    const rand = mulberry32(109);
    for (let t = 0; t < 300; t++) {
      const tickets = walkTickets(rand, ['JFK', 'A', 'B', 'C', 'D'].slice(0, 2 + Math.floor(rand() * 4)), Math.floor(rand() * 9), 'JFK');
      expect(findItinerary(tickets)).toEqual(bruteFrom(tickets, 'JFK'));
    }
  });
});

describe('L2 · linear time, no recursion', () => {
  it('100,000 tickets over 300 airports finish quickly and use every ticket', () => {
    const rand = mulberry32(2);
    const airports = Array.from({ length: 300 }, (_, i) => `A${i.toString().padStart(3, '0')}`);
    airports.push('JFK');
    const tickets = walkTickets(rand, airports, 100_000, 'JFK');
    const start = performance.now();
    const route = findItinerary(tickets);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(route[0]).toBe('JFK');
    expect(usesAllTickets(tickets, route)).toBe(true);
  });

  it('a 100,000-ticket round trip between two airports (very deep for recursion)', () => {
    const tickets: Ticket[] = [];
    for (let i = 0; i < 50_000; i++) tickets.push(['JFK', 'LAX'], ['LAX', 'JFK']);
    const route = findItinerary(tickets);
    expect(route).toHaveLength(100_001);
    expect(route[99_999]).toBe('LAX');
    expect(route[100_000]).toBe('JFK');
  });

  it('the smallest first choice is a dead end that must be saved for last', () => {
    // From JFK, 'A' is the smallest destination, but A has no tickets out, so it must be the final stop.
    // The 1,000 loops JFK -> B_i -> JFK all have to come first.
    const tickets: Ticket[] = [['JFK', 'A']];
    for (let i = 0; i < 1000; i++) tickets.push(['JFK', `B${i}`], [`B${i}`, 'JFK']);
    const route = findItinerary(tickets);
    expect(route[route.length - 1]).toBe('A');
    expect(route[1]).toBe('B0');
    expect(usesAllTickets(tickets, route)).toBe(true);
  });

  it('matches brute force on 40 larger random ticket sets (16 tickets)', () => {
    const rand = mulberry32(16);
    for (let t = 0; t < 40; t++) {
      const tickets = walkTickets(rand, ['JFK', 'AAA', 'BBB', 'CCC'], 16, 'JFK');
      expect(findItinerary(tickets)).toEqual(bruteFrom(tickets, 'JFK'));
    }
  });
});

describe('L3 · any start airport (Eulerian path)', () => {
  it('finds the only possible start for a path', () => {
    expect(findEulerPath([['B', 'C'], ['A', 'B']])).toEqual(['A', 'B', 'C']);
  });

  it('starts a circuit at the smallest airport', () => {
    expect(findEulerPath([['C', 'A'], ['A', 'B'], ['B', 'C']])).toEqual(['A', 'B', 'C', 'A']);
  });

  it('returns null when the degrees make it impossible or the tickets are disconnected', () => {
    expect(findEulerPath([['A', 'B'], ['A', 'C']])).toBeNull(); // A has two more out than in
    expect(findEulerPath([['A', 'B'], ['B', 'A'], ['C', 'D'], ['D', 'C']])).toBeNull();
  });

  it('returns [] for no tickets', () => {
    expect(findEulerPath([])).toEqual([]);
  });

  it('matches brute force over every start on 300 random ticket sets', () => {
    const rand = mulberry32(1090);
    const names = ['A', 'B', 'C', 'D', 'E'];
    for (let t = 0; t < 300; t++) {
      let tickets: Ticket[];
      if (rand() < 0.6) {
        const start = names[Math.floor(rand() * names.length)]!;
        tickets = walkTickets(rand, names.slice(0, 2 + Math.floor(rand() * 4)), 1 + Math.floor(rand() * 8), start);
      } else {
        tickets = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => [names[Math.floor(rand() * 4)]!, names[Math.floor(rand() * 4)]!] as Ticket);
      }
      expect(findEulerPath(tickets)).toEqual(bruteAnyStart(tickets));
    }
  });
});
