// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Params = Record<string, string>;
export type Query = Record<string, string | string[]>;

export type MatchResult<H> =
  | { status: 200; handler: H; params: Params; query: Query }
  | { status: 404 }
  | { status: 405; allowed: string[] }; // L2

// L3
export function parseQuery(qs: string): Query {
  throw new Error('TODO');
}

export class Router<H = unknown> {
  add(method: string, path: string, handler: H): void {
    throw new Error('TODO');
  }

  match(method: string, url: string): MatchResult<H> {
    throw new Error('TODO');
  }
}
