import { describe, it, expect } from 'vitest';
import { evalRPN, toRPN, evalInfix } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: find the first operator, replace "a b op" with its value, repeat. O(n²).
function bruteRPN(tokens: string[]): number {
  const t = [...tokens];
  for (;;) {
    const i = t.findIndex((x) => ['+', '-', '*', '/'].includes(x));
    if (i === -1) break;
    const a = Number(t[i - 2]);
    const b = Number(t[i - 1]);
    const op = t[i];
    if (op === '/' && b === 0) throw new RangeError('division by zero');
    const v = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : Math.trunc(a / b) + 0;
    t.splice(i - 2, 3, String(v));
  }
  return Number(t[0]);
}

// Random expression tree, returned as both postfix tokens and fully bracketed infix.
function randomExpr(rnd: () => number, depth: number, ops: string[]): { rpn: string[]; infix: string } {
  if (depth === 0 || rnd() < 0.3) {
    const n = String(1 + Math.floor(rnd() * 9));
    return { rpn: [n], infix: n };
  }
  const op = ops[Math.floor(rnd() * ops.length)]!;
  const l = randomExpr(rnd, depth - 1, ops);
  const r = randomExpr(rnd, depth - 1, ops);
  return { rpn: [...l.rpn, ...r.rpn, op], infix: `(${l.infix} ${op} ${r.infix})` };
}

describe('L1 · evaluate postfix', () => {
  it('evaluates simple expressions', () => {
    expect(evalRPN(['2', '1', '+', '3', '*'])).toBe(9);
    expect(evalRPN(['4', '13', '5', '/', '+'])).toBe(6);
    expect(evalRPN(['42'])).toBe(42);
  });

  it('keeps operand order for - and /', () => {
    expect(evalRPN(['10', '3', '-'])).toBe(7);
    expect(evalRPN(['3', '10', '-'])).toBe(-7);
    expect(evalRPN(['20', '4', '/'])).toBe(5);
  });

  it('parses negative numbers and truncates division toward zero', () => {
    expect(evalRPN(['-7', '2', '/'])).toBe(-3);
    expect(evalRPN(['7', '-2', '/'])).toBe(-3);
    expect(evalRPN(['-1', '2', '/'])).toBe(0);
    expect(Object.is(evalRPN(['-1', '2', '/']), -0)).toBe(false);
    expect(evalRPN(['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+'])).toBe(22);
  });

  it('throws SyntaxError for malformed input and RangeError for division by zero', () => {
    expect(() => evalRPN(['1', '+'])).toThrow(SyntaxError);
    expect(() => evalRPN(['1', '2'])).toThrow(SyntaxError);
    expect(() => evalRPN([])).toThrow(SyntaxError);
    expect(() => evalRPN(['1', 'x', '+'])).toThrow(SyntaxError);
    expect(() => evalRPN(['1', '0', '/'])).toThrow(RangeError);
  });
});

describe('L2 · one pass, precise errors', () => {
  it('matches a brute-force reference on 400 random expressions', () => {
    const rnd = mulberry32(23);
    for (let t = 0; t < 400; t++) {
      const { rpn } = randomExpr(rnd, 5, ['+', '-', '*', '/']);
      let expected: number | 'div0';
      try {
        expected = bruteRPN(rpn);
      } catch {
        expected = 'div0';
      }
      if (expected === 'div0') expect(() => evalRPN(rpn)).toThrow(RangeError);
      else expect(evalRPN(rpn) + 0).toBe(expected + 0); // + 0 so 0 * -3 (= -0) equals 0
    }
  });

  it('error messages name the token index', () => {
    expect(() => evalRPN(['1', '2', '+', '*'])).toThrow(/token 3/);
    expect(() => evalRPN(['1', '2', 'pow'])).toThrow(/token 2/);
  });

  it('handles a 300,000-token left-deep chain quickly', () => {
    const tokens = ['1'];
    for (let i = 0; i < 150_000 - 1; i++) tokens.push('1', '+');
    const start = performance.now();
    expect(evalRPN(tokens)).toBe(150_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles a 300,000-token right-deep expression (deep stack) quickly', () => {
    const n = 150_000;
    const tokens: string[] = [];
    for (let i = 0; i < n; i++) tokens.push('2');
    for (let i = 0; i < n - 1; i++) tokens.push('-');
    // 2 - (2 - (2 - ... )) alternates: the answer is 0 for an even count of 2s.
    const start = performance.now();
    expect(evalRPN(tokens)).toBe(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · infix expressions', () => {
  it('converts infix to postfix respecting precedence and parentheses', () => {
    expect(toRPN('1 + 2 * 3')).toEqual(['1', '2', '3', '*', '+']);
    expect(toRPN('(1 + 2) * 3')).toEqual(['1', '2', '+', '3', '*']);
    expect(toRPN('10-4-3')).toEqual(['10', '4', '-', '3', '-']);
  });

  it('evaluates infix with left-to-right associativity', () => {
    expect(evalInfix('3+2*2')).toBe(7);
    expect(evalInfix(' 3/2 ')).toBe(1);
    expect(evalInfix('100 / 10 / 5')).toBe(2);
    expect(evalInfix('10 - 4 - 3')).toBe(3);
    expect(evalInfix('2 * (3 + (4 - 1)) * 2')).toBe(24);
  });

  it('throws SyntaxError for bad infix', () => {
    expect(() => toRPN('(1 + 2')).toThrow(SyntaxError);
    expect(() => toRPN('1 + 2)')).toThrow(SyntaxError);
    expect(() => toRPN('1 + ')).toThrow(SyntaxError);
    expect(() => toRPN('1 2')).toThrow(SyntaxError);
    expect(() => toRPN('2 ^ 3')).toThrow(SyntaxError);
  });

  it('matches JavaScript arithmetic on 300 random +, -, * expressions', () => {
    const rnd = mulberry32(2303);
    for (let t = 0; t < 300; t++) {
      const { infix } = randomExpr(rnd, 4, ['+', '-', '*']);
      // Strip the brackets around every other subexpression to exercise precedence too.
      const loose = infix.replace(/\((\d) \* (\d)\)/g, '$1 * $2');
      const expected = new Function(`return ${loose};`)() as number;
      expect(evalInfix(loose)).toBe(expected);
    }
  });
});
