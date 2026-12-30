# 098 · Autograd Mini

**Topic:** automatic differentiation · **Why it matters:** PyTorch's `loss.backward()` is what makes training possible. Building a scalar version (in the spirit of Andrej Karpathy's *micrograd*) shows how a graph of operations turns into gradients, and the gradient check is how you prove it's right.

Write your code in `src/index.ts`.

```bash
npm test -- 098
npm run test:solution -- 098
```

---

## L1 · Scalar `Value` with `+`, `*` and `backward`

```ts
const a = new Value(2), b = new Value(-3), c = new Value(10);
const d = a.mul(b).add(c);   // d.data === 4
d.backward();
a.grad; // -3   (∂d/∂a = b)
b.grad; // 2
c.grad; // 1
```

- `new Value(data, prev = [], op = '')`. Fields: `data`, `grad` (starts at 0), `op` (`''` for a leaf, `'+'`, `'*'`, ...) and `prev` (the input `Value`s, in argument order).
- `add(other)` and `mul(other)` accept a `Value` or a plain number (wrap numbers in a new `Value`). They return a new `Value` that remembers its inputs and how to pass gradients back to them.
- `backward()` sets this node's `grad` to 1 and propagates gradients to every node it depends on.
- **Gradients accumulate with `+=`.** A value used twice (`a.mul(a)`) receives both contributions: `d(a²)/da = 2a`.

## L2 · More ops and topological order

- Add `neg()`, `sub(other)`, `pow(n)` (with `n` a plain number), `div(other)`, `exp()`, `tanh()` and `relu()`. Build `sub` and `div` from the others if you like (`a − b = a + (−b)`, `a / b = a · b⁻¹`).
- `relu`'s gradient at exactly 0 is **0**.
- `topo(): Value[]`: every node reachable from this one, **each exactly once**, with every node's inputs listed before it. The last element is this node.
- `backward()` must use that order (in reverse), so a node shared by several later nodes passes its gradient on only after **all** its uses have contributed. Test: `y = x²; z = (y + y)·y` must give `dz/dx = 8x³`.
- `backward()` does **not** reset gradients; calling it twice adds them up, like PyTorch. `zeroGrad()` sets `grad = 0` on every node in the graph.
- It must work on a chain 20,000 operations deep without a stack overflow (so `topo` shouldn't use recursion).

## L3 · Numerical gradient check

- `numericalGradient(f, xs, eps = 1e-5)`: for each input `i`, the **central difference** `(f(x + eps·eᵢ) − f(x − eps·eᵢ)) / (2·eps)`. `eps <= 0` → `RangeError`.
- `relativeError(a, b)`: `|a − b| / (|a| + |b|)`, and `0` when both are 0.
- `gradCheck(build, xs, { eps = 1e-5, tol = 1e-6 })`:
  - `build` takes an array of `Value`s and returns the output `Value`.
  - **Analytic:** make leaf `Value`s from `xs`, call `build`, call `backward()`, read each leaf's `grad`.
  - **Numeric:** `numericalGradient` of `xs ↦ build(xs as new Values).data`.
  - Return `{ ok, maxRelError, analytic, numeric }`, where `maxRelError` is the largest `relativeError` over the inputs and `ok` is `maxRelError <= tol`.
  - Empty `xs` → `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
