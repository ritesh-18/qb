# 084 · Spreadsheet with formulas: Solution and analysis

## Why interviewers ask this

- **It combines three skills in one problem:** a small parser, a graph, and careful state updates. Each on its own is a medium question. Together they show whether you can structure a larger piece of code.
- **The graph part is everywhere in real systems.** Build tools (Bazel, Turborepo, `make`) rebuild only what changed. Reactive UI libraries (signals in Solid, Angular and Preact, MobX, Excel itself) recompute only affected values. Data pipelines (dbt, Airflow) run models in dependency order.
- **The "do it once, in order" requirement is where most candidates slip.** Naive recursion ("when A1 changes, recompute everything that reads A1, recursively") recomputes shared descendants many times. The interviewer is waiting for "topological sort of the affected cells".

**At SDE-2 level, they expect you to:** get L1 working with a recursive-descent parser (or a clear shortcut you explain), build the dependents graph in L2, and explain cycle detection and topological recompute in L3 with correct code or very clear pseudocode.

## The key idea

Keep **two edge directions**:

```
 deps (precedents):  D1 → {B1, C1}         "what do I read?"  used to detect cycles
 dependents:         A1 → {B1, C1}         "who reads me?"    used to push changes

        A1
       /  \
     B1    C1          set(A1) → affected = {B1, C1, D1}
       \  /                      topological order: B1, C1, D1 (or C1, B1, D1)
        D1                       D1 is evaluated once, after both inputs are fresh
```

When a cell changes:

1. Collect every cell downstream of it (DFS over `dependents`).
2. Topologically sort only those cells (Kahn's algorithm: count how many of each cell's inputs are inside the affected set, start with those at zero).
3. Evaluate in that order. Each cell runs once, and every input it reads is already up to date.

Before accepting a new formula, check for a cycle: starting from the formula's references, walk the **precedents**. If you reach the cell being set, it would depend on itself.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | numbers, `=A1+B1*4`, errors | Tokenizer plus recursive-descent parser into an AST. Evaluate the AST. Errors are values (`'#DIV/0!'`), not exceptions. |
| L2 | ranges, SUM/MIN/MAX, ripple | Store `deps` per cell and a reverse `dependents` map. Ranges expand into individual cells at parse time. |
| L3 | cycles, incremental recompute | DFS cycle check **before** mutating anything. Kahn's algorithm on the affected subgraph. An evaluation counter makes the behaviour testable. |

### Why parse to an AST?

Using `eval()` or `new Function()` on the formula is a security hole (formulas come from users) and gives you no list of references. An AST gives you both evaluation and `collectRefs()` for free. The grammar is three rules:

```
expr   := term (('+' | '-') term)*
term   := factor (('*' | '/') factor)*
factor := number | cell | '-' factor | '(' expr ')' | FUNC '(' args ')'
```

Each rule is one function. Precedence comes from the nesting: `*` binds tighter because `term` sits inside `expr`.

### Why are errors values?

In Excel, `=1/0` doesn't crash the sheet. It shows `#DIV/0!`, and anything using it shows the same. Modelling errors as values keeps evaluation total (always returns something) and lets errors flow through the graph like numbers.

### Eager vs lazy recompute

This solution is **eager**: it recomputes on `set`, so `get` is O(1). A lazy design marks cells dirty on `set` and evaluates on `get`. Lazy is better when many writes happen between reads (bulk paste). Eager is better for a live UI where everything visible must update anyway. Signals libraries mix the two: they mark dirty eagerly and compute lazily.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
set(name: string, input: number | string): void {
  const cell = normalizeCell(name);
  const ast = /* parse '=...' or null for numbers; SyntaxError leaves state untouched */;
  const deps = ast ? collectRefs(ast) : new Set<string>();
  if (this.wouldCycle(cell, deps)) throw new CycleError(cell);   // check before mutating
  this.unlinkDeps(cell);                                          // old formula's edges go
  this.cells.set(cell, { raw, ast, value: 0, deps });
  for (const d of deps) this.dependents.get(d)?.add(cell) /* or create the set */;
  entry.value = ast ? this.evaluate(entry) : raw;
  this.recalcDependents(cell);
}

private recalcDependents(start: string): void {
  const affected = /* DFS over dependents from start */;
  const indegree = new Map<string, number>();
  for (const c of affected) indegree.set(c, [...this.cells.get(c)!.deps].filter((d) => affected.has(d)).length);
  const ready = [...affected].filter((c) => indegree.get(c) === 0);
  while (ready.length) {
    const c = ready.pop()!;
    this.cells.get(c)!.value = this.evaluate(this.cells.get(c)!);
    for (const dep of this.dependents.get(c) ?? []) {
      if (affected.has(dep) && indegree.set(dep, indegree.get(dep)! - 1).get(dep) === 0) ready.push(dep);
    }
  }
}
```

## Complexity

Let `k` be the number of cells downstream of the changed cell, `e` the number of edges among them, and `r` the number of references in the new formula.

| Operation | Time | Notes |
| --- | --- | --- |
| `get`, `getRaw` | O(1) | Values are cached. |
| `set` (number) | O(k + e) | Collect, sort and evaluate only affected cells. |
| `set` (formula) | O(formula length + P + k + e) | `P` = cells reachable through precedents, for the cycle check. |
| Range `A1:Z1000` | O(range size) | Expanded at parse time. See follow-ups for a better approach. |
| Space | O(cells + edges) | Two adjacency maps. |

## Common mistakes

1. **Recomputing recursively without ordering.** In the diamond, D1 gets evaluated twice, and possibly once with a stale input. Topological order fixes both.
2. **Mutating before checking for a cycle.** If you update the graph and then discover the cycle, you need a rollback. Check first.
3. **Not removing old dependencies when a formula is replaced.** The cell keeps updating from cells it no longer reads.
4. **Only recording dependencies on cells that exist.** `=SUM(A1:A3)` must update when the empty `A3` is set later.
5. **Using `eval`.** It's unsafe and doesn't tell you the references.
6. **Getting precedence wrong** by parsing left to right with one loop. `2+3*4` must be 14.
7. **Throwing on division by zero.** That makes one bad cell break every `set` that touches it.
8. **Infinite recursion on cycles** because cycle detection was skipped "for now". Self-reference is the first thing an interviewer types.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| numbers and empty cells | Basics and the 0 default. |
| precedence, parentheses, unary minus | The parser handles the grammar correctly. |
| formulas update, case-insensitive | Dependencies work at L1, and names are normalised. |
| normalizeCell | Name validation (`A0` and `1A` are invalid). |
| bad formulas | `SyntaxError`, and the old value survives. |
| `#DIV/0!` propagates | Errors are values that flow downstream. |
| expandRange | Rectangle in either corner order, multi-letter columns. |
| SUM/MIN/MAX | Ranges, single cells, expressions and empty calls. |
| chains ripple | Transitive dependents update. |
| range over empty cells | Mistake 4. |
| replacing and clearing | Mistake 3 and clearing semantics. |
| self reference, long cycle, cycle in range | All three ways to make a cycle, and the sheet is unchanged after. |
| diamond costs exactly 3 evaluations | Mistake 1: incremental, once each, unrelated cells untouched. |
| setting a formula | The cell itself plus its dependents. |
| 2,000-cell chain | Recompute isn't exponential or quadratic per step. |

## How to test

```bash
cd practice/sde
npm test -- 084
npx vitest 084                  # watch mode
npx vitest run 084 -t "L2"      # one level
npm run test:solution -- 084
```

## Follow-up questions to expect

- **"A range like `A:A` or `A1:Z100000` is huge."** Don't expand it into edges. Store range dependencies separately (for example, in an interval tree per column), and when a cell changes, look up which ranges contain it. Google Sheets and Excel both treat ranges specially for this reason.
- **"Make recompute lazy."** On `set`, walk dependents and mark them dirty (cheap). On `get`, if a cell is dirty, evaluate its inputs first (recursively), then itself, then clear the flag. Bulk updates then cost one pass, and cells nobody reads are never computed.
- **"Multiple users edit the same sheet."** Send cell-level operations to a server that orders them (or use a CRDT per cell). Recalculation can run on the server and push changed values, or on each client deterministically from the same ordered operations.
- **"What if a formula calls something slow (a web lookup, an LLM)?"** Make those cells async: show a loading value, compute in the background, and recompute dependents when the promise resolves. Cancel outdated requests when inputs change again.
- **"How would you show the cycle to the user?"** During the DFS, keep a parent pointer per visited cell. When you reach the target cell, walk the parents back to print the cycle path (`A1 → B1 → C1 → A1`).
- **"Persist and load a large sheet."** Store only raw inputs. On load, parse everything, build the graph, and evaluate all formula cells once in a full topological order.
