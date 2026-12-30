export type Params = Record<string, string>;
export type Query = Record<string, string | string[]>;

export type MatchResult<H> =
  | { status: 200; handler: H; params: Params; query: Query }
  | { status: 404 }
  | { status: 405; allowed: string[] };

interface Route<H> {
  handler: H;
  paramNames: string[]; // in path order; a trailing wildcard is named '*'
}

class Node<H> {
  readonly statics = new Map<string, Node<H>>();
  param?: Node<H>; // one shared child for every ":name" at this position
  wildcard?: Map<string, Route<H>>; // routes ending in "*" here, by method
  readonly routes = new Map<string, Route<H>>(); // routes ending exactly here, by method
}

interface Candidate<H> {
  routes: Map<string, Route<H>>;
  values: string[];
}

function splitPath(path: string): string[] {
  return path.split('/').filter((s) => s.length > 0); // ignores trailing and double slashes
}

function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s; // malformed escape: keep the raw text
  }
}

export function parseQuery(qs: string): Query {
  const out: Query = {};
  for (const part of qs.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = decode((eq < 0 ? part : part.slice(0, eq)).replace(/\+/g, ' '));
    const value = eq < 0 ? '' : decode(part.slice(eq + 1).replace(/\+/g, ' '));
    const prev = out[key];
    if (prev === undefined) out[key] = value;
    else if (Array.isArray(prev)) prev.push(value);
    else out[key] = [prev, value];
  }
  return out;
}

export class Router<H = unknown> {
  private readonly root = new Node<H>();

  add(method: string, path: string, handler: H): void {
    if (!path.startsWith('/')) throw new Error(`path must start with "/": ${path}`);
    const m = method.toUpperCase();
    const segs = splitPath(path);
    const paramNames: string[] = [];
    let node = this.root;

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i]!;
      if (seg === '*') {
        if (i !== segs.length - 1) throw new Error(`wildcard must be the last segment: ${path}`);
        paramNames.push('*');
        node.wildcard ??= new Map();
        return this.register(node.wildcard, m, path, { handler, paramNames });
      }
      if (seg.startsWith(':')) {
        const name = seg.slice(1);
        if (!/^\w+$/.test(name)) throw new Error(`invalid parameter name in ${path}`);
        if (paramNames.includes(name)) throw new Error(`duplicate parameter name "${name}" in ${path}`);
        paramNames.push(name);
        node = node.param ??= new Node();
      } else {
        let next = node.statics.get(seg);
        if (!next) node.statics.set(seg, (next = new Node()));
        node = next;
      }
    }
    this.register(node.routes, m, path, { handler, paramNames });
  }

  match(method: string, url: string): MatchResult<H> {
    const m = method.toUpperCase();
    const noHash = url.split('#')[0]!;
    const q = noHash.indexOf('?');
    const path = q < 0 ? noHash : noHash.slice(0, q);
    const query = q < 0 ? {} : parseQuery(noHash.slice(q + 1));

    const allowed = new Set<string>();
    for (const c of this.walk(this.root, splitPath(path), 0, [])) {
      const route = c.routes.get(m);
      if (route) {
        const params: Params = {};
        route.paramNames.forEach((name, i) => (params[name] = c.values[i]!));
        return { status: 200, handler: route.handler, params, query };
      }
      for (const k of c.routes.keys()) allowed.add(k);
    }
    return allowed.size ? { status: 405, allowed: [...allowed].sort() } : { status: 404 };
  }

  private register(table: Map<string, Route<H>>, method: string, path: string, route: Route<H>): void {
    if (table.has(method)) throw new Error(`duplicate route: ${method} ${path}`);
    table.set(method, route);
  }

  /**
   * Yields every route table that matches, best first: static, then param, then wildcard.
   * Backtracks, so "/users/me/posts" can fall back to "/users/:id/posts".
   */
  private *walk(node: Node<H>, segs: string[], i: number, values: string[]): Generator<Candidate<H>> {
    if (i === segs.length) {
      if (node.routes.size) yield { routes: node.routes, values: [...values] };
      return;
    }
    const seg = segs[i]!;
    const child = node.statics.get(seg);
    if (child) yield* this.walk(child, segs, i + 1, values);
    if (node.param) {
      values.push(decode(seg));
      yield* this.walk(node.param, segs, i + 1, values);
      values.pop();
    }
    if (node.wildcard) {
      yield { routes: node.wildcard, values: [...values, segs.slice(i).map(decode).join('/')] };
    }
  }
}
