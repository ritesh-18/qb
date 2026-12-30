# 084 · Spreadsheet with formulas

**Topic:** LLD, parsing, dependency graphs · **Asked at:** Microsoft, Google, Atlassian, Rippling, Zoho

Build the engine behind a spreadsheet: cells hold numbers or formulas, formulas can reference other cells, and changing one cell updates everything that depends on it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 084                # your code
npm run test:solution -- 084   # the reference solution
```

---

## L1 · Values and simple formulas

```ts
const s = new Spreadsheet();
s.set('A1', 2);
s.set('B1', '3');            // numeric strings are numbers
s.set('C1', '=A1+B1*4');     // 14
s.set('A1', 10);
s.get('C1');                 // 22: formulas see the new value
s.getRaw('C1');              // '=A1+B1*4'
```

- Cell names are a column (`A`–`Z`, `AA`, `AB`, …) and a row starting at 1. They are case-insensitive. Export `normalizeCell(name)`, which returns the upper-case name or throws `RangeError` for names like `A0`, `1A` or `A`. `set` and `get` validate names the same way.
- `set(cell, input)`: `input` is a finite number, a numeric string, a formula string starting with `=`, or `''` (which clears the cell). Anything else throws `SyntaxError`.
- Formulas support numbers (including decimals), cell references, `+ - * /`, parentheses and unary minus, with normal precedence. A malformed formula or an unknown function throws `SyntaxError`, and the cell keeps its old content.
- `get(cell)` returns the current value. An empty cell is `0`.
- `getRaw(cell)` returns exactly what was stored (the number, or the formula string), or `undefined` for an empty cell.
- Division by zero gives the value `'#DIV/0!'`. Any formula that uses an error value also evaluates to that error.

## L2 · Dependency graph and ranges

- Export `expandRange(a, b)`: every cell in the rectangle between two corners (corners in either order), listed **column by column**, top to bottom: `expandRange('A1', 'B2')` is `['A1', 'A2', 'B1', 'B2']`.
- Formulas support `SUM(...)`, `MIN(...)` and `MAX(...)`. Arguments are separated by commas, and each is a range like `A1:B3` or any expression. `SUM()` is 0, and `MIN()`/`MAX()` with no values are 0. Empty cells count as 0.
- Changes ripple through chains of any length: when a cell changes, every formula that depends on it (directly or indirectly) has the new value when you next call `get`.
- Replacing a formula removes its old dependencies. Clearing a cell (`''`) makes its dependents see 0.
- A range depends on all cells in it, even ones that are empty when the formula is written.

## L3 · Cycles and incremental recompute

- A formula that would make a cell depend on itself (directly, through a chain, or through a range) throws `CycleError` (exported), and the sheet stays exactly as it was.
- Recalculate **incrementally**: when a cell is set, evaluate that cell (if it's a formula), then evaluate each cell downstream of it **exactly once**, in dependency order. Don't touch unrelated cells.
- `evaluationCount` returns how many formula evaluations have happened in total. The tests use it to check the rule above, for example: in a diamond `B1 = A1*2`, `C1 = A1+1`, `D1 = B1+C1`, setting `A1` costs exactly 3 evaluations.
- A chain of 2,000 formulas must recompute quickly.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
