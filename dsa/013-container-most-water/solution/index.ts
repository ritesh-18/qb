// L1 + L2: start with the widest container and always move the shorter side inwards.
export function maxArea(heights: number[]): number {
  let i = 0;
  let j = heights.length - 1;
  let best = 0;
  while (i < j) {
    const hi = heights[i]!;
    const hj = heights[j]!;
    const area = Math.min(hi, hj) * (j - i);
    if (area > best) best = area;
    // The shorter line can't do better with any narrower partner, so drop it.
    if (hi < hj) i++;
    else j--;
  }
  return best;
}

// L3
export function maxAreaPair(heights: number[]): [number, number] | null {
  if (heights.length < 2) return null;
  let i = 0;
  let j = heights.length - 1;
  let best = -1;
  let pair: [number, number] = [0, 1];
  while (i < j) {
    const area = Math.min(heights[i]!, heights[j]!) * (j - i);
    if (area > best) {
      best = area;
      pair = [i, j];
    }
    if (heights[i]! < heights[j]!) i++;
    else j--;
  }
  return pair;
}

// L3: the same argument works for any widths that shrink as the pointers move inwards.
export function maxAreaPositioned(xs: number[], heights: number[]): number {
  if (xs.length !== heights.length) throw new RangeError('xs and heights must have the same length');
  for (let k = 1; k < xs.length; k++) {
    if (!(xs[k]! > xs[k - 1]!)) throw new RangeError('xs must be strictly increasing');
  }
  let i = 0;
  let j = heights.length - 1;
  let best = 0;
  while (i < j) {
    const area = Math.min(heights[i]!, heights[j]!) * (xs[j]! - xs[i]!);
    if (area > best) best = area;
    if (heights[i]! < heights[j]!) i++;
    else j--;
  }
  return best;
}
