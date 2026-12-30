import { describe, it, expect } from 'vitest';
import { Value, gradCheck, numericalGradient, relativeError } from '../src/index';

describe('L1 · scalar Value with + and * and backward', () => {
  it('computes values in the forward pass and accepts plain numbers', () => {
    const a = new Value(2), b = new Value(-3);
    expect(a.add(b).data).toBe(-1);
    expect(a.mul(b).data).toBe(-6);
    expect(a.mul(4).add(1).data).toBe(9);
    expect(a.grad).toBe(0);
  });

  it('backward fills gradients: d = a*b + c', () => {
    const a = new Value(2), b = new Value(-3), c = new Value(10);
    const d = a.mul(b).add(c);
    d.backward();
    expect(d.grad).toBe(1);
    expect(a.grad).toBe(-3); // ∂d/∂a = b
    expect(b.grad).toBe(2); // ∂d/∂b = a
    expect(c.grad).toBe(1);
  });

  it('a value used twice accumulates both contributions', () => {
    const a = new Value(3);
    a.mul(a).backward(); // d(a²)/da = 2a
    expect(a.grad).toBe(6);
    const b = new Value(5);
    b.add(b).backward();
    expect(b.grad).toBe(2);
  });

  it('records the graph: children and op', () => {
    const a = new Value(1), b = new Value(2);
    const c = a.mul(b);
    expect(c.op).toBe('*');
    expect(c.prev).toEqual([a, b]);
    expect(a.op).toBe('');
    expect(a.prev).toEqual([]);
  });
});

describe('L2 · tanh, relu, more ops and topological order', () => {
  it('derived ops: neg, sub, pow, div, exp', () => {
    const x = new Value(2);
    const y = x.pow(3).sub(x.div(4)).add(x.exp().neg()); // x³ - x/4 - eˣ
    y.backward();
    expect(y.data).toBeCloseTo(8 - 0.5 - Math.exp(2), 12);
    expect(x.grad).toBeCloseTo(3 * 4 - 0.25 - Math.exp(2), 12);
  });

  it('tanh and relu forward and backward', () => {
    const x = new Value(0.5);
    x.tanh().backward();
    expect(x.grad).toBeCloseTo(1 - Math.tanh(0.5) ** 2, 12);
    const p = new Value(3), n = new Value(-2), z = new Value(0);
    p.relu().backward();
    n.relu().backward();
    z.relu().backward();
    expect([p.grad, n.grad, z.grad]).toEqual([1, 0, 0]);
    expect(n.relu().data).toBe(0);
  });

  it('a shared intermediate node (diamond) is processed once, after all its uses', () => {
    const x = new Value(3);
    const y = x.mul(x); // y = x²
    const z = y.add(y).mul(y); // z = 2y·y = 2x⁴
    z.backward();
    expect(z.data).toBe(162);
    expect(y.grad).toBe(4 * 9); // dz/dy = 4y
    expect(x.grad).toBe(8 * 27); // dz/dx = 8x³
  });

  it('topo lists each node once, children before parents, ending with the root', () => {
    const a = new Value(1), b = new Value(2);
    const c = a.mul(b);
    const d = c.add(a);
    const e = d.mul(c);
    const order = e.topo();
    expect(order).toHaveLength(5);
    expect(new Set(order).size).toBe(5);
    expect(order.at(-1)).toBe(e);
    const pos = (v: Value) => order.indexOf(v);
    for (const v of order) for (const child of v.prev) expect(pos(child)).toBeLessThan(pos(v));
  });

  it('backward accumulates across calls until zeroGrad', () => {
    const a = new Value(2), b = new Value(5);
    const c = a.mul(b);
    c.backward();
    c.backward();
    expect(a.grad).toBe(10);
    c.zeroGrad();
    expect([a.grad, b.grad, c.grad]).toEqual([0, 0, 0]);
    c.backward();
    expect(a.grad).toBe(5);
  });

  it('handles a deep chain without a stack overflow', () => {
    const x = new Value(1);
    let y: Value = x;
    for (let i = 0; i < 20_000; i++) y = y.add(0);
    y.backward();
    expect(x.grad).toBe(1);
  });
});

describe('L3 · numerical gradient check', () => {
  it('numericalGradient uses central differences', () => {
    const g = numericalGradient(([x, y]) => x! * x! * y!, [3, 2]);
    expect(g[0]).toBeCloseTo(12, 6);
    expect(g[1]).toBeCloseTo(9, 6);
    expect(() => numericalGradient(([x]) => x!, [1], 0)).toThrow(RangeError);
  });

  it('relativeError is symmetric and 0 when both are 0', () => {
    expect(relativeError(0, 0)).toBe(0);
    expect(relativeError(1, 3)).toBeCloseTo(0.5);
    expect(relativeError(3, 1)).toBeCloseTo(0.5);
  });

  it('passes for a correct expression with every op', () => {
    const r = gradCheck(([a, b, c]) => a!.mul(b!).tanh().add(c!.pow(2).div(b!)).sub(a!.exp().relu()), [0.3, -1.2, 0.7]);
    expect(r.ok).toBe(true);
    expect(r.maxRelError).toBeLessThan(1e-6);
    expect(r.analytic).toHaveLength(3);
    expect(r.analytic[0]).toBeCloseTo(r.numeric[0]!, 6);
  });

  it('catches a broken graph: using .data turns a variable into a constant', () => {
    // x * x.data looks like x², but the second factor has no gradient path
    const r = gradCheck(([x]) => x!.mul(new Value(x!.data)), [1.5]);
    expect(r.ok).toBe(false);
    expect(r.analytic[0]).toBeCloseTo(1.5);
    expect(r.numeric[0]).toBeCloseTo(3, 5);
    expect(r.maxRelError).toBeCloseTo(1 / 3, 5);
  });

  it('flags the relu kink, where the numerical gradient is ambiguous', () => {
    const r = gradCheck(([x]) => x!.relu(), [0]);
    expect(r.analytic).toEqual([0]);
    expect(r.numeric[0]).toBeCloseTo(0.5, 6);
    expect(r.ok).toBe(false);
  });

  it('respects a custom tolerance and rejects empty input', () => {
    const r = gradCheck(([x]) => x!.mul(new Value(x!.data)), [1.5], { tol: 0.5 });
    expect(r.ok).toBe(true);
    expect(() => gradCheck(() => new Value(1), [])).toThrow(RangeError);
  });
});
