import { describe, it, expect } from 'vitest';
import { solveNQueens, totalNQueens, completeQueens } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brute force: every permutation of columns, keep those with no shared diagonal. */
function bruteSolutions(n: number): number[][] {
  const out: number[][] = [];
  const perm: number[] = [];
  const used = new Array<boolean>(n).fill(false);
  const go = () => {
    if (perm.length === n) {
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) if (Math.abs(perm[a]! - perm[b]!) === b - a) return;
      out.push([...perm]);
      return;
    }
    for (let c = 0; c < n; c++) {
      if (used[c]) continue;
      used[c] = true;
      perm.push(c);
      go();
      perm.pop();
      used[c] = false;
    }
  };
  go();
  return out; // permutations come out in lexicographic order
}

const toBoard = (cols: number[]) => cols.map((c) => '.'.repeat(c) + 'Q' + '.'.repeat(cols.length - c - 1));
const sortBoards = (bs: string[][]) => bs.map((b) => b.join('\n')).sort();

function isValidPlacement(cols: number[]): boolean {
  const n = cols.length;
  if (new Set(cols).size !== n || cols.some((c) => c < 0 || c >= n)) return false;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) if (Math.abs(cols[a]! - cols[b]!) === b - a) return false;
  return true;
}

describe('L1 · all boards', () => {
  it('solves n = 4', () => {
    expect(sortBoards(solveNQueens(4))).toEqual(
      sortBoards([
        ['.Q..', '...Q', 'Q...', '..Q.'],
        ['..Q.', 'Q...', '...Q', '.Q..'],
      ]),
    );
  });

  it('handles n = 1, 2 and 3', () => {
    expect(solveNQueens(1)).toEqual([['Q']]);
    expect(solveNQueens(2)).toEqual([]);
    expect(solveNQueens(3)).toEqual([]);
  });

  it('rejects n < 1 and non-integers', () => {
    expect(() => solveNQueens(0)).toThrow(RangeError);
    expect(() => solveNQueens(-2)).toThrow(RangeError);
    expect(() => solveNQueens(2.5)).toThrow(RangeError);
  });

  it('matches brute force for n = 5 to 8', () => {
    for (let n = 5; n <= 8; n++) {
      expect(sortBoards(solveNQueens(n))).toEqual(sortBoards(bruteSolutions(n).map(toBoard)));
    }
  });

  it('returns 92 distinct valid boards for n = 8', () => {
    const boards = solveNQueens(8);
    expect(boards).toHaveLength(92);
    expect(new Set(boards.map((b) => b.join('|'))).size).toBe(92);
    for (const b of boards) expect(isValidPlacement(b.map((row) => row.indexOf('Q')))).toBe(true);
  });
});

describe('L2 · count only, fast', () => {
  it('knows the small counts', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(totalNQueens)).toEqual([1, 0, 0, 2, 10, 4, 40, 92]);
  });

  it('matches brute force for n = 1 to 8', () => {
    for (let n = 1; n <= 8; n++) expect(totalNQueens(n)).toBe(bruteSolutions(n).length);
  });

  it('counts n = 10, 11 and 12 quickly', () => {
    const start = performance.now();
    expect(totalNQueens(10)).toBe(724);
    expect(totalNQueens(11)).toBe(2680);
    expect(totalNQueens(12)).toBe(14200);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('rejects bad n', () => {
    expect(() => totalNQueens(0)).toThrow(RangeError);
    expect(() => totalNQueens(31)).toThrow(RangeError);
  });
});

describe('L3 · complete a partly placed board', () => {
  it('finds the smallest completion of an empty 8 × 8 board', () => {
    expect(completeQueens(8, new Array(8).fill(-1))).toEqual([0, 4, 7, 5, 2, 6, 1, 3]);
  });

  it('respects fixed queens and returns null when they conflict or block every solution', () => {
    expect(completeQueens(4, [1, -1, -1, -1])).toEqual([1, 3, 0, 2]);
    expect(completeQueens(4, [-1, -1, -1, 1])).toEqual([2, 0, 3, 1]);
    expect(completeQueens(4, [0, -1, -1, -1])).toBeNull();
    expect(completeQueens(5, [0, 1, -1, -1, -1])).toBeNull(); // diagonal clash
    expect(completeQueens(5, [0, -1, 0, -1, -1])).toBeNull(); // column clash
  });

  it('rejects bad input', () => {
    expect(() => completeQueens(4, [-1, -1, -1])).toThrow(RangeError);
    expect(() => completeQueens(4, [0, 4, -1, -1])).toThrow(RangeError);
    expect(() => completeQueens(4, [0, -2, -1, -1])).toThrow(RangeError);
    expect(() => completeQueens(0, [])).toThrow(RangeError);
  });

  it('matches brute force on random partial boards', () => {
    const rand = mulberry32(89);
    for (let t = 0; t < 150; t++) {
      const n = 4 + Math.floor(rand() * 4);
      const all = bruteSolutions(n);
      // Half the time start from a real solution so a completion usually exists.
      const base = rand() < 0.5 && all.length ? all[Math.floor(rand() * all.length)]! : null;
      const placed = Array.from({ length: n }, (_, r) =>
        rand() < 0.3 ? (base ? base[r]! : Math.floor(rand() * n)) : -1,
      );
      const expected = all.find((s) => s.every((c, r) => placed[r] === -1 || placed[r] === c)) ?? null;
      expect(completeQueens(n, placed)).toEqual(expected);
    }
  });

  it('completes an empty 20 × 20 board quickly', () => {
    const start = performance.now();
    const res = completeQueens(20, new Array(20).fill(-1));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res).not.toBeNull();
    expect(isValidPlacement(res!)).toBe(true);
    expect(res!.slice(0, 3)).toEqual([0, 2, 4]);
  });
});
