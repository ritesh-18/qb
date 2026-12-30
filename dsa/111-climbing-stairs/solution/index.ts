// Reference solution for 111 · Climbing Stairs.

function assertCount(n: number, name = 'n'): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`${name} must be a non-negative integer`);
}

// L1: ways(n) = ways(n - 1) + ways(n - 2), with ways(0) = ways(1) = 1.
export function climbStairs(n: number): number {
  assertCount(n);
  let prev = 1; // ways(i - 1)
  let curr = 1; // ways(i)
  for (let i = 2; i <= n; i++) {
    const next = prev + curr;
    prev = curr;
    curr = next;
  }
  return curr;
}

// L2: matrix power. [[1,1],[1,0]]^n gives [[F(n+1), F(n)], [F(n), F(n-1)]],
// and ways(n) = F(n + 1). BigInt keeps products of two values below mod exact.
type Mat = [bigint, bigint, bigint, bigint];

function mul(a: Mat, b: Mat, m: bigint): Mat {
  return [
    (a[0] * b[0] + a[1] * b[2]) % m,
    (a[0] * b[1] + a[1] * b[3]) % m,
    (a[2] * b[0] + a[3] * b[2]) % m,
    (a[2] * b[1] + a[3] * b[3]) % m,
  ];
}

export function climbStairsMod(n: number, mod = 1_000_000_007): number {
  assertCount(n);
  if (!Number.isInteger(mod) || mod < 1) throw new RangeError('mod must be a positive integer');
  const m = BigInt(mod);
  let result: Mat = [1n, 0n, 0n, 1n];
  let base: Mat = [1n, 1n, 1n, 0n];
  let e = BigInt(n);
  while (e > 0n) {
    if (e & 1n) result = mul(result, base, m);
    base = mul(base, base, m);
    e >>= 1n;
  }
  // result = M^n, so result[0] = F(n + 1) = ways(n).
  return Number(result[0] % m);
}

// L3: any set of step sizes.
function cleanSteps(steps: number[]): number[] {
  for (const s of steps) {
    if (!Number.isInteger(s) || s < 1) throw new RangeError('steps must be positive integers');
  }
  return [...new Set(steps)].sort((a, b) => a - b);
}

export function climbStairsWithSteps(n: number, steps: number[]): number {
  assertCount(n);
  const sizes = cleanSteps(steps);
  const ways = new Array<number>(n + 1).fill(0);
  ways[0] = 1;
  for (let i = 1; i <= n; i++) {
    let total = 0;
    for (const s of sizes) {
      if (s > i) break;
      total += ways[i - s]!;
    }
    ways[i] = total;
  }
  return ways[n]!;
}

export function listClimbs(n: number, steps: number[]): number[][] {
  assertCount(n);
  const sizes = cleanSteps(steps);
  const out: number[][] = [];
  const path: number[] = [];
  // Trying sizes in ascending order produces the paths in lexicographic order.
  const go = (left: number): void => {
    if (left === 0) {
      out.push([...path]);
      return;
    }
    for (const s of sizes) {
      if (s > left) break;
      path.push(s);
      go(left - s);
      path.pop();
    }
  };
  go(n);
  return out;
}
