// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** [from, to] — one plane ticket. */
export type Ticket = [string, string];

/** L1 + L2: the smallest itinerary from "JFK" that uses every ticket exactly once. */
export function findItinerary(tickets: Ticket[]): string[] {
  throw new Error('TODO');
}

// L3: start anywhere; return the smallest itinerary using every ticket once, or null if impossible.
export function findEulerPath(tickets: Ticket[]): string[] | null {
  throw new Error('TODO');
}
