# 098 · Autograd Mini: Solution and analysis

## Why interviewers ask this

- **It's the engine under every training run.** PyTorch, JAX and TensorFlow all build a graph of operations during the forward pass and walk it backwards to get gradients. Knowing this explains real bugs: "my gradients are `None`" (the graph was cut), "my loss doubles every step" (forgot `zero_grad`), "memory keeps growing" (you're keeping graphs alive).
- **It's a neat data-structures question.** A DAG, a topological sort, closures that capture local derivatives, and accumulation for shared nodes.
- **The gradient check is a professional habit.** Whenever you write a custom layer or loss, compare analytic gradients with finite differences. It catches sign errors and missing terms quickly.

**What's expected from a 2-year AI engineer:** a working `Value` with correct local derivatives and accumulation (L1), the topological-order backward pass and the common activations (L2), and a gradient checker you could use to debug real code (L3). Karpathy's micrograd is a well-known reference; interviewers like it because it's small enough to write in an hour.

## The key idea

Every operation records its inputs and **one local rule**: "if you tell me ∂L/∂out, I'll add my share to each input's grad". The chain rule does the rest.

```
a=2 ──┐
      (*) ── ab=-6 ──┐
b=-3 ─┘              (+) ── d=4        backward: d.grad = 1
c=10 ────────────────┘                 (+): ab.grad += 1, c.grad += 1
                                       (*): a.grad += b·1 = -3, b.grad += a·1 = 2
```

**Why topological order matters.** A node's local rule can only run once its own `grad` is complete, that is, after every node that uses it has contributed. Sorting the graph so inputs come before outputs, then walking it in reverse, guarantees that.

```
x ── (x²)=y ──┬── (y+y)=s ──┐
              └─────────────(*) = z
```

`y` feeds both `s` and `z`. If you push `y`'s gradient to `x` as soon as `z` gives `y` its first share, you push an incomplete number, then push again later. Reverse topological order processes `z`, then `s`, then `y`, then `x`, so `y` is handled once with the full total.

**Why `+=`.** `a.mul(a)` has `a` as both inputs, so the multiply's rule runs `a.grad += a·out.grad` twice, giving `2a`. With `=`, the second write overwrites the first and you get `a`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `add`, `mul`, `backward` | Each result stores a closure for its local derivative; gradients accumulate with `+=`. |
| L2 | More ops, `topo`, `zeroGrad` | Build `sub`/`div` from primitives; iterative DFS for topo; never reset grads inside `backward`. |
| L3 | Gradient check | Central differences; relative error; report both vectors so failures are debuggable. |

**Why compose `sub` and `div` from other ops?** Fewer hand-written derivatives means fewer places for bugs. `a / b = a · b⁻¹`, and `pow` already knows its derivative `n·xⁿ⁻¹`.

**Why central differences?** The one-sided difference `(f(x+h) − f(x)) / h` has error proportional to `h`. The central difference has error proportional to `h²`, so with `h = 1e-5` the error is around `1e-10`, far below the tolerance.

**Why relative error?** Gradients can be `1e-8` or `1e6`. An absolute tolerance is either too strict for big numbers or meaningless for small ones. `|a − b| / (|a| + |b|)` puts every comparison on the same scale.

**Kinks fail honestly.** At `x = 0`, `relu`'s numerical gradient is `(0.00001 − 0) / 0.00002 = 0.5` while the chosen analytic gradient is 0. That's not a bug in the autograd; it's a point where the derivative doesn't exist. Real gradient checks avoid evaluating exactly at kinks.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). One operation:

```ts
mul(other: Operand): Value {
  const o = lift(other);
  const out = new Value(this.data * o.data, [this, o], '*');
  out.backwardStep = () => {
    this.grad += o.data * out.grad;
    o.grad += this.data * out.grad;
  };
  return out;
}
```

Backward and an iterative topological sort:

```ts
backward(): void {
  const order = this.topo();
  this.grad = 1;
  for (let i = order.length - 1; i >= 0; i--) order[i]!.backwardStep();
}

topo(): Value[] {
  const order: Value[] = [], seen = new Set<Value>();
  const stack: Array<[Value, boolean]> = [[this, false]];
  while (stack.length) {
    const [v, expanded] = stack.pop()!;
    if (expanded) { order.push(v); continue; }      // all inputs done → emit
    if (seen.has(v)) continue;
    seen.add(v);
    stack.push([v, true]);
    for (let i = v.prev.length - 1; i >= 0; i--) if (!seen.has(v.prev[i]!)) stack.push([v.prev[i]!, false]);
  }
  return order;
}
```

The checker:

```ts
const leaves = xs.map((x) => new Value(x));
build(leaves).backward();
const analytic = leaves.map((v) => v.grad);
const numeric = numericalGradient((p) => build(p.map((x) => new Value(x))).data, xs, eps);
const maxRelError = Math.max(...analytic.map((a, i) => relativeError(a, numeric[i]!)));
```

## Complexity

Let `N` be the number of nodes and `E` the number of edges (at most 2 per node here).

- **Forward:** O(1) per operation, plus one closure and one node of memory each.
- **topo and backward:** O(N + E). Backward costs about the same as the forward pass, which is the whole point of reverse-mode differentiation: one pass gives the gradient for **all** inputs.
- **numericalGradient:** O(k × forward cost) for `k` inputs (two forward passes each). That's why finite differences are a checking tool, not a training method: a model with a billion parameters would need two billion forward passes per step.
- **Memory:** O(N) for the graph, which stays alive as long as the output does.

## Common mistakes

1. **`=` instead of `+=`** in local rules, which breaks any value used more than once.
2. **Recursive backward without a topological sort,** which pushes partial gradients through shared nodes and double counts.
3. **Recursive topo on deep graphs,** which overflows the JavaScript call stack (around 10,000 frames).
4. **Resetting grads inside `backward`.** It hides bugs and breaks gradient accumulation over several losses, a pattern real training uses (accumulating over micro-batches).
5. **Using `.data` inside a model.** It creates a constant, silently cutting the gradient path. The L3 test shows the checker catching exactly this. It's the same bug as calling `.item()` or `.detach()` in PyTorch by accident.
6. **Wrong tanh derivative:** using `1 − x²` with the input `x` instead of the output `t`.
7. **Absolute tolerance in the gradient check,** which fails on large gradients and passes nonsense on tiny ones.
8. **Checking at a kink** (relu at 0) and concluding the code is broken.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| forward values, numbers accepted | Operations compute the right data and wrap constants. |
| `d = a*b + c` gradients | The basic chain rule. |
| value used twice | Accumulation with `+=`. |
| graph recorded (`op`, `prev`) | The structure backward relies on. |
| derived ops `x³ − x/4 − eˣ` | `pow`, `div`, `sub`, `neg`, `exp` and composition are correct. |
| tanh and relu incl. 0 | Activation derivatives and the kink convention. |
| diamond `z = (y+y)·y` | Topological order, the test a naive recursion fails. |
| topo properties | Each node once, inputs first, root last. |
| accumulate across calls, `zeroGrad` | PyTorch-like semantics. |
| 20,000-deep chain | No recursion limits. |
| central differences, `eps` validation | The numerical side is right. |
| relative error properties | Symmetric, safe at 0. |
| check passes with every op | The whole system agrees with finite differences. |
| `.data` breaks the graph → check fails | The checker catches real bugs, with the exact error. |
| relu kink flagged | Understanding the limits of the check. |
| custom tolerance, empty input | Options and validation. |

## How to test

```bash
cd practice/ai
npm test -- 098
npx vitest 098                  # watch mode
npx vitest run 098 -t "L2"      # one level
npm run test:solution -- 098
```

## Follow-up questions to expect

- **"Why reverse mode and not forward mode?"** Forward mode gives the derivative of every output with respect to **one** input per pass. Reverse mode gives the derivative of **one** output (the loss) with respect to every input per pass. Training has one loss and millions of parameters, so reverse mode wins.
- **"How do real frameworks differ from this?"** They work on tensors, not scalars, so one node is a whole matrix multiply with a hand-written vectorised backward. They also free intermediate values after use, support checkpointing (recompute instead of store to save memory), and run the backward pass on the GPU.
- **"What is `torch.no_grad()` for?"** At inference you don't need gradients, so don't build the graph. That saves memory and time. Our equivalent would be computing with plain numbers.
- **"How do you handle a non-differentiable step like sampling or `argmax`?"** Use a substitute: the straight-through estimator, Gumbel-softmax, or a policy-gradient method (as in RLHF) that doesn't need the gradient through the sample.
- **"Your gradient check fails with a relative error of 1e-4. Is that a bug?"** Possibly not. Look at the size of the numbers, use float64, try a different `eps`, and check you're not at a kink. Errors around `1e-2` or worse, or a sign flip, are bugs.
- **"Why does memory grow if I keep a list of losses?"** Each stored loss keeps its whole graph alive. Store `loss.data` (in PyTorch, `loss.item()`) instead.
