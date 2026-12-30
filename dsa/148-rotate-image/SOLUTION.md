# 148 · Rotate Image: Solution and analysis

## Why interviewers ask this

- **It checks index reasoning under pressure.** The algorithm is short, but writing the four-way swap or the transpose correctly, without off-by-one errors, is exactly what's being tested.
- **"In place" is the real requirement.** Copying into a new matrix is trivial; the interviewer wants to see that you can rearrange values with O(1) extra memory.
- **It rewards seeing a transformation as a composition** of simpler ones (transpose + mirror), which is a reusable way of thinking about geometry problems.
- **Real-world grounding:** image libraries rotate pixel buffers (phone photos are often stored sideways, with an EXIF orientation flag telling the viewer to rotate them), games rotate tile maps and Tetris pieces, and numerical libraries transpose matrices in place to save memory on large data.

**At SDE-2 level, they expect you to:** solve L1 in about 10 minutes with either the transpose-and-reverse method or the layer-by-layer four-way swap, explain why it's O(1) extra space, and handle a follow-up like counter-clockwise or rectangular without starting over.

## How to recognise this pattern

- "Rotate", "flip", "mirror" or "transpose" a grid.
- "Do it in place" or "O(1) extra space" on a 2D structure.
- A mapping like `[r][c] → [c][n − 1 − r]` that you can split into simpler mappings.

Other problems that use it: **Spiral Matrix** (149), **Set Matrix Zeroes** (150), **Determine Whether Matrix Can Be Obtained by Rotation**, **Transpose Matrix**, **Rotating the Box**.

## The key idea

A 90-degree clockwise rotation is a **transpose** (swap `[r][c]` with `[c][r]`) followed by **reversing each row**.

```
original        transpose        reverse each row
1 2 3           1 4 7            7 4 1
4 5 6     →     2 5 8     →      8 5 2
7 8 9           3 6 9            9 6 3
```

Why it works: transpose sends `[r][c]` to `[c][r]`; reversing row c sends column r to column `n − 1 − r`. Together: `[r][c] → [c][n − 1 − r]`, which is the clockwise rotation. Both steps swap values inside existing rows, so the row arrays keep their identity.

The other turns are also compositions:

| Turn | Steps |
| --- | --- |
| 90° clockwise | transpose, then reverse each row |
| 90° counter-clockwise | reverse each row, then transpose (or transpose, then reverse the order of rows) |
| 180° | reverse each row, then reverse the order of rows |

### The other classic method: rotate layer by layer

Each ring of the matrix rotates on its own. For each position on the top edge of a ring, four cells form a cycle: top → right → bottom → left → top. Save one in a temporary variable and move the other three.

```
for layer in 0 .. n/2 - 1:
  for i in layer .. n-2-layer:
    tmp           = m[layer][i]                   // top
    m[layer][i]   = m[n-1-i][layer]               // left   → top
    m[n-1-i][layer] = m[n-1-layer][n-1-i]         // bottom → left
    m[n-1-layer][n-1-i] = m[i][n-1-layer]         // right  → bottom
    m[i][n-1-layer] = tmp                         // top    → right
```

It reads each cell once (the transpose method reads each twice), but it's much easier to get an index wrong. In an interview, write whichever you can get right, and mention the other.

## Approaches

**1. Brute force: copy into a new matrix.** `out[c][n − 1 − r] = m[r][c]`, then copy back. O(n²) time, **O(n²) extra space**. Correct, but it ignores the in-place requirement.

**2. Optimal: transpose + reverse.** O(n²) time, O(1) extra space. Two simple loops.

**3. Optimal: four-way swap by layers.** O(n²) time, O(1) extra space, one pass.

Time can't beat O(n²): every cell moves (except the centre).

**How to talk through it in an interview:** "Copying is easy but uses O(n²) memory. Rotation is a transpose followed by a horizontal flip, and both can be done by swapping inside the matrix, so that's O(1) extra space. Alternatively I can rotate ring by ring with a four-way swap. I'll write transpose-and-reverse because it's harder to get wrong."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Clockwise rotation, validation | Transpose (only the upper triangle, `j > i`, so each pair swaps once) then `row.reverse()`. Check squareness first. |
| L2 | Row identity, any number of turns | Normalise `k` with `((k % 4) + 4) % 4`, because `%` in JavaScript keeps the sign. Use the direct form for each case: 180° swaps row contents top-to-bottom; 270° is reverse-then-transpose. |
| L3 | Rectangular m × n | Can't be in place (the shape changes). Build `out[c][r] = matrix[m − 1 − r][c]`. |

### Why swap row *contents* for 180°, not the row arrays?

Swapping `matrix[top]` and `matrix[bottom]` as arrays is O(1) per pair and perfectly valid in general. But the L2 rule is that `matrix[i]` keeps its identity, so the solution swaps the values inside the rows instead. This mirrors languages where a matrix is one contiguous block of memory (C, NumPy, image buffers) and rows aren't separate objects you can swap.

### Why only `j > i` in the transpose?

If the loop covers the whole matrix, every pair is swapped twice, and the matrix ends up unchanged. This is the most common transpose bug.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function transpose<T>(m: T[][]): void {
  const n = m.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const t = m[i]![j]!; m[i]![j] = m[j]![i]!; m[j]![i] = t;
    }
}

export function rotate<T>(matrix: T[][]): void {
  assertSquare(matrix);
  transpose(matrix);
  for (const row of matrix) row.reverse();
}

export function rotateTimes<T>(matrix: T[][], k: number): void {
  if (!Number.isInteger(k)) throw new RangeError('k must be an integer');
  assertSquare(matrix);
  const turns = ((k % 4) + 4) % 4;
  if (turns === 1) rotate(matrix);
  else if (turns === 3) { reverseRows(matrix); transpose(matrix); }
  else if (turns === 2) {
    reverseRows(matrix);                              // mirror left-right...
    for (let top = 0, bottom = matrix.length - 1; top < bottom; top++, bottom--)
      for (let j = 0; j < matrix.length; j++) {       // ...then swap row contents top-bottom
        const t = matrix[top]![j]!; matrix[top]![j] = matrix[bottom]![j]!; matrix[bottom]![j] = t;
      }
  }
}

export function rotateRect<T>(matrix: T[][]): T[][] {
  const m = matrix.length;
  if (m === 0) return [];
  const n = matrix[0]!.length;
  const out: T[][] = [];
  for (let c = 0; c < n; c++) {
    const row = new Array<T>(m);
    for (let r = 0; r < m; r++) row[r] = matrix[m - 1 - r]![c]!;
    out.push(row);
  }
  return out;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `rotate` | O(n²) | O(1) |
| `rotateTimes` | O(n²), one turn's worth of work for any k | O(1) |
| `rotateRect` | O(m · n) | O(m · n) for the output |

## Common mistakes

1. **Transposing over the whole matrix** instead of one triangle, which swaps every pair back.
2. **Building a new matrix and assigning it to the parameter** (`matrix = rotated`). That changes the local variable only; the caller sees nothing.
3. **Reversing columns instead of rows** after the transpose, which gives a counter-clockwise rotation.
4. **`k % 4` with negative k.** In JavaScript, `-1 % 4` is `-1`. Normalise with `((k % 4) + 4) % 4`.
5. **Off-by-one in the four-way swap**: the inner loop must stop at `n − 2 − layer`, or the corner is rotated twice.
6. **Assuming the matrix is square** in the rectangular version, or using `n` for both dimensions.
7. **Not validating ragged input**, which produces `undefined` cells silently.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| 3 × 3 rotation | The basic example. |
| 4 × 4 rotation | Even size, two layers (mistake 5). |
| empty, 1 × 1, 2 × 2 | Smallest cases. |
| not square | `RangeError` (mistake 7). |
| four rotations restore; random vs brute force | Correctness on random sizes 1 to 9, using a formula-based reference. |
| same row arrays | The in-place rule (mistake 2). |
| `rotateTimes` table | 0, 1, 2, 3, negative and huge k (mistake 4). |
| `rotateTimes` random with row identity | Every turn count keeps rows in place. |
| 1,500 × 1,500 | Speed, plus a formula check for a three-turn result. |
| non-number cells | The generic type works. |
| 2 × 3 → 3 × 2 | Rectangular rotation (mistake 6). |
| single row, single column, empty | Rectangular edge cases. |
| input not modified | `rotateRect` returns a new matrix. |
| ragged rows | `RangeError`. |
| random shapes, four turns restore | Rectangular correctness on 40 random shapes. |

## How to test

```bash
cd practice/dsa
npm test -- 148
npx vitest 148                  # watch mode
npx vitest run 148 -t "L2"      # one level
npm run test:solution -- 148
```

## Follow-up questions to expect

- **"Rotate a rectangular matrix in place."** Only possible if it's stored as one flat array (as image buffers are). Then it's an in-place transpose of a non-square matrix, which follows permutation cycles: cell i moves to a computed position, and you follow each cycle once. It's O(m · n) time but fiddly; many libraries just allocate a new buffer.
- **"The image is 50,000 × 50,000 and doesn't fit in memory."** Work in tiles: read a block, rotate it in memory, and write it to its rotated position in the output file. Choosing a tile size that fits the CPU cache also speeds up in-memory rotations, because column-wise access is cache-unfriendly.
- **"Do we even need to move the pixels?"** Often not. Store an orientation flag (like the EXIF orientation tag in photos) and map coordinates on read: `get(r, c)` returns `data[n − 1 − c][r]`. Rotation becomes O(1); every read pays a tiny cost.
- **"Which method is faster in practice, transpose+reverse or four-way swap?"** The four-way swap touches each cell once, so it does fewer memory operations. Transpose+reverse makes two passes but each is simple and the row reversal is cache-friendly. For large matrices, cache behaviour matters more than operation count; measure.
- **"Rotate by an arbitrary angle?"** Then cells don't land on cells. You compute, for each output pixel, where it came from in the input (inverse mapping) and interpolate (nearest neighbour, bilinear). That's image processing, not an in-place swap.
