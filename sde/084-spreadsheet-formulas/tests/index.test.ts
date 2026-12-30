import { describe, it, expect, beforeEach } from 'vitest';
import { Spreadsheet, CycleError, normalizeCell, expandRange } from '../src/index';

let s: Spreadsheet;
beforeEach(() => {
  s = new Spreadsheet();
});

describe('L1 · values and simple formulas', () => {
  it('stores numbers and treats empty cells as 0', () => {
    s.set('A1', 5);
    s.set('B1', '2.5');
    expect(s.get('A1')).toBe(5);
    expect(s.get('B1')).toBe(2.5);
    expect(s.get('Z99')).toBe(0);
    expect(s.getRaw('Z99')).toBeUndefined();
  });

  it('evaluates formulas with precedence, parentheses and unary minus', () => {
    s.set('A1', 2);
    s.set('B1', 3);
    s.set('C1', '=A1+B1*4');
    s.set('D1', '=(A1+B1)*4');
    s.set('E1', '=-A1 - -B1');
    expect(s.get('C1')).toBe(14);
    expect(s.get('D1')).toBe(20);
    expect(s.get('E1')).toBe(1);
    expect(s.getRaw('C1')).toBe('=A1+B1*4');
  });

  it('formulas update when their inputs change, and names are case-insensitive', () => {
    s.set('a1', 1);
    s.set('b1', 2);
    s.set('c1', '=a1+b1');
    s.set('A1', 10);
    expect(s.get('C1')).toBe(12);
  });

  it('normalizeCell validates names', () => {
    expect(normalizeCell('ab12')).toBe('AB12');
    expect(() => normalizeCell('A0')).toThrow(RangeError);
    expect(() => normalizeCell('1A')).toThrow(RangeError);
    expect(() => s.set('A', 1)).toThrow(RangeError);
  });

  it('bad formulas throw SyntaxError and change nothing', () => {
    s.set('A1', 7);
    expect(() => s.set('A1', '=1+')).toThrow(SyntaxError);
    expect(() => s.set('A1', '=FOO(1)')).toThrow(SyntaxError);
    expect(() => s.set('A1', 'hello')).toThrow(SyntaxError);
    expect(s.get('A1')).toBe(7);
  });

  it('division by zero gives #DIV/0! and the error propagates', () => {
    s.set('A1', '=1/0');
    s.set('B1', '=A1+1');
    expect(s.get('A1')).toBe('#DIV/0!');
    expect(s.get('B1')).toBe('#DIV/0!');
  });
});

describe('L2 · dependency graph and ranges', () => {
  it('expandRange covers the rectangle in either corner order', () => {
    expect(expandRange('A1', 'B2')).toEqual(['A1', 'A2', 'B1', 'B2']);
    expect(expandRange('B2', 'A1')).toEqual(['A1', 'A2', 'B1', 'B2']);
    expect(expandRange('Z1', 'AA1')).toEqual(['Z1', 'AA1']);
  });

  it('SUM, MIN and MAX accept ranges, cells and expressions', () => {
    s.set('A1', 1);
    s.set('A2', 2);
    s.set('B1', 3);
    s.set('B2', 4);
    s.set('C1', '=SUM(A1:B2)');
    s.set('C2', '=SUM(A1:A2, B2, 10*2)');
    s.set('C3', '=MAX(A1:B2) - MIN(A1:B2)');
    s.set('C4', '=SUM()');
    expect(s.get('C1')).toBe(10);
    expect(s.get('C2')).toBe(27);
    expect(s.get('C3')).toBe(3);
    expect(s.get('C4')).toBe(0);
  });

  it('changes ripple through chains of formulas', () => {
    s.set('A1', 1);
    s.set('A2', '=A1*2');
    s.set('A3', '=A2*2');
    s.set('A4', '=A3*2');
    s.set('A1', 5);
    expect(s.get('A4')).toBe(40);
  });

  it('a range picks up cells that were empty when the formula was written', () => {
    s.set('D1', '=SUM(A1:A3)');
    expect(s.get('D1')).toBe(0);
    s.set('A3', 9);
    expect(s.get('D1')).toBe(9);
  });

  it('replacing a formula drops its old dependencies; clearing a cell sets dependents to 0', () => {
    s.set('A1', 1);
    s.set('B1', 100);
    s.set('C1', '=A1');
    s.set('C1', '=B1');
    s.set('A1', 50);
    expect(s.get('C1')).toBe(100);
    s.set('B1', '');
    expect(s.get('C1')).toBe(0);
    expect(s.getRaw('B1')).toBeUndefined();
  });
});

describe('L3 · cycles and incremental recompute', () => {
  it('rejects a self reference with CycleError', () => {
    expect(() => s.set('A1', '=A1+1')).toThrow(CycleError);
    expect(s.getRaw('A1')).toBeUndefined();
  });

  it('rejects a longer cycle and leaves the sheet unchanged', () => {
    s.set('A1', '=B1');
    s.set('B1', '=C1');
    s.set('C1', 4);
    expect(s.get('A1')).toBe(4);
    expect(() => s.set('C1', '=A1')).toThrow(CycleError);
    expect(s.getRaw('C1')).toBe(4);
    s.set('C1', 6); // graph still works afterwards
    expect(s.get('A1')).toBe(6);
  });

  it('detects a cycle hidden inside a range', () => {
    s.set('A1', 1);
    expect(() => s.set('B2', '=SUM(A1:C3)')).toThrow(CycleError);
  });

  it('only recomputes affected cells, each exactly once (diamond)', () => {
    s.set('A1', 1);
    s.set('B1', '=A1*2');
    s.set('C1', '=A1+1');
    s.set('D1', '=B1+C1');
    s.set('E1', '=5'); // unrelated
    const before = s.evaluationCount;
    s.set('A1', 2);
    expect(s.evaluationCount - before).toBe(3); // B1, C1, D1 once each, never E1
    expect(s.get('D1')).toBe(7);
  });

  it('setting a formula evaluates it once plus its dependents', () => {
    s.set('A1', 1);
    s.set('B1', '=A1');
    const before = s.evaluationCount;
    s.set('A1', '=2+3');
    expect(s.evaluationCount - before).toBe(2);
    expect(s.get('B1')).toBe(5);
  });

  it('a long chain recomputes in order and fast', () => {
    s.set('A1', 1);
    for (let i = 2; i <= 2000; i++) s.set(`A${i}`, `=A${i - 1}+1`);
    const start = performance.now();
    s.set('A1', 1000);
    expect(s.get('A2000')).toBe(2999);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
