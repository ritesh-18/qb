function validate(groupSize: number): void {
  if (!Number.isInteger(groupSize) || groupSize < 1) {
    throw new RangeError('groupSize must be an integer >= 1');
  }
}

// Greedy: the smallest remaining card must start a group, because nothing smaller
// is left to put in front of it. If value v still has c copies when we reach it,
// exactly c groups start at v, and each of v+1 .. v+groupSize-1 loses c copies.
// Calls onGroups(start, times) for every batch of identical groups.
function split(
  hand: number[],
  groupSize: number,
  onGroups: (start: number, times: number) => void,
): boolean {
  validate(groupSize);
  if (hand.length % groupSize !== 0) return false;
  const counts = new Map<number, number>();
  for (const v of hand) counts.set(v, (counts.get(v) ?? 0) + 1);
  const keys = [...counts.keys()].sort((a, b) => a - b);
  for (const v of keys) {
    const c = counts.get(v)!;
    if (c === 0) continue;
    for (let k = 0; k < groupSize; k++) {
      const have = counts.get(v + k) ?? 0;
      if (have < c) return false;
      counts.set(v + k, have - c);
    }
    onGroups(v, c);
  }
  return true;
}

export function isNStraightHand(hand: number[], groupSize: number): boolean {
  return split(hand, groupSize, () => {});
}

export function formStraights(hand: number[], groupSize: number): number[][] | null {
  const groups: number[][] = [];
  const ok = split(hand, groupSize, (start, times) => {
    for (let t = 0; t < times; t++) {
      groups.push(Array.from({ length: groupSize }, (_, k) => start + k));
    }
  });
  return ok ? groups : null;
}
