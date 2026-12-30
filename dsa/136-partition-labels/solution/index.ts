// L1/L2: record where each character appears last, then sweep.
// A piece must stretch at least to the last occurrence of every character inside it.
export function partitionLabels(s: string): number[] {
  const last = new Map<string, number>();
  for (let i = 0; i < s.length; i++) last.set(s[i]!, i);
  const sizes: number[] = [];
  let start = 0;
  let end = 0;
  for (let i = 0; i < s.length; i++) {
    end = Math.max(end, last.get(s[i]!)!);
    if (i === end) {
      sizes.push(end - start + 1);
      start = i + 1;
    }
  }
  return sizes;
}

// L3: without lookahead, keep the pieces found so far on a stack.
// When a character we've seen before shows up again, every piece from the one
// holding its first occurrence up to now must merge into a single piece.
export function partitionLabelsStream(chars: Iterable<string>): number[] {
  const first = new Map<string, number>(); // character → position of first occurrence
  const starts: number[] = []; // start position of each piece on the stack
  const sizes: number[] = [];
  let i = 0;
  for (const c of chars) {
    if (typeof c !== 'string' || c.length !== 1) {
      throw new RangeError('each item must be a single character');
    }
    const f = first.get(c);
    if (f === undefined) {
      first.set(c, i);
      starts.push(i);
      sizes.push(1);
    } else {
      // Pop every piece that starts after f; they all join the piece containing f.
      let merged = 1;
      while (starts[starts.length - 1]! > f) {
        starts.pop();
        merged += sizes.pop()!;
      }
      sizes[sizes.length - 1]! += merged;
    }
    i++;
  }
  return sizes;
}
