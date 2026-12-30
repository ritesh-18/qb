export type CellError = '#DIV/0!';
export type CellValue = number | CellError;

export class CycleError extends Error {
  constructor(readonly cell: string) {
    super(`circular reference involving ${cell}`);
    this.name = 'CycleError';
  }
}

// ---------- parsing ----------

type Ast =
  | { type: 'num'; value: number }
  | { type: 'ref'; cell: string }
  | { type: 'neg'; arg: Ast }
  | { type: 'bin'; op: '+' | '-' | '*' | '/'; left: Ast; right: Ast }
  | { type: 'call'; fn: 'SUM' | 'MIN' | 'MAX'; args: Array<Ast | { type: 'range'; cells: string[] }> };

const CELL_RE = /^([A-Z]+)([1-9]\d*)$/;

export function normalizeCell(name: string): string {
  const upper = String(name).trim().toUpperCase();
  if (!CELL_RE.test(upper)) throw new RangeError(`invalid cell name: ${name}`);
  return upper;
}

function colToNum(col: string): number {
  let n = 0;
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function numToCol(n: number): string {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Every cell in the rectangle between two corners, in either order. */
export function expandRange(a: string, b: string): string[] {
  const [, ca, ra] = CELL_RE.exec(normalizeCell(a))!;
  const [, cb, rb] = CELL_RE.exec(normalizeCell(b))!;
  const c1 = colToNum(ca!), c2 = colToNum(cb!);
  const r1 = Number(ra), r2 = Number(rb);
  const out: string[] = [];
  for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) out.push(numToCol(c) + r);
  }
  return out;
}

function tokenize(src: string): string[] {
  const tokens: string[] = [];
  const re = /\s*(\d+(?:\.\d+)?|[A-Za-z]+\d*|[-+*/(),:])/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new SyntaxError(`unexpected character at ${i} in "${src}"`);
    tokens.push(m[1]!.toUpperCase());
    i = re.lastIndex;
  }
  return tokens;
}

function parseFormula(src: string): Ast {
  const tokens = tokenize(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const take = (expected?: string) => {
    const t = tokens[pos++];
    if (t === undefined || (expected !== undefined && t !== expected)) {
      throw new SyntaxError(`expected ${expected ?? 'a token'} but found ${t ?? 'end of formula'}`);
    }
    return t;
  };

  const expr = (): Ast => {
    let left = term();
    while (peek() === '+' || peek() === '-') {
      const op = take() as '+' | '-';
      left = { type: 'bin', op, left, right: term() };
    }
    return left;
  };
  const term = (): Ast => {
    let left = factor();
    while (peek() === '*' || peek() === '/') {
      const op = take() as '*' | '/';
      left = { type: 'bin', op, left, right: factor() };
    }
    return left;
  };
  const factor = (): Ast => {
    const t = take();
    if (t === '-') return { type: 'neg', arg: factor() };
    if (t === '(') {
      const inner = expr();
      take(')');
      return inner;
    }
    if (/^\d/.test(t)) return { type: 'num', value: Number(t) };
    if (CELL_RE.test(t)) return { type: 'ref', cell: t };
    if (t === 'SUM' || t === 'MIN' || t === 'MAX') {
      take('(');
      const args: Array<Ast | { type: 'range'; cells: string[] }> = [];
      if (peek() !== ')') {
        do {
          const a = peek();
          if (a && CELL_RE.test(a) && tokens[pos + 1] === ':') {
            pos += 2;
            const b = take();
            if (!CELL_RE.test(b)) throw new SyntaxError(`bad range end ${b}`);
            args.push({ type: 'range', cells: expandRange(a, b) });
          } else {
            args.push(expr());
          }
        } while (peek() === ',' && take(','));
      }
      take(')');
      return { type: 'call', fn: t, args };
    }
    throw new SyntaxError(`unexpected token ${t}`);
  };

  const ast = expr();
  if (pos !== tokens.length) throw new SyntaxError(`unexpected token ${tokens[pos]}`);
  return ast;
}

function collectRefs(ast: Ast, out = new Set<string>()): Set<string> {
  switch (ast.type) {
    case 'ref':
      out.add(ast.cell);
      break;
    case 'neg':
      collectRefs(ast.arg, out);
      break;
    case 'bin':
      collectRefs(ast.left, out);
      collectRefs(ast.right, out);
      break;
    case 'call':
      for (const a of ast.args) {
        if (a.type === 'range') a.cells.forEach((c) => out.add(c));
        else collectRefs(a, out);
      }
      break;
  }
  return out;
}

// ---------- the sheet ----------

interface Cell {
  raw: number | string;
  ast: Ast | null; // null for plain numbers
  value: CellValue;
  deps: Set<string>; // cells this one reads
}

export class Spreadsheet {
  private cells = new Map<string, Cell>();
  private dependents = new Map<string, Set<string>>(); // cell -> cells that read it
  private evals = 0;

  set(name: string, input: number | string): void {
    const cell = normalizeCell(name);
    let ast: Ast | null = null;
    let raw: number | string = input;

    if (typeof input === 'number') {
      if (!Number.isFinite(input)) throw new SyntaxError('value must be a finite number');
    } else if (input.trim() === '') {
      this.clear(cell);
      return;
    } else if (input.trim().startsWith('=')) {
      ast = parseFormula(input.trim().slice(1)); // throws SyntaxError before anything changes
    } else if (Number.isFinite(Number(input))) {
      raw = Number(input);
    } else {
      throw new SyntaxError(`not a number or formula: ${input}`);
    }

    const deps = ast ? collectRefs(ast) : new Set<string>();
    if (this.wouldCycle(cell, deps)) throw new CycleError(cell);

    this.unlinkDeps(cell);
    const entry: Cell = { raw, ast, value: 0, deps };
    this.cells.set(cell, entry);
    for (const d of deps) {
      if (!this.dependents.has(d)) this.dependents.set(d, new Set());
      this.dependents.get(d)!.add(cell);
    }
    entry.value = ast ? this.evaluate(entry) : (raw as number);
    this.recalcDependents(cell);
  }

  get(name: string): CellValue {
    return this.cells.get(normalizeCell(name))?.value ?? 0;
  }

  getRaw(name: string): number | string | undefined {
    return this.cells.get(normalizeCell(name))?.raw;
  }

  /** How many formula evaluations have happened so far (L3). */
  get evaluationCount(): number {
    return this.evals;
  }

  // ---------- internals ----------

  private clear(cell: string): void {
    if (!this.cells.has(cell)) return;
    this.unlinkDeps(cell);
    this.cells.delete(cell);
    this.recalcDependents(cell);
  }

  private unlinkDeps(cell: string): void {
    const old = this.cells.get(cell);
    if (!old) return;
    for (const d of old.deps) this.dependents.get(d)?.delete(cell);
  }

  /** Would `cell` depend on itself if it read `deps`? DFS through the existing precedents. */
  private wouldCycle(cell: string, deps: Set<string>): boolean {
    const seen = new Set<string>();
    const stack = [...deps];
    while (stack.length) {
      const c = stack.pop()!;
      if (c === cell) return true;
      if (seen.has(c)) continue;
      seen.add(c);
      const entry = this.cells.get(c);
      if (entry) stack.push(...entry.deps);
    }
    return false;
  }

  /**
   * Recompute only the cells downstream of `start`, each exactly once, in topological order
   * (Kahn's algorithm on the affected subgraph). A diamond A→B, A→C, B+C→D evaluates D once.
   */
  private recalcDependents(start: string): void {
    const affected = new Set<string>();
    const stack = [...(this.dependents.get(start) ?? [])];
    while (stack.length) {
      const c = stack.pop()!;
      if (affected.has(c)) continue;
      affected.add(c);
      stack.push(...(this.dependents.get(c) ?? []));
    }

    const indegree = new Map<string, number>();
    for (const c of affected) {
      let n = 0;
      for (const d of this.cells.get(c)!.deps) if (affected.has(d)) n++;
      indegree.set(c, n);
    }
    const ready = [...affected].filter((c) => indegree.get(c) === 0);
    while (ready.length) {
      const c = ready.pop()!;
      const entry = this.cells.get(c)!;
      entry.value = this.evaluate(entry);
      for (const dep of this.dependents.get(c) ?? []) {
        if (!affected.has(dep)) continue;
        const left = indegree.get(dep)! - 1;
        indegree.set(dep, left);
        if (left === 0) ready.push(dep);
      }
    }
  }

  private evaluate(entry: Cell): CellValue {
    this.evals++;
    return this.evalAst(entry.ast!);
  }

  private evalAst(ast: Ast): CellValue {
    switch (ast.type) {
      case 'num':
        return ast.value;
      case 'ref':
        return this.cells.get(ast.cell)?.value ?? 0;
      case 'neg': {
        const v = this.evalAst(ast.arg);
        return typeof v === 'number' ? -v : v;
      }
      case 'bin': {
        const l = this.evalAst(ast.left);
        const r = this.evalAst(ast.right);
        if (typeof l !== 'number') return l; // errors propagate
        if (typeof r !== 'number') return r;
        if (ast.op === '+') return l + r;
        if (ast.op === '-') return l - r;
        if (ast.op === '*') return l * r;
        return r === 0 ? '#DIV/0!' : l / r;
      }
      case 'call': {
        const values: number[] = [];
        for (const a of ast.args) {
          const vs = a.type === 'range' ? a.cells.map((c) => this.cells.get(c)?.value ?? 0) : [this.evalAst(a)];
          for (const v of vs) {
            if (typeof v !== 'number') return v;
            values.push(v);
          }
        }
        if (ast.fn === 'SUM') return values.reduce((s, v) => s + v, 0);
        if (values.length === 0) return 0;
        return ast.fn === 'MIN' ? Math.min(...values) : Math.max(...values);
      }
    }
  }
}
