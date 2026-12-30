/**
 * Pass 1 writes the product of everything to the LEFT of i into out[i].
 * Pass 2 walks back with a running product of everything to the RIGHT and multiplies it in.
 */
export function productExceptSelf(nums: number[]): number[] {
  const n = nums.length;
  const out = new Array<number>(n);
  let left = 1;
  for (let i = 0; i < n; i++) {
    out[i] = left;
    left *= nums[i]!;
  }
  let right = 1;
  for (let i = n - 1; i >= 0; i--) {
    out[i] = out[i]! * right;
    right *= nums[i]!;
  }
  return out;
}

const MOD = 12345;

/** Same two passes, over the grid flattened in row-major order. */
export function constructProductMatrix(grid: number[][]): number[][] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const out = grid.map((row) => new Array<number>(row.length));

  let left = 1;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      out[r]![c] = left;
      left = (left * (grid[r]![c]! % MOD)) % MOD; // reduce first: both factors < 12345
    }

  let right = 1;
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      out[r]![c] = (out[r]![c]! * right) % MOD;
      right = (right * (grid[r]![c]! % MOD)) % MOD;
    }
  return out;
}
