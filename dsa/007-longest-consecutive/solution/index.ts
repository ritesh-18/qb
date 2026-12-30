/** Returns [start, length] of the longest run (smallest start on ties), or null if empty. */
function bestRun(nums: number[]): [number, number] | null {
  const set = new Set(nums);
  let best: [number, number] | null = null;
  // Iterate over the SET, not the array: duplicates of a run start would repeat the walk.
  for (const x of set) {
    if (set.has(x - 1)) continue; // only start counting from the first value of a run
    let len = 1;
    while (set.has(x + len)) len++;
    if (!best || len > best[1] || (len === best[1] && x < best[0])) best = [x, len];
  }
  return best;
}

export function longestConsecutive(nums: number[]): number {
  return bestRun(nums)?.[1] ?? 0;
}

export function longestConsecutiveRun(nums: number[]): number[] {
  const best = bestRun(nums);
  if (!best) return [];
  return Array.from({ length: best[1] }, (_, i) => best[0] + i);
}

/**
 * Boundary map: for every value seen, store the length of the run it belongs to.
 * Only the two ENDS of a run need to stay accurate, because a new value can only touch a run at its ends.
 */
export class ConsecutiveTracker {
  private runLength = new Map<number, number>();
  private best = 0;

  add(x: number): void {
    if (this.runLength.has(x)) return;
    const left = this.runLength.get(x - 1) ?? 0; // length of the run ending at x - 1
    const right = this.runLength.get(x + 1) ?? 0; // length of the run starting at x + 1
    const len = left + 1 + right;
    this.runLength.set(x, len);
    this.runLength.set(x - left, len); // new left end
    this.runLength.set(x + right, len); // new right end
    if (len > this.best) this.best = len;
  }

  longest(): number {
    return this.best;
  }
}
